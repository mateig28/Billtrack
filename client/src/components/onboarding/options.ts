// The choices each setup screen offers.
import {
  Banknote, BriefcaseBusiness, Building2, Bus, Camera, Car, Cloud, Coins, CreditCard, Dumbbell, FileUp, Flame, GraduationCap, HandHeart, Hourglass, House, Laptop,
  Lightbulb, Music, PenLine, Plane, Repeat, Rocket, Scale, ShieldCheck, Shuffle, Smartphone, Sofa, Sparkles, Sprout, Truck, Tv, Users, Utensils, Zap,
  type LucideIcon,
} from 'lucide-react';
import type { CostKey, IncomeKey, Living, Logging, Situation, Struggle, Tone } from '@/lib/personalize';
import { TONE_NAMES } from '@/lib/personalize-copy';

type Option<T> = { value: T; icon: LucideIcon; label: string; hint?: string };

export const SITUATIONS: Option<Situation>[] = [
  { value: 'student', icon: GraduationCap, label: 'Student' },
  { value: 'part_time', icon: Hourglass, label: 'Part-time job' },
  { value: 'full_time', icon: BriefcaseBusiness, label: 'Full-time job' },
  { value: 'freelance', icon: Rocket, label: 'Freelancing or a side hustle' },
  { value: 'between', icon: Shuffle, label: 'Between things' },
];
export const HOMES: Option<Living>[] = [
  { value: 'family', icon: Users, label: 'With family' },
  { value: 'dorm', icon: Building2, label: 'In a dorm' },
  { value: 'shared', icon: Sofa, label: 'In a shared flat' },
  { value: 'own', icon: House, label: 'In my own place' },
];
export const STRUGGLES: Option<Struggle>[] = [
  { value: 'tracking', icon: PenLine, label: 'I never track anything', hint: 'One-tap logging moves to the top of Home' },
  { value: 'food', icon: Utensils, label: 'Eating out and food delivery', hint: 'Your food budgets move to the top' },
  { value: 'impulse', icon: Zap, label: 'Impulse buys', hint: 'Impulse Guard gets pinned to Home' },
  { value: 'subscriptions', icon: Repeat, label: 'Subscriptions pile up', hint: 'See what they cost you, right on Home' },
  { value: 'payday', icon: Banknote, label: 'Running out before payday', hint: 'Safe to spend leads the way' },
  { value: 'pointless', icon: Sprout, label: 'Saving feels pointless', hint: 'Future You and your goals come first' },
];
export const LOGGING: Option<Logging>[] = [
  { value: 'import', icon: FileUp, label: 'Import bank statements', hint: 'A month in one go' },
  { value: 'snap', icon: Camera, label: 'Snap receipts', hint: 'Photo in, transaction out' },
  { value: 'manual', icon: PenLine, label: 'Type it in', hint: 'Ten seconds each' },
  { value: 'mix', icon: Shuffle, label: 'A bit of everything' },
];
export const TONES: (Option<Tone> & { sample: string })[] = [
  { value: 'gentle', icon: HandHeart, label: TONE_NAMES.gentle, sample: '“You did well this week. Want to try one small thing?”' },
  { value: 'balanced', icon: Scale, label: TONE_NAMES.balanced, sample: '“Food delivery won again. Cook once, thank me later.”' },
  { value: 'brutal', icon: Flame, label: TONE_NAMES.brutal, sample: '“€53 on delivery. You own a kitchen. I checked.”' },
];
export const INCOME_ICONS: Record<IncomeKey, LucideIcon> = { family: HandHeart, part_time: Hourglass, full_time: BriefcaseBusiness, scholarship: GraduationCap, freelance: Rocket, other: Coins };
export const COST_ICONS: Record<CostKey, LucideIcon> = { rent: House, utilities: Lightbulb, phone: Smartphone, transport: Bus, music: Music, video: Tv, gym: Dumbbell, cloud: Cloud, other: CreditCard };
export const GOALS: { key: string; name: string; icon: LucideIcon; label: string }[] = [
  { key: 'emergency', name: 'Emergency fund', icon: ShieldCheck, label: 'Emergency fund' },
  { key: 'tech', name: 'New laptop', icon: Laptop, label: 'Laptop or tech' },
  { key: 'trip', name: 'Erasmus trip', icon: Plane, label: 'Trip or Erasmus' },
  { key: 'car', name: 'Driving licence', icon: Car, label: 'Licence or car' },
  { key: 'moving', name: 'Moving out', icon: Truck, label: 'Moving out' },
  { key: 'custom', name: '', icon: Sparkles, label: 'My own' },
];
export const MAX_GOALS = 3;
