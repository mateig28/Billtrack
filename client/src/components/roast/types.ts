export type RoastMode = 'gentle' | 'brutal';

export interface Roast {
  title: string;
  lines: string[];
  verdict: string;
  oneTip: string;
  source: 'ai' | 'template';
}

export const MODE_LABELS: Record<RoastMode, string> = { gentle: 'Gentle 🙂', brutal: 'Brutal 🔥' };
