package com.yimubill.backend.model;

import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;
import lombok.EqualsAndHashCode;

import java.time.LocalDateTime;

@Data
@EqualsAndHashCode(callSuper = true)
@TableName("notification_message")
public class NotificationMessage extends BaseEntity {
    private Long userId;
    private String type;
    private String title;
    private String content;
    private String status;
    private String metadataJson;
    private LocalDateTime readAt;
}
