package com.chatapp.user.service.impl;

import com.chatapp.notification.service.PushNotificationService;
import com.chatapp.user.dto.BlockStatusDto;
import com.chatapp.user.dto.ConnectionDto;
import com.chatapp.user.dto.DiscoverPageDto;
import com.chatapp.user.dto.DiscoverUserDto;
import com.chatapp.user.dto.UserDto;
import com.chatapp.user.entity.User;
import com.chatapp.user.entity.UserConnection;
import com.chatapp.user.enums.ConnectionStatus;
import com.chatapp.user.helper.ConnectionHelper;
import com.chatapp.user.mapper.UserMapper;
import com.chatapp.user.repository.UserConnectionRepository;
import com.chatapp.user.repository.UserRepository;
import com.chatapp.user.service.ConnectionService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
@Transactional
public class ConnectionServiceImpl implements ConnectionService {

    private final UserConnectionRepository connectionRepository;
    private final UserRepository userRepository;
    private final UserMapper userMapper;
    private final PushNotificationService pushNotificationService;
    private final ConnectionHelper connectionHelper;

    @Override
    public ConnectionDto sendConnectionRequest(String senderId, String targetNumber) {
        User sender = connectionHelper.findUserOrThrow(senderId);
        User target = connectionHelper.findUserOrThrow(targetNumber);

        if (connectionHelper.isSamePhoneNumber(sender.getNumber(), target.getNumber())) {
            throw new IllegalArgumentException("You cannot send a connection request to yourself");
        }

        Optional<UserConnection> existingOpt = connectionRepository.findBetweenUsersFlexible(
                sender.getNumber(), target.getNumber()
        );

        UserConnection connection;
        if (existingOpt.isPresent()) {
            UserConnection existing = existingOpt.get();
            if (existing.getStatus() == ConnectionStatus.BLOCKED) {
                throw new IllegalStateException("Unable to connect with this user");
            }

            if (existing.getStatus() == ConnectionStatus.ACCEPTED) {
                return connectionHelper.toDto(existing, sender, target);
            }

            if (existing.getStatus() == ConnectionStatus.PENDING) {
                if (connectionHelper.isSamePhoneNumber(existing.getSenderId(), sender.getNumber())) {
                    return connectionHelper.toDto(existing, sender, target);
                } else {
                    existing.setStatus(ConnectionStatus.ACCEPTED);
                    connection = connectionRepository.save(existing);
                    log.info("Mutual connection request between {} and {} auto-accepted", sender.getNumber(), target.getNumber());
                }
            } else {
                existing.setSenderId(sender.getNumber());
                existing.setReceiverId(target.getNumber());
                existing.setStatus(ConnectionStatus.PENDING);
                connection = connectionRepository.save(existing);
            }
        } else {
            connection = UserConnection.builder()
                    .senderId(sender.getNumber())
                    .receiverId(target.getNumber())
                    .status(ConnectionStatus.PENDING)
                    .build();
            connection = connectionRepository.save(connection);
        }

        ConnectionDto dto = connectionHelper.toDto(connection, sender, target);

        connectionHelper.notifyUser(target.getNumber(), dto);

        if (connection.getStatus() == ConnectionStatus.PENDING) {
            pushNotificationService.sendConnectionNotification(
                    target.getNumber(),
                    "New Chat Request",
                    sender.getName() + " wants to connect with you.",
                    "NEW_REQUEST",
                    sender.getNumber()
            );
        } else if (connection.getStatus() == ConnectionStatus.ACCEPTED) {
            // The target had already asked the sender, so the sender's request completed theirs:
            // the target is the one to tell (the sender is the person tapping right now).
            connectionHelper.notifyUser(sender.getNumber(), dto);
            pushNotificationService.sendConnectionNotification(
                    target.getNumber(),
                    "Request Accepted",
                    sender.getName() + " accepted your chat request! Start chatting now.",
                    "REQUEST_ACCEPTED",
                    sender.getNumber()
            );
        }

        return dto;
    }

