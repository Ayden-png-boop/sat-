import { pool, query, queryOne } from './db';

/** 与前端 src/types.ts 的 User 结构保持一致（后端只回传，不回传密码明文） */
export interface DailyStatPayload {
  date: string;
  wordsLearned: number;
  quizCorrect: number;
  quizTotal: number;
  coinsEarned: number;
}

export interface PetPayload {
  type: string;
  name: string;
  level: number;
  exp: number;
  hunger: number;
  thirst: number;
  happiness: number;
  affection: number;
  health: number;
  lastFed: string;
  lastDrank: string;
  lastOnline: string;
  lastInteracted: string;
  decorations: string[];
  skills?: string[];
  home: string;
  environment: string;
  consecutiveDays: number;
  status: 'healthy' | 'hungry' | 'thirsty' | 'sad' | 'critical';
}

export interface UserPayload {
  id: string;
  username: string;
  password: string;
  /** 角色：admin 时前端才显示管理员入口（权限校验仍在服务端） */
  role: 'user' | 'admin';
  coins: number;
  learnedWords: number[];
  wrongWords: number[];
  dailyStats: DailyStatPayload[];
  dailyGoal: number;
  dailyTimeGoal: number;
  todayLearnedWords: number[];
  todayStudyMinutes: number;
  lastStudyDate?: string;
  pet: PetPayload | null;
  createdAt: string;
  wordMemory?: Record<string, any>;
  reviewLimit?: number;
  examDate?: string;
  targetScore?: number;
  customWords?: any[];
  scoreHistory?: any[];
  streakRewards?: number[];
  teachBack?: Record<string, any>;
  errorTags?: Record<string, any>;
  storyHistory?: any[];
  customQuestions?: any[];
  hunts?: any[];
  dailyPass?: any[];
  proofQueue?: number[];
  matchProgress?: any;
  defenseBest?: any;
  leaderboardOptOut?: boolean;
}

const asDate = (v: unknown): string => (v ? String(v).slice(0, 10) : '');

/** 数据库 DATETIME 不带时区，读出时按 UTC 解释，与写入保持一致 */
const asIso = (v: unknown): string => {
  if (!v) return new Date().toISOString();
  const s = String(v);
  const d = /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}$/.test(s)
    ? new Date(s.replace(' ', 'T') + 'Z')
    : new Date(s);
  return Number.isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
};

/** ISO 8601（带 Z/毫秒）无法直接写入 MySQL DATETIME，需转为 'YYYY-MM-DD HH:MM:SS' */
const toSqlDateTime = (v: unknown): string | null => {
  if (!v) return null;
  const d = new Date(String(v));
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 19).replace('T', ' ');
};

