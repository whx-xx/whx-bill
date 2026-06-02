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
    JSON_OBJECT('source', 'demo-data.sql')
FROM user u
WHERE u.login = 'demo'
  AND NOT EXISTS (
      SELECT 1
      FROM notification_message n
      WHERE n.user_id = u.id
        AND n.type = 'SYSTEM_WELCOME'
  );
