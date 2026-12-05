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

const AI_MODULES: { key: Page; icon: string; label: string; tip: string }[] = [
  { key: 'ai-chat', icon: 'message', label: '对话陪练', tip: '用英语聊，AI 陪练' },
  { key: 'story', icon: 'book', label: '语境故事', tip: '把生词写进故事里' },
  { key: 'synonym', icon: 'search', label: '近义词辨析', tip: '易混词一眼分清' },
  { key: 'dictation', icon: 'pen', label: '听写拼写', tip: '听音写出正确拼写' },
  { key: 'kid-teacher', icon: 'pen', label: '我来出题', tip: '自己出题考自己' },
  { key: 'word-hunt', icon: 'camera', label: '单词寻宝', tip: '拍照寻宝记词' },
];

const REINFORCE: { key: Page; icon: string; label: string }[] = [
  { key: 'daily-pass', icon: 'rocket', label: '每日通关' },
  { key: 'custom-bank', icon: 'notebook', label: '我的词本' },
  { key: 'report', icon: 'chart', label: '学习报告' },
  { key: 'memory-timeline', icon: 'clock', label: '记忆时间轴' },
  { key: 'leaderboard', icon: 'trophy', label: '学习排行榜' },
  { key: 'pet', icon: 'paw', label: '我的宠物' },
];

