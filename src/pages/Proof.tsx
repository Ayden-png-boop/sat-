import { useState } from 'react';
import { User, Page } from '../types';
import { satWords } from '../data';
import { addCoins } from '../utils';
import { reviewMemory } from '../srs';
import { buildProofQuestions, ProofQuestion, PROOF_TYPE_LABELS } from '../proof';
import { Icon } from '../icons';

interface Props { user: User; updateUser: (u: User) => void; onNavigate: (page: Page) => void; }

export default function Proof({ user, updateUser, onNavigate }: Props) {
  const queue = user.proofQueue || [];
  // 题目在打开页面时一次性生成，答题过程中不随队列减少而重排
  const [questions] = useState(() => buildProofQuestions(queue, 10));
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [done, setDone] = useState(false);
  const [results, setResults] = useState<{ correct: number; wrong: number; coins: number }>({ correct: 0, wrong: 0, coins: 0 });

  const q: ProofQuestion | undefined = questions[index];
  const pickedCorrect = selected !== null && q && selected === q.answer;

  const choose = (opt: string) => {
    if (selected !== null || !q) return;
    setSelected(opt);
  };

  const confirm = () => {
    if (!q || selected === null || confirmed) return;
    setConfirmed(true);
    let user2: User = { ...user };
    const ok = selected === q.answer;
    // 无论对错，这个词都从待验证队列移出
    user2.proofQueue = (user2.proofQueue || []).filter(id => id !== q.wordId);
    if (ok) {
      // 答对 => 真正掌握 + 金币 + SRS 记为认识
      if (!user2.learnedWords.includes(q.wordId)) user2.learnedWords = [...user2.learnedWords, q.wordId];
      if (!user2.todayLearnedWords.includes(q.wordId)) user2.todayLearnedWords = [...user2.todayLearnedWords, q.wordId];
      user2.wordMemory = { ...(user2.wordMemory || {}), [q.wordId]: reviewMemory(user2.wordMemory?.[q.wordId], 'known') };
      const todayStat = user2.dailyStats.find(s => s.date === new Date().toISOString().split('T')[0]);
      if (todayStat) todayStat.wordsLearned += 1;
      else user2.dailyStats.push({ date: new Date().toISOString().split('T')[0], wordsLearned: 1, quizCorrect: 0, quizTotal: 0, coinsEarned: 0 });
      addCoins(user2, 3);
      setResults(r => ({ ...r, correct: r.correct + 1, coins: r.coins + 3 }));
    } else {
      // 答错 => 进错题本，不给金币
      if (!user2.wrongWords.includes(q.wordId)) user2.wrongWords = [...user2.wrongWords, q.wordId];
      user2.wordMemory = { ...(user2.wordMemory || {}), [q.wordId]: reviewMemory(user2.wordMemory?.[q.wordId], 'forgot') };
      setResults(r => ({ ...r, wrong: r.wrong + 1 }));
    }
    updateUser(user2);
  };

  const next = () => {
    setSelected(null);
    setConfirmed(false);
    if (index + 1 >= questions.length) setDone(true);
    else setIndex(i => i + 1);
  };

  const word = q ? satWords.find(w => w.id === q.wordId) : null;

  return (
    <div className="space-y-4 animate-fade-in">
      <div className="bg-gradient-to-r from-amber-500 to-orange-600 text-white rounded-2xl p-5 flex items-start justify-between">
        <div>
          <h2 className="font-bold text-lg"><Icon name="clipboard" /> 掌握验证</h2>
          <p className="text-xs text-amber-100 mt-1">光说"认识"不算，答对才算真会 —— 答对 +3 金币</p>
        </div>
        <button onClick={() => onNavigate('home')} className="text-xs bg-white/20 px-3 py-1.5 rounded-lg">返回</button>
      </div>

      {queue.length === 0 && !done ? (
        <div className="bg-white dark:bg-gray-800 rounded-2xl shadow p-8 text-center space-y-3">
          <Icon name="clipboard" className="text-4xl text-gray-300" />
          <p className="text-sm text-gray-600 dark:text-gray-300">还没有待验证的词</p>
          <p className="text-xs text-gray-400">去「背单词」，遇到会的词点"认识，待验证"，攒几个再来做题</p>
          <button onClick={() => onNavigate('learn')} className="px-6 py-2.5 bg-amber-500 text-white rounded-xl text-sm">去背单词</button>
        </div>
      ) : done ? (
        <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-lg p-8 text-center space-y-4">
          <div className="w-16 h-16 mx-auto rounded-full bg-green-100 dark:bg-green-900/40 text-green-500 flex items-center justify-center text-3xl"><Icon name="check-circle" /></div>
          <h3 className="text-lg font-bold text-gray-800 dark:text-gray-100">验证完成</h3>
          <p className="text-sm text-gray-600 dark:text-gray-300">
            答对 <b className="text-green-500">{results.correct}</b> 个 · 答错 <b className="text-red-500">{results.wrong}</b> 个 · 获得 <b className="text-amber-500">{results.coins}</b> 金币
          </p>
          <p className="text-xs text-gray-400">答对的词已真正掌握；答错的已进错题本，明天再来找你</p>
          <div className="flex gap-2 justify-center">
            <button onClick={() => onNavigate('learn')} className="px-5 py-2.5 bg-amber-500 text-white rounded-xl text-sm">继续背词</button>
            <button onClick={() => onNavigate('wrong')} className="px-5 py-2.5 bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 rounded-xl text-sm">看错题本</button>
          </div>
        </div>
      ) : q ? (
        <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-lg p-6 space-y-4">
          <div className="flex items-center justify-between text-xs text-gray-400">
            <span>第 {index + 1}/{questions.length} 题 · <span className="text-amber-500">{PROOF_TYPE_LABELS[q.type]}</span></span>
            <span>待验证还剩 {queue.length} 词</span>
          </div>
          <div className="w-full bg-gray-100 dark:bg-gray-700 rounded-full h-1.5 overflow-hidden">
            <div className="h-full bg-amber-500 transition-all" style={{ width: `${(index / questions.length) * 100}%` }} />
          </div>

          <div className="text-center py-3">
            {q.type === 'word' && <p className="text-2xl font-bold text-gray-800 dark:text-gray-100">{q.prompt}</p>}
            {q.type === 'meaning' && <p className="text-xl font-medium text-gray-700 dark:text-gray-200">{q.prompt}</p>}
            {q.type === 'blank' && (
              <>
                <p className="text-sm text-gray-500 dark:text-gray-400">{q.hint}</p>
                <p className="text-xs text-gray-400 mt-1">选出下面哪句填的词是对的</p>
              </>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {q.options.map((opt, i) => {
              const isAnswer = opt === q.answer;
              const cls = selected === null
                ? 'bg-gray-50 dark:bg-gray-700/50 border-gray-200 dark:border-gray-600 hover:border-amber-300'
                : isAnswer
                  ? 'bg-green-50 dark:bg-green-900/30 border-green-400 text-green-700 dark:text-green-300'
                  : selected === opt
                    ? 'bg-red-50 dark:bg-red-900/30 border-red-400 text-red-700 dark:text-red-300'
                    : 'bg-gray-50 dark:bg-gray-700/50 border-gray-200 dark:border-gray-600 opacity-60';
              return (
                <button key={i} onClick={() => choose(opt)} className={`text-left px-4 py-3 rounded-xl border text-sm transition-colors ${cls}`}>
                  <span className="inline-block w-5 text-gray-400">{String.fromCharCode(65 + i)}.</span> {opt}
                </button>
              );
            })}
          </div>

          {confirmed && (
            <div className={`rounded-xl p-3 text-sm animate-fade-in ${pickedCorrect ? 'bg-green-50 dark:bg-green-900/30 text-green-700 dark:text-green-300' : 'bg-red-50 dark:bg-red-900/30 text-red-700 dark:text-red-300'}`}>
              {pickedCorrect ? '答对了！这个词你真的会了，+3 金币' : `答错了。正确答案：${q.answer}${word ? `（${word.meaning}）` : ''}，已进错题本`}
            </div>
          )}

          {!confirmed ? (
            <button onClick={confirm} disabled={selected === null} className="w-full py-3 bg-amber-500 text-white rounded-xl font-medium disabled:opacity-40">确认答案</button>
          ) : (
            <button onClick={next} className="w-full py-3 bg-amber-500 text-white rounded-xl font-medium">{index + 1 >= questions.length ? '完成 →' : '下一题 →'}</button>
          )}
        </div>
      ) : null}
    </div>
  );
}
