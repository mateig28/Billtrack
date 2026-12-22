# Vireo — Money that grows with you.

## What it is

Vireo is the money app for students and first-jobbers (18–25): barista shifts, family support, a scholarship, rent to split. It tackles three things that make money apps easy to quit:

1. **“I never log anything.”** So Vireo does the typing.
2. **“Where did it all go?”** So Vireo shows where it went, and where it is heading.
3. **“Saving feels pointless.”** So Vireo introduces you to the person your habits are building.

Open the live app and tap **Try the demo — no sign-up**. You get your own copy of Alex, a fictional 20-year-old second-year student in a shared flat, with six months of money life: https://billtrack-ten.vercel.app

## Where it started

This is the next version of **Billtrack**, a family budgeting app we had left unfinished. It was Romanian-only, everything was typed in by hand, and accounts could only be created by an admin.

The last commit before kickoff (30 April 2026):
https://github.com/mateig28/Billtrack/commit/452f367ea4cf763536ce58960b3f777d4ce5b961

You can still use it, translated to English so you can read it:
https://billtrack-git-baseline-demo-en-mateig28s-projects.vercel.app

## What we shipped this week

### Never type it twice

- **Snap & Track:** photograph a receipt or a banking screenshot and get transactions, with an optional item-by-item split.
- **Statement import:** a CSV from Revolut or almost any bank. Columns are detected, duplicates and top-ups skipped, categories suggested, and the whole import can be undone for 24 hours.
- **Categories that learn** from your corrections.
- **Repeating payments** that add themselves on the day.

### Know where it goes

- **90-day forecast** with paydays, big bills, the lowest point and a safe-to-spend figure.
- **Can I afford it?** A straight answer, the effect on each goal, and the date it gets comfortable.
- **Forgotten subscriptions** detected from your history, with yearly cost and price rises.
- **Insight cards** on Home with one-tap actions.
- **Roast my month:** a gentle or brutal recap on a shareable card.

### Make saving feel real

- **Future You:** your habits projected to an age you pick, next to an upgraded you.
- **Talk to Future You:** a chat that looks up your own numbers before answering.
- **What-if:** monthly amounts, years and returns, linked to your goals.
- **Impulse Guard:** a cooldown for wants, with the price shown in hours of work.

### Ready for anyone

A new name and design (dark and light), a phone-first layout you can install, a landing page, a no-sign-up demo, self-serve accounts with a 60-second setup, any currency, account deletion, and English everywhere. Vireo is for adults 18+.

## How we built it

- React 19, TypeScript, Vite, Tailwind CSS v4 and shadcn/ui on the front.
- Express and Prisma on PostgreSQL (Neon), hosted on Vercel with a daily cron for repeating payments.
- Gemini through the Vercel AI SDK, with structured output checked by zod, a cache, a rate limiter and a chain of fallback models.
- The money maths (forecast, goals, subscriptions, insights) is plain code with unit tests. AI reads photos and statements and writes words; it does not do the arithmetic.
- The code was written by Claude Code under the owner's direction, with parallel sub-agents for independent screens, and checked with Playwright on phone and desktop widths in both themes.

## Challenges

- **A green deploy with a dead API.** A new AI library version worked locally and passed the build, then crashed every route in production. Now we check the live health endpoint after every push.
- **Free-tier AI is often busy.** Models return overload and quota errors, so every AI feature has a fallback chain and a way to carry on without it, and the demo's answers are prepared ahead.
- **An honest forecast.** A payment that repeats must not also count as everyday spending, and one big purchase should not make every future month look expensive.
- **Subscription or habit?** The detector needs at least three charges with a steady rhythm and a steady amount, and ignores things like groceries and eating out.
- **Old bugs came along.** We found that buying a finished goal took the money twice, and fixed it.

## What's next

- Bank sync through Open Banking
- Squad goals shared with friends
- Multi-currency conversion
- Logging by Telegram message
- A native app
