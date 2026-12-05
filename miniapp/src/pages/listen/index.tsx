import { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, Text, View } from '@tarojs/components';
import Taro, { useDidHide, useDidShow, useUnload } from '@tarojs/taro';
import * as api from '../../api';
import { speak, speakAsync, stopSpeak } from '../../speech';
import { learnWord, loadBankIds, markWrong, recordQuizResult, removeWrong, useStore } from '../../store';
import { buildChoices, fetchWordPool, shuffle } from '../../wordPool';
import type { Word } from '../../types';
import './index.css';
import Icon from '../../components/Icon';

/**
 * 听力复习（小程序版）
 *
 * web 端用的是 vosk WASM 离线识别 + 浏览器语音合成，两者在小程序里都不存在，
 * 因此这里重做为两条腿走：
 *  1. 听音闯关：有道真人发音 → 只听不看，选中文释义（计入刷题统计 + 金币）
 *  2. 磨耳朵 / 跟读：连播错题本单词 + 录音回放自评（Taro 录音器，无需第三方服务）
 * 若将来接入讯飞 / 腾讯云语音评测，只需把「自评」这一步换成服务端评分即可。
 */

const ROUND_SIZE = 10;
const OPTION_LABELS = ['A', 'B', 'C', 'D'];
const REPEAT_OPTIONS = [1, 2, 3, 5];
const HOLD_MS = 2600;
const RECORD_MAX_MS = 8000;
const MAX_WORDS = 100;

type Tab = 'game' | 'drill';
type DrillStatus = 'idle' | 'speaking' | 'holding';

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

interface Question {
  word: Word;
  options: { text: string; correct: boolean }[];
}

