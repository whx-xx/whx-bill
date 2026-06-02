package com.yimubill.backend.controller;

import com.yimubill.backend.common.ApiResponse;
import com.yimubill.backend.dto.notification.NotificationDTO;
import com.yimubill.backend.dto.notification.UnreadCountResponse;
import com.yimubill.backend.security.SecurityUtils;
import com.yimubill.backend.service.NotificationService;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/messages")
@RequiredArgsConstructor
public class MessageController {

    private final NotificationService notificationService;

    @GetMapping
    public ApiResponse<List<NotificationDTO>> list(@RequestParam(defaultValue = "1") int page,
                                                   @RequestParam(defaultValue = "20") int size) {
        return ApiResponse.ok(notificationService.list(SecurityUtils.currentUserId(), page, size));
    }

    @GetMapping("/unread-count")
    public ApiResponse<UnreadCountResponse> unreadCount() {
        return ApiResponse.ok(new UnreadCountResponse(notificationService.unreadCount(SecurityUtils.currentUserId())));
    }

    @PatchMapping("/{id}/read")
    public ApiResponse<Void> read(@PathVariable Long id) {
        notificationService.markRead(SecurityUtils.currentUserId(), id);
        return ApiResponse.ok();
    }

    @PatchMapping("/read-all")
    public ApiResponse<Void> readAll() {
        notificationService.markAllRead(SecurityUtils.currentUserId());
        return ApiResponse.ok();
    }
}
