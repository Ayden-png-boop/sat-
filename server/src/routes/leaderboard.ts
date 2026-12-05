import { Router } from 'express';
import { query } from '../db';
import { ah } from '../http';
import { verifyToken } from '../auth';

const router = Router();

/**
 * 排行榜（公开只读）：全站学员的学习数据排名。
 * 隐私：昵称脱敏（首字 + ***），不返回 username / openid / id。
 * 数据口径全部来自服务端聚合，不信任客户端上报的名次。
 */

type BoardType = 'words' | 'accuracy' | 'streak' | 'today' | 'games' | 'mastery';
type Period = 'all' | 'week' | 'today';

const TYPES: BoardType[] = ['words', 'accuracy', 'streak', 'today', 'games', 'mastery'];
const PERIODS: Period[] = ['all', 'week', 'today'];

/** 上榜门槛：累计掌握 ≥ 10 词 且 累计答题 ≥ 30 题，防止 1 题满分霸榜 */
const MIN_LEARNED = 10;
const MIN_QUIZ = 30;

const Z = 1.96; // 95% 置信区间

/** Wilson 置信下限：样本量小的最高分会被压低，避免 30/30 与 300/300 并列 */
function wilson(correct: number, total: number): number {
  if (total <= 0) return 0;
  const p = correct / total;
  const z2 = Z * Z;
  return (p + z2 / (2 * total) - Z * Math.sqrt((p * (1 - p) + z2 / (4 * total)) / total)) / (1 + z2 / total);
}

/** 从 word_memory JSON 里统计"攻克词"：曾忘记(lapses>0)且当前熟悉度≥4 */
function countMastered(memory: any): number {
  if (!memory || typeof memory !== 'object') return 0;
  let n = 0;
  for (const v of Object.values(memory) as any[]) {
    if (v && Number(v.lapses) > 0 && Number(v.level) >= 4) n++;
  }
  return n;
}

/** 计算连续打卡天数：从今天（无记录则昨天）往前数，遇到断档停止 */
function computeStreak(dateSet: Set<string>, today: Date): number {
  const d = new Date(today);
  const key = (x: Date) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
  if (!dateSet.has(key(d))) d.setDate(d.getDate() - 1);
  let streak = 0;
  while (dateSet.has(key(d))) {
    streak++;
    d.setDate(d.getDate() - 1);
  }
  return streak;
}

function maskName(name: string | null | undefined): string {
  const raw = String(name || '学习者').trim() || '学习者';
  return `${raw.charAt(0)}***`;
}

interface RawRow {
  id: number;
  nickname: string | null;
  username: string | null;
  pet_type: string | null;
  word_memory: any;
  match_progress: any;
  defense_best: any;
  learned: number;
  quiz_total: number;
  quiz_correct: number;
  words_learned: number;
  stat_date: any;
}

interface Stats {
  words: number;
  total: number;
  correct: number;
  dates: Set<string>;
}

interface Entry {
  userId?: number; // 内部使用，返回前剔除
  rank: number;
  displayName: string;
  petType: string;
  value: string;
  score: number;
  detail: string;
}

/** 服务端内存缓存：60 秒，避免每次打开榜单都全表聚合 */
let cache: { at: number; rows: RawRow[] } | null = null;
const CACHE_MS = 60_000;

async function loadRows(): Promise<RawRow[]> {
  if (cache && Date.now() - cache.at < CACHE_MS) return cache.rows;
  const baseSql = `
    SELECT u.id, u.nickname, u.username, u.word_memory, u.match_progress, u.defense_best,
           (SELECT p.type FROM pets p WHERE p.user_id = u.id LIMIT 1) AS pet_type,
           (SELECT COUNT(*) FROM user_learned_words lw WHERE lw.user_id = u.id) AS learned,
           COALESCE(ds.quiz_total, 0) AS quiz_total,
           COALESCE(ds.quiz_correct, 0) AS quiz_correct,
           COALESCE(ds.words_learned, 0) AS words_learned
    FROM users u
    LEFT JOIN (
      SELECT user_id, SUM(quiz_total) AS quiz_total, SUM(quiz_correct) AS quiz_correct,
             SUM(words_learned) AS words_learned
      FROM daily_stats GROUP BY user_id
    ) ds ON ds.user_id = u.id
    WHERE u.role <> 'admin' %s`;
  let rows: RawRow[];
  try {
    // 正常路径：迁移已执行，排除退出展示的用户
    rows = await query<RawRow>(baseSql.replace('%s', 'AND COALESCE(u.leaderboard_opt_out, 0) = 0'));
  } catch {
    // 兼容路径：迁移未执行时列不存在，降级为不读该列，避免整页报错
    rows = await query<RawRow>(baseSql.replace('%s', ''));
  }
  cache = { at: Date.now(), rows };
  return rows;
}

