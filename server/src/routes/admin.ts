import { Router } from 'express';
import { requireAdmin } from '../auth';
import { query, queryOne } from '../db';
import { HttpError, ah } from '../http';

const router = Router();

/** 管理端所有接口都要求管理员身份：未登录 401，已登录但非管理员 403 */
router.use(requireAdmin);

/** 排序字段白名单：只接受这几个 key，实际 SQL 用映射后的列名，避免注入 */
const SORT_FIELDS: Record<string, string> = {
  lastLogin: 'u.last_login_at',
  createdAt: 'u.created_at',
  learned: 'learnedWords',
  quiz: 'quizTotal',
  coins: 'u.coins',
};

/** 用户统计子查询：列表与详情共用，一次 JOIN 取全，避免逐行查询（N+1） */
const USER_STATS_JOIN = `
  LEFT JOIN (SELECT user_id, COUNT(*) AS learnedWords FROM user_learned_words GROUP BY user_id) lw ON lw.user_id = u.id
  LEFT JOIN (SELECT user_id, COUNT(*) AS wrongWords FROM user_wrong_words GROUP BY user_id) ww ON ww.user_id = u.id
  LEFT JOIN (
    SELECT user_id, SUM(words_learned) AS wordsLearned, SUM(quiz_total) AS quizTotal,
           SUM(quiz_correct) AS quizCorrect, SUM(coins_earned) AS coinsEarned
    FROM daily_stats GROUP BY user_id
  ) ds ON ds.user_id = u.id`;

const USER_COLUMNS = `
  u.id, u.username, u.nickname, u.role, u.coins, u.created_at, u.last_login_at, u.login_count,
  (u.openid IS NOT NULL) AS fromWechat,
  COALESCE(lw.learnedWords, 0) AS learnedWords,
  COALESCE(ww.wrongWords, 0) AS wrongWords,
  COALESCE(ds.wordsLearned, 0) AS wordsLearned,
  COALESCE(ds.quizTotal, 0) AS quizTotal,
  COALESCE(ds.quizCorrect, 0) AS quizCorrect,
  COALESCE(ds.coinsEarned, 0) AS coinsEarned`;

function num(v: unknown): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

function text(v: unknown): string {
  return v === null || v === undefined ? '' : String(v);
}

/** 日期统一成 YYYY-MM-DD：DATE 列在 dateStrings 下是字符串，函数表达式可能给 Date 对象 */
function dayKey(v: unknown): string {
  if (v instanceof Date) {
    const m = String(v.getMonth() + 1).padStart(2, '0');
    const d = String(v.getDate()).padStart(2, '0');
    return `${v.getFullYear()}-${m}-${d}`;
  }
  return text(v).slice(0, 10);
}

/** openid 属敏感信息：只回传首尾片段 */
function maskOpenid(v: unknown): string {
  const s = text(v);
  if (!s) return '';
  if (s.length <= 8) return '***';
  return `${s.slice(0, 4)}***${s.slice(-4)}`;
}

function mapUser(r: any) {
  const quizTotal = num(r.quizTotal);
  const quizCorrect = num(r.quizCorrect);
  return {
    id: num(r.id),
    username: text(r.username),
    nickname: text(r.nickname),
    role: text(r.role) || 'user',
    fromWechat: !!r.fromWechat,
    coins: num(r.coins),
    createdAt: text(r.created_at),
    lastLoginAt: text(r.last_login_at),
    loginCount: num(r.login_count),
    learnedWords: num(r.learnedWords),
    wrongWords: num(r.wrongWords),
    wordsLearned: num(r.wordsLearned),
    quizTotal,
    quizCorrect,
    accuracy: quizTotal ? Math.round((quizCorrect / quizTotal) * 100) : 0,
    coinsEarned: num(r.coinsEarned),
  };
}

/** 生成 [今天 - days + 1, 今天] 的连续日期序列，用于把趋势补齐（缺数据的日期补 0） */
function dateSeries(days: number): string[] {
  const list: string[] = [];
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  for (let i = days - 1; i >= 0; i -= 1) {
    const d = new Date(today.getTime() - i * 86400000);
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    list.push(`${d.getFullYear()}-${m}-${day}`);
  }
  return list;
}

