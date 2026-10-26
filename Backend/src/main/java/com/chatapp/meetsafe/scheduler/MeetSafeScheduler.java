package com.chatapp.meetsafe.scheduler;

import com.chatapp.meetsafe.dto.MeetSafeSessionDto;
import com.chatapp.meetsafe.entity.MeetSafeSession;
import com.chatapp.meetsafe.enums.MeetSafeStatus;
import com.chatapp.meetsafe.helper.MeetSafeHelper;
import com.chatapp.meetsafe.repository.MeetSafeSessionRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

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
     * 15-second background watchdog timer evaluating check-in prompts and emergency escalations.
     */
    @Scheduled(fixedDelay = 15000)
    @Transactional
    public void processWatchdogCheckins() {
        LocalDateTime now = LocalDateTime.now();

        // Phase 1: Meeting timer ended -> Trigger safety check-in prompt modal & notification
        List<MeetSafeSession> dueForPrompt = repository.findDueForCheckinPrompt(MeetSafeStatus.ACTIVE, now);
        for (MeetSafeSession session : dueForPrompt) {
            session.setStatus(MeetSafeStatus.AWAITING_CHECKIN);
            repository.save(session);

            MeetSafeSessionDto dto = helper.toEnrichedDto(session, session.getUserId());
            helper.broadcastSessionUpdate(session.getId(), dto);
            helper.notifyUserCheckinPrompt(session);
        }

        // Phase 2: 5-minute grace period expired without confirmation -> Emergency escalation
        List<MeetSafeSession> overdue = repository.findOverdueForEmergency(MeetSafeStatus.AWAITING_CHECKIN, now);
        for (MeetSafeSession session : overdue) {
            session.triggerEmergency();
            repository.save(session);
            log.warn("Watchdog: Missed check-in for session [{}]. Escalating to emergency!", session.getId());

            MeetSafeSessionDto dto = helper.toEnrichedDto(session, session.getUserId());
            helper.broadcastSessionUpdate(session.getId(), dto);
            helper.dispatchEmergencyAlert(session, dto.getUserName());
        }
    }
}
