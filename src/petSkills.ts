import { User, Pet } from './types';
import { satWords } from './data';
import { WORD_EXTRAS } from './wordExtras';

export interface PetSkill {
  id: string;
  name: string;
  desc: string;
  requiredMastered: number;
  cost: number;
  icon: string;
}

/** 掌握度按 SRS level >= 4 计算，技能既要花金币也要真学会 */
export const PET_SKILLS: PetSkill[] = [
  { id: 'root-eye', name: '词根之眼', desc: '复习时提前看到词根线索', requiredMastered: 10, cost: 20, icon: 'search' },
  { id: 'collocation-lens', name: '搭配放大镜', desc: '复习时提前看到常见搭配', requiredMastered: 25, cost: 40, icon: 'book' },
  { id: 'synonym-radar', name: '近义雷达', desc: '复习时提示一个容易混的近义词', requiredMastered: 50, cost: 60, icon: 'sparkles' },
];

export function masteredCount(user: User): number {
  return Object.values(user.wordMemory || {}).filter(m => (m?.level ?? 0) >= 4).length;
}

export function skillStatus(user: User, skill: PetSkill): 'locked' | 'ready' | 'owned' {
  if ((user.pet?.skills || []).includes(skill.id)) return 'owned';
  return masteredCount(user) >= skill.requiredMastered ? 'ready' : 'locked';
}

export function unlockSkill(user: User, skill: PetSkill): User | null {
  if (skillStatus(user, skill) !== 'ready' || user.coins < skill.cost || !user.pet) return null;
  const pet: Pet = { ...user.pet, skills: [...(user.pet.skills || []), skill.id] };
  return { ...user, coins: user.coins - skill.cost, pet };
}

/** 近义雷达：同词族里找一个最容易混的词 */
export function synonymHint(wordId: number): string | null {
  const roots = WORD_EXTRAS[String(wordId)]?.root || [];
  if (roots.length === 0) return null;
  const hit = Object.entries(WORD_EXTRAS).find(([id, e]) =>
    Number(id) !== wordId && e.root.some(r => roots.includes(r)),
  );
  if (!hit) return null;
  return satWords.find(w => w.id === Number(hit[0]))?.word || null;
}
