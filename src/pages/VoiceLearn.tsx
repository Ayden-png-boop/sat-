import { useEffect, useRef, useState } from 'react';
import { satWords, BANK_WORD_IDS } from '../data';
import { User, Page, Word } from '../types';
import { addCoins, getToday } from '../utils';
import { Icon } from '../icons';


interface Props {
  user: User;
  updateUser: (u: User) => void;
  onNavigate: (page: Page) => void;
}

type Mode = 'listen' | 'speak';
type Phase = 'intro' | 'play' | 'think' | 'reveal' | 'speak' | 'speakResult' | 'done';

const ROUND_SIZE = 10;
const THINK_MS = 4000;
const PASS_SCORE = 60;
const MODEL_URL = '/models/vosk-model-small-en-us-0.15.zip';

const BANK_NAMES: Record<string, string> = {
  basic: '基础保底词',
  core: 'SAT高频核心词',
  polysemy: '熟词僻义专项',
  academic: '学科主题词汇',
  challenge: '冲刺难题词',
  past: '历年真题词汇',
};

let currentAudio: HTMLAudioElement | null = null;
let playbackGeneration = 0;

function stopPlayback() {
  playbackGeneration += 1;
  if (currentAudio) {
    currentAudio.onended = null;
    currentAudio.onerror = null;
    currentAudio.pause();
    currentAudio.src = '';
    currentAudio = null;
  }
  window.speechSynthesis?.cancel();
}

/** 只播有道词典的美音。播放被主动停掉时不要改用浏览器合成音，避免同一次朗读换人。 */
function playEnglish(text: string): Promise<void> {
  stopPlayback();
  const token = playbackGeneration;
  const content = text.trim();
  if (!content) return Promise.resolve();
  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      resolve();
    };
    const audio = new Audio(`https://dict.youdao.com/dictvoice?audio=${encodeURIComponent(content)}&type=2`);
    currentAudio = audio;
    audio.onended = () => {
      if (token === playbackGeneration) finish();
    };
    audio.onerror = finish;
    audio.play().catch(() => {
      if (token === playbackGeneration) finish();
    });
  });
}

function shuffle<T>(list: T[]): T[] {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function levenshtein(a: string, b: string): number {
  const dp: number[][] = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = 0; i <= a.length; i++) dp[i][0] = i;
  for (let j = 0; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
  }
  return dp[a.length][b.length];
}

/** 读出的文本和目标单词有多接近。识别结果里出现完整单词就算读对。 */
export function scoreSpoken(spoken: string, target: string): number {
  const tokens = spoken.toLowerCase().replace(/[^a-z\s]/g, '').split(/\s+/).filter(Boolean);
  const goal = target.toLowerCase().replace(/[^a-z]/g, '');
  if (!goal) return 0;
  if (tokens.some((token) => token === goal)) return 100;
  const heard = tokens.join('') || spoken.toLowerCase().replace(/[^a-z]/g, '');
  if (!heard) return 0;
  if (heard === goal) return 100;
  const dist = levenshtein(heard, goal);
  const lenDiff = Math.abs(heard.length - goal.length);
  const score = 100 - dist * 25 - lenDiff * 8 - (dist / Math.max(heard.length, goal.length)) * 30;
  return Math.max(0, Math.round(score));
}

function pickRound(user: User): Word[] {
  const bankId = (user as User & { selectedBank?: string }).selectedBank || 'core';
  const ids = BANK_WORD_IDS[bankId] || satWords.map((word) => word.id);
  const byId = new Map(satWords.map((word) => [word.id, word]));
  const learned = new Set(user.learnedWords);
  const fresh = ids.filter((id) => !learned.has(id));
  const wrongInBank = user.wrongWords.filter((id) => ids.includes(id));
  const pool = fresh.length ? fresh : wrongInBank.length ? wrongInBank : ids;
  return shuffle(pool).slice(0, ROUND_SIZE).map((id) => byId.get(id)).filter((word): word is Word => !!word);
}

