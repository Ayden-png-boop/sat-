import { useState, useEffect, useRef, useMemo } from 'react';
import { User, Page, Word } from '../types';
import { satWords, BANK_WORD_IDS } from '../data';
import { Icon } from '../icons';


interface Props {
  user: User;
  updateUser: (u: User) => void;
  onNavigate: (page: Page) => void;
  onExit?: () => void;
}

const START_TIME = 45; // seconds per level
const TIME_BONUS = 3; // seconds gained per correct word
const SCORE_PER_WORD = 100;
const ERROR_COOLDOWN = 1; // seconds after a typo
const MAX_TIME = 99;

// 过关分数：L1=300, L2=800, L3=1100, 之后每关 +500（以此类推）
function targetScore(level: number): number {
  if (level === 1) return 300;
  if (level === 2) return 800;
  return 1100 + (level - 3) * 500;
}

function levelInfo(level: number): { name: string; badge: string } {
  if (level === 1) return { name: '基础', badge: 'bg-green-100 dark:bg-green-900/40 text-green-600 dark:text-green-400' };
  if (level === 2) return { name: '核心', badge: 'bg-blue-100 dark:bg-blue-900/40 text-blue-600 dark:text-blue-400' };
  if (level === 3) return { name: '一词多义', badge: 'bg-purple-100 dark:bg-purple-900/40 text-purple-600 dark:text-purple-400' };
  if (level === 4) return { name: '学术', badge: 'bg-rose-100 dark:bg-rose-900/40 text-rose-600 dark:text-rose-400' };
  return { name: '挑战', badge: 'bg-orange-100 dark:bg-orange-900/40 text-orange-600 dark:text-orange-400' };
}

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

type Phase = 'ready' | 'playing' | 'cleared' | 'failed';

