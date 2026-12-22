package com.chatapp.admin.security;

import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Component;

/**
 * Sends admin password-reset codes by email over SMTP (configure SMTP_HOST, SMTP_USERNAME,
 * SMTP_PASSWORD and MAIL_FROM). Sent on the async executor, so the forgot-password answer takes the
 * same time whether or not the address belongs to an admin.
 */
@Slf4j
@Component
public class AdminMailer {

    private final ObjectProvider<JavaMailSender> mailSender;
    private final String from;
    private final String appName;
    private final boolean hostSet;

    public AdminMailer(ObjectProvider<JavaMailSender> mailSender,
                       @Value("${app.admin.mail-from:}") String from,
                       @Value("${app.admin.app-name:Chat Admin}") String appName,
                       @Value("${spring.mail.host:}") String host) {
        this.mailSender = mailSender;
        this.hostSet = host != null && !host.isBlank();
        this.from = from == null ? "" : from.trim();
        this.appName = appName;
    }

    /** True when SMTP and a sender address are configured. */
    public boolean isConfigured() {
        return hostSet && mailSender.getIfAvailable() != null && !from.isEmpty();
    }

    @Async
    public void sendResetCode(String to, String code, long validMinutes) {
        JavaMailSender sender = mailSender.getIfAvailable();
        if (!hostSet || sender == null || from.isEmpty()) {
            log.warn("Admin reset email not sent: mail is not configured");
            return;
        }
        SimpleMailMessage message = new SimpleMailMessage();
        message.setFrom(from);
        message.setTo(to);
        message.setSubject(appName + " password reset code");
        message.setText("Your password reset code is: " + code + "\n\n"
                + "It expires in " + validMinutes + " minutes and can be used once.\n"
                + "If you did not ask to reset your password, ignore this email: your password stays the same.\n");
        try {
            sender.send(message);
            log.info("Admin password reset code emailed");
        } catch (Exception e) {
            log.warn("Admin reset email failed: {}", e.getClass().getSimpleName());
        }
    }
}
