package com.chatapp.chat.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class MuteRequestDto {
    private String targetId;
    private String duration; // EIGHT_HOURS, ONE_WEEK, ALWAYS
    private String userId;   // Optional fallback if principal is missing
}

