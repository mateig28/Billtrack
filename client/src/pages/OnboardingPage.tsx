import { useState, type FormEvent, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, House, Laptop, PartyPopper, Plane, ShieldCheck } from 'lucide-react';
import { ADULTS_ONLY, isAdultYear, isUnderageYear, latestAdultBirthYear } from '@/lib/age';
import { Button } from '@/components/ui/button';
import { Chip } from '@/components/ui/chip';
import { Field, Input } from '@/components/ui/input';
import { Logo } from '@/components/ui/logo';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import api, { apiErrorField, apiErrorMessage } from '@/lib/api';
import { formatMoney } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { User } from '@/types';
import { ProgressDots } from '@/components/onboarding/ProgressDots';
import { CurrencyPicker, currencyName } from '@/components/onboarding/CurrencyPicker';
import { AmountInput } from '@/components/onboarding/AmountInput';
import { MAX_AMOUNT, parseAmount } from '@/lib/amount';
import { PaydayPicker, paydayLabel } from '@/components/onboarding/PaydayPicker';
import { ThemeChoice } from '@/components/onboarding/ThemeChoice';

const TOTAL_STEPS = 4;
const CURRENT_YEAR = new Date().getFullYear();
const MIN_BIRTH_YEAR = 1900;
const MAX_BIRTH_YEAR = latestAdultBirthYear();

const GOAL_SUGGESTIONS = [
  { name: 'New laptop', Icon: Laptop },
  { name: 'Erasmus trip', Icon: Plane },
  { name: 'Rent deposit', Icon: House },
  { name: 'Emergency fund', Icon: ShieldCheck },
];

interface Answers {
  displayName: string;
  currency: string;
  birthYear: string;
  monthlyIncome: string;
  payday: number | null;
  goalName: string;
  goalTarget: string;
  goalDeadline: string;
}

interface OnboardingPayload {
  displayName?: string | null;
  currency?: string;
  birthYear?: number;
  monthlyIncome?: number;
  payday?: number;
  goal?: { name: string; targetAmount: number; deadline?: string | null };
}

type Errors = Partial<Record<'displayName' | 'birthYear' | 'monthlyIncome' | 'goalName' | 'goalTarget' | 'goalDeadline', string>>;

function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Empty is fine (null); anything else has to be an amount. */
const optionalAmount = (raw: string) => (raw.trim() ? parseAmount(raw) : null);

/** Client-side checks for one step; mirrors the server rules with friendlier wording. */
function validateStep(step: number, a: Answers): Errors {
  const e: Errors = {};
  if (step === 0 && a.displayName.trim().length > 40) e.displayName = 'Keep it under 40 characters.';
  if (step === 1) {
    const y = Number(a.birthYear);
    if (!a.birthYear.trim()) e.birthYear = 'Add your birth year to carry on.';
    else if (!Number.isInteger(y) || y < MIN_BIRTH_YEAR) e.birthYear = 'That year looks off. Try four digits, like 2004.';
    else if (y > MAX_BIRTH_YEAR) e.birthYear = `${ADULTS_ONLY} Double-check that year?`;
  }
  if (step === 2) {
    const income = optionalAmount(a.monthlyIncome);
    if (income !== null && (Number.isNaN(income) || income < 0)) e.monthlyIncome = 'That amount looks off. Numbers only, please.';
    else if (income !== null && income > MAX_AMOUNT) e.monthlyIncome = 'That’s a lot of zeros. Try a smaller amount.';
  }
  if (step === 3) {
    const name = a.goalName.trim();
    const target = optionalAmount(a.goalTarget);
    if (name && target === null) e.goalTarget = 'How much do you need? Add a target.';
    if (!name && target !== null) e.goalName = 'Give your goal a name.';
    if (name.length > 60) e.goalName = 'Keep the goal name under 60 characters.';
    if (target !== null && (Number.isNaN(target) || target <= 0)) e.goalTarget = 'The target should be more than zero.';
    else if (target !== null && target > MAX_AMOUNT) e.goalTarget = 'That’s a lot of zeros. Try a smaller amount.';
    if (a.goalDeadline && a.goalDeadline < todayIso()) e.goalDeadline = 'Pick a date in the future.';
  }
  return e;
}

