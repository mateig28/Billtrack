import { clsx, type ClassValue } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

// Teach tailwind-merge our custom theme tokens, so e.g. `text-caption` (a font size) is not
// mistaken for a text color and dropped when combined with `text-on-brand`.
const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      text: ['caption'],
      radius: ['pill'],
      shadow: ['float'],
    },
  },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
