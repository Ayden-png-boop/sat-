import { useState, useEffect } from 'react';
import { User, Page, QuizQuestion } from '../types';
import { satWords } from '../data';
import { addCoins } from '../utils';
import { Icon } from '../icons';


interface Props {
  user: User;
  updateUser: (u: User) => void;
  onNavigate: (page: Page) => void;
  onFinish: (correct: number, total: number, passed: boolean, coins: number) => void;
}

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function generateExamQuestions(learnedWords: number[]): QuizQuestion[] {
  const questions: QuizQuestion[] = [];
  let pool = satWords.filter(w => learnedWords.includes(w.id));
  if (pool.length < 4) pool = satWords;
  const shuffled = shuffle(pool);

  // First 10: word -> meaning (选择题)
  for (let i = 0; i < Math.min(10, shuffled.length); i++) {
    const word = shuffled[i];
    const others = shuffle(satWords.filter(w => w.id !== word.id)).slice(0, 3);
    const options = shuffle([word.meaning, ...others.map(o => o.meaning)]);
    questions.push({ wordId: word.id, word: word.word, correctAnswer: word.meaning, options, type: 'word-to-meaning' });
  }

  // Next 10: meaning -> word (反向题)
  const shuffled2 = shuffle(pool);
  for (let i = 0; i < Math.min(10, shuffled2.length); i++) {
    const word = shuffled2[i];
    const others = shuffle(satWords.filter(w => w.id !== word.id)).slice(0, 3);
    const options = shuffle([word.word, ...others.map(o => o.word)]);
    questions.push({ wordId: word.id, word: word.meaning, correctAnswer: word.word, options, type: 'meaning-to-word' });
  }

  return questions;
}

export default function Exam({ user, updateUser, onFinish }: Props) {
  const [questions, setQuestions] = useState<QuizQuestion[]>([]);
  const [currentQ, setCurrentQ] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [showResult, setShowResult] = useState(false);
  const [correctCount, setCorrectCount] = useState(0);
  const [answered, setAnswered] = useState(false);
  const [started, setStarted] = useState(false);

  useEffect(() => {
    if (started && questions.length === 0) {
      setQuestions(generateExamQuestions(user.learnedWords));
    }
  }, [started]);

  if (!started) {
    return (
      <div className="space-y-6 animate-fade-in text-center">
        <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-lg p-8">
          <div className="text-5xl mb-4"><Icon name="target" /></div>
          <h2 className="text-2xl font-bold text-gray-800 dark:text-gray-100 mb-2">SAT小考试</h2>
          <p className="text-gray-500 dark:text-gray-400 mb-4">共20道题，限时完成</p>
          <div className="bg-blue-50 dark:bg-blue-900/30 rounded-xl p-4 mb-6 text-left">
            <p className="text-sm text-gray-600 dark:text-gray-300"><Icon name="clipboard" /> 考试规则：</p>
            <ul className="text-sm text-gray-500 dark:text-gray-400 mt-2 space-y-1">
              <li>• 前10题：看单词选意思</li>
              <li>• 后10题：看意思选单词</li>
              <li>• 全部答对：获得 40 英语币</li>
              <li>• 最多错3题：获得 20 英语币</li>
              <li>• 错4题以上：考试失败</li>
            </ul>
          </div>
          <button
            onClick={() => setStarted(true)}
            className="w-full py-3 bg-green-500 hover:bg-green-600 text-white rounded-xl font-medium transition-colors"
          >
            开始考试
          </button>
        </div>
      </div>
    );
  }

  if (questions.length === 0) {
    return <div className="text-center py-20"><p className="text-gray-500">正在生成题目...</p></div>;
  }

  if (currentQ >= questions.length) {
    const total = questions.length;
    const wrong = total - correctCount;
    const passed = wrong <= 3;
    const perfect = wrong === 0;
    const coinsEarned = perfect ? 40 : passed ? 20 : 0;

    const updatedUser = { ...user };
    if (coinsEarned > 0) addCoins(updatedUser, coinsEarned);
    updateUser(updatedUser);
    onFinish(correctCount, total, passed, coinsEarned);
    return null;
  }

  const question = questions[currentQ];

  const handleSelect = (option: string) => {
    if (answered) return;
    setSelected(option);
    setAnswered(true);
    setShowResult(true);
    if (option === question.correctAnswer) {
      setCorrectCount(c => c + 1);
    }
  };

  const handleNext = () => {
    setCurrentQ(c => c + 1);
    setSelected(null);
    setShowResult(false);
    setAnswered(false);
  };

  return (
    <div className="space-y-4 animate-fade-in">
      <div className="flex items-center justify-between">
        <span className="text-sm text-gray-500 dark:text-gray-400">
          考试 第 {currentQ + 1} / {questions.length} 题
        </span>
        <span className="text-sm text-green-500 font-medium"><Icon name="check" /> {correctCount}</span>
      </div>
      <div className="w-full bg-gray-100 dark:bg-gray-700 rounded-full h-2">
        <div className="bg-green-500 rounded-full h-2 transition-all" style={{ width: `${((currentQ + 1) / questions.length) * 100}%` }} />
      </div>

      <div className={`text-xs px-3 py-1 rounded-full inline-block ${
        question.type === 'word-to-meaning' ? 'bg-blue-100 text-blue-600 dark:bg-blue-900 dark:text-blue-400' : 'bg-purple-100 text-purple-600 dark:bg-purple-900 dark:text-purple-400'
      }`}>
        {question.type === 'word-to-meaning' ? '选择题' : '反向题'}
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-lg p-6 text-center">
        <p className="text-sm text-gray-400 mb-2">
          {question.type === 'word-to-meaning' ? '请选择下列单词的中文意思' : '请选择下列释义对应的单词'}
        </p>
        <h2 className="text-2xl md:text-3xl font-bold text-gray-800 dark:text-gray-100">{question.word}</h2>
      </div>

      <div className="space-y-3">
        {question.options.map((option, idx) => {
          let style = 'bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-600 text-gray-700 dark:text-gray-200';
          if (showResult) {
            if (option === question.correctAnswer) style = 'bg-green-50 dark:bg-green-900/30 border-green-400 text-green-700 dark:text-green-400';
            else if (option === selected && option !== question.correctAnswer) style = 'bg-red-50 dark:bg-red-900/30 border-red-400 text-red-700 dark:text-red-400';
          }
          return (
            <button key={idx} onClick={() => handleSelect(option)}
              className={`w-full p-4 rounded-xl border-2 text-left transition-all ${style} ${!answered ? 'hover:border-green-300 active:scale-[0.98]' : ''}`}>
              <span className="inline-block w-6 h-6 rounded-full bg-gray-100 dark:bg-gray-700 text-center text-sm leading-6 mr-3 font-medium">
                {String.fromCharCode(65 + idx)}
              </span>
              {option}
            </button>
          );
        })}
      </div>

      {showResult && (
        <button onClick={handleNext} className="w-full py-3 bg-green-500 hover:bg-green-600 text-white rounded-xl font-medium transition-colors animate-fade-in">
          {currentQ < questions.length - 1 ? '下一题' : '查看考试结果'}
        </button>
      )}
    </div>
  );
}
