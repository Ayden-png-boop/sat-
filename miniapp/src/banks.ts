// 题库定义：与 web 端 src/pages/QuestionBank.tsx 的 BANKS 一致，颜色改为小程序可直接使用的十六进制值
export interface WordBank {
  id: string;
  name: string;
  desc: string;
  icon: string;
  tag: string;
  colorFrom: string;
  colorTo: string;
  tagBg: string;
  tagFg: string;
}

export const BANKS: WordBank[] = [
  {
    id: 'basic',
    name: '基础保底词',
    desc: 'SAT 入门必备，夯实基础词汇',
    icon: 'sprout',
    tag: '简单',
    colorFrom: '#34d399',
    colorTo: '#22c55e',
    tagBg: '#d1fae5',
    tagFg: '#047857',
  },
  {
    id: 'core',
    name: 'SAT 高频核心词',
    desc: '考试高频出现，必须熟练掌握',
    icon: 'star',
    tag: '中等',
    colorFrom: '#60a5fa',
    colorTo: '#6366f1',
    tagBg: '#dbeafe',
    tagFg: '#1d4ed8',
  },
  {
    id: 'polysemy',
    name: '熟词僻义专项',
    desc: '常见单词的冷门含义，容易丢分',
    icon: 'search',
    tag: '中难',
    colorFrom: '#fbbf24',
    colorTo: '#f97316',
    tagBg: '#fef3c7',
    tagFg: '#b45309',
  },
  {
    id: 'academic',
    name: '学科主题词汇',
    desc: '涵盖科学、历史、文学等学科用语',
    icon: 'graduation',
    tag: '困难',
    colorFrom: '#c084fc',
    colorTo: '#8b5cf6',
    tagBg: '#ede9fe',
    tagFg: '#6d28d9',
  },
  {
    id: 'challenge',
    name: '冲刺难题词',
    desc: '高难度冲刺，挑战满分必备',
    icon: 'flame',
    tag: '极难',
    colorFrom: '#fb7185',
    colorTo: '#ef4444',
    tagBg: '#ffe4e6',
    tagFg: '#be123c',
  },
  {
    id: 'past',
    name: '历年真题词汇',
    desc: '近三十年真题中真实考查过的词，释义下直接看原题',
    icon: 'file',
    tag: '真题',
    colorFrom: '#22d3ee',
    colorTo: '#0ea5e9',
    tagBg: '#cffafe',
    tagFg: '#0e7490',
  },
];

export const DEFAULT_BANK = 'core';

export function findBank(id?: string): WordBank {
  return BANKS.find((b) => b.id === id) || BANKS.find((b) => b.id === DEFAULT_BANK) || BANKS[0];
}
