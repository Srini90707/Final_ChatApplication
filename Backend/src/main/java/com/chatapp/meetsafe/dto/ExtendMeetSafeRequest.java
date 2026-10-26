package com.chatapp.meetsafe.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import lombok.*;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ExtendMeetSafeRequest {

    @NotNull(message = "Additional duration minutes is required")
    @Min(value = 1, message = "Extension must be at least 1 minute")
    @Max(value = 480, message = "Extension cannot exceed 8 hours")
    private Integer additionalMinutes;
}
