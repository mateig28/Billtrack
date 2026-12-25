import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import api from '@/lib/api';
import { Camera, Compass, HandCoins, Mic, Sprout, Trophy, Users, type LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Logo } from '@/components/ui/logo';
import { BrandGlow, PublicTopBar } from '@/components/auth/AuthShell';
import { DemoButton } from '@/components/auth/DemoButton';
import { PhoneMockup } from '@/components/auth/PhoneMockup';
import { ADULTS_ONLY } from '@/lib/age';

interface Problem {
  icon: LucideIcon;
  quote: string;
  answer: string;
  features: string[];
}

const PROBLEMS: Problem[] = [
  {
    icon: Camera,
    quote: '“I never log anything.”',
    answer: 'Snap a receipt, drop in a bank statement, set it and forget it. Vireo does the typing.',
    features: ['Snap & Track', 'Statement import', 'Repeating payments'],
  },
  {
    icon: Compass,
    quote: '“Where did it all go?”',
    answer: 'See where your money went, which subscriptions bite, and whether you can afford it before you buy.',
    features: ['Forecast', 'Forgotten subscriptions', 'Can I afford it?'],
  },
  {
    icon: Sprout,
    quote: '“Saving feels pointless.”',
    answer: 'Meet the you at 30 your habits are building — then watch small choices add up.',
    features: ['Future You', 'What-if', 'Impulse Guard'],
  },
];

function Hero() {
  return (
    <section className="mx-auto grid w-full max-w-6xl items-center gap-12 px-5 pb-16 pt-8 sm:px-8 sm:pt-14 lg:grid-cols-[1.1fr_1fr] lg:gap-8 lg:pb-24 lg:pt-20">
      <div className="flex flex-col items-center text-center lg:items-start lg:text-left">
        <Logo variant="lockup" className="mb-8 h-10 sm:h-12" title="Vireo" />
        <h1 className="font-display-tight text-balance text-4xl leading-[1.05] text-text sm:text-5xl lg:text-6xl">
          Money that grows <span className="text-brand-soft">with you.</span>
        </h1>
        <p className="mt-5 max-w-xl text-pretty text-base text-text-2 sm:text-lg">
          <strong className="font-semibold text-text">The money app for students and first-jobbers.</strong> Vireo logs your spending for you, shows where it's heading, and introduces you to the person your habits are building.
        </p>
        <div className="mt-8 flex w-full max-w-sm flex-col gap-3 sm:max-w-none sm:flex-row sm:justify-center lg:justify-start">
          <DemoButton className="w-full sm:w-auto" />
          <Button asChild variant="secondary" size="lg" className="w-full sm:w-auto">
            <Link to="/signup">Create account</Link>
          </Button>
        </div>
        <p className="mt-5 text-sm text-text-3">
          Already in?{' '}
          <Link to="/login" className="font-medium text-brand-soft underline-offset-4 hover:underline">
            Log in
          </Link>
        </p>
      </div>
      <div className="relative flex justify-center">
        <div aria-hidden="true" className="absolute inset-x-8 top-1/4 h-1/2 rounded-full bg-brand-soft/15 blur-3xl dark:bg-brand/30" />
        <PhoneMockup className="relative" />
      </div>
    </section>
  );
}

