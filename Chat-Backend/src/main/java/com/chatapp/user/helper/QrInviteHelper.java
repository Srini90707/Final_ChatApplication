package com.chatapp.user.helper;

import com.chatapp.common.AfterCommit;
import com.chatapp.user.dto.ConnectionDto;
import com.chatapp.user.dto.QrClaimResponseDto;
import com.chatapp.user.entity.QrInviteToken;
import com.chatapp.user.entity.User;
import com.chatapp.user.entity.UserConnection;
import com.chatapp.user.exception.UserNotFoundException;
import com.chatapp.user.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Component;

import java.security.Principal;
import java.security.SecureRandom;
import java.time.LocalDateTime;
import java.util.Base64;

@Component
@RequiredArgsConstructor
public class QrInviteHelper {

    private static final int DEFAULT_EXPIRY_DAYS = 30;
    private static final int TOKEN_BYTE_LENGTH = 32;
    private static final SecureRandom SECURE_RANDOM = new SecureRandom();

    private final UserRepository userRepository;
    private final SimpMessagingTemplate messagingTemplate;

    /**
     * Resolves the authenticated user ID from Spring Security's Principal,
     * falling back to the explicitly provided ID (for dev/offline testing).
     */
    public String resolveUserId(Principal principal, String fallbackId) {
        if (fallbackId != null && !fallbackId.isBlank()) {
            return fallbackId.trim();
        }
        if (principal != null && !"anonymousUser".equalsIgnoreCase(principal.getName()) && !principal.getName().isBlank()) {
            return principal.getName().trim();
        }
        throw new IllegalArgumentException("User ID is required");
    }

    public User findUserOrThrow(String identifier) {
        return userRepository.findByPhoneNormalized(identifier)
                .orElseThrow(() -> new UserNotFoundException("User not found: " + identifier));
    }

    public QrInviteToken createNewTokenEntity(String userNumber, boolean instantConnect) {
        return QrInviteToken.builder()
                .userId(userNumber)
                .token(generateSecureToken())
                .instantConnect(instantConnect)
                .revoked(false)
                .expiresAt(LocalDateTime.now().plusDays(DEFAULT_EXPIRY_DAYS))
                .build();
    }

    public String generateSecureToken() {
        byte[] randomBytes = new byte[TOKEN_BYTE_LENGTH];
        SECURE_RANDOM.nextBytes(randomBytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(randomBytes);
    }

    public QrClaimResponseDto buildClaimResponse(String status, String connectionId, User target,
                                                  boolean instantConnect, String message) {
        return QrClaimResponseDto.builder()
                .status(status)
                .connectionId(connectionId)
                .targetUserId(target.getNumber())
                .targetUserName(target.getName())
                .targetProfileImage(target.getProfileImageUrl())
                .instantConnect(instantConnect)
                .message(message)
                .build();
    }

    public ConnectionDto toConnectionDto(UserConnection connection, User sender, User receiver) {
        return ConnectionDto.builder()
                .id(connection.getId())
                .senderId(connection.getSenderId())
                .senderName(sender != null && sender.getName() != null && !sender.getName().isBlank() ? sender.getName() : "Contact")
                .senderProfileImage(sender != null ? sender.getProfileImageUrl() : null)
                .receiverId(connection.getReceiverId())
                .receiverName(receiver != null && receiver.getName() != null && !receiver.getName().isBlank() ? receiver.getName() : "Contact")
                .receiverProfileImage(receiver != null ? receiver.getProfileImageUrl() : null)
                .status(connection.getStatus())
                .createdAt(connection.getCreatedAt() != null ? connection.getCreatedAt() : LocalDateTime.now())
                .updatedAt(connection.getUpdatedAt() != null ? connection.getUpdatedAt() : LocalDateTime.now())
                .build();
    }

    public void notifyUser(String recipientNumber, ConnectionDto dto) {
        if (recipientNumber == null || recipientNumber.isBlank()) return;

        // After commit: recipients re-read their connections when this event arrives.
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
