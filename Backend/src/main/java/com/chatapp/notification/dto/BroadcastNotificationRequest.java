package com.chatapp.notification.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.Map;

/**
 * Request payload for sending an admin broadcast push notification to all users.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class BroadcastNotificationRequest {

    @NotBlank(message = "Notification title is required")
    @Size(max = 120, message = "Title must not exceed 120 characters")
    private String title;

    @NotBlank(message = "Notification body is required")
    @Size(max = 1000, message = "Body must not exceed 1000 characters")
    @com.fasterxml.jackson.annotation.JsonAlias({"message", "content"})
    private String body;

    /**
     * Optional image URL to be displayed inside the rich push notification banner.
     */
    private String imageUrl;

    /**
     * Target audience filter: e.g. "ALL" (default), "ACTIVE_USERS", etc.
     */
    @Builder.Default
    private String target = "ALL";

    /**
     * Optional arbitrary key-value custom data dictionary (e.g. screen navigation, click action).
     */
    private Map<String, String> data;
}
