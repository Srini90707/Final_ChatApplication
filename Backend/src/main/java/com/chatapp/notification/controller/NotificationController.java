package com.chatapp.notification.controller;

import com.chatapp.notification.dto.BroadcastNotificationRequest;
import com.chatapp.notification.dto.BroadcastNotificationResponse;
import com.chatapp.notification.service.PushNotificationService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDateTime;
import java.util.*;
import java.util.concurrent.ConcurrentLinkedDeque;

@Slf4j
@RestController
@RequiredArgsConstructor
public class NotificationController {

    private final PushNotificationService pushNotificationService;

    // Cache of recent broadcasts for admin history viewing
    private final Deque<Map<String, Object>> recentBroadcasts = new ConcurrentLinkedDeque<>();

    /**
     * Send broadcast push notification to every registered user device.
     * Mapped to both "/api/admin/notifications" (Admin Console) and "/notifications/broadcast".
     */
    @PostMapping({"/api/admin/notifications", "/notifications/broadcast"})
    public ResponseEntity<Map<String, Object>> sendBroadcast(
            @Valid @RequestBody BroadcastNotificationRequest request) {

        log.info("Admin broadcast requested: title='{}', target='{}'", request.getTitle(), request.getTarget());

        BroadcastNotificationResponse result = pushNotificationService.sendBroadcastNotification(request);

        // Record to recent broadcast history
        Map<String, Object> record = new LinkedHashMap<>();
        record.put("id", UUID.randomUUID().toString());
        record.put("title", request.getTitle());
        record.put("body", request.getBody());
        record.put("target", request.getTarget() != null ? request.getTarget() : "ALL");
        record.put("sentAt", result.getSentAt() != null ? result.getSentAt().toString() : LocalDateTime.now().toString());
        record.put("sentBy", "Super Admin");
        record.put("deliveredCount", result.getSuccessCount());
        record.put("readCount", 0);
        record.put("recipientsCount", result.getEligibleTokens());
        record.put("status", result.isSuccess() ? "SENT" : "FAILED");
        record.put("successCount", result.getSuccessCount());
        record.put("failureCount", result.getFailureCount());

        recentBroadcasts.addFirst(record);
        if (recentBroadcasts.size() > 50) {
            recentBroadcasts.removeLast();
        }

        // Return wrapped ApiResponse compatible with both REST clients and Admin Panel
        Map<String, Object> response = new LinkedHashMap<>();
        response.put("success", true);
        response.put("message", result.getMessage());
        response.put("data", record);
        response.put("stats", result);
        response.put("timestamp", LocalDateTime.now().toString());

        return ResponseEntity.ok(response);
    }

    /**
     * Get list of recent broadcast notifications dispatched by Admin.
     */
    @GetMapping({"/api/admin/notifications", "/notifications/history"})
    public ResponseEntity<Map<String, Object>> getBroadcastHistory() {
        Map<String, Object> response = new LinkedHashMap<>();
        response.put("success", true);
        response.put("data", new ArrayList<>(recentBroadcasts));
        response.put("total", recentBroadcasts.size());
        response.put("timestamp", LocalDateTime.now().toString());

        return ResponseEntity.ok(response);
    }
}
