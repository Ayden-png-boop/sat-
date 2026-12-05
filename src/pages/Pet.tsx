import { useState } from 'react';
import { User, Pet } from '../types';
import { SPRITES, SPRITE_SIZE, RENDER_BASE } from '../petSprites';
import { PET_SKILLS, masteredCount, skillStatus, unlockSkill } from '../petSkills';
import { assetUrl } from '../assetUrl';
import { Icon } from '../icons';


interface Props {
  user: User;
  updateUser: (u: User) => void;
}

const PET_TYPES = [
  { type: 'cat', name: '小猫', cost: 0, color: '#F59E0B', earColor: '#D97706' },
  { type: 'dog', name: '小狗', cost: 0, color: '#92400E', earColor: '#78350F' },
  { type: 'rabbit', name: '小兔', cost: 50, color: '#F9A8D4', earColor: '#F472B6' },
  { type: 'hamster', name: '仓鼠', cost: 50, color: '#FCD34D', earColor: '#F59E0B' },
  { type: 'panda', name: '熊猫', cost: 100, color: '#F3F4F6', earColor: '#1F2937' },
  { type: 'fox', name: '狐狸', cost: 100, color: '#EA580C', earColor: '#C2410C' },
];

const FOODS = [
  { id: 'apple', name: '苹果', emoji: 'apple', cost: 5, hunger: 10, affection: 2 },
  { id: 'fish', name: '小鱼干', emoji: 'fish', cost: 10, hunger: 20, affection: 5 },
  { id: 'cake', name: '蛋糕', emoji: 'cake', cost: 15, hunger: 30, affection: 8 },
  { id: 'steak', name: '牛排', emoji: 'beef', cost: 25, hunger: 45, affection: 12 },
  { id: 'sushi', name: '寿司', emoji: 'sushi', cost: 30, hunger: 50, affection: 15 },
];

const DRINKS = [
  { id: 'water', name: '清水', emoji: 'water', cost: 3, thirst: 15, affection: 2 },
  { id: 'milk', name: '牛奶', emoji: 'milk', cost: 8, thirst: 25, affection: 5 },
  { id: 'juice', name: '果汁', emoji: 'juice', cost: 12, thirst: 35, affection: 8 },
  { id: 'smoothie', name: '奶昔', emoji: 'juice', cost: 18, thirst: 45, affection: 12 },
];

const ENVIRONMENTS = [
  { id: 'sunny', name: '晴天', skyFrom: '#87CEEB', skyTo: '#E0F2FE', sun: true, cost: 0 },
  { id: 'cloudy', name: '多云', skyFrom: '#93C5FD', skyTo: '#E5E7EB', sun: true, cost: 10 },
  { id: 'sunset', name: '黄昏', skyFrom: '#F97316', skyTo: '#FDE68A', sun: true, cost: 20 },
  { id: 'rainbow', name: '彩虹', skyFrom: '#60A5FA', skyTo: '#A78BFA', sun: true, cost: 50 },
  { id: 'rainy', name: '雨天', skyFrom: '#64748B', skyTo: '#94A3B8', sun: false, cost: 35 },
  { id: 'night', name: '星空', skyFrom: '#1E1B4B', skyTo: '#312E81', sun: false, cost: 40 },
  { id: 'snowy', name: '雪天', skyFrom: '#CBD5E1', skyTo: '#F1F5F9', sun: false, cost: 30 },
];

const getAffectionThreshold = (level: number) => {
  if (level >= 5) return Infinity;
  return 200 + (level - 1) * 50;
};

// Pixel art rendering helper: SPRITE_SIZE grid rendered on the RENDER_BASE (512) canvas
const renderPixels = (sprite: number[][], palette: Record<number, string>) => {
  const px = RENDER_BASE / SPRITE_SIZE;
  return sprite.flatMap((row, y) =>
    row.map((c, x) => c > 0 ? (
      <rect key={`${y}-${x}`} x={x * px} y={y * px} width={px + 0.5} height={px + 0.5} fill={palette[c]} />
    ) : null)
  ).filter(Boolean);
};

// 精细像素宠物数据（32x32 网格，512 基准渲染）已迁移至 src/petSprites.ts

