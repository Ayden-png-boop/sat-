// 全站统一图标：Lucide（ISC 许可，24 网格、2px 线性描边）
// 用法：<Icon name="book" className="text-lg" />
// 默认 size="1em"，因此图标会继承所在文字的尺寸与颜色。
import {
  Apple, ArrowLeft, ArrowRight, BarChart3, Beef, BookOpen, Bot, Brain,
  CakeSlice, Camera, Check, CheckCircle2, Circle, CircleHelp, ClipboardList,
  Clock, Coins, Crown, CupSoda, Dog, Droplets, Drumstick, Dumbbell, Ear,
  Eye, EyeOff, FileText, Fish, Flame, Flower2, Gamepad2, Gift, Glasses,
  Globe2, GraduationCap, Hand, Headphones, Heart, House, KeyRound, LibraryBig, Lightbulb,
  Lock, MessageCircle, Mic, MicVocal, Milk, Moon, NotebookPen, PartyPopper,
  PawPrint, PenLine, Play, Repeat2, RefreshCw, Rocket, RotateCcw, Search,
  Settings, ShoppingBag, Smile, Sparkles, Sprout, Star, Sun, Target, ThumbsUp,
  TreePine, TriangleAlert, Trophy, Type, UserRound, UsersRound,
  UtensilsCrossed, Volume2, Waves, X, XCircle, AlarmClock, Keyboard,
  SkipBack, Pause, SkipForward, ChevronUp,
  type LucideIcon,
} from 'lucide-react';

const ICONS: Record<string, LucideIcon> = {
  // 学习
  book: BookOpen,
  library: LibraryBig,
  file: FileText,
  pen: PenLine,
  clipboard: ClipboardList,
  notebook: NotebookPen,
  search: Search,
  brain: Brain,
  target: Target,
  graduation: GraduationCap,
  chart: BarChart3,
  'chart-up': BarChart3,
  type: Type,
  // 反馈 / 状态
  check: Check,
  'check-circle': CheckCircle2,
  x: X,
  'x-circle': XCircle,
  sparkles: Sparkles,
  star: Star,
  alarm: AlarmClock,
  keyboard: Keyboard,
  'skip-back': SkipBack,
  pause: Pause,
  'skip-forward': SkipForward,
  'chevron-up': ChevronUp,
  party: PartyPopper,
  warning: TriangleAlert,
  help: CircleHelp,
  clock: Clock,
  circle: Circle,
  lock: Lock,
  key: KeyRound,
  settings: Settings,
  // 金币 / 奖励
  coins: Coins,
  gift: Gift,
  crown: Crown,
  trophy: Trophy,
  flame: Flame,
  // 音频 / 语音
  volume: Volume2,
  mic: Mic,
  'mic-vocal': MicVocal,
  headphones: Headphones,
  // 导航 / 通用
  home: House,
  gamepad: Gamepad2,
  paw: PawPrint,
  users: UsersRound,
  user: UserRound,
  message: MessageCircle,
  camera: Camera,
  rocket: Rocket,
  sun: Sun,
  moon: Moon,
  globe: Globe2,
  sprout: Sprout,
  tree: TreePine,
  flower: Flower2,
  bot: Bot,
  lightbulb: Lightbulb,
  // 方向 / 操作
  'arrow-left': ArrowLeft,
  'arrow-right': ArrowRight,
  refresh: RefreshCw,
  repeat: Repeat2,
  'rotate-ccw': RotateCcw,
  play: Play,
  // 宠物
  dog: Dog,
  heart: Heart,
  hand: Hand,
  wave: Waves,
  'thumbs-up': ThumbsUp,
  eye: Eye,
  'eye-off': EyeOff,
  ear: Ear,
  smile: Smile,
  glasses: Glasses,
  'shopping-bag': ShoppingBag,
  dumbbell: Dumbbell,
  apple: Apple,
  fish: Fish,
  cake: CakeSlice,
  beef: Beef,
  sushi: UtensilsCrossed,
  water: Droplets,
  droplet: Droplets,
  milk: Milk,
  juice: CupSoda,
  drumstick: Drumstick,
};

export type IconProps = {
  name: string;
  size?: number | string;
  className?: string;
  strokeWidth?: number;
  onClick?: () => void;
  title?: string;
};

export function Icon({
  name,
  size = '1em',
  className = '',
  strokeWidth = 2,
  onClick,
  title,
}: IconProps) {
  const Component = ICONS[name] || CircleHelp;
  return (
    <Component
      size={size}
      className={className}
      strokeWidth={strokeWidth}
      onClick={onClick}
      aria-hidden={title ? undefined : true}
      aria-label={title}
    >
      {title ? <title>{title}</title> : null}
    </Component>
  );
}

export default Icon;
