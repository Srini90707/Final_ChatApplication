package com.chatapp.admin.dashboard;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;

import com.chatapp.call.entity.CallRecord;
import com.chatapp.call.entity.CallStatus;
import com.chatapp.call.repository.CallRecordRepository;
import com.chatapp.chat.repository.ChatGroupRepository;
import com.chatapp.user.entity.User;
import com.chatapp.user.repository.UserRepository;
import com.chatapp.websocket.entity.ChatMessage;
import com.chatapp.websocket.repository.ChatMessageRepository;
import com.chatapp.websocket.service.PresenceService;

/** Runs the dashboard's per-day queries against a real SQL engine and checks the arithmetic. */
@DataJpaTest(properties = {
        "spring.jpa.hibernate.ddl-auto=create-drop",
        "spring.datasource.url=jdbc:h2:mem:dashboard;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE"
})
class AdminDashboardServiceTest {

    @Autowired private UserRepository users;
    @Autowired private ChatMessageRepository messages;
    @Autowired private ChatGroupRepository groups;
    @Autowired private CallRecordRepository calls;

    private AdminDashboardService service;
    private final LocalDate today = LocalDate.now();

    @BeforeEach
    void setUp() {
        PresenceService presence = mock(PresenceService.class);
        when(presence.onlineUserCount()).thenReturn(3);
        SystemHealthProbe health = mock(SystemHealthProbe.class);
        service = new AdminDashboardService(users, messages, groups, calls, presence, health,
                Clock.systemDefaultZone());

        User user = new User();
        user.setNumber("9000000001");
        user.setName("Asha");
        users.save(user);
        messages.save(ChatMessage.builder().senderId("9000000001").receiverId("9000000002").content("hi").build());
        messages.save(ChatMessage.builder().senderId("9000000002").receiverId("9000000001").content("yo").build());

        call(today, CallStatus.ENDED);
        call(today, CallStatus.MISSED);
        call(today.minusDays(3), CallStatus.ENDED);
        call(today.minusDays(10), CallStatus.DECLINED); // previous 7-day period
        call(today.minusDays(30), CallStatus.ENDED);    // outside both periods
    }

    private void call(LocalDate day, CallStatus status) {
        LocalDateTime at = day.atTime(12, 0);
        calls.save(CallRecord.builder().id(UUID.randomUUID().toString()).callerId("9000000001")
                .receiverId("9000000002").callType("AUDIO").channelName("ch-" + UUID.randomUUID())
                .status(status).startedAt(at).createdAt(at).build());
    }

    @Test
    void reportsThePeriodThePreviousPeriodAndOneRowPerDay() {
        AdminDashboardStats stats = service.getStats(7);

        assertEquals(7, stats.rangeDays());
        assertEquals(7, stats.daily().size());
        assertEquals(today.minusDays(6).toString(), stats.daily().get(0).date());
        assertEquals(today.toString(), stats.daily().get(6).date());
        assertEquals(2, stats.daily().get(6).calls());
        assertEquals(1, stats.daily().get(3).calls());
        assertEquals(0, stats.daily().get(0).calls()); // empty days are zero, not missing

        assertEquals(new AdminDashboardStats.Activity(1, 2, 3), stats.current());
        assertEquals(new AdminDashboardStats.Activity(0, 0, 1), stats.previous());
        assertEquals(new AdminDashboardStats.Totals(1, 2, 0, 5), stats.totals());
        assertEquals(3, stats.onlineUsers());
        assertEquals(List.of(new AdminDashboardStats.CallOutcome("ENDED", 2),
                new AdminDashboardStats.CallOutcome("MISSED", 1)), stats.callOutcomes());
    }

    @Test
    void clampsTheRange() {
        assertEquals(1, service.getStats(0).rangeDays());
        assertEquals(90, service.getStats(1000).daily().size());
    }
}
