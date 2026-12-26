package com.chatapp.user.service;

import org.springframework.stereotype.Component;

import com.chatapp.chat.util.UserIdNormaliser;
import com.chatapp.common.AfterCommit;
import com.chatapp.common.TtlCache;
import com.chatapp.user.entity.User;
import com.chatapp.user.repository.UserRepository;

import lombok.RequiredArgsConstructor;

/**
 * Users' display names, cached for push notification titles.
 *
 * Every pushed message shows its sender's name, which previously cost a user lookup per message.
 * Names change only when a user edits their profile, which calls {@link #evict}. Only the name is
 * cached: push tokens and other user fields, which change on every sign-in, are always read fresh.
 */
@Component
@RequiredArgsConstructor
public class UserNameCache {

    private static final long TTL_MILLIS = 10 * 60_000;
    private static final int MAX_USERS = 50_000;

    private final UserRepository userRepository;

    private final TtlCache<String, String> names = new TtlCache<>(TTL_MILLIS, MAX_USERS);

    /** The user's name, or null when the user does not exist or has no name. */
    public String name(String number) {
        String key = UserIdNormaliser.normalise(number);
        if (key == null || key.isBlank()) {
            return null;
        }
        return names.get(key, k -> userRepository.findByPhoneNormalized(number)
                        .map(User::getName)
                        .filter(n -> !n.isBlank())
                        .orElse(null))
                .orElse(null);
    }

    public void evict(String number) {
        String key = UserIdNormaliser.normalise(number);
        if (key == null || key.isBlank()) {
            return;
        }
        names.evict(key);
        AfterCommit.run(() -> names.evict(key));
    }
}