// Analyze user performance and generate AI recommendations
function analyzeUser(user: User) {
  const totalLearned = user.learnedWords.length;
  const totalWrong = user.wrongWords.length;
  const totalWords = satWords.length;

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

  const activeBanks = bankAnalysis.filter(b => b.learned > 0);
  const weakest = activeBanks.length > 0
    ? activeBanks.reduce((a, b) => a.wrongRate > b.wrongRate ? a : b)
    : bankAnalysis[0];

  const strongest = activeBanks.length > 1
    ? activeBanks.filter(b => b.id !== weakest.id).reduce((a, b) => a.wrongRate < b.wrongRate ? a : b)
    : null;

  const unstarted = bankAnalysis.find(b => b.learned === 0);

  const recentDays = user.dailyStats.filter(s => {
    const diff = (Date.now() - new Date(s.date).getTime()) / 86400000;
    return diff <= 7;
  });
  const avgDaily = recentDays.length > 0
    ? Math.round(recentDays.reduce((sum, s) => sum + s.wordsLearned, 0) / recentDays.length)
    : 0;

  const quizStats = recentDays.filter(s => s.quizTotal > 0);
  const quizAccuracy = quizStats.length > 0
    ? Math.round(quizStats.reduce((sum, s) => sum + s.quizCorrect / s.quizTotal, 0) / quizStats.length * 100)
    : 0;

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

function SectionLabel({ tag, title }: { tag: string; title: string }) {
  return (
    <div className="flex items-baseline gap-2 mb-2.5 px-0.5">
      <span className="text-[10px] font-semibold tracking-[0.18em] text-cyan-600/80 dark:text-cyan-400/80 uppercase">{tag}</span>
      <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-200">{title}</h3>
    </div>
  );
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
  const dueCount = getDueWordIds(user, satWords.map(w => w.id)).length;
  const tomorrow = addDays(today, 1);
  const riskyCount = Object.values(user.wordMemory || {}).filter(m => m && m.due <= tomorrow).length;
  const streak = computeStreak(user);
  const examDays = daysToExam(user);
  const streakRewardDue = [7, 30, 100].filter(n => streak >= n && !(user.streakRewards || []).includes(n));
  const proofCount = user.proofQueue?.length || 0;
  const goalDone = todayWords >= dailyGoal;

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
    const todayList = (user.todayLearnedWords || [])
      .map(id => wordMap.get(id))
      .filter(Boolean) as typeof satWords;
    if (todayList.length < 3) return [];
    const shuffled = [...todayList].sort(() => Math.random() - 0.5);
    const selected = shuffled.slice(0, Math.min(10, todayList.length));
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

  type Mission = {
    id: string;
    primary: boolean;
    icon: string;
    title: string;
    desc: string;
    action: () => void;
    cta: string;
  };

  const missions: Mission[] = [];
  if (dueCount > 0) {
    missions.push({
      id: 'due',
      primary: true,
      icon: 'brain',
      title: `到期复习 ${dueCount} 词`,
      desc: '在快忘的时候再见一面',
      action: () => onNavigate('smart-review'),
      cta: '去复习',
    });
  }
  if (proofCount > 0) {
    missions.push({
      id: 'proof',
      primary: missions.length === 0,
      icon: 'clipboard',
      title: `待验证 ${proofCount} 词`,
      desc: '答对验证题，才算真会、才拿金币',
      action: () => onNavigate('proof'),
      cta: '去做题',
    });
  }
  if (riskyCount > 0) {
    missions.push({
      id: 'risky',
      primary: false,
      icon: 'alarm',
      title: `明天易忘 ${riskyCount} 词`,
      desc: '摊开看看算法为什么安排这些复习',
      action: () => onNavigate('memory-timeline'),
      cta: '看时间轴',
    });
  }
  if (!goalDone) {
    missions.push({
      id: 'learn',
      primary: missions.every(m => !m.primary),
      icon: 'book',
      title: `还差 ${Math.max(0, dailyGoal - todayWords)} 词完成今日目标`,
      desc: '打开就能背一会儿，不必一次刷完',
      action: () => onNavigate('learn'),
      cta: '去背词',
    });
  }
  if (todayLearnedCount >= 3) {
    missions.push({
      id: 'review',
      primary: false,
      icon: 'clipboard',
      title: '每日回顾',
      desc: `今日已学 ${todayLearnedCount} 词，测一测掌握了多少`,
      action: () => setShowReview(true),
      cta: '开始回顾',
    });
  }

  // Cap secondary rows so the section stays scannable (primary + up to 2 more)
  const primaryMission = missions.find(m => m.primary) || missions[0];
  const secondaryMissions = missions.filter(m => m !== primaryMission).slice(0, 2);

  const examLabel = examDays === null ? '未设考试' : examDays >= 0 ? `考前 ${examDays} 天` : '考试已过';

  return (
    <div className="home-shell space-y-5 animate-fade-in">
      {/* 1. Status Hero */}
      <div className="home-hero relative overflow-hidden rounded-2xl p-5 text-white">
        <div className="home-hero-grid pointer-events-none absolute inset-0" />
        <div className="pointer-events-none absolute -top-10 -right-8 h-40 w-40 rounded-full bg-cyan-400/15 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-12 -left-10 h-36 w-36 rounded-full bg-sky-500/10 blur-2xl" />
        <div className="relative z-10">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 rounded-full bg-white/10 ring-1 ring-cyan-300/40 flex items-center justify-center text-lg font-bold backdrop-blur-sm">
              {user.username[0].toUpperCase()}
            </div>
            <div>
              <h2 className="text-lg font-bold tracking-tight">你好，{user.username}</h2>
              <p className="text-slate-300 text-xs">今天先看任务，再挑一种方式学一会儿</p>
            </div>
          </div>

          <div className="bg-white/8 backdrop-blur-sm rounded-xl p-3 ring-1 ring-white/10">
            <div className="flex justify-between text-sm mb-2">
              <span className="text-slate-300">今日进度</span>
              <button
                onClick={() => { setGoalInput(String(dailyGoal)); setShowGoalModal(true); }}
                className="font-semibold flex items-center gap-1 hover:text-cyan-200"
              >
                {todayWords}/{dailyGoal} 词
                <Icon name="settings" className="text-[10px] opacity-70" />
              </button>
            </div>
            <div className="w-full bg-white/15 rounded-full h-2.5">
              <div
                className="bg-gradient-to-r from-cyan-300 to-sky-400 rounded-full h-2.5 transition-all duration-700 ease-out"
                style={{ width: `${progress}%` }}
              />
            </div>
            {progress >= 100 && (
              <p className="text-xs text-cyan-200 mt-1.5"><Icon name="party" /> 今日目标已完成！</p>
            )}
            {timeGoal > 0 && (
              <div className="mt-2.5">
                <div className="flex justify-between text-sm mb-1">
                  <span className="text-slate-300">学习时间</span>
                  <button
                    onClick={() => { setTimeGoalInput(String(timeGoal)); setShowGoalModal(true); }}
                    className="font-semibold flex items-center gap-1 hover:text-cyan-200"
                  >
                    {todayStudyMin}/{timeGoal} 分钟
                    <Icon name="settings" className="text-[10px] opacity-70" />
                  </button>
                </div>
                <div className="w-full bg-white/15 rounded-full h-2">
                  <div
                    className="bg-emerald-300/90 rounded-full h-2 transition-all duration-700 ease-out"
                    style={{ width: `${Math.min(100, (todayStudyMin / timeGoal) * 100)}%` }}
                  />
                </div>
              </div>
            )}
            {timeGoal === 0 && (
              <button
                onClick={() => { setTimeGoalInput('30'); setShowGoalModal(true); }}
                className="mt-2 text-xs text-slate-400 hover:text-cyan-200 underline"
              >
                + 设定时间目标
              </button>
            )}
          </div>

          {/* Compact status strip */}
          <div className="mt-3 grid grid-cols-4 gap-1.5">
            <button
              onClick={streakRewardDue.length > 0 ? claimStreakRewards : undefined}
              className="rounded-lg bg-white/5 ring-1 ring-white/10 px-2 py-2 text-center"
            >
              <div className="text-sm font-bold text-orange-300">{streak}</div>
              <div className="text-[9px] text-slate-400 mt-0.5">连续天</div>
              {streakRewardDue.length > 0 && (
                <div className="text-[9px] text-emerald-300 mt-0.5"><Icon name="gift" /> 领奖</div>
              )}
            </button>
            <button
              onClick={() => { sessionStorage.setItem('sat_focus_goal', '1'); onNavigate('profile'); }}
              className="rounded-lg bg-white/5 ring-1 ring-white/10 px-2 py-2 text-center hover:bg-white/10"
            >
              <div className="text-sm font-bold text-sky-200 truncate">
                {examDays === null ? '—' : examDays >= 0 ? examDays : '已过'}
              </div>
              <div className="text-[9px] text-slate-400 mt-0.5 truncate">{examLabel}</div>
            </button>
            <div className="rounded-lg bg-white/5 ring-1 ring-white/10 px-2 py-2 text-center">
              <div className="text-sm font-bold text-cyan-200">{totalLearned}</div>
              <div className="text-[9px] text-slate-400 mt-0.5">已学</div>
            </div>
            <div className="rounded-lg bg-white/5 ring-1 ring-white/10 px-2 py-2 text-center">
              <div className="text-sm font-bold text-amber-200">{user.coins}</div>
              <div className="text-[9px] text-slate-400 mt-0.5">英语币</div>
            </div>
          </div>
        </div>
      </div>

      {/* 2. Today Mission */}
      <section>
        <SectionLabel tag="TODAY" title="今日任务" />
        <div className="space-y-2">
          {primaryMission ? (
            <button
              onClick={primaryMission.action}
              className="home-mission-primary w-full text-left rounded-2xl p-4 flex items-center gap-3 transition-all hover:brightness-110 active:scale-[0.99]"
            >
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-cyan-400/15 text-cyan-300 ring-1 ring-cyan-400/30">
                <Icon name={primaryMission.icon} className="text-xl" />
              </span>
              <span className="flex-1 min-w-0">
                <span className="block text-sm font-semibold text-white">{primaryMission.title}</span>
                <span className="block text-[11px] text-slate-300 mt-0.5">{primaryMission.desc}</span>
              </span>
              <span className="shrink-0 text-xs font-semibold text-cyan-200 bg-cyan-400/15 px-3 py-1.5 rounded-lg ring-1 ring-cyan-400/25">
                {primaryMission.cta} →
              </span>
            </button>
          ) : (
            <div className="home-card rounded-2xl p-4 text-sm text-slate-600 dark:text-slate-300">
              今日任务都清完了，去挑一种 AI 玩法巩固一下吧。
            </div>
          )}

          {secondaryMissions.map(m => (
            <button
              key={m.id}
              onClick={m.action}
              className="home-card w-full text-left rounded-xl px-3.5 py-3 flex items-center gap-3 hover:ring-cyan-400/40 transition-all"
            >
              <Icon name={m.icon} className="text-cyan-600 dark:text-cyan-400 shrink-0" />
              <span className="flex-1 min-w-0">
                <span className="block text-sm font-medium text-slate-700 dark:text-slate-200">{m.title}</span>
                <span className="block text-[11px] text-slate-400 mt-0.5 truncate">{m.desc}</span>
              </span>
              <span className="text-[11px] text-cyan-600 dark:text-cyan-400 shrink-0">{m.cta} →</span>
            </button>
          ))}
        </div>
      </section>

      {/* 3. Core Study */}
      <section>
        <SectionLabel tag="STUDY" title="核心学习" />
        <div className="grid grid-cols-2 gap-2.5">
          {[
            { key: 'learn' as Page, icon: 'book', label: '背单词', tip: '继续学习 SAT 词汇', accent: 'from-sky-500/15 to-transparent' },
            { key: 'voice-learn' as Page, icon: 'mic-vocal', label: '语音背词', tip: '听音想意思 · 读出来', accent: 'from-cyan-500/15 to-transparent' },
            { key: 'quiz' as Page, icon: 'pen', label: '刷题', tip: '4 种题型综合练习', accent: 'from-emerald-500/15 to-transparent' },
            {
              key: 'wrong' as Page,
              icon: 'clipboard',
              label: '错题本',
              tip: user.wrongWords.length > 0 ? `${user.wrongWords.length} 个待复习` : '暂无错题',
              accent: 'from-rose-500/15 to-transparent',
            },
          ].map(item => (
            <button
              key={item.key}
              onClick={() => onNavigate(item.key)}
              className="home-card group relative overflow-hidden rounded-2xl p-4 text-left hover:ring-cyan-400/40 transition-all active:scale-[0.97]"
            >
              <div className={`pointer-events-none absolute inset-0 bg-gradient-to-br ${item.accent}`} />
              <Icon name={item.icon} className="text-xl text-cyan-600 dark:text-cyan-400 relative z-10" />
              <h4 className="relative z-10 mt-2 text-sm font-semibold text-slate-800 dark:text-slate-100">{item.label}</h4>
              <p className="relative z-10 text-[10px] text-slate-400 mt-0.5">{item.tip}</p>
            </button>
          ))}
        </div>
        <div className="mt-2.5 grid grid-cols-3 gap-2">
          {[
            { key: 'listen-review' as Page, icon: 'volume', label: '听复习' },
            { key: 'exam' as Page, icon: 'target', label: '限时挑战' },
            { key: 'question-bank' as Page, icon: 'library', label: '切换题库' },
          ].map(item => (
            <button
              key={item.key}
              onClick={() => onNavigate(item.key)}
              className="home-card rounded-xl px-2 py-2.5 text-center hover:ring-cyan-400/40 transition-colors"
            >
              <Icon name={item.icon} className="text-cyan-600 dark:text-cyan-400 text-sm" />
              <span className="block text-[11px] text-slate-600 dark:text-slate-300 mt-1 truncate">{item.label}</span>
            </button>
          ))}
        </div>
      </section>

      {/* 4. AI Modules */}
      <section>
        <SectionLabel tag="AI LAB" title="AI 能力" />

        <div className="home-card rounded-2xl p-4 mb-2.5 overflow-hidden">
          <div className="flex items-center gap-2 mb-3">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 ring-1 ring-cyan-500/20">
              <Icon name="bot" />
            </span>
            <div>
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">今日 AI 建议</p>
              <p className="text-[10px] text-slate-400">根据你的错题与进度生成</p>
            </div>
          </div>
          {analysis.tips[0] && (
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed flex gap-2">
              <Icon name="lightbulb" className="shrink-0 text-amber-500 mt-0.5" />
              <span>{analysis.tips[0]}</span>
            </p>
          )}
          {analysis.weakWords.length > 0 && (
            <div className="mt-3">
              <p className="text-[10px] text-slate-400 mb-1.5">重点复习</p>
              <div className="flex flex-wrap gap-1">
                {analysis.weakWords.map(w => (
                  <span key={w} className="text-[10px] bg-rose-50 dark:bg-rose-900/25 text-rose-500 px-2 py-0.5 rounded-full ring-1 ring-rose-100 dark:ring-rose-900/40">
                    {w}
                  </span>
                ))}
              </div>
            </div>
          )}
          <div className="flex gap-2 pt-3">
            {analysis.recommendedBank && (
              <button
                onClick={applyRecommendation}
                className="flex-1 text-xs bg-gradient-to-r from-cyan-500 to-sky-500 text-white py-2 rounded-lg font-medium hover:opacity-90 active:scale-[0.98] transition-all"
              >
                采纳建议 →
              </button>
            )}
            <button
              onClick={() => onNavigate('wrong')}
              className="flex-1 text-xs bg-slate-100 dark:bg-slate-700/80 text-slate-600 dark:text-slate-300 py-2 rounded-lg font-medium"
            >
              去错题本
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
          {AI_MODULES.map(item => (
            <button
              key={item.key}
              onClick={() => onNavigate(item.key)}
              className="home-card rounded-2xl p-3.5 text-left hover:ring-cyan-400/40 transition-all active:scale-[0.98]"
            >
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 ring-1 ring-cyan-500/15">
                <Icon name={item.icon} />
              </span>
              <p className="mt-2 text-sm font-semibold text-slate-800 dark:text-slate-100">{item.label}</p>
              <p className="text-[10px] text-slate-400 mt-0.5 leading-snug">{item.tip}</p>
            </button>
          ))}
        </div>
      </section>

      {/* 5. Reinforce + Daily Review */}
      <section>
        <SectionLabel tag="PLAY" title="巩固与玩法" />

        <div className="home-card rounded-2xl overflow-hidden mb-2.5">
          <div
            className="px-4 py-3 flex items-center justify-between cursor-pointer"
            onClick={() => { if (todayLearnedCount >= 3) setShowReview(!showReview); }}
          >
            <div className="flex items-center gap-2">
              <Icon name="clipboard" className="text-cyan-600 dark:text-cyan-400" />
              <span className="font-semibold text-sm text-slate-700 dark:text-slate-200">每日回顾</span>
              <span className="text-xs text-slate-400">今日已学 {todayLearnedCount} 词</span>
            </div>
            {todayLearnedCount >= 3 ? (
              <span className="text-xs text-cyan-600 dark:text-cyan-400 font-medium">{showReview ? '收起 ▲' : '开始 →'}</span>
            ) : (
              <span className="text-[10px] text-slate-400">学满 3 词可开启</span>
            )}
          </div>

          {showReview && todayLearnedCount >= 3 && (
            <div className="px-4 pb-4 animate-fade-in border-t border-slate-100 dark:border-slate-700/60">
              {reviewQuestions.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-4">准备中...</p>
              ) : reviewIndex >= reviewQuestions.length ? (
                <div className="text-center py-4 space-y-3">
                  <div className="text-4xl">
                    {reviewScore >= reviewQuestions.length * 0.8 ? <Icon name="party" /> : reviewScore >= reviewQuestions.length * 0.5 ? <Icon name="smile" /> : <Icon name="dumbbell" />}
                  </div>
                  <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                    测试完成！掌握 {reviewScore}/{reviewQuestions.length} 个词
                  </p>
                  <p className="text-xs text-slate-400">
                    {reviewScore >= reviewQuestions.length * 0.8
                      ? '太棒了，当天学的词都掌握得很扎实！'
                      : reviewScore >= reviewQuestions.length * 0.5
                        ? '掌握得不错，再巩固一下错词！'
                        : '还没掌握好，错词已加入错题本，快去复习！'}
                  </p>
                  {reviewWrongIds.length > 0 && (
                    <div className="text-left bg-rose-50 dark:bg-rose-900/20 rounded-xl p-3">
                      <p className="text-xs font-medium text-rose-500 mb-1.5">
                        <Icon name="warning" /> 未掌握 {reviewWrongIds.length} 个词（已加入错题本）：
                      </p>
                      <div className="flex flex-wrap gap-1">
                        {reviewWrongIds.map(id => {
                          const w = satWords.find(x => x.id === id);
                          return w ? (
                            <span key={id} className="text-[10px] bg-white dark:bg-slate-800 text-rose-500 px-2 py-0.5 rounded-full">{w.word}</span>
                          ) : null;
                        })}
                      </div>
                    </div>
                  )}
                  <button
                    onClick={() => {
                      setShowReview(false);
                      setReviewIndex(0);
                      setReviewScore(0);
                      setReviewSelected(null);
                      setReviewWrongIds([]);
                      setReviewSynced(false);
                      setReviewKey(k => k + 1);
                    }}
                    className="text-xs text-cyan-600 dark:text-cyan-400 font-medium hover:underline"
                  >
                    再来一次 ↻
                  </button>
                </div>
              ) : (
                <div className="space-y-3 pt-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-slate-400">{reviewIndex + 1} / {reviewQuestions.length}</span>
                    <span className="text-xs text-emerald-500 font-medium"><Icon name="check" /> {reviewScore}</span>
                  </div>
                  <p className="text-lg font-bold text-slate-800 dark:text-slate-100">{reviewQuestions[reviewIndex].word}</p>
                  <div className="space-y-2">
                    {reviewQuestions[reviewIndex].options.map((opt, oi) => {
                      const isSelected = reviewSelected === opt;
                      const isCorrect = opt === reviewQuestions[reviewIndex].correctAnswer;
                      const showResult = reviewSelected !== null;
                      let cls = 'w-full text-left p-3 rounded-xl text-sm transition-all border ';
                      if (!showResult) {
                        cls += 'bg-slate-50 dark:bg-slate-700/50 border-slate-200 dark:border-slate-600 hover:bg-slate-100 dark:hover:bg-slate-700 active:scale-[0.98]';
                      } else if (isCorrect) {
                        cls += 'bg-emerald-50 dark:bg-emerald-900/30 border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300';
                      } else if (isSelected) {
                        cls += 'bg-rose-50 dark:bg-rose-900/30 border-rose-300 dark:border-rose-700 text-rose-700 dark:text-rose-300';
                      } else {
                        cls += 'bg-slate-50 dark:bg-slate-700/50 border-slate-200 dark:border-slate-600 opacity-50';
                      }
                      return (
                        <button
                          key={oi}
                          className={cls}
                          disabled={reviewSelected !== null}
                          onClick={() => {
                            setReviewSelected(opt);
                            if (isCorrect) {
                              setReviewScore(reviewScore + 1);
                            } else {
                              setReviewWrongIds(prev =>
                                prev.includes(reviewQuestions[reviewIndex].wordId)
                                  ? prev
                                  : [...prev, reviewQuestions[reviewIndex].wordId],
                              );
                            }
                          }}
                        >
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                  {reviewSelected !== null && (
                    <button
                      onClick={() => { setReviewIndex(reviewIndex + 1); setReviewSelected(null); }}
                      className="w-full py-2.5 bg-cyan-500 text-white rounded-xl text-sm font-medium hover:bg-cyan-600 active:scale-[0.98] transition-all"
                    >
                      {reviewIndex + 1 >= reviewQuestions.length ? '查看结果 →' : '下一题 →'}
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {REINFORCE.map(item => (
            <button
              key={item.key}
              onClick={() => onNavigate(item.key)}
              className="home-card flex items-center gap-2 rounded-xl px-3 py-2.5 text-xs text-slate-700 dark:text-slate-200 hover:ring-cyan-400/40 transition-colors text-left"
            >
              <Icon name={item.icon} className="text-cyan-600 dark:text-cyan-400 shrink-0" />
              <span className="truncate">{item.label}</span>
            </button>
          ))}
        </div>
      </section>

      {/* 6. Progress Strip */}
      <section className="home-card rounded-2xl p-4">
        <div className="flex items-center justify-between mb-2">
          <div>
            <p className="text-[10px] font-semibold tracking-[0.16em] text-cyan-600/80 dark:text-cyan-400/80 uppercase">PROGRESS</p>
            <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-200">总体进度</h3>
          </div>
          <span className="text-xs font-medium text-cyan-600 dark:text-cyan-400">{totalProgress}%</span>
        </div>
        <div className="w-full bg-slate-100 dark:bg-slate-700 rounded-full h-2.5">
          <div
            className="bg-gradient-to-r from-cyan-400 via-sky-500 to-blue-500 rounded-full h-2.5 transition-all duration-700"
            style={{ width: `${totalProgress}%` }}
          />
        </div>
        <div className="flex justify-between text-[10px] text-slate-400 mt-1.5">
          <span>已掌握 {totalLearned} 词</span>
          <span>共 {totalWords} 词 · 错题 {user.wrongWords.length}</span>
        </div>
        {selectedBank && (
          <div className="mt-3 flex items-center justify-between rounded-xl bg-slate-50 dark:bg-slate-800/80 px-3 py-2 ring-1 ring-slate-100 dark:ring-slate-700">
            <div>
              <p className="text-[10px] text-slate-400">当前题库</p>
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">{BANK_NAMES[selectedBank] || '全部'}</p>
            </div>
            <button onClick={() => onNavigate('question-bank')} className="text-xs text-cyan-600 dark:text-cyan-400 font-medium">
              切换 →
            </button>
          </div>
        )}
      </section>

      {/* Goal Setting Modal */}
      {showGoalModal && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 backdrop-blur-sm p-4"
          onClick={() => setShowGoalModal(false)}
        >
          <div
            className="bg-white dark:bg-gray-800 rounded-2xl p-5 w-full max-w-xs shadow-2xl"
            onClick={e => e.stopPropagation()}
          >
            <h3 className="text-base font-bold text-gray-800 dark:text-gray-100 mb-3">设定每日目标</h3>

            <div className="mb-4">
              <p className="text-xs text-gray-500 dark:text-gray-400 mb-2 font-medium"><Icon name="book" /> 单词目标</p>
              <div className="flex gap-2 mb-2">
                {[10, 15, 20, 30, 40].map(n => (
                  <button
                    key={n}
                    onClick={() => setGoalInput(String(n))}
                    className={`flex-1 py-2 rounded-lg text-sm font-medium transition-colors ${
                      goalInput === String(n)
                        ? 'bg-cyan-500 text-white'
                        : 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs text-gray-400">自定义：</span>
                <input
                  type="number"
                  min={5}
                  max={100}
                  value={goalInput}
                  onChange={e => setGoalInput(e.target.value)}
                  className="flex-1 px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-800 dark:text-gray-100 text-sm focus:outline-none focus:ring-2 focus:ring-cyan-400"
                />
                <span className="text-xs text-gray-400">词/天</span>
              </div>
            </div>

            <div className="mb-4">
              <p className="text-xs text-gray-500 dark:text-gray-400 mb-2 font-medium"><Icon name="clock" /> 时间目标</p>
              <div className="flex gap-2 mb-2">
                {[15, 30, 45, 60, 90].map(n => (
                  <button
                    key={n}
                    onClick={() => setTimeGoalInput(String(n))}
                    className={`flex-1 py-2 rounded-lg text-sm font-medium transition-colors ${
                      timeGoalInput === String(n)
                        ? 'bg-emerald-500 text-white'
                        : 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs text-gray-400">自定义：</span>
                <input
                  type="number"
                  min={0}
                  max={180}
                  value={timeGoalInput}
                  onChange={e => setTimeGoalInput(e.target.value)}
                  className="flex-1 px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-800 dark:text-gray-100 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-400"
                />
                <span className="text-xs text-gray-400">分钟/天</span>
              </div>
            </div>

            <div className="flex gap-2">
              <button
                onClick={() => setShowGoalModal(false)}
                className="flex-1 py-2.5 rounded-xl text-sm font-medium bg-gray-100 dark:bg-gray-700 text-gray-500"
              >
                取消
              </button>
              <button
                onClick={saveGoal}
                className="flex-1 py-2.5 rounded-xl text-sm font-medium bg-cyan-500 text-white hover:bg-cyan-600"
              >
                确定
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