/** Only the steps the user confirmed with Continue end up in the request. */
function buildPayload(a: Answers, confirmed: boolean[]): OnboardingPayload {
  const p: OnboardingPayload = {};
  if (confirmed[0] && a.displayName.trim()) p.displayName = a.displayName.trim();
  if (confirmed[1]) p.currency = a.currency;
  // Required, so it goes along even when other steps are skipped.
  if (isAdultYear(a.birthYear)) p.birthYear = Number(a.birthYear);
  if (confirmed[2]) {
    const income = optionalAmount(a.monthlyIncome);
    if (income !== null && !Number.isNaN(income)) p.monthlyIncome = income;
    if (a.payday) p.payday = a.payday;
  }
  if (confirmed[3]) {
    const target = optionalAmount(a.goalTarget);
    if (a.goalName.trim() && target !== null && !Number.isNaN(target)) {
      p.goal = { name: a.goalName.trim(), targetAmount: target, deadline: a.goalDeadline || null };
    }
  }
  return p;
}

/** Which step owns a field the API rejected. */
function stepForField(field: string | undefined): number | null {
  if (!field) return null;
  if (field === 'displayName') return 0;
  if (field === 'currency' || field === 'birthYear') return 1;
  if (field === 'monthlyIncome' || field === 'payday') return 2;
  if (field.startsWith('goal')) return 3;
  return null;
}

