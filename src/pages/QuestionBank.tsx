import { User, Page } from '../types';
import { satWords, BANK_WORD_IDS } from '../data';
import { PAST_PAPERS } from '../pastPapers';
import { Icon } from '../icons';


// 真题年份跨度（由题库自动计算，避免写死后与数据脱节）
const PAPER_YEAR_RANGE = (() => {
  const years = PAST_PAPERS.map(p => p.year);
  return `${Math.min(...years)}-${Math.max(...years)}`;
})();

interface Props {
  user: User;
  updateUser: (u: User) => void;
  onNavigate: (page: Page) => void;
}

interface WordBank {
  id: string;
  name: string;
  desc: string;
  icon: string;
  color: string;
  colorLight: string;
  tag: string;
  tagColor: string;
}

const BANKS: WordBank[] = [
  {
    id: 'basic',
    name: '基础保底词',
    desc: 'SAT入门必备，夯实基础词汇',
    icon: 'sprout',
    color: 'from-emerald-400 to-green-500',
    colorLight: 'bg-emerald-50 dark:bg-emerald-900/20',
    tag: '简单',
    tagColor: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900 dark:text-emerald-300',
  },
  {
    id: 'core',
    name: 'SAT高频核心词',
    desc: '考试高频出现，必须熟练掌握',
    icon: 'star',
    color: 'from-blue-400 to-indigo-500',
    colorLight: 'bg-blue-50 dark:bg-blue-900/20',
    tag: '中等',
    tagColor: 'bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-300',
  },
  {
    id: 'polysemy',
    name: '熟词僻义专项',
    desc: '常见单词的冷门含义，容易丢分',
    icon: 'search',
    color: 'from-amber-400 to-orange-500',
    colorLight: 'bg-amber-50 dark:bg-amber-900/20',
    tag: '中难',
    tagColor: 'bg-amber-100 text-amber-700 dark:bg-amber-900 dark:text-amber-300',
  },
  {
    id: 'academic',
    name: '学科主题词汇',
    desc: '涵盖科学、历史、文学等学科用语',
    icon: 'graduation',
    color: 'from-purple-400 to-violet-500',
    colorLight: 'bg-purple-50 dark:bg-purple-900/20',
    tag: '困难',
    tagColor: 'bg-purple-100 text-purple-700 dark:bg-purple-900 dark:text-purple-300',
  },
  {
    id: 'challenge',
    name: '冲刺难题词',
    desc: '高难度冲刺，挑战满分必备',
    icon: 'flame',
    color: 'from-rose-400 to-red-500',
    colorLight: 'bg-rose-50 dark:bg-rose-900/20',
    tag: '极难',
    tagColor: 'bg-rose-100 text-rose-700 dark:bg-rose-900 dark:text-rose-300',
  },
  {
    id: 'past',
    name: '历年真题词汇',
    desc: '近三十年真题中真实考查过的词，释义下直接看原题',
    icon: 'file',
    color: 'from-cyan-400 to-sky-500',
    colorLight: 'bg-cyan-50 dark:bg-cyan-900/20',
    tag: '真题',
    tagColor: 'bg-cyan-100 text-cyan-700 dark:bg-cyan-900 dark:text-cyan-300',
  },
];

function getBankWords(bankId: string) {
  const ids = BANK_WORD_IDS[bankId] || [];
  const wordMap = new Map(satWords.map(w => [w.id, w]));
  return ids.map(id => wordMap.get(id)).filter(Boolean) as typeof satWords;
}

