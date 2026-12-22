package com.chatapp.meetsafe.repository;

import com.chatapp.meetsafe.entity.MeetSafeSession;
import com.chatapp.meetsafe.enums.MeetSafeStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

@Repository
public interface MeetSafeSessionRepository extends JpaRepository<MeetSafeSession, String> {

    /**
     * Finds the latest active session for a meeting initiator using indexed single-result query.
     */
    Optional<MeetSafeSession> findFirstByUserIdAndStatusInOrderByStartedAtDesc(
            String userId,
            Collection<MeetSafeStatus> statuses
    );

    /**
     * Checks if the user currently has an in-progress safety session.
     */
    boolean existsByUserIdAndStatusIn(String userId, Collection<MeetSafeStatus> statuses);

    /**
     * Finds an active session where the user participates either as initiator or trusted friend.
     */
    @Query("SELECT s FROM MeetSafeSession s WHERE (s.userId = :userId OR s.trustedFriendId = :userId) " +
           "AND s.status IN :statuses ORDER BY s.startedAt DESC")
    List<MeetSafeSession> findActiveForUserOrFriend(
            @Param("userId") String userId,
            @Param("statuses") Collection<MeetSafeStatus> statuses
    );

    /**
     * Watchdog Scheduler: Finds active sessions that have passed check-in expected time.
     */
    @Query("SELECT s FROM MeetSafeSession s WHERE s.status = :status AND s.checkinExpectedAt <= :now")
    List<MeetSafeSession> findDueForCheckinPrompt(
            @Param("status") MeetSafeStatus status,
            @Param("now") LocalDateTime now
    );

    /**
     * Watchdog Scheduler: Finds overdue sessions that have passed check-in deadline without confirmation.
     */
    @Query("SELECT s FROM MeetSafeSession s WHERE s.status = :status AND s.checkinDeadline <= :now AND s.emergencyTriggered = false")
    List<MeetSafeSession> findOverdueForEmergency(
            @Param("status") MeetSafeStatus status,
            @Param("now") LocalDateTime now
    );

    /**
     * Loads a session and locks its row until the transaction ends, so a user action
     * (safe / extend / SOS / cancel) and the watchdog can never overwrite each other.
     */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT s FROM MeetSafeSession s WHERE s.id = :id")
    Optional<MeetSafeSession> findByIdForUpdate(@Param("id") String id);

    /**
     * Watchdog: ACTIVE -> AWAITING_CHECKIN, only if the session is still ACTIVE and due.
     * Returns 1 when this call made the change (so the prompt is sent exactly once).
     */
    @Transactional
    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("UPDATE MeetSafeSession s SET s.status = com.chatapp.meetsafe.enums.MeetSafeStatus.AWAITING_CHECKIN, " +
           "s.updatedAt = :now WHERE s.id = :id AND s.status = com.chatapp.meetsafe.enums.MeetSafeStatus.ACTIVE " +
           "AND s.checkinExpectedAt <= :now")
    int markAwaitingCheckin(@Param("id") String id, @Param("now") LocalDateTime now);

    /**
     * Watchdog: AWAITING_CHECKIN -> EMERGENCY_ALERT, only if the user still has not checked in
     * (a concurrent "I'm safe" or extension wins and this returns 0: no false alarm).
     */
    @Transactional
    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("UPDATE MeetSafeSession s SET s.status = com.chatapp.meetsafe.enums.MeetSafeStatus.EMERGENCY_ALERT, " +
           "s.emergencyTriggered = true, s.emergencyTriggeredAt = :now, s.updatedAt = :now " +
           "WHERE s.id = :id AND s.status = com.chatapp.meetsafe.enums.MeetSafeStatus.AWAITING_CHECKIN " +
           "AND s.checkinDeadline <= :now AND s.emergencyTriggered = false")
    int escalateToEmergency(@Param("id") String id, @Param("now") LocalDateTime now);

    /**
     * Paginated session history for a user as initiator or trusted friend.
     */
    Page<MeetSafeSession> findByUserIdOrTrustedFriendIdOrderByStartedAtDesc(
            String userId,
            String trustedFriendId,
            Pageable pageable
    );
}
