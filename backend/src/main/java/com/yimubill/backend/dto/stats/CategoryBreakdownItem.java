package com.yimubill.backend.dto.stats;

import lombok.Builder;
import lombok.Data;

import java.math.BigDecimal;

@Data
@Builder
public class CategoryBreakdownItem {
    private Long categoryId;
    private String categoryName;
    private BigDecimal amount;
}
