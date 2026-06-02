package com.yimubill.backend.dto.transaction;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.Data;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Data
public class TransactionRequest {
    @NotNull(message = "accountId is required")
    private Long accountId;
    private Long categoryId;
    @NotBlank(message = "type is required")
    private String type;
    @NotNull(message = "amount is required")
    private BigDecimal amount;
    @NotNull(message = "occurTime is required")
    private LocalDateTime occurTime;
    private String note;
    private String tags;
    private Long transferTargetAccountId;
}
