import { useEffect, useMemo, useRef, useState } from 'react';
import { User, Page } from '../types';
import { Icon } from '../icons';
import { computeStreak } from '../srs';
import {
  fetchLeaderboard,
  syncUserForLeaderboard,
  hasUserToken,
  type LeaderboardResponse,
} from '../adminApi';

// 同一参数在极短时间窗口内的重复请求（StrictMode 双挂载）复用同一个 Promise，只发一次网络请求
const leaderboardInflight = new Map<string, { at: number; promise: Promise<LeaderboardResponse> }>();
function fetchLeaderboardDedup(type: string, period: string, limit: number): Promise<LeaderboardResponse> {
  const key = `${type}:${period}:${limit}`;
  const hit = leaderboardInflight.get(key);
  const now = Date.now();
  if (hit && now - hit.at < 300) return hit.promise;
  const promise = fetchLeaderboard(type, period, limit);
  leaderboardInflight.set(key, { at: now, promise });
  // 请求结束后清除，避免长期占用；下次切换 tab 会正常重新拉取
  promise.finally(() => {
    const cur = leaderboardInflight.get(key);
    if (cur && cur.promise === promise) leaderboardInflight.delete(key);
  });
  return promise;
}

interface Props {
  user: User;
  updateUser: (u: User) => void;
  onNavigate: (page: Page) => void;
}

type BoardType = 'words' | 'accuracy' | 'streak' | 'today' | 'games' | 'mastery';
type Period = 'all' | 'week' | 'today';

const BOARDS: { key: BoardType; icon: string; label: string; desc: string }[] = [
  { key: 'words', icon: 'book', label: '学习总量', desc: '累计掌握词数' },
  { key: 'accuracy', icon: 'target', label: '准确率', desc: '答题正确率' },
  { key: 'streak', icon: 'flame', label: '连续打卡', desc: '坚持的天数' },
  { key: 'today', icon: 'rocket', label: '今日进步', desc: '本周期学习量' },
  { key: 'games', icon: 'gamepad', label: '闯关王者', desc: '游戏最佳战绩' },
  { key: 'mastery', icon: 'brain', label: '错题攻克', desc: '记错后掌握的词' },
];

const PERIODS: { key: Period; label: string }[] = [
  { key: 'all', label: '总榜' },
  { key: 'week', label: '本周' },
  { key: 'today', label: '今日' },
];

const PET_LABEL: Record<string, string> = { cat: '猫', dog: '狗', rabbit: '兔', bear: '熊', fox: '狐' };

/** 宠物头像：统一圆形底色 + 中文首字，不用 emoji，保持设计一致 */
function PetAvatar({ type }: { type: string }) {
  const label = PET_LABEL[type] || '宠';
  const colors: Record<string, string> = {
    cat: 'bg-amber-100 text-amber-700 dark:bg-amber-900 dark:text-amber-200',
    dog: 'bg-orange-100 text-orange-700 dark:bg-orange-900 dark:text-orange-200',
    rabbit: 'bg-pink-100 text-pink-700 dark:bg-pink-900 dark:text-pink-200',
    bear: 'bg-yellow-100 text-yellow-700 dark:bg-yellow-900 dark:text-yellow-200',
    fox: 'bg-red-100 text-red-700 dark:bg-red-900 dark:text-red-200',
  };
  return (
    <span className={`w-9 h-9 rounded-full flex items-center justify-center text-sm font-bold shrink-0 ${colors[type] || 'bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-300'}`}>
      {label}
    </span>
  );
}

/** 本地兜底值：只用当前用户自己的数据，绝不伪造其他用户 */
function localValue(user: User, type: BoardType): { value: string; detail: string } {
  const learned = (user.learnedWords || []).length;
  const total = (user.dailyStats || []).reduce((s, d) => s + (d.quizTotal || 0), 0);
  const correct = (user.dailyStats || []).reduce((s, d) => s + (d.quizCorrect || 0), 0);
  switch (type) {
    case 'words': return { value: `${learned}`, detail: `累计掌握 ${learned} 词` };
    case 'accuracy': return {
      value: total ? `${Math.round((correct / total) * 100)}%` : '—',
      detail: `答对 ${correct} / ${total} 题`,
    };
    case 'streak': { const s = computeStreak(user); return { value: `${s} 天`, detail: `连续打卡 ${s} 天` }; }
    case 'today': {
      const n = (user.dailyStats || []).find(d => d.date === new Date().toISOString().slice(0, 10))?.wordsLearned || 0;
      return { value: `${n}`, detail: `今日学习 ${n} 词` };
    }
    case 'games': {
      const wave = user.defenseBest?.wave || 0;
      const combo = user.matchProgress?.bestCombo || 0;
      return { value: `第 ${wave} 波`, detail: `守卫战最高 ${wave} 波 · 消消乐连击 ${combo}` };
    }
    case 'mastery': {
      let n = 0;
      for (const m of Object.values(user.wordMemory || {})) {
        if (m && m.lapses > 0 && m.level >= 4) n++;
      }
      return { value: `${n}`, detail: `攻克 ${n} 个曾记错的词` };
    }
  }
}

