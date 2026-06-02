package com.yimubill.backend.model;

import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;
import lombok.EqualsAndHashCode;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Data
@EqualsAndHashCode(callSuper = true)
@TableName("transaction_record")
public class TransactionRecord extends BaseEntity {
    private Long userId;
    private Long accountId;
    private Long categoryId;
    private String type;
    private BigDecimal amount;
    private LocalDateTime occurTime;
    private String note;
    private String tags;
    private Long transferTargetAccountId;
}
