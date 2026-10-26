package com.chatapp.user.dto;

import com.chatapp.user.enums.ConnectionStatus;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDateTime;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ConnectionDto {

    private String id;
    private String senderId;
    private String senderName;
    private byte[] senderProfileImage;
    private String receiverId;
    private String receiverName;
    private byte[] receiverProfileImage;
    private ConnectionStatus status;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;
}
