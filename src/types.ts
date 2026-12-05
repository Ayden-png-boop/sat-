export interface Word {
  id: number;
  word: string;
  phonetic: string;
  meaning: string;
  example: string;
  exampleMeaning: string;
}

/** 每个词单独的复习状态（聪明复习） */
export interface WordMemory {
  /** 熟悉度 0-5，越高越熟 */
  level: number;
  /** 下次该出现的日期 YYYY-MM-DD */
  due: string;
  /** 当前间隔天数 */
  interval: number;
  /** 忘记次数 */
  lapses: number;
  /** 连续答对次数 */
  streak: number;
  /** 上次复习日期 */
  last: string;
  /** 三连出师：换题型后的连对次数 */
  masteryStreak?: number;
}

/** 错因体检的四种标签 */
export type ErrorTag = 'meaning' | 'collocation' | 'tone' | 'careless';

export interface TeachBackRecord {
  text: string;
  result: 'got' | 'partial' | 'off';
  at: string;
}

export interface StoryRecord {
  id: string;
  date: string;
  branch: 'warm' | 'adventure';
  words: string[];
  text: string;
  picked: string;
}

export interface CustomQuestion {
  id: number;
  wordId: number;
  word: string;
  correct: string;
  distractors: string[];
  sentence: string;
  addedAt: string;
  quality: 'good' | 'check';
  feedback: string;
}

export interface HuntRecord {
  date: string;
  foundWordIds: number[];
  rewarded?: boolean;
}

export interface DailyPassRecord {
  date: string;
  wordIds: number[];
  completed: boolean;
}

export interface CustomWord {
  id: number;
  word: string;
  phonetic?: string;
  meaning: string;
  example?: string;
  exampleMeaning?: string;
  addedAt: string;
  source: string;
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
  /** 每个词的复习状态，key 为词 id */
  wordMemory?: Record<number, WordMemory>;
  /** 复习队列每日上限，默认 15 */
  reviewLimit?: number;
  /** 考试日期 YYYY-MM-DD */
  examDate?: string;
  /** 目标分 400-1600 */
  targetScore?: number;
  /** 自建词本 */
  customWords?: CustomWord[];
  /** 掌握度快照历史：[{date, learned, accuracy}] */
  scoreHistory?: { date: string; learned: number; accuracy: number }[];
  /** 已领取的连续天数奖励，如 [7,30] */
  streakRewards?: number[];
  /** 费曼回讲记录：题 id -> 一次回讲 */
  teachBack?: Record<string, TeachBackRecord>;
  /** 错因标签：w{词id} / q{题id} -> 标签 */
  errorTags?: Record<string, ErrorTag>;
  /** 分支故事回看（最近 10 篇） */
  storyHistory?: StoryRecord[];
  /** 孩子自己出的题 */
  customQuestions?: CustomQuestion[];
  /** 单词寻宝收集记录 */
  hunts?: HuntRecord[];
  /** 每日通关包记录 */
  dailyPass?: DailyPassRecord[];
  /** 待验证掌握的词 id：点"认识"后进入，答对验证题才真正掌握并得金币 */
  proofQueue?: number[];
  /** 单词消消乐进度：已通关阶段 + 最高连击 */
  matchProgress?: { clearedStages: number[]; bestCombo: number };
  /** 单词守卫战最佳记录 */
  defenseBest?: { wave: number; kills: number };
  /** 是否退出排行榜展示（默认 false） */
  leaderboardOptOut?: boolean;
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
  /** 由掌握度解锁的陪学技能 */
  skills?: string[];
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
  /** 仅当 type 为 'past-paper'时存在，携带真题来源与解析信息 */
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

export type Page = 'home' | 'learn' | 'quiz' | 'wrong' | 'pet' | 'exam' | 'login' | 'register' | 'profile' | 'quiz-result' | 'question-bank' | 'listen-review' | 'voice-learn' | 'about' | 'admin'
  | 'smart-review' | 'synonym' | 'story' | 'report' | 'custom-bank' | 'dictation' | 'ai-chat' | 'ocr-import'
  | 'memory-timeline' | 'kid-teacher' | 'word-hunt' | 'daily-pass' | 'parent-letter' | 'gem-gallery' | 'proof'
  | 'game-hub' | 'leaderboard';
