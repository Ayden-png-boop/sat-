import { useState } from 'react';
import { User } from '../types';
import { reviewTeachBack, TeachBackContext } from '../ai';
import { Icon } from '../icons';

interface Props {
  user: User;
  updateUser: (u: User) => void;
  recordKey: string;
  context: TeachBackContext;
  compact?: boolean;
  onResult?: (result: 'got' | 'partial' | 'off') => void;
}

const RESULT_LABEL: Record<'got' | 'partial' | 'off', string> = {
  got: '抓到了',
  partial: '漏了一点',
  off: '讲偏了',
};

const RESULT_STYLE: Record<'got' | 'partial' | 'off', string> = {
  got: 'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300',
  partial: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300',
  off: 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300',
};

export default function TeachBackCard({ user, updateUser, recordKey, context, compact, onResult }: Props) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [local, setLocal] = useState<{ text: string; result: 'got' | 'partial' | 'off' } | null>(null);
  const saved = user.teachBack?.[recordKey];
  const shown = local || (saved ? { text: saved.text, result: saved.result } : null);

  const submit = async () => {
    if (!text.trim() || busy) return;
    setBusy(true);
    const res = await reviewTeachBack(context, text);
    setLocal({ text: res.text, result: res.result });
    updateUser({
      ...user,
      teachBack: {
        ...(user.teachBack || {}),
        [recordKey]: { text: text.trim(), result: res.result, at: new Date().toISOString() },
      },
    });
    setText('');
    setBusy(false);
    onResult?.(res.result);
  };

  return (
    <div className={`rounded-2xl border border-indigo-100 dark:border-indigo-900/50 bg-indigo-50/50 dark:bg-indigo-950/20 ${compact ? 'p-3' : 'p-4'} space-y-2 animate-fade-in`}>
      <div className="flex items-center gap-2">
        <span className="text-indigo-500"><Icon name="message" /></span>
        <p className="text-sm font-medium text-gray-700 dark:text-gray-200">
          轮到你讲：为什么选它？
        </p>
        {shown && <span className={`ml-auto text-[10px] px-2 py-0.5 rounded-full ${RESULT_STYLE[shown.result]}`}>{RESULT_LABEL[shown.result]}</span>}
      </div>
      <p className="text-[11px] text-gray-500 dark:text-gray-400">
        用一两句话讲给自己听。AI 只帮你挑漏，不替你写答案。
      </p>
      <textarea
        value={text}
        onChange={e => setText(e.target.value)}
        rows={compact ? 2 : 3}
        placeholder={`例如：因为 ${context.correct} 放在句子里和前后的搭配最合适…`}
        className="w-full rounded-xl border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-800 text-sm text-gray-700 dark:text-gray-200 px-3 py-2 outline-none focus:border-indigo-400 resize-none"
      />
      <div className="flex items-center gap-2">
        <button
          onClick={submit}
          disabled={!text.trim() || busy}
          className="px-4 py-2 rounded-xl bg-indigo-500 text-white text-xs font-medium disabled:opacity-50"
        >
          {busy ? '正在听…' : '讲给我听'}
        </button>
        {shown && (
          <button
            onClick={() => { setLocal(null); setText(''); }}
            className="px-3 py-2 rounded-xl text-xs text-indigo-600 dark:text-indigo-300 hover:underline"
          >
            再讲一次
          </button>
        )}
        {saved && !shown && <span className="text-[10px] text-gray-400">上次你讲过一次，可以再讲一遍</span>}
      </div>
      {shown && (
        <div className="rounded-xl bg-white dark:bg-gray-800 p-3 text-xs text-gray-700 dark:text-gray-200 leading-6 whitespace-pre-line">
          {shown.text}
        </div>
      )}
      <p className="text-[10px] text-gray-400">AI 生成，可能有错，以老师和课本讲解为准。</p>
    </div>
  );
}
