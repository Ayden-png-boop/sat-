import { useState } from 'react';
import { Page, User } from '../types';
import { Icon } from '../icons';
import TypingGame from './TypingGame';
import WordMatch from './WordMatch';
import WordDefense from './WordDefense';

interface Props {
  user: User;
  updateUser: (u: User) => void;
  onNavigate: (page: Page) => void;
}

type GameKey = 'typing' | 'match' | 'defense';

export default function GameHub({ user, updateUser, onNavigate }: Props) {
  const [active, setActive] = useState<GameKey | null>(null);
  const backToHub = () => setActive(null);

  if (active === 'typing') {
    return <TypingGame user={user} updateUser={updateUser} onNavigate={onNavigate} onExit={backToHub} />;
  }
  if (active === 'match') {
    return <WordMatch user={user} updateUser={updateUser} onNavigate={onNavigate} onExit={backToHub} />;
  }
  if (active === 'defense') {
    return <WordDefense user={user} updateUser={updateUser} onNavigate={onNavigate} onExit={backToHub} />;
  }

  const games: {
    key: GameKey;
    icon: string;
    title: string;
    desc: string;
    meta: string;
    gradient: string;
    badge: string;
    tag: string;
  }[] = [
    {
      key: 'typing', icon: 'keyboard', title: '键盘打字游戏', tag: '经典',
      desc: '看词拼写，拼对加分又加时，一关一关往上冲。',
      meta: '拼对 +100 分 +3 秒 · 达到目标分过关',
      gradient: 'from-amber-400 to-orange-500',
      badge: 'bg-amber-100 dark:bg-amber-900/40 text-amber-600 dark:text-amber-300',
    },
    {
      key: 'match', icon: 'sparkles', title: '单词消消乐', tag: '配对',
      desc: '翻牌找英中配对，连对越多分越高，配错会扣时间。',
      meta: `最高连击 ${user.matchProgress?.bestCombo || 0} · 已通 ${user.matchProgress?.clearedStages?.length || 0} 个阶段`,
      gradient: 'from-violet-500 to-fuchsia-600',
      badge: 'bg-violet-100 dark:bg-violet-900/40 text-violet-600 dark:text-violet-300',
    },
    {
      key: 'defense', icon: 'heart', title: '单词守卫战', tag: '闯关',
      desc: '单词怪兽往下掉，输入答案击落它，守住城堡血量。',
      meta: `最佳第 ${user.defenseBest?.wave || 0} 波 · 击落 ${user.defenseBest?.kills || 0} 个`,
      gradient: 'from-emerald-500 to-teal-600',
      badge: 'bg-emerald-100 dark:bg-emerald-900/40 text-emerald-600 dark:text-emerald-300',
    },
  ];

  return (
    <div className="space-y-4 animate-fade-in">
      <div className="bg-gradient-to-r from-indigo-500 to-purple-600 text-white rounded-2xl p-5">
        <h2 className="font-bold text-lg"><Icon name="gamepad" /> 游戏中心</h2>
        <p className="text-xs text-indigo-100 mt-1">玩着记单词，累了随手换一款。</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {games.map(game => (
          <button key={game.key} onClick={() => setActive(game.key)}
            className="w-full bg-white dark:bg-gray-800 rounded-2xl shadow-sm p-4 flex items-center gap-3 text-left hover:shadow-md hover:border-primary-300 border border-transparent transition-all active:scale-[0.99]">
            <span className={`w-12 h-12 rounded-xl bg-gradient-to-br ${game.gradient} text-white flex items-center justify-center text-2xl shrink-0`}>
              <Icon name={game.icon} />
            </span>
            <span className="flex-1 min-w-0">
              <span className="flex items-center gap-2">
                <span className="font-bold text-sm text-gray-700 dark:text-gray-200">{game.title}</span>
                <span className={`text-[10px] px-2 py-0.5 rounded-full ${game.badge}`}>{game.tag}</span>
              </span>
              <span className="block text-xs text-gray-500 dark:text-gray-400 mt-1">{game.desc}</span>
              <span className="block text-[10px] text-gray-400 mt-1.5">{game.meta}</span>
            </span>
            <Icon name="arrow-right" className="text-gray-300 shrink-0" />
          </button>
        ))}
      </div>

      <p className="text-[11px] text-gray-400 text-center">
        游戏里答错的词会自动进错题本，通关还能拿金币
      </p>
    </div>
  );
}
