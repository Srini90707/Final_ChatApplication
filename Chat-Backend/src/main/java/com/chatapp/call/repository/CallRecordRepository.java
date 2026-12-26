package com.chatapp.call.repository;

import com.chatapp.call.entity.CallRecord;
import com.chatapp.call.entity.CallStatus;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

@Repository
public interface CallRecordRepository extends JpaRepository<CallRecord, String> {

    Optional<CallRecord> findFirstByReceiverIdAndStatusOrderByStartedAtDesc(String receiverId, CallStatus status);

    Optional<CallRecord> findFirstByCallerIdAndStatusOrderByStartedAtDesc(String callerId, CallStatus status);

    List<CallRecord> findByStatusAndStartedAtBefore(CallStatus status, LocalDateTime threshold);

    /**
     * Locks the call row until the transaction ends. Serialises the writing of the call's chat
     * entry: a call can end through several paths at once (both sides hang up, timeout), and only
     * the first may create it.
     */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT c FROM CallRecord c WHERE c.id = :id")
    Optional<CallRecord> findByIdForUpdate(@Param("id") String id);

    @Query("""
        SELECT COUNT(c) > 0 FROM CallRecord c
        WHERE (c.receiverId = :userId OR c.callerId = :userId)
          AND ((c.status = com.chatapp.call.entity.CallStatus.RINGING AND c.startedAt > :ringingThreshold)
            OR (c.status = com.chatapp.call.entity.CallStatus.ACCEPTED AND c.startedAt > :acceptedThreshold))
    """)
    boolean isUserCurrentlyInCall(
            @Param("userId") String userId,
            @Param("ringingThreshold") LocalDateTime ringingThreshold,
            @Param("acceptedThreshold") LocalDateTime acceptedThreshold
    );

    @Modifying
    @Query("""
        UPDATE CallRecord c SET c.status = com.chatapp.call.entity.CallStatus.CANCELLED, c.endedAt = :now
        WHERE ((c.callerId = :callerId AND c.receiverId = :receiverId)
            OR (c.callerId = :receiverId AND c.receiverId = :callerId))
          AND (c.status = com.chatapp.call.entity.CallStatus.RINGING)
    """)
    void cancelPreviousRingingCallsBetweenUsers(
            @Param("callerId") String callerId,
            @Param("receiverId") String receiverId,
            @Param("now") LocalDateTime now
    );

    /** Admin dashboard: calls started per calendar day since {@code from}, as [LocalDate, Long] rows. */
    @Query("SELECT CAST(c.startedAt AS LocalDate), COUNT(c) FROM CallRecord c WHERE c.startedAt >= :from "
            + "GROUP BY CAST(c.startedAt AS LocalDate)")
    List<Object[]> countCallsPerDay(@Param("from") LocalDateTime from);

    /** Admin dashboard: how calls since {@code from} ended, as [CallStatus, Long] rows. */
    @Query("SELECT c.status, COUNT(c) FROM CallRecord c WHERE c.startedAt >= :from GROUP BY c.status")
    List<Object[]> countCallsByStatus(@Param("from") LocalDateTime from);
}
