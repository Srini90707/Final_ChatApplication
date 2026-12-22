package com.chatapp.meetsafe.dto;

import jakarta.validation.constraints.NotNull;
import lombok.*;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class UpdateLocationRequest {

    @NotNull(message = "Latitude is required")
    @jakarta.validation.constraints.DecimalMin("-90.0") @jakarta.validation.constraints.DecimalMax("90.0")
    private Double latitude;

    @NotNull(message = "Longitude is required")
    @jakarta.validation.constraints.DecimalMin("-180.0") @jakarta.validation.constraints.DecimalMax("180.0")
    private Double longitude;

    private Double accuracy;

    @jakarta.validation.constraints.Min(0) @jakarta.validation.constraints.Max(100)
    private Integer batteryLevel;
}
