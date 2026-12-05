import { useState } from 'react';
import { User, Page, CustomWord } from '../types';
import { satWords } from '../data';
import { getToday } from '../utils';
import { Icon } from '../icons';


interface Props { user: User; updateUser: (u: User) => void; onNavigate: (page: Page) => void; }

export default function CustomBank({ user, updateUser, onNavigate }: Props) {
  const [word, setWord] = useState('');
  const [meaning, setMeaning] = useState('');
  const [note, setNote] = useState('');
  const [message, setMessage] = useState('');

  const customs = user.customWords || [];

  const add = () => {
    if (!word.trim() || !meaning.trim()) { setMessage('请填写单词和意思'); return; }
    const item: CustomWord = {
      id: Date.now(),
      word: word.trim(),
      meaning: meaning.trim(),
      example: note.trim() || undefined,
      addedAt: getToday(),
      source: '手动添加',
    };
    updateUser({ ...user, customWords: [...customs, item] });
    setWord(''); setMeaning(''); setNote('');
    setMessage(`已加入「${item.word}」`);
  };

  const collectWrong = () => {
    const missed = user.wrongWords
      .map(id => satWords.find(w => w.id === id))
      .filter(Boolean)
      .filter(w => !customs.some(c => c.word.toLowerCase() === w!.word.toLowerCase()))
      .map((w) => ({
        id: Date.now() + Math.random(),
        word: w!.word, phonetic: w!.phonetic, meaning: w!.meaning,
        example: w!.example, exampleMeaning: w!.exampleMeaning,
        addedAt: getToday(), source: '错题收录',
      })) as CustomWord[];
    if (missed.length === 0) { setMessage('没有新的错题可收录'); return; }
    updateUser({ ...user, customWords: [...customs, ...missed] });
    setMessage(`已把 ${missed.length} 个错词收进词本`);
  };

  const remove = (id: number) => updateUser({ ...user, customWords: customs.filter(c => c.id !== id) });

  return (
    <div className="space-y-4 animate-fade-in">
      <div className="bg-gradient-to-r from-cyan-600 to-blue-600 text-white rounded-2xl p-5 flex items-start justify-between">
        <div>
          <h2 className="font-bold text-lg"><Icon name="notebook" /> 我的词本</h2>
          <p className="text-xs text-cyan-100 mt-1">把错题和外部遇到的词，收成自己的一本</p>
        </div>
        <button onClick={() => onNavigate('home')} className="text-xs bg-white/20 px-3 py-1.5 rounded-lg">返回</button>
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-2xl shadow p-5 space-y-3">
        <p className="text-sm font-medium text-gray-700 dark:text-gray-200">添加一个词</p>
        <input value={word} onChange={e => setWord(e.target.value)} placeholder="单词，例如 resilient"
          className="w-full border border-gray-200 dark:border-gray-600 rounded-xl px-4 py-2.5 text-sm bg-white dark:bg-gray-700 text-gray-800 dark:text-gray-100" />
        <input value={meaning} onChange={e => setMeaning(e.target.value)} placeholder="意思，例如 有韧性的"
          className="w-full border border-gray-200 dark:border-gray-600 rounded-xl px-4 py-2.5 text-sm bg-white dark:bg-gray-700 text-gray-800 dark:text-gray-100" />
        <input value={note} onChange={e => setNote(e.target.value)} placeholder="例句或笔记（可选）"
          className="w-full border border-gray-200 dark:border-gray-600 rounded-xl px-4 py-2.5 text-sm bg-white dark:bg-gray-700 text-gray-800 dark:text-gray-100" />
        <div className="flex gap-2">
          <button onClick={add} className="flex-1 py-2.5 bg-cyan-500 text-white rounded-xl text-sm font-medium">加入词本</button>
          <button onClick={collectWrong} className="flex-1 py-2.5 bg-white dark:bg-gray-700 border border-cyan-300 dark:border-cyan-700 text-cyan-600 dark:text-cyan-300 rounded-xl text-sm font-medium">一键收录错题</button>
        </div>
        {message && <p className="text-xs text-gray-500 text-center">{message}</p>}
      </div>

      <div className="space-y-2">
        {customs.length === 0 ? (
          <div className="bg-white dark:bg-gray-800 rounded-2xl p-10 text-center text-gray-400 text-sm">词本还是空的</div>
        ) : customs.map(c => (
          <div key={c.id} className="bg-white dark:bg-gray-800 rounded-xl p-4 flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <p className="font-bold text-gray-800 dark:text-gray-100">{c.word}</p>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-gray-100 dark:bg-gray-700 text-gray-500">{c.source}</span>
              </div>
              {c.phonetic && <p className="text-xs text-gray-400 mt-0.5">{c.phonetic}</p>}
              <p className="text-sm text-gray-600 dark:text-gray-300 mt-1">{c.meaning}</p>
              {c.example && <p className="text-xs text-gray-400 mt-1 italic">{c.example}</p>}
            </div>
            <button onClick={() => remove(c.id)} className="text-xs text-red-400 shrink-0">删除</button>
          </div>
        ))}
      </div>

      <p className="text-center text-[11px] text-gray-400">词本保存在账号里，换设备也能看到。</p>
    </div>
  );
}