// 使用真实渲染图的宠物类型（替代像素精灵）
const PET_IMAGES: Record<string, string> = {
  cat: assetUrl('pets/cat.png'),
  dog: assetUrl('pets/dog.png'),
};

// Pixel Art Pet Component - 32x32 pixel grid rendered on a 512x512 base for crisp details
function PetAvatar({ type, size = 120, mood = 'happy' }: { type: string; size?: number; mood?: string }) {
  const img = PET_IMAGES[type];
  if (img) {
    return (
      <div className="relative" style={{ width: size, height: size }}>
        <img src={img} alt={type} draggable={false}
          className="w-full h-full object-contain select-none" style={{ filter: 'drop-shadow(0 4px 6px rgba(0,0,0,0.2))' }} />
        {mood === 'happy' && (
          <div className="absolute -top-1 -right-1 text-sm animate-bounce"><Icon name="heart" /></div>
        )}
      </div>
    );
  }

  const data = SPRITES[type];
  if (!data) return null;

  return (
    <div className="relative" style={{ width: size, height: size, imageRendering: 'pixelated' }}>
      <svg viewBox={`0 0 ${RENDER_BASE} ${RENDER_BASE}`} width={size} height={size} style={{ imageRendering: 'pixelated' }}>
        {renderPixels(data.sprite, data.palette)}
      </svg>
      {mood === 'happy' && (
        <div className="absolute -top-1 -right-1 text-sm animate-bounce"><Icon name="heart" /></div>
      )}
    </div>
  );
}

// 院子背景图：每个环境一张完整场景图（AI 基于晴天图生成的对应天气版本）
const YARD_IMAGES: Record<string, string> = {
  sunny: assetUrl('yard-sunny.jpg'),
  cloudy: assetUrl('yard-cloudy.jpg'),
  sunset: assetUrl('yard-sunset.jpg'),
  rainbow: assetUrl('yard-rainbow.jpg'),
  rainy: assetUrl('yard-rainy.jpg'),
  night: assetUrl('yard-night.jpg'),
  snowy: assetUrl('yard-snowy.jpg'),
};

// Yard Scene Component —— 每个环境一张场景图，切换时淡入淡出
function YardScene({ pet, env, onPetClick }: { pet: Pet; env: typeof ENVIRONMENTS[0]; onPetClick: () => void }) {
  const mood = pet.level >= 4 ? 'happy' : pet.level >= 3 ? 'neutral' : pet.level >= 2 ? 'neutral' : 'sad';

  return (
    <div className="relative w-full rounded-2xl overflow-hidden" style={{ height: 400 }}>
      {/* 背景图片：所有场景图叠放，切换环境时淡入淡出 */}
      {Array.from(new Set(Object.values(YARD_IMAGES))).map(src => (
        <img key={src} src={src} alt="院子背景" draggable={false}
          className="absolute inset-0 w-full h-full object-cover select-none transition-opacity duration-700"
          style={{ opacity: (YARD_IMAGES[env.id] || YARD_IMAGES.sunny) === src ? 1 : 0 }} />
      ))}

      {/* 宠物 - 站在草地上，带地面阴影 */}
      <div className="absolute left-1/2 -translate-x-1/2" style={{ bottom: 16 }}>
        <div className="cursor-pointer transition-transform hover:scale-110 active:scale-95" onClick={onPetClick}>
          <PetAvatar type={pet.type} size={110} mood={mood} />
        </div>
        {/* Ground shadow under the paws */}
        <div className="mx-auto" style={{ width: 72, height: 12, marginTop: -6, borderRadius: '50%', background: 'radial-gradient(ellipse, rgba(0,0,0,0.32) 0%, rgba(0,0,0,0) 72%)' }} />
        {/* Name tag */}
        <div className="text-center mt-1">
          <span className="bg-white/90 dark:bg-gray-800/90 px-2 py-0.5 rounded-full text-xs font-medium text-gray-700 dark:text-gray-200 shadow-sm">
            {pet.name}
          </span>
        </div>
      </div>

      {/* 地面装饰 */}
      {pet.decorations.includes('flower') && (
        <div className="absolute right-24" style={{ bottom: 88 }}>
          <div className="text-2xl"><Icon name="flower" /></div>
        </div>
      )}
    </div>
  );
}

