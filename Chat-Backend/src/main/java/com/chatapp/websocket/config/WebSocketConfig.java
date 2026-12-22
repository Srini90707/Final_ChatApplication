package com.chatapp.websocket.config;

import com.chatapp.security.jwt.service.JwtService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.messaging.Message;
import org.springframework.messaging.MessageChannel;
import org.springframework.messaging.MessageDeliveryException;
import org.springframework.messaging.simp.config.ChannelRegistration;
import org.springframework.messaging.simp.config.MessageBrokerRegistry;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.ChannelInterceptor;
import org.springframework.messaging.support.MessageHeaderAccessor;
import org.springframework.scheduling.concurrent.ThreadPoolTaskScheduler;
import org.springframework.web.socket.config.annotation.WebSocketTransportRegistration;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.web.socket.config.annotation.EnableWebSocketMessageBroker;
import org.springframework.web.socket.config.annotation.StompEndpointRegistry;
import org.springframework.web.socket.config.annotation.WebSocketMessageBrokerConfigurer;

import java.util.Collections;
import java.util.List;

@Configuration
@EnableWebSocketMessageBroker
@Order(Ordered.HIGHEST_PRECEDENCE + 99)
@RequiredArgsConstructor
@Slf4j
public class WebSocketConfig implements WebSocketMessageBrokerConfigurer {

    static final long HEARTBEAT_MS = 25_000;

    private final JwtService jwtService;

    @org.springframework.beans.factory.annotation.Value("${app.websocket.inbound-threads:32}")
    private int inboundThreads;

    @org.springframework.beans.factory.annotation.Value("${app.websocket.outbound-threads:16}")
    private int outboundThreads;
    private ThreadPoolTaskScheduler heartbeatScheduler;

    /** Not a bean: a TaskScheduler bean would replace the one @Scheduled jobs use. */
    private synchronized ThreadPoolTaskScheduler heartbeatScheduler() {
        if (heartbeatScheduler == null) {
            ThreadPoolTaskScheduler scheduler = new ThreadPoolTaskScheduler();
            scheduler.setPoolSize(2);
            scheduler.setThreadNamePrefix("ws-heartbeat-");
            scheduler.setDaemon(true);
            scheduler.initialize();
            heartbeatScheduler = scheduler;
        }
        return heartbeatScheduler;
    }

    /**
     * A slow or stalled client must not hold server memory: frames to one session are buffered up
     * to this size/time, after which that session alone is closed (the app reconnects).
     */
    @Override
    public void configureWebSocketTransport(WebSocketTransportRegistration registration) {
        registration.setSendTimeLimit(15_000)
                .setSendBufferSizeLimit(512 * 1024)
                .setMessageSizeLimit(128 * 1024);
    }
    private final TopicSubscriptionGuard subscriptionGuard;

    /**
     * 1. MESSAGE BROKER CONFIGURATION
     * Controls where messages are routed between clients and server.
     */
    @Override
    public void configureMessageBroker(MessageBrokerRegistry registry) {
        // "/user" must NOT be a broker prefix (it is the user-destination prefix below). With it
        // listed, every SUBSCRIBE to /user/queue/... was also registered verbatim by the broker
        // under the same subscription id, shadowing the resolved per-session subscription, so
        // nothing sent with convertAndSendToUser (messages, read receipts, connection events,
        // typing) was ever delivered to the personal queues.
        // Heartbeats both ways (when the client asks for them, as the app does): a phone that lost
        // its network without closing the socket is detected within ~3 intervals and its session,
        // buffers and "online" state are released, instead of lingering for hours on a half-open
        // TCP connection.
        registry.enableSimpleBroker("/topic", "/queue")
                .setHeartbeatValue(new long[]{HEARTBEAT_MS, HEARTBEAT_MS})
                .setTaskScheduler(heartbeatScheduler());

        registry.setApplicationDestinationPrefixes("/app");

        registry.setUserDestinationPrefix("/user");
        // Frames to one session leave in the order they were sent (a reply never overtakes the
        // message it answers), while different sessions are still sent in parallel.
        registry.setPreservePublishOrder(true);
    }

