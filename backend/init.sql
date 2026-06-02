CREATE TABLE IF NOT EXISTS user (
    id BIGINT PRIMARY KEY AUTO_INCREMENT,
    login VARCHAR(100) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    display_name VARCHAR(100) NOT NULL,
    email VARCHAR(255) NULL,
    timezone VARCHAR(64) NOT NULL DEFAULT 'Asia/Shanghai',
    report_enabled TINYINT(1) NOT NULL DEFAULT 0,
    report_frequency VARCHAR(20) NOT NULL DEFAULT 'DAILY',
    report_send_time VARCHAR(5) NOT NULL DEFAULT '08:00',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS account (
    id BIGINT PRIMARY KEY AUTO_INCREMENT,
    user_id BIGINT NOT NULL,
    name VARCHAR(100) NOT NULL,
    type VARCHAR(50) NOT NULL,
    initial_balance DECIMAL(18,2) NOT NULL DEFAULT 0.00,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_account_user_id (user_id)
);

CREATE TABLE IF NOT EXISTS category (
    id BIGINT PRIMARY KEY AUTO_INCREMENT,
    user_id BIGINT NOT NULL,
    name VARCHAR(100) NOT NULL,
    type VARCHAR(20) NOT NULL,
    is_system TINYINT(1) NOT NULL DEFAULT 0,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_category_user_id (user_id)
);

CREATE TABLE IF NOT EXISTS transaction_record (
    id BIGINT PRIMARY KEY AUTO_INCREMENT,
    user_id BIGINT NOT NULL,
    account_id BIGINT NOT NULL,
    category_id BIGINT NULL,
    type VARCHAR(20) NOT NULL,
    amount DECIMAL(18,2) NOT NULL,
    occur_time DATETIME NOT NULL,
    note VARCHAR(255) NULL,
    tags VARCHAR(255) NULL,
    transfer_target_account_id BIGINT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_trx_user_time (user_id, occur_time),
    INDEX idx_trx_user_type (user_id, type),
    INDEX idx_trx_user_account (user_id, account_id),
    INDEX idx_trx_user_category (user_id, category_id)
);

CREATE TABLE IF NOT EXISTS budget (
    id BIGINT PRIMARY KEY AUTO_INCREMENT,
    user_id BIGINT NOT NULL,
    month VARCHAR(7) NOT NULL,
    category_id BIGINT NULL,
    amount DECIMAL(18,2) NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uk_budget_user_month_category (user_id, month, category_id)
);

CREATE TABLE IF NOT EXISTS budget_record (
    id BIGINT PRIMARY KEY AUTO_INCREMENT,
    user_id BIGINT NOT NULL,
    month VARCHAR(7) NOT NULL,
    category_id BIGINT NULL,
    spent_amount DECIMAL(18,2) NOT NULL DEFAULT 0.00,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uk_budget_record_user_month_category (user_id, month, category_id)
);

CREATE TABLE IF NOT EXISTS refresh_token (
    id BIGINT PRIMARY KEY AUTO_INCREMENT,
    user_id BIGINT NOT NULL,
    token_id VARCHAR(64) NOT NULL,
    token_hash VARCHAR(128) NOT NULL,
    expires_at DATETIME NOT NULL,
    revoked_at DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uk_refresh_token_id (token_id),
    INDEX idx_refresh_token_user_id (user_id)
);

CREATE TABLE IF NOT EXISTS notification_message (
    id BIGINT PRIMARY KEY AUTO_INCREMENT,
    user_id BIGINT NOT NULL,
    type VARCHAR(50) NOT NULL,
    title VARCHAR(120) NOT NULL,
    content VARCHAR(500) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'UNREAD',
    metadata_json TEXT NULL,
    read_at DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_notification_user_status (user_id, status),
    INDEX idx_notification_user_created (user_id, created_at)
);

CREATE TABLE IF NOT EXISTS report_delivery (
    id BIGINT PRIMARY KEY AUTO_INCREMENT,
    user_id BIGINT NOT NULL,
    report_type VARCHAR(20) NOT NULL,
    period_start DATE NOT NULL,
    period_end DATE NOT NULL,
    status VARCHAR(20) NOT NULL,
    delivered_at DATETIME NULL,
    error_message VARCHAR(500) NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uk_report_delivery_period (user_id, report_type, period_start, period_end)
);

-- ----------------------------
-- 默认测试数据（可重复执行）
-- 登录账号: demo
-- 登录密码: demo123
-- 说明: 密码为 BCrypt 哈希，对应明文 demo123
-- ----------------------------

INSERT INTO user (
    login,
    password_hash,
    display_name,
    email,
    timezone,
    report_enabled,
    report_frequency,
    report_send_time
)
SELECT
    'demo',
    '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy',
    '演示用户',
    '3243916556@qq.com',
    'Asia/Shanghai',
    0,
    'DAILY',
    '08:00'
FROM dual
WHERE NOT EXISTS (
    SELECT 1 FROM user WHERE login = 'demo'
);

INSERT INTO account (
    user_id,
    name,
    type,
    initial_balance
)
SELECT
    u.id,
    '默认账户',
    'cash',
    1000.00
FROM user u
WHERE u.login = 'demo'
  AND NOT EXISTS (
      SELECT 1 FROM account a WHERE a.user_id = u.id AND a.name = '默认账户'
  );

INSERT INTO account (
    user_id,
    name,
    type,
    initial_balance
)
SELECT
    u.id,
    '微信钱包',
    'wallet',
    520.00
FROM user u
WHERE u.login = 'demo'
  AND NOT EXISTS (
      SELECT 1 FROM account a WHERE a.user_id = u.id AND a.name = '微信钱包'
  );

INSERT INTO category (
    user_id,
    name,
    type,
    is_system
)
SELECT
    u.id,
    '午餐',
    'expense',
    1
FROM user u
WHERE u.login = 'demo'
  AND NOT EXISTS (
      SELECT 1 FROM category c WHERE c.user_id = u.id AND c.type = 'expense' AND c.name = '午餐'
  );

INSERT INTO category (
    user_id,
    name,
    type,
    is_system
)
SELECT
    u.id,
    '交通',
    'expense',
    1
FROM user u
WHERE u.login = 'demo'
  AND NOT EXISTS (
      SELECT 1 FROM category c WHERE c.user_id = u.id AND c.type = 'expense' AND c.name = '交通'
  );

INSERT INTO category (
    user_id,
    name,
    type,
    is_system
)
SELECT
    u.id,
    '工资',
    'income',
    1
FROM user u
WHERE u.login = 'demo'
  AND NOT EXISTS (
      SELECT 1 FROM category c WHERE c.user_id = u.id AND c.type = 'income' AND c.name = '工资'
  );

INSERT INTO transaction_record (
    user_id,
    account_id,
    category_id,
    type,
    amount,
    occur_time,
    note,
    tags,
    transfer_target_account_id
)
SELECT
    u.id,
    a.id,
    c.id,
    'expense',
    28.00,
    DATE_SUB(NOW(), INTERVAL 1 DAY),
    '工作日午餐',
    '餐饮,午餐',
    NULL
FROM user u
JOIN account a ON a.user_id = u.id AND a.name = '微信钱包'
JOIN category c ON c.user_id = u.id AND c.type = 'expense' AND c.name = '午餐'
WHERE u.login = 'demo'
  AND NOT EXISTS (
      SELECT 1
      FROM transaction_record t
      WHERE t.user_id = u.id
        AND t.type = 'expense'
        AND t.note = '工作日午餐'
  );

INSERT INTO transaction_record (
    user_id,
    account_id,
    category_id,
    type,
    amount,
    occur_time,
    note,
    tags,
    transfer_target_account_id
)
SELECT
    u.id,
    a.id,
    c.id,
    'expense',
    12.50,
    DATE_SUB(NOW(), INTERVAL 2 DAY),
    '地铁出行',
    '交通,通勤',
    NULL
FROM user u
JOIN account a ON a.user_id = u.id AND a.name = '默认账户'
JOIN category c ON c.user_id = u.id AND c.type = 'expense' AND c.name = '交通'
WHERE u.login = 'demo'
  AND NOT EXISTS (
      SELECT 1
      FROM transaction_record t
      WHERE t.user_id = u.id
        AND t.type = 'expense'
        AND t.note = '地铁出行'
  );

INSERT INTO transaction_record (
    user_id,
    account_id,
    category_id,
    type,
    amount,
    occur_time,
    note,
    tags,
    transfer_target_account_id
)
SELECT
    u.id,
    a.id,
    c.id,
    'income',
    8500.00,
    DATE_SUB(NOW(), INTERVAL 3 DAY),
    '本月工资',
    '收入,工资',
    NULL
FROM user u
JOIN account a ON a.user_id = u.id AND a.name = '默认账户'
JOIN category c ON c.user_id = u.id AND c.type = 'income' AND c.name = '工资'
WHERE u.login = 'demo'
  AND NOT EXISTS (
      SELECT 1
      FROM transaction_record t
      WHERE t.user_id = u.id
        AND t.type = 'income'
        AND t.note = '本月工资'
  );

INSERT INTO notification_message (
    user_id,
    type,
    title,
    content,
    status,
    metadata_json
)
SELECT
    u.id,
    'SYSTEM_WELCOME',
    '欢迎使用一木记账',
    '演示账号已经准备好，可直接查看首页、统计和消息效果。',
    'UNREAD',
    JSON_OBJECT('source', 'init.sql')
FROM user u
WHERE u.login = 'demo'
  AND NOT EXISTS (
      SELECT 1
      FROM notification_message n
      WHERE n.user_id = u.id
        AND n.type = 'SYSTEM_WELCOME'
  );
