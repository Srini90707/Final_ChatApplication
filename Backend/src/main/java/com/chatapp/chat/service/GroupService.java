package com.chatapp.chat.service;

import com.chatapp.chat.dto.*;
import com.chatapp.user.dto.UserDto;
import com.chatapp.websocket.dto.ChatMessageDto;
import org.springframework.data.domain.Page;

import java.util.List;

public interface GroupService {

    /**
     * Create a new custom group.
     * Crucial rule: All initial members must have an ACCEPTED connection with the current user.
     */
    GroupDto createGroup(CreateGroupRequest request, String currentUserId);

    /**
     * Retrieve all groups that the current user belongs to.
     */
    List<GroupDto> getUserGroups(String currentUserId);

    /**
     * Get details of a specific group, including its member list.
     * Current user must be a member of the group.
     */
    GroupDto getGroupById(String groupId, String currentUserId);

    /**
     * Add new member(s) to an existing group.
     * Crucial rule: Requester must be an ADMIN and each added user must be an ACCEPTED friend of the requester.
     */
    GroupDto addMembers(String groupId, AddGroupMembersRequest request, String currentUserId);

    /**
     * Remove a member from the group (admin kick) or leave the group (self exit).
     */
    void removeMember(String groupId, String targetUserId, String currentUserId);

    /**
     * Update group profile information (name, description, avatar).
     * Requester must be an ADMIN.
     */
    GroupDto updateGroup(String groupId, UpdateGroupRequest request, String currentUserId);

    /**
     * Retrieve current user's ACCEPTED friends who are NOT yet members of this group.
     * Powers the member picker to guarantee only eligible accepted friends are shown.
     */
    List<UserDto> getEligibleCandidates(String groupId, String currentUserId);

    /**
     * Get paginated chat history for a group.
     * Requester must be an active member of the group.
     */
    Page<ChatMessageDto> getGroupMessages(String groupId, int page, int size, String currentUserId);
}
