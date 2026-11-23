package com.chatapp.meetsafe.dto;

import com.chatapp.meetsafe.enums.MeetSafeStatus;
import lombok.*;

import java.time.LocalDateTime;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class MeetSafeSessionDto {

    private String id;

    private String userId;

    private String userName;

    private byte[] userProfileImage;

    private String trustedFriendId;

    private String trustedFriendName;

    private byte[] trustedFriendProfileImage;

    private MeetSafeStatus status;

    private Integer durationMinutes;

    private String note;

    private LocalDateTime startedAt;

    private LocalDateTime checkinExpectedAt;

    private LocalDateTime checkinDeadline;

    /**
     * Seconds remaining until check-in expected time (negative if passed).
     */
    private Long secondsRemaining;

    private Double lastLatitude;

    private Double lastLongitude;

    private Double lastAccuracy;

    private Integer batteryLevel;

    private boolean emergencyTriggered;

    private LocalDateTime emergencyTriggeredAt;

    private LocalDateTime endedAt;

    private LocalDateTime createdAt;

    private LocalDateTime updatedAt;

    /**
     * True if the viewing authenticated user is the one who initiated the meeting.
     */
    private Boolean isInitiator;
}
