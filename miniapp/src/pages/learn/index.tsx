import { useEffect, useRef, useState } from 'react';
import { Text, View } from '@tarojs/components';
import Taro, { useDidHide, useDidShow } from '@tarojs/taro';
import * as api from '../../api';
import { DEFAULT_BANK, findBank } from '../../banks';
import { speak } from '../../speech';
import { flushSync, getSelectedBank, loadBankIds, markWrong, queueForProof, useStore } from '../../store';
import type { PastPaper, Word } from '../../types';
import './index.css';
import Icon from '../../components/Icon';

const PAGE_SIZE = 30;
const PREFETCH_AT = 4;

export default function Learn() {
  const { user, bankIds } = useStore();

  const [bankId, setBankId] = useState(getSelectedBank() || DEFAULT_BANK);
  const [words, setWords] = useState<Word[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [idx, setIdx] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [showMeaning, setShowMeaning] = useState(false);
  const [papers, setPapers] = useState<PastPaper[]>([]);
  const [paperLoading, setPaperLoading] = useState(false);
  /** 同一时刻只允许一个分页请求，避免预加载与手动翻页重复拉同一页 */
  const loadingPage = useRef(0);

  const bank = findBank(bankId);
  const word = words[idx];
  const learnedSet = new Set(user?.learnedWords || []);
  const wrongSet = new Set(user?.wrongWords || []);

  const bankWordIds = bankIds?.[bankId] || [];
  const bankLearned = bankWordIds.length ? bankWordIds.filter((id) => learnedSet.has(id)).length : 0;
  const bankPercent = bankWordIds.length ? Math.round((bankLearned / bankWordIds.length) * 100) : 0;

  async function loadPage(targetPage: number): Promise<boolean> {
    if (loadingPage.current) return false;
    loadingPage.current = targetPage;
    setLoading(true);
    setError('');
    try {
      const res = await api.getWords({ bank: bankId, page: targetPage, pageSize: PAGE_SIZE });
      setTotal(res.total);
      setPage(targetPage);
      setWords((prev) => {
        if (targetPage === 1) return res.words;
        const seen = new Set(prev.map((w) => w.id));
        return [...prev, ...res.words.filter((w) => !seen.has(w.id))];
      });
      return true;
    } catch (err) {
      setError((err as Error)?.message || '单词加载失败，请检查后端服务是否已启动');
      return false;
    } finally {
      loadingPage.current = 0;
      setLoading(false);
    }
  }

  // 换词库时重新从第一页开始
  useEffect(() => {
    setWords([]);
    setIdx(0);
    setShowMeaning(false);
    setPapers([]);
    void loadPage(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bankId]);

  useDidShow(() => {
    void loadBankIds();
    const current = getSelectedBank() || DEFAULT_BANK;
    if (current !== bankId) setBankId(current);
  });

  useDidHide(() => {
    void flushSync();
  });

  const resetCard = () => {
    setShowMeaning(false);
    setPapers([]);
  };

  const advance = () => {
    setIdx((current) => current + 1);
    resetCard();
  };

  const next = () => {
    if (idx + 1 < words.length) {
      advance();
      if (words.length - (idx + 1) <= PREFETCH_AT && words.length < total) void loadPage(page + 1);
      return;
    }
    if (words.length < total) {
      // 本页已学完但还有未加载的词：先把下一页取回来再前进
      void loadPage(page + 1).then((ok) => {
        if (ok) advance();
      });
      return;
    }
    Taro.showToast({ title: '本轮已学完', icon: 'none' });
  };

  const prev = () => {
    if (idx === 0) {
      Taro.showToast({ title: '已经是第一个了', icon: 'none' });
      return;
    }
    setIdx(idx - 1);
    resetCard();
  };

  const onKnow = () => {
    if (!word) return;
    queueForProof(word.id);
    speak(word.word);
    Taro.showModal({
      title: '先记下来',
      content: `「${word.word}」已加入待验证。要拿到金币，需答对验证题证明真的会了 —— 去网页端「掌握验证」完成。`,
      confirmText: '知道了',
      showCancel: false,
    });
    next();
  };

  const onUnknown = () => {
    if (!word) return;
    markWrong(word.id);
    Taro.showToast({ title: '已加入错题本', icon: 'none', duration: 900 });
    next();
  };

  const loadPapers = async () => {
    if (!word) return;
    if (papers.length) {
      setPapers([]);
      return;
    }
    setPaperLoading(true);
    try {
      const res = await api.getPapers({ wordId: word.id, limit: 3 });
      setPapers(res.papers);
      if (!res.papers.length) Taro.showToast({ title: '该词暂无关联真题', icon: 'none' });
    } catch {
      Taro.showToast({ title: '真题加载失败', icon: 'none' });
    } finally {
      setPaperLoading(false);
    }
  };

  if (error) {
    return (
      <View className='page'>
        <View className='card empty'>
          <Icon name="tools" size={72} className="empty__icon" />
          <Text className='empty__title'>题库连接失败</Text>
          <Text className='empty__desc'>{error}</Text>
          <View className='btn btn-primary' style={{ marginTop: '28rpx' }} onClick={() => loadPage(1)}>
            重新加载
          </View>
        </View>
        <View className='card'>
          <Text className='section-title'>排查提示</Text>
          <Text className='muted' style={{ display: 'block' }}>1. 确认后端已启动（server 目录执行 npm run dev）</Text>
          <Text className='muted' style={{ display: 'block', marginTop: '8rpx' }}>2. 微信开发者工具「详情 → 本地设置」勾选“不校验合法域名”</Text>
          <Text className='muted' style={{ display: 'block', marginTop: '8rpx' }}>3. 正式发布需把 server 部署到已备案的 HTTPS 域名</Text>
        </View>
      </View>
    );
  }

  return (
    <View className='page'>
      {/* 词库进度 */}
      <View className='learn-head'>
        <View className='row-between'>
          <View className="row"><Icon name={bank.icon} size={30} /><Text className='learn-head__name'>{bank.name}</Text></View>
          <Text className='learn-head__switch' onClick={() => Taro.navigateTo({ url: '/pages/bank/index' })}>
            切换题库
          </Text>
        </View>
        <View className='progress' style={{ marginTop: '18rpx' }}>
          <View className='progress__bar' style={{ width: `${bankPercent}%` }} />
        </View>
        <Text className='learn-head__meta'>
          本词库已学 {bankLearned} / {bankWordIds.length || total || '—'} · 已掌握 {bankPercent}%
        </Text>
      </View>

      {!word && (
        <View className='card mt empty'>
          <Icon name="book" size={72} className="empty__icon" />
          <Text className='empty__title'>{loading ? '正在加载单词…' : '这里还没有单词'}</Text>
          {!loading && <Text className='empty__desc'>试试切换到其它词库</Text>}
        </View>
      )}

      {word && (
        <View className='word-card'>
          <View className='word-card__top'>
            <Text className='word-card__idx'>
              第 {idx + 1} / {total || words.length} 个
            </Text>
            <View className='word-card__tags'>
              {learnedSet.has(word.id) && <Text className='tag'>已学过</Text>}
              {wrongSet.has(word.id) && <Text className='tag tag--rose'>错题</Text>}
            </View>
          </View>

          <Text className='word-card__word' onClick={() => speak(word.word)}>{word.word}</Text>
          <Text className='word-card__phonetic'>{word.phonetic}</Text>

          <View className='word-card__speak' onClick={() => speak(word.word)}>
            <View className="icon-row"><Icon name="volume" size={30} /><Text>点一下听发音</Text></View>
          </View>

          {showMeaning ? (
            <View className='word-card__body'>
              <Text className='word-card__meaning'>{word.meaning}</Text>

              {!!word.example && (
                <View className='example'>
                  <Text className='example__en'>{word.example}</Text>
                  {!!word.exampleMeaning && <Text className='example__zh'>{word.exampleMeaning}</Text>}
                  <View className='example__speak icon-row' onClick={() => speak(word.example)}><Icon name="volume" size={28} /><Text>朗读例句</Text></View>
                </View>
              )}

              <Text className='word-card__papers' onClick={loadPapers}>
                {paperLoading ? '正在查真题…' : papers.length ? '收起真题 ▲' : '看看这个词在真题里怎么考 ▼'}
              </Text>

              {papers.map((paper) => (
                <View key={paper.id} className='paper-mini'>
                  <View className='paper-mini__head'>
                    <Text className='tag tag--amber'>{paper.year} · {paper.region}</Text>
                    <Text className='paper-mini__source'>{paper.source}</Text>
                  </View>
                  <Text className='paper-mini__passage'>{paper.passage}</Text>
                  <Text className='paper-mini__answer'>
                    答案：{paper.options[paper.answerIndex]}
                  </Text>
                  <Text className='paper-mini__explain'>{paper.explanation}</Text>
                </View>
              ))}
            </View>
          ) : (
            <View className='word-card__reveal' onClick={() => setShowMeaning(true)}>
              <View className="icon-row"><Icon name="hand" size={30} /><Text>先自己回想一下，点这里看释义</Text></View>
            </View>
          )}
        </View>
      )}

      {word && (
        <View className='actions'>
          <View className='btn btn-plain actions__unknown' onClick={onUnknown}>
            <Text>不认识</Text>
            <Text className='actions__hint'>加入错题本</Text>
          </View>
          <View className='btn btn-primary actions__know' onClick={onKnow}>
            <Text>认识</Text>
            <Text className='actions__hint'>+1 金币</Text>
          </View>
        </View>
      )}

      {word && (
        <View className='nav-row'>
          <View className='nav-row__item' onClick={prev}>
            <Text>← 上一个</Text>
          </View>
          <View className='nav-row__item' onClick={loadPapers}>
            <Text>{paperLoading ? '查询中…' : '看真题'}</Text>
          </View>
          <View className='nav-row__item' onClick={next}>
            <Text>下一个 →</Text>
          </View>
        </View>
      )}

      <Text className='muted center' style={{ marginTop: '24rpx' }}>
        {loading ? '正在加载更多单词…' : `今日已学 ${user?.todayLearnedWords.length || 0} 个 · 累计 ${user?.learnedWords.length || 0} 个`}
      </Text>
    </View>
  );
}
