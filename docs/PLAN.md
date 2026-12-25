# Vireo — Checkpoint Week Plan

> **Billtrack → Vireo.** A budgeting app for a family becomes a smart, beautiful money app for students and first-jobbers (18–25), built in one week for the **Checkpoint × Lineage** hackathon.
>
> This file is the single source of truth for Claude Code. Rules of engagement live in `/CLAUDE.md`. Claude Code keeps the **Status Log** at the bottom up to date.

---

## 0. How to use this plan (for Matei)

You don't write code. You paste prompts, do the few 🟡 MANUAL steps, and review.

### 0.1 The prompts you'll use

**Start a run** (paste into Claude Code, in the repo folder):
```
Read CLAUDE.md and docs/PLAN.md. Execute Run <N> completely, task by task, following every rule in CLAUDE.md. Work autonomously; use parallel sub-agents for independent tasks. Stop only at the end of the run or at a 🟡 MANUAL step (finish everything else first). At the end give me: done / cut / manual steps (numbered) / the next prompt to paste.
```

**Continue after a break, a crash or a full context:**
```
Read CLAUDE.md and docs/PLAN.md. Check the Status Log and git log, then continue from the first unchecked task of the current run. Same rules as always.
```

**Send feedback / bugs:**
```
Read CLAUDE.md and docs/PLAN.md. Here is feedback from testing. Fix all of it, verify each fix, push, update the Status Log and CHANGELOG. Feedback:
<paste the list>
```

### 0.2 Schedule (Romania time)

| Run | When | What | Your manual part |
|---|---|---|---|
| **1 · Foundation** | Mon 21, evening (can run overnight) | Live "before" copy for the video, "before" screenshots, hygiene, English everywhere, design system, new app shell, logo, PWA | 🟡 M1 Vercel CLI login (if asked) · 🟡 M2 Gemini key (2 min) · 🟡 M3 Deployment Protection (if asked) · forward the "before" demo link + login to the teammate |
| **2 · Rebrand + Accounts** | Tue 22 | Every page redesigned, landing, sign-up + onboarding, demo mode | 🟡 M3 Deployment Protection (if asked) · 🟡 M4 5-min visual review |
| **3 · Smart Input** | Wed 23 | AI core, Recurring, CSV Import + AI, Snap & Track | 🟡 M5 Real-world test (optional, 10 min) |
| **4 · Future You** | Thu 24 | Future You simulator + What-if + AI chat (coach) | — |
| **5 · Smart Planning** | Fri 25 → Sat 26 12:00 | Forecast + Can I afford it · Impulse Guard · Subscriptions · Insights · Roast | — |
| **🧊 Freeze** | **Sat 26, 12:00** | No new features after this | 🟡 M6 QA pass (friend, 45 min) |
| **6 · Polish + Submission kit** | Sat 26 12:00 → Sun 27 10:00 | Bug fixes, demo AI cache, perf, a11y, README, submission texts, screenshots | — |
| **🚀 Submit** | **Sun 27, by 13:00** | Lineage report, video, Devpost form | 🟡 M7 Lineage · 🟡 M8 Devpost form |

Hard deadline: **Sun 27 Dec, 14:00 Romania time** (= 19:00 ICT). Aim to submit by **13:00**. Lineage GitHub checks can take up to 1 hour → run Lineage by **11:00**.

### 0.3 Cut rules (if we fall behind)

Never cut: English, rebrand, demo mode, CSV Import, Future You, CHANGELOG, submission kit.
Cut from the end of Run 5 first, in this order: **Roast → Insights → Subscriptions → Impulse Guard → Forecast**. Prefer shipping a polished MVP over an unfinished full version.

---

## 1. Context

### 1.1 Hackathon facts
- **Theme:** "Unfinished Business" — ship the next version of an existing project. Progress (35%) is judged relative to the state at kickoff.
- **Baseline commit (before kickoff):** `452f367` "feat: Vercel + Supabase deployment config" (30 Apr 2026). Everything after this is our week's work.
- **Required in submission:** usable build (live URL, works without setup) · repo link + link to last pre-kickoff commit (`452f367`) · Lineage report link · 2–3 min demo video (YouTube/Vimeo, public or unlisted) showing **before and after** · patch notes · written description (what it is, where it started, next steps) · AI disclosure · team members.
- **Judging:** Progress 35 · Execution 25 · Usefulness 15 · Presentation 15 · Patch notes 10. Ties broken by Progress, then Execution.
- **Also eligible:** Best Beginner Update (tick the box), Most Improved (Lineage-based), Best Patch Notes.
- **Disqualifiers:** no way to try the project, no video, no Lineage report, inappropriate content (must be fine for ages 13+), real people's personal data or excessive data collection.

### 1.2 Team
- **Matei** — owner, runs Claude Code (all commits come from his machine/account).
- **Teammate** — video, Devpost texts review, manual QA. Does not commit.

### 1.3 Current state (baseline)
- Monorepo: `client/` (React 19 + Vite + TypeScript, react-router 7, recharts, lucide-react, axios, plain CSS with variables in `client/src/index.css`), `server/` (Express + Prisma 5 + bcrypt + JWT), `api/index.ts` (Vercel serverless entry wrapping the Express app), `prisma/schema.prisma` (PostgreSQL), `vercel.json`.
- Database: **Neon Postgres** via Vercel integration (`DATABASE_URL` pooled on Vercel, `DATABASE_URL_UNPOOLED` for local schema pushes). Schema managed with `prisma db push` (no migrations folder — keep it that way for speed).
- Features at baseline: username/password login (accounts created by an admin only), transactions (income/expense, categories/subcategories, cash/card, planned/pending), dashboard with charts, monthly budgets (admin-only edits), saving goals with priorities, savings deposits, reports, admin panel. **All UI and data in Romanian.** Purple/neon dark theme, DM Sans.
- Deployed on Vercel project `billtrack` (production address `usevireo.vercel.app` since 25 Dec; `billtrack-ten.vercel.app` redirects to it).

---

## 2. Product: Vireo

**One-liner:** *Vireo is the money app for students and first-jobbers that does the boring part for you — and shows you who your money is turning you into.*

**Tagline:** "Money that grows with you."

**Who it's for:** adults 18–25, university students and first-jobbers: part-time or first full-time pay, family support, scholarships, side hustles, rent to split, a Revolut card. Global, any currency. **18+ only** (sign-up confirmation saved as `ageConfirmedAt` + required birth year), because the Gemini API terms require users to be 18+ and forbid apps likely to be used by minors. Content stays appropriate for 13+ (hackathon rule).

*Changed 22 Dec from the original, younger audience. The run specs in §6 now describe the current persona; the Status Log keeps the history.*

**The three problems we solve (use this structure everywhere — README, video, Devpost):**
1. **"I never log anything."** → Zero-effort input: **CSV Import with AI categorization**, **Snap & Track** (photo → transactions), **Recurring** money that logs itself.
2. **"I don't know where my money goes or where it's heading."** → **Insights**, **Subscriptions detector**, **Forecast + Can I afford it?**
3. **"Saving feels pointless."** → **Future You** (see your money at 30 + talk to future you), **What-if simulator**, **Impulse Guard** (48-hour cooldown wishlist), **Roast my spending**.

**Demo persona (fictional):** **Alex Rivera, 20**, second-year university student in a shared flat. Money in: €300/month family support, a part-time barista job (~€450/month, weekly shifts) and a €100/month scholarship. Money out includes €350 rent share, utilities and phone, and too much food delivery and sneakers. Saving for a **€900 laptop** and a **€600 Erasmus trip**. Currency: EUR.

---

## 3. Brand & design system

### 3.1 Feel
Quiet luxury meets fintech: deep forest greens, ivory whites, soft mint accents, generous whitespace, serif display numbers, thin hairline borders, subtle grain-free depth. Think private bank app designed for Gen Z — calm, premium, confident. No neon, no purple, no gradients louder than a whisper.

### 3.2 Logo (assets in `brand/`)
- `vireo-mark-dark.svg` / `vireo-mark-light.svg` — the mark: a **single-line vireo bird** whose wing is a leaf and whose tail is a rising swoosh (growth). Green gradient (deep → light green, top-left to bottom-right). Dark-bg and light-bg versions.
- `vireo-logo-dark.svg` / `vireo-logo-light.svg` — horizontal lockup (mark + lowercase "vireo" wordmark in Fraunces, outlined).
- `vireo-logo-stacked-dark.svg` / `vireo-logo-stacked-light.svg` — stacked lockup (mark above wordmark) for the landing hero, splash and OG image.
- `vireo-icon-dark.svg` / `vireo-icon-light.svg` (+ 512 px PNGs) — app icon on rounded square.
- Use the lockup in the header (desktop) and landing; the mark alone in the mobile header, favicon, PWA icons, loading screen.
- Clear space: at least the height of the bird's head around the logo. Minimum mark size 24px; below that use the app icon. Never recolor outside the palette, never stretch, never add effects.
- Generate all PWA/favicons from the SVGs with a script (`scripts/generate-icons.mjs` using `sharp`): favicon.ico (32), favicon.svg, apple-touch-icon (180), icon-192, icon-512, maskable-512 (mark at 60% on `--bg`). Gradients in SVG must use unique ids when several logos render on the same page (inline them as React components with `useId()`)..

### 3.3 Color tokens (`client/src/styles/tokens.css`)

