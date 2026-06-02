package com.yimubill.backend.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.yimubill.backend.common.BusinessException;
import com.yimubill.backend.dto.account.AccountRequest;
import com.yimubill.backend.mapper.AccountMapper;
import com.yimubill.backend.model.Account;
import lombok.RequiredArgsConstructor;
import org.springframework.cache.annotation.CacheEvict;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.stereotype.Service;

import java.util.List;

@Service
@RequiredArgsConstructor
public class AccountService {
    private final AccountMapper accountMapper;

    @Cacheable(cacheNames = "accountList", key = "'account:' + #userId")
    public List<Account> list(Long userId) {
        return accountMapper.selectList(new LambdaQueryWrapper<Account>()
                .eq(Account::getUserId, userId)
                .orderByDesc(Account::getUpdatedAt));
    }

    @CacheEvict(cacheNames = {"accountList", "statsOverview", "statsTrend", "statsBreakdown"}, allEntries = true)
    public Account create(Long userId, AccountRequest request) {
        Account account = new Account();
        account.setUserId(userId);
        account.setName(request.getName().trim());
        account.setType(request.getType().trim());
        account.setInitialBalance(request.getInitialBalance());
        accountMapper.insert(account);
        return account;
    }

    @CacheEvict(cacheNames = {"accountList", "statsOverview", "statsTrend", "statsBreakdown"}, allEntries = true)
    public Account update(Long userId, Long id, AccountRequest request) {
        Account account = ownedAccount(userId, id);
        account.setName(request.getName().trim());
        account.setType(request.getType().trim());
        account.setInitialBalance(request.getInitialBalance());
        accountMapper.updateById(account);
        return account;
    }

    @CacheEvict(cacheNames = {"accountList", "statsOverview", "statsTrend", "statsBreakdown"}, allEntries = true)
    public void delete(Long userId, Long id) {
        Account account = ownedAccount(userId, id);
        accountMapper.deleteById(account.getId());
    }

    public Account ownedAccount(Long userId, Long id) {
        Account account = accountMapper.selectById(id);
        if (account == null || !userId.equals(account.getUserId())) {
            throw new BusinessException(4040, "account not found");
        }
        return account;
    }
}
