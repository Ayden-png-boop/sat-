import { Page } from '../types';
import { BRAND, NAME_MEANING, INTRO_PARAGRAPHS, STORY_TITLE, STORY_PARAGRAPHS, STORY_QUOTE } from '../brand';

interface Props {
  onNavigate: (page: Page) => void;
}

export default function About({ onNavigate }: Props) {
  return (
    <div className="space-y-4 animate-fade-in">
      {/* 品牌主视觉 */}
      <div className="bg-gradient-to-br from-sky-400 via-cyan-400 to-blue-500 rounded-2xl p-6 text-white text-center shadow-sm">
        <img src={BRAND.logo} alt={BRAND.name} className="w-24 h-24 mx-auto rounded-2xl bg-white/95 p-1 shadow-lg" />
        <h1 className="text-2xl font-bold mt-3 tracking-wide">{BRAND.name}</h1>
        <p className="text-sm text-white/90 mt-1">AI 背单词小程序 · {BRAND.tagline}</p>
        <div className="mt-3 inline-flex items-center gap-2 bg-white/20 rounded-full px-3 py-1 text-xs">
          <span>👦 {BRAND.authorAge} 岁少年开发者 {BRAND.author} 出品</span>
        </div>
      </div>

      {/* Slogan */}
      <div className="bg-white dark:bg-gray-800 rounded-2xl p-5 shadow-sm">
        <h2 className="font-semibold text-gray-800 dark:text-gray-100 flex items-center gap-2"><span>✨</span> Slogan</h2>
        <div className="mt-3 space-y-2">
          <div className="bg-sky-50 dark:bg-sky-900/20 rounded-xl p-3">
            <p className="text-base font-semibold text-sky-700 dark:text-sky-300">{BRAND.sloganEn}</p>
            <p className="text-sm text-sky-600/80 dark:text-sky-400/80 mt-0.5">{BRAND.sloganZh}</p>
          </div>
          <div className="bg-amber-50 dark:bg-amber-900/20 rounded-xl p-3">
            <p className="text-base font-semibold text-amber-700 dark:text-amber-300">{BRAND.sloganAlt}</p>
          </div>
        </div>
      </div>

      {/* 名字寓意 */}
      <div className="bg-white dark:bg-gray-800 rounded-2xl p-5 shadow-sm">
        <h2 className="font-semibold text-gray-800 dark:text-gray-100 flex items-center gap-2"><span>🔤</span> 名字的寓意</h2>
        <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">Play-Word（玩单词） &amp; Play-World（玩世界），是一句谐音双关。</p>
        <div className="mt-3 space-y-2">
          {NAME_MEANING.map(item => (
            <div key={item.title} className="flex gap-3 bg-gray-50 dark:bg-gray-700/40 rounded-xl p-3">
              <span className="text-2xl shrink-0">{item.icon}</span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-gray-800 dark:text-gray-100">{item.title}</p>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5 leading-relaxed">{item.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 首页简短介绍 */}
      <div className="bg-white dark:bg-gray-800 rounded-2xl p-5 shadow-sm">
        <h2 className="font-semibold text-gray-800 dark:text-gray-100 flex items-center gap-2"><span>📖</span> 小小开发者的话</h2>
        <div className="mt-3 space-y-2.5">
          {INTRO_PARAGRAPHS.map((p, i) => (
            <p key={i} className={`text-sm leading-relaxed ${i === 0 || i === 2 ? 'font-semibold text-gray-800 dark:text-gray-100' : 'text-gray-600 dark:text-gray-300'}`}>
              {p}
            </p>
          ))}
        </div>
      </div>

      {/* 完整品牌故事 */}
      <div className="bg-white dark:bg-gray-800 rounded-2xl p-5 shadow-sm">
        <h2 className="font-semibold text-gray-800 dark:text-gray-100 flex items-center gap-2"><span>🌱</span> 品牌故事</h2>
        <h3 className="text-sm font-semibold text-primary-600 dark:text-primary-400 mt-3">{STORY_TITLE}</h3>
        <div className="mt-3 space-y-3">
          {STORY_PARAGRAPHS.map((p, i) => (
            <p key={i} className="text-sm text-gray-600 dark:text-gray-300 leading-relaxed">{p}</p>
          ))}
        </div>
        <div className="mt-4 border-l-4 border-amber-400 bg-amber-50 dark:bg-amber-900/20 rounded-r-xl p-3">
          <p className="text-sm text-amber-800 dark:text-amber-200 leading-relaxed">“{STORY_QUOTE}”</p>
          <p className="text-xs text-amber-600/80 dark:text-amber-400/80 mt-1.5">—— {BRAND.author}，{BRAND.authorAge} 岁</p>
        </div>
      </div>

      {/* 功能一览 */}
      <div className="bg-white dark:bg-gray-800 rounded-2xl p-5 shadow-sm">
        <h2 className="font-semibold text-gray-800 dark:text-gray-100 flex items-center gap-2"><span>🚀</span> 能做什么</h2>
        <div className="grid grid-cols-2 gap-2 mt-3 text-xs">
          {[
            { icon: '📚', label: '分难度词库' },
            { icon: '📄', label: '近三十年真题' },
            { icon: '✍️', label: '四种题型刷题' },
            { icon: '📝', label: '错题本复习' },
            { icon: '🐾', label: '像素宠物陪伴' },
            { icon: '🎧', label: '听力跟读' },
          ].map(f => (
            <div key={f.label} className="flex items-center gap-2 bg-gray-50 dark:bg-gray-700/40 rounded-xl px-3 py-2.5">
              <span className="text-lg">{f.icon}</span>
              <span className="text-gray-700 dark:text-gray-200">{f.label}</span>
            </div>
          ))}
        </div>
      </div>

      {/* 页脚情怀短句 */}
      <div className="text-center py-6">
        <p className="text-sm text-gray-500 dark:text-gray-400">{BRAND.footerWords}</p>
        <p className="text-[11px] text-gray-400 dark:text-gray-500 mt-1">{BRAND.name} · {BRAND.tagline}</p>
      </div>

      <button
        onClick={() => onNavigate('home')}
        className="w-full py-3 bg-primary-500 hover:bg-primary-600 text-white rounded-xl font-medium transition-colors"
      >
        返回首页开始学习
      </button>
    </div>
  );
}
