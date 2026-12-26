package com.chatapp.admin.dashboard;

import java.util.List;

/**
 * What the admin dashboard shows. Every number is measured: nothing here is a placeholder.
 *
 * @param rangeDays   length of the reporting period (today included)
 * @param generatedAt when the activity figures were computed (they are cached briefly)
 * @param totals      all-time counts
 * @param current     activity in the period
 * @param previous    activity in the period of the same length just before it (for trends)
 * @param onlineUsers users with a live connection right now
 * @param daily       one row per day of the period, oldest first, days without activity as zero
 * @param callOutcomes how the period's calls ended, largest first
 * @param health      live server and database health (never cached)
 */
public record AdminDashboardStats(
        int rangeDays,
        String generatedAt,
        Totals totals,
        Activity current,
        Activity previous,
        int onlineUsers,
        List<DailyActivity> daily,
        List<CallOutcome> callOutcomes,
        SystemHealth health) {

    public record Totals(long users, long messages, long groups, long calls) { }

    public record Activity(long newUsers, long messages, long calls) { }

    public record DailyActivity(String date, long newUsers, long messages, long calls) { }

    public record CallOutcome(String status, long count) { }

    /**
     * @param status  HEALTHY, DEGRADED or DOWN
     * @param issues  why it is not HEALTHY (empty when it is)
     */
    public record SystemHealth(
            String status,
            List<String> issues,
            Database database,
            Pool pool,
            Jvm jvm,
            String checkedAt) { }

    /** @param latencyMs round trip of a trivial query; null when the database is unreachable */
    public record Database(String status, Long latencyMs, String product, String version) { }

    /** Connection pool usage; null fields when the pool does not expose them. */
    public record Pool(Integer active, Integer idle, Integer total, Integer max, Integer waiting) { }

    /** @param cpuPercent this process's CPU use, null when the platform does not report it */
    public record Jvm(
            long heapUsedMb,
            long heapMaxMb,
            Double cpuPercent,
            long uptimeSeconds,
            String javaVersion,
            int processors) { }
}
