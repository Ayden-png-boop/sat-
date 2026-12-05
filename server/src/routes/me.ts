import { Router } from 'express';
import { requireAuth, type AuthedRequest } from '../auth';
import { HttpError, ah } from '../http';
import { buildUserPayload, recordQuiz, saveUserPayload } from '../repo';

const router = Router();

/** 拉取完整用户数据（登录后 / 小程序冷启动） */
router.get(
  '/',
  requireAuth,
  ah<AuthedRequest>(async (req, res) => {
    const payload = await buildUserPayload(req.userId!);
    if (!payload) throw new HttpError(404, '用户不存在');
    res.json({ user: payload });
  }),
);

/** 全量同步用户数据：前端任何一次进度变更都可调用，服务端做差量写入 */
router.put(
  '/',
  requireAuth,
  ah<AuthedRequest>(async (req, res) => {
    await saveUserPayload(req.userId!, req.body || {});
    const payload = await buildUserPayload(req.userId!);
    res.json({ user: payload });
  }),
);

/** 记录一轮刷题结果 */
router.post(
  '/quiz',
  requireAuth,
  ah<AuthedRequest>(async (req, res) => {
    const mode = String(req.body?.mode || 'mixed');
    const correct = Number(req.body?.correct || 0);
    const total = Number(req.body?.total || 0);
    const coinsEarned = Number(req.body?.coinsEarned || 0);
    if (!Number.isFinite(correct) || !Number.isFinite(total) || total < 0) throw new HttpError(400, '参数不合法');
    await recordQuiz(req.userId!, mode, correct, total, coinsEarned);
    res.json({ ok: true });
  }),
);

export default router;
