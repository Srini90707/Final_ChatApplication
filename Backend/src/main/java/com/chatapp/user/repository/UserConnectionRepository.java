package com.chatapp.user.repository;

import com.chatapp.user.entity.UserConnection;
import com.chatapp.user.enums.ConnectionStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface UserConnectionRepository extends JpaRepository<UserConnection, String> {

    // Find connection in a specific direction
    Optional<UserConnection> findBySenderIdAndReceiverId(String senderId, String receiverId);

    // Find connection between two users in either direction
    @Query("SELECT c FROM UserConnection c WHERE " +
           "(c.senderId = :userA AND c.receiverId = :userB) OR " +
           "(c.senderId = :userB AND c.receiverId = :userA)")
    Optional<UserConnection> findBetweenUsers(@Param("userA") String userA, @Param("userB") String userB);

    // Check if two users have an ACCEPTED connection
    @Query("SELECT CASE WHEN COUNT(c) > 0 THEN TRUE ELSE FALSE END FROM UserConnection c WHERE " +
           "c.status = com.chatapp.user.enums.ConnectionStatus.ACCEPTED AND (" +
           "(c.senderId = :userA AND c.receiverId = :userB) OR " +
           "(c.senderId = :userB AND c.receiverId = :userA))")
    boolean areConnected(@Param("userA") String userA, @Param("userB") String userB);

    // List all ACCEPTED connections involving this user
    @Query("SELECT c FROM UserConnection c WHERE " +
           "c.status = com.chatapp.user.enums.ConnectionStatus.ACCEPTED AND " +
           "(c.senderId = :userId OR c.receiverId = :userId) " +
           "ORDER BY c.updatedAt DESC")
    List<UserConnection> findAllAcceptedForUser(@Param("userId") String userId);

    // List incoming pending requests sent to this user
    List<UserConnection> findByReceiverIdAndStatusOrderByCreatedAtDesc(String receiverId, ConnectionStatus status);

    // List outgoing pending requests sent by this user
    List<UserConnection> findBySenderIdAndStatusOrderByCreatedAtDesc(String senderId, ConnectionStatus status);

    // Count pending incoming requests (for notification badge)
    long countByReceiverIdAndStatus(String receiverId, ConnectionStatus status);

    // Find all connections (pending, accepted, etc.) for a user (used by Discover People)
    @Query("SELECT c FROM UserConnection c WHERE c.senderId = :userId OR c.receiverId = :userId")
    List<UserConnection> findAllForUser(@Param("userId") String userId);
}
