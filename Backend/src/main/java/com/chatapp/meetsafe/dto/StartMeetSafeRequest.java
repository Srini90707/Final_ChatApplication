package com.chatapp.meetsafe.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.*;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class StartMeetSafeRequest {

    @NotBlank(message = "Trusted friend ID cannot be blank")
    private String trustedFriendId;

    @NotNull(message = "Meeting duration in minutes is required")
    @Min(value = 1, message = "Duration must be at least 1 minute")
    @Max(value = 1440, message = "Duration cannot exceed 24 hours")
    private Integer durationMinutes;

    private String note;

    private Double initialLatitude;

    private Double initialLongitude;

    private Double initialAccuracy;

    private Integer batteryLevel;
}