export default function PetPage({ user, updateUser }: Props) {
  const [showSelect, setShowSelect] = useState(false);
  const [showNameInput, setShowNameInput] = useState(false);
  const [selectedType, setSelectedType] = useState('');
  const [petName, setPetName] = useState('');
  const [interaction, setInteraction] = useState<string | null>(null);
  const [panel, setPanel] = useState<'none' | 'food' | 'drink' | 'shop'>('none');

  const pet = user.pet;

  const showMsg = (msg: string) => {
    setInteraction(msg);
    setTimeout(() => setInteraction(null), 2500);
  };

  const createPet = (type: string, name: string) => {
    const newPet: Pet = {
      type, name, level: 1, exp: 0,
      hunger: 50, thirst: 50, happiness: 50, affection: 0, health: 100,
      lastFed: new Date().toISOString(), lastDrank: new Date().toISOString(),
      lastOnline: new Date().toISOString(), lastInteracted: '', decorations: [],
      home: 'basic', environment: 'sunny', consecutiveDays: 1, status: 'healthy',
    };
    updateUser({ ...user, pet: newPet });
    setShowSelect(false);
    setShowNameInput(false);
    setPetName('');
  };

  const feedPet = (food: typeof FOODS[0]) => {
    if (!pet || user.coins < food.cost) return;
    const newPet = {
      ...pet,
      hunger: Math.min(100, pet.hunger + food.hunger),
      affection: pet.affection + food.affection,
      happiness: Math.min(100, pet.happiness + 3),
      lastFed: new Date().toISOString(), lastOnline: new Date().toISOString(),
    };
    newPet.exp += 5;
    checkLevelUp(newPet);
    updateUser({ ...user, coins: user.coins - food.cost, pet: newPet });
    showMsg(`${food.emoji} 喂了${food.name}！饱食+${food.hunger} 好感+${food.affection}`);
  };

  const giveDrink = (drink: typeof DRINKS[0]) => {
    if (!pet || user.coins < drink.cost) return;
    const newPet = {
      ...pet,
      thirst: Math.min(100, pet.thirst + drink.thirst),
      affection: pet.affection + drink.affection,
      happiness: Math.min(100, pet.happiness + 2),
      lastDrank: new Date().toISOString(), lastOnline: new Date().toISOString(),
    };
    newPet.exp += 3;
    checkLevelUp(newPet);
    updateUser({ ...user, coins: user.coins - drink.cost, pet: newPet });
    showMsg(`${drink.emoji} 喝了${drink.name}！解渴+${drink.thirst} 好感+${drink.affection}`);
  };

  const today = new Date().toDateString();
  const canInteract = !pet || pet.lastInteracted !== today;

  const petAnimal = () => {
    if (!pet || !canInteract) return;
    const newPet = {
      ...pet,
      affection: pet.affection + 10,
      happiness: Math.min(100, pet.happiness + 8),
      lastOnline: new Date().toISOString(),
      lastInteracted: today,
    };
    checkLevelUp(newPet);
    updateUser({ ...user, pet: newPet });
    showMsg('摸摸头~ 好感+10 (今日已互动)');
  };

  const buyDecoration = (id: string, cost: number) => {
    if (!pet || user.coins < cost || pet.decorations.includes(id)) return;
    updateUser({ ...user, coins: user.coins - cost, pet: { ...pet, decorations: [...pet.decorations, id] } });
    showMsg('购买装饰品成功！');
  };

  const changeEnv = (envId: string, cost: number) => {
    if (!pet || pet.environment === envId) return;
    const owned = pet.ownedEnvs || ['sunny'];
    // 已拥有：免费切换
    if (owned.includes(envId)) {
      updateUser({ ...user, pet: { ...pet, environment: envId } });
      showMsg('环境已切换！');
      return;
    }
    // 未拥有：先购买再切换
    if (user.coins < cost) {
      showMsg(`金币不足，还需 ${cost - user.coins} 金币`);
      return;
    }
    updateUser({ ...user, coins: user.coins - cost, pet: { ...pet, environment: envId, ownedEnvs: [...owned, envId] } });
    showMsg('环境购买成功，已切换！');
  };

  // No pet
  if (!pet) {
    if (showSelect) {
      return (
        <div className="space-y-4 animate-fade-in">
          <h2 className="text-lg font-bold text-gray-700 dark:text-gray-200">选择你的宠物</h2>
          {showNameInput ? (
            <div className="bg-white dark:bg-gray-800 rounded-2xl p-6 shadow-sm space-y-4">
              <div className="text-center">
                <PetAvatar type={selectedType} size={100} mood="happy" />
                <p className="mt-2 font-medium text-gray-600 dark:text-gray-300">{PET_TYPES.find(p => p.type === selectedType)?.name}</p>
              </div>
              <input
                type="text" value={petName} onChange={e => setPetName(e.target.value)}
                placeholder="给它取个名字吧~" maxLength={10}
                className="w-full px-4 py-3 rounded-xl border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-700 dark:text-gray-200 outline-none focus:border-primary-400"
              />
              <div className="flex gap-2">
                <button onClick={() => setShowNameInput(false)}
                  className="flex-1 py-2.5 bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 rounded-xl font-medium">
                  返回
                </button>
                <button onClick={() => petName.trim() && createPet(selectedType, petName.trim())}
                  className="flex-1 py-2.5 bg-primary-500 text-white rounded-xl font-medium disabled:opacity-50"
                  disabled={!petName.trim()}>
                  确认领养
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
              {PET_TYPES.map(p => (
                <button key={p.type}
                  onClick={() => { setSelectedType(p.type); setShowNameInput(true); }}
                  className="bg-white dark:bg-gray-800 rounded-2xl p-5 text-center shadow-sm hover:shadow-md transition-all active:scale-[0.97]">
                  <PetAvatar type={p.type} size={70} mood="happy" />
                  <p className="font-medium text-gray-700 dark:text-gray-200 mt-2">{p.name}</p>
                  {p.cost > 0 && <p className="text-xs text-yellow-500 mt-0.5"><Icon name="coins" /> {p.cost}</p>}
                  {p.cost === 0 && <p className="text-xs text-green-500 mt-0.5">免费</p>}
                </button>
              ))}
            </div>
          )}
          {!showNameInput && <button onClick={() => setShowSelect(false)} className="text-sm text-gray-500 hover:text-gray-700">← 返回</button>}
        </div>
      );
    }

    return (
      <div className="text-center py-16 animate-fade-in">
        <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-lg p-8 max-w-sm mx-auto">
          <PetAvatar type="cat" size={100} mood="happy" />
          <h2 className="text-xl font-bold text-gray-700 dark:text-gray-200 mt-4 mb-2">你还没有宠物</h2>
          <p className="text-gray-500 dark:text-gray-400 mb-6 text-sm">选择一个小宠物来陪伴你学习吧！</p>
          <button onClick={() => setShowSelect(true)}
            className="px-8 py-3 bg-primary-500 hover:bg-primary-600 text-white rounded-xl font-medium transition-colors">
            去领养
          </button>
        </div>
      </div>
    );
  }

  const env = ENVIRONMENTS.find(e => e.id === pet.environment) || ENVIRONMENTS[0];
  const moodLabel = pet.affection >= 80 ? '非常开心' : pet.affection >= 50 ? '心情不错' : pet.affection >= 30 ? '一般般' : '不太开心';
  const moodColor = pet.affection >= 80 ? 'text-pink-500' : pet.affection >= 50 ? 'text-green-500' : pet.affection >= 30 ? 'text-yellow-500' : 'text-gray-400';

  return (
    <div className="space-y-4 animate-fade-in">
      {/* Yard Scene */}
      <div className="relative">
        <YardScene pet={pet} env={env} onPetClick={petAnimal} />

        {/* Interaction Toast */}
        {interaction && (
          <div className="absolute top-4 left-1/2 -translate-x-1/2 z-10 bg-white/95 dark:bg-gray-800/95 px-4 py-2 rounded-full shadow-lg text-sm font-medium text-gray-700 dark:text-gray-200 animate-fade-in whitespace-nowrap">
            {interaction}
          </div>
        )}
      </div>

      {/* Pet Info Bar */}
      <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm p-4">
        <div className="flex items-center justify-between mb-3">
          <div>
            <span className="font-bold text-gray-700 dark:text-gray-200">{pet.name}</span>
            <span className={`ml-2 text-xs ${moodColor}`}>{moodLabel}</span>
          </div>
          <span className="text-xs bg-gray-100 dark:bg-gray-700 text-gray-500 dark:text-gray-400 px-2 py-1 rounded-full">
            Lv.{pet.level}
          </span>
        </div>

        {/* Affection Progress to Next Level */}
        <div className="mb-3">
          {(() => {
            const prev = pet.level <= 1 ? 0 : getAffectionThreshold(pet.level - 1);
            const curr = getAffectionThreshold(pet.level);
            const pct = pet.level >= 5 ? 100 : Math.min(100, ((pet.affection - prev) / (curr - prev)) * 100);
            return (
              <>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs text-pink-500 font-medium"><Icon name="heart" /> 好感值升级进度</span>
                  <span className="text-xs text-gray-400">
                    {pet.level >= 5 ? '满级' : `${pet.affection} / ${curr}`}
                  </span>
                </div>
                <div className="w-full bg-gray-100 dark:bg-gray-700 rounded-full h-2.5">
                  <div className="bg-gradient-to-r from-pink-400 to-rose-500 rounded-full h-2.5 transition-all duration-500" style={{ width: `${pct}%` }} />
                </div>
                {pet.level < 5 && (
                  <p className="text-[10px] text-gray-400 mt-0.5">
                    距离 Lv.{pet.level + 1} 还需 {Math.max(0, curr - pet.affection)} 好感值
                  </p>
                )}
              </>
            );
          })()}
        </div>

        {/* Status Bars */}
        <div className="grid grid-cols-4 gap-2">
          <div>
            <div className="flex items-center justify-between mb-0.5">
              <span className="text-[10px] text-gray-400"><Icon name="drumstick" /> 饱食</span>
              <span className="text-[10px] text-gray-400">{pet.hunger}</span>
            </div>
            <div className="w-full bg-gray-100 dark:bg-gray-700 rounded-full h-1.5">
              <div className="bg-orange-400 rounded-full h-1.5 transition-all duration-500" style={{ width: `${pet.hunger}%` }} />
            </div>
          </div>
          <div>
            <div className="flex items-center justify-between mb-0.5">
              <span className="text-[10px] text-gray-400"><Icon name="water" /> 水分</span>
              <span className="text-[10px] text-gray-400">{pet.thirst}</span>
            </div>
            <div className="w-full bg-gray-100 dark:bg-gray-700 rounded-full h-1.5">
              <div className="bg-blue-400 rounded-full h-1.5 transition-all duration-500" style={{ width: `${pet.thirst}%` }} />
            </div>
          </div>
          <div>
            <div className="flex items-center justify-between mb-0.5">
              <span className="text-[10px] text-gray-400"><Icon name="smile" /> 心情</span>
              <span className="text-[10px] text-gray-400">{pet.happiness}</span>
            </div>
            <div className="w-full bg-gray-100 dark:bg-gray-700 rounded-full h-1.5">
              <div className="bg-yellow-400 rounded-full h-1.5 transition-all duration-500" style={{ width: `${pet.happiness}%` }} />
            </div>
          </div>
          <div>
            <div className="flex items-center justify-between mb-0.5">
              <span className="text-[10px] text-gray-400"><Icon name="heart" /> 好感</span>
              <span className="text-[10px] text-gray-400">{pet.affection}</span>
            </div>
            <div className="w-full bg-gray-100 dark:bg-gray-700 rounded-full h-1.5">
              <div className="bg-pink-400 rounded-full h-1.5 transition-all duration-500" style={{ width: `${Math.min(100, (pet.affection / getAffectionThreshold(Math.min(pet.level, 4))) * 100)}%` }} />
            </div>
          </div>
        </div>
      </div>

      {/* 陪学技能：掌握度解锁 */}
      <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm p-4">
        <div className="flex items-center justify-between mb-1">
          <h3 className="text-sm font-medium text-gray-700 dark:text-gray-200"><Icon name="sparkles" /> 陪学技能</h3>
          <span className="text-[10px] text-gray-400">掌握 {masteredCount(user)} 个词后解锁</span>
        </div>
        <p className="text-[11px] text-gray-400 mb-3">技能不只是装饰，要真学会才用得上。</p>
        <div className="space-y-2">
          {PET_SKILLS.map(skill => {
            const status = skillStatus(user, skill);
            return (
              <div key={skill.id} className="flex items-center gap-3 rounded-xl bg-gray-50 dark:bg-gray-700/40 p-3">
                <span className="text-indigo-500"><Icon name={skill.icon} /></span>
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-medium text-gray-700 dark:text-gray-200">{skill.name}</p>
                  <p className="text-[10px] text-gray-400">{skill.desc} · 需掌握 {skill.requiredMastered} 词</p>
                </div>
                {status === 'owned' ? (
                  <span className="text-[10px] text-green-600 dark:text-green-400">已解锁</span>
                ) : status === 'locked' ? (
                  <span className="text-[10px] text-gray-400">再练 {Math.max(0, skill.requiredMastered - masteredCount(user))} 词</span>
                ) : (
                  <button
                    onClick={() => { const updated = unlockSkill(user, skill); if (updated) { updateUser(updated); showMsg(`${skill.name} 解锁成功！`); } else showMsg(`金币不足，需要 ${skill.cost} 金币`); }}
                    className="text-[10px] px-2 py-1 rounded-lg bg-indigo-500 text-white shrink-0"
                  >
                    学习 · {skill.cost}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Action Buttons */}
      <div className="grid grid-cols-4 gap-2">
        <button onClick={() => setPanel(panel === 'food' ? 'none' : 'food')}
          className={`py-3 rounded-xl text-sm font-medium transition-all active:scale-[0.96] ${
            panel === 'food' ? 'bg-orange-500 text-white shadow-md' : 'bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-300 shadow-sm'
          }`}>
          <Icon name="drumstick" /> 喂食
        </button>
        <button onClick={() => setPanel(panel === 'drink' ? 'none' : 'drink')}
          className={`py-3 rounded-xl text-sm font-medium transition-all active:scale-[0.96] ${
            panel === 'drink' ? 'bg-blue-500 text-white shadow-md' : 'bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-300 shadow-sm'
          }`}>
          <Icon name="water" /> 喂水
        </button>
        <button onClick={petAnimal} disabled={!canInteract}
          className={`py-3 rounded-xl text-sm font-medium shadow-sm active:scale-[0.96] transition-all ${
            !canInteract ? 'bg-gray-200 dark:bg-gray-700 text-gray-400 dark:text-gray-500 cursor-not-allowed' : 'bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-300'
          }`}>
          <Icon name="hand" /> {!canInteract ? '已互动' : '互动'}
        </button>
        <button onClick={() => setPanel(panel === 'shop' ? 'none' : 'shop')}
          className={`py-3 rounded-xl text-sm font-medium transition-all active:scale-[0.96] ${
            panel === 'shop' ? 'bg-purple-500 text-white shadow-md' : 'bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-300 shadow-sm'
          }`}>
          <Icon name="shopping-bag" /> 商店
        </button>
      </div>

      {/* Panels */}
      {panel === 'food' && (
        <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm p-4 animate-fade-in">
          <h3 className="font-semibold text-gray-700 dark:text-gray-200 mb-3 text-sm">选择食物</h3>
          <div className="space-y-2">
            {FOODS.map(f => (
              <button key={f.id} onClick={() => feedPet(f)} disabled={user.coins < f.cost}
                className="w-full flex items-center gap-3 p-3 rounded-xl bg-orange-50 dark:bg-orange-900/20 hover:bg-orange-100 dark:hover:bg-orange-900/30 transition-colors disabled:opacity-40 active:scale-[0.98]">
                <span className="text-2xl">{f.emoji}</span>
                <div className="flex-1 text-left">
                  <p className="text-sm font-medium text-gray-700 dark:text-gray-200">{f.name}</p>
                  <p className="text-[11px] text-gray-400">饱食+{f.hunger} · 好感+{f.affection}</p>
                </div>
                <span className="text-xs font-medium text-yellow-600 dark:text-yellow-400 bg-yellow-100 dark:bg-yellow-900/40 px-2 py-1 rounded-full"><Icon name="coins" />{f.cost}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {panel === 'drink' && (
        <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm p-4 animate-fade-in">
          <h3 className="font-semibold text-gray-700 dark:text-gray-200 mb-3 text-sm">选择饮品</h3>
          <div className="space-y-2">
            {DRINKS.map(d => (
              <button key={d.id} onClick={() => giveDrink(d)} disabled={user.coins < d.cost}
                className="w-full flex items-center gap-3 p-3 rounded-xl bg-blue-50 dark:bg-blue-900/20 hover:bg-blue-100 dark:hover:bg-blue-900/30 transition-colors disabled:opacity-40 active:scale-[0.98]">
                <span className="text-2xl">{d.emoji}</span>
                <div className="flex-1 text-left">
                  <p className="text-sm font-medium text-gray-700 dark:text-gray-200">{d.name}</p>
                  <p className="text-[11px] text-gray-400">解渴+{d.thirst} · 好感+{d.affection}</p>
                </div>
                <span className="text-xs font-medium text-yellow-600 dark:text-yellow-400 bg-yellow-100 dark:bg-yellow-900/40 px-2 py-1 rounded-full"><Icon name="coins" />{d.cost}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {panel === 'shop' && (
        <div className="space-y-3 animate-fade-in">
          {/* Decorations */}
          <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm p-4">
            <h3 className="font-semibold text-gray-700 dark:text-gray-200 mb-3 text-sm">装饰品</h3>
            <div className="grid grid-cols-3 gap-2">
              {[
                { id: 'hat', name: '帽子', emoji: 'crown', cost: 30 },
                { id: 'bow', name: '蝴蝶结', emoji: 'gift', cost: 20 },
                { id: 'glasses', name: '眼镜', emoji: 'glasses', cost: 25 },
                { id: 'scarf', name: '围巾', emoji: 'glasses', cost: 35 },
                { id: 'crown', name: '皇冠', emoji: 'crown', cost: 80 },
                { id: 'flower', name: '花朵', emoji: 'flower', cost: 15 },
              ].map(d => (
                <button key={d.id} onClick={() => buyDecoration(d.id, d.cost)}
                  disabled={user.coins < d.cost || pet.decorations.includes(d.id)}
                  className="p-3 rounded-xl bg-purple-50 dark:bg-purple-900/20 text-center disabled:opacity-40 active:scale-[0.96] transition-all">
                  <span className="text-xl">{d.emoji}</span>
                  <p className="text-[11px] font-medium text-gray-600 dark:text-gray-300 mt-1">{d.name}</p>
                  <p className="text-[10px] text-gray-400">
                    {pet.decorations.includes(d.id) ? '已有' : `金币${d.cost}`}
                  </p>
                </button>
              ))}
            </div>
          </div>

          {/* Environments */}
          <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm p-4">
            <h3 className="font-semibold text-gray-700 dark:text-gray-200 mb-3 text-sm">院子环境</h3>
            <div className="grid grid-cols-3 gap-2">
              {ENVIRONMENTS.map(e => {
                const owned = (pet.ownedEnvs || ['sunny']).includes(e.id);
                return (
                  <button key={e.id} onClick={() => changeEnv(e.id, e.cost)}
                    disabled={pet.environment === e.id || (!owned && user.coins < e.cost)}
                    className="p-2 rounded-xl text-center disabled:opacity-40 active:scale-[0.96] transition-all"
                    style={{ background: pet.environment === e.id ? '#DBEAFE' : undefined }}>
                    <img src={YARD_IMAGES[e.id] || YARD_IMAGES.sunny} alt={e.name} draggable={false}
                      className="w-full h-12 object-cover rounded-lg mb-1.5 select-none" />
                    <p className="text-[11px] font-medium text-gray-600 dark:text-gray-300">{e.name}</p>
                    <p className="text-[10px] text-gray-400">
                      {pet.environment === e.id ? '当前' : owned ? '已拥有' : e.cost === 0 ? '免费' : `金币${e.cost}`}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function getPetStatus(pet: Pet) {
  const now = new Date();
  const lastOnline = new Date(pet.lastOnline);
  const daysDiff = Math.floor((now.getTime() - lastOnline.getTime()) / (1000 * 60 * 60 * 24));
  if (daysDiff >= 3) return 'critical';
  if (pet.hunger < 20) return 'hungry';
  if (pet.thirst < 20) return 'thirsty';
  if (pet.happiness < 30) return 'sad';
  return 'healthy';
}

function checkLevelUp(pet: Pet) {
  while (pet.level < 5 && pet.affection >= getAffectionThreshold(pet.level)) {
    pet.level += 1;
  }
  pet.status = getPetStatus(pet);
}
