package com.chatapp.config;

import lombok.extern.slf4j.Slf4j;
import org.springframework.aop.interceptor.AsyncUncaughtExceptionHandler;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.AsyncConfigurer;
import org.springframework.scheduling.concurrent.ThreadPoolTaskExecutor;

import java.util.concurrent.Executor;
import java.util.concurrent.ThreadPoolExecutor;

/**
 * The bounded pool behind every {@code @Async} method (push notifications, mute checks, emails).
 *
 * Why it is explicit: the WebSocket broker registers its own executor beans, which makes Spring
 * Boot skip its auto-configured task executor. {@code @Async} then fell back to
 * SimpleAsyncTaskExecutor, which starts a new thread for every task, with no limit: a load test
 * created over 20,000 threads, and a burst (large group, broadcast) could exhaust memory. The
 * {@code spring.task.execution.*} settings in application.yml were silently ignored; they are
 * applied here.
 *
 * When the queue is full the caller runs the task itself: that slows the sender a little instead of
 * dropping push notifications.
 */
@Slf4j
@Configuration
public class AsyncConfig implements AsyncConfigurer {

    private final ThreadPoolTaskExecutor executor;

    public AsyncConfig(@Value("${spring.task.execution.pool.core-size:8}") int coreSize,
                       @Value("${spring.task.execution.pool.max-size:32}") int maxSize,
                       @Value("${spring.task.execution.pool.queue-capacity:2000}") int queueCapacity,
                       @Value("${spring.task.execution.pool.keep-alive:60s}") java.time.Duration keepAlive,
                       @Value("${spring.task.execution.thread-name-prefix:chat-async-}") String prefix) {
        ThreadPoolTaskExecutor pool = new ThreadPoolTaskExecutor();
        pool.setCorePoolSize(coreSize);
        pool.setMaxPoolSize(maxSize);
        pool.setQueueCapacity(queueCapacity);
        pool.setKeepAliveSeconds((int) keepAlive.toSeconds());
        pool.setThreadNamePrefix(prefix);
        pool.setRejectedExecutionHandler(new ThreadPoolExecutor.CallerRunsPolicy());
        pool.setWaitForTasksToCompleteOnShutdown(true);
        pool.setAwaitTerminationSeconds(20);
        pool.initialize();
        this.executor = pool;
    }

    /** Also the bean other code can inject as "taskExecutor" / "applicationTaskExecutor". */
    @Bean(name = {"taskExecutor", "applicationTaskExecutor"})
    public ThreadPoolTaskExecutor taskExecutor() {
        return executor;
    }

    @Override
    public Executor getAsyncExecutor() {
        return executor;
    }

    @Override
    public AsyncUncaughtExceptionHandler getAsyncUncaughtExceptionHandler() {
        return (ex, method, params) ->
                log.warn("Background task {} failed: {}", method.getName(), ex.getMessage());
    }
}
