import { useEffect, useRef, useState } from 'react';
import { Text, View } from '@tarojs/components';
import Taro, { useDidHide } from '@tarojs/taro';
import * as api from '../../api';
import { DEFAULT_BANK, findBank } from '../../banks';
import { canRecognizeSpeech, recognizeEnglish, speak, speakAsync, stopSpeak } from '../../speech';
import { ensureUser, flushSync, getSelectedBank, learnWord, loadBankIds, markWrong, useStore } from '../../store';
import type { Word } from '../../types';
import './index.css';
import Icon from '../../components/Icon';

type Mode = 'listen' | 'speak';
type Phase = 'loading' | 'error' | 'intro' | 'play' | 'think' | 'reveal' | 'speak' | 'done';

const ROUND_SIZE = 10;
const THINK_MS = 4000;
const PASS_SCORE = 60;

function shuffle<T>(list: T[]): T[] {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function scoreSpoken(spoken: string, target: string): number {
  const tokens = spoken.toLowerCase().replace(/[^a-z\s]/g, '').split(/\s+/).filter(Boolean);
  const goal = target.toLowerCase().replace(/[^a-z]/g, '');
  if (!goal) return 0;
  if (tokens.includes(goal)) return 100;
  const heard = (tokens.join('') || spoken.toLowerCase().replace(/[^a-z]/g, ''));
  if (!heard) return 0;
  if (heard === goal) return 100;
  const rows = heard.length + 1;
  const cols = goal.length + 1;
  const dp: number[][] = Array.from({ length: rows }, () => new Array(cols).fill(0));
  for (let i = 0; i < rows; i++) dp[i][0] = i;
  for (let j = 0; j < cols; j++) dp[0][j] = j;
  for (let i = 1; i < rows; i++) {
    for (let j = 1; j < cols; j++) {
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (heard[i - 1] === goal[j - 1] ? 0 : 1));
    }
  }
  const dist = dp[heard.length][goal.length];
  const lenDiff = Math.abs(heard.length - goal.length);
  return Math.max(0, Math.round(100 - dist * 25 - lenDiff * 8 - (dist / Math.max(heard.length, goal.length)) * 30));
}

