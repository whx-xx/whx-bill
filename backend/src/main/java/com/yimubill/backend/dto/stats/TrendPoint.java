package com.yimubill.backend.dto.stats;

import lombok.Builder;
import lombok.Data;

import java.math.BigDecimal;

@Data
@Builder
public class TrendPoint {
    private String date;
    private BigDecimal income;
    private BigDecimal expense;
}
