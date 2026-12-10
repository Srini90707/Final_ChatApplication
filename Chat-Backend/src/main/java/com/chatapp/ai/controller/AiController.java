package com.chatapp.ai.controller;

import com.chatapp.ai.dto.ChatRequest;
import com.chatapp.ai.service.AiService;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/ai")
public class AiController {

    private final AiService aiService;

    public AiController(AiService aiService) {
        this.aiService = aiService;
    }

    @PostMapping("/ask")
    public String askQuestion(@RequestBody ChatRequest request) {
        return aiService.askQuestion(request.getQuestion());
    }
}
