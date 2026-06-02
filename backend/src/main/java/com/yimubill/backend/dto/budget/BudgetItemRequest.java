package com.yimubill.backend.dto.budget;

import jakarta.validation.constraints.NotNull;
import lombok.Data;

import java.math.BigDecimal;

@Data
public class BudgetItemRequest {
    private Long categoryId;
    @NotNull(message = "amount is required")
    private BigDecimal amount;
}
