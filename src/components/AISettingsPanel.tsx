import { useEffect, useState } from 'react';
import * as api from '../adminApi';
import { refreshAIStatus } from '../ai';
import { Icon } from '../icons';

/** 管理员 AI 配置面板：endpoint/model/key 由后台统一设置，改完即时生效无需重启 */
export default function AISettingsPanel() {
  const [info, setInfo] = useState<api.AIConfigInfo | null>(null);
  const [endpoint, setEndpoint] = useState('');
  const [model, setModel] = useState('');
  const [key, setKey] = useState('');
  const [enabled, setEnabled] = useState(true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    api.fetchAIConfig()
      .then(c => {
        setInfo(c);
        setEndpoint(c.endpoint);
        setModel(c.model);
        setEnabled(c.enabled);
        setKey('');
      })
      .catch(e => setMsg((e as Error).message || '配置加载失败'));
  }, [open]);

  const save = async () => {
    setBusy(true);
    setMsg('');
    try {
      const c = await api.saveAIConfig({ endpoint, model, key: key || undefined, enabled });
      setInfo(c);
      setKey('');
      await refreshAIStatus();
      setMsg('已保存，立即生效（无需重启服务）');
    } catch (e) {
      setMsg((e as Error).message || '保存失败');
    } finally {
      setBusy(false);
    }
  };

  const test = async () => {
    setBusy(true);
    setMsg('');
    try {
      const r = await api.testAIConfig();
      setMsg(`连接正常：${r.reply}`);
    } catch (e) {
      setMsg(`测试失败：${(e as Error).message || ''}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm p-5">
      <button onClick={() => setOpen(!open)} className="w-full flex items-center justify-between text-left">
        <div>
          <h3 className="font-semibold text-sm text-gray-700 dark:text-gray-200 flex items-center gap-1.5">
            <Icon name="sparkles" /> AI 接口设置
          </h3>
          <p className="text-[11px] text-gray-400 mt-0.5">
            {info
              ? `${info.provider} · ${info.model} · ${info.hasKey ? `Key ${info.keyMasked}` : '未配置 Key'}`
              : '统一管理全站 AI 能力，改完即时生效'}
          </p>
        </div>
        <span className="text-gray-400">{open ? '−' : '+'}</span>
      </button>

      {open && (
        <div className="mt-4 space-y-3 animate-fade-in">
          <div>
            <label className="text-[11px] text-gray-500 dark:text-gray-400">接口地址（OpenAI 兼容）</label>
            <input
              value={endpoint}
              onChange={e => setEndpoint(e.target.value)}
              placeholder="https://api.deepseek.com/v1/chat/completions"
              className="w-full mt-1 border border-gray-200 dark:border-gray-600 rounded-xl px-3 py-2 text-xs bg-white dark:bg-gray-700 text-gray-800 dark:text-gray-100"
            />
          </div>
          <div>
            <label className="text-[11px] text-gray-500 dark:text-gray-400">模型名</label>
            <input
              value={model}
              onChange={e => setModel(e.target.value)}
              placeholder="deepseek-chat"
              className="w-full mt-1 border border-gray-200 dark:border-gray-600 rounded-xl px-3 py-2 text-xs bg-white dark:bg-gray-700 text-gray-800 dark:text-gray-100"
            />
          </div>
          <div>
            <label className="text-[11px] text-gray-500 dark:text-gray-400">
              API Key {info?.hasKey ? `（当前 ${info.keyMasked}，留空则不修改）` : ''}
            </label>
            <input
              value={key}
              onChange={e => setKey(e.target.value)}
              type="password"
              placeholder={info?.hasKey ? '留空保持原 Key' : '粘贴 API Key'}
              className="w-full mt-1 border border-gray-200 dark:border-gray-600 rounded-xl px-3 py-2 text-xs bg-white dark:bg-gray-700 text-gray-800 dark:text-gray-100"
            />
          </div>
          <label className="flex items-center gap-2 text-xs text-gray-600 dark:text-gray-300">
            <input type="checkbox" checked={enabled} onChange={e => setEnabled(e.target.checked)} />
            启用 AI 功能（关闭后全站走本地讲解模式）
          </label>
          <div className="flex gap-2">
            <button
              onClick={() => void save()}
              disabled={busy || !endpoint || !model}
              className="flex-1 py-2.5 bg-primary-500 text-white rounded-xl text-sm disabled:opacity-50"
            >
              保存设置
            </button>
            <button
              onClick={() => void test()}
              disabled={busy}
              className="px-4 py-2.5 border border-gray-200 dark:border-gray-600 rounded-xl text-sm text-gray-600 dark:text-gray-300 disabled:opacity-50"
            >
              测试连接
            </button>
          </div>
          {msg && <p className="text-[11px] text-gray-500 dark:text-gray-400">{msg}</p>}
          <p className="text-[10px] text-gray-400">
            Key 加密存于服务端数据库，前端只显示脱敏后四位；保存后立即生效，无需重启服务。
          </p>
        </div>
      )}
    </div>
  );
}
