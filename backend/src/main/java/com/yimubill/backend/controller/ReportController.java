package com.yimubill.backend.controller;

import com.yimubill.backend.common.ApiResponse;
import com.yimubill.backend.security.SecurityUtils;
import com.yimubill.backend.service.ReportMailService;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.util.Map;

@RestController
@RequestMapping("/api/reports")
@RequiredArgsConstructor
public class ReportController {

    private final ReportMailService reportMailService;

    @PostMapping("/test-email")
    public ApiResponse<Map<String, Object>> sendTestEmail() {
        reportMailService.sendTestEmail(SecurityUtils.currentUserId());
        return ApiResponse.ok(Map.of("success", true));
    }

    @PostMapping("/daily/send-now")
    public ApiResponse<Map<String, Object>> sendDailyReportNow() {
        LocalDate reportDate = LocalDate.now().minusDays(1);
        reportMailService.sendDailyReportNow(SecurityUtils.currentUserId(), reportDate);
        return ApiResponse.ok(Map.of("success", true, "reportDate", reportDate.toString()));
    }
}
