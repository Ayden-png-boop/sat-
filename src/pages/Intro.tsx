import { useEffect, useMemo, useRef, useState } from 'react';
import { BRAND } from '../brand';
import { assetUrl } from '../assetUrl';
import { Icon } from '../icons';


const INTRO_KEY = 'sat_intro_seen_v1';

// 开场文案：先用功能点回答"这网站能干嘛"，再交代作者与动机，控制在 3 段内，避免新用户等太久才进门
const SEGMENTS = [
  '背单词、刷真题、听发音、玩小游戏——都在这一个网站里，打开就能学一会儿。',
  '你好，我是 AYDEN，今年 12 岁。写作业时背 SAT 单词，我烦透了在几个软件之间跳来跳去，就自己做了这个小工具。',
  '金币和宠物是每天回来的理由，错题会在快忘的时候再回来找你。现在，开始探索吧 →',
];

const TOTAL_CHARS = SEGMENTS.reduce((sum, s) => sum + s.length, 0);

interface Props {
  onDone?: () => void;
}

export default function Intro({ onDone }: Props) {
  const [visible, setVisible] = useState(() => {
    try {
      return localStorage.getItem(INTRO_KEY) !== '1';
    } catch {
      return true;
    }
  });
  const [segIndex, setSegIndex] = useState(0);
  const [charIndex, setCharIndex] = useState(0);
  const [leaving, setLeaving] = useState(false);
  const [portraitOk, setPortraitOk] = useState(true);
  const scrollRef = useRef<HTMLDivElement>(null);

  const typedCount = useMemo(
    () => SEGMENTS.slice(0, segIndex).reduce((n, s) => n + s.length, 0) + charIndex,
    [segIndex, charIndex],
  );
  const finished = segIndex >= SEGMENTS.length;

  useEffect(() => {
    if (leaving || finished) return;
    if (segIndex >= SEGMENTS.length) return;

    const segment = SEGMENTS[segIndex];
    if (charIndex < segment.length) {
      const ch = segment[charIndex];
      const delay = /[，。：；、！？]/.test(ch)
        ? 150
        : /[A-Za-z0-9]/.test(ch)
          ? 28
          : 18;
      const timer = window.setTimeout(() => setCharIndex((i) => i + 1), delay);
      return () => window.clearTimeout(timer);
    }

    const timer = window.setTimeout(() => {
      setSegIndex((i) => i + 1);
      setCharIndex(0);
    }, 320);
    return () => window.clearTimeout(timer);
  }, [segIndex, charIndex, finished, leaving]);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [segIndex, charIndex]);

  const close = () => {
    if (leaving) return;
    try {
      localStorage.setItem(INTRO_KEY, '1');
    } catch {
      /* storage unavailable - still allow closing for this session */
    }
    setLeaving(true);
    window.setTimeout(() => {
      setVisible(false);
      onDone?.();
    }, 620);
  };

  const skip = () => {
    setSegIndex(SEGMENTS.length);
    setCharIndex(0);
    window.setTimeout(close, 260);
  };

  if (!visible) return null;

  const shownSegments = finished ? SEGMENTS.slice(0, -1) : SEGMENTS.slice(0, segIndex);
  const currentSegment = segIndex < SEGMENTS.length ? SEGMENTS[segIndex].slice(0, charIndex) : '';
  const progress = Math.min(100, Math.round((typedCount / TOTAL_CHARS) * 100));

  return (
    <div
      className={`fixed inset-0 z-[9999] flex flex-col overflow-hidden transition-all duration-500 ease-out ${
        leaving ? 'opacity-0 scale-[1.03]' : 'opacity-100 scale-100'
      }`}
      style={{
        background: 'linear-gradient(135deg, #f0f7ff 0%, #eef2ff 42%, #fdf4ff 100%)',
      }}
      role="dialog"
      aria-label="开场介绍"
    >
      {/* Decorative background */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -top-32 -left-24 h-96 w-96 rounded-full bg-blue-200/40 blur-3xl" />
        <div className="absolute top-1/3 -right-32 h-[28rem] w-[28rem] rounded-full bg-fuchsia-200/35 blur-3xl" />
        <div className="absolute bottom-[-10rem] left-1/4 h-80 w-80 rounded-full bg-cyan-200/40 blur-3xl" />
        {([
          ['12%', '18%', 6, '0s'],
          ['82%', '14%', 5, '1.2s'],
          ['68%', '72%', 4, '2.4s'],
          ['22%', '82%', 5, '0.6s'],
          ['48%', '9%', 3, '1.8s'],
          ['92%', '58%', 4, '3.1s'],
        ] as Array<[string, string, number, string]>).map(([left, top, size, delay], i) => (
          <span
            key={i}
            className="absolute rounded-full bg-white/80 shadow-[0_0_18px_rgba(99,102,241,0.25)] animate-float-soft"
            style={{ left, top, width: size, height: size, animationDelay: delay }}
          />
        ))}
      </div>

      {/* Top bar */}
      <div className="relative z-10 mx-auto flex w-full shrink-0 max-w-6xl items-center justify-between px-5 pt-5 sm:px-8 sm:pt-7">
        <div className="flex items-center gap-3">
          <img src={BRAND.logo} alt="" className="h-10 w-10 rounded-xl shadow-md sm:h-11 sm:w-11" />
          <div className="leading-tight">
            <p className="text-sm font-bold tracking-wide text-indigo-700 sm:text-base">{BRAND.name}</p>
            <p className="text-[11px] text-indigo-400">{BRAND.tagline}</p>
          </div>
        </div>
        <button
          onClick={skip}
          className="rounded-full bg-indigo-600 px-5 py-2.5 text-sm font-bold text-white shadow-lg shadow-indigo-300/60 transition hover:bg-indigo-700 active:scale-95 sm:px-6 sm:text-base"
          aria-label="跳过介绍，直接进入网站"
        >
          跳过介绍 →
        </button>
      </div>

      {/* Main stage */}
      <div className="relative z-10 mx-auto flex min-h-0 w-full flex-1 max-w-6xl flex-col items-center gap-4 px-5 pb-6 pt-4 sm:px-8 lg:flex-row lg:items-stretch lg:gap-10 lg:pb-10 lg:pt-2">
        {/* Portrait */}
        <div className="relative flex w-full shrink-0 justify-center lg:w-[42%]">
          <div className="portrait-halo absolute bottom-[12%] left-1/2 h-44 w-44 -translate-x-1/2 rounded-full bg-indigo-300/30 blur-2xl sm:h-56 sm:w-56" />
          <div className="relative h-[clamp(13rem,32vh,22rem)] w-[clamp(13rem,32vh,22rem)] sm:h-[clamp(16rem,38vh,26rem)] sm:w-[clamp(16rem,38vh,26rem)] lg:h-[min(64vh,34rem)] lg:w-[min(64vh,34rem)]">
            <div className="absolute inset-3 rounded-[2.5rem] border border-white/80 bg-white/40 shadow-[0_24px_60px_rgba(79,70,229,0.18)] backdrop-blur-sm sm:inset-4" />
            <div className="absolute inset-5 overflow-hidden rounded-[2.2rem] bg-gradient-to-b from-sky-100 via-indigo-50 to-fuchsia-100 sm:inset-7">
              {portraitOk ? (
                <img
                  src={assetUrl('ayden-portrait-v2.jpg')}
                  alt="AYDEN"
                  className="animate-portrait-float h-full w-full object-cover object-top"
                  onError={() => setPortraitOk(false)}
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center">
                  <span className="text-7xl font-black text-indigo-300">A</span>
                </div>
              )}
            </div>
            <div className="absolute -bottom-2 left-1/2 -translate-x-1/2 rounded-full border border-white bg-white/90 px-4 py-1.5 text-xs font-semibold text-indigo-600 shadow-md backdrop-blur sm:bottom-0 sm:text-sm">
              AYDEN · 12 岁
            </div>
          </div>
        </div>

        {/* Typewriter panel */}
        <div className="flex min-h-0 w-full flex-1 flex-col lg:max-w-[58%]">
          <div className="mb-3 flex items-center gap-2 px-1">
            <span className="relative flex h-2.5 w-2.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
              <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-500" />
            </span>
            <span className="text-xs font-medium tracking-widest text-indigo-400">
              {finished ? '介绍完毕' : '正在输入…'}
            </span>
          </div>

          <div
            ref={scrollRef}
            onClick={() => !finished && skip()}
            className={`min-h-0 flex-1 overflow-y-auto rounded-[1.75rem] border border-white bg-white/75 px-5 py-5 shadow-[0_20px_50px_rgba(79,70,229,0.10)] backdrop-blur-md sm:px-7 sm:py-7 ${
              finished ? 'cursor-default' : 'cursor-pointer'
            }`}
            style={{ scrollbarWidth: 'none' }}
          >
            <div className="space-y-4 text-[15px] leading-[1.95] text-slate-700 sm:space-y-5 sm:text-base sm:leading-[2]">
              {shownSegments.map((text, i) => (
                <p key={i} className="font-medium tracking-wide">
                  <span className="mr-2 inline-block h-1.5 w-1.5 translate-y-[-2px] rounded-full bg-indigo-400" />
                  {text}
                </p>
              ))}
              {!finished && (
                <p className="font-medium tracking-wide">
                  <span className="mr-2 inline-block h-1.5 w-1.5 translate-y-[-2px] rounded-full bg-indigo-400" />
                  {currentSegment}
                  <span className="ml-0.5 inline-block h-[1.05em] w-[2px] translate-y-[3px] animate-caret bg-indigo-500 align-baseline" />
                </p>
              )}
              {finished && (
                <p className="rounded-2xl bg-gradient-to-r from-indigo-50 to-fuchsia-50 px-4 py-3 text-indigo-700">
                  <Icon name="rocket" className="mr-2" />
                  {SEGMENTS[SEGMENTS.length - 1]}
                </p>
              )}
            </div>
          </div>

          {/* Progress + action */}
          <div className="mt-4 px-1">
            <div className="mb-3 flex items-center justify-between text-[11px] text-indigo-400">
              <span>{finished ? '准备好了吗？' : '点击文字可以快进'}</span>
              <span>{progress}%</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-indigo-100">
              <div
                className="h-full rounded-full bg-gradient-to-r from-blue-500 via-indigo-500 to-fuchsia-500 transition-[width] duration-200"
                style={{ width: `${progress}%` }}
              />
            </div>
            {finished && (
              <button
                onClick={close}
                className="animate-pop-in mt-5 w-full rounded-2xl bg-gradient-to-r from-indigo-500 via-blue-500 to-fuchsia-500 py-3.5 text-sm font-bold text-white shadow-lg shadow-indigo-300/50 transition hover:brightness-110 active:scale-[0.99] sm:text-base"
              >
                开始探索 AYDEN AI PlayWorld →
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