function Problems() {
  return (
    <section aria-labelledby="problems-title" className="mx-auto w-full max-w-6xl px-5 pb-20 sm:px-8 lg:pb-28">
      <div className="mb-10 flex flex-col items-center text-center">
        <p className="label-caps text-brand-soft">Three problems, handled</p>
        <h2 id="problems-title" className="font-display-tight mt-3 max-w-2xl text-balance text-3xl text-text sm:text-4xl">
          Built for your first real money.
        </h2>
        <p className="mt-3 max-w-lg text-pretty text-text-2">Barista shifts, family support, a first paycheck, rent to split. Vireo keeps up so you don't have to.</p>
      </div>
      <ul className="grid gap-4 md:grid-cols-3">
        {PROBLEMS.map(({ icon: Icon, quote, answer, features }) => (
          <li
            key={quote}
            className="group flex flex-col gap-4 rounded-xl border border-border bg-surface p-6 transition-colors duration-(--dur) ease-vireo hover:border-border-strong"
          >
            <span className="inline-flex size-11 items-center justify-center rounded-md bg-brand-tint text-brand-soft">
              <Icon className="size-5" strokeWidth={1.75} aria-hidden="true" />
            </span>
            <h3 className="font-display-tight text-xl text-text">{quote}</h3>
            <p className="text-sm leading-relaxed text-text-2">{answer}</p>
            <ul className="mt-auto flex flex-wrap gap-1.5 pt-2" aria-label="Features">
              {features.map((f) => (
                <li key={f} className="rounded-pill border border-border px-2.5 py-1 text-xs font-medium text-text-2">
                  {f}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </section>
  );
}

const FRIENDS: { icon: LucideIcon; title: string; text: string }[] = [
  { icon: Users, title: 'Split anything', text: 'Dinner, rent, the trip. Five ways to divide it, and the fewest payments to square up.' },
  { icon: HandCoins, title: 'Get paid back', text: 'IOUs with due dates and instalments, plus a polite nudge when memories fade.' },
  { icon: Mic, title: 'Just say it', text: '“12 euro pizza with Mara and Leo, I paid.” Check the card, save, done.' },
  { icon: Trophy, title: 'Challenge each other', text: 'No-spend weekends and delivery detoxes are easier with company.' },
];

function Friends() {
  return (
    <section aria-labelledby="friends-title" className="mx-auto w-full max-w-6xl px-5 pb-20 sm:px-8 lg:pb-28">
      <div className="mb-10 flex flex-col items-center text-center">
        <p className="label-caps text-brand-soft">Money with friends</p>
        <h2 id="friends-title" className="font-display-tight mt-3 max-w-2xl text-balance text-3xl text-text sm:text-4xl">
          Split it, keep the friendship.
        </h2>
        <p className="mt-3 max-w-lg text-pretty text-text-2">Friends see what you share with them, never your balance or your spending.</p>
      </div>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {FRIENDS.map(({ icon: Icon, title, text }) => (
          <li key={title} className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-6">
            <span className="inline-flex size-11 items-center justify-center rounded-md bg-brand-tint text-brand-soft">
              <Icon className="size-5" strokeWidth={1.75} aria-hidden="true" />
            </span>
            <h3 className="font-display-tight text-lg text-text">{title}</h3>
            <p className="text-sm leading-relaxed text-text-2">{text}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

function ClosingCta() {
  return (
    <section className="mx-auto w-full max-w-6xl px-5 pb-16 sm:px-8">
      <div className="relative overflow-hidden rounded-xl border border-border bg-surface px-6 py-12 text-center sm:px-12">
        <div aria-hidden="true" className="pointer-events-none absolute -bottom-32 left-1/2 size-96 -translate-x-1/2 rounded-full bg-brand-soft/10 blur-3xl dark:bg-brand/20" />
        <div className="relative flex flex-col items-center">
          <Logo variant="mark" className="mb-5 h-12" title="Vireo" />
          <h2 className="font-display-tight max-w-xl text-balance text-2xl text-text sm:text-3xl">Poke around Alex's money first.</h2>
          <p className="mt-3 max-w-md text-pretty text-sm text-text-2 sm:text-base">
            Alex is a second-year student. A flat, four friends and a year and a half of fictional money, ready to explore. No email, no card.
          </p>
          <DemoButton className="mt-7 w-full max-w-xs sm:w-auto sm:max-w-none" />
        </div>
      </div>
    </section>
  );
}

export default function WelcomePage() {
  // Wake the server while people read, so the demo opens fast. Nothing depends on the answer.
  useEffect(() => {
    const timer = window.setTimeout(() => void api.get('/demo/warm').catch(() => undefined), 300);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <div className="relative min-h-dvh shrink-0 overflow-x-clip bg-bg text-text">
      <BrandGlow />
      <PublicTopBar logo="mark">
        <Button asChild variant="ghost" size="sm" className="h-11 px-3">
          <Link to="/login">Log in</Link>
        </Button>
      </PublicTopBar>
      <main className="relative z-10">
        <Hero />
        <Problems />
        <Friends />
        <ClosingCta />
      </main>
      <footer className="relative z-10 border-t border-border">
        <div className="mx-auto flex w-full max-w-6xl flex-col items-center gap-3 px-5 py-8 text-center text-caption text-text-3 sm:flex-row sm:justify-between sm:px-8 sm:text-left">
          <Logo variant="lockup" className="h-6 opacity-80" title="Vireo" />
          <p>{ADULTS_ONLY} Educational tool, not financial advice. Built in one week for Checkpoint 2026.</p>
        </div>
      </footer>
    </div>
  );
}
