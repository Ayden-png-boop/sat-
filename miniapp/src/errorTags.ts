import type { User } from './types';

export type ErrorTag = 'meaning' | 'collocation' | 'tone' | 'careless';

export const ERROR_TAG_LABELS: Record<ErrorTag, string> = {
  meaning: '词义混淆',
  collocation: '搭配不当',
  tone: '语气语域',
  careless: '粗心手滑',
};

export const ERROR_TAG_ORDER: ErrorTag[] = ['meaning', 'collocation', 'tone', 'careless'];

/** 与网页端同一套确定性推断：同一个词每次得到同样的初始标签 */
export function inferErrorTag(wordId: number): ErrorTag {
  let h = (wordId * 2654435761) >>> 0;
  h ^= h >>> 13;
  h = (h * 1274126177) >>> 0;
  return ERROR_TAG_ORDER[h % 4];
}

export function tagFor(user: User | null, wordId: number): ErrorTag {
  return user?.errorTags?.[`w${wordId}`] || inferErrorTag(wordId);
}

export function tagStats(user: User | null): { tag: ErrorTag; count: number }[] {
  const counts: Record<ErrorTag, number> = { meaning: 0, collocation: 0, tone: 0, careless: 0 };
  for (const id of user?.wrongWords || []) counts[tagFor(user, id)] += 1;
  return ERROR_TAG_ORDER.map(tag => ({ tag, count: counts[tag] }));
}
