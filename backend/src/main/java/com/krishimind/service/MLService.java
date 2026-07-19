package com.krishimind.service;

import com.krishimind.dto.ChatDTOs;
import com.krishimind.model.CropReport;
import com.krishimind.repository.CropReportRepository;
import com.krishimind.repository.UserRepository;
import lombok.Data;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.reactive.function.client.WebClient;
import reactor.core.publisher.Mono;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Slf4j
@Service
@RequiredArgsConstructor
public class MLService {

    private final CropReportRepository cropReportRepo;
    private final UserRepository userRepo;
    private final WebClient.Builder webClientBuilder;

    @Value("${app.ml.service.url}")
    private String mlServiceUrl;

    @Value("${app.upload.dir}")
    private String uploadDir;

    // ---- Crop Disease Detection ----

    public CropReport analyzeCropImage(String userId, String cropType,
                                       String fieldName, MultipartFile image) throws IOException {

        if (!userRepo.existsById(userId)) {
            throw new RuntimeException("User not found");
        }

        // 1. Save image to disk
        long startTime = System.currentTimeMillis();
        String imagePath = saveImage(image, userId);

        // 2. Call Flask ML microservice
        MLPredictionResponse flaskResponse = callFlaskMLService(imagePath, cropType);

        long processingTime = System.currentTimeMillis() - startTime;

        // 3. Build and persist CropReport
        CropReport report = CropReport.builder()
                .userId(userId)
                .cropType(cropType)
                .imagePath(imagePath)
                .fieldName(fieldName)
                .diseaseDetected(flaskResponse.isDiseaseDetected())
                .diseaseName(flaskResponse.getDiseaseName())
                .diseaseScientificName(flaskResponse.getDiseaseScientificName())
                .confidenceScore(flaskResponse.getConfidence())
                .healthScore(flaskResponse.getHealthScore())
                .recommendationEnglish(flaskResponse.getRecommendationEn())
                .recommendationHindi(flaskResponse.getRecommendationHi())
                .treatmentPlan(flaskResponse.getTreatmentPlan())
                .severity(mapSeverity(flaskResponse.getSeverity()))
                .processingTimeMs(processingTime)
                .createdAt(LocalDateTime.now())
                .build();

        CropReport saved = cropReportRepo.save(report);
        log.info("Crop analysis done for user {} — disease: {} confidence: {}%",
                userId, flaskResponse.getDiseaseName(), flaskResponse.getConfidence());

        return saved;
    }

    // ---- Call Flask ----

    private MLPredictionResponse callFlaskMLService(String imagePath, String cropType) {
        try {
            WebClient client = webClientBuilder
                    .baseUrl(mlServiceUrl)
                    .build();

            return client.post()
                    .uri("/api/predict")
                    .bodyValue(Map.of("image_path", imagePath, "crop_type", cropType))
                    .retrieve()
                    .bodyToMono(MLPredictionResponse.class)
                    .timeout(java.time.Duration.ofSeconds(10))
                    .onErrorResume(e -> {
                        log.warn("Flask ML service unavailable: {} — using fallback", e.getMessage());
                        return Mono.just(fallbackPrediction(cropType));
                    })
                    .block();
        } catch (Exception e) {
            log.error("ML service call failed: {}", e.getMessage());
            return fallbackPrediction(cropType);
        }
    }

    // ---- Graceful Fallback ----

    private MLPredictionResponse fallbackPrediction(String cropType) {
        MLPredictionResponse fallback = new MLPredictionResponse();
        fallback.setDiseaseDetected(false);
        fallback.setDiseaseName("Analysis Pending");
        fallback.setConfidence(0.0);
        fallback.setHealthScore(70);
        fallback.setSeverity("NONE");
        fallback.setRecommendationEn("ML service temporarily unavailable. Please retry in a moment.");
        fallback.setRecommendationHi("ML सेवा अस्थायी रूप से उपलब्ध नहीं है। कृपया पुनः प्रयास करें।");
        return fallback;
    }

