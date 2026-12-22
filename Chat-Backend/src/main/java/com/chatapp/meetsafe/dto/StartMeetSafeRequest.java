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

    @jakarta.validation.constraints.Size(max = 255, message = "Note cannot exceed 255 characters")
    private String note;

    @jakarta.validation.constraints.DecimalMin("-90.0") @jakarta.validation.constraints.DecimalMax("90.0")
    private Double initialLatitude;

    @jakarta.validation.constraints.DecimalMin("-180.0") @jakarta.validation.constraints.DecimalMax("180.0")
    private Double initialLongitude;

    private Double initialAccuracy;

    @Min(0) @Max(100)
    private Integer batteryLevel;
}
