import { useEffect, useRef, useState } from 'react';
import { Page, User } from '../types';
import { satWords } from '../data';
import { addCoins } from '../utils';
import { splitIntoStages, stageName, stageDifficultyLabel } from '../wordGroups';
import { Icon } from '../icons';

interface Props { user: User; updateUser: (u: User) => void; onNavigate: (page: Page) => void; onExit?: () => void; }

type Phase = 'intro' | 'playing' | 'won' | 'lost';
type Mode = 'spelling' | 'meaning';

interface Monster {
  uid: number;
  wordId: number;
  word: string;
  meaning: string;
  hint: string;
  y: number;           // 0..100 纵向位置
  speed: number;       // 每 tick 下降百分比
  hp: number;          // Boss 需多次命中
  isBoss: boolean;
}

interface Game {
  phase: Phase;
  mode: Mode;
  wave: number;
  waveQuota: number;
  spawned: number;
  resolved: number;
  hp: number;
  maxHp: number;
  score: number;
  combo: number;
  bestCombo: number;
  kills: number;
  monsters: Monster[];
  tick: number;
  spawnGap: number;
  slowUntil: number;
  shield: number;
  uidSeq: number;
  missed: number[];
  wrongIds: number[];
  items: { slow: number; clear: number; shield: number };
  pool: typeof satWords;
}

const MAX_WAVE = 10;
const TICK_MS = 80;

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function coreMeaning(meaning: string): string[] {
  return meaning.split(/[；;，,]/).map(s => s.replace(/^(n|v|adj|adv|prep|conj|pron)\.\s*/, '').trim()).filter(s => s.length >= 2);
}

function makeGame(user: User, pool: typeof satWords, mode: Mode): Game {
  const petLevel = user.pet?.level || 0;
  const maxHp = Math.min(6, 3 + Math.floor(petLevel / 3));
  return {
    phase: 'playing', mode, wave: 1, waveQuota: 4, spawned: 0, resolved: 0,
    hp: maxHp, maxHp, score: 0, combo: 0, bestCombo: 0, kills: 0,
    monsters: [], tick: 0, spawnGap: 16, slowUntil: 0, shield: 0,     uidSeq: 1,
    missed: [], wrongIds: user.wrongWords || [], items: { slow: 2, clear: 1, shield: 2 }, pool,
  };
}

function spawnMonster(g: Game, isBoss: boolean) {
  const used = new Set(g.monsters.map(m => m.wordId));
  let candidates = g.pool.filter(w => !used.has(w.id));
  if (!candidates.length) candidates = g.pool;
  // Boss 优先用错题本里的词
  if (isBoss && g.pool.length) {
    const wrong = candidates.filter(w => g.wrongIds.includes(w.id));
    if (wrong.length) candidates = wrong;
  }
  const w = candidates[Math.floor(Math.random() * candidates.length)];
  if (!w) return;
  g.monsters.push({
    uid: g.uidSeq++, wordId: w.id, word: w.word, meaning: w.meaning,
    hint: coreMeaning(w.meaning)[0] || w.meaning,
    y: -8, speed: (0.55 + g.wave * 0.07 + Math.random() * 0.25) * (isBoss ? 0.7 : 1),
    hp: isBoss ? 3 : 1, isBoss,
  });
}

/** 把一个 tick 的推进写成修改 g 的函数（在 interval 内调用，避免闭包竞态） */
function advance(g: Game) {
  if (g.phase !== 'playing') return;
  g.tick++;
  const slowed = g.tick < g.slowUntil;

  // 移动 + 漏掉判定
  const survivors: Monster[] = [];
  for (const m of g.monsters) {
    m.y += m.speed * (slowed ? 0.4 : 1);
    if (m.y >= 92) {
      g.resolved++;
      g.combo = 0;
      if (!g.missed.includes(m.wordId)) g.missed.push(m.wordId);
      if (g.shield > 0) g.shield--;
      else g.hp--;
      if (g.hp <= 0) { g.hp = 0; g.phase = 'lost'; }
    } else {
      survivors.push(m);
    }
  }
  g.monsters = survivors;

  // 生成怪兽
  if (g.spawned < g.waveQuota && g.tick % g.spawnGap === 0) {
    const isBoss = g.wave % 5 === 0 && g.spawned === g.waveQuota - 1;
    spawnMonster(g, isBoss);
    g.spawned++;
  }

  // 波次推进
  if (g.spawned >= g.waveQuota && g.resolved >= g.waveQuota && g.phase === 'playing') {
    g.wave++;
    if (g.wave > MAX_WAVE) { g.wave = MAX_WAVE; g.phase = 'won'; return; }
    g.waveQuota = 3 + g.wave;
    g.spawned = 0;
    g.resolved = 0;
    g.spawnGap = Math.max(8, 16 - g.wave);
    g.hp = Math.min(g.maxHp, g.hp + 1); // 过波回 1 血
  }
}

