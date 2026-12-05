/**
 * 初始化/更新后台 AI 配置（幂等）。
 * 用法：AI_KEY=sk-xxx npm run seed:ai
 * 从环境变量读取 key，运行时加密入库；不会把明文写进任何代码或迁移脚本。
 */
import { pool, execute, queryOne } from './db';
import { encryptKey, maskKey } from './aiCrypto';

const ENDPOINT = 'https://api.deepseek.com/v1/chat/completions';
const MODEL = 'deepseek-chat';

async function main() {
  const key = (process.env.AI_KEY || '').trim();
  if (!key) {
    console.error('请通过环境变量 AI_KEY 提供 DeepSeek API key，例如：AI_KEY=sk-xxx npm run seed:ai');
    process.exit(1);
  }

  // 确保表存在（幂等）
  await pool.query(`
    CREATE TABLE IF NOT EXISTS ai_settings (
      id TINYINT UNSIGNED NOT NULL,
      provider VARCHAR(32) NOT NULL DEFAULT 'deepseek',
      endpoint VARCHAR(512) NOT NULL DEFAULT '',
      model VARCHAR(64) NOT NULL DEFAULT '',
      key_cipher TEXT NULL,
      enabled TINYINT(1) NOT NULL DEFAULT 1,
      updated_by BIGINT UNSIGNED NULL,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      PRIMARY KEY (id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  const cipher = encryptKey(key);
  await execute(
    `INSERT INTO ai_settings (id, provider, endpoint, model, key_cipher, enabled)
     VALUES (1, 'deepseek', ?, ?, ?, 1)
     ON DUPLICATE KEY UPDATE endpoint = VALUES(endpoint), model = VALUES(model), key_cipher = VALUES(key_cipher), enabled = 1`,
    [ENDPOINT, MODEL, cipher],
  );

  const row = await queryOne<{ endpoint: string; model: string; key_cipher: string }>(
    'SELECT endpoint, model, key_cipher FROM ai_settings WHERE id = 1',
  );
  console.log('[ai] 配置已写入：', row?.endpoint, row?.model, 'key =', maskKey(key));
  await pool.end();
}

main().catch(async e => {
  console.error('[ai] 配置写入失败：', e?.message || e);
  await pool.end().catch(() => {});
  process.exit(1);
});
