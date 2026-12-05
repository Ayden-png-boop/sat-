import express from 'express';
import cors from 'cors';
import { config } from './config';
import { pool } from './db';
import { errorHandler, notFoundHandler } from './http';
import authRoutes from './routes/auth';
import meRoutes from './routes/me';
import libraryRoutes from './routes/library';
import adminRoutes from './routes/admin';
import leaderboardRoutes from './routes/leaderboard';
import aiRoutes from './routes/ai';
import { encryptKey } from './aiCrypto';
import { queryOne, execute } from './db';

const app = express();

app.use(cors());
app.use(express.json({ limit: '2mb' }));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'ayden-playworld-server', time: new Date().toISOString() });
});

app.use('/api/auth', authRoutes);
app.use('/api/me', meRoutes);
app.use('/api/library', libraryRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/leaderboard', leaderboardRoutes);
app.use('/api/ai', aiRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

async function start() {
  try {
    const conn = await pool.getConnection();
    await conn.ping();
    conn.release();
    console.log(`[db] MySQL 连接成功 ${config.db.host}:${config.db.port}/${config.db.database}`);
  } catch (e: any) {
    console.error('[db] MySQL 连接失败：', e?.message || e);
    console.error('      请确认 MySQL 服务已启动，并在 server/.env 中配置正确的 DB_* 参数');
  }

  // 若数据库已有 ai_settings 表但未配置 key，且 .env 提供了 AI_KEY，则自动初始化一次（幂等）
  const aiKeyFromEnv = (process.env.AI_KEY || '').trim();
  if (aiKeyFromEnv) {
    try {
      const row = await queryOne<{ key_cipher: string | null }>('SELECT key_cipher FROM ai_settings WHERE id = 1');
      if (row && !row.key_cipher) {
        await execute('UPDATE ai_settings SET key_cipher = ? WHERE id = 1', [encryptKey(aiKeyFromEnv)]);
        console.log('[ai] 已从环境变量初始化 AI key（管理员可在后台修改）');
      }
    } catch {
      // 表不存在或 MySQL 未连接时静默跳过，不影响服务启动
    }
  }

  app.listen(config.port, () => {
    console.log(`[server] AYDEN AI PlayWorld API 已启动：http://127.0.0.1:${config.port}/api/health`);
  });
}

start();
