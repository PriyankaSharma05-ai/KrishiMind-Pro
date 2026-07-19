package com.krishimind.dto;

import jakarta.validation.constraints.NotBlank;
import lombok.Data;

import java.util.List;

public class ChatDTOs {

    @Data
    public static class ChatMessage {
        private String role;    // "user" | "assistant"
        private String content;
    }

    @Data
    public static class ChatRequest {
        @NotBlank
        private String message;
        private List<ChatMessage> history;
        private String language; // "en" | "hi"
    }

    @Data
    public static class ChatResponse {
        private String reply;
        private String source;
        private String language;
    }
}
