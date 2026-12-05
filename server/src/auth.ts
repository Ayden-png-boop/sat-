import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import type { NextFunction, Request, Response } from 'express';
import { config } from './config';
import { queryOne } from './db';

/** 密码哈希：scrypt$salt$hash，避免引入需要本地编译的原生依赖 */
export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${hash}`;
}

export function verifyPassword(password: string, stored: string | null): boolean {
  if (!stored) return false;
  const parts = stored.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const expected = Buffer.from(parts[2], 'hex');
  const actual = crypto.scryptSync(password, parts[1], 64);
  return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
}

export function signToken(userId: number): string {
  return jwt.sign({ uid: userId }, config.jwtSecret, { expiresIn: config.jwtExpiresIn } as jwt.SignOptions);
}

export function verifyToken(token: string): number | null {
  try {
    const payload = jwt.verify(token, config.jwtSecret) as { uid: number };
    return payload?.uid ?? null;
  } catch {
    return null;
  }
}

export interface AuthedRequest extends Request {
  userId?: number;
}

/** 鉴权中间件：读取 Authorization: Bearer <token> */
export function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  const userId = token ? verifyToken(token) : null;
  if (!userId) {
    res.status(401).json({ message: '登录状态已失效，请重新登录' });
    return;
  }
  req.userId = userId;
  next();
}

/**
 * 管理员鉴权：先验 token，再每次查库确认 role（不把角色写进 JWT，
 * 这样取消管理员权限后旧 token 立即失效）。
 * 401 = 未登录 / token 失效；403 = 已登录但不是管理员。
 */
export async function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : '';
    const userId = token ? verifyToken(token) : null;
    if (!userId) {
      res.status(401).json({ message: '登录状态已失效，请重新登录' });
      return;
    }

    const row = await queryOne<{ role: string }>('SELECT role FROM users WHERE id = ?', [userId]);
    if (!row || row.role !== 'admin') {
      res.status(403).json({ message: '需要管理员权限' });
      return;
    }

    req.userId = userId;
    next();
  } catch (e) {
    next(e);
  }
}
