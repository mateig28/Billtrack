import { lazy, Suspense, useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { CalendarPlus, CircleCheck, CircleDashed, Heart, Plus, TriangleAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { Field, Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { MoneyInput } from '@/components/budgets/money-input';
import { parseAmount } from '@/lib/amount';
import { formatDelay } from '@/lib/format';
import { useToast } from '@/context/ToastContext';
import api, { apiErrorMessage } from '@/lib/api';
import { dataChanged } from '@/lib/events';
import { cn } from '@/lib/utils';
import type { Category } from '@/types';
import { askAbout } from '@/lib/coach-questions';
import { AskButton } from '../chat/AskButton';
import { whole } from '../format';
import type { Affordability, AffordForm, Forecast } from './types';
import { day } from './useForecast';

const ForecastChart = lazy(() => import('./ForecastChart'));

const LOOK = {
  comfortable: { icon: CircleCheck, text: 'text-positive', box: 'border-positive/40 bg-positive/10' },
  tight: { icon: TriangleAlert, text: 'text-caution', box: 'border-caution/40 bg-caution/10' },
  not_yet: { icon: CircleDashed, text: 'text-negative', box: 'border-negative/40 bg-negative/10' },
} as const;

interface Props {
  forecast: Forecast;
  form: AffordForm;
  onForm: (patch: Partial<AffordForm>) => void;
}

/** "Can I afford it?": ask, get a straight answer, then plan it or sleep on it. */
export function AffordCard({ forecast, form, onForm }: Props) {
  const { showToast } = useToast();
  const [categories, setCategories] = useState<Category[]>([]);
  const [result, setResult] = useState<Affordability | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<'check' | 'plan' | 'guard' | null>(null);
  const [done, setDone] = useState<'planned' | 'parked' | null>(null);
  const [details, setDetails] = useState(!!form.date || !!form.categoryId);

  useEffect(() => {
    api
      .get<Category[]>('/finance/categories')
      .then((res) => setCategories(res.data.filter((c) => c.type === 'expense')))
      .catch(() => setCategories([])); // the category is optional
  }, []);

  const date = form.date || forecast.today;
  const amount = parseAmount(form.amount);
  const category = categories.find((c) => c.id === form.categoryId);
  const label = form.name.trim() || category?.name || 'Something I want';

  /** Any edit makes the old answer stale. */
  const edit = (patch: Partial<AffordForm>) => {
    onForm(patch);
    setResult(null);
    setError(null);
    setDone(null);
  };

  const check = async (on = date) => {
    if (!(amount > 0)) {
      setError('Enter a price above zero.');
      return;
    }
    setBusy('check');
    setError(null);
    setDone(null);
    try {
      const res = await api.post<Affordability>('/forecast/afford', { amount, date: `${on}T12:00:00.000Z` });
      setResult(res.data);
    } catch (err) {
      setResult(null);
      setError(apiErrorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    void check();
  };

  const plan = async () => {
    const categoryId = form.categoryId || categories.find((c) => c.name === 'Shopping')?.id || categories[0]?.id;
    if (!categoryId) {
      showToast('Categories didn’t load. Refresh and try again.', 'error');
      return;
    }
    setBusy('plan');
    try {
      await api.post('/finance/transactions', { type: 'expense', amount, categoryId, note: label.slice(0, 80), date: `${date}T12:00:00.000Z`, isPending: true, paymentMethod: 'card' });
      setDone('planned');
      showToast('Planned. It’s in your forecast now.');
      dataChanged();
    } catch (err) {
      showToast(apiErrorMessage(err), 'error');
    } finally {
      setBusy(null);
    }
  };

  const park = async () => {
    setBusy('guard');
    try {
      await api.post('/wishlist', { name: label.slice(0, 60), price: amount });
      dataChanged();
      setDone('parked');
      showToast('Parked. The cooldown has started.');
    } catch (err) {
      showToast(apiErrorMessage(err), 'error');
    } finally {
      setBusy(null);
    }
  };

  const look = result && LOOK[result.verdict];

  return (
    <Card>
      <div className="flex flex-col gap-1">
        <CardTitle>Can I afford it?</CardTitle>
        <CardDescription>Put a price on it. You’ll get a straight answer.</CardDescription>
      </div>

      <form onSubmit={submit} className="flex flex-col gap-3" noValidate>
        <Field label="Price" htmlFor="afford-amount" error={error ?? undefined}>
          <MoneyInput id="afford-amount" large value={form.amount} aria-invalid={error ? true : undefined} onChange={(e) => edit({ amount: e.target.value })} />
        </Field>
        <Field label="What is it? (optional)" htmlFor="afford-name">
          <Input id="afford-name" value={form.name} maxLength={60} placeholder="Sneakers, concert, headphones…" onChange={(e) => edit({ name: e.target.value })} />
        </Field>
        {!details && (
          <Button type="button" variant="ghost" className="-ml-3 self-start" onClick={() => setDetails(true)}>
            <Plus aria-hidden="true" /> Pick a date or category
          </Button>
        )}
        <div className={cn('grid gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2', !details && 'hidden')}>
          <Field label="When" htmlFor="afford-date">
            <Input
              id="afford-date"
              type="date"
              value={date}
              min={forecast.today}
              max={forecast.days[forecast.days.length - 1]?.date}
              onChange={(e) => edit({ date: e.target.value })}
            />
          </Field>
          <Field label="Category (optional)" htmlFor="afford-category">
            <Select value={form.categoryId || undefined} onValueChange={(v) => edit({ categoryId: v })}>
              <SelectTrigger id="afford-category">
                <SelectValue placeholder="Any" />
              </SelectTrigger>
              <SelectContent position="popper">
                {categories.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        </div>
        <Button type="submit" block loading={busy === 'check'}>
          Check it
        </Button>
      </form>

      {result && look && (
        <div className="flex flex-col gap-4" aria-live="polite">
          <div className={cn('flex gap-3 rounded-md border p-3.5', look.box)}>
            <look.icon className={cn('mt-0.5 size-5 shrink-0', look.text)} strokeWidth={2} aria-hidden="true" />
            <div className="flex min-w-0 flex-col gap-1">
              <p className={cn('font-display-tight text-xl leading-tight', look.text)}>{result.title}</p>
              <p className="text-sm text-text">{result.message}</p>
              {result.comfortableFrom && (
                <p className="text-sm text-text-2">
                  Comfortable from <span className="font-semibold text-text">{day(result.comfortableFrom)}</span>.{' '}
                  <button
                    type="button"
                    className="font-medium text-brand-soft underline underline-offset-4"
                    onClick={() => {
                      const on = result.comfortableFrom!;
                      onForm({ date: on });
                      void check(on);
                    }}
                  >
                    Try that date
                  </button>
                </p>
              )}
            </div>
          </div>

          {result.goalImpacts.length > 0 && (
            <ul className="flex flex-col gap-1">
              {result.goalImpacts.map((g) => (
                <li key={g.name} className="flex justify-between gap-3 text-sm text-text-2">
                  <span className="truncate">{g.name}</span>
                  <span className="tabular shrink-0 text-text">
                    {g.days < 3650 && 'about '}{formatDelay(g.days)} later
                  </span>
                </li>
              ))}
            </ul>
          )}

          <Suspense fallback={<Skeleton className="h-44 w-full" />}>
            <ForecastChart days={forecast.days} withPurchase={result.days} lowest={result.lowest} buffer={forecast.buffer} className="h-40 lg:h-44" />
          </Suspense>
          <p className="text-caption text-text-3">
            Lowest with it: <span className="tabular">{whole(result.lowest.balance)}</span> on {day(result.lowest.date)}.
          </p>

          {done ? (
            <p className="rounded-md bg-surface-2 p-3 text-sm text-text-2">
              {done === 'planned' ? (
                <>Planned for {day(date)}. Your forecast already counts it.</>
              ) : (
                <>
                  On your wishlist, cooling down.{' '}
                  <Link to="/wishlist" className="font-medium text-brand-soft underline underline-offset-4">
                    Open wishlist
                  </Link>
                </>
              )}
            </p>
          ) : (
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-1">
              <Button variant="secondary" onClick={plan} loading={busy === 'plan'} disabled={busy !== null}>
                <CalendarPlus aria-hidden="true" /> Plan it
              </Button>
              <Button variant="secondary" onClick={park} loading={busy === 'guard'} disabled={busy !== null}>
                <Heart aria-hidden="true" /> Send to Impulse Guard
              </Button>
            </div>
          )}
          <AskButton question={askAbout.purchase(label, amount)} label="Ask Future You about this" size="md" className="self-center" />
        </div>
      )}
    </Card>
  );
}
