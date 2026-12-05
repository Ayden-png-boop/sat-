import { satWords } from './data';
import { Word } from './types';

export interface ProofQuestion {
  wordId: number;
  type: 'meaning' | 'word' | 'blank';
  prompt: string;       // 题干
  hint?: string;        // 例句中文等补充
  options: string[];    // 选项（文本）
  answer: string;       // 正确答案文本
}

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * 用"待验证的词"生成一套证明理解的题目。
 * 每个词出 1 题，题型随机（看中文选英文 / 看英文选中文 / 例句填空）。
 * 干扰项从全库随机抽，保证不与答案重复。
 */
export function buildProofQuestions(queueIds: number[], count: number = 10): ProofQuestion[] {
  const wordMap = new Map(satWords.map(w => [w.id, w]));
  const pool = shuffle(queueIds.map(id => wordMap.get(id)).filter(Boolean) as Word[]).slice(0, count);

  return pool.map((word, i) => {
    const type: ProofQuestion['type'] = (['meaning', 'word', 'blank'] as const)[i % 3];
    const distractors = shuffle(satWords.filter(w => w.id !== word.id && w.meaning !== word.meaning))
      .slice(0, 3);

    if (type === 'meaning') {
      // 看中文意思，选英文单词
      const options = shuffle([word.word, ...distractors.map(d => d.word)]);
      return { wordId: word.id, type, prompt: word.meaning, options, answer: word.word };
    }
    if (type === 'word') {
      // 看英文单词，选中文意思
      const options = shuffle([word.meaning, ...distractors.map(d => d.meaning)]);
      return { wordId: word.id, type, prompt: word.word, options, answer: word.meaning };
    }
    // 例句填空：挖掉目标词，四个选项都是完整句子
    const correctSentence = word.example && word.example.toLowerCase().includes(word.word.toLowerCase())
      ? word.example.replace(new RegExp(word.word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), '______')
      : `We found the word "______" in the passage today.`;
    const others = distractors.map(d => {
      if (d.example && d.example.toLowerCase().includes(d.word.toLowerCase())) {
        return d.example.replace(new RegExp(d.word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), '______');
      }
      return `We found the word "______" in the passage today.`;
    });
    const all = shuffle([correctSentence, ...others]);
    return {
      wordId: word.id, type,
      prompt: '选出例句里填的正确单词', hint: word.exampleMeaning || word.meaning,
      options: all, answer: correctSentence,
    };
  });
}

export const PROOF_TYPE_LABELS: Record<ProofQuestion['type'], string> = {
  meaning: '看义选词', word: '看词选义', blank: '例句填空',
};
