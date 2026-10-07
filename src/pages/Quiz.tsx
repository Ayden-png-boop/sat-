import { useState, useEffect, useRef } from 'react';
import { User, Page, QuizQuestion } from '../types';
import { satWords } from '../data';
import { PAST_PAPERS, PAST_PAPER_TYPE_LABELS, PastPaperQuestion } from '../pastPapers';
import { addCoins, getToday } from '../utils';

interface Props {
  user: User;
  updateUser: (u: User) => void;
  onNavigate: (page: Page) => void;
  onFinish: (correct: number, total: number) => void;
}

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function generateQuestions(learnedWords: number[], count: number = 5): QuizQuestion[] {
  const questions: QuizQuestion[] = [];
  let pool = satWords.filter(w => learnedWords.includes(w.id));
  if (pool.length < 4) pool = satWords;
  const shuffled = shuffle(pool);
  for (let i = 0; i < Math.min(count, shuffled.length); i++) {
    const word = shuffled[i];
    const others = shuffle(satWords.filter(w => w.id !== word.id)).slice(0, 3);
    const options = shuffle([word.meaning, ...others.map(o => o.meaning)]);
    questions.push({ wordId: word.id, word: word.word, correctAnswer: word.meaning, options, type: 'word-to-meaning' });
  }
  return questions;
}

function generateReverseQuestions(learnedWords: number[], count: number = 5): QuizQuestion[] {
  const questions: QuizQuestion[] = [];
  let pool = satWords.filter(w => learnedWords.includes(w.id));
  if (pool.length < 4) pool = satWords;
  const shuffled = shuffle(pool);
  for (let i = 0; i < Math.min(count, shuffled.length); i++) {
    const word = shuffled[i];
    const others = shuffle(satWords.filter(w => w.id !== word.id)).slice(0, 3);
    const options = shuffle([word.word, ...others.map(o => o.word)]);
    questions.push({ wordId: word.id, word: word.meaning, correctAnswer: word.word, options, type: 'meaning-to-word' });
  }
  return questions;
}

function generateFillBlankQuestions(learnedWords: number[], count: number = 5): QuizQuestion[] {
  const questions: QuizQuestion[] = [];
  let pool = satWords.filter(w => learnedWords.includes(w.id) && w.example);
  if (pool.length < 4) pool = satWords.filter(w => w.example);
  const shuffled = shuffle(pool);
  for (let i = 0; i < Math.min(count, shuffled.length); i++) {
    const word = shuffled[i];
    const correctSentence = word.example.replace(new RegExp(word.word, 'gi'), '______');
    const distractors = shuffle(satWords.filter(w => w.id !== word.id && w.example))
      .slice(0, 3)
      .map(w => w.example.replace(new RegExp(w.word, 'gi'), '______'));
    const allSentences = [correctSentence, ...distractors];
    const indices = shuffle([0, 1, 2, 3]);
    const sentences = indices.map(idx => allSentences[idx]);
    const correctIndex = sentences.indexOf(correctSentence);
    questions.push({
      wordId: word.id, word: word.word, correctAnswer: word.word,
      options: sentences, type: 'fill-blank', sentences, correctIndex,
    });
  }
  return questions;
}

function generatePronunciationQuestions(learnedWords: number[], count: number = 5): QuizQuestion[] {
  const questions: QuizQuestion[] = [];
  let pool = satWords.filter(w => learnedWords.includes(w.id));
  if (pool.length < 1) pool = satWords;
  const shuffled = shuffle(pool);
  for (let i = 0; i < Math.min(count, shuffled.length); i++) {
    const word = shuffled[i];
    questions.push({
      wordId: word.id, word: word.word, correctAnswer: word.word,
      options: [], type: 'pronunciation',
    });
  }
  return questions;
}