    /**
     * 2. STOMP WEBSOCKET ENDPOINTS
     * Defines the URL where mobile apps and browsers connect.
     */
    @Override
    public void registerStompEndpoints(StompEndpointRegistry registry) {
        // One session's frames are handled in arrival order, so a user's quick successive messages
        // are saved and delivered in the order they were typed. Different users still run in parallel.
        registry.setPreserveReceiveOrder(true);

        registry.addEndpoint("/ws")
                .setAllowedOriginPatterns("*");

        registry.addEndpoint("/ws-sockjs")
                .setAllowedOriginPatterns("*")
                .withSockJS();
    }

    /**
     * 3. INBOUND CHANNEL SECURITY INTERCEPTOR
     * Authenticates the user during the STOMP connection handshake using JWT.
     */
    @Override
    public void configureClientInboundChannel(ChannelRegistration registration) {
        // Sends run their database work on these threads. Spring's default is 2 per CPU core, which
        // on a small 2-vCPU server is only 4 threads for every user's messages.
        registration.taskExecutor()
                .corePoolSize(inboundThreads)
                .maxPoolSize(inboundThreads)
                .keepAliveSeconds(60);
        registration.interceptors(new ChannelInterceptor() {
            @Override
            public Message<?> preSend(Message<?> message, MessageChannel channel) {
                StompHeaderAccessor accessor =
                        MessageHeaderAccessor.getAccessor(message, StompHeaderAccessor.class);

                if (accessor != null && StompCommand.CONNECT.equals(accessor.getCommand())) {
                    authenticateStompConnection(accessor);
                }

                if (accessor != null && StompCommand.SUBSCRIBE.equals(accessor.getCommand())) {
                    String user = accessor.getUser() != null ? accessor.getUser().getName() : null;
                    String destination = accessor.getDestination();
                    if (!subscriptionGuard.canSubscribe(user, destination)) {
                        // Dropped, not an ERROR frame: an ERROR would close the whole connection,
                        // and a client still subscribed to a group it just left would reconnect
                        // in a loop. The subscription simply never receives anything.
                        log.info("WebSocket SUBSCRIBE to {} refused for {}", destination, user);
                        return null;
                    }
                }

                return message;
            }
        });
    }

    /**
     * Authenticates a STOMP CONNECT with the access token. A connection without a valid ACCESS
     * token is refused: the session identity is what every @MessageMapping handler trusts as the
     * sender, so an anonymous or self-declared identity must never get through. The client
     * refreshes its token and reconnects when it receives the resulting ERROR frame.
     */
    private void authenticateStompConnection(StompHeaderAccessor accessor) {
        String userNumber = jwtService.getNumberFromAccessToken(extractToken(accessor)).orElse(null);
        if (userNumber == null) {
            log.debug("WebSocket CONNECT rejected: missing, invalid or expired access token");
            throw new MessageDeliveryException("Unauthorized: invalid or expired access token");
        }

        Authentication auth = new UsernamePasswordAuthenticationToken(
                userNumber,
                null,
                Collections.emptyList()
        );
        accessor.setUser(auth);
        log.debug("WebSocket connected & authenticated for user: {}", userNumber);
    }

    /**
     * Extracts the JWT token from either 'Authorization: Bearer <token>' or STOMP passcode.
     */
    private String extractToken(StompHeaderAccessor accessor) {
        List<String> authHeaders = accessor.getNativeHeader("Authorization");
        if (authHeaders != null && !authHeaders.isEmpty()) {
            String header = authHeaders.get(0);
            if (header != null && header.startsWith("Bearer ")) {
                return header.substring(7);
            }
            return header;
        }

        return accessor.getPasscode();
    }

    @Override
    public void configureClientOutboundChannel(ChannelRegistration registration) {
        registration.taskExecutor()
                .corePoolSize(outboundThreads)
                .maxPoolSize(outboundThreads)
                .keepAliveSeconds(60);
    }
}
