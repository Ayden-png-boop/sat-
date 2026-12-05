import { Router } from 'express';
import { queryOne, execute } from '../db';
import { ah, HttpError } from '../http';
import { requireAdmin, verifyToken, type AuthedRequest } from '../auth';
import { encryptKey, decryptKey, maskKey } from '../aiCrypto';

const router = Router();

/**
 * 后台统一 AI 配置 + 聊天代理。
 * - 配置存数据库 ai_settings 单行表，服务端每次请求读库（不缓存），后台改完立即生效、无需重启。
 * - key 加密入库，接口永不返回明文，只回显脱敏。
 * - /chat 供前端所有 AI 功能调用（登录用户/游客均可），后端注入 key 调模型，失败由前端本地兜底。
 */

interface AiSettingsRow {
  id: number;
  provider: string;
  endpoint: string;
  model: string;
  key_cipher: string | null;
  enabled: number;
  updated_at: string;
}

async function getSettings(): Promise<AiSettingsRow> {
  const row = await queryOne<AiSettingsRow>('SELECT * FROM ai_settings WHERE id = 1');
  if (!row) throw new HttpError(503, 'AI 配置尚未初始化，请执行数据库迁移');
  return row;
}

/** 简单内存限流：同一标识每分钟最多 N 次，防 key 被刷爆 */
const RATE_WINDOW_MS = 60_000;
const RATE_LIMIT = 30;
const rateBuckets = new Map<string, { start: number; count: number }>();
function checkRate(id: string) {
  const now = Date.now();
  const cur = rateBuckets.get(id);
  if (!cur || now - cur.start > RATE_WINDOW_MS) {
    rateBuckets.set(id, { start: now, count: 1 });
    return true;
  }
  if (cur.count >= RATE_LIMIT) return false;
  cur.count++;
  return true;
}
// 定期清理过期桶，避免长期运行内存堆积
setInterval(() => {
  const now = Date.now();
  for (const [k, v] of rateBuckets) if (now - v.start > RATE_WINDOW_MS) rateBuckets.delete(k);
}, RATE_WINDOW_MS * 5).unref?.();

/* ── 公开状态：前端据此显示"AI 驱动 / 本地模式"，不泄露任何 key 信息 ── */
router.get(
  '/status',
  ah(async (_req, res) => {
    try {
      const row = await getSettings();
      const key = decryptKey(row.key_cipher);
      res.json({ available: Boolean(row.enabled && key && row.endpoint && row.model) });
    } catch {
      res.json({ available: false });
    }
  }),
);

/* ── 管理端：读配置（脱敏） ── */
router.get(
  '/config',
  requireAdmin,
  ah(async (_req, res) => {
    const row = await getSettings();
    const key = decryptKey(row.key_cipher);
    res.json({
      provider: row.provider,
      endpoint: row.endpoint,
      model: row.model,
      keyMasked: maskKey(key),
      hasKey: Boolean(key),
      enabled: Boolean(row.enabled),
      updatedAt: row.updated_at,
    });
  }),
);

/* ── 管理端：保存配置（key 留空表示不覆盖原值） ── */
router.put(
  '/config',
  requireAdmin,
  ah(async (req: AuthedRequest, res) => {
    const body = req.body as {
      endpoint?: string;
      model?: string;
      key?: string;
      enabled?: boolean;
    };
    const endpoint = String(body.endpoint ?? '').trim();
    const model = String(body.model ?? '').trim();
    const key = String(body.key ?? '').trim();
    if (!endpoint || !model) throw new HttpError(400, '接口地址和模型名不能为空');
    if (!/^https?:\/\//i.test(endpoint)) throw new HttpError(400, '接口地址必须以 http(s):// 开头');

    const current = await getSettings();
    const keyCipher = key ? encryptKey(key) : current.key_cipher;
    await execute(
      `UPDATE ai_settings SET endpoint = ?, model = ?, key_cipher = ?, enabled = ?, updated_by = ? WHERE id = 1`,
      [endpoint, model, keyCipher, body.enabled === false ? 0 : 1, req.userId ?? null],
    );
    const saved = await getSettings();
    const savedKey = decryptKey(saved.key_cipher);
    res.json({
      ok: true,
      provider: saved.provider,
      endpoint: saved.endpoint,
      model: saved.model,
      keyMasked: maskKey(savedKey),
      hasKey: Boolean(savedKey),
      enabled: Boolean(saved.enabled),
      updatedAt: saved.updated_at,
    });
  }),
);

/* ── 管理端：测试连接（用当前保存的配置实际发一条请求） ── */
router.post(
  '/test',
  requireAdmin,
  ah(async (_req, res) => {
    const row = await getSettings();
    const key = decryptKey(row.key_cipher);
    if (!key) throw new HttpError(400, '尚未配置 API key');
    const result = await callModel(row.endpoint, row.model, key, '回复两个字：正常', 32);
    res.json({ ok: true, reply: result.slice(0, 40) });
  }),
);

/* ── 聊天代理：前端所有 AI 功能统一走这里 ── */
router.post(
  '/chat',
  ah(async (req, res) => {
    // 限流标识：优先登录用户 id，其次 IP
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : '';
    const uid = token ? verifyToken(token) : null;
    const ident = uid ? `u${uid}` : `ip${req.ip || req.socket.remoteAddress || 'unknown'}`;
    if (!checkRate(ident)) throw new HttpError(429, '请求太频繁，请稍后再试');

    const row = await getSettings();
    if (!row.enabled) throw new HttpError(503, 'AI 功能当前未启用');
    const key = decryptKey(row.key_cipher);
    if (!key) throw new HttpError(503, 'AI 功能尚未配置');

    const body = req.body as { system?: string; user?: string };
    const system = String(body.system ?? '');
    const user = String(body.user ?? '');
    if (!system || !user) throw new HttpError(400, '缺少对话内容');
    if (system.length > 4000 || user.length > 6000) throw new HttpError(400, '内容过长');

    const text = await callModel(row.endpoint, row.model, key, '', 400, { system, user });
    res.json({ text });
  }),
);

/** 调用 OpenAI 兼容的 chat/completions；DeepSeek 同协议 */
async function callModel(
  endpoint: string,
  model: string,
  key: string,
  simpleUser: string,
  maxTokens: number,
  messages?: { system: string; user: string },
): Promise<string> {
  const payloadMessages = messages
    ? [{ role: 'system', content: messages.system }, { role: 'user', content: messages.user }]
    : [{ role: 'user', content: simpleUser }];
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20_000);
  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({
        model,
        messages: payloadMessages,
        temperature: 0.6,
        max_tokens: maxTokens,
        stream: false,
      }),
      signal: controller.signal,
    });
    const text = await res.text();
    if (!res.ok) throw new HttpError(502, `模型接口返回 ${res.status}：${text.slice(0, 120)}`);
    let data: any = null;
    try { data = JSON.parse(text); } catch { throw new HttpError(502, '模型接口返回格式异常'); }
    const content = data?.choices?.[0]?.message?.content;
    if (typeof content !== 'string' || !content.trim()) throw new HttpError(502, '模型返回内容为空');
    return content.trim();
  } catch (e: any) {
    if (e instanceof HttpError) throw e;
    if (e?.name === 'AbortError') throw new HttpError(504, '模型响应超时');
    throw new HttpError(502, `无法连接模型接口：${e?.message || e}`);
  } finally {
    clearTimeout(timer);
  }
}

export default router;
