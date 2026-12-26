package com.chatapp.common;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.concurrent.atomic.AtomicInteger;

import org.junit.jupiter.api.Test;

class TtlCacheTest {

    @Test
    void servesFromMemoryUntilEvicted() {
        TtlCache<String, String> cache = new TtlCache<>(60_000, 100);
        AtomicInteger loads = new AtomicInteger();

        assertEquals("v1", cache.get("k", k -> "v" + loads.incrementAndGet()).orElseThrow());
        assertEquals("v1", cache.get("k", k -> "v" + loads.incrementAndGet()).orElseThrow());
        assertEquals(1, loads.get());

        cache.evict("k");
        assertEquals("v2", cache.get("k", k -> "v" + loads.incrementAndGet()).orElseThrow());
    }

    @Test
    void doesNotCacheMissingValues() {
        TtlCache<String, String> cache = new TtlCache<>(60_000, 100);
        AtomicInteger loads = new AtomicInteger();

        assertTrue(cache.get("k", k -> { loads.incrementAndGet(); return null; }).isEmpty());
        assertTrue(cache.get("k", k -> { loads.incrementAndGet(); return null; }).isEmpty());
        assertEquals(2, loads.get());
    }

    @Test
    void evictionDuringLoadDiscardsTheLoadedValue() {
        TtlCache<String, String> cache = new TtlCache<>(60_000, 100);

        // A read that started before a change (e.g. a member was removed) must not store the old list.
        String stale = cache.get("k", k -> {
            cache.evict("k");
            return "old";
        }).orElseThrow();
        assertEquals("old", stale);
        assertEquals("new", cache.get("k", k -> "new").orElseThrow());
    }

    @Test
    void expiredEntriesAreReloaded() throws InterruptedException {
        TtlCache<String, String> cache = new TtlCache<>(1, 100);
        cache.get("k", k -> "first");
        Thread.sleep(5);
        assertEquals("second", cache.get("k", k -> "second").orElseThrow());
    }
}
