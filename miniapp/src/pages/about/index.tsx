import { Text, View } from '@tarojs/components';
import Taro from '@tarojs/taro';
import Logo from '../../components/Logo';
import {
  BRAND,
  FEATURES,
  INTRO_PARAGRAPHS,
  NAME_MEANING,
  SELF_INTRO_IDEA,
  SELF_INTRO_LEAD,
  SELF_INTRO_TITLE,
  SELF_INTRO_WHY,
  STORY_PARAGRAPHS,
  STORY_QUOTE,
  STORY_TITLE,
} from '../../brand';
import { speechEngineLabel } from '../../speech';
import { isLoggedIn, useStore } from '../../store';
import './index.css';

export default function About() {
  const { user, meta } = useStore();
  const logged = isLoggedIn();

  return (
    <View className='page'>
      {/* 品牌主视觉 */}
      <View className='about-hero'>
        <Logo size={168} />
        <Text className='about-hero__name'>{BRAND.name}</Text>
        <Text className='about-hero__tagline'>{BRAND.tagline}</Text>
        <Text className='about-hero__slogan'>{BRAND.sloganEn}</Text>
        <View className='about-hero__badge'>
          <Text>由 {BRAND.authorAge} 岁少年 {BRAND.author} 独立开发</Text>
        </View>
      </View>

      {/* Slogan */}
      <View className='card mt slogan'>
        <Text className='slogan__en'>{BRAND.sloganEn}</Text>
        <Text className='slogan__zh'>{BRAND.sloganZh}</Text>
        <Text className='slogan__alt'>{BRAND.sloganAlt}</Text>
      </View>

      {/* 名字的寓意 */}
      <View className='card'>
        <Text className='section-title'>名字的寓意</Text>
        {NAME_MEANING.map((item) => (
          <View key={item.title} className='meaning'>
            <Text className='meaning__icon'>{item.icon}</Text>
            <View className='flex-1'>
              <Text className='meaning__title'>{item.title}</Text>
              <Text className='meaning__desc'>{item.desc}</Text>
            </View>
          </View>
        ))}
      </View>

      {/* 自我介绍 */}
      <View className='card'>
        <Text className='section-title'>{SELF_INTRO_TITLE}</Text>
        <Text className='paragraph' style={{ fontWeight: 600 }}>{SELF_INTRO_LEAD}</Text>
        <Text className='story-title' style={{ marginTop: '28rpx' }}>{SELF_INTRO_WHY.title}</Text>
        {SELF_INTRO_WHY.paragraphs.map((paragraph) => (
          <Text key={paragraph} className='paragraph'>{paragraph}</Text>
        ))}
        <Text className='story-title' style={{ marginTop: '28rpx' }}>{SELF_INTRO_IDEA.title}</Text>
        {SELF_INTRO_IDEA.points.map((point) => (
          <View key={point.title} className='meaning'>
            <View className='flex-1'>
              <Text className='meaning__title'>{point.title}</Text>
              <Text className='meaning__desc'>{point.desc}</Text>
            </View>
          </View>
        ))}
      </View>

      {/* 小小开发者的话 */}
      <View className='card'>
        <Text className='section-title'>小小开发者的话</Text>
        {INTRO_PARAGRAPHS.map((paragraph, i) => (
          <Text key={i} className='paragraph'>
            {paragraph}
          </Text>
        ))}
      </View>

      {/* 品牌故事 */}
      <View className='card'>
        <Text className='story-title'>{STORY_TITLE}</Text>
        {STORY_PARAGRAPHS.map((paragraph, i) => (
          <Text key={i} className='paragraph'>
            {paragraph}
          </Text>
        ))}
        <View className='quote'>
          <Text className='quote__text'>“{STORY_QUOTE}”</Text>
          <Text className='quote__author'>—— {BRAND.author}</Text>
        </View>
      </View>

      {/* 功能一览 */}
      <View className='card'>
        <Text className='section-title'>功能一览</Text>
        {FEATURES.map((feature) => (
          <View key={feature.title} className='feature'>
            <Text className='feature__icon'>{feature.icon}</Text>
            <View className='flex-1'>
              <Text className='feature__title'>{feature.title}</Text>
              <Text className='feature__desc'>{feature.desc}</Text>
            </View>
          </View>
        ))}
      </View>

      {/* 账号 */}
      <View className='card'>
        <Text className='section-title'>账号与云端同步</Text>
        {logged ? (
          <>
            <Text className='muted' style={{ display: 'block' }}>
              当前账号：{user?.nickname || user?.username || '微信用户'}
            </Text>
            <Text className='muted' style={{ display: 'block', marginTop: '8rpx' }}>
              已同步：已学 {user?.learnedWords.length || 0} 词 · 错题 {user?.wrongWords.length || 0} 个 · 金币 {user?.coins ?? 0}
            </Text>
          </>
        ) : (
          <Text className='muted' style={{ display: 'block' }}>
            还没有登录，学习进度暂时存在手机本地。登录后自动同步到服务器，换设备也不丢。
          </Text>
        )}
        <View
          className={`btn ${logged ? 'btn-ghost' : 'btn-primary'}`}
          style={{ marginTop: '24rpx' }}
          onClick={() => Taro.navigateTo({ url: logged ? '/pages/profile/index' : '/pages/login/index' })}
        >
          {logged ? '进入个人中心' : '登录 / 注册'}
        </View>
      </View>

      {/* 数据与版本 */}
      <View className='card'>
        <Text className='section-title'>数据与版本</Text>
        <Text className='muted' style={{ display: 'block' }}>词汇总量：{meta?.wordCount ?? '—'} 个</Text>
        <Text className='muted' style={{ display: 'block', marginTop: '8rpx' }}>历年真题：{meta?.paperCount ?? '—'} 题（{meta?.yearRange ?? '—'}）</Text>
        <Text className='muted' style={{ display: 'block', marginTop: '8rpx' }}>朗读引擎：{speechEngineLabel()}</Text>
        <Text className='muted' style={{ display: 'block', marginTop: '8rpx' }}>版本：v{BRAND.version}</Text>
      </View>

      <View className='footer-words'>
        <Text>{BRAND.footerWords}</Text>
      </View>
      <Text className='muted' style={{ display: 'block', textAlign: 'center', marginTop: '12rpx' }}>
        © {new Date().getFullYear()} {BRAND.name}
      </Text>
    </View>
  );
}
