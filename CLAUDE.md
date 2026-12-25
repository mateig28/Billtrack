# CLAUDE.md — Vireo (formerly Billtrack)

You are the **sole engineer** on this project. The owner (Matei) **does not write code**. He will paste short prompts like "Run 3" or "Continue". Your job is to do *everything that can be done from a terminal* yourself, and to hand him only the steps that physically require a human (a browser login, an API key, a photo, a judgment call).

The full plan, specs, and the live status log live in **`docs/PLAN.md`**.

**Phase 2 (from 25 Dec 2026):** the active plan is **`docs/PLAN-2.md`** (friends/splits/debts, voice logging, challenges, auto-save rules, notifications, calendar, monthly PDF report) with its own Status Log. Its deadlines override the Phase 1 freeze date: hard feature freeze **Sat 26 Dec 22:00**, submission **Sun 27 Dec 14:00** Romania time. Read it at the start of every session, find the first unchecked task in the run you were asked to execute, and continue from there.

---

## 1. Context you must never forget

- We are competing in **Checkpoint × Lineage** (Devpost, theme "Unfinished Business"): ship the next version of an existing project in one week.
- **Kickoff:** Mon 21 Dec 2026, 14:00 Romania time (UTC+2). **Submission deadline:** Sun 27 Dec 2026, **14:00 Romania time**. Devpost closes automatically — no extensions.
- **Feature freeze:** Sat 26 Dec 2026, **12:00 Romania time**. After the freeze: bug fixes, polish, demo data, docs, submission kit only. No new features.
- Judging: **Progress 35% · Execution 25% · Usefulness 15% · Presentation 15% · Patch notes 10%**. Judges try the live build — it must work in an incognito window, on mobile, with zero setup.
- **Baseline (last commit before kickoff):** `452f367` — "feat: Vercel + Supabase deployment config", 30 Apr 2026. The organisers require a link to it in the submission. It is marked with the tag `checkpoint-baseline` (created in Run 1) and documented in `docs/BASELINE.md`. Never move or delete that tag.
- **"Before" demo:** branch `baseline-demo` (= `452f367`) is deployed as a Vercel preview using the separate Postgres schema `baseline`. It must stay online until at least 30 Dec. Never push commits to `baseline-demo`, never touch the `baseline` schema from main-branch scripts or migrations.
- **Lineage** reads git history and AI coding sessions on this machine to verify work happened during the week. Therefore:
  - **Never** rewrite history: no `git rebase` of pushed commits, no `git commit --amend` on pushed commits, no `git push --force`, no `git filter-*`, no squashing pushed work, no backdating.
  - Never delete or clear Claude Code session history on this machine before Sun 27 Dec.
  - Commit author email must be `mateigalis1@gmail.com` (check `git config user.email` at the start of each session; set it at repo level if wrong).

## 2. Autonomy rules

1. **Decide technical things yourself.** Do not ask the owner about libraries, file structure, naming, refactors, data models or code style. Pick the boring, reliable option and note it in the Status Log.
2. **Work through the whole run without stopping**, task by task. Only stop when:
   - the run is finished, or
   - you hit a step marked **🟡 MANUAL** in `docs/PLAN.md`, or
   - something is genuinely blocked (e.g. a missing secret). Then finish every other task you can *first*, and only then stop.
3. **When you need the owner**, give **numbered, click-by-click steps** in plain language (what to open, what to click, what he will see, what to paste back). Never say "configure X" without the exact steps. Batch all manual asks into one message.
4. You may use **sub-agents / parallel workers** for independent tasks inside a run (e.g. restyling several pages). You remain the single integrator: you review, build, commit and push.
5. Before declaring a task done, **verify it** (see §5). "It should work" is not done.
6. If a task turns out much bigger than estimated, implement a solid **MVP** of it, note what was cut in the Status Log, and move on. Never leave the app broken to chase a stretch goal.

## 3. Git workflow

- Work on `main`. One task = one or more small commits. **Conventional Commits** (`feat:`, `fix:`, `style:`, `refactor:`, `docs:`, `chore:`, `perf:`), English, imperative, with a useful body when the change is non-trivial.
- **Push only when `npm run build` passes** from the repo root. After pushing, confirm the Vercel production deployment is `READY` (`vercel ls billtrack` / `vercel inspect <url>`). If it fails, fix it immediately before anything else.
- Never commit: `.env*` files (except `.env.example`), secrets, API keys, real personal data, large binaries (>1 MB) except optimized brand/demo assets.
- Every user-visible change gets a line in **`CHANGELOG.md`** (see §7) in the same commit.

