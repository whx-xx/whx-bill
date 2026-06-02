package com.yimubill.backend.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.yimubill.backend.dto.stats.CategoryBreakdownItem;
import com.yimubill.backend.dto.stats.OverviewResponse;
import com.yimubill.backend.dto.stats.TrendPoint;
import com.yimubill.backend.mapper.CategoryMapper;
import com.yimubill.backend.model.Category;
import com.yimubill.backend.model.TransactionRecord;
import lombok.RequiredArgsConstructor;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.YearMonth;
import java.util.*;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class StatsService {
    private final TransactionService transactionService;
    private final CategoryMapper categoryMapper;

    @Cacheable(cacheNames = "statsOverview", key = "'overview:' + #userId + ':' + #month")
    public OverviewResponse overview(Long userId, String month) {
        YearMonth ym = YearMonth.parse(month);
        LocalDateTime start = ym.atDay(1).atStartOfDay();
        LocalDateTime end = LocalDateTime.of(LocalDate.of(ym.getYear(), ym.getMonth(), ym.lengthOfMonth()), java.time.LocalTime.MAX);
        List<TransactionRecord> records = transactionService.listInRange(userId, start, end);
        BigDecimal income = records.stream()
                .filter(r -> "income".equals(r.getType()))
                .map(TransactionRecord::getAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal expense = records.stream()
                .filter(r -> "expense".equals(r.getType()))
                .map(TransactionRecord::getAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        return OverviewResponse.builder()
                .month(month)
                .incomeTotal(income)
                .expenseTotal(expense)
                .balance(income.subtract(expense))
                .build();
    }

    @Cacheable(cacheNames = "statsTrend", key = "'trend:' + #userId + ':' + #from + ':' + #to")
    public List<TrendPoint> trend(Long userId, LocalDate from, LocalDate to) {
        LocalDateTime start = from.atStartOfDay();
        LocalDateTime end = LocalDateTime.of(to, java.time.LocalTime.MAX);
        List<TransactionRecord> records = transactionService.listInRange(userId, start, end);
        Map<LocalDate, List<TransactionRecord>> daily = records.stream()
                .collect(Collectors.groupingBy(r -> r.getOccurTime().toLocalDate()));
        List<TrendPoint> points = new ArrayList<>();
        LocalDate cursor = from;
        while (!cursor.isAfter(to)) {
            List<TransactionRecord> dayRecords = daily.getOrDefault(cursor, List.of());
            BigDecimal income = dayRecords.stream().filter(r -> "income".equals(r.getType())).map(TransactionRecord::getAmount).reduce(BigDecimal.ZERO, BigDecimal::add);
            BigDecimal expense = dayRecords.stream().filter(r -> "expense".equals(r.getType())).map(TransactionRecord::getAmount).reduce(BigDecimal.ZERO, BigDecimal::add);
            points.add(TrendPoint.builder().date(cursor.toString()).income(income).expense(expense).build());
            cursor = cursor.plusDays(1);
        }
        return points;
    }

    @Cacheable(cacheNames = "statsBreakdown", key = "'breakdown:' + #userId + ':' + #month + ':' + #type")
    public List<CategoryBreakdownItem> breakdown(Long userId, String month, String type) {
        YearMonth ym = YearMonth.parse(month);
        LocalDateTime start = ym.atDay(1).atStartOfDay();
        LocalDateTime end = LocalDateTime.of(LocalDate.of(ym.getYear(), ym.getMonth(), ym.lengthOfMonth()), java.time.LocalTime.MAX);
        List<TransactionRecord> records = transactionService.listInRange(userId, start, end).stream()
                .filter(r -> type.equals(r.getType()) && r.getCategoryId() != null)
                .toList();
        Map<Long, BigDecimal> grouped = records.stream().collect(Collectors.groupingBy(TransactionRecord::getCategoryId,
                Collectors.mapping(TransactionRecord::getAmount, Collectors.reducing(BigDecimal.ZERO, BigDecimal::add))));
        Map<Long, String> categoryMap = categoryMapper.selectList(new LambdaQueryWrapper<Category>().eq(Category::getUserId, userId))
                .stream().collect(Collectors.toMap(Category::getId, Category::getName, (a, b) -> a));
        return grouped.entrySet().stream()
                .map(e -> CategoryBreakdownItem.builder()
                        .categoryId(e.getKey())
                        .categoryName(categoryMap.getOrDefault(e.getKey(), "未命名分类"))
                        .amount(e.getValue())
                        .build())
                .sorted((a, b) -> b.getAmount().compareTo(a.getAmount()))
                .toList();
    }
}
