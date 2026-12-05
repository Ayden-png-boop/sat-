import { useState, useEffect } from 'react';
import { refreshAIStatus } from './ai';
import { User, Page } from './types';
import { getCurrentUser, logout as clearLocalSession, saveCurrentUser, isGuest } from './utils';
import Login from './pages/Login';
import Home from './pages/Home';
import Learn from './pages/Learn';
import Quiz from './pages/Quiz';
import QuizResult from './pages/QuizResult';
import WrongBook from './pages/WrongBook';
import Pet from './pages/Pet';
import Exam from './pages/Exam';
import Profile from './pages/Profile';
import Admin from './pages/Admin';
import QuestionBank from './pages/QuestionBank';
import ListenReview from './pages/ListenReview';
import VoiceLearn from './pages/VoiceLearn';
import GameHub from './pages/GameHub';
import About from './pages/About';
import SmartReview from './pages/SmartReview';
import Synonym from './pages/Synonym';
import Story from './pages/Story';
import Report from './pages/Report';
import CustomBank from './pages/CustomBank';
import Dictation from './pages/Dictation';
import AIChat from './pages/AIChat';
import OCRImport from './pages/OCRImport';
import MemoryTimeline from './pages/MemoryTimeline';
import KidTeacher from './pages/KidTeacher';
import WordHunt from './pages/WordHunt';
import DailyPass from './pages/DailyPass';
import ParentLetter from './pages/ParentLetter';
import GemGallery from './pages/GemGallery';
import Proof from './pages/Proof';
import Leaderboard from './pages/Leaderboard';
import { BRAND } from './brand';
import { hasAdminToken, setAdminToken, setUserToken } from './adminApi';
import { clearLoginClient, getLoginClient, isDesktopLogin, rememberLoginClient } from './clientDevice';
import { Icon } from './icons';