`tokens.css` is the source of truth; the dark surfaces were later neutralised to charcoal (`--bg` is `#0B0D0C`). Dark is default (`:root`), light via `[data-theme="light"]` on `<html>`.

| Token | Dark | Light | Use |
|---|---|---|---|
| `--bg` | `#07120D` | `#F7F5EF` | App background |
| `--surface` | `#0C1A13` | `#FFFFFF` | Cards |
| `--surface-2` | `#11231A` | `#F1EFE7` | Raised / inputs |
| `--surface-3` | `#173024` | `#E6EEE8` | Hover, selected |
| `--border` | `#1F3A2C` | `#DCE3DC` | Hairlines (1px) |
| `--border-strong` | `#2C4D3B` | `#C5D2C8` | Focused inputs, dividers |
| `--text` | `#F4F1E8` | `#0B1F16` | Primary text (ivory / ink green) |
| `--text-2` | `#A9BBAF` | `#4A5F53` | Secondary |
| `--text-3` | `#6B8274` | `#7E9186` | Tertiary, placeholders |
| `--brand` | `#2F8F5F` | `#0E4A32` | Primary buttons, key accents |
| `--brand-strong` | `#3FAE76` | `#0B3D2A` | Hover/pressed |
| `--brand-soft` | `#A9E2C0` | `#3FA372` | Highlights, links, active nav |
| `--brand-tint` | `rgba(63,174,118,.12)` | `rgba(14,74,50,.08)` | Chips, selected rows |
| `--on-brand` | `#F4F1E8` | `#F7F5EF` | Text on brand buttons |
| `--positive` | `#7BD3A0` | `#1E7A4F` | Income, on-track |
| `--negative` | `#E8A598` | `#B4533F` | Expenses over budget, warnings (muted terracotta — use sparingly) |
| `--caution` | `#E6CF8B` | `#9A7A1E` | "Tight" verdicts |
| `--chart-1..6` | `#3FAE76 #A9E2C0 #1F6F4A #7BD3A0 #D9EFE2 #5E8C72` | `#0E4A32 #3FA372 #7BD3A0 #1E7A4F #B9E8CC #5E8C72` | Charts, in order |

Rules: expenses are shown in `--text` with a minus sign (not red); `--negative` only for genuinely bad states (over budget, projected below zero). Income uses `--positive` with a plus sign. Check WCAG AA contrast for text tokens on `--bg` and `--surface` in both themes; adjust lightness if any pair fails.

### 3.4 Typography
- **Display / big numbers:** **Fraunces** (variable, opsz), weights 400–600, via `@fontsource-variable/fraunces` (self-hosted, no Google Fonts request).
- **UI / body:** **Inter** via `@fontsource-variable/inter`, `font-feature-settings: "tnum" 1, "cv11" 1` for amounts.
- Scale (rem): 0.75 / 0.8125 / 0.875 / 1 / 1.125 / 1.375 / 1.75 / 2.25 / 3. Hero balance: Fraunces 2.25–3rem, weight 500, letter-spacing −0.02em.
- Headings sentence case. Labels small caps-ish: Inter 0.75rem, weight 600, letter-spacing 0.06em, uppercase, `--text-3`.

### 3.5 Shape, depth, motion
- Radii: `--r-sm 8px`, `--r-md 12px`, `--r-lg 18px`, `--r-xl 24px`, pills `999px`.
- Borders do the work; shadows only on floating elements (sheets, FAB, toasts): `0 12px 40px rgba(0,0,0,.35)` dark / `0 12px 32px rgba(11,31,22,.10)` light.
- Spacing scale 4/8/12/16/20/24/32/40/56.
- Motion: 160–240 ms, `cubic-bezier(.2,.8,.2,1)`. Count-up on hero numbers, gentle fade/slide for sheets, progress rings animate on mount. Respect `prefers-reduced-motion`.
- Icons: lucide-react, 1.75 stroke, 20 px default.

### 3.6 Core components (build once in `client/src/components/ui/`)
Use **shadcn/ui** (Radix primitives) as the base — `npx shadcn@latest init` for Vite — and restyle every component to the Vireo tokens (no default shadcn look left: radii, borders, fonts, colors all from §3.3–3.5). Add the missing ones as custom components.
`Button` (primary / secondary / ghost / danger, sizes sm/md/lg, loading state), `Card`, `StatCard`, `Money` (formats + colors + optional count-up), `Input`, `Select`, `Segmented`, `Chip`, `Badge`, `Sheet` (bottom sheet on mobile, centered modal ≥768px), `Tabs`, `ProgressRing`, `ProgressBar`, `EmptyState`, `Skeleton`, `Toast`, `Avatar`, `ThemeToggle`, `Logo`, `PageHeader`, `ChartTooltip`. Recharts wrappers that read chart tokens.

### 3.7 Navigation
- **Mobile (<1024px):** bottom tab bar with 4 tabs + center **Add** FAB: **Home · Activity · ( + ) · Future · Wishlist**. "More" items (Budgets, Goals, Reports, Settings, Admin for admins) live in a profile sheet opened from the avatar in the top bar.
- **Add FAB** opens a sheet: *Add manually* · *Snap a receipt* · *Import a statement*.
- **Desktop (≥1024px):** left sidebar with lockup logo, all sections, theme toggle and profile at the bottom.
- Routes: `/welcome` (public landing), `/login`, `/signup`, `/onboarding`, `/` (Home), `/activity` (tabs: Transactions · Recurring · Subscriptions), `/import`, `/snap`, `/future` (tabs: Future You · What-if · Forecast), `/wishlist`, `/budgets`, `/goals`, `/reports`, `/settings`, `/admin`.

### 3.8 Copy voice
Warm, sharp, a little witty; never preachy or parental. Examples:
- Empty transactions: "Nothing here yet. Snap a receipt or import a statement — we'll do the typing."
- Impulse Guard skip: "Nice. €79 stays with you. Future you just smiled."
- Forecast tight: "You can, but it'll be tight until payday on the 1st."

---

## 4. Technical notes & conventions

- **Keep the stack.** React/Vite client, Express server, Prisma, Neon, Vercel. No framework migration.
- **Styling:** **Tailwind CSS v4** (`@tailwindcss/vite`) + **shadcn/ui**. Tokens live as CSS variables in `styles/tokens.css` (both themes) and are mapped to Tailwind with `@theme` so utilities like `bg-bg`, `bg-surface`, `text-text-2`, `border-border`, `text-brand`, `font-display` exist. Dark/light switches by `data-theme` on `<html>` (configure the `dark` variant accordingly). Delete the old `index.css`/`App.css` styles as pages are rebuilt; nothing purple/neon may survive.
- **New dependencies (expected):** client: `tailwindcss`, `@tailwindcss/vite`, shadcn/ui (+ its Radix deps, `class-variance-authority`, `clsx`, `tailwind-merge`), `@ai-sdk/react`, `@fontsource-variable/fraunces`, `@fontsource-variable/inter`, `papaparse`, `html-to-image`, `vite-plugin-pwa`; server: `ai`, `@ai-sdk/google`, `zod`; dev: `playwright`, `sharp`, `vitest`. Add others only if they clearly save time.
- **Vercel function limits:** request body ≤ 4.5 MB → client resizes images to ≤1600px JPEG q≈0.8 (target ≤1.5 MB). Set `"functions": { "api/index.ts": { "maxDuration": 60 } }` in `vercel.json`.
- **AI (Gemini):**
  - **Vercel AI SDK** on the server: `server/src/ai/model.ts` exports the Google provider model (`createGoogleGenerativeAI({ apiKey: process.env.GEMINI_API_KEY })(process.env.GEMINI_MODEL)`). Use `generateObject` + zod schemas for structured output (import mapping, categorization, receipts, roast) and `streamText` with `tool()` definitions + `maxSteps`/`stopWhen` for the Future You chat, streamed to the client through Express (`pipeUIMessageStreamToResponse` / `pipeTextStreamToResponse`) and consumed with `useChat` from `@ai-sdk/react`. If streaming through the Vercel Express function proves unreliable, fall back to a non-streaming response with a typing indicator. At setup, list available models with the API key and pick the newest **Flash** model available on the free tier (vision + tool calling + structured output). Document the choice in the Status Log.
  - `server/src/ai/cache.ts`: `AiCache` table, key = sha256(feature + model + canonical input). TTL per feature. Demo canned interactions use stable keys `demo:<feature>:<variant>`.
  - `server/src/ai/limiter.ts`: in-memory token bucket (free tier ≈10 req/min) + exponential backoff on 429 (max 2 retries) + friendly `AI_BUSY` error the UI understands.
  - Structured outputs: JSON schema + zod validation; one retry, then fallback.
- **Money:** amounts stored as `Float` in the existing schema; keep it (no migration to Decimal this week). Always round to 2 decimals at the edges. Currency per user; no FX conversion this week.
- **Dates:** store UTC, display in the browser's locale timezone. "This month" = calendar month in user timezone.
- **API:** keep `/api/*` routes in Express; all new routes authenticated and scoped by `req.user.id`. Validate bodies with zod.
- **Code splitting:** lazy-load routes and recharts.

