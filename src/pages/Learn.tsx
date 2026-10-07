import { useState, useMemo, useEffect } from 'react';
import { User, Page } from '../types';
import { satWords, BANK_WORD_IDS } from '../data';
import { PAST_PAPERS_BY_WORD, PAST_PAPER_TYPE_LABELS } from '../pastPapers';
import { addCoins, getToday } from '../utils';

interface Props {
  user: User;
  updateUser: (u: User) => void;
  onNavigate: (page: Page) => void;
}

// Word bank names
const BANK_NAMES: Record<string, string> = {
  basic: '基础保底词',
  core: 'SAT高频核心词',
  polysemy: '熟词僻义专项',
  academic: '学科主题词汇',
  challenge: '冲刺难题词',
  past: '历年真题词汇',
};

// 将真题题干中的空格替换为答案，便于背单词时直接对照
function renderPastPaperPassage(passage: string, answer: string) {
  const parts = passage.split(/_{3,}/);
  if (parts.length === 1) return <>{passage}</>;
  return (
    <>
      {parts.map((part, i) => (
        <span key={i}>
          {part}
          {i < parts.length - 1 && <span className="font-semibold text-primary-500">{answer}</span>}
        </span>
      ))}
    </>
  );
}

export default function Learn({ user, updateUser }: Props) {
  const selectedBank = (user as any).selectedBank as string | undefined;

  // Daily reset for todayLearnedWords and todayStudyMinutes
  useEffect(() => {
    const today = getToday();
    if (user.lastStudyDate !== today) {
      updateUser({ ...user, todayLearnedWords: [], todayStudyMinutes: 0, lastStudyDate: today });
    }
  }, []);

  // Study timer: increment todayStudyMinutes every 60 seconds
  useEffect(() => {
    const timer = setInterval(() => {
      updateUser({ ...user, todayStudyMinutes: (user.todayStudyMinutes || 0) + 1 });
    }, 60000);
    return () => clearInterval(timer);
  }, [user.todayStudyMinutes]);

  const words = useMemo(() => {
    if (selectedBank && BANK_WORD_IDS[selectedBank]) {
      const ids = BANK_WORD_IDS[selectedBank];
      const wordMap = new Map(satWords.map(w => [w.id, w]));
      return ids.map(id => wordMap.get(id)).filter(Boolean) as typeof satWords;
    }
    return satWords;
  }, [selectedBank]);

  const bankName = selectedBank ? BANK_NAMES[selectedBank] : '全部单词';

  const [currentIndex, setCurrentIndex] = useState(0);
  const [showMeaning, setShowMeaning] = useState(false);
  const [mastered, setMastered] = useState<Set<number>>(new Set(user.learnedWords));

  const word = words[Math.min(currentIndex, words.length - 1)];

  const handleMark = (known: boolean) => {
    if (known) {
      const newMastered = new Set(mastered);
      newMastered.add(word.id);
      setMastered(newMastered);

      if (!user.learnedWords.includes(word.id)) {
        const todayLearned = user.todayLearnedWords || [];
        const newTodayLearned = todayLearned.includes(word.id) ? todayLearned : [...todayLearned, word.id];
        const updatedUser = { ...user, learnedWords: [...user.learnedWords, word.id], todayLearnedWords: newTodayLearned };
        // Update daily stats
        const today = getToday();
        const todayStat = updatedUser.dailyStats.find(s => s.date === today);
        if (todayStat) {
          todayStat.wordsLearned += 1;
        } else {
          updatedUser.dailyStats.push({ date: today, wordsLearned: 1, quizCorrect: 0, quizTotal: 0, coinsEarned: 0 });
        }
        // Earn coins for learning
        addCoins(updatedUser, 2);
        updateUser(updatedUser);
      }
    } else {
      // Mark as not known - add to wrong words
      const newMastered = new Set(mastered);
      newMastered.delete(word.id);
      setMastered(newMastered);
      // Add to wrong words if not already there
      if (!user.wrongWords.includes(word.id)) {
        const updatedUser = { ...user, wrongWords: [...user.wrongWords, word.id] };
        updateUser(updatedUser);
      }
    }
    setShowMeaning(false);
  };

  const goNext = () => {
    if (currentIndex < words.length - 1) {
      setCurrentIndex(currentIndex + 1);
      setShowMeaning(false);
    }
  };

  const goPrev = () => {
    if (currentIndex > 0) {
      setCurrentIndex(currentIndex - 1);
      setShowMeaning(false);
    }
  };

  const isMastered = mastered.has(word.id);

  // 该单词在近三十年真题中出现的题目
  const relatedPastPapers = useMemo(() => PAST_PAPERS_BY_WORD[word.id] || [], [word.id]);

  return (
    <div className="space-y-4 animate-fade-in">
      {/* Progress */}
      <div className="flex items-center justify-between">
        <span className="text-sm text-gray-500 dark:text-gray-400">
          {currentIndex + 1} / {words.length}
        </span>
        <span className="text-sm text-primary-500 font-medium">
          {bankName} · 已掌握: {mastered.size}
        </span>
      </div>
      <div className="w-full bg-gray-100 dark:bg-gray-700 rounded-full h-2">
        <div
          className="bg-primary-500 rounded-full h-2 transition-all"
          style={{ width: `${((currentIndex + 1) / words.length) * 100}%` }}
        />
      </div>

      {/* Word Card */}
      <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-lg p-6 md:p-8 text-center">
        <div className="flex items-center justify-center gap-2 mb-4">
          <div className={`inline-block px-3 py-1 rounded-full text-xs ${
            isMastered ? 'bg-green-100 text-green-600 dark:bg-green-900 dark:text-green-400' : 'bg-gray-100 text-gray-500 dark:bg-gray-700 dark:text-gray-400'
          }`}>
            {isMastered ? '已掌握' : '学习中'}
          </div>
          {relatedPastPapers.length > 0 && (
            <div className="inline-block px-3 py-1 rounded-full text-xs bg-amber-100 text-amber-700 dark:bg-amber-900 dark:text-amber-300 font-medium">
              📄 真题 {relatedPastPapers.length} 题
            </div>
          )}
        </div>

        <h2 className="text-3xl md:text-4xl font-bold text-gray-800 dark:text-gray-100 mb-2">
          {word.word}
        </h2>
        <p className="text-gray-400 text-sm mb-6">{word.phonetic}</p>

        {showMeaning ? (
          <div className="animate-fade-in space-y-4">
            <div className="bg-blue-50 dark:bg-blue-900/30 rounded-xl p-4">
              <p className="text-lg text-gray-700 dark:text-gray-200 font-medium">{word.meaning}</p>
            </div>
            <div className="bg-gray-50 dark:bg-gray-700/50 rounded-xl p-4 text-left">
              <p className="text-sm text-gray-600 dark:text-gray-300 italic">"{word.example}"</p>
              <p className="text-xs text-gray-400 mt-1">{word.exampleMeaning}</p>
            </div>

            {/* 真题联动：展示该词在近三十年真题中的考查题目 */}
            {relatedPastPapers.length > 0 && (
              <div className="text-left space-y-3">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium text-gray-600 dark:text-gray-300">📄 历年真题中的考查</span>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-600 dark:bg-indigo-900 dark:text-indigo-300 font-medium">
                    近三十年 {relatedPastPapers.length} 题
                  </span>
                </div>
                {relatedPastPapers.map(q => (
                  <div key={q.id} className="border border-gray-200 dark:border-gray-600 rounded-xl p-3 space-y-2 bg-white dark:bg-gray-800/60">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 dark:bg-amber-900 dark:text-amber-300 font-medium">{q.source}</span>
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-gray-100 text-gray-500 dark:bg-gray-700 dark:text-gray-400">{PAST_PAPER_TYPE_LABELS[q.type]}</span>
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-gray-100 text-gray-500 dark:bg-gray-700 dark:text-gray-400">{q.region}</span>
                    </div>
                    <p className="text-sm leading-relaxed text-gray-700 dark:text-gray-200">
                      {renderPastPaperPassage(q.passage, q.options[q.answerIndex])}
                    </p>
                    <p className="text-xs text-gray-400">{q.passageZh}</p>
                    <div className="flex flex-wrap gap-2">
                      {q.options.map((opt, i) => (
                        <span
                          key={i}
                          className={`text-xs px-2 py-1 rounded-lg border ${
                            i === q.answerIndex
                              ? 'border-green-400 bg-green-50 dark:bg-green-900/30 text-green-700 dark:text-green-400 font-medium'
                              : 'border-gray-200 dark:border-gray-600 text-gray-500 dark:text-gray-400'
                          }`}
                        >
                          {String.fromCharCode(65 + i)}. {opt}
                        </span>
                      ))}
                    </div>
                    <p className="text-xs text-gray-500 dark:text-gray-400"><span className="font-medium">解析：</span>{q.explanation}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <button
            onClick={() => setShowMeaning(true)}
            className="px-6 py-3 bg-primary-500 hover:bg-primary-600 text-white rounded-xl transition-colors"
          >
            点击查看释义
          </button>
        )}
      </div>

      {/* Action Buttons */}
      {showMeaning && (
        <div className="flex gap-3 animate-fade-in">
          <button
            onClick={() => { handleMark(false); goNext(); }}
            className="flex-1 py-3 bg-red-50 dark:bg-red-900/20 text-red-500 rounded-xl font-medium hover:bg-red-100 dark:hover:bg-red-900/40 transition-colors"
          >
            不认识
          </button>
          <button
            onClick={() => { handleMark(true); goNext(); }}
            className="flex-1 py-3 bg-green-50 dark:bg-green-900/20 text-green-500 rounded-xl font-medium hover:bg-green-100 dark:hover:bg-green-900/40 transition-colors"
          >
            我认识
          </button>
        </div>
      )}

      {/* Navigation */}
      <div className="flex gap-3">
        <button
          onClick={goPrev}
          disabled={currentIndex === 0}
          className="flex-1 py-3 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-600 text-gray-600 dark:text-gray-300 rounded-xl font-medium disabled:opacity-30 transition-colors"
        >
          ← 上一个
        </button>
        <button
          onClick={goNext}
          disabled={currentIndex === words.length - 1}
          className="flex-1 py-3 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-600 text-gray-600 dark:text-gray-300 rounded-xl font-medium disabled:opacity-30 transition-colors"
        >
          下一个 →
        </button>
      </div>

      {/* Quick Jump */}
      <div className="bg-white dark:bg-gray-800 rounded-xl p-4">
        <p className="text-sm text-gray-500 dark:text-gray-400 mb-2">快速跳转</p>
        <input
          type="range"
          min={0}
          max={words.length - 1}
          value={currentIndex}
          onChange={e => { setCurrentIndex(Number(e.target.value)); setShowMeaning(false); }}
          className="w-full accent-primary-500"
        />
      </div>
    </div>
  );
}
