package com.chatapp;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableAsync;
import org.springframework.scheduling.annotation.EnableScheduling;

@EnableAsync
@EnableScheduling
@SpringBootApplication
public class ChatApplication {

    static {
        // Every timestamp is a zone-less LocalDateTime that the apps read as UTC. Pin the JVM to UTC
        // (before anything reads the clock) so the host's own zone (IST on a local machine, anything
        // on a VPS) can never shift message times, call times or Meet Safe deadlines.
        java.util.TimeZone.setDefault(java.util.TimeZone.getTimeZone("UTC"));
    }

    public static void main(String[] args) {
        SpringApplication.run(ChatApplication.class, args);
    }
}
