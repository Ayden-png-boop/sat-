import { User } from '../types';
import { PET_SKILLS } from '../petSkills';
import { assetUrl } from '../assetUrl';
import { Icon } from '../icons';

interface Props { user: User; event: 'idle' | 'correct' | 'wrong' | 'celebrate'; }

const MESSAGES: Record<Props['event'], string> = {
  idle: '我在这儿陪你，答错也没关系。',
  correct: '击掌！这个词记住啦。',
  wrong: '别急，再看一眼例句就好。',
  celebrate: '出师啦！我为你欢呼。',
};

export default function PetBuddy({ user, event }: Props) {
  const pet = user.pet;
  if (!pet) return null;
  const img = pet.type === 'cat' || pet.type === 'dog' ? assetUrl(`pets/${pet.type}.png`) : '';
  const skills = (pet.skills || []).map(id => PET_SKILLS.find(s => s.id === id)?.name).filter(Boolean);

  return (
    <div className="flex items-center gap-3 bg-white/80 dark:bg-gray-800/80 border border-amber-100 dark:border-amber-900/40 rounded-2xl p-3 animate-fade-in">
      <div className="w-12 h-12 rounded-full bg-amber-50 dark:bg-amber-900/30 flex items-center justify-center shrink-0 overflow-hidden">
        {img ? <img src={img} alt={pet.name} className="w-full h-full object-contain" /> : <Icon name="paw" className="text-amber-500 text-xl" />}
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-xs font-medium text-gray-700 dark:text-gray-200">{pet.name} · {MESSAGES[event]}</p>
        {skills.length > 0 && (
          <p className="text-[10px] text-gray-400 mt-0.5 truncate">已解锁：{skills.join('、')}</p>
        )}
      </div>
    </div>
  );
}