export default function VoicePage() {
  const { user, bankIds } = useStore();
  const bankId = getSelectedBank() || user?.selectedBank || DEFAULT_BANK;
  const bank = findBank(bankId);
  const autoScore = canRecognizeSpeech();

  const [mode, setMode] = useState<Mode>('listen');
  const [phase, setPhase] = useState<Phase>('loading');
  const [words, setWords] = useState<Word[]>([]);
  const [index, setIndex] = useState(0);
  const [knownCount, setKnownCount] = useState(0);
  const [error, setError] = useState('');
  const [recording, setRecording] = useState(false);
  const [minePath, setMinePath] = useState('');
  const [heard, setHeard] = useState('');
  const [score, setScore] = useState<number | null>(null);
  const [passed, setPassed] = useState(false);
  const [missed, setMissed] = useState<Word[]>([]);

  const tokenRef = useRef(0);
  const gradedRef = useRef<Set<number>>(new Set());
  const recorderRef = useRef<ReturnType<typeof Taro.getRecorderManager> | null>(null);
  const mineAudioRef = useRef<Taro.InnerAudioContext | null>(null);
  const word = words[index];

  useDidHide(() => {
    tokenRef.current += 1;
    stopSpeak();
    try { recorderRef.current?.stop(); } catch { /* 忽略 */ }
    void flushSync();
  });

  useEffect(() => () => {
    tokenRef.current += 1;
    stopSpeak();
  }, []);

  async function loadRound() {
    setPhase('loading');
    setError('');
    try {
      ensureUser();
      const idsMap = bankIds || (await loadBankIds());
      const ids = idsMap?.[bankId] || [];
      const learnedIds = new Set(user?.learnedWords || []);
      const fresh = ids.filter((id) => !learnedIds.has(id));
      const wrong = (user?.wrongWords || []).filter((id) => !ids.length || ids.includes(id));
      const pool = fresh.length ? fresh : wrong.length ? wrong : ids;
      if (!pool.length) {
        setWords([]);
        setPhase('error');
        setError('这个词库还没有单词。请确认后端已启动，并完成初始化。');
        return;
      }
      const picked = shuffle(pool).slice(0, ROUND_SIZE);
      const res = await api.getWords({ ids: picked });
      const order = new Map(picked.map((id, i) => [id, i]));
      const list = [...res.words].sort((a, b) => (order.get(a.id) || 0) - (order.get(b.id) || 0));
      setWords(list);
      setIndex(0);
      setKnownCount(0);
      setMissed([]);
      gradedRef.current = new Set();
      setPhase('intro');
    } catch (err) {
      setPhase('error');
      setError((err as Error)?.message || '单词加载失败，请确认后端已启动');
    }
  }

  useEffect(() => {
    void loadRound();
    // 进入页面时取一轮词
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bankId]);

  useEffect(() => {
    if (phase !== 'play' || !word) return;
    const token = ++tokenRef.current;
    void speakAsync(word.word).then(() => {
      if (token === tokenRef.current) setPhase('think');
    });
    return () => {
      tokenRef.current += 1;
      stopSpeak();
    };
  }, [phase, index, word]);

  useEffect(() => {
    if (phase !== 'think') return;
    const timer = setTimeout(() => setPhase('reveal'), THINK_MS);
    return () => clearTimeout(timer);
  }, [phase, index]);

  useEffect(() => {
    if (phase !== 'reveal' || !word) return;
    void speakAsync(word.word);
    return () => {
      tokenRef.current += 1;
      stopSpeak();
    };
  }, [phase, index, word]);

  const resetSpeak = () => {
    setMinePath('');
    setHeard('');
    setScore(null);
    setPassed(false);
    setRecording(false);
  };

  const goNext = () => {
    stopSpeak();
    resetSpeak();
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
      ensureUser();
      if (grade === 'known') {
        learnWord(word.id);
        setKnownCount((count) => count + 1);
      } else if (mode === 'listen') {
        setMissed((list) => list.some((item) => item.id === word.id) ? list : [...list, word]);
      } else {
        markWrong(word.id);
      }
    }
    goNext();
  };

  const acceptHeard = (text: string) => {
    if (!word) return;
    const value = scoreSpoken(text, word.word);
    setHeard(text);
    setScore(value);
    const ok = !!text && value >= PASS_SCORE;
    setPassed(ok);
    if (ok && !gradedRef.current.has(word.id)) {
      gradedRef.current.add(word.id);
      ensureUser();
      learnWord(word.id);
      setKnownCount((count) => count + 1);
    }
  };

  const playMine = (path: string) => {
    if (!mineAudioRef.current) mineAudioRef.current = Taro.createInnerAudioContext();
    const audio = mineAudioRef.current;
    try { audio.stop(); } catch { /* 忽略 */ }
    audio.src = path;
    audio.play();
  };

  const setupRecorder = () => {
    if (recorderRef.current) return recorderRef.current;
    const recorder = Taro.getRecorderManager();
    recorder.onStop((res) => {
      setRecording(false);
      const path = res.tempFilePath || '';
      setMinePath(path);
      if (path) playMine(path);
    });
    recorder.onError(() => {
      setRecording(false);
      setError('录音失败，请允许麦克风后重试');
    });
    recorderRef.current = recorder;
    return recorder;
  };

  const startRecord = async () => {
    setError('');
    if (autoScore) {
      setRecording(true);
      try {
        const text = await recognizeEnglish();
        acceptHeard(text);
      } catch (err) {
        setError((err as Error)?.message || '没有听清，请再读一次');
      } finally {
        setRecording(false);
      }
      return;
    }
    try {
      const setting = await Taro.getSetting();
      const auth = (setting.authSetting || {}) as Record<string, boolean>;
      if (!auth['scope.record']) await Taro.authorize({ scope: 'scope.record' });
    } catch {
      void Taro.showModal({
        title: '需要麦克风权限',
        content: '读单词要用到麦克风，请在设置里允许后重试',
        confirmText: '去设置',
        success: (res) => { if (res.confirm) void Taro.openSetting(); },
      });
      return;
    }
    const recorder = setupRecorder();
    setMinePath('');
    setRecording(true);
    recorder.start({ duration: 8000, sampleRate: 16000, numberOfChannels: 1, encodeBitRate: 48000, format: 'mp3' });
  };

  const restudyMissed = () => {
    if (!missed.length) return;
    gradedRef.current = new Set();
    setWords(missed);
    setMissed([]);
    setIndex(0);
    setKnownCount(0);
    resetSpeak();
    setPhase('play');
  };

  const begin = () => {
    if (!words.length) return;
    gradedRef.current = new Set();
    setMissed([]);
    setIndex(0);
    setKnownCount(0);
    resetSpeak();
    setPhase(mode === 'listen' ? 'play' : 'speak');
  };

  if (phase === 'loading') {
    return <View className='page'><Text className='muted'>正在准备这一轮单词…</Text></View>;
  }

  if (phase === 'error') {
    return (
      <View className='page'>
        <View className='card'>
          <Text className='title'>暂时没法开始</Text>
          <Text className='muted' style={{ display: 'block', marginTop: '12rpx' }}>{error}</Text>
          <View className='btn btn-primary' style={{ marginTop: '24rpx' }} onClick={() => void loadRound()}>重试</View>
        </View>
      </View>
    );
  }

  if (phase === 'intro') {
    return (
      <View className='page'>
        <View className='hero'>
          <Text className='hero__title'>语音背词</Text>
          <Text className='hero__desc'>{bank.name} · 一轮 {words.length} 个还没掌握的词</Text>
        </View>
        <View className='modes' style={{ marginTop: '24rpx' }}>
          <View className={`mode ${mode === 'listen' ? 'mode--on' : ''}`} onClick={() => setMode('listen')}>
            <Text className='mode__title'>听音想意思</Text>
            <Text className='mode__desc'>先听发音，想中文，再揭晓</Text>
          </View>
          <View className={`mode ${mode === 'speak' ? 'mode--on' : ''}`} onClick={() => setMode('speak')}>
            <Text className='mode__title'>看中文读单词</Text>
            <Text className='mode__desc'>{autoScore ? '读出来，系统帮你打分' : '读出来，听自己的录音再判断'}</Text>
          </View>
        </View>
        <View className='btn btn-primary' style={{ marginTop: '28rpx' }} onClick={begin}>开始本轮</View>
      </View>
    );
  }

  if (phase === 'done' && mode === 'listen') {
    return (
      <View className='page'>
        <View className='stage'>
          <Icon name="headphones" size={72} className="stage__emoji" />
          <Text className='stage__word' style={{ fontSize: '40rpx' }}>这一轮听完了</Text>
          <Text className='stage__sub'>听懂 {knownCount} / {words.length} 个</Text>
        </View>
        {missed.length > 0 ? (
          <View className='card'>
            <Text className='title'>这 {missed.length} 个还没听懂</Text>
            {missed.map((item) => (
              <View key={item.id} className='miss-item'>
                <Text className='miss-item__word'>{item.word}</Text>
                <Text className='miss-item__phonetic'>{item.phonetic}</Text>
                <Text className='miss-item__meaning'>{item.meaning}</Text>
              </View>
            ))}
          </View>
        ) : (
          <View className='card'><Text className='muted'>这一轮都听懂了</Text></View>
        )}
        <View className='stack'>
          {missed.length > 0 && <View className='btn btn-primary' onClick={restudyMissed}>重新背这些词</View>}
          {missed.length === 0 && <View className='btn btn-primary' onClick={() => setPhase('intro')}>再听一轮</View>}
          <View className='btn btn-plain' onClick={() => Taro.navigateBack()}>退出</View>
        </View>
      </View>
    );
  }

  if (phase === 'done') {
    return (
      <View className='page'>
        <View className='stage'>
          <Icon name="headphones" size={72} className="stage__emoji" />
          <Text className='stage__word' style={{ fontSize: '40rpx' }}>这一轮结束</Text>
          <Text className='stage__sub'>读对 {knownCount} / {words.length} 个，没读对的已放进错题本</Text>
          <View className='stack'>
            <View className='btn btn-primary' onClick={() => setPhase('intro')}>再来一轮</View>
            <View className='btn btn-plain' onClick={() => void loadRound()}>换一批词</View>
          </View>
        </View>
      </View>
    );
  }

  if (!word) return <View className='page' />;

  return (
    <View className='page'>
      <View className='row-between'>
        <Text className='muted'>{mode === 'listen' ? '听音想意思' : '看中文读单词'} · {index + 1} / {words.length}</Text>
        <Text className='muted' onClick={() => { stopSpeak(); setPhase('intro'); }}>结束</Text>
      </View>
      <View className='progress' style={{ marginTop: '14rpx' }}>
        <View className='progress__bar' style={{ width: `${((index + 1) / words.length) * 100}%` }} />
      </View>

      <View className='stage'>
        {mode === 'listen' && phase === 'play' && (
          <>
            <Icon name="volume" size={72} className="stage__emoji" />
            <Text className='stage__sub'>正在读这个单词，先别看拼写</Text>
          </>
        )}
        {mode === 'listen' && phase === 'think' && (
          <>
            <Icon name="brain" size={72} className="stage__emoji" />
            <Text className='stage__meaning'>这个词是什么意思？</Text>
            <View className='actions'>
              <View className='btn btn-plain' onClick={() => speak(word.word)}>再听一遍</View>
              <View className='btn btn-primary' onClick={() => setPhase('reveal')}>我想好了</View>
            </View>
          </>
        )}
        {mode === 'listen' && phase === 'reveal' && (
          <>
            <Text className='stage__word'>{word.word}</Text>
            <Text className='stage__sub'>{word.phonetic}</Text>
            <Text className='stage__meaning'>{word.meaning}</Text>
            {!!word.example && <Text className='stage__sub'>{word.example}</Text>}
            <View className='actions'>
              <View className='btn btn-primary' onClick={() => commit('known')}>听懂了</View>
              <View className='btn btn-amber' onClick={() => commit('miss')}>不太确定</View>
              <View className='btn btn-plain' onClick={() => commit('miss')}>没听懂</View>
            </View>
          </>
        )}

        {mode === 'speak' && phase === 'speak' && (
          <>
            <Text className='stage__sub'>看意思，把英文读出来</Text>
            <Text className='stage__meaning'>{word.meaning}</Text>
            {(passed || heard || minePath) && (
              <>
                {passed && <Text className='stage__word'>{word.word}</Text>}
                {!passed && (heard || minePath) && <Text className='stage__sub'>再听一遍自己的读音，判断一下</Text>}
                {!!heard && <Text className='stage__sub'>听到：「{heard}」{score !== null ? ` · ${score} 分` : ''}</Text>}
                {passed && <Text className='stage__sub'>读对了，已记入已学</Text>}
              </>
            )}
            {recording && <Text className='stage__sub'>正在听你读…</Text>}
            {!!error && <Text className='stage__sub'>{error}</Text>}
            <View className='stack'>
              {!passed && (
                <View className='btn btn-primary' onClick={() => (recording ? recorderRef.current?.stop() : void startRecord())}>
                  {recording ? '停止' : minePath ? '再读一次' : '开始读'}
                </View>
              )}
              {!!minePath && !autoScore && (
                <View className='btn btn-plain' onClick={() => playMine(minePath)}>听我的录音</View>
              )}
              {!passed && (!!minePath || score !== null) && (
                <View className='btn btn-ghost' onClick={() => { setPhase('reveal'); }}>看答案</View>
              )}
              {passed && <View className='btn btn-primary' onClick={goNext}>下一个</View>}
              {!autoScore && !!minePath && !passed && (
                <View className='actions'>
                  <View className='btn btn-primary' onClick={() => commit('known')}>我读对了</View>
                  <View className='btn btn-plain' onClick={() => commit('miss')}>还要再练</View>
                </View>
              )}
            </View>
          </>
        )}

        {mode === 'speak' && phase === 'reveal' && (
          <>
            <Text className='stage__word'>{word.word}</Text>
            <Text className='stage__sub'>{word.phonetic}</Text>
            <Text className='stage__meaning'>{word.meaning}</Text>
            <View className='stack'>
              <View className='btn btn-ghost' onClick={() => speak(word.word)}>听标准音</View>
              <View className='actions'>
                <View className='btn btn-primary' onClick={() => commit('known')}>我记住了</View>
                <View className='btn btn-plain' onClick={() => commit('miss')}>还要再练</View>
              </View>
            </View>
          </>
        )}
      </View>
    </View>
  );
}
