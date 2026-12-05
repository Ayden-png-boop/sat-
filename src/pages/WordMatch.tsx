import { useEffect, useMemo, useRef, useState } from 'react';
import { Page, User } from '../types';
import { satWords } from '../data';
import { addCoins } from '../utils';
import { getDueWordIds } from '../srs';
import { splitIntoStages, stageName, stageDifficultyLabel } from '../wordGroups';
import { Icon } from '../icons';

interface Props { user: User; updateUser: (u: User) => void; onNavigate: (page: Page) => void; onExit?: () => void; }

interface Tile {
  key: string;
  wordId: number;
  kind: 'en' | 'cn';
  text: string;
}

const PAIRS_PER_BOARD = 12;
const BASE_TIME = 90;
const TIME_STEP = 8;
const MIN_TIME = 45;

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function shortenMeaning(meaning: string): string {
  // 取第一个义项，避免长释义撑破卡片
  const first = meaning.split(/[；;]/)[0];
  return first.replace(/^(n|v|adj|adv|prep|conj|pron)\.\s*/, '').trim() || meaning;
}

function speak(word: string) {
  if (typeof window === 'undefined' || !window.speechSynthesis) return;
  try {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(word);
    u.lang = 'en-US';
    u.rate = 0.9;
    window.speechSynthesis.speak(u);
  } catch { /* 静默降级，不影响玩法 */ }
}

/** 抽词：当天学的 + 到期复习 + 错题优先，不足用当前难度阶段补齐 */
function pickWords(user: User, pool: typeof satWords, count: number): typeof satWords {
  const poolIds = new Set(pool.map(w => w.id));
  const priority: number[] = [];
  const push = (ids: number[] | undefined) => {
    for (const id of ids || []) if (poolIds.has(id) && !priority.includes(id)) priority.push(id);
  };
  push(user.todayLearnedWords);
  push(user.wrongWords);
  push(getDueWordIds(user, [...poolIds], 30));
  const picked = shuffle(priority).slice(0, count);
  const pickedIds = new Set(picked);
  if (picked.length < count) {
    const rest = shuffle(pool.filter(w => !pickedIds.has(w.id)));
    picked.push(...rest.slice(0, count - picked.length).map(w => w.id));
  }
  const map = new Map(pool.map(w => [w.id, w]));
  return shuffle(picked.map(id => map.get(id)!).filter(Boolean));
}

function buildTiles(words: typeof satWords): Tile[] {
  const tiles: Tile[] = [];
  for (const w of words) {
    tiles.push({ key: `en-${w.id}`, wordId: w.id, kind: 'en', text: w.word });
    tiles.push({ key: `cn-${w.id}`, wordId: w.id, kind: 'cn', text: shortenMeaning(w.meaning) });
  }
  return shuffle(tiles);
}

type Phase = 'intro' | 'playing' | 'boardDone' | 'finished';

