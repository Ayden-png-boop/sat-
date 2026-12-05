import { useState, useMemo, useEffect } from 'react';
import { User, Page } from '../types';
import { satWords, BANK_WORD_IDS } from '../data';
import { PAST_PAPERS_BY_WORD, PAST_PAPER_TYPE_LABELS } from '../pastPapers';
import { getToday } from '../utils';
import { WORD_EXTRAS } from '../wordExtras';
import { reviewMemory } from '../srs';
import { splitIntoStages, stageName, stageDifficultyLabel, GROUP_SIZE } from '../wordGroups';
import { Icon } from '../icons';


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

export default function Learn({ user, updateUser, onNavigate }: Props) {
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

  const allWords = useMemo(() => {
    if (selectedBank && BANK_WORD_IDS[selectedBank]) {
      const ids = BANK_WORD_IDS[selectedBank];
      const wordMap = new Map(satWords.map(w => [w.id, w]));
      return ids.map(id => wordMap.get(id)).filter(Boolean) as typeof satWords;
    }
    return satWords;
  }, [selectedBank]);

  // 按阶段切分，每组约 55 词，组内打乱且首字母交错
  const stages = useMemo(() => splitIntoStages(allWords), [allWords]);
  const [stageIndex, setStageIndex] = useState(0);
  const [showAllStages, setShowAllStages] = useState(false);
  const words = stages[Math.min(stageIndex, stages.length - 1)] || [];

  const bankName = selectedBank ? BANK_NAMES[selectedBank] : '全部单词';

  const [currentIndex, setCurrentIndex] = useState(0);
  const [showMeaning, setShowMeaning] = useState(false);
  const [mastered, setMastered] = useState<Set<number>>(new Set(user.learnedWords));

  const word = words[Math.min(currentIndex, words.length - 1)];

  const handleMark = (rating: 'known' | 'fuzzy' | 'forgot') => {
    const updated: User = { ...user };
    // 更新该词的复习状态（SRS 仍记录，方便复习安排）
    updated.wordMemory = {
      ...(user.wordMemory || {}),
      [word.id]: reviewMemory(user.wordMemory?.[word.id], rating),
    };

    if (rating === 'known') {
      // 点"认识"不再直接掌握/给金币，先进入待验证队列，答题证明后才算掌握
      const queue = user.proofQueue || [];
      if (!queue.includes(word.id) && !user.learnedWords.includes(word.id)) {
        updated.proofQueue = [...queue, word.id];
      }
    } else if (rating === 'forgot') {
      if (!user.wrongWords.includes(word.id)) updated.wrongWords = [...user.wrongWords, word.id];
      const newMastered = new Set(mastered);
      newMastered.delete(word.id);
      setMastered(newMastered);
    }
    updateUser(updated);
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
  const extra = WORD_EXTRAS[String(word.id)];
  const mem = user.wordMemory?.[word.id];

  // 该单词在近三十年真题中出现的题目
  const relatedPastPapers = useMemo(() => PAST_PAPERS_BY_WORD[word.id] || [], [word.id]);

  return (
    <div className="space-y-4 animate-fade-in">
      {/* 待验证提醒 */}
      {(user.proofQueue?.length || 0) > 0 && (
        <button onClick={() => onNavigate('proof')} className="w-full bg-amber-50 dark:bg-amber-950/20 border border-amber-100 dark:border-amber-900/40 rounded-xl p-3 flex items-center gap-2 text-left">
          <Icon name="clipboard" className="text-amber-500" />
          <span className="flex-1 text-xs text-amber-700 dark:text-amber-300">
            有 <b>{user.proofQueue!.length}</b> 个词说"认识"了，去做验证题证明一下，答对才得金币
          </span>
          <span className="text-[11px] text-amber-600 dark:text-amber-400">去验证 →</span>
        </button>
      )}

      {/* 阶段选择 */}
      <div className="bg-white dark:bg-gray-800 rounded-xl p-3">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-medium text-gray-600 dark:text-gray-300">{bankName} · 共 {stages.length} 个阶段，每阶段约 {GROUP_SIZE} 词</span>
          <span className="text-[11px] text-gray-400">从易到难 · 组内已打乱</span>
        </div>
        {/* 阶段多时默认折叠：先给前 8 个 + 当前阶段，避免手机上长滑找阶段 */}
        {stages.length > 10 && (
          <div className="flex items-center gap-1.5 mb-2">
            <button onClick={() => { setStageIndex(i => Math.max(0, i - 1)); setCurrentIndex(0); setShowMeaning(false); }} disabled={stageIndex === 0}
              className="px-2.5 py-1 rounded-lg bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 text-xs disabled:opacity-40">
              ← 上一阶段
            </button>
            <button onClick={() => { setStageIndex(i => Math.min(stages.length - 1, i + 1)); setCurrentIndex(0); setShowMeaning(false); }} disabled={stageIndex === stages.length - 1}
              className="px-2.5 py-1 rounded-lg bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 text-xs disabled:opacity-40">
              下一阶段 →
            </button>
            <button onClick={() => setShowAllStages(!showAllStages)} className="ml-auto text-[11px] text-primary-500 font-medium">
              {showAllStages ? '收起 ▲' : `展开全部 ${stages.length} 个 ▼`}
            </button>
          </div>
        )}
        <div className={`${showAllStages ? 'grid grid-cols-3 sm:grid-cols-5 gap-2' : 'flex gap-2 overflow-x-auto'} pb-1`}>
          {(showAllStages ? stages.map((_, i) => i) : Array.from(new Set([...stages.slice(0, 8).map((_, i) => i), stageIndex])).sort((a, b) => a - b)).map(i => (
            <button key={i} onClick={() => { setStageIndex(i); setCurrentIndex(0); setShowMeaning(false); }}
              className={`shrink-0 px-3 py-1.5 rounded-lg text-xs transition-colors ${
                i === stageIndex ? 'bg-primary-500 text-white' : 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300'
              }`}>
              {stageName(i)} <span className={`opacity-70 ${i === stageIndex ? '' : 'text-primary-500'}`}>{stageDifficultyLabel(i, stages.length)}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Progress */}
      <div className="flex items-center justify-between">
        <span className="text-sm text-gray-500 dark:text-gray-400">
          {currentIndex + 1} / {words.length}
        </span>
        <span className="text-sm text-primary-500 font-medium">
          {stageName(stageIndex)}（{stageDifficultyLabel(stageIndex, stages.length)}） · 已掌握: {mastered.size}
        </span>
        <button onClick={() => onNavigate('voice-learn')} className="text-xs text-primary-500 font-medium">
          语音背词 →
        </button>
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
              <Icon name="file" /> 真题 {relatedPastPapers.length} 题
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

            {/* 词条深度：英文释义、词根词缀、搭配 */}
            {extra && (extra.en || extra.root.length > 0 || extra.affix.length > 0 || extra.collocation.length > 0) && (
              <div className="border border-gray-200 dark:border-gray-600 rounded-xl p-3 space-y-1.5 text-left text-xs">
                {extra.en && <p><span className="font-medium text-gray-500">英文释义：</span><span className="text-gray-700 dark:text-gray-200">{extra.en}</span></p>}
                {extra.root.length > 0 && <p><span className="font-medium text-gray-500">词根：</span>{extra.root.join('；')}</p>}
                {extra.affix.length > 0 && <p><span className="font-medium text-gray-500">词缀：</span>{extra.affix.join('；')}</p>}
                {extra.collocation.length > 0 && <p><span className="font-medium text-gray-500">搭配：</span>{extra.collocation.join('、')}</p>}
              </div>
            )}
            {mem && <p className="text-[11px] text-gray-400 text-left">复习：熟悉度 {mem.level}/6 · {mem.interval} 天后 · 错过 {mem.lapses} 次</p>}

            {/* 真题联动：展示该词在近三十年真题中的考查题目 */}
            {relatedPastPapers.length > 0 && (
              <div className="text-left space-y-3">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium text-gray-600 dark:text-gray-300"><Icon name="file" /> 历年真题中的考查</span>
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
        <div className="grid grid-cols-3 gap-2 animate-fade-in">
          <button onClick={() => { handleMark('forgot'); goNext(); }} className="py-3 bg-red-50 dark:bg-red-900/20 text-red-500 rounded-xl font-medium text-sm"><Icon name="help" /> 不认识</button>
          <button onClick={() => { handleMark('fuzzy'); goNext(); }} className="py-3 bg-amber-50 dark:bg-amber-900/20 text-amber-600 dark:text-amber-400 rounded-xl font-medium text-sm"><Icon name="help" /> 模糊</button>
          <button onClick={() => { handleMark('known'); goNext(); }} className="py-3 bg-green-50 dark:bg-green-900/20 text-green-500 rounded-xl font-medium text-sm"><Icon name="smile" /> 认识，待验证</button>
        </div>
      )}
      <p className="text-center text-[11px] text-gray-400">点"认识"只是先记下来；答对验证题后才真正掌握、拿到金币</p>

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
