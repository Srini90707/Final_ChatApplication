package com.chatapp.user.repository;

import com.chatapp.user.entity.UserConnection;
import com.chatapp.user.enums.ConnectionStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

/**
 * Phone numbers are stored in mixed formats ("+91XXXXXXXXXX" / "XXXXXXXXXX"), so lookups also
 * compare the last 10 digits. That comparison is written as {@code RIGHT(col, 10) = :last10}
 * (served by the idx_user_connections_*_right10 expression indexes) instead of the former
 * {@code LIKE %:last10%}, whose leading wildcard forced a full table scan on every friends list,
 * Discover load, block check and message send.
 */
@Repository
public interface UserConnectionRepository extends JpaRepository<UserConnection, String> {

    Optional<UserConnection> findBySenderIdAndReceiverId(String senderId, String receiverId);

    @Query("SELECT c FROM UserConnection c WHERE " +
           "(c.senderId = :userA AND c.receiverId = :userB) OR " +
           "(c.senderId = :userB AND c.receiverId = :userA)")
    Optional<UserConnection> findBetweenUsers(@Param("userA") String userA, @Param("userB") String userB);

    /**
     * Every connection row between two users in either direction, tolerating number formats.
     * Most relevant first: a BLOCKED row, then ACCEPTED, then the most recently updated.
     */
    @Query("SELECT c FROM UserConnection c WHERE " +
           "(c.senderId = :userA AND c.receiverId = :userB) OR " +
           "(c.senderId = :userB AND c.receiverId = :userA) OR " +
           "(RIGHT(c.senderId, 10) = :uA10 AND RIGHT(c.receiverId, 10) = :uB10) OR " +
           "(RIGHT(c.senderId, 10) = :uB10 AND RIGHT(c.receiverId, 10) = :uA10) " +
           "ORDER BY CASE " +
           "  WHEN c.status = com.chatapp.user.enums.ConnectionStatus.BLOCKED THEN 0 " +
           "  WHEN c.status = com.chatapp.user.enums.ConnectionStatus.ACCEPTED THEN 1 " +
           "  ELSE 2 END, c.updatedAt DESC")
    List<UserConnection> findAllBetweenUsersFlexible(
            @Param("userA") String userA,
            @Param("userB") String userB,
            @Param("uA10") String uA10,
            @Param("uB10") String uB10
    );

    /**
     * The connection between two users. Returns the most relevant row when the pair has more
     * than one (e.g. requests sent in both directions, or the same pair stored under two number
     * formats). The former single-result query threw IncorrectResultSizeDataAccessException in
     * that case, so block, unblock and block-status requests for such a pair failed with a 500.
     */
    default Optional<UserConnection> findBetweenUsersFlexible(String userA, String userB) {
        String dA = userA != null ? userA.replaceAll("\\D", "") : "";
        String dB = userB != null ? userB.replaceAll("\\D", "") : "";
        String uA10 = dA.length() >= 10 ? dA.substring(dA.length() - 10) : dA;
        String uB10 = dB.length() >= 10 ? dB.substring(dB.length() - 10) : dB;
        return findAllBetweenUsersFlexible(userA, userB, uA10, uB10).stream().findFirst();
    }

    @Query("SELECT CASE WHEN COUNT(c) > 0 THEN TRUE ELSE FALSE END FROM UserConnection c WHERE " +
           "c.status = com.chatapp.user.enums.ConnectionStatus.ACCEPTED AND (" +
           "(c.senderId = :userA AND c.receiverId = :userB) OR " +
           "(c.senderId = :userB AND c.receiverId = :userA))")
    boolean areConnected(@Param("userA") String userA, @Param("userB") String userB);

    @Query("SELECT c FROM UserConnection c WHERE " +
           "(c.status = com.chatapp.user.enums.ConnectionStatus.ACCEPTED OR c.status = com.chatapp.user.enums.ConnectionStatus.BLOCKED) AND " +
           "(c.senderId = :userId OR c.receiverId = :userId OR RIGHT(c.senderId, 10) = :last10 OR RIGHT(c.receiverId, 10) = :last10) " +
           "ORDER BY c.updatedAt DESC")
    List<UserConnection> findAllActiveForUser(@Param("userId") String userId, @Param("last10") String last10);

