package com.yimubill.backend.dto.category;

import jakarta.validation.constraints.NotBlank;
import lombok.Data;

@Data
public class CategoryRequest {
    @NotBlank(message = "name is required")
    private String name;
    @NotBlank(message = "type is required")
    private String type;
}