export default function Leaderboard({ user, updateUser, onNavigate }: Props) {
  const [board, setBoard] = useState<BoardType>('words');
  const [period, setPeriod] = useState<Period>('all');
  const [data, setData] = useState<LeaderboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [offline, setOffline] = useState(false);
  const [syncing, setSyncing] = useState(false);

  const isGuest = user.id.startsWith('guest_');
  const optedOut = !!user.leaderboardOptOut;

  // StrictMode 开发态会双挂载：用模块级去重缓存 + 卸载标记，避免同一参数重复发请求与卸载后 setState
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; };
  }, []);

  const load = async () => {
    setLoading(true);
    // 有服务端账号时，进入榜单前 best-effort 同步本地进度
    if (hasUserToken()) {
      setSyncing(true);
      await syncUserForLeaderboard(user as unknown as Record<string, unknown>);
      if (!mountedRef.current) return;
      setSyncing(false);
    }
    try {
      const res = await fetchLeaderboardDedup(board, period, 50);
      if (!mountedRef.current) return;
      setData(res);
      setOffline(false);
    } catch {
      if (!mountedRef.current) return;
      setData(null);
      setOffline(true);
    } finally {
      if (mountedRef.current) setLoading(false);
    }
  };

  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [board, period]);

  const local = useMemo(() => localValue(user, board), [user, board]);
  const currentBoard = BOARDS.find(b => b.key === board)!;

  const toggleOptOut = () => {
    updateUser({ ...user, leaderboardOptOut: !optedOut });
  };

  return (
    <div className="space-y-4">
      {/* 标题 */}
      <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm p-5 border border-gray-100 dark:border-gray-700">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div>
            <h2 className="text-xl font-bold text-gray-800 dark:text-gray-100 flex items-center gap-2">
              <Icon name="trophy" /> 学习排行榜
            </h2>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
              和所有学习者一起，看看今天的你在哪里 · 数据每 60 秒更新
            </p>
          </div>
          <button onClick={toggleOptOut}
            className="text-xs px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-600 text-gray-500 dark:text-gray-400 hover:border-primary-300 transition-colors">
            {optedOut ? '已退出排行 · 点此参与' : '退出排行展示'}
          </button>
        </div>
        {optedOut && (
          <p className="mt-3 text-xs text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-900/20 rounded-lg px-3 py-2">
            你已退出公开榜单，别人看不到你；你仍可查看完整榜单和自己的记录。
          </p>
        )}
      </div>

      {/* 游客引导 */}
      {isGuest && (
        <div className="bg-primary-50 dark:bg-primary-900/20 border border-primary-100 dark:border-primary-800 rounded-2xl p-4 flex items-center justify-between gap-3 flex-wrap">
          <div className="text-xs text-primary-700 dark:text-primary-300">
            当前是游客试学模式。注册后你的学习数据会同步到全站榜，并保留进度。
          </div>
          <button onClick={() => onNavigate('profile')}
            className="text-xs px-3 py-1.5 bg-primary-500 text-white rounded-lg font-medium">去注册</button>
        </div>
      )}

      {/* 榜单类型 */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
        {BOARDS.map(b => (
          <button key={b.key} onClick={() => setBoard(b.key)}
            className={`px-3 py-2.5 rounded-xl text-left transition-colors border ${
              board === b.key
                ? 'bg-primary-500 text-white border-primary-500'
                : 'bg-white dark:bg-gray-800 border-gray-100 dark:border-gray-700 text-gray-700 dark:text-gray-200 hover:border-primary-300'
            }`}>
            <span className="flex items-center gap-1.5 text-sm font-medium"><Icon name={b.icon} /> {b.label}</span>
            <span className={`block text-[10px] mt-0.5 ${board === b.key ? 'text-white/80' : 'text-gray-400'}`}>{b.desc}</span>
          </button>
        ))}
      </div>

      {/* 周期切换：累计类榜单忽略周期 */}
      <div className="flex items-center gap-1 bg-gray-100 dark:bg-gray-700 rounded-xl p-1 w-fit">
        {PERIODS.map(p => (
          <button key={p.key} onClick={() => setPeriod(p.key)}
            className={`text-xs px-4 py-1.5 rounded-lg transition-colors ${
              period === p.key ? 'bg-white dark:bg-gray-600 shadow-sm text-gray-800 dark:text-gray-100' : 'text-gray-500 dark:text-gray-400'
            }`}>{p.label}</button>
        ))}
        {(board === 'words' || board === 'games' || board === 'mastery') && (
          <span className="text-[10px] text-gray-400 px-2">累计榜不区分周期</span>
        )}
      </div>

      {/* 我的排名固定卡 */}
      <div className="bg-gradient-to-br from-primary-500 to-indigo-600 rounded-2xl p-5 text-white shadow-lg">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div>
            <p className="text-xs text-white/80">我的排名 · {currentBoard.label}</p>
            {offline || !hasUserToken() ? (
              <>
                <p className="text-3xl font-bold mt-1">{local.value}</p>
                <p className="text-xs text-white/70 mt-1">{local.detail} · 仅本机记录</p>
              </>
            ) : data?.mine ? (
              data.mine.qualified ? (
                <>
                  <p className="text-3xl font-bold mt-1">第 {data.mine.rank} 名</p>
                  <p className="text-xs text-white/70 mt-1">{data.mine.detail} · 共 {data.totalUsers} 人上榜</p>
                </>
              ) : (
                <>
                  <p className="text-2xl font-bold mt-1">暂未上榜</p>
                  <p className="text-xs text-white/80 mt-1">{data.mine.hint}</p>
                </>
              )
            ) : (
              <>
                <p className="text-3xl font-bold mt-1">{local.value}</p>
                <p className="text-xs text-white/70 mt-1">{local.detail}</p>
              </>
            )}
          </div>
          <div className="opacity-90 scale-150"><PetAvatar type={user.pet?.type || 'cat'} /></div>
        </div>
      </div>

      {/* 服务端不可用时明确提示，不伪造榜单 */}
      {offline && hasUserToken() && (
        <div className="bg-amber-50 dark:bg-amber-900/20 border border-amber-100 dark:border-amber-800 rounded-xl p-3 text-xs text-amber-700 dark:text-amber-300">
          暂未连接排行榜服务，当前只显示你自己的本机记录。服务端恢复后将展示全站真实排名。
        </div>
      )}

      {/* 榜单列表 */}
      <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 overflow-hidden">
        <div className="px-4 py-3 border-b border-gray-100 dark:border-gray-700 flex items-center justify-between">
          <h3 className="font-semibold text-gray-700 dark:text-gray-200 text-sm flex items-center gap-2">
            <Icon name="chart" /> {currentBoard.label} · {PERIODS.find(p => p.key === period)?.label}
          </h3>
          {syncing && <span className="text-[10px] text-gray-400">同步中…</span>}
        </div>

        {loading ? (
          <div className="p-10 text-center text-sm text-gray-400">加载中…</div>
        ) : offline || !data ? (
          <div className="p-10 text-center">
            <div className="w-14 h-14 mx-auto mb-3 rounded-full bg-gray-100 dark:bg-gray-700 flex items-center justify-center text-gray-400"><Icon name="trophy" size={28} /></div>
            <p className="text-sm font-medium text-gray-700 dark:text-gray-200">全站榜单暂不可用</p>
            <p className="text-xs text-gray-400 mt-2">连接服务端并积累学习数据后，这里会显示真实排名。不会显示虚构的用户。</p>
          </div>
        ) : data.list.length === 0 ? (
          <div className="p-10 text-center">
            <div className="w-14 h-14 mx-auto mb-3 rounded-full bg-primary-50 dark:bg-primary-900/20 flex items-center justify-center text-primary-500"><Icon name="sprout" size={28} /></div>
            <p className="text-sm font-medium text-gray-700 dark:text-gray-200">榜单还是空的</p>
            <p className="text-xs text-gray-400 mt-2">成为第一个上榜的学习者吧（需掌握 10 词、答 30 题）</p>
          </div>
        ) : (
          <ul className="divide-y divide-gray-100 dark:divide-gray-700">
            {data.list.map(entry => (
              <li key={entry.rank} className={`px-4 py-3 flex items-center gap-3 ${
                entry.rank <= 3 ? 'bg-primary-50/40 dark:bg-primary-900/10' : ''
              }`}>
                <span className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold shrink-0 ${
                  entry.rank === 1 ? 'bg-amber-100 text-amber-700 dark:bg-amber-900 dark:text-amber-300' :
                  entry.rank === 2 ? 'bg-gray-200 text-gray-600 dark:bg-gray-600 dark:text-gray-200' :
                  entry.rank === 3 ? 'bg-orange-100 text-orange-700 dark:bg-orange-900 dark:text-orange-300' :
                  'bg-gray-100 text-gray-500 dark:bg-gray-700 dark:text-gray-400'
                }`}>{entry.rank}</span>
                <PetAvatar type={entry.petType} />
                <span className="flex-1 min-w-0">
                  <span className="block text-sm font-medium text-gray-700 dark:text-gray-200 truncate">{entry.displayName}</span>
                  <span className="block text-[10px] text-gray-400 truncate">{entry.detail}</span>
                </span>
                <span className="text-sm font-bold text-primary-600 dark:text-primary-400 shrink-0">{entry.value}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <p className="text-[10px] text-gray-400 text-center pb-2">
        榜单只展示脱敏昵称与宠物，不公开账号信息 · 你可以在上方退出展示
      </p>
    </div>
  );
}
