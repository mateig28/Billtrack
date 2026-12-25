export interface CatalogEntry {
  key: string;
  title: string;
  blurb: string;
  icon: string;
  durations: number[];
  input?: 'cap' | 'target' | 'limit' | 'custom';
  defaults?: StartConfig;
}

export interface StartConfig {
  cap?: number;
  target?: number;
  limit?: number;
}

export interface Participant {
  id: string;
  name: string;
  isMe: boolean;
  isBot: boolean;
  status: 'invited' | 'active' | 'won' | 'lost';
  progress: number;
  reactions: { emoji: string; count: number; mine: boolean }[];
}

export interface ChallengeView {
  id: string;
  key: string;
  title: string;
  icon: string;
  startDate: string;
  endDate: string;
  totalDays: number;
  daysLeft: number;
  startsIn: number;
  status: 'invited' | 'active' | 'won' | 'lost';
  progress: number;
  today: 'upcoming' | 'on_track' | 'todo' | 'broken' | 'done';
  streak: number;
  measure: { value: number; target: number; unit: 'money' | 'count' | 'days' } | null;
  rules: string[];
  invitedBy: string | null;
  finishedAt: string | null;
  participants: Participant[];
}

export interface Badge {
  key: string;
  name: string;
  description: string;
  icon: string;
  unlockedAt: string | null;
}

export interface Streak {
  days: number;
  loggedToday: boolean;
  freezeUsed: boolean;
}

export interface Suggestion {
  key: string;
  reason: string;
  config: StartConfig;
}

export interface Overview {
  active: ChallengeView[];
  invites: ChallengeView[];
  finished: ChallengeView[];
  streak: Streak;
  badges: Badge[];
  catalog: CatalogEntry[];
  suggestions: Suggestion[];
}

export interface FriendOption {
  id: string;
  name: string;
  isBot: boolean;
}
