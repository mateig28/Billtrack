import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  ArrowLeft, ArrowRight, Banknote, BriefcaseBusiness, Building2, Bus, Camera, Car, Check, Cloud, Coins, CreditCard, Dumbbell, FileUp, Flame, GraduationCap, HandHeart,
  Hourglass, House, Laptop, Lightbulb, Music, PartyPopper, PenLine, PiggyBank, Plane, Repeat, Rocket, Scale, ShieldCheck, Shuffle, Smartphone, Sofa, Sparkles, Sprout, Truck, Tv, Users, Utensils, X, Zap,
  type LucideIcon,
} from 'lucide-react';
import { ADULTS_ONLY, futureAge, isAdultYear, isUnderageYear } from '@/lib/age';
import { Button } from '@/components/ui/button';
import { Chip } from '@/components/ui/chip';
import { Field, Input } from '@/components/ui/input';
import { Logo } from '@/components/ui/logo';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/context/AuthContext';
import api, { apiErrorField, apiErrorMessage } from '@/lib/api';
import { formatMoney } from '@/lib/format';
import { COST_PRESETS, costKeysFor, INCOME_PRESETS, incomeKeysFor, suggestBudgets, type CostKey, type IncomeKey, type Living, type Logging, type Situation, type Struggle, type Tone } from '@/lib/personalize';
import { listNames, TONE_NAMES } from '@/lib/personalize-copy';
import { useTheme } from '@/lib/theme';
import { cn } from '@/lib/utils';
import type { User } from '@/types';
import { AmountInput } from '@/components/onboarding/AmountInput';
import { buildPayload, guessCurrency, itemsFrom, monthlyIncome, STEPS, todayIso, validateStep, type Answers, type Errors, type Existing, type SetupResult, type StepId } from '@/components/onboarding/answers';
import { CurrencyPicker, currencyName } from '@/components/onboarding/CurrencyPicker';
import { ItemPicker } from '@/components/onboarding/ItemPicker';
import { OptionCard } from '@/components/onboarding/OptionCard';
import { SetupSummary } from '@/components/onboarding/SetupSummary';
import { ThemeChoice } from '@/components/onboarding/ThemeChoice';
import { RangeField } from '@/components/future/RangeField';
import { HandleInput } from '@/components/friends/HandleForm';
import { sendPendingInvite } from '@/components/friends/invite';
import { useToast } from '@/context/ToastContext';

type Option<T> = { value: T; icon: LucideIcon; label: string; hint?: string };

