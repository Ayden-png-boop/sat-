/** 「关于」页作业本风格的自我介绍：真人配音 + 逐字同步字幕 + 设计理念便签 */
import { useEffect, useRef, useState } from 'react';
import { SELF_INTRO_LEAD, SELF_INTRO_IDEA, SELF_INTRO_WHY } from '../brand';
import { assetUrl } from '../assetUrl';

const AUDIO_SRC = assetUrl('voice/about-intro.mp3');
const AVATAR = assetUrl('ayden-portrait-v2.jpg');

// 与录音逐字对齐（时间来自离线语音识别，单位秒）
const TRACKS = [
  { start: 0, end: 6.64, text: SELF_INTRO_LEAD },
  { start: 6.64, end: 22.34, text: SELF_INTRO_WHY.paragraphs[0] },
  { start: 22.34, end: 39.22, text: SELF_INTRO_WHY.paragraphs[1] },
  { start: 39.22, end: 56.86, text: SELF_INTRO_WHY.paragraphs[2] },
];
const NOTES_AT = 56.5;
const TOTAL = 57.0;
const NOTE_STAGGER = 420;

export default function AboutChatIntro() {
  const [time, setTime] = useState(0);
  const [noteCount, setNoteCount] = useState(0);
  const [finished, setFinished] = useState(false);
  const [hint, setHint] = useState(false);

  const audioRef = useRef<HTMLAudioElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const rafRef = useRef<number | null>(null);
  const timersRef = useRef<number[]>([]);
  const notesFiredRef = useRef(false);
  const hintRef = useRef(hint);
  const playRef = useRef<() => void>(() => {});
  hintRef.current = hint;

  const clearTimers = () => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  };

  const tick = () => {
    const audio = audioRef.current;
    if (!audio) return;
    const t = audio.currentTime;
    setTime(Math.min(t, TOTAL));

    if (t >= NOTES_AT && !notesFiredRef.current) {
      notesFiredRef.current = true;
      SELF_INTRO_IDEA.points.forEach((_, i) => {
        timersRef.current.push(
          window.setTimeout(() => setNoteCount(i + 1), i * NOTE_STAGGER),
        );
      });
      timersRef.current.push(
        window.setTimeout(() => setFinished(true), SELF_INTRO_IDEA.points.length * NOTE_STAGGER + 300),
      );
    }

    if (panelRef.current) panelRef.current.scrollTop = panelRef.current.scrollHeight;
    if (!audio.ended && !audio.paused) {
      rafRef.current = window.requestAnimationFrame(tick);
    } else {
      rafRef.current = null;
    }
  };

  const startLoop = () => {
    if (rafRef.current === null) rafRef.current = window.requestAnimationFrame(tick);
  };

  const play = () => {
    const audio = audioRef.current;
    if (!audio) return;
    clearTimers();
    notesFiredRef.current = false;
    setNoteCount(0);
    setFinished(false);
    setHint(false);
    setTime(0);
    try {
      audio.currentTime = 0;
    } catch {
      /* metadata may not be ready yet */
    }
    const promise = audio.play();
    if (promise && typeof promise.then === 'function') {
      promise
        .then(() => {
          setHint(false);
          startLoop();
        })
        .catch(() => setHint(true));
    } else {
      startLoop();
    }
  };
  playRef.current = play;

  useEffect(() => {
    const audio = audioRef.current;
    const autoTimer = window.setTimeout(() => playRef.current(), 500);

    const onDocClick = (e: MouseEvent) => {
      if (!hintRef.current) return;
      const target = e.target as HTMLElement;
      if (target.closest('[data-about-unlock]') || target.closest('[data-about-replay]')) return;
      playRef.current();
    };
    document.addEventListener('click', onDocClick, true);

    const onEnded = () => {
      if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
      setTime(TOTAL);
    };
    audio?.addEventListener('ended', onEnded);

    return () => {
      window.clearTimeout(autoTimer);
      document.removeEventListener('click', onDocClick, true);
      audio?.removeEventListener('ended', onEnded);
      audio?.pause();
      clearTimers();
      if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    };
  }, []);

  const shownTracks = TRACKS.map((track, i) => {
    const ratio = Math.max(0, Math.min(1, (time - track.start) / (track.end - track.start)));
    return {
      ...track,
      visible: time >= track.start,
      text: track.text.slice(0, Math.max(1, Math.ceil(ratio * track.text.length))),
      typing: ratio < 1 && !finished,
    };
  });

  return (
    <section className="about-section about-chat-section">
      <h2 className="about-sec-title"><span className="mark">✎</span> 自我介绍</h2>
      <div className="about-chat-wrap">
        <div className="about-portrait-card">
          <div className="about-portrait-photo">
            <img src={AVATAR} alt="AYDEN" />
          </div>
          <div className="about-name-plate">AYDEN · 12 岁</div>
        </div>
        <div>
          <div className="about-chat-panel" ref={panelRef}>
            {shownTracks.map(
              (track, i) =>
                track.visible && (
                  <div className="about-msg" key={i}>
                    <div className="about-msg-avatar"><img src={AVATAR} alt="" /></div>
                    <div className="about-bubble">
                      {track.text}
                      {track.typing && <span className="about-caret" />}
                    </div>
                  </div>
                ),
            )}
            {SELF_INTRO_IDEA.points.slice(0, noteCount).map((point) => (
              <div className="about-note" key={point.title}>
                <b>{point.title}</b>
                <span>{point.desc}</span>
              </div>
            ))}
          </div>
          <div className="about-chat-bar">
            <span className="about-status">
              {finished ? '说完啦' : hint ? '轻触开启声音' : time > 0 ? '正在说…' : '准备中…'}
            </span>
            <div className="about-bar">
              <i style={{ width: `${Math.min(100, Math.round((time / TOTAL) * 100))}%` }} />
            </div>
            {hint ? (
              <button type="button" className="about-sound-tip" data-about-unlock onClick={play}>
                轻触开启声音
              </button>
            ) : finished ? (
              <button type="button" className="about-btn primary" data-about-replay onClick={play}>
                再听一遍
              </button>
            ) : null}
          </div>
        </div>
      </div>
      <audio ref={audioRef} src={AUDIO_SRC} preload="auto" />
    </section>
  );
}
