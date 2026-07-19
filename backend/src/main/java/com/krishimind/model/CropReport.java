package com.krishimind.model;

import lombok.*;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.index.Indexed;
import org.springframework.data.mongodb.core.mapping.Document;

import java.time.LocalDateTime;

@Document(collection = "crop_reports")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class CropReport {

    @Id
    private String id;

    @Indexed
    private String userId;

    private String cropType;           // wheat, rice, tomato, etc.

    private String imagePath;          // stored file path

    private Boolean diseaseDetected;

    private String diseaseName;        // e.g. "Wheat Yellow Rust"

    private String diseaseScientificName; // e.g. "Puccinia striiformis"

    private Double confidenceScore;    // 0-100

    private Integer healthScore;       // 0-100

    private String recommendationEnglish;

    private String recommendationHindi;

    private String treatmentPlan;

    private Long processingTimeMs;     // CNN inference time

    private Severity severity;

    private String fieldName;

    @Indexed
    private LocalDateTime createdAt;

    public enum Severity { NONE, MILD, MODERATE, SEVERE, CRITICAL }
}
