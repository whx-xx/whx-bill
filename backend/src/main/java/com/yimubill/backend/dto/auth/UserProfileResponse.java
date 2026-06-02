package com.yimubill.backend.dto.auth;

import lombok.Builder;
import lombok.Data;

@Data
@Builder
public class UserProfileResponse {
    private Long id;
    private String login;
    private String displayName;
    private String email;
    private String timezone;
    private Boolean reportEnabled;
    private String reportFrequency;
    private String reportSendTime;
}
