package com.chatapp.meetsafe.scheduler;

import com.chatapp.meetsafe.entity.MeetSafeSession;
import com.chatapp.meetsafe.enums.MeetSafeStatus;
import com.chatapp.meetsafe.helper.MeetSafeHelper;
import com.chatapp.meetsafe.repository.MeetSafeSessionRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.LocalDateTime;
import java.util.List;

/**
 * Background watchdog scheduler evaluating Meet Safe check-in prompts and emergency escalations.
 * Runs on a fixed 15-second interval.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class MeetSafeScheduler {

    private final MeetSafeSessionRepository repository;
    private final MeetSafeHelper helper;

    /**
     * Every 15 s: prompt users whose meeting time is up, then escalate those who missed the
     * 5-minute check-in window. Each transition is a conditional UPDATE, so a concurrent
     * "I'm safe" / extension always wins and each prompt or alert is sent exactly once.
     * A failure on one session is logged and never stops the others.
     */
    @Scheduled(fixedDelay = 15000)
    public void processWatchdogCheckins() {
        LocalDateTime now = LocalDateTime.now();

        for (MeetSafeSession candidate : repository.findDueForCheckinPrompt(MeetSafeStatus.ACTIVE, now)) {
            try {
                if (repository.markAwaitingCheckin(candidate.getId(), now) == 1) {
                    repository.findById(candidate.getId()).ifPresent(session -> {
                        helper.broadcastSessionUpdate(session);
                        helper.notifyUserCheckinPrompt(session);
                    });
                }
            } catch (Exception e) {
                log.error("Watchdog: check-in prompt failed for session [{}]: {}", candidate.getId(), e.getMessage());
            }
        }

        for (MeetSafeSession candidate : repository.findOverdueForEmergency(MeetSafeStatus.AWAITING_CHECKIN, now)) {
            try {
                if (repository.escalateToEmergency(candidate.getId(), now) == 1) {
                    repository.findById(candidate.getId()).ifPresent(session -> {
                        log.warn("Watchdog: missed check-in for session [{}], emergency alert sent.", session.getId());
                        helper.broadcastSessionUpdate(session);
                        String name = helper.findUser(session.getUserId()).map(u -> u.getName()).orElse(null);
                        helper.dispatchEmergencyAlert(session, name, false);
                    });
                }
            } catch (Exception e) {
                log.error("Watchdog: emergency escalation failed for session [{}]: {}", candidate.getId(), e.getMessage());
            }
        }
    }
}