/** JSON 列在 mysql2 中可能已自动解析为数组，也可能仍为字符串，两种都兼容 */
const parseJsonObject = (v: unknown): Record<string, any> => {
  if (v && typeof v === 'object' && !Array.isArray(v)) return v as Record<string, any>;
  if (typeof v === 'string' && v.trim()) {
    try {
      const parsed = JSON.parse(v);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch { return {}; }
  }
  return {};
};

const parseJsonArray = (v: unknown): string[] => {
  if (Array.isArray(v)) return v as string[];
  if (typeof v === 'string' && v.trim()) {
    try {
      const parsed = JSON.parse(v);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
};

export async function buildUserPayload(userId: number): Promise<UserPayload | null> {
  const u = await queryOne<any>('SELECT * FROM users WHERE id = ?', [userId]);
  if (!u) return null;

  const [learned, wrong, stats, todayWords, pet] = await Promise.all([
    query<{ word_id: number }>('SELECT word_id FROM user_learned_words WHERE user_id = ? ORDER BY learned_at', [userId]),
    query<{ word_id: number }>('SELECT word_id FROM user_wrong_words WHERE user_id = ? ORDER BY last_wrong_at DESC', [userId]),
    query<any>('SELECT * FROM daily_stats WHERE user_id = ? ORDER BY stat_date', [userId]),
    query<{ word_id: number }>('SELECT word_id FROM user_daily_words WHERE user_id = ? AND stat_date = CURDATE()', [userId]),
    queryOne<any>('SELECT * FROM pets WHERE user_id = ?', [userId]),
  ]);

  return {
    id: String(u.id),
    username: u.username || u.nickname,
    password: '',
    role: u.role === 'admin' ? 'admin' : 'user',
    coins: u.coins,
    learnedWords: learned.map(r => r.word_id),
    wrongWords: wrong.map(r => r.word_id),
    dailyStats: stats.map(s => ({
      date: asDate(s.stat_date),
      wordsLearned: s.words_learned,
      quizCorrect: s.quiz_correct,
      quizTotal: s.quiz_total,
      coinsEarned: s.coins_earned,
    })),
    dailyGoal: u.daily_goal,
    dailyTimeGoal: u.daily_time_goal,
    todayLearnedWords: todayWords.map(r => r.word_id),
    todayStudyMinutes: u.today_study_minutes,
    lastStudyDate: u.last_study_date ? asDate(u.last_study_date) : undefined,
    pet: pet
      ? {
          type: pet.type,
          name: pet.name,
          level: pet.level,
          exp: pet.exp,
          hunger: pet.hunger,
          thirst: pet.thirst,
          happiness: pet.happiness,
          affection: pet.affection,
          health: pet.health,
          lastFed: asIso(pet.last_fed),
          lastDrank: asIso(pet.last_drank),
          lastOnline: asIso(pet.last_online),
          lastInteracted: asIso(pet.last_interacted),
          decorations: parseJsonArray(pet.decorations),
          skills: parseJsonArray(pet.skills),
          home: pet.home || '',
          environment: pet.environment || '',
          consecutiveDays: pet.consecutive_days,
          status: pet.status,
        }
      : null,
    createdAt: asIso(u.created_at),
    wordMemory: parseJsonObject(u.word_memory),
    reviewLimit: u.review_limit ?? 15,
    examDate: u.exam_date ? asDate(u.exam_date) : undefined,
    targetScore: u.target_score ?? undefined,
    customWords: parseJsonArray(u.custom_words),
    scoreHistory: parseJsonArray(u.score_history),
    streakRewards: parseJsonArray(u.streak_rewards).map(Number),
    teachBack: parseJsonObject(u.teach_back),
    errorTags: parseJsonObject(u.error_tags),
    storyHistory: parseJsonArray(u.story_history),
    customQuestions: parseJsonArray(u.custom_questions),
    hunts: parseJsonArray(u.hunts),
    dailyPass: parseJsonArray(u.daily_pass),
    proofQueue: parseJsonArray(u.proof_queue).map(Number),
    matchProgress: parseJsonObject(u.match_progress) as any,
    defenseBest: parseJsonObject(u.defense_best) as any,
    leaderboardOptOut: !!u.leaderboard_opt_out,
  };
}

/** 全量同步：前端每次 updateUser 后调用，服务端做增删差量，避免大规模删除 */
export async function saveUserPayload(userId: number, p: Partial<UserPayload>): Promise<void> {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    await conn.execute(
      `UPDATE users SET coins = ?, daily_goal = ?, daily_time_goal = ?, today_study_minutes = ?, last_study_date = ?,
       word_memory = COALESCE(?, word_memory), review_limit = COALESCE(?, review_limit),
       exam_date = COALESCE(?, exam_date), target_score = COALESCE(?, target_score),
       custom_words = COALESCE(?, custom_words), score_history = COALESCE(?, score_history),
       streak_rewards = COALESCE(?, streak_rewards),
       teach_back = COALESCE(?, teach_back), error_tags = COALESCE(?, error_tags),
       story_history = COALESCE(?, story_history), custom_questions = COALESCE(?, custom_questions),
       hunts = COALESCE(?, hunts), daily_pass = COALESCE(?, daily_pass),
       proof_queue = COALESCE(?, proof_queue),
       match_progress = COALESCE(?, match_progress), defense_best = COALESCE(?, defense_best),
       leaderboard_opt_out = COALESCE(?, leaderboard_opt_out)
       WHERE id = ?`,
      [
        p.coins ?? 0,
        p.dailyGoal ?? 20,
        p.dailyTimeGoal ?? 0,
        p.todayStudyMinutes ?? 0,
        p.lastStudyDate || null,
        p.wordMemory ? JSON.stringify(p.wordMemory) : null,
        p.reviewLimit ?? null,
        p.examDate || null,
        p.targetScore ?? null,
        p.customWords ? JSON.stringify(p.customWords) : null,
        p.scoreHistory ? JSON.stringify(p.scoreHistory) : null,
        p.streakRewards ? JSON.stringify(p.streakRewards) : null,
        p.teachBack ? JSON.stringify(p.teachBack) : null,
        p.errorTags ? JSON.stringify(p.errorTags) : null,
        p.storyHistory ? JSON.stringify(p.storyHistory) : null,
        p.customQuestions ? JSON.stringify(p.customQuestions) : null,
        p.hunts ? JSON.stringify(p.hunts) : null,
        p.dailyPass ? JSON.stringify(p.dailyPass) : null,
        p.proofQueue ? JSON.stringify(p.proofQueue) : null,
        p.matchProgress ? JSON.stringify(p.matchProgress) : null,
        p.defenseBest ? JSON.stringify(p.defenseBest) : null,
        typeof p.leaderboardOptOut === 'boolean' ? (p.leaderboardOptOut ? 1 : 0) : null,
        userId,
      ],
    );

    if (Array.isArray(p.learnedWords)) {
      const [rows] = await conn.query<any[]>('SELECT word_id FROM user_learned_words WHERE user_id = ?', [userId]);
      const existing = new Set<number>(rows.map((r: any) => r.word_id));
      const incoming = new Set(p.learnedWords.map(Number));
      const added = [...incoming].filter(id => !existing.has(id));
      const removed = [...existing].filter(id => !incoming.has(id));
      if (added.length) {
        await conn.query('INSERT IGNORE INTO user_learned_words (user_id, word_id) VALUES ?', [added.map(id => [userId, id])]);
      }
      if (removed.length) {
        await conn.query('DELETE FROM user_learned_words WHERE user_id = ? AND word_id IN (?)', [userId, removed]);
      }
    }

    if (Array.isArray(p.wrongWords)) {
      const [rows] = await conn.query<any[]>('SELECT word_id FROM user_wrong_words WHERE user_id = ?', [userId]);
      const existing = new Set<number>(rows.map((r: any) => r.word_id));
      const incoming = new Set(p.wrongWords.map(Number));
      const added = [...incoming].filter(id => !existing.has(id));
      const removed = [...existing].filter(id => !incoming.has(id));
      if (added.length) {
        await conn.query('INSERT IGNORE INTO user_wrong_words (user_id, word_id) VALUES ?', [added.map(id => [userId, id])]);
      }
      if (removed.length) {
        await conn.query('DELETE FROM user_wrong_words WHERE user_id = ? AND word_id IN (?)', [userId, removed]);
      }
    }

    if (Array.isArray(p.todayLearnedWords)) {
      await conn.execute('DELETE FROM user_daily_words WHERE user_id = ? AND stat_date = CURDATE()', [userId]);
      if (p.todayLearnedWords.length) {
        await conn.query('INSERT IGNORE INTO user_daily_words (user_id, word_id, stat_date) VALUES ?', [
          p.todayLearnedWords.map(id => [userId, Number(id), new Date().toISOString().slice(0, 10)]),
        ]);
      }
    }

    if (Array.isArray(p.dailyStats)) {
      for (const s of p.dailyStats) {
        await conn.execute(
          `INSERT INTO daily_stats (user_id, stat_date, words_learned, quiz_correct, quiz_total, coins_earned)
           VALUES (?, ?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE words_learned = VALUES(words_learned), quiz_correct = VALUES(quiz_correct),
             quiz_total = VALUES(quiz_total), coins_earned = VALUES(coins_earned)`,
          [userId, s.date, s.wordsLearned || 0, s.quizCorrect || 0, s.quizTotal || 0, s.coinsEarned || 0],
        );
      }
    }

    if (p.pet === null) {
      await conn.execute('DELETE FROM pets WHERE user_id = ?', [userId]);
    } else if (p.pet) {
      const pet = p.pet;
      await conn.execute(
        `INSERT INTO pets (user_id, type, name, level, exp, hunger, thirst, happiness, affection, health,
            last_fed, last_drank, last_online, last_interacted, decorations, skills, home, environment, consecutive_days, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE type = VALUES(type), name = VALUES(name), level = VALUES(level), exp = VALUES(exp),
           hunger = VALUES(hunger), thirst = VALUES(thirst), happiness = VALUES(happiness), affection = VALUES(affection),
           health = VALUES(health), last_fed = VALUES(last_fed), last_drank = VALUES(last_drank),
           last_online = VALUES(last_online), last_interacted = VALUES(last_interacted),
           decorations = VALUES(decorations), skills = VALUES(skills), home = VALUES(home), environment = VALUES(environment),
           consecutive_days = VALUES(consecutive_days), status = VALUES(status)`,
        [
          userId, pet.type, pet.name, pet.level || 1, pet.exp || 0, pet.hunger ?? 80, pet.thirst ?? 80,
          pet.happiness ?? 80, pet.affection || 0, pet.health ?? 100,
          toSqlDateTime(pet.lastFed), toSqlDateTime(pet.lastDrank), toSqlDateTime(pet.lastOnline),
          toSqlDateTime(pet.lastInteracted),
          JSON.stringify(pet.decorations || []), JSON.stringify(pet.skills || []),
          pet.home || null, pet.environment || null,
          pet.consecutiveDays || 0, pet.status || 'healthy',
        ],
      );
    }

    await conn.commit();
  } catch (e) {
    await conn.rollback();
    throw e;
  } finally {
    conn.release();
  }
}

export async function recordQuiz(userId: number, mode: string, correct: number, total: number, coinsEarned: number) {
  await query('INSERT INTO quiz_records (user_id, mode, correct, total, coins_earned) VALUES (?, ?, ?, ?, ?)', [
    userId, mode, correct, total, coinsEarned,
  ]);
}
