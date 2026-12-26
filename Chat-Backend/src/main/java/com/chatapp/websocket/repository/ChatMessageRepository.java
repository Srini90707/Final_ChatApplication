package com.chatapp.websocket.repository;

import com.chatapp.websocket.entity.ChatMessage;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

import java.util.Collection;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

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
     * Same filter as {@link #findChatHistory} but returns a plain list, so Spring Data does not
     * issue the extra {@code SELECT COUNT(*)} that a {@link Page} requires. Callers pass the
     * sort/limit through the {@link Pageable}.
     */
    @Query("""
        SELECT m FROM ChatMessage m
        WHERE ((m.senderId = :user1 AND m.receiverId = :user2)
           OR (m.senderId = :user2 AND m.receiverId = :user1))
          AND (m.deletedByUsers IS NULL OR m.deletedByUsers NOT LIKE CONCAT('%,', :user1, ',%'))
    """)
    List<ChatMessage> findChatHistorySlice(@Param("user1") String user1,
                                           @Param("user2") String user2,
                                           Pageable pageable);

    /**
     * Paginated group history as seen by {@code viewer} (normalised id): messages the viewer
     * deleted for themselves, or removed by clearing the chat, are excluded.
     */
    @Query("""
        SELECT m FROM ChatMessage m
        WHERE m.groupId = :groupId
          AND (m.deletedByUsers IS NULL OR m.deletedByUsers NOT LIKE CONCAT('%,', :viewer, ',%'))
        ORDER BY m.createdAt DESC
    """)
    Page<ChatMessage> findGroupChatHistory(@Param("groupId") String groupId,
                                           @Param("viewer") String viewer,
                                           Pageable pageable);

    /**
     * Latest message of each given group that {@code viewer} can still see, in a single round trip
     * (PostgreSQL DISTINCT ON), for the group list previews.
     */
    @Query(value = """
        SELECT DISTINCT ON (m.group_id) m.*
        FROM chat_messages m
        WHERE m.group_id IN (:groupIds)
          AND (m.deleted_by_users IS NULL OR m.deleted_by_users NOT LIKE CONCAT('%,', :viewer, ',%'))
        ORDER BY m.group_id, m.created_at DESC
    """, nativeQuery = true)
    List<ChatMessage> findLatestMessagesForGroups(@Param("groupIds") Collection<String> groupIds,
                                                  @Param("viewer") String viewer);

    /**
     * Appends {@code ,viewer,} to deleted_by_users, in the same format as a single "delete for me".
     * Shared by the bulk "clear chat" updates below.
     */
    String APPEND_VIEWER_TO_DELETED_BY = """
        deleted_by_users = CASE
            WHEN deleted_by_users IS NULL OR deleted_by_users = '' THEN CONCAT(',', :viewer, ',')
            WHEN RIGHT(deleted_by_users, 1) = ',' THEN CONCAT(deleted_by_users, :viewer, ',')
            ELSE CONCAT(deleted_by_users, ',', :viewer, ',')
        END
    """;

    /**
     * "Clear chat" for one participant of a 1:1 conversation: hides every message currently in the
     * conversation from {@code viewer} only. The other participant's history is untouched, and
     * messages sent afterwards are visible again. Ids must be normalised (10 digits).
     * Served by idx_chat_messages_pair_created for both directions.
     *
     * @return number of messages hidden
     */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query(value = "UPDATE chat_messages SET " + APPEND_VIEWER_TO_DELETED_BY + """
        WHERE ((sender_id = :viewer AND receiver_id = :partner)
            OR (sender_id = :partner AND receiver_id = :viewer))
          AND group_id IS NULL
          AND (deleted_by_users IS NULL OR deleted_by_users NOT LIKE CONCAT('%,', :viewer, ',%'))
    """, nativeQuery = true)
    int hideDirectConversationForUser(@Param("viewer") String viewer, @Param("partner") String partner);

    /**
     * "Clear chat" of a group for one member: hides every message currently in the group from
     * {@code viewer} only. Served by idx_chat_messages_group_created.
     *
     * @return number of messages hidden
     */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query(value = "UPDATE chat_messages SET " + APPEND_VIEWER_TO_DELETED_BY + """
        WHERE group_id = :groupId
          AND (deleted_by_users IS NULL OR deleted_by_users NOT LIKE CONCAT('%,', :viewer, ',%'))
    """, nativeQuery = true)
    int hideGroupConversationForUser(@Param("viewer") String viewer, @Param("groupId") String groupId);

    /**
     * Latest visible 1:1 message for every conversation partner of {@code me} (accepted or blocked
     * connections, either direction), in one round trip. Powers conversation-list previews.
     *
     * Each direction is a separate {@code ORDER BY created_at DESC LIMIT 1} lookup so both are
     * served by {@code idx_chat_messages_pair_created (sender_id, receiver_id, created_at)} as a
     * backward index scan, independent of how many messages the conversation holds.
     * Messages are stored with normalised (10-digit) ids; {@code me} must be normalised too.
     */
    @Query(value = """
        WITH partners AS (
            SELECT DISTINCT CASE WHEN RIGHT(c.sender_id, 10) = :me THEN RIGHT(c.receiver_id, 10)
                                 ELSE RIGHT(c.sender_id, 10) END AS partner
            FROM user_connections c
            WHERE (RIGHT(c.sender_id, 10) = :me OR RIGHT(c.receiver_id, 10) = :me)
              AND c.status IN ('ACCEPTED', 'BLOCKED')
        )
        SELECT latest.*
        FROM partners p
        CROSS JOIN LATERAL (
            SELECT x.* FROM (
                (SELECT a.* FROM chat_messages a
                  WHERE a.sender_id = :me AND a.receiver_id = p.partner
                    AND (a.deleted_by_users IS NULL OR a.deleted_by_users NOT LIKE CONCAT('%,', :me, ',%'))
                  ORDER BY a.created_at DESC
                  LIMIT 1)
                UNION ALL
                (SELECT b.* FROM chat_messages b
                  WHERE b.sender_id = p.partner AND b.receiver_id = :me
                    AND (b.deleted_by_users IS NULL OR b.deleted_by_users NOT LIKE CONCAT('%,', :me, ',%'))
                  ORDER BY b.created_at DESC
                  LIMIT 1)
            ) x
            ORDER BY x.created_at DESC
            LIMIT 1
        ) latest
    """, nativeQuery = true)
    List<ChatMessage> findLatestDirectMessagesForUser(@Param("me") String me);

    Optional<ChatMessage> findBySenderIdAndClientMessageId(String senderId, String clientMessageId);

    /**
     * Original read-receipt update. Kept for identifiers that are not exactly 10 digits.
     * Note: the leading-wildcard LIKE cannot use an index, so prefer {@link #markMessagesAsReadFast}.
     */
    @Modifying
    @Transactional
    @Query("""
        UPDATE ChatMessage m
        SET m.status = 'READ'
        WHERE (m.senderId = :senderId OR m.senderId LIKE CONCAT('%', :senderId))
          AND (m.receiverId = :receiverId OR m.receiverId LIKE CONCAT('%', :receiverId))
          AND (m.status IS NULL OR m.status != 'READ')
    """)
    int markMessagesAsRead(@Param("senderId") String senderId, @Param("receiverId") String receiverId);

    /**
     * Index-friendly equivalent of {@link #markMessagesAsRead} for 10-digit identifiers.
     * For a digits-only value {@code s} of length 10, {@code col = s OR col LIKE '%' || s}
     * is exactly {@code RIGHT(col, 10) = s}, which is served by the expression index
     * {@code idx_chat_messages_right10_pair}.
     */
    @Modifying
    @Transactional
    @Query("""
        UPDATE ChatMessage m
        SET m.status = 'READ'
        WHERE RIGHT(m.receiverId, 10) = :receiverId
          AND RIGHT(m.senderId, 10) = :senderId
          AND (m.status IS NULL OR m.status != 'READ')
    """)
    int markMessagesAsReadFast(@Param("senderId") String senderId, @Param("receiverId") String receiverId);

    /**
     * Admin dashboard: messages per calendar day since {@code from}, as [LocalDate, Long] rows.
     * Served by idx_chat_messages_created (a range scan over the period only).
     */
    @Query("SELECT CAST(m.createdAt AS LocalDate), COUNT(m) FROM ChatMessage m WHERE m.createdAt >= :from "
            + "GROUP BY CAST(m.createdAt AS LocalDate)")
    List<Object[]> countMessagesPerDay(@Param("from") LocalDateTime from);
}
