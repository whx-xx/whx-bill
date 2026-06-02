package com.yimubill.backend.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.yimubill.backend.common.BusinessException;
import com.yimubill.backend.dto.report.BookSummaryDTO;
import com.yimubill.backend.dto.report.CategorySummaryDTO;
import com.yimubill.backend.dto.report.DailyReportDTO;
import com.yimubill.backend.mapper.ReportDeliveryMapper;
import com.yimubill.backend.mapper.UserMapper;
import com.yimubill.backend.model.ReportDelivery;
import com.yimubill.backend.model.User;
import jakarta.mail.internet.MimeMessage;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.Map;
import java.util.Optional;

@Service
@RequiredArgsConstructor
@Slf4j
public class ReportMailService {

    private final ReportService reportService;
    private final ReportDeliveryMapper reportDeliveryMapper;
    private final UserMapper userMapper;
    private final NotificationService notificationService;
    private final Optional<JavaMailSender> mailSender;

    @Value("${spring.mail.username:}")
    private String mailFrom;

    @Value("${spring.mail.host:}")
    private String mailHost;

    @Value("${app.report.from-name:一木记账}")
    private String fromName;

    public void sendDailyReport(User user, LocalDate reportDate) {
        sendDailyReport(user, reportDate, false);
    }

    public void sendDailyReportNow(Long userId, LocalDate reportDate) {
        User user = requireUser(userId);
        sendDailyReport(user, reportDate, true);
    }

    public void sendTestEmail(Long userId) {
        User user = requireUser(userId);
        ensureMailReady(user);
        try {
            MimeMessage message = mailSender.get().createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(message, true, "UTF-8");
            helper.setTo(user.getEmail());
            helper.setFrom(mailFrom, fromName);
            helper.setSubject("一木记账 - 测试邮件");
            helper.setText(buildTestHtml(user), true);
            mailSender.get().send(message);
            notificationService.create(user.getId(), "TEST_EMAIL_SENT", "测试邮件已发送",
                    "测试邮件已发送到 " + user.getEmail(),
                    Map.of("email", user.getEmail()));
        } catch (Exception e) {
            log.error("failed to send test email to user={}", user.getId(), e);
            notificationService.create(user.getId(), "TEST_EMAIL_FAILED", "测试邮件发送失败",
                    "测试邮件发送失败，请检查 SMTP 配置和邮箱地址",
                    Map.of("reason", String.valueOf(e.getMessage())));
            throw new BusinessException("测试邮件发送失败，请检查邮箱和 SMTP 配置");
        }
    }

    private void sendDailyReport(User user, LocalDate reportDate, boolean force) {
        if (!StringUtils.hasText(mailHost) || mailSender.isEmpty()) {
            throw new BusinessException("未配置邮件服务");
        }
        if (!StringUtils.hasText(user.getEmail())) {
            throw new BusinessException("请先在设置中填写邮箱");
        }
        if (!force && isDelivered(user.getId(), reportDate)) {
            return;
        }

        DailyReportDTO report = reportService.buildDailyReport(user.getId(), reportDate);
        try {
            MimeMessage message = mailSender.get().createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(message, true, "UTF-8");
            helper.setTo(user.getEmail());
            helper.setFrom(mailFrom, fromName);
            helper.setSubject("记账日报 - " + reportDate);
            helper.setText(buildHtml(user, report), true);
            mailSender.get().send(message);
            saveDelivery(user.getId(), reportDate, "SENT", null);
            notificationService.create(user.getId(), force ? "REPORT_SENT_MANUAL" : "REPORT_SENT", force ? "手动日报已发送" : "记账日报已发送",
                    "已发送 " + reportDate + " 的记账日报到 " + user.getEmail(),
                    Map.of("reportDate", reportDate.toString(), "email", user.getEmail(), "manual", force));
        } catch (Exception e) {
            log.error("failed to send report mail to user={}", user.getId(), e);
            saveDelivery(user.getId(), reportDate, "FAILED", e.getMessage());
            notificationService.create(user.getId(), force ? "REPORT_FAILED_MANUAL" : "REPORT_FAILED", force ? "手动日报发送失败" : "记账日报发送失败",
                    "发送 " + reportDate + " 的记账日报失败，请检查邮箱配置",
                    Map.of("reportDate", reportDate.toString(), "reason", String.valueOf(e.getMessage()), "manual", force));
            if (force) {
                throw new BusinessException("手动发送日报失败，请检查邮件配置");
            }
        }
    }

