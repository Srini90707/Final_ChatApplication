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
     * Retrieve all groups that the specified user belongs to, ordered by latest update.
     */
    @Query("SELECT g FROM ChatGroup g JOIN g.members m WHERE m.userId = :userId ORDER BY g.updatedAt DESC")
    List<ChatGroup> findAllByMemberUserId(@Param("userId") String userId);

    /**
     * Fetch a group with its members loaded eagerly to avoid lazy loading issues.
     */
    @Query("SELECT g FROM ChatGroup g LEFT JOIN FETCH g.members WHERE g.id = :groupId")
    Optional<ChatGroup> findByIdWithMembers(@Param("groupId") String groupId);
}
