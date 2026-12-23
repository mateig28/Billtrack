import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ChevronLeft, ChevronRight, Flame, Heart, Lightbulb, PiggyBank, Repeat, ShieldCheck, Sparkles, Target, TrendingDown, Wallet, X,
  type LucideIcon,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { AskButton } from '@/components/future/chat/AskButton';
import api, { apiErrorMessage } from '@/lib/api';
import { askAbout } from '@/lib/coach-questions';
import { formatMoney } from '@/lib/format';
import { cn } from '@/lib/utils';

interface Insight {
  id: string;
  tone: 'positive' | 'neutral' | 'warning';
  title: string;
  body: string;
  cta?: { label: string; to: string } | { label: string; deposit: { goalId: string; amount: number } };
}

/** The part of the id before ":" says what the card is about. */
const ICONS: Record<string, LucideIcon> = {
  ready: Heart,
  'budget-over': Wallet,
  'budget-near': Wallet,
  payday: PiggyBank,
  pace: Flame,
  win: TrendingDown,
  price: Repeat,
  subs: Repeat,
  'goal-behind': Target,
  'goal-track': Target,
  streak: Sparkles,
  guard: ShieldCheck,
};

const TONES: Record<Insight['tone'], string> = {
  positive: 'bg-positive/12 text-positive',
  neutral: 'bg-brand-tint text-brand-soft',
  warning: 'bg-caution/12 text-caution',
};

interface InsightsCarouselProps {
  /** Called after money moved, so the rest of Home can catch up. */
  onMoneyMoved: () => void;
}

/** A swipeable row of things worth knowing today. Renders nothing when there's nothing to say. */
export function InsightsCarousel({ onMoneyMoved }: InsightsCarouselProps) {
  const [items, setItems] = useState<Insight[] | null>(null);
  const [moving, setMoving] = useState<string | null>(null);
  const [edges, setEdges] = useState({ start: true, end: true });
  const track = useRef<HTMLUListElement>(null);

  const load = useCallback(async () => {
    try {
      const res = await api.get<{ insights: Insight[] }>('/insights');
      setItems(res.data.insights);
    } catch {
      // Insights are a bonus: if they can't load, Home works fine without them.
      setItems((prev) => prev ?? []);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const measure = useCallback(() => {
    const el = track.current;
    if (!el) return;
    setEdges({ start: el.scrollLeft <= 4, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 4 });
  }, []);

  useEffect(() => {
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [items, measure]);

  const scroll = (direction: 1 | -1) => {
    const el = track.current;
    el?.scrollBy({ left: direction * el.clientWidth * 0.8, behavior: 'smooth' });
  };

  const dismiss = async (insight: Insight) => {
    const before = items;
    setItems((list) => list?.filter((i) => i.id !== insight.id) ?? null);
    try {
      await api.post('/insights/dismiss', { id: insight.id });
    } catch (err) {
      setItems(before);
      toast.error(apiErrorMessage(err, 'Couldn’t dismiss that. Try again.'));
    }
  };

  const deposit = async (insight: Insight, goalId: string, amount: number) => {
    setMoving(insight.id);
    try {
      await api.post('/finance/savings-deposits', { amount, paymentMethod: 'card', goalId });
      toast.success(`${formatMoney(amount)} moved to savings. Future you approves.`);
      setItems((list) => list?.filter((i) => i.id !== insight.id) ?? null);
      onMoneyMoved();
      await load();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Couldn’t move that. Try again.'));
    } finally {
      setMoving(null);
    }
  };

  if (items === null) {
    return (
      <div className="flex flex-col gap-3" aria-busy="true" aria-label="Loading insights">
        <Skeleton className="h-4 w-24" />
        <Skeleton className="h-36 w-full rounded-lg sm:w-72" />
      </div>
    );
  }
  if (items.length === 0) return null;

  return (
    <section aria-label="Insights" className="flex min-w-0 flex-col gap-2">
      <header className="flex min-h-9 items-center justify-between gap-3">
        <h2 className="label-caps">Worth knowing</h2>
        {!(edges.start && edges.end) && (
          <div className="hidden gap-1 sm:flex">
            <Button variant="ghost" size="icon-sm" aria-label="Previous insights" disabled={edges.start} onClick={() => scroll(-1)}>
              <ChevronLeft />
            </Button>
            <Button variant="ghost" size="icon-sm" aria-label="More insights" disabled={edges.end} onClick={() => scroll(1)}>
              <ChevronRight />
            </Button>
          </div>
        )}
      </header>
      <ul ref={track} onScroll={measure} className="flex snap-x snap-mandatory gap-3 overflow-x-auto overscroll-x-contain pb-1 [scrollbar-width:none]">
        {items.map((insight) => {
          const Icon = ICONS[insight.id.split(':')[0]] ?? Lightbulb;
          const cta = insight.cta;
          return (
            <li key={insight.id} className="flex shrink-0 basis-5/6 snap-start flex-col gap-3 rounded-lg border border-border bg-surface p-4 sm:basis-72">
              <div className="flex items-center gap-3">
                <span className={cn('grid size-9 shrink-0 place-items-center rounded-full', TONES[insight.tone])}>
                  <Icon className="size-4.5" strokeWidth={1.75} aria-hidden="true" />
                </span>
                <h3 className="min-w-0 flex-1 text-sm font-semibold leading-snug text-text">{insight.title}</h3>
                <Button variant="ghost" size="icon-sm" className="-mr-2 text-text-3" aria-label={`Dismiss: ${insight.title}`} onClick={() => void dismiss(insight)}>
                  <X />
                </Button>
              </div>
              <p className="flex-1 text-sm text-text-2">{insight.body}</p>
              <div className="flex flex-wrap items-center gap-2">
                {cta &&
                  ('to' in cta ? (
                    <Button asChild variant="secondary" size="sm">
                      <Link to={cta.to}>{cta.label}</Link>
                    </Button>
                  ) : (
                    <Button size="sm" loading={moving === insight.id} onClick={() => void deposit(insight, cta.deposit.goalId, cta.deposit.amount)}>
                      {cta.label}
                    </Button>
                  ))}
                <AskButton question={askAbout.insight(insight.title)} label="Ask" aria-label={`Ask Future You about: ${insight.title}`} />
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
