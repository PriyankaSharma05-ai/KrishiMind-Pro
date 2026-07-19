package com.krishimind.dto;

import jakarta.validation.constraints.NotBlank;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

public class AdvisoryDTOs {

    @Data
    public static class AdvisoryRequest {
        @NotBlank
        private String question;
        private String language;      // "hi" | "en" — defaults to "hi" server-side
        private String cropContext;   // optional crop type if the question is crop-specific
    }

    @Data @NoArgsConstructor @AllArgsConstructor @Builder
    public static class AdvisoryResponse {
        private String id;
        private String question;
        private String answer;
        private String language;
        private String source;        // LOCAL_RAG | CACHED | NOT_CONFIGURED | ERROR_FALLBACK
        private Long responseTimeMs;
        private LocalDateTime createdAt;
    }
}
