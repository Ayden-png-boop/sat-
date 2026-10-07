export interface Word {
  id: number;
  word: string;
  phonetic: string;
  meaning: string;
  example: string;
  exampleMeaning: string;
}

export interface User {
  id: string;
  username: string;
  password: string;
  coins: number;
  learnedWords: number[];
  wrongWords: number[];
  dailyStats: DailyStat[];
  dailyGoal: number;
  dailyTimeGoal: number; // minutes, 0 = not set
  todayLearnedWords: number[]; // word IDs learned today, resets daily
  todayStudyMinutes: number; // study time today in minutes
  lastStudyDate?: string; // last date study data was reset
  pet: Pet | null;
  createdAt: string;
}

export interface DailyStat {
  date: string;
  wordsLearned: number;
  quizCorrect: number;
  quizTotal: number;
  coinsEarned: number;
}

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
  /** 已购买/拥有的环境 id 列表（sunny 默认拥有） */
  ownedEnvs?: string[];
  consecutiveDays: number;
  status: 'healthy' | 'hungry' | 'thirsty' | 'sad' | 'critical';
}

export interface QuizQuestion {
  wordId: number;
  word: string;
  correctAnswer: string;
  options: string[];
  type: 'word-to-meaning' | 'meaning-to-word' | 'fill-blank' | 'pronunciation' | 'past-paper';
  sentences?: string[];
  correctIndex?: number;
  /** 仅当 type 为 'past-paper' 时存在，携带真题来源与解析信息 */
  pastPaper?: PastPaperMeta;
}

export interface PastPaperMeta {
  passage: string;
  passageZh: string;
  explanation: string;
  source: string;
  year: number;
  region: string;
  paperTypeLabel: string;
}

export interface ExamResult {
  date: string;
  correct: number;
  total: number;
  passed: boolean;
  coinsEarned: number;
}

export type Page = 'home' | 'learn' | 'quiz' | 'wrong' | 'pet' | 'exam' | 'login' | 'register' | 'profile' | 'quiz-result' | 'question-bank' | 'listen-review' | 'typing-game' | 'about' | 'admin';
