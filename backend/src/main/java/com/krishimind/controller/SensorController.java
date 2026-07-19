package com.krishimind.controller;

import com.krishimind.dto.ApiResponse;
import com.krishimind.dto.SensorDTO;
import com.krishimind.model.User;
import com.krishimind.service.SensorService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/sensors")
@RequiredArgsConstructor
@SecurityRequirement(name = "bearerAuth")
@Tag(name = "Sensors", description = "Arduino IoT sensor data management")
public class SensorController {

    private final SensorService sensorService;

    @PostMapping
    @Operation(summary = "Post new sensor reading from Arduino")
    public ResponseEntity<ApiResponse<SensorDTO.SensorResponse>> addReading(
            @AuthenticationPrincipal User user,
            @Valid @RequestBody SensorDTO.SensorRequest request) {

        SensorDTO.SensorResponse saved = sensorService.saveSensorReading(user.getId(), request);
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("Sensor reading recorded", saved));
    }

    @GetMapping("/latest")
    @Operation(summary = "Get latest sensor reading for authenticated user")
    public ResponseEntity<ApiResponse<SensorDTO.SensorResponse>> getLatest(
            @AuthenticationPrincipal User user) {

        return sensorService.getLatestReading(user.getId())
                .map(r -> ResponseEntity.ok(ApiResponse.ok(r)))
                .orElseGet(() -> ResponseEntity.ok(ApiResponse.error("No sensor data found")));
    }

    @GetMapping("/history")
    @Operation(summary = "Get paginated sensor history")
    public ResponseEntity<ApiResponse<Page<SensorDTO.SensorResponse>>> getHistory(
            @AuthenticationPrincipal User user,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {

        return ResponseEntity.ok(ApiResponse.ok(sensorService.getHistory(user.getId(), page, size)));
    }

    @GetMapping("/weekly-trend")
    @Operation(summary = "Get last 7 days sensor trend")
    public ResponseEntity<ApiResponse<List<SensorDTO.SensorResponse>>> getWeeklyTrend(
            @AuthenticationPrincipal User user) {

        return ResponseEntity.ok(ApiResponse.ok(sensorService.getWeeklyTrend(user.getId())));
    }
}
