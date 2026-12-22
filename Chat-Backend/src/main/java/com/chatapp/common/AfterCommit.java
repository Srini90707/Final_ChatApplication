package com.chatapp.common;

import lombok.extern.slf4j.Slf4j;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

/**
 * Defers side effects (WebSocket events, notifications) until the surrounding transaction has
 * committed.
 *
 * Events sent inside a transaction reach clients before the change is visible to other database
 * sessions. A client that reacts by re-reading state (e.g. GET /connection/block-status right
 * after a "BLOCKED" event) then reads the old row and shows a stale state. Deferring the event
 * also guarantees a rolled-back change is never announced.
 */
@Slf4j
public final class AfterCommit {

    private AfterCommit() {
    }

    /**
     * Runs {@code action} after the current transaction commits, or immediately when no
     * transaction is active. Failures are logged and never propagated: the data change has
     * already succeeded at that point.
     */
    public static void run(Runnable action) {
        Runnable safe = () -> {
            try {
                action.run();
            } catch (Exception e) {
                log.warn("After-commit action failed: {}", e.getMessage());
            }
        };
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    safe.run();
                }
            });
        } else {
            safe.run();
        }
    }
}
