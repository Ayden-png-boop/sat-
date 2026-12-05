import { useEffect, useMemo, useRef, useState } from 'react';
import { Input, Text, View } from '@tarojs/components';
import Taro from '@tarojs/taro';
import { ensureUser, updateUser, useStore } from '../../store';
import type { Pet, User } from '../../types';
import './index.css';
import Icon from '../../components/Icon';

/** 宠物：全部用 CSS 绘制（无图片素材），颜色靠 .pet--<type> 上的 CSS 变量切换 */
const PET_TYPES = [
  { type: 'cat', name: '小猫', cost: 0 },
  { type: 'dog', name: '小狗', cost: 0 },
  { type: 'rabbit', name: '小兔', cost: 50 },
  { type: 'hamster', name: '仓鼠', cost: 50 },
  { type: 'panda', name: '熊猫', cost: 100 },
  { type: 'fox', name: '狐狸', cost: 100 },
];

const PET_SKILLS = [
  { id: 'root-eye', name: '词根之眼', desc: '复习时提前看到词根', need: 10, cost: 20 },
  { id: 'collocation-lens', name: '搭配放大镜', desc: '复习时提前看到搭配', need: 25, cost: 40 },
  { id: 'synonym-radar', name: '近义雷达', desc: '复习时提示易混词', need: 50, cost: 60 },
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

const DECORATIONS = [
  { id: 'hat', name: '帽子', emoji: 'crown', cost: 30 },
  { id: 'bow', name: '蝴蝶结', emoji: 'bow', cost: 20 },
  { id: 'glasses', name: '眼镜', emoji: 'glasses', cost: 25 },
  { id: 'scarf', name: '围巾', emoji: 'scarf', cost: 35 },
  { id: 'crown', name: '皇冠', emoji: 'crown', cost: 80 },
  { id: 'flower', name: '花朵', emoji: 'flower', cost: 15 },
];

const ENVIRONMENTS = [
  { id: 'sunny', name: '晴天', cost: 0 },
  { id: 'sunset', name: '黄昏', cost: 20 },
  { id: 'rainbow', name: '彩虹', cost: 50 },
  { id: 'night', name: '星空', cost: 40 },
  { id: 'snowy', name: '雪天', cost: 30 },
];

type Panel = 'none' | 'food' | 'drink' | 'shop';

/** 升到下一级所需好感值：Lv1→2 需 200，之后每级 +50，Lv5 满级 */
function affectionGoal(level: number): number {
  if (level >= 5) return Infinity;
  return 200 + (level - 1) * 50;
}

function petStatus(pet: Pet): Pet['status'] {
  if (pet.hunger < 20) return 'hungry';
  if (pet.thirst < 20) return 'thirsty';
  if (pet.happiness < 30) return 'sad';
  return 'healthy';
}

function checkLevelUp(pet: Pet) {
  while (pet.level < 5 && pet.affection >= affectionGoal(pet.level)) pet.level += 1;
  pet.status = petStatus(pet);
}

function moodOf(pet: Pet): 'happy' | 'neutral' | 'sad' {
  if (pet.status === 'hungry' || pet.status === 'thirsty' || pet.status === 'sad') return 'sad';
  return pet.affection >= 50 ? 'happy' : 'neutral';
}

/** 纯 CSS 宠物形象：size 为整体边长（rpx），所有部位按百分比缩放 */
function PetAvatar({ type, size = 240, mood = 'happy' }: { type: string; size?: number; mood?: string }) {
  return (
    <View className={`pet pet--${type} pet--mood-${mood}`} style={{ width: `${size}rpx`, height: `${size}rpx` }}>
      <View className='pet__tail' />
      <View className='pet__body' />
      <View className='pet__paw pet__paw--left' />
      <View className='pet__paw pet__paw--right' />
      <View className='pet__ear pet__ear--left' />
      <View className='pet__ear pet__ear--right' />
      <View className='pet__head'>
        <View className='pet__patch pet__patch--left' />
        <View className='pet__patch pet__patch--right' />
        <View className='pet__eye pet__eye--left' />
        <View className='pet__eye pet__eye--right' />
        <View className='pet__blush pet__blush--left' />
        <View className='pet__blush pet__blush--right' />
        <View className='pet__muzzle'>
          <View className='pet__nose' />
          <View className='pet__mouth' />
          <View className='pet__tongue' />
        </View>
        <View className='pet__whisker pet__whisker--left' />
        <View className='pet__whisker pet__whisker--right' />
      </View>
    </View>
  );
}

/** 院子场景：天空 / 太阳月亮 / 云 / 远山 / 草地 / 树 / 小房子 / 栅栏，全部 CSS 绘制 */
function YardScene({ pet, env, onPetClick }: { pet: Pet; env: string; onPetClick: () => void }) {
  const mood = moodOf(pet);
  return (
    <View className={`yard yard--${env}`}>
      <View className='yard__sky' />
      <View className='yard__sun' />
      <View className='yard__moon' />
      <View className='yard__rainbow' />
      <View className='yard__cloud yard__cloud--1' />
      <View className='yard__cloud yard__cloud--2' />
      <View className='yard__cloud yard__cloud--3' />
      <View className='yard__hill yard__hill--far' />
      <View className='yard__hill' />
      <View className='yard__tree'>
        <View className='yard__tree-trunk' />
        <View className='yard__tree-crown' />
      </View>
      <View className='yard__house'>
        <View className='yard__house-roof' />
        <View className='yard__house-body'>
          <View className='yard__house-door' />
          <View className='yard__house-window yard__house-window--left' />
          <View className='yard__house-window yard__house-window--right' />
        </View>
      </View>
      <View className='yard__ground' />
      <View className='yard__fence'>
        <View className='yard__fence-bar' />
        <View className='yard__fence-bar' />
        <View className='yard__fence-bar' />
        <View className='yard__fence-bar' />
      </View>
      <View className='yard__pet' onClick={onPetClick}>
        <PetAvatar type={pet.type} size={200} mood={mood} />
        <View className='yard__shadow' />
        <Text className='yard__name'>{pet.name}</Text>
        {pet.decorations.includes('flower') && <Icon name="flower" size={30} className="yard__deco" />}
        {pet.decorations.includes('crown') && <Icon name="crown" size={30} className="yard__deco yard__deco--crown" />}
      </View>
    </View>
  );
}

export default function PetPage() {
  const { user } = useStore();
  const [adopting, setAdopting] = useState(false);
  const [pickedType, setPickedType] = useState('');
  const [petName, setPetName] = useState('');
  const [panel, setPanel] = useState<Panel>('none');
  const [toast, setToast] = useState('');
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const pet = user?.pet || null;
  const coins = user?.coins ?? 0;
  const mastered = Object.values(user?.wordMemory || {}).filter((m: any) => (m?.level ?? 0) >= 4).length;

  useEffect(() => () => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
  }, []);

  const showMsg = (msg: string) => {
    setToast(msg);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(''), 2400);
  };

  /** 统一的用户数据修改入口（未登录时先建本地访客账号） */
  const act = (mutator: (u: User) => void) => {
    ensureUser();
    updateUser(mutator);
  };

  const today = useMemo(() => new Date().toDateString(), []);
  const canInteract = !pet || pet.lastInteracted !== today;

  const createPet = (type: string, name: string) => {
    const meta = PET_TYPES.find((p) => p.type === type);
    if (!meta) return;
    if (coins < meta.cost) {
      showMsg('金币不足，先去背单词赚点金币吧');
      return;
    }
    act((u) => {
      const now = new Date().toISOString();
      u.coins -= meta.cost;
      u.pet = {
        type,
        name,
        level: 1,
        exp: 0,
        hunger: 50,
        thirst: 50,
        happiness: 50,
        affection: 0,
        health: 100,
        lastFed: now,
        lastDrank: now,
        lastOnline: now,
        lastInteracted: '',
        decorations: [],
        home: 'basic',
        environment: 'sunny',
        consecutiveDays: 1,
        status: 'healthy',
      };
    });
    setAdopting(false);
    setPickedType('');
    setPetName('');
    void Taro.showToast({ title: `${name} 加入啦`, icon: 'none' });
  };

  const feed = (food: (typeof FOODS)[number]) => {
    if (!pet) return;
    if (coins < food.cost) {
      showMsg('金币不足啦，先去背几个单词');
      return;
    }
    act((u) => {
      if (!u.pet) return;
      const now = new Date().toISOString();
      u.coins -= food.cost;
      u.pet.hunger = Math.min(100, u.pet.hunger + food.hunger);
      u.pet.affection += food.affection;
      u.pet.happiness = Math.min(100, u.pet.happiness + 3);
      u.pet.exp += 5;
      u.pet.lastFed = now;
      u.pet.lastOnline = now;
      checkLevelUp(u.pet);
    });
    showMsg(`喂了${food.name}！饱食 +${food.hunger} · 好感 +${food.affection}`);
  };

  const giveDrink = (drink: (typeof DRINKS)[number]) => {
    if (!pet) return;
    if (coins < drink.cost) {
      showMsg('金币不足啦，先去背几个单词');
      return;
    }
    act((u) => {
      if (!u.pet) return;
      const now = new Date().toISOString();
      u.coins -= drink.cost;
      u.pet.thirst = Math.min(100, u.pet.thirst + drink.thirst);
      u.pet.affection += drink.affection;
      u.pet.happiness = Math.min(100, u.pet.happiness + 2);
      u.pet.exp += 3;
      u.pet.lastDrank = now;
      u.pet.lastOnline = now;
      checkLevelUp(u.pet);
    });
    showMsg(`喝了${drink.name}！水分 +${drink.thirst} · 好感 +${drink.affection}`);
  };

  const petAnimal = () => {
    if (!pet) return;
    if (!canInteract) {
      showMsg('今天已经摸过啦，明天再来～');
      return;
    }
    act((u) => {
      if (!u.pet) return;
      u.pet.affection += 10;
      u.pet.happiness = Math.min(100, u.pet.happiness + 8);
      u.pet.lastInteracted = today;
      u.pet.lastOnline = new Date().toISOString();
      checkLevelUp(u.pet);
    });
    showMsg('摸摸头～ 好感 +10');
  };

  const buyDecoration = (id: string, cost: number) => {
    if (!pet) return;
    if (pet.decorations.includes(id)) return;
    if (coins < cost) {
      showMsg('金币不足，先去背单词赚金币');
      return;
    }
    act((u) => {
      if (!u.pet) return;
      u.coins -= cost;
      u.pet.decorations = [...u.pet.decorations, id];
    });
    showMsg('购买装饰品成功');
  };

  const changeEnv = (envId: string, cost: number) => {
    if (!pet) return;
    if (pet.environment === envId) return;
    if (coins < cost) {
      showMsg('金币不足，先去背单词赚金币');
      return;
    }
    act((u) => {
      if (!u.pet) return;
      u.coins -= cost;
      u.pet.environment = envId;
    });
    showMsg('院子环境已更换');
  };

  /* ── 还没有宠物 ── */
  if (!pet) {
    if (adopting) {
      const meta = PET_TYPES.find((p) => p.type === pickedType);
      return (
        <View className='page'>
          {!meta ? (
            <>
              <Text className='section-title'>选择你的宠物</Text>
              <View className='pet-grid'>
                {PET_TYPES.map((p) => (
                  <View key={p.type} className='pet-pick' onClick={() => setPickedType(p.type)}>
                    <PetAvatar type={p.type} size={180} mood='happy' />
                    <Text className='pet-pick__name'>{p.name}</Text>
                    <Text className={`pet-pick__cost ${p.cost === 0 ? 'pet-pick__cost--free' : ''}`}>
                      {p.cost === 0 ? '免费' : `${p.cost}`}
                    </Text>
                  </View>
                ))}
              </View>
              <View className='btn btn-plain' style={{ marginTop: '20rpx' }} onClick={() => setAdopting(false)}>
                返回
              </View>
            </>
          ) : (
            <>
              <Text className='section-title'>给它取个名字</Text>
              <View className='card adopt-card'>
                <PetAvatar type={meta.type} size={240} mood='happy' />
                <Text className='adopt-card__name'>{meta.name}</Text>
                <Text className='adopt-card__cost'>
                  {meta.cost === 0 ? '免费领养' : `领养需要 ${meta.cost}（当前 ${coins}）`}
                </Text>
                <Input
                  className='adopt-card__input'
                  value={petName}
                  maxlength={10}
                  placeholder='比如：小柚子'
                  onInput={(e) => setPetName(e.detail.value)}
                />
                <View className='row' style={{ marginTop: '20rpx' }}>
                  <View className='btn btn-plain flex-1' onClick={() => setPickedType('')}>
                    返回
                  </View>
                  <View
                    className='btn btn-primary flex-1'
                    style={{ marginLeft: '20rpx' }}
                    onClick={() => {
                      const name = petName.trim();
                      if (!name) {
                        showMsg('先给它取个名字吧～');
                        return;
                      }
                      createPet(meta.type, name);
                    }}
                  >
                    确认领养
                  </View>
                </View>
              </View>
            </>
          )}
        </View>
      );
    }

    return (
      <View className='page'>
        <View className='card empty' style={{ textAlign: 'center' }}>
          <PetAvatar type='cat' size={260} mood='happy' />
          <Text className='empty-title'>你还没有宠物</Text>
          <Text className='muted' style={{ display: 'block', marginTop: '12rpx' }}>
            领养一只小宠物，它会陪着你一起背单词：喂食、喝水、互动都能加好感，好感升级解锁新等级
          </Text>
          <View className='btn btn-amber' style={{ marginTop: '32rpx' }} onClick={() => setAdopting(true)}>
            去领养
          </View>
        </View>
      </View>
    );
  }

  /* ── 已有宠物 ── */
  const goal = affectionGoal(pet.level);
  const prevGoal = pet.level <= 1 ? 0 : affectionGoal(pet.level - 1);
  const levelPercent = pet.level >= 5
    ? 100
    : Math.min(100, Math.round(((pet.affection - prevGoal) / Math.max(1, goal - prevGoal)) * 100));
  const moodLabel = pet.affection >= 80 ? '非常开心' : pet.affection >= 50 ? '心情不错' : pet.affection >= 30 ? '一般般' : '不太开心';
  const env = ENVIRONMENTS.find((e) => e.id === pet.environment) || ENVIRONMENTS[0];

  return (
    <View className='page'>
      <View className='yard-wrap'>
        <YardScene pet={pet} env={env.id} onPetClick={petAnimal} />
        {!!toast && <View className='yard-toast'><Text>{toast}</Text></View>}
      </View>

      {/* 状态面板 */}
      <View className='card mt'>
        <View className='row-between'>
          <View className='row'>
            <Text className='pet-info__name'>{pet.name}</Text>
            <Text className='pet-info__mood'>{moodLabel}</Text>
          </View>
          <Text className='tag tag--amber'>Lv.{pet.level}</Text>
        </View>

        <View className='pet-bar mt-small'>
          <View className='row-between'>
            <View className="pet-bar__label icon-row"><Icon name="heart" size={30} /><Text className='pet-bar__label'>好感升级进度</Text></View>
            <Text className='muted'>{pet.level >= 5 ? '满级' : `${pet.affection} / ${goal}`}</Text>
          </View>
          <View className='progress' style={{ marginTop: '10rpx' }}>
            <View className='progress__bar progress__bar--heart' style={{ width: `${levelPercent}%` }} />
          </View>
          {pet.level < 5 && (
            <Text className='pet-bar__hint'>距离 Lv.{pet.level + 1} 还需 {Math.max(0, goal - pet.affection)} 好感值</Text>
          )}
        </View>

        <View className='pet-bars'>
          {[
            { key: 'hunger', label: '饱食', value: pet.hunger, color: '#fb923c' },
            { key: 'thirst', label: '水分', value: pet.thirst, color: '#38bdf8' },
            { key: 'happiness', label: '心情', value: pet.happiness, color: '#facc15' },
            { key: 'health', label: '健康', value: pet.health, color: '#4ade80' },
          ].map((bar) => (
            <View key={bar.key} className='pet-bars__item'>
              <View className='row-between'>
                <Text className='pet-bars__label'>{bar.label}</Text>
                <Text className='pet-bars__value'>{bar.value}</Text>
              </View>
              <View className='pet-bars__track'>
                <View className='pet-bars__fill' style={{ width: `${bar.value}%`, background: bar.color }} />
              </View>
            </View>
          ))}
        </View>
      </View>

      {/* 陪学技能（轻镜像：网页端解锁后这里能看到） */}
      <View className='card mt'>
        <View className='row-between'>
          <Text className='section-title' style={{ marginBottom: 0 }}>陪学技能</Text>
          <Text className='muted'>已掌握 {mastered} 词</Text>
        </View>
        {PET_SKILLS.map(s => {
          const owned = (pet.skills || []).includes(s.id);
          const ready = mastered >= s.need;
          return (
            <View className='row-between' key={s.id} style={{ marginTop: '16rpx' }}>
              <View style={{ display: 'flex', flexDirection: 'column' }}>
                <Text className='muted'>{s.name}</Text>
                <Text className='muted'>{s.desc} · 需掌握 {s.need} 词</Text>
              </View>
              {owned ? (
                <Text className='tag'>已解锁</Text>
              ) : ready ? (
                <View className='tag tag--amber' onClick={() => {
                  if (coins < s.cost) { showMsg('金币不足'); return; }
                  act((u) => {
                    if (!u.pet) return;
                    u.coins -= s.cost;
                    u.pet.skills = [...(u.pet.skills || []), s.id];
                  });
                  showMsg(`${s.name} 解锁成功`);
                }}>学习 · {s.cost}</View>
              ) : (
                <Text className='muted'>再练 {s.need - mastered} 词</Text>
              )}
            </View>
          );
        })}
      </View>

      {/* 操作按钮 */}
      <View className='actions-row'>
        {([
          { key: 'food', label: '喂食', tone: 'orange' },
          { key: 'drink', label: '喂水', tone: 'blue' },
          { key: 'shop', label: '商店', tone: 'violet' },
        ] as const).map((btn) => (
          <View
            key={btn.key}
            className={`action-chip action-chip--${btn.tone} ${panel === btn.key ? 'action-chip--on' : ''}`}
            onClick={() => setPanel(panel === btn.key ? 'none' : btn.key)}
          >
            {btn.label}
          </View>
        ))}
        <View className={`action-chip ${canInteract ? '' : 'action-chip--off'}`} onClick={petAnimal}>
          <Icon name="hand" size={30} tone="light" className="icon-inline" />{canInteract ? '互动' : '已互动'}
        </View>
      </View>

      {panel === 'food' && (
        <View className='card'>
          <Text className='section-title'>选择食物</Text>
          {FOODS.map((f) => (
            <View
              key={f.id}
              className={`shop-item ${coins < f.cost ? 'shop-item--off' : ''}`}
              onClick={() => feed(f)}
            >
              <Icon name={f.emoji} size={48} className="shop-item__icon" />
              <View className='flex-1'>
                <Text className='shop-item__name'>{f.name}</Text>
                <Text className='shop-item__desc'>饱食 +{f.hunger} · 好感 +{f.affection}</Text>
              </View>
              <View className="shop-item__cost icon-row"><Icon name="coins" size={30} /><Text className='shop-item__cost'>{f.cost}</Text></View>
            </View>
          ))}
        </View>
      )}

      {panel === 'drink' && (
        <View className='card'>
          <Text className='section-title'>选择饮品</Text>
          {DRINKS.map((d) => (
            <View
              key={d.id}
              className={`shop-item shop-item--blue ${coins < d.cost ? 'shop-item--off' : ''}`}
              onClick={() => giveDrink(d)}
            >
              <Icon name={d.emoji} size={48} className="shop-item__icon" />
              <View className='flex-1'>
                <Text className='shop-item__name'>{d.name}</Text>
                <Text className='shop-item__desc'>水分 +{d.thirst} · 好感 +{d.affection}</Text>
              </View>
              <View className="shop-item__cost icon-row"><Icon name="coins" size={30} /><Text className='shop-item__cost'>{d.cost}</Text></View>
            </View>
          ))}
        </View>
      )}

      {panel === 'shop' && (
        <>
          <View className='card'>
            <Text className='section-title'>装饰品</Text>
            <View className='deco-grid'>
              {DECORATIONS.map((d) => {
                const owned = pet.decorations.includes(d.id);
                return (
                  <View
                    key={d.id}
                    className={`deco ${owned || coins < d.cost ? 'deco--off' : ''}`}
                    onClick={() => buyDecoration(d.id, d.cost)}
                  >
                    <Icon name={d.emoji} size={48} className="deco__icon" />
                    <Text className='deco__name'>{d.name}</Text>
                    <Text className='deco__cost'>{owned ? '已有' : `${d.cost}`}</Text>
                  </View>
                );
              })}
            </View>
          </View>

          <View className='card'>
            <Text className='section-title'>院子环境</Text>
            <View className='deco-grid'>
              {ENVIRONMENTS.map((e) => {
                const current = pet.environment === e.id;
                return (
                  <View
                    key={e.id}
                    className={`deco ${current || coins < e.cost ? 'deco--off' : ''}`}
                    onClick={() => changeEnv(e.id, e.cost)}
                  >
                    <View className={`deco__swatch deco__swatch--${e.id}`} />
                    <Text className='deco__name'>{e.name}</Text>
                    <Text className='deco__cost'>{current ? '当前' : e.cost === 0 ? '免费' : `${e.cost}`}</Text>
                  </View>
                );
              })}
            </View>
          </View>
        </>
      )}

      <Text className='muted' style={{ display: 'block', textAlign: 'center', marginTop: '24rpx' }}>
        宠物形象由纯 CSS 绘制，无需任何图片资源 · 好感值靠喂食、喝水与每日互动积累
      </Text>
    </View>
  );
}
