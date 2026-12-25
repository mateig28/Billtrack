import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowLeft, ArrowRight, PartyPopper, X } from 'lucide-react';
import { isAdultYear, isUnderageYear } from '@/lib/age';
import { Button } from '@/components/ui/button';
import { Logo } from '@/components/ui/logo';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/context/AuthContext';
import api, { apiErrorField, apiErrorMessage } from '@/lib/api';
import { formatMoney } from '@/lib/format';
import { COST_PRESETS, costKeysFor, INCOME_PRESETS, incomeKeysFor } from '@/lib/personalize';
import { useTheme } from '@/lib/theme';
import { cn } from '@/lib/utils';
import type { User } from '@/types';
import { buildPayload, handleFrom, initialAnswers, itemsFrom, monthlyIncome, STEPS, stepForField, toggle, validateStep, type Answers, type Errors, type Existing, type SetupResult, type StepId } from '@/components/onboarding/answers';
import { CurrencyPicker, currencyName } from '@/components/onboarding/CurrencyPicker';
import { GoalsStep } from '@/components/onboarding/GoalsStep';
import { ItemPicker } from '@/components/onboarding/ItemPicker';
import { NameStep } from '@/components/onboarding/NameStep';
import { OptionCard } from '@/components/onboarding/OptionCard';
import { COST_ICONS, HOMES, INCOME_ICONS, LOGGING, MAX_GOALS, SITUATIONS, TONES } from '@/components/onboarding/options';
import { SetupSummary } from '@/components/onboarding/SetupSummary';
import { StrugglesStep } from '@/components/onboarding/StrugglesStep';
import { ThemeChoice } from '@/components/onboarding/ThemeChoice';
import { RangeField } from '@/components/future/RangeField';
import { HandleInput } from '@/components/friends/HandleForm';
import { sendPendingInvite } from '@/components/friends/invite';
import { showToast } from '@/lib/toast';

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
  }, [result]);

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

  // A new question: move there, so screen readers read it out and Tab starts from it.
  const heading = useRef<HTMLHeadingElement>(null);
  const shownIndex = useRef(index);
  useEffect(() => {
    if (shownIndex.current === index) return;
    shownIndex.current = index;
    heading.current?.focus({ preventScroll: true });
  }, [index]);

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

  const income = monthlyIncome(answers) || user?.monthlyIncome || 0;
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
        <NameStep
          answers={answers}
          errors={errors}
          set={set}
          again={again}
          underage={underage}
          onDelete={() => void deleteAccount().catch(() => setFormError('We couldn’t delete the account. Try again in a moment.'))}
        />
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
      body: <GoalsStep answers={answers} errors={errors} set={set} existing={existing?.goals.map((g) => g.name) ?? []} />,
    },
    struggles: {
      eyebrow: 'Honest hour',
      title: 'What trips you up the most?',
      subtitle: 'Pick up to two. This decides what your Home shows first.',
      body: <StrugglesStep answers={answers} set={set} income={income} />,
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
                <h1 ref={heading} tabIndex={-1} className="mt-2 font-display text-3xl leading-tight font-semibold text-text outline-none">{screen.title}</h1>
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
