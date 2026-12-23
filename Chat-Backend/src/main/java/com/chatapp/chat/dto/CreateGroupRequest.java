package com.chatapp.chat.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class CreateGroupRequest {

    @NotBlank(message = "Group name is required")
    @Size(min = 1, max = 100, message = "Group name must be between 1 and 100 characters")
    private String name;

    @Size(max = 255, message = "Description must not exceed 255 characters")
    private String description;

    /**
     * New group photo as base64 (or a data:image/...;base64, URI); empty string removes it. Stored
     * in S3, the response carries its URL.
     */
    private String groupImage;

    /**
     * Optional creator/admin phone number fallback if JWT principal is not set
     */
    private String creatorId;

    /**
     * List of participant phone numbers to add.
     * All invited members must have an ACCEPTED connection with the creator.
     */
    @NotEmpty(message = "At least one member must be selected")
    private List<String> memberIds;
}
