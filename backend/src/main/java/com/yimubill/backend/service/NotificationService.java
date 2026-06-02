package com.yimubill.backend.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.yimubill.backend.common.BusinessException;
import com.yimubill.backend.dto.notification.NotificationDTO;
import com.yimubill.backend.mapper.NotificationMessageMapper;
import com.yimubill.backend.model.NotificationMessage;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;

import java.time.LocalDateTime;
import java.util.Collections;
import java.util.List;
import java.util.Map;

@Service
@RequiredArgsConstructor
public class NotificationService {

    private static final TypeReference<Map<String, Object>> MAP_TYPE = new TypeReference<>() {};

    private final NotificationMessageMapper notificationMessageMapper;
    private final ObjectMapper objectMapper;

    public void create(Long userId, String type, String title, String content, Map<String, Object> metadata) {
        NotificationMessage message = new NotificationMessage();
        message.setUserId(userId);
        message.setType(type);
        message.setTitle(title);
        message.setContent(content);
        message.setStatus("UNREAD");
        message.setMetadataJson(writeMetadata(metadata));
        notificationMessageMapper.insert(message);
    }

    public List<NotificationDTO> list(Long userId, int page, int size) {
        int offset = Math.max(page - 1, 0) * Math.max(size, 1);
        return notificationMessageMapper.selectList(new LambdaQueryWrapper<NotificationMessage>()
                        .eq(NotificationMessage::getUserId, userId)
                        .orderByDesc(NotificationMessage::getCreatedAt)
                        .last("limit " + offset + "," + Math.max(size, 1)))
                .stream()
                .map(this::toDto)
                .toList();
    }

    public long unreadCount(Long userId) {
        Long count = notificationMessageMapper.selectCount(new LambdaQueryWrapper<NotificationMessage>()
                .eq(NotificationMessage::getUserId, userId)
                .eq(NotificationMessage::getStatus, "UNREAD"));
        return count == null ? 0 : count;
    }

    public void markRead(Long userId, Long id) {
        NotificationMessage message = ownedMessage(userId, id);
        if ("READ".equals(message.getStatus())) {
            return;
        }
        message.setStatus("READ");
        message.setReadAt(LocalDateTime.now());
        notificationMessageMapper.updateById(message);
    }

    public void markAllRead(Long userId) {
        List<NotificationMessage> messages = notificationMessageMapper.selectList(new LambdaQueryWrapper<NotificationMessage>()
                .eq(NotificationMessage::getUserId, userId)
                .eq(NotificationMessage::getStatus, "UNREAD"));
        for (NotificationMessage message : messages) {
            message.setStatus("READ");
            message.setReadAt(LocalDateTime.now());
            notificationMessageMapper.updateById(message);
        }
    }

    private NotificationMessage ownedMessage(Long userId, Long id) {
        NotificationMessage message = notificationMessageMapper.selectById(id);
        if (message == null || !userId.equals(message.getUserId())) {
            throw new BusinessException(4044, "message not found");
        }
        return message;
    }

    private NotificationDTO toDto(NotificationMessage message) {
        return NotificationDTO.builder()
                .id(message.getId())
                .type(message.getType())
                .title(message.getTitle())
                .content(message.getContent())
                .status(message.getStatus())
                .metadata(readMetadata(message.getMetadataJson()))
                .createdAt(message.getCreatedAt())
                .readAt(message.getReadAt())
                .build();
    }

    private String writeMetadata(Map<String, Object> metadata) {
        if (metadata == null || metadata.isEmpty()) {
            return null;
        }
        try {
            return objectMapper.writeValueAsString(metadata);
        } catch (Exception ignored) {
            return null;
        }
    }

    private Map<String, Object> readMetadata(String metadataJson) {
        if (!StringUtils.hasText(metadataJson)) {
            return Collections.emptyMap();
        }
        try {
            return objectMapper.readValue(metadataJson, MAP_TYPE);
        } catch (Exception ignored) {
            return Collections.emptyMap();
        }
    }
}
