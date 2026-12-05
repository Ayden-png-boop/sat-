import { useMemo, useState } from 'react';
import { User, Page, ErrorTag } from '../types';
import { satWords } from '../data';
import { blankMemory } from '../srs';
import { ERROR_TAGS, ERROR_TAG_LABELS, PRACTICE_PAGE, allErrorTags, setErrorTag, topErrorTag } from '../errorTags';
import TeachBackCard from '../components/TeachBackCard';
import { Icon } from '../icons';

interface Props {
  user: User;
  updateUser: (u: User) => void;
  onNavigate: (page: Page) => void;
}

type ChallengeType = 'choice' | 'listen' | 'spelling';

export default function WrongBook({ user, updateUser, onNavigate }: Props) {
  const [reviewMode, setReviewMode] = useState(false);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [showMeaning, setShowMeaning] = useState(false);
  const [challengeId, setChallengeId] = useState<number | null>(null);
  const [challengeStep, setChallengeStep] = useState(0);
  const [challengeStreak, setChallengeStreak] = useState(0);
  const [challengeChoice, setChallengeChoice] = useState<string | null>(null);
  const [challengeInput, setChallengeInput] = useState('');
  const [challengeFeedback, setChallengeFeedback] = useState('');
  const [celebrate, setCelebrate] = useState('');

  const wrongWords = satWords.filter(w => user.wrongWords.includes(w.id));
  const tags = useMemo(() => allErrorTags(user), [user]);
  const topTag = useMemo(() => topErrorTag(user), [user]);
  const challengeWord = challengeId !== null ? satWords.find(w => w.id === challengeId) : undefined;

  const challengeTypes: ChallengeType[] = useMemo(() => {
    const all: ChallengeType[] = ['choice', 'listen', 'spelling'];
    const id = challengeId ?? 0;
    return [all[id % 3], all[(id + 1) % 3]];
  }, [challengeId]);

  const speak = (text: string) => {
    if (typeof window === 'undefined' || !window.speechSynthesis) return;
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'en-US';
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(u);
  };

  const optionsFor = (wordId: number) => {
    const word = satWords.find(w => w.id === wordId)!;
    const others = satWords.filter(w => w.id !== wordId).sort((a, b) => (a.id + wordId) % 7 - (b.id + wordId) % 7).slice(0, 3);
    return [word, ...others].sort(() => Math.random() - 0.5);
  };

  const startChallenge = (wordId: number) => {
    setChallengeId(wordId);
    setChallengeStep(0);
    setChallengeStreak(user.wordMemory?.[wordId]?.masteryStreak || 0);
    setChallengeChoice(null);
    setChallengeInput('');
    setChallengeFeedback('');
  };

  const closeChallenge = () => {
    setChallengeId(null);
    setChallengeChoice(null);
    setChallengeInput('');
    setChallengeFeedback('');
  };

  const writeMastery = (wordId: number, streak: number, graduate: boolean) => {
    const mem = user.wordMemory?.[wordId] || blankMemory();
    const memory = { ...user.wordMemory, [wordId]: { ...mem, masteryStreak: streak } };
    if (graduate) {
      updateUser({
        ...user,
        wrongWords: user.wrongWords.filter(id => id !== wordId),
        wordMemory: memory,
        coins: user.coins + 3,
      });
      setCelebrate('出师啦！宠物为你庆祝，金币 +3');
      setTimeout(() => setCelebrate(''), 2600);
      closeChallenge();
    } else {
      updateUser({ ...user, wordMemory: memory });
    }
  };

  const answerChallenge = (ok: boolean) => {
    if (!challengeWord) return;
    if (!ok) {
      setChallengeFeedback('这次没过，连对次数归零。明天再来一次就好。');
      setChallengeStreak(0);
      writeMastery(challengeWord.id, 0, false);
      return;
    }
    const next = challengeStreak + 1;
    setChallengeChoice(null);
    setChallengeInput('');
    if (next >= 2) {
      writeMastery(challengeWord.id, 0, true);
      return;
    }
    setChallengeStreak(next);
    writeMastery(challengeWord.id, next, false);
    setChallengeStep(1);
    setChallengeFeedback('第一种题型过了！再换一种题型答对就出师。');
  };

  const tagSelect = (wordId: number) => (
    <select
      value={tags[`w${wordId}`] || 'meaning'}
      onChange={e => updateUser(setErrorTag(user, `w${wordId}`, e.target.value as ErrorTag))}
      className="text-[10px] rounded-lg border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-600 dark:text-gray-300 px-2 py-1"
    >
      {ERROR_TAGS.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}
    </select>
  );

  if (challengeWord) {
    const type = challengeTypes[Math.min(challengeStep, 1)];
    const opts = optionsFor(challengeWord.id);
    return (
      <div className="space-y-4 animate-fade-in">
        <div className="flex items-center justify-between">
          <span className="text-sm text-gray-500 dark:text-gray-400">出师挑战 · {challengeWord.word}</span>
          <button onClick={closeChallenge} className="text-sm text-primary-500">退出</button>
        </div>
        <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-lg p-6 text-center space-y-4">
          <p className="text-xs text-gray-400">连对 {challengeStreak} / 2 · {type === 'choice' ? '看义选词' : type === 'listen' ? '听音选义' : '拼写'}</p>
          {type === 'choice' && (
            <>
              <p className="text-lg text-gray-700 dark:text-gray-200">{challengeWord.meaning}</p>
              <div className="grid grid-cols-2 gap-2">
                {opts.map(w => (
                  <button key={w.id} onClick={() => { setChallengeChoice(w.word); answerChallenge(w.word === challengeWord.word); }}
                    className={`py-3 rounded-xl border text-sm ${challengeChoice === w.word ? (w.word === challengeWord.word ? 'border-green-400 bg-green-50 dark:bg-green-900/30' : 'border-red-400 bg-red-50 dark:bg-red-900/30') : 'border-gray-200 dark:border-gray-600 text-gray-700 dark:text-gray-200'}`}>
                    {w.word}
                  </button>
                ))}
              </div>
            </>
          )}
          {type === 'listen' && (
            <>
              <button onClick={() => speak(challengeWord.word)} className="mx-auto w-16 h-16 rounded-full bg-indigo-500 text-white flex items-center justify-center text-xl"><Icon name="volume" /></button>
              <p className="text-xs text-gray-400">点一下听发音，再选意思</p>
              <div className="grid grid-cols-2 gap-2">
                {opts.map(w => (
                  <button key={w.id} onClick={() => { setChallengeChoice(w.meaning); answerChallenge(w.meaning === challengeWord.meaning); }}
                    className={`py-3 rounded-xl border text-xs ${challengeChoice === w.meaning ? (w.meaning === challengeWord.meaning ? 'border-green-400 bg-green-50 dark:bg-green-900/30' : 'border-red-400 bg-red-50 dark:bg-red-900/30') : 'border-gray-200 dark:border-gray-600 text-gray-700 dark:text-gray-200'}`}>
                    {w.meaning}
                  </button>
                ))}
              </div>
            </>
          )}
          {type === 'spelling' && (
            <>
              <h2 className="text-2xl font-bold text-gray-800 dark:text-gray-100">{challengeWord.meaning}</h2>
              <p className="text-xs text-gray-400">{challengeWord.phonetic}</p>
              <input value={challengeInput} onChange={e => setChallengeInput(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') answerChallenge(challengeInput.trim().toLowerCase() === challengeWord.word.toLowerCase()); }}
                placeholder="把英文单词打出来" className="w-full rounded-xl border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-700 px-4 py-3 text-center text-gray-800 dark:text-gray-100 outline-none focus:border-indigo-400" />
              <button onClick={() => answerChallenge(challengeInput.trim().toLowerCase() === challengeWord.word.toLowerCase())} className="w-full py-3 rounded-xl bg-indigo-500 text-white text-sm font-medium">提交</button>
            </>
          )}
          {challengeFeedback && <p className="text-xs text-amber-600 dark:text-amber-400">{challengeFeedback}</p>}
        </div>
      </div>
    );
  }

  if (reviewMode && currentIdx < wrongWords.length) {
    const word = wrongWords[currentIdx];
    return (
      <div className="space-y-4 animate-fade-in">
        <div className="flex justify-between items-center">
          <span className="text-sm text-gray-500 dark:text-gray-400">{currentIdx + 1} / {wrongWords.length}</span>
          <button onClick={() => { setReviewMode(false); setShowMeaning(false); setCurrentIdx(0); }} className="text-sm text-primary-500">返回列表</button>
        </div>
        <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-lg p-6 text-center">
          <h2 className="text-3xl font-bold text-gray-800 dark:text-gray-100 mb-2">{word.word}</h2>
          <p className="text-gray-400 text-sm mb-4">{word.phonetic}</p>
          {showMeaning ? (
            <div className="animate-fade-in space-y-3">
              <div className="bg-blue-50 dark:bg-blue-900/30 rounded-xl p-4"><p className="text-lg text-gray-700 dark:text-gray-200">{word.meaning}</p></div>
              <div className="bg-gray-50 dark:bg-gray-700/50 rounded-xl p-3 text-left">
                <p className="text-sm text-gray-600 dark:text-gray-300 italic">"{word.example}"</p>
                <p className="text-xs text-gray-400 mt-1">{word.exampleMeaning}</p>
              </div>
              <TeachBackCard user={user} updateUser={updateUser} recordKey={`w${word.id}`} compact
                context={{ word: word.word, correct: word.meaning, explanation: word.exampleMeaning, passage: word.example }} />
            </div>
          ) : (
            <button onClick={() => setShowMeaning(true)} className="px-6 py-3 bg-primary-500 text-white rounded-xl">查看释义</button>
          )}
        </div>
        {showMeaning && (
          <div className="flex gap-3">
            <button onClick={() => startChallenge(word.id)} className="flex-1 py-3 bg-green-50 dark:bg-green-900/20 text-green-600 dark:text-green-400 rounded-xl font-medium">出师挑战</button>
            <button onClick={() => { if (currentIdx < wrongWords.length - 1) setCurrentIdx(c => c + 1); setShowMeaning(false); }} className="flex-1 py-3 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-600 text-gray-600 dark:text-gray-300 rounded-xl font-medium">下一个</button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4 animate-fade-in">
      {celebrate && <div className="fixed top-20 left-1/2 -translate-x-1/2 z-50 bg-indigo-600 text-white px-5 py-2 rounded-full text-sm shadow-lg animate-fade-in">{celebrate}</div>}
      <div className="flex justify-between items-center">
        <h2 className="text-lg font-bold text-gray-700 dark:text-gray-200">错题本 ({wrongWords.length})</h2>
        <div className="flex gap-2">
          <button onClick={() => onNavigate('listen-review')} className="px-4 py-2 bg-amber-500 text-white rounded-xl text-sm font-medium"><Icon name="volume" /> 听单词</button>
          <button onClick={() => setReviewMode(true)} className="px-4 py-2 bg-primary-500 text-white rounded-xl text-sm font-medium">开始复习</button>
        </div>
      </div>

      {topTag && wrongWords.length > 0 && (
        <div className="bg-indigo-50 dark:bg-indigo-950/30 rounded-2xl p-4 flex flex-wrap items-center gap-3">
          <div className="flex-1 min-w-[180px]">
            <p className="text-sm font-medium text-indigo-700 dark:text-indigo-300">你最近最容易栽在：{ERROR_TAG_LABELS[topTag]}</p>
            <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-0.5">给每个错词打个标签，再只练这一类。</p>
          </div>
          <button onClick={() => onNavigate(PRACTICE_PAGE[topTag])} className="text-xs px-3 py-2 rounded-lg bg-indigo-500 text-white">只练这一类</button>
        </div>
      )}

      <div className="space-y-2">
        {wrongWords.map(word => (
          <div key={word.id} className="bg-white dark:bg-gray-800 rounded-xl p-4 shadow-sm space-y-3">
            <div className="flex justify-between items-start gap-2">
              <div className="min-w-0">
                <h3 className="font-semibold text-gray-700 dark:text-gray-200">{word.word}</h3>
                <p className="text-sm text-gray-500 dark:text-gray-400 truncate">{word.meaning}</p>
              </div>
              <button onClick={() => startChallenge(word.id)} className="shrink-0 text-xs text-green-600 dark:text-green-400 px-3 py-1 border border-green-200 dark:border-green-800 rounded-lg">出师挑战</button>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[10px] text-gray-400">错因：</span>
              {tagSelect(word.id)}
              {(user.wordMemory?.[word.id]?.masteryStreak || 0) > 0 && (
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300">连对 {user.wordMemory?.[word.id]?.masteryStreak}</span>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
