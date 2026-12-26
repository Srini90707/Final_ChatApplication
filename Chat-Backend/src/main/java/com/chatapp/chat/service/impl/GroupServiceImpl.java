package com.chatapp.chat.service.impl;

import java.util.Collection;
import java.util.Collections;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import com.chatapp.chat.dto.AddGroupMembersRequest;
import com.chatapp.chat.dto.CreateGroupRequest;
import com.chatapp.chat.dto.GroupDto;
import com.chatapp.chat.dto.GroupMemberDto;
import com.chatapp.chat.dto.UpdateGroupRequest;
import com.chatapp.chat.entity.ChatGroup;
import com.chatapp.chat.entity.GroupMember;
import com.chatapp.chat.enums.GroupRole;
import com.chatapp.chat.mapper.GroupMapper;
import com.chatapp.chat.repository.ChatGroupRepository;
import com.chatapp.chat.repository.GroupMemberRepository;
import com.chatapp.chat.service.GroupService;
import com.chatapp.chat.util.UserIdNormaliser;
import com.chatapp.user.dto.UserDto;
import com.chatapp.user.entity.User;
import com.chatapp.user.repository.UserRepository;
import com.chatapp.user.service.ConnectionService;
import com.chatapp.websocket.dto.ChatMessageDto;
import com.chatapp.websocket.entity.ChatMessage;
import com.chatapp.websocket.mapper.ChatMessageMapper;
import com.chatapp.websocket.repository.ChatMessageRepository;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