    default List<UserConnection> findAllActiveForUser(String userId) {
        String digits = userId != null ? userId.replaceAll("\\D", "") : "";
        String last10 = digits.length() >= 10 ? digits.substring(digits.length() - 10) : digits;
        return findAllActiveForUser(userId, last10);
    }

    @Query("SELECT c FROM UserConnection c WHERE " +
           "c.status = com.chatapp.user.enums.ConnectionStatus.ACCEPTED AND " +
           "(c.senderId = :userId OR c.receiverId = :userId) " +
           "ORDER BY c.updatedAt DESC")
    List<UserConnection> findAllAcceptedForUser(@Param("userId") String userId);

    List<UserConnection> findByReceiverIdAndStatusOrderByCreatedAtDesc(String receiverId, ConnectionStatus status);

    List<UserConnection> findBySenderIdAndStatusOrderByCreatedAtDesc(String senderId, ConnectionStatus status);

    long countByReceiverIdAndStatus(String receiverId, ConnectionStatus status);

    @Query("SELECT c FROM UserConnection c WHERE " +
           "c.senderId = :userId OR c.receiverId = :userId OR " +
           "c.senderId = :digits OR c.receiverId = :digits OR " +
           "RIGHT(c.senderId, 10) = :last10 OR RIGHT(c.receiverId, 10) = :last10")
    List<UserConnection> findAllForUser(
            @Param("userId") String userId,
            @Param("digits") String digits,
            @Param("last10") String last10
    );

    default List<UserConnection> findAllForUser(String userId) {
        String digits = userId != null ? userId.replaceAll("\\D", "") : "";
        String last10 = digits.length() >= 10 ? digits.substring(digits.length() - 10) : digits;
        return findAllForUser(userId, digits, last10);
    }

    @Query("SELECT c FROM UserConnection c WHERE " +
           "c.status = com.chatapp.user.enums.ConnectionStatus.BLOCKED AND " +
           "(c.senderId = :userId OR RIGHT(c.senderId, 10) = :last10) " +
           "ORDER BY c.updatedAt DESC")
    List<UserConnection> findBlockedBySenderId(
            @Param("userId") String userId,
            @Param("last10") String last10
    );

    default List<UserConnection> findBlockedBySenderId(String userId) {
        String digits = userId != null ? userId.replaceAll("\\D", "") : "";
        String last10 = digits.length() >= 10 ? digits.substring(digits.length() - 10) : digits;
        return findBlockedBySenderId(userId, last10);
    }

    @Query("SELECT CASE WHEN COUNT(c) > 0 THEN TRUE ELSE FALSE END FROM UserConnection c WHERE " +
           "c.status = com.chatapp.user.enums.ConnectionStatus.BLOCKED AND (" +
           "(c.senderId = :userA AND c.receiverId = :userB) OR " +
           "(c.senderId = :userB AND c.receiverId = :userA) OR " +
           "(RIGHT(c.senderId, 10) = :uA10 AND RIGHT(c.receiverId, 10) = :uB10) OR " +
           "(RIGHT(c.senderId, 10) = :uB10 AND RIGHT(c.receiverId, 10) = :uA10))")
    boolean isBlockedBetween(
            @Param("userA") String userA,
            @Param("userB") String userB,
            @Param("uA10") String uA10,
            @Param("uB10") String uB10
    );

    default boolean isBlockedBetween(String userA, String userB) {
        String dA = userA != null ? userA.replaceAll("\\D", "") : "";
        String dB = userB != null ? userB.replaceAll("\\D", "") : "";
        String uA10 = dA.length() >= 10 ? dA.substring(dA.length() - 10) : dA;
        String uB10 = dB.length() >= 10 ? dB.substring(dB.length() - 10) : dB;
        return isBlockedBetween(userA, userB, uA10, uB10);
    }
}