    private boolean isDelivered(Long userId, LocalDate reportDate) {
        Long count = reportDeliveryMapper.selectCount(new LambdaQueryWrapper<ReportDelivery>()
                .eq(ReportDelivery::getUserId, userId)
                .eq(ReportDelivery::getReportType, "DAILY")
                .eq(ReportDelivery::getPeriodStart, reportDate)
                .eq(ReportDelivery::getPeriodEnd, reportDate)
                .eq(ReportDelivery::getStatus, "SENT"));
        return count != null && count > 0;
    }

    private void saveDelivery(Long userId, LocalDate reportDate, String status, String errorMessage) {
        ReportDelivery delivery = reportDeliveryMapper.selectOne(new LambdaQueryWrapper<ReportDelivery>()
                .eq(ReportDelivery::getUserId, userId)
                .eq(ReportDelivery::getReportType, "DAILY")
                .eq(ReportDelivery::getPeriodStart, reportDate)
                .eq(ReportDelivery::getPeriodEnd, reportDate)
                .last("limit 1"));
        if (delivery == null) {
            delivery = new ReportDelivery();
            delivery.setUserId(userId);
            delivery.setReportType("DAILY");
            delivery.setPeriodStart(reportDate);
            delivery.setPeriodEnd(reportDate);
        }
        delivery.setStatus(status);
        delivery.setDeliveredAt("SENT".equals(status) ? LocalDateTime.now() : null);
        delivery.setErrorMessage(errorMessage == null ? null : errorMessage.substring(0, Math.min(errorMessage.length(), 500)));
        if (delivery.getId() == null) {
            reportDeliveryMapper.insert(delivery);
        } else {
            reportDeliveryMapper.updateById(delivery);
        }
    }

    private String buildHtml(User user, DailyReportDTO report) {
        StringBuilder html = new StringBuilder();
        html.append("<html><body style='font-family:Arial,sans-serif;color:#1f2937;'>");
        html.append("<h2 style='color:#48ab93;'>").append(user.getDisplayName()).append("，这是你的记账日报</h2>");
        html.append("<p>统计日期：").append(report.getReportDate().format(DateTimeFormatter.ISO_DATE)).append("</p>");
        html.append("<p>收入：<strong>").append(report.getIncomeTotal()).append("</strong></p>");
        html.append("<p>支出：<strong>").append(report.getExpenseTotal()).append("</strong></p>");
        html.append("<p>结余：<strong>").append(report.getBalance()).append("</strong></p>");
        html.append("<h3>支出分类</h3><ul>");
        for (CategorySummaryDTO category : report.getExpenseCategories()) {
            html.append("<li>").append(category.getCategoryName()).append("：").append(category.getAmount()).append("</li>");
        }
        html.append("</ul><h3>账户汇总</h3><ul>");
        for (BookSummaryDTO book : report.getBookSummaries()) {
            html.append("<li>").append(book.getBookName())
                    .append("：收入 ").append(book.getIncomeAmount())
                    .append("，支出 ").append(book.getExpenseAmount())
                    .append("，结余 ").append(book.getBalance())
                    .append("</li>");
        }
        html.append("</ul><p style='color:#6b7280;'>继续保持，今天也记得顺手记一笔。</p>");
        html.append("</body></html>");
        return html.toString();
    }

    private String buildTestHtml(User user) {
        return "<html><body style='font-family:Arial,sans-serif;color:#1f2937;'>"
                + "<h2 style='color:#48ab93;'>测试邮件发送成功</h2>"
                + "<p>" + user.getDisplayName() + "，这是一封来自一木记账的测试邮件。</p>"
                + "<p>如果你能收到这封邮件，说明 SMTP 配置和邮箱地址都可用。</p>"
                + "</body></html>";
    }

    private User requireUser(Long userId) {
        User user = userMapper.selectById(userId);
        if (user == null) {
            throw new BusinessException("用户不存在");
        }
        return user;
    }

    private void ensureMailReady(User user) {
        if (!StringUtils.hasText(mailHost) || mailSender.isEmpty()) {
            throw new BusinessException("未配置邮件服务");
        }
        if (!StringUtils.hasText(user.getEmail())) {
            throw new BusinessException("请先在设置中填写邮箱");
        }
    }
}
