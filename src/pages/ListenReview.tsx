import { useState, useEffect, useRef, useMemo } from 'react';
import { User, Page } from '../types';
import { satWords } from '../data';
import { Icon } from '../icons';


interface Props {
  user: User;
  updateUser: (u: User) => void;
  onNavigate: (page: Page) => void;
}

// Pick a natural English (US) voice
function pickVoice(synth: SpeechSynthesis): SpeechSynthesisVoice | null {
  const voices = synth.getVoices();
  return (
    voices.find(v => /en[-_]US/i.test(v.lang) && /google|samantha|aria|zira|jenny/i.test(v.name)) ||
    voices.find(v => /en[-_]US/i.test(v.lang)) ||
    voices.find(v => /^en/i.test(v.lang)) ||
    null
  );
}

// Levenshtein edit distance
function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)
      );
    }
  }
  return dp[m][n];
}

// Score the user's spoken word vs the target (0-100) - STRICT mode
// Every letter difference is punished hard; length mismatch is punished extra
function scorePronunciation(spoken: string, target: string): number {
  const a = spoken.trim().toLowerCase().replace(/[^a-z]/g, '');
  const b = target.trim().toLowerCase().replace(/[^a-z]/g, '');
  if (!a || !b) return 0;
  if (a === b) return 100;
  const dist = levenshtein(a, b);
  const maxLen = Math.max(a.length, b.length);
  const lenDiff = Math.abs(a.length - b.length);
  // 严格扣分：每个字母差异（增/删/替换）罚 25 分，长度差每字母额外罚 8 分，
  // 差异占比越大再按比例罚 30 分，任何瑕疵都会明显掉分
  let score = 100 - dist * 25 - lenDiff * 8 - (dist / maxLen) * 30;
  return Math.max(0, Math.round(score));
}

function scoreComment(score: number): { emoji: string; text: string; color: string } {
  if (score >= 90) return { emoji: 'trophy', text: '完美！发音非常标准', color: 'text-green-500' };
  if (score >= 75) return { emoji: 'thumbs-up', text: '很棒！基本标准', color: 'text-green-500' };
  if (score >= 60) return { emoji: 'smile', text: '不错，再练练更标准', color: 'text-amber-500' };
  if (score >= 40) return { emoji: 'dumbbell', text: '多听几遍标准发音再试', color: 'text-orange-500' };
  return { emoji: 'book', text: '先听听标准发音吧', color: 'text-red-500' };
}

// Local recognition model (vosk small English, ~41MB, cached after first load)
const MODEL_URL = '/models/vosk-model-small-en-us-0.15.zip';

// Friendly, actionable messages for microphone / model errors
function mapMicError(errName: string): string {
  if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError')
    return '麦克风权限被拒绝。请点击浏览器地址栏的 / 图标，允许本网站使用麦克风；若在 IDE 内置预览中打开，请改用独立浏览器窗口访问 http://localhost:5173';
  if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError')
    return '未检测到麦克风设备，请检查麦克风是否连接或正被其他程序占用';
  return '';
}

type Mode = 'listen' | 'repeat';

