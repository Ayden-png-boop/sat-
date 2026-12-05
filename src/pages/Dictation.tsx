import { useEffect, useMemo, useRef, useState } from 'react';
import { Word, User, Page } from '../types';
import { satWords } from '../data';
import { addCoins } from '../utils';
import { Icon } from '../icons';

interface Props { user: User; updateUser: (u: User) => void; onNavigate: (page: Page) => void; }

const BATCH_SIZE = 20;

function speak(word: string) {
  if (!('speechSynthesis' in window)) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(word);
  u.lang = 'en-US';
  u.rate = 0.85;
  window.speechSynthesis.speak(u);
}

/** 洗牌后取前 n 个，保证一组内不重复 */
function pickRandom(pool: Word[], n: number): Word[] {
  const arr = [...pool];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr.slice(0, Math.min(n, arr.length));
}

/** 听写 + 拼写：从全部词库随机抽 20 个，答完把错的单独成组再练，直到全对 */
export default function Dictation({ user, updateUser, onNavigate }: Props) {
  const [mode, setMode] = useState<'listen' | 'spell'>('listen');
  // 每一轮的词表：第一轮全库随机 20 个；之后是上一轮错的词
  const [rounds, setRounds] = useState<Word[][]>(() => [pickRandom(satWords, BATCH_SIZE)]);
  const [round, setRound] = useState(0); // 当前轮下标
  const [index, setIndex] = useState(0); // 当前轮内的第几个
  const [input, setInput] = useState('');
  const [checked, setChecked] = useState(false);
  const [correct, setCorrect] = useState(false);
  const [score, setScore] = useState(0);
  const [roundWrong, setRoundWrong] = useState<Word[]>([]); // 本轮答错的词
  const [allPassed, setAllPassed] = useState(false); // 某轮全对 => 结束
  const inputRef = useRef<HTMLInputElement>(null);

  const batch = rounds[round] || [];
  const word = batch[index];
  const isRetryRound = round > 0;

  useEffect(() => {
    if (word && mode === 'listen') speak(word.word);
    inputRef.current?.focus();
  }, [word?.id, mode]);

  const check = () => {
    if (checked || !word) return;
    const ok = input.trim().toLowerCase() === word.word.toLowerCase();
    setCorrect(ok); setChecked(true);
    if (ok) {
      setScore(s => s + 1);
      addCoins(user, 2);
    } else {
      setRoundWrong(w => [...w, word]);
      if (!user.wrongWords.includes(word.id)) {
        updateUser({ ...user, wrongWords: [...user.wrongWords, word.id] });
      }
    }
  };

  const next = () => {
    setInput(''); setChecked(false);
    if (index + 1 < batch.length) {
      setIndex(i => i + 1);
      return;
    }
    // 本轮结束：若有错题，把错题作为新一轮再出；否则全部通过
    if (roundWrong.length === 0) {
      setAllPassed(true);
      return;
    }
    setRounds(rs => [...rs, [...roundWrong]]);
    setRound(r => r + 1);
    setIndex(0);
    setRoundWrong([]);
  };

  const restart = () => {
    setRounds([pickRandom(satWords, BATCH_SIZE)]);
    setRound(0); setIndex(0); setInput(''); setChecked(false);
    setScore(0); setRoundWrong([]); setAllPassed(false);
  };

  const switchMode = (m: 'listen' | 'spell') => {
    setMode(m); setChecked(false); setInput('');
  };

  const progressPct = batch.length ? Math.round((index / batch.length) * 100) : 0;

  return (
    <div className="space-y-4 animate-fade-in">
      <div className="bg-gradient-to-r from-violet-600 to-purple-600 text-white rounded-2xl p-5 flex items-start justify-between">
        <div>
          <h2 className="font-bold text-lg"><Icon name="pen" /> 听写与拼写</h2>
          <p className="text-xs text-violet-100 mt-1">全库随机 20 词 · 错的再来一遍，直到全对</p>
        </div>
        <button onClick={() => onNavigate('home')} className="text-xs bg-white/20 px-3 py-1.5 rounded-lg">返回</button>
      </div>

      <div className="flex gap-2">
        <button onClick={() => switchMode('listen')} className={`flex-1 py-2.5 rounded-xl text-sm font-medium ${mode === 'listen' ? 'bg-violet-500 text-white' : 'bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-300 border border-gray-200 dark:border-gray-600'}`}>听音写词</button>
        <button onClick={() => switchMode('spell')} className={`flex-1 py-2.5 rounded-xl text-sm font-medium ${mode === 'spell' ? 'bg-violet-500 text-white' : 'bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-300 border border-gray-200 dark:border-gray-600'}`}>看义拼写</button>
      </div>

      {allPassed ? (
        <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-lg p-8 text-center space-y-4">
          <div className="w-16 h-16 mx-auto rounded-full bg-green-100 dark:bg-green-900/40 text-green-500 flex items-center justify-center text-3xl"><Icon name="check" /></div>
          <h3 className="text-lg font-bold text-gray-800 dark:text-gray-100">全部过关！</h3>
          <p className="text-sm text-gray-500 dark:text-gray-400">本轮 {batch.length} 个词全部拼对，累计答对 {score} 次。错的都补回来了，真厉害。</p>
          <button onClick={restart} className="px-6 py-2.5 bg-violet-500 text-white rounded-xl text-sm font-medium">再抽 20 个新词</button>
        </div>
      ) : word ? (
        <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-lg p-6 text-center space-y-4">
          <div className="flex items-center justify-between text-xs text-gray-400">
            <span>累计答对 {score} 个</span>
            <span>{isRetryRound ? '错题重做' : '第 1 轮'} · 第 {index + 1}/{batch.length} 个</span>
          </div>
          <div className="w-full bg-gray-100 dark:bg-gray-700 rounded-full h-1.5 overflow-hidden">
            <div className="h-full bg-violet-500 transition-all" style={{ width: `${progressPct}%` }} />
          </div>
          {isRetryRound && (
            <div className="text-[11px] text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-900/20 rounded-lg py-1.5">
              这些是上一轮答错的词，再来一次；全对就结束
            </div>
          )}
          {mode === 'listen' ? (
            <button onClick={() => speak(word.word)} className="w-20 h-20 mx-auto rounded-full bg-violet-100 dark:bg-violet-900/40 text-violet-600 dark:text-violet-300 text-3xl flex items-center justify-center"><Icon name="volume" /></button>
          ) : (
            <p className="text-xl font-bold text-gray-800 dark:text-gray-100">{word.meaning}</p>
          )}
          <input ref={inputRef} value={input} onChange={e => setInput(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { if (checked) next(); else check(); } }}
            disabled={checked} autoComplete="off" autoCapitalize="off" spellCheck={false}
            placeholder="在这里写出英文单词"
            className="w-full border-2 border-gray-200 dark:border-gray-600 rounded-xl px-4 py-3 text-center text-lg bg-white dark:bg-gray-700 text-gray-800 dark:text-gray-100" />

          {checked && (
            <div className={`rounded-xl p-4 text-sm animate-fade-in ${correct ? 'bg-green-50 dark:bg-green-900/30 text-green-700 dark:text-green-300' : 'bg-red-50 dark:bg-red-900/30 text-red-700 dark:text-red-300'}`}>
              <p className="font-bold">{correct ? '拼写正确！' : `正确拼写：${word.word}`}</p>
              {!correct && <p className="text-xs mt-1">这个词会在本轮结束后再考你一次</p>}
            </div>
          )}

          <button onClick={checked ? next : check} className="w-full py-3 bg-violet-500 text-white rounded-xl font-medium">
            {checked ? (index + 1 >= batch.length ? (roundWrong.length > 0 ? '进入错题重做 →' : '完成 →') : '下一个 →') : '提交答案'}
          </button>
        </div>
      ) : null}
      <p className="text-center text-[11px] text-gray-400">按 Enter 快速提交 / 下一题 · 词库共 {satWords.length} 词，每次随机抽 {BATCH_SIZE} 个</p>
    </div>
  );
}
