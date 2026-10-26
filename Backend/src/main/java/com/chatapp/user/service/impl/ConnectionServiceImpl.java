package com.chatapp.user.service.impl;

import com.chatapp.notification.service.PushNotificationService;
import com.chatapp.user.dto.ConnectionDto;
import com.chatapp.user.dto.DiscoverUserDto;
import com.chatapp.user.dto.UserDto;
import com.chatapp.user.entity.User;
import com.chatapp.user.entity.UserConnection;
import com.chatapp.user.enums.ConnectionStatus;
import com.chatapp.user.exception.UserNotFoundException;
import com.chatapp.user.mapper.UserMapper;
import com.chatapp.user.repository.UserConnectionRepository;
import com.chatapp.user.repository.UserRepository;
import com.chatapp.user.service.ConnectionService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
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
    private final SimpMessagingTemplate messagingTemplate;
    private final PushNotificationService pushNotificationService;

    @Override
    public ConnectionDto sendConnectionRequest(String senderId, String targetNumber) {
        if (senderId == null || targetNumber == null) {
            throw new IllegalArgumentException("Sender and target numbers must not be null");
        }

        User sender = findUserOrThrow(senderId);
        User target = findUserOrThrow(targetNumber);

        if (sender.getNumber().equals(target.getNumber())) {
            throw new IllegalArgumentException("You cannot send a connection request to yourself");
        }

        Optional<UserConnection> existingOpt = connectionRepository.findBetweenUsers(
                sender.getNumber(), target.getNumber()
        );

        UserConnection connection;
        if (existingOpt.isPresent()) {
            UserConnection existing = existingOpt.get();
            if (existing.getStatus() == ConnectionStatus.BLOCKED) {
                throw new IllegalStateException("Unable to connect with this user");
            }

            if (existing.getStatus() == ConnectionStatus.ACCEPTED) {
                throw new IllegalStateException("You are already connected with " + target.getName());
            }

            if (existing.getStatus() == ConnectionStatus.PENDING) {
                if (existing.getSenderId().equals(sender.getNumber())) {
                    throw new IllegalStateException("Connection request already sent and pending");
                } else {
                    // Target had already sent a request to sender; auto-accept it!
                    existing.setStatus(ConnectionStatus.ACCEPTED);
                    connection = connectionRepository.save(existing);
                    log.info("Mutual connection request between {} and {} auto-accepted", sender.getNumber(), target.getNumber());
                }
            } else {
                // If previously REJECTED, permit re-sending the request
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

        ConnectionDto dto = toDto(connection, sender, target);

        // 1. Deliver live notification via WebSocket
        notifyUser(target.getNumber(), dto);

        // 2. Dispatch background push notification
        if (connection.getStatus() == ConnectionStatus.PENDING) {
            pushNotificationService.sendConnectionNotification(
                    target.getNumber(),
                    "New Chat Request",
                    sender.getName() + " wants to connect with you.",
                    "NEW_REQUEST",
                    sender.getNumber()
            );
        } else if (connection.getStatus() == ConnectionStatus.ACCEPTED) {
            notifyUser(sender.getNumber(), dto);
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
        User currentUser = findUserOrThrow(currentUserId);
        UserConnection connection = connectionRepository.findById(connectionId)
                .orElseThrow(() -> new IllegalArgumentException("Connection request not found with ID: " + connectionId));

        if (!connection.getReceiverId().equals(currentUser.getNumber())) {
            throw new IllegalArgumentException("You are not authorized to accept this connection request");
        }

        // Idempotency: if already accepted, return existing connection without duplicate push
        if (connection.getStatus() == ConnectionStatus.ACCEPTED) {
            User sender = findUserOrThrow(connection.getSenderId());
            return toDto(connection, sender, currentUser);
        }

        connection.setStatus(ConnectionStatus.ACCEPTED);
        UserConnection saved = connectionRepository.save(connection);

        User sender = findUserOrThrow(saved.getSenderId());
        ConnectionDto dto = toDto(saved, sender, currentUser);

        // Notify both users in real time via WebSocket
        notifyUser(sender.getNumber(), dto);
        notifyUser(currentUser.getNumber(), dto);

        // Send push notification to original requester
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
        User currentUser = findUserOrThrow(currentUserId);
        UserConnection connection = connectionRepository.findById(connectionId)
                .orElseThrow(() -> new IllegalArgumentException("Connection request not found with ID: " + connectionId));

        if (!connection.getReceiverId().equals(currentUser.getNumber()) &&
            !connection.getSenderId().equals(currentUser.getNumber())) {
            throw new IllegalArgumentException("You are not authorized to reject this connection request");
        }

        // Idempotency: if already rejected, return cleanly
        if (connection.getStatus() == ConnectionStatus.REJECTED) {
            User sender = findUserOrThrow(connection.getSenderId());
            User receiver = findUserOrThrow(connection.getReceiverId());
            return toDto(connection, sender, receiver);
        }

        connection.setStatus(ConnectionStatus.REJECTED);
        UserConnection saved = connectionRepository.save(connection);

        User sender = findUserOrThrow(saved.getSenderId());
        User receiver = findUserOrThrow(saved.getReceiverId());
        ConnectionDto dto = toDto(saved, sender, receiver);

        // Notify via WebSocket so UI updates state
        notifyUser(sender.getNumber(), dto);
        notifyUser(receiver.getNumber(), dto);

        return dto;
    }

    @Override
    public void removeConnection(String currentUserId, String targetNumber) {
        User currentUser = findUserOrThrow(currentUserId);
        User target = findUserOrThrow(targetNumber);

        Optional<UserConnection> connectionOpt = connectionRepository.findBetweenUsers(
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

            notifyUser(currentUser.getNumber(), removalDto);
            notifyUser(target.getNumber(), removalDto);
            log.info("Connection between {} and {} removed", currentUser.getNumber(), target.getNumber());
        }
    }

    @Override
    @Transactional(readOnly = true)
    public List<UserDto> getAcceptedFriends(String currentUserId) {
        User currentUser = findUserOrThrow(currentUserId);
        List<UserConnection> acceptedConnections = connectionRepository.findAllAcceptedForUser(currentUser.getNumber());

        if (acceptedConnections.isEmpty()) {
            return Collections.emptyList();
        }

        Set<String> friendNumbers = new LinkedHashSet<>();
        for (UserConnection c : acceptedConnections) {
            if (c.getSenderId().equals(currentUser.getNumber())) {
                friendNumbers.add(c.getReceiverId());
            } else {
                friendNumbers.add(c.getSenderId());
            }
        }

        List<User> friends = userRepository.findAllById(friendNumbers);
        return friends.stream()
                .map(userMapper::toDto)
                .collect(Collectors.toList());
    }

    @Override
    @Transactional(readOnly = true)
    public List<ConnectionDto> getIncomingPendingRequests(String currentUserId) {
        User currentUser = findUserOrThrow(currentUserId);
        List<UserConnection> incoming = connectionRepository.findByReceiverIdAndStatusOrderByCreatedAtDesc(
                currentUser.getNumber(), ConnectionStatus.PENDING
        );

        if (incoming.isEmpty()) {
            return Collections.emptyList();
        }

        return incoming.stream()
                .map(c -> {
                    User sender = userRepository.findByPhoneNormalized(c.getSenderId()).orElse(null);
                    return toDto(c, sender, currentUser);
                })
                .collect(Collectors.toList());
    }

    @Override
    @Transactional(readOnly = true)
    public List<ConnectionDto> getOutgoingPendingRequests(String currentUserId) {
        User currentUser = findUserOrThrow(currentUserId);
        List<UserConnection> outgoing = connectionRepository.findBySenderIdAndStatusOrderByCreatedAtDesc(
                currentUser.getNumber(), ConnectionStatus.PENDING
        );

        if (outgoing.isEmpty()) {
            return Collections.emptyList();
        }

        return outgoing.stream()
                .map(c -> {
                    User receiver = userRepository.findByPhoneNormalized(c.getReceiverId()).orElse(null);
                    return toDto(c, currentUser, receiver);
                })
                .collect(Collectors.toList());
    }

    @Override
    @Transactional(readOnly = true)
    public long getPendingRequestCount(String currentUserId) {
        User currentUser = findUserOrThrow(currentUserId);
        return connectionRepository.countByReceiverIdAndStatus(currentUser.getNumber(), ConnectionStatus.PENDING);
    }

    @Override
    @Transactional(readOnly = true)
    public List<DiscoverUserDto> getDiscoverUsers(String currentUserId) {
        User currentUser = findUserOrThrow(currentUserId);
        List<User> allOtherUsers = userRepository.findByNumberNot(currentUser.getNumber());

        if (allOtherUsers.isEmpty()) {
            return Collections.emptyList();
        }

        List<UserConnection> allConnections = connectionRepository.findAllForUser(currentUser.getNumber());
        Map<String, UserConnection> connectionMap = new HashMap<>();
        for (UserConnection c : allConnections) {
            String otherNumber = c.getSenderId().equals(currentUser.getNumber())
                    ? c.getReceiverId()
                    : c.getSenderId();
            connectionMap.put(otherNumber, c);
        }

        return allOtherUsers.stream()
                .map(u -> {
                    UserConnection c = connectionMap.get(u.getNumber());
                    String status = "NONE";
                    String connectionId = null;

                    if (c != null) {
                        connectionId = c.getId();
                        if (c.getStatus() == ConnectionStatus.ACCEPTED) {
                            status = "ACCEPTED";
                        } else if (c.getStatus() == ConnectionStatus.PENDING) {
                            if (c.getSenderId().equals(currentUser.getNumber())) {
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

    // --- Private Helper Methods ---

    private User findUserOrThrow(String identifier) {
        return userRepository.findByPhoneNormalized(identifier)
                .orElseThrow(() -> new UserNotFoundException("User not found with phone/ID: " + identifier));
    }

    private ConnectionDto toDto(UserConnection connection, User sender, User receiver) {
        return ConnectionDto.builder()
                .id(connection.getId())
                .senderId(connection.getSenderId())
                .senderName(sender != null ? sender.getName() : connection.getSenderId())
                .senderProfileImage(sender != null ? sender.getProfileImage() : null)
                .receiverId(connection.getReceiverId())
                .receiverName(receiver != null ? receiver.getName() : connection.getReceiverId())
                .receiverProfileImage(receiver != null ? receiver.getProfileImage() : null)
                .status(connection.getStatus())
                .createdAt(connection.getCreatedAt() != null ? connection.getCreatedAt() : LocalDateTime.now())
                .updatedAt(connection.getUpdatedAt() != null ? connection.getUpdatedAt() : LocalDateTime.now())
                .build();
    }

    private void notifyUser(String recipientNumber, ConnectionDto dto) {
        if (recipientNumber == null || recipientNumber.isBlank()) return;

        messagingTemplate.convertAndSendToUser(recipientNumber, "/queue/connections", dto);
        if (recipientNumber.startsWith("+")) {
            messagingTemplate.convertAndSendToUser(recipientNumber.substring(1), "/queue/connections", dto);
        } else {
            messagingTemplate.convertAndSendToUser("+" + recipientNumber, "/queue/connections", dto);
        }
    }
}
