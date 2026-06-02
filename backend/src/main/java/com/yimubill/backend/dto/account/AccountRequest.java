package com.yimubill.backend.dto.account;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.Data;

import java.math.BigDecimal;

@Data
public class AccountRequest {
    @NotBlank(message = "name is required")
    private String name;
    @NotBlank(message = "type is required")
    private String type;
    @NotNull(message = "initialBalance is required")
    private BigDecimal initialBalance;
}