export default function ListenReview({ user, updateUser, onNavigate }: Props) {
  // Words to review = wrong book words
  const reviewWords = useMemo(
    () => satWords.filter(w => user.wrongWords.includes(w.id)),
    [user.wrongWords]
  );

  const [currentIdx, setCurrentIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [repeatCount, setRepeatCount] = useState(2); // times each word is read (listen mode)
  const [showMeaning, setShowMeaning] = useState(true);
  const [loop, setLoop] = useState(false);

  // Repeat-after-me mode state
  const [mode, setMode] = useState<Mode>('listen');
  const [recording, setRecording] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [attempt, setAttempt] = useState(0); // completed attempts for current word
  const [attemptTarget, setAttemptTarget] = useState(3); // times to read each word
  const [attemptScores, setAttemptScores] = useState<number[]>([]);
  const [wordScores, setWordScores] = useState<Record<number, number>>({}); // best score per word
  const [repeatDone, setRepeatDone] = useState(false); // current word finished all attempts
  const [allDone, setAllDone] = useState(false); // all words finished
  const [recognitionError, setRecognitionError] = useState(''); // friendly recognition error hint

  const cancelRef = useRef(false);
  const timerRef = useRef<number | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const currentWord = reviewWords[Math.min(currentIdx, reviewWords.length - 1)];

  // Local vosk recognition (offline, works in China without any cloud service)
  const voskModelRef = useRef<any>(null);
  const voskRecognizerRef = useRef<any>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const modelLoadPromiseRef = useRef<Promise<any> | null>(null);
  const sessionRef = useRef(0); // recording session token, invalidates stale results
  const [modelState, setModelState] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [recordingLevel, setRecordingLevel] = useState(0); // mic volume level (0-1)

  // Load voices early (async on some browsers)
  useEffect(() => {
    const synth = window.speechSynthesis;
    if (!synth) return;
    synth.getVoices();
    const onVoices = () => synth.getVoices();
    synth.addEventListener('voiceschanged', onVoices);
    return () => synth.removeEventListener('voiceschanged', onVoices);
  }, []);

  // Stop everything
  const stopAll = () => {
    cancelRef.current = true;
    if (timerRef.current) window.clearTimeout(timerRef.current);
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
    }
    window.speechSynthesis?.cancel();
    setSpeaking(false);
  };

  // Play one word: Youdao real-voice audio (reliable) with speechSynthesis fallback
  const playWord = (word: string, onDone: () => void) => {
    const synth = window.speechSynthesis;
    synth.cancel();
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
    }
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      onDone();
    };
    const fallbackSpeak = () => {
      if (finished) return;
      const u = new SpeechSynthesisUtterance(word);
      u.lang = 'en-US';
      u.rate = 0.85;
      const voice = pickVoice(synth);
      if (voice) u.voice = voice;
      u.onend = finish;
      u.onerror = finish;
      synth.speak(u);
    };
    const audio = new Audio(`https://dict.youdao.com/dictvoice?audio=${encodeURIComponent(word)}&type=2`);
    audioRef.current = audio;
    audio.onended = finish;
    audio.onerror = fallbackSpeak;
    audio.play().catch(fallbackSpeak);
  };

  // Guard against out-of-range index when words are removed
  useEffect(() => {
    if (reviewWords.length > 0 && currentIdx >= reviewWords.length) {
      setCurrentIdx(reviewWords.length - 1);
    }
  }, [reviewWords.length, currentIdx]);

  // Auto-play pipeline (listen mode): play current word xN -> pause to show meaning -> next word
  useEffect(() => {
    if (!playing || !currentWord || mode !== 'listen') return;
    cancelRef.current = false;
    setSpeaking(true);

    let spoken = 0;
    const speakRound = () => {
      if (cancelRef.current || !currentWord) return;
      playWord(currentWord.word, () => {
        if (cancelRef.current) return;
        spoken += 1;
        if (spoken < repeatCount) {
          // brief gap between repeats
          timerRef.current = window.setTimeout(speakRound, 350);
        } else {
          setSpeaking(false);
          // hold the word + meaning on screen, then move on
          timerRef.current = window.setTimeout(() => {
            if (cancelRef.current) return;
            if (currentIdx < reviewWords.length - 1) {
              setCurrentIdx(i => i + 1);
            } else if (loop) {
              setCurrentIdx(0);
            } else {
              setPlaying(false);
            }
          }, 2600);
        }
      });
    };
    speakRound();

    return () => {
      cancelRef.current = true;
      if (timerRef.current) window.clearTimeout(timerRef.current);
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.onended = null;
        audioRef.current.onerror = null;
      }
      window.speechSynthesis?.cancel();
    };
  }, [playing, currentIdx, repeatCount, loop, mode]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      cancelRef.current = true;
      if (timerRef.current) window.clearTimeout(timerRef.current);
      if (audioRef.current) audioRef.current.pause();
      window.speechSynthesis?.cancel();
      // stop vosk recording & free the model
      sessionRef.current += 1;
      if (processorRef.current) {
        try { processorRef.current.onaudioprocess = null; processorRef.current.disconnect(); } catch { /* noop */ }
      }
      if (sourceRef.current) {
        try { sourceRef.current.disconnect(); } catch { /* noop */ }
      }
      if (audioCtxRef.current) {
        try { audioCtxRef.current.close(); } catch { /* noop */ }
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(t => { try { t.stop(); } catch { /* noop */ } });
      }
      if (voskRecognizerRef.current) {
        try { voskRecognizerRef.current.remove(); } catch { /* noop */ }
      }
      if (voskModelRef.current) {
        try { voskModelRef.current.terminate(); } catch { /* noop */ }
      }
    };
  }, []);

  // Single listen of a word (stops auto-play)
  const handleSpeakOnce = (word: string) => {
    stopAll();
    setPlaying(false);
    cancelRef.current = false;
    timerRef.current = window.setTimeout(() => {
      playWord(word, () => {});
    }, 100);
  };

  const handlePrev = () => {
    if (currentIdx > 0) setCurrentIdx(i => i - 1);
  };

  const handleNext = () => {
    if (currentIdx < reviewWords.length - 1) setCurrentIdx(i => i + 1);
    else if (loop) setCurrentIdx(0);
  };

  const handleMastered = () => {
    if (!currentWord) return;
    stopAll();
    setPlaying(false);
    stopRecording(true);
    resetRepeatState();
    const updatedUser = { ...user, wrongWords: user.wrongWords.filter(id => id !== currentWord.id) };
    updateUser(updatedUser);
  };

  // ---------- Repeat-after-me mode ----------

  const resetRepeatState = () => {
    setRecording(false);
    setTranscript('');
    setAttempt(0);
    setAttemptScores([]);
    setRepeatDone(false);
    setRecognitionError('');
  };

  const switchMode = (m: Mode) => {
    if (m === mode) return;
    stopAll();
    setPlaying(false);
    stopRecording(true);
    resetRepeatState();
    setAllDone(false);
    setMode(m);
    if (m === 'repeat' && currentWord) {
      // auto-play the standard pronunciation first
      timerRef.current = window.setTimeout(() => playWord(currentWord.word, () => {}), 250);
    }
  };

  // Load the vosk model lazily (cached in IndexedDB after the first download)
  const ensureModel = async (): Promise<any> => {
    if (voskModelRef.current) return voskModelRef.current;
    if (!modelLoadPromiseRef.current) {
      setModelState('loading');
      setRecognitionError('');
      modelLoadPromiseRef.current = import('vosk-browser')
        .then(mod => mod.createModel(MODEL_URL))
        .then(model => {
          voskModelRef.current = model;
          setModelState('ready');
          return model;
        })
        .catch(err => {
          modelLoadPromiseRef.current = null;
          setModelState('error');
          setRecognitionError(`语音识别模型加载失败：${err?.message || err}。请检查网络后重试（仅首次需下载约 41MB，之后走本地缓存）`);
          const e: any = new Error('MODEL_LOAD_FAILED');
          e.__modelError = true;
          throw e;
        });
    }
    return modelLoadPromiseRef.current;
  };

  // Stop recording: detach audio nodes, ask vosk for the final result, then free the recognizer
  const stopRecording = (invalidate = false) => {
    if (invalidate) sessionRef.current += 1; // discard late results of this session
    const recognizer = voskRecognizerRef.current;
    const processor = processorRef.current;
    const source = sourceRef.current;
    const ctx = audioCtxRef.current;
    const stream = streamRef.current;
    processorRef.current = null;
    sourceRef.current = null;
    audioCtxRef.current = null;
    streamRef.current = null;
    if (processor) {
      try { processor.onaudioprocess = null; processor.disconnect(); } catch { /* noop */ }
    }
    if (source) {
      try { source.disconnect(); } catch { /* noop */ }
    }
    if (ctx) {
      try { ctx.close(); } catch { /* noop */ }
    }
    if (stream) {
      stream.getTracks().forEach(t => { try { t.stop(); } catch { /* noop */ } });
    }
    if (recognizer) {
      // pull out any pending final result (e.g. user stopped right after speaking)
      try { recognizer.retrieveFinalResult(); } catch { /* noop */ }
      window.setTimeout(() => {
        try { recognizer.remove(); } catch { /* noop */ }
      }, 800);
    }
    voskRecognizerRef.current = null;
    setRecording(false);
    setRecordingLevel(0);
  };

  const startRecording = async () => {
    if (repeatDone || attempt >= attemptTarget || recording) return;
    stopAll();
    setPlaying(false);
    setTranscript('');
    setRecognitionError('');
    try {
      const model = await ensureModel();
      const session = ++sessionRef.current;
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1, sampleRate: 16000 },
      });
      streamRef.current = stream;
      const ctx = new AudioContext({ sampleRate: 16000 });
      audioCtxRef.current = ctx;
      const source = ctx.createMediaStreamSource(stream);
      sourceRef.current = source;

      const recognizer = new model.KaldiRecognizer(16000);
      voskRecognizerRef.current = recognizer;

      let scored = false;
      recognizer.on('result', (msg: any) => {
        if (session !== sessionRef.current) return; // stale session, ignore
        const text = msg?.result?.text?.trim();
        if (text && !scored) {
          scored = true;
          handleScored(text);
        }
      });
      recognizer.on('partialresult', () => { /* intermediate results not shown */ });
      recognizer.on('error', (msg: any) => {
        if (session !== sessionRef.current) return;
        setRecognitionError(`语音识别出错：${msg?.error || '未知错误'}`);
      });

      const processor = ctx.createScriptProcessor(4096, 1, 1);
      processorRef.current = processor;
      let hasVoice = false;
      let silenceChunks = 0;
      const SILENCE_LIMIT = 4; // ~1s of silence after speech -> auto stop
      processor.onaudioprocess = (e) => {
        const data = e.inputBuffer.getChannelData(0);
        let sum = 0;
        for (let i = 0; i < data.length; i++) sum += data[i] * data[i];
        const rms = Math.sqrt(sum / data.length);
        setRecordingLevel(rms);
        try { recognizer.acceptWaveform(e.inputBuffer); } catch { /* noop */ }
        if (rms > 0.02) {
          hasVoice = true;
          silenceChunks = 0;
        } else if (hasVoice) {
          silenceChunks += 1;
          if (silenceChunks >= SILENCE_LIMIT && session === sessionRef.current) {
            stopRecording(false);
          }
        }
      };
      source.connect(processor);
      processor.connect(ctx.destination);
      setRecording(true);
    } catch (err: any) {
      setRecording(false);
      if (err?.__modelError) return; // 模型加载失败已在 ensureModel 中提示
      const msg = mapMicError(err?.name || '');
      setRecognitionError(msg || `无法开始录音：${err?.message || err}`);
    }
  };

  const handleScored = (spoken: string) => {
    if (!currentWord) return;
    setTranscript(spoken);
    setRecognitionError('');
    const score = scorePronunciation(spoken, currentWord.word);
    const nextAttempt = attempt + 1;
    setAttempt(nextAttempt);
    setAttemptScores(prev => [...prev, score]);
    setWordScores(prev => ({ ...prev, [currentWord.id]: Math.max(prev[currentWord.id] || 0, score) }));
    if (nextAttempt >= attemptTarget) {
      setRepeatDone(true);
      // replay the standard pronunciation so the user can compare
      timerRef.current = window.setTimeout(() => {
        if (cancelRef.current) return;
        playWord(currentWord.word, () => {});
      }, 400);
    }
  };

  const nextWord = () => {
    stopRecording(true);
    if (currentIdx < reviewWords.length - 1) {
      const next = currentIdx + 1;
      setCurrentIdx(next);
      resetRepeatState();
      timerRef.current = window.setTimeout(() => {
        if (cancelRef.current) return;
        const w = reviewWords[Math.min(next, reviewWords.length - 1)];
        if (w) playWord(w.word, () => {});
      }, 250);
    } else {
      setAllDone(true);
      setRepeatDone(false);
    }
  };

  const handleListItemClick = (i: number) => {
    stopRecording(true);
    setCurrentIdx(i);
    if (mode === 'repeat') {
      resetRepeatState();
      timerRef.current = window.setTimeout(() => {
        if (cancelRef.current) return;
        const w = reviewWords[Math.min(i, reviewWords.length - 1)];
        if (w) playWord(w.word, () => {});
      }, 200);
    } else {
      setPlaying(true);
    }
  };

  if (reviewWords.length === 0) {
    return (
      <div className="text-center py-20 animate-fade-in space-y-3">
        <div className="text-6xl mb-2"><Icon name="headphones" /></div>
        <h2 className="text-xl font-bold text-gray-700 dark:text-gray-200">没有需要复习的单词</h2>
        <p className="text-gray-500 dark:text-gray-400 text-sm">错题本为空，去学新单词吧！</p>
        <div className="pt-3">
          <button onClick={() => onNavigate('learn')}
            className="px-6 py-2.5 bg-primary-500 text-white rounded-xl text-sm font-medium hover:bg-primary-600 active:scale-[0.98] transition-all">
            去背单词
          </button>
        </div>
      </div>
    );
  }

  const progress = Math.round(((currentIdx + 1) / reviewWords.length) * 100);
  const avgScore = reviewWords.length > 0
    ? Math.round(reviewWords.reduce((s, w) => s + (wordScores[w.id] || 0), 0) / reviewWords.length)
    : 0;

  return (
    <div className="space-y-4 animate-fade-in">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-bold text-gray-700 dark:text-gray-200"><Icon name="volume" /> 听复习单词</h2>
          <p className="text-xs text-gray-400">错题本 {reviewWords.length} 词 · 听读结合，加深记忆</p>
        </div>
        <button onClick={() => onNavigate('wrong')} className="text-xs text-primary-500 font-medium">
          错题本 →
        </button>
      </div>

      {/* Card */}
      <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-lg p-6 text-center">
        {/* Mode Tabs */}
        <div className="flex bg-gray-100 dark:bg-gray-700/50 rounded-full p-1 mb-5">
          <button onClick={() => switchMode('listen')}
            className={`flex-1 py-1.5 rounded-full text-xs font-medium transition-colors ${
              mode === 'listen'
                ? 'bg-white dark:bg-gray-600 text-gray-700 dark:text-gray-200 shadow'
                : 'text-gray-400'
            }`}>
            <Icon name="volume" /> 听单词
          </button>
          <button onClick={() => switchMode('repeat')}
            className={`flex-1 py-1.5 rounded-full text-xs font-medium transition-colors ${
              mode === 'repeat'
                ? 'bg-white dark:bg-gray-600 text-gray-700 dark:text-gray-200 shadow'
                : 'text-gray-400'
            }`}>
            <Icon name="mic" /> 跟读评分
          </button>
        </div>

        {mode === 'repeat' && allDone ? (
          /* ---------- Summary ---------- */
          <div className="text-center space-y-3">
            <div className="text-5xl"><Icon name="party" /></div>
            <h3 className="text-lg font-bold text-gray-800 dark:text-gray-100">跟读完成！</h3>
            <p className="text-sm text-gray-500 dark:text-gray-400">
              共 {reviewWords.length} 词 · 平均分 <span className={`text-xl font-bold ${avgScore >= 85 ? 'text-green-500' : avgScore >= 60 ? 'text-amber-500' : 'text-orange-500'}`}>{avgScore}</span>
            </p>
            <div className="bg-gray-50 dark:bg-gray-700/50 rounded-xl p-3 max-h-64 overflow-y-auto space-y-1.5">
              {reviewWords.map(w => {
                const s = wordScores[w.id] || 0;
                const c = scoreComment(s);
                return (
                  <div key={w.id} className="flex items-center justify-between text-sm">
                    <span className="text-gray-700 dark:text-gray-200 font-medium">{w.word}</span>
                    <span className={`text-xs font-bold ${c.color}`}>{s} 分 <Icon name={c.emoji} /></span>
                  </div>
                );
              })}
            </div>
            <div className="flex gap-2 pt-1">
              <button onClick={() => { setAllDone(false); setCurrentIdx(0); resetRepeatState(); setWordScores({}); }}
                className="flex-1 py-2.5 bg-primary-500 text-white rounded-xl text-sm font-medium hover:bg-primary-600 active:scale-[0.98] transition-all">
                再来一轮 ↻
              </button>
              <button onClick={() => switchMode('listen')}
                className="flex-1 py-2.5 bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 rounded-xl text-sm font-medium">
                返回听单词
              </button>
            </div>
          </div>
        ) : mode === 'repeat' ? (
          /* ---------- Repeat mode ---------- */
          <>
            {/* Progress */}
            <div className="flex items-center justify-between text-xs text-gray-400 mb-2">
              <span>{currentIdx + 1} / {reviewWords.length}</span>
              <span className="font-medium text-amber-500">{progress}%</span>
            </div>
            <div className="w-full bg-gray-100 dark:bg-gray-700 rounded-full h-1.5 mb-5">
              <div className="bg-gradient-to-r from-amber-400 to-orange-500 rounded-full h-1.5 transition-all duration-500"
                style={{ width: `${progress}%` }} />
            </div>

            {/* Word */}
            <h2 className="text-4xl font-bold text-gray-800 dark:text-gray-100 tracking-wide">{currentWord.word}</h2>
            <p className="text-gray-400 text-sm mt-1">{currentWord.phonetic}</p>
            <p className="text-base text-gray-600 dark:text-gray-300 mt-2">{currentWord.meaning}</p>

            {/* Attempt dots */}
            <div className="flex justify-center gap-1.5 mt-4">
              {Array.from({ length: attemptTarget }).map((_, i) => (
                <span key={i}
                  className={`w-2.5 h-2.5 rounded-full transition-colors ${
                    i < attempt
                      ? (attemptScores[i] ?? 0) >= 85 ? 'bg-green-500' : 'bg-amber-500'
                      : 'bg-gray-200 dark:bg-gray-600'
                  }`} />
              ))}
            </div>
            <p className="text-xs text-gray-400 mt-1.5">
              {repeatDone ? `已完成 ${attemptTarget} 遍` : `第 ${attempt + 1} / ${attemptTarget} 遍`}
            </p>

            {/* Standard + Record buttons */}
            <div className="flex items-center justify-center gap-6 mt-4">
              <button onClick={() => handleSpeakOnce(currentWord.word)}
                className="w-14 h-14 rounded-full bg-blue-50 dark:bg-blue-900/30 text-blue-500 text-2xl flex items-center justify-center hover:bg-blue-100 dark:hover:bg-blue-900/50 active:scale-95 transition-all"
                title="听标准发音">
                <Icon name="volume" />
              </button>
              <button
                onClick={() => (recording ? stopRecording() : startRecording())}
                disabled={repeatDone || modelState === 'loading'}
                className={`w-20 h-20 rounded-full flex items-center justify-center text-3xl transition-all ${
                  recording
                    ? 'bg-red-500 text-white animate-pulse shadow-lg shadow-red-300/50'
                    : repeatDone
                      ? 'bg-gray-200 dark:bg-gray-600 text-gray-400 cursor-not-allowed'
                      : 'bg-gradient-to-r from-amber-400 to-orange-500 text-white hover:opacity-90 shadow-lg shadow-amber-300/50 active:scale-95'
                }`}>
                <Icon name="mic" />
              </button>
            </div>
            <p className="text-xs text-gray-400 mt-2 h-4">
              {recording ? '正在听... 说完自动停止' : repeatDone ? '本词已读完' : modelState === 'loading' ? '正在加载本地语音模型（首次约 41MB）...' : modelState === 'error' ? '模型加载失败，点击麦克风重试' : '点击麦克风，读出这个单词'}
            </p>

            {/* Mic level indicator */}
            {recording && (
              <div className="mt-2">
                <div className="w-28 h-1.5 mx-auto bg-gray-100 dark:bg-gray-700 rounded-full overflow-hidden">
                  <div className="h-full bg-gradient-to-r from-amber-400 to-orange-500 transition-all duration-100"
                    style={{ width: `${Math.min(100, Math.round(recordingLevel * 220))}%` }} />
                </div>
              </div>
            )}

            {/* Recognition error hint */}
            {recognitionError && (
              <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-xl p-3 mt-3 text-left">
                <p className="text-xs font-medium text-red-500 mb-1"><Icon name="warning" /> 语音识别问题</p>
                <p className="text-xs text-red-400 leading-relaxed">{recognitionError}</p>
                {modelState === 'error' && (
                  <button onClick={() => { voskModelRef.current = null; modelLoadPromiseRef.current = null; setModelState('idle'); startRecording(); }}
                    className="mt-2 px-3 py-1 bg-red-500 text-white text-xs rounded-lg font-medium">
                    重试 ↻
                  </button>
                )}
              </div>
            )}

            {/* Transcript */}
            {transcript && (
              <div className="bg-gray-50 dark:bg-gray-700/50 rounded-xl p-3 mt-3">
                <p className="text-xs text-gray-400">识别到：</p>
                <p className="text-sm font-medium text-gray-700 dark:text-gray-200">{transcript}</p>
              </div>
            )}

            {/* Scores */}
            {attemptScores.length > 0 && (
              <div className="space-y-1.5 mt-3">
                {attemptScores.map((s, i) => {
                  const c = scoreComment(s);
                  return (
                    <div key={i} className="flex items-center justify-center gap-2 text-sm">
                      <span className={`text-lg font-bold ${c.color}`}>{s}</span>
                      <span className="text-xs text-gray-500 dark:text-gray-400"><Icon name={c.emoji} /> {c.text}</span>
                      {i === attemptScores.length - 1 && !repeatDone && (
                        <span className="text-[10px] text-gray-300 dark:text-gray-600">第{i + 1}遍</span>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Actions */}
            {repeatDone ? (
              <button onClick={nextWord}
                className="mt-4 w-full py-2.5 bg-primary-500 text-white rounded-xl text-sm font-medium hover:bg-primary-600 active:scale-[0.98] transition-all">
                {currentIdx >= reviewWords.length - 1 ? '查看总结 ' : '下一个词 →'}
              </button>
            ) : (
              <div className="flex gap-2 mt-4">
                {attempt > 0 && (
                  <button onClick={startRecording}
                    className="flex-1 py-2.5 bg-amber-50 dark:bg-amber-900/20 text-amber-600 dark:text-amber-400 rounded-xl text-sm font-medium">
                    <Icon name="volume" /> 再读一遍
                  </button>
                )}
                <button onClick={() => nextWord()}
                  className="flex-1 py-2.5 bg-gray-100 dark:bg-gray-700 text-gray-500 dark:text-gray-300 rounded-xl text-sm font-medium">
                  跳过 →
                </button>
              </div>
            )}

            {/* Mastered */}
            <button onClick={handleMastered}
              className="mt-3 text-xs text-green-500 px-4 py-1.5 border border-green-200 dark:border-green-800 rounded-full hover:bg-green-50 dark:hover:bg-green-900/20 transition-colors">
              <Icon name="check-circle" /> 已掌握，移出错题本
            </button>
          </>
        ) : (
          /* ---------- Listen mode ---------- */
          <>
            {/* Progress */}
            <div className="flex items-center justify-between text-xs text-gray-400 mb-2">
              <span>{currentIdx + 1} / {reviewWords.length}</span>
              <span className="font-medium text-amber-500">{progress}%</span>
            </div>
            <div className="w-full bg-gray-100 dark:bg-gray-700 rounded-full h-1.5 mb-5">
              <div className="bg-gradient-to-r from-amber-400 to-orange-500 rounded-full h-1.5 transition-all duration-500"
                style={{ width: `${progress}%` }} />
            </div>

            {/* Word */}
            <h2 className="text-4xl font-bold text-gray-800 dark:text-gray-100 tracking-wide">
              {currentWord.word}
            </h2>
            <p className="text-gray-400 text-sm mt-1">{currentWord.phonetic}</p>

            {showMeaning && (
              <div className="animate-fade-in mt-3">
                <p className="text-base text-gray-600 dark:text-gray-300">{currentWord.meaning}</p>
              </div>
            )}

            {/* Status */}
            <p className="text-xs text-gray-400 mt-3 h-4">
              {playing
                ? speaking ? `正在朗读（每词 ${repeatCount} 遍）` : '记忆停留...'
                : '▶ 点击播放开始磨耳朵'}
            </p>

            {/* Controls */}
            <div className="flex items-center justify-center gap-5 mt-2">
              <button onClick={handlePrev}
                className="w-11 h-11 rounded-full bg-gray-100 dark:bg-gray-700 text-gray-500 dark:text-gray-300 text-lg flex items-center justify-center hover:bg-gray-200 dark:hover:bg-gray-600 active:scale-95 transition-all">
                <Icon name="skip-back" />
              </button>
              <button onClick={() => setPlaying(p => !p)}
                className={`w-16 h-16 rounded-full text-white text-2xl flex items-center justify-center shadow-lg active:scale-95 transition-all ${
                  playing
                    ? 'bg-gray-500 hover:bg-gray-600 shadow-gray-300/50'
                    : 'bg-gradient-to-r from-amber-400 to-orange-500 hover:opacity-90 shadow-amber-300/50'
                }`}>
                {playing ? <Icon name='pause' /> : <Icon name='play' />}
              </button>
              <button onClick={handleNext}
                className="w-11 h-11 rounded-full bg-gray-100 dark:bg-gray-700 text-gray-500 dark:text-gray-300 text-lg flex items-center justify-center hover:bg-gray-200 dark:hover:bg-gray-600 active:scale-95 transition-all">
                <Icon name="skip-forward" />
              </button>
            </div>

            {/* Settings */}
            <div className="flex flex-wrap justify-center items-center gap-2 mt-5">
              <div className="flex items-center gap-1.5 bg-gray-50 dark:bg-gray-700/50 rounded-full px-3 py-1.5">
                <span className="text-xs text-gray-400"><Icon name="repeat" /> 重复</span>
                {[1, 2, 3, 5].map(n => (
                  <button key={n} onClick={() => setRepeatCount(n)}
                    className={`w-7 h-7 rounded-full text-xs font-medium transition-colors ${
                      repeatCount === n
                        ? 'bg-amber-500 text-white'
                        : 'bg-white dark:bg-gray-600 text-gray-500 dark:text-gray-300'
                    }`}>
                    {n}
                  </button>
                ))}
              </div>
              <button onClick={() => setShowMeaning(s => !s)}
                className={`text-xs px-3 py-1.5 rounded-full font-medium transition-colors ${
                  showMeaning
                    ? 'bg-blue-50 dark:bg-blue-900/30 text-blue-500'
                    : 'bg-gray-50 dark:bg-gray-700/50 text-gray-400'
                }`}>
                {showMeaning ? '显示释义' : '隐藏释义'}
              </button>
              <button onClick={() => setLoop(l => !l)}
                className={`text-xs px-3 py-1.5 rounded-full font-medium transition-colors ${
                  loop
                    ? 'bg-amber-500 text-white'
                    : 'bg-gray-50 dark:bg-gray-700/50 text-gray-500 dark:text-gray-300'
                }`}>
                <Icon name="refresh" /> 循环播放
              </button>
              <button onClick={() => handleSpeakOnce(currentWord.word)}
                className="text-xs px-3 py-1.5 rounded-full font-medium bg-gray-50 dark:bg-gray-700/50 text-gray-500 dark:text-gray-300 transition-colors">
                <Icon name="volume" /> 重听
              </button>
            </div>

            {/* Mastered */}
            <button onClick={handleMastered}
              className="mt-4 text-xs text-green-500 px-4 py-1.5 border border-green-200 dark:border-green-800 rounded-full hover:bg-green-50 dark:hover:bg-green-900/20 transition-colors">
              <Icon name="check-circle" /> 已掌握，移出错题本
            </button>
          </>
        )}

        {/* Attempt target setting (repeat mode) */}
        {mode === 'repeat' && !allDone && (
          <div className="flex items-center justify-center gap-1.5 bg-gray-50 dark:bg-gray-700/50 rounded-full px-3 py-1.5 mt-4">
            <span className="text-xs text-gray-400"><Icon name="book" /> 每词读</span>
            {[1, 2, 3, 5].map(n => (
              <button key={n} onClick={() => { setAttemptTarget(n); if (attempt === 0) setRepeatDone(false); }}
                className={`w-7 h-7 rounded-full text-xs font-medium transition-colors ${
                  attemptTarget === n
                    ? 'bg-amber-500 text-white'
                    : 'bg-white dark:bg-gray-600 text-gray-500 dark:text-gray-300'
                }`}>
                {n}
              </button>
            ))}
            <span className="text-xs text-gray-400">遍</span>
          </div>
        )}
      </div>

      {/* Word List */}
      <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm p-3">
        <p className="text-xs text-gray-400 font-medium px-1 pb-2">
          <Icon name="clipboard" /> 全部复习词（点击{mode === 'repeat' ? '从该词开始跟读' : '从该词开始播放'}）
        </p>
        <div className="max-h-72 overflow-y-auto space-y-1">
          {reviewWords.map((w, i) => (
            <button key={w.id}
              onClick={() => handleListItemClick(i)}
              className={`w-full flex items-center gap-2 p-2 rounded-lg text-left transition-colors ${
                i === currentIdx
                  ? 'bg-amber-50 dark:bg-amber-900/20'
                  : 'hover:bg-gray-50 dark:hover:bg-gray-700/50'
              }`}>
              <span className="text-[10px] text-gray-400 w-5 shrink-0">{i + 1}</span>
              <span className="text-sm font-medium text-gray-700 dark:text-gray-200 shrink-0">{w.word}</span>
              <span className="text-[10px] text-gray-400 truncate flex-1">{w.meaning}</span>
              {mode === 'repeat' && wordScores[w.id] !== undefined ? (
                <span className={`text-xs font-bold shrink-0 ${scoreComment(wordScores[w.id]).color}`}>
                  {wordScores[w.id]}分
                </span>
              ) : (
                <span className={`text-xs shrink-0 ${i === currentIdx && mode === 'listen' && playing ? 'text-amber-500 animate-pulse' : 'text-gray-300 dark:text-gray-600'}`}>
                  {mode === 'listen' && i === currentIdx && playing ? <Icon name='volume' /> : mode === 'repeat' ? <Icon name='mic' /> : <Icon name='play' />}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      <p className="text-[10px] text-gray-400 text-center">
        <Icon name="lightbulb" /> 发音来自有道词典真人语音（需联网）；跟读评分使用本地离线识别引擎（vosk），无需联网、国内可用，首次使用加载约 41MB 识别模型，之后走本地缓存
      </p>
    </div>
  );
}
