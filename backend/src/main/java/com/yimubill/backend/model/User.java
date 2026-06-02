package com.yimubill.backend.model;

import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;
import lombok.EqualsAndHashCode;

@Data
@EqualsAndHashCode(callSuper = true)
@TableName("user")
public class User extends BaseEntity {
    private String login;
    private String passwordHash;
    private String displayName;
    private String email;
    private String timezone;
    private Boolean reportEnabled;
    private String reportFrequency;
    private String reportSendTime;
}
