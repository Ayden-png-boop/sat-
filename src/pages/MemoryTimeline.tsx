import { useMemo, useState } from 'react';
import { Page, User } from '../types';
import { satWords } from '../data';
import { addDays, daysBetween, todayStr } from '../srs';
import { Icon } from '../icons';

interface Props { user: User; onNavigate: (page: Page) => void; }

export default function MemoryTimeline({ user, onNavigate }: Props) {
  const [preview, setPreview] = useState<{ date: string; ids: number[] } | null>(null);
  const today = todayStr();
  const days = useMemo(() => Array.from({ length: 14 }, (_, i) => addDays(today, i)), [today]);

  const buckets = useMemo(() => {
    const map: Record<string, number[]> = {};
    days.forEach(d => { map[d] = []; });
    for (const [key, m] of Object.entries(user.wordMemory || {})) {
      const idx = Math.max(0, Math.min(13, daysBetween(today, m?.due || today)));
      map[days[idx]].push(Number(key));
    }
    return map;
  }, [days, today, user.wordMemory]);

  const risky = useMemo(() => {
    const tomorrow = addDays(today, 1);
    return Object.entries(user.wordMemory || {})
      .filter(([, m]) => m && m.due <= tomorrow)
      .sort((a, b) => (b[1]?.lapses || 0) - (a[1]?.lapses || 0) || (a[1]?.level || 0) - (b[1]?.level || 0))
      .slice(0, 3)
      .map(([id]) => Number(id));
  }, [today, user.wordMemory]);

  const dangerIds = useMemo(
    () => Object.entries(user.wordMemory || {}).filter(([, m]) => m && ((m.lapses || 0) >= 2 || m.due < today)).map(([id]) => Number(id)),
    [today, user.wordMemory],
  );
  const dangerous = new Set(dangerIds);
  const maxCount = Math.max(1, ...days.map(d => buckets[d]?.length || 0));

  const speak = (word: string) => {
    if (typeof window === 'undefined' || !window.speechSynthesis) return;
    const u = new SpeechSynthesisUtterance(word);
    u.lang = 'en-US';
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(u);
  };

  return (
    <div className="space-y-4 animate-fade-in">
      <div className="bg-gradient-to-r from-sky-500 to-indigo-500 text-white rounded-2xl p-5 flex items-start justify-between">
        <div>
          <h2 className="font-bold text-lg"><Icon name="clock" /> 我的记忆时间轴</h2>
          <p className="text-xs text-sky-100 mt-1">算法安排的复习，摊开给你看</p>
        </div>
        <button onClick={() => onNavigate('home')} className="text-xs bg-white/20 px-3 py-1.5 rounded-lg">返回</button>
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm p-4">
        <div className="flex items-center gap-2 mb-1">
          <span className="text-amber-500"><Icon name="alarm" /></span>
          <h3 className="text-sm font-medium text-gray-700 dark:text-gray-200">明天最容易忘的 {risky.length} 个词</h3>
        </div>
        <p className="text-[11px] text-gray-400 mb-3">按忘记次数和熟悉度挑出来，提前看一眼就好，不会打乱复习日。</p>
        <div className="flex flex-wrap gap-2">
          {risky.length === 0 && <span className="text-xs text-gray-400">暂时没有，说明最近记得不错。</span>}
          {risky.map(id => {
            const w = satWords.find(x => x.id === id);
            if (!w) return null;
            return (
              <button key={id} onClick={() => speak(w.word)} className="text-xs px-3 py-1.5 rounded-full bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300 flex items-center gap-1">
                <Icon name="volume" /> {w.word}
              </button>
            );
          })}
        </div>
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm p-4">
        <h3 className="text-sm font-medium text-gray-700 dark:text-gray-200 mb-3">未来 14 天复习安排</h3>
        <div className="grid grid-cols-7 gap-2">
          {days.map((d, i) => {
            const ids = buckets[d] || [];
            const count = ids.length;
            return (
              <button key={d} onClick={() => setPreview({ date: d, ids })}
                className={`rounded-xl p-2 text-center min-h-[72px] border transition-colors ${i === 0 ? 'border-indigo-400 bg-indigo-50 dark:bg-indigo-950/30' : 'border-gray-100 dark:border-gray-700 bg-gray-50 dark:bg-gray-700/40 hover:border-indigo-300'}`}>
                <p className="text-[10px] text-gray-400">{i === 0 ? '今天' : `${Number(d.slice(8))}日`}</p>
                <p className="text-lg font-bold text-indigo-600 dark:text-indigo-300 mt-1">{count}</p>
                <div className="mx-auto mt-1 h-1.5 rounded-full bg-indigo-200 dark:bg-indigo-800 overflow-hidden" style={{ width: `${Math.max(20, (count / maxCount) * 100)}%` }}>
                  <div className="h-full bg-indigo-500" style={{ width: '100%' }} />
                </div>
              </button>
            );
          })}
        </div>
        <p className="text-[11px] text-gray-400 mt-3">点某一天可以提前看一眼那天要复习的词；「提前看」不会改变下次复习日期。</p>
      </div>

      {dangerIds.length > 0 && (
        <div className="bg-rose-50 dark:bg-rose-950/20 rounded-2xl p-4">
          <p className="text-sm font-medium text-rose-700 dark:text-rose-300">危险词 {dangerIds.length} 个</p>
          <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-1">错过两次以上，或者已经逾期还没复习。它们会在 SmartReview 里优先出现。</p>
          <button onClick={() => onNavigate('smart-review')} className="mt-3 text-xs px-3 py-2 rounded-lg bg-rose-500 text-white">去优先复习</button>
        </div>
      )}

      {preview && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-end sm:items-center justify-center p-4" onClick={() => setPreview(null)}>
          <div className="bg-white dark:bg-gray-800 rounded-2xl w-full max-w-md p-5 space-y-3" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-gray-700 dark:text-gray-200">{preview.date} 要复习 {preview.ids.length} 个词</h3>
              <button onClick={() => setPreview(null)} className="text-gray-400"><Icon name="x" /></button>
            </div>
            <p className="text-[11px] text-gray-400">只看一眼，不改变复习安排，也不加金币。</p>
            <div className="max-h-64 overflow-y-auto space-y-1">
              {preview.ids.length === 0 && <p className="text-sm text-gray-400">这天没有安排。</p>}
              {preview.ids.map(id => {
                const w = satWords.find(x => x.id === id);
                if (!w) return null;
                const m = user.wordMemory?.[id];
                return (
                  <button key={id} onClick={() => speak(w.word)} className="w-full flex items-center justify-between text-left rounded-lg px-3 py-2 bg-gray-50 dark:bg-gray-700/50">
                    <span className="text-sm text-gray-700 dark:text-gray-200">{w.word} <span className="text-xs text-gray-400">{w.meaning}</span></span>
                    <span className={`text-[10px] ${dangerous.has(id) ? 'text-rose-500' : 'text-gray-400'}`}>{dangerous.has(id) ? '危险' : `熟悉度 ${m?.level ?? 0}/6`}</span>
                  </button>
                );
              })}
            </div>
            <button onClick={() => { setPreview(null); onNavigate('smart-review'); }} className="w-full py-3 rounded-xl bg-indigo-500 text-white text-sm font-medium">去聪明复习</button>
          </div>
        </div>
      )}
    </div>
  );
}
