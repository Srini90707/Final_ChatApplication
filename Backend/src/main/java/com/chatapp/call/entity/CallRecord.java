package com.chatapp.call.entity;

import jakarta.persistence.*;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

@Entity
@Table(name = "call_records", indexes = {
        @Index(name = "idx_call_receiver_status", columnList = "receiver_id, status"),
        @Index(name = "idx_call_caller_status", columnList = "caller_id, status")
})
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class CallRecord {

    @Id
    @Column(name = "id", length = 36, nullable = false)
    private String id;

    @Column(name = "caller_id", length = 32, nullable = false)
    private String callerId;

    @Column(name = "caller_name", length = 128)
    private String callerName;

    @Column(name = "receiver_id", length = 32, nullable = false)
    private String receiverId;

    @Column(name = "receiver_name", length = 128)
    private String receiverName;

    @Column(name = "call_type", length = 16, nullable = false)
    private String callType;

    @Column(name = "channel_name", length = 64, nullable = false)
    private String channelName;

    @Column(name = "agora_app_id", length = 64)
    private String agoraAppId;

    @Column(name = "caller_token", length = 512)
    private String callerToken;

    @Column(name = "receiver_token", length = 512)
    private String receiverToken;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", length = 20, nullable = false)
    private CallStatus status;

    @Column(name = "started_at", nullable = false)
    private LocalDateTime startedAt;

    @Column(name = "answered_at")
    private LocalDateTime answeredAt;

    @Column(name = "ended_at")
    private LocalDateTime endedAt;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt;
}
