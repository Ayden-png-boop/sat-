// 与后端 server/src/repo.ts 的 UserPayload、server/src/routes/library.ts 的响应结构保持一致

export interface Word {
  id: number;
  word: string;
  phonetic: string;
  meaning: string;
  example: string;
  exampleMeaning: string;
}

export interface DailyStat {
  date: string;
  wordsLearned: number;
  quizCorrect: number;
  quizTotal: number;
  coinsEarned: number;
}

/** 宠物结构由 web 端沿用，小程序暂不展示，但同步时随用户数据一起回传，避免丢字段 */
export interface Pet {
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
  home: string;
  environment: string;
  ownedEnvs?: string[];
  /** 由掌握度解锁的陪学技能 */
  skills?: string[];
  consecutiveDays: number;
  status: 'healthy' | 'hungry' | 'thirsty' | 'sad' | 'critical';
}

export interface User {
  id: string;
  username: string;
  password?: string;
  nickname?: string;
  /** 后端返回的角色：admin 时前端才展示管理员入口（权限校验仍在服务端） */
  role?: 'user' | 'admin';
  coins: number;
  learnedWords: number[];
  wrongWords: number[];
  dailyStats: DailyStat[];
  dailyGoal: number;
  dailyTimeGoal: number;
  todayLearnedWords: number[];
  todayStudyMinutes: number;
  lastStudyDate?: string;
  selectedBank?: string;
  pet: Pet | null;
  createdAt: string;
  /** 聪明复习：每个词的记忆状态 */
  wordMemory?: Record<string, { level: number; due: string; interval: number; lapses: number; streak: number; last: string }>;
  reviewLimit?: number;
  examDate?: string;
  targetScore?: number;
  customWords?: { id: number; word: string; phonetic?: string; meaning: string; example?: string; exampleMeaning?: string; addedAt: string; source: string }[];
  scoreHistory?: { date: string; learned: number; accuracy: number }[];
  streakRewards?: number[];
  /** 创新功能：费曼回讲 / 错因 / 故事 / 出题 / 寻宝 / 通关 */
  teachBack?: Record<string, { text: string; result: 'got' | 'partial' | 'off'; at: string }>;
  errorTags?: Record<string, 'meaning' | 'collocation' | 'tone' | 'careless'>;
  storyHistory?: { id: string; date: string; branch: 'warm' | 'adventure'; words: string[]; text: string; picked: string }[];
  customQuestions?: { id: number; wordId: number; word: string; correct: string; distractors: string[]; sentence: string; addedAt: string; quality: 'good' | 'check'; feedback: string }[];
  hunts?: { date: string; foundWordIds: number[]; rewarded?: boolean }[];
  dailyPass?: { date: string; wordIds: number[]; completed: boolean }[];
  /** 待验证掌握的词 id：点认识后进入，答题证明后才算掌握 */
  proofQueue?: number[];
}

export interface PastPaper {
  id: number;
  wordId: number;
  word: string;
  type: 'vocab-in-context' | 'synonym' | 'sentence-completion';
  passage: string;
  passageZh: string;
  options: string[];
  answerIndex: number;
  explanation: string;
  source: string;
  year: number;
  region: '亚太' | '北美' | '官方' | '可汗';
}

export interface LibraryMeta {
  wordCount: number;
  paperCount: number;
  yearRange: string;
  years: { year: number; count: number }[];
  banks: Record<string, number>;
}

export const PAPER_TYPE_LABELS: Record<PastPaper['type'], string> = {
  'vocab-in-context': '语境填词',
  synonym: '同义替换',
  'sentence-completion': '句子填空',
};