const SITUATIONS: Option<Situation>[] = [
  { value: 'student', icon: GraduationCap, label: 'Student' },
  { value: 'part_time', icon: Hourglass, label: 'Part-time job' },
  { value: 'full_time', icon: BriefcaseBusiness, label: 'Full-time job' },
  { value: 'freelance', icon: Rocket, label: 'Freelancing or a side hustle' },
  { value: 'between', icon: Shuffle, label: 'Between things' },
];
const HOMES: Option<Living>[] = [
  { value: 'family', icon: Users, label: 'With family' },
  { value: 'dorm', icon: Building2, label: 'In a dorm' },
  { value: 'shared', icon: Sofa, label: 'In a shared flat' },
  { value: 'own', icon: House, label: 'In my own place' },
];
const STRUGGLES: Option<Struggle>[] = [
  { value: 'tracking', icon: PenLine, label: 'I never track anything', hint: 'One-tap logging moves to the top of Home' },
  { value: 'food', icon: Utensils, label: 'Eating out and food delivery', hint: 'Your food budgets move to the top' },
  { value: 'impulse', icon: Zap, label: 'Impulse buys', hint: 'Impulse Guard gets pinned to Home' },
  { value: 'subscriptions', icon: Repeat, label: 'Subscriptions pile up', hint: 'See what they cost you, right on Home' },
  { value: 'payday', icon: Banknote, label: 'Running out before payday', hint: 'Safe to spend leads the way' },
  { value: 'pointless', icon: Sprout, label: 'Saving feels pointless', hint: 'Future You and your goals come first' },
];
const LOGGING: Option<Logging>[] = [
  { value: 'import', icon: FileUp, label: 'Import bank statements', hint: 'A month in one go' },
  { value: 'snap', icon: Camera, label: 'Snap receipts', hint: 'Photo in, transaction out' },
  { value: 'manual', icon: PenLine, label: 'Type it in', hint: 'Ten seconds each' },
  { value: 'mix', icon: Shuffle, label: 'A bit of everything' },
];
const TONES: (Option<Tone> & { sample: string })[] = [
  { value: 'gentle', icon: HandHeart, label: TONE_NAMES.gentle, sample: '“You did well this week. Want to try one small thing?”' },
  { value: 'balanced', icon: Scale, label: TONE_NAMES.balanced, sample: '“Food delivery won again. Cook once, thank me later.”' },
  { value: 'brutal', icon: Flame, label: TONE_NAMES.brutal, sample: '“€53 on delivery. You own a kitchen. I checked.”' },
];
const INCOME_ICONS: Record<IncomeKey, LucideIcon> = { family: HandHeart, part_time: Hourglass, full_time: BriefcaseBusiness, scholarship: GraduationCap, freelance: Rocket, other: Coins };
const COST_ICONS: Record<CostKey, LucideIcon> = { rent: House, utilities: Lightbulb, phone: Smartphone, transport: Bus, music: Music, video: Tv, gym: Dumbbell, cloud: Cloud, other: CreditCard };
const GOALS: { key: string; name: string; icon: LucideIcon; label: string }[] = [
  { key: 'emergency', name: 'Emergency fund', icon: ShieldCheck, label: 'Emergency fund' },
  { key: 'tech', name: 'New laptop', icon: Laptop, label: 'Laptop or tech' },
  { key: 'trip', name: 'Erasmus trip', icon: Plane, label: 'Trip or Erasmus' },
  { key: 'car', name: 'Driving licence', icon: Car, label: 'Licence or car' },
  { key: 'moving', name: 'Moving out', icon: Truck, label: 'Moving out' },
  { key: 'custom', name: '', icon: Sparkles, label: 'My own' },
];
const MAX_GOALS = 3;

function initialAnswers(user: User | null): Answers {
  const p = user?.preferences;
  return {
    displayName: user?.displayName ?? '',
    birthYear: user?.birthYear ? String(user.birthYear) : '',
    situation: p?.situation ?? [],
    living: p?.living ?? null,
    income: {},
    costs: {},
    goals: [],
    struggles: p?.struggles ?? [],
    budgets: false,
    logging: p?.logging ?? null,
    tone: p?.tone ?? 'balanced',
    futureAge: futureAge(user),
    currency: user?.onboardingCompleted ? user.currency : guessCurrency(),
  };
}

/** A handle idea from the name: "Sam Rivera" → "sam.rivera". */
const handleFrom = (name: string) => {
  const base = name.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '.').slice(0, 20).replace(/^\.+|\.+$/g, '');
  return base.length >= 3 ? base : '';
};

/** Which step owns a field the API turned down. */
function stepForField(field: string | undefined): StepId | null {
  if (!field) return null;
  if (field === 'displayName' || field === 'birthYear') return 'name';
  if (field.startsWith('income')) return 'income';
  if (field.startsWith('costs')) return 'costs';
  if (field.startsWith('goals')) return 'goals';
  if (field === 'currency') return 'look';
  return null;
}

/**
 * The two-minute setup: one question per screen, everything skippable but the birth year (Vireo is 18+).
 * /onboarding is the first run; /personalize runs it again and starts from what is already there.
 */
