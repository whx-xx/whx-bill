package com.yimubill.backend.controller;

import com.yimubill.backend.common.ApiResponse;
import com.yimubill.backend.security.SecurityUtils;
import com.yimubill.backend.service.CsvService;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.Map;

@RestController
@RequiredArgsConstructor
public class CsvController {
    private final CsvService csvService;

    @PostMapping("/api/import/csv")
    public ApiResponse<Map<String, Integer>> importCsv(@RequestPart("file") MultipartFile file) {
        int imported = csvService.importCsv(SecurityUtils.currentUserId(), file);
        return ApiResponse.ok(Map.of("imported", imported));
    }

    @GetMapping("/api/export/csv")
    public ResponseEntity<String> exportCsv(
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        String content = csvService.exportCsv(SecurityUtils.currentUserId(), from.atStartOfDay(), LocalDateTime.of(to, LocalTime.MAX));
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=transactions.csv")
                .contentType(MediaType.parseMediaType("text/csv;charset=UTF-8"))
                .body(content);
    }
}
