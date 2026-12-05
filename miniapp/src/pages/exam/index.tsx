import { useCallback, useEffect, useRef, useState } from 'react';
import { Text, View } from '@tarojs/components';
import Taro, { useDidShow } from '@tarojs/taro';
import { speak } from '../../speech';
import { learnWord, loadBankIds, markWrong, recordQuizResult, useStore } from '../../store';
import { buildChoices, fetchWordPool, shuffle } from '../../wordPool';
import type { Word } from '../../types';
import './index.css';
import Icon from '../../components/Icon';

/**
 * SAT 模拟考试（小程序版）
 *
 * 对齐 web 端规则：20 题（前 10 题看词选义、后 10 题看义选词），
 * 全对 40 金币、最多错 3 题 20 金币、错 4 题以上不及格。
 * 与 web 端的一点差异：结算发币放在事件回调里（web 端写在渲染期，会重复发币）。
 */

const TOTAL = 20;
const HALF = 10;
const PASS_WRONG = 3;
const PERFECT_COINS = 40;
const PASS_COINS = 20;
const OPTION_LABELS = ['A', 'B', 'C', 'D'];

type Phase = 'intro' | 'playing' | 'result';
type StemType = 'word-to-meaning' | 'meaning-to-word';

interface Question {
  word: Word;
  type: StemType;
  options: { text: string; correct: boolean }[];
}

function fmtTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

