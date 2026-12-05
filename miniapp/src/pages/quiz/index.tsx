import { useState } from 'react';
import { Picker, Text, Textarea, View } from '@tarojs/components';
import Taro, { useDidHide, useDidShow } from '@tarojs/taro';
import * as api from '../../api';
import { speak } from '../../speech';
import { flushSync, learnWord, loadMeta, markWrong, recordQuizResult, updateUser, useStore } from '../../store';
import { PAPER_TYPE_LABELS } from '../../types';
import type { PastPaper } from '../../types';
import './index.css';
import Icon from '../../components/Icon';

const ROUND_SIZE = 10;
const OPTION_LABELS = ['A', 'B', 'C', 'D', 'E', 'F'];

export default function Quiz() {
  const { user, meta } = useStore();

  const [year, setYear] = useState(0); // 0 = 随机全部年份
  const [papers, setPapers] = useState<PastPaper[]>([]);
  const [idx, setIdx] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [correctCount, setCorrectCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [finished, setFinished] = useState(false);
  const [bonus, setBonus] = useState(0);
  const [teachText, setTeachText] = useState('');
  const [teachResult, setTeachResult] = useState<'got' | 'partial' | 'off' | null>(null);

  const paper = papers[idx];
  const answered = picked !== null;

  const years = meta?.years || [];
  const yearLabels = ['随机全部年份', ...years.map((y) => `${y.year} 年（${y.count} 题）`)];
  const yearValues = [0, ...years.map((y) => y.year)];
  const pickerIndex = Math.max(0, yearValues.indexOf(year));

  useDidShow(() => {
    void loadMeta();
  });

  useDidHide(() => {
    void flushSync();
  });

  const start = async (targetYear: number) => {
    setLoading(true);
    setError('');
    setFinished(false);
    try {
      const res = await api.getPapers({
        year: targetYear || undefined,
        limit: ROUND_SIZE,
        random: !targetYear,
      });
      if (!res.papers.length) {
        setError('该条件下没有取到真题，换一个年份试试');
        setPapers([]);
        return;
      }
      setPapers(res.papers);
      setIdx(0);
      setPicked(null);
      setCorrectCount(0);
      setBonus(0);
    } catch (err) {
      setError((err as Error)?.message || '真题加载失败，请检查后端服务是否已启动');
    } finally {
      setLoading(false);
    }
  };

  const choose = (optionIndex: number) => {
    if (answered || !paper) return;
    setPicked(optionIndex);
    if (optionIndex === paper.answerIndex) {
      setCorrectCount((n) => n + 1);
      learnWord(paper.wordId); // 真题里做对的词，视为已掌握
      Taro.vibrateShort({ type: 'light' }).catch(() => undefined);
    } else {
      markWrong(paper.wordId); // 做错的词进错题本
    }
  };

  const submitTeachBack = () => {
    if (!paper || !teachText.trim()) return;
    const answer = teachText.trim().toLowerCase();
    const correct = paper.options[paper.answerIndex].toLowerCase();
    const hit = answer.includes(correct) || answer.includes(paper.word.toLowerCase());
    const reason = /因为|所以|意思|搭配|语气|语境|说明/.test(teachText);
    const result: 'got' | 'partial' | 'off' = hit && reason ? 'got' : (hit || reason) ? 'partial' : 'off';
    setTeachResult(result);
    updateUser((u) => {
      u.teachBack = {
        ...(u.teachBack || {}),
        [`q${paper.id}`]: { text: teachText.trim(), result, at: new Date().toISOString() },
      };
    });
  };

  const nextQuestion = () => {
    setTeachText('');
    setTeachResult(null);
    if (idx + 1 >= papers.length) {
      finish(correctCount);
      return;
    }
    setIdx(idx + 1);
    setPicked(null);
  };

  const finish = (correct: number) => {
    const total = papers.length;
    const rate = total ? correct / total : 0;
    const reward = rate >= 0.8 ? 10 : rate >= 0.5 ? 5 : 2;
    setBonus(reward);
    setFinished(true);
    recordQuizResult({ correct, total, coinsEarned: reward, mode: year ? `year-${year}` : 'random' });
  };

  const currentRate = idx === 0 && picked === null ? 0 : Math.round((correctCount / Math.max(1, idx + (answered ? 1 : 0))) * 100);

  /* ── 结算页 ── */
  if (finished) {
    const total = papers.length;
    const rate = total ? Math.round((correctCount / total) * 100) : 0;
    return (
      <View className='page'>
        <View className='result'>
          <Icon name={rate >= 80 ? 'trophy' : rate >= 50 ? 'dumbbell' : 'sprout'} size={80} className='result__icon' />
          <Text className='result__title'>本轮完成</Text>
          <Text className='result__rate'>{rate}%</Text>
          <Text className='result__desc'>
            答对 {correctCount} / {total} 题 · 结算奖励 {bonus} 金币
          </Text>
          <Text className='result__tip'>
            {rate >= 80 ? '太棒了，继续保持！' : rate >= 50 ? '不错，错题记得回看一遍' : '别急，先背熟错题本里的词'}
          </Text>
        </View>

        <View className='card'>
          <View className='row stats'>
            <View className='stat'>
              <Text className='stat__num'>{correctCount}</Text>
              <Text className='stat__label'>答对</Text>
            </View>
            <View className='stat'>
              <Text className='stat__num'>{total - correctCount}</Text>
              <Text className='stat__label'>答错</Text>
            </View>
            <View className='stat'>
              <Text className='stat__num'>{user?.coins ?? 0}</Text>
              <Text className='stat__label'>金币</Text>
            </View>
          </View>
        </View>

        <View className='btn btn-primary mt' onClick={() => start(year)}>
          再来一轮
        </View>
        <View className='btn btn-ghost' style={{ marginTop: '20rpx' }} onClick={() => Taro.switchTab({ url: '/pages/wrong/index' })}>
          去错题本复习
        </View>
        <View className='btn btn-plain' style={{ marginTop: '20rpx' }} onClick={() => setFinished(false)}>
          返回选题
        </View>
      </View>
    );
  }

  /* ── 选题页 ── */
  if (!paper) {
    return (
      <View className='page'>
        <View className='quiz-head'>
          <View className="quiz-head__title icon-row"><Icon name="pen" size={30} /><Text className='quiz-head__title'>历年 SAT 真题</Text></View>
          <Text className='quiz-head__desc'>
            近三十年真题题库，每题标注年份与来源场次，做完立即看解析。
          </Text>
          <View className='quiz-head__stats'>
            <Text>共 {meta?.paperCount ?? '—'} 题</Text>
            <Text>跨度 {meta?.yearRange ?? '—'}</Text>
          </View>
        </View>

        <View className='card mt'>
          <Text className='section-title'>选择出题范围</Text>
          <Picker
            mode='selector'
            range={yearLabels}
            value={pickerIndex}
            onChange={(event) => {
              const next = yearValues[Number(event.detail.value)] ?? 0;
              setYear(next);
            }}
          >
            <View className='picker'>
              <Text className='picker__value'>{yearLabels[pickerIndex]}</Text>
              <Text className='picker__arrow'>▼</Text>
            </View>
          </Picker>
          <Text className='muted' style={{ display: 'block', marginTop: '14rpx' }}>
            每轮 {ROUND_SIZE} 题，答对一题该单词记为已掌握，答错自动进错题本
          </Text>
        </View>

        {!!error && (
          <View className='card'>
            <View className="muted icon-row"><Icon name="warning" size={30} /><Text className='muted'>{error}</Text></View>
          </View>
        )}

        <View className='btn btn-amber' style={{ marginTop: '32rpx' }} onClick={() => start(year)}>
          {loading ? '正在抽题…' : `开始刷题（${year ? `${year} 年` : '随机'}）`}
        </View>

        <View className='card mt'>
          <Text className='section-title'>刷题小技巧</Text>
          <Text className='muted' style={{ display: 'block' }}>① 先读句子找线索词，再看选项，正确率会明显提升</Text>
          <Text className='muted' style={{ display: 'block', marginTop: '8rpx' }}>② Words in Context 类题目，优先选与语境搭配最自然的词</Text>
          <Text className='muted' style={{ display: 'block', marginTop: '8rpx' }}>③ 做错的词会自动进错题本，配合「背单词」一起复习效果最好</Text>
        </View>
      </View>
    );
  }

  /* ── 答题页 ── */
  const segments = paper.passage.split(/(_{2,})/);

  return (
    <View className='page'>
      <View className='quiz-bar'>
        <Text className='quiz-bar__idx'>第 {idx + 1} / {papers.length} 题</Text>
        <View className='quiz-bar__right'>
          <Text className='tag tag--amber'>{paper.year} · {paper.region}</Text>
          <Text className='quiz-bar__rate'>正确率 {currentRate}%</Text>
        </View>
      </View>

      <View className='quiz-card'>
        <View className='quiz-card__head'>
          <Text className='tag'>{PAPER_TYPE_LABELS[paper.type]}</Text>
          <Text className='quiz-card__source'>{paper.source}</Text>
        </View>

        <View className='quiz-card__passage'>
          <Text className='quiz-card__passage-text'>
            {segments.map((part, i) =>
              /^_{2,}$/.test(part) ? (
                <Text key={i} className='quiz-card__blank'>______</Text>
              ) : (
                <Text key={i}>{part}</Text>
              ),
            )}
          </Text>
          <View className='quiz-card__word icon-row' onClick={() => speak(paper.word)}><Icon name="volume" size={30} /><Text>考查单词：{paper.word}</Text></View>
        </View>

        <View className='options'>
          {paper.options.map((option, i) => {
            const isAnswer = i === paper.answerIndex;
            const isPicked = i === picked;
            let cls = 'option';
            if (answered) {
              if (isAnswer) cls += ' option--right';
              else if (isPicked) cls += ' option--wrong';
              else cls += ' option--dim';
            }
            return (
              <View key={option} className={cls} onClick={() => choose(i)}>
                <Text className='option__label'>{OPTION_LABELS[i] || i + 1}</Text>
                <Text className='option__text'>{option}</Text>
                {answered && isAnswer && <Icon name="check" size={30} className="option__mark" />}
                {answered && isPicked && !isAnswer && <Icon name="x" size={30} className="option__mark" />}
              </View>
            );
          })}
        </View>
      </View>

      {answered && (
        <View className={`feedback ${picked === paper.answerIndex ? 'feedback--right' : 'feedback--wrong'}`}>
          <Text className='feedback__title'>
            {picked === paper.answerIndex ? '回答正确' : `回答错误，正确答案：${paper.options[paper.answerIndex]}`}
          </Text>
          <Text className='feedback__explain'>{paper.explanation}</Text>
          {!!paper.passageZh && <Text className='feedback__zh'>译文：{paper.passageZh}</Text>}
        </View>
      )}

      {answered && !!paper && (
        <View className='card mt'>
          <Text className='section-title'>轮到你讲：为什么选它？</Text>
          <Text className='muted'>AI 只挑漏，不替你写答案。小程序端用本地规则检查。</Text>
          <Textarea value={teachText} onInput={(e) => setTeachText(e.detail.value)} placeholder='用一两句话讲讲你的理由'
            maxlength={200} style={{ width: '100%', minHeight: '140rpx', marginTop: '16rpx', padding: '16rpx', background: '#f8fafc', borderRadius: '16rpx', fontSize: '28rpx' }} />
          <View className='btn btn-primary' style={{ marginTop: '16rpx' }} onClick={submitTeachBack}>讲给我听</View>
          {teachResult && (
            <Text className='muted' style={{ marginTop: '16rpx', display: 'block' }}>
              {teachResult === 'got' ? '抓到了：你说到了关键词和理由。' : teachResult === 'partial' ? '漏了一点：再说说它和前后文怎么搭配。' : `讲偏了：回到句子看「${paper.word}」。${paper.explanation}`}
            </Text>
          )}
        </View>
      )}

      {answered && (
        <View className='btn btn-primary' style={{ marginTop: '26rpx' }} onClick={nextQuestion}>
          {idx + 1 >= papers.length ? '查看成绩' : '下一题'}
        </View>
      )}

      {!answered && (
        <Text className='muted center' style={{ marginTop: '26rpx', display: 'block' }}>
          选择一个答案后，会立即显示解析
        </Text>
      )}
    </View>
  );
}
