import { Word } from './types';

export const GROUP_SIZE = 55;

/** 按首字母分桶 */
function bucketByInitial(words: Word[]): Map<string, Word[]> {
  const map = new Map<string, Word[]>();
  for (const w of words) {
    const key = (w.word.charAt(0) || '#').toLowerCase();
    if (!map.has(key)) map.set(key, []);
    map.get(key)!.push(w);
  }
  return map;
}

/** 洗牌 */
function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * 词的难度评分（越小越简单）。用于把词库按「先易后难」分成阶段。
 * 依据三个对 12 岁学习者最直观的信号：
 *  1) 单词长度（字母越多通常越难）
 *  2) 音节数（音标里的元音/双元音个数，越多越难）
 *  3) 义项复杂度（多个词性、多个释义更难）
 * 纯函数、确定性：同一个词每次评分一致，保证阶段划分稳定。
 */
export function wordDifficulty(w: Word): number {
  // 1) 长度
  let score = w.word.length;
  // 2) 音节：把长元音/双元音当作一个整体，避免重复计数
  const vowelCore = w.phonetic.match(/eɪ|aɪ|ɔɪ|aʊ|əʊ|ɪə|eə|ʊə|iː|ɑː|ɔː|uː|ɜː|[əɪæʌɒeɑɔʊ]/g) || [];
  score += vowelCore.length * 2;
  // 3) 义项复杂度：多词性 / 多释义
  const posCount = (w.meaning.match(/\b(?:n|v|adj|adv|prep|conj|pron)\./g) || []).length;
  score += Math.max(0, posCount - 1) * 2;
  const senseCount = (w.meaning.match(/[；;]/g) || []).length;
  score += senseCount;
  return score;
}

/**
 * 把一组词打乱，但保证相邻两个词的首字母不同（避免连续多个 a 开头扎堆）。
 * 做法：贪心——每次从剩余词里挑一个首字母 != 上一个的词；若某首字母只剩它自己则允许。
 */
export function shuffleAvoidSameInitial(words: Word[]): Word[] {
  const buckets = bucketByInitial(words);
  // 每个桶内部先打乱
  for (const [k, arr] of buckets) buckets.set(k, shuffle(arr));

  const result: Word[] = [];
  let lastInitial = '';
  const keys = [...buckets.keys()];

  while (result.length < words.length) {
    // 候选：首字母 != lastInitial 且还有词的桶；优先取剩余最多的桶，让分布更均匀
    let candidates = keys.filter(k => buckets.get(k)!.length > 0 && k !== lastInitial);
    if (candidates.length === 0) {
      // 只剩与 lastInitial 相同的桶，只能取它（极少发生）
      candidates = keys.filter(k => buckets.get(k)!.length > 0);
    }
    candidates.sort((a, b) => buckets.get(b)!.length - buckets.get(a)!.length);
    // 在并列最多的桶里随机挑一个，避免固定顺序
    const maxLen = buckets.get(candidates[0])!.length;
    const top = candidates.filter(k => buckets.get(k)!.length === maxLen);
    const pick = top[Math.floor(Math.random() * top.length)];
    const word = buckets.get(pick)!.shift()!;
    result.push(word);
    lastInitial = pick;
  }
  return result;
}

/**
 * 把词表按「先易后难」切成每组 GROUP_SIZE 个的阶段：
 *  - 先按难度评分升序排序（第一阶段最简单，越往后越难）
 *  - 再按 GROUP_SIZE 切段
 *  - 每段内部打乱且首字母交错（背词时不会一眼看出顺序，也不会连续同字母扎堆）
 */
export function splitIntoStages(words: Word[], size: number = GROUP_SIZE): Word[][] {
  const sorted = [...words].sort((a, b) => {
    const diff = wordDifficulty(a) - wordDifficulty(b);
    // 同分时按 id 排，保证结果稳定（不随排序实现抖动）
    return diff !== 0 ? diff : a.id - b.id;
  });
  const stages: Word[][] = [];
  for (let i = 0; i < sorted.length; i += size) {
    stages.push(shuffleAvoidSameInitial(sorted.slice(i, i + size)));
  }
  return stages;
}

/** 阶段难度标签：按阶段在整体中的位置给出「入门→冲刺」的中文难度名 */
export function stageDifficultyLabel(index: number, total: number): string {
  if (total <= 0) return '';
  const pct = (index + 0.5) / total;
  if (pct < 0.2) return '入门';
  if (pct < 0.4) return '基础';
  if (pct < 0.6) return '进阶';
  if (pct < 0.8) return '困难';
  return '冲刺';
}

/** 阶段名：用中文数字，不用单个字母 */
const CN_NUM = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
function cnNumber(n: number): string {
  if (n <= 10) return CN_NUM[n];
  if (n < 20) return `十${CN_NUM[n - 10]}`;
  const tens = Math.floor(n / 10);
  const ones = n % 10;
  return `${CN_NUM[tens]}十${ones ? CN_NUM[ones] : ''}`;
}
export function stageName(index: number): string {
  return `第${cnNumber(index + 1)}阶段`;
}
