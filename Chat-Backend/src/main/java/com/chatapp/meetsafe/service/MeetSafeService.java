package com.chatapp.meetsafe.service;

import com.chatapp.meetsafe.dto.*;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

import java.util.Optional;

public interface MeetSafeService {

    /**
     * Initiates a new Meet Safe session with a trusted friend.
     */
    MeetSafeSessionDto startSession(String currentUserId, StartMeetSafeRequest request);

    /**
     * Ingests real-time GPS coordinate updates and broadcasts them to the live WebSocket topic.
     */
    MeetSafeSessionDto updateLocation(String currentUserId, String sessionId, UpdateLocationRequest request);

    /**
     * User confirms safety ("I'm Safe"), completing the session and notifying the friend.
     */
    MeetSafeSessionDto markSafe(String currentUserId, String sessionId);

    /**
     * Extends session duration by additional minutes.
     */
    MeetSafeSessionDto extendSession(String currentUserId, String sessionId, ExtendMeetSafeRequest request);

    /**
     * Manual panic button / SOS trigger escalating immediately to emergency status.
     */
    MeetSafeSessionDto triggerEmergency(String currentUserId, String sessionId);

    /**
     * Retrieves the current user's active session (as initiator or trusted friend).
     */
    Optional<MeetSafeSessionDto> getActiveSession(String currentUserId);

    /**
     * Retrieves session details by ID if the requester is an authorized participant.
     */
    MeetSafeSessionDto getSessionById(String currentUserId, String sessionId);

    /**
     * Cancels an active session.
     */
    MeetSafeSessionDto cancelSession(String currentUserId, String sessionId);

    /**
     * Retrieves paginated safety session history for the current user.
     */
    Page<MeetSafeSessionDto> getSessionHistory(String currentUserId, Pageable pageable);
}