    @Override
    public ConnectionDto acceptConnectionRequest(String currentUserId, String connectionId) {
        User currentUser = connectionHelper.findUserOrThrow(currentUserId);
        UserConnection connection = connectionRepository.findById(connectionId)
                .orElseThrow(() -> new IllegalArgumentException("Connection request not found with ID: " + connectionId));

        if (!connectionHelper.isSamePhoneNumber(connection.getReceiverId(), currentUser.getNumber())) {
            throw new IllegalArgumentException("You are not authorized to accept this connection request");
        }

        if (connection.getStatus() == ConnectionStatus.ACCEPTED) {
            User sender = connectionHelper.findUserOrThrow(connection.getSenderId());
            return connectionHelper.toDto(connection, sender, currentUser);
        }
        // Only a pending request can be accepted. Otherwise a blocked user (the receiver of a BLOCKED
        // row, whose id they are sent) could "accept" the block away, or a cancelled request be revived.
        if (connection.getStatus() != ConnectionStatus.PENDING) {
            throw new IllegalStateException("This request is no longer available");
        }

        connection.setStatus(ConnectionStatus.ACCEPTED);
        UserConnection saved = connectionRepository.save(connection);

        User sender = connectionHelper.findUserOrThrow(saved.getSenderId());
        ConnectionDto dto = connectionHelper.toDto(saved, sender, currentUser);

        connectionHelper.notifyUser(sender.getNumber(), dto);
        connectionHelper.notifyUser(currentUser.getNumber(), dto);

        pushNotificationService.sendConnectionNotification(
                sender.getNumber(),
                "Request Accepted",
                currentUser.getName() + " accepted your chat request! Start chatting now.",
                "REQUEST_ACCEPTED",
                currentUser.getNumber()
        );

        return dto;
    }

    @Override
    public ConnectionDto rejectConnectionRequest(String currentUserId, String connectionId) {
        User currentUser = connectionHelper.findUserOrThrow(currentUserId);
        UserConnection connection = connectionRepository.findById(connectionId)
                .orElseThrow(() -> new IllegalArgumentException("Connection request not found with ID: " + connectionId));

        if (!connectionHelper.isSamePhoneNumber(connection.getReceiverId(), currentUser.getNumber()) &&
            !connectionHelper.isSamePhoneNumber(connection.getSenderId(), currentUser.getNumber())) {
            throw new IllegalArgumentException("You are not authorized to reject this connection request");
        }

        if (connection.getStatus() == ConnectionStatus.REJECTED) {
            User sender = connectionHelper.findUserOrThrow(connection.getSenderId());
            User receiver = connectionHelper.findUserOrThrow(connection.getReceiverId());
            return connectionHelper.toDto(connection, sender, receiver);
        }
        // Decline / cancel applies to pending requests only: it must not lift a block (either side
        // could otherwise call it with the block's id) or silently end an accepted friendship.
        if (connection.getStatus() == ConnectionStatus.ACCEPTED) {
            throw new IllegalStateException("You are already connected with this user");
        }
        if (connection.getStatus() != ConnectionStatus.PENDING) {
            throw new IllegalStateException("This request is no longer available");
        }

        connection.setStatus(ConnectionStatus.REJECTED);
        UserConnection saved = connectionRepository.save(connection);

        User sender = connectionHelper.findUserOrThrow(saved.getSenderId());
        User receiver = connectionHelper.findUserOrThrow(saved.getReceiverId());
        ConnectionDto dto = connectionHelper.toDto(saved, sender, receiver);

        connectionHelper.notifyUser(sender.getNumber(), dto);
        connectionHelper.notifyUser(receiver.getNumber(), dto);

        return dto;
    }

