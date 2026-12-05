import * as api from './api';
import type { Word } from './types';

/**
 * 打题类页面（打字游戏 / 听力闯关 / 模拟考试）共用的词池工具。
 *
 * 取词策略：优先「学过的词 + 指定难度题库」的随机抽样，用一次 /library/words?ids= 请求取回；
 * 若本地还没有题库 id 缓存或抽样结果太少，则退化为按题库分页取词。
 */

export function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function sample<T>(arr: T[], n: number): T[] {
  return shuffle(arr).slice(0, n);
}

export interface WordPoolOptions {
  /** 各题库的单词 id（store.bankIds） */
  bankIds?: Record<string, number[]> | null;
  /** 已学单词 id（store.user.learnedWords） */
  learned?: number[];
  /** 题库 id（banks.ts 中的 id） */
  bankId?: string;
  /** 学过的词最多取多少个 */
  learnedCount?: number;
  /** 题库词最多取多少个 */
  bankCount?: number;
}

/** ids 查询单次最多带多少个（避免 URL 过长） */
const MAX_IDS = 100;
/** 少于这个数量就认为词池不够用 */
const MIN_POOL = 6;

export async function fetchWordPool(options: WordPoolOptions = {}): Promise<Word[]> {
  const {
    bankIds,
    learned = [],
    bankId = 'core',
    learnedCount = 30,
    bankCount = 60,
  } = options;

  const bankList = bankIds?.[bankId] || [];
  const ids = Array.from(
    new Set([...sample(learned, learnedCount), ...sample(bankList, bankCount)]),
  ).slice(0, MAX_IDS);

  if (ids.length >= MIN_POOL) {
    const res = await api.getWords({ ids });
    if (res.words.length >= MIN_POOL) return res.words;
  }

  const res = await api.getWords({ bank: bankId, page: 1, pageSize: 100 });
  return res.words;
}

/** 从词池里挑 count 个干扰项（排除指定词，按 key 去重） */
export function pickDistractors(
  pool: Word[],
  excludeId: number,
  count: number,
  key: (w: Word) => string = (w) => w.word,
): Word[] {
  const used = new Set<string>();
  const out: Word[] = [];
  for (const w of shuffle(pool)) {
    if (w.id === excludeId) continue;
    const k = key(w);
    if (!k || used.has(k)) continue;
    used.add(k);
    out.push(w);
    if (out.length >= count) break;
  }
  return out;
}

/** 生成「4 选 1」题目：题干 + 正确项 + 3 个干扰项（已打乱） */
export interface Choice {
  text: string;
  correct: boolean;
}

export function buildChoices(
  pool: Word[],
  word: Word,
  variant: 'meaning' | 'word',
): Choice[] {
  const key = variant === 'meaning' ? (w: Word) => w.meaning : (w: Word) => w.word;
  const correctText = key(word);
  const wrong = pickDistractors(pool, word.id, 3, key)
    .map((w) => key(w))
    .filter((t) => t && t !== correctText);
  const options = shuffle([
    { text: correctText, correct: true },
    ...wrong.map((t) => ({ text: t, correct: false })),
  ]);
  return options;
}
