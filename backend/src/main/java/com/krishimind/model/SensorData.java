package com.krishimind.model;

import lombok.*;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.index.Indexed;
import org.springframework.data.mongodb.core.mapping.Document;

import java.time.LocalDateTime;

@Document(collection = "sensor_data")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class SensorData {

    @Id
    private String id;

    @Indexed
    private String userId;

    // Soil parameters
    private Double soilMoisture;      // percentage (0-100)

    private Double temperature;        // Celsius

    private Double humidity;           // percentage
    private Double soilPH;            // 0-14
    private Double nitrogen;           // kg/ha
    private Double phosphorus;         // kg/ha
    private Double potassium;          // kg/ha
    private Double electricalConductivity; // dS/m

    // Location metadata
    private String fieldName;
    private Double latitude;
    private Double longitude;

    // Device info
    @Indexed
    private String deviceId;           // Arduino device ID

    private SoilStatus soilStatus;

    @Indexed
    private LocalDateTime recordedAt;

    public void computeStatus() {
        if (soilMoisture == null) return;
        if (soilMoisture < 30) soilStatus = SoilStatus.DRY;
        else if (soilMoisture > 80) soilStatus = SoilStatus.WATERLOGGED;
        else soilStatus = SoilStatus.OPTIMAL;
    }

    public enum SoilStatus { DRY, OPTIMAL, WATERLOGGED }
}