function matches(m: Monster, text: string, mode: Mode): boolean {
  const t = text.trim();
  if (!t) return false;
  if (mode === 'spelling') return t.toLowerCase() === m.word.toLowerCase();
  const low = t.replace(/\s/g, '');
  return coreMeaning(m.meaning).some(part => {
    const p = part.replace(/\s/g, '');
    return (p.includes(low) && low.length >= 2) || (low.includes(p) && p.length >= 2);
  });
}

function speak(word: string) {
  if (typeof window === 'undefined' || !window.speechSynthesis) return;
  try {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(word);
    u.lang = 'en-US'; u.rate = 0.9;
    window.speechSynthesis.speak(u);
  } catch { /* 静默降级 */ }
}

export default function WordDefense({ user, updateUser, onNavigate, onExit }: Props) {
  const stages = useRef(splitIntoStages(satWords));
  const [stageIndex, setStageIndex] = useState(0);
  const [mode, setMode] = useState<Mode>('spelling');
  const [input, setInput] = useState('');
  const [flash, setFlash] = useState('');

  const gameRef = useRef<Game | null>(null);
  const [view, setView] = useState<Game | null>(null);
  const settledRef = useRef(false);

  const start = () => {
    const pool = stages.current[Math.min(stageIndex, stages.current.length - 1)] || satWords;
    const g = makeGame(user, pool, mode);
    gameRef.current = g;
    settledRef.current = false;
    setView({ ...g, monsters: [...g.monsters] });
  };

  // 游戏循环：StrictMode 下 effect 会双挂载，cleanup 清 interval 保证只有一个循环
  useEffect(() => {
    if (!gameRef.current || gameRef.current.phase !== 'playing') return;
    const id = window.setInterval(() => {
      const g = gameRef.current;
      if (!g) return;
      advance(g);
      setView({ ...g, monsters: [...g.monsters] });
    }, TICK_MS);
    return () => window.clearInterval(id);
    // 只在进入 playing 时启停，靠 gameRef.current.phase 在循环内判断结束
  }, [view?.phase]);

  // 结算：胜利/失败时写回错词、金币、最佳记录，只执行一次
  useEffect(() => {
    if (!view || (view.phase !== 'won' && view.phase !== 'lost')) return;
    if (settledRef.current) return;
    settledRef.current = true;
    const g = gameRef.current!;
    const next: User = {
      ...user,
      wrongWords: g.missed.length ? [...new Set([...user.wrongWords, ...g.missed])] : user.wrongWords,
      defenseBest: {
        wave: Math.max(g.wave - (g.phase === 'lost' ? 1 : 0), user.defenseBest?.wave || 0),
        kills: Math.max(g.kills, user.defenseBest?.kills || 0),
      },
    };
    const reward = g.phase === 'won' ? 40 : Math.min(30, g.kills * 2);
    if (reward > 0) addCoins(next, reward);
    updateUser(next);
  }, [view?.phase]);

  const shoot = () => {
    const g = gameRef.current;
    if (!g || g.phase !== 'playing') return;
    const matched = g.monsters.filter(m => matches(m, input, g.mode)).sort((a, b) => b.y - a.y)[0];
    if (!matched) {
      g.combo = 0;
      setFlash('没打中，连击断了。再看一眼词卡～');
    } else {
      matched.hp--;
      g.combo++;
      g.bestCombo = Math.max(g.bestCombo, g.combo);
      if (matched.hp <= 0) {
        g.monsters = g.monsters.filter(m => m.uid !== matched.uid);
        g.resolved++;
        g.kills++;
        g.score += 100 + (g.combo - 1) * 50;
        setFlash(matched.isBoss ? 'Boss 击破！' : `击落！+${100 + (g.combo - 1) * 50}${g.combo >= 3 ? ` 连击 ×${g.combo}` : ''}`);
        speak(matched.word);
      } else {
        setFlash(`Boss 还剩 ${matched.hp} 血，继续！`);
        speak(matched.word);
      }
    }
    setInput('');
    setView({ ...g, monsters: [...g.monsters] });
  };

  const useItem = (kind: 'slow' | 'clear' | 'shield') => {
    const g = gameRef.current;
    if (!g || g.phase !== 'playing' || g.items[kind] <= 0) return;
    if (kind === 'slow') { g.slowUntil = g.tick + 50; setFlash('全场减速！'); }
    if (kind === 'shield') { g.shield += 2; setFlash('护盾 +2，可挡两次漏词'); }
    if (kind === 'clear') {
      const n = g.monsters.length;
      g.monsters = [];
      g.resolved += n;
      g.kills += n;
      g.score += n * 60;
      setFlash(`范围清除，击落 ${n} 个！`);
    }
    g.items[kind]--;
    setView({ ...g, monsters: [...g.monsters] });
  };

  const v = view;
  const playing = v?.phase === 'playing';

  return (
    <div className="space-y-4 animate-fade-in">
      <div className="bg-gradient-to-r from-emerald-500 to-teal-600 text-white rounded-2xl p-5 flex items-start justify-between">
        <div>
          <h2 className="font-bold text-lg"><Icon name="gamepad" /> 单词守卫战</h2>
          <p className="text-xs text-emerald-100 mt-1">单词怪兽往下掉，输入答案击落它，守住宠物城堡！</p>
        </div>
        <button onClick={() => (onExit ? onExit() : onNavigate('report'))} className="text-xs bg-white/20 px-3 py-1.5 rounded-lg">
          {onExit ? '返回游戏中心' : '返回报告'}
        </button>
      </div>

      {/* 开始界面 */}
      {(!v || v.phase === 'intro') && (
        <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm p-5 text-center space-y-4">
          <div className="text-4xl text-emerald-500"><Icon name="gamepad" /></div>
          <div className="inline-flex rounded-xl bg-gray-100 dark:bg-gray-700 p-1 gap-1">
            <button onClick={() => setMode('spelling')} className={`px-4 py-2 rounded-lg text-xs ${mode === 'spelling' ? 'bg-white dark:bg-gray-800 text-emerald-600 shadow-sm' : 'text-gray-500'}`}>
              看中文 · 拼英文
            </button>
            <button onClick={() => setMode('meaning')} className={`px-4 py-2 rounded-lg text-xs ${mode === 'meaning' ? 'bg-white dark:bg-gray-800 text-emerald-600 shadow-sm' : 'text-gray-500'}`}>
              看英文 · 打中文
            </button>
          </div>
          <p className="text-xs text-gray-500 dark:text-gray-400">城堡血量 {Math.min(6, 3 + Math.floor((user.pet?.level || 0) / 3))} 点（宠物等级越高越耐打） · 撑过 {MAX_WAVE} 波获胜 · 每 5 波一个 Boss</p>
          <div className="flex gap-2 overflow-x-auto pb-1 justify-center">
            {stages.current.map((_, i) => (
              <button key={i} onClick={() => setStageIndex(i)}
                className={`shrink-0 px-3 py-1.5 rounded-lg text-xs ${i === stageIndex ? 'bg-emerald-500 text-white' : 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300'}`}>
                {stageName(i)} <span className="opacity-70">{stageDifficultyLabel(i, stages.current.length)}</span>
              </button>
            ))}
          </div>
          <button onClick={start} className="px-8 py-3 rounded-xl bg-emerald-500 text-white font-medium">
            <Icon name="play" /> 开始守卫
          </button>
          {user.defenseBest && (
            <p className="text-[11px] text-gray-400">最好记录：第 {user.defenseBest.wave} 波 · 击落 {user.defenseBest.kills} 个</p>
          )}
        </div>
      )}

      {/* 游戏中 */}
      {playing && v && (
        <div className="space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="text-gray-600 dark:text-gray-300">第 <b className="text-emerald-500">{v.wave}</b> / {MAX_WAVE} 波 · 击落 {v.kills}</span>
            <span className="text-red-500">{Array.from({ length: v.maxHp }, (_, i) => <Icon key={i} name="heart" className={i < v.hp ? '' : 'opacity-20'} />)}</span>
            <span className="text-gray-500">连击 <b className="text-emerald-500">{v.combo}</b> · <b className="text-gray-700 dark:text-gray-200">{v.score}</b> 分</span>
          </div>

          {/* 道具 */}
          <div className="flex gap-2">
            <button onClick={() => useItem('slow')} disabled={v.items.slow <= 0} className="flex-1 py-2 rounded-lg bg-sky-50 dark:bg-sky-900/20 text-sky-600 text-xs disabled:opacity-40">
              <Icon name="clock" /> 减速 ×{v.items.slow}
            </button>
            <button onClick={() => useItem('clear')} disabled={v.items.clear <= 0} className="flex-1 py-2 rounded-lg bg-amber-50 dark:bg-amber-900/20 text-amber-600 text-xs disabled:opacity-40">
              <Icon name="sparkles" /> 清屏 ×{v.items.clear}
            </button>
            <button onClick={() => useItem('shield')} disabled={v.items.shield <= 0} className="flex-1 py-2 rounded-lg bg-rose-50 dark:bg-rose-900/20 text-rose-500 text-xs disabled:opacity-40">
              <Icon name="heart" /> 护盾 ×{v.items.shield}{v.shield > 0 ? ` (${v.shield})` : ''}
            </button>
          </div>

          {/* 战场 */}
          <div className="relative h-72 bg-gradient-to-b from-sky-50 to-emerald-50 dark:from-sky-950/30 dark:to-emerald-950/30 rounded-2xl overflow-hidden border border-gray-100 dark:border-gray-700">
            {v.monsters.map(m => {
              const left = 8 + ((m.uid * 23) % 78);
              return (
                <div key={m.uid} data-wid={m.wordId} data-word={m.word} data-hint={m.hint} className="absolute transition-all duration-100" style={{ top: `${m.y}%`, left: `${left}%` }}>
                  <div className={`px-3 py-2 rounded-xl shadow text-xs font-medium whitespace-nowrap ${m.isBoss ? 'bg-rose-500 text-white ring-2 ring-rose-300' : 'bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 border border-emerald-200'}`}>
                    {m.isBoss && <span className="mr-1">★Boss</span>}
                    {v.mode === 'spelling' ? m.hint : m.word}
                    {m.isBoss && <span className="ml-1 text-[10px]">{'◆'.repeat(m.hp)}</span>}
                  </div>
                </div>
              );
            })}
            <div className="absolute bottom-2 left-1/2 -translate-x-1/2 bg-emerald-600 text-white text-[11px] px-4 py-2 rounded-xl">
              <Icon name="paw" /> 城堡 {v.hp}/{v.maxHp}
            </div>
          </div>

          <div className="h-5 text-center text-xs text-emerald-600 dark:text-emerald-400">{flash}</div>

          {/* 输入区 */}
          <div className="flex gap-2">
            <input
              value={input}
              onChange={e => setInput(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') shoot(); }}
              placeholder={v.mode === 'spelling' ? '输入英文拼写，回车击落' : '输入中文意思，回车击落'}
              className="flex-1 rounded-xl border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-800 px-3 py-3 text-sm text-gray-700 dark:text-gray-200"
            />
            <button onClick={shoot} className="px-5 rounded-xl bg-emerald-500 text-white font-medium">击落</button>
          </div>
          <p className="text-[11px] text-gray-400 text-center">同屏多个目标时，优先打中最靠下（最危险）的那个</p>
        </div>
      )}

      {/* 结算 */}
      {v && (v.phase === 'won' || v.phase === 'lost') && (
        <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm p-6 text-center space-y-4">
          <div className={`text-4xl ${v.phase === 'won' ? 'text-emerald-500' : 'text-rose-500'}`}>
            <Icon name={v.phase === 'won' ? 'trophy' : 'heart'} />
          </div>
          <p className="text-lg font-bold text-gray-700 dark:text-gray-200">
            {v.phase === 'won' ? '守住了！全部通关' : '城堡失守了，再来一次？'}
          </p>
          <p className="text-sm text-gray-500">到达第 {v.wave} 波 · 击落 {v.kills} 个 · 得分 {v.score} · 最高连击 {v.bestCombo}</p>
          {v.missed.length > 0 && (
            <div className="text-left bg-amber-50 dark:bg-amber-950/20 rounded-xl p-3">
              <p className="text-xs font-medium text-amber-700 dark:text-amber-300 mb-2">漏掉/打错的词已进错题本：</p>
              <div className="flex flex-wrap gap-1.5">
                {v.missed.slice(0, 14).map(id => {
                  const w = satWords.find(x => x.id === id);
                  return w ? <span key={id} className="text-[11px] bg-white dark:bg-gray-800 rounded px-2 py-1 text-gray-600 dark:text-gray-300">{w.word}</span> : null;
                })}
              </div>
            </div>
          )}
          <div className="flex gap-2 justify-center">
            <button onClick={() => onNavigate('wrong')} className="px-5 py-3 rounded-xl bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300">去错题本</button>
            <button onClick={start} className="px-5 py-3 rounded-xl bg-emerald-500 text-white font-medium"><Icon name="rotate-ccw" /> 再玩一次</button>
          </div>
          <button onClick={() => setView(null)} className="text-xs text-emerald-500">换难度 / 换模式 →</button>
        </div>
      )}
    </div>
  );
}
