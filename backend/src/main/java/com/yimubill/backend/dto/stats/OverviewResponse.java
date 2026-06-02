package com.yimubill.backend.dto.stats;

import lombok.Builder;
import lombok.Data;

import java.math.BigDecimal;

@Data
@Builder
public class OverviewResponse {
    private String month;
    private BigDecimal incomeTotal;
    private BigDecimal expenseTotal;
    private BigDecimal balance;
}
