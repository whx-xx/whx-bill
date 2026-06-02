package com.yimubill.backend.controller;

import com.yimubill.backend.common.ApiResponse;
import com.yimubill.backend.dto.account.AccountRequest;
import com.yimubill.backend.model.Account;
import com.yimubill.backend.security.SecurityUtils;
import com.yimubill.backend.service.AccountService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/accounts")
@RequiredArgsConstructor
public class AccountController {
    private final AccountService accountService;

    @GetMapping
    public ApiResponse<List<Account>> list() {
        return ApiResponse.ok(accountService.list(SecurityUtils.currentUserId()));
    }

    @PostMapping
    public ApiResponse<Account> create(@Valid @RequestBody AccountRequest request) {
        return ApiResponse.ok(accountService.create(SecurityUtils.currentUserId(), request));
    }

    @PutMapping("/{id}")
    public ApiResponse<Account> update(@PathVariable Long id, @Valid @RequestBody AccountRequest request) {
        return ApiResponse.ok(accountService.update(SecurityUtils.currentUserId(), id, request));
    }

    @DeleteMapping("/{id}")
    public ApiResponse<Void> delete(@PathVariable Long id) {
        accountService.delete(SecurityUtils.currentUserId(), id);
        return ApiResponse.ok();
    }
}
