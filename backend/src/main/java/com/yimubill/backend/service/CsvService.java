package com.yimubill.backend.service;

import com.yimubill.backend.common.BusinessException;
import com.yimubill.backend.dto.transaction.TransactionRequest;
import com.yimubill.backend.model.TransactionRecord;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Map;
import java.util.StringJoiner;

@Service
@RequiredArgsConstructor
public class CsvService {
    private final TransactionService transactionService;
    private final NotificationService notificationService;
    private static final DateTimeFormatter FORMATTER = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss");

    public int importCsv(Long userId, MultipartFile file) {
        int imported = 0;
        try (BufferedReader reader = new BufferedReader(new InputStreamReader(file.getInputStream(), StandardCharsets.UTF_8))) {
            String line;
            boolean firstLine = true;
            while ((line = reader.readLine()) != null) {
                if (firstLine) {
                    firstLine = false;
                    continue;
                }
                String[] arr = line.split(",", -1);
                if (arr.length < 6) {
                    continue;
                }
                TransactionRequest req = new TransactionRequest();
                req.setType(arr[0].trim());
                req.setAmount(new BigDecimal(arr[1].trim()));
                req.setOccurTime(LocalDateTime.parse(arr[2].trim(), FORMATTER));
                req.setAccountId(parseLong(arr[3]));
                req.setCategoryId(parseLong(arr[4]));
                req.setNote(arr[5].trim());
                if (arr.length > 6) {
                    req.setTags(arr[6].trim());
                }
                if (arr.length > 7) {
                    req.setTransferTargetAccountId(parseLong(arr[7]));
                }
                transactionService.create(userId, req);
                imported++;
            }
            notificationService.create(userId, "IMPORT_SUCCESS", "CSV 导入完成",
                    "成功导入 " + imported + " 条账单记录",
                    Map.of("importedCount", imported, "fileName", file.getOriginalFilename() == null ? "" : file.getOriginalFilename()));
            return imported;
        } catch (IOException e) {
            notificationService.create(userId, "IMPORT_FAILED", "CSV 导入失败",
                    "导入文件失败，请检查文件内容后重试",
                    Map.of("fileName", file.getOriginalFilename() == null ? "" : file.getOriginalFilename()));
            throw new BusinessException("failed to read csv");
        }
    }

    public String exportCsv(Long userId, LocalDateTime from, LocalDateTime to) {
        List<TransactionRecord> records = transactionService.listInRange(userId, from, to);
        StringJoiner joiner = new StringJoiner("\n");
        joiner.add("type,amount,occurTime,accountId,categoryId,note,tags,transferTargetAccountId");
        for (TransactionRecord record : records) {
            joiner.add(String.format("%s,%s,%s,%s,%s,%s,%s,%s",
                    safe(record.getType()),
                    safe(record.getAmount()),
                    safe(record.getOccurTime() == null ? "" : record.getOccurTime().format(FORMATTER)),
                    safe(record.getAccountId()),
                    safe(record.getCategoryId()),
                    cleanText(record.getNote()),
                    cleanText(record.getTags()),
                    safe(record.getTransferTargetAccountId())));
        }
        return joiner.toString();
    }

    private static String safe(Object value) {
        return value == null ? "" : String.valueOf(value);
    }

    private static String cleanText(String value) {
        if (value == null) {
            return "";
        }
        return value.replace(",", " ").replace("\n", " ").replace("\r", " ");
    }

    private static Long parseLong(String text) {
        String normalized = text == null ? "" : text.trim();
        if (normalized.isEmpty()) {
            return null;
        }
        return Long.parseLong(normalized);
    }
}
