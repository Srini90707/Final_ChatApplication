package com.chatapp.user.service;

import com.chatapp.user.dto.ConnectionDto;
import com.chatapp.user.dto.DiscoverUserDto;
import com.chatapp.user.dto.UserDto;

import java.util.List;

public interface ConnectionService {

    /**
     * Send a new chat/connection request to target user.
     */
    ConnectionDto sendConnectionRequest(String senderId, String targetNumber);

    /**
     * Accept an incoming connection request.
     */
    ConnectionDto acceptConnectionRequest(String currentUserId, String connectionId);

    /**
     * Reject an incoming connection request.
     */
    ConnectionDto rejectConnectionRequest(String currentUserId, String connectionId);

    /**
     * Cancel an outgoing request or unfriend/remove an existing connection.
     */
    void removeConnection(String currentUserId, String targetNumber);

    /**
     * Get all ACCEPTED connected friends (populates the Main Chats screen).
     */
    List<UserDto> getAcceptedFriends(String currentUserId);

    /**
     * Get incoming pending requests awaiting current user's approval.
     */
    List<ConnectionDto> getIncomingPendingRequests(String currentUserId);

    /**
     * Get outgoing pending requests sent by current user waiting for others.
     */
    List<ConnectionDto> getOutgoingPendingRequests(String currentUserId);

    /**
     * Count incoming pending requests for badge indicator.
     */
    long getPendingRequestCount(String currentUserId);

    /**
     * Get all registered users for the "Discover People" screen with relationship statuses.
     */
    List<DiscoverUserDto> getDiscoverUsers(String currentUserId);

    com.chatapp.user.dto.DiscoverPageDto getDiscoverPage(String currentUserId, String query, int page, int size);

    /**
     * Fast gatekeeper check: Are two users connected friends?
     */
    boolean areUsersConnected(String userA, String userB);

    /**
     * Normalised (last-10-digit) ids of everyone with an ACCEPTED connection to the user, in one
     * query. The bulk form of {@link #areUsersConnected} for checking many users at once.
     */
    java.util.Set<String> getAcceptedPartnerIds(String userId);

    /**
     * Accepted friends with no block in either direction, in the order of
     * {@link #getAcceptedFriends}. The bulk form of filtering that list with {@link #isBlocked}.
     */
    List<UserDto> getUnblockedFriends(String currentUserId);

    /**
     * Block a target user.
     */
    ConnectionDto blockUser(String currentUserId, String targetNumber);

    /**
     * Unblock a target user.
     */
    ConnectionDto unblockUser(String currentUserId, String targetNumber);

    /**
     * List all users blocked by the current user.
     */
    List<UserDto> getBlockedUsers(String currentUserId);

    /**
     * Check if either user has blocked the other.
     */
    boolean isBlocked(String userA, String userB);

    /**
     * Get detailed mutual block status between two users.
     */
    com.chatapp.user.dto.BlockStatusDto getBlockStatus(String currentUserId, String targetNumber);
}
