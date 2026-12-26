package com.chatapp.common;

import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicLong;
import java.util.function.Function;

/**
 * A small in-process cache for data that is read on hot paths but rarely changes (group member
 * lists, group names, user display names).
 *
 * <ul>
 *   <li>Entries expire after a fixed time, so a missed eviction can only serve stale data for that
 *       long.</li>
 *   <li>Bounded: when full, it is cleared and refills from the database on demand.</li>
 *   <li>Absent values (loader returns null) are not cached.</li>
 *   <li>An eviction that happens while a load is running wins: the load's result is not stored, so
 *       a read that started before a change cannot put the old value back.</li>
 * </ul>
 *
 * In-process only. That is correct for this application, which runs as a single instance (its
 * STOMP broker is the in-memory simple broker); a multi-instance deployment needs a shared cache.
 */
public final class TtlCache<K, V> {

    private record Entry<V>(V value, long expiresAt) { }

    private final Map<K, Entry<V>> entries = new ConcurrentHashMap<>();
    /** Bumped by every eviction; a load only stores its result if no eviction happened meanwhile. */
    private final AtomicLong evictions = new AtomicLong();
    private final long ttlMillis;
    private final int maxEntries;

    public TtlCache(long ttlMillis, int maxEntries) {
        this.ttlMillis = ttlMillis;
        this.maxEntries = maxEntries;
    }

    public Optional<V> get(K key, Function<K, V> loader) {
        if (key == null) {
            return Optional.empty();
        }
        long now = System.currentTimeMillis();
        Entry<V> cached = entries.get(key);
        if (cached != null && cached.expiresAt() > now) {
            return Optional.of(cached.value());
        }

        long evictionsBefore = evictions.get();
        V loaded = loader.apply(key);
        if (loaded == null) {
            entries.remove(key);
            return Optional.empty();
        }
        if (evictions.get() == evictionsBefore) {
            if (entries.size() >= maxEntries) {
                entries.clear();
            }
            entries.put(key, new Entry<>(loaded, now + ttlMillis));
        }
        return Optional.of(loaded);
    }

    public void evict(K key) {
        if (key == null) {
            return;
        }
        evictions.incrementAndGet();
        entries.remove(key);
    }

    public void clear() {
        evictions.incrementAndGet();
        entries.clear();
    }
}
