package com.chatapp.chat.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class MuteStatusDto {
    private String targetId;
    /**
     * Named explicitly: Lombok's getter for a boolean "isMuted" is isMuted(), which Jackson would
     * publish as "muted". The app reads "isMuted", so every status read looked unmuted.
     */
    @JsonProperty("isMuted")
    private boolean isMuted;
    private String mutedUntil; // ISO-8601 string or null for ALWAYS
}

