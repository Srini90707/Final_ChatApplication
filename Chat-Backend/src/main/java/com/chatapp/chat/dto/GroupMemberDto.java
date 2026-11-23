package com.chatapp.chat.dto;

import com.chatapp.chat.enums.GroupRole;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class GroupMemberDto {

    private String id;
    private String userId;        // Mobile number of the member
    private String name;          // Resolved contact display name
    private byte[] profileImage;  // Resolved contact avatar
    private GroupRole role;       // ADMIN or MEMBER
    private LocalDateTime joinedAt;
}
