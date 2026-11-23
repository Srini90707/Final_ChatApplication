package com.chatapp.chat.controller;

import com.chatapp.chat.dto.AddGroupMembersRequest;
import com.chatapp.chat.dto.CreateGroupRequest;
import com.chatapp.chat.dto.GroupDto;
import com.chatapp.chat.dto.GroupMemberDto;
import com.chatapp.chat.enums.GroupRole;
import com.chatapp.chat.service.GroupService;
import com.chatapp.user.dto.UserDto;
import com.chatapp.websocket.dto.ChatMessageDto;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

import java.util.List;

import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@WebMvcTest(GroupController.class)
@AutoConfigureMockMvc(addFilters = false) // Bypass Spring Security filter chain for isolated controller unit test
class GroupControllerFlowTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @MockBean
    private GroupService groupService;

    @MockBean
    private com.chatapp.security.jwt.service.JwtService jwtService;

    @MockBean
    private com.chatapp.security.jwt.filter.JwtAuthenticationFilter jwtAuthenticationFilter;

    private final String CALLER_PHONE = "+919876543210";
    private final String MEMBER_PHONE = "+919876543211";

    @Test
    @DisplayName("POST /groups -> 201 Created with GroupDto")
    void testCreateGroupEndpoint() throws Exception {
        CreateGroupRequest request = CreateGroupRequest.builder()
                .name("Alpha Squad")
                .description("Team Chat")
                .memberIds(List.of(MEMBER_PHONE))
                .build();

        GroupDto responseDto = GroupDto.builder()
                .id("group-100")
                .name("Alpha Squad")
                .creatorId(CALLER_PHONE)
                .memberCount(2)
                .members(List.of(
                        GroupMemberDto.builder().userId(CALLER_PHONE).role(GroupRole.ADMIN).build(),
                        GroupMemberDto.builder().userId(MEMBER_PHONE).role(GroupRole.MEMBER).build()
                ))
                .build();

        when(groupService.createGroup(any(CreateGroupRequest.class), eq(CALLER_PHONE)))
                .thenReturn(responseDto);

        mockMvc.perform(post("/groups")
                        .param("userId", CALLER_PHONE)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").value("group-100"))
                .andExpect(jsonPath("$.name").value("Alpha Squad"))
                .andExpect(jsonPath("$.memberCount").value(2));
    }

    @Test
    @DisplayName("GET /groups -> 200 OK with list of groups")
    void testGetUserGroupsEndpoint() throws Exception {
        GroupDto g = GroupDto.builder()
                .id("group-100")
                .name("Alpha Squad")
                .lastMessage("Hello everyone")
                .memberCount(2)
                .build();

        when(groupService.getUserGroups(CALLER_PHONE)).thenReturn(List.of(g));

        mockMvc.perform(get("/groups")
                        .param("userId", CALLER_PHONE))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].id").value("group-100"))
                .andExpect(jsonPath("$[0].lastMessage").value("Hello everyone"));
    }

    @Test
    @DisplayName("GET /groups/{groupId}/candidates -> 200 OK with eligible candidate friends")
    void testGetCandidatesEndpoint() throws Exception {
        UserDto candidate = UserDto.builder()
                .number("+919999999999")
                .name("David")
                .build();

        when(groupService.getEligibleCandidates("group-100", CALLER_PHONE))
                .thenReturn(List.of(candidate));

        mockMvc.perform(get("/groups/{groupId}/candidates", "group-100")
                        .param("userId", CALLER_PHONE))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].number").value("+919999999999"))
                .andExpect(jsonPath("$[0].name").value("David"));
    }

    @Test
    @DisplayName("POST /groups/{groupId}/members -> 200 OK")
    void testAddMembersEndpoint() throws Exception {
        AddGroupMembersRequest req = AddGroupMembersRequest.builder()
                .memberIds(List.of("+919999999999"))
                .build();

        GroupDto responseDto = GroupDto.builder()
                .id("group-100")
                .memberCount(3)
                .build();

        when(groupService.addMembers(eq("group-100"), any(AddGroupMembersRequest.class), eq(CALLER_PHONE)))
                .thenReturn(responseDto);

        mockMvc.perform(post("/groups/{groupId}/members", "group-100")
                        .param("userId", CALLER_PHONE)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.memberCount").value(3));
    }

    @Test
    @DisplayName("DELETE /groups/{groupId}/members/{targetUserId} -> 204 No Content")
    void testRemoveMemberEndpoint() throws Exception {
        mockMvc.perform(delete("/groups/{groupId}/members/{targetUserId}", "group-100", MEMBER_PHONE)
                        .param("userId", CALLER_PHONE))
                .andExpect(status().isNoContent());
    }

    @Test
    @DisplayName("GET /groups/{groupId}/messages -> 200 OK with paginated messages")
    void testGetGroupMessagesEndpoint() throws Exception {
        ChatMessageDto msg = ChatMessageDto.builder()
                .id("msg-1")
                .groupId("group-100")
                .senderId(CALLER_PHONE)
                .text("Welcome!")
                .build();
        Page<ChatMessageDto> page = new PageImpl<>(List.of(msg));

        when(groupService.getGroupMessages("group-100", 0, 50, CALLER_PHONE))
                .thenReturn(page);

        mockMvc.perform(get("/groups/{groupId}/messages", "group-100")
                        .param("userId", CALLER_PHONE)
                        .param("page", "0")
                        .param("size", "50"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].id").value("msg-1"))
                .andExpect(jsonPath("$.content[0].text").value("Welcome!"));
    }
}
