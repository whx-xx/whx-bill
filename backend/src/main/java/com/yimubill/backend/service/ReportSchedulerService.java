package com.yimubill.backend.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.yimubill.backend.mapper.UserMapper;
import com.yimubill.backend.model.User;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;

import java.time.LocalDate;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;

@Service
@RequiredArgsConstructor
@Slf4j
public class ReportSchedulerService {

    private static final DateTimeFormatter TIME_FORMATTER = DateTimeFormatter.ofPattern("HH:mm");

    private final UserMapper userMapper;
    private final ReportMailService reportMailService;
    private final NotificationService notificationService;

    @Value("${app.report.enabled:true}")
    private boolean reportEnabled;

    @Value("${app.report.default-send-time:08:00}")
    private String defaultSendTime;

    @Scheduled(cron = "${app.report.scheduler-cron:0 * * * * *}")
    public void sendDailyReports() {
        if (!reportEnabled) {
            return;
        }
        List<User> users = userMapper.selectList(new LambdaQueryWrapper<User>()
                .eq(User::getReportEnabled, true));
        for (User user : users) {
            try {
                if (!shouldSendNow(user)) {
                    continue;
                }
                reportMailService.sendDailyReport(user, LocalDate.now(resolveZoneId(user)).minusDays(1));
            } catch (Exception ex) {
                log.error("scheduled report failed for user={}", user.getId(), ex);
                notificationService.create(user.getId(), "REPORT_FAILED", "定时任务执行失败",
                        "系统在生成日报时发生异常，请稍后重试",
                        java.util.Map.of("reason", String.valueOf(ex.getMessage())));
            }
        }
    }

    private boolean shouldSendNow(User user) {
        ZoneId zoneId = resolveZoneId(user);
        ZonedDateTime now = ZonedDateTime.now(zoneId);
        String userSendTime = StringUtils.hasText(user.getReportSendTime()) ? user.getReportSendTime() : defaultSendTime;
        String currentTime = now.toLocalTime().format(TIME_FORMATTER);
        if (!currentTime.equals(userSendTime)) {
            return false;
        }
        return "DAILY".equalsIgnoreCase(StringUtils.hasText(user.getReportFrequency()) ? user.getReportFrequency() : "DAILY");
    }

    private ZoneId resolveZoneId(User user) {
        String timezone = StringUtils.hasText(user.getTimezone()) ? user.getTimezone() : "Asia/Shanghai";
        try {
            return ZoneId.of(timezone);
        } catch (Exception ignored) {
            return ZoneId.of("Asia/Shanghai");
        }
    }
}
