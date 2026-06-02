package com.yimubill.backend.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.yimubill.backend.common.BusinessException;
import com.yimubill.backend.dto.category.CategoryRequest;
import com.yimubill.backend.mapper.BudgetMapper;
import com.yimubill.backend.mapper.BudgetRecordMapper;
import com.yimubill.backend.mapper.CategoryMapper;
import com.yimubill.backend.mapper.TransactionRecordMapper;
import com.yimubill.backend.model.Budget;
import com.yimubill.backend.model.BudgetRecord;
import com.yimubill.backend.model.Category;
import com.yimubill.backend.model.TransactionRecord;
import lombok.RequiredArgsConstructor;
import org.springframework.cache.annotation.CacheEvict;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.stereotype.Service;

import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class CategoryService {
    private final CategoryMapper categoryMapper;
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

    @Cacheable(cacheNames = "categoryList", key = "'category:' + #userId")
    public List<Category> list(Long userId) {
        syncDefaultCategories(userId);
        return categoryMapper.selectList(new LambdaQueryWrapper<Category>()
                .eq(Category::getUserId, userId)
                .orderByDesc(Category::getUpdatedAt));
    }

    @CacheEvict(cacheNames = {"categoryList", "statsBreakdown"}, allEntries = true)
    public Category create(Long userId, CategoryRequest request) {
        Category category = new Category();
        category.setUserId(userId);
        category.setName(request.getName().trim());
        category.setType(request.getType().trim().toLowerCase());
        category.setIsSystem(false);
        categoryMapper.insert(category);
        return category;
    }

    @CacheEvict(cacheNames = {"categoryList", "statsBreakdown"}, allEntries = true)
    public Category update(Long userId, Long id, CategoryRequest request) {
        Category category = ownedCategory(userId, id);
        if (Boolean.TRUE.equals(category.getIsSystem())) {
            throw new BusinessException("system category cannot be changed");
        }
        category.setName(request.getName().trim());
        category.setType(request.getType().trim().toLowerCase());
        categoryMapper.updateById(category);
        return category;
    }

    @CacheEvict(cacheNames = {"categoryList", "statsBreakdown"}, allEntries = true)
    public void delete(Long userId, Long id) {
        Category category = ownedCategory(userId, id);
        if (Boolean.TRUE.equals(category.getIsSystem())) {
            throw new BusinessException("system category cannot be deleted");
        }
        categoryMapper.deleteById(id);
    }

    public Category ownedCategory(Long userId, Long id) {
        Category category = categoryMapper.selectById(id);
        if (category == null || !userId.equals(category.getUserId())) {
            throw new BusinessException(4041, "category not found");
        }
        return category;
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
}
