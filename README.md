<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="brand/vireo-logo-stacked-dark.svg">
    <img src="brand/vireo-logo-stacked-light.svg" alt="Vireo" width="220">
  </picture>
</p>

<p align="center"><b>Money that grows with you.</b></p>

<p align="center">
  The money app for students and first-jobbers (18–25): shifts, family support, a scholarship, rent to split.
</p>

<p align="center">Vireo is for adults 18+.</p>

<p align="center">
  <a href="https://billtrack-ten.vercel.app"><b>Open Vireo</b></a> → tap <b>“Try the demo — no sign-up”</b>
</p>

> **Pre-Checkpoint baseline:** commit [`452f367`](https://github.com/mateig28/Billtrack/commit/452f367ea4cf763536ce58960b3f777d4ce5b961) (30 Apr 2026) — tag [`checkpoint-baseline`](https://github.com/mateig28/Billtrack/tree/checkpoint-baseline). Everything after it was built during Checkpoint week (21–27 Dec 2026).

The demo gives you your own copy of **Alex**, a fictional 20-year-old second-year student in a shared flat, with a year and a half of money life: a summer job, a chaotic first year, a balance of almost nothing one November, an internship, and a second year that is going a lot better. Poke at anything. It resets after 24 hours and nobody else sees your changes.

## Before → After

Vireo used to be **Billtrack**, a family budgeting app where every transaction was typed in by hand and only an admin could create accounts.

**[Try the original Billtrack](https://billtrack-git-baseline-demo-en-mateig28s-projects.vercel.app)**, an English copy of the baseline so you can read it. Log in with `judge` / `checkpoint2026` (a view-only account with sample data: accounts there are created by an admin, which was rather the point). The untouched Romanian original lives on the `baseline-demo` branch. Details in [docs/BASELINE.md](docs/BASELINE.md).

<table>
  <tr>
    <th width="50%">Billtrack (before)</th>
    <th width="50%">Vireo (after)</th>
  </tr>
  <tr>
    <td align="center"><img src="docs/before/en/01-login-mobile.png" width="240" alt="Old login: no way to sign up"></td>
    <td align="center"><img src="docs/submission/screenshots/01-landing.png" width="260" alt="Vireo landing page with Try the demo"></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/before/en/02-dashboard-mobile.png" width="240" alt="Old dashboard"></td>
    <td align="center"><img src="docs/submission/screenshots/after-home.png" width="260" alt="Vireo home with safe to spend"></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/before/en/04-add-expense-form-mobile.png" width="240" alt="Old add expense form"></td>
    <td align="center"><img src="docs/submission/screenshots/after-add.png" width="260" alt="Vireo add transaction sheet"></td>
  </tr>
</table>

## What's new this week

### “Who owes who?”

- **Friends, groups and split bills** — five ways to split, simplified settle-ups, IOUs with instalments, confirmed payments, nudges, guests.
- **Speak it** — “12 euro pizza with Mara and Leo, I paid” becomes a split you can check and save.
- **Challenges, streaks and badges** — alone or with friends.
- **Auto-save rules** — paycheck slice, round-ups, delivery tax, month-end sweep; capped and undoable.
- **Money calendar, notifications (with web push) and a monthly PDF report.**
- **Two taps to anything** — split, settle, check a price or get last month's report. Deleted something by mistake? Undo.

### “I never log anything.”

- **Snap & Track** — photograph a receipt or a banking screenshot and it becomes transactions. Split a receipt by item if you like.
- **Statement import** — drop in a CSV from Revolut or almost any bank. Columns are worked out, duplicates and top-ups skipped, everything categorised for you to check. Undo within 24 hours.
- **Categories that learn** — fix a shop once and later imports remember it.
- **Repeating payments** — rent, bills, your scholarship, subscriptions: set once, added on the day.

### “Where did it all go?”

- **Forecast** — your balance for the next 90 days, with paydays, big bills and the lowest point marked. Home shows what is safe to spend until money next arrives.
- **Can I afford it?** — type a price, get a straight answer and what it does to your goals.
- **Forgotten subscriptions** — charges that keep coming back, what they cost a year, and price rises.
- **Worth knowing** — short cards on Home: a budget running out, money that just arrived, a goal falling behind.
- **Roast my month** — a gentle or brutal recap on a card you can save and share.
- **Your whole history** — search and scroll every transaction, and compare any stretch with the one before or the same days last year.

### “Saving feels pointless.”

- **Future You** — pick an age and see what today's habits add up to, next to an upgraded you.
- **Ask Future You** — a chat on Home, and one tap away from any wishlist item, goal, price check or insight. Short answers built on your own numbers.
- **What-if** — play with monthly amounts and years, and see when each goal lands.
- **Impulse Guard** — park a want, sleep on it, then decide. See the price in hours of work.

### Yours from the first minute

- **A setup where every answer does something** — ten quick questions create your repeating payments, goals and budgets, and set how Future You talks to you.
- **Home in your order** — say what trips you up, and the card that helps moves to the top. Change it any time in Settings.

### And the foundations

New name and design, dark and light themes, a phone-first layout you can install, self-serve accounts for adults (18+), any currency, and everything in English. The full list is in [CHANGELOG.md](CHANGELOG.md).

<p align="center">
  <img src="docs/submission/screenshots/11-chat.png" width="800" alt="Asking Future You from Home">
</p>
<p align="center">
  <img src="docs/submission/screenshots/12-setup.png" width="260" alt="Setup: what trips you up the most?">
  <img src="docs/submission/screenshots/13-setup-ready.png" width="260" alt="Setup summary: what Vireo prepared">
  <img src="docs/submission/screenshots/10-home-light.png" width="260" alt="Home in the light theme">
</p>
<p align="center">
  <img src="docs/submission/screenshots/14-reports.png" width="800" alt="Reports: 18 months of money in and out">
</p>
<p align="center">
  <img src="docs/submission/screenshots/06-forecast.png" width="260" alt="90-day forecast">
  <img src="docs/submission/screenshots/07-wishlist.png" width="260" alt="Impulse Guard wishlist">
</p>
<p align="center">
  <img src="docs/submission/screenshots/04-import.png" width="260" alt="Statement import review">
  <img src="docs/submission/screenshots/08-subscriptions.png" width="260" alt="Detected subscriptions">
  <img src="docs/submission/screenshots/09-roast.png" width="260" alt="Roast my month card">
</p>

<p align="center">
  <img src="docs/submission/screenshots/15-friends.png" width="200" alt="Friends and balances">
  <img src="docs/submission/screenshots/16-voice.png" width="200" alt="A spoken sentence turned into a split">
  <img src="docs/submission/screenshots/17-challenges.png" width="200" alt="Challenges and streak">
  <img src="docs/submission/screenshots/18-calendar.png" width="200" alt="Money calendar">
</p>

## Architecture

```mermaid
flowchart LR
  subgraph Browser
    UI["React app (installable PWA)<br/>CSV parsing, photo resizing"]
  end
  subgraph Vercel
    Static["Static files"]
    API["Express API<br/>(serverless function)"]
    Cron["Cron jobs<br/>repeating payments, auto-save, reminders"]
  end
  subgraph Server["Inside the API"]
    Engine["Money engine<br/>forecast, goals, subscriptions, insights"]
    AI["AI layer<br/>cache, rate limit, model fallbacks"]
  end
  DB[("Postgres on Neon<br/>via Prisma")]
  Gemini["Google Gemini"]

  UI --> Static
  UI -->|"/api"| API
  Cron --> API
  API --> Engine
  API --> AI
  Engine --> DB
  API --> DB
  AI --> DB
  AI --> Gemini
```

The money maths is plain code with unit tests, not AI. Part of it is shared with the browser, so sliders respond instantly.

## Tech stack

| Layer | What we use |
|---|---|
| Front end | React 19, TypeScript, Vite, Tailwind CSS v4, shadcn/ui, Recharts, PWA |
| Back end | Node, Express, TypeScript, zod |
| Data | PostgreSQL (Neon), Prisma |
| AI | Vercel AI SDK with Google Gemini |
| Hosting | Vercel (static, serverless function, cron) |
| Testing | Vitest, Playwright, axe |

## How AI is used, and what it sees

All AI calls happen on the server. The browser never sees the API key, and the model is never sent a username or password.

| Feature | What is sent to Gemini |
|---|---|
| Snap & Track | The photo you choose |
| Statement import | Shop names and up to two raw description lines per new shop. For an unfamiliar bank layout, also the column headers and up to five rows |
| Talk to Future You | Your question, recent chat messages, display name, age, currency, and the figures it looks up (totals, shop names, purchase notes, goals, wishlist, repeating payments) |
| Roast my month | The month's totals: categories, top shops, biggest purchase, budgets and goal progress |
| Speak it | Your recording or sentence, the date, currency, category names, and your friends' and groups' names |
| Nudges (optional) | The friend's first name, amount, reason and tone |

The forecast, “Can I afford it?”, subscription detection, insights and Impulse Guard use no AI at all. When the AI is busy, the app says so and offers a way to finish by hand, or uses its own rules.

In the demo, the first answer on each suggested path (the five suggested questions, the first roast, the sample statement and receipt) is written ahead and ships with the app, with your demo account's live numbers filled in. Questions you type and “Roast me again” go to Gemini.

More in [docs/submission/ai-disclosure.md](docs/submission/ai-disclosure.md).

## Privacy

- Photos are read and not stored. What was read from them can be cached for up to seven days.
- Voice recordings go to Google's AI to be turned into entries and are never stored. If recording fails, your browser's own speech service may be used.
- Friends see only what you share with them: splits, debts and challenges. Never your balance or other spending.
- Statement files are read in your browser. Only the transactions you keep are saved.
- Vireo is for adults 18+. You confirm that when you sign up and give your birth year during setup; under 18 is refused. Accounts from before this rule are asked once.
- Passwords are stored hashed.
- **Delete my account** in Settings erases your account and your records.
- AI answers may be cached on our side to save quota, keyed by a fingerprint of the request.
- Vireo runs on Gemini's free tier. Under Google's terms, content sent on the free tier may be used to improve Google's products and may be reviewed by people (rules differ in the EEA, Switzerland and the UK). Don't put anything sensitive in notes or photos.
- Vireo is an educational tool, not financial advice.

## Run it locally

You need Node 22.12+ and a PostgreSQL database. A Gemini API key is optional; without it the AI features show their fallbacks.

```bash
git clone https://github.com/mateig28/Billtrack.git
cd Billtrack
npm install                 # installs client and server too
cp .env.example .env        # then fill in the values below
npm run prisma:generate
npm run prisma:push         # creates the tables in YOUR database
npm run seed                # categories and two local users
npm run dev                 # http://localhost:5173
```

In `.env`, set `DATABASE_URL`, `JWT_SECRET`, `SEED_ADMIN_PASSWORD`, `SEED_GUEST_PASSWORD` (12+ characters each) and, for AI, `GEMINI_API_KEY`.

```bash
npm test                    # unit tests, mostly the money maths
npm run lint
npm run build               # type-check and production build
npx playwright install chromium
npm run smoke:planning      # browser check against the running app
npm run smoke:a11y          # accessibility scan of every screen
```

Every check and helper script is listed in [scripts/README.md](scripts/README.md).

## What's next

- Bank sync through Open Banking
- Squad goals shared with friends
- Multi-currency conversion
- Logging by Telegram message
- A native app