/** 按周期加载明细；累计类榜单（掌握词/攻克词/游戏）忽略周期，用全量汇总 */
async function loadStats(type: BoardType, period: Period): Promise<Map<number, Stats>> {
  const map = new Map<number, Stats>();
  const now = new Date();
  const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const weekStart = new Date(now);
  weekStart.setDate(weekStart.getDate() - 6);
  const weekKey = `${weekStart.getFullYear()}-${String(weekStart.getMonth() + 1).padStart(2, '0')}-${String(weekStart.getDate()).padStart(2, '0')}`;

  const daily = await query<{ user_id: number; stat_date: any; words_learned: number; quiz_total: number; quiz_correct: number }>(`
    SELECT user_id, stat_date, words_learned, quiz_total, quiz_correct FROM daily_stats
  `);
  for (const d of daily) {
    const date = String(d.stat_date).slice(0, 10);
    if (type !== 'words' && type !== 'mastery' && type !== 'games') {
      if (period === 'today' && date !== todayKey) continue;
      if (period === 'week' && date < weekKey) continue;
    }
    const uid = Number(d.user_id);
    let s = map.get(uid);
    if (!s) { s = { words: 0, total: 0, correct: 0, dates: new Set() }; map.set(uid, s); }
    s.words += Number(d.words_learned) || 0;
    s.total += Number(d.quiz_total) || 0;
    s.correct += Number(d.quiz_correct) || 0;
    s.dates.add(date);
  }
  return map;
}

router.get(
  '/',
  ah(async (req, res) => {
    const typeRaw = String(req.query.type || 'words');
    const periodRaw = String(req.query.period || 'all');
    const limit = Math.min(100, Math.max(10, Math.floor(Number(req.query.limit) || 50)));
    const type: BoardType = TYPES.includes(typeRaw as BoardType) ? (typeRaw as BoardType) : 'words';
    const period: Period = PERIODS.includes(periodRaw as Period) ? (periodRaw as Period) : 'all';

    const [rows, statsMap] = await Promise.all([loadRows(), loadStats(type, period)]);
    const now = new Date();

    // 生命累计值用于门槛（不受周期影响）
    const lifetime = new Map<number, { learned: number; quiz: number }>();
    for (const r of rows) lifetime.set(r.id, { learned: Number(r.learned) || 0, quiz: Number(r.quiz_total) || 0 });

    const entries: Entry[] = [];
    for (const r of rows) {
      const life = lifetime.get(r.id)!;
      const s = statsMap.get(r.id) || { words: 0, total: 0, correct: 0, dates: new Set<string>() };
      if (life.learned < MIN_LEARNED || life.quiz < MIN_QUIZ) continue; // 上榜门槛
      if ((type === 'accuracy' || type === 'streak' || type === 'today') && s.total === 0 && s.words === 0) continue;

      let score = 0;
      let value = '';
      let detail = '';
      switch (type) {
        case 'words':
          score = life.learned;
          value = `${score}`;
          detail = `累计掌握 ${score} 词`;
          break;
        case 'accuracy':
          score = wilson(s.correct, s.total);
          value = `${Math.round((s.correct / s.total) * 100)}%`;
          detail = `答对 ${s.correct} / ${s.total} 题`;
          break;
        case 'streak':
          score = computeStreak(s.dates, now);
          value = `${score} 天`;
          detail = `连续打卡 ${score} 天`;
          break;
        case 'today':
          score = s.words;
          value = `${score}`;
          detail = `本周期学习 ${score} 词`;
          break;
        case 'games': {
          const best = r.defense_best && typeof r.defense_best === 'object' ? (r.defense_best as any) : {};
          const combo = r.match_progress && typeof r.match_progress === 'object' ? (r.match_progress as any).bestCombo : 0;
          score = Number(best.wave) || 0;
          value = `第 ${score} 波`;
          detail = `守卫战最高 ${score} 波 · 消消乐连击 ${Number(combo) || 0}`;
          break;
        }
        case 'mastery': {
          const mem = typeof r.word_memory === 'string' ? JSON.parse(r.word_memory) : r.word_memory;
          score = countMastered(mem);
          value = `${score}`;
          detail = `攻克 ${score} 个曾记错的词`;
          break;
        }
      }
      entries.push({ userId: r.id, rank: 0, displayName: maskName(r.nickname || r.username), petType: String(r.pet_type || 'cat'), value, score, detail });
    }

    entries.sort((a, b) => b.score - a.score || a.displayName.localeCompare(b.displayName));
    entries.forEach((e, i) => { e.rank = i + 1; });

    // 可选鉴权：带 token 时精确返回"我的排名"（即使未进前 N 也给出）
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
    const myId = token ? verifyToken(token) : null;
    let mine: { rank: number; value: string; detail: string; qualified: boolean; hint: string } | null = null;
    if (myId) {
      const life = lifetime.get(myId);
      const qualified = !!(life && life.learned >= MIN_LEARNED && life.quiz >= MIN_QUIZ);
      if (qualified) {
        const idx = entries.findIndex(e => e.userId === myId);
        const target = entries[idx];
        mine = {
          rank: idx >= 0 ? idx + 1 : entries.length + 1,
          value: target?.value || '—',
          detail: target?.detail || '本周期暂无数据',
          qualified: true,
          hint: '',
        };
      } else {
        mine = {
          rank: 0,
          value: '—',
          detail: '',
          qualified: false,
          hint: `再学 ${Math.max(0, MIN_LEARNED - (life?.learned || 0))} 词、答 ${Math.max(0, MIN_QUIZ - (life?.quiz || 0))} 题即可上榜`,
        };
      }
    }

    const list = entries.slice(0, limit).map(({ userId, ...rest }) => rest);
    res.json({
      type,
      period,
      updatedAt: cache ? new Date(cache.at).toISOString() : new Date().toISOString(),
      totalUsers: entries.length,
      mine,
      list,
    });
  }),
);

export default router;
