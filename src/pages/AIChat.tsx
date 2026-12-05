import { useMemo, useRef, useState } from 'react';
import { User, Page } from '../types';
import { satWords } from '../data';
import { roleplayReply, chatPractice, hasRealAI, isUnknownInput, guideUnknown } from '../ai';
import { Icon } from '../icons';

interface Props { user: User; onNavigate: (page: Page) => void; }

interface Msg { role: 'me' | 'ai'; text: string; }

const SCENES = [
  { id: '咖啡店', desc: '点一杯饮料，聊今天学了什么', icon: 'cup' },
  { id: '机场', desc: '登机前问路、说明计划', icon: 'globe' },
  { id: '考场讨论', desc: '和同学争论哪个选项更合适', icon: 'clipboard' },
];

export default function AIChat({ user, onNavigate }: Props) {
  const recent = useMemo(() => (user.learnedWords || []).slice(-20).map(id => satWords.find(w => w.id === id)?.word).filter(Boolean) as string[], [user.learnedWords]);
  const [scene, setScene] = useState<string | null>(null);
  const [usedWords, setUsedWords] = useState<string[]>([]);
  const [hits, setHits] = useState(0);
  const [messages, setMessages] = useState<Msg[]>([
    { role: 'ai', text: `嗨！我是你的英语陪练。${recent.length ? `我看到你最近学了 ${recent.slice(0, 5).join('、')}，咱们聊聊？` : '想聊点什么？'}` },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [guideStep, setGuideStep] = useState(0); // 当前词的引导级数，0 表示未在引导
  const [guideWord, setGuideWord] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  const required = useMemo(() => (recent.length >= 3 ? recent.slice(-3) : satWords.slice(0, 3).map(w => w.word)), [recent]);

  const startScene = (name: string) => {
    setScene(name);
    setUsedWords([]);
    setHits(0);
    setGuideStep(0);
    setGuideWord(null);
    setMessages([{ role: 'ai', text: `好，我们来「${name}」。今天试着用上 ${required.join('、')} 这三个词。你先说一句？` }]);
  };

  const send = async () => {
    const text = input.trim();
    if (!text || loading) return;
    setInput('');
    setMessages(m => [...m, { role: 'me', text }]);
    setLoading(true);
    const lower = text.toLowerCase();

    // 用户说"不知道"：不直接给答案，一步步引导
    if (isUnknownInput(text)) {
      const target = guideWord && required.includes(guideWord)
        ? guideWord
        : (required.find(w => !usedWords.includes(w)) || required[0]);
      const nextStep = guideWord === target ? guideStep + 1 : 1;
      const meaning = satWords.find(w => w.word.toLowerCase() === target.toLowerCase())?.meaning || '（查不到释义）';
      const guided = await guideUnknown(target, meaning, nextStep);
      setGuideWord(target);
      setGuideStep(nextStep);
      setMessages(m => [...m, { role: 'ai', text: guided.text }]);
      setLoading(false);
      setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 50);
      return;
    }

    const hitWords = required.filter(w => lower.includes(w.toLowerCase()));
    if (hitWords.length) {
      setUsedWords(prev => [...new Set([...prev, ...hitWords])]);
      setHits(prev => prev + 1);
      // 说出来了，结束这个词的引导
      if (guideWord && hitWords.some(w => w.toLowerCase() === guideWord.toLowerCase())) {
        setGuideStep(0);
        setGuideWord(null);
      }
    }
    const res = scene
      ? await roleplayReply(text, scene, required, usedWords)
      : await chatPractice(text, recent);
    setMessages(m => [...m, { role: 'ai', text: res.text }]);
    setLoading(false);
    setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 50);
  };

  return (
    <div className="space-y-4 animate-fade-in">
      <div className="bg-gradient-to-r from-fuchsia-600 to-pink-600 text-white rounded-2xl p-5 flex items-start justify-between">
        <div>
          <h2 className="font-bold text-lg"><Icon name="message" /> AI 对话陪练</h2>
          <p className="text-xs text-fuchsia-100 mt-1">把背过的词拿出来用一用，从认识变成会用</p>
        </div>
        <button onClick={() => onNavigate('home')} className="text-xs bg-white/20 px-3 py-1.5 rounded-lg">返回</button>
      </div>

      {!scene ? (
        <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm p-4 space-y-3">
          <p className="text-sm font-medium text-gray-700 dark:text-gray-200">选一个场景开始角色扮演</p>
          <p className="text-[11px] text-gray-400">AI 会扮演角色，并尽量用上你今天学会的词。</p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {SCENES.map(s => (
              <button key={s.id} onClick={() => startScene(s.id)} className="rounded-xl bg-fuchsia-50 dark:bg-fuchsia-900/20 p-4 text-left hover:border-fuchsia-300 border border-transparent">
                <p className="text-sm font-medium text-gray-700 dark:text-gray-200">{s.id}</p>
                <p className="text-[10px] text-gray-400 mt-1">{s.desc}</p>
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm p-3 flex items-center gap-3">
          <span className="text-[11px] px-2 py-1 rounded-full bg-fuchsia-100 dark:bg-fuchsia-900/30 text-fuchsia-700 dark:text-fuchsia-300">{scene}</span>
          <span className="text-[11px] text-gray-500 flex-1">目标词：{required.join('、')} · 已命中 {usedWords.length}/{required.length}</span>
          <button onClick={() => { setScene(null); setMessages([{ role: 'ai', text: '想换哪个场景？' }]); }} className="text-[11px] text-fuchsia-500">换场景</button>
        </div>
      )}

      <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-lg p-4 h-[50vh] overflow-y-auto space-y-3">
        {messages.map((m, i) => (
          <div key={i} className={`flex ${m.role === 'me' ? 'justify-end' : 'justify-start'}`}>
            <div className={`max-w-[80%] rounded-2xl px-4 py-2.5 text-sm whitespace-pre-line ${
              m.role === 'me' ? 'bg-fuchsia-500 text-white rounded-br-sm' : 'bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200 rounded-bl-sm'
            }`}>{m.text}</div>
          </div>
        ))}
        {loading && <div className="text-xs text-gray-400">正在想…</div>}
        <div ref={bottomRef} />
      </div>

      <div className="flex gap-2">
        <input value={input} onChange={e => setInput(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') send(); }} placeholder="说点什么…"
          className="flex-1 border border-gray-200 dark:border-gray-600 rounded-xl px-4 py-2.5 text-sm bg-white dark:bg-gray-800 text-gray-800 dark:text-gray-100" />
        <button onClick={send} disabled={loading} className="px-6 py-2.5 bg-fuchsia-500 text-white rounded-xl text-sm font-medium disabled:opacity-50">发送</button>
      </div>
      {scene && hits > 0 && <p className="text-center text-xs text-fuchsia-500">你已经把目标词说出口 {hits} 次啦，继续！</p>}
      {guideWord && guideStep > 0 && (
        <div className="text-center text-xs text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-900/20 rounded-xl py-2">
          正在引导你说出「{guideWord}」· 第 {guideStep}/4 级提示
          {guideStep < 4 && <span className="block text-[11px] text-amber-500 mt-0.5">还想不起来？再说一次"不知道"，我会给更明显的线索</span>}
        </div>
      )}
      <p className="text-center text-[11px] text-gray-400">说"不知道"我会一步步提示，不直接给答案 · {hasRealAI() ? '由 AI 驱动' : '本地陪练模式 · 在「我的」里配置 AI 接口可获得更自然的对话'} · AI 生成，可能有错</p>
    </div>
  );
}
