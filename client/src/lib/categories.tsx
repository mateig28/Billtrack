import {
  Bike, Briefcase, Bus, CircleDashed, Coins, Dumbbell, Gamepad2, Gift, GraduationCap, PiggyBank, Plane,
  Repeat, Rocket, Shirt, ShoppingBag, ShoppingBasket, Sparkles, Tag, Ticket, Undo2, Utensils, Wallet,
  type LucideIcon,
} from 'lucide-react';

// Category icons are stored in the DB as lucide icon names (see server/src/categories.ts).
const ICONS: Record<string, LucideIcon> = {
  ShoppingBasket, Utensils, Bike, Bus, ShoppingBag, Shirt, Gamepad2, Repeat, Ticket, GraduationCap,
  Dumbbell, Sparkles, Gift, Plane, CircleDashed, Wallet, Briefcase, Rocket, Undo2, Coins, PiggyBank, Tag,
};

interface CategoryIconProps {
  icon?: string | null;
  size?: number;
  className?: string;
}

export function CategoryIcon({ icon, size = 20, className }: CategoryIconProps) {
  if (icon && !ICONS[icon]) {
    // Emoji icons (original categories)
    return <span className={className} aria-hidden="true">{icon}</span>;
  }
  const Icon = (icon && ICONS[icon]) || Tag;
  return <Icon size={size} strokeWidth={1.75} className={className} aria-hidden="true" />;
}

/**
 * Category colors are stored as chart token names (e.g. "chart-3").
 * Returns a CSS color usable in inline styles; falls back to the brand color.
 */
export function categoryColor(color?: string | null): string {
  if (!color) return 'var(--accent)';
  if (color.startsWith('chart-') || color.startsWith('--')) return `var(--${color.replace(/^--/, '')})`;
  return color;
}

/** Same color at low opacity, for tinted backgrounds. */
export function categoryTint(color?: string | null, percent = 14): string {
  const c = categoryColor(color);
  return c.startsWith('#') ? `${c}20` : `color-mix(in srgb, ${c} ${percent}%, transparent)`;
}
