import { useMemo, useState } from 'react';
import { Page, User, CustomQuestion } from '../types';
import { satWords } from '../data';
import { WORD_EXTRAS } from '../wordExtras';
import { checkKidQuestion, hasRealAI } from '../ai';
import { Icon } from '../icons';

interface Props { user: User; updateUser: (u: User) => void; onNavigate: (page: Page) => void; }

export default function KidTeacher({ user, updateUser, onNavigate }: Props) {
  const pool = useMemo(() => {
    const learned = satWords.filter(w => user.learnedWords.includes(w.id));
    return learned.length ? learned.slice(-40) : satWords.slice(0, 20);
  }, [user.learnedWords]);

  const [wordId, setWordId] = useState(pool[0]?.id || 1);
  const [correct, setCorrect] = useState(pool[0]?.meaning || '');
  const [distractors, setDistractors] = useState(['', '', '']);
  const [sentence, setSentence] = useState('');
  const [feedback, setFeedback] = useState<{ text: string; quality: 'good' | 'check' } | null>(null);
  const [busy, setBusy] = useState(false);
  const [tries, setTries] = useState<Record<number, string>>({});

  const word = satWords.find(w => w.id === wordId) || satWords[0];

  const family = useMemo(() => {
    const roots = WORD_EXTRAS[String(wordId)]?.root || [];
    if (!roots.length) return [];
    return Object.entries(WORD_EXTRAS)
      .filter(([id, e]) => Number(id) !== wordId && e.root.some(r => roots.includes(r)))
      .slice(0, 5)
      .map(([id]) => satWords.find(w => w.id === Number(id))?.word)
      .filter(Boolean) as string[];
  }, [wordId]);

  const chooseWord = (id: number) => {
    const w = satWords.find(x => x.id === id)!;
    setWordId(id);
    setCorrect(w.meaning);
    setDistractors(['', '', '']);
    setSentence('');
    setFeedback(null);
  };

  const submit = async () => {
    setBusy(true);
    const res = await checkKidQuestion(word.word, correct, distractors, sentence, family);
    setFeedback({ text: res.text, quality: res.quality });
    const q: CustomQuestion = {
      id: Date.now(),
      wordId: word.id,
      word: word.word,
      correct: correct.trim() || word.meaning,
      distractors: distractors.map(d => d.trim()).filter(Boolean),
      sentence: sentence.trim(),
      addedAt: new Date().toISOString(),
      quality: res.quality,
      feedback: res.text,
    };
    updateUser({ ...user, customQuestions: [q, ...(user.customQuestions || [])].slice(0, 50) });
    setBusy(false);
  };

  return (
    <div className="space-y-4 animate-fade-in">
      <div className="bg-gradient-to-r from-violet-500 to-fuchsia-500 text-white rounded-2xl p-5 flex items-start justify-between">
        <div>
          <h2 className="font-bold text-lg"><Icon name="pen" /> 孩子出题官</h2>
          <p className="text-xs text-violet-100 mt-1">能给别人出题，才是真的懂了</p>
        </div>
        <button onClick={() => onNavigate('home')} className="text-xs bg-white/20 px-3 py-1.5 rounded-lg">返回</button>
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm p-4 space-y-4">
        <div>
          <p className="text-xs text-gray-500 dark:text-gray-400 mb-2">给哪个词出题？</p>
          <select value={wordId} onChange={e => chooseWord(Number(e.target.value))}
            className="w-full rounded-xl border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-700 px-3 py-2.5 text-sm text-gray-700 dark:text-gray-200">
            {pool.map(w => <option key={w.id} value={w.id}>{w.word} · {w.meaning}</option>)}
          </select>
        </div>

        <div>
          <label className="text-xs text-gray-500 dark:text-gray-400">正确答案（中文）</label>
          <input value={correct} onChange={e => setCorrect(e.target.value)}
            className="mt-1 w-full rounded-xl border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-700 px-3 py-2.5 text-sm text-gray-700 dark:text-gray-200" />
        </div>

        <div>
          <label className="text-xs text-gray-500 dark:text-gray-400">三个干扰项（要像，但不对）</label>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 mt-1">
            {distractors.map((d, i) => (
              <input key={i} value={d} onChange={e => { const next = [...distractors]; next[i] = e.target.value; setDistractors(next); }}
                placeholder={`干扰项 ${i + 1}`}
                className="rounded-xl border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-700 px-3 py-2.5 text-sm text-gray-700 dark:text-gray-200" />
            ))}
          </div>
        </div>

        <div>
          <label className="text-xs text-gray-500 dark:text-gray-400">一句语境（可留空）</label>
          <textarea value={sentence} onChange={e => setSentence(e.target.value)} rows={2}
            className="mt-1 w-full rounded-xl border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-700 px-3 py-2.5 text-sm text-gray-700 dark:text-gray-200 resize-none" />
        </div>

        {family.length > 0 && <p className="text-[11px] text-gray-400">同词族提示：{family.join('、')}</p>}

        <button onClick={submit} disabled={busy} className="w-full py-3 rounded-xl bg-violet-500 text-white text-sm font-medium disabled:opacity-50">
          {busy ? '正在检查…' : '交题给 AI 检查'}
        </button>

        {feedback && (
          <div className={`rounded-xl p-3 text-xs leading-6 ${feedback.quality === 'good' ? 'bg-green-50 dark:bg-green-900/30 text-green-700 dark:text-green-300' : 'bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300'}`}>
            <p className="font-medium mb-1">{feedback.quality === 'good' ? '好题！' : '再改改'}</p>
            {feedback.text}
          </div>
        )}
        <p className="text-[10px] text-gray-400">AI 生成，可能有错，以老师和课本讲解为准。{hasRealAI() ? '' : '当前为本地检查。'}</p>
      </div>

      {(user.customQuestions || []).length > 0 && (
        <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm p-4 space-y-3">
          <p className="text-sm font-medium text-gray-700 dark:text-gray-200">我出的题（{(user.customQuestions || []).length}）</p>
          {user.customQuestions!.slice(0, 8).map(q => {
            const opts = [q.correct, ...q.distractors].sort(() => Math.random() - 0.5);
            const chosen = tries[q.id];
            return (
              <div key={q.id} className="rounded-xl bg-gray-50 dark:bg-gray-700/40 p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-medium text-gray-700 dark:text-gray-200">{q.word} <span className="text-[10px] text-gray-400">{q.quality === 'good' ? '好题' : '待改'}</span></p>
                  <button onClick={() => setTries(t => ({ ...t, [q.id]: '' }))} className="text-[10px] text-violet-500">再试一次</button>
                </div>
                {q.sentence && <p className="text-xs text-gray-500 dark:text-gray-400">{q.sentence}</p>}
                <div className="flex flex-wrap gap-2">
                  {opts.map(o => (
                    <button key={o} onClick={() => setTries(t => ({ ...t, [q.id]: o }))}
                      className={`px-3 py-1.5 rounded-lg border text-xs ${chosen ? (o === q.correct ? 'border-green-400 bg-green-50 dark:bg-green-900/30 text-green-700' : chosen === o ? 'border-rose-400 bg-rose-50 dark:bg-rose-900/30 text-rose-700' : 'border-gray-200 opacity-50') : 'border-gray-200 dark:border-gray-600 text-gray-600 dark:text-gray-300'}`}>
                      {o}
                    </button>
                  ))}
                </div>
                {chosen && <p className="text-[10px] text-gray-400">{chosen === q.correct ? '你自己出自己答对了' : `答案是 ${q.correct}`}</p>}
                {chosen && <p className="text-[10px] text-gray-400">出题建议：{q.feedback}</p>}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
