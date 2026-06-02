package com.yimubill.backend.dto.report;

import lombok.Builder;
import lombok.Data;

import java.math.BigDecimal;

@Data
@Builder
public class CategorySummaryDTO {
    private String categoryName;
    private BigDecimal amount;
}
