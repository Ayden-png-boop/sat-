import { useMemo, useState } from 'react';
import { User, Page } from '../types';
import { satWords } from '../data';
import { computeStreak, predictScore, skillBreakdown, daysToExam } from '../srs';
import { ERROR_TAG_LABELS, PRACTICE_PAGE, errorTagStats } from '../errorTags';
import { Icon } from '../icons';


interface Props { user: User; onNavigate: (page: Page) => void; }

export default function Report({ user, onNavigate }: Props) {
  const [shared, setShared] = useState(false);
  const skill = useMemo(() => skillBreakdown(user), [user]);
  const score = useMemo(() => predictScore(user, satWords.length), [user]);
  const streak = useMemo(() => computeStreak(user), [user]);
  const examDays = daysToExam(user);

  const last7 = useMemo(() => {
    const days: { date: string; label: string; count: number }[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const stat = user.dailyStats.find(s => s.date === key);
      days.push({ date: key, label: ['日', '一', '二', '三', '四', '五', '六'][d.getDay()], count: stat?.wordsLearned || 0 });
    }
    return days;
  }, [user]);
  const maxCount = Math.max(1, ...last7.map(d => d.count));

  const tagStats = useMemo(() => errorTagStats(user), [user]);
  const maxTag = Math.max(1, ...tagStats.map(t => t.count));
  const summary = `我在 AYDEN AI PlayWorld 学英语：已掌握 ${skill.words} 个词，连续 ${streak} 天，预测分 ${score.score}！先玩转单词，再拥抱更大的世界。`;
  const share = async () => {
    try {
      await navigator.clipboard.writeText(summary);
      setShared(true);
      setTimeout(() => setShared(false), 2000);
    } catch { setShared(false); }
  };

  return (
    <div className="space-y-4 animate-fade-in">
      <div className="bg-gradient-to-r from-blue-600 to-indigo-600 text-white rounded-2xl p-5 flex items-start justify-between">
        <div>
          <h2 className="font-bold text-lg"><Icon name="chart" /> 我的学习报告</h2>
          <p className="text-xs text-blue-100 mt-1">给别人看的是进步，不是名次</p>
        </div>
        <button onClick={() => onNavigate('home')} className="text-xs bg-white/20 px-3 py-1.5 rounded-lg">返回</button>
      </div>

      {/* 报告卡 */}
      <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-lg p-6 space-y-5">
        <div className="text-center border-b border-gray-100 dark:border-gray-700 pb-5">
          <p className="text-xs text-gray-400">{user.username} 的学习周报</p>
          <p className="text-4xl font-bold text-indigo-500 mt-2">{score.score}</p>
          <p className="text-[11px] text-gray-400">预测分 {score.low}–{score.high}（非官方分数）</p>
          {user.targetScore && <p className="text-xs text-gray-500 mt-1">目标 {user.targetScore} 分 · 还差 {Math.max(0, user.targetScore - score.score)} 分</p>}
          {examDays !== null && <p className="text-xs text-amber-600 dark:text-amber-400 mt-1">距考试 {examDays >= 0 ? `${examDays} 天` : '已过'} </p>}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
          {[
            { label: '已掌握词', value: skill.words, color: 'text-blue-500' },
            { label: '连续天数', value: streak, color: 'text-orange-500' },
            { label: '答题正确率', value: `${skill.accuracy}%`, color: 'text-green-500' },
            { label: '错题待攻', value: skill.wrong, color: 'text-red-500' },
          ].map(s => (
            <div key={s.label} className="bg-gray-50 dark:bg-gray-700/50 rounded-xl p-3">
              <p className={`text-2xl font-bold ${s.color}`}>{s.value}</p>
              <p className="text-[10px] text-gray-400 mt-1">{s.label}</p>
            </div>
          ))}
        </div>

        {/* 7 天柱状图 */}
        <div>
          <p className="text-sm font-medium text-gray-700 dark:text-gray-200 mb-3">近 7 天学词</p>
          <div className="flex items-end gap-2 h-32">
            {last7.map(d => (
              <div key={d.date} className="flex-1 flex flex-col items-center justify-end gap-1">
                <span className="text-[10px] text-gray-400">{d.count || ''}</span>
                <div className="w-full bg-indigo-400 dark:bg-indigo-500 rounded-t-md transition-all"
                  style={{ height: `${Math.max(4, (d.count / maxCount) * 90)}px` }} />
                <span className="text-[10px] text-gray-400">{d.label}</span>
              </div>
            ))}
          </div>
        </div>

        {/* 错因体检分布 */}
        <div>
          <p className="text-sm font-medium text-gray-700 dark:text-gray-200 mb-1">错因体检</p>
          <p className="text-[11px] text-gray-400 mb-3">不讲名次，只讲你最容易栽在哪一类</p>
          <div className="space-y-2">
            {tagStats.map(t => (
              <div key={t.tag} className="flex items-center gap-3">
                <span className="text-[11px] w-16 shrink-0 text-gray-500 dark:text-gray-400">{ERROR_TAG_LABELS[t.tag]}</span>
                <div className="flex-1 h-2.5 rounded-full bg-gray-100 dark:bg-gray-700 overflow-hidden">
                  <div className="h-full rounded-full bg-gradient-to-r from-amber-400 to-rose-400" style={{ width: `${(t.count / maxTag) * 100}%` }} />
                </div>
                <span className="text-[11px] w-6 text-right text-gray-500">{t.count}</span>
                {t.count > 0 && (
                  <button onClick={() => onNavigate(PRACTICE_PAGE[t.tag])} className="text-[10px] text-indigo-500 hover:underline shrink-0">练一类</button>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* 掌握度环 */}
        <div>
          <p className="text-sm font-medium text-gray-700 dark:text-gray-200 mb-3">词库掌握进度</p>
          <div className="w-full bg-gray-100 dark:bg-gray-700 rounded-full h-3 overflow-hidden">
            <div className="h-full bg-gradient-to-r from-blue-400 to-indigo-500 rounded-full transition-all"
              style={{ width: `${Math.min(100, (skill.words / satWords.length) * 100)}%` }} />
          </div>
          <p className="text-[11px] text-gray-400 mt-1">{skill.words} / {satWords.length} 词</p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <button onClick={() => onNavigate('parent-letter')} className="py-3 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-600 rounded-xl text-sm text-gray-600 dark:text-gray-300">给爸爸妈妈的一封信</button>
        <button onClick={() => onNavigate('gem-gallery')} className="py-3 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-600 rounded-xl text-sm text-gray-600 dark:text-gray-300">记忆宝石图鉴</button>
        <button onClick={() => onNavigate('leaderboard')} className="py-3 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-600 rounded-xl text-sm text-gray-600 dark:text-gray-300">查看学习排行榜</button>
      </div>

      <button onClick={share} className="w-full py-3 bg-indigo-500 text-white rounded-xl font-medium text-sm">
        {shared ? '已复制，去分享吧' : '复制一句分享文案'}
      </button>
    </div>
  );
}
