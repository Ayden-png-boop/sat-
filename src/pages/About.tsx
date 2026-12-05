import { Page } from '../types';
import {
  BRAND,
  NAME_MEANING,
  INTRO_PARAGRAPHS,
  STORY_TITLE,
  STORY_PARAGRAPHS,
  STORY_QUOTE,
} from '../brand';
import AboutChatIntro from '../components/AboutChatIntro';
import '../about-paper.css';

interface Props {
  onNavigate: (page: Page) => void;
}

// 正文里不再写年龄；顶部名牌和自我介绍对话里保留「12 岁」
const withoutAge = (text: string) =>
  text
    .replace(/今年\s*12\s*岁\s*[，,]?/g, '')
    .replace(/12\s*岁\s*[，,]?/g, '')
    .replace(/[，,]\s*(?=[。！？])/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();

export default function About({ onNavigate }: Props) {
  return (
    <div className="about-notebook animate-fade-in">
      <div className="about-tape center" />
      <div className="about-tape left" />

      {/* 品牌主视觉 */}
      <header className="about-cover">
        <span className="about-doodle d1">✔</span>
        <span className="about-doodle d2">✎</span>
        <img className="about-logo" src={BRAND.logo} alt={BRAND.name} />
        <h1>{BRAND.name}</h1>
        <p className="tag">{BRAND.sloganEn}</p>
        <span className="about-badge">{BRAND.authorAge} 岁少年开发者 · {BRAND.author} 出品</span>
        <p className="about-cover-hint">点一下画面，听 AYDEN 亲口说 →</p>
      </header>

      {/* Slogan（原内容保留） */}
      <section className="about-section">
        <h2 className="about-sec-title"><span className="mark">✎</span> Slogan</h2>
        <div className="about-slogan-grid">
          <div className="about-slogan-item">
            <b>{BRAND.sloganEn}</b>
            <span>{BRAND.sloganZh}</span>
          </div>
          <div className="about-slogan-item">
            <b>另一句</b>
            <span>{BRAND.sloganAlt}</span>
          </div>
        </div>
      </section>

      {/* 名字寓意 */}
      <section className="about-section">
        <h2 className="about-sec-title"><span className="mark">✎</span> 名字的寓意</h2>
        <p className="about-p plain">Play-Word（玩单词） &amp; Play-World（玩世界），是一句谐音双关。</p>
        <div className="about-meaning-grid">
          {NAME_MEANING.map((item, i) => (
            <div className="about-meaning-item" key={item.title}>
              <span className="about-emoji">{i === 0 ? '🎲' : '🌍'}</span>
              <div>
                <b>{item.title}</b>
                <span>{item.desc}</span>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 自我介绍：作业本对话版 */}
      <AboutChatIntro />

      {/* 小小开发者的话（文案保留，作业本排版） */}
      <section className="about-section">
        <h2 className="about-sec-title"><span className="mark">✎</span> 小小开发者的话</h2>
        {INTRO_PARAGRAPHS.map((p, i) => (
          <p key={i} className={`about-p ${i === 0 || i === 2 ? 'strong' : ''}`}>
            {withoutAge(p)}
          </p>
        ))}
      </section>

      {/* 完整品牌故事 */}
      <section className="about-section">
        <h2 className="about-sec-title"><span className="mark">✎</span> 品牌故事</h2>
        <p className="about-p strong plain" style={{ fontSize: 15 }}>{withoutAge(STORY_TITLE)}</p>
        {STORY_PARAGRAPHS.map((p, i) => (
          <p className="about-p" key={i}>{withoutAge(p)}</p>
        ))}
        <div className="about-quote">
          <p>“{withoutAge(STORY_QUOTE)}”</p>
          <small>—— {BRAND.author}</small>
        </div>
      </section>

      {/* 功能一览 */}
      <section className="about-section">
        <h2 className="about-sec-title"><span className="mark">✎</span> 能做什么</h2>
        <div className="about-feat-grid">
          {[
            { icon: '▤', label: '分难度词库' },
            { icon: '▦', label: '近三十年真题' },
            { icon: '✎', label: '四种题型刷题' },
            { icon: '▣', label: '错题本复习' },
            { icon: '♧', label: '像素宠物陪伴' },
            { icon: '♫', label: '听力跟读' },
            { icon: '◉', label: '语音背词' },
          ].map((f) => (
            <div className="about-feat" key={f.label}>
              <i>{f.icon}</i>{f.label}
            </div>
          ))}
        </div>
      </section>

      {/* 页脚情怀短句 */}
      <div className="about-footer">
        <p className="line">{BRAND.footerWords}</p>
        <small>{BRAND.name} · {BRAND.tagline}</small>
      </div>

      <button type="button" className="about-back" onClick={() => onNavigate('home')}>
        返回首页开始学习
      </button>
    </div>
  );
}
