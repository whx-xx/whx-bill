package com.yimubill.backend.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.yimubill.backend.common.BusinessException;
import com.yimubill.backend.dto.common.PageResponse;
import com.yimubill.backend.dto.transaction.TransactionRequest;
import com.yimubill.backend.mapper.TransactionRecordMapper;
import com.yimubill.backend.model.TransactionRecord;
import lombok.RequiredArgsConstructor;
import org.springframework.cache.annotation.CacheEvict;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

@Service
@RequiredArgsConstructor
public class TransactionService {
    private final TransactionRecordMapper transactionRecordMapper;
    private final AccountService accountService;
    private final CategoryService categoryService;

    public PageResponse<TransactionRecord> list(Long userId, int page, int size, LocalDateTime from, LocalDateTime to,
                                                Long accountId, Long categoryId, String type) {
        LambdaQueryWrapper<TransactionRecord> qw = new LambdaQueryWrapper<TransactionRecord>()
                .eq(TransactionRecord::getUserId, userId)
                .orderByDesc(TransactionRecord::getOccurTime);
        if (from != null) {
            qw.ge(TransactionRecord::getOccurTime, from);
        }
        if (to != null) {
            qw.le(TransactionRecord::getOccurTime, to);
        }
        if (accountId != null) {
            qw.eq(TransactionRecord::getAccountId, accountId);
        }
        if (categoryId != null) {
            qw.eq(TransactionRecord::getCategoryId, categoryId);
        }
        if (StringUtils.hasText(type)) {
            qw.eq(TransactionRecord::getType, type.trim().toLowerCase());
        }
        Page<TransactionRecord> result = transactionRecordMapper.selectPage(Page.of(page, size), qw);
        return PageResponse.<TransactionRecord>builder()
                .page(page)
                .size(size)
                .total(result.getTotal())
                .records(result.getRecords())
                .build();
    }

    @CacheEvict(cacheNames = {"statsOverview", "statsTrend", "statsBreakdown"}, allEntries = true)
    public TransactionRecord create(Long userId, TransactionRequest request) {
        validateRequest(userId, request);
        TransactionRecord record = new TransactionRecord();
        fill(record, userId, request);
        transactionRecordMapper.insert(record);
        return record;
    }

    @CacheEvict(cacheNames = {"statsOverview", "statsTrend", "statsBreakdown"}, allEntries = true)
    public TransactionRecord update(Long userId, Long id, TransactionRequest request) {
        validateRequest(userId, request);
        TransactionRecord record = ownedTransaction(userId, id);
        fill(record, userId, request);
        transactionRecordMapper.updateById(record);
        return record;
    }

    @CacheEvict(cacheNames = {"statsOverview", "statsTrend", "statsBreakdown"}, allEntries = true)
    public void delete(Long userId, Long id) {
        TransactionRecord record = ownedTransaction(userId, id);
        transactionRecordMapper.deleteById(record.getId());
    }

    public List<TransactionRecord> listInRange(Long userId, LocalDateTime from, LocalDateTime to) {
        return transactionRecordMapper.selectList(new LambdaQueryWrapper<TransactionRecord>()
                .eq(TransactionRecord::getUserId, userId)
                .ge(TransactionRecord::getOccurTime, from)
                .le(TransactionRecord::getOccurTime, to));
    }

    private void fill(TransactionRecord target, Long userId, TransactionRequest request) {
        target.setUserId(userId);
        target.setAccountId(request.getAccountId());
        target.setCategoryId(request.getCategoryId());
        target.setType(request.getType().trim().toLowerCase());
        target.setAmount(request.getAmount());
        target.setOccurTime(request.getOccurTime());
        target.setNote(request.getNote());
        target.setTags(request.getTags());
        target.setTransferTargetAccountId(request.getTransferTargetAccountId());
    }

    private void validateRequest(Long userId, TransactionRequest request) {
        if (request.getAmount().compareTo(BigDecimal.ZERO) <= 0) {
            throw new BusinessException("amount must be greater than 0");
        }
        String type = request.getType().trim().toLowerCase();
        if (!List.of("income", "expense", "transfer").contains(type)) {
            throw new BusinessException("type must be income/expense/transfer");
        }
        accountService.ownedAccount(userId, request.getAccountId());
        if ("transfer".equals(type)) {
            if (request.getTransferTargetAccountId() == null) {
                throw new BusinessException("transfer target account is required");
            }
            accountService.ownedAccount(userId, request.getTransferTargetAccountId());
        } else if (request.getCategoryId() == null) {
            throw new BusinessException("categoryId is required");
        } else {
            categoryService.ownedCategory(userId, request.getCategoryId());
        }
    }

    private TransactionRecord ownedTransaction(Long userId, Long id) {
        TransactionRecord record = transactionRecordMapper.selectById(id);
        if (record == null || !userId.equals(record.getUserId())) {
            throw new BusinessException(4042, "transaction not found");
        }
        return record;
    }
}
