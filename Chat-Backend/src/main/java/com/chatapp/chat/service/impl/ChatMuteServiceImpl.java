package com.chatapp.chat.service.impl;

import com.chatapp.chat.dto.MuteRequestDto;
import com.chatapp.chat.dto.MuteStatusDto;
import com.chatapp.chat.entity.ChatMute;
import com.chatapp.chat.repository.ChatMuteRepository;
import com.chatapp.chat.service.ChatMuteService;
import com.chatapp.chat.util.UserIdNormaliser;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.Optional;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
public class ChatMuteServiceImpl implements ChatMuteService {

    private final ChatMuteRepository chatMuteRepository;

    /**
     * mutedUntil is stored as server-local time. Clients compare it with the phone's clock, so send
     * an absolute instant ("...Z"): a zone-less value was read in the phone's time zone and made
     * mutes look expired early (or late) whenever server and phone time zones differ.
     */
    private static String toIsoInstant(LocalDateTime value) {
        return value == null ? null : value.atZone(ZoneId.systemDefault()).toInstant().toString();
    }

    private String normalizeIdentifier(String id) {
        if (id == null) return "";
        String trimmed = id.trim();
        // If it looks like a phone number, normalize it (strip +, spaces, country code)
        if (trimmed.matches(".*\\d{7,}.*") && !trimmed.contains("-")) {
            return UserIdNormaliser.normalise(trimmed);
        }
        return trimmed;
    }

    @Override
    @Transactional
    public MuteStatusDto muteChat(String userId, MuteRequestDto request) {
        String effectiveUserId = (userId != null && !userId.isBlank()) ? userId : request.getUserId();
        if (effectiveUserId == null || effectiveUserId.isBlank() || request.getTargetId() == null || request.getTargetId().isBlank()) {
            throw new IllegalArgumentException("User ID and Target ID are required for muting chat");
        }

        String normUserId = normalizeIdentifier(effectiveUserId);
        String normTargetId = normalizeIdentifier(request.getTargetId());
        String duration = (request.getDuration() != null) ? request.getDuration().trim().toUpperCase() : "EIGHT_HOURS";

        LocalDateTime now = LocalDateTime.now();
        LocalDateTime mutedUntil;

        switch (duration) {
            case "ONE_WEEK":
            case "1_WEEK":
                mutedUntil = now.plusDays(7);
                break;
            case "ALWAYS":
            case "INDEFINITE":
                mutedUntil = null;
                break;
            case "EIGHT_HOURS":
            case "8_HOURS":
            default:
                mutedUntil = now.plusHours(8);
                break;
        }

        Optional<ChatMute> existing = chatMuteRepository.findByUserIdAndTargetId(normUserId, normTargetId);
        ChatMute chatMute;
        if (existing.isPresent()) {
            chatMute = existing.get();
            chatMute.setMutedUntil(mutedUntil);
        } else {
            chatMute = ChatMute.builder()
                    .userId(normUserId)
                    .targetId(normTargetId)
                    .mutedUntil(mutedUntil)
                    .build();
        }

        chatMuteRepository.save(chatMute);
        log.info("Chat muted by user [{}] for target [{}] until [{}]", normUserId, normTargetId, mutedUntil);

        return MuteStatusDto.builder()
                .targetId(request.getTargetId())
                .isMuted(true)
                .mutedUntil(toIsoInstant(mutedUntil))
                .build();
    }

    @Override
    @Transactional
    public MuteStatusDto unmuteChat(String userId, String targetId) {
        if (userId == null || targetId == null) {
            throw new IllegalArgumentException("User ID and Target ID are required to unmute chat");
        }

        String normUserId = normalizeIdentifier(userId);
        String normTargetId = normalizeIdentifier(targetId);

        chatMuteRepository.deleteByUserIdAndTargetId(normUserId, normTargetId);
        log.info("Chat unmuted by user [{}] for target [{}]", normUserId, normTargetId);

        return MuteStatusDto.builder()
                .targetId(targetId)
                .isMuted(false)
                .mutedUntil(null)
                .build();
    }

    @Override
    @Transactional(readOnly = true)
    public boolean isMuted(String userId, String targetId) {
        if (userId == null || targetId == null) {
            return false;
        }
        String normUserId = normalizeIdentifier(userId);
        String normTargetId = normalizeIdentifier(targetId);

        return chatMuteRepository.isMuted(normUserId, normTargetId, LocalDateTime.now());
    }

    @Override
    @Transactional(readOnly = true)
    public MuteStatusDto getMuteStatus(String userId, String targetId) {
        if (userId == null || targetId == null) {
            return MuteStatusDto.builder().targetId(targetId).isMuted(false).build();
        }

        String normUserId = normalizeIdentifier(userId);
        String normTargetId = normalizeIdentifier(targetId);

        Optional<ChatMute> muteOpt = chatMuteRepository.findByUserIdAndTargetId(normUserId, normTargetId);
        if (muteOpt.isEmpty()) {
            return MuteStatusDto.builder().targetId(targetId).isMuted(false).build();
        }

        ChatMute mute = muteOpt.get();
        boolean active = mute.getMutedUntil() == null || mute.getMutedUntil().isAfter(LocalDateTime.now());

        return MuteStatusDto.builder()
                .targetId(targetId)
                .isMuted(active)
                .mutedUntil(toIsoInstant(mute.getMutedUntil()))
                .build();
    }

    @Override
    @Transactional(readOnly = true)
    public List<MuteStatusDto> getActiveMutes(String userId) {
        if (userId == null || userId.isBlank()) {
            return List.of();
        }

        String normUserId = normalizeIdentifier(userId);
        return chatMuteRepository.findActiveMutesByUserId(normUserId, LocalDateTime.now()).stream()
                .map(cm -> MuteStatusDto.builder()
                        .targetId(cm.getTargetId())
                        .isMuted(true)
                        .mutedUntil(toIsoInstant(cm.getMutedUntil()))
                        .build())
                .collect(Collectors.toList());
    }
}

