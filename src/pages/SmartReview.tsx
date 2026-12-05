import { useMemo, useState } from 'react';
import { User, Page } from '../types';
import { satWords, BANK_WORD_IDS } from '../data';
import { WORD_EXTRAS } from '../wordExtras';
import { getDueWordIds, getNewWordIds, reviewMemory, todayStr } from '../srs';
import { addCoins } from '../utils';
import { synonymHint } from '../petSkills';
import PetBuddy from '../components/PetBuddy';
import { Icon } from '../icons';


interface Props {
  user: User;
  updateUser: (u: User) => void;
  onNavigate: (page: Page) => void;
}

type Mode = 'due' | 'new';

export default function SmartReview({ user, updateUser, onNavigate }: Props) {
  const [mode, setMode] = useState<Mode>('due');
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [done, setDone] = useState(0);
  const [buddyEvent, setBuddyEvent] = useState<'idle' | 'correct' | 'wrong' | 'celebrate'>('idle');

  const bankIds = useMemo(() => {
    const bank = (user as any).selectedBank as string | undefined;
    return bank && BANK_WORD_IDS[bank] ? BANK_WORD_IDS[bank] : satWords.map(w => w.id);
  }, [(user as any).selectedBank]);

  const dueIds = useMemo(() => getDueWordIds(user, bankIds), [user, bankIds]);
  const newIds = useMemo(() => getNewWordIds(user, bankIds, user.dailyGoal || 20), [user, bankIds]);
  const ids = mode === 'due' ? dueIds : newIds;
  const word = satWords.find(w => w.id === ids[Math.min(index, ids.length - 1)]);
  const memory = word ? user.wordMemory?.[word.id] : undefined;
  const extra = word ? WORD_EXTRAS[String(word.id)] : undefined;

  const rate = (rating: 'known' | 'fuzzy' | 'forgot') => {
    if (!word) return;
    const updated = reviewMemory(memory, rating);
    const wordMemory = { ...(user.wordMemory || {}), [word.id]: updated };
    const next: User = { ...user, wordMemory };
    if (rating === 'forgot' && !next.wrongWords.includes(word.id)) {
      next.wrongWords = [...next.wrongWords, word.id];
    }
    if (rating === 'known') {
      const idx = next.wrongWords.indexOf(word.id);
      if (idx >= 0 && updated.streak >= 3) next.wrongWords = next.wrongWords.filter(id => id !== word.id);
    }
    addCoins(next, rating === 'known' ? 2 : 1);
    updateUser(next);
    setBuddyEvent(rating === 'known' ? 'correct' : rating === 'forgot' ? 'wrong' : 'idle');
    setDone(d => d + 1);
    setRevealed(false);
    if (index + 1 >= ids.length) setIndex(0);
    else setIndex(index + 1);
  };

  return (
    <div className="space-y-4 animate-fade-in">
      {/* Header */}
      <div className="bg-gradient-to-r from-indigo-500 to-purple-500 text-white rounded-2xl p-5">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-bold text-lg"><Icon name="brain" /> 聪明复习</h2>
            <p className="text-xs text-indigo-100 mt-1">每个词按你的掌握程度，在快忘的时候再回来</p>
          </div>
          <button onClick={() => onNavigate('home')} className="text-xs bg-white/20 px-3 py-1.5 rounded-lg">返回首页</button>
        </div>
        <div className="flex gap-4 mt-4">
          <div><span className="text-2xl font-bold">{dueIds.length}</span><span className="text-xs ml-1">今日待复习</span></div>
          <div><span className="text-2xl font-bold">{newIds.length}</span><span className="text-xs ml-1">新词队列</span></div>
          <div><span className="text-2xl font-bold">{done}</span><span className="text-xs ml-1">本轮已完成</span></div>
        </div>
      </div>

      <PetBuddy user={user} event={buddyEvent} />

      {/* Mode tabs */}
      <div className="flex gap-2">
        <button onClick={() => { setMode('due'); setIndex(0); setRevealed(false); }}
          className={`flex-1 py-2.5 rounded-xl text-sm font-medium ${mode === 'due' ? 'bg-indigo-500 text-white' : 'bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-300 border border-gray-200 dark:border-gray-600'}`}>
          到期复习 {dueIds.length}
        </button>
        <button onClick={() => { setMode('new'); setIndex(0); setRevealed(false); }}
          className={`flex-1 py-2.5 rounded-xl text-sm font-medium ${mode === 'new' ? 'bg-indigo-500 text-white' : 'bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-300 border border-gray-200 dark:border-gray-600'}`}>
          新词入库 {newIds.length}
        </button>
      </div>

      {word ? (
        <>
          <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-lg p-6 text-center">
            <div className="flex justify-center gap-2 mb-4 flex-wrap">
              {memory && (
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700 dark:bg-indigo-900 dark:text-indigo-300">
                  熟悉度 {memory.level}/6 · 间隔 {memory.interval} 天 {memory.lapses > 0 ? `· 错过 ${memory.lapses} 次` : ''}
                </span>
              )}
              {memory && memory.lapses >= 2 && (
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-orange-100 text-orange-700 dark:bg-orange-900 dark:text-orange-300">换个记法</span>
              )}
            </div>
            <h2 className="text-3xl font-bold text-gray-800 dark:text-gray-100 mb-1">{word.word}</h2>
            <p className="text-gray-400 text-sm mb-5">{word.phonetic}</p>

            {revealed ? (
              <div className="animate-fade-in space-y-3 text-left">
                <div className="bg-blue-50 dark:bg-blue-900/30 rounded-xl p-4">
                  <p className="text-lg text-gray-700 dark:text-gray-200 font-medium">{word.meaning}</p>
                </div>
                <div className="bg-gray-50 dark:bg-gray-700/50 rounded-xl p-4">
                  <p className="text-sm text-gray-600 dark:text-gray-300 italic">"{word.example}"</p>
                  <p className="text-xs text-gray-400 mt-1">{word.exampleMeaning}</p>
                </div>
                {extra && (extra.en || extra.root.length > 0 || extra.collocation.length > 0) && (
                  <div className="border border-gray-200 dark:border-gray-600 rounded-xl p-3 space-y-1.5 text-xs">
                    {extra.en && <p><span className="font-medium text-gray-500">英文释义：</span><span className="text-gray-700 dark:text-gray-200">{extra.en}</span></p>}
                    {extra.root.length > 0 && <p><span className="font-medium text-gray-500">词根：</span>{extra.root.join('；')}</p>}
                    {extra.affix.length > 0 && <p><span className="font-medium text-gray-500">词缀：</span>{extra.affix.join('；')}</p>}
                    {extra.collocation.length > 0 && <p><span className="font-medium text-gray-500">搭配：</span>{extra.collocation.join('、')}</p>}
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                {(user.pet?.skills || []).length > 0 && (
                  <div className="space-y-1 text-left">
                    {user.pet?.skills?.includes('root-eye') && extra?.root.length ? (
                      <p className="text-[11px] text-indigo-600 dark:text-indigo-300"><Icon name="search" /> 词根之眼：{extra.root.join('；')}</p>
                    ) : null}
                    {user.pet?.skills?.includes('collocation-lens') && extra?.collocation.length ? (
                      <p className="text-[11px] text-indigo-600 dark:text-indigo-300"><Icon name="book" /> 搭配放大镜：{extra.collocation.join('、')}</p>
                    ) : null}
                    {user.pet?.skills?.includes('synonym-radar') && word && synonymHint(word.id) ? (
                      <p className="text-[11px] text-indigo-600 dark:text-indigo-300"><Icon name="sparkles" /> 近义雷达：容易混的是 {synonymHint(word.id)}</p>
                    ) : null}
                  </div>
                )}
                <button onClick={() => setRevealed(true)} className="px-6 py-3 bg-indigo-500 text-white rounded-xl">先自己想一想，再点开</button>
              </div>
            )}
          </div>

          {revealed && (
            <div className="grid grid-cols-3 gap-2 animate-fade-in">
              <button onClick={() => rate('forgot')} className="py-3 bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 rounded-xl text-sm font-medium"><Icon name="help" /> 忘记了</button>
              <button onClick={() => rate('fuzzy')} className="py-3 bg-amber-50 dark:bg-amber-900/20 text-amber-600 dark:text-amber-400 rounded-xl text-sm font-medium"><Icon name="help" /> 有点模糊</button>
              <button onClick={() => rate('known')} className="py-3 bg-green-50 dark:bg-green-900/20 text-green-600 dark:text-green-400 rounded-xl text-sm font-medium"><Icon name="smile" /> 认识了</button>
            </div>
          )}
          <p className="text-center text-[11px] text-gray-400">认识 → 隔更久再见 · 模糊 → 明天再见 · 忘记 → 明天再来，并记一次</p>
        </>
      ) : (
        <div className="bg-white dark:bg-gray-800 rounded-2xl p-10 text-center">
          <div className="text-4xl mb-3"><Icon name="party" /></div>
          <p className="font-bold text-gray-800 dark:text-gray-100">{mode === 'due' ? '今天的复习清空了' : '新词队列也空了'}</p>
          <p className="text-sm text-gray-500 mt-2">{mode === 'due' ? '没有到期的词，去背新词或做几道题吧' : '去「背单词」标记一些新词，它们会进到这里'}</p>
          <button onClick={() => onNavigate(mode === 'due' ? 'learn' : 'home')} className="mt-5 px-5 py-2.5 bg-indigo-500 text-white rounded-xl text-sm">
            {mode === 'due' ? '去背单词' : '回首页'}
          </button>
        </div>
      )}

      {/* 设置复习上限 */}
      <div className="bg-white dark:bg-gray-800 rounded-xl p-4 flex items-center justify-between">
        <div>
          <p className="text-sm font-medium text-gray-700 dark:text-gray-200">每天最多复习几个</p>
          <p className="text-[11px] text-gray-400">断了几天也不会堆成一座山</p>
        </div>
        <select value={user.reviewLimit || 15} onChange={e => updateUser({ ...user, reviewLimit: Number(e.target.value) })}
          className="border border-gray-200 dark:border-gray-600 rounded-lg px-3 py-1.5 text-sm bg-white dark:bg-gray-700 text-gray-700 dark:text-gray-200">
          {[5, 10, 15, 20, 30].map(n => <option key={n} value={n}>{n} 个</option>)}
        </select>
      </div>
    </div>
  );
}
