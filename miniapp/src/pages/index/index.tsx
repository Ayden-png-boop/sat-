import { useState } from 'react';
import { Text, View } from '@tarojs/components';
import Taro, { useDidShow, usePullDownRefresh } from '@tarojs/taro';
import Logo from '../../components/Logo';
import { BRAND } from '../../brand';
import { findBank } from '../../banks';
import { getSelectedBank, isLoggedIn, loadBankIds, loadMeta, useStore } from '../../store';
import './index.css';

interface Entry {
  key: string;
  icon: string;
  title: string;
  desc: string;
  tone: string;
  onClick: () => void;
}

export default function Index() {
  const { user, meta, syncing } = useStore();
  const [refreshing, setRefreshing] = useState(false);

  const bank = findBank(getSelectedBank());
  const logged = isLoggedIn();

  useDidShow(() => {
    void loadMeta();
    void loadBankIds();
  });

  usePullDownRefresh(async () => {
    setRefreshing(true);
    await Promise.all([loadMeta(true), loadBankIds(true)]);
    setRefreshing(false);
    Taro.stopPullDownRefresh();
  });

  const todayLearned = user?.todayLearnedWords.length || 0;
  const goal = user?.dailyGoal || 20;
  const progress = goal > 0 ? Math.min(100, Math.round((todayLearned / goal) * 100)) : 0;
  const learnedTotal = user?.learnedWords.length || 0;
  const wrongTotal = user?.wrongWords.length || 0;
  const coins = user?.coins ?? 0;
  const avatarChar = (user?.nickname || user?.username || '').trim().slice(0, 1).toUpperCase() || '🙋';

  const entries: Entry[] = [
    {
      key: 'learn',
      icon: '📖',
      title: '开始背单词',
      desc: `当前：${bank.name}`,
      tone: 'blue',
      onClick: () => Taro.switchTab({ url: '/pages/learn/index' }),
    },
    {
      key: 'quiz',
      icon: '✍️',
      title: '历年真题',
      desc: meta ? `${meta.paperCount} 题 · ${meta.yearRange}` : '近三十年真题',
      tone: 'amber',
      onClick: () => Taro.switchTab({ url: '/pages/quiz/index' }),
    },
    {
      key: 'bank',
      icon: '📚',
      title: 'SAT 题库',
      desc: '六大词库，自由切换',
      tone: 'violet',
      onClick: () => Taro.navigateTo({ url: '/pages/bank/index' }),
    },
    {
      key: 'wrong',
      icon: '📕',
      title: '错题本',
      desc: wrongTotal > 0 ? `${wrongTotal} 个待复习` : '暂无错题',
      tone: 'rose',
      onClick: () => Taro.switchTab({ url: '/pages/wrong/index' }),
    },
    {
      key: 'typing',
      icon: '🎮',
      title: '打字游戏',
      desc: '看释义抢选单词 · 关卡闯关',
      tone: 'violet',
      onClick: () => Taro.navigateTo({ url: '/pages/typing/index' }),
    },
    {
      key: 'listen',
      icon: '🎧',
      title: '听力复习',
      desc: wrongTotal > 0 ? `${wrongTotal} 个错题待磨耳朵` : '听音闯关 + 跟读录音',
      tone: 'blue',
      onClick: () => Taro.navigateTo({ url: '/pages/listen/index' }),
    },
    {
      key: 'exam',
      icon: '🎯',
      title: '模拟考试',
      desc: '20 题测验 · 满分赢 40 金币',
      tone: 'rose',
      onClick: () => Taro.navigateTo({ url: '/pages/exam/index' }),
    },
    {
      key: 'pet',
      icon: '🐾',
      title: '宠物养成',
      desc: user?.pet ? `${user.pet.name} · Lv.${user.pet.level}` : '领养一只陪伴学习',
      tone: 'amber',
      onClick: () => Taro.navigateTo({ url: '/pages/pet/index' }),
    },
    {
      key: 'about',
      icon: '✨',
      title: '产品介绍',
      desc: '品牌故事 · 名字寓意',
      tone: 'cyan',
      onClick: () => Taro.switchTab({ url: '/pages/about/index' }),
    },
    {
      key: 'account',
      icon: '🙋',
      title: '个人中心',
      desc: logged ? `${user?.nickname || user?.username || '已登录'} · 数据与入口` : '登录 / 注册 · 云端同步',
      tone: 'slate',
      onClick: () => Taro.navigateTo({ url: '/pages/profile/index' }),
    },
  ];

  return (
    <View className='page'>
      {/* 品牌主视觉 */}
      <View className='hero'>
        <View className='hero__glow' />
        <View className='hero__top'>
          <Logo size={132} />
          <View className='hero__brand'>
            <Text className='hero__name'>{BRAND.name}</Text>
            <Text className='hero__tagline'>{BRAND.tagline}</Text>
            <Text className='hero__slogan'>{BRAND.sloganEn}</Text>
          </View>
          <View className='hero__me' onClick={() => Taro.navigateTo({ url: '/pages/profile/index' })}>
            <Text className='hero__me-avatar'>{avatarChar}</Text>
            <Text className='hero__me-label'>我的</Text>
          </View>
        </View>
        <View className='hero__badge'>
          <Text>{BRAND.author} · {BRAND.authorAge} 岁少年开发</Text>
        </View>
        {syncing && <Text className='hero__sync'>正在同步学习进度…</Text>}
      </View>

      {/* 今日进度 */}
      <View className='card mt'>
        <View className='row-between'>
          <Text className='section-title' style={{ marginBottom: 0 }}>今日学习</Text>
          <Text className='muted'>{todayLearned >= goal ? '目标达成 🎉' : `还差 ${goal - todayLearned} 个`}</Text>
        </View>
        <View className='row stats'>
          <View className='stat'>
            <Text className='stat__num'>{todayLearned}</Text>
            <Text className='stat__label'>今日已学</Text>
          </View>
          <View className='stat'>
            <Text className='stat__num'>{learnedTotal}</Text>
            <Text className='stat__label'>累计已学</Text>
          </View>
          <View className='stat'>
            <Text className='stat__num'>{coins}</Text>
            <Text className='stat__label'>金币</Text>
          </View>
        </View>
        <View className='progress' style={{ marginTop: '20rpx' }}>
          <View className='progress__bar' style={{ width: `${progress}%` }} />
        </View>
        <Text className='muted' style={{ marginTop: '10rpx', display: 'block' }}>
          每日目标 {goal} 个 · 已完成 {progress}%
        </Text>
      </View>

      {/* 未登录提示 */}
      {!logged && (
        <View className='notice' onClick={() => Taro.navigateTo({ url: '/pages/login/index' })}>
          <Text className='notice__text'>现在学习的是本地进度，登录后自动存到云端，换手机也不丢</Text>
          <Text className='notice__action'>去登录 →</Text>
        </View>
      )}

      {/* 题库总览 */}
      <View className='card'>
        <Text className='section-title'>题库总览</Text>
        <View className='row stats'>
          <View className='stat'>
            <Text className='stat__num'>{meta?.wordCount ?? '—'}</Text>
            <Text className='stat__label'>SAT 词汇</Text>
          </View>
          <View className='stat'>
            <Text className='stat__num'>{meta?.paperCount ?? '—'}</Text>
            <Text className='stat__label'>历年真题</Text>
          </View>
          <View className='stat'>
            <Text className='stat__num'>{meta?.yearRange ?? '—'}</Text>
            <Text className='stat__label'>真题年份</Text>
          </View>
        </View>
      </View>

      {/* 功能入口 */}
      <View className='grid'>
        {entries.map((entry) => (
          <View key={entry.key} className={`entry entry--${entry.tone}`} onClick={entry.onClick}>
            <Text className='entry__icon'>{entry.icon}</Text>
            <Text className='entry__title'>{entry.title}</Text>
            <Text className='entry__desc'>{entry.desc}</Text>
          </View>
        ))}
      </View>

      <View className='footer-words'>
        <Text>{BRAND.footerWords}</Text>
      </View>
      <Text className='muted' style={{ display: 'block', textAlign: 'center', marginTop: '12rpx' }}>
        {refreshing ? '正在刷新题库…' : '下拉可刷新题库数据'}
      </Text>
    </View>
  );
}
