import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Heart, Plus, ShieldCheck, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Money } from '@/components/ui/money';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/context/ToastContext';
import api, { apiErrorMessage } from '@/lib/api';
import { dataChanged } from '@/lib/events';
import { formatDate } from '@/lib/format';
import { toastWithUndo } from '@/lib/undo';
import { BuySheet } from './BuySheet';
import { Celebration } from './Celebration';
import type { Saved, Wish } from './types';
import { useNow, useWishlist } from './useWishlist';
import { WishCard } from './WishCard';
import { WishSheet } from './WishSheet';

const HISTORY_PREVIEW = 4;

/** Future → Wishlist: park a want, let it cool, then decide. */
export function WishlistTab() {
  const { state, reload } = useWishlist();
  const { showToast } = useToast();
  const now = useNow();
  const [addOpen, setAddOpen] = useState(false);
  const [buying, setBuying] = useState<Wish | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [celebration, setCelebration] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  const closeCelebration = useCallback(() => setCelebration(null), []);

  // When a countdown hits zero, ask the server again so the card and the nav badge catch up.
  const expired = state.status === 'ready' && state.data.items.some((i) => i.status === 'cooling' && new Date(i.cooldownEndsAt).getTime() <= now);
  useEffect(() => {
    if (expired) dataChanged();
  }, [expired, now]);

  const decide = async (item: Wish, body: { decision: 'bought' | 'skipped'; categoryId?: string; paymentMethod?: 'card' | 'cash' }) => {
    setBusyId(item.id);
    try {
      const { data } = await api.post<{ message: string }>(`/wishlist/${item.id}/decide`, body);
      setBuying(null);
      if (body.decision === 'skipped') setCelebration(data.message);
      else showToast(data.message);
    } catch (err) {
      showToast(apiErrorMessage(err), 'error');
      setBuying(null);
    } finally {
      dataChanged();
      setBusyId(null);
    }
  };

  const remove = async (item: Wish) => {
    setBusyId(item.id);
    try {
      const { data } = await api.delete<{ undo: string }>(`/wishlist/${item.id}`);
      toastWithUndo(`Removed ${item.name}.`, data.undo);
    } catch (err) {
      showToast(apiErrorMessage(err), 'error');
    } finally {
      dataChanged();
      setBusyId(null);
    }
  };

  let body;
  if (state.status === 'loading') body = <WishlistSkeleton />;
  else if (state.status === 'error')
    body = (
      <EmptyState
        icon={AlertTriangle}
        title="Your wishlist didn’t load"
        description={state.message}
        action={
          <Button variant="secondary" onClick={() => reload()}>
            Try again
          </Button>
        }
      />
    );
  else {
    const { items, saved } = state.data;
    const open = items.filter((i) => i.status === 'ready' || i.status === 'cooling');
    const ready = open.filter((i) => i.status === 'ready' || new Date(i.cooldownEndsAt).getTime() <= now);
    const cooling = open.filter((i) => !ready.includes(i)).sort((a, b) => a.cooldownEndsAt.localeCompare(b.cooldownEndsAt));
    const decided = items
      .filter((i) => i.status === 'bought' || i.status === 'skipped')
      .sort((a, b) => (b.decidedAt ?? '').localeCompare(a.decidedAt ?? ''));

    body = (
      <>
        <SavedBanner saved={saved} />
        {items.length === 0 ? (
          <EmptyState
            icon={Heart}
            title="Nothing parked yet"
            description="Saw something you want? Drop it here and give it a couple of days. Wants fade surprisingly fast."
            action={
              <Button onClick={() => setAddOpen(true)}>
                <Plus aria-hidden="true" /> Add your first want
              </Button>
            }
          />
        ) : (
          <>
            <Button className="max-sm:w-full sm:self-start" onClick={() => setAddOpen(true)}>
              <Plus aria-hidden="true" /> Add to wishlist
            </Button>
            {open.length === 0 ? (
              <p className="text-sm text-text-2">Nothing cooling right now. Peaceful.</p>
            ) : (
              <section aria-label="On your list" className="flex flex-col gap-2.5">
                <h2 className="label-caps">{ready.length > 0 ? `${ready.length} ready to decide` : 'Cooling down'}</h2>
                <div className="grid gap-3 md:grid-cols-2">
                  {[...ready, ...cooling].map((item) => (
                    <WishCard
                      key={item.id}
                      item={item}
                      now={now}
                      busy={busyId === item.id}
                      onBuy={setBuying}
                      onSkip={(i) => void decide(i, { decision: 'skipped' })}
                      onRemove={(i) => void remove(i)}
                    />
                  ))}
                </div>
              </section>
            )}
            {decided.length > 0 && (
              <section aria-label="Decided" className="flex flex-col gap-2.5">
                <h2 className="label-caps">Decided</h2>
                <ul className="flex flex-col divide-y divide-border rounded-lg border border-border bg-surface">
                  {(showAll ? decided : decided.slice(0, HISTORY_PREVIEW)).map((item) => (
                    <li key={item.id} className="flex items-center gap-3 px-3.5 py-3">
                      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-surface-2 text-xl" aria-hidden="true">
                        {item.emoji || '🎁'}
                      </span>
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="truncate text-sm font-medium text-text">{item.name}</span>
                        <span className="text-caption text-text-3">
                          <span className={item.status === 'skipped' ? 'font-medium text-positive' : undefined}>
                            {item.status === 'skipped' ? 'Let go' : 'Bought'}
                          </span>
                          {item.decidedAt ? ` · ${formatDate(item.decidedAt, { day: 'numeric', month: 'short' })}` : ''}
                        </span>
                      </span>
                      <Money amount={item.price} className="text-sm font-semibold text-text" />
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Remove ${item.name} from history`}
                        disabled={busyId === item.id}
                        onClick={() => void remove(item)}
                      >
                        <Trash2 aria-hidden="true" />
                      </Button>
                    </li>
                  ))}
                </ul>
                {decided.length > HISTORY_PREVIEW && (
                  <Button variant="ghost" size="sm" className="self-start" onClick={() => setShowAll((v) => !v)}>
                    {showAll ? 'Show less' : `Show all ${decided.length}`}
                  </Button>
                )}
              </section>
            )}
          </>
        )}
      </>
    );
  }

  return (
    <div className="flex flex-col gap-4 lg:gap-6">
      {body}
      <WishSheet
        open={addOpen}
        onOpenChange={setAddOpen}
        cooldownHours={state.status === 'ready' ? state.data.cooldownHours : 48}
        onAdded={(item) => {
          showToast(`${item.name} is cooling down.`);
          dataChanged();
        }}
      />
      <BuySheet
        item={buying}
        busy={busyId !== null}
        onClose={() => setBuying(null)}
        onConfirm={(item, choice) => void decide(item, { decision: 'bought', ...choice })}
      />
      {celebration && <Celebration message={celebration} onClose={closeCelebration} />}
    </div>
  );
}

function SavedBanner({ saved }: { saved: Saved }) {
  return (
    <section aria-label="Saved by Impulse Guard" className="flex items-center gap-4 rounded-xl border border-border bg-surface p-5">
      <span className="grid size-12 shrink-0 place-items-center rounded-full bg-brand-tint text-brand-soft">
        <ShieldCheck className="size-6" strokeWidth={1.75} aria-hidden="true" />
      </span>
      <div className="flex min-w-0 flex-col">
        <span className="label-caps">Saved by Impulse Guard</span>
        <Money amount={saved.total} countUp display className="text-3xl leading-tight text-text" />
        <span className="text-caption text-text-3">
          {saved.count === 0 ? 'Nothing skipped yet. The first one feels great.' : `across ${saved.count} ${saved.count === 1 ? 'item' : 'items'}`}
        </span>
      </div>
    </section>
  );
}

function WishlistSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-busy="true" aria-label="Loading your wishlist">
      <Skeleton className="h-28 w-full" />
      <div className="grid gap-3 md:grid-cols-2">
        <Skeleton className="h-56 w-full" />
        <Skeleton className="h-56 w-full" />
      </div>
    </div>
  );
}
