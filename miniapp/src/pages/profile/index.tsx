import { useMemo } from 'react';
import { Text, View } from '@tarojs/components';
import Taro from '@tarojs/taro';
import { isLoggedIn, logout, updateUser, useStore } from '../../store';
import './index.css';
import Icon from '../../components/Icon';

interface EntryItem {
  key: string;
  icon: string;
  title: string;
  desc: string;
  tone: string;
  onClick: () => void;
}

const GOAL_OPTIONS = [10, 20, 30, 50];

/** 近 N 天的学习数据（缺失的日期补 0） */
function recentDays(user: { dailyStats: { date: string; wordsLearned: number; quizTotal: number; quizCorrect: number; coinsEarned: number }[] } | null, days: number) {
  const map = new Map((user?.dailyStats || []).map((s) => [s.date, s]));
  const out: { date: string; label: string; words: number; quiz: number }[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    const stat = map.get(key);
    out.push({
      date: key,
      label: `${d.getMonth() + 1}/${d.getDate()}`,
      words: stat?.wordsLearned || 0,
      quiz: stat?.quizTotal || 0,
    });
  }
  return out;
}

/** 连续学习天数：从今天（或昨天）往前数，连续有学习记录的天数 */
function streakDays(stats: { date: string; wordsLearned: number }[]): number {
  const active = new Set(stats.filter((s) => s.wordsLearned > 0).map((s) => s.date));
  if (!active.size) return 0;
  const cursor = new Date();
  if (!active.has(cursor.toISOString().slice(0, 10))) cursor.setDate(cursor.getDate() - 1);
  let n = 0;
  while (active.has(cursor.toISOString().slice(0, 10))) {
    n += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return n;
}

export default function Profile() {
  const { user, syncing } = useStore();

  const logged = isLoggedIn();
  const days = useMemo(() => recentDays(user, 7), [user]);
  const maxWords = Math.max(1, ...days.map((d) => d.words));

  const todayLearned = user?.todayLearnedWords.length || 0;
  const goal = user?.dailyGoal || 20;
  const progress = goal > 0 ? Math.min(100, Math.round((todayLearned / goal) * 100)) : 0;
  const learnedTotal = user?.learnedWords.length || 0;
  const wrongTotal = user?.wrongWords.length || 0;
  const coins = user?.coins ?? 0;

  const quizTotal = (user?.dailyStats || []).reduce((s, d) => s + d.quizTotal, 0);
  const quizCorrect = (user?.dailyStats || []).reduce((s, d) => s + d.quizCorrect, 0);
  const accuracy = quizTotal ? Math.round((quizCorrect / quizTotal) * 100) : 0;
  const streak = streakDays(user?.dailyStats || []);
  const isAdmin = user?.role === 'admin';
  const displayName = user?.nickname || user?.username || '未登录';
  const avatarChar = displayName.slice(0, 1).toUpperCase();

  const entries: EntryItem[] = [
    {
      key: 'pet',
      icon: 'paw',
      title: '宠物养成',
      desc: user?.pet ? `${user.pet.name} · Lv.${user.pet.level}` : '领养一只陪伴学习',
      tone: 'amber',
      onClick: () => Taro.navigateTo({ url: '/pages/pet/index' }),
    },
    {
      key: 'typing',
      icon: 'gamepad',
      title: '打字游戏',
      desc: '看释义抢选单词 · 关卡闯关',
      tone: 'blue',
      onClick: () => Taro.navigateTo({ url: '/pages/typing/index' }),
    },
    {
      key: 'voice',
      icon: 'mic-vocal',
      title: '语音背词',
      desc: '听音想意思 · 看中文读单词',
      tone: 'cyan',
      onClick: () => Taro.navigateTo({ url: '/pages/voice/index' }),
    },
    {
      key: 'listen',
      icon: 'headphones',
      title: '听力复习',
      desc: wrongTotal > 0 ? `${wrongTotal} 个错题待磨耳朵` : '听音闯关 + 跟读录音',
      tone: 'violet',
      onClick: () => Taro.navigateTo({ url: '/pages/listen/index' }),
    },
    {
      key: 'exam',
      icon: 'target',
      title: '模拟考试',
      desc: '20 题限时测验 · 赢金币',
      tone: 'rose',
      onClick: () => Taro.navigateTo({ url: '/pages/exam/index' }),
    },
    {
      key: 'about',
      icon: 'sparkles',
      title: '关于我们',
      desc: '品牌故事 · 名字寓意',
      tone: 'cyan',
      onClick: () => Taro.switchTab({ url: '/pages/about/index' }),
    },
  ];

  const onLogout = () => {
    void Taro.showModal({
      title: '退出登录',
      content: '退出后本机进度仍会保留，重新登录后自动合并云端数据',
      success: (res) => {
        if (!res.confirm) return;
        logout();
        void Taro.showToast({ title: '已退出登录', icon: 'none' });
      },
    });
  };

  return (
    <View className='page'>
      {/* 账号卡 */}
      <View className='account'>
        <View className='account__avatar'>
          <Text className='account__avatar-text'>{avatarChar}</Text>
        </View>
        <View className='account__info'>
          <View className='account__name-row'>
            <Text className='account__name'>{displayName}</Text>
            {isAdmin && <Text className='account__role'>管理员</Text>}
          </View>
          <Text className='account__meta'>
            {logged ? `已登录 · ${user?.username || ''}` : '本地访客 · 未登录云端同步'}
          </Text>
          <View className="account__coins icon-row"><Icon name="coins" size={30} /><Text className='account__coins'>{coins} 金币</Text></View>
        </View>
      </View>

      {syncing && <Text className='profile-sync'>正在同步学习进度…</Text>}

      {!logged && (
        <View className='notice' onClick={() => Taro.navigateTo({ url: '/pages/login/index' })}>
          <Text className='notice__text'>登录后进度存云端，换设备也不丢，还能上数据看板</Text>
          <Text className='notice__action'>去登录 →</Text>
        </View>
      )}

      {/* 今日学习 */}
      <View className='card mt'>
        <View className='row-between'>
          <Text className='section-title' style={{ marginBottom: 0 }}>今日学习</Text>
          <Text className='muted'>{todayLearned >= goal ? '目标达成' : `还差 ${goal - todayLearned} 个`}</Text>
        </View>
        <View className='row stats'>
          <View className='stat'>
            <Text className='stat__num'>{todayLearned}</Text>
            <Text className='stat__label'>今日已学</Text>
          </View>
          <View className='stat'>
            <Text className='stat__num'>{quizTotal}</Text>
            <Text className='stat__label'>累计刷题</Text>
          </View>
          <View className='stat'>
            <Text className='stat__num'>{accuracy}%</Text>
            <Text className='stat__label'>做题正确率</Text>
          </View>
        </View>
        <View className='progress' style={{ marginTop: '20rpx' }}>
          <View className='progress__bar' style={{ width: `${progress}%` }} />
        </View>
        <View className='goal-row'>
          <Text className='muted'>每日目标</Text>
          {GOAL_OPTIONS.map((n) => (
            <Text
              key={n}
              className={`goal-chip ${goal === n ? 'goal-chip--on' : ''}`}
              onClick={() => {
                updateUser((u) => {
                  u.dailyGoal = n;
                });
                void Taro.showToast({ title: `每日目标已设为 ${n} 个`, icon: 'none' });
              }}
            >
              {n}
            </Text>
          ))}
        </View>
      </View>

      {/* 累计统计 */}
      <View className='card'>
        <Text className='section-title'>学习总览</Text>
        <View className='row stats'>
          <View className='stat'>
            <Text className='stat__num'>{learnedTotal}</Text>
            <Text className='stat__label'>累计已学</Text>
          </View>
          <View className='stat'>
            <Text className='stat__num'>{wrongTotal}</Text>
            <Text className='stat__label'>错题本</Text>
          </View>
          <View className='stat'>
            <Text className='stat__num'>{streak}</Text>
            <Text className='stat__label'>连续学习天数</Text>
          </View>
        </View>
      </View>

      {/* 近 7 天 */}
      <View className='card'>
        <View className='row-between'>
          <Text className='section-title' style={{ marginBottom: 0 }}>近 7 天</Text>
          <Text className='muted'>最多 {maxWords} 个/天</Text>
        </View>
        <View className='bars'>
          {days.map((d) => (
            <View key={d.date} className='bars__col'>
              <Text className='bars__value'>{d.words || ''}</Text>
              <View className='bars__track'>
                <View
                  className='bars__fill'
                  style={{ height: `${d.words ? Math.max(8, Math.round((d.words / maxWords) * 100)) : 0}%` }}
                />
              </View>
              <Text className='bars__label'>{d.label}</Text>
            </View>
          ))}
        </View>
        <Text className='muted' style={{ display: 'block', marginTop: '12rpx' }}>
          柱高表示当天新学单词数，坚持每天来学一点最有效
        </Text>
      </View>

      {/* 功能入口 */}
      <View className='card'>
        <Text className='section-title'>更多玩法</Text>
        <View className='entry-grid'>
          {entries.map((entry) => (
            <View key={entry.key} className={`entry entry--${entry.tone}`} onClick={entry.onClick}>
              <Icon name={entry.icon} size={48} className="entry__icon" />
              <Text className='entry__title'>{entry.title}</Text>
              <Text className='entry__desc'>{entry.desc}</Text>
            </View>
          ))}
        </View>
      </View>

      {/* 账号操作 */}
      {logged ? (
        <View className='btn btn-plain' style={{ marginTop: '32rpx' }} onClick={onLogout}>
          退出登录
        </View>
      ) : (
        <View className='btn btn-primary' style={{ marginTop: '32rpx' }} onClick={() => Taro.navigateTo({ url: '/pages/login/index' })}>
          登录 / 注册
        </View>
      )}

      <Text className='muted' style={{ display: 'block', textAlign: 'center', marginTop: '20rpx' }}>
        {user?.createdAt ? `加入于 ${user.createdAt.slice(0, 10)}` : ''}
      </Text>
    </View>
  );
}
