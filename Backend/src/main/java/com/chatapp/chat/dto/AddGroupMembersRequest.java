package com.chatapp.chat.dto;

import jakarta.validation.constraints.NotEmpty;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class AddGroupMembersRequest {

    /**
     * List of participant phone numbers to add.
     * All invited members must have an ACCEPTED connection with the current user (admin).
     */
    @NotEmpty(message = "At least one member must be specified")
    private List<String> memberIds;
}
