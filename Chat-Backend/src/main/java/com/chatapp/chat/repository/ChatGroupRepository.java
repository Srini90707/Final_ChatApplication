package com.chatapp.chat.repository;

import com.chatapp.chat.entity.ChatGroup;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface ChatGroupRepository extends JpaRepository<ChatGroup, String> {

    /**
     * Retrieve all groups that the specified user belongs to, ordered by latest update, with
     * every group's full member list fetched in the same query. The members are read for each
     * group in the list (count, names, photos); left lazy they cost one extra query per group.
     * The membership filter is a subquery so the fetch join still loads all members, not only
     * the matching one.
     */
    @Query("SELECT DISTINCT g FROM ChatGroup g LEFT JOIN FETCH g.members "
            + "WHERE g.id IN (SELECT m.group.id FROM GroupMember m WHERE m.userId = :userId) "
            + "ORDER BY g.updatedAt DESC")
    List<ChatGroup> findAllByMemberUserId(@Param("userId") String userId);

    /**
     * Moves the group to the top of its members' lists after a new message: one UPDATE, instead of
     * loading the group row and saving it back on every group message.
     */
    @org.springframework.data.jpa.repository.Modifying
    @Query("UPDATE ChatGroup g SET g.updatedAt = :now WHERE g.id = :groupId")
    int touchUpdatedAt(@Param("groupId") String groupId, @Param("now") java.time.LocalDateTime now);

    /**
     * Fetch a group with its members loaded eagerly to avoid lazy loading issues.
     */
    @Query("SELECT g FROM ChatGroup g LEFT JOIN FETCH g.members WHERE g.id = :groupId")
    Optional<ChatGroup> findByIdWithMembers(@Param("groupId") String groupId);
}