    @Override
    public void removeConnection(String currentUserId, String targetNumber) {
        User currentUser = connectionHelper.findUserOrThrow(currentUserId);
        User target = connectionHelper.findUserOrThrow(targetNumber);

        Optional<UserConnection> connectionOpt = connectionRepository.findBetweenUsersFlexible(
                currentUser.getNumber(), target.getNumber()
        );

        if (connectionOpt.isPresent()) {
            UserConnection conn = connectionOpt.get();
            connectionRepository.delete(conn);

            ConnectionDto removalDto = ConnectionDto.builder()
                    .id(conn.getId())
                    .senderId(currentUser.getNumber())
                    .receiverId(target.getNumber())
                    .status(ConnectionStatus.REJECTED)
                    .build();

            connectionHelper.notifyUser(currentUser.getNumber(), removalDto);
            connectionHelper.notifyUser(target.getNumber(), removalDto);
            log.info("Connection between {} and {} removed", currentUser.getNumber(), target.getNumber());
        }
    }

    @Override
    @Transactional(readOnly = true)
    public List<UserDto> getAcceptedFriends(String currentUserId) {
        User currentUser = connectionHelper.findUserOrThrow(currentUserId);
        // Returns both ACCEPTED and BLOCKED connections so conversations remain visible in the Chats tab
        List<UserConnection> activeConnections = connectionRepository.findAllActiveForUser(currentUser.getNumber());

        if (activeConnections.isEmpty()) {
            return Collections.emptyList();
        }

        Set<String> friendNumbers = new LinkedHashSet<>();
        for (UserConnection c : activeConnections) {
            if (connectionHelper.isSamePhoneNumber(c.getSenderId(), currentUser.getNumber())) {
                friendNumbers.add(c.getReceiverId());
            } else {
                friendNumbers.add(c.getSenderId());
            }
        }

        return resolveUsersInOrder(friendNumbers).stream()
                .map(userMapper::toDto)
                .collect(Collectors.toList());
    }

    @Override
    @Transactional(readOnly = true)
    public List<UserDto> getUnblockedFriends(String currentUserId) {
        User currentUser = connectionHelper.findUserOrThrow(currentUserId);
        List<UserConnection> activeConnections = connectionRepository.findAllActiveForUser(currentUser.getNumber());
        if (activeConnections.isEmpty()) {
            return Collections.emptyList();
        }

        // Partners with a BLOCKED row in either direction, from the same rows (no per-friend query).
        Set<String> blocked = new HashSet<>();
        for (UserConnection c : activeConnections) {
            if (c.getStatus() == ConnectionStatus.BLOCKED) {
                blocked.add(last10Digits(partnerOf(c, currentUser.getNumber())));
            }
        }

        Set<String> friendNumbers = new LinkedHashSet<>();
        for (UserConnection c : activeConnections) {
            String other = partnerOf(c, currentUser.getNumber());
            if (!blocked.contains(last10Digits(other))) {
                friendNumbers.add(other);
            }
        }

        return resolveUsersInOrder(friendNumbers).stream()
                .filter(u -> !blocked.contains(last10Digits(u.getNumber())))
                .map(userMapper::toDto)
                .collect(Collectors.toList());
    }

    @Override
    @Transactional(readOnly = true)
    public Set<String> getAcceptedPartnerIds(String userId) {
        if (userId == null || userId.isBlank()) {
            return Collections.emptySet();
        }
        Optional<User> user = userRepository.findByPhoneNormalized(userId);
        if (user.isEmpty()) {
            return Collections.emptySet();
        }
        String number = user.get().getNumber();
        Set<String> partners = new HashSet<>();
        for (UserConnection c : connectionRepository.findAllActiveForUser(number)) {
            if (c.getStatus() == ConnectionStatus.ACCEPTED) {
                partners.add(last10Digits(partnerOf(c, number)));
            }
        }
        return partners;
    }

    private String partnerOf(UserConnection c, String number) {
        return connectionHelper.isSamePhoneNumber(c.getSenderId(), number) ? c.getReceiverId() : c.getSenderId();
    }

