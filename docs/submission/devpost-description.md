# Vireo — Money that grows with you.

## What it is

Vireo is built for students and first-jobbers (18–25): barista shifts, family support, a scholarship, rent to split. It tackles four things that make money apps easy to quit:

1. **“I never log anything.”** So Vireo does the typing.
2. **“Where did it all go?”** So Vireo shows where it went, and where it is heading.
3. **“Saving feels pointless.”** So Vireo introduces you to the person your habits are building.
4. **“Who owes who?”** So Vireo keeps score with your friends, politely.

Open the live app and tap **Try the demo — no sign-up**. You get your own copy of Alex, a fictional 20-year-old second-year student in a shared flat, with a year and a half of money life: a summer job, a chaotic first year, a balance of almost nothing one November, an internship, and a second year that is going a lot better: https://usevireo.vercel.app

## Where it started

This is the next version of **Billtrack**, a personal budgeting app we had left unfinished. It was Romanian-only, everything was typed in by hand, and accounts could only be created by an admin.

The last commit before kickoff (30 April 2026):
https://github.com/mateig28/Billtrack/commit/452f367ea4cf763536ce58960b3f777d4ce5b961

You can still use it, translated to English so you can read it:
https://billtrack-git-baseline-demo-en-mateig28s-projects.vercel.app

## What we shipped this week

### Money with friends

- **Split bills** five ways, **groups** for flats and trips with the fewest payments to settle, **IOUs** with instalments, confirmed settle-ups and nudges. Friends never see your finances; guests work without an account.

### Say it, save it

- **Speak it:** one sentence becomes expenses, income, splits or IOUs, with a card to check first.

### Keep it going

- **Challenges, streaks and badges**, alone or with friends.
- **Auto-save rules** that set money aside for your goals (on paper: Vireo never moves real money), with monthly caps and undo.
- **Money calendar, notification inbox and web push, monthly PDF report.**

### Never type it twice

- **Snap & Track:** photograph a receipt or a banking screenshot and get transactions, with an optional item-by-item split.
- **Statement import:** a CSV from Revolut or almost any bank. Columns are detected, duplicates and top-ups skipped, categories suggested, and the whole import can be undone for 24 hours.
- **Categories that learn** from your corrections.
- **Repeating payments** that add themselves on the day.

### Know where it goes

- **90-day forecast** with paydays, big bills, the lowest point and a safe-to-spend figure.
- **Can I afford it?** A straight answer, the effect on each goal, and the date it gets comfortable.
- **Forgotten subscriptions** detected from your history, with yearly cost and price rises.
- **Worth knowing:** short insight cards on Home with one-tap actions.
- **Roast my month:** a gentle or brutal recap on a shareable card.
- **Your whole history:** search every transaction since day one, and compare any stretch with the one before it or with the same days last year.

### Make saving feel real

- **Future You:** your habits projected to an age you pick, next to an upgraded you.
- **Ask Future You, from anywhere:** a chat on Home that looks up your own numbers before answering. Wishlist items, goals, price checks and insight cards open the same conversation with the question already typed. It remembers far enough to tell you if you're doing better than in first year.
- **What-if:** monthly amounts, years and returns, linked to your goals.
- **Impulse Guard:** a cooldown for wants, with the price shown in hours of work.

### Yours from the first minute

- **A setup where every answer does something:** eleven quick steps, mostly taps. Your pay and bills become repeating payments, your goals and budgets are ready, and Future You talks the way you like: gentle, balanced or brutally honest.
- **Home in your order:** say what trips you up (impulse buys, food delivery, running out before payday…) and the right card moves to the top.
- **Change it any time** in Settings. Nothing gets doubled.

### Ready for anyone

Every everyday job starts within two taps of Home, deletes can be undone, and an automated scan (axe, WCAG 2.2 AA) finds no serious accessibility issue on any screen in either theme.

A new name and design (dark and light), a phone-first layout you can install, a landing page, a no-sign-up demo, self-serve accounts, any currency, account deletion, and English everywhere. Vireo is for adults 18+.

## How we built it

- React 19, TypeScript, Vite, Tailwind CSS v4 and shadcn/ui on the front.
- Express and Prisma on PostgreSQL (Neon), hosted on Vercel with scheduled jobs: repeating payments daily, reminders and auto-saves hourly. Web Push for notifications, PDFKit for the report.
- Gemini through the Vercel AI SDK, with structured output checked by zod, a cache, a rate limiter and a chain of fallback models.
- The money maths (forecast, goals, subscriptions, insights) is plain code with unit tests. AI reads photos and statements and writes words; it does not do the arithmetic.
- The code was written by Claude Code under the owner's direction, with parallel sub-agents for independent screens, and checked with Playwright on phone and desktop widths in both themes, including a test that counts taps.

## Challenges

- **Shared money without double counting.** If you pay a €60 dinner for three, only €20 is your spending. The rest is money lent, which moves your balance but not your reports.
- **Testing two-sided features alone.** Friends, confirmations and nudges need a second person, so the demo has friends who answer by themselves.
- **A green deploy with a dead API.** A new AI library version worked locally and passed the build, then crashed every route in production. Now we check the live health endpoint after every push.
- **Free-tier AI is often busy.** Models return overload and quota errors, so every AI feature has a fallback chain and a way to carry on without it, and the demo's answers are prepared ahead.
- **An honest forecast.** A payment that repeats must not also count as everyday spending, and one big purchase should not make every future month look expensive.
- **Personal, without a black box.** Your answers pick the Home order, budgets and insights through plain rules we can test, so the same answers always give the same app.
- **Fair comparisons.** Half a December always looks cheap next to a full November, so a running month is only compared with the same days.
- **Subscription or habit?** The detector needs at least three charges with a steady rhythm and a steady amount, and ignores things like groceries and eating out.
- **Old bugs came along.** We found that buying a finished goal took the money twice, and fixed it.

## What's next

- Bank sync through Open Banking
- Shared savings goals with friends
- Multi-currency conversion
- Logging by Telegram message
- A native app