export default function WordMatch({ user, updateUser, onNavigate, onExit }: Props) {
  // 所有阶段按难度排好；当前阶段索引由孩子选择
  const stages = useMemo(() => splitIntoStages(satWords), []);
  const [stageIndex, setStageIndex] = useState(0);
  const cleared = user.matchProgress?.clearedStages || [];

  const [phase, setPhase] = useState<Phase>('intro');
  const [tiles, setTiles] = useState<Tile[]>([]);
  const [flipped, setFlipped] = useState<string[]>([]);
  const [matched, setMatched] = useState<string[]>([]);
  const [combo, setCombo] = useState(0);
  const [bestCombo, setBestCombo] = useState(0);
  const [score, setScore] = useState(0);
  const [timeLeft, setTimeLeft] = useState(BASE_TIME);
  const [missed, setMissed] = useState<number[]>([]); // 错配过的词
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const timerRef = useRef<number | null>(null);
  const settledRef = useRef(false);

  const timeLimit = Math.max(MIN_TIME, BASE_TIME - stageIndex * TIME_STEP);
  const pool = stages[Math.min(stageIndex, stages.length - 1)] || satWords;

  // 计时器只随 phase 启停，不因翻牌（busy）重启，否则快速翻牌会卡住倒计时
  useEffect(() => {
    if (phase !== 'playing') return;
    timerRef.current = window.setInterval(() => {
      setTimeLeft(t => (t <= 1 ? 0 : t - 1));
    }, 1000);
    return () => { if (timerRef.current) window.clearInterval(timerRef.current); };
  }, [phase]);

  // 错配词回流到错题本，只结算一次
  const settleMissed = () => {
    if (settledRef.current) return;
    settledRef.current = true;
    if (missed.length) {
      updateUser({ ...user, wrongWords: [...new Set([...user.wrongWords, ...missed])] });
    }
  };

  useEffect(() => {
    if (phase === 'playing' && timeLeft === 0) {
      settleMissed();
      setPhase('finished');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, timeLeft]);

  const startBoard = () => {
    const words = pickWords(user, pool, pairCount());
    setTiles(buildTiles(words));
    setFlipped([]);
    setMatched([]);
    setCombo(0);
    setMessage('');
    setTimeLeft(timeLimit);
    settledRef.current = false;
    setPhase('playing');
    setBusy(false);
  };

  // 每关固定 12 对；若阶段词不足则用全库补齐
  function pairCount() { return Math.min(PAIRS_PER_BOARD, Math.max(1, pool.length)); }

  const flip = (tile: Tile) => {
    if (busy || phase !== 'playing') return;
    if (flipped.includes(tile.key) || matched.includes(tile.key)) return;
    const next = [...flipped, tile.key];
    setFlipped(next);
    if (next.length < 2) return;

    setBusy(true);
    const [a, b] = next.map(k => tiles.find(t => t.key === k)!);
    if (a.wordId === b.wordId && a.kind !== b.kind) {
      // 配对成功
      const newCombo = combo + 1;
      setCombo(newCombo);
      setBestCombo(mc => Math.max(mc, newCombo));
      const gain = 100 + (newCombo - 1) * 50;
      setScore(s => s + gain);
      setMatched(m => [...m, a.key, b.key]);
      setMessage(`配对成功！+${gain}${newCombo >= 3 ? ` · 连击 ×${newCombo}` : ''}`);
      const word = satWords.find(w => w.id === a.wordId);
      if (word) speak(word.word);
      window.setTimeout(() => {
        setFlipped([]);
        setBusy(false);
        if (matched.length + 2 >= tiles.length) setPhase('boardDone');
      }, 420);
    } else {
      // 配对失败
      setCombo(0);
      setTimeLeft(t => Math.max(0, t - 3));
      setMissed(m => [...new Set([...m, a.wordId])]);
      setMessage('配错了，扣 3 秒。再想想～');
      window.setTimeout(() => { setFlipped([]); setBusy(false); }, 700);
    }
  };

  const finishBoard = () => {
    const nextCleared = cleared.includes(stageIndex) ? cleared : [...cleared, stageIndex];
    const bonus = 20 + stageIndex * 5;
    const next: User = {
      ...user,
      wrongWords: missed.length ? [...new Set([...user.wrongWords, ...missed])] : user.wrongWords,
      matchProgress: { clearedStages: nextCleared, bestCombo: Math.max(bestCombo, user.matchProgress?.bestCombo || 0) },
    };
    addCoins(next, bonus); // 直接改 next 并落盘金币
    updateUser(next);      // 同步 React 状态（含 matchProgress 与最新 coins）
    settledRef.current = true;
    setMessage(`本阶段通关！额外 +${bonus} 金币`);
    setPhase('finished');
  };

  const nextStage = () => {
    if (stageIndex + 1 < stages.length) setStageIndex(i => i + 1);
    else setStageIndex(0);
    setScore(0);
    setBestCombo(0);
    setMissed([]);
    setPhase('intro');
  };

  const resetSameStage = () => {
    setScore(0);
    setBestCombo(0);
    setMissed([]);
    setPhase('intro');
  };

  const finishEarly = () => {
    settleMissed();
    setPhase('finished');
  };

  const progress = tiles.length ? Math.round((matched.length / tiles.length) * 100) : 0;

  return (
    <div className="space-y-4 animate-fade-in">
      <div className="bg-gradient-to-r from-violet-500 to-fuchsia-600 text-white rounded-2xl p-5 flex items-start justify-between">
        <div>
          <h2 className="font-bold text-lg"><Icon name="gamepad" /> 单词消消乐</h2>
          <p className="text-xs text-violet-100 mt-1">翻牌配对，看词秒懂中文。连对越多，分数越高。</p>
        </div>
        <button onClick={() => (onExit ? onExit() : onNavigate('report'))} className="text-xs bg-white/20 px-3 py-1.5 rounded-lg">
          {onExit ? '返回游戏中心' : '返回报告'}
        </button>
      </div>

      {/* 难度阶段选择 */}
      {phase === 'intro' && (
        <div className="bg-white dark:bg-gray-800 rounded-xl p-3">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-gray-600 dark:text-gray-300">选择难度 · 从易到难，越后面词越难</span>
            <span className="text-[11px] text-gray-400">最高连击 {user.matchProgress?.bestCombo || bestCombo || 0}</span>
          </div>
          <div className="flex gap-2 overflow-x-auto pb-1">
            {stages.map((_, i) => (
              <button key={i} onClick={() => setStageIndex(i)}
                className={`shrink-0 px-3 py-1.5 rounded-lg text-xs transition-colors ${
                  i === stageIndex ? 'bg-violet-500 text-white' : 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300'
                }`}>
                {stageName(i)} <span className="opacity-70">{stageDifficultyLabel(i, stages.length)}</span>
                {cleared.includes(i) && <Icon name="check-circle" className="ml-1 text-green-400" />}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* 开始界面 */}
      {phase === 'intro' && (
        <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm p-5 text-center space-y-4">
          <div className="text-4xl text-violet-500"><Icon name="sparkles" /></div>
          <p className="text-sm text-gray-600 dark:text-gray-300">
            {stageName(stageIndex)}（{stageDifficultyLabel(stageIndex, stages.length)}） · {pairCount()} 对卡牌 · {timeLimit} 秒
          </p>
          <p className="text-xs text-gray-400 leading-6">
            翻开两张卡：一个英文词 + 一个中文意思，配对成功就消除。连对有加分，配错扣 3 秒。<br />
            卡牌来自你学过的词、该复习的词和错题本。
          </p>
          <button onClick={startBoard} className="px-8 py-3 rounded-xl bg-violet-500 text-white font-medium">
            <Icon name="play" /> 开始配对
          </button>
        </div>
      )}

      {/* 游戏中 */}
      {phase === 'playing' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="text-gray-500 dark:text-gray-400">已消除 {matched.length / 2} / {pairCount()} 对</span>
            <span className={`font-medium ${timeLeft <= 10 ? 'text-red-500' : 'text-violet-500'}`}>
              <Icon name="clock" /> {timeLeft} 秒
            </span>
            <span className="text-gray-500 dark:text-gray-400">连击 <b className="text-violet-500">{combo}</b></span>
            <span className="font-medium text-gray-700 dark:text-gray-200"><Icon name="trophy" /> {score}</span>
          </div>
          <div className="w-full bg-gray-100 dark:bg-gray-700 rounded-full h-2">
            <div className="bg-violet-500 rounded-full h-2 transition-all" style={{ width: `${progress}%` }} />
          </div>

          <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
            {tiles.map((tile) => {
              const isMatched = matched.includes(tile.key);
              const isFlipped = flipped.includes(tile.key) || isMatched;
              return (
                <button key={tile.key} onClick={() => flip(tile)} disabled={isMatched}
                  data-wid={tile.wordId} data-kind={tile.kind} data-text={tile.text}
                  className={`h-20 rounded-xl text-xs sm:text-sm font-medium transition-all transform ${
                    isMatched
                      ? 'bg-green-100 dark:bg-green-900/40 text-green-600 dark:text-green-300 opacity-50'
                      : isFlipped
                        ? tile.kind === 'en'
                          ? 'bg-violet-100 dark:bg-violet-900/40 text-violet-700 dark:text-violet-200 border border-violet-300'
                          : 'bg-fuchsia-100 dark:bg-fuchsia-900/40 text-fuchsia-700 dark:text-fuchsia-200 border border-fuchsia-300'
                        : 'bg-white dark:bg-gray-800 text-transparent border border-gray-200 dark:border-gray-700 hover:border-violet-300'
                  }`}>
                  {isFlipped ? tile.text : '？'}
                </button>
              );
            })}
          </div>

          <div className="h-6 text-center text-xs text-violet-500">{message}</div>
          <button onClick={finishEarly} className="w-full py-2 text-xs text-gray-400 hover:text-gray-600">放弃本局并结算</button>
        </div>
      )}

      {/* 一屏清完 */}
      {phase === 'boardDone' && (
        <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm p-6 text-center space-y-4">
          <div className="text-4xl text-violet-500"><Icon name="party" /></div>
          <p className="text-lg font-bold text-gray-700 dark:text-gray-200">这一屏清空了！</p>
          <p className="text-sm text-gray-500 dark:text-gray-400">得分 {score} · 最高连击 {bestCombo}</p>
          <button onClick={finishBoard} className="px-8 py-3 rounded-xl bg-violet-500 text-white font-medium">
            完成本阶段，领取奖励
          </button>
        </div>
      )}

      {/* 结算（时间到 / 主动结束 / 通关） */}
      {phase === 'finished' && (
        <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm p-6 text-center space-y-4">
          <div className="text-4xl text-violet-500"><Icon name="trophy" /></div>
          <p className="text-lg font-bold text-gray-700 dark:text-gray-200">
            {timeLeft === 0 ? '时间到！' : '本局结束'}
          </p>
          <p className="text-sm text-gray-500 dark:text-gray-400">得分 {score} · 最高连击 {bestCombo}</p>
          {missed.length > 0 && (
            <div className="text-left bg-amber-50 dark:bg-amber-950/20 rounded-xl p-3">
              <p className="text-xs font-medium text-amber-700 dark:text-amber-300 mb-2">这些词配错过，已放进错题本，记得再练：</p>
              <div className="flex flex-wrap gap-1.5">
                {missed.slice(0, 12).map(id => {
                  const w = satWords.find(x => x.id === id);
                  return w ? <span key={id} className="text-[11px] bg-white dark:bg-gray-800 rounded px-2 py-1 text-gray-600 dark:text-gray-300">{w.word}</span> : null;
                })}
              </div>
            </div>
          )}
          <div className="flex gap-2 justify-center">
            <button onClick={resetSameStage} className="px-5 py-3 rounded-xl bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300">再玩一次</button>
            <button onClick={nextStage} className="px-5 py-3 rounded-xl bg-violet-500 text-white font-medium">
              {stageIndex + 1 < stages.length ? '挑战下一阶段 →' : '回到第一阶段 →'}
            </button>
          </div>
          <button onClick={() => onNavigate('wrong')} className="text-xs text-violet-500">去错题本看看 →</button>
        </div>
      )}
    </div>
  );
}
