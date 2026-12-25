import { useAuth } from '@/context/AuthContext';
import { Chip } from '@/components/ui/chip';
import { formatMoney } from '@/lib/format';
import { cn } from '@/lib/utils';

/** Starter questions. The demo set matches Alex's story word for word; everyone else gets neutral ones. */
function useSuggestions(): string[] {
  const { isDemo, user } = useAuth();
  if (isDemo) {
    return [
      'Was the sneaker splurge worth it?',
      "What's my biggest money leak?",
      'How do I get the laptop by summer?',
      'What do you wish I knew at 20?',
      'Can I afford a €120 concert ticket?',
      'Who owes me money?',
      'Can I afford the Erasmus trip if Leo pays me back?',
    ];
  }
  return [
    'Was my last big splurge worth it?',
    "What's my biggest money leak?",
    'How do I reach my next goal sooner?',
    user?.birthYear ? `What do you wish I knew at ${new Date().getFullYear() - user.birthYear}?` : 'What do you wish I knew now?',
    `Can I afford a ${formatMoney(120, user?.currency ?? undefined, { decimals: 0 })} concert ticket?`,
  ];
}

interface SuggestionsProps {
  onPick: (question: string) => void;
  /** Show only the first few. */
  limit?: number;
  disabled?: boolean;
  /** 'wrap' shows them all; 'row' is a single swipeable line on phones (it wraps from 768px, where there's no thumb to swipe with). */
  layout?: 'wrap' | 'row';
}

export function Suggestions({ onPick, limit, disabled, layout = 'wrap' }: SuggestionsProps) {
  const suggestions = useSuggestions().slice(0, limit);
  return (
    <ul
      aria-label="Suggested questions"
      className={cn('flex gap-2', layout === 'wrap' ? 'flex-wrap' : 'overflow-x-auto p-0.5 [scrollbar-width:none] md:flex-wrap md:overflow-visible')}
    >
      {suggestions.map((question) => (
        <li key={question} className={cn('flex', layout === 'row' && 'shrink-0')}>
          <Chip
            aria-pressed={undefined}
            disabled={disabled}
            onClick={() => onPick(question)}
            className={cn(
              'h-auto min-h-11 py-2 text-left disabled:opacity-45',
              layout === 'wrap' && 'whitespace-normal',
            )}
          >
            {question}
          </Chip>
        </li>
      ))}
    </ul>
  );
}
