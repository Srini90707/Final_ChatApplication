package com.chatapp.call.service;

import io.agora.media.RtcTokenBuilder2;
import io.agora.media.RtcTokenBuilder2.Role;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

@Slf4j
@Service
public class AgoraTokenService {

    @Value("${app.agora.app-id}")
    private String appId;

    @Value("${app.agora.app-certificate}")
    private String appCertificate;

    /**
     * Each call gets a fresh token for its own channel, joined once at the start. With a 1-hour
     * token, calls were cut off by Agora at the 60-minute mark; 6 hours covers any real call.
     */
    private static final int TOKEN_EXPIRATION_IN_SECONDS = 6 * 3600;


    public String generateToken(String channelName, String userAccount) {
        if (appId == null || appId.isBlank() || appCertificate == null || appCertificate.isBlank()) {
            throw excitingIllegalStateException("Agora App ID and Certificate must be configured in application.yml");
        }

        RtcTokenBuilder2 tokenBuilder = new RtcTokenBuilder2();

        String token = tokenBuilder.buildTokenWithUid(
                appId,
                appCertificate,
                channelName,
                0,
                Role.ROLE_PUBLISHER,
                TOKEN_EXPIRATION_IN_SECONDS,
                TOKEN_EXPIRATION_IN_SECONDS
        );

        log.info("Generated Agora RTC AccessToken2 for channel: {} (userAccount: {})", channelName, userAccount);
        return token;
    }

    public String getAppId() {
        return appId;
    }

    private IllegalStateException excitingIllegalStateException(String message) {
        return new IllegalStateException(message);
    }
}
