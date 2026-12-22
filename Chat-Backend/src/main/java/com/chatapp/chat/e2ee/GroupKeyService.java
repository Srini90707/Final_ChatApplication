package com.chatapp.chat.e2ee;

import com.chatapp.chat.repository.GroupMemberRepository;
import com.chatapp.chat.util.UserIdNormaliser;
import com.chatapp.user.entity.User;
import com.chatapp.user.repository.UserRepository;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Server side of end-to-end encrypted groups.
 *
 * Every group has a random 256-bit key per "epoch", created on a member's device and uploaded only
 * as copies sealed to each member's X25519 public key. Whenever membership changes (or a member's
 * device key changes) the group is flagged, and the next sender creates a new epoch for the current
 * members. This server enforces the rules it can without seeing any plaintext:
 * - only members can read their sealed keys or post to the group;
 * - a new epoch must be sealed to exactly the current members (no outsider, nobody left out);
 * - group messages must be encrypted with the current epoch, so a removed member never receives a
 *   key that can read messages sent after their removal.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class GroupKeyService {

    /** Format written by the app: ENC:g2:{"e":<epoch>,"n":<nonce>,"c":<ciphertext>} */
    public static final String GROUP_CIPHER_PREFIX = "ENC:g2:";
    static final int MAX_WRAPPED_KEY_CHARS = 256;
    static final int MAX_NONCE_CHARS = 64;

    private final GroupKeyStore store;
    private final GroupMemberRepository groupMemberRepository;
    private final UserRepository userRepository;
    private final ObjectMapper objectMapper;

    public record MemberKey(String number, String publicKey) { }

    public record EnvelopeDto(int epoch, String wrappedKey, String nonce, String wrappedBy) { }

    public record KeyBundle(int currentEpoch, boolean rotationNeeded, List<EnvelopeDto> envelopes, List<MemberKey> members) { }

    public record EnvelopeIn(String member, String wrappedKey, String nonce) { }

    public record RotateRequest(Integer epoch, List<EnvelopeIn> envelopes) { }

    private String requireMember(String groupId, String userId) {
        String actor = UserIdNormaliser.normalise(userId);
        if (actor == null || actor.isBlank() || !groupMemberRepository.existsByGroupIdAndUserId(groupId, actor)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "You are not a member of this group");
        }
        return actor;
    }

    /** Current members (normalised) with their registered public keys (null when none yet). */
    private Map<String, String> membersWithKeys(String groupId) {
        List<String> memberIds = groupMemberRepository.findUserIdsByGroupId(groupId);
        Map<String, String> result = new HashMap<>();
        for (String id : memberIds) {
            String norm = UserIdNormaliser.normalise(id);
            if (norm != null && !norm.isBlank()) {
                result.put(norm, null);
            }
        }
        if (!result.isEmpty()) {
            for (User user : userRepository.findAllByLast10In(result.keySet())) {
                String norm = UserIdNormaliser.normalise(user.getNumber());
                String key = user.getPublicKey();
                if (norm != null && result.containsKey(norm) && key != null && !key.isBlank()) {
                    result.put(norm, key.trim());
                }
            }
        }
        return result;
    }

    @Transactional(readOnly = true)
    public KeyBundle getBundle(String groupId, String userId) {
        String actor = requireMember(groupId, userId);
        GroupKeyStore.State state = store.state(groupId);
        List<EnvelopeDto> envelopes = store.envelopesFor(groupId, actor).stream()
                .map(e -> new EnvelopeDto(e.epoch(), e.wrappedKey(), e.nonce(), e.wrappedBy()))
                .toList();
        List<MemberKey> members = membersWithKeys(groupId).entrySet().stream()
                .map(e -> new MemberKey(e.getKey(), e.getValue()))
                .toList();
        return new KeyBundle(state.currentEpoch(), state.rotationNeeded(), envelopes, members);
    }

    /**
     * Publishes the next key epoch. Fails with 409 when another member rotated first or the member
     * list changed meanwhile; the app then reloads the bundle and retries.
     */
    @Transactional
    public KeyBundle rotate(String groupId, String userId, RotateRequest request) {
        String actor = requireMember(groupId, userId);
        if (request == null || request.epoch() == null || request.envelopes() == null || request.envelopes().isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "epoch and envelopes are required");
        }

        GroupKeyStore.State state = store.state(groupId);
        int nextEpoch = request.epoch();
        // Lock the state row first: a concurrent membership change then waits for this transaction,
        // and the member list read below can no longer change underneath the validation.
        if (nextEpoch != state.currentEpoch() + 1 || !store.advanceEpoch(groupId, state.currentEpoch(), nextEpoch)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "GROUP_KEY_EPOCH_CONFLICT");
        }

        Map<String, String> members = membersWithKeys(groupId);
        Set<String> covered = new LinkedHashSet<>();
        List<GroupKeyStore.Envelope> envelopes = new java.util.ArrayList<>();
        for (EnvelopeIn in : request.envelopes()) {
            String member = UserIdNormaliser.normalise(in == null ? null : in.member());
            if (member == null || !members.containsKey(member) || !covered.add(member)) {
                // Sealing the key for a non-member (or twice) is never legitimate.
                throw new ResponseStatusException(HttpStatus.CONFLICT, "GROUP_MEMBERS_CHANGED");
            }
            if (in.wrappedKey() == null || in.wrappedKey().isBlank() || in.wrappedKey().length() > MAX_WRAPPED_KEY_CHARS
                    || in.nonce() == null || in.nonce().isBlank() || in.nonce().length() > MAX_NONCE_CHARS) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid key envelope");
            }
            envelopes.add(new GroupKeyStore.Envelope(nextEpoch, member, in.wrappedKey().trim(), in.nonce().trim(), actor));
        }

        Set<String> required = new HashSet<>();
        members.forEach((member, publicKey) -> {
            if (publicKey != null) required.add(member);
        });
        required.add(actor);
        if (!covered.containsAll(required)) {
            // Somebody joined (or registered a key) after the app read the member list.
            throw new ResponseStatusException(HttpStatus.CONFLICT, "GROUP_MEMBERS_CHANGED");
        }

        store.saveEnvelopes(groupId, nextEpoch, actor, envelopes);
        log.info("Group {} key rotated to epoch {} by {} ({} members)", groupId, nextEpoch, actor, envelopes.size());
        return getBundle(groupId, userId);
    }

    /**
     * Accepts a group message only from a member and only when encrypted with the current key.
     * 409 GROUP_KEY_STALE tells the app to refresh (and if needed rotate) the key and re-send.
     */
    public void validateOutgoing(String groupId, String senderId, String content) {
        requireMember(groupId, senderId);
        if (content == null || content.isBlank()) {
            return; // attachment without caption from an older app version: nothing to protect
        }
        if (!content.startsWith(GROUP_CIPHER_PREFIX)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "GROUP_MESSAGE_NOT_ENCRYPTED");
        }
        int epoch;
        try {
            JsonNode node = objectMapper.readTree(content.substring(GROUP_CIPHER_PREFIX.length()));
            epoch = node.path("e").asInt(-1);
        } catch (Exception e) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "GROUP_MESSAGE_NOT_ENCRYPTED");
        }
        GroupKeyStore.State state = store.state(groupId);
        if (state.rotationNeeded() || epoch != state.currentEpoch()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "GROUP_KEY_STALE");
        }
    }

    public void onMembershipChanged(String groupId) {
        store.markRotationNeeded(groupId);
    }

    public void onMemberKeyChanged(String memberNumber) {
        String member = UserIdNormaliser.normalise(memberNumber);
        if (member != null && !member.isBlank()) {
            store.markRotationNeededForMember(member);
        }
    }
}