export default function OnboardingPage() {
  const { user, setUserData, deleteAccount } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [step, setStep] = useState(0);
  const [direction, setDirection] = useState<'forward' | 'back'>('forward');
  const [confirmed, setConfirmed] = useState<boolean[]>(() => Array(TOTAL_STEPS).fill(false));
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [answers, setAnswers] = useState<Answers>(() => ({
    displayName: user?.displayName ?? '',
    currency: user?.currency ?? 'EUR',
    birthYear: user?.birthYear ? String(user.birthYear) : '',
    monthlyIncome: user?.monthlyIncome ? String(user.monthlyIncome) : '',
    payday: user?.payday ?? null,
    goalName: '',
    goalTarget: '',
    goalDeadline: '',
  }));

  const set = <K extends keyof Answers>(key: K, value: Answers[K]) => {
    setAnswers((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => {
      const errKey = (
        { goalName: 'goalName', goalTarget: 'goalTarget', goalDeadline: 'goalDeadline', displayName: 'displayName', birthYear: 'birthYear', monthlyIncome: 'monthlyIncome' } as Record<string, keyof Errors>
      )[key];
      if (!errKey || !prev[errKey]) return prev;
      const next = { ...prev };
      delete next[errKey];
      return next;
    });
  };

  const name = confirmed[0] ? answers.displayName.trim().split(/\s+/)[0] : '';
  const isLast = step === TOTAL_STEPS - 1;
  const underage = isUnderageYear(answers.birthYear);

  const goTo = (next: number) => {
    setDirection(next > step ? 'forward' : 'back');
    setErrors({});
    setFormError(null);
    setStep(next);
    window.scrollTo({ top: 0 });
  };

  async function submit(finalConfirmed: boolean[]) {
    setSubmitting(true);
    setFormError(null);
    try {
      const { data } = await api.post<User>('/onboarding', buildPayload(answers, finalConfirmed));
      setUserData(data);
      showToast(data.displayName ? `You're all set, ${data.displayName.split(/\s+/)[0]}. Welcome to Vireo.` : "You're all set. Welcome to Vireo.");
      navigate('/', { replace: true });
    } catch (err) {
      const message = apiErrorMessage(err, 'We couldn’t save that. Try again in a moment.');
      const target = stepForField(apiErrorField(err));
      if (target !== null && target !== step) goTo(target);
      setFormError(message);
      setSubmitting(false);
    }
  }

  function advance(confirm: boolean) {
    if (confirm) {
      const stepErrors = validateStep(step, answers);
      if (Object.keys(stepErrors).length) {
        setErrors(stepErrors);
        return;
      }
    }
    const nextConfirmed = confirmed.map((c, i) => (i === step ? confirm : c));
    setConfirmed(nextConfirmed);
    if (isLast) void submit(nextConfirmed);
    else goTo(step + 1);
  }

  function skipAll() {
    if (isAdultYear(answers.birthYear)) {
      void submit(confirmed);
      return;
    }
    if (step !== 1) goTo(1);
    setErrors({ birthYear: 'Add your birth year first. It’s the one thing we need.' });
  }

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!submitting && !(step === 1 && underage)) advance(true);
  };

  const greeting = name ? `${name}, ` : '';

  const steps: { eyebrow: string; title: string; subtitle: string; body: ReactNode }[] = [
    {
      eyebrow: 'Welcome to Vireo',
      title: 'What should we call you?',
      subtitle: 'A first name or a nickname works. It’s just for the greetings.',
      body: (
        <Field label="Your name" htmlFor="onb-name" error={errors.displayName} hint={`${answers.displayName.length}/40`}>
          <Input
            id="onb-name"
            value={answers.displayName}
            onChange={(e) => set('displayName', e.target.value)}
            placeholder="e.g. Sam"
            maxLength={40}
            autoComplete="given-name"
            autoFocus
            className="h-14 font-display text-xl"
            aria-invalid={!!errors.displayName || undefined}
          />
        </Field>
      ),
    },
    {
      eyebrow: name ? `Nice to meet you, ${name}` : 'The basics',
      title: 'Your money',
      subtitle: 'Pick the currency you spend in. Every amount in Vireo uses it.',
      body: (
        <div className="flex flex-col gap-6">
          <div className="flex flex-col gap-2">
            <p id="onb-currency-label" className="text-caption font-medium text-text-2">
              Currency · <span className="text-text">{currencyName(answers.currency)}</span>
            </p>
            <CurrencyPicker value={answers.currency} onChange={(c) => set('currency', c)} labelledBy="onb-currency-label" />
          </div>
          <Field
            label="Birth year"
            htmlFor="onb-birth"
            error={errors.birthYear}
            hint="Vireo is for adults 18+, so we need it. Never shown to anyone."
          >
            <Input
              id="onb-birth"
              inputMode="numeric"
              autoComplete="bday-year"
              maxLength={4}
              value={answers.birthYear}
              onChange={(e) => set('birthYear', e.target.value.replace(/\D/g, ''))}
              placeholder={String(CURRENT_YEAR - 20)}
              className="tabular max-w-40"
              aria-invalid={!!errors.birthYear || underage || undefined}
            />
          </Field>
          {underage && (
            <div role="alert" className="flex flex-col items-start gap-3 rounded-md border border-caution/40 bg-caution/10 px-4 py-3 text-sm text-text">
              <p>
                <strong className="font-semibold">{ADULTS_ONLY}</strong> We can’t set you up with that birth year. Typo? Fix it above. If it’s right,
                come back when you’re 18. We can delete this account now so nothing is kept.
              </p>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="h-11"
                onClick={() => void deleteAccount().catch(() => setFormError('We couldn’t delete the account. Try again in a moment.'))}
              >
                Delete this account
              </Button>
            </div>
          )}
        </div>
      ),
    },
    {
      eyebrow: name ? `Okay ${name}, money talk` : 'Money in',
      title: 'Money in',
      subtitle: 'A job, family support, a scholarship: roughly how much lands each month?',
      body: (
        <div className="flex flex-col gap-6">
          <Field label="Typical monthly money in" htmlFor="onb-income" error={errors.monthlyIncome}>
            <AmountInput
              id="onb-income"
              value={answers.monthlyIncome}
              onChange={(v) => set('monthlyIncome', v)}
              currency={answers.currency}
              invalid={!!errors.monthlyIncome}
              size="lg"
            />
          </Field>
          <div className="flex flex-col gap-2">
            <div className="flex items-baseline justify-between gap-3">
              <p id="onb-payday-label" className="text-caption font-medium text-text-2">
                Payday
              </p>
              <p className="text-caption text-text-3">{answers.payday ? `On ${paydayLabel(answers.payday)}` : 'Day of the month'}</p>
            </div>
            <PaydayPicker value={answers.payday} onChange={(d) => set('payday', d)} labelledBy="onb-payday-label" />
          </div>
          <p className="rounded-md bg-brand-tint px-4 py-3 text-caption text-text-2">
            We’ll add a repeating <span className="font-medium text-text">“Monthly money in”</span> entry
            {answers.payday ? ` on ${paydayLabel(answers.payday)}` : ''} so your forecast knows what’s coming.
          </p>
        </div>
      ),
    },
    {
      eyebrow: name ? `Last one, ${name}` : 'Last one',
      title: 'One thing you’re saving for',
      subtitle: 'Big or small. Naming it makes it way more likely to happen.',
      body: (
        <div className="flex flex-col gap-6">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Goal ideas">
            {GOAL_SUGGESTIONS.map(({ name: idea, Icon }) => (
              <Chip
                key={idea}
                selected={answers.goalName === idea}
                onClick={() => set('goalName', answers.goalName === idea ? '' : idea)}
                icon={<Icon aria-hidden="true" />}
                className="h-11"
              >
                {idea}
              </Chip>
            ))}
          </div>
          <Field label="Goal" htmlFor="onb-goal" error={errors.goalName}>
            <Input
              id="onb-goal"
              value={answers.goalName}
              onChange={(e) => set('goalName', e.target.value)}
              placeholder="e.g. New laptop"
              maxLength={60}
              aria-invalid={!!errors.goalName || undefined}
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Target" htmlFor="onb-target" error={errors.goalTarget}>
              <AmountInput
                id="onb-target"
                value={answers.goalTarget}
                onChange={(v) => set('goalTarget', v)}
                currency={answers.currency}
                invalid={!!errors.goalTarget}
              />
            </Field>
            <Field label="By when? (optional)" htmlFor="onb-deadline" error={errors.goalDeadline}>
              <Input
                id="onb-deadline"
                type="date"
                min={todayIso()}
                value={answers.goalDeadline}
                onChange={(e) => set('goalDeadline', e.target.value)}
                aria-invalid={!!errors.goalDeadline || undefined}
              />
            </Field>
          </div>
          <GoalPreview answers={answers} />
          <div className="flex flex-col gap-2 border-t border-border pt-6">
            <p className="text-caption font-medium text-text-2">Pick your look</p>
            <ThemeChoice />
          </div>
        </div>
      ),
    },
  ];

  const current = steps[step];

  return (
    <div className="relative flex min-h-dvh flex-col overflow-x-clip bg-bg text-text">
      {/* Soft brand glow behind the card on larger screens */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-40 left-1/2 hidden size-144 -translate-x-1/2 rounded-full bg-brand-tint blur-3xl lg:block"
      />

      <header className="relative z-10 mx-auto flex w-full max-w-xl items-center justify-between gap-4 px-5 pt-5 lg:pt-10">
        <Logo className="h-7" />
        <Button variant="ghost" size="sm" onClick={skipAll} disabled={submitting || underage}>
          Skip all
        </Button>
      </header>

      <main className="flex flex-1 flex-col">
        <form onSubmit={onSubmit} noValidate className="relative z-10 mx-auto flex w-full max-w-xl flex-1 flex-col px-5 pt-6 lg:pt-10">
          <div className="flex flex-1 flex-col lg:flex-none lg:rounded-xl lg:border lg:border-border lg:bg-surface lg:p-10 lg:shadow-float">
            <div className="flex items-center justify-between gap-3">
              <ProgressDots total={TOTAL_STEPS} current={step} />
              <span className="tabular text-caption text-text-3">
                {step + 1} of {TOTAL_STEPS}
              </span>
            </div>

            <div
              key={step}
              className={cn(
                'mt-8 flex flex-col animate-in fade-in-0 duration-(--dur-slow) ease-vireo motion-reduce:animate-none',
                direction === 'forward' ? 'slide-in-from-right-6' : 'slide-in-from-left-6',
              )}
            >
              <p className="text-caption font-medium text-brand-soft">{current.eyebrow}</p>
              <h1 className="mt-2 font-display text-3xl leading-tight font-semibold text-text lg:text-4xl">{current.title}</h1>
              <p className="mt-3 text-base text-text-2">{current.subtitle}</p>
              <div className="mt-8">{current.body}</div>
            </div>

            {formError && (
              <p role="alert" className="mt-6 rounded-md border border-negative/40 bg-surface-2 px-4 py-3 text-sm text-negative">
                {formError}
              </p>
            )}

            {/* Footer: sticky on phones so the main action is always under the thumb */}
            <div className="sticky bottom-0 -mx-5 mt-auto flex items-center gap-2 border-t border-border bg-bg/90 px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] backdrop-blur-md lg:static lg:mx-0 lg:mt-10 lg:border-0 lg:bg-transparent lg:p-0 lg:backdrop-blur-none">
              {step > 0 ? (
                <Button type="button" variant="ghost" size="icon" aria-label="Back" onClick={() => goTo(step - 1)} disabled={submitting}>
                  <ArrowLeft />
                </Button>
              ) : (
                <span className="size-11" aria-hidden="true" />
              )}
              <div className="ml-auto flex items-center gap-2">
                {/* The birth year step can't be skipped. */}
                {step !== 1 && (
                  <Button type="button" variant="ghost" onClick={() => advance(false)} disabled={submitting}>
                    Skip
                  </Button>
                )}
                <Button type="submit" loading={submitting} disabled={step === 1 && underage} className="min-w-32">
                  {isLast ? (
                    <>
                      Let’s go <PartyPopper />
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
          <p className="hidden py-6 text-center text-caption text-text-3 lg:block">
            {greeting ? `${greeting}you can change all of this later in Settings.` : 'You can change all of this later in Settings.'}
          </p>
        </form>
      </main>
    </div>
  );
}

/** Tiny live summary of the goal, so the numbers feel real. */
function GoalPreview({ answers }: { answers: Answers }) {
  const target = optionalAmount(answers.goalTarget);
  const name = answers.goalName.trim();
  if (!name || target === null || Number.isNaN(target) || target <= 0) return null;
  const months = answers.goalDeadline ? monthsUntil(answers.goalDeadline) : null;
  return (
    <div className="flex items-center gap-3 rounded-md border border-border bg-surface-2 px-4 py-3">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-brand-tint text-brand-soft">
        <PartyPopper className="size-4" aria-hidden="true" />
      </span>
      <p className="text-caption text-text-2">
        <span className="font-medium text-text">{name}</span> · <span className="tabular">{formatMoney(target, answers.currency, { decimals: 0 })}</span>
        {months && months > 0 ? (
          <>
            {' '}
            — about <span className="tabular font-medium text-text">{formatMoney(Math.ceil(target / months), answers.currency, { decimals: 0 })}</span> a
            month gets you there.
          </>
        ) : (
          '. Locked in.'
        )}
      </p>
    </div>
  );
}

function monthsUntil(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number);
  const now = new Date();
  const diff = (y - now.getFullYear()) * 12 + (m - 1 - now.getMonth()) + (d >= now.getDate() ? 0 : -1);
  return Math.max(1, diff);
}
