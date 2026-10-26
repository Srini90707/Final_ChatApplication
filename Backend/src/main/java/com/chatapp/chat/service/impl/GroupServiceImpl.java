package com.chatapp.chat.service.impl;

import com.chatapp.chat.dto.*;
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
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.*;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class GroupServiceImpl implements GroupService {

    private final ChatGroupRepository groupRepository;
    private final GroupMemberRepository groupMemberRepository;
    private final ChatMessageRepository messageRepository;
    private final UserRepository userRepository;
    private final ConnectionService connectionService;
    private final GroupMapper groupMapper;
    private final ChatMessageMapper chatMessageMapper;

    @Override
    @Transactional
    public GroupDto createGroup(CreateGroupRequest request, String currentUserId) {
        String actorId = UserIdNormaliser.normalise(currentUserId);

        if (request.getName() == null || request.getName().trim().isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Group name is required");
        }

        // 1. Filter and normalize invited member IDs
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

        // 2. CRUCIAL GATEKEEPER: Ensure every invited member is an ACCEPTED connection of the creator
        for (String memberPhone : memberPhoneSet) {
            boolean isConnected = connectionService.areUsersConnected(actorId, memberPhone);
            if (!isConnected) {
                log.warn("Blocked adding user {} to group: not an accepted connection of {}", memberPhone, actorId);
                throw new ResponseStatusException(
                        HttpStatus.FORBIDDEN,
                        "User " + memberPhone + " cannot be added. You can only add contacts with an ACCEPTED connection."
                );
            }
        }

        // 3. Build group entity
        ChatGroup group = ChatGroup.builder()
                .name(request.getName().trim())
                .description(request.getDescription() != null ? request.getDescription().trim() : null)
                .groupImage(request.getGroupImage())
                .creatorId(actorId)
                .build();

        // 4. Add creator as ADMIN
        GroupMember creatorMember = GroupMember.builder()
                .userId(actorId)
                .role(GroupRole.ADMIN)
                .build();
        group.addMember(creatorMember);

        // 5. Add accepted friends as MEMBER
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

        return groups.stream()
                .map(g -> {
                    GroupDto dto = groupMapper.toDto(g);
                    // Populate latest message preview
                    messageRepository.findFirstByGroupIdOrderByCreatedAtDesc(g.getId())
                            .ifPresent(latestMsg -> {
                                dto.setLastMessage(latestMsg.getContent());
                                dto.setLastMessageTime(latestMsg.getCreatedAt());
                            });
                    return enrichGroupDto(dto, g);
                })
                .collect(Collectors.toList());
    }

    @Override
    public GroupDto getGroupById(String groupId, String currentUserId) {
        String actorId = UserIdNormaliser.normalise(currentUserId);

        // Verify membership
        if (!groupMemberRepository.existsByGroupIdAndUserId(groupId, actorId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "You are not a member of this group");
        }

        ChatGroup group = groupRepository.findByIdWithMembers(groupId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Group not found"));

        GroupDto dto = groupMapper.toDto(group);
        messageRepository.findFirstByGroupIdOrderByCreatedAtDesc(groupId)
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

        // 1. Verify requester is an ADMIN of the group
        boolean isAdmin = groupMemberRepository.existsByGroupIdAndUserIdAndRole(groupId, actorId, GroupRole.ADMIN);
        if (!isAdmin) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only group administrators can add new members");
        }

        ChatGroup group = groupRepository.findByIdWithMembers(groupId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Group not found"));

        Set<String> existingMemberIds = group.getMembers().stream()
                .map(GroupMember::getUserId)
                .collect(Collectors.toSet());

        // 2. Validate and add new members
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

        // CRUCIAL GATEKEEPER: Ensure each added member is an ACCEPTED connection of the requester
        for (String memberPhone : toAdd) {
            boolean isConnected = connectionService.areUsersConnected(actorId, memberPhone);
            if (!isConnected) {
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

        // If not self-leaving, require ADMIN privileges
        if (!isSelfExit) {
            boolean isAdmin = groupMemberRepository.existsByGroupIdAndUserIdAndRole(groupId, actorId, GroupRole.ADMIN);
            if (!isAdmin) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only administrators can remove members from the group");
            }

            // Cannot kick the creator
            if (targetMember.getGroup().getCreatorId().equals(targetId)) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Cannot remove the group creator from the group");
            }
        }

        groupMemberRepository.deleteByGroupIdAndUserId(groupId, targetId);
        log.info("User {} {} group [{}]", targetId, isSelfExit ? "left" : "was removed from", groupId);

        // Clean up empty groups or promote new admin if no admins remain
        List<String> remainingMembers = groupMemberRepository.findUserIdsByGroupId(groupId);
        if (remainingMembers.isEmpty()) {
            groupRepository.deleteById(groupId);
            log.info("Group [{}] deleted as all members have left", groupId);
        } else {
            boolean hasAdmin = remainingMembers.stream()
                    .anyMatch(memberId -> groupMemberRepository.existsByGroupIdAndUserIdAndRole(groupId, memberId, GroupRole.ADMIN));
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
            group.setGroupImage(request.getGroupImage());
        }

        ChatGroup updated = groupRepository.save(group);
        log.info("Group [{}] updated by admin {}", groupId, actorId);

        return enrichGroupDto(groupMapper.toDto(updated), updated);
    }

    @Override
    public List<UserDto> getEligibleCandidates(String groupId, String currentUserId) {
        String actorId = UserIdNormaliser.normalise(currentUserId);

        // 1. Verify caller is a member
        if (!groupMemberRepository.existsByGroupIdAndUserId(groupId, actorId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "You are not a member of this group");
        }

        // 2. Fetch all ACCEPTED friends of current user
        List<UserDto> acceptedFriends = connectionService.getAcceptedFriends(actorId);

        // 3. Fetch existing members of this group
        Set<String> currentMemberIds = new HashSet<>(groupMemberRepository.findUserIdsByGroupId(groupId));

        // 4. Return only accepted friends who are NOT currently in the group
        return acceptedFriends.stream()
                .filter(friend -> friend.getNumber() != null && !currentMemberIds.contains(UserIdNormaliser.normalise(friend.getNumber())))
                .collect(Collectors.toList());
    }

    @Override
    public Page<ChatMessageDto> getGroupMessages(String groupId, int page, int size, String currentUserId) {
        String actorId = UserIdNormaliser.normalise(currentUserId);

        // Verify membership
        if (!groupMemberRepository.existsByGroupIdAndUserId(groupId, actorId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "You are not a member of this group");
        }

        Page<ChatMessage> messages = messageRepository.findGroupChatHistory(groupId, PageRequest.of(page, size));
        return messages.map(chatMessageMapper::toDto);
    }

    /**
     * Enriches GroupMemberDto items with member names and profile images from UserRepository.
     */
    private GroupDto enrichGroupDto(GroupDto dto, ChatGroup group) {
        if (dto.getMembers() == null || dto.getMembers().isEmpty()) {
            return dto;
        }

        Set<String> memberPhoneNumbers = group.getMembers().stream()
                .map(GroupMember::getUserId)
                .collect(Collectors.toSet());

        Set<String> searchNumbers = new HashSet<>();
        for (String m : memberPhoneNumbers) {
            searchNumbers.add(m);
            searchNumbers.add("+91" + m);
            searchNumbers.add("91" + m);
            searchNumbers.add("+" + m);
        }

        List<User> users = userRepository.findAllById(searchNumbers);
        Map<String, User> userMap = new HashMap<>();
        for (User u : users) {
            userMap.put(UserIdNormaliser.normalise(u.getNumber()), u);
            userMap.put(u.getNumber(), u);
        }

        for (GroupMemberDto memberDto : dto.getMembers()) {
            String norm = UserIdNormaliser.normalise(memberDto.getUserId());
            User user = userMap.get(norm);
            if (user == null) {
                user = userMap.get(memberDto.getUserId());
            }
            if (user != null) {
                memberDto.setName(user.getName());
                memberDto.setProfileImage(user.getProfileImage());
            }
        }

        dto.setMemberCount(dto.getMembers().size());
        return dto;
    }
}
