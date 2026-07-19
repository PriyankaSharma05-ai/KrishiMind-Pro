package com.krishimind.controller;

import com.krishimind.dto.ApiResponse;
import com.krishimind.model.CropReport;
import com.krishimind.model.User;
import com.krishimind.service.MLService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.List;

@RestController
@RequestMapping("/api/crops")
@RequiredArgsConstructor
@SecurityRequirement(name = "bearerAuth")
@Tag(name = "Crop Analysis", description = "CNN-based crop disease detection")
public class CropController {

    private final MLService mlService;

    @PostMapping(value = "/analyze", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @Operation(summary = "Upload crop image for CNN disease detection")
    public ResponseEntity<ApiResponse<CropReport>> analyzeCrop(
            @AuthenticationPrincipal User user,
            @RequestParam("cropType") String cropType,
            @RequestParam(value = "fieldName", required = false) String fieldName,
            @RequestParam("image") MultipartFile image) throws IOException {

        if (image.isEmpty()) {
            return ResponseEntity.badRequest()
                    .body(ApiResponse.error("Image file is required"));
        }

        CropReport report = mlService.analyzeCropImage(user.getId(), cropType, fieldName, image);
        return ResponseEntity.ok(ApiResponse.ok("Crop analysis complete", report));
    }

    @PostMapping("/{reportId}/chat")
    @Operation(summary = "Chat with the AI about a specific crop report (precautions, follow-up questions)")
    public ResponseEntity<ApiResponse<com.krishimind.dto.ChatDTOs.ChatResponse>> chatAboutReport(
            @AuthenticationPrincipal User user,
            @PathVariable String reportId,
            @jakarta.validation.Valid @RequestBody com.krishimind.dto.ChatDTOs.ChatRequest request) {

        com.krishimind.dto.ChatDTOs.ChatResponse response =
                mlService.chatAboutReport(user.getId(), reportId, request);
        return ResponseEntity.ok(ApiResponse.ok(response));
    }

    @GetMapping("/history")
    @Operation(summary = "Get paginated crop report history")
    public ResponseEntity<ApiResponse<Page<CropReport>>> getHistory(
            @AuthenticationPrincipal User user,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size) {

        return ResponseEntity.ok(ApiResponse.ok(mlService.getReportHistory(user.getId(), page, size)));
    }

    @GetMapping("/recent")
    @Operation(summary = "Get 5 most recent crop reports")
    public ResponseEntity<ApiResponse<List<CropReport>>> getRecent(
            @AuthenticationPrincipal User user) {

        return ResponseEntity.ok(ApiResponse.ok(mlService.getRecentReports(user.getId())));
    }
}
