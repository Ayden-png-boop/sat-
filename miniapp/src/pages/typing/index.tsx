import { useCallback, useEffect, useRef, useState } from 'react';
import { Text, View } from '@tarojs/components';
import Taro from '@tarojs/taro';
import { speak } from '../../speech';
import { addCoins, loadBankIds, useStore } from '../../store';
import { buildChoices, fetchWordPool, shuffle } from '../../wordPool';
import type { Word } from '../../types';
import './index.css';
import Icon from '../../components/Icon';

/**
 * 打字背单词（小程序版）。手机没有物理键盘，改为「看释义快速选词」：
 * 屏幕给中文释义，从 4 个英文单词里抢选正确的那个。
 * 关卡、分数、倒计时、过关规则与 web 端完全一致。
 */

const START_TIME = 45;
const TIME_BONUS = 3;
const SCORE_PER_WORD = 100;
const ERROR_COOLDOWN = 1000;
const MAX_TIME = 99;

type Phase = 'ready' | 'playing' | 'cleared' | 'failed';

/** 过关分数：L1=300, L2=800, L3=1100，之后每关 +500 */
function targetScore(level: number): number {
  if (level === 1) return 300;
  if (level === 2) return 800;
  return 1100 + (level - 3) * 500;
}

const LEVEL_BANKS = ['basic', 'core', 'polysemy', 'academic', 'challenge'];

function levelInfo(level: number): { name: string; bank: string } {
  const names = ['基础', '核心', '一词多义', '学术', '挑战'];
  const idx = Math.min(level, 5) - 1;
  return { name: names[idx] || '挑战', bank: LEVEL_BANKS[idx] || 'challenge' };
}

const OPTION_LABELS = ['A', 'B', 'C', 'D'];

interface Question {
  word: Word;
  options: { text: string; correct: boolean }[];
}

interface RoundResult {
  coins: number;
  correct: number;
  wrong: number;
}

