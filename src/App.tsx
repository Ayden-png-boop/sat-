import { useState, useEffect } from 'react';
import { User, Page } from './types';
import { getCurrentUser, saveCurrentUser } from './utils';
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
import TypingGame from './pages/TypingGame';
import About from './pages/About';
import { BRAND } from './brand';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [page, setPage] = useState<Page>('login');
  const [darkMode, setDarkMode] = useState(false);
  const [quizResult, setQuizResult] = useState<{ correct: number; total: number } | null>(null);

  useEffect(() => {
    const saved = getCurrentUser();
    if (saved) {
      setUser(saved);
      setPage('home');
    }
    const isDark = localStorage.getItem('sat_dark_mode') === 'true';
    setDarkMode(isDark);
  }, []);

  useEffect(() => {
    if (darkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    localStorage.setItem('sat_dark_mode', String(darkMode));
  }, [darkMode]);

  const handleLogin = (u: User) => {
    setUser(u);
    setPage('home');
  };

  const handleLogout = () => {
    setUser(null);
    setPage('login');
  };

  const updateUser = (u: User) => {
    setUser({ ...u });
    saveCurrentUser(u);
  };

  if (page === 'login' || !user) {
    return <Login onLogin={handleLogin} onNavigate={setPage} />;
  }

  return (
    <div className={`min-h-screen ${darkMode ? 'dark' : ''}`}>
      <div className="min-h-screen bg-gradient-to-br from-blue-50 to-white dark:from-gray-900 dark:to-gray-800 transition-colors duration-300">
        {/* Header */}
        <header className="sticky top-0 z-50 bg-white/80 dark:bg-gray-900/80 backdrop-blur-sm border-b border-blue-100 dark:border-gray-700">
          <div className="max-w-4xl mx-auto px-4 py-3 flex items-center justify-between">
            <button onClick={() => setPage('home')} className="flex items-center gap-2">
              <img src={BRAND.logo} alt={BRAND.name} className="w-8 h-8 rounded-lg" />
              <div className="text-left leading-tight">
                <h1 className="text-sm font-bold text-primary-600 dark:text-primary-400">{BRAND.name}</h1>
                <p className="text-[10px] text-gray-400 dark:text-gray-500">{BRAND.tagline}</p>
              </div>
            </button>
            <div className="flex items-center gap-3">
              <span className="text-sm bg-yellow-100 dark:bg-yellow-900 text-yellow-700 dark:text-yellow-300 px-3 py-1 rounded-full font-medium">
                🪙 {user.coins}
              </span>
              <button
                onClick={() => setDarkMode(!darkMode)}
                className="p-2 rounded-full hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
              >
                {darkMode ? '☀️' : '🌙'}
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

        {/* Main Content */}
        <main className="max-w-4xl mx-auto px-4 py-4 pb-20">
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
          {page === 'typing-game' && <TypingGame user={user} updateUser={updateUser} onNavigate={setPage} />}
          {page === 'about' && <About onNavigate={setPage} />}
          {page === 'profile' && <Profile user={user} onLogout={handleLogout} onNavigate={setPage} />}
          {page === 'admin' && <Admin onNavigate={setPage} />}
        </main>

        {/* Bottom Navigation */}
        <nav className="fixed bottom-0 left-0 right-0 bg-white dark:bg-gray-900 border-t border-gray-200 dark:border-gray-700 safe-area-pb">
          <div className="max-w-4xl mx-auto flex justify-around py-2">
            {[
              { key: 'home', icon: '🏠', label: '首页' },
              { key: 'question-bank', icon: '📚', label: '题库' },
              { key: 'learn', icon: '📖', label: '背单词' },
              { key: 'quiz', icon: '✍️', label: '刷题' },
              { key: 'pet', icon: '🐾', label: '宠物' },
              { key: 'wrong', icon: '📝', label: '错题本' },
              { key: 'typing-game', icon: '🎮', label: '游戏' },
              { key: 'about', icon: '✨', label: '关于' },
            ].map(item => (
              <button
                key={item.key}
                onClick={() => setPage(item.key as Page)}
                className={`flex flex-col items-center py-1 px-0.5 rounded-lg transition-colors ${
                  page === item.key
                    ? 'text-primary-600 dark:text-primary-400'
                    : 'text-gray-400 dark:text-gray-500'
                }`}
              >
                <span className="text-lg">{item.icon}</span>
                <span className="text-[10px] mt-0.5">{item.label}</span>
              </button>
            ))}
          </div>
        </nav>
      </div>
    </div>
  );
}
