package com.chatapp.notification.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

/**
 * Response payload describing the result of an admin broadcast push notification dispatch.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class BroadcastNotificationResponse {

    private boolean success;
    private String message;
    private int totalUsers;
    private int eligibleTokens;
    private int successCount;
    private int failureCount;
    private LocalDateTime sentAt;
}