export default function TypingPage() {
  const { user, bankIds } = useStore();

  const [phase, setPhase] = useState<Phase>('ready');
  const [level, setLevel] = useState(1);
  const [score, setScore] = useState(0);
  const [timeLeft, setTimeLeft] = useState(START_TIME);
  const [question, setQuestion] = useState<Question | null>(null);
  const [picked, setPicked] = useState<number | null>(null);
  const [cooldown, setCooldown] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<RoundResult>({ coins: 0, correct: 0, wrong: 0 });

  const poolRef = useRef<Word[]>([]);
  const usedRef = useRef<Set<number>>(new Set());
  const scoreRef = useRef(0);
  const correctRef = useRef(0);
  const wrongRef = useRef(0);
  const phaseRef = useRef<Phase>('ready');
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  phaseRef.current = phase;

  const clearTimer = () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  useEffect(() => () => clearTimer(), []);

  const target = targetScore(level);
  const info = levelInfo(level);
  const progress = Math.min(100, Math.round((score / target) * 100));

  /** 取下一个词并生成 4 选 1 选项 */
  const nextQuestion = useCallback(() => {
    const pool = poolRef.current;
    if (pool.length < 4) return;
    let fresh = pool.filter((w) => !usedRef.current.has(w.id));
    if (fresh.length === 0) {
      usedRef.current = new Set();
      fresh = pool;
    }
    const word = fresh[Math.floor(Math.random() * fresh.length)];
    usedRef.current.add(word.id);
    const options = buildChoices(pool, word, 'word');
    if (options.length < 2) return;
    setQuestion({ word, options: shuffle(options) });
    setPicked(null);
  }, []);

  /** 按关卡难度拉词池（学过的词 + 对应题库随机抽样） */
  const loadPool = useCallback(async (targetLevel: number): Promise<boolean> => {
    setLoading(true);
    setError('');
    try {
      if (!bankIds) void loadBankIds();
      const { bank } = levelInfo(targetLevel);
      const pool = await fetchWordPool({
        bankIds: bankIds || null,
        learned: user?.learnedWords || [],
        bankId: bank,
        learnedCount: 25,
        bankCount: 70,
      });
      if (pool.length < 4) {
        setError('词池太小，先去「背单词」学几个词再来玩');
        return false;
      }
      poolRef.current = pool;
      return true;
    } catch (err) {
      setError((err as Error)?.message || '单词加载失败，请检查后端服务是否已启动');
      return false;
    } finally {
      setLoading(false);
    }
  }, [bankIds, user]);

  const beginRound = useCallback(async (targetLevel: number) => {
    const ok = await loadPool(targetLevel);
    if (!ok) return;
    scoreRef.current = 0;
    correctRef.current = 0;
    wrongRef.current = 0;
    usedRef.current = new Set();
    setScore(0);
    setPicked(null);
    setCooldown(false);
    clearTimer();
    nextQuestion();
    setPhase('playing');
  }, [loadPool, nextQuestion]);

  const startGame = () => {
    setTimeLeft(START_TIME);
    void beginRound(level);
  };

  const nextLevel = () => {
    const nextLv = level + 1;
    setLevel(nextLv);
    void beginRound(nextLv); // 剩余时间延续：上面不动 timeLeft
  };

  /** 倒计时：playing 期间每秒 -1，归零判失败 */
  useEffect(() => {
    if (phase !== 'playing') return;
    const iv = setInterval(() => {
      if (phaseRef.current !== 'playing') return;
      setTimeLeft((t) => {
        if (t <= 1) {
          clearInterval(iv);
          setPhase((p) => (p === 'playing' ? 'failed' : p));
          return 0;
        }
        return t - 1;
      });
    }, 1000);
    return () => clearInterval(iv);
  }, [phase, level]);

  const choose = (index: number) => {
    if (phase !== 'playing' || !question || picked !== null || cooldown) return;
    const option = question.options[index];
    setPicked(index);

    if (option.correct) {
      correctRef.current += 1;
      scoreRef.current += SCORE_PER_WORD;
      setScore(scoreRef.current);
      setTimeLeft((t) => Math.min(MAX_TIME, t + TIME_BONUS));
      Taro.vibrateShort({ type: 'light' }).catch(() => undefined);
      if (scoreRef.current >= targetScore(level)) {
        // 过关：按本轮失误数发金币（只发币，不计入刷题统计，避免污染看板正确率）
        const wrong = wrongRef.current;
        const coins = wrong === 0 ? 12 : wrong <= 3 ? 8 : 5;
        addCoins(coins);
        setResult({ coins, correct: correctRef.current, wrong });
        clearTimer();
        setPhase('cleared');
      } else {
        timerRef.current = setTimeout(() => {
          if (phaseRef.current === 'playing') nextQuestion();
        }, 260);
      }
      return;
    }

    // 选错：冷却 1 秒后换词，不加时间
    wrongRef.current += 1;
    setCooldown(true);
    clearTimer();
    timerRef.current = setTimeout(() => {
      setCooldown(false);
      if (phaseRef.current === 'playing') nextQuestion();
    }, ERROR_COOLDOWN);
  };

  /* ── 开始页 ── */
  if (phase === 'ready') {
    return (
      <View className='page'>
        <View className='game-hero'>
          <Icon name="gamepad" size={72} className="game-hero__icon" />
          <Text className='game-hero__title'>打字背单词</Text>
          <Text className='game-hero__desc'>看中文释义，抢选正确的英文单词</Text>
        </View>

        <View className='card mt'>
          <Text className='section-title'>玩法规则</Text>
          <View className='rule icon-row'><Icon name="clock" size={30} /><Text>开局 45 秒倒计时，过关后剩余时间<b>延续</b>到下一关</Text></View>
          <View className="rule icon-row"><Icon name="check" size={30} /><Text className='rule'>选对一个 +100 分、+3 秒</Text></View>
          <View className="rule icon-row"><Icon name="x" size={30} /><Text className='rule'>选错不加时间，冷却 1 秒后自动换下一个词</Text></View>
          <View className="rule icon-row"><Icon name="trophy" size={30} /><Text className='rule'>Level {level} 需要 {target} 分过关，等级越高单词越难</Text></View>
          <View className="rule icon-row"><Icon name="book" size={30} /><Text className='rule'>单词来自你学过的词 + {info.name}难度题库</Text></View>
        </View>

        {!!error && (
          <View className='card'>
            <View className="muted icon-row"><Icon name="warning" size={30} /><Text className='muted'>{error}</Text></View>
          </View>
        )}

        <View className='btn btn-amber' style={{ marginTop: '32rpx' }} onClick={startGame}>
          {loading ? '正在准备词库…' : `开始 Level ${level}`}
        </View>
        {level > 1 && (
          <Text
            className='muted'
            style={{ display: 'block', textAlign: 'center', marginTop: '20rpx' }}
            onClick={() => setLevel(1)}
          >
            重置回 Level 1
          </Text>
        )}
      </View>
    );
  }

  /* ── 过关 ── */
  if (phase === 'cleared') {
    return (
      <View className='page'>
        <View className='card result-card'>
          <Icon name="party" size={72} className="result-card__icon" />
          <Text className='result-card__title'>恭喜过关！</Text>
          <Text className='muted'>Level {level} 完成 · 得分 {score} / {target}</Text>
          <Text className='muted' style={{ display: 'block', marginTop: '10rpx' }}>
            答对 {result.correct} · 答错 {result.wrong} · 结算 +{result.coins} 金币
          </Text>
          <View className="muted icon-row" style={{ display: 'block', marginTop: '10rpx' }}><Icon name="clock" size={30} /><Text className='muted' style={{ display: 'block', marginTop: '10rpx' }}>剩余 {timeLeft} 秒会延续到下一关 · 下一关单词更难
          </Text></View>
          <View className='btn btn-amber' style={{ marginTop: '32rpx' }} onClick={nextLevel}>
            Level {level + 1} → 出发！
          </View>
          <View className='btn btn-plain' style={{ marginTop: '20rpx' }} onClick={() => Taro.navigateBack()}>
            先歇一会
          </View>
        </View>
      </View>
    );
  }

  /* ── 时间到 ── */
  if (phase === 'failed') {
    return (
      <View className='page'>
        <View className='card result-card'>
          <Icon name="alarm" size={72} className="result-card__icon" />
          <Text className='result-card__title result-card__title--warn'>时间到！</Text>
          <Text className='muted'>
            得分 {score} / {target}，还差 {Math.max(0, target - score)} 分
          </Text>
          <Text className='muted' style={{ display: 'block', marginTop: '10rpx' }}>
            本轮答对 {correctRef.current} 个 · 答错 {wrongRef.current} 个
          </Text>
          <View className='btn btn-primary' style={{ marginTop: '32rpx' }} onClick={startGame}>
            再来一次
          </View>
          <View className='btn btn-plain' style={{ marginTop: '20rpx' }} onClick={() => Taro.navigateBack()}>
            返回
          </View>
        </View>
      </View>
    );
  }

  /* ── 游戏中 ── */
  const lowTime = timeLeft <= 10;

  return (
    <View className='page'>
      <View className='game-bar'>
        <View className='game-bar__cell'>
          <Text className='game-bar__label'>得分</Text>
          <Text className='game-bar__value'>{score}</Text>
        </View>
        <Text className='tag tag--amber'>Level {level} · {info.name}</Text>
        <View className='game-bar__cell game-bar__cell--right'>
          <Text className='game-bar__label'>剩余时间</Text>
          <Text className={`game-bar__value ${lowTime ? 'game-bar__value--low' : ''}`}>{timeLeft}s</Text>
        </View>
      </View>

      <View className='progress' style={{ marginTop: '18rpx' }}>
        <View className='progress__bar progress__bar--amber' style={{ width: `${progress}%` }} />
      </View>
      <Text className='muted' style={{ display: 'block', marginTop: '8rpx', textAlign: 'right' }}>
        {score} / {target} 分（再拿 {Math.max(0, target - score)} 分过关）
      </Text>

      <View className='card question-card mt'>
        <Text className='question-card__hint'>请选出下面释义对应的单词</Text>
        <Text className='question-card__meaning'>{question?.word.meaning || '——'}</Text>
        {question && (
          <View className='question-card__speak' onClick={() => speak(question.word.word)}>
            <View className="icon-row"><Icon name="volume" size={30} /><Text>听一下发音</Text></View>
          </View>
        )}
      </View>

      <View className='options'>
        {question?.options.map((option, i) => {
          const isRight = option.correct;
          const isPicked = i === picked;
          let cls = 'option';
          if (picked !== null) {
            if (isRight) cls += ' option--right';
            else if (isPicked) cls += ' option--wrong';
            else cls += ' option--dim';
          }
          return (
            <View key={option.text} className={cls} onClick={() => choose(i)}>
              <Text className='option__label'>{OPTION_LABELS[i]}</Text>
              <Text className='option__text'>{option.text}</Text>
              {picked !== null && isRight && <Icon name="check" size={30} className="option__mark" />}
              {picked !== null && isPicked && !isRight && <Icon name="x" size={30} className="option__mark" />}
            </View>
          );
        })}
      </View>

      {cooldown && (
        <View className='feedback feedback--wrong'>
          <View className="feedback__title icon-row"><Icon name="x" size={30} /><Text className='feedback__title'>选错了，不加时间</Text></View>
          <Text className='feedback__explain'>正确答案：{question?.word.word} · 1 秒后换下一个词</Text>
        </View>
      )}

      {picked === null && (
        <Text className='muted' style={{ display: 'block', textAlign: 'center', marginTop: '24rpx' }}>
          选对一个 +100 分 +3 秒 · 达到 {target} 分自动过关
        </Text>
      )}
    </View>
  );
}
