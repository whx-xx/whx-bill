package com.yimubill.backend.dto.auth;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import lombok.Data;

@Data
public class UpdateProfileRequest {
    @NotBlank(message = "displayName is required")
    private String displayName;
    @Email(message = "email is invalid")
    private String email;
    private String timezone;
    private Boolean reportEnabled;
    private String reportFrequency;
    @Pattern(regexp = "^([01]\\d|2[0-3]):[0-5]\\d$", message = "reportSendTime must be HH:mm")
    private String reportSendTime;
}