function markKnown(user: User, wordId: number): User {
  const already = user.learnedWords.includes(wordId);
  const today = getToday();
  const dailyStats = user.dailyStats.map((stat) => ({ ...stat }));
  if (!already) {
    const stat = dailyStats.find((item) => item.date === today);
    if (stat) stat.wordsLearned += 1;
    else dailyStats.push({ date: today, wordsLearned: 1, quizCorrect: 0, quizTotal: 0, coinsEarned: 0 });
  }
  const next: User = {
    ...user,
    learnedWords: already ? user.learnedWords : [...user.learnedWords, wordId],
    wrongWords: user.wrongWords.filter((id) => id !== wordId),
    todayLearnedWords: (user.todayLearnedWords || []).includes(wordId)
      ? user.todayLearnedWords
      : [...(user.todayLearnedWords || []), wordId],
    dailyStats,
  };
  if (!already) addCoins(next, 2);
  return next;
}

function markMiss(user: User, wordId: number): User {
  if (user.wrongWords.includes(wordId)) return user;
  return { ...user, wrongWords: [...user.wrongWords, wordId] };
}

function mapMicError(name: string): string {
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') return '麦克风被关掉了，请在浏览器里允许使用麦克风';
  if (name === 'NotFoundError') return '没有找到麦克风';
  return '';
}

