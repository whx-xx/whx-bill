package com.yimubill.backend.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.yimubill.backend.dto.report.BookSummaryDTO;
import com.yimubill.backend.dto.report.CategorySummaryDTO;
import com.yimubill.backend.dto.report.DailyReportDTO;
import com.yimubill.backend.mapper.AccountMapper;
import com.yimubill.backend.mapper.CategoryMapper;
import com.yimubill.backend.model.Account;
import com.yimubill.backend.model.Category;
import com.yimubill.backend.model.TransactionRecord;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class ReportService {

    private final TransactionService transactionService;
    private final CategoryMapper categoryMapper;
    private final AccountMapper accountMapper;

    public DailyReportDTO buildDailyReport(Long userId, LocalDate reportDate) {
        LocalDateTime start = reportDate.atStartOfDay();
        LocalDateTime end = LocalDateTime.of(reportDate, LocalTime.MAX);
        List<TransactionRecord> records = transactionService.listInRange(userId, start, end);
        Map<Long, String> categoryMap = categoryMapper.selectList(new LambdaQueryWrapper<Category>()
                        .eq(Category::getUserId, userId))
                .stream()
                .collect(Collectors.toMap(Category::getId, Category::getName, (left, right) -> left));
        Map<Long, String> accountMap = accountMapper.selectList(new LambdaQueryWrapper<Account>()
                        .eq(Account::getUserId, userId))
                .stream()
                .collect(Collectors.toMap(Account::getId, Account::getName, (left, right) -> left));

        BigDecimal income = sumByType(records, "income");
        BigDecimal expense = sumByType(records, "expense");

        List<CategorySummaryDTO> expenseCategories = records.stream()
                .filter(record -> "expense".equals(record.getType()) && record.getCategoryId() != null)
                .collect(Collectors.groupingBy(TransactionRecord::getCategoryId,
                        Collectors.mapping(TransactionRecord::getAmount, Collectors.reducing(BigDecimal.ZERO, BigDecimal::add))))
                .entrySet()
                .stream()
                .map(entry -> CategorySummaryDTO.builder()
                        .categoryName(categoryMap.getOrDefault(entry.getKey(), "未命名分类"))
                        .amount(entry.getValue())
                        .build())
                .sorted((a, b) -> b.getAmount().compareTo(a.getAmount()))
                .toList();

        List<BookSummaryDTO> bookSummaries = records.stream()
                .collect(Collectors.groupingBy(TransactionRecord::getAccountId))
                .entrySet()
                .stream()
                .map(entry -> {
                    BigDecimal accountIncome = sumByType(entry.getValue(), "income");
                    BigDecimal accountExpense = sumByType(entry.getValue(), "expense");
                    return BookSummaryDTO.builder()
                            .bookName(accountMap.getOrDefault(entry.getKey(), "未命名账户"))
                            .incomeAmount(accountIncome)
                            .expenseAmount(accountExpense)
                            .balance(accountIncome.subtract(accountExpense))
                            .build();
                })
                .sorted((a, b) -> b.getBalance().compareTo(a.getBalance()))
                .toList();

        return DailyReportDTO.builder()
                .reportDate(reportDate)
                .incomeTotal(income)
                .expenseTotal(expense)
                .balance(income.subtract(expense))
                .expenseCategories(expenseCategories)
                .bookSummaries(bookSummaries)
                .build();
    }

    private BigDecimal sumByType(List<TransactionRecord> records, String type) {
        return records.stream()
                .filter(record -> type.equals(record.getType()))
                .map(TransactionRecord::getAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
    }
}