export default function OnboardingPage() {
  const { user, setUserData, deleteAccount } = useAuth();
  const { theme } = useTheme();
  const again = useLocation().pathname === '/personalize';

  const [index, setIndex] = useState(0);
  const [direction, setDirection] = useState<'forward' | 'back'>('forward');
  const [done, setDone] = useState<Set<StepId>>(() => new Set());
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<SetupResult | null>(null);
  const [answers, setAnswers] = useState<Answers>(() => initialAnswers(user));
  const [existing, setExisting] = useState<Existing | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [pickCurrency, setPickCurrency] = useState(false);
  const { showToast } = useToast();
  /** The handle is saved on its own step, so a taken one can be fixed there and then. */
  const [handle, setHandle] = useState('');
  const [savedHandle, setSavedHandle] = useState<string | null>(null);
  const [handleError, setHandleError] = useState<string | undefined>();
  const [savingHandle, setSavingHandle] = useState(false);
  useEffect(() => {
    api
      .get<{ handle: string | null }>('/social/me')
      .then(({ data }) => {
        setSavedHandle(data.handle);
        if (data.handle) setHandle(data.handle);
      })
      .catch(() => undefined);
  }, []);

  // Someone who arrived through an invite link: their friend request goes out once setup is saved.
  useEffect(() => {
    if (!result) return;
    void sendPendingInvite().then((sent) => sent && showToast(sent.message, sent.ok ? 'success' : 'error'));
  }, [result, showToast]);

  /** Only the newest answer may fill the form: a slow one must never undo what was typed since. */
  const latestLoad = useRef(0);
  const load = () => {
    const id = ++latestLoad.current;
    setLoadError(false);
    api
      .get<Existing>('/onboarding')
      .then(({ data }) => {
        if (id !== latestLoad.current) return;
        setExisting(data);
        setAnswers((a) => ({ ...a, income: itemsFrom(data, 'income', INCOME_PRESETS), costs: itemsFrom(data, 'expense', COST_PRESETS) }));
      })
      .catch(() => id === latestLoad.current && setLoadError(true));
  };
  // Running it again must start from what is there, or it would set things up twice.
  useEffect(() => {
    if (again) load();
  }, [again]);

  const step = STEPS[index];
  const isLast = index === STEPS.length - 1;
  const underage = isUnderageYear(answers.birthYear);
  const name = answers.displayName.trim().split(/\s+/)[0];

  const set = (patch: Partial<Answers>) => {
    setAnswers((a) => ({ ...a, ...patch }));
    setErrors({});
  };
  const goTo = (next: number) => {
    setDirection(next > index ? 'forward' : 'back');
    setErrors({});
    setFormError(null);
    setIndex(next);
    window.scrollTo({ top: 0 });
  };

  const submit = async (confirmed: Set<StepId>) => {
    setSubmitting(true);
    setFormError(null);
    try {
      const { data } = await api.post<User & SetupResult>('/onboarding', buildPayload(answers, confirmed, existing, theme, user));
      const { setup, ...fresh } = data;
      setResult({ setup });
      setUserData(fresh as User);
      window.scrollTo({ top: 0 });
    } catch (err) {
      const owner = stepForField(apiErrorField(err));
      if (owner && owner !== step) goTo(STEPS.indexOf(owner));
      setFormError(apiErrorMessage(err, 'We couldn’t save that. Try again in a moment.'));
    } finally {
      setSubmitting(false);
    }
  };

  const advance = (confirm: boolean) => {
    if (confirm) {
      const found = validateStep(step, answers);
      if (Object.keys(found).length) {
        setErrors(found);
        return;
      }
    }
    const next = new Set(done);
    if (confirm) next.add(step);
    else next.delete(step);
    setDone(next);
    if (step === 'name' && !handle) setHandle(handleFrom(answers.displayName));
    if (step === 'handle' && confirm && handle && handle !== savedHandle) {
      setSavingHandle(true);
      setHandleError(undefined);
      api
        .put('/social/handle', { handle })
        .then(() => {
          setSavedHandle(handle);
          goTo(index + 1);
        })
        .catch((err) => setHandleError(apiErrorMessage(err, 'We couldn’t save that. Try again, or skip for now.')))
        .finally(() => setSavingHandle(false));
      return;
    }
    if (isLast) void submit(next);
    else goTo(index + 1);
  };

  const skipAll = () => {
    if (isAdultYear(answers.birthYear)) {
      const next = new Set(done);
      if (step === 'name') next.add('name');
      void submit(next);
    } else {
      setErrors({ birthYear: 'Add your birth year first. It’s the one thing we need.' });
    }
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!submitting && !savingHandle && !(step === 'name' && underage)) advance(true);
  };

  const toggle = <T,>(list: T[], value: T) => (list.includes(value) ? list.filter((v) => v !== value) : [...list, value]);

  const income = monthlyIncome(answers) || user?.monthlyIncome || 0;
  const budgets = suggestBudgets(answers.struggles, income);
  const incomeKeys = incomeKeysFor(answers.situation, answers.living);
  const costKeys = costKeysFor(answers.living);
  const today = Number(answers.birthYear) ? new Date().getFullYear() - Number(answers.birthYear) : 20;
  const minAge = Math.min(70, Math.max(25, today + 1));

  const currencyLine = pickCurrency ? (
    <div className="flex flex-col gap-2">
      <p id="onb-money-currency" className="text-caption font-medium text-text-2">
        Currency
      </p>
      <CurrencyPicker value={answers.currency} onChange={(currency) => { set({ currency }); setPickCurrency(false); }} labelledBy="onb-money-currency" />
    </div>
  ) : (
    <p className="text-caption text-text-3">
      Amounts in {currencyName(answers.currency)}.{' '}
      <button type="button" className="relative font-medium text-brand-soft underline underline-offset-4 after:absolute after:-inset-3 after:content-['']" onClick={() => setPickCurrency(true)}>
        Change
      </button>
    </p>
  );

  const screens: Record<StepId, { eyebrow: string; title: string; subtitle: string; body: ReactNode }> = {
    name: {
      eyebrow: again ? 'Personalize Vireo' : 'Welcome to Vireo',
      title: 'First, what should we call you?',
      subtitle: again ? 'Change what you like, skip the rest. Skipped steps stay as they are.' : 'Two minutes, mostly tapping. Every answer changes how Vireo works for you.',
      body: (
        <div className="flex flex-col gap-6">
          <Field label="Your name" htmlFor="onb-name" hint="A nickname works. It’s just for the greetings.">
            <Input id="onb-name" value={answers.displayName} onChange={(e) => set({ displayName: e.target.value })} placeholder="e.g. Sam" maxLength={40} autoComplete="given-name" className="h-14 font-display text-xl" />
          </Field>
          <Field label="Birth year" htmlFor="onb-birth" error={errors.birthYear} hint="Vireo is for adults 18+, so we need it. Never shown to anyone.">
            <Input
              id="onb-birth"
              inputMode="numeric"
              autoComplete="bday-year"
              maxLength={4}
              value={answers.birthYear}
              onChange={(e) => set({ birthYear: e.target.value.replace(/\D/g, '') })}
              placeholder={String(new Date().getFullYear() - 20)}
              className="tabular max-w-40"
              aria-invalid={!!errors.birthYear || underage || undefined}
            />
          </Field>
          {underage && (
            <div role="alert" className="flex flex-col items-start gap-3 rounded-md border border-caution/40 bg-caution/10 px-4 py-3 text-sm text-text">
              <p>
                <strong className="font-semibold">{ADULTS_ONLY}</strong> We can’t set you up with that birth year. Typo? Fix it above. If it’s right, come back when you’re 18.
                {!again && ' We can delete this account now so nothing is kept.'}
              </p>
              {!again && (
                <Button type="button" variant="secondary" size="sm" className="h-11" onClick={() => void deleteAccount().catch(() => setFormError('We couldn’t delete the account. Try again in a moment.'))}>
                  Delete this account
                </Button>
              )}
            </div>
          )}
        </div>
      ),
    },
    handle: {
      eyebrow: name ? `Nice to meet you, ${name}` : 'About you',
      title: 'Pick your handle',
      subtitle: 'It’s how friends find you when there’s a bill to split.',
      body: (
        <HandleInput
          id="onb-handle"
          value={handle}
          current={savedHandle}
          error={handleError}
          onChange={(v) => {
            setHandle(v);
            setHandleError(undefined);
          }}
        />
      ),
    },
    situation: {
      eyebrow: 'About you',
      title: 'What’s your situation?',
      subtitle: 'Pick all that fit. You’ll only see the income categories that make sense for you.',
      body: (
        <div role="group" aria-label="Your situation" className="flex flex-col gap-2">
          {SITUATIONS.map((o) => (
            <OptionCard key={o.value} multi {...o} selected={answers.situation.includes(o.value)} onSelect={() => set({ situation: toggle(answers.situation, o.value) })} />
          ))}
        </div>
      ),
    },
    living: {
      eyebrow: 'Home base',
      title: 'Where do you live?',
      subtitle: 'So we know which bills to ask about.',
      body: (
        <div role="radiogroup" aria-label="Where you live" className="flex flex-col gap-2">
          {HOMES.map((o) => (
            <OptionCard key={o.value} {...o} selected={answers.living === o.value} onSelect={() => set({ living: o.value })} />
          ))}
        </div>
      ),
    },
    income: {
      eyebrow: 'Money in',
      title: 'Where does your money come from?',
      subtitle: 'Tap the ones that repeat. Vireo adds them on the day, so your forecast knows what’s coming.',
      body: (
        <div className="flex flex-col gap-5">
          <ItemPicker prefix="income" presets={INCOME_PRESETS} icons={INCOME_ICONS} {...incomeKeys} value={answers.income} onChange={(next) => set({ income: next })} errors={errors} currency={answers.currency} withFrequency />
          {currencyLine}
          {monthlyIncome(answers) > 0 && (
            <p className="rounded-md bg-brand-tint px-4 py-3 text-sm text-text-2">
              That’s about <span className="tabular font-semibold text-text">{formatMoney(monthlyIncome(answers), answers.currency, { decimals: 0 })}</span> a month.
            </p>
          )}
        </div>
      ),
    },
    costs: {
      eyebrow: 'Fixed costs',
      title: 'What leaves every month?',
      subtitle:
        answers.living && answers.living !== 'family'
          ? 'Rent first, then the small ones that add up. Close enough is fine.'
          : 'The bills and memberships that come round on their own. Close enough is fine.',
      body: (
        <div className="flex flex-col gap-5">
          <ItemPicker prefix="costs" presets={COST_PRESETS} icons={COST_ICONS} {...costKeys} value={answers.costs} onChange={(next) => set({ costs: next })} errors={errors} currency={answers.currency} />
          {currencyLine}
        </div>
      ),
    },
    goals: {
      eyebrow: 'The fun part',
      title: 'What are you saving for?',
      subtitle: `Up to ${MAX_GOALS}. Naming it makes it way more likely to happen.`,
      body: (
        <div className="flex flex-col gap-5">
          {!!existing?.goals.length && <p className="rounded-md bg-surface-2 px-4 py-3 text-sm text-text-2">You already have {listNames(existing.goals.map((g) => g.name))}. Add more here, or skip.</p>}
          <div className="flex flex-wrap gap-2" role="group" aria-label="Goal ideas">
            {GOALS.map(({ key, name: goalName, icon: Icon, label }) => {
              const selected = answers.goals.some((g) => g.key === key);
              return (
                <Chip
                  key={key}
                  selected={selected}
                  disabled={!selected && answers.goals.length >= MAX_GOALS}
                  onClick={() => set({ goals: selected ? answers.goals.filter((g) => g.key !== key) : [...answers.goals, { key, name: goalName, target: '', deadline: '' }] })}
                  icon={<Icon aria-hidden="true" />}
                  className="h-11 disabled:opacity-45"
                >
                  {label}
                </Chip>
              );
            })}
          </div>
          {answers.goals.map((g, i) => {
            const patch = (p: Partial<typeof g>) => set({ goals: answers.goals.map((x, j) => (j === i ? { ...x, ...p } : x)) });
            return (
              <fieldset key={g.key} className="flex min-w-0 flex-col gap-3 rounded-lg border border-border bg-surface-2 p-3.5">
                <legend className="sr-only">Goal {i + 1}</legend>
                <Field label="Goal" htmlFor={`goal-${g.key}-name`} error={errors[`goal-${i}-name`]}>
                  <Input id={`goal-${g.key}-name`} value={g.name} maxLength={60} placeholder="e.g. Concert tickets" onChange={(e) => patch({ name: e.target.value })} />
                </Field>
                <div className="grid gap-3 min-[420px]:grid-cols-2">
                  <Field label="How much" htmlFor={`goal-${g.key}-target`} error={errors[`goal-${i}-target`]}>
                    <AmountInput id={`goal-${g.key}-target`} value={g.target} onChange={(target) => patch({ target })} currency={answers.currency} invalid={!!errors[`goal-${i}-target`]} />
                  </Field>
                  <Field label="By when? (optional)" htmlFor={`goal-${g.key}-deadline`} error={errors[`goal-${i}-deadline`]}>
                    <Input id={`goal-${g.key}-deadline`} type="date" min={todayIso()} value={g.deadline} onChange={(e) => patch({ deadline: e.target.value })} />
                  </Field>
                </div>
              </fieldset>
            );
          })}
        </div>
      ),
    },
    struggles: {
      eyebrow: 'Honest hour',
      title: 'What trips you up the most?',
      subtitle: 'Pick up to two. This decides what your Home shows first.',
      body: (
        <div className="flex flex-col gap-4">
          <div role="group" aria-label="Biggest money struggle" className="flex flex-col gap-2">
            {STRUGGLES.map((o) => {
              const selected = answers.struggles.includes(o.value);
              return (
                <OptionCard key={o.value} multi {...o} selected={selected} disabled={!selected && answers.struggles.length >= 2} onSelect={() => set({ struggles: toggle(answers.struggles, o.value), budgets: false })} />
              );
            })}
          </div>
          {budgets.length > 0 && (
            <div className="flex flex-col gap-3 rounded-lg border border-brand-soft/40 bg-brand-tint p-4">
              <p className="text-sm text-text">
                Want a limit to go with that?{' '}
                {budgets.map((b, i) => (
                  <span key={b.category}>
                    {i > 0 && (i === budgets.length - 1 ? ' and ' : ', ')}
                    {b.category} <span className="tabular font-semibold">{formatMoney(b.amount, answers.currency, { decimals: 0 })}</span>
                  </span>
                ))}{' '}
                a month, based on what comes in.
              </p>
              <Button type="button" variant={answers.budgets ? 'primary' : 'secondary'} aria-pressed={answers.budgets} className="self-start" onClick={() => set({ budgets: !answers.budgets })}>
                {answers.budgets ? <Check /> : <PiggyBank />} {answers.budgets ? 'Budgets added' : budgets.length === 1 ? 'Set this budget' : 'Set these budgets'}
              </Button>
            </div>
          )}
        </div>
      ),
    },
    logging: {
      eyebrow: 'Your way',
      title: 'How do you want to log money?',
      subtitle: 'Your favourite goes first in the + menu and on Home.',
      body: (
        <div role="radiogroup" aria-label="How to log money" className="flex flex-col gap-2">
          {LOGGING.map((o) => (
            <OptionCard key={o.value} {...o} selected={answers.logging === o.value} onSelect={() => set({ logging: o.value })} />
          ))}
        </div>
      ),
    },
    tone: {
      eyebrow: 'Meet Future You',
      title: 'How should Future You talk to you?',
      subtitle: 'This sets the tone of the chat and how hot your monthly roast starts.',
      body: (
        <div className="flex flex-col gap-6">
          <div role="radiogroup" aria-label="Tone" className="flex flex-col gap-2">
            {TONES.map(({ sample, ...o }) => (
              <OptionCard key={o.value} {...o} hint={sample} selected={answers.tone === o.value} onSelect={() => set({ tone: o.value })} />
            ))}
          </div>
          <RangeField label="Future You’s age" display={String(Math.max(minAge, answers.futureAge))} value={Math.max(minAge, answers.futureAge)} min={minAge} max={Math.max(45, minAge + 10)} step={1} onChange={(v) => set({ futureAge: v })} />
        </div>
      ),
    },
    look: {
      eyebrow: name ? `Last one, ${name}` : 'Last one',
      title: 'Make it look right',
      subtitle: 'Tap a theme to try it on. The whole app follows.',
      body: (
        <div className="flex flex-col gap-6">
          <ThemeChoice />
          <div className="flex flex-col gap-2">
            <p id="onb-currency-label" className="text-caption font-medium text-text-2">
              Currency · <span className="text-text">{currencyName(answers.currency)}</span>
            </p>
            <CurrencyPicker value={answers.currency} onChange={(currency) => set({ currency })} labelledBy="onb-currency-label" />
          </div>
        </div>
      ),
    },
  };
  const screen = screens[step];
  const waiting = again && !existing;

  return (
    <div className="relative flex min-h-dvh flex-col overflow-x-clip bg-bg text-text">
      <div aria-hidden="true" className="pointer-events-none absolute -top-40 left-1/2 hidden size-144 -translate-x-1/2 rounded-full bg-brand-tint blur-3xl lg:block" />

      <header className="relative z-10 mx-auto flex w-full max-w-xl items-center justify-between gap-4 px-5 pt-5 lg:pt-10">
        <Logo className="h-7" />
        {result ? null : again ? (
          <Button asChild variant="ghost" size="icon" aria-label="Close">
            <Link to="/settings">
              <X />
            </Link>
          </Button>
        ) : (
          <Button variant="ghost" size="sm" onClick={skipAll} disabled={submitting || underage}>
            Skip all
          </Button>
        )}
      </header>

      <main className="relative z-10 mx-auto flex w-full max-w-xl flex-1 flex-col px-5 pt-6 lg:pt-10">
        {result && user ? (
          <div className="lg:mb-10 lg:rounded-xl lg:border lg:border-border lg:bg-surface lg:p-10 lg:shadow-float">
            <SetupSummary user={user} result={result} />
          </div>
        ) : waiting ? (
          loadError ? (
            <div className="flex flex-col items-start gap-3">
              <p className="text-sm text-text-2">We couldn’t load your setup just now.</p>
              <Button variant="secondary" onClick={load}>
                Try again
              </Button>
            </div>
          ) : (
            <div className="flex flex-col gap-4" aria-busy="true" aria-label="Loading your setup">
              <Skeleton className="h-2 w-full" />
              <Skeleton className="h-10 w-3/4" />
              <Skeleton className="h-40 w-full" />
            </div>
          )
        ) : (
          <form onSubmit={onSubmit} noValidate className="flex flex-1 flex-col">
            <div className="flex flex-1 flex-col lg:flex-none lg:rounded-xl lg:border lg:border-border lg:bg-surface lg:p-10 lg:shadow-float">
              <div className="flex items-center gap-3">
                <div role="progressbar" aria-label="Setup progress" aria-valuemin={1} aria-valuemax={STEPS.length} aria-valuenow={index + 1} className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-3">
                  <div className="h-full rounded-full bg-brand-soft transition-[width] duration-(--dur-slow) ease-vireo motion-reduce:transition-none" style={{ width: `${((index + 1) / STEPS.length) * 100}%` }} />
                </div>
                <span className="tabular text-caption text-text-3">
                  {index + 1} of {STEPS.length}
                </span>
              </div>

              <div
                key={step}
                data-step={step}
                className={cn('mt-7 flex flex-col pb-6 animate-in fade-in-0 duration-(--dur-slow) ease-vireo motion-reduce:animate-none', direction === 'forward' ? 'slide-in-from-right-6' : 'slide-in-from-left-6')}
              >
                <p className="text-caption font-medium text-brand-soft">{screen.eyebrow}</p>
                <h1 className="mt-2 font-display text-3xl leading-tight font-semibold text-text">{screen.title}</h1>
                <p className="mt-2.5 text-base text-text-2">{screen.subtitle}</p>
                <div className="mt-6">{screen.body}</div>
              </div>

              {formError && (
                <p role="alert" className="mb-4 rounded-md border border-negative/40 bg-surface-2 px-4 py-3 text-sm text-negative">
                  {formError}
                </p>
              )}

              {/* Sticky on phones, so the main action is always under the thumb */}
              <div className="sticky bottom-0 z-10 -mx-5 mt-auto flex items-center gap-2 border-t border-border bg-bg/90 px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] backdrop-blur-md lg:static lg:mx-0 lg:mt-4 lg:border-0 lg:bg-transparent lg:p-0 lg:backdrop-blur-none">
                {index > 0 && (
                  <Button type="button" variant="ghost" size="icon" aria-label="Back" onClick={() => goTo(index - 1)} disabled={submitting}>
                    <ArrowLeft />
                  </Button>
                )}
                <div className="ml-auto flex items-center gap-2">
                  {/* The birth year step can't be skipped. */}
                  {step !== 'name' && (
                    <Button type="button" variant="ghost" onClick={() => advance(false)} disabled={submitting}>
                      Skip
                    </Button>
                  )}
                  <Button type="submit" loading={submitting || savingHandle} disabled={step === 'name' && underage} className="min-w-32">
                    {isLast ? (
                      <>
                        Finish <PartyPopper />
                      </>
                    ) : (
                      <>
                        Continue <ArrowRight />
                      </>
                    )}
                  </Button>
                </div>
              </div>
            </div>
            <p className="hidden py-6 text-center text-caption text-text-3 lg:block">You can change all of this later in Settings.</p>
          </form>
        )}
      </main>
    </div>
  );
}
