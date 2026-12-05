import { useMemo, useState } from 'react';
import { User, Page } from '../types';
import { satWords } from '../data';
import { generateBranchStory, hasRealAI } from '../ai';
import { Icon } from '../icons';

interface Props { user: User; updateUser: (u: User) => void; onNavigate: (page: Page) => void; }

export default function Story({ user, updateUser, onNavigate }: Props) {
  const todayWords = (user.todayLearnedWords || []).map(id => satWords.find(w => w.id === id)).filter(Boolean) as typeof satWords;
  const fallback = (user.learnedWords || []).slice(-8).map(id => satWords.find(w => w.id === id)).filter(Boolean) as typeof satWords;
  const words = todayWords.length >= 3 ? todayWords : fallback;

  const [branch, setBranch] = useState<'warm' | 'adventure'>('warm');
  const [picked, setPicked] = useState('');
  const [wrongWord, setWrongWord] = useState<string | undefined>();
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(false);
  const [source, setSource] = useState<'ai' | 'local'>('local');
  const [answers, setAnswers] = useState<Record<number, string>>({});

  const choices = useMemo(() => {
    if (words.length === 0) return [];
    const correct = words[0];
    const others = satWords.filter(w => w.id !== correct.id && !words.some(x => x.id === w.id)).slice(0, 2);
    return [correct, ...others].sort(() => Math.random() - 0.5);
  }, [words.length, words.map(w => w.id).join(',')]);

  const quiz = useMemo(() => words.slice(0, 3).map(word => {
    const options = [word, ...satWords.filter(w => w.id !== word.id).slice(0, 3)].sort(() => Math.random() - 0.5);
    return { word, options };
  }), [words.length, words.map(w => w.id).join(',')]);

  const makeStory = async (targetBranch: 'warm' | 'adventure' = branch, choice = picked, missed = wrongWord) => {
    if (words.length === 0 || !choice) return;
    setLoading(true);
    const res = await generateBranchStory(words.map(w => ({ word: w.word, meaning: w.meaning })), targetBranch, choice, missed);
    setText(res.text);
    setSource(res.source);
    setAnswers({});
    updateUser({
      ...user,
      storyHistory: [
        { id: String(Date.now()), date: new Date().toISOString(), branch: targetBranch, words: words.slice(0, 8).map(w => w.word), text: res.text, picked: choice },
        ...(user.storyHistory || []),
      ].slice(0, 10),
    });
    setLoading(false);
  };

  const highlight = (content: string) => {
    if (words.length === 0) return content;
    const escaped = words.map(w => w.word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    const parts = content.split(new RegExp(`\\b(${escaped.join('|')})\\b`, 'gi'));
    return parts.map((part, i) =>
      words.some(w => w.word.toLowerCase() === part.toLowerCase())
        ? <mark key={i} className="bg-emerald-100 dark:bg-emerald-900/50 text-emerald-800 dark:text-emerald-200 rounded px-0.5">{part}</mark>
        : <span key={i}>{part}</span>,
    );
  };

  const answer = (wordId: number, value: string, correct: string) => {
    if (answers[wordId]) return;
    setAnswers(a => ({ ...a, [wordId]: value }));
    if (value !== correct && !user.wrongWords.includes(wordId)) {
      updateUser({ ...user, wrongWords: [...user.wrongWords, wordId], errorTags: { ...(user.errorTags || {}), [`w${wordId}`]: 'meaning' } });
    }
  };

  return (
    <div className="space-y-4 animate-fade-in">
      <div className="bg-gradient-to-r from-emerald-500 to-teal-500 text-white rounded-2xl p-5 flex items-start justify-between">
        <div>
          <h2 className="font-bold text-lg"><Icon name="book" /> 分支故事 · 选择决定剧情</h2>
          <p className="text-xs text-emerald-100 mt-1">选错的词会被写进补救线，再见到它一次</p>
        </div>
        <button onClick={() => onNavigate('home')} className="text-xs bg-white/20 px-3 py-1.5 rounded-lg">返回</button>
      </div>

      {words.length === 0 ? (
        <div className="bg-white dark:bg-gray-800 rounded-2xl p-8 text-center text-sm text-gray-500">先去背几个单词，再回来编故事吧。</div>
      ) : (
        <>
          <div className="flex flex-wrap gap-2">
            {words.slice(0, 8).map(w => (
              <span key={w.id} className="text-xs px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300">{w.word}</span>
            ))}
          </div>

          <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm p-4 space-y-3">
            <p className="text-sm font-medium text-gray-700 dark:text-gray-200">第一步：先选一个词放进故事的关键句</p>
            <p className="text-xs text-gray-500 dark:text-gray-400">这句话的意思是「{words[0].meaning}」，选出对应的英文词。</p>
            <div className="flex flex-wrap gap-2">
              {choices.map(w => (
                <button key={w.id} onClick={() => { setPicked(w.word); setWrongWord(w.id === words[0].id ? undefined : words[0].word); }}
                  className={`px-3 py-2 rounded-xl border text-sm ${picked === w.word ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300' : 'border-gray-200 dark:border-gray-600 text-gray-600 dark:text-gray-300'}`}>
                  {w.word}
                </button>
              ))}
            </div>
            {picked && wrongWord && <p className="text-[11px] text-amber-600 dark:text-amber-400">这次选错了。没关系，结尾会把「{wrongWord}」再演一遍。</p>}

            <p className="text-sm font-medium text-gray-700 dark:text-gray-200 pt-1">第二步：想要哪种结局？</p>
            <div className="grid grid-cols-2 gap-2">
              {([['warm', '暖心结局'], ['adventure', '冒险结局']] as const).map(([id, label]) => (
                <button key={id} onClick={() => setBranch(id)}
                  className={`py-2.5 rounded-xl text-sm ${branch === id ? 'bg-emerald-500 text-white' : 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300'}`}>
                  {label}
                </button>
              ))}
            </div>
            <button onClick={() => makeStory()} disabled={!picked || loading}
              className="w-full py-3 rounded-xl bg-teal-500 text-white text-sm font-medium disabled:opacity-50">
              {loading ? '正在编故事…' : picked ? '生成这一支故事' : '先选一个词'}
            </button>
          </div>

          {text && (
            <>
              <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-lg p-6 whitespace-pre-line text-gray-700 dark:text-gray-200 leading-8 text-sm">
                {highlight(text)}
              </div>
              <div className="flex gap-2">
                <button onClick={() => makeStory()} className="flex-1 py-3 bg-emerald-500 text-white rounded-xl font-medium text-sm">换一个故事</button>
                <button onClick={() => navigator.clipboard?.writeText(text)} className="py-3 px-5 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-600 rounded-xl text-sm text-gray-600 dark:text-gray-300">复制</button>
              </div>

              <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm p-4 space-y-3">
                <p className="text-sm font-medium text-gray-700 dark:text-gray-200">读完做 3 题</p>
                {quiz.map(({ word, options }) => {
                  const sentence = word.example.replace(new RegExp(word.word, 'gi'), '______');
                  return (
                    <div key={word.id} className="space-y-2">
                      <p className="text-xs text-gray-500 dark:text-gray-400">{sentence}</p>
                      <div className="flex flex-wrap gap-2">
                        {options.map(o => {
                          const chosen = answers[word.id];
                          const style = chosen
                            ? (o.word === word.word ? 'border-green-400 bg-green-50 dark:bg-green-900/30 text-green-700 dark:text-green-300'
                              : chosen === o.word ? 'border-rose-400 bg-rose-50 dark:bg-rose-900/30 text-rose-700 dark:text-rose-300' : 'border-gray-200 opacity-50')
                            : 'border-gray-200 dark:border-gray-600 text-gray-600 dark:text-gray-300';
                          return (
                            <button key={o.id} onClick={() => answer(word.id, o.word, word.word)}
                              className={`px-3 py-1.5 rounded-lg border text-xs ${style}`}>{o.word}</button>
                          );
                        })}
                      </div>
                      {answers[word.id] && (
                        <p className="text-[11px] text-gray-400">
                          {answers[word.id] === word.word ? '答对了' : `正确答案：${word.word}（${word.meaning}），已放进错因体检`}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {(user.storyHistory || []).length > 0 && (
            <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm p-4">
              <p className="text-sm font-medium text-gray-700 dark:text-gray-200 mb-2">故事回看</p>
              <div className="flex gap-2 overflow-x-auto pb-1">
                {user.storyHistory!.slice(0, 6).map(s => (
                  <button key={s.id} onClick={() => { setText(s.text); setAnswers({}); setBranch(s.branch); setPicked(s.picked); }}
                    className="shrink-0 text-xs px-3 py-2 rounded-lg bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300">
                    {s.branch === 'warm' ? '暖心' : '冒险'} · {s.words.slice(0, 2).join('/')}
                  </button>
                ))}
              </div>
            </div>
          )}

          <p className="text-center text-[11px] text-gray-400">
            {source === 'ai' ? '由 AI 生成' : hasRealAI() ? '本地生成' : '本地生成 · 在「我的」里配置 AI 接口可获得更自然的故事'}
          </p>
        </>
      )}
    </div>
  );
}
