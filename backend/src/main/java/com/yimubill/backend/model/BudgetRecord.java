package com.yimubill.backend.model;

import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;
import lombok.EqualsAndHashCode;

import java.math.BigDecimal;

@Data
@EqualsAndHashCode(callSuper = true)
@TableName("budget_record")
public class BudgetRecord extends BaseEntity {
    private Long userId;
    private String month;
    private Long categoryId;
    private BigDecimal spentAmount;
}
