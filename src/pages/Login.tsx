import { useState } from 'react';
import { User, Page } from '../types';
import { login, register, getCurrentUser, getUsers } from '../utils';
import { BRAND } from '../brand';

interface Props {
  onLogin: (user: User) => void;
  onNavigate: (page: Page) => void;
}

export default function Login({ onLogin }: Props) {
  const [isRegister, setIsRegister] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPwd, setConfirmPwd] = useState('');
  const [message, setMessage] = useState('');
  const [msgType, setMsgType] = useState<'success' | 'error'>('error');

  // 本浏览器已注册的账号（localStorage 中的用户列表，登录模式下展示）
  const savedUsers = getUsers();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setMessage('');

    if (!username.trim() || !password.trim()) {
      setMessage('请填写用户名和密码');
      setMsgType('error');
      return;
    }

    if (isRegister) {
      if (password !== confirmPwd) {
        setMessage('两次密码不一致');
        setMsgType('error');
        return;
      }
      if (password.trim().length < 4) {
        setMessage('密码至少4个字符');
        setMsgType('error');
        return;
      }
      const result = register(username.trim(), password);
      if (result.success) {
        const user = getCurrentUser();
        if (user) onLogin(user);
      } else {
        setMessage(result.message);
        setMsgType('error');
      }
    } else {
      const result = login(username.trim(), password);
      if (result.success) {
        const user = getCurrentUser();
        if (user) onLogin(user);
      } else {
        setMessage(result.message);
        setMsgType('error');
      }
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-white to-blue-100 flex items-center justify-center p-4">
      <div className="w-full max-w-md animate-fade-in">
        {/* Logo */}
        <div className="text-center mb-8">
          <img src={BRAND.logo} alt={BRAND.name} className="w-28 h-28 mx-auto mb-4 rounded-3xl shadow-lg" />
          <h1 className="text-2xl font-bold text-gray-800 dark:text-gray-100 mb-2 tracking-wide">{BRAND.name}</h1>
          <p className="text-gray-500">{BRAND.sloganEn}</p>
          <p className="text-xs text-primary-500 mt-1">{BRAND.sloganZh}</p>
        </div>

        {/* Form Card */}
        <div className="bg-white rounded-2xl shadow-lg p-6 md:p-8">
          <h2 className="text-xl font-semibold text-gray-700 mb-6 text-center">
            {isRegister ? '注册新账号' : '欢迎回来'}
          </h2>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-600 mb-1">用户名</label>
              <input
                type="text"
                value={username}
                onChange={e => setUsername(e.target.value)}
                placeholder="请输入用户名"
                className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:border-primary-400 focus:ring-2 focus:ring-primary-100 outline-none transition-all text-gray-700"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-600 mb-1">密码</label>
              <input
                type="password"
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="请输入密码"
                className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:border-primary-400 focus:ring-2 focus:ring-primary-100 outline-none transition-all text-gray-700"
              />
            </div>

            {isRegister && (
              <div>
                <label className="block text-sm font-medium text-gray-600 mb-1">确认密码</label>
                <input
                  type="password"
                  value={confirmPwd}
                  onChange={e => setConfirmPwd(e.target.value)}
                  placeholder="再次输入密码"
                  className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:border-primary-400 focus:ring-2 focus:ring-primary-100 outline-none transition-all text-gray-700"
                />
              </div>
            )}

            {message && (
              <div className={`text-sm text-center py-2 px-3 rounded-lg ${
                msgType === 'error' ? 'bg-red-50 text-red-600' : 'bg-green-50 text-green-600'
              }`}>
                {message}
              </div>
            )}

            {/* 本机已保存的账号（仅登录模式显示，点击快速填充） */}
            {!isRegister && savedUsers.length > 0 && (
              <div className="pt-1">
                <p className="text-xs text-gray-400 mb-2">本机已保存的账号（点击快速填充）：</p>
                <div className="flex flex-wrap gap-2">
                  {savedUsers.map(u => (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => { setUsername(u.username); setPassword(''); }}
                      className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                        username === u.username
                          ? 'bg-primary-500 text-white border-primary-500'
                          : 'bg-gray-50 dark:bg-gray-700/50 border-gray-200 dark:border-gray-600 text-gray-500 dark:text-gray-300 hover:border-primary-300'
                      }`}
                    >
                      {u.username}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <button
              type="submit"
              className="w-full py-3 bg-primary-500 hover:bg-primary-600 text-white font-medium rounded-xl transition-colors active:scale-[0.98]"
            >
              {isRegister ? '注册' : '登录'}
            </button>
          </form>

          <div className="mt-6 text-center">
            <button
              onClick={() => { setIsRegister(!isRegister); setMessage(''); }}
              className="text-primary-500 hover:text-primary-600 text-sm font-medium"
            >
              {isRegister ? '已有账号？去登录' : '没有账号？去注册'}
            </button>
          </div>
        </div>

        <p className="text-center text-gray-400 text-xs mt-6">
          让背单词不再枯燥 ✨
        </p>
      </div>
    </div>
  );
}
