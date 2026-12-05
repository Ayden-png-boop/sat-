import { useState } from 'react';
import { User, Page } from '../types';
import { login, register, getCurrentUser, getUsers, saveCurrentUser, createGuestUser, isGuest, applyGuestProgress } from '../utils';
import { AccountMissingError, ServerOfflineError, loginWithServer, registerWithServer, type ServerLoginUser } from '../adminApi';
import { rememberLoginClient } from '../clientDevice';
import { BRAND } from '../brand';
import { Icon } from '../icons';


interface Props {
  onLogin: (user: User, destination: 'home' | 'admin') => void;
  onNavigate: (page: Page) => void;
}

function fromServer(user: ServerLoginUser): User {
  return {
    id: String(user.id),
    username: user.username || user.nickname || '用户',
    password: '',
    coins: user.coins ?? 100,
    learnedWords: user.learnedWords || [],
    wrongWords: user.wrongWords || [],
    dailyStats: (user.dailyStats || []).map((stat) => ({
      date: stat.date,
      wordsLearned: stat.wordsLearned,
      quizCorrect: stat.quizCorrect,
      quizTotal: stat.quizTotal,
      coinsEarned: stat.coinsEarned,
    })),
    dailyGoal: user.dailyGoal || 20,
    dailyTimeGoal: user.dailyTimeGoal || 0,
    todayLearnedWords: user.todayLearnedWords || [],
    todayStudyMinutes: user.todayStudyMinutes || 0,
    lastStudyDate: user.lastStudyDate,
    pet: (user.pet as User['pet']) || null,
    createdAt: user.createdAt || new Date().toISOString(),
    wordMemory: (user.wordMemory as User['wordMemory']) || {},
    reviewLimit: user.reviewLimit ?? 15,
    examDate: user.examDate,
    targetScore: user.targetScore,
    customWords: (user.customWords as User['customWords']) || [],
    scoreHistory: (user.scoreHistory as User['scoreHistory']) || [],
    streakRewards: user.streakRewards || [],
    teachBack: (user.teachBack as User['teachBack']) || {},
    errorTags: (user.errorTags as User['errorTags']) || {},
    storyHistory: (user.storyHistory as User['storyHistory']) || [],
    customQuestions: (user.customQuestions as User['customQuestions']) || [],
    hunts: (user.hunts as User['hunts']) || [],
    dailyPass: (user.dailyPass as User['dailyPass']) || [],
    proofQueue: user.proofQueue || [],
    matchProgress: (user.matchProgress as User['matchProgress']) || { clearedStages: [], bestCombo: 0 },
    defenseBest: (user.defenseBest as User['defenseBest']) || { wave: 0, kills: 0 },
  };
}