    /**
     * Users for numbers that have no exact primary-key match, found by their last 10 digits in ONE
     * query. Same matching as {@link UserRepository#findByPhoneNormalized} (exact, or both at least
     * 10 characters with equal last 10), which used to run once per unmatched number.
     */
    private Map<String, User> resolveByLast10(Collection<String> unmatched) {
        Map<String, String> last10ByNumber = new LinkedHashMap<>();
        for (String num : unmatched) {
            if (num != null && num.length() >= 10) {
                last10ByNumber.put(num, num.substring(num.length() - 10));
            }
        }
        Map<String, User> result = new HashMap<>();
        if (last10ByNumber.isEmpty()) {
            return result;
        }
        Map<String, User> byLast10 = new HashMap<>();
        for (User u : userRepository.findAllByLast10In(new HashSet<>(last10ByNumber.values()))) {
            String n = u.getNumber();
            if (n != null && n.length() >= 10) {
                byLast10.putIfAbsent(n.substring(n.length() - 10), u);
            }
        }
        last10ByNumber.forEach((num, last10) -> {
            User u = byLast10.get(last10);
            if (u != null) {
                result.put(num, u);
            }
        });
        return result;
    }

    /**
     * Resolves phone numbers to users, preserving input order and de-duplicating by user.
     *
     * Loads every exact match in ONE query, and numbers stored in a different format in one more
     * (by last 10 digits). Previously this issued one query per number.
     */
    /**
     * Number -> user for the Requests / Pending lists in ONE query for exactly-stored numbers
     * (previously one query per request), with the format-tolerant lookup only for the rest.
     */
    private Map<String, User> loadUsersByNumber(Collection<String> numbers) {
        Map<String, User> byNumber = new HashMap<>();
        for (User u : userRepository.findAllById(new HashSet<>(numbers))) {
            byNumber.put(u.getNumber(), u);
        }
        List<String> unmatched = numbers.stream()
                .filter(num -> num != null && !byNumber.containsKey(num))
                .toList();
        byNumber.putAll(resolveByLast10(unmatched));
        return byNumber;
    }

    private List<User> resolveUsersInOrder(Collection<String> numbers) {
        Map<String, User> exactMatches = new HashMap<>();
        for (User u : userRepository.findAllById(numbers)) {
            exactMatches.put(u.getNumber(), u);
        }

        Map<String, User> formatMatches = resolveByLast10(numbers.stream()
                .filter(num -> num != null && !exactMatches.containsKey(num))
                .toList());

        List<User> result = new ArrayList<>();
        Set<String> seenIds = new HashSet<>();
        for (String num : numbers) {
            User user = exactMatches.get(num);
            if (user == null) {
                user = formatMatches.get(num);
            }
            if (user != null && seenIds.add(user.getNumber())) {
                result.add(user);
            }
        }
        return result;
    }

    @Override
    @Transactional(readOnly = true)
    public List<ConnectionDto> getIncomingPendingRequests(String currentUserId) {
        User currentUser = connectionHelper.findUserOrThrow(currentUserId);
        List<UserConnection> incoming = connectionRepository.findByReceiverIdAndStatusOrderByCreatedAtDesc(
                currentUser.getNumber(), ConnectionStatus.PENDING
        );

        if (incoming.isEmpty()) {
            return Collections.emptyList();
        }

        Map<String, User> senders = loadUsersByNumber(incoming.stream().map(UserConnection::getSenderId).toList());
        return incoming.stream()
                .map(c -> connectionHelper.toDto(c, senders.get(c.getSenderId()), currentUser))
                .sorted(NEWEST_REQUEST_FIRST)
                .collect(Collectors.toList());
    }

    @Override
    @Transactional(readOnly = true)
    public List<ConnectionDto> getOutgoingPendingRequests(String currentUserId) {
        User currentUser = connectionHelper.findUserOrThrow(currentUserId);
        List<UserConnection> outgoing = connectionRepository.findBySenderIdAndStatusOrderByCreatedAtDesc(
                currentUser.getNumber(), ConnectionStatus.PENDING
        );

        if (outgoing.isEmpty()) {
            return Collections.emptyList();
        }

        Map<String, User> receivers = loadUsersByNumber(outgoing.stream().map(UserConnection::getReceiverId).toList());
        return outgoing.stream()
                .map(c -> connectionHelper.toDto(c, currentUser, receivers.get(c.getReceiverId())))
                .sorted(NEWEST_REQUEST_FIRST)
                .collect(Collectors.toList());
    }

