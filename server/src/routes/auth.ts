import { Router } from 'express';
import { code2session } from '../wechat';
import { hashPassword, requireAuth, signToken, verifyPassword, type AuthedRequest } from '../auth';
import { execute, queryOne } from '../db';
import { HttpError, ah } from '../http';
import { buildUserPayload } from '../repo';

const router = Router();

/** 记录登录足迹：数据看板的「最后登录时间 / 累计登录次数」由此更新 */
async function touchLogin(userId: number) {
  await execute('UPDATE users SET last_login_at = NOW(), login_count = login_count + 1 WHERE id = ?', [userId]);
}

/** 注册：账号 + 密码 */
router.post(
  '/register',
  ah(async (req, res) => {
    const username = String(req.body?.username || '').trim();
    const password = String(req.body?.password || '').trim();
    if (username.length < 2) throw new HttpError(400, '用户名至少 2 个字符');
    if (password.length < 4) throw new HttpError(400, '密码至少 4 个字符');

    const exists = await queryOne('SELECT id FROM users WHERE username = ?', [username]);
    if (exists) throw new HttpError(409, '用户名已存在');

    const result = await execute('INSERT INTO users (username, password_hash, nickname) VALUES (?, ?, ?)', [
      username, hashPassword(password), username,
    ]);
    await touchLogin(result.insertId);
    const payload = await buildUserPayload(result.insertId);
    res.json({ token: signToken(result.insertId), user: payload });
  }),
);

/** 登录：账号 + 密码 */
router.post(
  '/login',
  ah(async (req, res) => {
    const username = String(req.body?.username || '').trim();
    const password = String(req.body?.password || '').trim();
    const user = await queryOne<any>('SELECT id, password_hash FROM users WHERE username = ?', [username]);
    if (!user) throw new HttpError(404, '账号不存在，请先注册');
    if (!verifyPassword(password, user.password_hash)) throw new HttpError(401, '密码错误');

    await touchLogin(user.id);
    const payload = await buildUserPayload(user.id);
    res.json({ token: signToken(user.id), user: payload });
  }),
);

/** 微信小程序登录：wx.login 的 code -> openid -> 自动建号 */
router.post(
  '/wx-login',
  ah(async (req, res) => {
    const code = String(req.body?.code || '').trim();
    if (!code) throw new HttpError(400, '缺少 code');

    const session = await code2session(code);
    const nickname = String(req.body?.nickname || '同学').slice(0, 20);

    let user = await queryOne<any>('SELECT id FROM users WHERE openid = ?', [session.openid]);
    let userId: number;
    if (user) {
      userId = user.id;
      await execute('UPDATE users SET nickname = ?, unionid = ? WHERE id = ?', [nickname, session.unionid || null, userId]);
    } else {
      const result = await execute('INSERT INTO users (openid, unionid, nickname) VALUES (?, ?, ?)', [
        session.openid, session.unionid || null, nickname,
      ]);
      userId = result.insertId;
    }

    await touchLogin(userId);
    const payload = await buildUserPayload(userId);
    res.json({ token: signToken(userId), user: payload });
  }),
);

/** 当前登录用户信息（小程序冷启动时恢复登录态） */
router.get(
  '/me',
  requireAuth,
  ah<AuthedRequest>(async (req, res) => {
    const payload = await buildUserPayload(req.userId!);
    if (!payload) throw new HttpError(404, '用户不存在');
    res.json({ user: payload });
  }),
);

export default router;
