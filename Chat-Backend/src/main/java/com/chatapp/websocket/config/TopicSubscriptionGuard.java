package com.chatapp.websocket.config;

import com.chatapp.call.repository.CallRecordRepository;
import com.chatapp.chat.repository.GroupMemberRepository;
import com.chatapp.chat.util.UserIdNormaliser;
import com.chatapp.meetsafe.repository.MeetSafeSessionRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

/**
 * Decides whether an authenticated WebSocket session may subscribe to a destination. The broker
 * itself checks nothing, so without this any signed-in user could listen to any group's traffic,
 * any 1-to-1 room or anyone's call signalling just by guessing the topic name.
 */
@Component
@RequiredArgsConstructor
public class TopicSubscriptionGuard {

    private static final String GROUP = "/topic/group.";
    private static final String CHAT = "/topic/chat.";
    private static final String CALL = "/topic/call.";
    private static final String MEETSAFE = "/topic/meetsafe.";

    private final GroupMemberRepository groupMemberRepository;
    private final CallRecordRepository callRecordRepository;
    private final MeetSafeSessionRepository meetSafeSessionRepository;

    private static String last10(String value) {
        String digits = value == null ? "" : value.replaceAll("\\D", "");
        return digits.length() > 10 ? digits.substring(digits.length() - 10) : digits;
    }

    public boolean canSubscribe(String userId, String destination) {
        String me = last10(userId);
        if (me.isEmpty() || destination == null || destination.isBlank()) {
            return false;
        }
        // Personal queues: Spring resolves these to the session's own user only.
        if (destination.startsWith("/user/")) {
            return true;
        }
        if (destination.startsWith(GROUP)) {
            String groupId = destination.substring(GROUP.length());
            return !groupId.isBlank()
                    && groupMemberRepository.existsByGroupIdAndUserId(groupId, UserIdNormaliser.normalise(userId));
        }
        if (destination.startsWith(CHAT)) {
            // Room ids are "<numberA>_<numberB>": only the two participants may listen.
            String[] parts = destination.substring(CHAT.length()).split("_");
            return parts.length == 2 && (me.equals(last10(parts[0])) || me.equals(last10(parts[1])));
        }
        if (destination.startsWith(CALL)) {
            String target = destination.substring(CALL.length()).trim();
            if (target.isEmpty()) return false;
            // Personal call topic (own number), or a call this user takes part in.
            if (target.matches("\\+?\\d+") && me.equals(last10(target))) {
                return true;
            }
            return callRecordRepository.findById(target)
                    .map(call -> me.equals(last10(call.getCallerId())) || me.equals(last10(call.getReceiverId())))
                    .orElse(false);
        }
        if (destination.startsWith(MEETSAFE)) {
            // Carries live location: only the initiator and the trusted friend. (Current apps get
            // updates on /user/queue/meetsafe; this keeps older builds working, safely.)
            String sessionId = destination.substring(MEETSAFE.length()).trim();
            return !sessionId.isEmpty() && meetSafeSessionRepository.findById(sessionId)
                    .map(s -> me.equals(last10(s.getUserId())) || me.equals(last10(s.getTrustedFriendId())))
                    .orElse(false);
        }
        // Remaining broadcast topic carries no private content.
        if (destination.equals("/topic/presence")) {
            return true;
        }
        // Raw /queue/... (other users' resolved queues) and anything unknown.
        return false;
    }
}