### 4.1 Environment variables
| Name | Where | Notes |
|---|---|---|
| `DATABASE_URL` | Vercel (pooled), local `.env` (unpooled) | Already set by Neon integration |
| `DATABASE_URL_UNPOOLED` | Vercel | Already set |
| `JWT_SECRET` | Vercel + `.env` | Already set |
| `GEMINI_API_KEY` | Vercel + `.env` | 🟡 M2 |
| `GEMINI_MODEL` | Vercel + `.env` | Chosen in Run 3 |
| `SEED_ADMIN_PASSWORD`, `SEED_GUEST_PASSWORD` | `.env` only | Generated in Run 1 |
| `CRON_SECRET` | Vercel | Random, for the daily recurring cron |

---

## 5. Data model changes (Prisma)

Apply with `npm run prisma:push` against `DATABASE_URL_UNPOOLED`. Keep changes additive where possible.

```prisma
model User {
  // existing: id, username, passwordHash, role, createdAt, relations...
  displayName         String?
  currency            String    @default("EUR")
  birthYear           Int?
  monthlyIncome       Float?            // typical money in per month (pay + family support)
  payday              Int?              // day of month money usually arrives
  hourlyRate          Float?            // optional, for Impulse Guard "hours of work"
  cooldownHours       Int       @default(48)
  onboardingCompleted Boolean   @default(false)
  isDemo              Boolean   @default(false)
  demoExpiresAt       DateTime?
  // relations: recurringRules, merchantRules, importBatches, wishlist, chatMessages, dismissals
}

model Transaction {
  // existing fields...
  merchant         String?
  source           String   @default("manual")   // manual | csv | snap | recurring
  importHash       String?
  importBatchId    String?
  recurringRuleId  String?
  occurrenceDate   DateTime?                      // for recurring idempotency
  aiCategorized    Boolean  @default(false)
  @@unique([userId, importHash])
  @@unique([recurringRuleId, occurrenceDate])
}

model RecurringRule {
  id            String   @id @default(cuid())
  userId        String
  type          String              // income | expense
  name          String
  merchant      String?
  amount        Float
  categoryId    String
  subcategoryId String?
  frequency     String              // weekly | monthly | yearly
  interval      Int      @default(1)
  nextDate      DateTime
  endDate       DateTime?
  active        Boolean  @default(true)
  isSubscription Boolean @default(false)
  origin        String   @default("manual")   // manual | detected | onboarding
  createdAt     DateTime @default(now())
}

model MerchantRule {        // learned categorization: "uber eats" -> Eating Out
  id            String @id @default(cuid())
  userId        String
  pattern       String              // normalized merchant key
  categoryId    String
  subcategoryId String?
  @@unique([userId, pattern])
}

model ImportBatch {
  id             String   @id @default(cuid())
  userId         String
  source         String              // csv | snap
  label          String              // file name or "Receipt – Lidl"
  rowCount       Int
  importedCount  Int
  duplicateCount Int
  createdAt      DateTime @default(now())
}

model WishlistItem {
  id             String   @id @default(cuid())
  userId         String
  name           String
  price          Float
  emoji          String?
  url            String?
  reason         String?
  status         String   @default("cooling")  // cooling | ready | bought | skipped
  cooldownEndsAt DateTime
  decidedAt      DateTime?
  transactionId  String?
  createdAt      DateTime @default(now())
}

model ChatMessage {
  id        String   @id @default(cuid())
  userId    String
  role      String              // user | model
  content   String
  createdAt DateTime @default(now())
}

model Dismissal {           // dismissed insights / subscription suggestions
  id        String   @id @default(cuid())
  userId    String
  key       String
  createdAt DateTime @default(now())
  @@unique([userId, key])
}

model AiCache {
  key       String   @id
  feature   String
  response  Json
  createdAt DateTime @default(now())
  expiresAt DateTime?
}
```
All user-owned relations: `onDelete: Cascade` so deleting a user (or an expired demo user) removes everything.

---

## 6. Runs & tasks

Each task lists **what**, **details** and **done when**. Task IDs match the Status Log.

### RUN 1 · Foundation (Mon 21 evening)

