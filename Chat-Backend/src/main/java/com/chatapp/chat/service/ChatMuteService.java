package com.chatapp.chat.service;

import com.chatapp.chat.dto.MuteRequestDto;
import com.chatapp.chat.dto.MuteStatusDto;

import java.util.List;

public interface ChatMuteService {
    MuteStatusDto muteChat(String userId, MuteRequestDto request);
    MuteStatusDto unmuteChat(String userId, String targetId);
    boolean isMuted(String userId, String targetId);
    MuteStatusDto getMuteStatus(String userId, String targetId);
    List<MuteStatusDto> getActiveMutes(String userId);
}

