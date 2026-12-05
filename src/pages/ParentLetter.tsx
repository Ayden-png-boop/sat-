import { useState } from 'react';
import { Page, User } from '../types';
import { satWords } from '../data';
import { computeStreak, predictScore, skillBreakdown } from '../srs';
import { ERROR_TAG_LABELS, topErrorTag } from '../errorTags';
import { generateParentLetter, hasRealAI } from '../ai';
import { Icon } from '../icons';

interface Props { user: User; onNavigate: (page: Page) => void; }

export default function ParentLetter({ user, onNavigate }: Props) {
  const [letter, setLetter] = useState('');
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  const skill = skillBreakdown(user);
  const score = predictScore(user, satWords.length);
  const streak = computeStreak(user);
  const top = topErrorTag(user);
  const topLabel = top ? ERROR_TAG_LABELS[top] : '某个还不熟练的词';

  const make = async () => {
    setLoading(true);
    const res = await generateParentLetter({
      username: user.username,
      words: skill.words,
      streak,
      accuracy: skill.accuracy,
      score: score.score,
      wrong: skill.wrong,
      topTag: topLabel,
    });
    setLetter(res.text);
    setLoading(false);
  };

  const copy = async () => {
    if (!letter) return;
    try {
      await navigator.clipboard.writeText(letter);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch { setCopied(false); }
  };

  return (
    <div className="space-y-4 animate-fade-in">
      <div className="bg-gradient-to-r from-rose-400 to-pink-500 text-white rounded-2xl p-5 flex items-start justify-between">
        <div>
          <h2 className="font-bold text-lg"><Icon name="message" /> 给爸爸妈妈的一封信</h2>
          <p className="text-xs text-pink-100 mt-1">讲进步，也讲困难，顺便提一个小请求</p>
        </div>
        <button onClick={() => onNavigate('report')} className="text-xs bg-white/20 px-3 py-1.5 rounded-lg">返回报告</button>
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm p-4">
        <p className="text-sm font-medium text-gray-700 dark:text-gray-200 mb-3">这周的数据会变成信里的话</p>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
          {[
            { label: '已掌握词', value: skill.words },
            { label: '连续天数', value: streak },
            { label: '正确率', value: `${skill.accuracy}%` },
            { label: '错题待攻', value: skill.wrong },
          ].map(s => (
            <div key={s.label} className="rounded-xl bg-gray-50 dark:bg-gray-700/40 p-3">
              <p className="text-lg font-bold text-gray-700 dark:text-gray-200">{s.value}</p>
              <p className="text-[10px] text-gray-400 mt-0.5">{s.label}</p>
            </div>
          ))}
        </div>
        <p className="text-[11px] text-gray-400 mt-3">主要错因：{topLabel} · 预测分 {score.score}（非官方）</p>
        <button onClick={make} disabled={loading} className="mt-4 w-full py-3 rounded-xl bg-rose-500 text-white text-sm font-medium disabled:opacity-50">
          {loading ? '正在写信…' : letter ? '重写一封信' : '写一封信'}
        </button>
      </div>

      {letter && (
        <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-lg p-6 animate-fade-in">
          <div className="w-12 h-1 rounded-full bg-rose-300 mb-5" />
          <p className="whitespace-pre-line text-sm leading-8 text-gray-700 dark:text-gray-200">{letter}</p>
          <p className="text-center text-[11px] text-gray-400 mt-6">— {user.username}</p>
        </div>
      )}

      {letter && (
        <div className="flex gap-2">
          <button onClick={copy} className="flex-1 py-3 rounded-xl bg-rose-500 text-white text-sm font-medium">{copied ? '已复制，去贴给爸爸妈妈吧' : '复制这封信'}</button>
          <button onClick={() => { const blob = new Blob([letter], { type: 'text/plain;charset=utf-8' }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = '给爸爸妈妈的一封信.txt'; a.click(); URL.revokeObjectURL(a.href); }}
            className="px-5 py-3 rounded-xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-600 text-sm text-gray-600 dark:text-gray-300">保存</button>
        </div>
      )}

      <p className="text-center text-[11px] text-gray-400">
        {hasRealAI() ? '由 AI 生成' : '本地生成'} · 学习数据经服务端转发给模型生成，不会公开 · 内容仅供参考
      </p>
    </div>
  );
}
