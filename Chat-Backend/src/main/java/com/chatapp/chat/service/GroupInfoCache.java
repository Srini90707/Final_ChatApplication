package com.chatapp.chat.service;

import java.util.List;

import org.springframework.stereotype.Component;

import com.chatapp.chat.entity.ChatGroup;
import com.chatapp.chat.repository.ChatGroupRepository;
import com.chatapp.chat.repository.GroupMemberRepository;
import com.chatapp.common.AfterCommit;
import com.chatapp.common.TtlCache;

import lombok.RequiredArgsConstructor;

/**
 * Group member lists and names, cached for message fan-out.
 *
 * Every group message, edit, reaction and delete needs the group's member ids, and every group push
 * needs its name. Both change only when members are added or removed or the group is renamed,
 * which is far rarer than messages, so they are served from memory instead of the database.
 *
 * Not used for access control: membership checks (who may send, read or subscribe) still query the
 * database, so a cache can never let a removed member back in.
 *
 * {@link #evict} must be called by every change to a group's members or name. It evicts at once
 * and again after the transaction commits, so a read that overlaps the change cannot leave the
 * old value cached.
 */
@Component
@RequiredArgsConstructor
public class GroupInfoCache {

    /** Safety net only: changes are evicted explicitly. */
    private static final long TTL_MILLIS = 5 * 60_000;
    private static final int MAX_GROUPS = 10_000;

    private final GroupMemberRepository groupMemberRepository;
    private final ChatGroupRepository groupRepository;

    private final TtlCache<String, List<String>> memberIds = new TtlCache<>(TTL_MILLIS, MAX_GROUPS);
    private final TtlCache<String, String> names = new TtlCache<>(TTL_MILLIS, MAX_GROUPS);

    /** Member ids (normalised) of the group, as {@code findUserIdsByGroupId} returns them. */
    public List<String> memberIds(String groupId) {
        return memberIds.get(groupId, id -> List.copyOf(groupMemberRepository.findUserIdsByGroupId(id)))
                .orElse(List.of());
    }

    /** The group's name, or null when the group does not exist. */
    public String name(String groupId) {
        return names.get(groupId, id -> groupRepository.findById(id).map(ChatGroup::getName).orElse(null))
                .orElse(null);
    }

    public void evict(String groupId) {
        if (groupId == null) {
            return;
        }
        evictNow(groupId);
        AfterCommit.run(() -> evictNow(groupId));
    }

    private void evictNow(String groupId) {
        memberIds.evict(groupId);
        names.evict(groupId);
    }
}