export default function VoiceLearn({ user, updateUser, onNavigate }: Props) {
  const bankId = (user as User & { selectedBank?: string }).selectedBank || 'core';
  const [mode, setMode] = useState<Mode>('listen');
  const [words, setWords] = useState<Word[]>([]);
  const [index, setIndex] = useState(0);
  const [phase, setPhase] = useState<Phase>('intro');
  const [knownCount, setKnownCount] = useState(0);
  const [recording, setRecording] = useState(false);
  const [modelState, setModelState] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [transcript, setTranscript] = useState('');
  const [score, setScore] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [passed, setPassed] = useState(false);
  const [missed, setMissed] = useState<Word[]>([]);

  const userRef = useRef(user);
  const gradedRef = useRef<Set<number>>(new Set());
  const modelRef = useRef<any>(null);
  const modelPromiseRef = useRef<Promise<any> | null>(null);
  const sessionRef = useRef(0);
  const nodesRef = useRef<{ processor?: ScriptProcessorNode; source?: MediaStreamAudioSourceNode; ctx?: AudioContext; stream?: MediaStream; recognizer?: any }>({});

  useEffect(() => {
    userRef.current = user;
  }, [user]);

  useEffect(() => () => {
    stopPlayback();
    sessionRef.current += 1;
    releaseMic(true);
  }, []);

  const word = words[index];

  const releaseMic = (invalidate: boolean) => {
    if (invalidate) sessionRef.current += 1;
    const nodes = nodesRef.current;
    nodesRef.current = {};
    if (nodes.processor) {
      try { nodes.processor.onaudioprocess = null; nodes.processor.disconnect(); } catch { /* 忽略 */ }
    }
    if (nodes.source) {
      try { nodes.source.disconnect(); } catch { /* 忽略 */ }
    }
    if (nodes.ctx) {
      try { nodes.ctx.close(); } catch { /* 忽略 */ }
    }
    nodes.stream?.getTracks().forEach((track) => { try { track.stop(); } catch { /* 忽略 */ } });
    if (nodes.recognizer) {
      try { nodes.recognizer.retrieveFinalResult(); } catch { /* 忽略 */ }
      const recognizer = nodes.recognizer;
      window.setTimeout(() => { try { recognizer.remove(); } catch { /* 忽略 */ } }, 600);
    }
    setRecording(false);
  };

  const ensureModel = async () => {
    if (modelRef.current) return modelRef.current;
    if (!modelPromiseRef.current) {
      setModelState('loading');
      setError('');
      modelPromiseRef.current = import('vosk-browser')
        .then((mod) => mod.createModel(MODEL_URL))
        .then((model) => {
          modelRef.current = model;
          setModelState('ready');
          return model;
        })
        .catch((err) => {
          modelPromiseRef.current = null;
          setModelState('error');
          setError(`识别模型加载失败：${err?.message || err}。可以改用下面的自评按钮。`);
          throw err;
        });
    }
    return modelPromiseRef.current;
  };

  const startRound = (nextMode = mode) => {
    const round = pickRound(userRef.current);
    gradedRef.current = new Set();
    setWords(round);
    setIndex(0);
    setKnownCount(0);
    setTranscript('');
    setScore(null);
    setPassed(false);
    setError('');
    setMissed([]);
    setMode(nextMode);
    setPhase(round.length ? (nextMode === 'listen' ? 'play' : 'speak') : 'done');
  };

  const goNext = () => {
    stopPlayback();
    releaseMic(true);
    setTranscript('');
    setScore(null);
    setPassed(false);
    setError('');
    if (index + 1 >= words.length) setPhase('done');
    else {
      setIndex((value) => value + 1);
      setPhase(mode === 'listen' ? 'play' : 'speak');
    }
  };

  const commit = (grade: 'known' | 'miss') => {
    if (!word) return;
    if (!gradedRef.current.has(word.id)) {
      gradedRef.current.add(word.id);
      if (grade === 'known') {
        const next = markKnown(userRef.current, word.id);
        userRef.current = next;
        setKnownCount((count) => count + 1);
        updateUser(next);
      } else if (mode === 'listen') {
        setMissed((list) => list.some((item) => item.id === word.id) ? list : [...list, word]);
      } else {
        const next = markMiss(userRef.current, word.id);
        userRef.current = next;
        updateUser(next);
      }
    }
    goNext();
  };

  const restudyMissed = () => {
    if (!missed.length) return;
    gradedRef.current = new Set();
    setWords(missed);
    setMissed([]);
    setIndex(0);
    setKnownCount(0);
    setTranscript('');
    setScore(null);
    setPassed(false);
    setPhase('play');
  };

  useEffect(() => {
    if (phase !== 'play' || !word) return;
    let cancel = false;
    void playEnglish(word.word).then(() => {
      if (!cancel) setPhase('think');
    });
    return () => {
      cancel = true;
      stopPlayback();
    };
  }, [phase, index, word]);

  useEffect(() => {
    if (phase !== 'think') return;
    const timer = window.setTimeout(() => setPhase('reveal'), THINK_MS);
    return () => window.clearTimeout(timer);
  }, [phase, index]);

  useEffect(() => {
    if (phase !== 'reveal' || !word) return;
    void playEnglish(word.word);
    return () => {
      stopPlayback();
    };
  }, [phase, index, word]);

  const onHeard = (text: string) => {
    if (!word) return;
    const value = scoreSpoken(text, word.word);
    setTranscript(text);
    setScore(value);
    const ok = !!text && value >= PASS_SCORE;
    setPassed(ok);
    if (ok && !gradedRef.current.has(word.id)) {
      gradedRef.current.add(word.id);
      const next = markKnown(userRef.current, word.id);
      userRef.current = next;
      setKnownCount((count) => count + 1);
      updateUser(next);
    }
    setPhase('speakResult');
  };

  const startRecording = async () => {
    if (!word || recording) return;
    stopPlayback();
    setError('');
    setTranscript('');
    setScore(null);
    setPassed(false);
    try {
      const model = await ensureModel();
      const session = ++sessionRef.current;
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 },
      });
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new Ctx({ sampleRate: 16000 });
      const source = ctx.createMediaStreamSource(stream);
      const recognizer = new model.KaldiRecognizer(16000);
      let scored = false;
      recognizer.on('result', (msg: { result?: { text?: string } }) => {
        if (session !== sessionRef.current || scored) return;
        const text = msg?.result?.text?.trim() || '';
        if (!text) return;
        scored = true;
        onHeard(text);
      });
      const processor = ctx.createScriptProcessor(4096, 1, 1);
      let hasVoice = false;
      let silence = 0;
      let stopping = false;
      processor.onaudioprocess = (event) => {
        if (session !== sessionRef.current) return;
        const data = event.inputBuffer.getChannelData(0);
        let sum = 0;
        for (let i = 0; i < data.length; i++) sum += data[i] * data[i];
        const rms = Math.sqrt(sum / data.length);
        try { recognizer.acceptWaveform(event.inputBuffer); } catch { /* 忽略单帧错误 */ }
        if (rms > 0.02) {
          hasVoice = true;
          silence = 0;
        } else if (hasVoice) {
          silence += 1;
          if (silence >= 6 && !stopping) {
            stopping = true;
            try { recognizer.retrieveFinalResult(); } catch { /* 忽略 */ }
            window.setTimeout(() => {
              if (session !== sessionRef.current || scored) return;
              scored = true;
              releaseMic(true);
              onHeard('');
            }, 700);
          }
        }
      };
      source.connect(processor);
      processor.connect(ctx.destination);
      nodesRef.current = { processor, source, ctx, stream, recognizer };
      setRecording(true);
      window.setTimeout(() => {
        if (session === sessionRef.current && !scored) {
          try { recognizer.retrieveFinalResult(); } catch { /* 忽略 */ }
          window.setTimeout(() => {
            if (session === sessionRef.current && !scored) {
              scored = true;
              releaseMic(true);
              onHeard('');
            }
          }, 700);
        }
      }, 8000);
    } catch (err) {
      setRecording(false);
      const named = mapMicError((err as { name?: string })?.name || '');
      if (named) setError(named);
      else if (modelState !== 'error') setError((err as Error)?.message || '无法开始录音');
    }
  };

  if (phase === 'intro') {
    return (
      <div className="space-y-4 animate-fade-in">
        <div className="bg-gradient-to-r from-sky-500 to-indigo-500 rounded-2xl p-5 text-white">
          <h2 className="text-xl font-bold">语音背词</h2>
          <p className="text-sm text-sky-100 mt-1">{BANK_NAMES[bankId] || '当前词库'} · 一轮 {ROUND_SIZE} 个还没掌握的词</p>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button onClick={() => setMode('listen')} className={`rounded-2xl p-4 text-left border ${mode === 'listen' ? 'border-sky-500 bg-sky-50 dark:bg-sky-900/30' : 'border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800'}`}>
            <div className="text-lg"><Icon name="ear" /></div>
            <div className="font-semibold text-sm text-gray-800 dark:text-gray-100 mt-1">听音想意思</div>
            <p className="text-xs text-gray-500 mt-1">先只听发音，想中文，再揭晓自评</p>
          </button>
          <button onClick={() => setMode('speak')} className={`rounded-2xl p-4 text-left border ${mode === 'speak' ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-900/30' : 'border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800'}`}>
            <div className="text-lg"><Icon name="mic" /></div>
            <div className="font-semibold text-sm text-gray-800 dark:text-gray-100 mt-1">看中文读单词</div>
            <p className="text-xs text-gray-500 mt-1">看着释义把英文读出来，读对记入已学</p>
          </button>
        </div>
        <button onClick={() => startRound(mode)} className="w-full py-3 bg-primary-500 hover:bg-primary-600 text-white rounded-xl font-medium">
          开始本轮
        </button>
        <button onClick={() => onNavigate('home')} className="w-full text-sm text-gray-400">返回首页</button>
      </div>
    );
  }

  if (phase === 'done' && mode === 'listen') {
    return (
      <div className="bg-white dark:bg-gray-800 rounded-2xl p-6 space-y-4 shadow-sm">
        <div className="text-center space-y-1">
          <div className="text-5xl"><Icon name="headphones" /></div>
          <h2 className="text-xl font-bold text-gray-800 dark:text-gray-100">这一轮听完了</h2>
          <p className="text-sm text-gray-500">听懂 {knownCount} / {words.length || 0} 个</p>
        </div>
        {missed.length > 0 ? (
          <div className="space-y-2 text-left">
            <p className="text-sm font-medium text-gray-700 dark:text-gray-200">这 {missed.length} 个还没听懂</p>
            <div className="max-h-72 overflow-y-auto space-y-2">
              {missed.map((item) => (
                <div key={item.id} className="rounded-xl bg-gray-50 dark:bg-gray-700/50 px-3 py-2">
                  <div className="flex items-baseline gap-2">
                    <span className="font-semibold text-gray-800 dark:text-gray-100">{item.word}</span>
                    <span className="text-xs text-gray-400">{item.phonetic}</span>
                  </div>
                  <p className="text-sm text-gray-600 dark:text-gray-300">{item.meaning}</p>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <p className="text-sm text-center text-green-600">这一轮都听懂了</p>
        )}
        <div className="space-y-2">
          {missed.length > 0 && (
            <button onClick={restudyMissed} className="w-full py-3 bg-primary-500 text-white rounded-xl font-medium">重新背这些词</button>
          )}
          {missed.length === 0 && (
            <button onClick={() => setPhase('intro')} className="w-full py-3 bg-primary-500 text-white rounded-xl font-medium">再听一轮</button>
          )}
          <button onClick={() => onNavigate('home')} className="w-full py-3 bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-200 rounded-xl">退出</button>
        </div>
      </div>
    );
  }

  if (phase === 'done') {
    return (
      <div className="bg-white dark:bg-gray-800 rounded-2xl p-6 text-center space-y-3 shadow-sm">
        <div className="text-5xl"><Icon name="headphones" /></div>
        <h2 className="text-xl font-bold text-gray-800 dark:text-gray-100">这一轮结束</h2>
        <p className="text-sm text-gray-500">读对 {knownCount} / {words.length || 0} 个，没读对的已放进错题本</p>
        <button onClick={() => { setPhase('intro'); }} className="w-full py-3 bg-primary-500 text-white rounded-xl font-medium">再来一轮</button>
        <button onClick={() => onNavigate('home')} className="w-full py-3 bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-200 rounded-xl">返回首页</button>
      </div>
    );
  }

  if (!word) return null;

  return (
    <div className="space-y-4 animate-fade-in">
      <div className="flex items-center justify-between text-sm text-gray-500">
        <span>{mode === 'listen' ? '听音想意思' : '看中文读单词'} · {index + 1} / {words.length}</span>
        <button onClick={() => { stopPlayback(); releaseMic(true); setPhase('intro'); }} className="text-primary-500">结束</button>
      </div>
      <div className="w-full bg-gray-100 dark:bg-gray-700 rounded-full h-2">
        <div className="bg-primary-500 h-2 rounded-full" style={{ width: `${((index + 1) / words.length) * 100}%` }} />
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm p-6 text-center space-y-4">
        {mode === 'listen' && phase === 'play' && (
          <>
            <div className="text-5xl"><Icon name="volume" /></div>
            <p className="text-gray-500">正在读这个单词，先别看拼写</p>
          </>
        )}
        {mode === 'listen' && phase === 'think' && (
          <>
            <div className="text-5xl"><Icon name="help" /></div>
            <p className="text-gray-700 dark:text-gray-200 font-medium">这个词是什么意思？</p>
            <div className="flex gap-2">
              <button onClick={() => void playEnglish(word.word)} className="flex-1 py-2.5 bg-gray-100 dark:bg-gray-700 rounded-xl text-sm">再听一遍</button>
              <button onClick={() => setPhase('reveal')} className="flex-1 py-2.5 bg-primary-500 text-white rounded-xl text-sm">我想好了</button>
            </div>
          </>
        )}
        {mode === 'listen' && phase === 'reveal' && (
          <>
            <h2 className="text-3xl font-bold text-gray-800 dark:text-gray-100">{word.word}</h2>
            <p className="text-gray-400 text-sm">{word.phonetic}</p>
            <p className="text-lg text-gray-700 dark:text-gray-200">{word.meaning}</p>
            {word.example && <p className="text-sm text-gray-500 italic">"{word.example}"</p>}
            <div className="grid grid-cols-3 gap-2 pt-1">
              <button onClick={() => commit('known')} className="py-2.5 rounded-xl bg-green-500 text-white text-sm">听懂了</button>
              <button onClick={() => commit('miss')} className="py-2.5 rounded-xl bg-amber-400 text-white text-sm">不太确定</button>
              <button onClick={() => commit('miss')} className="py-2.5 rounded-xl bg-rose-500 text-white text-sm">没听懂</button>
            </div>
          </>
        )}

        {mode === 'speak' && (phase === 'speak' || phase === 'speakResult') && (
          <>
            <p className="text-xs text-gray-400">看意思，把英文读出来</p>
            <p className="text-xl font-semibold text-gray-800 dark:text-gray-100">{word.meaning}</p>
            {phase === 'speakResult' && (
              <div className="space-y-1">
                <h2 className="text-3xl font-bold text-gray-800 dark:text-gray-100">{passed ? word.word : '再试一次'}</h2>
                <p className="text-sm text-gray-500">
                  {transcript ? `听到：「${transcript}」` : '没有听清'}
                  {score !== null ? ` · ${score} 分` : ''}
                </p>
                {passed && <p className="text-sm text-green-500">读对了，已记入已学 +2 金币</p>}
              </div>
            )}
            {recording && <p className="text-sm text-rose-500">正在听你读，说完停一下会自动结束</p>}
            {modelState === 'loading' && <p className="text-xs text-gray-400">第一次要加载识别模型，大约 41MB，之后会缓存在本机</p>}
            {!!error && <p className="text-xs text-rose-500">{error}</p>}
            <div className="flex flex-col gap-2">
              {!passed && (
                <button onClick={() => void startRecording()} disabled={recording || modelState === 'loading'} className="py-3 bg-indigo-500 text-white rounded-xl font-medium disabled:opacity-60">
                  {modelState === 'loading' ? '正在准备识别…' : recording ? '聆听中…' : '按一下开始读'}
                </button>
              )}
              {phase === 'speakResult' && !passed && (
                <button onClick={() => setPhase('reveal')} className="py-2.5 bg-gray-100 dark:bg-gray-700 rounded-xl text-sm">看答案</button>
              )}
              {passed && <button onClick={goNext} className="py-3 bg-primary-500 text-white rounded-xl font-medium">下一个</button>}
              {modelState === 'error' && phase !== 'speakResult' && (
                <div className="grid grid-cols-2 gap-2">
                  <button onClick={() => commit('known')} className="py-2.5 rounded-xl bg-green-500 text-white text-sm">我会读</button>
                  <button onClick={() => commit('miss')} className="py-2.5 rounded-xl bg-rose-500 text-white text-sm">还不会</button>
                </div>
              )}
            </div>
          </>
        )}

        {mode === 'speak' && phase === 'reveal' && (
          <>
            <h2 className="text-3xl font-bold text-gray-800 dark:text-gray-100">{word.word}</h2>
            <p className="text-gray-400 text-sm">{word.phonetic}</p>
            <p className="text-lg text-gray-700 dark:text-gray-200">{word.meaning}</p>
            <button onClick={() => void playEnglish(word.word)} className="text-sm text-primary-500">再听标准音</button>
            <div className="grid grid-cols-2 gap-2">
              <button onClick={() => commit('known')} className="py-2.5 rounded-xl bg-green-500 text-white text-sm">我记住了</button>
              <button onClick={() => commit('miss')} className="py-2.5 rounded-xl bg-rose-500 text-white text-sm">还要再练</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
