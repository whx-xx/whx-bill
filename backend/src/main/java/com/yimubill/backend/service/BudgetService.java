package com.yimubill.backend.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.yimubill.backend.dto.budget.BudgetItemRequest;
import com.yimubill.backend.dto.budget.BudgetProgressItem;
import com.yimubill.backend.dto.budget.BudgetRequest;
import com.yimubill.backend.mapper.BudgetMapper;
import com.yimubill.backend.mapper.CategoryMapper;
import com.yimubill.backend.model.Budget;
import com.yimubill.backend.model.Category;
import com.yimubill.backend.model.TransactionRecord;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.YearMonth;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class BudgetService {

    private final BudgetMapper budgetMapper;
    private final CategoryMapper categoryMapper;
    private final TransactionService transactionService;

    public List<Budget> saveMonthlyBudget(Long userId, BudgetRequest request) {
        budgetMapper.delete(new LambdaQueryWrapper<Budget>()
                .eq(Budget::getUserId, userId)
                .eq(Budget::getMonth, request.getMonth()));
        List<Budget> budgets = new ArrayList<>();
        for (BudgetItemRequest item : request.getItems()) {
            Budget budget = new Budget();
            budget.setUserId(userId);
            budget.setMonth(request.getMonth());
            budget.setCategoryId(item.getCategoryId());
            budget.setAmount(item.getAmount());
            budgetMapper.insert(budget);
            budgets.add(budget);
        }
        return budgets;
    }

    public List<Budget> listMonthlyBudget(Long userId, String month) {
        return budgetMapper.selectList(new LambdaQueryWrapper<Budget>()
                .eq(Budget::getUserId, userId)
                .eq(Budget::getMonth, month)
                .orderByAsc(Budget::getCategoryId));
    }

    public List<BudgetProgressItem> getProgress(Long userId, String month) {
        YearMonth ym = YearMonth.parse(month);
        LocalDateTime start = ym.atDay(1).atStartOfDay();
        LocalDateTime end = LocalDateTime.of(LocalDate.of(ym.getYear(), ym.getMonth(), ym.lengthOfMonth()), java.time.LocalTime.MAX);

        List<Budget> budgets = listMonthlyBudget(userId, month);
        List<TransactionRecord> records = transactionService.listInRange(userId, start, end);
        List<Category> categories = categoryMapper.selectList(new LambdaQueryWrapper<Category>().eq(Category::getUserId, userId));
        Map<Long, String> categoryNameMap = categories.stream().collect(Collectors.toMap(Category::getId, Category::getName, (a, b) -> a));

        Map<Long, BigDecimal> expenseMap = records.stream()
                .filter(r -> "expense".equals(r.getType()) && r.getCategoryId() != null)
                .collect(Collectors.groupingBy(TransactionRecord::getCategoryId,
                        Collectors.mapping(TransactionRecord::getAmount,
                                Collectors.reducing(BigDecimal.ZERO, BigDecimal::add))));

        BigDecimal totalExpense = records.stream()
                .filter(r -> "expense".equals(r.getType()))
                .map(TransactionRecord::getAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        List<BudgetProgressItem> items = new ArrayList<>();
        for (Budget budget : budgets) {
            BigDecimal spent = budget.getCategoryId() == null ? totalExpense : expenseMap.getOrDefault(budget.getCategoryId(), BigDecimal.ZERO);
            items.add(BudgetProgressItem.builder()
                    .categoryId(budget.getCategoryId())
                    .categoryName(budget.getCategoryId() == null ? "总预算" : categoryNameMap.getOrDefault(budget.getCategoryId(), "未命名分类"))
                    .budgetAmount(budget.getAmount())
                    .spentAmount(spent)
                    .remainAmount(budget.getAmount().subtract(spent))
                    .build());
        }
        return items;
    }
}