@Slf4j
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class GroupServiceImpl implements GroupService {

    private final ChatGroupRepository groupRepository;
    private final GroupMemberRepository groupMemberRepository;
    private final ChatMessageRepository messageRepository;
    private final UserRepository userRepository;
    private final com.chatapp.chat.e2ee.GroupKeyService groupKeyService;
    private final ConnectionService connectionService;
    private final GroupMapper groupMapper;
    private final com.chatapp.chat.service.GroupInfoCache groupInfoCache;
    private final ChatMessageMapper chatMessageMapper;
    private final com.chatapp.media.storage.AvatarStorageService avatarStorage;

    @Override
    @Transactional
    public GroupDto createGroup(CreateGroupRequest request, String currentUserId) {
        String actorId = UserIdNormaliser.normalise(currentUserId);

        if (request.getName() == null || request.getName().trim().isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Group name is required");
        }

        Set<String> memberPhoneSet = request.getMemberIds() != null
                ? request.getMemberIds().stream()
                .filter(id -> id != null && !id.trim().isEmpty())
                .map(UserIdNormaliser::normalise)
                .filter(id -> !id.equals(actorId))
                .collect(Collectors.toCollection(LinkedHashSet::new))
                : Collections.emptySet();

        if (memberPhoneSet.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "At least one member must be selected to create a group");
        }

        // One connections query for the whole selection (was three queries per selected member).
        Set<String> acceptedPartners = connectionService.getAcceptedPartnerIds(actorId);
        for (String memberPhone : memberPhoneSet) {
            if (!acceptedPartners.contains(memberPhone)) {
                log.warn("Blocked adding user {} to group: not an accepted connection of {}", memberPhone, actorId);
                throw new ResponseStatusException(
                        HttpStatus.FORBIDDEN,
                        "User " + memberPhone + " cannot be added. You can only add contacts with an ACCEPTED connection."
                );
            }
        }

        ChatGroup group = ChatGroup.builder()
                .name(request.getName().trim())
                .description(request.getDescription() != null ? request.getDescription().trim() : null)
                .groupImageUrl(avatarStorage.applyChange(request.getGroupImage(), null))
                .creatorId(actorId)
                .build();

        GroupMember creatorMember = GroupMember.builder()
                .userId(actorId)
                .role(GroupRole.ADMIN)
                .build();
        group.addMember(creatorMember);

        for (String memberPhone : memberPhoneSet) {
            GroupMember member = GroupMember.builder()
                    .userId(memberPhone)
                    .role(GroupRole.MEMBER)
                    .build();
            group.addMember(member);
        }

        ChatGroup saved = groupRepository.save(group);
        log.info("Created custom group [{}] '{}' with {} members by {}", saved.getId(), saved.getName(), saved.getMembers().size(), actorId);

        return enrichGroupDto(groupMapper.toDto(saved), saved);
    }

    @Override
    public List<GroupDto> getUserGroups(String currentUserId) {
        String actorId = UserIdNormaliser.normalise(currentUserId);
        List<ChatGroup> groups = groupRepository.findAllByMemberUserId(actorId);
        if (groups.isEmpty()) {
            return Collections.emptyList();
        }

        // Batch: latest message of every group in ONE query (was one query per group).
        List<String> groupIds = groups.stream().map(ChatGroup::getId).collect(Collectors.toList());
        Map<String, ChatMessage> latestByGroup = new HashMap<>();
        for (ChatMessage m : messageRepository.findLatestMessagesForGroups(groupIds, actorId)) {
            latestByGroup.put(m.getGroupId(), m);
        }

        // Batch: member profiles of every group in ONE query (was one query per group).
        Map<String, User> memberUsers = loadMemberUsers(groups);

        return groups.stream()
                .map(g -> {
                    GroupDto dto = groupMapper.toDto(g);
                    ChatMessage latestMsg = latestByGroup.get(g.getId());
                    if (latestMsg != null) {
                        dto.setLastMessage(latestMsg.getContent());
                        dto.setLastMessageTime(latestMsg.getCreatedAt());
                    }
                    return enrichGroupDto(dto, memberUsers);
                })
                .collect(Collectors.toList());
    }

    @Override
    public GroupDto getGroupById(String groupId, String currentUserId) {
        String actorId = UserIdNormaliser.normalise(currentUserId);

        if (!groupMemberRepository.existsByGroupIdAndUserId(groupId, actorId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "You are not a member of this group");
        }

        ChatGroup group = groupRepository.findByIdWithMembers(groupId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Group not found"));

        GroupDto dto = groupMapper.toDto(group);
        messageRepository.findLatestMessagesForGroups(List.of(groupId), actorId).stream()
                .findFirst()
                .ifPresent(latestMsg -> {
                    dto.setLastMessage(latestMsg.getContent());
                    dto.setLastMessageTime(latestMsg.getCreatedAt());
                });

        return enrichGroupDto(dto, group);
    }

    @Override
    @Transactional
    public GroupDto addMembers(String groupId, AddGroupMembersRequest request, String currentUserId) {
        String actorId = UserIdNormaliser.normalise(currentUserId);

        boolean isAdmin = groupMemberRepository.existsByGroupIdAndUserIdAndRole(groupId, actorId, GroupRole.ADMIN);
        if (!isAdmin) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only group administrators can add new members");
        }

        ChatGroup group = groupRepository.findByIdWithMembers(groupId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Group not found"));

        Set<String> existingMemberIds = group.getMembers().stream()
                .map(GroupMember::getUserId)
                .collect(Collectors.toSet());

        List<String> toAdd = request.getMemberIds() != null
                ? request.getMemberIds().stream()
                .filter(id -> id != null && !id.trim().isEmpty())
                .map(UserIdNormaliser::normalise)
                .filter(id -> !existingMemberIds.contains(id))
                .distinct()
                .collect(Collectors.toList())
                : Collections.emptyList();

        if (toAdd.isEmpty()) {
            return enrichGroupDto(groupMapper.toDto(group), group);
        }

        Set<String> acceptedPartners = connectionService.getAcceptedPartnerIds(actorId);
        for (String memberPhone : toAdd) {
            if (!acceptedPartners.contains(memberPhone)) {
                log.warn("Blocked adding user {} to group {}: not an accepted friend of {}", memberPhone, groupId, actorId);
                throw new ResponseStatusException(
                        HttpStatus.FORBIDDEN,
                        "User " + memberPhone + " cannot be added. You can only add contacts with an ACCEPTED connection."
                );
            }

            GroupMember newMember = GroupMember.builder()
                    .userId(memberPhone)
                    .role(GroupRole.MEMBER)
                    .build();
            group.addMember(newMember);
        }

        ChatGroup updated = groupRepository.save(group);
        groupInfoCache.evict(groupId); // new members must receive messages from now on
        // New members must get the group key, and must not get keys of earlier messages.
        groupKeyService.onMembershipChanged(groupId);
        log.info("Added {} new members to group [{}] by admin {}", toAdd.size(), groupId, actorId);

        return enrichGroupDto(groupMapper.toDto(updated), updated);
    }

    @Override
    @Transactional
    public void removeMember(String groupId, String targetUserId, String currentUserId) {
        String actorId = UserIdNormaliser.normalise(currentUserId);
        String targetId = UserIdNormaliser.normalise(targetUserId);

        GroupMember targetMember = groupMemberRepository.findByGroupIdAndUserId(groupId, targetId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Member not found in this group"));

        boolean isSelfExit = actorId.equals(targetId);

        if (!isSelfExit) {
            boolean isAdmin = groupMemberRepository.existsByGroupIdAndUserIdAndRole(groupId, actorId, GroupRole.ADMIN);
            if (!isAdmin) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only administrators can remove members from the group");
            }

            if (targetMember.getGroup().getCreatorId().equals(targetId)) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Cannot remove the group creator from the group");
            }
        }

        groupMemberRepository.deleteByGroupIdAndUserId(groupId, targetId);
        groupInfoCache.evict(groupId); // stop delivering to the departed member
        // The departed member still holds the current key: messages after this need a new one.
        groupKeyService.onMembershipChanged(groupId);
        log.info("User {} {} group [{}]", targetId, isSelfExit ? "left" : "was removed from", groupId);

        List<String> remainingMembers = groupMemberRepository.findUserIdsByGroupId(groupId);
        if (remainingMembers.isEmpty()) {
            groupRepository.deleteById(groupId);
            log.info("Group [{}] deleted as all members have left", groupId);
        } else {
            // One query (was one query per remaining member).
            boolean hasAdmin = groupMemberRepository.existsByGroupIdAndRole(groupId, GroupRole.ADMIN);
            if (!hasAdmin) {
                String newAdminId = remainingMembers.get(0);
                groupMemberRepository.findByGroupIdAndUserId(groupId, newAdminId).ifPresent(m -> {
                    m.setRole(GroupRole.ADMIN);
                    groupMemberRepository.save(m);
                    log.info("Promoted user {} to ADMIN of group [{}] as previous admin left", newAdminId, groupId);
                });
            }
        }
    }

    @Override
    @Transactional
    public GroupDto updateGroup(String groupId, UpdateGroupRequest request, String currentUserId) {
        String actorId = UserIdNormaliser.normalise(currentUserId);

        boolean isAdmin = groupMemberRepository.existsByGroupIdAndUserIdAndRole(groupId, actorId, GroupRole.ADMIN);
        if (!isAdmin) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only administrators can update group settings");
        }

        ChatGroup group = groupRepository.findById(groupId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Group not found"));

        if (request.getName() != null && !request.getName().trim().isEmpty()) {
            group.setName(request.getName().trim());
        }
        if (request.getDescription() != null) {
            group.setDescription(request.getDescription().trim());
        }
        if (request.getGroupImage() != null) {
            group.setGroupImageUrl(avatarStorage.applyChange(request.getGroupImage(), group.getGroupImageUrl()));
        }

        ChatGroup updated = groupRepository.save(group);
        groupInfoCache.evict(groupId); // a rename shows in push titles at once
        log.info("Group [{}] updated by admin {}", groupId, actorId);

        return enrichGroupDto(groupMapper.toDto(updated), updated);
    }

    @Override
    public List<UserDto> getEligibleCandidates(String groupId, String currentUserId) {
        String actorId = UserIdNormaliser.normalise(currentUserId);

        if (!groupMemberRepository.existsByGroupIdAndUserId(groupId, actorId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "You are not a member of this group");
        }

        // Friends with no block in either direction, resolved in bulk (was a block check, i.e.
        // three queries, per friend).
        List<UserDto> unblockedFriends = connectionService.getUnblockedFriends(actorId);

        Set<String> currentMemberIds = new HashSet<>(groupMemberRepository.findUserIdsByGroupId(groupId));

        return unblockedFriends.stream()
                .filter(friend -> friend.getNumber() != null && !currentMemberIds.contains(UserIdNormaliser.normalise(friend.getNumber())))
                .collect(Collectors.toList());
    }

    @Override
    public Page<ChatMessageDto> getGroupMessages(String groupId, int page, int size, String currentUserId) {
        String actorId = UserIdNormaliser.normalise(currentUserId);

        if (!groupMemberRepository.existsByGroupIdAndUserId(groupId, actorId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "You are not a member of this group");
        }

        Page<ChatMessage> messages = messageRepository.findGroupChatHistory(groupId, actorId,
                // Bounded: a client must not be able to request an entire history in one go.
                PageRequest.of(Math.max(0, page), Math.min(Math.max(1, size), 100)));
        return messages.map(chatMessageMapper::toDto);
    }

    @Override
    @Transactional
    public int clearGroupChatForUser(String groupId, String currentUserId) {
        String actorId = UserIdNormaliser.normalise(currentUserId);
        if (actorId == null || actorId.isBlank()) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "User is not authenticated");
        }
        if (!groupMemberRepository.existsByGroupIdAndUserId(groupId, actorId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "You are not a member of this group");
        }
        int hidden = messageRepository.hideGroupConversationForUser(actorId, groupId);
        log.info("Group chat [{}] cleared for user [{}]: {} messages hidden", groupId, actorId, hidden);
        return hidden;
    }

    /**
     * Enriches GroupMemberDto items with member names and profile images from UserRepository.
     */
    private GroupDto enrichGroupDto(GroupDto dto, ChatGroup group) {
        if (dto.getMembers() == null || dto.getMembers().isEmpty()) {
            return dto;
        }
        return enrichGroupDto(dto, loadMemberUsers(Collections.singletonList(group)));
    }

    /**
     * Loads the user records for every member of the given groups with a single query, keyed by
     * both the stored number and its normalised (last-10-digit) form.
     */
    private Map<String, User> loadMemberUsers(Collection<ChatGroup> groups) {
        Set<String> searchNumbers = new HashSet<>();
        for (ChatGroup group : groups) {
            for (GroupMember member : group.getMembers()) {
                String m = member.getUserId();
                searchNumbers.add(m);
                searchNumbers.add("+91" + m);
                searchNumbers.add("91" + m);
                searchNumbers.add("+" + m);
            }
        }

        Map<String, User> userMap = new HashMap<>();
        if (searchNumbers.isEmpty()) {
            return userMap;
        }
        for (User u : userRepository.findAllById(searchNumbers)) {
            userMap.put(UserIdNormaliser.normalise(u.getNumber()), u);
            userMap.put(u.getNumber(), u);
        }
        return userMap;
    }

    private GroupDto enrichGroupDto(GroupDto dto, Map<String, User> userMap) {
        if (dto.getMembers() == null || dto.getMembers().isEmpty()) {
            return dto;
        }

        for (GroupMemberDto memberDto : dto.getMembers()) {
            String norm = UserIdNormaliser.normalise(memberDto.getUserId());
            User user = userMap.get(norm);
            if (user == null) {
                user = userMap.get(memberDto.getUserId());
            }
            if (user != null) {
                memberDto.setName(user.getName());
                memberDto.setProfileImage(user.getProfileImageUrl());
            }
        }

        dto.setMemberCount(dto.getMembers().size());
        return dto;
    }
}
