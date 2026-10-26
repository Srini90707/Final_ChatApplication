package com.chatapp.meetsafe.entity;

import com.chatapp.meetsafe.enums.MeetSafeStatus;
import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.UpdateTimestamp;

import java.time.LocalDateTime;

@Entity
@Table(name = "meet_safe_sessions", indexes = {
    @Index(name = "idx_meetsafe_user", columnList = "user_id, status"),
    @Index(name = "idx_meetsafe_friend", columnList = "trusted_friend_id, status"),
    @Index(name = "idx_meetsafe_status_deadline", columnList = "status, checkin_deadline")
})
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class MeetSafeSession {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private String id;

    /**
     * The initiator phone number / user ID who is attending the meeting.
     */
    @Column(name = "user_id", nullable = false, length = 32)
    private String userId;

    /**
     * The trusted friend phone number / user ID receiving live tracking and safety alerts.
     */
    @Column(name = "trusted_friend_id", nullable = false, length = 32)
    private String trustedFriendId;

    /**
     * Current lifecycle state of the safety session.
     */
    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 24)
    @Builder.Default
    private MeetSafeStatus status = MeetSafeStatus.ACTIVE;

    /**
     * Planned duration of the meeting in minutes (e.g. 30, 60, 120).
     */
    @Column(name = "duration_minutes", nullable = false)
    private Integer durationMinutes;

    /**
     * Optional note describing the meeting (e.g. "Meeting Sarah at Starbucks").
     */
    @Column(name = "note", length = 255)
    private String note;

    /**
     * When the Meet Safe session commenced.
     */
    @Column(name = "started_at", nullable = false)
    private LocalDateTime startedAt;

    /**
     * The timestamp when the meeting timer ends and the safety prompt is triggered.
     */
    @Column(name = "checkin_expected_at", nullable = false)
    private LocalDateTime checkinExpectedAt;

    /**
     * Hard cut-off timestamp (checkinExpectedAt + 5 min grace period) before emergency escalation.
     */
    @Column(name = "checkin_deadline", nullable = false)
    private LocalDateTime checkinDeadline;

    /**
     * Most recent latitude recorded for the user.
     */
    @Column(name = "last_latitude")
    private Double lastLatitude;

    /**
     * Most recent longitude recorded for the user.
     */
    @Column(name = "last_longitude")
    private Double lastLongitude;

    /**
     * Accuracy radius of the latest coordinates in meters.
     */
    @Column(name = "last_accuracy")
    private Double lastAccuracy;

    /**
     * Battery percentage of the user's phone (0-100) at last location ping.
     */
    @Column(name = "battery_level")
    private Integer batteryLevel;

    /**
     * Flag indicating whether emergency alerts have been dispatched to the trusted friend.
     */
    @Column(name = "emergency_triggered", nullable = false)
    @Builder.Default
    private boolean emergencyTriggered = false;

    /**
     * When the emergency alert was dispatched.
     */
    @Column(name = "emergency_triggered_at")
    private LocalDateTime emergencyTriggeredAt;

    /**
     * When the session was safely completed or cancelled.
     */
    @Column(name = "ended_at")
    private LocalDateTime endedAt;

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @UpdateTimestamp
    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt;

    // --- Domain Helper Methods ---

    public boolean isActive() {
        return this.status == MeetSafeStatus.ACTIVE;
    }

    public boolean isAwaitingCheckin() {
        return this.status == MeetSafeStatus.AWAITING_CHECKIN;
    }

    public boolean isEmergency() {
        return this.status == MeetSafeStatus.EMERGENCY_ALERT;
    }

    public boolean isEnded() {
        return this.status == MeetSafeStatus.COMPLETED || this.status == MeetSafeStatus.CANCELLED;
    }

    /**
     * Safely marks the session as completed by the user.
     */
    public void markSafe() {
        this.status = MeetSafeStatus.COMPLETED;
        this.endedAt = LocalDateTime.now();
    }

    /**
     * Escalates session to emergency status.
     */
    public void triggerEmergency() {
        this.status = MeetSafeStatus.EMERGENCY_ALERT;
        this.emergencyTriggered = true;
        this.emergencyTriggeredAt = LocalDateTime.now();
    }

    /**
     * Extends the session duration by additional minutes.
     */
    public void extendDuration(int additionalMinutes) {
        this.durationMinutes += additionalMinutes;
        this.checkinExpectedAt = this.checkinExpectedAt.plusMinutes(additionalMinutes);
        this.checkinDeadline = this.checkinExpectedAt.plusMinutes(5);
        if (this.status == MeetSafeStatus.AWAITING_CHECKIN) {
            this.status = MeetSafeStatus.ACTIVE;
        }
    }
}
