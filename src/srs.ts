import { User, WordMemory } from './types';

/** 今天日期 YYYY-MM-DD（本地时区） */
export function todayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function addDays(dateStr: string, days: number): string {
  const d = new Date(dateStr + 'T00:00:00');
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function daysBetween(a: string, b: string): number {
  return Math.round((new Date(b + 'T00:00:00').getTime() - new Date(a + 'T00:00:00').getTime()) / 86400000);
}

const INTERVALS = [1, 2, 4, 7, 15, 30, 60];

export function blankMemory(): WordMemory {
  return { level: 0, due: todayStr(), interval: 1, lapses: 0, streak: 0, last: '' };
}

/**
 * 复习打分：known=认识, fuzzy=模糊, forgot=忘记
 * 认识 → 间隔拉长；模糊 → 原间隔或明天；忘记 → 归零，1 天后再见
 */
export function reviewMemory(
  memory: WordMemory | undefined,
  rating: 'known' | 'fuzzy' | 'forgot',
): WordMemory {
  const m = memory ? { ...memory } : blankMemory();
  const today = todayStr();
  if (rating === 'known') {
    const nextLevel = Math.min(m.level + 1, INTERVALS.length - 1);
    m.level = nextLevel;
    m.streak += 1;
    // 间隔至少拉长，且不低于 1 天
    m.interval = Math.max(INTERVALS[nextLevel], Math.round(m.interval * 1.6));
    m.due = addDays(today, m.interval);
  } else if (rating === 'fuzzy') {
    m.streak = 0;
    m.level = Math.max(0, m.level - 1);
    m.interval = Math.max(1, Math.round(m.interval * 0.8));
    m.due = addDays(today, Math.max(1, m.interval));
  } else {
    m.level = 0;
    m.streak = 0;
    m.lapses += 1;
    m.interval = 1;
    m.due = addDays(today, 1);
  }
  m.last = today;
  return m;
}

/** 取到今天该复习的词 id（due <= today），按到期时间从早到晚，最多 limit 个 */
export function getDueWordIds(user: User, allIds: number[], limit?: number): number[] {
  const mem = user.wordMemory || {};
  const today = todayStr();
  const due = allIds.filter(id => {
    const m = mem[id];
    return m && m.due <= today;
  });
  due.sort((a, b) => (mem[a].due < mem[b].due ? -1 : mem[a].due > mem[b].due ? 1 : mem[a].level - mem[b].level));
  const cap = limit ?? user.reviewLimit ?? 15;
  return due.slice(0, cap);
}

/** 新词：学过但在词表里、且还没进入复习系统的词，不占复习额度 */
export function getNewWordIds(user: User, allIds: number[], limit: number): number[] {
  const mem = user.wordMemory || {};
  return allIds.filter(id => user.learnedWords.includes(id) && !mem[id]).slice(0, limit);
}

/** 连续学习天数：根据 dailyStats 从今天/昨天往前数 */
export function computeStreak(user: User): number {
  const days = new Set(user.dailyStats.filter(s => s.wordsLearned > 0 || s.quizTotal > 0).map(s => s.date));
  let cursor = todayStr();
  if (!days.has(cursor)) cursor = addDays(cursor, -1); // 今天还没学，从昨天算，不立刻归零
  let streak = 0;
  while (days.has(cursor)) {
    streak += 1;
    cursor = addDays(cursor, -1);
  }
  return streak;
}

/** 预测分：基于已学比例 + 近期正确率，映射到 400-1600 */
export function predictScore(user: User, totalWords: number): { score: number; low: number; high: number } {
  const recent = user.dailyStats.slice(-14).filter(s => s.quizTotal > 0);
  const accuracy = recent.length
    ? recent.reduce((sum, s) => sum + s.quizCorrect, 0) / Math.max(1, recent.reduce((sum, s) => sum + s.quizTotal, 0))
    : 0.6;
  const coverage = Math.min(1, user.learnedWords.length / Math.max(1, totalWords * 0.5)); // 学完一半词即视为覆盖
  const base = 400 + Math.round(1200 * Math.min(1, coverage * 0.55 + accuracy * 0.45));
  const score = Math.max(400, Math.min(1600, Math.round(base / 10) * 10));
  return { score, low: Math.max(400, score - 60), high: Math.min(1600, score + 60) };
}

/** 从近 14 天统计算出各题型掌握度（给报告用） */
export function skillBreakdown(user: User) {
  const recent = user.dailyStats.slice(-14);
  const quizTotal = recent.reduce((s, d) => s + d.quizTotal, 0);
  const quizCorrect = recent.reduce((s, d) => s + d.quizCorrect, 0);
  return {
    words: user.learnedWords.length,
    accuracy: quizTotal ? Math.round((quizCorrect / quizTotal) * 100) : 0,
    wrong: user.wrongWords.length,
    days: recent.filter(d => d.wordsLearned > 0).length,
  };
}

/** 距考试天数；未设置返回 null */
export function daysToExam(user: User): number | null {
  if (!user.examDate) return null;
  return daysBetween(todayStr(), user.examDate);
}