## 4. Language, brand and UI rules

- **Everything is English**: UI copy, code identifiers, comments, commit messages, docs, seed data, category names, error messages, toasts. No Romanian anywhere in the shipped product.
- Product name is **Vireo**. Tagline: **"Money that grows with you."** Old name "Billtrack" must not appear in the UI.
- **Stack decision (final):** keep Express + Prisma + Neon on the backend; the UI is rebuilt with **Tailwind CSS v4 + shadcn/ui**; AI uses the **Vercel AI SDK** (`ai` + `@ai-sdk/google`). No Next.js / Supabase migration this week.
- **Use design tokens only** (CSS variables in `client/src/styles/tokens.css`, exposed to Tailwind via `@theme`, see PLAN §3). No hard-coded hex colors or arbitrary values like `bg-[#123456]` in components; use token-based utilities (`bg-surface`, `text-brand`…).
- Dark theme is the default; light theme via toggle. Both must look intentional — check both before marking a UI task done.
- Mobile-first: everything must work at **375 px width** first, then scale up (tablet 768, desktop ≥1024).
- Money is always formatted with `formatMoney(amount, currency)` (Intl.NumberFormat, `en` locale, user's currency). Use tabular numerals for amounts.
- Copy voice: confident, warm, a little witty, never preachy. Short sentences. Talk to a smart 18–25 year old: a university student or first-jobber. The app is for adults (18+); its content must still be appropriate for ages 13+ (hackathon rule).

## 5. Verification checklist (run before marking any task ✅)

1. `npm run build` passes at the repo root (client type-check + Vite build + server tsc).
2. Run the app locally (`npm run dev`) and exercise the feature end-to-end. Use **Playwright** (install as dev dependency if missing) to script a smoke test of the happy path and take a screenshot at 375 px and 1280 px, in dark and light theme, for UI tasks. Save screenshots to `docs/screenshots/` (git-ignored except the ones chosen for submission).
3. No console errors in the browser, no unhandled promise rejections on the server.
4. Push → production deploy `READY` → hit the production URL with `curl` (API health) and, for UI tasks, a Playwright check against production.
5. Update `docs/PLAN.md` Status Log + tick the task checkbox, update `CHANGELOG.md`.

## 6. Security, privacy and AI rules

- Secrets only in `.env` (local) and Vercel env vars. Add new variable names to `.env.example` with placeholder values. Use `vercel env add` to set them on Vercel (production + preview + development).
- All AI calls go through **`server/src/ai/`** using the **Vercel AI SDK** (`generateObject` with zod schemas for structured output, `streamText` + `tool()` for chat), with the Google provider (`@ai-sdk/google`) — plus one cache and one rate-limit handler. Never call the model from the browser. Never expose `GEMINI_API_KEY` (map it to the provider's `apiKey` option) to the client.
- Send the model the **minimum data needed** (aggregates over raw rows where possible; never usernames or passwords).
- Every AI feature must **degrade gracefully**: on 429/timeout show a friendly message and a non-AI fallback; never a blank screen or a stack trace.
- AI output that the app relies on must be **structured JSON validated with zod**. Retry once on invalid JSON, then fall back.
- In-app financial content is **educational, not advice**: no specific stocks/crypto/products recommendations. A short footnote is enough; don't spam disclaimers.
- No real people's data anywhere (seed, demo, screenshots). The demo persona is fictional.

## 7. CHANGELOG.md format (this becomes our patch notes — 10% of the score)

Keep-a-Changelog style, written **for users, not developers**: what they can now do and why it matters. Group under `Added`, `Changed`, `Fixed`, `Removed`. One line per change, start with a bold feature name. Example:

```
### Added
- **Snap & Track** — photograph a receipt or a banking screenshot and Vireo turns it into transactions in seconds.
```

## 8. When a session starts

1. `git pull`, check `git config user.email`, `git status` (must be clean or explain why).
2. Read `docs/PLAN.md` → Status Log → find where we are.
3. Say in one short paragraph what you are about to do in this run, then do it.
4. At the end of the run, report: ✅ done, ⚠️ cut/MVP'd, 🟡 manual steps for the owner (numbered), and the exact prompt he should paste next.
