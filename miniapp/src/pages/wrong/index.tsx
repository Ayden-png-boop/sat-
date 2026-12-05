import { useEffect, useState } from 'react';
import { Text, View } from '@tarojs/components';
import Taro, { useDidHide, useDidShow } from '@tarojs/taro';
import * as api from '../../api';
import { speak } from '../../speech';
import { flushSync, learnWord, removeWrong, updateUser, useStore } from '../../store';
import { ERROR_TAG_LABELS, ERROR_TAG_ORDER, tagFor, tagStats } from '../../errorTags';
import type { Word } from '../../types';
import './index.css';
import Icon from '../../components/Icon';

const MAX_FETCH = 100;

export default function Wrong() {
  const { user } = useStore();
  const wrongIds = user?.wrongWords || [];
  const idsKey = wrongIds.join(',');

  const [words, setWords] = useState<Word[]>([]);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);

  useDidShow(() => {
    setFailed(false);
  });

  useDidHide(() => {
    void flushSync();
  });

  useEffect(() => {
    if (!wrongIds.length) {
      setWords([]);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setFailed(false);
    api
      .getWords({ ids: wrongIds.slice(0, MAX_FETCH) })
      .then((res) => {
        if (cancelled) return;
        // 服务端按 id 返回，这里恢复「最近做错优先」的顺序
        const map = new Map(res.words.map((w) => [w.id, w]));
        setWords(wrongIds.map((id) => map.get(id)).filter(Boolean) as Word[]);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idsKey]);

  const mastered = (word: Word) => {
    learnWord(word.id);
    Taro.showToast({ title: '已移出错题本', icon: 'none', duration: 900 });
  };

  const drop = (word: Word) => {
    removeWrong(word.id);
    Taro.showToast({ title: '已移除', icon: 'none', duration: 900 });
  };

  const changeTag = async (word: Word) => {
    const res = await Taro.showActionSheet({ itemList: ERROR_TAG_ORDER.map(t => ERROR_TAG_LABELS[t]) });
    if (res.tapIndex < 0) return;
    const tag = ERROR_TAG_ORDER[res.tapIndex];
    updateUser(u => {
      u.errorTags = { ...(u.errorTags || {}), [`w${word.id}`]: tag };
    });
    Taro.showToast({ title: `已标为「${ERROR_TAG_LABELS[tag]}」`, icon: 'none', duration: 900 });
  };

  return (
    <View className='page'>
      <View className='wrong-head'>
        <View className="wrong-head__title icon-row"><Icon name="book" size={30} /><Text className='wrong-head__title'>我的错题本</Text></View>
        <Text className='wrong-head__desc'>
          做错的单词会自动收进来。回想一遍觉得记住了，就点「已掌握」移出，反复错的词建议多听几遍发音。
        </Text>
        <Text className='wrong-head__count'>待复习 {wrongIds.length} 个</Text>
      </View>

      {wrongIds.length > 0 && (
        <View className='card mt'>
          <Text className='section-title'>错因体检</Text>
          <Text className='muted'>不讲名次，只看你最容易栽在哪一类</Text>
          <View className='row stats' style={{ marginTop: '16rpx' }}>
            {tagStats(user).map(s => (
              <View className='stat' key={s.tag}>
                <Text className='stat__num'>{s.count}</Text>
                <Text className='stat__label'>{ERROR_TAG_LABELS[s.tag]}</Text>
              </View>
            ))}
          </View>
        </View>
      )}

      {failed && (
        <View className='card mt'>
          <View className="muted icon-row"><Icon name="warning" size={30} /><Text className='muted'>错题加载失败，请确认后端服务已启动（server 目录 npm run dev）</Text></View>
        </View>
      )}

      {!wrongIds.length && (
        <View className='card mt wrong-empty'>
          <Icon name="target" size={72} className="wrong-empty__icon" />
          <Text className='wrong-empty__title'>错题本是空的</Text>
          <Text className='wrong-empty__desc'>去刷几道真题，做错的词会自动出现在这里</Text>
          <View className='btn btn-amber' style={{ marginTop: '28rpx' }} onClick={() => Taro.switchTab({ url: '/pages/quiz/index' })}>
            去刷真题
          </View>
        </View>
      )}

      {loading && <Text className='muted center' style={{ display: 'block', marginTop: '24rpx' }}>正在加载错题…</Text>}

      {words.map((word) => (
        <View key={word.id} className='wrong-item'>
          <View className='wrong-item__main' onClick={() => speak(word.word)}>
            <View className='wrong-item__line'>
              <Text className='wrong-item__word'>{word.word}</Text>
              <Text className='wrong-item__phonetic'>{word.phonetic}</Text>
            </View>
            <Text className='wrong-item__meaning'>{word.meaning}</Text>
            <Text className='wrong-item__example' onClick={() => changeTag(word)}>错因：{ERROR_TAG_LABELS[tagFor(user, word.id)]} · 点击修改</Text>
            {!!word.example && <Text className='wrong-item__example'>{word.example}</Text>}
          </View>
          <View className='wrong-item__actions'>
            <View className='wrong-item__btn wrong-item__btn--speak' onClick={() => speak(word.word)}>
              <View className="icon-row"><Icon name="volume" size={30} /><Text>发音</Text></View>
            </View>
            <View className='wrong-item__btn wrong-item__btn--ok' onClick={() => mastered(word)}>
              <Text>已掌握</Text>
            </View>
            <View className='wrong-item__btn' onClick={() => drop(word)}>
              <Text>移除</Text>
            </View>
          </View>
        </View>
      ))}

      {wrongIds.length > MAX_FETCH && (
        <Text className='muted center' style={{ display: 'block', marginTop: '20rpx' }}>
          一次最多展示 {MAX_FETCH} 个，移出一些后会继续出现
        </Text>
      )}

      {!!words.length && (
        <View className='btn btn-amber icon-row' style={{ marginTop: '32rpx' }} onClick={() => Taro.navigateTo({ url: '/pages/listen/index' })}><Icon name="headphones" size={32} tone="light" /><Text>去磨耳朵（听音 + 跟读）</Text></View>
      )}

      {!!words.length && (
        <View className='btn btn-primary' style={{ marginTop: '20rpx' }} onClick={() => Taro.switchTab({ url: '/pages/learn/index' })}>
          去背单词继续巩固
        </View>
      )}
    </View>
  );
}
