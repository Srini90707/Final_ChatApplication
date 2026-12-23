package com.chatapp.user.helper;

import com.chatapp.common.AfterCommit;
import com.chatapp.user.dto.ConnectionDto;
import com.chatapp.user.entity.User;
import com.chatapp.user.entity.UserConnection;
import com.chatapp.user.enums.ConnectionStatus;
import com.chatapp.user.exception.UserNotFoundException;
import com.chatapp.user.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Component;

import java.security.Principal;
import java.time.LocalDateTime;
import java.util.Map;
import java.util.Optional;

@Slf4j
@Component
@RequiredArgsConstructor
public class ConnectionHelper {

    private final UserRepository userRepository;
    private final SimpMessagingTemplate messagingTemplate;

    /**
     * Resolves the authenticated user ID from Spring Security's Principal,
     * falling back to the explicitly provided ID (for dev/testing).
     */
    public String resolveUserId(Principal principal, String fallbackId) {
        // The signed-in user always wins: a userId sent by the client is only a fallback for
        // unauthenticated calls (these endpoints require a token, so normally never). Preferring the
        // parameter let any user act as anyone else by passing another number.
        if (principal != null && principal.getName() != null && !principal.getName().isBlank()
                && !"anonymousUser".equalsIgnoreCase(principal.getName())) {
            return principal.getName().trim();
        }
        if (fallbackId != null && !fallbackId.isBlank()) {
            return fallbackId.trim();
        }
        throw new IllegalArgumentException("User identification is required");
    }

    /**
     * Extracts and sanitizes the target phone number from multiple possible sources:
     * path variable, query parameter, or request body.
     */
    public String resolveTargetNumber(String pathTarget, String paramTarget, Map<String, String> body) {
        if (pathTarget != null && !pathTarget.isBlank()) {
            return pathTarget.trim();
        }
        if (paramTarget != null && !paramTarget.isBlank()) {
            return paramTarget.trim();
        }
        if (body != null && body.containsKey("targetNumber")) {
            String val = body.get("targetNumber");
            if (val != null && !val.isBlank()) {
                return val.trim();
            }
        }
        throw new IllegalArgumentException("Target user number is required");
    }

    /**
     * Finds a user by phone or ID with formatting tolerance (leading +, spaces, last 10 digits).
     */
    public User findUserOrThrow(String identifier) {
        if (identifier == null || identifier.isBlank()) {
            throw new IllegalArgumentException("User identifier cannot be empty");
        }
        String clean = identifier.trim();
        Optional<User> userOpt = userRepository.findByPhoneNormalized(clean);
        if (userOpt.isPresent()) {
            return userOpt.get();
        }
        String digits = clean.replaceAll("\\D", "");
        if (!digits.isEmpty()) {
            Optional<User> digitMatch = userRepository.findByPhoneNormalized(digits);
            if (digitMatch.isPresent()) {
                return digitMatch.get();
            }
        }
        return userRepository.findById(clean)
                .orElseThrow(() -> new UserNotFoundException("User not found with phone/ID: " + identifier));
    }

    /**
     * Checks if two phone number strings identify the same phone number,
     * accounting for country codes or formatting.
     */
    public boolean isSamePhoneNumber(String numA, String numB) {
        if (numA == null || numB == null) return false;
        if (numA.equals(numB)) return true;
        String dA = numA.replaceAll("\\D", "");
        String dB = numB.replaceAll("\\D", "");
        if (!dA.isEmpty() && dA.equals(dB)) return true;
        if (dA.length() >= 10 && dB.length() >= 10 && dA.substring(dA.length() - 10).equals(dB.substring(dB.length() - 10))) {
            return true;
        }
        return false;
    }

    /**
     * Maps a UserConnection entity to a ConnectionDto with resolved sender and receiver details.
     */
    public ConnectionDto toDto(UserConnection connection, User sender, User receiver) {
        return ConnectionDto.builder()
                .id(connection.getId())
                .senderId(connection.getSenderId())
                .senderName(sender != null && sender.getName() != null && !sender.getName().isBlank() ? sender.getName() : "Contact")
                .senderProfileImage(sender != null ? sender.getProfileImageUrl() : null)
                .receiverId(connection.getReceiverId())
                .receiverName(receiver != null && receiver.getName() != null && !receiver.getName().isBlank() ? receiver.getName() : "Contact")
                .receiverProfileImage(receiver != null ? receiver.getProfileImageUrl() : null)
                .status(connection.getStatus())
                // A pending request shows when it was (re)sent: a request sent again after a decline
                // reuses the old row, whose created_at is the first request's date.
                .createdAt(connection.getStatus() == ConnectionStatus.PENDING && connection.getUpdatedAt() != null
                        ? connection.getUpdatedAt()
                        : connection.getCreatedAt() != null ? connection.getCreatedAt() : LocalDateTime.now())
                .updatedAt(connection.getUpdatedAt() != null ? connection.getUpdatedAt() : LocalDateTime.now())
                .build();
    }

    /**
     * Dispatches a real-time connection event to a user via WebSocket.
     */
    public void notifyUser(String recipientNumber, ConnectionDto dto) {
        if (recipientNumber == null || recipientNumber.isBlank()) return;

        // Sent only after the change is committed: clients re-read connection/block state when
        // they receive this event, and must see the new state, not the pre-commit one.
        AfterCommit.run(() -> {
            messagingTemplate.convertAndSendToUser(recipientNumber, "/queue/connections", dto);
            if (recipientNumber.startsWith("+")) {
                messagingTemplate.convertAndSendToUser(recipientNumber.substring(1), "/queue/connections", dto);
            } else {
                messagingTemplate.convertAndSendToUser("+" + recipientNumber, "/queue/connections", dto);
            }
        });
    }
}
