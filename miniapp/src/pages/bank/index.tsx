import { useState } from 'react';
import { Text, View } from '@tarojs/components';
import Taro, { useDidShow } from '@tarojs/taro';
import { BANKS } from '../../banks';
import { getSelectedBank, loadBankIds, loadMeta, setSelectedBank, useStore } from '../../store';
import './index.css';
import Icon from '../../components/Icon';

export default function Bank() {
  const { user, bankIds, meta } = useStore();
  const [selected, setSelected] = useState(getSelectedBank());

  useDidShow(() => {
    setSelected(getSelectedBank());
    void loadBankIds();
    void loadMeta();
  });

  const learned = new Set(user?.learnedWords || []);
  const allLearned = user?.learnedWords.length || 0;

  const choose = (bankId: string, bankName: string) => {
    setSelectedBank(bankId);
    setSelected(bankId);
    Taro.showToast({ title: `已切换到${bankName}`, icon: 'none', duration: 1200 });
    setTimeout(() => {
      Taro.switchTab({ url: '/pages/learn/index' });
    }, 400);
  };

  return (
    <View className='page'>
      <View className='bank-head'>
        <View className="bank-head__title icon-row"><Icon name="library" size={30} /><Text className='bank-head__title'>选择题库</Text></View>
        <Text className='bank-head__desc'>
          越难的题库单词越多，循序渐进效果更佳。点击卡片即可开始背诵，已学进度会保留。
        </Text>
        <Text className='bank-head__now'>
          当前题库：{BANKS.find((b) => b.id === selected)?.name || '未选择'}
        </Text>
      </View>

      {BANKS.map((bank) => {
        const ids = bankIds?.[bank.id] || [];
        const learnedCount = ids.length ? ids.filter((id) => learned.has(id)).length : 0;
        const percent = ids.length ? Math.round((learnedCount / ids.length) * 100) : 0;
        const isSelected = selected === bank.id;

        return (
          <View
            key={bank.id}
            className={`bank-card ${isSelected ? 'bank-card--active' : ''}`}
            onClick={() => choose(bank.id, bank.name)}
          >
            <View className='bank-card__top'>
              <View
                className='bank-card__icon'
                style={{ background: `linear-gradient(135deg, ${bank.colorFrom}, ${bank.colorTo})` }}
              >
                <Icon name={bank.icon} size={48} className="" />
              </View>
              <View className='flex-1'>
                <View className='bank-card__title-row'>
                  <Text className='bank-card__name'>{bank.name}</Text>
                  <Text className='bank-card__tag' style={{ background: bank.tagBg, color: bank.tagFg }}>
                    {bank.tag}
                  </Text>
                  {isSelected && <Text className='bank-card__current'>当前</Text>}
                </View>
                <Text className='bank-card__desc'>{bank.desc}</Text>
              </View>
            </View>

            <View className='bank-card__meta'>
              <View className="icon-row"><Icon name="book" size={30} /><Text>{ids.length || meta?.banks?.[bank.id] || 0} 词</Text></View>
              {bank.id === 'past' && meta?.paperCount ? <View className="icon-row"><Icon name="file" size={30} /><Text>{meta.paperCount} 题</Text></View> : null}
              <View className="icon-row"><Icon name="check" size={30} /><Text>已学 {learnedCount}</Text></View>
              <Text className='bank-card__percent'>{percent}%</Text>
            </View>

            <View className='progress'>
              <View
                className='progress__bar'
                style={{
                  width: `${percent}%`,
                  background: `linear-gradient(90deg, ${bank.colorFrom}, ${bank.colorTo})`,
                }}
              />
            </View>
          </View>
        );
      })}

      {/* 历年真题入口 */}
      <View className='paper-entry' onClick={() => Taro.switchTab({ url: '/pages/quiz/index' })}>
        <View className='paper-entry__icon'>
          <Icon name="file" size={30} className="" />
        </View>
        <View className='flex-1'>
          <View className='bank-card__title-row'>
            <Text className='bank-card__name'>历年真题刷题</Text>
            {meta?.yearRange ? <Text className='bank-card__tag' style={{ background: '#fef3c7', color: '#b45309' }}>{meta.yearRange}</Text> : null}
          </View>
          <Text className='bank-card__desc'>
            共 {meta?.paperCount ?? '—'} 题，可按年份筛选，每题标注来源场次（亚太 / 北美 / 官方 / 可汗）
          </Text>
          <Text className='paper-entry__go'>去刷题 →</Text>
        </View>
      </View>

      <View className='card'>
        <Text className='section-title'>学习小贴士</Text>
        <View className="muted icon-row" style={{ display: 'block' }}><Icon name="lightbulb" size={30} /><Text className='muted' style={{ display: 'block' }}>点开释义后先自己回想，再判断「认识 / 不认识」，记忆更牢</Text></View>
        <View className="muted icon-row" style={{ display: 'block', marginTop: '8rpx' }}><Icon name="volume" size={30} /><Text className='muted' style={{ display: 'block', marginTop: '8rpx' }}>不认识的词会自动进错题本，随时可以回去复习</Text></View>
        <View className="muted icon-row" style={{ display: 'block', marginTop: '8rpx' }}><Icon name="cloud" size={30} /><Text className='muted' style={{ display: 'block', marginTop: '8rpx' }}>累计已学 {allLearned} 个单词，登录后自动同步到云端</Text></View>
      </View>
    </View>
  );
}
