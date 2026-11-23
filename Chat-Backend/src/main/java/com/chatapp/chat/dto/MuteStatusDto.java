package com.chatapp.chat.dto;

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
    private boolean isMuted;
    private String mutedUntil; // ISO-8601 string or null for ALWAYS
}

