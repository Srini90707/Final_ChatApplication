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

    /**
     * Fast gatekeeper check: Are two users connected friends?
     */
    boolean areUsersConnected(String userA, String userB);
}
