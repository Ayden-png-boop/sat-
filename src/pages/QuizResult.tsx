import { Page } from '../types';
import { Icon } from '../icons';


interface Props {
  result: { correct: number; total: number };
  onNavigate: (page: Page) => void;
}

export default function QuizResult({ result, onNavigate }: Props) {
  const percentage = Math.round((result.correct / result.total) * 100);
  const passed = percentage >= 85;

  return (
    <div className="space-y-6 animate-fade-in text-center">
      <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-lg p-8">
        <div className="text-6xl mb-4">
          {passed ? <Icon name='trophy' /> : percentage >= 60 ? <Icon name='smile' /> : <Icon name='dumbbell' />}
        </div>
        <h2 className="text-2xl font-bold text-gray-800 dark:text-gray-100 mb-2">
          {passed ? '太棒了！' : percentage >= 60 ? '继续加油！' : '还需努力！'}
        </h2>
        <p className="text-gray-500 dark:text-gray-400 mb-6">
          {passed ? '你表现得非常出色！' : '坚持练习，你会越来越好的！'}
        </p>

        <div className="grid grid-cols-3 gap-4 mb-6">
          <div className="bg-blue-50 dark:bg-blue-900/30 rounded-xl p-4">
            <div className="text-2xl font-bold text-primary-600">{result.total}</div>
            <div className="text-xs text-gray-500 dark:text-gray-400">总题数</div>
          </div>
          <div className="bg-green-50 dark:bg-green-900/30 rounded-xl p-4">
            <div className="text-2xl font-bold text-green-500">{result.correct}</div>
            <div className="text-xs text-gray-500 dark:text-gray-400">正确</div>
          </div>
          <div className="bg-red-50 dark:bg-red-900/30 rounded-xl p-4">
            <div className="text-2xl font-bold text-red-500">{result.total - result.correct}</div>
            <div className="text-xs text-gray-500 dark:text-gray-400">错误</div>
          </div>
        </div>

        <div className="bg-gray-50 dark:bg-gray-700 rounded-xl p-4 mb-6">
          <div className="text-4xl font-bold text-primary-600 dark:text-primary-400">{percentage}%</div>
          <div className="text-sm text-gray-500 dark:text-gray-400">正确率</div>
        </div>

        <div className="space-y-3">
          <button
            onClick={() => onNavigate('home')}
            className="w-full py-3 bg-primary-500 hover:bg-primary-600 text-white rounded-xl font-medium transition-colors"
          >
            返回首页
          </button>
          <button
            onClick={() => onNavigate('wrong')}
            className="w-full py-3 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-600 text-gray-600 dark:text-gray-300 rounded-xl font-medium transition-colors"
          >
            复习错题
          </button>
        </div>
      </div>
    </div>
  );
}
