package com.chatapp.user.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class DiscoverUserDto {

    private String number;
    private String name;
    private byte[] profileImage;

    /**
     * Relationship status relative to current user:
     * - "NONE": Not connected, show "+ Connect" button
     * - "PENDING_SENT": Request sent by current user, show "Requested" / "Cancel"
     * - "PENDING_RECEIVED": Request received, show "Accept" / "Decline"
     * - "ACCEPTED": Already connected friends, show "Message"
     */
    private String connectionStatus;

    /**
     * The ID of the connection record (if exists) for accepting/declining/canceling
     */
    private String connectionId;
}
