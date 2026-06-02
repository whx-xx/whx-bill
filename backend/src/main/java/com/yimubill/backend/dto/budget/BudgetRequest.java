package com.yimubill.backend.dto.budget;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import lombok.Data;

import java.util.List;

@Data
public class BudgetRequest {
    @NotBlank(message = "month is required")
    private String month;
    @Valid
    @NotEmpty(message = "items is required")
    private List<BudgetItemRequest> items;
}
