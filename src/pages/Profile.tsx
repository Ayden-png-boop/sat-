import { useEffect, useRef, useState } from 'react';
import { User, Page } from '../types';
import { logout } from '../utils';
import { satWords } from '../data';
import { hasRealAI } from '../ai';
import { Icon } from '../icons';


interface Props {
  user: User;
  updateUser: (u: User) => void;
  onLogout: () => void;
  onNavigate: (page: Page) => void;
}

export default function Profile({ user, updateUser, onLogout, onNavigate }: Props) {
  const totalLearned = user.learnedWords.length;
  const totalQuiz = user.dailyStats.reduce((sum, s) => sum + s.quizTotal, 0);
  const totalCorrect = user.dailyStats.reduce((sum, s) => sum + s.quizCorrect, 0);
  const totalCoins = user.dailyStats.reduce((sum, s) => sum + s.coinsEarned, 0);
  const goalCardRef = useRef<HTMLDivElement>(null);
  const [goalFlash, setGoalFlash] = useState(false);
  const [backupMsg, setBackupMsg] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  // 从首页「设置目标」跳来时，直接滚动到考试目标区并高亮提示
  useEffect(() => {
    if (sessionStorage.getItem('sat_focus_goal') !== '1') return;
    // 注意 StrictMode 会双挂载：标记要等定时器真正执行时才删，
    // 否则第一次挂载的 cleanup 清掉定时器后，第二次挂载读不到标记。
    const timer = window.setTimeout(() => {
      sessionStorage.removeItem('sat_focus_goal');
      goalCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setGoalFlash(true);
      window.setTimeout(() => setGoalFlash(false), 2200);
    }, 120);
    return () => window.clearTimeout(timer);
  }, []);

  const handleLogout = () => { logout(); onLogout(); };

  const menu = [
    { key: 'report' as Page, icon: 'chart', label: '学习报告', desc: '预测分、进步曲线、分享文案' },
    { key: 'custom-bank' as Page, icon: 'notebook', label: '我的词本', desc: '手动加词、一键收录错题' },
    { key: 'ocr-import' as Page, icon: 'camera', label: '拍照取词', desc: '粘贴英文段落，挑出该背的词' },
    { key: 'dictation' as Page, icon: 'pen', label: '听写与拼写', desc: '听音写词、看义拼写' },
    { key: 'ai-chat' as Page, icon: 'message', label: 'AI 对话陪练', desc: '把学过的词拿出来用' },
    { key: 'story' as Page, icon: 'book', label: 'AI 语境故事', desc: '今天学的词串成一段故事' },
    { key: 'synonym' as Page, icon: 'search', label: '近义词辨析', desc: '四个选项都像对的，怎么选' },
    { key: 'smart-review' as Page, icon: 'brain', label: '聪明复习', desc: '每个词在快忘时再回来' },
    { key: 'memory-timeline' as Page, icon: 'clock', label: '记忆时间轴', desc: '看见未来 14 天的复习安排' },
    { key: 'daily-pass' as Page, icon: 'rocket', label: '每日通关包', desc: '今天学的词，五步走完' },
    { key: 'kid-teacher' as Page, icon: 'pen', label: '孩子出题官', desc: '你来出题，AI 帮你检查' },
    { key: 'word-hunt' as Page, icon: 'camera', label: '单词寻宝', desc: '在书页和屏幕里找到它们' },
    { key: 'parent-letter' as Page, icon: 'message', label: '给爸爸妈妈的一封信', desc: '讲进步，也讲小请求' },
    { key: 'gem-gallery' as Page, icon: 'star', label: '记忆宝石图鉴', desc: '看每个词亮到几级' },
    { key: 'game-hub' as Page, icon: 'gamepad', label: '游戏中心', desc: '打字、消消乐、守卫战，玩着记单词' },
    { key: 'leaderboard' as Page, icon: 'trophy', label: '学习排行榜', desc: '和所有学习者比学习量与准确率' },
    // 手机端底部导航已精简，这几个入口在这里补齐，保证小屏用户也能到达
    { key: 'question-bank' as Page, icon: 'library', label: '题库', desc: '按年份与词库浏览全部单词' },
    { key: 'wrong' as Page, icon: 'clipboard', label: '错题本', desc: '集中复习答错过的词' },
    { key: 'pet' as Page, icon: 'paw', label: '我的宠物', desc: '喂养你的小伙伴' },
    { key: 'about' as Page, icon: 'sparkles', label: '关于', desc: '了解 AYDEN 与这个网站' },
  ];

  const exportCSV = () => {
    const rows = [['日期', '学词', '答对', '答题', '金币'],
      ...user.dailyStats.map(s => [s.date, String(s.wordsLearned), String(s.quizCorrect), String(s.quizTotal), String(s.coinsEarned)])];
    const csv = '\uFEFF' + rows.map(r => r.join(',')).join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a'); a.href = url; a.download = `学习记录_${user.username}.csv`; a.click();
    URL.revokeObjectURL(url);
  };

  /** 完整备份：导出当前账号的全部学习数据（含单词记忆/错题/宠物/设置/游戏进度） */
  const exportBackup = () => {
    const payload = { format: 'ayden-sat-backup', version: 1, exportedAt: new Date().toISOString(), user };
    const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url; a.download = `AYDEN学习备份_${user.username}_${new Date().toISOString().slice(0, 10)}.json`; a.click();
    URL.revokeObjectURL(url);
    setBackupMsg('备份已下载，请妥善保存这个文件');
  };

  /** 恢复备份：合并到当前账号，保留当前账号身份，覆盖学习数据 */
  const importBackup = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(String(reader.result));
        const u = data?.user;
        if (data?.format !== 'ayden-sat-backup' || !u || !Array.isArray(u.learnedWords) || !Array.isArray(u.dailyStats)) {
          setBackupMsg('文件格式不对，请选择本网站导出的备份 JSON');
          return;
        }
        // 保留当前账号的 id / 用户名 / 注册时间，其余数据用备份覆盖
        const restored: User = {
          ...u,
          id: user.id,
          username: user.username,
          createdAt: user.createdAt,
        };
        updateUser(restored);
        setBackupMsg(`恢复成功：已学 ${restored.learnedWords.length} 词、错题 ${restored.wrongWords?.length || 0} 个`);
      } catch {
        setBackupMsg('读取失败：文件不是有效的 JSON');
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-lg p-6 text-center">
        <div className="w-16 h-16 rounded-full bg-primary-500 text-white flex items-center justify-center text-2xl font-bold mx-auto">
          {user.username[0].toUpperCase()}
        </div>
        <h2 className="text-xl font-bold text-gray-700 dark:text-gray-200 mt-3">{user.username}</h2>
        <p className="text-sm text-gray-400">注册于 {new Date(user.createdAt).toLocaleDateString('zh-CN')}</p>
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm p-5">
        <h3 className="font-semibold text-gray-700 dark:text-gray-200 mb-4">学习统计</h3>
        <div className="grid grid-cols-2 gap-4">
          <div className="bg-blue-50 dark:bg-blue-900/30 rounded-xl p-4 text-center"><div className="text-2xl font-bold text-primary-600">{totalLearned}</div><div className="text-xs text-gray-500 dark:text-gray-400">已学单词</div></div>
          <div className="bg-green-50 dark:bg-green-900/30 rounded-xl p-4 text-center"><div className="text-2xl font-bold text-green-500">{totalCorrect}/{totalQuiz}</div><div className="text-xs text-gray-500 dark:text-gray-400">刷题正确</div></div>
          <div className="bg-yellow-50 dark:bg-yellow-900/30 rounded-xl p-4 text-center"><div className="text-2xl font-bold text-yellow-500">{user.coins}</div><div className="text-xs text-gray-500 dark:text-gray-400">当前英语币</div></div>
          <div className="bg-purple-50 dark:bg-purple-900/30 rounded-xl p-4 text-center"><div className="text-2xl font-bold text-purple-500">{totalCoins}</div><div className="text-xs text-gray-500 dark:text-gray-400">累计获得币</div></div>
        </div>
      </div>

      {/* 功能入口 */}
      <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm p-5">
        <h3 className="font-semibold text-gray-700 dark:text-gray-200 mb-3">更多功能</h3>
        <div className="space-y-2">
          {menu.map(m => (
            <button key={m.key} onClick={() => onNavigate(m.key)} className="w-full flex items-center gap-3 p-3 rounded-xl hover:bg-gray-50 dark:hover:bg-gray-700/50 text-left transition-colors">
              <Icon name={m.icon} className="text-xl" />
              <div className="flex-1"><p className="text-sm font-medium text-gray-700 dark:text-gray-200">{m.label}</p><p className="text-[11px] text-gray-400">{m.desc}</p></div>
              <span className="text-gray-300">›</span>
            </button>
          ))}
        </div>
      </div>

      {/* 目标设置 */}
      <div ref={goalCardRef}
        className={`bg-white dark:bg-gray-800 rounded-2xl shadow-sm p-5 space-y-4 transition-all duration-500 ${goalFlash ? 'ring-2 ring-primary-400 ring-offset-2 dark:ring-offset-gray-900' : ''}`}>
        <h3 className="font-semibold text-gray-700 dark:text-gray-200 flex items-center gap-1.5"><Icon name="target" /> 考试目标</h3>
        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className="text-xs text-gray-500">考试日期</span>
            <input type="date" value={user.examDate || ''} onChange={e => updateUser({ ...user, examDate: e.target.value })}
              className="mt-1 w-full border border-gray-200 dark:border-gray-600 rounded-xl px-3 py-2 text-sm bg-white dark:bg-gray-700 text-gray-800 dark:text-gray-100" />
          </label>
          <label className="block">
            <span className="text-xs text-gray-500">目标分（400–1600）</span>
            <input type="number" min={400} max={1600} step={10} value={user.targetScore || ''} placeholder="如 1400"
              onChange={e => updateUser({ ...user, targetScore: e.target.value ? Number(e.target.value) : undefined })}
              className="mt-1 w-full border border-gray-200 dark:border-gray-600 rounded-xl px-3 py-2 text-sm bg-white dark:bg-gray-700 text-gray-800 dark:text-gray-100" />
          </label>
        </div>
      </div>

      {/* AI 能力：由管理员在后台统一配置 */}
      <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm p-5">
        <div className="flex items-start gap-3">
          <span className={`mt-0.5 w-2 h-2 rounded-full shrink-0 ${hasRealAI() ? 'bg-green-500' : 'bg-gray-300 dark:bg-gray-600'}`} />
          <div>
            <h3 className="font-semibold text-gray-700 dark:text-gray-200">AI 讲解与陪练</h3>
            <p className="text-[11px] text-gray-400 mt-0.5">
              {hasRealAI() ? '已由管理员启用 AI 讲解，讲题、故事、对话都由真实模型驱动' : '当前为本地讲解模式。AI 接口由管理员在后台统一配置'}
            </p>
          </div>
        </div>
      </div>

      {/* 数据备份：本机账号清缓存即丢失，提供完整备份/恢复 */}
      <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm p-5 space-y-3">
        <div>
          <h3 className="font-semibold text-gray-700 dark:text-gray-200">数据备份与恢复</h3>
          <p className="text-[11px] text-gray-400 mt-1">本机账号的数据只存在这个浏览器里。定期导出备份，换设备或清缓存后可完整恢复。</p>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button onClick={exportBackup} className="py-2.5 bg-primary-500 text-white rounded-xl font-medium text-sm">导出完整备份</button>
          <button onClick={() => fileInputRef.current?.click()} className="py-2.5 bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200 rounded-xl font-medium text-sm">从备份恢复</button>
        </div>
        <input ref={fileInputRef} type="file" accept="application/json,.json" className="hidden"
          onChange={e => { const f = e.target.files?.[0]; if (f) importBackup(f); e.target.value = ''; }} />
        {backupMsg && <p className="text-xs text-primary-600 dark:text-primary-400">{backupMsg}</p>}
      </div>

      <div className="space-y-3">
        <button onClick={exportCSV} className="w-full py-3 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-600 text-gray-600 dark:text-gray-300 rounded-xl font-medium text-sm">导出学习记录 CSV</button>
        <button onClick={() => onNavigate('home')} className="w-full py-3 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-600 text-gray-600 dark:text-gray-300 rounded-xl font-medium">返回首页</button>
        <button onClick={handleLogout} className="w-full py-3 bg-red-50 dark:bg-red-900/20 text-red-500 rounded-xl font-medium">退出登录</button>
      </div>
    </div>
  );
}
