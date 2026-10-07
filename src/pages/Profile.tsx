import { User, Page } from '../types';
import { logout } from '../utils';
import { satWords } from '../data';

interface Props {
  user: User;
  onLogout: () => void;
  onNavigate: (page: Page) => void;
}

export default function Profile({ user, onLogout, onNavigate }: Props) {
  const isAdminName = user.username.trim().toLowerCase() === 'admin';
  const totalLearned = user.learnedWords.length;
  const totalWords = satWords.length;
  const totalQuiz = user.dailyStats.reduce((sum, s) => sum + s.quizTotal, 0);
  const totalCorrect = user.dailyStats.reduce((sum, s) => sum + s.quizCorrect, 0);
  const totalCoins = user.dailyStats.reduce((sum, s) => sum + s.coinsEarned, 0);

  const handleLogout = () => {
    logout();
    onLogout();
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* User Info */}
      <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-lg p-6 text-center">
        <div className="w-16 h-16 rounded-full bg-primary-500 text-white flex items-center justify-center text-2xl font-bold mx-auto">
          {user.username[0].toUpperCase()}
        </div>
        <h2 className="text-xl font-bold text-gray-700 dark:text-gray-200 mt-3">{user.username}</h2>
        <p className="text-sm text-gray-400">注册于 {new Date(user.createdAt).toLocaleDateString('zh-CN')}</p>
      </div>

      {/* Stats */}
      <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm p-5">
        <h3 className="font-semibold text-gray-700 dark:text-gray-200 mb-4">学习统计</h3>
        <div className="grid grid-cols-2 gap-4">
          <div className="bg-blue-50 dark:bg-blue-900/30 rounded-xl p-4 text-center">
            <div className="text-2xl font-bold text-primary-600">{totalLearned}</div>
            <div className="text-xs text-gray-500 dark:text-gray-400">已学单词</div>
          </div>
          <div className="bg-green-50 dark:bg-green-900/30 rounded-xl p-4 text-center">
            <div className="text-2xl font-bold text-green-500">{totalCorrect}/{totalQuiz}</div>
            <div className="text-xs text-gray-500 dark:text-gray-400">刷题正确</div>
          </div>
          <div className="bg-yellow-50 dark:bg-yellow-900/30 rounded-xl p-4 text-center">
            <div className="text-2xl font-bold text-yellow-500">{user.coins}</div>
            <div className="text-xs text-gray-500 dark:text-gray-400">当前英语币</div>
          </div>
          <div className="bg-purple-50 dark:bg-purple-900/30 rounded-xl p-4 text-center">
            <div className="text-2xl font-bold text-purple-500">{totalCoins}</div>
            <div className="text-xs text-gray-500 dark:text-gray-400">累计获得币</div>
          </div>
        </div>
      </div>

      {/* Progress */}
      <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm p-5">
        <h3 className="font-semibold text-gray-700 dark:text-gray-200 mb-3">词库完成度</h3>
        <div className="flex justify-between text-sm text-gray-500 dark:text-gray-400 mb-2">
          <span>{totalLearned} / {totalWords}</span>
          <span>{Math.round((totalLearned / totalWords) * 100)}%</span>
        </div>
        <div className="w-full bg-gray-100 dark:bg-gray-700 rounded-full h-3">
          <div className="bg-gradient-to-r from-primary-400 to-primary-600 rounded-full h-3 transition-all" style={{ width: `${(totalLearned / totalWords) * 100}%` }} />
        </div>
      </div>

      {/* Daily Stats */}
      {user.dailyStats.length > 0 && (
        <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm p-5">
          <h3 className="font-semibold text-gray-700 dark:text-gray-200 mb-3">最近学习记录</h3>
          <div className="space-y-2">
            {user.dailyStats.slice(-7).reverse().map(stat => (
              <div key={stat.date} className="flex justify-between items-center py-2 border-b border-gray-100 dark:border-gray-700 last:border-0">
                <span className="text-sm text-gray-500 dark:text-gray-400">{stat.date}</span>
                <div className="flex gap-3 text-xs text-gray-400">
                  <span>学{stat.wordsLearned}词</span>
                  <span>答{stat.quizCorrect}/{stat.quizTotal}题</span>
                  <span className="text-yellow-500">+{stat.coinsEarned}币</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Actions */}
      <div className="space-y-3">
        <button
          onClick={() => onNavigate('admin')}
          className={
            isAdminName
              ? 'w-full py-3 bg-gradient-to-r from-amber-500 to-orange-500 text-white rounded-xl font-medium shadow-lg'
              : 'w-full py-3 bg-white dark:bg-gray-800 border border-amber-200 dark:border-amber-900/60 text-amber-600 dark:text-amber-400 rounded-xl font-medium'
          }
        >
          👑 管理员控制台
          <span className="block text-[10px] font-normal opacity-80 mt-0.5">查看用户数据、登录情况与学习趋势</span>
        </button>
        <button onClick={() => onNavigate('home')} className="w-full py-3 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-600 text-gray-600 dark:text-gray-300 rounded-xl font-medium">
          返回首页
        </button>
        <button onClick={handleLogout} className="w-full py-3 bg-red-50 dark:bg-red-900/20 text-red-500 rounded-xl font-medium">
          退出登录
        </button>
      </div>
    </div>
  );
}
