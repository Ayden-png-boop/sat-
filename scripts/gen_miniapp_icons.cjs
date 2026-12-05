/**
 * 从 lucide-static 生成小程序用的 PNG 图标资源 + 统一 Icon 组件。
 * 网页端用 lucide-react（SVG 组件），小程序（Taro）不能渲染 SVG 组件，
 * 因此改成同一套 Lucide 图形导出的位图，保证两端视觉一致。
 *
 * 用法：node scripts/gen_miniapp_icons.js
 */
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

const ROOT = path.resolve(__dirname, '..');
const SVG_DIR = path.join(ROOT, 'node_modules/lucide-static/icons');
const OUT_DIR = path.join(ROOT, 'miniapp/src/assets/icons');
const COMPONENT = path.join(ROOT, 'miniapp/src/components/Icon.tsx');
const PATHS_FILE = path.join(ROOT, 'miniapp/src/components/iconPaths.ts');

// 统一的语义名 -> Lucide 文件名（与网页端 src/icons.tsx 的 key 对齐，另补小程序独有语义）
const MAP = {
  // 学习
  book: 'book-open', library: 'library-big', file: 'file-text', pen: 'pen-line',
  clipboard: 'clipboard-list', notebook: 'notebook-pen', search: 'search', brain: 'brain',
  target: 'target', graduation: 'graduation-cap', chart: 'bar-chart-3', 'chart-up': 'bar-chart-3',
  type: 'type',
  // 反馈 / 状态
  check: 'check', 'check-circle': 'circle-check', x: 'x', 'x-circle': 'circle-x',
  sparkles: 'sparkles', star: 'star', alarm: 'alarm-clock', keyboard: 'keyboard',
  'skip-back': 'skip-back', pause: 'pause', 'skip-forward': 'skip-forward',
  'chevron-up': 'chevron-up', party: 'party-popper', warning: 'triangle-alert',
  help: 'circle-help', clock: 'clock', circle: 'circle', lock: 'lock', key: 'key-round',
  settings: 'settings', lightbulb: 'lightbulb', tools: 'wrench',
  // 金币 / 奖励
  coins: 'coins', gift: 'gift', crown: 'crown', trophy: 'trophy', flame: 'flame',
  // 音频 / 语音
  volume: 'volume-2', mic: 'mic', 'mic-vocal': 'mic-vocal', headphones: 'headphones',
  // 导航 / 通用
  home: 'house', gamepad: 'gamepad-2', paw: 'paw-print', users: 'users-round',
  user: 'user-round', message: 'message-circle', camera: 'camera', rocket: 'rocket',
  sun: 'sun', moon: 'moon', globe: 'globe-2', sprout: 'sprout', tree: 'tree-pine',
  flower: 'flower-2', bot: 'bot', cloud: 'cloud', stop: 'square',
  // 方向 / 操作
  'arrow-left': 'arrow-left', 'arrow-right': 'arrow-right', refresh: 'refresh-cw',
  repeat: 'repeat-2', 'rotate-ccw': 'rotate-ccw', play: 'play',
  // 宠物
  dog: 'dog', heart: 'heart', hand: 'hand', wave: 'waves', 'thumbs-up': 'thumbs-up',
  eye: 'eye', 'eye-off': 'eye-off', ear: 'ear', smile: 'smile', glasses: 'glasses',
  'shopping-bag': 'shopping-bag', dumbbell: 'dumbbell', apple: 'apple', fish: 'fish',
  cake: 'cake-slice', beef: 'beef', sushi: 'utensils-crossed', water: 'droplets',
  droplet: 'droplets', milk: 'milk', juice: 'cup-soda', drumstick: 'drumstick',
  health: 'heart-pulse', scarf: 'shirt', bow: 'gift',
};

// 色调：deep=常规深色正文；light=彩色按钮内白色；brand=主题蓝强调；success=成功绿；warn=警示橙
const TONES = {
  deep: '#334155',
  light: '#ffffff',
  brand: '#0284c7',
  success: '#16a34a',
  warn: '#d97706',
};

const SIZE = 48; // 2x 尺寸，显示时按 rpx 缩放

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const pathLines = [];
  let count = 0;

  for (const [name, file] of Object.entries(MAP)) {
    const svgPath = path.join(SVG_DIR, file + '.svg');
    if (!fs.existsSync(svgPath)) {
      console.error('MISSING SVG', name, file);
      continue;
    }
    let raw = fs.readFileSync(svgPath, 'utf8');
    raw = raw.replace(/<!--[\s\S]*?-->/g, '');
    const row = [`  '${name}': {`];
    for (const [tone, color] of Object.entries(TONES)) {
      const svg = raw.replace(/stroke="currentColor"/g, `stroke="${color}"`);
      const outName = `${name}-${tone}.png`;
      await sharp(Buffer.from(svg))
        .resize(SIZE, SIZE)
        .png({ palette: true, colours: 32, compressionLevel: 9 })
        .toFile(path.join(OUT_DIR, outName));
      row.push(`    ${tone}: require('../assets/icons/${outName}'),`);
      count++;
    }
    row.push('  },');
    pathLines.push(row.join('\n'));
  }

  fs.writeFileSync(
    PATHS_FILE,
    '// 自动生成：小程序图标资源路径（来源 Lucide，ISC 许可）\n' +
      '/* eslint-disable @typescript-eslint/no-var-requires */\n' +
      'export const ICON_PATHS: Record<string, Record<string, string>> = {\n' +
      pathLines.join('\n') +
      '\n};\n',
    'utf8',
  );

  fs.writeFileSync(
    COMPONENT,
    `/** 全站统一图标（小程序版）：与网页端同一套 Lucide 图形，导出位图供 Taro 渲染。 */
import { Image } from '@tarojs/components';
import { ICON_PATHS } from './iconPaths';

type Tone = 'deep' | 'light' | 'brand' | 'success' | 'warn';

interface IconProps {
  name: string;
  size?: number;          // rpx
  tone?: Tone;
  className?: string;
}

export default function Icon({ name, size = 32, tone = 'deep', className = '' }: IconProps) {
  const variants = ICON_PATHS[name] || ICON_PATHS.help;
  const src = variants[tone] || variants.deep;
  return (
    <Image
      className={\`mini-icon \${className}\`}
      src={src}
      style={{ width: \`\${size}rpx\`, height: \`\${size}rpx\` }}
      mode='aspectFit'
    />
  );
}
`,
    'utf8',
  );

  console.log(`generated ${count} png files for ${Object.keys(MAP).length} icons`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