export default function Login({ onLogin }: Props) {
  const [isRegister, setIsRegister] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPwd, setConfirmPwd] = useState('');
  const [message, setMessage] = useState('');
  const [msgType, setMsgType] = useState<'success' | 'error'>('error');
  const [loading, setLoading] = useState(false);

  // 本浏览器已注册的账号（localStorage 中的用户列表，登录模式下展示）
  const savedUsers = getUsers();

  const finishLocal = () => {
    rememberLoginClient();
    const user = getCurrentUser();
    if (user) onLogin(user, 'home');
  };

  const finishServerAccount = (account: User) => {
    saveCurrentUser(account);
    rememberLoginClient();
    onLogin(account, 'home');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage('');

    if (!username.trim() || !password.trim()) {
      setMessage('请填写用户名和密码');
      setMsgType('error');
      return;
    }

    if (isRegister) {
      if (password !== confirmPwd) {
        setMessage('两次密码不一致');
        setMsgType('error');
        return;
      }
      if (password.trim().length < 4) {
        setMessage('密码至少4个字符');
        setMsgType('error');
        return;
      }
      const guest = getCurrentUser();
      const migratingGuest = isGuest(guest) ? guest : null;
      setLoading(true);
      try {
        // 优先落服务端：进度可跨设备恢复；服务端不可用时降级为本地账号
        const data = await registerWithServer(username.trim(), password);
        finishServerAccount(migratingGuest ? applyGuestProgress(fromServer(data.user), migratingGuest) : fromServer(data.user));
      } catch (err) {
        const offline = err instanceof ServerOfflineError;
        const conflict = err instanceof Error && err.message.includes('已存在');
        // 服务端不可用时走本地账号，但绝不覆盖服务端已有同名账号
        const result = register(username.trim(), password);
        if (result.success) {
          if (migratingGuest) {
            const merged = applyGuestProgress(getCurrentUser()!, migratingGuest);
            saveCurrentUser(merged);
          }
          finishLocal();
          setMessage(offline
            ? '后端未连接，已创建本机账号：进度只存于此浏览器，建议去「我的 → 导出完整备份」保存'
            : conflict
              ? '服务端已有同名账号，已创建本机账号（与云端账号不互通），可直接登录云端账号同步进度'
              : '已创建本机账号，进度只存于此浏览器');
          setMsgType('success');
        } else {
          setMessage(conflict ? '服务端已有此用户名，请直接登录；或换一个用户名注册' : result.message);
          setMsgType('error');
        }
      } finally {
        setLoading(false);
      }
      return;
    }

    setLoading(true);
    try {
      const data = await loginWithServer(username.trim(), password);
      const account = fromServer(data.user);
      saveCurrentUser(account);
      const client = rememberLoginClient();
      const toAdmin = data.user.role === 'admin' && client === 'desktop';
      onLogin(account, toAdmin ? 'admin' : 'home');
    } catch (err) {
      if (err instanceof AccountMissingError || err instanceof ServerOfflineError) {
        const result = login(username.trim(), password);
        if (result.success) finishLocal();
        else {
          setMessage(result.message);
          setMsgType('error');
        }
      } else {
        setMessage((err as Error).message || '登录失败');
        setMsgType('error');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="app-bg min-h-screen flex items-center justify-center p-4">
      <div className="w-full max-w-md animate-fade-in">
        {/* Logo */}
        <div className="text-center mb-8">
          <img src={BRAND.logo} alt={BRAND.name} className="w-28 h-28 mx-auto mb-4 rounded-3xl shadow-lg" />
          <h1 className="text-2xl font-bold text-gray-800 dark:text-gray-100 mb-2 tracking-wide">{BRAND.name}</h1>
          <p className="text-gray-500">{BRAND.sloganEn}</p>
          <p className="text-xs text-primary-500 mt-1">{BRAND.sloganZh}</p>
        </div>

        {/* Form Card */}
        <div className="bg-white rounded-2xl shadow-lg p-6 md:p-8">
          <h2 className={`text-xl font-semibold text-gray-700 text-center ${isRegister ? 'mb-6' : 'mb-2'}`}>
            {isRegister ? '注册新账号' : '登录'}
          </h2>
          {!isRegister && (
            <p className="text-xs text-gray-400 text-center mb-6">学员和管理员使用同一个入口。用电脑浏览器登录的管理员会进入后台。</p>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-600 mb-1">用户名</label>
              <input
                type="text"
                value={username}
                onChange={e => setUsername(e.target.value)}
                placeholder="请输入用户名"
                className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:border-primary-400 focus:ring-2 focus:ring-primary-100 outline-none transition-all text-gray-700"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-600 mb-1">密码</label>
              <input
                type="password"
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="请输入密码"
                className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:border-primary-400 focus:ring-2 focus:ring-primary-100 outline-none transition-all text-gray-700"
              />
            </div>

            {isRegister && (
              <div>
                <label className="block text-sm font-medium text-gray-600 mb-1">确认密码</label>
                <input
                  type="password"
                  value={confirmPwd}
                  onChange={e => setConfirmPwd(e.target.value)}
                  placeholder="再次输入密码"
                  className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:border-primary-400 focus:ring-2 focus:ring-primary-100 outline-none transition-all text-gray-700"
                />
              </div>
            )}

            {message && (
              <div className={`text-sm text-center py-2 px-3 rounded-lg ${
                msgType === 'error' ? 'bg-red-50 text-red-600' : 'bg-green-50 text-green-600'
              }`}>
                {message}
              </div>
            )}

            {/* 本机已保存的账号（仅登录模式显示，点击快速填充） */}
            {!isRegister && savedUsers.length > 0 && (
              <div className="pt-1">
                <p className="text-xs text-gray-400 mb-2">本机已保存的账号（点击快速填充）：</p>
                <div className="flex flex-wrap gap-2">
                  {savedUsers.map(u => (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => { setUsername(u.username); setPassword(''); }}
                      className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                        username === u.username
                          ? 'bg-primary-500 text-white border-primary-500'
                          : 'bg-gray-50 dark:bg-gray-700/50 border-gray-200 dark:border-gray-600 text-gray-500 dark:text-gray-300 hover:border-primary-300'
                      }`}
                    >
                      {u.username}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 bg-primary-500 hover:bg-primary-600 text-white font-medium rounded-xl transition-colors active:scale-[0.98] disabled:opacity-60"
            >
              {loading ? '登录中…' : isRegister ? '注册' : '登录'}
            </button>
          </form>

          <div className="mt-6 text-center">
            <button
              onClick={() => { setIsRegister(!isRegister); setMessage(''); }}
              className="text-primary-500 hover:text-primary-600 text-sm font-medium"
            >
              {isRegister ? '已有账号？去登录' : '没有账号？去注册'}
            </button>
          </div>

          {/* 游客试学：不用注册，先体验核心学习流程 */}
          <div className="mt-5 pt-5 border-t border-gray-100 dark:border-gray-700 text-center">
            <p className="text-xs text-gray-400 mb-3">想先看看？不用注册也能试学</p>
            <button
              onClick={() => {
                const guest = createGuestUser();
                saveCurrentUser(guest);
                rememberLoginClient();
                onLogin(guest, 'home');
              }}
              className="w-full py-3 bg-gray-50 dark:bg-gray-700 hover:bg-gray-100 dark:hover:bg-gray-600 text-gray-700 dark:text-gray-200 font-medium rounded-xl transition-colors"
            >
              先背 3 个词，再决定要不要注册 →
            </button>
          </div>
        </div>

        <p className="text-center text-gray-400 text-xs mt-6">
          让背单词不再枯燥 <Icon name="sparkles" />
        </p>
      </div>
    </div>
  );
}