    /** Newest (re)sent request first; the DTO's createdAt is the time the request was last sent. */
    private static final Comparator<ConnectionDto> NEWEST_REQUEST_FIRST = Comparator.comparing(
            ConnectionDto::getCreatedAt, Comparator.nullsLast(Comparator.reverseOrder()));

    @Override
    @Transactional(readOnly = true)
    public long getPendingRequestCount(String currentUserId) {
        User currentUser = connectionHelper.findUserOrThrow(currentUserId);
        return connectionRepository.countByReceiverIdAndStatus(currentUser.getNumber(), ConnectionStatus.PENDING);
    }

    /** Legacy (unpaged) Discover for older app versions: capped so it can never load every user. */
    static final int LEGACY_DISCOVER_LIMIT = 100;
    static final int MAX_DISCOVER_PAGE_SIZE = 50;

    @Override
    @Transactional(readOnly = true)
    public List<DiscoverUserDto> getDiscoverUsers(String currentUserId) {
        return getDiscoverPage(currentUserId, null, 0, LEGACY_DISCOVER_LIMIT).getContent();
    }

    private static String last10Digits(String value) {
        String digits = value == null ? "" : value.replaceAll("\\D", "");
        return digits.length() > 10 ? digits.substring(digits.length() - 10) : digits;
    }

    /**
     * Discover People one page at a time, filtered and searched by the database. It used to load
     * every user (with profile photos) into memory and send them all on each screen open: with
     * thousands of users that is hundreds of MB per request.
     */
    @Override
    @Transactional(readOnly = true)
    public DiscoverPageDto getDiscoverPage(String currentUserId, String query, int page, int size) {
        User currentUser = connectionHelper.findUserOrThrow(currentUserId);
        int safePage = Math.max(0, page);
        int safeSize = Math.min(Math.max(1, size), Math.max(MAX_DISCOVER_PAGE_SIZE, LEGACY_DISCOVER_LIMIT));

        // The user's own connections (bounded by their contact count): statuses and exclusions.
        Map<String, UserConnection> connectionByLast10 = new HashMap<>();
        Set<String> excluded = new HashSet<>();
        String me = last10Digits(currentUser.getNumber());
        excluded.add(me);
        for (UserConnection c : connectionRepository.findAllForUser(currentUser.getNumber())) {
            String other = connectionHelper.isSamePhoneNumber(c.getSenderId(), currentUser.getNumber())
                    ? c.getReceiverId() : c.getSenderId();
            String key = last10Digits(other);
            connectionByLast10.put(key, c);
            if (c.getStatus() == ConnectionStatus.BLOCKED || c.getStatus() == ConnectionStatus.ACCEPTED) {
                excluded.add(key);
            }
        }

        String q = query == null ? "" : query.trim().toLowerCase(Locale.ROOT);
        String digits = q.replaceAll("\\D", "");
        org.springframework.data.domain.Slice<User> slice = userRepository.findDiscoverPage(
                excluded,
                q.isEmpty(),
                "%" + q.replace("%", "").replace("_", "") + "%",
                digits.isEmpty() ? "" : "%" + digits + "%",
                org.springframework.data.domain.PageRequest.of(safePage, safeSize));

        List<DiscoverUserDto> content = new ArrayList<>();
        for (User u : slice.getContent()) {
            String key = last10Digits(u.getNumber());
            if (excluded.contains(key)) continue; // numbers shorter than 10 digits
            UserConnection c = connectionByLast10.get(key);
            String status = "NONE";
            String connectionId = null;
            if (c != null) {
                connectionId = c.getId();
                if (c.getStatus() == ConnectionStatus.PENDING) {
                    status = connectionHelper.isSamePhoneNumber(c.getSenderId(), currentUser.getNumber())
                            ? "PENDING_SENT" : "PENDING_RECEIVED";
                }
            }
            content.add(DiscoverUserDto.builder()
                    .number(u.getNumber())
                    .name(u.getName())
                    .profileImage(u.getProfileImageUrl())
                    .connectionStatus(status)
                    .connectionId(connectionId)
                    .build());
        }
        return DiscoverPageDto.builder()
                .content(content)
                .page(safePage)
                .size(safeSize)
                .hasMore(slice.hasNext())
                .build();
    }

