-- 后台统一 AI 配置：单行表，管理员可在后台改 endpoint/model/key，改完即时生效（服务端每次请求读库，不缓存）
CREATE TABLE IF NOT EXISTS ai_settings (
  id           TINYINT UNSIGNED NOT NULL,
  provider     VARCHAR(32)  NOT NULL DEFAULT 'deepseek',
  endpoint     VARCHAR(512) NOT NULL DEFAULT '',
  model        VARCHAR(64)  NOT NULL DEFAULT '',
  key_cipher   TEXT         NULL COMMENT 'AES-256-GCM 加密后的 key（base64），永不返回前端明文',
  enabled      TINYINT(1)   NOT NULL DEFAULT 1,
  updated_by   BIGINT UNSIGNED NULL,
  updated_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 默认插入一行（幂等：已存在则不动）
INSERT INTO ai_settings (id, provider, endpoint, model, key_cipher, enabled)
SELECT 1, 'deepseek', 'https://api.deepseek.com/v1/chat/completions', 'deepseek-chat', NULL, 1
WHERE NOT EXISTS (SELECT 1 FROM ai_settings WHERE id = 1);
