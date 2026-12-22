package com.chatapp;

import com.chatapp.chat.entity.ChatMute;
import com.chatapp.chat.repository.ChatMuteRepository;
import com.chatapp.user.entity.User;
import com.chatapp.user.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Slice;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Runs the queries added for scale (paged Discover, batched group lookups) against a real SQL
 * engine (in-memory H2), so a mistake fails here instead of at server startup.
 */
@DataJpaTest(properties = {
        "spring.jpa.hibernate.ddl-auto=create-drop",
        "spring.datasource.url=jdbc:h2:mem:scale;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE"
})
class ScalabilityQueriesTest {

    @Autowired
    private UserRepository users;
    @Autowired
    private ChatMuteRepository mutes;

    private void user(String number, String name) {
        User u = new User();
        u.setNumber(number);
        u.setName(name);
        u.setCreatedAt(LocalDateTime.now());
        u.setUpdatedAt(LocalDateTime.now());
        users.save(u);
    }

    @BeforeEach
    void seed() {
        user("+919000000001", "Me");
        user("9000000002", "alice");
        user("919000000003", "Bob");
        user("+919000000004", "carol");
        for (int i = 10; i < 75; i++) {
            user("90000000" + i, "zed " + i);
        }
    }

    @Test
    void discoverPagesInTheDatabaseAndExcludesSelfAndFriends() {
        Set<String> excluded = Set.of("9000000001", "9000000003"); // me + a friend
        Slice<User> first = users.findDiscoverPage(excluded, true, "%%", "", PageRequest.of(0, 30));
        assertEquals(30, first.getContent().size());
        assertTrue(first.hasNext());
        assertEquals("alice", first.getContent().get(0).getName()); // case-insensitive order
        assertTrue(first.getContent().stream().noneMatch(u -> u.getNumber().endsWith("9000000001") || u.getNumber().endsWith("9000000003")));

        Slice<User> last = users.findDiscoverPage(excluded, true, "%%", "", PageRequest.of(2, 30));
        assertFalse(last.hasNext());
        assertEquals(67 - 30 - 30, last.getContent().size()); // 69 users - 2 excluded
    }

    @Test
    void discoverSearchesByNameOrDigits() {
        Set<String> excluded = Set.of("9000000001");
        assertEquals(List.of("carol"), users.findDiscoverPage(excluded, false, "%car%", "", PageRequest.of(0, 30))
                .map(User::getName).getContent());
        assertEquals(List.of("Bob"), users.findDiscoverPage(excluded, false, "%9000000003%", "%9000000003%", PageRequest.of(0, 30))
                .map(User::getName).getContent());
    }

    @Test
    void batchedGroupLookups() {
        assertEquals(3, users.findAllByLast10In(List.of("9000000002", "9000000003", "9000000004")).size());

        mutes.save(ChatMute.builder().userId("9000000002").targetId("group-1")
                .createdAt(LocalDateTime.now()).updatedAt(LocalDateTime.now()).build());
        mutes.save(ChatMute.builder().userId("9000000003").targetId("group-1").mutedUntil(LocalDateTime.now().minusHours(1))
                .createdAt(LocalDateTime.now()).updatedAt(LocalDateTime.now()).build());
        assertEquals(List.of("9000000002"),
                mutes.findMutedUserIds("group-1", List.of("9000000002", "9000000003", "9000000004"), LocalDateTime.now()));
    }
}
