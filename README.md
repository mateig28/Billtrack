<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="brand/vireo-logo-stacked-dark.svg">
    <img src="brand/vireo-logo-stacked-light.svg" alt="Vireo" width="220">
  </picture>
</p>

<p align="center"><b>Money that grows with you.</b></p>

<p align="center">
  Built for students and first-jobbers: Vireo logs your spending for you, shows where it's heading,<br>
  settles up with your friends, and introduces you to the person your habits are building.
</p>

<p align="center">
  <a href="https://usevireo.vercel.app"><b>Open Vireo → usevireo.vercel.app</b></a><br>
  Tap <b>“Try the demo — no sign-up”</b>. It works on a phone, in a private window, with nothing to set up.
</p>

<!-- PLACEHOLDER: replace <link> with the YouTube address -->
<p align="center">🎬 <b>Demo video:</b> &lt;link&gt;</p>

> **Pre-Checkpoint baseline:** commit [`452f367`](https://github.com/mateig28/Billtrack/commit/452f367ea4cf763536ce58960b3f777d4ce5b961) (30 Apr 2026), tag [`checkpoint-baseline`](https://github.com/mateig28/Billtrack/tree/checkpoint-baseline). Everything after it was built during Checkpoint week (21–27 Dec 2026). Latest release: **v2.2.3** · [what changed](CHANGELOG.md) · [patch notes](docs/submission/patch-notes.md)

The demo gives you your own copy of **Alex**, a fictional 20-year-old second-year student in a shared flat, with four friends and a year and a half of money life: a summer job, a chaotic first year, a balance of almost nothing one November, an internship, and a second year that is going a lot better. Poke at anything. It resets after 24 hours and nobody else sees your changes.

**On this page:** [Where it started → What we shipped](#where-it-started--what-we-shipped) · [Features](#features) · [Architecture](#architecture) · [AI and your data](#how-ai-is-used-and-what-it-sees) · [Privacy](#privacy) · [Accessibility and speed](#accessibility-speed-and-tests) · [Run it locally](#run-it-locally) · [Team](#team) · [How we built it](#how-we-built-it)

## Where it started → What we shipped

Vireo used to be **Billtrack**, a personal budgeting app in Romanian where every transaction was typed in by hand and only an admin could create accounts.

<table>
  <tr>
    <th width="50%">Where it started: Billtrack</th>
    <th width="50%">What we shipped: Vireo</th>
  </tr>
  <tr>
    <td align="center"><img src="docs/before/en/01-login-mobile.png" width="240" alt="Old login screen with no way to sign up"><br>A login, and no way in without an admin</td>
    <td align="center"><img src="docs/submission/screenshots/01-landing.png" width="260" alt="Vireo landing page with Try the demo"><br>A front door, a one-tap demo and your own account</td>
  </tr>
  <tr>
    <td align="center"><img src="docs/before/en/02-dashboard-mobile.png" width="240" alt="Old dashboard with monthly totals"><br>What you spent</td>
    <td align="center"><img src="docs/submission/screenshots/after-home.png" width="260" alt="Vireo Home with balance, safe to spend and the next 7 days"><br>What's safe to spend, and what's coming</td>
  </tr>
  <tr>
    <td align="center"><img src="docs/before/en/04-add-expense-form-mobile.png" width="240" alt="Old form for adding an expense"><br>One form, typed by hand</td>
    <td align="center"><img src="docs/submission/screenshots/after-add.png" width="260" alt="Vireo sheet for adding a transaction"><br>A faster form, for when you don't snap, speak or import</td>
  </tr>
</table>

### Try the old app

**[Open the original Billtrack](https://billtrack-git-baseline-demo-en-mateig28s-projects.vercel.app)** and log in with:

| Username | Password |
|---|---|
| `judge` | `checkpoint2026` |

It is a view-only account with sample data, on an English copy of the baseline so you can read it. The untouched Romanian original lives on the [`baseline-demo`](https://github.com/mateig28/Billtrack/tree/baseline-demo) branch. Details in [docs/BASELINE.md](docs/BASELINE.md).

## Features

### “I never log anything.”

- **Snap & Track** — photograph a receipt or a banking screenshot and it becomes transactions. Split a receipt by item if you like.
- **Speak it** — “12 euro pizza with Mara and Leo, I paid” becomes a split you can check and save. Typing the sentence works too.
- **Statement import** — drop in a CSV from Revolut or almost any bank. Columns are worked out, duplicates and top-ups skipped, everything categorised for you to check. Undo within 24 hours.
- **Categories that learn** — fix a shop once and later imports remember it.
- **Repeating payments** — rent, bills, your scholarship, subscriptions: set once, added on the day.

<p align="center">
  <img src="docs/submission/screenshots/03-snap.png" width="240" alt="A receipt turned into an expense">
  <img src="docs/submission/screenshots/16-voice.png" width="240" alt="A spoken sentence turned into a split">
  <img src="docs/submission/screenshots/04-import.png" width="240" alt="Statement import review">
</p>

### “Where did it all go?”

- **Forecast** — your balance for the next 90 days, with paydays, big bills and the lowest point marked. Home shows what is safe to spend until money next arrives.
- **Can I afford it?** — type a price, get a straight answer and what it does to your goals.
- **Money calendar** — every day of the month, past and coming: bills, paydays, due dates, challenges and your expected balance.
- **Forgotten subscriptions** — charges that keep coming back, what they cost a year, and price rises.
- **Budgets and Reports** — on track, close or over; and any stretch compared with the one before or the same days last year.
- **Your whole history** — search and scroll every transaction since day one.
- **Monthly PDF report** — any month as a tidy five-page recap.
- **Worth knowing** — short cards on Home: a budget running out, money that just arrived, a goal falling behind.
- **Notifications** — an inbox in the app, plus push on your phone or computer with quiet hours, only for the kinds you pick.
- **Roast my month** — a gentle or brutal recap on a card you can save and share.

<p align="center">
  <img src="docs/submission/screenshots/06-forecast.png" width="240" alt="90-day forecast">
  <img src="docs/submission/screenshots/18-calendar.png" width="240" alt="Money calendar">
  <img src="docs/submission/screenshots/08-subscriptions.png" width="240" alt="Detected subscriptions">
</p>
<p align="center">
  <img src="docs/submission/screenshots/14-reports.png" width="800" alt="Reports: a year and a half of money in and out">
</p>

### “Saving feels pointless.”

- **Future You** — pick an age and see what today's habits add up to, next to an upgraded you.
- **Ask Future You** — a chat on Home, and one tap away from any wishlist item, goal, price check or insight. Short answers built on your own numbers.
- **What-if** — play with monthly amounts and years, and see when each goal lands.
- **Impulse Guard** — park a want, sleep on it, then decide. See the price in hours of work.
- **Auto-save rules** — a slice of every payday, round-ups, a guilty-pleasure tax, a month-end sweep. Capped and undoable.
- **Challenges, streaks and badges** — no-spend weekend, delivery detox, coffee cap or your own, alone or with friends.

<p align="center">
  <img src="docs/submission/screenshots/11-chat.png" width="800" alt="Asking Future You from Home">
</p>
<p align="center">
  <img src="docs/submission/screenshots/07-wishlist.png" width="240" alt="Impulse Guard wishlist">
  <img src="docs/submission/screenshots/17-challenges.png" width="240" alt="Challenges and logging streak">
  <img src="docs/submission/screenshots/09-roast.png" width="240" alt="Roast my month card">
</p>

### “Who owes who?”

- **Friends** — add people by handle, friend code, invite link or QR.
- **Split a bill** — five ways: equally, by amount, percentage, shares or item.
- **Groups** — for a flat or a trip, with the fewest payments to square up and monthly bills that split themselves.
- **IOUs** — due dates, instalments, part payments and forgiveness.
- **Settle up and nudge** — record a payment and the other side confirms it, or send a friendly, funny or firm reminder.
- **Guests, and Vee** — keep track with people who aren't on Vireo, or practise with a test friend.

Vireo keeps the score; it never moves real money. That goes for splits, IOUs and auto-save alike.

<p align="center">
  <img src="docs/submission/screenshots/15-friends.png" width="240" alt="Friends and balances">
</p>

### Yours from the first minute

- **A setup where every answer does something** — eleven quick steps create your repeating payments, goals and budgets, and set how Future You talks to you. Skip almost anything.
- **Home in your order** — say what trips you up, and the card that helps moves to the top. Change it any time in Settings.
- **Two taps to anything** — split, settle, check a price or get last month's report. Deleted something by mistake? Undo.
- **Dark and light, any currency, installable** — phone first, and at home on a computer.

<p align="center">
  <img src="docs/submission/screenshots/12-setup.png" width="240" alt="Setup: what trips you up the most?">
  <img src="docs/submission/screenshots/13-setup-ready.png" width="240" alt="Setup summary: what Vireo prepared">
  <img src="docs/submission/screenshots/10-home-light.png" width="240" alt="Home in the light theme">
</p>

## Architecture

```mermaid
flowchart LR
  subgraph Device["Phone or computer"]
    UI["React app (installable)<br/>CSV parsing, photo resizing, voice recording"]
    SW["Service worker<br/>offline copy, push messages"]
  end
  subgraph Vercel
    Static["Static files"]
    API["Express API<br/>(one serverless function)"]
    Cron["Cron<br/>daily: repeating payments<br/>hourly: reminders, auto-save, challenges, group bills"]
  end
  subgraph Inside["Inside the API"]
    Engine["Money engine<br/>forecast, goals, subscriptions, insights,<br/>shared money, calendar, auto-save, challenges"]
    AI["AI layer<br/>validation, cache, rate limit, model fallbacks"]
    Notify["Notifications<br/>inbox, preferences, quiet hours"]
    PDF["PDF report"]
  end
  DB[("PostgreSQL on Neon<br/>via Prisma")]
  Gemini["Google Gemini"]
  Push["Browser push services"]

  UI --> Static
  UI -->|"/api"| API
  Cron --> API
  API --> Engine
  API --> AI
  API --> PDF
  PDF --> AI
  Engine --> Notify
  Engine --> DB
  AI --> DB
  AI --> Gemini
  Notify --> DB
  Notify --> Push
  Push --> SW
  SW --- UI
```

The money maths is plain code with unit tests, not AI. Part of it is shared with the browser, so sliders respond instantly. Shared money has one source of truth: if you pay a €60 dinner for three, €20 is your spending and the rest is money lent, on every screen.

### Tech stack

| Layer | What we use |
|---|---|
| Front end | React 19, TypeScript, Vite, Tailwind CSS v4, shadcn/ui, Recharts, PWA |
| Back end | Node, Express, TypeScript, zod, PDFKit, Web Push |
| Data | PostgreSQL (Neon), Prisma |
| AI | Vercel AI SDK with Google Gemini |
| Hosting | Vercel (static files, serverless function, cron) |
| Testing | Vitest, Playwright, axe |

## How AI is used, and what it sees

All Gemini calls happen on the server. The browser never sees the API key, and the model is never sent a username or password.

| Feature | What is sent to Gemini |
|---|---|
| Snap & Track | The photo you choose, then the shop and item names read from it, to suggest categories |
| Statement import | Shop names and up to two raw description lines per new shop. For an unfamiliar bank layout, also the column headers and up to five rows |
| Speak it | Your recording or typed sentence, today's date, your currency and the category names |
| Ask Future You | Your question, recent chat messages, display name, age, chosen tone, currency, and the figures it looks up (totals, shop names, purchase notes, goals, wishlist, repeating payments, friends' balances and debts, challenges, auto-save rules, calendar) |
| Roast my month | The month's totals: categories, top shops, biggest purchase, budgets and goal progress |
| Nudges (optional) | The amount, what it was for, and the tone you picked |
| Monthly PDF report | Only for the short “note from Future You”: the month's totals, top categories, budgets and goal percentages. No names of people, shops or goals |

Everything else is ordinary code: the forecast, “Can I afford it?”, splits and debts, challenges, auto-save, the calendar, subscription detection, insights and Impulse Guard. When the AI is busy, the app says so and offers a way to finish by hand, or uses its own rules.

In the demo, the suggested paths are written ahead and ship with the app, with your demo account's live numbers filled in: the seven suggested questions, the ones that open from a wishlist item, goal, price check or insight, the first roast, and the sample receipt, statement and sentence. Questions you type and “Roast me again” go to Gemini.

How AI was used to build Vireo is in the [AI disclosure](docs/submission/ai-disclosure.md).

## Privacy

- **Friends** see what you share with them: splits, debts, challenge progress, your name and handle, and payment links if you add them. Never your balance or your other spending.
- **Photos** are read and not stored. What was read from them can be cached for up to seven days.
- **Voice recordings** go to Google's AI to be turned into entries and are never stored by Vireo. If that fails, your browser's own speech service may be used.
- **Statement files** are opened in your browser. The rows are checked on our server, and only the transactions you keep are saved.
- **AI answers** may be cached on our side to save quota, keyed by a fingerprint of the request.
- **Google's free tier:** Vireo runs on it. Under [Google's terms](https://ai.google.dev/gemini-api/terms), content sent on the free tier may be used to improve Google's products and may be reviewed by people (rules differ in the EEA, Switzerland and the UK). Don't put anything sensitive in notes or photos.
- **Adults only (18+).** You confirm that when you sign up and give your birth year during setup; under 18 is refused.
- **Passwords** are stored hashed. **Delete my account** in Settings erases your account and your records.
- Vireo is an educational tool, not financial advice.

## Accessibility, speed and tests

Measured on the live site on 25 December 2026 (v2.2.1; later releases changed the address and some wording). The method and the full list are in [docs/AUDIT-2.2.1.md](docs/AUDIT-2.2.1.md).

| Check | Result |
|---|---|
| axe, WCAG 2.2 AA rules: 30 screens and sheets × phone and desktop × dark and light | 120 of 120 with no serious issue (63 serious elements before) |
| Lighthouse performance, phone, cold load | Landing 99, Home 99 (one run each, so give or take a few points) |
| Fourteen people opening the demo in quick waves | 112 requests, none failed; typical demo start 0.8 s, slowest 2.3 s |
| 15 everyday jobs, counted by a test | Each starts within two taps of Home |
| Unit tests | 197, plus 10 that need a test database |

Automated checks don't replace people: a session with a real screen reader hasn't been done.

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

In `.env`, set `DATABASE_URL`, `JWT_SECRET`, `SEED_ADMIN_PASSWORD` and `SEED_GUEST_PASSWORD` (12+ characters each). Optional: `GEMINI_API_KEY` for AI and the `VAPID_*` keys for push.

```bash
npm test                    # unit tests, mostly the money maths
npm run lint
npm run build               # type-check and production build
npx playwright install chromium
npm run smoke:planning      # browser check against the running app
npm run smoke:a11y          # accessibility scan of every screen
```

Every check and helper script is listed in [scripts/README.md](scripts/README.md).

## Team

> 🚧 **PLACEHOLDER — text to come.** Who we are and who did what.

## How we built it

> 🚧 **PLACEHOLDER — text to come.** How the week went.

## What's next

- Bank sync through Open Banking
- Shared savings goals with friends
- Multi-currency conversion
- Logging by Telegram message
- A native app
