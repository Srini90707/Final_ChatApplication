package com.chatapp.admin.dashboard;

import java.lang.management.ManagementFactory;
import java.lang.management.MemoryUsage;
import java.sql.Connection;
import java.sql.DatabaseMetaData;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

import javax.sql.DataSource;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import com.zaxxer.hikari.HikariDataSource;
import com.zaxxer.hikari.HikariPoolMXBean;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

/**
 * Measures server and database health for the admin dashboard: database round trip, connection
 * pool, heap and CPU. Cheap enough to run on every dashboard refresh.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class SystemHealthProbe {

    /** A database slower than this for a trivial query is reported as degraded. */
    static final long SLOW_DB_MS = 250;
    /** Heap use above this share of the maximum is reported as degraded. */
    static final double HIGH_HEAP_RATIO = 0.90;

    private final JdbcTemplate jdbcTemplate;
    private final DataSource dataSource;

    /** Product name and version never change while running: read once. */
    private volatile String[] databaseInfo;

    public AdminDashboardStats.SystemHealth check() {
        List<String> issues = new ArrayList<>();
        AdminDashboardStats.Database database = checkDatabase(issues);
        AdminDashboardStats.Pool pool = readPool(issues);
        AdminDashboardStats.Jvm jvm = readJvm(issues);

        String status = "DOWN".equals(database.status()) ? "DOWN" : issues.isEmpty() ? "HEALTHY" : "DEGRADED";
        return new AdminDashboardStats.SystemHealth(status, issues, database, pool, jvm, Instant.now().toString());
    }

    private AdminDashboardStats.Database checkDatabase(List<String> issues) {
        long start = System.nanoTime();
        try {
            jdbcTemplate.queryForObject("SELECT 1", Integer.class);
        } catch (Exception e) {
            log.warn("Health check: database unreachable: {}", e.getMessage());
            issues.add("Database is unreachable");
            return new AdminDashboardStats.Database("DOWN", null, null, null);
        }
        long latencyMs = (System.nanoTime() - start) / 1_000_000;
        String[] info = databaseInfo();
        if (latencyMs > SLOW_DB_MS) {
            issues.add("Database responds slowly (" + latencyMs + " ms)");
            return new AdminDashboardStats.Database("DEGRADED", latencyMs, info[0], info[1]);
        }
        return new AdminDashboardStats.Database("HEALTHY", latencyMs, info[0], info[1]);
    }

    private String[] databaseInfo() {
        String[] info = databaseInfo;
        if (info != null) {
            return info;
        }
        try (Connection connection = dataSource.getConnection()) {
            DatabaseMetaData meta = connection.getMetaData();
            info = new String[] { meta.getDatabaseProductName(), meta.getDatabaseProductVersion() };
        } catch (Exception e) {
            return new String[] { null, null };
        }
        databaseInfo = info;
        return info;
    }

    private AdminDashboardStats.Pool readPool(List<String> issues) {
        try {
            if (!dataSource.isWrapperFor(HikariDataSource.class)) {
                return new AdminDashboardStats.Pool(null, null, null, null, null);
            }
            HikariDataSource hikari = dataSource.unwrap(HikariDataSource.class);
            HikariPoolMXBean bean = hikari.getHikariPoolMXBean();
            if (bean == null) {
                return new AdminDashboardStats.Pool(null, null, null, hikari.getMaximumPoolSize(), null);
            }
            int waiting = bean.getThreadsAwaitingConnection();
            if (waiting > 0) {
                issues.add(waiting + " request(s) waiting for a database connection");
            }
            return new AdminDashboardStats.Pool(bean.getActiveConnections(), bean.getIdleConnections(),
                    bean.getTotalConnections(), hikari.getMaximumPoolSize(), waiting);
        } catch (Exception e) {
            return new AdminDashboardStats.Pool(null, null, null, null, null);
        }
    }

    private AdminDashboardStats.Jvm readJvm(List<String> issues) {
        MemoryUsage heap = ManagementFactory.getMemoryMXBean().getHeapMemoryUsage();
        long max = heap.getMax() > 0 ? heap.getMax() : heap.getCommitted();
        if (max > 0 && (double) heap.getUsed() / max > HIGH_HEAP_RATIO) {
            issues.add("Memory use is above " + Math.round(HIGH_HEAP_RATIO * 100) + "%");
        }
        return new AdminDashboardStats.Jvm(
                heap.getUsed() / (1024 * 1024),
                max / (1024 * 1024),
                processCpuPercent(),
                ManagementFactory.getRuntimeMXBean().getUptime() / 1000,
                System.getProperty("java.version"),
                Runtime.getRuntime().availableProcessors());
    }

    private static Double processCpuPercent() {
        if (ManagementFactory.getOperatingSystemMXBean() instanceof com.sun.management.OperatingSystemMXBean os) {
            double load = os.getProcessCpuLoad();
            if (load >= 0) {
                return Math.round(load * 1000) / 10.0;
            }
        }
        return null;
    }
}
