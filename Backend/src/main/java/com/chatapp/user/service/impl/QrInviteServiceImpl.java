package com.chatapp.user.service.impl;

import com.chatapp.notification.service.PushNotificationService;
import com.chatapp.user.dto.ConnectionDto;
import com.chatapp.user.dto.QrClaimResponseDto;
import com.chatapp.user.dto.QrTokenDto;
import com.chatapp.user.entity.QrInviteToken;
import com.chatapp.user.entity.User;
import com.chatapp.user.entity.UserConnection;
import com.chatapp.user.enums.ConnectionStatus;
import com.chatapp.user.helper.QrInviteHelper;
import com.chatapp.user.mapper.QrTokenMapper;
import com.chatapp.user.repository.QrInviteTokenRepository;
import com.chatapp.user.repository.UserConnectionRepository;
import com.chatapp.user.service.QrInviteService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Optional;

@Slf4j
@Service
@RequiredArgsConstructor
@Transactional
public class QrInviteServiceImpl implements QrInviteService {

    private final QrInviteTokenRepository qrTokenRepository;
    private final UserConnectionRepository connectionRepository;
    private final QrTokenMapper qrTokenMapper;
    private final PushNotificationService pushNotificationService;
    private final QrInviteHelper qrInviteHelper;

    @Override
    public QrTokenDto getOrCreateActiveToken(String userId) {
        User user = qrInviteHelper.findUserOrThrow(userId);

        QrInviteToken token = qrTokenRepository
                .findFirstByUserIdAndRevokedFalseOrderByCreatedAtDesc(user.getNumber())
                .filter(QrInviteToken::isValid)
                .orElseGet(() -> {
                    qrTokenRepository.revokeAllActiveForUser(user.getNumber());
                    return qrTokenRepository.save(qrInviteHelper.createNewTokenEntity(user.getNumber(), true));
                });

        return qrTokenMapper.toDto(token);
    }

    @Override
    public QrTokenDto regenerateToken(String userId) {
        User user = qrInviteHelper.findUserOrThrow(userId);

        boolean instantConnect = qrTokenRepository
                .findFirstByUserIdAndRevokedFalseOrderByCreatedAtDesc(user.getNumber())
                .map(QrInviteToken::isInstantConnect)
                .orElse(true);

        qrTokenRepository.revokeAllActiveForUser(user.getNumber());
        QrInviteToken newToken = qrTokenRepository.save(qrInviteHelper.createNewTokenEntity(user.getNumber(), instantConnect));
        log.info("Regenerated active QR token for user: {}", user.getNumber());

        return qrTokenMapper.toDto(newToken);
    }

    @Override
    public QrTokenDto updateQrSettings(String userId, boolean instantConnect) {
        User user = qrInviteHelper.findUserOrThrow(userId);

        QrInviteToken token = qrTokenRepository
                .findFirstByUserIdAndRevokedFalseOrderByCreatedAtDesc(user.getNumber())
                .filter(QrInviteToken::isValid)
                .orElseGet(() -> qrInviteHelper.createNewTokenEntity(user.getNumber(), instantConnect));

        token.setInstantConnect(instantConnect);
        return qrTokenMapper.toDto(qrTokenRepository.save(token));
    }

    @Override
    public QrClaimResponseDto claimQrToken(String scannerUserId, String token) {
        User scanner = qrInviteHelper.findUserOrThrow(scannerUserId);

        QrInviteToken qrToken = qrTokenRepository.findByToken(token != null ? token.trim() : "")
                .orElseThrow(() -> new IllegalArgumentException("Invalid QR code"));

        if (!qrToken.isValid()) {
            throw new IllegalStateException("This QR code has expired or been revoked");
        }

        User targetUser = qrInviteHelper.findUserOrThrow(qrToken.getUserId());
        if (scanner.getNumber().equals(targetUser.getNumber())) {
            throw new IllegalArgumentException("You cannot connect with your own QR code");
        }

        Optional<UserConnection> existingOpt = connectionRepository.findBetweenUsers(
                scanner.getNumber(), targetUser.getNumber()
        );

        if (existingOpt.isPresent()) {
            UserConnection existing = existingOpt.get();
            if (existing.getStatus() == ConnectionStatus.BLOCKED) {
                throw new IllegalStateException("Unable to connect with this user");
            }
            if (existing.getStatus() == ConnectionStatus.ACCEPTED) {
                return qrInviteHelper.buildClaimResponse("ALREADY_CONNECTED", existing.getId(), targetUser, qrToken.isInstantConnect(),
                        "You are already connected with " + targetUser.getName());
            }
            if (!qrToken.isInstantConnect() && existing.getStatus() == ConnectionStatus.PENDING) {
                return qrInviteHelper.buildClaimResponse("REQUEST_SENT", existing.getId(), targetUser, false,
                        "Connection request is already pending approval");
            }
        }

        boolean isInstant = qrToken.isInstantConnect();
        ConnectionStatus status = isInstant ? ConnectionStatus.ACCEPTED : ConnectionStatus.PENDING;

        UserConnection connection = existingOpt.orElseGet(() -> UserConnection.builder().build());
        connection.setSenderId(scanner.getNumber());
        connection.setReceiverId(targetUser.getNumber());
        connection.setStatus(status);
        connection = connectionRepository.save(connection);

        // Real-time WebSocket sync for both users
        ConnectionDto dto = qrInviteHelper.toConnectionDto(connection, scanner, targetUser);
        qrInviteHelper.notifyUser(targetUser.getNumber(), dto);
        qrInviteHelper.notifyUser(scanner.getNumber(), dto);

        // Push notification to target user
        String notifTitle = isInstant ? "New Connection!" : "New Chat Request";
        String notifBody = isInstant
                ? scanner.getName() + " connected with you via QR Code."
                : scanner.getName() + " sent you a connection request.";
        pushNotificationService.sendConnectionNotification(
                targetUser.getNumber(), notifTitle, notifBody, isInstant ? "QR_CONNECTED" : "QR_REQUEST", scanner.getNumber()
        );

        String claimStatus = isInstant ? "CONNECTED" : "REQUEST_SENT";
        String message = isInstant
                ? "Connected instantly with " + targetUser.getName() + "!"
                : "Connection request sent to " + targetUser.getName();

        return qrInviteHelper.buildClaimResponse(claimStatus, connection.getId(), targetUser, isInstant, message);
    }

    @Override
    public void revokeActiveToken(String userId) {
        User user = qrInviteHelper.findUserOrThrow(userId);
        qrTokenRepository.revokeAllActiveForUser(user.getNumber());
    }
}
