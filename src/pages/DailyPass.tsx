import { useMemo, useState } from 'react';
import { Page, User } from '../types';
import { satWords } from '../data';
import { getToday } from '../utils';
import TeachBackCard from '../components/TeachBackCard';
import PetBuddy from '../components/PetBuddy';
import { Icon } from '../icons';

interface Props { user: User; updateUser: (u: User) => void; onNavigate: (page: Page) => void; }

const STEPS = ['看词', '听音选义', '拼写', '语境题', '讲给我听'];

export default function DailyPass({ user, updateUser, onNavigate }: Props) {
  const [wordIdx, setWordIdx] = useState(0);
  const [step, setStep] = useState(0);
  const [streak, setStreak] = useState(0);
  const [round, setRound] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [input, setInput] = useState('');
  const [feedback, setFeedback] = useState('');
  const [doneIds, setDoneIds] = useState<number[]>([]);
  const [completed, setCompleted] = useState(false);
  const [buddyEvent, setBuddyEvent] = useState<'idle' | 'correct' | 'wrong' | 'celebrate'>('idle');

  const words = useMemo(() => {
    const ids = [...new Set(user.todayLearnedWords || [])].slice(0, 5);
    return ids.map(id => satWords.find(w => w.id === id)).filter(Boolean) as typeof satWords;
  }, [user.todayLearnedWords]);

  const word = words[Math.min(wordIdx, words.length - 1)];
  const today = getToday();

  const options = useMemo(() => {
    if (!word) return [];
    const others = satWords.filter(w => w.id !== word.id).slice((round * 7) % 200, (round * 7) % 200 + 3);
    return [word, ...others].sort(() => Math.random() - 0.5);
  }, [word?.id, round]);

  const speak = (text: string) => {
    if (typeof window === 'undefined' || !window.speechSynthesis) return;
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'en-US';
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(u);
  };

  const resetStep = () => { setStreak(0); setSelected(null); setInput(''); setFeedback(''); setRound(r => r + 1); };

  const advanceWord = () => {
    if (!word) return;
    const nextDone = [...doneIds, word.id];
    setDoneIds(nextDone);
    setBuddyEvent('correct');
    if (wordIdx + 1 >= words.length) {
      setCompleted(true);
      updateUser({
        ...user,
        coins: user.coins + 10,
        dailyPass: [{ date: today, wordIds: nextDone, completed: true }, ...(user.dailyPass || []).filter(d => d.date !== today)],
      });
      setBuddyEvent('celebrate');
      return;
    }
    setWordIdx(i => i + 1);
    setStep(0);
    resetStep();
  };

  const advance = () => {
    if (step < 4) { setStep(s => s + 1); resetStep(); return; }
    advanceWord();
  };

  const checkChoice = (value: string) => {
    if (!word || selected) return;
    const correct = step === 1 ? word.meaning : word.word;
    setSelected(value);
    const ok = value === correct;
    const next = ok ? streak + 1 : 0;
    setStreak(next);
    setBuddyEvent(ok ? 'correct' : 'wrong');
    if (next >= 2) { setFeedback('连对 2 次，这一关过了！'); setTimeout(advance, 400); }
    else { setFeedback(ok ? '答对了，再来一次（连对 2 次过关）' : '不对，再看一眼，重新来'); setTimeout(resetStep, 400); }
  };

  const checkSpelling = () => {
    if (!word || !input.trim()) return;
    const ok = input.trim().toLowerCase() === word.word.toLowerCase();
    const next = ok ? streak + 1 : 0;
    setStreak(next);
    setInput('');
    setBuddyEvent(ok ? 'correct' : 'wrong');
    if (next >= 2) { setFeedback('拼写连对 2 次，过关！'); setTimeout(advance, 400); }
    else setFeedback(ok ? '拼对了，再写一次' : `再看看：${word.word}（${word.meaning}）`);
  };

  if (words.length < 3) {
    return (
      <div className="space-y-4 animate-fade-in">
        <div className="bg-gradient-to-r from-sky-500 to-indigo-500 text-white rounded-2xl p-5 flex items-start justify-between">
          <div><h2 className="font-bold text-lg"><Icon name="rocket" /> 每日通关包</h2><p className="text-xs text-sky-100 mt-1">今天学的词，五步走完就算真会</p></div>
          <button onClick={() => onNavigate('home')} className="text-xs bg-white/20 px-3 py-1.5 rounded-lg">返回</button>
        </div>
        <div className="bg-white dark:bg-gray-800 rounded-2xl p-8 text-center space-y-3">
          <p className="text-sm text-gray-500 dark:text-gray-400">今天至少要学 3 个新词，才能组成通关包。</p>
          <button onClick={() => onNavigate('learn')} className="px-6 py-3 rounded-xl bg-indigo-500 text-white text-sm font-medium">去背单词</button>
        </div>
      </div>
    );
  }

  if (completed) {
    return (
      <div className="space-y-4 animate-fade-in">
        <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-lg p-8 text-center space-y-3">
          <div className="text-5xl text-indigo-500"><Icon name="party" /></div>
          <h2 className="text-xl font-bold text-gray-700 dark:text-gray-200">今日通关！</h2>
          <p className="text-sm text-gray-500 dark:text-gray-400">{doneIds.length} 个词走完五步，金币 +10。</p>
          <PetBuddy user={user} event="celebrate" />
          <button onClick={() => onNavigate('home')} className="px-6 py-3 rounded-xl bg-indigo-500 text-white text-sm font-medium">回到首页</button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4 animate-fade-in">
      <div className="bg-gradient-to-r from-sky-500 to-indigo-500 text-white rounded-2xl p-5 flex items-start justify-between">
        <div>
          <h2 className="font-bold text-lg"><Icon name="rocket" /> 每日通关包</h2>
          <p className="text-xs text-sky-100 mt-1">{wordIdx + 1} / {words.length} 个词 · 连对 2 次才过一关</p>
        </div>
        <button onClick={() => onNavigate('home')} className="text-xs bg-white/20 px-3 py-1.5 rounded-lg">返回</button>
      </div>

      <div className="flex gap-1.5">
        {STEPS.map((s, i) => (
          <div key={s} className={`flex-1 text-center rounded-lg py-1.5 text-[10px] ${i === step ? 'bg-indigo-500 text-white' : i < step ? 'bg-indigo-100 text-indigo-600 dark:bg-indigo-900/40 dark:text-indigo-300' : 'bg-gray-100 dark:bg-gray-700 text-gray-400'}`}>{s}</div>
        ))}
      </div>

      <PetBuddy user={user} event={buddyEvent} />

      <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-lg p-6 text-center space-y-4">
        <p className="text-xs text-gray-400">第 {step + 1} / 5 关 · 连对 {streak} / 2</p>
        {step === 0 && (
          <>
            <h2 className="text-3xl font-bold text-gray-800 dark:text-gray-100">{word.word}</h2>
            <p className="text-sm text-gray-400">{word.phonetic}</p>
            <p className="text-lg text-gray-700 dark:text-gray-200">{word.meaning}</p>
            <button onClick={() => speak(word.word)} className="mx-auto flex items-center gap-1 text-xs text-indigo-500"><Icon name="volume" /> 听发音</button>
            <button onClick={advance} className="w-full py-3 rounded-xl bg-indigo-500 text-white text-sm font-medium">记住了，下一关</button>
          </>
        )}

        {(step === 1 || step === 3) && (
          <>
            {step === 1 ? (
              <>
                <button onClick={() => speak(word.word)} className="mx-auto w-16 h-16 rounded-full bg-indigo-500 text-white flex items-center justify-center text-xl"><Icon name="volume" /></button>
                <p className="text-xs text-gray-400">听发音，选中文意思</p>
              </>
            ) : (
              <>
                <p className="text-sm text-gray-600 dark:text-gray-300 leading-7">{word.example.replace(new RegExp(word.word, 'gi'), '______')}</p>
                <p className="text-xs text-gray-400">选出填入空格的单词</p>
              </>
            )}
            <div className="grid grid-cols-2 gap-2">
              {options.map((o, i) => {
                const value = step === 1 ? o.meaning : o.word;
                const correct = step === 1 ? word.meaning : word.word;
                const style = selected
                  ? (value === correct ? 'border-green-400 bg-green-50 dark:bg-green-900/30 text-green-700' : value === selected ? 'border-rose-400 bg-rose-50 dark:bg-rose-900/30 text-rose-700' : 'border-gray-200 opacity-50')
                  : 'border-gray-200 dark:border-gray-600 text-gray-600 dark:text-gray-300';
                return (
                  <button key={`${o.id}-${i}`} onClick={() => checkChoice(value)} className={`py-3 rounded-xl border text-xs ${style}`}>{value}</button>
                );
              })}
            </div>
            {feedback && <p className="text-xs text-amber-600 dark:text-amber-400">{feedback}</p>}
          </>
        )}

        {step === 2 && (
          <>
            <h2 className="text-2xl font-bold text-gray-800 dark:text-gray-100">{word.meaning}</h2>
            <p className="text-xs text-gray-400">{word.phonetic}</p>
            <input value={input} onChange={e => setInput(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') checkSpelling(); }}
              placeholder="把英文单词打出来，连对 2 次"
              className="w-full rounded-xl border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-700 px-4 py-3 text-center text-gray-800 dark:text-gray-100 outline-none focus:border-indigo-400" />
            <button onClick={checkSpelling} className="w-full py-3 rounded-xl bg-indigo-500 text-white text-sm font-medium">提交拼写</button>
            {feedback && <p className="text-xs text-amber-600 dark:text-amber-400">{feedback}</p>}
          </>
        )}

        {step === 4 && (
          <TeachBackCard user={user} updateUser={updateUser} recordKey={`pass-${word.id}`}
            context={{ word: word.word, correct: word.meaning, explanation: word.exampleMeaning, passage: word.example }}
            onResult={result => { if (result !== 'off') { setFeedback('讲得过去，这一关过了！'); setTimeout(advance, 500); } }}
          />
        )}
        {step === 4 && feedback && <p className="text-xs text-green-600">{feedback}</p>}
      </div>

      <div className="flex flex-wrap gap-2">
        {words.map((w, i) => (
          <span key={w.id} className={`text-[10px] px-2 py-1 rounded-full ${i < wordIdx ? 'bg-green-100 text-green-600 dark:bg-green-900/30 dark:text-green-300' : i === wordIdx ? 'bg-indigo-100 text-indigo-600 dark:bg-indigo-900/40 dark:text-indigo-300' : 'bg-gray-100 text-gray-400 dark:bg-gray-700'}`}>
            {w.word}
          </span>
        ))}
      </div>
    </div>
  );
}
