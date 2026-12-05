import { useState, useMemo, useEffect } from 'react';
import { User, Page } from '../types';
import { satWords, BANK_WORD_IDS } from '../data';
import { getToday } from '../utils';
import { getDueWordIds, computeStreak, daysToExam, addDays } from '../srs';
import { Icon } from '../icons';


interface Props {
  user: User;
  updateUser: (u: User) => void;
  onNavigate: (page: Page) => void;
}

const BANK_NAMES: Record<string, string> = {
  basic: '基础保底词',
  core: 'SAT高频核心词',
  polysemy: '熟词僻义专项',
  academic: '学科主题词汇',
  challenge: '冲刺难题词',
};

const BANK_ICONS: Record<string, string> = {
  basic: 'sprout', core: 'star', polysemy: 'search', academic: 'graduation', challenge: 'flame',
};

// Analyze user performance and generate AI recommendations
function analyzeUser(user: User) {
  const totalLearned = user.learnedWords.length;
  const totalWrong = user.wrongWords.length;
  const totalWords = satWords.length;

  // Count wrong words per bank
  const bankAnalysis: { id: string; name: string; icon: string; total: number; wrong: number; learned: number; wrongRate: number }[] = [];
  for (const [bankId, ids] of Object.entries(BANK_WORD_IDS)) {
    const wrongInBank = ids.filter(id => user.wrongWords.includes(id)).length;
    const learnedInBank = ids.filter(id => user.learnedWords.includes(id)).length;
    const rate = learnedInBank > 0 ? wrongInBank / learnedInBank : 0;
    bankAnalysis.push({
      id: bankId,
      name: BANK_NAMES[bankId] || bankId,
      icon: BANK_ICONS[bankId] || '',
      total: ids.length,
      wrong: wrongInBank,
      learned: learnedInBank,
      wrongRate: rate,
    });
  }

  // Find weakest bank (highest wrong rate, at least some activity)
  const activeBanks = bankAnalysis.filter(b => b.learned > 0);
  const weakest = activeBanks.length > 0
    ? activeBanks.reduce((a, b) => a.wrongRate > b.wrongRate ? a : b)
    : bankAnalysis[0];

  // Find strongest bank
  const strongest = activeBanks.length > 1
    ? activeBanks.filter(b => b.id !== weakest.id).reduce((a, b) => a.wrongRate < b.wrongRate ? a : b)
    : null;

  // Find unstarted bank with lowest difficulty
  const unstarted = bankAnalysis.find(b => b.learned === 0);

  // Recent activity (last 7 days)
  const recentDays = user.dailyStats.filter(s => {
    const diff = (Date.now() - new Date(s.date).getTime()) / 86400000;
    return diff <= 7;
  });
  const avgDaily = recentDays.length > 0
    ? Math.round(recentDays.reduce((sum, s) => sum + s.wordsLearned, 0) / recentDays.length)
    : 0;

  // Quiz accuracy
  const quizStats = recentDays.filter(s => s.quizTotal > 0);
  const quizAccuracy = quizStats.length > 0
    ? Math.round(quizStats.reduce((sum, s) => sum + s.quizCorrect / s.quizTotal, 0) / quizStats.length * 100)
    : 0;

  // Generate recommendations
  const tips: string[] = [];
  let recommendedBank = '';
  let recommendedGoal = user.dailyGoal || 20;

  if (totalLearned === 0) {
    tips.push('刚开始学习，建议从「基础保底词」开始，每天背 15-20 个单词。');
    recommendedBank = 'basic';
    recommendedGoal = 15;
  } else if (totalWrong > totalLearned * 0.4) {
    tips.push(`错题率较高（${Math.round(totalWrong / totalLearned * 100)}%），建议降低每日目标，先巩固已学单词。`);
    recommendedGoal = Math.max(10, Math.round(recommendedGoal * 0.7));
    recommendedBank = weakest.id;
    tips.push(`推荐复习「${weakest.name}」，这个题库的错误率最高。`);
  } else if (weakest.wrongRate > 0.2) {
    tips.push(`你在「${weakest.name}」的错误率较高，建议重点突破。`);
    recommendedBank = weakest.id;
  } else if (unstarted) {
    tips.push(`你已经掌握了${totalLearned}个词，可以尝试「${unstarted.name}」了！`);
    recommendedBank = unstarted.id;
  } else if (strongest) {
    tips.push(`「${strongest.name}」掌握得不错，继续保持！`);
    recommendedBank = weakest.id;
  }

  if (avgDaily > 0 && avgDaily < 10) {
    tips.push('最近每天学习不到 10 个词，试试增加到 15 个？');
    recommendedGoal = Math.max(recommendedGoal, 15);
  } else if (avgDaily >= 20 && totalWrong < totalLearned * 0.15) {
    tips.push('学习状态很好！可以适当提高目标挑战自己。');
    recommendedGoal = Math.min(40, recommendedGoal + 5);
  }

  if (quizAccuracy > 0 && quizAccuracy < 60) {
    tips.push(`刷题正确率 ${quizAccuracy}%，建议多背单词再刷题。`);
  } else if (quizAccuracy >= 80) {
    tips.push(`刷题正确率 ${quizAccuracy}%，非常棒！`);
  }

  // Get specific weak words to review
  const weakWords = user.wrongWords
    .slice(-5)
    .map(id => satWords.find(w => w.id === id))
    .filter(Boolean)
    .map(w => w!.word);

  return {
    bankAnalysis,
    weakest,
    strongest,
    unstarted,
    avgDaily,
    quizAccuracy,
    tips,
    recommendedBank,
    recommendedGoal,
    weakWords,
    totalLearned,
    totalWrong,
    totalWords,
  };
}

