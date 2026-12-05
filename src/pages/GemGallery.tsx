import { useMemo, useState } from 'react';
import { Page, User } from '../types';
import { satWords } from '../data';
import { WORD_EXTRAS } from '../wordExtras';
import { Icon } from '../icons';

interface Props { user: User; onNavigate: (page: Page) => void; }

const GEM_COLORS = ['#D1D5DB', '#B45309', '#9CA3AF', '#EAB308', '#22C55E', '#3B82F6', '#A855F7'];
const GEM_NAMES = ['未收', '铜', '银', '金', '绿宝石', '蓝宝石', '紫宝石'];
const LEVELS = [6, 5, 4, 3, 2, 1, 0];

export default function GemGallery({ user, onNavigate }: Props) {
  const [filter, setFilter] = useState<number | null>(null);
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(160);
  const [selected, setSelected] = useState<number | null>(null);

  const levelOf = (id: number) => user.wordMemory?.[id]?.level ?? 0;

  const counts = useMemo(() => {
    const c = [0, 0, 0, 0, 0, 0, 0];
    for (const w of satWords) c[levelOf(w.id)] += 1;
    return c;
  }, [user.wordMemory]);

  const list = useMemo(() => satWords.filter(w => {
    if (filter !== null && levelOf(w.id) !== filter) return false;
    if (query && !w.word.toLowerCase().includes(query.toLowerCase()) && !w.meaning.includes(query)) return false;
    return true;
  }), [filter, query, user.wordMemory]);

  const detail = selected !== null ? satWords.find(w => w.id === selected) : undefined;
  const detailExtra = detail ? WORD_EXTRAS[String(detail.id)] : undefined;

  return (
    <div className="space-y-4 animate-fade-in">
      <div className="bg-gradient-to-r from-indigo-500 to-violet-600 text-white rounded-2xl p-5 flex items-start justify-between">
        <div>
          <h2 className="font-bold text-lg"><Icon name="star" /> 记忆宝石图鉴</h2>
          <p className="text-xs text-indigo-100 mt-1">每复习好一次，词就亮一点。已出师的词会发光。</p>
        </div>
        <button onClick={() => onNavigate('report')} className="text-xs bg-white/20 px-3 py-1.5 rounded-lg">返回报告</button>
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm p-4 space-y-3">
        <div className="flex flex-wrap gap-2">
          <button onClick={() => { setFilter(null); setLimit(160); }}
            className={`text-xs px-3 py-1.5 rounded-full ${filter === null ? 'bg-indigo-500 text-white' : 'bg-gray-100 dark:bg-gray-700 text-gray-500'}`}>全部 {satWords.length}</button>
          {LEVELS.map(l => (
            <button key={l} onClick={() => { setFilter(l); setLimit(160); }}
              className={`text-xs px-3 py-1.5 rounded-full flex items-center gap-1 ${filter === l ? 'bg-indigo-500 text-white' : 'bg-gray-100 dark:bg-gray-700 text-gray-500'}`}>
              <span className="w-2 h-2 rounded-full" style={{ background: GEM_COLORS[l] }} />
              {GEM_NAMES[l]} {counts[l]}
            </button>
          ))}
        </div>
        <input value={query} onChange={e => { setQuery(e.target.value); setLimit(160); }} placeholder="搜一个单词或意思"
          className="w-full rounded-xl border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-700 px-3 py-2.5 text-sm text-gray-700 dark:text-gray-200" />
      </div>

      <div className="grid grid-cols-6 sm:grid-cols-10 md:grid-cols-14 gap-2">
        {list.slice(0, limit).map(w => {
          const level = levelOf(w.id);
          const graduated = (user.wordMemory?.[w.id]?.masteryStreak ?? 0) === 0 && level >= 4 && !user.wrongWords.includes(w.id);
          return (
            <button key={w.id} onClick={() => setSelected(w.id)} title={`${w.word} · ${GEM_NAMES[level]}`}
              className="aspect-square rounded-xl flex items-center justify-center border border-gray-100 dark:border-gray-700 bg-white dark:bg-gray-800 hover:scale-105 transition-transform"
              style={{ boxShadow: graduated ? `0 0 12px ${GEM_COLORS[level]}66` : undefined }}>
              <span className="w-4 h-4 rotate-45 rounded-sm" style={{ background: GEM_COLORS[level] }} />
            </button>
          );
        })}
      </div>
      {list.length > limit && (
        <button onClick={() => setLimit(l => l + 240)} className="w-full py-3 rounded-xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-600 text-sm text-gray-600 dark:text-gray-300">
          再显示 240 个（共 {list.length}）
        </button>
      )}

      {detail && (
        <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-lg p-5 space-y-2 animate-fade-in">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-bold text-gray-700 dark:text-gray-200">{detail.word}</h3>
            <button onClick={() => setSelected(null)} className="text-gray-400"><Icon name="x" /></button>
          </div>
          <p className="text-sm text-gray-500 dark:text-gray-400">{detail.phonetic} · {detail.meaning}</p>
          <p className="text-xs text-gray-600 dark:text-gray-300 italic">{detail.example}</p>
          <div className="flex flex-wrap gap-2 text-[11px]">
            <span className="px-2 py-1 rounded-full bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-300">宝石：{GEM_NAMES[levelOf(detail.id)]}</span>
            {user.wordMemory?.[detail.id] && <span className="px-2 py-1 rounded-full bg-gray-100 dark:bg-gray-700 text-gray-500">下次复习 {user.wordMemory[detail.id].due}</span>}
            {detailExtra?.root.length ? <span className="px-2 py-1 rounded-full bg-gray-100 dark:bg-gray-700 text-gray-500">词根 {detailExtra.root.join('；')}</span> : null}
            {detailExtra?.collocation.length ? <span className="px-2 py-1 rounded-full bg-gray-100 dark:bg-gray-700 text-gray-500">搭配 {detailExtra.collocation.join('、')}</span> : null}
          </div>
        </div>
      )}
    </div>
  );
}
