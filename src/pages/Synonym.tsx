import { useMemo, useState } from 'react';
import { User, Page } from '../types';
import { PAST_PAPERS } from '../pastPapers';
import { WORD_FAMILIES } from '../wordExtras';
import { addCoins } from '../utils';
import { Icon } from '../icons';


interface Props { user: User; updateUser: (u: User) => void; onNavigate: (page: Page) => void; }

/** 近义词辨析：四个选项都"有点对"，靠语气、褒贬、搭配来选 */
export default function Synonym({ user, updateUser, onNavigate }: Props) {
  // 只取选项差异明显、且是语境选词的题
  const questions = useMemo(() => PAST_PAPERS.filter(q => q.type === 'vocab-in-context').slice(0, 60), []);
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [ans, setAns] = useState<string>('');

  const q = questions[index % questions.length];
  const families = WORD_FAMILIES;

  const choose = (i: number) => {
    if (picked !== null) return;
    setPicked(i);
    if (i === q.answerIndex) {
      setScore(s => s + 1);
      addCoins(user, 1);
      setAns('选对了！这四个词意思接近，但只有它和上下文的语气、搭配都对得上。');
    } else {
      setAns(`正确答案是「${q.options[q.answerIndex]}」。${q.explanation}`);
    }
  };

  const next = () => { setPicked(null); setAns(''); setIndex(i => (i + 1) % questions.length); };

  return (
    <div className="space-y-4 animate-fade-in">
      <div className="bg-gradient-to-r from-rose-500 to-pink-500 text-white rounded-2xl p-5 flex items-start justify-between">
        <div>
          <h2 className="font-bold text-lg"><Icon name="search" /> 近义词辨析</h2>
          <p className="text-xs text-rose-100 mt-1">Digital SAT 的词汇题：四个选项都像对的，靠语气和搭配分高下</p>
        </div>
        <button onClick={() => onNavigate('home')} className="text-xs bg-white/20 px-3 py-1.5 rounded-lg">返回</button>
      </div>

      <div className="flex gap-3 text-center">
        <div className="flex-1 bg-white dark:bg-gray-800 rounded-xl p-3"><p className="text-xl font-bold text-rose-500">{score}</p><p className="text-[10px] text-gray-400">本轮答对</p></div>
        <div className="flex-1 bg-white dark:bg-gray-800 rounded-xl p-3"><p className="text-xl font-bold text-gray-700 dark:text-gray-200">{index + 1}/{questions.length}</p><p className="text-[10px] text-gray-400">题目进度</p></div>
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-lg p-6">
        <div className="flex gap-2 mb-4 flex-wrap">
          <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 dark:bg-amber-900 dark:text-amber-300">{q.source}</span>
          <span className="text-[10px] px-2 py-0.5 rounded-full bg-gray-100 text-gray-500 dark:bg-gray-700 dark:text-gray-400">{q.region}</span>
        </div>
        <p className="text-gray-700 dark:text-gray-200 leading-7 text-sm">{q.passage.replace(/_{3,}/g, '______')}</p>
        <p className="text-xs text-gray-400 mt-2">{q.passageZh}</p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-5">
          {q.options.map((opt, i) => {
            const isCorrect = i === q.answerIndex;
            const isPicked = i === picked;
            return (
              <button key={i} onClick={() => choose(i)} disabled={picked !== null}
                className={`py-3 px-4 rounded-xl border text-left text-sm transition-colors ${
                  picked !== null && isCorrect ? 'border-green-400 bg-green-50 dark:bg-green-900/30 text-green-700 dark:text-green-300' :
                  picked !== null && isPicked ? 'border-red-400 bg-red-50 dark:bg-red-900/30 text-red-700 dark:text-red-300' :
                  'border-gray-200 dark:border-gray-600 text-gray-700 dark:text-gray-200 hover:border-rose-400'
                }`}>
                <span className="font-bold mr-2">{String.fromCharCode(65 + i)}.</span>{opt}
              </button>
            );
          })}
        </div>

        {ans && (
          <div className="mt-4 bg-gray-50 dark:bg-gray-700/50 rounded-xl p-4 animate-fade-in space-y-2">
            <p className="text-sm text-gray-700 dark:text-gray-200">{ans}</p>
            {Object.entries(families).filter(([k]) => q.options.some(o => o.toLowerCase().includes(k))).slice(0, 1).map(([root, words]) => (
              <p key={root} className="text-xs text-gray-500"><Icon name="tree" /> 同根词：{words.slice(0, 8).join('、')}</p>
            ))}
          </div>
        )}
      </div>

      {picked !== null && <button onClick={next} className="w-full py-3 bg-rose-500 text-white rounded-xl font-medium">下一题 →</button>}

      <p className="text-center text-[11px] text-gray-400">提示：先看空格前后在说什么，再看四个词的语气（褒/贬）、正式程度和固定搭配。</p>
    </div>
  );
}
