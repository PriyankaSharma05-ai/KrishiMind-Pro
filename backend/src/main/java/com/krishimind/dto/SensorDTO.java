package com.krishimind.dto;

import com.krishimind.model.SensorData;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

public class SensorDTO {

    // Inbound — from Arduino device
    @Data @NoArgsConstructor @AllArgsConstructor @Builder
    public static class SensorRequest {
        @NotNull
        @DecimalMin("0.0") @DecimalMax("100.0")
        private Double soilMoisture;

        @NotNull
        @DecimalMin("-10.0") @DecimalMax("60.0")
        private Double temperature;

        @DecimalMin("0.0") @DecimalMax("100.0")
        private Double humidity;

        @DecimalMin("0.0") @DecimalMax("14.0")
        private Double soilPH;

        private Double nitrogen;
        private Double phosphorus;
        private Double potassium;
        private Double electricalConductivity;

        private String fieldName;
        private Double latitude;
        private Double longitude;
        private String deviceId;
    }

    // Outbound — to frontend / WebSocket
    @Data @NoArgsConstructor @AllArgsConstructor @Builder
    public static class SensorResponse {
        private String id;
        private Double soilMoisture;
        private Double temperature;
        private Double humidity;
        private Double soilPH;
        private Double nitrogen;
        private Double phosphorus;
        private Double potassium;
        private String fieldName;
        private SensorData.SoilStatus soilStatus;
        private String alertMessage;
        private LocalDateTime recordedAt;

        public static SensorResponse from(SensorData s) {
            return SensorResponse.builder()
                    .id(s.getId())
                    .soilMoisture(s.getSoilMoisture())
                    .temperature(s.getTemperature())
                    .humidity(s.getHumidity())
                    .soilPH(s.getSoilPH())
                    .nitrogen(s.getNitrogen())
                    .phosphorus(s.getPhosphorus())
                    .potassium(s.getPotassium())
                    .fieldName(s.getFieldName())
                    .soilStatus(s.getSoilStatus())
                    .recordedAt(s.getRecordedAt())
                    .build();
        }
    }
}