export default function ExamPage() {
  const { user, bankIds } = useStore();

  const [phase, setPhase] = useState<Phase>('intro');
  const [pool, setPool] = useState<Word[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [questions, setQuestions] = useState<Question[]>([]);
  const [idx, setIdx] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [correct, setCorrect] = useState(0);
  const [wrong, setWrong] = useState(0);
  const [coins, setCoins] = useState(0);
  const [elapsed, setElapsed] = useState(0);

  const correctRef = useRef(0);
  const startRef = useRef(0);
  const settledRef = useRef(false);

  /** 拉取考卷词池：优先已学过的词，不足时用题库词补足 */
  const loadPool = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      if (!bankIds) void loadBankIds();
      const words = await fetchWordPool({
        bankIds: bankIds || null,
        learned: user?.learnedWords || [],
        bankId: user?.selectedBank || 'core',
        learnedCount: 60,
        bankCount: 90,
      });
      setPool(words);
    } catch (err) {
      setError((err as Error)?.message || '题库加载失败，请检查后端服务是否已启动');
    } finally {
      setLoading(false);
    }
  }, [user, bankIds]);

  useEffect(() => {
    void loadPool();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 首次显示交给上面的 mount effect，避免进页面重复请求；返回页面时再刷新词池
  const firstShowRef = useRef(true);
  useDidShow(() => {
    if (firstShowRef.current) {
      firstShowRef.current = false;
      return;
    }
    if (phase !== 'playing') void loadPool();
  });

  // 计时器：作答期间每秒刷新「用时」
  useEffect(() => {
    if (phase !== 'playing') return;
    const timer = setInterval(() => {
      setElapsed(Math.floor((Date.now() - startRef.current) / 1000));
    }, 1000);
    return () => clearInterval(timer);
  }, [phase]);

  /** 组卷：前 10 题看词选义、后 10 题看义选词；词池不足时循环取词 */
  const buildExam = useCallback((words: Word[]): Question[] => {
    const unique = new Map<number, Word>();
    words.forEach((w) => {
      if (!unique.has(w.id)) unique.set(w.id, w);
    });
    const all = [...unique.values()];
    if (!all.length) return [];
    let list = shuffle(all);
    while (list.length < TOTAL) list = [...list, ...shuffle(all)];
    list = list.slice(0, TOTAL);

    const qs: Question[] = [];
    list.forEach((word, i) => {
      const type: StemType = i < HALF ? 'word-to-meaning' : 'meaning-to-word';
      const options = buildChoices(words, word, type === 'word-to-meaning' ? 'meaning' : 'word');
      if (options.length >= 2) qs.push({ word, type, options });
    });
    return qs;
  }, []);

  const startExam = () => {
    const qs = buildExam(pool);
    if (qs.length < 4) {
      void Taro.showToast({ title: '可用单词不足，稍后再试', icon: 'none' });
      return;
    }
    correctRef.current = 0;
    settledRef.current = false;
    startRef.current = Date.now();
    setQuestions(qs);
    setIdx(0);
    setPicked(null);
    setCorrect(0);
    setWrong(0);
    setCoins(0);
    setElapsed(0);
    setPhase('playing');
  };

  const choose = (optionIndex: number) => {
    if (phase !== 'playing' || picked !== null) return;
    const q = questions[idx];
    if (!q) return;
    setPicked(optionIndex);
    const option = q.options[optionIndex];
    if (option?.correct) {
      correctRef.current += 1;
      setCorrect(correctRef.current);
      learnWord(q.word.id);
      Taro.vibrateShort({ type: 'light' }).catch(() => undefined);
    } else {
      setWrong((n) => n + 1);
      markWrong(q.word.id);
    }
  };

  /** 交卷结算：只在事件回调里执行一次，避免渲染期重复发币 */
  const settle = () => {
    if (settledRef.current) return;
    settledRef.current = true;
    const total = questions.length;
    const cor = correctRef.current;
    const wrongCount = total - cor;
    const perfect = wrongCount === 0;
    const passed = wrongCount <= PASS_WRONG;
    const earned = perfect ? PERFECT_COINS : passed ? PASS_COINS : 0;
    setCoins(earned);
    setElapsed(Math.floor((Date.now() - startRef.current) / 1000));
    setPhase('result');
    recordQuizResult({ correct: cor, total, coinsEarned: earned, mode: 'exam' });
  };

  const next = () => {
    if (picked === null) return;
    if (idx + 1 >= questions.length) {
      settle();
      return;
    }
    setIdx(idx + 1);
    setPicked(null);
  };

  /* ── 答题页 ── */
  if (phase === 'playing') {
    const question = questions[idx];
    if (!question) {
      return (
        <View className='page'>
          <View className='card empty'>
            <Icon name="pen" size={72} className="empty__icon" />
            <Text className='empty__title'>题目生成失败</Text>
            <View className='btn btn-primary' style={{ marginTop: '28rpx' }} onClick={() => setPhase('intro')}>
              返回考试说明
            </View>
          </View>
        </View>
      );
    }
    const pickedOption = picked === null ? null : question.options[picked];
    const isWordStem = question.type === 'word-to-meaning';

    return (
      <View className='page'>
        <View className='exam-bar'>
          <View className='exam-bar__cell'>
            <Text className='exam-bar__label'>进度</Text>
            <Text className='exam-bar__value'>
              {idx + 1}
              <Text className='exam-bar__total'> / {questions.length}</Text>
            </Text>
          </View>
          <View className='exam-bar__cell exam-bar__cell--mid'>
            <Text className='exam-bar__label'>用时</Text>
            <View className="exam-bar__value icon-row"><Icon name="clock" size={30} /><Text className='exam-bar__value'>{fmtTime(elapsed)}</Text></View>
          </View>
          <View className='exam-bar__cell exam-bar__cell--right'>
            <Text className='exam-bar__label'>答对</Text>
            <View className="exam-bar__value exam-bar__value--ok icon-row"><Icon name="check" size={30} /><Text className='exam-bar__value exam-bar__value--ok'>{correct}</Text></View>
          </View>
        </View>

        <View className='progress' style={{ marginTop: '16rpx' }}>
          <View className='progress__bar progress__bar--green' style={{ width: `${((idx + 1) / questions.length) * 100}%` }} />
        </View>

        <View className='exam-card'>
          <Text className={`exam-card__badge ${isWordStem ? 'exam-card__badge--blue' : 'exam-card__badge--violet'}`}>
            {isWordStem ? '选择题' : '反向题'}
          </Text>
          <Text className='exam-card__hint'>{isWordStem ? '请选择下列单词的中文意思' : '请选择下列释义对应的单词'}</Text>
          <Text className={`exam-card__stem ${isWordStem ? '' : 'exam-card__stem--meaning'}`}>
            {isWordStem ? question.word.word : question.word.meaning}
          </Text>
          {isWordStem && !!question.word.phonetic && <Text className='exam-card__phonetic'>{question.word.phonetic}</Text>}
          {isWordStem && (
            <View className='exam-card__speak icon-row' onClick={() => speak(question.word.word)}><Icon name="volume" size={30} /><Text>听发音</Text></View>
          )}
        </View>

        <View className='options'>
          {question.options.map((option, i) => {
            const isAnswer = option.correct;
            const isPicked = i === picked;
            let cls = 'option';
            if (picked !== null) {
              if (isAnswer) cls += ' option--right';
              else if (isPicked) cls += ' option--wrong';
            }
            return (
              <View key={`${option.text}-${i}`} className={cls} onClick={() => choose(i)}>
                <Text className='option__label'>{OPTION_LABELS[i]}</Text>
                <Text className='option__text'>{option.text}</Text>
                {picked !== null && isAnswer && <Icon name="check" size={30} className="option__mark" />}
                {picked !== null && isPicked && !isAnswer && <Icon name="x" size={30} className="option__mark option__mark--bad" />}
              </View>
            );
          })}
        </View>

        {pickedOption && (
          <View className={`feedback ${pickedOption.correct ? 'feedback--right' : 'feedback--wrong'}`}>
            <Text className='feedback__title'>
              {pickedOption.correct ? '答对了' : '答错了，这个词已进错题本'}
            </Text>
            <Text className='feedback__explain'>
              {question.word.word} {question.word.phonetic} · {question.word.meaning}
            </Text>
          </View>
        )}

        {picked !== null && (
          <View className='btn btn-primary' style={{ marginTop: '26rpx' }} onClick={next}>
            {idx + 1 >= questions.length ? '交卷看成绩' : '下一题'}
          </View>
        )}

        <Text className='muted' style={{ display: 'block', textAlign: 'center', marginTop: '20rpx' }}>
          答对 {correct} 题 · 答错 {wrong} 题 · 最多错 {PASS_WRONG} 题可通过
        </Text>
      </View>
    );
  }

  /* ── 结算页 ── */
  if (phase === 'result') {
    const total = questions.length;
    const wrongCount = total - correct;
    const perfect = wrongCount === 0;
    const passed = wrongCount <= PASS_WRONG;
    const rate = total ? Math.round((correct / total) * 100) : 0;
    return (
      <View className='page'>
        <View className='card result'>
          <Icon name={perfect ? 'trophy' : passed ? 'party' : 'dumbbell'} size={80} className='result__icon' />
          <Text className='result__title'>{perfect ? '满分通过！' : passed ? '考试通过' : '本次不及格'}</Text>
          <Text className='result__rate'>{rate}%</Text>
          <Text className='muted'>
            答对 {correct} / {total} 题 · 用时 {fmtTime(elapsed)}
          </Text>
          <Text className={coins > 0 ? 'result__coins' : 'result__coins result__coins--none'}>
            {coins > 0 ? `奖励 ${coins} 金币` : `错 ${wrongCount} 题，超过 ${PASS_WRONG} 题上限，本场没有金币`}
          </Text>

          <View className='result__box'>
            <Text className='result__box-title'>考试规则</Text>
            <View className="rule icon-row"><Icon name="check" size={30} /><Text className='rule'>全部答对：{PERFECT_COINS} 金币</Text></View>
            <View className="rule icon-row"><Icon name="warning" size={30} /><Text className='rule'>最多错 {PASS_WRONG} 题：{PASS_COINS} 金币</Text></View>
            <View className="rule icon-row"><Icon name="x" size={30} /><Text className='rule'>错 4 题以上：不及格</Text></View>
          </View>

          <View className='btn btn-primary' style={{ marginTop: '32rpx' }} onClick={startExam}>
            再来一场
          </View>
          <View className='btn btn-ghost' style={{ marginTop: '20rpx' }} onClick={() => Taro.switchTab({ url: '/pages/wrong/index' })}>
            去错题本复习
          </View>
        </View>
        <Text className='muted' style={{ display: 'block', textAlign: 'center', marginTop: '24rpx' }}>
          本轮成绩已计入刷题统计，可在「我的」查看
        </Text>
      </View>
    );
  }

  /* ── 说明页 ── */
  const readyCount = new Set(pool.map((w) => w.id)).size;

  return (
    <View className='page'>
      <View className='exam-hero'>
        <Icon name="target" size={72} className="exam-hero__icon" />
        <Text className='exam-hero__title'>SAT 模拟考试</Text>
        <Text className='exam-hero__desc'>共 {TOTAL} 题 · 前 10 题看单词选意思，后 10 题看意思选单词</Text>
      </View>

      <View className='card mt'>
        <View className="section-title icon-row"><Icon name="clipboard" size={30} /><Text className='section-title'>考试规则</Text></View>
        <Text className='rule'>🅰️ 每题四个选项，选中即判分，不能修改</Text>
        <View className="rule icon-row"><Icon name="check" size={30} /><Text className='rule'>全部答对：获得 {PERFECT_COINS} 金币</Text></View>
        <View className="rule icon-row"><Icon name="warning" size={30} /><Text className='rule'>最多错 {PASS_WRONG} 题：获得 {PASS_COINS} 金币</Text></View>
        <View className="rule icon-row"><Icon name="x" size={30} /><Text className='rule'>错 4 题以上：考试失败（成绩仍计入刷题统计）</Text></View>
        <View className="rule icon-row"><Icon name="clock" size={30} /><Text className='rule'>开始后自动计时，交卷时显示用时</Text></View>
        <View className="rule icon-row"><Icon name="library" size={30} /><Text className='rule'>考卷优先取「已学过的词」，不足时从题库补充（当前可用 {readyCount} 词）
        </Text></View>
      </View>

      {!!error && (
        <View className='card mt'>
          <View className="feedback__title icon-row"><Icon name="warning" size={30} /><Text className='feedback__title'>{error}</Text></View>
          <Text className='rule'>请确认后端服务已启动（默认 http://localhost:3000）</Text>
        </View>
      )}

      <View
        className={`btn ${loading || readyCount < 4 ? 'btn-plain' : 'btn-primary'}`}
        style={{ marginTop: '32rpx' }}
        onClick={startExam}
      >
        {loading ? '正在准备考卷…' : readyCount < 4 ? '可用单词不足' : '开始考试'}
      </View>

      <View className='btn btn-plain' style={{ marginTop: '20rpx' }} onClick={() => void loadPool()}>
        重新加载题库
      </View>

      <Text className='muted' style={{ display: 'block', textAlign: 'center', marginTop: '24rpx' }}>
        想先热身？可以去「刷真题」练几轮再来考试
      </Text>
    </View>
  );
}
