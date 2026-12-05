import fs from 'node:fs';
import path from 'node:path';
import mysql from 'mysql2/promise';
import { hashPassword } from './auth';
import { config } from './config';

/**
 * 幂等迁移：为已存在的旧库补齐新增列。
 * MySQL 不支持 ADD COLUMN IF NOT EXISTS，所以先查 information_schema 再决定是否 ALTER。
 */
const COLUMN_MIGRATIONS = [
  { table: 'users', column: 'role', ddl: "ALTER TABLE users ADD COLUMN role VARCHAR(16) NOT NULL DEFAULT 'user' COMMENT 'user | admin' AFTER avatar" },
  { table: 'users', column: 'last_login_at', ddl: "ALTER TABLE users ADD COLUMN last_login_at DATETIME NULL COMMENT '最后一次登录时间（数据看板用）' AFTER role" },
  { table: 'users', column: 'login_count', ddl: "ALTER TABLE users ADD COLUMN login_count INT NOT NULL DEFAULT 0 COMMENT '累计登录次数（数据看板用）' AFTER last_login_at" },
];

async function migrate(conn: mysql.Connection) {
  for (const item of COLUMN_MIGRATIONS) {
    const [rows] = await conn.query<any[]>(
      'SELECT COUNT(*) AS n FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND COLUMN_NAME = ?',
      [config.db.database, item.table, item.column],
    );
    if (!Number(rows[0]?.n)) {
      await conn.query(item.ddl);
      console.log(`  [migrate] 已新增列 ${item.table}.${item.column}`);
    }
  }
}

/**
 * 确保管理员账号存在。
 * - 首次运行：用 ADMIN_PASSWORD（默认 admin111）创建管理员
 * - 已存在：只在显式设置了 ADMIN_PASSWORD 时同步重置密码，避免每次 initdb 把密码改回去
 */
async function ensureAdmin(conn: mysql.Connection) {
  const username = process.env.ADMIN_USERNAME || 'admin';
  const explicitPassword = process.env.ADMIN_PASSWORD || '';
  const [rows] = await conn.query<any[]>('SELECT id, role FROM users WHERE username = ?', [username]);

  if (!rows.length) {
    await conn.query('INSERT INTO users (username, password_hash, nickname, role) VALUES (?, ?, ?, ?)', [
      username,
      hashPassword(explicitPassword || 'admin111'),
      '管理员',
      'admin',
    ]);
    console.log(`  [admin] 已创建管理员账号：${username}`);
    return;
  }

  if (rows[0].role !== 'admin') {
    await conn.query("UPDATE users SET role = 'admin' WHERE id = ?", [rows[0].id]);
    console.log(`  [admin] 已将账号 ${username} 提升为管理员`);
  }
  if (explicitPassword) {
    await conn.query('UPDATE users SET password_hash = ? WHERE id = ?', [hashPassword(explicitPassword), rows[0].id]);
    console.log(`  [admin] 已按 ADMIN_PASSWORD 重置 ${username} 的密码`);
  } else {
    console.log(`  [admin] 管理员账号已就绪：${username}`);
  }
}

/** 建库 + 建表：读取 sql/schema.sql 一次性执行（可重复运行） */
async function main() {
  const sqlPath = path.resolve(__dirname, '../sql/schema.sql');
  const sql = fs.readFileSync(sqlPath, 'utf8');

  const conn = await mysql.createConnection({
    host: config.db.host,
    port: config.db.port,
    user: config.db.user,
    password: config.db.password,
    multipleStatements: true,
  });

  await conn.query(sql);
  await migrate(conn);

  const [rows] = await conn.query<any[]>(
    'SELECT TABLE_NAME AS t FROM information_schema.TABLES WHERE TABLE_SCHEMA = ?',
    [config.db.database],
  );
  console.log(`数据库 ${config.db.database} 就绪，共 ${rows.length} 张表：`);
  console.log('  ' + rows.map(r => r.t).join(', '));

  await ensureAdmin(conn);
  await conn.end();
}

main().catch(e => {
  console.error('初始化数据库失败：', e.message);
  console.error('请确认 MySQL 已启动，且 server/.env 中的 DB_* 配置正确');
  process.exit(1);
});
