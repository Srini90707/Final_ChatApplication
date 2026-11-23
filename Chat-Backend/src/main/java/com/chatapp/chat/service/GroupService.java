package com.chatapp.chat.service;

import com.chatapp.chat.dto.*;
import com.chatapp.user.dto.UserDto;
import com.chatapp.websocket.dto.ChatMessageDto;
import org.springframework.data.domain.Page;

import java.util.List;

public interface GroupService {

   
    GroupDto createGroup(CreateGroupRequest request, String currentUserId);

    List<GroupDto> getUserGroups(String currentUserId);

    GroupDto getGroupById(String groupId, String currentUserId);

    GroupDto addMembers(String groupId, AddGroupMembersRequest request, String currentUserId);
    void removeMember(String groupId, String targetUserId, String currentUserId);

    GroupDto updateGroup(String groupId, UpdateGroupRequest request, String currentUserId);

   
    List<UserDto> getEligibleCandidates(String groupId, String currentUserId);

  
    Page<ChatMessageDto> getGroupMessages(String groupId, int page, int size, String currentUserId);
}
