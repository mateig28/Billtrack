// The challenges and badges Vireo offers, as data. Titles never carry amounts, so they are safe on a share card.

export type RuleKind = 'avoid' | 'cap_amount' | 'cap_count' | 'save' | 'impulse' | 'subs' | 'log';

export interface ChallengeConfig {
  /** cap_amount: most you may spend */
  cap?: number;
  /** save: amount to set aside */
  target?: number;
  /** cap_count: most purchases allowed */
  limit?: number;
  /** custom: the category that is capped */
  categoryId?: string;
  categoryName?: string;
  /** spring clean: the subscriptions each person had when they joined */
  snapshots?: Record<string, string[]>;
  /** Demo stories: test friends in this one never slip. */
  botsHold?: boolean;
}

export interface CatalogEntry {
  key: string;
  title: string;
  blurb: string;
  /** lucide icon name, mapped on the client */
  icon: string;
  kind: RuleKind;
  /** Length in days; several = the person picks. */
  durations: number[];
  /** Category names the rule looks at. */
  categories?: string[];
  /** Which number the person may set. */
  input?: 'cap' | 'target' | 'limit' | 'custom';
  defaults?: ChallengeConfig;
  /** Starts on the coming Saturday rather than today. */
  weekend?: boolean;
}

export const DISCRETIONARY = ['Eating Out', 'Food Delivery', 'Shopping', 'Clothes & Sneakers', 'Tech & Gaming', 'Entertainment', 'Travel', 'Personal Care', 'Gifts'];

export const CATALOG: CatalogEntry[] = [
  { key: 'no_spend_weekend', title: 'No-spend weekend', blurb: 'Saturday and Sunday, zero fun money. Parks are free.', icon: 'CalendarOff', kind: 'avoid', durations: [2], categories: DISCRETIONARY, weekend: true },
  { key: 'delivery_detox', title: 'Delivery detox', blurb: 'No food delivery. Your stove misses you.', icon: 'Bike', kind: 'avoid', durations: [7, 14], categories: ['Food Delivery'] },
  { key: 'cook_at_home', title: 'Cook-at-home week', blurb: 'Keep eating out and delivery under your cap.', icon: 'Utensils', kind: 'cap_amount', durations: [7], categories: ['Eating Out', 'Food Delivery'], input: 'cap', defaults: { cap: 40 } },
  { key: 'coffee_cap', title: 'Coffee cap', blurb: 'A few good coffees beat a dozen forgettable ones.', icon: 'Coffee', kind: 'cap_count', durations: [7], input: 'limit', defaults: { limit: 5 } },
  { key: 'save_30', title: '30-day save-up', blurb: 'Set money aside into any goal within a month.', icon: 'PiggyBank', kind: 'save', durations: [30], input: 'target', defaults: { target: 50 } },
  { key: 'subs_clean', title: 'Subscription spring-clean', blurb: 'Look over your subscriptions and cut at least one.', icon: 'Repeat', kind: 'subs', durations: [14] },
  { key: 'log_week', title: 'Log everything for 7 days', blurb: 'One entry a day. One miss is forgiven.', icon: 'NotebookPen', kind: 'log', durations: [7] },
  { key: 'impulse_hero', title: 'Impulse Guard hero', blurb: 'Let go of 2 wishlist items in 30 days.', icon: 'ShieldCheck', kind: 'impulse', durations: [30] },
  { key: 'custom', title: 'Custom challenge', blurb: 'Your category, your cap, your deadline.', icon: 'SlidersHorizontal', kind: 'cap_amount', durations: [7], input: 'custom', defaults: { cap: 30 } },
];

export const catalogEntry = (key: string) => CATALOG.find((c) => c.key === key);

export const BADGES = [
  { key: 'first_split', name: 'Fair share', description: 'Split your first bill.', icon: 'Split' },
  { key: 'settled_up', name: 'All square', description: 'Settle up with a friend.', icon: 'HandCoins' },
  { key: 'streak_7', name: 'Week one', description: 'Log something 7 days in a row.', icon: 'Flame' },
  { key: 'streak_30', name: 'Creature of habit', description: 'Log something 30 days in a row.', icon: 'CalendarCheck' },
  { key: 'first_challenge', name: 'Challenger', description: 'Complete your first challenge.', icon: 'Trophy' },
  { key: 'three_challenges', name: 'Hat-trick', description: 'Complete 3 challenges.', icon: 'Medal' },
  { key: 'team_player', name: 'Better together', description: 'Complete a challenge with a friend.', icon: 'Users' },
  { key: 'auto_saved_100', name: 'On autopilot', description: 'Save 100 with auto-save rules.', icon: 'PiggyBank' },
  { key: 'impulse_hero', name: 'Impulse hero', description: 'Let go of 2 wishlist items within 30 days.', icon: 'ShieldCheck' },
  { key: 'goal_getter', name: 'Goal getter', description: 'Reach a savings goal.', icon: 'Target' },
] as const;

export type BadgeKey = (typeof BADGES)[number]['key'];
