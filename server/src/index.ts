import express from 'express';
import cors from 'cors';
import { config } from './config';
import { pool } from './db';
import { errorHandler, notFoundHandler } from './http';
import authRoutes from './routes/auth';
import meRoutes from './routes/me';
import libraryRoutes from './routes/library';
import adminRoutes from './routes/admin';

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

  app.listen(config.port, () => {
    console.log(`[server] AYDEN AI PlayWorld API 已启动：http://127.0.0.1:${config.port}/api/health`);
  });
}

start();
