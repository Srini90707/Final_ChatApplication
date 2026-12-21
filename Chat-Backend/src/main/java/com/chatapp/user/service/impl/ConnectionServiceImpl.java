package com.chatapp.user.service.impl;

import com.chatapp.notification.service.PushNotificationService;
import com.chatapp.user.dto.BlockStatusDto;
import com.chatapp.user.dto.ConnectionDto;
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
            connectionHelper.notifyUser(sender.getNumber(), dto);
            pushNotificationService.sendConnectionNotification(
                    sender.getNumber(),
                    "Request Accepted",
                    target.getName() + " accepted your chat request! Start chatting now.",
                    "REQUEST_ACCEPTED",
                    target.getNumber()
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

    /**
     * Resolves phone numbers to users, preserving input order and de-duplicating by user.
     *
     * Loads every exact match in ONE query, and only falls back to the format-tolerant per-number
     * lookup for numbers stored in a different format. Previously this issued one (non-indexed)
     * query per number.
     */
    private List<User> resolveUsersInOrder(Collection<String> numbers) {
        Map<String, User> exactMatches = new HashMap<>();
        for (User u : userRepository.findAllById(numbers)) {
            exactMatches.put(u.getNumber(), u);
        }

        List<User> result = new ArrayList<>();
        Set<String> seenIds = new HashSet<>();
        for (String num : numbers) {
            User user = exactMatches.get(num);
            if (user == null) {
                user = userRepository.findByPhoneNormalized(num).orElse(null);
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

        return incoming.stream()
                .map(c -> {
                    User sender = userRepository.findByPhoneNormalized(c.getSenderId()).orElse(null);
                    return connectionHelper.toDto(c, sender, currentUser);
                })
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

        return outgoing.stream()
                .map(c -> {
                    User receiver = userRepository.findByPhoneNormalized(c.getReceiverId()).orElse(null);
                    return connectionHelper.toDto(c, currentUser, receiver);
                })
                .collect(Collectors.toList());
    }

    @Override
    @Transactional(readOnly = true)
    public long getPendingRequestCount(String currentUserId) {
        User currentUser = connectionHelper.findUserOrThrow(currentUserId);
        return connectionRepository.countByReceiverIdAndStatus(currentUser.getNumber(), ConnectionStatus.PENDING);
    }

    @Override
    @Transactional(readOnly = true)
    public List<DiscoverUserDto> getDiscoverUsers(String currentUserId) {
        User currentUser = connectionHelper.findUserOrThrow(currentUserId);
        List<User> allOtherUsers = userRepository.findByNumberNot(currentUser.getNumber());

        if (allOtherUsers.isEmpty()) {
            return Collections.emptyList();
        }

        List<UserConnection> allConnections = connectionRepository.findAllForUser(currentUser.getNumber());
        Map<String, UserConnection> connectionMap = new HashMap<>();
        // Every key (raw / digits / last-10) of a counterpart with a BLOCKED or ACCEPTED connection.
        // Replaces two database queries per listed user (isBlockedBetween + areConnected), which made
        // this endpoint O(users) round trips. allConnections already holds every connection of the
        // current user, in any number format, so the answer is the same.
        Set<String> excludedCounterpartKeys = new HashSet<>();
        for (UserConnection c : allConnections) {
            String otherNumber = connectionHelper.isSamePhoneNumber(c.getSenderId(), currentUser.getNumber())
                    ? c.getReceiverId()
                    : c.getSenderId();
            connectionMap.put(otherNumber, c);
            boolean excluded = c.getStatus() == ConnectionStatus.BLOCKED || c.getStatus() == ConnectionStatus.ACCEPTED;
            if (excluded) {
                excludedCounterpartKeys.add(otherNumber);
            }
            String digits = otherNumber.replaceAll("\\D", "");
            if (!digits.isEmpty()) {
                connectionMap.put(digits, c);
                if (excluded) {
                    excludedCounterpartKeys.add(digits);
                }
                if (digits.length() >= 10) {
                    String last10 = digits.substring(digits.length() - 10);
                    connectionMap.put(last10, c);
                    if (excluded) {
                        excludedCounterpartKeys.add(last10);
                    }
                }
            }
        }

        return allOtherUsers.stream()
                .filter(u -> {
                    // 1 + 2. Blocked users and already-accepted friends never appear in Discover People
                    String uDigits = u.getNumber().replaceAll("\\D", "");
                    if (excludedCounterpartKeys.contains(u.getNumber())
                            || (!uDigits.isEmpty() && excludedCounterpartKeys.contains(uDigits))
                            || (uDigits.length() >= 10
                                && excludedCounterpartKeys.contains(uDigits.substring(uDigits.length() - 10)))) {
                        return false;
                    }

                    // 3. Check connection from user's active connections map
                    UserConnection c = connectionMap.get(u.getNumber());
                    if (c == null) {
                        String digits = u.getNumber().replaceAll("\\D", "");
                        if (!digits.isEmpty()) {
                            c = connectionMap.get(digits);
                            if (c == null && digits.length() >= 10) {
                                c = connectionMap.get(digits.substring(digits.length() - 10));
                            }
                        }
                    }

                    // Exclude blocked or accepted connections completely from Discover People
                    if (c != null) {
                        if (c.getStatus() == ConnectionStatus.BLOCKED || c.getStatus() == ConnectionStatus.ACCEPTED) {
                            return false;
                        }
                    }
                    return true;
                })
                .map(u -> {
                    UserConnection c = connectionMap.get(u.getNumber());
                    if (c == null) {
                        String digits = u.getNumber().replaceAll("\\D", "");
                        if (!digits.isEmpty()) {
                            c = connectionMap.get(digits);
                            if (c == null && digits.length() >= 10) {
                                c = connectionMap.get(digits.substring(digits.length() - 10));
                            }
                        }
                    }
                    String status = "NONE";
                    String connectionId = null;

                    if (c != null) {
                        connectionId = c.getId();
                        if (c.getStatus() == ConnectionStatus.ACCEPTED) {
                            status = "ACCEPTED";
                        } else if (c.getStatus() == ConnectionStatus.PENDING) {
                            if (connectionHelper.isSamePhoneNumber(c.getSenderId(), currentUser.getNumber())) {
                                status = "PENDING_SENT";
                            } else {
                                status = "PENDING_RECEIVED";
                            }
                        } else if (c.getStatus() == ConnectionStatus.REJECTED) {
                            status = "NONE";
                        }
                    }

                    return DiscoverUserDto.builder()
                            .number(u.getNumber())
                            .name(u.getName())
                            .profileImage(u.getProfileImage())
                            .connectionStatus(status)
                            .connectionId(connectionId)
                            .build();
                })
                .collect(Collectors.toList());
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

        // 2. Resilient check across user's connections (handling phone formatting/prefix variants)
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