// 由历年真题构建题目：选项打乱，保留来源/年份标记与解析
function buildPastPaperQuestions(papers: PastPaperQuestion[], count: number = 10): QuizQuestion[] {
  return shuffle(papers).slice(0, count).map(p => ({
    wordId: p.wordId,
    word: p.word,
    correctAnswer: p.options[p.answerIndex],
    options: shuffle(p.options),
    type: 'past-paper' as const,
    pastPaper: {
      passage: p.passage,
      passageZh: p.passageZh,
      explanation: p.explanation,
      source: p.source,
      year: p.year,
      region: p.region,
      paperTypeLabel: PAST_PAPER_TYPE_LABELS[p.type],
    },
  }));
}

const TYPE_LABELS: Record<string, { label: string; color: string }> = {
  'word-to-meaning': { label: '选词义', color: 'bg-blue-100 text-blue-600 dark:bg-blue-900 dark:text-blue-400' },
  'meaning-to-word': { label: '选单词', color: 'bg-purple-100 text-purple-600 dark:bg-purple-900 dark:text-purple-400' },
  'fill-blank': { label: '选句子填空', color: 'bg-amber-100 text-amber-600 dark:bg-amber-900 dark:text-amber-400' },
  'pronunciation': { label: '发音评分', color: 'bg-rose-100 text-rose-600 dark:bg-rose-900 dark:text-rose-400' },
  'past-paper': { label: '历年真题', color: 'bg-amber-100 text-amber-600 dark:bg-amber-900 dark:text-amber-400' },
};