**T1.0 — Freeze a live "before" version for the video** *(do this FIRST — before any schema, data or code change)*
The teammate must record a demo of the ORIGINAL app (Billtrack, Romanian, purple UI) **until at least Wed 23 Dec, 22:00**. Production will change from tonight, so we keep a separate, permanent copy of the original:
1. **Separate database schema (same Neon DB, no manual steps):** using the baseline code (`git worktree add ../billtrack-baseline 452f367`, outside the repo folder), run `prisma db push` from the baseline `prisma/schema.prisma` against `DATABASE_URL_UNPOOLED` with `?schema=baseline` appended (or `&schema=baseline` if the URL already has query params). Seed it with the **baseline** `seed.ts` (original Romanian categories) using strong generated passwords.
2. **Demo account for the teammate in the baseline schema:** username `demo`, a generated password, and ~40 realistic transactions over the last 2 months in the original categories, 2 saving goals, a few budgets and 2 planned transactions — so every old screen has content.
3. **Separate deployment of the original code:** create and push a branch `baseline-demo` pointing at `452f367` (`git branch baseline-demo 452f367 && git push origin baseline-demo` — no new commits, no history change). Add **branch-specific Preview env vars** for `baseline-demo` only: `DATABASE_URL` = the pooled Neon URL with the `schema=baseline` parameter, and `JWT_SECRET` (`vercel env add <NAME> preview baseline-demo`). Trigger/await the preview deployment for that branch.
4. **Public access:** the preview URL must open in an incognito window without a Vercel login. Try to disable Vercel Authentication for the project with the Vercel CLI/API (`vercel api` → PATCH the project's `ssoProtection` to `null`); if that isn't possible, add it to the 🟡 manual steps (see M3 — it's needed for judges anyway).
5. Verify on the branch URL (stable alias `billtrack-git-baseline-demo-<scope>.vercel.app`): log in as `demo`, open every page, confirm data shows and nothing errors. Also confirm production is unaffected.
6. **Never** run main-branch migrations, the English category migration (T1.3) or demo cleanup against the `baseline` schema. Keep `baseline-demo` and the `baseline` schema alive **through judging (until 30 Dec)** — the README will link it as "Try the original Billtrack" (great for the Progress score).
7. Report to Matei at the end of the run (in chat only — **never commit these credentials**): the baseline URL, username `demo` and its password, so he can forward them to the teammate.
- **Done when:** the original Billtrack runs at the `baseline-demo` URL in incognito with the demo account full of data, and production still works.

**T1.1 — Capture the "before" state** *(right after T1.0, before changing any app code)*
- Use the live baseline deployment from T1.0 (logged in as `demo`) — no temporary users needed.
- With Playwright, screenshot every page at 375px and 1280px: login, dashboard, transactions, savings, budgets, reports, settings, the add-transaction form. Save to `docs/before/` (commit these — they're needed for the video and README "Before → After").
- **Done when:** ≥10 screenshots committed in `docs/before/`.

**T1.2 — Hygiene**
- Remove any leftover git hooks in `.git/hooks` that block commits.
- `seed.ts`: read passwords from `SEED_ADMIN_PASSWORD` / `SEED_GUEST_PASSWORD` (fail loudly if missing); generate strong values into local `.env`; update `.env.example`.
- Create `CHANGELOG.md` with header `## [2.0.0] — Checkpoint week (21–27 Dec 2026)` and the Keep-a-Changelog sections.
- Add `docs/PLAN.md`, `CLAUDE.md`, `brand/` to the repo (they're provided by the owner — commit them as-is).
- **Mark the pre-kickoff baseline (required by the organisers):** create a lightweight tag `checkpoint-baseline` on commit `452f367ea4cf763536ce58960b3f777d4ce5b961` and push it (`git tag checkpoint-baseline 452f367 && git push origin checkpoint-baseline`). This does not change history. Also create `docs/BASELINE.md` with: commit hash, date (30 Apr 2026), message, the GitHub commit link `https://github.com/mateig28/Billtrack/commit/452f367ea4cf763536ce58960b3f777d4ce5b961`, the tag link `https://github.com/mateig28/Billtrack/tree/checkpoint-baseline`, and a one-paragraph description of what the app was at that point (see §1.3). Verify both links open on GitHub.
- **Done when:** pushed, deploy READY, tag `checkpoint-baseline` visible on GitHub, `docs/BASELINE.md` committed.

**T1.3 — English everywhere**
- Translate every UI string, toast, error message, validation message, page title, date/number format, code comment, identifier and log line to English. Search the codebase for Romanian (diacritics `ăâîșțĂÂÎȘȚ` and common words: `și`, `pentru`, `tranzacț`, `cheltuiel`, `venit`, `economi`, `buget`, `lună`, `sumă`, `categorie`, `eroare`) until nothing is left.
- Replace the seeded category tree with an English one aimed at students and first-jobbers:
  - Expense: Groceries · Eating Out · Food Delivery · Transport · Shopping · Clothes & Sneakers · Tech & Gaming · Subscriptions · Entertainment · Rent & Bills · Education · Health & Fitness · Personal Care · Gifts · Travel · Other.
  - Income: Part-time Job · Family Support · Scholarship · Side Hustle · Gifts · Refunds · Other Income.
  - Savings: keep the existing savings type, rename labels to English.
  - Each with a lucide icon name and a chart color token.
- Write an idempotent one-off script (run on 21 and 22 Dec, since removed; see git history) that maps existing Romanian categories/subcategories in the DB to the new English ones (rename where a match exists, create the rest), so the production DB is consistent.
- **Done when:** grep for Romanian finds nothing in `client/`, `server/`, `api/`, `prisma/`; production DB categories are English.

**T1.4 — Design system foundation**
- Install Tailwind v4 + shadcn/ui (Vite setup, path alias `@/`), install fonts, create `styles/tokens.css` (both themes) mapped via `@theme`, base layer (typography, focus rings, scrollbars, selection color). Old styles may coexist temporarily until Run 2 rebuilds each page.
- Theme handling: `data-theme` on `<html>`, default dark, persisted in `localStorage` (`vireo-theme`), applied before first paint via inline script in `index.html` (no flash).
- Build the core UI components from §3.6 with a hidden `/dev/ui` route showing all of them in both themes (useful for screenshots and QA; hide from nav).
- Generate icons from `brand/` with `scripts/generate-icons.mjs`; set favicon, `<title>Vireo</title>`, meta description, Open Graph image (1200×630 generated from the lockup on `--bg`), `theme-color` meta for both schemes.
- PWA: `vite-plugin-pwa` with manifest (name "Vireo", short_name "Vireo", background/theme `#0B0D0C`, display standalone, icons) and a minimal auto-update service worker (network-first for API, cache-first for static assets).
- **Done when:** `/dev/ui` renders all components correctly in both themes at 375px and 1280px; Lighthouse "installable" check passes.

**T1.5 — App shell**
- New `Layout`: mobile top bar (mark + page title + avatar), bottom tab bar + center FAB (Add sheet), desktop sidebar — per §3.7. Placeholder pages for new routes (`/future`, `/wishlist`, `/import`, `/snap`) with on-brand `EmptyState` "Coming this week".
- Route-level code splitting.
- **Done when:** navigation works on mobile and desktop in both themes; old pages render inside the new shell (they'll be restyled in Run 2).

**🟡 M1 — Vercel CLI login** (only if `vercel whoami` fails): Claude Code gives exact steps.
**🟡 M2 — Gemini API key** (ask at the end of Run 1, needed for Run 3):
1. Open https://aistudio.google.com and sign in with your Google account.
2. Click **Get API key** → **Create API key** → pick or create a project → copy the key.
3. Paste it into the Claude Code chat when asked. **Don't enable billing.**
Claude Code then writes it to `.env` and runs `vercel env add GEMINI_API_KEY` for production, preview and development.

---

### RUN 2 · Rebrand + Accounts (Tue 22)

**T2.1 — Landing page `/welcome`** (public; unauthenticated users land here)
- Hero: lockup logo, H1 in Fraunces "Money that grows with you.", subline "Vireo logs your spending for you, shows where it's heading, and introduces you to the person your habits are building.", primary CTA **Try the demo — no sign-up**, secondary **Create account**, text link **Log in**.
- Three feature blocks (the three problems from §2) with icons and one-line copy; a phone-frame screenshot of Home (generated by Playwright from the demo account once T2.5 exists — placeholder until then).
- Footer: "Built in one week for Checkpoint 2026 · Educational tool, not financial advice."
- **Done when:** looks premium at 375px and 1440px in both themes.

**T2.2 — Auth: login + sign-up**
- Restyle login. Add `/signup` (username, password ×2; username 3–20 chars `[a-z0-9_]`, password ≥8). New users get role `user`.
- Roles: `admin` keeps the admin panel; **every user** can now manage their own budgets, goals, subcategories, recurring rules, wishlist (remove `requireAdmin` from user-owned resources; keep it for global categories and admin routes). Replace the old `guest` limitations accordingly; migrate existing `guest` users to `user`.
- Rate-limit login/signup (simple in-memory per IP, 10/min).
- Settings: **Delete my account** (confirmation sheet, cascades everything).
- **Done when:** a new user can sign up, log in, log out, delete account; admin still sees admin panel.

**T2.3 — Onboarding `/onboarding`** (after sign-up; skippable per step, progress dots)
1. "What should we call you?" — display name.
2. "Your money" — currency (EUR, USD, GBP, RON, CHF, PLN, + searchable list via `Intl.supportedValuesOf('currency')`), birth year.
3. "Money in" — typical monthly money in + payday (day of month). Creates a recurring income rule automatically (origin `onboarding`).
4. "One thing you're saving for" — name + target amount + optional deadline → creates a goal. Theme preference preview (dark/light).
- **Done when:** completing onboarding lands on Home with the income rule and the goal visible.

**T2.4 — Restyle every existing page** (use sub-agents in parallel; one page per agent)
- **Home (Dashboard):** greeting ("Evening, Alex"), hero balance (Fraunces, count-up), "Safe to spend" pill (placeholder until Forecast), this month in/out, spending donut by category, goals progress rings, upcoming recurring (placeholder until Run 3), slot for Insights (Run 5), slot for "Roast my month" button (Run 5).
- **Activity / Transactions:** search, filters as chips (type, category, source, month), grouped by day with daily totals, swipe/kebab actions, transaction detail sheet. Tabs scaffold: Transactions · Recurring · Subscriptions.
- **Add transaction sheet:** amount first (big Fraunces input), type segmented, category grid with icons, merchant, date, note, payment method, "Repeat" toggle (→ recurring, wired in Run 3).
- **Budgets, Goals/Savings, Reports, Settings, Admin:** on-brand, mobile-first, empty states, skeletons.
- Settings: profile (name, currency, birth year, monthly income, payday, hourly rate), theme, Impulse Guard cooldown (24h / 48h / 72h / 7 days), delete account.
- Charts: recharts themed via chart tokens, custom tooltip, no gridline clutter.
- **Done when:** every page passes the §5 verification in both themes at 375/768/1280; no old purple/neon colors anywhere (grep for the old hex values).

**T2.5 — Demo mode ("Try the demo")** — this is how judges will see Vireo
- `POST /api/demo/start` creates a **fresh, isolated demo user** (`demo_<random>`, `isDemo=true`, `demoExpiresAt = now + 24h`) by cloning a scenario generator — so judges never see each other's edits. On each call, also delete expired demo users (cascade).
- **Scenario generator** (`server/src/demo/alex.ts`), all dates **relative to today**:
  - Profile: Alex, 20, a second-year student in a shared flat, EUR, monthly income ~€850, payday 1st, hourly rate €8, cooldown 48h, onboarding done.
  - 6 months of history (~350 transactions): groceries, eating out, **lots of food delivery** (Uber Eats/Glovo/Wolt-style fictional names like "QuickBite", "Glovio"… use generic or fictional merchant names), transport card top-ups, sneakers splurge in month −2, Steam-like game purchases ("GameVault"), barista shifts, family support on the 1st, a small scholarship, a rent share, birthday gifts in month −3, a concert ticket, course supplies in a September-like month.
  - Recurring: family support and a scholarship (income), rent and bills, Spotify-like "Tunely" €5.99 monthly, phone plan €10 monthly, gym €19.99 monthly, cloud storage €2.99 monthly (detectable but **not** yet tracked, so the Subscriptions detector finds it), streaming "FlixBox" €8.99 monthly (not tracked).
  - Goals: Laptop €900 (€380 saved), Erasmus trip €600 (€150 saved).
  - Budgets for current month: Eating Out €60 (at ~85%), Food Delivery €40 (over), Shopping €80.
  - Wishlist (when Run 5 exists): "Air Max sneakers" €129 cooling (31h left), "Mechanical keyboard" €79 ready to decide, one skipped item (€45) for the "saved" counter.
  - Future You chat: empty, with suggested questions.
- Login page and landing: **Try the demo** → calls endpoint → stores token → Home. A slim banner in demo: "You're exploring a demo as Alex · Changes reset in 24h · Create your own account".
- Also ship sample files for judges: `client/public/demo/alex-revolut-statement.csv` (fictional, Revolut column format, ~40 rows of last month incl. 3 duplicates of existing transactions and 2 internal top-ups) and `client/public/demo/sample-receipt.jpg` (a fictional supermarket receipt rendered from HTML via Playwright, photo-like: slight rotation, off-white paper, shadow). Import and Snap screens show "Try with a sample file" buttons in demo mode.
- **Done when:** clicking Try the demo from an incognito window on production lands on a rich, believable Home in < 3 s; two demo sessions don't affect each other.

**🟡 M3 — Deployment Protection** (only if Claude Code couldn't disable it in T1.0 and a URL returns 401 / a Vercel login in incognito): Vercel → project **billtrack** → **Settings** → **Deployment Protection** → **Vercel Authentication** → set to **Disabled** → **Save**.

**🟡 M4 — 5-minute visual review:** open the production URL on your phone, tap **Try the demo**, click around. Send Claude Code anything you dislike with the feedback prompt from §0.1.

---

### RUN 3 · Smart Input (Wed 23)

**T3.1 — AI core**
- `server/src/ai/` per §4 with the **Vercel AI SDK**: model provider, model selection (log chosen model), cache, limiter, `generateObject` helpers with zod, error mapping (`AI_BUSY`, `AI_UNAVAILABLE`, `AI_BAD_OUTPUT`).
- `GET /api/ai/health` (auth) → model name + ok.
- Client: `useAi()` helper that shows a calm toast/inline state for busy/unavailable and offers the non-AI fallback.
- **Done when:** a test script calls the model with a JSON schema and validates output; 429 path tested by simulating.

**T3.2 — Recurring money**
- CRUD API + UI in **Activity → Recurring**: list grouped (Income / Bills & subscriptions / Other), monthly total in/out, next date, pause/resume, edit, delete; "Upcoming 30 days" timeline.
- Create from: the Add sheet's "Repeat" toggle, transaction detail "Make it recurring", onboarding (already).
- **Materialization:** `materializeDue(userId)` creates transactions for occurrences up to today (idempotent via `@@unique([recurringRuleId, occurrenceDate])`, `source='recurring'`); called lazily on Home/Activity/analytics requests (cheap check) **and** by a daily Vercel Cron `GET /api/cron/recurring` protected by `CRON_SECRET` (add `crons` to `vercel.json`).
- Home: wire "Upcoming" card.
- **Done when:** a monthly rule created with a past start date backfills correctly once (no duplicates on refresh), future occurrences show in Upcoming.

**T3.3 — Statement Import + AI categorization** (`/import`)
Flow:
1. **Upload**: drag-and-drop or file picker (`.csv`); in demo mode a "Use Alex's sample statement" button. Parse client-side with PapaParse (auto delimiter, header detection, encoding UTF-8 with BOM handling).
2. **Detect format**: send headers + first 5 rows to `POST /api/import/detect`. Known presets (by header signature): **Revolut** (`Type, Product, Started Date, Completed Date, Description, Amount, Fee, Currency, State, Balance` — use Completed Date, skip `State != COMPLETED`, include fees as separate expense if non-zero), plus a generic "date / description / amount" and "debit / credit" layout. Unknown → AI maps columns to `{date, description, amount | debit+credit, currency?}` and the date format. Show the mapping as editable dropdowns ("We think this column is the date").
3. **Normalize** rows → `{date, description, merchantKey, amount, type}`; mark internal transfers/top-ups (heuristics + AI flag) as excluded by default; compute `importHash = sha256(date|amount|normalizedDescription)` and flag duplicates (already in DB or repeated in file).
4. **Categorize**: `POST /api/import/categorize` with unique merchant keys + sample descriptions. Apply the user's `MerchantRule`s first; send only unknown merchants to AI in batches of ≤150 → `{merchantKey, categoryId, subcategoryId?, confidence, cleanName}` (clean merchant display name, e.g. "UBER *EATS PENDING" → "Uber Eats").
5. **Review** screen: summary chips ("124 transactions · 3 duplicates skipped · 2 transfers excluded"), rows grouped by category, low-confidence (<0.7) highlighted "Check me", tap to change category (creates/updates `MerchantRule` so it's remembered), include/exclude toggles, select-all per group.
6. **Import**: creates `ImportBatch` + transactions (`source='csv'`, `aiCategorized`), success screen with totals, top categories, and teaser "We spotted 2 possible subscriptions → Review" (links to T5.3 once it exists). **Undo import** available on the batch for 24h (Activity → menu → Imports).
- Limits: max 2,000 rows per file; friendly errors for unreadable files.
- **Done when:** Alex's sample CSV imports end-to-end on production with correct categories, duplicates skipped, transfers excluded; re-importing the same file imports 0 new rows; a generic CSV with unknown headers maps via AI.

**T3.4 — Snap & Track** (`/snap`)
1. Capture: `<input type="file" accept="image/*" capture="environment">` + drag-and-drop on desktop; demo mode "Try with a sample receipt".
2. Client resize/compress (canvas → JPEG ≤1600px, ≤1.5 MB).
3. `POST /api/snap` → Gemini vision with schema: `{kind: "receipt" | "bank_screenshot" | "other", merchant?, date?, currency?, total?, items?: [{name, amount}], transactions?: [{date, description, amount}]}`. Images are processed in memory only — **never stored**. Cache by image sha256.
4. Review sheet: receipt → one expense prefilled (merchant, total, date, suggested category via MerchantRules/AI) with optional "Split by items" (assign items to categories); bank screenshot → list like the Import review. `other` → "That doesn't look like a receipt — try another photo."
5. Save → `ImportBatch(source='snap')` + transactions (`source='snap'`). A subtle "Snapped" badge on those transactions.
- Nice touch: a scanning animation (green line sweeping over the image) while waiting.
- **Done when:** sample receipt works on production on mobile (camera) and desktop (upload); a bank screenshot produces multiple transactions.

**🟡 M5 — Real-world test (optional, 10 min — the teammate can do it):** export a real statement from Revolut (app → **Home** → account → **⋯** / **Statement** → format **CSV/Excel** → last 3 months), import it into **your own** account (not the demo). Snap a real receipt. Send any problems to Claude Code with the feedback prompt. Never commit real statements to the repo.

---

### RUN 4 · Future You (Thu 24)

**T4.1 — Money engine** (`server/src/engine/`) — shared by Future You, Forecast, Impulse Guard, Insights
- `getMonthlyStats(userId, months=6)`: income, expenses, net per month; per-category totals; discretionary vs essential (category flag: Eating Out, Food Delivery, Shopping, Clothes & Sneakers, Tech & Gaming, Entertainment, Subscriptions = discretionary).
- `getSavingsRate(userId)`: avg net of last 3 full months (+ savings deposits).
- `projectSavings({monthly, years, annualReturn, startBalance})` with monthly compounding → yearly series.
- `goalEta(goal, monthlyRate)`.
- Unit tests for the math (vitest).

**T4.2 — Future You** (`/future`, tab "Future You") — the emotional centerpiece
- Header: "Meet you at **30**." Age slider 25–40 (default 30; uses birth year).
- Two big cards side by side (stacked on mobile), Fraunces numbers with count-up:
  - **"Current you"**: keeps today's habits — saves the current net monthly amount, cash-like growth 2%/yr.
  - **"Upgraded you"**: trims selected discretionary categories by X% (default: top 2 discretionary categories at 30%) and invests the difference at an **assumed** annual return (default 5%, slider 0–8%, labelled "assumed, not guaranteed").
- Difference callout: "That's **€14,820** more — about 16 months of your current spending." plus 2–3 playful equivalents (multiples of things in the user's own data: "≈ 1,900 food deliveries", "≈ 11 laptops like the one you're saving for").
- Area chart of both paths over time; toggles for which categories to trim (chips with their current monthly spend).
- If net monthly savings ≤ 0: honest, kind state: "Right now you're spending a bit more than comes in. Here's what a small change does…" (still show Upgraded path).
- Footnote: "Educational simulation. Not financial advice."

**T4.3 — What-if simulator** (`/future`, tab "What-if")
- Sliders: monthly amount, years, annual return; start balance.
- Preset scenario chips computed from the user's data: "Skip one delivery a week" (uses their avg delivery order), "Cancel 2 subscriptions", "Save half of every gift", "Save every coin from shifts".
- Result: final amount, total contributed vs growth (stacked bars), "time to goal" for each active goal under the scenario. "Apply to a goal" sets that goal's suggested monthly contribution.

**T4.4 — Talk to Future You** (chat panel on the Future You tab; full-screen sheet on mobile)
- Persona system prompt: the user at the selected age; warm, funny, honest, speaks from "experience" grounded in **real numbers fetched through tools**; short answers (≤120 words), concrete, no lectures, no specific investment products, content suitable for ages 13+; if the user expresses distress, respond kindly and suggest talking to someone they trust.
- Doubles as the **AI money coach**: answers data questions ("How much did I spend on food in November?", "What's my biggest money leak?").
- AI SDK tool calling (`tool()` with zod input schemas, max 4 steps per turn) with tools: `get_spending_summary(period, group_by)`, `get_top_merchants(period, limit)`, `get_monthly_trend(months)`, `get_balance_and_forecast(days)` (uses Run 5 forecast if present, else balance only), `get_goals()`, `get_recurring()`, `get_wishlist()`, `simulate_savings(monthly, years, annual_return)`.
- Persist last 50 messages (`ChatMessage`), send last 12 as context. "New conversation" button.
- Suggested question chips: "Was the sneaker splurge worth it?", "What's my biggest money leak?", "How do I get the laptop by summer?", "What do you wish I knew at 20?", "Can I afford a €120 concert ticket?"
- Streaming responses if easy with the SDK; otherwise a typing indicator.
- Demo: answers to the 5 suggested questions are pre-generated and cached (`demo:chat:<n>`) in Run 6 so judges get instant answers; free-typed questions call the model live.
- **Done when:** in the demo, each suggested question returns a grounded answer citing Alex's real numbers; rate-limit state is friendly.

---

### RUN 5 · Smart Planning (Fri 25 → Sat 26, 12:00) — build in this order, cut from the end

**T5.1 — Forecast + Can I afford it?** (`/future`, tab "Forecast"; Home widgets)
- Projection for the next 90 days, daily: start = current balance; add recurring rules' occurrences and pending/planned transactions on their dates; add a baseline daily variable spend per category (median of last 3 months' non-recurring spend ÷ days) and non-recurring income average if no recurring income exists.
- Uncertainty band: ±1σ of daily variable spend × √days (a soft cone on the chart).
- Outputs: balance line with band, markers for paydays and big bills, "lowest point" callout, **Safe to spend until payday** = balance − bills due before next income − buffer (buffer default 10% of monthly income). Show "Safe to spend" on Home.
- **Can I afford it?** form (amount, date default today, optional category): re-run forecast with the purchase → verdict **"Yes, comfortably"** (lowest point ≥ buffer and no goal slips > 7 days) / **"Yes, but tight"** (lowest point ≥ 0 or a goal slips) / **"Not yet"** + earliest date it becomes comfortable (search forward 90 days). Show impact per goal ("Laptop: +9 days"). Actions: "Plan it" (creates a pending transaction) · "Send to Impulse Guard".
- **Done when:** demo numbers are sensible (no NaN, no absurd values), verdicts change logically with amount.

**T5.2 — Impulse Guard** (`/wishlist`)
- Add item sheet: name, price, emoji picker (small curated set), optional link, optional "why I want it".
- Item card: cooldown progress ring with time left ("31h to go"), **price in effort** ("= 16 hours of work" using hourly rate, else "= 1.2 weeks of your money in"), goal impact ("Pushes Laptop back 9 days"), Can-I-afford verdict chip.
- When cooldown ends → status `ready`, badge on the Wishlist tab and Home: "Still want it?" → **Buy it** (creates an expense; optional category) or **Let it go** (counts as saved) → celebratory micro-animation + copy from §3.8.
- Header stat: **"Saved by Impulse Guard: €174 across 3 items."**
- Cooldown length from settings.
- **Done when:** full lifecycle works; status flips to ready based on time without a background job (computed on read).

**T5.3 — Subscriptions detector** (Activity → Subscriptions)
- Algorithm over the last 6 months of expenses: group by normalized merchant; candidates with ≥3 occurrences, regular interval (weekly 7±2d, monthly 30±4d, yearly 365±10d) and stable amount (±10%). Exclude merchants already linked to a recurring rule or dismissed.
- UI: **Tracked subscriptions** (recurring rules flagged `isSubscription`) with monthly and **yearly** totals ("You spend **€449/year** on subscriptions"), each with next charge date; **We found these** suggestions with **Track it** (creates rule with `origin='detected'`) / **Not a subscription** (Dismissal). Price-increase flag if the latest charge is >5% above the previous.
- Hook into the Import success screen teaser.
- **Done when:** demo detects the cloud storage and FlixBox subscriptions.

**T5.4 — Insights** (Home feed + Activity)
- Rule-based engine (no AI needed) returning up to 5 cards `{id, tone: positive|neutral|warning, title, body, cta?}`:
  1. Category pace spike: month-to-date pace vs 3-month avg > +30% and the difference > 5% of monthly income.
  2. Category win: < −25% vs avg ("Eating Out is down 32% — nice.").
  3. Budget at 80% / over 100%.
  4. Goal on track / behind deadline.
  5. New subscription detected / price increase.
  6. Money just came in (payday) → "Move €X to Laptop?" (one-tap creates a savings deposit).
  7. No-spend streak on discretionary categories (≥3 days).
  8. Impulse Guard milestone.
- Dismiss (Dismissal key per insight per period). Horizontal carousel on Home.
- **Done when:** the demo shows 4–5 relevant insights with working CTAs.

**T5.5 — Roast my spending** (Home button + Reports)
- Mode toggle **Gentle 🙂 / Brutal 🔥**, month picker.
- Send **aggregates only**: totals per category, deltas vs last month, number of food deliveries, top 3 merchants, biggest single purchase, budget overruns, goals progress.
- Output schema `{title, lines: [3–5 punchlines], verdict, oneTip}`. Rules: funny, specific to the numbers, PG (13+), never about appearance/identity, ends with one genuinely useful tip.
- Display as a share card (logo, month, lines) with **Save image** (html-to-image → PNG) and **Roast me again**.
- **Done when:** both modes work on the demo; output always fits the card.

**🧊 FEATURE FREEZE — Sat 26, 12:00.** Whatever isn't done is cut per §0.3 (make sure nothing half-built is visible in the UI: hide its route/nav entry).

**🟡 M6 — QA pass (teammate, ~45 min):** go through the checklist in §8 on a phone and a laptop, both themes, writing every issue as one line ("Wishlist: ring overlaps text on iPhone SE"). Paste the list to Claude Code with the feedback prompt.

---

### RUN 6 · Polish + Submission kit (Sat 26 12:00 → Sun 27 10:00)

**T6.1 — Fix everything from M6** (and anything you notice). Re-verify each.

**T6.2 — Demo AI warm-up:** script `npm run demo:warm` that pre-generates and caches (stable demo keys, tied to `DEMO_TEMPLATE_VERSION`): import categorization for Alex's sample CSV, Snap extraction for the sample receipt, the 5 suggested Future You answers, Roast gentle + brutal for the current and previous month. Run it against production. Verify Try-the-demo flows produce zero live AI calls for these paths.

**T6.3 — Quality pass:** Lighthouse mobile ≥90 performance/accessibility/best practices on Home and Landing; fix contrast, labels, focus order, tap targets ≥44px; no layout shift on load; skeletons everywhere data loads; error boundaries per route with on-brand error state; 404 page.

**T6.4 — README.md rewrite** (judges read it):
- Logo, tagline, live demo link + "Try the demo — no sign-up".
- **Before → After** section with 2–3 pairs of screenshots (from `docs/before/` vs new).
- A **"Try the original Billtrack"** link to the `baseline-demo` deployment (login shown as `demo` / password provided on request — do not publish the password; instead create a second read-mostly account `judge` with password `checkpoint2026` in the baseline schema for this public link).
- A **Baseline** line near the top: "Pre-Checkpoint baseline: commit `452f367` (30 Apr 2026) — tag `checkpoint-baseline`" with both links.
- What's new this week (the three problems → features), architecture diagram (Mermaid), tech stack, how AI is used and what data it sees, privacy notes, how to run locally, what's next.

**T6.5 — Submission kit** in `docs/submission/`:
- `devpost-description.md` — required sections: **What it is**, **Where it started** (Billtrack: family budgeting app, Romanian-only, manual entry, admin-created accounts — link to commit `452f367`), **What we shipped this week** (feature list grouped by the three problems), **How we built it**, **Challenges**, **What's next** (bank sync via Open Banking, shared Squad goals, multi-currency FX, Telegram logging bot, native app).
- `patch-notes.md` — polished version of `CHANGELOG.md` with a short intro and emoji section headers; this is a judged criterion, make it delightful and scannable.
- `ai-disclosure.md` — how AI was used to **build** (Claude Code wrote the code under the owner's direction) and **inside the product** (Gemini for categorization, receipt reading, Future You chat, Roast; what data is sent; caching).
- `video-script.md` — 2:30 script "A month in Alex's life" for the teammate: shot list with timestamps, exact screens/clicks, on-screen text, voiceover lines; opens with a 10-second **before** (old Billtrack screenshots) → hard cut to Vireo; covers every shipped feature; ends with tagline + URL. Include a 30-second fallback version.
- `screenshots/` — 8–10 polished Playwright screenshots (mobile frames + desktop) for the Devpost gallery, both themes.
- `submission-checklist.md` — put the **"Link to your last commit before kickoff"** field first: `https://github.com/mateig28/Billtrack/commit/452f367ea4cf763536ce58960b3f777d4ce5b961` (also mention the tag `checkpoint-baseline`). Then every other Devpost field with the exact text/link to paste (repo URL, pre-kickoff commit link `https://github.com/mateig28/Billtrack/commit/452f367ea4cf763536ce58960b3f777d4ce5b961`, live URL, etc.).

**T6.6 — Final verification (Sun morning):** fresh incognito on production: landing → Try the demo → every feature → sign up a brand-new account → onboarding → import → snap → Future You → wishlist. Fix blockers only. Tag the release `v2.0.0` (lightweight tag, no history changes).

**🟡 M7 — Lineage report (Sat 26 Dec after the 12:00 freeze, Sun 11:00 at the latest; steps in `docs/submission/submission-checklist.md`):** in Claude Code, paste: *"Run the Lineage CLI for the hackathon and guide me through any login step: `npx uselineage --since 2026-12-21T19:00+07:00`"*. Follow its login steps, then copy the report link it gives you.

**🟡 M8 — Devpost submission (Sun, by 13:00):** open `docs/submission/submission-checklist.md` and fill the Devpost form field by field (Claude Code prepared every text). Add the teammate as a team member, paste the video link (from the teammate), tick **Best Beginner Update**, submit. Then open the submission page in incognito and check every link works.

---

## 7. Risk register

| Risk | Mitigation |
|---|---|
| Gemini free-tier 429 during judging | Demo cache (T6.2), limiter + friendly fallback, non-AI paths always work |
| Vercel cold starts / timeouts on AI routes | `maxDuration: 60`, small payloads, cache |
| Judges see broken/empty state | Isolated demo users with rich data; final incognito run (T6.6) |
| Running out of time | Cut order §0.3; freeze Sat 12:00 |
| Breaking history (disqualification) | CLAUDE.md git rules; never force-push |
| Deployment protection blocks judges | Incognito check in T6.6 + 🟡 M3 |
| Christmas Eve / Day low availability | Runs are autonomous; owner only needs to paste "Continue" |

## 8. QA checklist (for 🟡 M6 and T6.6)

For each item check phone (375–430px) **and** laptop, **dark and light**:
- [ ] Landing looks premium; Try the demo works in incognito in < 3 s
- [ ] Sign-up → onboarding → Home with income rule and goal
- [ ] Add, edit, delete a transaction; Repeat toggle creates a recurring rule
- [ ] Recurring list, upcoming, pause/resume; no duplicates after refresh
- [ ] Import Alex's sample CSV: duplicates skipped, transfers excluded, categories sensible, change a category → remembered on next import, Undo import works
- [ ] Snap the sample receipt (and a real one): correct total/merchant, saves
- [ ] Future You: numbers sensible, sliders responsive, chips change result; chat answers all 5 suggested questions with real numbers; a free question works
- [ ] What-if presets and "Apply to goal"
- [ ] Forecast chart, Safe to spend, Can I afford it verdicts
- [ ] Wishlist lifecycle: add → cooling → ready → buy / let go; Saved counter
- [ ] Subscriptions: tracked total per year, detected suggestions, Track / dismiss
- [ ] Insights on Home: relevant, CTAs work, dismiss works
- [ ] Roast gentle/brutal, Save image
- [ ] Budgets, Goals, Reports, Settings (currency change reflects everywhere), Delete account
- [ ] Theme toggle persists, no flash on reload
- [ ] PWA installs on phone; icon and splash look right
- [ ] No Romanian text anywhere; no "Billtrack" in UI
- [ ] No console errors
- [ ] Baseline commit link and `checkpoint-baseline` tag open on GitHub; README shows the Baseline line

---

## 9. Status Log (Claude Code updates this — newest at the top)

**Current run:** Final release `v2.1.0` tagged (23 Dec), live AI on (24 Dec); no more changes planned · **Next:** 🟡 M7 final Lineage run on Sat 26 Dec after 12:00, then 🟡 M8

### Checklist
- Run 1: [x] T1.0 · [x] T1.1 · [x] T1.2 · [x] T1.3 · [x] T1.4 · [x] T1.5 · [x] M2 key received
- Run 2: [x] T2.1 · [x] T2.2 · [x] T2.3 · [x] T2.4 · [x] T2.5
- Run 3: [x] T3.1 · [x] T3.2 · [x] T3.3 · [x] T3.4
- Run 4: [x] T4.1 · [x] T4.2 · [x] T4.3 · [x] T4.4
- Run 5: [x] T5.1 · [x] T5.2 · [x] T5.3 · [x] T5.4 · [x] T5.5 · [ ] 🧊 Freeze
- Run 6: [x] T6.1 · [x] T6.2 · [x] T6.3 · [x] T6.4 · [x] T6.5 · [x] T6.6 · [ ] M7 · [ ] M8

### Log
- 2026-12-24 · Live AI back on + Lineage test · `AI_LIVE=on` on Vercel production, redeployed; same Gemini setup, no code change, no new tag. New inputs on production all answered by live AI: typed question (figure checked against the data), import column mapping and categorization, Snap on a new receipt and a new bank screenshot, "Roast me again". Google was busy (timeouts and 503 on the newest models), so the fallback chain did real work and some answers took 33–40 s. A second round took up to 45 s for the typed question, and import mapping got "AI busy" and fell back to picking columns by hand. Local run of the same server code with Gemini always answering 429, then 503: every feature shows its fallback. Lineage CLI 0.3.4: `--dry-run` works (84 commits, 5 linked Claude Code sessions, no code, prompts or file names in the payload); after Matei's GitHub sign-in the test upload worked. Checkpoint week: Verified on GitHub. Whole project: Partly verified, only because the history from before the week reached GitHub in one push; nothing to fix, never rewrite history for it. The GitHub checks said "busy" at first and finished within about 8 minutes.
- 2026-12-23 · T6.6 final verification, `v2.1.0` · All 11 production smoke scripts passed on the build with live AI. Re-run on the final build with AI switched off: everything passes except the one step in `smoke-final` that reads an uploaded photo, which needs live AI and showed its fallback as intended (demo ready answers 11/11). Also checked: demo to Home in 0.9 s, a typed question answered by the live AI before the switch (12 s), currency change on Home, Reports, Budgets and Activity, `judge` login on the old version, every link in the submission docs, 84 unit tests. New lightweight tag `v2.1.0` on this log commit; `v2.0.0` untouched.
- 2026-12-23 · AI kill switch · `AI_LIVE=off` closes the single gate in `server/src/ai/model.ts` (and `getModel`, the only place that creates a Gemini connection). Set to `off` on Vercel production at Matei's request; temporary. Checked locally by recording outgoing requests (off: 0, on: 5 for the same five actions) and on production with fresh inputs to every AI feature plus the server logs (no model attempts). How to turn it back on: `docs/AI-SWITCH.md`.
- 2026-12-23 · Work order (Alex's story, one chat, personalized setup, longer history) · commits 1814120, 26800c6, 3d7e3d8, 9db5561, 02b8430 + docs · **Demo:** ~18 months and ~1,090 transactions, bulk inserted; demo to Home about 1.4 s on production; all ready answers re-reviewed. **Chat:** one conversation opened from Home, Future, wishlist, goals, price check and insights. **Setup:** 10 steps stored in the new `User.preferences` JSON (additive SQL in `prisma/sql/2026-12-23-preferences.sql`, applied to production and dev, plus a 'Full-time Job' category); Home order, budgets and insight priority come from pure rules in `server/src/engine/personalize.ts`; re-runnable from Settings without doubling. **History:** search and infinite scroll over everything, report ranges with like-for-like comparisons, completed goals, year-over-year insights. API answers took 150–215 ms with the bigger demo, so no new indexes. **Speed:** trimmed Latin fonts (`client/src/assets/fonts`, `styles/fonts.css`), sheets and the chart load on demand; Lighthouse mobile with an empty cache on production: Home 89 → 96–97, Landing 96–97. New scripts: `smoke:chat`, `smoke:onboarding`, `smoke:history`. Not tagged, at the owner's request.
- 2026-12-23 · T6.6 final verification, `v2.0.0` · Production at faecb37, fresh browser sessions: the judge's path (landing, demo, sign-up, age check, onboarding, import, Snap, Future You, forecast, wishlist, delete account), 11 app pages and 3 public pages in both themes at 375 and 1280, permissions and money maths, recurring, subscriptions, roast, all five suggested questions, all pass. Extra checks: demo to Home in 1.6 s, a free-typed AI question answered with the right total (16 s), currency change reaches Home, Budgets, Reports and Activity, `judge` login works on the old version. 66 unit tests pass. No blockers, no code changes. The tag sits on this log commit; the app code is identical to faecb37.
- 2026-12-23 · Audit leftovers · Security headers in `vercel.json` (content security policy, no framing, no sniffing; the inline theme script is allowed by hash and `server/src/lib/csp.test.ts` guards it). Removed `cors` and `@types/cors`, the unused `prisma:migrate` scripts and two unused variables from `.env.example`. Added `npm test`, `npm run lint` and `npm run smoke:*`. Compatible security updates in all three lockfiles; what `npm audit` still lists is install and build tooling (`tar` via bcrypt 5, `glob` via vite-plugin-pwa) and needs major upgrades, left for after the hackathon.
- 2026-12-23 · Full audit · commits 85dcc68…86aa374 + docs · Fresh-eyes review of every route, page and script. Fixed: month-end drift and double posting of repeating payments, lost interval on pause, planned spending in budgets, goal purchases beyond savings, three different amount parsers, sign-out on any network error, offline data shared between accounts, bank formats, receipt discounts, yen decimals. All request bodies validated with zod, other people's rows are 404, admin role read from the database. Additive SQL applied to production and dev (`prisma/sql/2026-12-23-audit.sql`: `RecurringRule.anchorDay` + 9 indexes); use `prisma db execute`, not `db push`, because `dev` still has the unused `SavingGoal.monthlyContribution`. Removed unused components, one-off migration scripts and `railway.toml`; logo chunk 88 → 12 kB. New `scripts/smoke-api.mjs`, `smoke-ai-errors.mjs`, `scripts/README.md`. Verified: 65 unit tests, lint clean, 8 smoke scripts pass on production, age gate and AI failures (429/503/invalid) pass locally. Unused columns left in place: `SavingGoal.linkedSubcategoryId`, `MerchantRule.subcategoryId`.
- 2026-12-22 · Stricter age gate · Birth year is now required to finish onboarding (no skipping; the server refuses to complete setup without an adult year, and it can't be cleared in Settings). New nullable `User.ageConfirmedAt`, set at sign-up (additive change pushed to production and dev; `baseline` untouched). Accounts without it, or finished setup without a birth year, are asked once on `/confirm-age`; demo accounts are exempt. New `scripts/smoke-agegate.mjs` (local only, dev schema) passes locally; the other five smoke scripts pass on production. The 2 real accounts on production will be asked once. Production needs `connect_timeout=60` on the URL for Prisma CLI when Neon is slow to answer.
- 2026-12-22 · Audience change + judge login · commits d52cc58…2861af1 · **Judge login:** view-only `judge` account (old seed's `guest` role: no add button, no Admin) with a copy of the demo data, added to the `baseline` schema by a one-off script kept outside the repo, data only; `demo` got a new password (told in chat only). Both log in on both baseline URLs. README has three Before → After pairs. **18–25:** required "I'm 18 or older" tick (server-checked), under-18 birth years refused with a block in onboarding (birth year itself stays optional), "adults 18+" on landing and auth pages, Alex is 20 (rent, bills, family support, scholarship, barista, Erasmus trip), Future You defaults to 30, Allowance → Family Support plus Scholarship and Rent & Bills (migrated on dev and production; `baseline` not migrated). Rent and bills are left out of roast jokes. Verified on production with all five smoke scripts, `npm run demo:warm` (11/11) and by reading the demo answers. Gemini billing unchanged.
- 2026-12-22 · Run 6 · commits 5ac9981…cc5b287 + smoke-final · M6 skipped at the owner's request (the teammate only makes the video). Quality pass (Lighthouse mobile: Landing 94, Home 97 performance; accessibility and best practices 100), route error screens, 404. README, docs/submission/ and 10 gallery screenshots (scripts/capture-submission.mjs retakes them). Decision, changes T6.2: the demo's first answers are reviewed text shipped in server/src/demo with live numbers filled in, not cached AI output, because a live warm-up saved a roast with a false claim; typed questions and "Roast me again" still use the model. `npm run demo:warm` now only checks (11/11 ready on production). Verified on production with scripts/smoke-final.mjs (demo + brand-new account, deleted afterwards), smoke.mjs, smoke-planning.mjs, smoke-smart.mjs, smoke-future.mjs. Cut: README has one Before→After pair and no public login for the original app until the `judge` account exists (needs the old app's admin login). `v2.0.0` not tagged yet.
- 2026-12-22 · Run 5 done · commits 7e17a3c…acb24bc · Forecast + Can I afford it (/future?tab=forecast, safe-to-spend on Home), Impulse Guard (/wishlist, ready badge), subscription detector, Home insight cards, Roast my month (share card, PNG via html-to-image). Logic is pure and tested in server/src/engine; no schema change. Decisions: irregular income stays in the forecast even when a repeating income exists (the demo's café shifts), and past payments a repeating rule covers are dropped from the everyday baseline so nothing counts twice; the roast has a hand-written fallback when the AI is busy; the coach's balance tool uses the forecast. Demo: two more skipped wishlist items (€174 across 3) and cinema dates vary so the detector finds only CloudNest and FlixBox. Verified locally and on production with scripts/smoke-planning.mjs and scripts/smoke.mjs (both themes, 375/1280), plus a brand-new empty account on dev. Cut: nothing. The freeze box stays open until Sat 26 12:00.
- 2026-12-22 · Run 4 done · Money engine in server/src/engine (pure math shared with the client via client/src/lib/engine.ts, vitest: `npm --prefix server test`), Future You + What-if at /future, Talk to Future You (tool calling, max 4 steps, last 12 messages as context, 50 kept). Decisions: chat answers are not streamed (typing indicator; simpler model fallback); net savings already includes deposits, so they aren't added twice; What-if "Apply to goal" moves the goal's target date to match the chosen pace, so there is no schema change. Fixed: buying a finished goal deducted the price from available balance as well as savings. Verified with scripts/smoke-future.mjs (ASK=1 sends the 5 suggested questions). Note for Run 6 (T6.2): the Gemini free tier was overloaded on all six models at times, so `demo:chat:<n>` caching is important.
- 2026-12-22 · Run 3 done · AI core on the Vercel AI SDK (gemini-3.8-flash primary, fallbacks 3.6-flash, 3.5-flash-lite, older; cache, limiter, friendly AI errors), recurring engine + daily cron, statement import (preset + AI mapping, categorization, merchant rules, undo), Snap & Track (receipt, split by items, bank screenshot). Verified with scripts/smoke-smart.mjs (4 theme/width combos: exactly-once backfill, re-import imports 0, undo, sample receipt) plus one-off checks of AI mapping on unknown headers, a bank screenshot and cron auth. Note: the Gemini free tier often returns 503 or times out on the newest Flash; the Lite fallback answers in 1–4 s. The Run 6 demo cache should cover judge paths.
- 2026-12-22 · Production fix · `ai` v7 is ESM-only and the server compiles to CommonJS, so every API route crashed on Vercel (ERR_REQUIRE_ESM) from the AI core deploy until this fix, while local dev worked. Pinned `ai@6` + `@ai-sdk/google@3` (dual CJS/ESM); use `@ai-sdk/react@3` in Run 4. Before pushing server changes, run `node --no-experimental-require-module -e "require('./dist/app')"` in server/ and check `/api/health` on production after the deploy.
- 2026-12-21 20:30 · Run 2 done · commits 9bee72f…9568f20 · Accounts API (signup/profile/delete, zod, 10/min rate limit), guest→user migration on prod+dev, onboarding API, demo sessions (`POST /api/demo/start`, isolated 24h users from server/src/demo/alex.ts, ~270 tx over 6 months, dates relative to today; prod: ~0.5 s API, welcome→Home 1.5 s; isolation verified). UI rebuilt by 6 parallel sub-agents (landing/auth, onboarding, Home, Activity+sheets, Budgets+Goals, Reports+Settings+Admin), integrated and verified: smoke 11 pages × 2 themes × 375/768/1280 locally and 375/1280 on prod, no console errors. Legacy index.css and variable bridge removed; no old purple left. Fixes found during integration: budget ownership check, goal reorder route order, earmarked deposits, merchant + goal deadline not saved, tailwind-merge dropping `text-caption`, missing rounded-pill. Decisions: sample statement is generated server-side (`GET /api/demo/sample-statement.csv`, 40 rows incl. 3 duplicates + 2 top-ups) so its duplicates always match the demo — not a static file; sample receipt is client/public/demo/sample-receipt.jpg (scripts/make-sample-receipt.mjs); landing mockup screenshots via scripts/capture-landing.mjs. English copy of the original app deployed from branch `baseline-demo-en` (commit f16905d, own Preview env vars) at the owner's request; `baseline-demo` untouched. Cut: swipe actions on Activity rows (kebab menu instead); Activity loads a month in one request (no pagination); ~270 demo transactions instead of ~350.
- 2026-12-21 · M2 done · GEMINI_API_KEY in local .env and on Vercel (Production + Preview as sensitive, Development). Key verified by listing models (75 available; newest Flash: gemini-3.8-flash). Model choice and GEMINI_MODEL happen in T3.1. Baseline demo data (category names, notes, goals, deposits) translated to English at the owner's request; original app code and the baseline-demo branch untouched.
- 2026-12-21 18:25 · T1.5 done · commits 927fe51 (+ login logo) · App shell: desktop sidebar, mobile top bar + bottom tabs + center Add FAB, Add sheet (manual / snap / import), profile sheet for More pages, lazy routes, placeholders for /future /wishlist /import /snap. Old /transactions and /savings redirect to /activity and /goals. Old pages render inside the shell until Run 2 restyles them. Verified: scripts/smoke.mjs (11 routes × 2 themes × 375/1280, no console errors) + scripts/smoke-shell.mjs (add a transaction, profile sheet, theme persists).
- 2026-12-21 18:20 · T1.4 done · commit 4e5a9a3 · Tailwind v4 + shadcn/ui, tokens in client/src/styles/tokens.css mapped via @theme. Decisions: legacy index.css lives in an `@layer legacy` below utilities and its old variable names are bridged to Vireo tokens (no purple left); token tweaks for WCAG AA: dark --text-3 #7D9486, dark --brand #267A50 (ivory button text 4.7:1), light --text-3 #5E7166, light --brand-soft #267A50, light --caution #8A6C14. Logo = inline SVG templates (client/src/assets/brand) with theme-driven gradient (--logo-from/--logo-to) and unique ids. PWA installability verified on production via Chrome DevTools Page.getInstallabilityErrors → [] (Lighthouse 12 no longer has a PWA category). /dev/ui is public and unlinked.
- 2026-12-21 17:58 · T1.3 done · commit 6645364 · All UI/server/schema text in English (3 parallel sub-agents + lead). New category tree in server/src/categories.ts (lucide icon names + chart tokens). server/src/scripts/migrate-categories.ts run on production (5 legacy categories → new tree, 1 transaction moved; second run is a no-op). Schema currency default RON → EUR. Money via formatMoney (EUR until per-user currency in Run 2). 60/30/10 budget preset replaced by "suggest budgets from income" over real categories. Local testing uses a separate `dev` Postgres schema (DEV_DATABASE_URL in .env) — production data is never used for QA accounts.
- 2026-12-21 17:50 · T1.2 done · commit b9214fb · Removed local kickoff-guard git hooks. seed.ts reads SEED_ADMIN_PASSWORD / SEED_GUEST_PASSWORD (generated into .env) and never overwrites existing users. Tag checkpoint-baseline → 452f367 pushed; docs/BASELINE.md; both GitHub links return 200. CHANGELOG.md created.
- 2026-12-21 17:48 · T1.1 done · commit 5f6b995 · 20 screenshots (10 screens × 375/1280) of the original app in docs/before/ via scripts/capture-before.mjs.
- 2026-12-21 17:46 · T1.0 done · Original Billtrack live at https://billtrack-git-baseline-demo-mateig28s-projects.vercel.app (branch baseline-demo = 452f367, Postgres schema `baseline`, branch-scoped Preview env vars DATABASE_URL + JWT_SECRET). Demo account `demo` (admin role, so every old screen incl. Admin is visible) with 49 transactions over 2 months, 3 deposits, 2 goals, 3 budgets, 2 planned. Seed users in that schema got strong generated passwords. Vercel Authentication disabled via API (ssoProtection → null), so 🟡 M3 is not needed. Git pushes to non-production branches didn't auto-deploy, so the preview was created through the Vercel API from the GitHub source. Credentials are only in the chat report, never committed.
<!-- Claude Code: add entries like
- 2026-12-21 19:40 · T1.2 done · commit abc1234 · note: generated seed passwords into .env
- 2026-12-22 11:05 · T2.4 MVP · cut: Reports page charts simplified (time)
-->
