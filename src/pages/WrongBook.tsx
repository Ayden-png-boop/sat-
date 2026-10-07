import { useState } from 'react';
import { User, Page } from '../types';
import { satWords } from '../data';

interface Props {
  user: User;
  updateUser: (u: User) => void;
  onNavigate: (page: Page) => void;
}

export default function WrongBook({ user, updateUser, onNavigate }: Props) {
  const [reviewMode, setReviewMode] = useState(false);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [showMeaning, setShowMeaning] = useState(false);

  const wrongWords = satWords.filter(w => user.wrongWords.includes(w.id));

  const handleRemove = (wordId: number) => {
    const updatedUser = { ...user, wrongWords: user.wrongWords.filter(id => id !== wordId) };
    updateUser(updatedUser);
  };

  if (wrongWords.length === 0) {
    return (
      <div className="text-center py-20 animate-fade-in">
        <div className="text-6xl mb-4">🎉</div>
        <h2 className="text-xl font-bold text-gray-700 dark:text-gray-200 mb-2">错题本为空</h2>
        <p className="text-gray-500 dark:text-gray-400">太棒了！继续保持！</p>
      </div>
    );
  }

  if (reviewMode && currentIdx < wrongWords.length) {
    const word = wrongWords[currentIdx];
    return (
      <div className="space-y-4 animate-fade-in">
        <div className="flex justify-between items-center">
          <span className="text-sm text-gray-500 dark:text-gray-400">
            {currentIdx + 1} / {wrongWords.length}
          </span>
          <button
            onClick={() => { setReviewMode(false); setShowMeaning(false); setCurrentIdx(0); }}
            className="text-sm text-primary-500"
          >
            返回列表
          </button>
        </div>

        <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-lg p-6 text-center">
          <h2 className="text-3xl font-bold text-gray-800 dark:text-gray-100 mb-2">{word.word}</h2>
          <p className="text-gray-400 text-sm mb-4">{word.phonetic}</p>

          {showMeaning ? (
            <div className="animate-fade-in space-y-3">
              <div className="bg-blue-50 dark:bg-blue-900/30 rounded-xl p-4">
                <p className="text-lg text-gray-700 dark:text-gray-200">{word.meaning}</p>
              </div>
              <div className="bg-gray-50 dark:bg-gray-700/50 rounded-xl p-3 text-left">
                <p className="text-sm text-gray-600 dark:text-gray-300 italic">"{word.example}"</p>
                <p className="text-xs text-gray-400 mt-1">{word.exampleMeaning}</p>
              </div>
            </div>
          ) : (
            <button
              onClick={() => setShowMeaning(true)}
              className="px-6 py-3 bg-primary-500 text-white rounded-xl"
            >
              查看释义
            </button>
          )}
        </div>

        {showMeaning && (
          <div className="flex gap-3">
            <button
              onClick={() => { handleRemove(word.id); if (currentIdx < wrongWords.length - 1) setCurrentIdx(c => c + 1); }}
              className="flex-1 py-3 bg-green-50 dark:bg-green-900/20 text-green-500 rounded-xl font-medium"
            >
              已掌握
            </button>
            <button
              onClick={() => { if (currentIdx < wrongWords.length - 1) setCurrentIdx(c => c + 1); setShowMeaning(false); }}
              className="flex-1 py-3 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-600 text-gray-600 dark:text-gray-300 rounded-xl font-medium"
            >
              下一个
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4 animate-fade-in">
      <div className="flex justify-between items-center">
        <h2 className="text-lg font-bold text-gray-700 dark:text-gray-200">
          错题本 ({wrongWords.length})
        </h2>
        <div className="flex gap-2">
          <button
            onClick={() => onNavigate('listen-review')}
            className="px-4 py-2 bg-amber-500 text-white rounded-xl text-sm font-medium"
          >
            🔊 听单词
          </button>
          <button
            onClick={() => setReviewMode(true)}
            className="px-4 py-2 bg-primary-500 text-white rounded-xl text-sm font-medium"
          >
            开始复习
          </button>
        </div>
      </div>

      <div className="space-y-2">
        {wrongWords.map(word => (
          <div
            key={word.id}
            className="bg-white dark:bg-gray-800 rounded-xl p-4 flex justify-between items-center shadow-sm"
          >
            <div>
              <h3 className="font-semibold text-gray-700 dark:text-gray-200">{word.word}</h3>
              <p className="text-sm text-gray-500 dark:text-gray-400">{word.meaning}</p>
            </div>
            <button
              onClick={() => handleRemove(word.id)}
              className="text-xs text-green-500 px-3 py-1 border border-green-200 dark:border-green-800 rounded-lg"
            >
              已掌握
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
