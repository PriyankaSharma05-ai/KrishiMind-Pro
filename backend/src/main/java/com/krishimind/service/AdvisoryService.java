package com.krishimind.service;

import com.krishimind.dto.AdvisoryDTOs;
import com.krishimind.exception.KrishiMindException;
import com.krishimind.model.Advisory;
import com.krishimind.repository.AdvisoryRepository;
import com.krishimind.repository.UserRepository;
import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.Data;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.web.reactive.function.client.WebClient;
import reactor.core.publisher.Mono;

import java.time.Duration;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

/**
 * Backs the general-purpose "AI Advisory" chatbot (as opposed to MLService's
 * chatAboutReport(), which is grounded in one specific crop report).
 *
 * This talks to Flask's /api/advisory route, which existed and worked fine —
 * nothing in the Spring Boot layer was ever calling it, and the Advisory
 * entity was never persisted anywhere. That's why the advisory chatbot had
 * nothing behind it.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class AdvisoryService {

    private final AdvisoryRepository advisoryRepo;
    private final UserRepository userRepo;
    private final WebClient.Builder webClientBuilder;

    @Value("${app.ml.service.url}")
    private String mlServiceUrl;

    public AdvisoryDTOs.AdvisoryResponse ask(String userId, AdvisoryDTOs.AdvisoryRequest request) {
        if (!userRepo.existsById(userId)) {
            throw new KrishiMindException("User not found");
        }

        String language = (request.getLanguage() != null && !request.getLanguage().isBlank())
                ? request.getLanguage() : "hi";

        FlaskAdvisoryResponse flaskResponse = callFlaskAdvisory(request.getQuestion(), language);

        Advisory.AdvisorySource source;
        try {
            source = Advisory.AdvisorySource.valueOf(flaskResponse.getSource());
        } catch (Exception e) {
            source = Advisory.AdvisorySource.CACHED;
        }

        Advisory advisory = Advisory.builder()
                .userId(userId)
                .question(request.getQuestion())
                .answer(flaskResponse.getAnswer())
                .language(language)
                .cropContext(request.getCropContext())
                .responseTimeMs(flaskResponse.getResponseTimeMs() != null
                        ? flaskResponse.getResponseTimeMs().longValue() : null)
                .source(source)
                .helpful(false)
                .createdAt(LocalDateTime.now())
                .build();

        Advisory saved = advisoryRepo.save(advisory);

        return AdvisoryDTOs.AdvisoryResponse.builder()
                .id(saved.getId())
                .question(saved.getQuestion())
                .answer(saved.getAnswer())
                .language(saved.getLanguage())
                .source(saved.getSource().name())
                .responseTimeMs(saved.getResponseTimeMs())
                .createdAt(saved.getCreatedAt())
                .build();
    }

    public Page<Advisory> getHistory(String userId, int page, int size) {
        return advisoryRepo.findByUserIdOrderByCreatedAtDesc(userId, PageRequest.of(page, size));
    }

    public List<Advisory> getRecent(String userId) {
        return advisoryRepo.findTop20ByUserIdOrderByCreatedAtDesc(userId);
    }

    private FlaskAdvisoryResponse callFlaskAdvisory(String question, String language) {
        try {
            WebClient client = webClientBuilder.baseUrl(mlServiceUrl).build();

            return client.post()
                    .uri("/api/advisory")
                    .bodyValue(Map.of("question", question, "language", language))
                    .retrieve()
                    .bodyToMono(FlaskAdvisoryResponse.class)
                    .timeout(Duration.ofSeconds(15))
                    .onErrorResume(e -> {
                        log.warn("Flask advisory service unavailable: {} — using fallback", e.getMessage());
                        return Mono.just(fallback(language));
                    })
                    .block();
        } catch (Exception e) {
            log.error("Advisory call failed: {}", e.getMessage());
            return fallback(language);
        }
    }

    private FlaskAdvisoryResponse fallback(String language) {
        FlaskAdvisoryResponse fb = new FlaskAdvisoryResponse();
        fb.setAnswer("hi".equals(language)
                ? "अभी सलाह सेवा उपलब्ध नहीं है। कृपया थोड़ी देर बाद पुनः प्रयास करें।"
                : "The advisory service is temporarily unavailable. Please try again shortly.");
        fb.setSource("CACHED");
        fb.setLanguage(language);
        fb.setResponseTimeMs(0.0);
        return fb;
    }

    // ---- Flask response shape: /api/advisory returns snake_case-free JSON
    // already (answer, source, language, response_time_ms) ----
    @Data
    public static class FlaskAdvisoryResponse {
        private String answer;
        private String source;
        private String language;
        @JsonProperty("response_time_ms")
        private Double responseTimeMs;
    }
}