export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [page, setPage] = useState<Page>('login');
  const [darkMode, setDarkMode] = useState(false);
  const [hubKey, setHubKey] = useState(0);
  const [quizResult, setQuizResult] = useState<{ correct: number; total: number } | null>(null);
  const [guestBannerDismissed, setGuestBannerDismissed] = useState(false);
  const [desktopLogin, setDesktopLogin] = useState(() => {
    if (!getLoginClient() && (getCurrentUser() || hasAdminToken())) rememberLoginClient();
    return isDesktopLogin();
  });

  useEffect(() => {
    const saved = getCurrentUser();
    if (saved) setUser(saved);
    if (window.location.hash === '#admin' && hasAdminToken()) {
      setPage('admin');
    } else if (saved) {
      setPage('home');
    }
    const isDark = localStorage.getItem('sat_dark_mode') === 'true';
    setDarkMode(isDark);
    // 拉取后台 AI 配置状态（是否配好 key），供各页面显示"AI 驱动 / 本地模式"
    void refreshAIStatus();
  }, []);

  useEffect(() => {
    if (darkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    localStorage.setItem('sat_dark_mode', String(darkMode));
  }, [darkMode]);

  const handleLogin = (u: User, destination: 'home' | 'admin' = 'home') => {
    setUser(u);
    setDesktopLogin(isDesktopLogin());
    if (destination === 'admin') {
      window.location.hash = 'admin';
      setPage('admin');
      return;
    }
    window.location.hash = '';
    setPage('home');
  };

  const exitToLogin = () => {
    setAdminToken('');
    setUserToken('');
    clearLoginClient();
    clearLocalSession();
    setUser(null);
    setGuestBannerDismissed(false);
    window.location.hash = '';
    setPage('login');
  };

  const handleLogout = () => {
    setAdminToken('');
    setUserToken('');
    clearLoginClient();
    setUser(null);
    setGuestBannerDismissed(false);
    setPage('login');
  };

  const openAdmin = () => {
    window.location.hash = 'admin';
    setPage('admin');
  };

  const leaveAdmin = () => {
    window.location.hash = '';
    setPage(user ? 'home' : 'login');
  };

  const updateUser = (u: User) => {
    setUser({ ...u });
    saveCurrentUser(u);
  };

  if (page === 'admin') {
    if (!isDesktopLogin()) {
      return (
        <div className="min-h-screen bg-slate-100 flex items-center justify-center px-6">
          <div className="max-w-sm bg-white rounded-2xl p-6 text-center shadow-sm">
            <h1 className="text-lg font-bold text-gray-800">这次登录来自手机浏览器</h1>
            <p className="text-sm text-gray-500 mt-2">后台只对用电脑浏览器登录的管理员开放。请在电脑上重新登录。</p>
            <button onClick={leaveAdmin} className="mt-5 w-full py-2.5 rounded-xl bg-slate-800 text-white text-sm">返回</button>
          </div>
        </div>
      );
    }
    return (
      <div className={`min-h-screen ${darkMode ? 'dark' : ''} bg-slate-100 dark:bg-gray-900`}>
        <main className="max-w-6xl mx-auto px-6 py-6">
          <Admin onNavigate={leaveAdmin} onExit={exitToLogin} />
        </main>
      </div>
    );
  }

  if (page === 'login' || !user) {
    return <Login onLogin={handleLogin} onNavigate={setPage} />;
  }

  return (
    <div className={`min-h-screen ${darkMode ? 'dark' : ''}`}>
      <div className="app-bg min-h-screen transition-colors duration-300">
        {/* Header */}
        <header className="sticky top-0 z-50 bg-white/80 dark:bg-gray-900/80 backdrop-blur-sm border-b border-blue-100 dark:border-gray-700">
          <div className="max-w-6xl mx-auto px-4 py-3 flex items-center justify-between">
            <button onClick={() => setPage('home')} className="flex items-center gap-2">
              <img src={BRAND.logo} alt={BRAND.name} className="w-8 h-8 rounded-lg" />
              <div className="text-left leading-tight">
                <h1 className="text-sm font-bold text-primary-600 dark:text-primary-400">{BRAND.name}</h1>
                <p className="text-[10px] text-gray-400 dark:text-gray-500">{BRAND.tagline}</p>
              </div>
            </button>
            <div className="flex items-center gap-3">
              {hasAdminToken() && desktopLogin && (
                <button
                  type="button"
                  onClick={openAdmin}
                  className="inline-flex items-center px-3 py-1.5 rounded-full text-xs font-medium bg-amber-100 text-amber-800 hover:bg-amber-200"
                >
                  后台管理
                </button>
              )}
              <span className="text-sm bg-yellow-100 dark:bg-yellow-900 text-yellow-700 dark:text-yellow-300 px-3 py-1 rounded-full font-medium">
                <Icon name="coins" /> {user.coins}
              </span>
              <button
                onClick={() => setDarkMode(!darkMode)}
                className="p-2 rounded-full hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
              >
                {darkMode ? <Icon name='sun' /> : <Icon name='moon' />}
              </button>
              <button
                onClick={() => setPage('profile')}
                className="w-8 h-8 rounded-full bg-primary-500 text-white flex items-center justify-center text-sm font-bold"
              >
                {user.username[0].toUpperCase()}
              </button>
            </div>
          </div>
        </header>

        {/* 游客提示条：引导注册并保留已学进度（可关闭，关闭后本次会话不再打扰） */}
        {isGuest(user) && !guestBannerDismissed && (
          <div className="bg-amber-50 dark:bg-amber-900/20 border-b border-amber-200 dark:border-amber-800">
            <div className="max-w-6xl mx-auto px-4 py-2 flex items-center justify-between gap-3 text-xs text-amber-800 dark:text-amber-300">
              <span className="flex items-center gap-1.5"><Icon name="info" /> 游客试学中，已学进度暂时只存本机</span>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() => { handleLogout(); setPage('login'); }}
                  className="px-3 py-1 bg-amber-500 text-white rounded-lg font-medium"
                >
                  注册保存进度 →
                </button>
                <button
                  onClick={() => setGuestBannerDismissed(true)}
                  aria-label="关闭提示"
                  className="px-1.5 py-1 text-amber-600 dark:text-amber-400 hover:bg-amber-100 dark:hover:bg-amber-900/40 rounded"
                >
                  <Icon name="x" />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Main Content */}
        <main className="max-w-6xl mx-auto px-4 py-4 pb-20">
          {page === 'home' && <Home user={user} updateUser={updateUser} onNavigate={setPage} />}
          {page === 'learn' && <Learn user={user} updateUser={updateUser} onNavigate={setPage} />}
          {page === 'quiz' && (
            <Quiz
              user={user}
              updateUser={updateUser}
              onNavigate={setPage}
              onFinish={(correct, total) => {
                setQuizResult({ correct, total });
                setPage('quiz-result');
              }}
            />
          )}
          {page === 'quiz-result' && quizResult && (
            <QuizResult result={quizResult} onNavigate={setPage} />
          )}
          {page === 'wrong' && <WrongBook user={user} updateUser={updateUser} onNavigate={setPage} />}
          {page === 'pet' && <Pet user={user} updateUser={updateUser} />}
          {page === 'exam' && (
            <Exam
              user={user}
              updateUser={updateUser}
              onNavigate={setPage}
              onFinish={(correct, total, passed, coins) => {
                setQuizResult({ correct, total });
                if (passed) {
                  setPage('quiz-result');
                } else {
                  setQuizResult({ correct, total });
                  setPage('quiz-result');
                }
              }}
            />
          )}
          {page === 'question-bank' && <QuestionBank user={user} updateUser={updateUser} onNavigate={setPage} />}
          {page === 'listen-review' && <ListenReview user={user} updateUser={updateUser} onNavigate={setPage} />}
          {page === 'voice-learn' && <VoiceLearn user={user} updateUser={updateUser} onNavigate={setPage} />}
          {page === 'game-hub' && <GameHub key={hubKey} user={user} updateUser={updateUser} onNavigate={setPage} />}
          {page === 'about' && <About onNavigate={setPage} />}
          {page === 'smart-review' && <SmartReview user={user} updateUser={updateUser} onNavigate={setPage} />}
          {page === 'synonym' && <Synonym user={user} updateUser={updateUser} onNavigate={setPage} />}
          {page === 'story' && <Story user={user} updateUser={updateUser} onNavigate={setPage} />}
          {page === 'report' && <Report user={user} onNavigate={setPage} />}
          {page === 'custom-bank' && <CustomBank user={user} updateUser={updateUser} onNavigate={setPage} />}
          {page === 'dictation' && <Dictation user={user} updateUser={updateUser} onNavigate={setPage} />}
          {page === 'ai-chat' && <AIChat user={user} onNavigate={setPage} />}
          {page === 'ocr-import' && <OCRImport user={user} updateUser={updateUser} onNavigate={setPage} />}
          {page === 'memory-timeline' && <MemoryTimeline user={user} onNavigate={setPage} />}
          {page === 'kid-teacher' && <KidTeacher user={user} updateUser={updateUser} onNavigate={setPage} />}
          {page === 'word-hunt' && <WordHunt user={user} updateUser={updateUser} onNavigate={setPage} />}
          {page === 'daily-pass' && <DailyPass user={user} updateUser={updateUser} onNavigate={setPage} />}
          {page === 'parent-letter' && <ParentLetter user={user} onNavigate={setPage} />}
          {page === 'gem-gallery' && <GemGallery user={user} onNavigate={setPage} />}
          {page === 'proof' && <Proof user={user} updateUser={updateUser} onNavigate={setPage} />}
          {page === 'profile' && <Profile user={user} updateUser={updateUser} onLogout={handleLogout} onNavigate={setPage} />}
          {page === 'leaderboard' && <Leaderboard user={user} updateUser={updateUser} onNavigate={setPage} />}
        </main>

        {/* Bottom Navigation */}
        <nav className="fixed bottom-0 left-0 right-0 bg-white dark:bg-gray-900 border-t border-gray-200 dark:border-gray-700 safe-area-pb">
          <div className="max-w-6xl mx-auto flex justify-around py-2 px-2 sm:px-6">
            {[
              { key: 'home', icon: 'home', label: '首页', vis: 'both' },
              // 手机端隐藏次级入口（题库/宠物/错题本/关于），统一收进「我的」页，避免 8 项过密误触
              { key: 'question-bank', icon: 'library', label: '题库', vis: 'desktop' },
              { key: 'learn', icon: 'book', label: '背单词', vis: 'both' },
              { key: 'quiz', icon: 'pen', label: '刷题', vis: 'both' },
              { key: 'pet', icon: 'paw', label: '宠物', vis: 'desktop' },
              { key: 'wrong', icon: 'clipboard', label: '错题本', vis: 'desktop' },
              { key: 'game-hub', icon: 'gamepad', label: '游戏', vis: 'both' },
              { key: 'profile', icon: 'user', label: '我的', vis: 'mobile' },
              { key: 'about', icon: 'sparkles', label: '关于', vis: 'desktop' },
            ].map(item => (
              <button
                key={item.key}
                onClick={() => {
                  setPage(item.key as Page);
                  // 已在游戏中心时再点「游戏」，回到游戏列表（而非停留在子游戏）
                  if (item.key === 'game-hub' && page === 'game-hub') setHubKey(k => k + 1);
                }}
                className={`flex-col items-center py-1 rounded-lg transition-colors ${
                  item.vis === 'desktop' ? 'hidden sm:flex' : item.vis === 'mobile' ? 'flex sm:hidden' : 'flex'
                } ${
                  page === item.key
                    ? 'text-primary-600 dark:text-primary-400'
                    : 'text-gray-400 dark:text-gray-500'
                }`}
              >
                <Icon name={item.icon} className="text-lg sm:text-xl" />
                <span className="text-[10px] sm:text-[11px] mt-0.5">{item.label}</span>
              </button>
            ))}
          </div>
        </nav>
      </div>
    </div>
  );
}