export default function ListenPage() {
  const { user, bankIds } = useStore();

  const [tab, setTab] = useState<Tab>('game');
  const [words, setWords] = useState<Word[]>([]);
  const [pool, setPool] = useState<Word[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  /* ── 听音闯关 ── */
  const [questions, setQuestions] = useState<Question[]>([]);
  const [idx, setIdx] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [correctCount, setCorrectCount] = useState(0);
  const [finished, setFinished] = useState(false);
  const [reward, setReward] = useState(0);

  /* ── 磨耳朵 / 跟读 ── */
  const [cur, setCur] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [status, setStatus] = useState<DrillStatus>('idle');
  const [repeat, setRepeat] = useState(2);
  const [showMeaning, setShowMeaning] = useState(true);
  const [loop, setLoop] = useState(false);
  const [recording, setRecording] = useState(false);
  const [myPath, setMyPath] = useState('');
  const [evaluated, setEvaluated] = useState<boolean | null>(null);
  const [recError, setRecError] = useState('');

  const stopRef = useRef(false);
  const curRef = useRef(0);
  const repeatRef = useRef(2);
  const loopRef = useRef(false);
  const wordsRef = useRef<Word[]>([]);
  const recorderRef = useRef<ReturnType<typeof Taro.getRecorderManager> | null>(null);
  const recordPathRef = useRef('');
  const myAudioRef = useRef<Taro.InnerAudioContext | null>(null);

  curRef.current = cur;
  repeatRef.current = repeat;
  loopRef.current = loop;
  wordsRef.current = words;

  /** 拉取错题本单词（不足 4 个时补一部分题库词，用于凑干扰项） */
  const loadWords = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const ids = (user?.wrongWords || []).slice(0, MAX_WORDS);
      let list: Word[] = [];
      if (ids.length) {
        const res = await api.getWords({ ids });
        const map = new Map(res.words.map((w) => [w.id, w]));
        list = ids.map((id) => map.get(id)).filter((w): w is Word => !!w);
      }
      const base = list;
      if (!bankIds) void loadBankIds();
      let extra: Word[] = [];
      if (base.length < 12) {
        extra = await fetchWordPool({
          bankIds: bankIds || null,
          learned: user?.learnedWords || [],
          bankId: 'core',
          learnedCount: 20,
          bankCount: 50,
        });
      }
      const seen = new Set(base.map((w) => w.id));
      setWords(base);
      setPool([...base, ...extra.filter((w) => !seen.has(w.id))]);
      if (base.length) setCur((c) => Math.min(c, base.length - 1));
    } catch (err) {
      setError((err as Error)?.message || '单词加载失败，请检查后端服务是否已启动');
    } finally {
      setLoading(false);
    }
  }, [user, bankIds]);

  useEffect(() => {
    void loadWords();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ── 播放控制 ── */

  const stopAll = useCallback(() => {
    stopRef.current = true;
    stopSpeak();
    try {
      myAudioRef.current?.stop();
    } catch {
      /* 忽略 */
    }
    setPlaying(false);
    setStatus('idle');
  }, []);

  const playMine = (path?: string) => {
    const src = path || recordPathRef.current;
    if (!src) return;
    if (!myAudioRef.current) {
      const ctx = Taro.createInnerAudioContext();
      ctx.obeyMuteSwitch = false;
      myAudioRef.current = ctx;
    }
    const ctx = myAudioRef.current;
    try {
      ctx.stop();
      ctx.src = src;
      ctx.play();
    } catch {
      /* 忽略 */
    }
  };

  /** 连播：当前词读 repeat 遍 → 停留 2.6 秒展示释义 → 下一个词 */
  const playChain = async () => {
    if (playing) return;
    const list = wordsRef.current;
    if (!list.length) return;
    stopRef.current = false;
    setPlaying(true);

    let i = curRef.current;
    while (!stopRef.current && i < list.length) {
      const word = list[i];
      if (!word) break;
      setCur(i);
      curRef.current = i;
      setStatus('speaking');
      for (let n = 0; n < repeatRef.current; n++) {
        if (stopRef.current) break;
        await speakAsync(word.word);
        if (stopRef.current) break;
        await sleep(350);
      }
      if (stopRef.current) break;
      setStatus('holding');
      await sleep(HOLD_MS);
      if (stopRef.current) break;
      i += 1;
      if (i >= list.length && loopRef.current) i = 0;
    }

    stopRef.current = false;
    setPlaying(false);
    setStatus('idle');
  };

  const jumpTo = (target: number) => {
    stopAll();
    const list = wordsRef.current;
    if (!list.length) return;
    setCur(Math.max(0, Math.min(target, list.length - 1)));
    setEvaluated(null);
    setMyPath('');
    recordPathRef.current = '';
  };

  const switchTab = (next: Tab) => {
    if (next === tab) return;
    stopAll();
    setTab(next);
  };

  /* ── 听音闯关流程 ── */

  const startGame = useCallback(() => {
    const src = pool;
    if (src.length < 4) return;
    const wrongIds = new Set(words.map((w) => w.id));
    const prefer = shuffle(src.filter((w) => wrongIds.has(w.id)));
    const rest = shuffle(src.filter((w) => !wrongIds.has(w.id)));
    const queue = [...prefer, ...rest].slice(0, ROUND_SIZE);
    const qs: Question[] = [];
    for (const word of queue) {
      const options = buildChoices(src, word, 'meaning');
      if (options.length >= 2) qs.push({ word, options });
    }
    if (!qs.length) return;
    stopAll();
    setQuestions(qs);
    setIdx(0);
    setPicked(null);
    setCorrectCount(0);
    setFinished(false);
    setReward(0);
  }, [pool, words, stopAll]);

  // 每题出现时自动朗读（只听不看）
  useEffect(() => {
    if (tab !== 'game' || finished) return;
    const q = questions[idx];
    if (!q || picked !== null) return;
    const timer = setTimeout(() => speak(q.word.word), 260);
    return () => clearTimeout(timer);
  }, [tab, idx, questions, picked, finished]);

  const choose = (optionIndex: number) => {
    const q = questions[idx];
    if (!q || picked !== null) return;
    setPicked(optionIndex);
    const option = q.options[optionIndex];
    if (option.correct) {
      setCorrectCount((n) => n + 1);
      learnWord(q.word.id);
      Taro.vibrateShort({ type: 'light' }).catch(() => undefined);
    } else {
      markWrong(q.word.id);
    }
  };

  const nextQuestion = () => {
    const q = questions[idx];
    if (q) speak(q.word.word);
    if (idx + 1 >= questions.length) {
      const total = questions.length;
      const rate = total ? correctCount / total : 0;
      const coins = rate >= 0.8 ? 10 : rate >= 0.5 ? 5 : 2;
      setReward(coins);
      setFinished(true);
      recordQuizResult({ correct: correctCount, total, coinsEarned: coins, mode: 'listen' });
      return;
    }
    setIdx(idx + 1);
    setPicked(null);
  };

  /* ── 录音跟读 ── */

  const setupRecorder = () => {
    if (recorderRef.current) return recorderRef.current;
    const rm = Taro.getRecorderManager();
    rm.onStop((res) => {
      setRecording(false);
      const path = res?.tempFilePath || '';
      recordPathRef.current = path;
      setMyPath(path);
      if (path) playMine(path); // 录完立刻回放，方便和标准音对比
    });
    rm.onError((err) => {
      setRecording(false);
      setRecError((err as { errMsg?: string })?.errMsg || '录音失败，请检查麦克风权限');
    });
    recorderRef.current = rm;
    return rm;
  };

  const startRecord = async () => {
    if (recording) return;
    stopAll();
    setRecError('');
    try {
      const setting = await Taro.getSetting();
      const auth = (setting.authSetting || {}) as Record<string, boolean>;
      if (!auth['scope.record']) await Taro.authorize({ scope: 'scope.record' });
    } catch {
      void Taro.showModal({
        title: '需要麦克风权限',
        content: '跟读录音要用到麦克风，请在设置里允许后重试',
        confirmText: '去设置',
        success: (res) => {
          if (res.confirm) void Taro.openSetting();
        },
      });
      return;
    }
    const rm = setupRecorder();
    setMyPath('');
    recordPathRef.current = '';
    setEvaluated(null);
    setRecording(true);
    rm.start({
      duration: RECORD_MAX_MS,
      sampleRate: 16000,
      numberOfChannels: 1,
      encodeBitRate: 48000,
      format: 'mp3',
    });
  };

  const stopRecord = () => {
    try {
      recorderRef.current?.stop();
    } catch {
      setRecording(false);
    }
  };

  const [masteredTip, setMasteredTip] = useState('');
  useEffect(() => {
    if (!masteredTip) return;
    const t = setTimeout(() => setMasteredTip(''), 2000);
    return () => clearTimeout(t);
  }, [masteredTip]);

  const markMastered = () => {
    const word = words[cur];
    if (!word) return;
    removeWrong(word.id);
    setMasteredTip(`${word.word} 已移出错题本`);
    setEvaluated(null);
    setMyPath('');
    recordPathRef.current = '';
    // 本地快照里也移除，避免继续连播已掌握的词
    const nextList = words.filter((w) => w.id !== word.id);
    setWords(nextList);
    setCur((c) => Math.max(0, Math.min(c, nextList.length - 1)));
  };

  /* ── 生命周期 ── */

  // 首次显示交给上面的 mount effect，避免进页面重复请求；返回页面时再刷新错题词
  const firstShowRef = useRef(true);
  useDidShow(() => {
    if (firstShowRef.current) {
      firstShowRef.current = false;
      return;
    }
    if (!playing && !recording) void loadWords();
  });

  useDidHide(() => stopAll());

  useUnload(() => {
    stopAll();
    try {
      recorderRef.current?.stop();
    } catch {
      /* 忽略 */
    }
  });

  if (loading && !pool.length) {
    return (
      <View className='page'>
        <View className='card empty'>
          <Icon name="headphones" size={72} className="empty__icon" />
          <Text className='empty__title'>正在准备听力材料…</Text>
        </View>
      </View>
    );
  }

  if (error) {
    return (
      <View className='page'>
        <View className='card empty'>
          <Icon name="tools" size={72} className="empty__icon" />
          <Text className='empty__title'>听力材料加载失败</Text>
          <Text className='empty__desc'>{error}</Text>
          <View className='btn btn-primary' style={{ marginTop: '28rpx' }} onClick={() => void loadWords()}>
            重新加载
          </View>
        </View>
      </View>
    );
  }

  const word = words[cur];

  return (
    <View className='page'>
      <View className='tabs'>
        <View className={`tab ${tab === 'game' ? 'tab--on' : ''}`} onClick={() => switchTab('game')}><Icon name="target" size={32} className="icon-inline" /><Text>听音闯关</Text></View>
        <View className={`tab ${tab === 'drill' ? 'tab--on' : ''}`} onClick={() => switchTab('drill')}><Icon name="headphones" size={32} className="icon-inline" /><Text>磨耳朵 / 跟读</Text></View>
      </View>

      {/* ══════ 听音闯关 ══════ */}
      {tab === 'game' && !questions.length && (
        <>
          <View className='listen-hero'>
            <Icon name="headphones" size={72} className="listen-hero__icon" />
            <Text className='listen-hero__title'>听音闯关</Text>
            <Text className='listen-hero__desc'>只放发音不给看单词，凭听力选出正确的中文意思</Text>
          </View>

          <View className='card mt'>
            <Text className='section-title'>玩法说明</Text>
            <View className="rule icon-row"><Icon name="volume" size={30} /><Text className='rule'>每题自动播放美音发音，可随时点「再听一遍」</Text></View>
            <View className="rule icon-row"><Icon name="pen" size={30} /><Text className='rule'>一轮 {ROUND_SIZE} 题，答对直接记为「已掌握」并移出错题本</Text></View>
            <View className="rule icon-row"><Icon name="x" size={30} /><Text className='rule'>答错会自动回到错题本，稍后继续磨耳朵</Text></View>
            <View className="rule icon-row"><Icon name="coins" size={30} /><Text className='rule'>正确率 ≥80% 奖 10 金币，≥50% 奖 5 金币</Text></View>
            <View className="rule icon-row"><Icon name="library" size={30} /><Text className='rule'>优先练错题本（当前 {words.length} 个），不足时自动补充题库词
            </Text></View>
          </View>

          {!!error && <View className="muted icon-row" style={{ display: 'block', marginTop: '16rpx' }}><Icon name="warning" size={30} /><Text className='muted' style={{ display: 'block', marginTop: '16rpx' }}>{error}</Text></View>}

          <View className='btn btn-primary' style={{ marginTop: '32rpx' }} onClick={startGame}>
            开始听音闯关
          </View>

          {!words.length && (
            <View className='btn btn-plain' style={{ marginTop: '20rpx' }} onClick={() => Taro.switchTab({ url: '/pages/wrong/index' })}>
              错题本是空的，去错题本看看
            </View>
          )}
        </>
      )}

      {tab === 'game' && finished && (
        <View className='card result card--result'>
          <Icon name={correctCount / Math.max(1, questions.length) >= 0.8 ? 'trophy' : 'dumbbell'} size={80} className='result__icon' />
          <Text className='result__title'>本轮听音完成</Text>
          <Text className='result__rate'>{Math.round((correctCount / Math.max(1, questions.length)) * 100)}%</Text>
          <Text className='muted'>答对 {correctCount} / {questions.length} 题 · 奖励 {reward} 金币</Text>
          <View className='btn btn-primary' style={{ marginTop: '32rpx' }} onClick={startGame}>
            再来一轮
          </View>
          <View className='btn btn-ghost' style={{ marginTop: '20rpx' }} onClick={() => switchTab('drill')}>
            去磨耳朵巩固
          </View>
        </View>
      )}

      {tab === 'game' && !finished && !!questions.length && (
        <>
          <View className='game-bar'>
            <Text className='muted'>第 {idx + 1} / {questions.length} 题</Text>
            <View className="tag icon-row"><Icon name="check" size={30} /><Text className='tag'>{correctCount}</Text></View>
          </View>
          <View className='progress' style={{ marginTop: '16rpx' }}>
            <View className='progress__bar' style={{ width: `${((idx + 1) / questions.length) * 100}%` }} />
          </View>

          <View className='listen-card'>
            <View className="listen-card__hint icon-row"><Icon name="volume" size={30} /><Text className='listen-card__hint'>点喇叭再听一遍，选出你听到的单词意思</Text></View>
            <View className='listen-card__speaker' onClick={() => speak(questions[idx].word.word)}>
              <Icon name="volume" size={30} className="listen-card__speaker-icon" />
              <Text className='listen-card__speaker-text'>再听一遍</Text>
            </View>
            {picked !== null && (
              <View className='listen-card__answer'>
                <Text className='listen-card__word'>{questions[idx].word.word}</Text>
                <Text className='listen-card__phonetic'>{questions[idx].word.phonetic}</Text>
                <Text className='listen-card__meaning'>{questions[idx].word.meaning}</Text>
              </View>
            )}
          </View>

          <View className='options'>
            {questions[idx].options.map((option, i) => {
              const isAnswer = option.correct;
              const isPicked = i === picked;
              let cls = 'option';
              if (picked !== null) {
                if (isAnswer) cls += ' option--right';
                else if (isPicked) cls += ' option--wrong';
                else cls += ' option--dim';
              }
              return (
                <View key={option.text} className={cls} onClick={() => choose(i)}>
                  <Text className='option__label'>{OPTION_LABELS[i]}</Text>
                  <Text className='option__text'>{option.text}</Text>
                  {picked !== null && isAnswer && <Icon name="check" size={30} className="option__mark" />}
                  {picked !== null && isPicked && !isAnswer && <Icon name="x" size={30} className="option__mark" />}
                </View>
              );
            })}
          </View>

          {picked !== null && (
            <View className={`feedback ${questions[idx].options[picked]?.correct ? 'feedback--right' : 'feedback--wrong'}`}>
              <Text className='feedback__title'>
                {questions[idx].options[picked]?.correct ? '听对了 已记为掌握' : '听错了，这个词回到错题本'}
              </Text>
            </View>
          )}

          {picked !== null && (
            <View className='btn btn-primary' style={{ marginTop: '26rpx' }} onClick={nextQuestion}>
              {idx + 1 >= questions.length ? '查看成绩' : '下一题'}
            </View>
          )}

          <Text className='muted' style={{ display: 'block', textAlign: 'center', marginTop: '20rpx' }}>
            发音来自有道词典真人音频，需要联网
          </Text>
        </>
      )}

      {/* ══════ 磨耳朵 / 跟读 ══════ */}
      {tab === 'drill' && !words.length && (
        <View className='card empty mt'>
          <Icon name="book" size={72} className="empty__icon" />
          <Text className='empty__title'>错题本还没有单词</Text>
          <Text className='empty__desc'>背单词或刷真题时点「不认识」，词就会进错题本，之后可以在这里磨耳朵</Text>
          <View className='btn btn-primary' style={{ marginTop: '28rpx' }} onClick={() => Taro.switchTab({ url: '/pages/learn/index' })}>
            去背单词
          </View>
        </View>
      )}

      {tab === 'drill' && !!word && (
        <>
          <View className='card card--center'>
            <View className='row-between'>
              <Text className='muted'>{cur + 1} / {words.length}</Text>
              <Text className='tag'>{playing ? (status === 'speaking' ? '朗读中' : '记忆停留') : '已暂停'}</Text>
            </View>
            <View className='progress' style={{ marginTop: '14rpx' }}>
              <View className='progress__bar' style={{ width: `${((cur + 1) / words.length) * 100}%` }} />
            </View>

            <Text className='drill-word' onClick={() => speak(word.word)}>{word.word}</Text>
            <Text className='drill-phonetic'>{word.phonetic}</Text>
            {showMeaning ? (
              <Text className='drill-meaning'>{word.meaning}</Text>
            ) : (
              <Text className='drill-meaning drill-meaning--hidden'>释义已隐藏，先听发音回想一下</Text>
            )}

            <View className='drill-controls'>
              <View className='ctrl ctrl--small' onClick={() => jumpTo(cur - 1)}>⏮</View>
              <View
                className={`ctrl ctrl--main ${playing ? 'ctrl--pause' : ''}`}
                onClick={() => (playing ? stopAll() : void playChain())}
              >
                {playing ? <Icon name="pause" size={44} tone="light" /> : <Icon name="play" size={44} tone="light" />}
              </View>
              <View className='ctrl ctrl--small' onClick={() => jumpTo(cur + 1)}>⏭</View>
            </View>

            <View className='drill-settings'>
              <View className='setting'>
                <View className="setting__label icon-row"><Icon name="repeat" size={30} /><Text className='setting__label'>每词</Text></View>
                {REPEAT_OPTIONS.map((n) => (
                  <Text
                    key={n}
                    className={`setting__chip ${repeat === n ? 'setting__chip--on' : ''}`}
                    onClick={() => setRepeat(n)}
                  >
                    {n}
                  </Text>
                ))}
                <Text className='setting__label'>遍</Text>
              </View>
              <Text className={`setting-pill ${showMeaning ? 'setting-pill--on' : ''}`} onClick={() => setShowMeaning((v) => !v)}>
                {showMeaning ? '显示释义' : '隐藏释义'}
              </Text>
              <View className={`setting-pill ${loop ? 'setting-pill--on' : ''} icon-row`} onClick={() => setLoop((v) => !v)}><Icon name="repeat" size={28} /><Text>循环播放</Text></View>
              <View className='setting-pill icon-row' onClick={() => speak(word.word)}><Icon name="volume" size={28} /><Text>重听</Text></View>
            </View>
          </View>

          {/* 跟读录音 */}
          <View className='card'>
            <Text className='section-title'>跟读录音对比</Text>
            <Text className='muted' style={{ display: 'block' }}>
              先听标准音 → 点麦克风读一遍 → 自动回放你自己的录音 → 对比后自评，达标就能把它移出错题本
            </Text>

            <View className='rec-row'>
              <View
                className={`rec-btn ${recording ? 'rec-btn--on' : ''}`}
                onClick={() => (recording ? stopRecord() : void startRecord())}
              >
                {recording ? '停止' : '开始录音'}
              </View>
              <View className='rec-mini icon-row' onClick={() => playMine()}><Icon name="play" size={28} /><Text>听我的</Text></View>
              <View className='rec-mini icon-row' onClick={() => speak(word.word)}><Icon name="volume" size={28} /><Text>听标准</Text></View>
            </View>

            {recording && <View className="rec-tip icon-row"><Icon name="circle" size={30} /><Text className='rec-tip'>正在录音…最长 8 秒，读完点「停止」</Text></View>}
            {!recording && !!myPath && !recError && (
              <View className="rec-tip icon-row"><Icon name="headphones" size={30} /><Text className='rec-tip'>已录到你的读法，点「听我的」再对比一次吧</Text></View>
            )}
            {!!recError && <View className="rec-tip rec-tip--err icon-row"><Icon name="warning" size={30} /><Text className='rec-tip rec-tip--err'>{recError}</Text></View>}

            {!!myPath && (
              <View className='eval-row'>
                <View
                  className={`btn ${evaluated === false ? 'btn-amber' : 'btn-plain'} flex-1`}
                  onClick={() => {
                    setEvaluated(false);
                    setMyPath('');
                    recordPathRef.current = '';
                  }}
                >
                  再练一遍
                </View>
                <View
                  className='btn btn-primary flex-1'
                  style={{ marginLeft: '20rpx' }}
                  onClick={() => {
                    setEvaluated(true);
                    markMastered();
                  }}
                >
                  <Icon name="check" size={30} tone="light" className="icon-inline" />达标，移出错题本
                </View>
              </View>
            )}

            {evaluated === false && <Text className='rec-tip'>没关系，多听两遍再来</Text>}
            {!!masteredTip && <View className="rec-tip rec-tip--ok icon-row"><Icon name="check" size={30} /><Text className='rec-tip rec-tip--ok'>{masteredTip}</Text></View>}

            {!myPath && !recording && (
              <View className="muted icon-row" style={{ display: 'block', marginTop: '18rpx' }}><Icon name="lightbulb" size={30} /><Text className='muted' style={{ display: 'block', marginTop: '18rpx' }}>小程序无法做自动发音评分（需要第三方语音评测服务）；当前用「录音回放 + 自评」的方式，
                对提高发音熟练度同样有效。
              </Text></View>
            )}
          </View>

          {/* 复习词列表 */}
          <View className='card'>
            <View className="section-title icon-row"><Icon name="clipboard" size={30} /><Text className='section-title'>全部复习词（{words.length}）</Text></View>
            <ScrollView scrollY style={{ maxHeight: '520rpx' }}>
              {words.map((w, i) => (
                <View key={w.id} className={`drill-item ${i === cur ? 'drill-item--on' : ''}`} onClick={() => jumpTo(i)}>
                  <Text className='drill-item__idx'>{i + 1}</Text>
                  <Text className='drill-item__word'>{w.word}</Text>
                  <Text className='drill-item__meaning'>{w.meaning}</Text>
                </View>
              ))}
            </ScrollView>
          </View>

          <Text className='muted' style={{ display: 'block', textAlign: 'center', marginTop: '24rpx' }}>
            发音来自有道词典真人音频（需联网）；录音只存在你本机，不会上传
          </Text>
        </>
      )}
    </View>
  );
}