/** 数据看板总览 */
router.get(
  '/overview',
  ah(async (_req, res) => {
    const users = await queryOne<any>(`
      SELECT COUNT(*) AS totalUsers,
             COALESCE(SUM(role = 'admin'), 0) AS adminUsers,
             COALESCE(SUM(created_at >= CURDATE()), 0) AS newUsersToday,
             COALESCE(SUM(created_at >= CURDATE() - INTERVAL 6 DAY), 0) AS newUsers7d,
             COALESCE(SUM(last_login_at >= CURDATE()), 0) AS loginToday,
             COALESCE(SUM(last_login_at >= CURDATE() - INTERVAL 6 DAY), 0) AS login7d
      FROM users`);

    const study = await queryOne<any>(`
      SELECT COALESCE(SUM(words_learned), 0) AS wordsLearned,
             COALESCE(SUM(quiz_total), 0) AS quizTotal,
             COALESCE(SUM(quiz_correct), 0) AS quizCorrect,
             COALESCE(SUM(coins_earned), 0) AS coinsEarned,
             COUNT(DISTINCT CASE WHEN stat_date = CURDATE() THEN user_id END) AS activeToday,
             COUNT(DISTINCT CASE WHEN stat_date >= CURDATE() - INTERVAL 6 DAY THEN user_id END) AS active7d
      FROM daily_stats`);

    const today = await queryOne<any>(`
      SELECT COALESCE(SUM(words_learned), 0) AS wordsLearned,
             COALESCE(SUM(quiz_total), 0) AS quizTotal,
             COALESCE(SUM(quiz_correct), 0) AS quizCorrect,
             COALESCE(SUM(coins_earned), 0) AS coinsEarned
      FROM daily_stats WHERE stat_date = CURDATE()`);

    const totals = await queryOne<any>(`
      SELECT (SELECT COUNT(*) FROM user_learned_words) AS learnedWordRows,
             (SELECT COUNT(*) FROM user_wrong_words) AS wrongWordRows,
             (SELECT COALESCE(SUM(coins), 0) FROM users) AS coinsBalance,
             (SELECT COUNT(*) FROM pets) AS pets`);

    const quizTotal = num(study?.quizTotal);
    const quizCorrect = num(study?.quizCorrect);

    res.json({
      users: {
        total: num(users?.totalUsers),
        admins: num(users?.adminUsers),
        newToday: num(users?.newUsersToday),
        new7d: num(users?.newUsers7d),
        loginToday: num(users?.loginToday),
        login7d: num(users?.login7d),
        activeToday: num(study?.activeToday),
        active7d: num(study?.active7d),
      },
      study: {
        learnedWordRows: num(totals?.learnedWordRows),
        wrongWordRows: num(totals?.wrongWordRows),
        wordsLearned: num(study?.wordsLearned),
        quizTotal,
        quizCorrect,
        accuracy: quizTotal ? Math.round((quizCorrect / quizTotal) * 100) : 0,
        coinsEarned: num(study?.coinsEarned),
        coinsBalance: num(totals?.coinsBalance),
        pets: num(totals?.pets),
      },
      today: {
        wordsLearned: num(today?.wordsLearned),
        quizTotal: num(today?.quizTotal),
        quizCorrect: num(today?.quizCorrect),
        coinsEarned: num(today?.coinsEarned),
      },
    });
  }),
);

/** 用户列表：支持搜索、排序、分页 */
router.get(
  '/users',
  ah(async (req, res) => {
    const keyword = String(req.query.q || '').trim();
    const page = Math.max(1, Math.floor(Number(req.query.page) || 1));
    const pageSize = Math.min(100, Math.max(5, Math.floor(Number(req.query.pageSize) || 20)));
    const orderBy = SORT_FIELDS[String(req.query.sort || 'lastLogin')] || SORT_FIELDS.lastLogin;

    const filters: string[] = [];
    const params: any[] = [];
    if (keyword) {
      filters.push('(u.username LIKE ? OR u.nickname LIKE ? OR u.openid LIKE ?)');
      const like = `%${keyword}%`;
      params.push(like, like, like);
    }
    if (String(req.query.role || '') === 'admin') filters.push("u.role = 'admin'");
    const where = filters.length ? `WHERE ${filters.join(' AND ')}` : '';

    const totalRow = await queryOne<{ n: number }>(`SELECT COUNT(*) AS n FROM users u ${where}`, params);
    const rows = await query<any>(
      `SELECT ${USER_COLUMNS}
       FROM users u ${USER_STATS_JOIN} ${where}
       ORDER BY ${orderBy} DESC, u.id DESC
       LIMIT ? OFFSET ?`,
      [...params, pageSize, (page - 1) * pageSize],
    );

    res.json({ total: num(totalRow?.n), page, pageSize, users: rows.map(mapUser) });
  }),
);

