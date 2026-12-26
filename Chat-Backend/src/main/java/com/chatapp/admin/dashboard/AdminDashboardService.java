package com.chatapp.admin.dashboard;

import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.chatapp.call.repository.CallRecordRepository;
import com.chatapp.chat.repository.ChatGroupRepository;
import com.chatapp.common.TtlCache;
import com.chatapp.user.repository.UserRepository;
import com.chatapp.websocket.repository.ChatMessageRepository;
import com.chatapp.websocket.service.PresenceService;

/**
 * Builds the admin dashboard from the real data.
 *
 * Activity (counts and the per-day series) is cached for {@link #ACTIVITY_TTL_MILLIS} per range,
 * so several admins refreshing at once cost one set of queries. Health and online users are
 * always live.
 */
@Service
public class AdminDashboardService {

    static final int MIN_DAYS = 1;
    static final int MAX_DAYS = 90;
    static final long ACTIVITY_TTL_MILLIS = 30_000;

    private record ActivitySnapshot(
            String generatedAt,
            AdminDashboardStats.Totals totals,
            AdminDashboardStats.Activity current,
            AdminDashboardStats.Activity previous,
            List<AdminDashboardStats.DailyActivity> daily,
            List<AdminDashboardStats.CallOutcome> callOutcomes) { }

    private final UserRepository userRepository;
    private final ChatMessageRepository messageRepository;
    private final ChatGroupRepository groupRepository;
    private final CallRecordRepository callRepository;
    private final PresenceService presenceService;
    private final SystemHealthProbe healthProbe;
    private final Clock clock;

    private final TtlCache<Integer, ActivitySnapshot> activityCache = new TtlCache<>(ACTIVITY_TTL_MILLIS, MAX_DAYS);

    @Autowired
    public AdminDashboardService(UserRepository userRepository, ChatMessageRepository messageRepository,
                                 ChatGroupRepository groupRepository, CallRecordRepository callRepository,
                                 PresenceService presenceService, SystemHealthProbe healthProbe) {
        this(userRepository, messageRepository, groupRepository, callRepository, presenceService, healthProbe,
                Clock.systemDefaultZone());
    }

    AdminDashboardService(UserRepository userRepository, ChatMessageRepository messageRepository,
                          ChatGroupRepository groupRepository, CallRecordRepository callRepository,
                          PresenceService presenceService, SystemHealthProbe healthProbe, Clock clock) {
        this.userRepository = userRepository;
        this.messageRepository = messageRepository;
        this.groupRepository = groupRepository;
        this.callRepository = callRepository;
        this.presenceService = presenceService;
        this.healthProbe = healthProbe;
        this.clock = clock;
    }

    public static int clampDays(int days) {
        return Math.max(MIN_DAYS, Math.min(MAX_DAYS, days));
    }

    @Transactional(readOnly = true)
    public AdminDashboardStats getStats(int requestedDays) {
        int days = clampDays(requestedDays);
        ActivitySnapshot activity = activityCache.get(days, this::loadActivity).orElseThrow();
        return new AdminDashboardStats(days, activity.generatedAt(), activity.totals(), activity.current(),
                activity.previous(), presenceService.onlineUserCount(), activity.daily(),
                activity.callOutcomes(), healthProbe.check());
    }

    private ActivitySnapshot loadActivity(int days) {
        LocalDate today = LocalDate.now(clock);
        LocalDate currentStart = today.minusDays(days - 1L);
        LocalDate previousStart = currentStart.minusDays(days);
        LocalDateTime from = previousStart.atStartOfDay();

        Map<LocalDate, Long> users = toMap(userRepository.countNewUsersPerDay(from));
        Map<LocalDate, Long> messages = toMap(messageRepository.countMessagesPerDay(from));
        Map<LocalDate, Long> calls = toMap(callRepository.countCallsPerDay(from));

        List<AdminDashboardStats.DailyActivity> daily = new ArrayList<>(days);
        for (LocalDate d = currentStart; !d.isAfter(today); d = d.plusDays(1)) {
            daily.add(new AdminDashboardStats.DailyActivity(d.toString(),
                    users.getOrDefault(d, 0L), messages.getOrDefault(d, 0L), calls.getOrDefault(d, 0L)));
        }

        AdminDashboardStats.Totals totals = new AdminDashboardStats.Totals(userRepository.count(),
                messageRepository.count(), groupRepository.count(), callRepository.count());

        return new ActivitySnapshot(LocalDateTime.now(clock).truncatedTo(ChronoUnit.SECONDS).toString(), totals,
                sum(users, messages, calls, currentStart, today),
                sum(users, messages, calls, previousStart, currentStart.minusDays(1)),
                daily, callOutcomes(currentStart.atStartOfDay()));
    }

    private List<AdminDashboardStats.CallOutcome> callOutcomes(LocalDateTime from) {
        List<AdminDashboardStats.CallOutcome> outcomes = new ArrayList<>();
        for (Object[] row : callRepository.countCallsByStatus(from)) {
            outcomes.add(new AdminDashboardStats.CallOutcome(String.valueOf(row[0]), ((Number) row[1]).longValue()));
        }
        outcomes.sort(Comparator.comparingLong(AdminDashboardStats.CallOutcome::count).reversed());
        return outcomes;
    }

    private static AdminDashboardStats.Activity sum(Map<LocalDate, Long> users, Map<LocalDate, Long> messages,
                                                    Map<LocalDate, Long> calls, LocalDate from, LocalDate to) {
        long u = 0;
        long m = 0;
        long c = 0;
        for (LocalDate d = from; !d.isAfter(to); d = d.plusDays(1)) {
            u += users.getOrDefault(d, 0L);
            m += messages.getOrDefault(d, 0L);
            c += calls.getOrDefault(d, 0L);
        }
        return new AdminDashboardStats.Activity(u, m, c);
    }

    private static Map<LocalDate, Long> toMap(List<Object[]> rows) {
        Map<LocalDate, Long> byDay = new HashMap<>();
        for (Object[] row : rows) {
            if (row[0] == null) continue;
            LocalDate day = row[0] instanceof LocalDate d ? d : ((java.sql.Date) row[0]).toLocalDate();
            byDay.merge(day, ((Number) row[1]).longValue(), Long::sum);
        }
        return byDay;
    }
}