    @Override
    @Transactional(readOnly = true)
    public boolean areUsersConnected(String userA, String userB) {
        if (userA == null || userB == null || userA.isBlank() || userB.isBlank()) {
            return false;
        }

        Optional<User> uA = userRepository.findByPhoneNormalized(userA);
        Optional<User> uB = userRepository.findByPhoneNormalized(userB);

        if (uA.isEmpty() || uB.isEmpty()) {
            return false;
        }

        return connectionRepository.areConnected(uA.get().getNumber(), uB.get().getNumber());
    }

    @Override
    @Transactional
    public ConnectionDto blockUser(String currentUserId, String targetNumber) {
        User currentUser = connectionHelper.findUserOrThrow(currentUserId);
        User target = connectionHelper.findUserOrThrow(targetNumber);

        Optional<UserConnection> existingOpt = connectionRepository.findBetweenUsersFlexible(
                currentUser.getNumber(), target.getNumber()
        );

        UserConnection connection;
        if (existingOpt.isPresent()) {
            connection = existingOpt.get();
            connection.setSenderId(currentUser.getNumber());
            connection.setReceiverId(target.getNumber());
            connection.setStatus(ConnectionStatus.BLOCKED);
        } else {
            connection = UserConnection.builder()
                    .senderId(currentUser.getNumber())
                    .receiverId(target.getNumber())
                    .status(ConnectionStatus.BLOCKED)
                    .build();
        }

        UserConnection saved = connectionRepository.save(connection);
        ConnectionDto dto = connectionHelper.toDto(saved, currentUser, target);

        connectionHelper.notifyUser(currentUser.getNumber(), dto);
        connectionHelper.notifyUser(target.getNumber(), dto);
        log.info("User {} blocked target {}", currentUser.getNumber(), target.getNumber());
        return dto;
    }

    @Override
    @Transactional
    public ConnectionDto unblockUser(String currentUserId, String targetNumber) {
        User currentUser = connectionHelper.findUserOrThrow(currentUserId);
        User target = connectionHelper.findUserOrThrow(targetNumber);

        Optional<UserConnection> existingOpt = connectionRepository.findBetweenUsersFlexible(
                currentUser.getNumber(), target.getNumber()
        );

        if (existingOpt.isEmpty() || existingOpt.get().getStatus() != ConnectionStatus.BLOCKED) {
            return ConnectionDto.builder()
                    .senderId(currentUser.getNumber())
                    .receiverId(target.getNumber())
                    .status(ConnectionStatus.ACCEPTED)
                    .build();
        }

        UserConnection connection = existingOpt.get();
        if (!connectionHelper.isSamePhoneNumber(connection.getSenderId(), currentUser.getNumber())) {
            throw new IllegalArgumentException("Only the user who initiated the block can unblock");
        }

        // Restore directly to ACCEPTED so conversation continues normal flow without resending request
        connection.setStatus(ConnectionStatus.ACCEPTED);
        UserConnection saved = connectionRepository.save(connection);

        ConnectionDto dto = connectionHelper.toDto(saved, currentUser, target);

        connectionHelper.notifyUser(currentUser.getNumber(), dto);
        connectionHelper.notifyUser(target.getNumber(), dto);
        log.info("User {} unblocked target {}, restored to ACCEPTED", currentUser.getNumber(), target.getNumber());
        return dto;
    }

