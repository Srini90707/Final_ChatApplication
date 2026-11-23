package com.chatapp.call.helper;

import com.chatapp.call.dto.CallSignalDto;
import com.chatapp.user.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Component;

import java.util.LinkedHashSet;
import java.util.Set;

@Slf4j
@Component
@RequiredArgsConstructor
public class CallSignalDispatcher {

    private final SimpMessagingTemplate messagingTemplate;
    private final UserRepository userRepository;

    /**
     * Relays call signaling events across all phone variants (+country, non-+, 10-digit)
     * so that callee / caller connects regardless of client identifier formatting.
     */
    public void relaySignalToUser(String userPhone, CallSignalDto signal) {
        if (userPhone == null || userPhone.isBlank()) {
            return;
        }

        Set<String> targetVariants = new LinkedHashSet<>();
        targetVariants.add(userPhone.trim());

        // 1. Look up recipient in DB to get their exact authenticated registration number (e.g. +917672010079)
        try {
            userRepository.findByPhoneNormalized(userPhone).ifPresent(u -> {
                if (u.getNumber() != null && !u.getNumber().isBlank()) {
                    targetVariants.add(u.getNumber().trim());
                    if (u.getNumber().startsWith("+")) {
                        targetVariants.add(u.getNumber().substring(1).trim());
                    }
                }
            });
        } catch (Exception e) {
            log.warn("Error looking up user for call signal relay: {}", e.getMessage());
        }

        // 2. Add standard country code and 10-digit variants
        String digitsOnly = userPhone.replaceAll("\\D", "");
        if (!digitsOnly.isEmpty()) {
            targetVariants.add(digitsOnly);
            targetVariants.add("+" + digitsOnly);
            if (digitsOnly.length() >= 10) {
                String last10 = digitsOnly.substring(digitsOnly.length() - 10);
                targetVariants.add(last10);
                targetVariants.add("+" + last10);
                targetVariants.add("+91" + last10);
                targetVariants.add("91" + last10);
            }
        }

        log.info("Relaying call signal [{}] (callId: {}) to user targets: {}", signal.getType(), signal.getCallId(), targetVariants);
        for (String target : targetVariants) {
            messagingTemplate.convertAndSendToUser(target, "/queue/call", signal);
            messagingTemplate.convertAndSend("/topic/call." + target, signal);
        }

        if (signal.getCallId() != null && !signal.getCallId().isBlank()) {
            messagingTemplate.convertAndSend("/topic/call." + signal.getCallId().trim(), signal);
        }
    }
}
