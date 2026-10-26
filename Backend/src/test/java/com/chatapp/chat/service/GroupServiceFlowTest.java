package com.chatapp.chat.service;

import com.chatapp.chat.dto.AddGroupMembersRequest;
import com.chatapp.chat.dto.CreateGroupRequest;
import com.chatapp.chat.dto.GroupDto;
import com.chatapp.chat.dto.GroupMemberDto;
import com.chatapp.chat.entity.ChatGroup;
import com.chatapp.chat.entity.GroupMember;
import com.chatapp.chat.enums.GroupRole;
import com.chatapp.chat.mapper.GroupMapper;
import com.chatapp.chat.repository.ChatGroupRepository;
import com.chatapp.chat.repository.GroupMemberRepository;
import com.chatapp.chat.service.impl.GroupServiceImpl;
import com.chatapp.user.dto.UserDto;
import com.chatapp.user.entity.User;
import com.chatapp.user.repository.UserRepository;
import com.chatapp.user.service.ConnectionService;
import com.chatapp.websocket.entity.ChatMessage;
import com.chatapp.websocket.mapper.ChatMessageMapper;
import com.chatapp.websocket.repository.ChatMessageRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class GroupServiceFlowTest {

    @Mock
    private ChatGroupRepository groupRepository;

    @Mock
    private GroupMemberRepository groupMemberRepository;

    @Mock
    private ChatMessageRepository messageRepository;

    @Mock
    private UserRepository userRepository;

    @Mock
    private ConnectionService connectionService;

    @Mock
    private GroupMapper groupMapper;

    @Mock
    private ChatMessageMapper chatMessageMapper;

    @InjectMocks
    private GroupServiceImpl groupService;

    private final String RAW_CREATOR = "+919876543210";
    private final String RAW_FRIEND = "+919876543211";
    private final String RAW_STRANGER = "+919876543212";

    private final String NORM_CREATOR = "9876543210";
    private final String NORM_FRIEND = "9876543211";
    private final String NORM_STRANGER = "9876543212";

    @Test
    @DisplayName("1. createGroup: Allowed when all members are ACCEPTED connections")
    void testCreateGroup_Success() {
        CreateGroupRequest request = CreateGroupRequest.builder()
                .name("Engineering Team")
                .description("Backend devs")
                .memberIds(List.of(RAW_FRIEND))
                .build();

        when(connectionService.areUsersConnected(NORM_CREATOR, NORM_FRIEND)).thenReturn(true);

        ChatGroup savedGroup = ChatGroup.builder()
                .id("group-123")
                .name("Engineering Team")
                .creatorId(NORM_CREATOR)
                .members(new ArrayList<>())
                .build();
        when(groupRepository.save(any(ChatGroup.class))).thenReturn(savedGroup);

        GroupDto mappedDto = GroupDto.builder()
                .id("group-123")
                .name("Engineering Team")
                .members(List.of(
                        GroupMemberDto.builder().userId(NORM_CREATOR).role(GroupRole.ADMIN).build(),
                        GroupMemberDto.builder().userId(NORM_FRIEND).role(GroupRole.MEMBER).build()
                ))
                .build();
        when(groupMapper.toDto(savedGroup)).thenReturn(mappedDto);
        when(userRepository.findAllById(any())).thenReturn(List.of(
                User.builder().number(NORM_CREATOR).name("Alice").build(),
                User.builder().number(NORM_FRIEND).name("Bob").build()
        ));

        GroupDto result = groupService.createGroup(request, RAW_CREATOR);

        assertNotNull(result);
        assertEquals("group-123", result.getId());
        assertEquals("Alice", result.getMembers().get(0).getName());
        assertEquals("Bob", result.getMembers().get(1).getName());
        verify(groupRepository, times(1)).save(any(ChatGroup.class));
    }

    @Test
    @DisplayName("2. createGroup: Blocked with 403 FORBIDDEN when user has not accepted connection")
    void testCreateGroup_BlockedStranger() {
        CreateGroupRequest request = CreateGroupRequest.builder()
                .name("Secret Club")
                .memberIds(List.of(RAW_STRANGER))
                .build();

        when(connectionService.areUsersConnected(NORM_CREATOR, NORM_STRANGER)).thenReturn(false);

        ResponseStatusException ex = assertThrows(ResponseStatusException.class, () ->
                groupService.createGroup(request, RAW_CREATOR)
        );

        assertEquals(HttpStatus.FORBIDDEN, ex.getStatusCode());
        assertTrue(ex.getReason().contains("ACCEPTED connection"));
        verify(groupRepository, never()).save(any());
    }

    @Test
    @DisplayName("3. getEligibleCandidates: Returns ONLY accepted friends not yet in the group")
    void testGetEligibleCandidates() {
        String groupId = "group-123";
        when(groupMemberRepository.existsByGroupIdAndUserId(groupId, NORM_CREATOR)).thenReturn(true);

        UserDto friend1 = UserDto.builder().number(RAW_FRIEND).name("Bob").build();
        UserDto friend2 = UserDto.builder().number("+919999999999").name("Charlie").build();
        when(connectionService.getAcceptedFriends(NORM_CREATOR)).thenReturn(List.of(friend1, friend2));

        // Group already has Bob
        when(groupMemberRepository.findUserIdsByGroupId(groupId)).thenReturn(List.of(NORM_CREATOR, NORM_FRIEND));

        List<UserDto> candidates = groupService.getEligibleCandidates(groupId, RAW_CREATOR);

        assertEquals(1, candidates.size());
        assertEquals("+919999999999", candidates.get(0).getNumber());
        assertEquals("Charlie", candidates.get(0).getName());
    }

    @Test
    @DisplayName("4. addMembers: Blocked with 403 FORBIDDEN if requester is not ADMIN")
    void testAddMembers_NonAdminBlocked() {
        String groupId = "group-123";
        AddGroupMembersRequest request = AddGroupMembersRequest.builder()
                .memberIds(List.of(RAW_FRIEND))
                .build();

        when(groupMemberRepository.existsByGroupIdAndUserIdAndRole(groupId, NORM_FRIEND, GroupRole.ADMIN)).thenReturn(false);

        ResponseStatusException ex = assertThrows(ResponseStatusException.class, () ->
                groupService.addMembers(groupId, request, RAW_FRIEND)
        );

        assertEquals(HttpStatus.FORBIDDEN, ex.getStatusCode());
        assertTrue(ex.getReason().contains("Only group administrators"));
    }

    @Test
    @DisplayName("5. removeMember: Non-admin cannot remove other members")
    void testRemoveMember_NonAdminKickBlocked() {
        String groupId = "group-123";
        GroupMember targetMember = GroupMember.builder()
                .id("gm-1")
                .userId(NORM_STRANGER)
                .group(ChatGroup.builder().id(groupId).creatorId(NORM_CREATOR).build())
                .build();

        when(groupMemberRepository.findByGroupIdAndUserId(groupId, NORM_STRANGER)).thenReturn(Optional.of(targetMember));
        when(groupMemberRepository.existsByGroupIdAndUserIdAndRole(groupId, NORM_FRIEND, GroupRole.ADMIN)).thenReturn(false);

        ResponseStatusException ex = assertThrows(ResponseStatusException.class, () ->
                groupService.removeMember(groupId, RAW_STRANGER, RAW_FRIEND)
        );

        assertEquals(HttpStatus.FORBIDDEN, ex.getStatusCode());
        assertTrue(ex.getReason().contains("Only administrators"));
    }

    @Test
    @DisplayName("6. removeMember: Member can freely leave group themselves")
    void testRemoveMember_SelfLeaveAllowed() {
        String groupId = "group-123";
        GroupMember targetMember = GroupMember.builder()
                .id("gm-1")
                .userId(NORM_FRIEND)
                .group(ChatGroup.builder().id(groupId).creatorId(NORM_CREATOR).build())
                .build();

        when(groupMemberRepository.findByGroupIdAndUserId(groupId, NORM_FRIEND)).thenReturn(Optional.of(targetMember));
        when(groupMemberRepository.findUserIdsByGroupId(groupId)).thenReturn(List.of(NORM_CREATOR));
        when(groupMemberRepository.existsByGroupIdAndUserIdAndRole(groupId, NORM_CREATOR, GroupRole.ADMIN)).thenReturn(true);

        assertDoesNotThrow(() -> groupService.removeMember(groupId, RAW_FRIEND, RAW_FRIEND));

        verify(groupMemberRepository, times(1)).deleteByGroupIdAndUserId(groupId, NORM_FRIEND);
    }
}
