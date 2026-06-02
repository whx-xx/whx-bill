package com.yimubill.backend.controller;

import com.yimubill.backend.common.ApiResponse;
import com.yimubill.backend.dto.budget.BudgetProgressItem;
import com.yimubill.backend.dto.budget.BudgetRequest;
import com.yimubill.backend.model.Budget;
import com.yimubill.backend.security.SecurityUtils;
import com.yimubill.backend.service.BudgetService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/budgets")
@RequiredArgsConstructor
public class BudgetController {

    private final BudgetService budgetService;

    @PostMapping("/monthly")
    public ApiResponse<List<Budget>> saveMonthly(@Valid @RequestBody BudgetRequest request) {
        return ApiResponse.ok(budgetService.saveMonthlyBudget(SecurityUtils.currentUserId(), request));
    }

    @GetMapping("/monthly")
    public ApiResponse<List<Budget>> listMonthly(@RequestParam String month) {
        return ApiResponse.ok(budgetService.listMonthlyBudget(SecurityUtils.currentUserId(), month));
    }

    @GetMapping("/progress")
    public ApiResponse<List<BudgetProgressItem>> progress(@RequestParam String month) {
        return ApiResponse.ok(budgetService.getProgress(SecurityUtils.currentUserId(), month));
    }
}