export default function Home({ user, updateUser, onNavigate }: Props) {
  const today = getToday();
  const todayStat = user.dailyStats.find(s => s.date === today);
  const todayWords = todayStat?.wordsLearned || 0;
  const dailyGoal = user.dailyGoal || 20;
  const progress = Math.min((todayWords / dailyGoal) * 100, 100);
  const totalLearned = user.learnedWords.length;
  const totalWords = satWords.length;
  const totalProgress = Math.round((totalLearned / totalWords) * 100);
  const selectedBank = (user as any).selectedBank as string | undefined;

  const [showGoalModal, setShowGoalModal] = useState(false);
  const [goalInput, setGoalInput] = useState(String(dailyGoal));
  const [timeGoalInput, setTimeGoalInput] = useState(String(user.dailyTimeGoal || 0));
  const [showAI, setShowAI] = useState(true);
  const [showMore, setShowMore] = useState(false);
  const dueCount = getDueWordIds(user, satWords.map(w => w.id)).length;
  const tomorrow = addDays(today, 1);
  const riskyCount = Object.values(user.wordMemory || {}).filter(m => m && m.due <= tomorrow).length;
  const streak = computeStreak(user);
  const examDays = daysToExam(user);
  const streakRewardDue = [7, 30, 100].filter(n => streak >= n && !(user.streakRewards || []).includes(n));

  // Daily Review state
  const [showReview, setShowReview] = useState(false);
  const [reviewIndex, setReviewIndex] = useState(0);
  const [reviewSelected, setReviewSelected] = useState<string | null>(null);
  const [reviewScore, setReviewScore] = useState(0);
  const [reviewKey, setReviewKey] = useState(0);
  const [reviewWrongIds, setReviewWrongIds] = useState<number[]>([]);
  const [reviewSynced, setReviewSynced] = useState(false);

  const todayStudyMin = user.todayStudyMinutes || 0;
  const timeGoal = user.dailyTimeGoal || 0;
  const todayLearnedCount = (user.todayLearnedWords || []).length;

  const reviewQuestions = useMemo(() => {
    if (!showReview || todayLearnedCount < 3) return [];
    const wordMap = new Map(satWords.map(w => [w.id, w]));
    const todayWords = (user.todayLearnedWords || [])
      .map(id => wordMap.get(id))
      .filter(Boolean) as typeof satWords;
    if (todayWords.length < 3) return [];
    const shuffled = [...todayWords].sort(() => Math.random() - 0.5);
    const selected = shuffled.slice(0, Math.min(10, todayWords.length));
    return selected.map(word => {
      const wrongOptions = satWords
        .filter(w => w.id !== word.id)
        .sort(() => Math.random() - 0.5)
        .slice(0, 3)
        .map(w => w.meaning);
      const options = [...wrongOptions, word.meaning].sort(() => Math.random() - 0.5);
      return { wordId: word.id, word: word.word, correctAnswer: word.meaning, options };
    });
  }, [showReview, user.todayLearnedWords, reviewKey]);

  // When review finishes, add wrong words to wrongWords (wrong book)
  useEffect(() => {
    if (!showReview || reviewIndex < reviewQuestions.length || reviewQuestions.length === 0 || reviewSynced) return;
    if (reviewWrongIds.length === 0) { setReviewSynced(true); return; }
    const newWrong = reviewWrongIds.filter(id => !user.wrongWords.includes(id));
    if (newWrong.length > 0) {
      updateUser({ ...user, wrongWords: [...user.wrongWords, ...newWrong] });
    }
    setReviewSynced(true);
  }, [reviewIndex, reviewQuestions.length, reviewWrongIds, reviewSynced, showReview]);

  const analysis = analyzeUser(user);

  // Daily reset: clear todayLearnedWords and todayStudyMinutes when date changes
  useEffect(() => {
    if (user.lastStudyDate !== today) {
      updateUser({ ...user, todayLearnedWords: [], todayStudyMinutes: 0, lastStudyDate: today });
    }
  }, []);

  const saveGoal = () => {
    const val = Math.max(5, Math.min(100, parseInt(goalInput) || 20));
    const timeVal = Math.max(0, Math.min(180, parseInt(timeGoalInput) || 0));
    updateUser({ ...user, dailyGoal: val, dailyTimeGoal: timeVal });
    setShowGoalModal(false);
  };

  const applyRecommendation = () => {
    if (analysis.recommendedBank) {
      const updated = { ...user, dailyGoal: analysis.recommendedGoal } as any;
      updated.selectedBank = analysis.recommendedBank;
      updateUser(updated);
    }
  };

  const claimStreakRewards = () => {
    if (streakRewardDue.length === 0) return;
    const best = Math.max(...streakRewardDue);
    const bonus = best === 7 ? 30 : best === 30 ? 100 : 300;
    updateUser({ ...user, coins: user.coins + bonus, streakRewards: [...(user.streakRewards || []), ...streakRewardDue] });
  };

  return (
    <div className="space-y-4 animate-fade-in">
      {/* Hero Welcome */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-blue-500 via-indigo-500 to-purple-600 p-5 text-white">
        <div className="absolute -top-6 -right-6 w-28 h-28 bg-white/10 rounded-full" />
        <div className="absolute -bottom-8 -left-8 w-32 h-32 bg-white/5 rounded-full" />
        <div className="relative z-10">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-10 h-10 rounded-full bg-white/20 flex items-center justify-center text-lg font-bold backdrop-blur-sm">
              {user.username[0].toUpperCase()}
            </div>
            <div>
              <h2 className="text-lg font-bold">你好，{user.username}</h2>
              <p className="text-blue-100 text-xs">今天也要加油哦！</p>
            </div>
          </div>

          {/* Daily progress */}
          <div className="mt-3 bg-white/15 backdrop-blur-sm rounded-xl p-3">
            <div className="flex justify-between text-sm mb-2">
              <span className="text-blue-100">今日进度</span>
              <button onClick={() => { setGoalInput(String(dailyGoal)); setShowGoalModal(true); }}
                className="font-semibold flex items-center gap-1 hover:underline">
                {todayWords}/{dailyGoal} 词
                <Icon name="settings" className="text-[10px] opacity-70" />
              </button>
            </div>
            <div className="w-full bg-white/20 rounded-full h-2.5">
              <div className="bg-white rounded-full h-2.5 transition-all duration-700 ease-out"
                style={{ width: `${progress}%` }} />
            </div>
            {progress >= 100 && <p className="text-xs text-yellow-200 mt-1.5"><Icon name="party" /> 今日目标已完成！</p>}
            {timeGoal > 0 && (
              <div className="mt-2">
                <div className="flex justify-between text-sm mb-1">
                  <span className="text-blue-100">学习时间</span>
                  <button onClick={() => { setTimeGoalInput(String(timeGoal)); setShowGoalModal(true); }}
                    className="font-semibold flex items-center gap-1 hover:underline">
                    {todayStudyMin}/{timeGoal} 分钟
                    <Icon name="settings" className="text-[10px] opacity-70" />
                  </button>
                </div>
                <div className="w-full bg-white/20 rounded-full h-2">
                  <div className="bg-emerald-300 rounded-full h-2 transition-all duration-700 ease-out"
                    style={{ width: `${Math.min(100, (todayStudyMin / timeGoal) * 100)}%` }} />
                </div>
              </div>
            )}
            {timeGoal === 0 && (
              <button onClick={() => { setTimeGoalInput('30'); setShowGoalModal(true); }}
                className="mt-2 text-xs text-blue-200 hover:text-white underline">+ 设定时间目标</button>
            )}
          </div>
        </div>
      </div>

      {/* 聪明复习 / 倒计时 / 连续天数 */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <button onClick={() => onNavigate('smart-review')} className="bg-gradient-to-br from-indigo-500 to-purple-600 text-white rounded-2xl p-4 text-left hover:brightness-110 transition-all">
          <div className="flex items-center justify-between"><span className="text-2xl font-bold">{dueCount}</span><Icon name="brain" className="text-2xl" /></div>
          <p className="text-xs text-indigo-100 mt-1">今日到期复习</p>
          <p className="text-[10px] text-indigo-200 mt-2">在快忘的时候再见 →</p>
        </button>
        <div className="bg-white dark:bg-gray-800 rounded-2xl p-4 border border-gray-100 dark:border-gray-700">
          <div className="flex items-center justify-between"><span className="text-2xl font-bold text-orange-500">{streak}</span><Icon name="flame" className="text-2xl" /></div>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">连续学习天数</p>
          {streakRewardDue.length > 0 ? (
            <button onClick={claimStreakRewards} className="mt-2 text-[11px] text-green-600 dark:text-green-400 font-medium"><Icon name="gift" /> 领取连续奖励</button>
          ) : (
            <p className="text-[10px] text-gray-400 mt-2">断一天不惩罚，继续就好</p>
          )}
        </div>
        <button onClick={() => { sessionStorage.setItem('sat_focus_goal', '1'); onNavigate('profile'); }}
          className="bg-white dark:bg-gray-800 rounded-2xl p-4 border border-gray-100 dark:border-gray-700 text-left hover:border-primary-300 dark:hover:border-primary-600 transition-colors">
          <div className="flex items-center justify-between">
            <span className="text-2xl font-bold text-gray-700 dark:text-gray-200">{examDays === null ? '—' : examDays >= 0 ? examDays : '已过'}</span>
            <Icon name="target" className="text-2xl" />
          </div>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">{examDays === null ? '未设考试日期' : '距离考试还有几天'}</p>
          <span className="mt-2 inline-block text-[11px] text-primary-500 font-medium">
            {user.targetScore ? `目标 ${user.targetScore} 分 · 修改` : '设置目标 →'}
          </span>
        </button>
      </div>

      {/* 遗忘预警 */}
      <button onClick={() => onNavigate('memory-timeline')}
        className="w-full bg-amber-50 dark:bg-amber-950/20 border border-amber-100 dark:border-amber-900/40 rounded-2xl p-3.5 flex items-center gap-3 text-left hover:border-amber-300 transition-colors">
        <span className="text-amber-500 text-xl"><Icon name="alarm" /></span>
        <span className="flex-1">
          <span className="block text-sm font-medium text-gray-700 dark:text-gray-200">明天最容易忘的 {riskyCount} 个词</span>
          <span className="block text-[11px] text-gray-400 mt-0.5">摊开看看算法为什么安排这些复习</span>
        </span>
        <span className="text-xs text-amber-600 dark:text-amber-400">查看时间轴 →</span>
      </button>

      {/* 待验证提醒 */}
      {(user.proofQueue?.length || 0) > 0 && (
        <button onClick={() => onNavigate('proof')} className="w-full bg-gradient-to-r from-amber-400 to-orange-500 text-white rounded-2xl p-3.5 flex items-center gap-3 text-left">
          <Icon name="clipboard" className="text-xl" />
          <span className="flex-1">
            <span className="block text-sm font-medium">还有 {user.proofQueue!.length} 个词没验证</span>
            <span className="block text-[11px] text-amber-100 mt-0.5">答对验证题，才算真会、才拿金币</span>
          </span>
          <span className="text-xs">去做题 →</span>
        </button>
      )}

      {/* 更多功能：默认收起，避免首屏入口过载；手机端改为换行网格，无需横滑 */}
      <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 overflow-hidden">
        <button onClick={() => setShowMore(!showMore)} className="w-full px-4 py-3 flex items-center justify-between text-left">
          <span className="flex items-center gap-2 text-sm font-medium text-gray-700 dark:text-gray-200">
            <Icon name="library" /> 更多功能
            <span className="text-[11px] font-normal text-gray-400">听写 · 故事 · 陪练 · 报告 等</span>
          </span>
          <span className="text-xs text-gray-400">{showMore ? '收起 ▲' : '展开 ▼'}</span>
        </button>
        {showMore && (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 px-4 pb-4 animate-fade-in">
            {[
              { key: 'synonym' as Page, icon: 'search', label: '近义词辨析' },
              { key: 'dictation' as Page, icon: 'pen', label: '听写拼写' },
              { key: 'story' as Page, icon: 'book', label: '语境故事' },
              { key: 'ai-chat' as Page, icon: 'message', label: '对话陪练' },
              { key: 'report' as Page, icon: 'chart', label: '学习报告' },
              { key: 'custom-bank' as Page, icon: 'notebook', label: '我的词本' },
              { key: 'daily-pass' as Page, icon: 'rocket', label: '每日通关' },
              { key: 'word-hunt' as Page, icon: 'camera', label: '单词寻宝' },
              { key: 'kid-teacher' as Page, icon: 'pen', label: '我来出题' },
              { key: 'memory-timeline' as Page, icon: 'clock', label: '记忆时间轴' },
              { key: 'leaderboard' as Page, icon: 'trophy', label: '学习排行榜' },
            ].map(item => (
              <button key={item.key} onClick={() => onNavigate(item.key)}
                className="flex items-center gap-2 bg-gray-50 dark:bg-gray-700/50 rounded-xl px-3 py-2.5 text-xs text-gray-700 dark:text-gray-200 hover:bg-primary-50 dark:hover:bg-primary-900/20 transition-colors text-left">
                <Icon name={item.icon} className="text-primary-500 shrink-0" /> <span className="truncate">{item.label}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Daily Review */}
      <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm overflow-hidden">
        <div className="px-4 py-3 flex items-center justify-between cursor-pointer"
          onClick={() => { if (todayLearnedCount >= 3) setShowReview(!showReview); }}>
          <div className="flex items-center gap-2">
            <Icon name="clipboard" className="text-lg" />
            <span className="font-semibold text-sm text-gray-700 dark:text-gray-200">每日回顾</span>
            <span className="text-xs text-gray-400">今日已学 {todayLearnedCount} 词</span>
          </div>
          {todayLearnedCount >= 3 && (
            <span className="text-xs text-primary-500 font-medium">{showReview ? '收起 ▲' : '开始 →'}</span>
          )}
        </div>

        {showReview && todayLearnedCount >= 3 && (
          <div className="px-4 pb-4 animate-fade-in">
            {reviewQuestions.length === 0 ? (
              <p className="text-xs text-gray-400 text-center py-4">准备中...</p>
            ) : reviewIndex >= reviewQuestions.length ? (
              /* Results */
              <div className="text-center py-4 space-y-3">
                <div className="text-4xl">{reviewScore >= reviewQuestions.length * 0.8 ? <Icon name='party' /> : reviewScore >= reviewQuestions.length * 0.5 ? <Icon name='smile' /> : <Icon name='dumbbell' />}</div>
                <p className="text-sm font-medium text-gray-700 dark:text-gray-200">
                  测试完成！掌握 {reviewScore}/{reviewQuestions.length} 个词
                </p>
                <p className="text-xs text-gray-400">
                  {reviewScore >= reviewQuestions.length * 0.8 ? '太棒了，当天学的词都掌握得很扎实！' : reviewScore >= reviewQuestions.length * 0.5 ? '掌握得不错，再巩固一下错词！' : '还没掌握好，错词已加入错题本，快去复习！'}
                </p>
                {reviewWrongIds.length > 0 && (
                  <div className="text-left bg-red-50 dark:bg-red-900/20 rounded-xl p-3">
                    <p className="text-xs font-medium text-red-500 mb-1.5">
                      <Icon name="warning" /> 未掌握 {reviewWrongIds.length} 个词（已加入错题本）：
                    </p>
                    <div className="flex flex-wrap gap-1">
                      {reviewWrongIds.map(id => {
                        const w = satWords.find(x => x.id === id);
                        return w ? (
                          <span key={id} className="text-[10px] bg-white dark:bg-gray-800 text-red-500 px-2 py-0.5 rounded-full">{w.word}</span>
                        ) : null;
                      })}
                    </div>
                  </div>
                )}
                <button onClick={() => { setShowReview(false); setReviewIndex(0); setReviewScore(0); setReviewSelected(null); setReviewWrongIds([]); setReviewSynced(false); setReviewKey(k => k + 1); }}
                  className="text-xs text-primary-500 font-medium hover:underline">再来一次 ↻</button>
              </div>
            ) : (
              /* Question */
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-gray-400">{reviewIndex + 1} / {reviewQuestions.length}</span>
                  <span className="text-xs text-green-500 font-medium"><Icon name="check" /> {reviewScore}</span>
                </div>
                <p className="text-lg font-bold text-gray-800 dark:text-gray-100">{reviewQuestions[reviewIndex].word}</p>
                <div className="space-y-2">
                  {reviewQuestions[reviewIndex].options.map((opt, oi) => {
                    const isSelected = reviewSelected === opt;
                    const isCorrect = opt === reviewQuestions[reviewIndex].correctAnswer;
                    const showResult = reviewSelected !== null;
                    let cls = 'w-full text-left p-3 rounded-xl text-sm transition-all border ';
                    if (!showResult) {
                      cls += 'bg-gray-50 dark:bg-gray-700/50 border-gray-200 dark:border-gray-600 hover:bg-gray-100 dark:hover:bg-gray-700 active:scale-[0.98]';
                    } else if (isCorrect) {
                      cls += 'bg-green-50 dark:bg-green-900/30 border-green-300 dark:border-green-700 text-green-700 dark:text-green-300';
                    } else if (isSelected) {
                      cls += 'bg-red-50 dark:bg-red-900/30 border-red-300 dark:border-red-700 text-red-700 dark:text-red-300';
                    } else {
                      cls += 'bg-gray-50 dark:bg-gray-700/50 border-gray-200 dark:border-gray-600 opacity-50';
                    }
                    return (
                      <button key={oi} className={cls} disabled={reviewSelected !== null}
                        onClick={() => {
                          setReviewSelected(opt);
                          if (isCorrect) {
                            setReviewScore(reviewScore + 1);
                          } else {
                            setReviewWrongIds(prev => prev.includes(reviewQuestions[reviewIndex].wordId) ? prev : [...prev, reviewQuestions[reviewIndex].wordId]);
                          }
                        }}>
                        {opt}
                      </button>
                    );
                  })}
                </div>
                {reviewSelected !== null && (
                  <button onClick={() => { setReviewIndex(reviewIndex + 1); setReviewSelected(null); }}
                    className="w-full py-2.5 bg-primary-500 text-white rounded-xl text-sm font-medium hover:bg-primary-600 active:scale-[0.98] transition-all">
                    {reviewIndex + 1 >= reviewQuestions.length ? '查看结果 →' : '下一题 →'}
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {showReview && todayLearnedCount < 3 && (
          <div className="px-4 pb-4">
            <p className="text-xs text-gray-400 text-center py-2">今天至少学 3 个新词才能开启回顾哦</p>
          </div>
        )}
      </div>

      {/* Stats Row */}
      <div className="grid grid-cols-4 gap-2">
        {[
          { val: totalLearned, label: '已学', color: 'text-blue-500' },
          { val: totalWords - totalLearned, label: '未学', color: 'text-orange-500' },
          { val: user.wrongWords.length, label: '错题', color: 'text-red-500' },
          { val: user.coins, label: '英语币', color: 'text-yellow-500' },
        ].map(s => (
          <div key={s.label} className="bg-white dark:bg-gray-800 rounded-xl p-2.5 text-center shadow-sm">
            <div className={`text-lg font-bold ${s.color}`}>{s.val}</div>
            <div className="text-[10px] text-gray-400">{s.label}</div>
          </div>
        ))}
      </div>

      {/* Current Bank */}
      {selectedBank && (
        <div className="bg-gradient-to-r from-indigo-50 to-purple-50 dark:from-indigo-900/20 dark:to-purple-900/20 rounded-xl p-3 border border-indigo-100 dark:border-indigo-800">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[10px] text-indigo-400 font-medium uppercase tracking-wide">当前题库</p>
              <p className="text-sm font-semibold text-gray-700 dark:text-gray-200">{BANK_NAMES[selectedBank] || '全部'}</p>
            </div>
            <button onClick={() => onNavigate('question-bank')} className="text-xs text-indigo-500 font-medium">切换 →</button>
          </div>
        </div>
      )}

      {/* AI Assistant */}
      {showAI && (
        <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm overflow-hidden">
          <div className="bg-gradient-to-r from-cyan-500 to-blue-500 px-4 py-2.5 flex items-center justify-between">
            <div className="flex items-center gap-2 text-white">
              <Icon name="bot" className="text-lg" />
              <span className="text-sm font-semibold">AI 学习助手</span>
            </div>
            <button onClick={() => setShowAI(false)} className="text-white/60 hover:text-white text-xs">收起 <Icon name="x" /></button>
          </div>

          <div className="p-4 space-y-3">
            {/* Performance summary */}
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="bg-green-50 dark:bg-green-900/20 rounded-lg p-2">
                <div className="text-sm font-bold text-green-600 dark:text-green-400">
                  {analysis.strongest ? analysis.strongest.icon : '—'}
                </div>
                <div className="text-[10px] text-green-500 mt-0.5">
                  {analysis.strongest ? `擅长 ${analysis.strongest.name}` : '背 3 个词后显示'}
                </div>
              </div>
              <div className="bg-red-50 dark:bg-red-900/20 rounded-lg p-2">
                <div className="text-sm font-bold text-red-600 dark:text-red-400">
                  {analysis.weakest.icon}
                </div>
                <div className="text-[10px] text-red-500 mt-0.5">
                  薄弱 {analysis.weakest.name}
                </div>
              </div>
              <div className="bg-blue-50 dark:bg-blue-900/20 rounded-lg p-2">
                <div className="text-sm font-bold text-blue-600 dark:text-blue-400">
                  {analysis.avgDaily > 0 ? analysis.avgDaily : '—'}
                </div>
                <div className="text-[10px] text-blue-500 mt-0.5">日均学习</div>
              </div>
            </div>

            {/* Tips */}
            <div className="space-y-1.5">
              {analysis.tips.slice(0, 3).map((tip, i) => (
                <div key={i} className="flex gap-2 text-xs text-gray-600 dark:text-gray-300">
                  <Icon name="lightbulb" className="shrink-0" />
                  <span>{tip}</span>
                </div>
              ))}
            </div>

            {/* Weak words preview */}
            {analysis.weakWords.length > 0 && (
              <div>
                <p className="text-[10px] text-gray-400 mb-1">需要重点复习的词：</p>
                <div className="flex flex-wrap gap-1">
                  {analysis.weakWords.map(w => (
                    <span key={w} className="text-[10px] bg-red-50 dark:bg-red-900/20 text-red-500 px-2 py-0.5 rounded-full">{w}</span>
                  ))}
                </div>
              </div>
            )}

            {/* Action buttons */}
            <div className="flex gap-2 pt-1">
              {analysis.recommendedBank && (
                <button onClick={applyRecommendation}
                  className="flex-1 text-xs bg-gradient-to-r from-cyan-500 to-blue-500 text-white py-2 rounded-lg font-medium hover:opacity-90 active:scale-[0.98] transition-all">
                  采纳建议 →
                </button>
              )}
              <button onClick={() => onNavigate('wrong')}
                className="flex-1 text-xs bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 py-2 rounded-lg font-medium">
                去错题本
              </button>
            </div>
          </div>
        </div>
      )}

      {!showAI && (
        <button onClick={() => setShowAI(true)}
          className="w-full bg-white dark:bg-gray-800 rounded-xl p-3 shadow-sm flex items-center gap-2 text-sm text-gray-500">
          <Icon name="bot" /> AI 学习助手（点击展开）
        </button>
      )}

      {/* Voice learn */}
      <button onClick={() => onNavigate('voice-learn')}
        className="w-full relative overflow-hidden bg-gradient-to-r from-sky-500 to-indigo-500 rounded-2xl p-4 text-left text-white hover:shadow-lg transition-all active:scale-[0.98]">
        <div className="flex items-center justify-between relative z-10">
          <div>
            <div className="flex items-center gap-2">
              <Icon name="mic-vocal" className="text-lg" />
              <h3 className="font-semibold text-sm">语音背词</h3>
            </div>
            <p className="text-xs text-sky-100 mt-1">听音想意思 · 看中文把单词读出来</p>
          </div>
          <div className="bg-white/20 backdrop-blur-sm px-3 py-1.5 rounded-lg text-xs font-medium">开始 →</div>
        </div>
      </button>

      {/* Listen Review Banner */}
      <button onClick={() => onNavigate('listen-review')}
        className="w-full relative overflow-hidden bg-gradient-to-r from-amber-400 to-orange-500 rounded-2xl p-4 text-left text-white hover:shadow-lg transition-all active:scale-[0.98]">
        <div className="absolute -top-4 -right-4 w-20 h-20 bg-white/10 rounded-full" />
        <div className="flex items-center justify-between relative z-10">
          <div>
            <div className="flex items-center gap-2">
              <Icon name="volume" className="text-lg" />
              <h3 className="font-semibold text-sm">听复习单词</h3>
            </div>
            <p className="text-xs text-amber-100 mt-1">反复朗读错题单词 · 磨耳朵记忆</p>
          </div>
          <div className="bg-white/20 backdrop-blur-sm px-3 py-1.5 rounded-lg text-xs font-medium">开始 →</div>
        </div>
      </button>

      {/* Quick Actions */}
      <div className="grid grid-cols-2 gap-2.5">
        <button onClick={() => onNavigate('learn')}
          className="group relative overflow-hidden bg-white dark:bg-gray-800 rounded-2xl p-4 shadow-sm hover:shadow-md transition-all active:scale-[0.97] text-left">
          <div className="absolute top-0 right-0 w-16 h-16 bg-blue-50 dark:bg-blue-900/20 rounded-bl-3xl" />
          <Icon name="book" className="text-2xl relative z-10" />
          <h3 className="font-semibold text-gray-700 dark:text-gray-200 mt-2 text-sm">背单词</h3>
          <p className="text-[10px] text-gray-400 mt-0.5">继续学习 SAT 词汇</p>
        </button>
        <button onClick={() => onNavigate('quiz')}
          className="group relative overflow-hidden bg-white dark:bg-gray-800 rounded-2xl p-4 shadow-sm hover:shadow-md transition-all active:scale-[0.97] text-left">
          <div className="absolute top-0 right-0 w-16 h-16 bg-green-50 dark:bg-green-900/20 rounded-bl-3xl" />
          <Icon name="pen" className="text-2xl relative z-10" />
          <h3 className="font-semibold text-gray-700 dark:text-gray-200 mt-2 text-sm">刷题</h3>
          <p className="text-[10px] text-gray-400 mt-0.5">4种题型综合练习</p>
        </button>
        <button onClick={() => onNavigate('wrong')}
          className="group relative overflow-hidden bg-white dark:bg-gray-800 rounded-2xl p-4 shadow-sm hover:shadow-md transition-all active:scale-[0.97] text-left">
          <div className="absolute top-0 right-0 w-16 h-16 bg-red-50 dark:bg-red-900/20 rounded-bl-3xl" />
          <Icon name="clipboard" className="text-2xl relative z-10" />
          <h3 className="font-semibold text-gray-700 dark:text-gray-200 mt-2 text-sm">错题本</h3>
          <p className="text-[10px] text-gray-400 mt-0.5">{user.wrongWords.length > 0 ? `${user.wrongWords.length} 个待复习` : '暂无错题'}</p>
        </button>
        <button onClick={() => onNavigate('pet')}
          className="group relative overflow-hidden bg-white dark:bg-gray-800 rounded-2xl p-4 shadow-sm hover:shadow-md transition-all active:scale-[0.97] text-left">
          <div className="absolute top-0 right-0 w-16 h-16 bg-amber-50 dark:bg-amber-900/20 rounded-bl-3xl" />
          <Icon name="paw" className="text-2xl relative z-10" />
          <h3 className="font-semibold text-gray-700 dark:text-gray-200 mt-2 text-sm">我的宠物</h3>
          <p className="text-[10px] text-gray-400 mt-0.5">喂养你的小伙伴</p>
        </button>
      </div>

      {/* Exam Banner */}
      <button onClick={() => onNavigate('exam')}
        className="w-full relative overflow-hidden bg-gradient-to-r from-emerald-500 to-teal-500 rounded-2xl p-4 text-left text-white hover:shadow-lg transition-all active:scale-[0.98]">
        <div className="absolute -top-4 -right-4 w-20 h-20 bg-white/10 rounded-full" />
        <div className="flex items-center justify-between relative z-10">
          <div>
            <div className="flex items-center gap-2">
              <Icon name="target" className="text-lg" />
              <h3 className="font-semibold text-sm">限时挑战</h3>
            </div>
            <p className="text-xs text-emerald-100 mt-1">20道题 · 全对获得40英语币</p>
          </div>
          <div className="bg-white/20 backdrop-blur-sm px-3 py-1.5 rounded-lg text-xs font-medium">开始 →</div>
        </div>
      </button>

      {/* Overall Progress */}
      <div className="bg-white dark:bg-gray-800 rounded-2xl p-4 shadow-sm">
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-semibold text-gray-700 dark:text-gray-200 text-sm">总体进度</h3>
          <span className="text-xs font-medium text-primary-500">{totalProgress}%</span>
        </div>
        <div className="w-full bg-gray-100 dark:bg-gray-700 rounded-full h-3">
          <div className="bg-gradient-to-r from-blue-400 via-indigo-500 to-purple-500 rounded-full h-3 transition-all duration-700"
            style={{ width: `${totalProgress}%` }} />
        </div>
        <div className="flex justify-between text-[10px] text-gray-400 mt-1.5">
          <span>已掌握 {totalLearned} 词</span>
          <span>共 {totalWords} 词</span>
        </div>
      </div>

      {/* Goal Setting Modal */}
      {showGoalModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 backdrop-blur-sm p-4"
          onClick={() => setShowGoalModal(false)}>
          <div className="bg-white dark:bg-gray-800 rounded-2xl p-5 w-full max-w-xs shadow-2xl"
            onClick={e => e.stopPropagation()}>
            <h3 className="text-base font-bold text-gray-800 dark:text-gray-100 mb-3">设定每日目标</h3>

            {/* Word Goal */}
            <div className="mb-4">
              <p className="text-xs text-gray-500 dark:text-gray-400 mb-2 font-medium"><Icon name="book" /> 单词目标</p>
              <div className="flex gap-2 mb-2">
                {[10, 15, 20, 30, 40].map(n => (
                  <button key={n} onClick={() => setGoalInput(String(n))}
                    className={`flex-1 py-2 rounded-lg text-sm font-medium transition-colors ${
                      goalInput === String(n)
                        ? 'bg-primary-500 text-white'
                        : 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300'
                    }`}>
                    {n}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs text-gray-400">自定义：</span>
                <input type="number" min={5} max={100} value={goalInput}
                  onChange={e => setGoalInput(e.target.value)}
                  className="flex-1 px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-800 dark:text-gray-100 text-sm focus:outline-none focus:ring-2 focus:ring-primary-400" />
                <span className="text-xs text-gray-400">词/天</span>
              </div>
            </div>

            {/* Time Goal */}
            <div className="mb-4">
              <p className="text-xs text-gray-500 dark:text-gray-400 mb-2 font-medium"><Icon name="clock" /> 时间目标</p>
              <div className="flex gap-2 mb-2">
                {[15, 30, 45, 60, 90].map(n => (
                  <button key={n} onClick={() => setTimeGoalInput(String(n))}
                    className={`flex-1 py-2 rounded-lg text-sm font-medium transition-colors ${
                      timeGoalInput === String(n)
                        ? 'bg-emerald-500 text-white'
                        : 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300'
                    }`}>
                    {n}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs text-gray-400">自定义：</span>
                <input type="number" min={0} max={180} value={timeGoalInput}
                  onChange={e => setTimeGoalInput(e.target.value)}
                  className="flex-1 px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-800 dark:text-gray-100 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-400" />
                <span className="text-xs text-gray-400">分钟/天</span>
              </div>
            </div>

            <div className="flex gap-2">
              <button onClick={() => setShowGoalModal(false)}
                className="flex-1 py-2.5 rounded-xl text-sm font-medium bg-gray-100 dark:bg-gray-700 text-gray-500">取消</button>
              <button onClick={saveGoal}
                className="flex-1 py-2.5 rounded-xl text-sm font-medium bg-primary-500 text-white hover:bg-primary-600">确定</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