    @Override
    @Transactional(readOnly = true)
    public List<UserDto> getBlockedUsers(String currentUserId) {
        User currentUser = connectionHelper.findUserOrThrow(currentUserId);
        List<UserConnection> blockedConns = connectionRepository.findBlockedBySenderId(currentUser.getNumber());

        if (blockedConns.isEmpty()) {
            return Collections.emptyList();
        }

        Set<String> blockedNumbers = blockedConns.stream()
                .map(UserConnection::getReceiverId)
                .collect(Collectors.toCollection(LinkedHashSet::new));

        return resolveUsersInOrder(blockedNumbers).stream()
                .map(userMapper::toDto)
                .collect(Collectors.toList());
    }

    @Override
    @Transactional(readOnly = true)
    public boolean isBlocked(String userA, String userB) {
        if (userA == null || userB == null || userA.isBlank() || userB.isBlank()) {
            return false;
        }

        Optional<User> uA = userRepository.findByPhoneNormalized(userA);
        Optional<User> uB = userRepository.findByPhoneNormalized(userB);

        if (uA.isEmpty() || uB.isEmpty()) {
            return false;
        }

        return connectionRepository.isBlockedBetween(uA.get().getNumber(), uB.get().getNumber());
    }

    /** "+" optional, then digits only, at least 10: matched exactly by findBetweenUsersFlexible. */
    private static final java.util.regex.Pattern CANONICAL_PHONE = java.util.regex.Pattern.compile("\\+?\\d{10,}");

    private static boolean isCanonicalPhone(String number) {
        return number != null && CANONICAL_PHONE.matcher(number).matches();
    }

    @Override
    @Transactional(readOnly = true)
    public BlockStatusDto getBlockStatus(String currentUserId, String targetNumber) {
        if (currentUserId == null || targetNumber == null || currentUserId.isBlank() || targetNumber.isBlank()) {
            return BlockStatusDto.builder().blocked(false).blockedByMe(false).blockedByThem(false).build();
        }

        Optional<User> uA = userRepository.findByPhoneNormalized(currentUserId);
        Optional<User> uB = userRepository.findByPhoneNormalized(targetNumber);

        if (uA.isEmpty() || uB.isEmpty()) {
            return BlockStatusDto.builder().blocked(false).blockedByMe(false).blockedByThem(false).build();
        }

        String numA = uA.get().getNumber();
        String numB = uB.get().getNumber();

        // 1. Direct check between the two users using flexible matching
        Optional<UserConnection> connOpt = connectionRepository.findBetweenUsersFlexible(numA, numB);
        if (connOpt.isPresent() && connOpt.get().getStatus() == ConnectionStatus.BLOCKED) {
            UserConnection conn = connOpt.get();
            boolean byMe = connectionHelper.isSamePhoneNumber(conn.getSenderId(), numA);
            return BlockStatusDto.builder()
                    .blocked(true)
                    .blockedByMe(byMe)
                    .blockedByThem(!byMe)
                    .build();
        }

        // 2. Resilient check across user's connections, for numbers the indexed pair query above
        //    cannot match exactly (shorter than 10 digits, or containing spaces/dashes). For normal
        //    numbers step 1 is already exhaustive, and this scan of every connection the user has
        //    used to run on every chat open and every connection event for no result.
        if (isCanonicalPhone(numA) && isCanonicalPhone(numB)) {
            return BlockStatusDto.builder().blocked(false).blockedByMe(false).blockedByThem(false).build();
        }
        List<UserConnection> allConns = connectionRepository.findAllForUser(numA);
        for (UserConnection c : allConns) {
            if (c.getStatus() == ConnectionStatus.BLOCKED) {
                if (connectionHelper.isSamePhoneNumber(c.getSenderId(), numB) ||
                    connectionHelper.isSamePhoneNumber(c.getReceiverId(), numB)) {
                    boolean byMe = connectionHelper.isSamePhoneNumber(c.getSenderId(), numA);
                    return BlockStatusDto.builder()
                            .blocked(true)
                            .blockedByMe(byMe)
                            .blockedByThem(!byMe)
                            .build();
                }
            }
        }

        return BlockStatusDto.builder().blocked(false).blockedByMe(false).blockedByThem(false).build();
    }
}
