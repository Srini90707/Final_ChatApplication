package com.chatapp.websocket.repository;

import com.chatapp.websocket.entity.ChatMessage;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

@Repository
public interface ChatMessageRepository extends JpaRepository<ChatMessage, String> {

    @Query("""
        SELECT m FROM ChatMessage m
        WHERE ((m.senderId = :user1 AND m.receiverId = :user2)
           OR (m.senderId = :user2 AND m.receiverId = :user1))
          AND (m.deletedByUsers IS NULL OR m.deletedByUsers NOT LIKE CONCAT('%,', :user1, ',%'))
    """)
    Page<ChatMessage> findChatHistory(@Param("user1") String user1,
                                      @Param("user2") String user2,
                                      Pageable pageable);

    /**
     * Retrieve paginated chat history for a specific group.
     */
    @Query("SELECT m FROM ChatMessage m WHERE m.groupId = :groupId ORDER BY m.createdAt DESC")
    Page<ChatMessage> findGroupChatHistory(@Param("groupId") String groupId, Pageable pageable);

    /**
     * Retrieve the latest message in a group for conversation preview.
     */
    java.util.Optional<ChatMessage> findFirstByGroupIdOrderByCreatedAtDesc(String groupId);

    java.util.Optional<ChatMessage> findBySenderIdAndClientMessageId(String senderId, String clientMessageId);

    @org.springframework.data.jpa.repository.Modifying
    @org.springframework.transaction.annotation.Transactional
    @Query("""
        UPDATE ChatMessage m
        SET m.status = 'READ'
        WHERE (m.senderId = :senderId OR m.senderId LIKE CONCAT('%', :senderId))
          AND (m.receiverId = :receiverId OR m.receiverId LIKE CONCAT('%', :receiverId))
          AND (m.status IS NULL OR m.status != 'READ')
    """)
    int markMessagesAsRead(@Param("senderId") String senderId, @Param("receiverId") String receiverId);
}