/** 单个用户详情：基础数据 + 近 30 天统计 + 最近 10 次刷题 + 宠物 */
router.get(
  '/users/:id',
  ah(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) throw new HttpError(400, '用户 id 无效');

    const row = await queryOne<any>(
      `SELECT ${USER_COLUMNS} FROM users u ${USER_STATS_JOIN} WHERE u.id = ?`,
      [id],
    );
    if (!row) throw new HttpError(404, '用户不存在');

    const [extra, dailyStats, recentQuiz, pet] = await Promise.all([
      queryOne<any>(
        `SELECT daily_goal, daily_time_goal, today_study_minutes, last_study_date, selected_bank, openid, unionid
         FROM users WHERE id = ?`,
        [id],
      ),
      query<any>(
        `SELECT stat_date, words_learned, quiz_correct, quiz_total, coins_earned
         FROM daily_stats WHERE user_id = ? ORDER BY stat_date DESC LIMIT 30`,
        [id],
      ),
      query<any>(
        `SELECT id, mode, correct, total, coins_earned, created_at
         FROM quiz_records WHERE user_id = ? ORDER BY id DESC LIMIT 10`,
        [id],
      ),
      queryOne<any>('SELECT type, name, level, exp, status FROM pets WHERE user_id = ?', [id]),
    ]);

    res.json({
      user: {
        ...mapUser(row),
        dailyGoal: num(extra?.daily_goal),
        dailyTimeGoal: num(extra?.daily_time_goal),
        todayStudyMinutes: num(extra?.today_study_minutes),
        lastStudyDate: extra?.last_study_date ? dayKey(extra.last_study_date) : '',
        selectedBank: text(extra?.selected_bank),
        openidMasked: maskOpenid(extra?.openid),
        hasUnionid: !!extra?.unionid,
      },
      dailyStats: dailyStats.map(r => ({
        date: dayKey(r.stat_date),
        wordsLearned: num(r.words_learned),
        quizCorrect: num(r.quiz_correct),
        quizTotal: num(r.quiz_total),
        coinsEarned: num(r.coins_earned),
      })),
      recentQuiz: recentQuiz.map(r => ({
        id: num(r.id),
        mode: text(r.mode),
        correct: num(r.correct),
        total: num(r.total),
        coinsEarned: num(r.coins_earned),
        createdAt: text(r.created_at),
      })),
      pet: pet
        ? { type: text(pet.type), name: text(pet.name), level: num(pet.level), exp: num(pet.exp), status: text(pet.status) }
        : null,
    });
  }),
);

/** 学习趋势：逐日新增用户 / 登录人数 / 活跃人数 / 学词数 / 刷题数 */
router.get(
  '/trend',
  ah(async (req, res) => {
    const days = Math.min(90, Math.max(7, Math.floor(Number(req.query.days) || 7)));
    const since = `CURDATE() - INTERVAL ${days - 1} DAY`;

    const [newUsers, active, logins] = await Promise.all([
      query<any>(`SELECT DATE(created_at) AS d, COUNT(*) AS n FROM users WHERE created_at >= ${since} GROUP BY d`),
      query<any>(
        `SELECT stat_date AS d, COUNT(DISTINCT user_id) AS n,
                COALESCE(SUM(words_learned), 0) AS w,
                COALESCE(SUM(quiz_total), 0) AS q,
                COALESCE(SUM(quiz_correct), 0) AS c
         FROM daily_stats WHERE stat_date >= ${since} GROUP BY d`,
      ),
      query<any>(`SELECT DATE(last_login_at) AS d, COUNT(*) AS n FROM users WHERE last_login_at >= ${since} GROUP BY d`),
    ]);

    const newMap = new Map(newUsers.map(r => [dayKey(r.d), num(r.n)]));
    const activeMap = new Map(active.map(r => [dayKey(r.d), r]));
    const loginMap = new Map(logins.map(r => [dayKey(r.d), num(r.n)]));

    res.json({
      days,
      trend: dateSeries(days).map(date => {
        const a = activeMap.get(date) as any;
        return {
          date,
          newUsers: newMap.get(date) || 0,
          logins: loginMap.get(date) || 0,
          activeUsers: a ? num(a.n) : 0,
          wordsLearned: a ? num(a.w) : 0,
          quizTotal: a ? num(a.q) : 0,
          quizCorrect: a ? num(a.c) : 0,
        };
      }),
    });
  }),
);

export default router;