export default function TypingGame({ user, onNavigate, onExit }: Props) {
  const [phase, setPhase] = useState<Phase>('ready');
  const [level, setLevel] = useState(1);
  const [score, setScore] = useState(0);
  const [timeLeft, setTimeLeft] = useState(START_TIME);
  const [currentWord, setCurrentWord] = useState<Word | null>(null);
  const [input, setInput] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; key: number } | null>(null);

  const scoreRef = useRef(0);
  const phaseRef = useRef<Phase>('ready');
  phaseRef.current = phase;
  const usedRef = useRef<Set<number>>(new Set());
  const cooldownTimerRef = useRef<number | null>(null);

  // 词池：学过的单词 + 本关难度题库词
  const wordPool = useMemo(() => {
    const byId = new Map(satWords.map(w => [w.id, w]));
    const learned = user.learnedWords.map(id => byId.get(id)).filter((w): w is Word => !!w);
    let bank: number[] = BANK_WORD_IDS.basic;
    if (level === 2) bank = BANK_WORD_IDS.core;
    else if (level === 3) bank = BANK_WORD_IDS.polysemy;
    else if (level === 4) bank = BANK_WORD_IDS.academic;
    else if (level >= 5) bank = BANK_WORD_IDS.challenge;
    const bankWords = bank.map(id => byId.get(id)).filter((w): w is Word => !!w);
    return shuffle([...learned, ...bankWords]);
  }, [level, user.learnedWords]);

  const pickWord = () => {
    const fresh = wordPool.filter(w => !usedRef.current.has(w.id));
    const pool = fresh.length > 0 ? fresh : wordPool;
    const w = pool[Math.floor(Math.random() * pool.length)];
    if (w) usedRef.current.add(w.id);
    return w ?? null;
  };

  const clearCooldownTimer = () => {
    if (cooldownTimerRef.current) {
      window.clearInterval(cooldownTimerRef.current);
      cooldownTimerRef.current = null;
    }
  };

  // 进入游戏/换关/换词：playing 且无当前词时取新词
  useEffect(() => {
    if (phase === 'playing' && !currentWord) {
      setCurrentWord(pickWord());
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, level, currentWord]);

  // 倒计时：开局/重试时重置为满 45 秒，过关后时间继承到下一关；
  // 依赖 level 使换关时强制清理旧 interval，绝不留残留计时器
  useEffect(() => {
    if (phase !== 'playing') return;
    const iv = window.setInterval(() => {
      if (phaseRef.current !== 'playing') return;
      setTimeLeft(t => {
        if (t <= 1) {
          window.clearInterval(iv);
          // 用函数式更新：只有仍在游戏中才判失败，防止覆盖“过关”状态
          setPhase(p => (p === 'playing' ? 'failed' : p));
          return 0;
        }
        return t - 1;
      });
    }, 1000);
    return () => window.clearInterval(iv);
  }, [phase, level]);

  // 反馈文字 1 秒后消失
  useEffect(() => {
    if (!feedback) return;
    const t = window.setTimeout(() => setFeedback(null), 1000);
    return () => window.clearTimeout(t);
  }, [feedback]);

  // 卸载清理
  useEffect(() => {
    return () => {
      clearCooldownTimer();
    };
  }, []);

  // 重置一轮：resetTime=true 时时间回满（开始/重试），false 时保留剩余（过关继承）
  const resetRound = (resetTime: boolean) => {
    scoreRef.current = 0;
    usedRef.current = new Set();
    clearCooldownTimer();
    setScore(0);
    if (resetTime) setTimeLeft(START_TIME);
    setInput('');
    setCooldown(0);
    setFeedback(null);
    setCurrentWord(null);
    setPhase('playing');
  };

  const startGame = () => {
    resetRound(true); // 开始/重试：满 45 秒
  };

  const nextLevel = () => {
    // 下一关：时间继承上一关剩余（不重置）
    setLevel(l => l + 1);
    resetRound(false);
  };

  const handleInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (phase !== 'playing' || cooldown > 0 || !currentWord) return;
    const v = e.target.value.toLowerCase().replace(/[^a-z]/g, '');
    const w = currentWord.word.toLowerCase();
    // 输入与单词前缀不匹配或超长 -> 拼错
    if (v.length > w.length || !w.startsWith(v)) {
      setInput('');
      setCooldown(ERROR_COOLDOWN);
      setFeedback({ type: 'err', key: Date.now() });
      clearCooldownTimer();
      cooldownTimerRef.current = window.setInterval(() => {
        setCooldown(c => {
          const nc = +(c - 0.1).toFixed(1);
          if (nc <= 0) {
            clearCooldownTimer();
            setCurrentWord(pickWord());
            return 0;
          }
          return nc;
        });
      }, 100);
      return;
    }
    setInput(v);
    // 完整拼对：+100 分、+3 秒
    if (v === w) {
      setInput('');
      scoreRef.current += SCORE_PER_WORD;
      setScore(scoreRef.current);
      setTimeLeft(t => Math.min(MAX_TIME, t + TIME_BONUS));
      setFeedback({ type: 'ok', key: Date.now() });
      if (scoreRef.current >= targetScore(level)) {
        setPhase('cleared');
      } else {
        setCurrentWord(pickWord());
      }
    }
  };

  const target = targetScore(level);
  const info = levelInfo(level);
  const progress = Math.min(100, Math.round((score / target) * 100));
  const lowTime = timeLeft <= 10;

  return (
    <div className="space-y-4 animate-fade-in">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-bold text-gray-700 dark:text-gray-200"><Icon name="gamepad" /> 键盘打字游戏</h2>
          <p className="text-xs text-gray-400">打字背单词 · 拼对 +100 分 +3 秒</p>
        </div>
        <div className="flex items-center gap-2">
          <span className={`px-3 py-1 rounded-full text-xs font-medium ${info.badge}`}>
            Level {level} · {info.name}
          </span>
          {onExit && (
            <button onClick={onExit} className="text-xs bg-white/70 dark:bg-gray-700 text-gray-500 dark:text-gray-300 px-3 py-1 rounded-lg hover:bg-white">
              返回游戏中心
            </button>
          )}
        </div>
      </div>

      {/* Card */}
      <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-lg p-5 text-center">
        {phase === 'ready' ? (
          /* ---------- 开始界面 ---------- */
          <div className="py-6 space-y-4">
            <div className="text-6xl"><Icon name="keyboard" /></div>
            <h3 className="text-xl font-bold text-gray-800 dark:text-gray-100">打字背单词</h3>
            <div className="bg-gray-50 dark:bg-gray-700/50 rounded-xl p-4 text-left text-sm text-gray-500 dark:text-gray-400 space-y-2">
              <p><Icon name="clock" /> 开局 <b className="text-gray-700 dark:text-gray-200">45 秒</b>倒计时（过关后剩余时间<b className="text-gray-700 dark:text-gray-200">延续</b>到下一关），拼对一个单词 <b className="text-green-500">+100 分</b>、<b className="text-green-500">+3 秒</b></p>
              <p><Icon name="x-circle" /> 拼错不加时间，冷却 1 秒后自动换下一个词</p>
              <p><Icon name="trophy" /> Level {level} 需要 <b className="text-gray-700 dark:text-gray-200">{target} 分</b>过关，等级越高单词越难</p>
              <p><Icon name="book" /> 单词来自你学过的词 + {info.name}难度题库</p>
            </div>
            <button onClick={startGame}
              className="px-10 py-3 bg-gradient-to-r from-amber-400 to-orange-500 text-white rounded-2xl text-base font-bold hover:opacity-90 active:scale-[0.98] transition-all shadow-lg shadow-amber-300/50">
              <Icon name="rocket" /> 开始 Level {level}
            </button>
          </div>
        ) : phase === 'cleared' ? (
          /* ---------- 过关 ---------- */
          <div className="py-6 space-y-4">
            <div className="text-6xl animate-bounce"><Icon name="party" /></div>
            <h3 className="text-2xl font-bold text-green-500">恭喜过关！</h3>
            <p className="text-sm text-gray-500 dark:text-gray-400">
              Level {level} 完成 · 得分 <b className="text-gray-700 dark:text-gray-200">{score}</b> / {target}
            </p>
            <p className="text-xs text-gray-400"><Icon name="clock" /> 剩余 {timeLeft} 秒将延续到下一关 · 下一关单词会更难</p>
            <button onClick={nextLevel}
              className="px-10 py-3 bg-gradient-to-r from-green-400 to-emerald-500 text-white rounded-2xl text-base font-bold hover:opacity-90 active:scale-[0.98] transition-all shadow-lg shadow-green-300/50">
              Level {level + 1} → 出发！
            </button>
          </div>
        ) : phase === 'failed' ? (
          /* ---------- 时间到 ---------- */
          <div className="py-6 space-y-4">
            <div className="text-6xl"><Icon name="alarm" /></div>
            <h3 className="text-xl font-bold text-orange-500">时间到！</h3>
            <p className="text-sm text-gray-500 dark:text-gray-400">
              得分 <b className="text-gray-700 dark:text-gray-200">{score}</b> / {target}，还差 {Math.max(0, target - score)} 分
            </p>
            <div className="flex gap-2 justify-center">
              <button onClick={startGame}
                className="px-8 py-2.5 bg-primary-500 text-white rounded-xl text-sm font-bold hover:bg-primary-600 active:scale-[0.98] transition-all">
                <Icon name="refresh" /> 再来一次
              </button>
              <button onClick={() => (onExit ? onExit() : onNavigate('home'))}
                className="px-8 py-2.5 bg-gray-100 dark:bg-gray-700 text-gray-500 dark:text-gray-300 rounded-xl text-sm font-bold">
                {onExit ? '返回游戏中心' : '回首页'}
              </button>
            </div>
          </div>
        ) : (
          /* ---------- 游戏中 ---------- */
          <>
            {/* Score / Time */}
            <div className="flex items-center justify-between mb-3">
              <div className="text-left">
                <p className="text-[10px] text-gray-400">得分</p>
                <p className="text-2xl font-bold text-gray-800 dark:text-gray-100">{score}</p>
              </div>
              <div className="text-right">
                <p className="text-[10px] text-gray-400">剩余时间</p>
                <p className={`text-2xl font-bold ${lowTime ? 'text-red-500 animate-pulse' : 'text-gray-800 dark:text-gray-100'}`}>
                  {timeLeft}s
                </p>
              </div>
            </div>

            {/* Progress */}
            <div className="w-full bg-gray-100 dark:bg-gray-700 rounded-full h-2 mb-1">
              <div className="bg-gradient-to-r from-amber-400 to-orange-500 rounded-full h-2 transition-all duration-300"
                style={{ width: `${progress}%` }} />
            </div>
            <p className="text-[10px] text-gray-400 text-right">{score} / {target} 分（再拿 {Math.max(0, target - score)} 分过关）</p>

            {/* Word: 英文 + 中文意思 */}
            <div className="mt-4">
              <h3 className="text-3xl font-bold text-gray-800 dark:text-gray-100 tracking-wider">{currentWord?.word}</h3>
              <p className="text-sm text-gray-400 mt-1">{currentWord?.phonetic}</p>
              <p className="text-base text-gray-600 dark:text-gray-300 mt-2">{currentWord?.meaning}</p>
            </div>

            {/* Input */}
            <input
              autoFocus
              value={input}
              onChange={handleInput}
              disabled={cooldown > 0}
              placeholder={cooldown > 0 ? `拼错了！${cooldown.toFixed(1)}s 后换词...` : '打出这个单词...'}
              className={`mt-4 w-full text-center text-2xl tracking-[0.3em] font-mono rounded-xl px-4 py-3 outline-none transition-all ${
                cooldown > 0
                  ? 'bg-red-50 dark:bg-red-900/20 border-2 border-red-300 dark:border-red-700 text-red-500'
                  : 'bg-gray-50 dark:bg-gray-700/50 border-2 border-transparent focus:border-amber-400 text-gray-800 dark:text-gray-100'
              }`}
            />

            {/* Feedback */}
            {feedback && (
              <div key={feedback.key} className="mt-3 h-6">
                {feedback.type === 'ok' ? (
                  <p className="text-sm font-bold text-green-500 animate-bounce"><Icon name="check-circle" /> +100 分 · +3 秒</p>
                ) : (
                  <p className="text-sm font-bold text-red-500"><Icon name="x-circle" /> 拼错了！不加时间</p>
                )}
              </div>
            )}

            <p className="text-[10px] text-gray-400 mt-2">
              <Icon name="lightbulb" /> 拼对 +100 分 +3 秒；拼错冷却 1 秒换词；达到 {target} 分自动过关，剩余时间延续到下一关
            </p>
          </>
        )}
      </div>
    </div>
  );
}
