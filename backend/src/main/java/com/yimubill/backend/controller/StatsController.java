package com.yimubill.backend.controller;

import com.yimubill.backend.common.ApiResponse;
import com.yimubill.backend.dto.stats.CategoryBreakdownItem;
import com.yimubill.backend.dto.stats.OverviewResponse;
import com.yimubill.backend.dto.stats.TrendPoint;
import com.yimubill.backend.security.SecurityUtils;
import com.yimubill.backend.service.StatsService;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.util.List;

@RestController
@RequestMapping("/api/stats")
@RequiredArgsConstructor
public class StatsController {
    private final StatsService statsService;

    @GetMapping("/overview")
    public ApiResponse<OverviewResponse> overview(@RequestParam String month) {
        return ApiResponse.ok(statsService.overview(SecurityUtils.currentUserId(), month));
    }

    @GetMapping("/trend")
    public ApiResponse<List<TrendPoint>> trend(
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        return ApiResponse.ok(statsService.trend(SecurityUtils.currentUserId(), from, to));
    }

    @GetMapping("/category-breakdown")
    public ApiResponse<List<CategoryBreakdownItem>> categoryBreakdown(
            @RequestParam String month,
            @RequestParam(defaultValue = "expense") String type) {
        return ApiResponse.ok(statsService.breakdown(SecurityUtils.currentUserId(), month, type));
    }
}