export default function QuestionBank({ user, updateUser, onNavigate }: Props) {
  const selectedBank = (user as any).selectedBank as string | undefined;

  const selectBank = (bank: WordBank) => {
    const updatedUser = { ...user, selectedBank: bank.id } as any;
    updateUser(updatedUser);
    onNavigate('learn');
  };

  return (
    <div className="space-y-5 animate-fade-in">
      {/* Header */}
      <div className="bg-gradient-to-r from-indigo-500 to-purple-600 rounded-2xl p-5 text-white">
        <h2 className="text-xl font-bold flex items-center gap-2">
          <Icon name="library" /> SAT 题库
        </h2>
        <p className="text-sm text-indigo-100 mt-1">选择题库开始背诵，越难的题库单词越多</p>
        {selectedBank && (
          <div className="mt-3 bg-white/20 rounded-lg px-3 py-2 text-sm">
            当前题库：{BANKS.find(b => b.id === selectedBank)?.name || '未选择'}
          </div>
        )}
      </div>

      {/* Bank Cards */}
      <div className="space-y-3">
        {BANKS.map((bank, idx) => {
          const words = getBankWords(bank.id);
          const learnedCount = words.filter(w => user.learnedWords.includes(w.id)).length;
          const progress = Math.round((learnedCount / words.length) * 100);
          const isSelected = selectedBank === bank.id;

          return (
            <button
              key={bank.id}
              onClick={() => selectBank(bank)}
              className={`w-full text-left rounded-2xl p-4 md:p-5 transition-all active:scale-[0.98] ${
                isSelected
                  ? 'ring-2 ring-indigo-400 dark:ring-indigo-500 shadow-md'
                  : 'shadow-sm hover:shadow-md'
              } bg-white dark:bg-gray-800`}
            >
              <div className="flex items-start gap-3">
                {/* Icon */}
                <div className={`w-12 h-12 rounded-xl bg-gradient-to-br ${bank.color} flex items-center justify-center text-xl shrink-0`}>
                  <Icon name={bank.icon} />
                </div>

                {/* Content */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <h3 className="font-semibold text-gray-800 dark:text-gray-100 truncate">
                      {bank.name}
                    </h3>
                    <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium shrink-0 ${bank.tagColor}`}>
                      {bank.tag}
                    </span>
                    {isSelected && (
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-600 dark:bg-indigo-900 dark:text-indigo-300 font-medium shrink-0">
                        当前
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-gray-500 dark:text-gray-400 mb-2">{bank.desc}</p>

                  {/* Stats row */}
                  <div className="flex items-center gap-4 text-xs text-gray-400 dark:text-gray-500">
                    <span><Icon name="book" /> {words.length} 词</span>
                    {bank.id === 'past' && <span><Icon name="file" /> {PAST_PAPERS.length} 题</span>}
                    <span><Icon name="check-circle" /> 已学 {learnedCount}</span>
                    <span className="ml-auto font-medium text-primary-500">{progress}%</span>
                  </div>

                  {/* Progress bar */}
                  <div className="w-full bg-gray-100 dark:bg-gray-700 rounded-full h-1.5 mt-2">
                    <div
                      className={`bg-gradient-to-r ${bank.color} rounded-full h-1.5 transition-all duration-500`}
                      style={{ width: `${progress}%` }}
                    />
                  </div>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* 历年真题刷题入口 */}
      <button
        onClick={() => onNavigate('quiz')}
        className="w-full text-left rounded-2xl p-4 md:p-5 bg-gradient-to-r from-amber-50 to-orange-50 dark:from-amber-900/20 dark:to-orange-900/20 border border-amber-200 dark:border-amber-800 active:scale-[0.98] transition-all"
      >
        <div className="flex items-start gap-3">
          <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 flex items-center justify-center text-xl shrink-0"><Icon name="file" /></div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-1 flex-wrap">
              <h3 className="font-semibold text-gray-800 dark:text-gray-100">历年真题刷题</h3>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 dark:bg-amber-900 dark:text-amber-300 font-medium">{PAPER_YEAR_RANGE}</span>
            </div>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              共 {PAST_PAPERS.length} 题，可按年份筛选，每题标注来源场次（亚太/北美/官方/可汗）
            </p>
            <p className="text-xs text-amber-600 dark:text-amber-400 mt-1 font-medium">去刷题 →</p>
          </div>
        </div>
      </button>

      {/* Tips */}
      <div className="bg-gray-50 dark:bg-gray-800/50 rounded-xl p-4 text-xs text-gray-500 dark:text-gray-400 space-y-1">
        <p><Icon name="lightbulb" /> <strong>提示：</strong>点击任意题库卡片即可开始背诵该题库的单词</p>
        <p><Icon name="chart-up" /> 越难的题库包含越多单词，循序渐进效果更佳</p>
        <p><Icon name="refresh" /> 可以随时切换题库，已学习的单词会保留进度</p>
      </div>
    </div>
  );
}
