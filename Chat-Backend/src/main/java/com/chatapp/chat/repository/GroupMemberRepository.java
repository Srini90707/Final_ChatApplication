package com.chatapp.chat.repository;

import com.chatapp.chat.entity.GroupMember;
import com.chatapp.chat.enums.GroupRole;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface GroupMemberRepository extends JpaRepository<GroupMember, String> {

    /**
     * Check if a user is an active member of the specified group.
     */
    boolean existsByGroupIdAndUserId(String groupId, String userId);

    /**
     * Check if a user has a specific role (e.g. ADMIN) in the specified group.
     */
    boolean existsByGroupIdAndUserIdAndRole(String groupId, String userId, GroupRole role);

    /**
     * Check if any member of the group has the given role (one query, whatever the group size).
     */
    boolean existsByGroupIdAndRole(String groupId, GroupRole role);

    /**
     * Retrieve the membership record for a specific user in a group.
     */
    Optional<GroupMember> findByGroupIdAndUserId(String groupId, String userId);

    /**
     * Retrieve all member phone numbers in a group.
     */
    @Query("SELECT m.userId FROM GroupMember m WHERE m.group.id = :groupId")
    List<String> findUserIdsByGroupId(@Param("groupId") String groupId);

    /**
     * Remove a member from a group.
     */
    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("DELETE FROM GroupMember m WHERE m.group.id = :groupId AND m.userId = :userId")
    void deleteByGroupIdAndUserId(@Param("groupId") String groupId, @Param("userId") String userId);
}