    // ---- Save uploaded image ----

    private String saveImage(MultipartFile file, String userId) throws IOException {
        Path uploadPath = Paths.get(uploadDir, userId);
        Files.createDirectories(uploadPath);

        String filename = UUID.randomUUID() + "_" + file.getOriginalFilename();
        Path filePath = uploadPath.resolve(filename);
        Files.write(filePath, file.getBytes());

        return filePath.toString();
    }

    // ---- Chat about a specific report ----

    public ChatDTOs.ChatResponse chatAboutReport(String userId, String reportId, ChatDTOs.ChatRequest request) {
        CropReport report = cropReportRepo.findById(reportId)
                .orElseThrow(() -> new com.krishimind.exception.KrishiMindException("Report not found"));

        if (!report.getUserId().equals(userId)) {
            throw new org.springframework.security.access.AccessDeniedException(
                    "This report does not belong to the current user");
        }

        String language = request.getLanguage() != null ? request.getLanguage() : "en";

        Map<String, Object> reportContext = Map.of(
                "cropType", report.getCropType(),
                "diseaseName", report.getDiseaseName() != null ? report.getDiseaseName() : "",
                "diseaseScientificName", report.getDiseaseScientificName() != null ? report.getDiseaseScientificName() : "",
                "confidence", report.getConfidenceScore() != null ? report.getConfidenceScore() : 0.0,
                "healthScore", report.getHealthScore() != null ? report.getHealthScore() : 0,
                "severity", report.getSeverity() != null ? report.getSeverity().name() : "NONE",
                "treatmentPlan", report.getTreatmentPlan() != null ? report.getTreatmentPlan() : "",
                "recommendationEn", report.getRecommendationEnglish() != null ? report.getRecommendationEnglish() : "",
                "recommendationHi", report.getRecommendationHindi() != null ? report.getRecommendationHindi() : ""
        );

        try {
            WebClient client = webClientBuilder.baseUrl(mlServiceUrl).build();

            Map<String, Object> body = Map.of(
                    "report", reportContext,
                    "message", request.getMessage(),
                    "history", request.getHistory() != null ? request.getHistory() : List.of(),
                    "language", language
            );

            return client.post()
                    .uri("/api/chat")
                    .bodyValue(body)
                    .retrieve()
                    .bodyToMono(ChatDTOs.ChatResponse.class)
                    .timeout(java.time.Duration.ofSeconds(30))
                    .block();
        } catch (Exception e) {
            log.error("Chat call to ML service failed: {}", e.getMessage());
            ChatDTOs.ChatResponse fallback = new ChatDTOs.ChatResponse();
            fallback.setReply(language.equals("hi")
                    ? "अभी जवाब देने में समस्या हो रही है। कृपया थोड़ी देर बाद पुनः प्रयास करें।"
                    : "Having trouble responding right now. Please try again shortly.");
            fallback.setSource("ERROR_FALLBACK");
            fallback.setLanguage(language);
            return fallback;
        }
    }

    // ---- Fetch history ----

    public Page<CropReport> getReportHistory(String userId, int page, int size) {
        return cropReportRepo.findByUserIdOrderByCreatedAtDesc(userId, PageRequest.of(page, size));
    }

    public List<CropReport> getRecentReports(String userId) {
        return cropReportRepo.findTop5ByUserIdOrderByCreatedAtDesc(userId);
    }

    private CropReport.Severity mapSeverity(String s) {
        try {
            return CropReport.Severity.valueOf(s.toUpperCase());
        } catch (Exception e) {
            return CropReport.Severity.NONE;
        }
    }

    // ---- Flask Response DTO ----

    @Data
    public static class MLPredictionResponse {
        private boolean diseaseDetected;
        private String diseaseName;
        private String diseaseScientificName;
        private double confidence;
        private int healthScore;
        private String severity;
        private String recommendationEn;
        private String recommendationHi;
        private String treatmentPlan;
    }
}
