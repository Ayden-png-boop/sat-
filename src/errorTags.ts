import { User, ErrorTag, Page } from './types';
import { satWords } from './data';
import { WORD_EXTRAS } from './wordExtras';

export const ERROR_TAGS: { id: ErrorTag; label: string; hint: string; color: string }[] = [
  { id: 'meaning', label: '词义混淆', hint: '两个词的意思长得像', color: 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300' },
  { id: 'collocation', label: '搭配不当', hint: '放进句子里和前后文不搭', color: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300' },
  { id: 'tone', label: '语气语域', hint: '褒贬或正式程度不对', color: 'bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300' },
  { id: 'careless', label: '粗心手滑', hint: '其实会，但看漏了线索', color: 'bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-300' },
];

export const ERROR_TAG_LABELS: Record<ErrorTag, string> = {
  meaning: '词义混淆',
  collocation: '搭配不当',
  tone: '语气语域',
  careless: '粗心手滑',
};

/** 每类错因对应的定向练习入口 */
export const PRACTICE_PAGE: Record<ErrorTag, Page> = {
  meaning: 'smart-review',
  collocation: 'learn',
  tone: 'synonym',
  careless: 'quiz',
};

/** 首次展示时按词条信息推断一个标签，之后以孩子手动修改为准 */
export function inferErrorTag(wordId: number): ErrorTag {
  const extra = WORD_EXTRAS[String(wordId)];
  let h = (wordId * 2654435761) >>> 0;
  h ^= h >>> 13;
  h = (h * 1274126177) >>> 0;
  const n = h % 4;
  if (extra && extra.collocation.length > 0 && n % 2 === 0) return 'collocation';
  if (extra && extra.en.length > 28 && n === 3) return 'tone';
  return (['meaning', 'collocation', 'tone', 'careless'] as ErrorTag[])[n];
}

/** 合并已有手动标签与推断标签，不修改 user */
export function allErrorTags(user: User): Record<string, ErrorTag> {
  const result: Record<string, ErrorTag> = {};
  for (const id of user.wrongWords || []) {
    const key = `w${id}`;
    result[key] = user.errorTags?.[key] || inferErrorTag(id);
  }
  for (const [key, tag] of Object.entries(user.errorTags || {})) {
    result[key] = tag;
  }
  return result;
}

export function setErrorTag(user: User, key: string, tag: ErrorTag): User {
  return { ...user, errorTags: { ...(user.errorTags || {}), [key]: tag } };
}

/** 错因分布：只统计仍在错题本里的词 */
export function errorTagStats(user: User): { tag: ErrorTag; count: number }[] {
  const tags = allErrorTags(user);
  const counts: Record<ErrorTag, number> = { meaning: 0, collocation: 0, tone: 0, careless: 0 };
  for (const id of user.wrongWords || []) {
    counts[tags[`w${id}`] || inferErrorTag(id)] += 1;
  }
  return ERROR_TAGS.map(t => ({ tag: t.id, count: counts[t.id] }));
}

export function topErrorTag(user: User): ErrorTag | null {
  const stats = errorTagStats(user).sort((a, b) => b.count - a.count);
  return stats.length && stats[0].count > 0 ? stats[0].tag : null;
}

export function wordById(id: number) {
  return satWords.find(w => w.id === id);
}
