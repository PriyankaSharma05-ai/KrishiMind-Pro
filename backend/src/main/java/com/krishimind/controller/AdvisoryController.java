package com.krishimind.controller;

import com.krishimind.dto.AdvisoryDTOs;
import com.krishimind.dto.ApiResponse;
import com.krishimind.model.Advisory;
import com.krishimind.model.User;
import com.krishimind.service.AdvisoryService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/advisory")
@RequiredArgsConstructor
@SecurityRequirement(name = "bearerAuth")
@Tag(name = "AI Advisory", description = "General-purpose Hindi/English farming advisory chatbot")
public class AdvisoryController {

    private final AdvisoryService advisoryService;

    @PostMapping
    @Operation(summary = "Ask the AI Advisory chatbot a farming question")
    public ResponseEntity<ApiResponse<AdvisoryDTOs.AdvisoryResponse>> ask(
            @AuthenticationPrincipal User user,
            @Valid @RequestBody AdvisoryDTOs.AdvisoryRequest request) {

        AdvisoryDTOs.AdvisoryResponse response = advisoryService.ask(user.getId(), request);
        return ResponseEntity.ok(ApiResponse.ok(response));
    }

    @GetMapping("/history")
    @Operation(summary = "Get paginated advisory chat history")
    public ResponseEntity<ApiResponse<Page<Advisory>>> getHistory(
            @AuthenticationPrincipal User user,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size) {

        return ResponseEntity.ok(ApiResponse.ok(advisoryService.getHistory(user.getId(), page, size)));
    }

    @GetMapping("/recent")
    @Operation(summary = "Get the 20 most recent advisory Q&As")
    public ResponseEntity<ApiResponse<List<Advisory>>> getRecent(
            @AuthenticationPrincipal User user) {

        return ResponseEntity.ok(ApiResponse.ok(advisoryService.getRecent(user.getId())));
    }
}
