import { useMemo, useState } from 'react';
import { Page, User } from '../types';
import { satWords } from '../data';
import { getToday } from '../utils';
import { Icon } from '../icons';

interface Props { user: User; updateUser: (u: User) => void; onNavigate: (page: Page) => void; }

export default function WordHunt({ user, updateUser, onNavigate }: Props) {
  const [text, setText] = useState('');
  const [foundNow, setFoundNow] = useState<number[]>([]);
  const [message, setMessage] = useState('');

  const today = getToday();
  const record = (user.hunts || []).find(h => h.date === today);
  const found = record?.foundWordIds || [];

  const targets = useMemo(() => {
    const ids = [...(user.todayLearnedWords || []), ...user.learnedWords.slice(-10)];
    const unique = [...new Set(ids)].filter(id => (user.wordMemory?.[id]?.level ?? 0) < 4);
    const fromWrong = user.wrongWords.filter(id => !unique.includes(id));
    return [...unique, ...fromWrong].slice(0, 5).map(id => satWords.find(w => w.id === id)).filter(Boolean) as typeof satWords;
  }, [user.todayLearnedWords, user.learnedWords, user.wordMemory, user.wrongWords]);

  const hunt = () => {
    if (!text.trim() || targets.length === 0) return;
    const lower = text.toLowerCase();
    const hits = targets.filter(w => new RegExp(`\\b${w.word.toLowerCase()}\\b`).test(lower)).map(w => w.id);
    const fresh = hits.filter(id => !found.includes(id));
    setFoundNow(fresh);
    if (fresh.length === 0) {
      setMessage(hits.length ? '这些词今天已经收过啦。' : '这次没找到目标词，再换个书页试试。');
      return;
    }
    const allFound = [...found, ...fresh];
    const complete = targets.every(w => allFound.includes(w.id));
    const rewards: { coins: number; petUpdated: boolean } = { coins: 0, petUpdated: false };
    if (complete && !record?.rewarded) {
      rewards.coins = 10;
      if (user.pet && !user.pet.decorations.includes('flower')) {
        rewards.petUpdated = true;
      }
    }
    updateUser({
      ...user,
      coins: user.coins + rewards.coins,
      pet: rewards.petUpdated && user.pet ? { ...user.pet, decorations: [...user.pet.decorations, 'flower'] } : user.pet,
      hunts: [
        { date: today, foundWordIds: allFound, rewarded: complete || Boolean(record?.rewarded) },
        ...(user.hunts || []).filter(h => h.date !== today),
      ],
    });
    setMessage(complete && !record?.rewarded
      ? `集齐 5 枚碎片！金币 +10${rewards.petUpdated ? '，宠物得到一朵花' : ''}`
      : `找到 ${fresh.length} 枚碎片！`);
  };

  return (
    <div className="space-y-4 animate-fade-in">
      <div className="bg-gradient-to-r from-amber-500 to-orange-500 text-white rounded-2xl p-5 flex items-start justify-between">
        <div>
          <h2 className="font-bold text-lg"><Icon name="camera" /> 单词寻宝</h2>
          <p className="text-xs text-amber-100 mt-1">拍书页或屏幕，把文字贴进来，找找今天学的词</p>
        </div>
        <button onClick={() => onNavigate('home')} className="text-xs bg-white/20 px-3 py-1.5 rounded-lg">返回</button>
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm p-4 space-y-3">
        <p className="text-sm font-medium text-gray-700 dark:text-gray-200">今天的 5 个宝藏词</p>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          {targets.map(w => {
            const got = found.includes(w.id) || foundNow.includes(w.id);
            return (
              <div key={w.id} className={`rounded-xl p-3 text-center border ${got ? 'border-amber-400 bg-amber-50 dark:bg-amber-900/30' : 'border-gray-200 dark:border-gray-600 bg-gray-50 dark:bg-gray-700/40'}`}>
                <div className={`text-xl ${got ? 'text-amber-500' : 'text-gray-300 dark:text-gray-500'}`}><Icon name={got ? 'star' : 'circle'} /></div>
                <p className="text-xs font-medium text-gray-700 dark:text-gray-200 mt-1">{w.word}</p>
                <p className="text-[10px] text-gray-400 truncate">{got ? w.meaning : '未找到'}</p>
              </div>
            );
          })}
        </div>
        <p className="text-[11px] text-gray-400">已掌握的词不会成为宝藏。同一天同一个词只算一次。</p>
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm p-4 space-y-3">
        <label className="text-sm font-medium text-gray-700 dark:text-gray-200">把拍到的文字贴进来</label>
        <textarea value={text} onChange={e => setText(e.target.value)} rows={5}
          placeholder="例如：The abstract concept was difficult to explain..."
          className="w-full rounded-xl border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-700 px-3 py-2.5 text-sm text-gray-700 dark:text-gray-200 resize-none" />
        <button onClick={hunt} disabled={!text.trim() || targets.length === 0} className="w-full py-3 rounded-xl bg-amber-500 text-white text-sm font-medium disabled:opacity-50">开始寻宝</button>
        {message && <p className="text-xs text-amber-600 dark:text-amber-400 text-center">{message}</p>}
        <p className="text-[10px] text-gray-400 text-center">浏览器不直接读图片文字，请拍照后把识别出的文字贴进来；小程序端可直接用相机取词。</p>
      </div>

      {(user.hunts || []).length > 0 && (
        <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm p-4">
          <p className="text-sm font-medium text-gray-700 dark:text-gray-200 mb-2">最近的宝藏</p>
          <div className="space-y-2">
            {user.hunts!.slice(0, 5).map(h => (
              <div key={h.date} className="flex items-center justify-between text-xs text-gray-500 dark:text-gray-400">
                <span>{h.date}</span>
                <span>找到 {h.foundWordIds.length} 枚 {h.rewarded ? '· 已领奖' : ''}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