export default function Quiz({ user, updateUser, onFinish }: Props) {
  const [stage, setStage] = useState<'select' | 'quiz'>('select');
  const [mode, setMode] = useState<'mixed' | 'past'>('mixed');
  const [startYear, setStartYear] = useState<number | 'all'>('all');
  const [questions, setQuestions] = useState<QuizQuestion[]>([]);
  const [currentQ, setCurrentQ] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [showResult, setShowResult] = useState(false);
  const [correctCount, setCorrectCount] = useState(0);
  const [answered, setAnswered] = useState(false);
  const [wrongIds, setWrongIds] = useState<number[]>([]);

  // Pronunciation state
  const [isRecording, setIsRecording] = useState(false);
  const [pronScore, setPronScore] = useState<number | null>(null);
  const [transcript, setTranscript] = useState('');
  const recognitionRef = useRef<any>(null);

  useEffect(() => {
    if (stage !== 'quiz') return;
    // 开始新一轮：重置上一轮的作答与进度状态
    setCurrentQ(0);
    setCorrectCount(0);
    setSelected(null);
    setAnswered(false);
    setShowResult(false);
    setWrongIds([]);
    setPronScore(null);
    setTranscript('');
    if (mode === 'past') {
      const pool = startYear === 'all' ? PAST_PAPERS : PAST_PAPERS.filter(p => p.year === startYear);
      setQuestions(buildPastPaperQuestions(pool, 10));
      return;
    }
    const forward = generateQuestions(user.learnedWords, 5);
    const reverse = generateReverseQuestions(user.learnedWords, 5);
    const fillBlank = generateFillBlankQuestions(user.learnedWords, 5);
    const pronunciation = generatePronunciationQuestions(user.learnedWords, 5);
    setQuestions([...forward, ...reverse, ...fillBlank, ...pronunciation]);
  }, [stage]);

  // 一轮练习结束后的结算：必须放在 effect 中，不能在渲染期间更新父组件状态
  const isFinished = questions.length > 0 && currentQ >= questions.length;
  useEffect(() => {
    if (!isFinished) return;
    const coinsEarned = correctCount >= questions.length ? 10 : Math.floor(correctCount / 2);
    const updatedUser = { ...user };
    const today = getToday();
    const todayStat = updatedUser.dailyStats.find(s => s.date === today);
    if (todayStat) {
      todayStat.quizCorrect += correctCount;
      todayStat.quizTotal += questions.length;
    } else {
      updatedUser.dailyStats.push({ date: today, wordsLearned: 0, quizCorrect: correctCount, quizTotal: questions.length, coinsEarned });
    }
    updatedUser.wrongWords = [...new Set([...user.wrongWords, ...wrongIds])];
    addCoins(updatedUser, coinsEarned);
    updateUser(updatedUser);
    onFinish(correctCount, questions.length);
    // 仅在「本轮结束」状态翻转时结算一次
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isFinished]);

  // 模式选择：综合练习 / 历年真题（可筛年份）
  if (stage === 'select') {
    const years = Array.from(new Set(PAST_PAPERS.map(p => p.year))).sort((a, b) => b - a);
    const yearPool = startYear === 'all' ? PAST_PAPERS : PAST_PAPERS.filter(p => p.year === startYear);
    return (
      <div className="space-y-4 animate-fade-in">
        <div className="bg-gradient-to-r from-indigo-500 to-purple-600 rounded-2xl p-5 text-white">
          <h2 className="text-xl font-bold flex items-center gap-2"><span>✍️</span> 选择刷题模式</h2>
          <p className="text-sm text-indigo-100 mt-1">综合练习巩固词汇，历年真题感受真实考法</p>
        </div>

        {/* 综合练习 */}
        <button
          onClick={() => { setMode('mixed'); setStartYear('all'); setStage('quiz'); }}
          className="w-full text-left bg-white dark:bg-gray-800 rounded-2xl p-4 md:p-5 shadow-sm hover:shadow-md active:scale-[0.98] transition-all"
        >
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-blue-400 to-indigo-500 flex items-center justify-center text-xl shrink-0">📝</div>
            <div className="flex-1 min-w-0">
              <h3 className="font-semibold text-gray-800 dark:text-gray-100">综合练习</h3>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">选词义 · 选单词 · 句子填空 · 发音评分，共 20 题</p>
            </div>
          </div>
        </button>

        {/* 历年真题 */}
        <div className="bg-white dark:bg-gray-800 rounded-2xl p-4 md:p-5 shadow-sm">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 flex items-center justify-center text-xl shrink-0">📄</div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-semibold text-gray-800 dark:text-gray-100">历年真题</h3>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 dark:bg-amber-900 dark:text-amber-300 font-medium">{years[years.length - 1]}-{years[0]}</span>
              </div>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                近三十年真题题库（{years.length} 个年份），共 {PAST_PAPERS.length} 题，每题标注来源场次与官方考法
              </p>
            </div>
          </div>

          {/* 年份筛选 */}
          <div className="flex flex-wrap gap-2 mt-3">
            <button
              onClick={() => setStartYear('all')}
              className={`text-xs px-3 py-1 rounded-full border transition-colors ${startYear === 'all' ? 'bg-primary-500 text-white border-primary-500' : 'border-gray-200 dark:border-gray-600 text-gray-500 dark:text-gray-400'}`}
            >
              全部年份
            </button>
            {years.map(y => (
              <button
                key={y}
                onClick={() => setStartYear(y)}
                className={`text-xs px-3 py-1 rounded-full border transition-colors ${startYear === y ? 'bg-primary-500 text-white border-primary-500' : 'border-gray-200 dark:border-gray-600 text-gray-500 dark:text-gray-400'}`}
              >
                {y}
              </button>
            ))}
          </div>

          <div className="flex items-center justify-between mt-3 text-[11px] text-gray-400 dark:text-gray-500">
            <span>当前范围：{yearPool.length} 题（每轮最多 10 题）</span>
            <span>亚太 · 北美 · 官方 · 可汗</span>
          </div>

          <button
            onClick={() => { setMode('past'); setStage('quiz'); }}
            className="w-full mt-3 py-3 bg-primary-500 hover:bg-primary-600 text-white rounded-xl font-medium transition-colors"
          >
            开始刷{startYear === 'all' ? '真题' : ` ${startYear} 真题`}
          </button>
        </div>

        <div className="bg-gray-50 dark:bg-gray-800/50 rounded-xl p-4 text-xs text-gray-500 dark:text-gray-400 space-y-1">
          <p>💡 真题模式下每题会展示来源场次（如 2023.04 亚太卷）与题型标记</p>
          <p>📄 答错的真题会收录到错题本，方便回调复习</p>
        </div>
      </div>
    );
  }

  if (questions.length === 0) {
    return <div className="text-center py-20"><p className="text-gray-500 dark:text-gray-400">正在生成题目...</p></div>;
  }

  if (isFinished) {
    // 结算已在 effect 中完成，这里只负责渲染收尾
    return null;
  }

  const question = questions[currentQ];
  const typeInfo = TYPE_LABELS[question.type] || TYPE_LABELS['word-to-meaning'];

  const handleSelect = (option: string) => {
    if (answered) return;
    setSelected(option);
    setAnswered(true);
    setShowResult(true);
    if (option === question.correctAnswer) {
      setCorrectCount(c => c + 1);
    } else {
      setWrongIds(prev => [...prev, question.wordId]);
    }
  };

  const handleFillBlankSelect = (index: number) => {
    if (answered) return;
    setSelected(String(index));
    setAnswered(true);
    setShowResult(true);
    if (index === question.correctIndex) {
      setCorrectCount(c => c + 1);
    } else {
      setWrongIds(prev => [...prev, question.wordId]);
    }
  };

  const startRecording = () => {
    const SpeechRecognitionAPI = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognitionAPI) {
      alert('您的浏览器不支持语音识别功能，请使用 Chrome 浏览器');
      return;
    }
    const recognition = new SpeechRecognitionAPI();
    recognition.lang = 'en-US';
    recognition.continuous = false;
    recognition.interimResults = true;
    recognitionRef.current = recognition;

    recognition.onstart = () => setIsRecording(true);
    recognition.onresult = (event: any) => {
      let interim = '';
      let final = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        if (event.results[i].isFinal) {
          final += event.results[i][0].transcript;
        } else {
          interim += event.results[i][0].transcript;
        }
      }
      setTranscript(final || interim);
    };
    recognition.onend = () => {
      setIsRecording(false);
      const spoken = transcript.trim().toLowerCase();
      const target = question.word.toLowerCase();
      let score = 0;
      if (spoken === target) score = 100;
      else if (spoken.includes(target) || target.includes(spoken)) score = 70;
      else if (spoken.length > 0) {
        const common = spoken.split('').filter(c => target.includes(c)).length;
        score = Math.round((common / target.length) * 60);
      }
      setPronScore(score);
      setAnswered(true);
      setShowResult(true);
      if (score >= 80) setCorrectCount(c => c + 1);
      else setWrongIds(prev => [...prev, question.wordId]);
    };
    recognition.onerror = () => {
      setIsRecording(false);
      alert('语音识别出错，请重试');
    };
    recognition.start();
  };

  const stopRecording = () => {
    if (recognitionRef.current) {
      recognitionRef.current.stop();
      recognitionRef.current = null;
    }
    setIsRecording(false);
  };

  const handleNext = () => {
    setCurrentQ(c => c + 1);
    setSelected(null);
    setShowResult(false);
    setAnswered(false);
    setPronScore(null);
    setTranscript('');
  };

  const renderSentence = (sentence: string) => {
    const parts = sentence.split(/_{3,}/);
    if (parts.length === 1) return <>{sentence}</>;
    return (
      <>
        {parts.map((part, i) => (
          <span key={i}>
            {part}
            {i < parts.length - 1 && <span className="inline-block min-w-[60px] border-b-2 border-primary-400 mx-1"></span>}
          </span>
        ))}
      </>
    );
  };

  return (
    <div className="space-y-4 animate-fade-in">
      {/* Progress */}
      <div className="flex items-center justify-between">
        <span className="text-sm text-gray-500 dark:text-gray-400">第 {currentQ + 1} / {questions.length} 题</span>
        <span className="text-sm text-green-500 font-medium">✓ {correctCount}</span>
      </div>
      <div className="w-full bg-gray-100 dark:bg-gray-700 rounded-full h-2">
        <div className="bg-primary-500 rounded-full h-2 transition-all" style={{ width: `${((currentQ + 1) / questions.length) * 100}%` }} />
      </div>

      {/* Question Type Badge */}
      {question.type !== 'past-paper' && (
        <div className={`text-xs px-3 py-1 rounded-full inline-block ${typeInfo.color}`}>
          {typeInfo.label}
        </div>
      )}

      {/* === CHOICE QUESTIONS === */}
      {(question.type === 'word-to-meaning' || question.type === 'meaning-to-word') && (
        <>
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
                  className={`w-full p-4 rounded-xl border-2 text-left transition-all ${style} ${!answered ? 'hover:border-primary-300 active:scale-[0.98]' : ''}`}>
                  <span className="inline-block w-6 h-6 rounded-full bg-gray-100 dark:bg-gray-700 text-center text-sm leading-6 mr-3 font-medium">
                    {String.fromCharCode(65 + idx)}
                  </span>
                  {option}
                </button>
              );
            })}
          </div>
        </>
      )}

      {/* === PAST PAPER QUESTIONS (历年真题) === */}
      {question.type === 'past-paper' && question.pastPaper && (
        <>
          <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-lg p-5 space-y-3">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 dark:bg-amber-900 dark:text-amber-300 font-medium">📄 历年真题</span>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-600 dark:bg-indigo-900 dark:text-indigo-300 font-medium">{question.pastPaper.source}</span>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-gray-100 text-gray-500 dark:bg-gray-700 dark:text-gray-400">{question.pastPaper.paperTypeLabel}</span>
            </div>
            <p className="text-sm md:text-base leading-relaxed text-gray-700 dark:text-gray-200 text-left">
              {renderSentence(question.pastPaper.passage)}
            </p>
            <p className="text-xs text-gray-400">选择最恰当的选项填入空格</p>
          </div>
          <div className="space-y-3">
            {question.options.map((option, idx) => {
              let style = 'bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-600 text-gray-700 dark:text-gray-200';
              if (showResult) {
                if (option === question.correctAnswer) style = 'bg-green-50 dark:bg-green-900/30 border-green-400 text-green-700 dark:text-green-400';
                else if (option === selected) style = 'bg-red-50 dark:bg-red-900/30 border-red-400 text-red-700 dark:text-red-400';
              }
              return (
                <button key={idx} onClick={() => handleSelect(option)}
                  className={`w-full p-4 rounded-xl border-2 text-left transition-all ${style} ${!answered ? 'hover:border-primary-300 active:scale-[0.98]' : ''}`}>
                  <span className="inline-block w-6 h-6 rounded-full bg-gray-100 dark:bg-gray-700 text-center text-sm leading-6 mr-3 font-medium">
                    {String.fromCharCode(65 + idx)}
                  </span>
                  {option}
                </button>
              );
            })}
          </div>
        </>
      )}

      {/* === FILL-BLANK QUESTIONS === */}
      {question.type === 'fill-blank' && (
        <>
          <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-lg p-6 text-center">
            <p className="text-sm text-gray-400 mb-2">选择哪个句子最适合放入单词</p>
            <h2 className="text-3xl font-bold text-primary-500 mb-1">{question.word}</h2>
            <p className="text-xs text-gray-400">
              {satWords.find(w => w.id === question.wordId)?.meaning}
            </p>
          </div>
          <div className="space-y-3">
            {question.options.map((sentence, idx) => {
              let style = 'bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-600 text-gray-700 dark:text-gray-200';
              if (showResult) {
                if (idx === question.correctIndex) style = 'bg-green-50 dark:bg-green-900/30 border-green-400 text-green-700 dark:text-green-400';
                else if (String(idx) === selected && idx !== question.correctIndex) style = 'bg-red-50 dark:bg-red-900/30 border-red-400 text-red-700 dark:text-red-400';
              }
              return (
                <button key={idx} onClick={() => handleFillBlankSelect(idx)}
                  className={`w-full p-4 rounded-xl border-2 text-left transition-all ${style} ${!answered ? 'hover:border-primary-300 active:scale-[0.98]' : ''}`}>
                  <span className="inline-block w-6 h-6 rounded-full bg-gray-100 dark:bg-gray-700 text-center text-sm leading-6 mr-3 font-medium shrink-0">
                    {String.fromCharCode(65 + idx)}
                  </span>
                  <span className="text-sm leading-relaxed">{renderSentence(sentence)}</span>
                </button>
              );
            })}
          </div>
        </>
      )}

      {/* === PRONUNCIATION QUESTIONS === */}
      {question.type === 'pronunciation' && (
        <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-lg p-6 text-center space-y-5">
          <p className="text-sm text-gray-400">请大声读出下面的单词</p>
          <h2 className="text-4xl font-bold text-gray-800 dark:text-gray-100">{question.word}</h2>
          <p className="text-sm text-gray-400">{satWords.find(w => w.id === question.wordId)?.phonetic}</p>

          {/* Mic Button */}
          <div className="flex justify-center">
            <button onClick={isRecording ? stopRecording : startRecording}
              className={`w-20 h-20 rounded-full flex items-center justify-center text-4xl transition-all ${
                isRecording
                  ? 'bg-red-500 text-white animate-pulse shadow-lg shadow-red-300/50'
                  : 'bg-primary-500 text-white hover:bg-primary-600 shadow-lg shadow-primary-300/50'
              }`}>
              🎤
            </button>
          </div>
          <p className="text-sm text-gray-400">{isRecording ? '正在听... 点击停止' : '点击麦克风开始录音'}</p>

          {/* Transcript */}
          {transcript && (
            <div className="bg-gray-50 dark:bg-gray-700/50 rounded-xl p-3">
              <p className="text-sm text-gray-500 dark:text-gray-400">识别结果</p>
              <p className="text-lg font-medium text-gray-700 dark:text-gray-200">{transcript}</p>
            </div>
          )}

          {/* Score */}
          {pronScore !== null && (
            <div className="animate-fade-in">
              <div className={`inline-block px-6 py-3 rounded-2xl text-2xl font-bold ${
                pronScore >= 80 ? 'bg-green-100 text-green-600 dark:bg-green-900/40 dark:text-green-400'
                : pronScore >= 50 ? 'bg-yellow-100 text-yellow-600 dark:bg-yellow-900/40 dark:text-yellow-400'
                : 'bg-red-100 text-red-600 dark:bg-red-900/40 dark:text-red-400'
              }`}>
                {pronScore}分
              </div>
              <p className="text-sm text-gray-400 mt-2">
                {pronScore >= 80 ? '发音很棒！🎉' : pronScore >= 50 ? '还不错，继续加油！💪' : '再多练习一下吧~ 📖'}
              </p>
              <p className="text-xs text-gray-400 mt-1">
                {pronScore >= 80 ? '✅ 回答正确' : '❌ 回答错误'} · 正确答案: <span className="font-medium text-gray-600 dark:text-gray-300">{question.word}</span>
              </p>
            </div>
          )}
        </div>
      )}

      {/* 真题解析与译文 */}
      {showResult && question.type === 'past-paper' && question.pastPaper && (
        <div className="bg-gray-50 dark:bg-gray-800/60 rounded-2xl p-4 space-y-2 text-left animate-fade-in">
          <p className="text-sm text-gray-700 dark:text-gray-200">
            <span className="font-medium text-primary-500">答案：</span>{question.correctAnswer}
            <span className="text-xs text-gray-400 ml-2">{satWords.find(w => w.id === question.wordId)?.meaning}</span>
          </p>
          <p className="text-sm text-gray-600 dark:text-gray-300"><span className="font-medium">解析：</span>{question.pastPaper.explanation}</p>
          <p className="text-xs text-gray-500 dark:text-gray-400"><span className="font-medium">译文：</span>{question.pastPaper.passageZh}</p>
        </div>
      )}

      {/* Next Button */}
      {showResult && (
        <button onClick={handleNext}
          className="w-full py-3 bg-primary-500 hover:bg-primary-600 text-white rounded-xl font-medium transition-colors animate-fade-in">
          {currentQ < questions.length - 1 ? '下一题' : '查看结果'}
        </button>
      )}
    </div>
  );
}
