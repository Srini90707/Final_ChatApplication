package com.chatapp.meetsafe.service.impl;

import com.chatapp.chat.util.UserIdNormaliser;
import com.chatapp.meetsafe.dto.*;
import com.chatapp.meetsafe.entity.MeetSafeSession;
import com.chatapp.meetsafe.enums.MeetSafeStatus;
import com.chatapp.meetsafe.helper.MeetSafeHelper;
import com.chatapp.meetsafe.mapper.MeetSafeMapper;
import com.chatapp.meetsafe.repository.MeetSafeSessionRepository;
import com.chatapp.meetsafe.service.MeetSafeService;
import com.chatapp.user.entity.User;
import com.chatapp.user.repository.UserConnectionRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

/**
 * Production-ready implementation of MeetSafeService.
 * Focuses purely on high-level business workflow orchestration while delegating
 * user profile resolution, authorization checks, and real-time messaging to MeetSafeHelper.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class MeetSafeServiceImpl implements MeetSafeService {

    private final MeetSafeSessionRepository repository;
    private final MeetSafeMapper mapper;
    private final MeetSafeHelper helper;
    private final UserConnectionRepository connectionRepository;

    /** A session still in progress: a user may only run one of these at a time. */
    private static final List<MeetSafeStatus> OPEN_STATUSES =
            List.of(MeetSafeStatus.ACTIVE, MeetSafeStatus.AWAITING_CHECKIN, MeetSafeStatus.EMERGENCY_ALERT);

    @Override
    @Transactional
    public MeetSafeSessionDto startSession(String currentUserId, StartMeetSafeRequest request) {
        String initiatorId = UserIdNormaliser.normalise(currentUserId);
        String friendId = UserIdNormaliser.normalise(request.getTrustedFriendId());

        if (initiatorId.equalsIgnoreCase(friendId)) {
            throw new IllegalArgumentException("You cannot select yourself as a trusted friend.");
        }

        User friend = helper.findUserOrThrow(friendId);
        User initiator = helper.findUserOrThrow(initiatorId);

        // Only an accepted (and therefore unblocked) contact may receive your live location and alerts.
        if (!isTrustedContact(initiator.getNumber(), friend.getNumber())) {
            throw new SecurityException("You can only choose one of your contacts as your trusted friend.");
        }

        // An unresolved emergency also counts: starting a new session must not hide it.
        if (repository.existsByUserIdAndStatusIn(initiatorId, OPEN_STATUSES)) {
            throw new IllegalStateException("You already have an active Meet Safe session in progress.");
        }

        MeetSafeSession session = mapper.toEntity(request);
        session.setUserId(initiatorId);
        session.setTrustedFriendId(friendId);
        session.setStartedAt(LocalDateTime.now());
        session.setCheckinExpectedAt(session.getStartedAt().plusMinutes(request.getDurationMinutes()));
        session.setCheckinDeadline(session.getCheckinExpectedAt().plusMinutes(5));

        MeetSafeSession saved = repository.save(session);
        log.info("Meet Safe session started: [{}] by initiator {} with friend {}", saved.getId(), initiatorId, friendId);

        MeetSafeSessionDto dto = helper.toEnrichedDto(saved, initiatorId, initiator, friend);
        helper.broadcastSessionUpdate(saved);
        helper.notifySessionStarted(saved, dto.getUserName());

        return dto;
    }

    /** An accepted connection in any stored number format, with no block in either direction. */
    private boolean isTrustedContact(String a, String b) {
        String a10 = last10(a), b10 = last10(b);
        boolean accepted = connectionRepository.findAllBetweenUsersFlexible(a, b, a10, b10).stream()
                .anyMatch(c -> c.getStatus() == com.chatapp.user.enums.ConnectionStatus.ACCEPTED);
        return accepted && !connectionRepository.isBlockedBetween(a, b);
    }

    private static String last10(String n) {
        String d = n == null ? "" : n.replaceAll("\\D", "");
        return d.length() > 10 ? d.substring(d.length() - 10) : d;
    }

    @Override
    @Transactional
    public MeetSafeSessionDto updateLocation(String currentUserId, String sessionId, UpdateLocationRequest request) {
        String actorId = UserIdNormaliser.normalise(currentUserId);
        MeetSafeSession session = helper.findSessionForUpdateOrThrow(sessionId);

        helper.validateInitiator(session, actorId);
        helper.validateActive(session);

        session.setLastLatitude(request.getLatitude());
        session.setLastLongitude(request.getLongitude());
        if (request.getAccuracy() != null) {
            session.setLastAccuracy(request.getAccuracy());
        }
        if (request.getBatteryLevel() != null) {
            session.setBatteryLevel(request.getBatteryLevel());
        }

        MeetSafeSession updated = repository.save(session);
        MeetSafeSessionDto dto = helper.toEnrichedDto(updated, actorId);
        helper.broadcastSessionUpdate(updated);

        return dto;
    }

    @Override
    @Transactional
    public MeetSafeSessionDto markSafe(String currentUserId, String sessionId) {
        String actorId = UserIdNormaliser.normalise(currentUserId);
        MeetSafeSession session = helper.findSessionForUpdateOrThrow(sessionId);

        helper.validateInitiator(session, actorId);
        helper.validateActive(session);

        session.markSafe();
        MeetSafeSession updated = repository.save(session);
        log.info("Meet Safe session [{}] safely completed by initiator {}", sessionId, actorId);

        MeetSafeSessionDto dto = helper.toEnrichedDto(updated, actorId);
        helper.broadcastSessionUpdate(updated);
        helper.notifyMarkedSafe(session, dto.getUserName());

        return dto;
    }

    @Override
    @Transactional
    public MeetSafeSessionDto extendSession(String currentUserId, String sessionId, ExtendMeetSafeRequest request) {
        String actorId = UserIdNormaliser.normalise(currentUserId);
        MeetSafeSession session = helper.findSessionForUpdateOrThrow(sessionId);

        helper.validateInitiator(session, actorId);
        helper.validateActive(session);
        if (session.isEmergency()) {
            throw new IllegalStateException("An emergency alert is active. Confirm you are safe instead of extending.");
        }

        session.extendDuration(request.getAdditionalMinutes());
        MeetSafeSession updated = repository.save(session);
        log.info("Meet Safe session [{}] extended by {} minutes", sessionId, request.getAdditionalMinutes());

        MeetSafeSessionDto dto = helper.toEnrichedDto(updated, actorId);
        helper.broadcastSessionUpdate(updated);
        helper.notifySessionExtended(session, dto.getUserName(), request.getAdditionalMinutes());

        return dto;
    }

    @Override
    @Transactional
    public MeetSafeSessionDto triggerEmergency(String currentUserId, String sessionId) {
        String actorId = UserIdNormaliser.normalise(currentUserId);
        MeetSafeSession session = helper.findSessionForUpdateOrThrow(sessionId);

        helper.validateParticipant(session, actorId);
        helper.validateActive(session);

        session.triggerEmergency();
        MeetSafeSession updated = repository.save(session);
        log.warn("EMERGENCY triggered for Meet Safe session [{}] by participant {}", sessionId, actorId);

        MeetSafeSessionDto dto = helper.toEnrichedDto(updated, actorId);
        helper.broadcastSessionUpdate(updated);
        if (dto.getIsInitiator() != null && dto.getIsInitiator()) {
            helper.dispatchEmergencyAlert(session, dto.getUserName(), true);
        } else {
            // The trusted friend raised it: tell the person being protected (the friend already knows).
            helper.notifyEmergencyRaisedByFriend(session, dto.getTrustedFriendName());
        }

        return dto;
    }

    @Override
    @Transactional(readOnly = true)
    public Optional<MeetSafeSessionDto> getActiveSession(String currentUserId) {
        String actorId = UserIdNormaliser.normalise(currentUserId);
        List<MeetSafeSession> active = repository.findActiveForUserOrFriend(
                actorId,
                List.of(MeetSafeStatus.ACTIVE, MeetSafeStatus.AWAITING_CHECKIN, MeetSafeStatus.EMERGENCY_ALERT)
        );

        return active.isEmpty() ? Optional.empty() : Optional.of(helper.toEnrichedDto(active.get(0), actorId));
    }

    @Override
    @Transactional(readOnly = true)
    public MeetSafeSessionDto getSessionById(String currentUserId, String sessionId) {
        String actorId = UserIdNormaliser.normalise(currentUserId);
        MeetSafeSession session = helper.findSessionOrThrow(sessionId);
        helper.validateParticipant(session, actorId);

        return helper.toEnrichedDto(session, actorId);
    }

    @Override
    @Transactional
    public MeetSafeSessionDto cancelSession(String currentUserId, String sessionId) {
        String actorId = UserIdNormaliser.normalise(currentUserId);
        MeetSafeSession session = helper.findSessionForUpdateOrThrow(sessionId);

        helper.validateInitiator(session, actorId);
        helper.validateActive(session);

        session.setStatus(MeetSafeStatus.CANCELLED);
        session.setEndedAt(LocalDateTime.now());
        MeetSafeSession updated = repository.save(session);

        MeetSafeSessionDto dto = helper.toEnrichedDto(updated, actorId);
        helper.broadcastSessionUpdate(updated);
        helper.notifySessionCancelled(updated, dto.getUserName());

        return dto;
    }

    @Override
    @Transactional(readOnly = true)
    public Page<MeetSafeSessionDto> getSessionHistory(String currentUserId, Pageable pageable) {
        String actorId = UserIdNormaliser.normalise(currentUserId);
        return repository.findByUserIdOrTrustedFriendIdOrderByStartedAtDesc(actorId, actorId, pageable)
                .map(s -> helper.toEnrichedDto(s, actorId));
    }
}
