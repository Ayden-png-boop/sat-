import { useState } from 'react';
import { User, Page } from '../types';
import { satWords } from '../data';
import { getToday } from '../utils';
import { Icon } from '../icons';


interface Props { user: User; updateUser: (u: User) => void; onNavigate: (page: Page) => void; }

/** 拍照/粘贴取词：从一段英文里找出生词，一键加入词本。
 *  拍照走系统分享/粘贴，OCR 识别可由系统或 AI 接口完成；这里负责取词与入库。 */
export default function OCRImport({ user, updateUser, onNavigate }: Props) {
  const [text, setText] = useState('');
  const [found, setFound] = useState<{ word: string; meaning: string; known: boolean }[]>([]);
  const [added, setAdded] = useState(0);

  const extract = () => {
    const tokens = text.toLowerCase().match(/[a-z]{3,}/g) || [];
    const unique = [...new Set(tokens)];
    const results = unique
      .map(t => satWords.find(w => w.word.toLowerCase() === t))
      .filter(Boolean)
      .map(w => ({ word: w!.word, meaning: w!.meaning, known: user.learnedWords.includes(w!.id) }))
      .sort((a, b) => Number(a.known) - Number(b.known));
    setFound(results);
    setAdded(0);
  };

  const addAll = () => {
    const existing = new Set((user.customWords || []).map(c => c.word.toLowerCase()));
    const items = found.filter(f => !f.known && !existing.has(f.word.toLowerCase())).map((f, i) => ({
      id: Date.now() + i,
      word: f.word,
      meaning: f.meaning,
      addedAt: getToday(),
      source: '取词导入',
    }));
    updateUser({ ...user, customWords: [...(user.customWords || []), ...items] });
    setAdded(items.length);
  };

  return (
    <div className="space-y-4 animate-fade-in">
      <div className="bg-gradient-to-r from-teal-600 to-cyan-600 text-white rounded-2xl p-5 flex items-start justify-between">
        <div>
          <h2 className="font-bold text-lg"><Icon name="camera" /> 拍照取词</h2>
          <p className="text-xs text-teal-100 mt-1">把真题书上的句子贴进来，自动挑出该背的词</p>
        </div>
        <button onClick={() => onNavigate('home')} className="text-xs bg-white/20 px-3 py-1.5 rounded-lg">返回</button>
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-2xl shadow p-5 space-y-3">
        <textarea value={text} onChange={e => setText(e.target.value)} rows={5} placeholder="粘贴英文段落，或从相册/截图里复制文字到这里…"
          className="w-full border border-gray-200 dark:border-gray-600 rounded-xl px-4 py-3 text-sm bg-white dark:bg-gray-700 text-gray-800 dark:text-gray-100" />
        <div className="flex gap-2">
          <button onClick={extract} disabled={!text.trim()} className="flex-1 py-2.5 bg-teal-500 text-white rounded-xl text-sm font-medium disabled:opacity-50">识别生词</button>
          <button onClick={() => setText('')} className="px-5 py-2.5 bg-white dark:bg-gray-700 border border-gray-200 dark:border-gray-600 rounded-xl text-sm text-gray-600 dark:text-gray-300">清空</button>
        </div>
        <p className="text-[11px] text-gray-400">已掌握的词会自动排到后面并跳过，避免重复背。</p>
      </div>

      {found.length > 0 && (
        <div className="bg-white dark:bg-gray-800 rounded-2xl shadow p-5 space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium text-gray-700 dark:text-gray-200">找到 {found.length} 个词</p>
            <button onClick={addAll} className="px-4 py-2 bg-cyan-500 text-white rounded-xl text-xs">全部加入词本</button>
          </div>
          {added > 0 && <p className="text-xs text-green-600 dark:text-green-400"><Icon name="check-circle" /> 已加入 {added} 个词</p>}
          <div className="space-y-2">
            {found.map((f, i) => (
              <div key={i} className="flex items-center justify-between py-2 border-b border-gray-100 dark:border-gray-700 last:border-0">
                <div><p className="text-sm font-medium text-gray-800 dark:text-gray-100">{f.word}</p><p className="text-xs text-gray-400">{f.meaning}</p></div>
                {f.known && <span className="text-[10px] px-2 py-0.5 rounded-full bg-green-100 dark:bg-green-900 text-green-600 dark:text-green-300">已掌握</span>}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
