package com.yimubill.backend.dto.report;

import lombok.Builder;
import lombok.Data;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

@Data
@Builder
public class DailyReportDTO {
    private LocalDate reportDate;
    private BigDecimal incomeTotal;
    private BigDecimal expenseTotal;
    private BigDecimal balance;
    private List<CategorySummaryDTO> expenseCategories;
    private List<BookSummaryDTO> bookSummaries;
}
