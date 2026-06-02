package com.yimubill.backend.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.yimubill.backend.common.BusinessException;
import com.yimubill.backend.dto.auth.AuthTokenResponse;
import com.yimubill.backend.dto.auth.LoginRequest;
import com.yimubill.backend.dto.auth.RefreshRequest;
import com.yimubill.backend.dto.auth.RegisterRequest;
import com.yimubill.backend.dto.auth.UpdateProfileRequest;
import com.yimubill.backend.dto.auth.UserProfileResponse;
import com.yimubill.backend.mapper.AccountMapper;
import com.yimubill.backend.mapper.BudgetMapper;
import com.yimubill.backend.mapper.BudgetRecordMapper;
import com.yimubill.backend.mapper.CategoryMapper;
import com.yimubill.backend.mapper.RefreshTokenMapper;
import com.yimubill.backend.mapper.TransactionRecordMapper;
import com.yimubill.backend.mapper.UserMapper;
import com.yimubill.backend.model.Account;
import com.yimubill.backend.model.Budget;
import com.yimubill.backend.model.BudgetRecord;
import com.yimubill.backend.model.Category;
import com.yimubill.backend.model.RefreshToken;
import com.yimubill.backend.model.TransactionRecord;
import com.yimubill.backend.model.User;
import com.yimubill.backend.security.JwtService;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import lombok.RequiredArgsConstructor;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Duration;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class AuthService {
    private final UserMapper userMapper;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final StringRedisTemplate redisTemplate;
    private final RefreshTokenMapper refreshTokenMapper;
    private final CategoryMapper categoryMapper;
    private final AccountMapper accountMapper;
    private final TransactionRecordMapper transactionRecordMapper;
    private final BudgetMapper budgetMapper;
    private final BudgetRecordMapper budgetRecordMapper;

    private static final List<String> EXPENSE_CATEGORY_PRESETS = List.of(
            "健康医疗", "买药", "医院", "滋补保健",
            "送礼人情", "打赏", "红包", "借出", "礼物", "孝敬长辈",
            "文化教育", "培训考试", "书报杂志", "学费",
            "居家生活", "家政清洁", "车位费", "房租还贷", "物业费", "燃气费", "水费", "电费", "话费宽带",
            "休闲娱乐", "演出", "酒吧", "棋牌桌游", "足浴按摩", "运动健身", "电影唱歌", "旅游度假",
            "出行交通", "保养修车", "飞机", "火车", "加油", "停车费", "公共交通", "打车",
            "食品餐饮", "粮油调味", "请客吃饭", "生鲜食品", "休闲零食", "饮料酒水", "晚餐", "午餐", "早餐",
            "购物消费", "装修装饰", "办公用品", "宠物用品", "服饰运动", "母婴玩具", "配饰腕表", "生活电器", "虚拟充值", "手机数码", "个护美妆", "日常家居",
            "其他", "慈善捐助", "理财支出", "罚款赔偿"
    );

    private static final List<String> INCOME_CATEGORY_PRESETS = List.of(
            "报销", "补贴", "二手闲置", "工资", "兼职外快", "奖金", "借入", "礼金人情", "理财盈利", "中奖", "其他"
    );

    public void register(RegisterRequest request) {
        User existing = userMapper.selectOne(new LambdaQueryWrapper<User>()
                .eq(User::getLogin, request.getLogin())
                .last("limit 1"));
        if (existing != null) {
            throw new BusinessException("login already exists");
        }
        User user = new User();
        user.setLogin(request.getLogin().trim());
        user.setDisplayName(request.getDisplayName().trim());
        user.setPasswordHash(passwordEncoder.encode(request.getPassword()));
        user.setTimezone("Asia/Shanghai");
        user.setReportEnabled(false);
        user.setReportFrequency("DAILY");
        user.setReportSendTime("08:00");
        userMapper.insert(user);
        syncDefaultCategories(user.getId());
        ensureDefaultAccount(user.getId());
    }

    public AuthTokenResponse login(LoginRequest request) {
        User user = userMapper.selectOne(new LambdaQueryWrapper<User>()
                .eq(User::getLogin, request.getLogin())
                .last("limit 1"));
        if (user == null || !passwordEncoder.matches(request.getPassword(), user.getPasswordHash())) {
            throw new BusinessException(4011, "invalid login or password");
        }
        ensureDefaultAccount(user.getId());
        syncDefaultCategories(user.getId());
        revokeAllRefreshTokens(user.getId());
        String accessToken = jwtService.generateAccessToken(user.getId(), user.getLogin());
        String refreshToken = issueRefreshToken(user);
        return AuthTokenResponse.builder()
                .accessToken(accessToken)
                .refreshToken(refreshToken)
                .expiresIn(jwtService.getAccessExpireSeconds())
                .user(toUserProfile(user))
                .build();
    }

    public AuthTokenResponse refresh(RefreshRequest request) {
        Claims claims = jwtService.parseToken(request.getRefreshToken());
        String type = claims.get("type", String.class);
        if (!"refresh".equals(type)) {
            throw new BusinessException(4012, "invalid refresh token");
        }
        Long uid = claims.get("uid", Long.class);
        String login = claims.get("login", String.class);
        User user = userMapper.selectById(uid);
        if (user == null || !StringUtils.hasText(login) || !login.equals(user.getLogin())) {
            throw new BusinessException(4012, "invalid refresh token");
        }
        RefreshToken storedToken = refreshTokenMapper.selectOne(new LambdaQueryWrapper<RefreshToken>()
                .eq(RefreshToken::getTokenId, claims.get("jti", String.class))
                .last("limit 1"));
        if (storedToken == null || storedToken.getRevokedAt() != null || storedToken.getExpiresAt().isBefore(LocalDateTime.now())) {
            throw new BusinessException(4012, "invalid refresh token");
        }
        if (!hashToken(request.getRefreshToken()).equals(storedToken.getTokenHash())) {
            throw new BusinessException(4012, "invalid refresh token");
        }
        String accessToken = jwtService.generateAccessToken(user.getId(), user.getLogin());
        storedToken.setRevokedAt(LocalDateTime.now());
        refreshTokenMapper.updateById(storedToken);
        String refreshToken = issueRefreshToken(user);
        return AuthTokenResponse.builder()
                .accessToken(accessToken)
                .refreshToken(refreshToken)
                .expiresIn(jwtService.getAccessExpireSeconds())
                .user(toUserProfile(user))
                .build();
    }

    public void logout(String accessToken) {
        Claims claims;
        try {
            claims = jwtService.parseToken(accessToken);
        } catch (JwtException e) {
            return;
        }
        String jti = claims.get("jti", String.class);
        Long userId = claims.get("uid", Long.class);
        if (userId != null) {
            revokeAllRefreshTokens(userId);
        }
        if (!StringUtils.hasText(jti)) {
            return;
        }
        long ttl = Math.max(1, (claims.getExpiration().getTime() - System.currentTimeMillis()) / 1000);
        try {
            redisTemplate.opsForValue().set("jwt:blacklist:" + jti, "1", Duration.ofSeconds(ttl));
        } catch (Exception ignored) {
            // Local fallback: if Redis is down, logout degrades to client-side token discard.
        }
    }

    public UserProfileResponse me(Long userId) {
        User user = requireUser(userId);
        return toUserProfile(user);
    }

    public UserProfileResponse updateProfile(Long userId, UpdateProfileRequest request) {
        User user = requireUser(userId);
        user.setDisplayName(request.getDisplayName().trim());
        user.setEmail(normalizeNullable(request.getEmail()));
        user.setTimezone(resolveTimezone(request.getTimezone()));
        user.setReportEnabled(Boolean.TRUE.equals(request.getReportEnabled()));
        user.setReportFrequency(normalizeFrequency(request.getReportFrequency()));
        user.setReportSendTime(StringUtils.hasText(request.getReportSendTime()) ? request.getReportSendTime() : "08:00");
        userMapper.updateById(user);
        return toUserProfile(user);
    }

    private void syncDefaultCategories(Long userId) {
        List<Category> existingCategories = categoryMapper.selectList(new LambdaQueryWrapper<Category>()
                .eq(Category::getUserId, userId));
        Set<String> existingKeys = existingCategories.stream()
                .map(item -> item.getType() + ":" + item.getName())
                .collect(Collectors.toSet());

        for (String name : new LinkedHashSet<>(EXPENSE_CATEGORY_PRESETS)) {
            insertPresetCategoryIfMissing(userId, "expense", name, existingKeys);
        }
        for (String name : new LinkedHashSet<>(INCOME_CATEGORY_PRESETS)) {
            insertPresetCategoryIfMissing(userId, "income", name, existingKeys);
        }

        Set<String> presetKeys = new LinkedHashSet<>();
        EXPENSE_CATEGORY_PRESETS.forEach(name -> presetKeys.add("expense:" + name));
        INCOME_CATEGORY_PRESETS.forEach(name -> presetKeys.add("income:" + name));

        for (Category category : existingCategories) {
            if (!Boolean.TRUE.equals(category.getIsSystem())) {
                continue;
            }
            String key = category.getType() + ":" + category.getName();
            if (presetKeys.contains(key) || isCategoryReferenced(userId, category.getId())) {
                continue;
            }
            categoryMapper.deleteById(category.getId());
        }
    }

    private void insertPresetCategoryIfMissing(Long userId, String type, String name, Set<String> existingKeys) {
        String key = type + ":" + name;
        if (existingKeys.contains(key)) {
            return;
        }
        Category category = new Category();
        category.setUserId(userId);
        category.setName(name);
        category.setType(type);
        category.setIsSystem(true);
        categoryMapper.insert(category);
        existingKeys.add(key);
    }

    private boolean isCategoryReferenced(Long userId, Long categoryId) {
        Long transactionCount = transactionRecordMapper.selectCount(new LambdaQueryWrapper<TransactionRecord>()
                .eq(TransactionRecord::getUserId, userId)
                .eq(TransactionRecord::getCategoryId, categoryId));
        if (transactionCount != null && transactionCount > 0) {
            return true;
        }
        Long budgetCount = budgetMapper.selectCount(new LambdaQueryWrapper<Budget>()
                .eq(Budget::getUserId, userId)
                .eq(Budget::getCategoryId, categoryId));
        if (budgetCount != null && budgetCount > 0) {
            return true;
        }
        Long budgetRecordCount = budgetRecordMapper.selectCount(new LambdaQueryWrapper<BudgetRecord>()
                .eq(BudgetRecord::getUserId, userId)
                .eq(BudgetRecord::getCategoryId, categoryId));
        return budgetRecordCount != null && budgetRecordCount > 0;
    }

    private void ensureDefaultAccount(Long userId) {
        Long count = accountMapper.selectCount(new LambdaQueryWrapper<Account>()
                .eq(Account::getUserId, userId));
        if (count != null && count > 0) {
            return;
        }
        Account account = new Account();
        account.setUserId(userId);
        account.setName("默认账户");
        account.setType("cash");
        account.setInitialBalance(BigDecimal.ZERO);
        accountMapper.insert(account);
    }

    private String issueRefreshToken(User user) {
        String refreshToken = jwtService.generateRefreshToken(user.getId(), user.getLogin());
        Claims claims = jwtService.parseToken(refreshToken);
        RefreshToken record = new RefreshToken();
        record.setUserId(user.getId());
        record.setTokenId(claims.get("jti", String.class));
        record.setTokenHash(hashToken(refreshToken));
        record.setExpiresAt(LocalDateTime.ofInstant(claims.getExpiration().toInstant(), ZoneId.systemDefault()));
        refreshTokenMapper.insert(record);
        return refreshToken;
    }

    private void revokeAllRefreshTokens(Long userId) {
        List<RefreshToken> tokens = refreshTokenMapper.selectList(new LambdaQueryWrapper<RefreshToken>()
                .eq(RefreshToken::getUserId, userId)
                .isNull(RefreshToken::getRevokedAt));
        LocalDateTime now = LocalDateTime.now();
        for (RefreshToken token : tokens) {
            token.setRevokedAt(now);
            refreshTokenMapper.updateById(token);
        }
    }

    private UserProfileResponse toUserProfile(User user) {
        return UserProfileResponse.builder()
                .id(user.getId())
                .login(user.getLogin())
                .displayName(user.getDisplayName())
                .email(user.getEmail())
                .timezone(user.getTimezone())
                .reportEnabled(Boolean.TRUE.equals(user.getReportEnabled()))
                .reportFrequency(normalizeFrequency(user.getReportFrequency()))
                .reportSendTime(StringUtils.hasText(user.getReportSendTime()) ? user.getReportSendTime() : "08:00")
                .build();
    }

    private User requireUser(Long userId) {
        User user = userMapper.selectById(userId);
        if (user == null) {
            throw new BusinessException(4010, "unauthorized");
        }
        return user;
    }

    private String normalizeNullable(String value) {
        return StringUtils.hasText(value) ? value.trim() : null;
    }

    private String normalizeFrequency(String value) {
        return StringUtils.hasText(value) ? value.trim().toUpperCase(Locale.ROOT) : "DAILY";
    }

    private String resolveTimezone(String timezone) {
        String candidate = StringUtils.hasText(timezone) ? timezone.trim() : "Asia/Shanghai";
        try {
            ZoneId.of(candidate);
            return candidate;
        } catch (Exception ignored) {
            return "Asia/Shanghai";
        }
    }

    private String hashToken(String token) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] bytes = digest.digest(token.getBytes(StandardCharsets.UTF_8));
            StringBuilder builder = new StringBuilder();
            for (byte current : bytes) {
                builder.append(String.format("%02x", current));
            }
            return builder.toString();
        } catch (Exception e) {
            throw new BusinessException(5001, "failed to hash token");
        }
    }
}
