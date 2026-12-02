import type { PersonalityId } from '../pet';

export interface PersonalityInfo {
  id: PersonalityId;
  name: string;
  /** Speech synthesis hints for the interaction layer. */
  voice: { rate: number; pitch: number };
}

export const PERSONALITIES: Record<PersonalityId, PersonalityInfo> = {
  'sarcastic-accountant': { id: 'sarcastic-accountant', name: 'Sarcastic Accountant', voice: { rate: 1.0, pitch: 0.9 } },
  'chaotic-goblin': { id: 'chaotic-goblin', name: 'Chaotic Goblin', voice: { rate: 1.3, pitch: 1.5 } },
  'passive-aggressive-ghost': { id: 'passive-aggressive-ghost', name: 'Passive-Aggressive Ghost', voice: { rate: 0.85, pitch: 1.2 } },
  'dramatic-victorian-demon': { id: 'dramatic-victorian-demon', name: 'Dramatic Victorian Demon', voice: { rate: 0.8, pitch: 0.6 } },
  'corporate-lich': { id: 'corporate-lich', name: 'Corporate Lich', voice: { rate: 0.95, pitch: 0.7 } },
};
