# Vireo — Phase 2 Plan: "Money with friends" + 6 power features

> Second development wave before submission. Same rules as Phase 1: `/CLAUDE.md` is binding (never rewrite git history, never force-push, never touch `baseline-demo` / `baseline-demo-en`, the tags `checkpoint-baseline` / `v2.0.0` / `v2.1.0`, or the Postgres `baseline` schema). `docs/PLAN.md` stays the Phase 1 record; this file is the source of truth for Phase 2 and has its own Status Log at the bottom.
>
> **The owner does not code.** Work autonomously end to end. Only stop for things that physically need a human (a login, a key, a decision that changes product direction). Batch any such asks at the end.

---

## 0. How this runs

### 0.1 Order of work (one long autonomous run)
1. **P2.0** Foundations (navigation, notification inbox skeleton, schema, demo-friend infrastructure)
2. **P2.1** Friends, groups, split bills & debts — the headline feature
3. **P2.2** Voice logging
4. **P2.3** Challenges, streaks & badges (incl. friend challenges)
5. **P2.4** Auto-save rules
6. **P2.5** Notifications: in-app inbox + Web Push
7. **P2.6** Money calendar
8. **P2.7** Monthly PDF report
9. **P2.8** Cross-feature integration (Home, Future You chat tools, Insights, Forecast, Calendar)
10. **P2.9** Demo story extension (Alex's friends, flat group, challenges, rules, notifications)
11. **P2.10** Docs, CHANGELOG, patch notes, submission kit, screenshots, verification → tag `v2.2.0`

Commit and push after each task once `npm run build` + tests pass and the production deploy is READY. Use parallel sub-agents for independent UI work; you are the single integrator.

### 0.2 Deadlines (Romania time, UTC+2)
- Target: everything done **Fri 25 Dec**.
- Hard feature freeze: **Sat 26 Dec, 22:00**. After that only fixes (a separate debug conversation runs after this one).
- Submission deadline: **Sun 27 Dec, 14:00** (Devpost closes automatically).

### 0.3 Cut rules (only if genuinely blocked or out of time)
Never cut: Friends + split + debts (P2.1), Voice logging, the in-app notification inbox, demo data for every new feature.
Cut order if needed: PDF report polish → Calendar forecast overlay → Web Push delivery (keep the in-app inbox) → friend challenges (keep solo challenges) → auto-save "month-end sweep" rule.
Ship polished MVPs; hide anything half-built from the UI.

### 0.4 Global principles for every new feature
- English only, design tokens only, dark + light, mobile-first (375 → 768 → 1280), Vireo copy voice (warm, sharp, never preachy).
- Every new API route: authenticated, scoped by user, zod-validated, rate-limited where it can be abused, IDOR-checked (a user can only see shared items they participate in).
- **Privacy between friends:** friends NEVER see each other's balances, transactions, goals or spending. They only see what is explicitly shared between them (shared expenses, debts, challenge progress they opted into).
- **Vireo never moves money.** Splits, debts and settlements are records. Paying happens outside Vireo; we only offer optional payment links (see P2.1).
- Every feature must work for: (a) the demo (Alex), (b) a brand-new real account, (c) an account with zero data (empty states with a clear first action).
- AI features degrade gracefully (AI_LIVE switch, 429/503, timeouts) with a manual fallback.
- Each feature ships with: unit tests for its logic, a smoke script (local + production), CHANGELOG lines, and a screenshot in both themes.

---

## 1. Navigation & information architecture (decided)

Bottom tab bar (mobile) / sidebar (desktop):
**Home · Activity · ( + ) · Friends · Future**

- **Friends** (new tab): Friends list & balances · Groups · Debts (IOUs) · Activity feed. Badge with pending requests / items needing action.
- **Activity**: tabs **Transactions · Calendar · Recurring · Subscriptions** (Calendar is new).
- **Future**: tabs **Future You · What-if · Forecast · Wishlist** — Wishlist (Impulse Guard) moves here from the tab bar; keep `/wishlist` working as a redirect to `/future?tab=wishlist`. Home keeps the "ready to decide" Wishlist card.
- **Goals** page (in the profile sheet / sidebar): tabs **Goals · Challenges · Auto-save**.
- **Reports**: adds **Download monthly report (PDF)**.
- **Top bar**: bell icon → Notification inbox (unread badge).
- **Add sheet (+)**: Add manually · **Speak it** (voice) · Snap a receipt · Import a statement · **Split a bill**. Order still follows the user's onboarding preference; new entries slot in sensibly.
- Settings: new sections **Profile & handle**, **Notifications**, **Payment links**.

---

## 2. P2.0 — Foundations

- Schema additions for all features below in one coherent, additive change (no drops). Apply to `dev` and production via the existing approach.
- Notification service skeleton: `server/src/notifications/` with `notify(userId, type, payload)` that writes an in-app `Notification` row and (later) fans out to Web Push. All features call this one function.
- **Demo friends infrastructure:** fictional companion accounts created per demo session (see P2.9), flagged `isDemo` + `isBot`, no password, cannot log in, deleted with the demo session. A small "bot brain" that reacts to the demo user's actions with short, believable delays (see P2.1.9).
- **Sandbox friend for real accounts:** a single global bot account **@vireo.buddy** ("Vee — Vireo's test friend") that any real user can add to try friends/splits/debts/challenges without a second account. It auto-accepts requests, accepts splits, pays back debts a few seconds after a nudge (marked clearly as a test friend in the UI). Its data is per-relationship and invisible to others.
- Cron: extend `vercel.json` crons (Vercel Pro) with an hourly `GET /api/cron/hourly` (protected by `CRON_SECRET`) that runs: due reminders, debt due/overdue notifications, auto-save rules, challenge evaluation, weekly recap (Sundays), monthly report ready (1st of month). Every job idempotent. Keep the existing daily recurring cron.

---

## 3. P2.1 — Friends, groups, split bills & debts (headline feature)

### 3.1 Identity: handle, friend code, invite link, QR
- Every user gets a public **handle** (`@alex.rivera`, 3–24 chars, `[a-z0-9._]`, unique, case-insensitive, reserved words blocked: admin, vireo, support, root, etc.). The login username stays private and separate — never shown or searchable.
- Every user also gets an 8-character **friend code** (e.g. `VR-7K2M-Q9`), regeneratable in Settings (old code stops working).
- **Invite link** `https://<app>/add/<friendCode>` and a **QR code** of it (shown on "My code" screen; scanning opens the link). Visiting the link logged-out → landing with "Alex invited you to Vireo" → sign up → request auto-sent after onboarding.
- Onboarding (personalization flow): add a "Pick your handle" step right after name (suggested from name, availability checked live). Existing accounts: one-time prompt to pick a handle (like the age check, but skippable until they open Friends).
- **No enumeration:** adding a friend requires the exact handle, the code, the link or the QR. No partial search, no "people you may know", no listing users. Rate-limit lookups (e.g. 20/hour) and requests (e.g. 30/day).

### 3.2 Friendships
- Send request → pending → accept / decline. Cancel a sent request. Remove friend. **Block** (hides you from them, rejects future requests silently). Report is out of scope.
- Friend profile screen: avatar (initials + color from tokens), name, handle, **net balance between you** ("Mara owes you €24.50" / "You owe Leo €12"), shared groups, open debts, shared challenges, recent shared activity, actions: Split a bill · Add IOU · Settle up · Nudge · Start a challenge together.
- Avatars: initials-based, no photo upload (privacy + scope).

### 3.3 Groups
- Create a group (name, emoji, type: Flat / Trip / Friends / Other, members from your friends; non-Vireo people can be added as **name-only guests** — see 3.6).
- Group screen: members with each one's balance inside the group, expense list, "Simplify debts" view (minimum number of payments to settle everyone — greedy creditor/debtor matching), Settle up, group stats (total spent, by category, by month).
- **Recurring group bills:** e.g. rent €1,050/month split equally among 3 → each month creates the shared expense automatically (reuse the recurring engine; payer = the one who pays the landlord). Utilities with variable amount: recurring reminder "Add this month's electricity bill" for the payer.
- Leave group (only when your balance in it is zero, otherwise prompt to settle first). Group admin = creator; can rename, add/remove members (removal also requires zero balance or explicit confirmation that their share is written off).

### 3.4 Split a bill (shared expense)
Flow (from + sheet, a friend's profile, a group, or from an existing transaction via "Split this"):
1. Amount, description, date, category, who paid (you or a friend/guest), currency = payer's currency (cross-currency splits out of scope; show a clear message if friends use different currencies and convert using the payer's currency label only).
2. With whom: friends, a group, guests.
3. **Split method:** Equally · Exact amounts · Percentages · Shares (e.g. 2:1:1) · **By items** (optional: if the expense came from Snap & Track, assign receipt items to people; tax/tip/discount distributed proportionally).
4. Live preview of each person's share, rounding remainder cents assigned deterministically (payer absorbs or first person — documented).
5. Note + optional receipt photo reference (reuse Snap; image still not stored — store the extracted items only).
On save:
- The payer's own transaction records the **full amount paid** (if the payer is the current user) but Vireo's spending analytics count only **the user's share** as the expense; the friends' shares become **receivables** (money owed to you), not spending. If someone else paid, the user gets a **payable** for their share and their share counts as their expense **when settled** (configurable rule: count at split time vs settle time — default: at split time as expense + debt; document clearly in code and keep analytics consistent everywhere: Home, Budgets, Reports, Forecast, Insights, Future You).
- Each participant who is a real user receives a notification + the item appears in their Friends feed with **Accept / Dispute** (dispute → comment + the creator can edit). Unanswered items are auto-accepted after 7 days.
- Edit/delete a shared expense: only the creator; participants get notified; balances recompute.

### 3.5 Debts / IOUs (with deadlines)
- Create an IOU: "I owe X" or "X owes me", amount, reason, **due date** (optional), **reminder schedule** (none / 1 day before / on the day / weekly after overdue), optional **installments** (split into N payments with dates — for "pay you back in 3 parts").
- Statuses: Open · Partially paid · Paid · Overdue · Disputed · Forgiven (creditor can forgive the rest).
- **Partial payments**: record any amount; remaining updates; history timeline.
- **Settle up**: from a friend profile or group: shows the net amount, pick method (Cash / Bank transfer / Revolut / PayPal / Other) → records a settlement; the other side confirms ("Mara says she paid you €24.50 — confirm?"). Unconfirmed for 7 days → auto-confirmed. Settlements create the matching transactions for real users (money in/out, category "Settlements", excluded from spending analytics).
- **Payment links (optional, Settings → Payment links):** user can add their Revolut.me username, PayPal.me username and/or IBAN (IBAN shown only to accepted friends, copy button). When you owe someone, "Pay Mara" buttons open their link with the amount prefilled where the provider supports it. Vireo never processes payments.
- **Nudge**: polite reminder to a friend who owes you (max 1 per debt per 24h), with a few tone presets (friendly / funny / firm) — the AI can write a custom one in the chosen tone (fallback to presets).
- Overdue debts: badge on Friends tab, Home card, Calendar marker, push/in-app notification to both sides (debtor: "Due today: €40 to Leo"; creditor: "Leo's €40 is 3 days overdue — nudge?").
- Debts with **guests** (non-Vireo people): tracked only on your side; "Send reminder" copies a pre-written message to clipboard / native share sheet; invite link included ("Track it together on Vireo").

### 3.6 Guests (people not on Vireo)
- Name-only contacts private to the user who created them. Usable in splits, groups and IOUs. "Invite to Vireo" converts a guest into a real friend when they join via the invite link (their history with you is linked to the new account after they accept).

### 3.7 Friends feed & activity
- Chronological feed of shared events: splits, settlements, payments, debts created/paid/overdue, challenge events, nudges. Filters: All / Needs action / Groups. "Needs action" = pending requests, items to accept, debts due, settlements to confirm.

### 3.8 Analytics consistency (critical)
Write a single source of truth module `server/src/engine/shared.ts` that defines how shared expenses, receivables, payables and settlements affect: balance, spending by category, budgets, reports, forecast (expected incoming/outgoing on due dates), insights, Future You. Unit-test it thoroughly (equal/exact/percent/shares/items, rounding, edits, deletes, partial payments, forgiveness, multi-currency refusal).

### 3.9 Demo behavior (bots)
In a demo session Alex's friends are bots (see P2.9). Their brain:
- Accept friend requests/splits after 2–6 s; occasionally (deterministic, e.g. 1 in 5) dispute with a funny comment that is resolved when Alex edits.
- When nudged: reply within ~5–10 s with a short message and record a payment (partial or full depending on the bot's "personality"), which the demo user then confirms.
- Notifications for these appear in the inbox in real time (polling or SSE — keep it simple: poll every 10 s while the app is open).

### 3.10 Done when
Two real accounts can: find each other by handle/code/link/QR, become friends, create a group, split a bill all 5 ways, see correct balances on both sides, create an IOU with due date and installments, record a partial payment, settle up with confirmation, nudge, get notifications — and none of them can see the other's private data. Analytics stay correct. Smoke scripts cover two-user flows (create two temporary users on `dev`, delete afterwards). The demo shows a rich, believable friends world.

---

## 4. P2.2 — Voice logging ("Speak it")

- Entry points: + sheet "Speak it", a mic button in the Add transaction sheet, and long-press on the + button (mobile).
- Recording UI: big mic button, live waveform, timer (max 30 s), cancel/stop; transcript appears after processing.
- Capture with **MediaRecorder** (webm/opus or mp4/aac on iOS); send to the server; transcribe + extract with the AI (Gemini accepts audio) into a structured result supporting **multiple items per utterance** and natural language in any language (English, Romanian, etc.), e.g.:
  - "12 euro pizza with Mara and Leo, I paid" → one shared expense, equal split with the two friends (resolve names against the user's friends/guests; ask to pick if ambiguous).
  - "Coffee 3.50 and bus ticket 2" → two expenses.
  - "Got 450 from my shift" → income.
  - "Leo owes me 20 for the concert, by Friday" → IOU with due date.
- Review card before saving (editable fields, category suggestion via merchant rules/AI, date parsing relative to today, currency = user's), "Save all".
- Fallback: if AI is off/busy → show the transcript from the browser's **Web Speech API** when available and prefill the manual form; if neither → "Type it instead" text box that goes through the same parser.
- Privacy: audio is processed in memory and never stored. Mic permission explained before the first prompt.
- Demo: a "Try a sample" button shows a pre-parsed sample utterance and result (keyed like the other demo-ready answers, no audio needed) so judges without a mic can see the flow; judges with a mic use live AI.
- Done when: the four example utterances above produce correct results on production. For smoke tests, generate test audio locally with any available offline TTS tool (e.g. espeak-ng) — test-only files, never shipped — plus test the text path.

---

## 5. P2.3 — Challenges, streaks & badges

- **Catalog** (data in code, each with rules evaluated from transactions):
  - No-spend weekend (0 discretionary spending Sat–Sun)
  - Delivery detox (no food delivery for 7 / 14 days)
  - Cook-at-home week (eating out + delivery under a cap)
  - Coffee cap (≤ N café purchases in 7 days)
  - Save €X in 30 days (deposits to any goal)
  - Subscription spring-clean (review all subscriptions, cancel ≥ 1)
  - Log everything for 7 days (≥ 1 entry per day)
  - Impulse Guard hero (let go of 2 wishlist items in 30 days)
  - Custom challenge (pick category + cap + duration)
- Start a challenge solo or **with friends** (invite friends; each sees only participants' **progress %** and status — never amounts or transactions; opt-in). Friend challenge leaderboard + reactions (👏🔥💪).
- Progress ring, days left, today's status, rules explained, "what counts" list. Smart suggestions: recommend challenges from the user's data and onboarding struggles ("You spent €68 on delivery last month — try Delivery detox?").
- **Streaks:** daily logging streak and per-challenge streaks; gentle streak-freeze (1 per week) so one miss doesn't kill motivation.
- **Badges:** first split, settled up, 7-day logging streak, first completed challenge, 3 challenges, saved €100 via auto-save, Impulse Guard hero, etc. Badge shelf on Profile; unlock animation + notification.
- Evaluation: on read + hourly cron; idempotent; challenge ends with a result screen and a share card (html-to-image, no amounts unless the user toggles them on).
- Done when: start/finish/fail flows work, friend challenge shows both participants' progress without leaking amounts, badges unlock exactly once.

---

## 6. P2.4 — Auto-save rules

Rules move money **virtually** into goals by creating savings deposits (existing savings model) — Vireo does not move real money; copy makes this clear ("Set aside" + "Move it in your bank app too" hint with a one-tap reminder).
- Rule types:
  1. **Payday %** — when income arrives (recurring income or detected income ≥ threshold), set aside X% to a goal.
  2. **Fixed on payday** — €X on each payday.
  3. **Round-ups** — every expense rounds up to the next €1 / €2 / €5; the difference accumulates and is set aside daily or weekly.
  4. **Guilty-pleasure tax** — every transaction in chosen categories (e.g. Food Delivery) adds €X or Y% to a goal.
  5. **Month-end sweep** — on the last day, move leftover above a buffer to a goal (respect forecast; never sweep below the safety buffer).
- Each rule: target goal, cap per month, active/paused, preview ("Last month this would have saved €46.20"), run log with undo per run.
- Idempotent engine (rule + period key), runs on read + hourly cron. Never creates deposits that push "available" balance below the safety buffer — skip with a log entry.
- Integrations: Home "Auto-saved this month: €X", goal ETA uses rules, Forecast includes scheduled set-asides, Future You chat knows the rules.
- Done when: each rule type produces correct deposits on sample data, undo works, no duplicates on refresh/cron overlap.

---

## 7. P2.5 — Notifications (in-app inbox + Web Push)

- **In-app inbox** (bell in top bar, unread badge, grouped Today / This week / Earlier, mark read / mark all read, deep links). This is what judges will see — it must be rich in the demo.
- **Web Push** via VAPID (`web-push` library): generate VAPID keys and set `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` on Vercel (CLI) + `.env`. Service worker `push` + `notificationclick` handlers (open the deep link). Subscribe/unsubscribe in Settings → Notifications with a clear pre-permission explainer; never ask on first load. iOS: explain that push needs the app installed to the Home Screen (iOS 16.4+), with install instructions.
- **Preferences:** per type toggles (Friends & splits, Debts & reminders, Payday & bills, Budgets, Wishlist, Challenges, Weekly recap, Monthly report) + **quiet hours** (default 22:00–08:00, user timezone) — pushes during quiet hours are held until the end (in-app still immediate).
- **Triggers:** friend request/accepted; split added/disputed/edited; settlement to confirm/confirmed; debt due tomorrow / today / overdue; nudge received; payday arrived (+ auto-save result); bill due tomorrow; budget 80% / 100%; wishlist item ready; challenge started/milestone/won/lost; badge unlocked; weekly recap (Sunday 18:00 local); monthly report ready (1st of month).
- Dedupe keys so the same event never notifies twice; cap pushes per user per day (e.g. 6, except debts/friends).
- "Send me a test notification" button in Settings.
- Done when: a real subscription on a phone/desktop receives a test push and a real trigger; the demo inbox shows ~15 believable notifications across types with working deep links.

---

## 8. P2.6 — Money calendar (Activity → Calendar)

- Month grid (desktop/tablet) and a compact month + agenda list (mobile). Swipe/arrow between months.
- Each day: net amount (subtle), dots for income / expense / bill / debt due / payday / challenge day; heat shading by spending intensity (token-based scale).
- Future days: recurring bills & income, planned transactions, debt due dates, auto-save runs, challenge end dates, and the **forecast balance** for that day (from the Forecast engine) with a low-balance warning tint.
- Tap a day → sheet with that day's items (actions: add transaction for that day, open item, settle debt).
- Filters: show/hide categories of markers. "Today" button.
- Home: small "Next 7 days" strip linking to the calendar.
- Done when: past and future months render fast (aggregated API), markers match the underlying data, works at 375px.

---

## 9. P2.7 — Monthly PDF report ("Your month with Vireo")

- Generate server-side with `@react-pdf/renderer` (works on the Vercel Node function; keep it out of the cold-start path via lazy import). Branded (logo, Fraunces + Inter embedded, light theme for print, tokens mirrored), A4, 4–6 pages:
  1. Cover: month, name, headline number (net saved), one-line summary.
  2. Money in / out, top categories (bar chart drawn as SVG), vs last month and same month last year.
  3. Budgets result, biggest purchases, subscriptions total, Impulse Guard saved.
  4. Goals progress + auto-save rules results, challenges & badges of the month.
  5. Friends: settled this month, open debts (who/when) — only the user's own view.
  6. "A note from Future You" — short AI-written reflection + one concrete suggestion (fallback: templated text). Footer: "Educational overview, not financial advice."
- Entry points: Reports → "Download PDF" (month picker), notification on the 1st ("Your December report is ready"), share via native share sheet on mobile.
- Generation < 5 s; cache per user+month (invalidate when that month's data changes).
- Demo: last month's report available instantly (pre-warmed).
- Done when: PDF opens correctly on desktop and phone, fonts embedded, charts crisp, numbers match Reports exactly.

---

## 10. P2.8 — Cross-feature integration

- **Home**: new cards (ordered by the personalization layout): Friends balance ("You're owed €46 · You owe €12"), Due soon (debts/bills next 7 days), Active challenge, Auto-saved this month, Next 7 days strip (calendar). Keep Home fast (Lighthouse mobile ≥ 95 after changes).
- **Future You chat**: new tools `get_friend_balances`, `get_debts(status)`, `get_challenges`, `get_savings_rules`, `get_calendar(range)`; can create drafts (never auto-save) like "Want me to set up a 10% payday rule to Laptop?" → shows a confirm card.
- **Insights**: friend money insights ("Leo's €40 is 5 days overdue"), challenge suggestions, auto-save wins.
- **Forecast**: expected incoming/outgoing from debts by due date (receivables weighted as "likely", shown separately), scheduled set-asides.
- **Personalization**: onboarding step for handle; struggles map to suggested challenges and rules ("Running out before payday" → payday rule + forecast; "Food delivery" → Delivery detox + guilty-pleasure tax).
- **Search** (Activity): include shared expenses and debts.

---

## 11. P2.9 — Demo story extension (Alex's friends world)

All fictional, dates relative to today, consistent with the 18-month story:
- **Mara Ionescu** (@mara.io) — flatmate since year 1, organised, pays the landlord; personality: pays back fast.
- **Leo Brandt** (@leo.b) — flatmate, Erasmus student from year 2, chaotic; personality: pays late, partial payments, funny excuses.
- **Ioana Pop** (@ioana.p) — course mate; studies together, coffee runs.
- **Sam Ortiz** (@sam.o) — friend from the summer trip; trip group.
- Guests: "Dad" (name-only; family support context — keep tasteful), "Landlord" not needed.
- **Groups:** "Flat 4B" (Alex, Mara, Leo) since September year 1 — monthly rent split (Mara pays landlord, recurring), utilities monthly (variable), shared groceries weekly-ish; "Summer trip" (Alex, Sam, Ioana) — closed and settled, with a simplify-debts history.
- **Debts:** Leo owes Alex €40 for concert tickets — **3 days overdue**, one partial payment of €15 already; Alex owes Ioana €18 for printing + coffee — due **next Friday** with reminder; an installment IOU: Alex lent Sam €150 in 3 parts (2 paid, 1 upcoming).
- **Challenges:** completed "Delivery detox (14 days)" in year 2 (ties to the food delivery drop); active "No-spend weekend" **with Mara** this weekend; a lost "Coffee cap" (honest); 6 badges earned; logging streak 23 days.
- **Auto-save rules:** 10% of café shifts → Laptop; round-ups to €1 → Erasmus; €1 delivery tax → Laptop. History over the last 4 months with totals.
- **Notifications inbox:** ~15 recent items across all types, some unread (Leo overdue, split added by Mara, challenge milestone, auto-save result, weekly recap, monthly report ready, wishlist ready).
- **Monthly report:** last full month pre-generated.
- Bots react live (P2.1.9). Keep "Try the demo" < 3 s to Home (bulk inserts; measure on production).
- Re-review every pre-written demo answer and add 2 new suggested Future You questions that use friends/debts ("Who owes me money?", "Can I afford the Erasmus trip if Leo pays me back?").

---

## 12. P2.10 — Docs, verification, release

- CHANGELOG (user-facing, new section `[2.2.0]`), patch notes (delightful, scannable — judged criterion), README (feature list, screenshots incl. friends/voice/calendar/PDF, architecture diagram updated), `docs/submission/*` (Devpost description "What we shipped" + video script updated with a short friends/voice/challenge sequence; keep 2:30–3:00 total), AI disclosure (voice + nudge texts + PDF note), landing page feature blocks (add "Money with friends").
- Tests: unit tests for split math, debt states, rules engine, challenge evaluation, notification dedupe, calendar aggregation; smoke scripts for every feature (local + production), including **two-user** flows on `dev`.
- Lighthouse mobile ≥ 95 Home and Landing; no console errors; both themes; 375/768/1280.
- Tag **`v2.2.0`** (new lightweight tag; earlier tags untouched). Update Status Log below.
- Final report to the owner: done / cut / decisions needed (numbered, with recommendation) / anything manual (exact click steps) / the next prompt.

---

## 13. Status Log (Claude Code updates this — newest at the top)

**Current:** released as `v2.2.3` (25 Dec), live at https://usevireo.vercel.app · **Next:** fixes only, then submission

### Checklist
- [x] P2.0 Foundations
- [x] P2.1 Friends, groups, split & debts
- [x] P2.2 Voice logging
- [x] P2.3 Challenges, streaks & badges
- [x] P2.4 Auto-save rules
- [x] P2.5 Notifications (inbox + push)
- [x] P2.6 Calendar
- [x] P2.7 Monthly PDF report
- [x] P2.8 Integration
- [x] P2.9 Demo story
- [x] P2.10 Docs, verification, v2.2.0

### Log
<!-- newest first: date · task · commits · decisions · cuts -->
- **25 Dec · Pre-submission check.** Live walk: landing, demo (21 screens, chat, five-page PDF), new account and setup, old address, old app with the `judge` login. No errors. README rebuilt around the four student problems.
  - Found and fixed: the landing picture and five gallery images still showed the greeting v2.2.3 replaced; landing feature names differed from the app; the AI disclosure left out the AI-written note in the PDF and listed names that Speak it and nudges don't send; the setup has 11 steps, not ten; the demo has seven ready questions, not five.
  - No new tag: wording and pictures only, `v2.2.3` stays the release.
- **25 Dec · Submission texts.** Patch notes rewritten in game-update style; every line checked, mostly on the live site (`docs/submission/claims-check.md`, new script `smoke:claims`). Before → After table, team and "What we learned" in the README and the Devpost description. All Devpost fields in `docs/submission/DEVPOST-FIELDS.md`.
  - Claims removed as untrue: old accounts were not view-only (they could not set budgets), the old app never had shop names or goal dates to "fix", and it was a phone-width page, not a desktop one.
  - Still to fill in by the owner: video link (README, DEVPOST-FIELDS), Lineage link, Adrian's Devpost username.
  - Not covered: push on a real phone, a real screen reader. A typed question to the live chat was last checked on 24 Dec.
- **25 Dec · Copy fix (v2.2.3).** One Home greeting read oddly when spending was above income. Text only.
- **25 Dec · New address (v2.2.2).** Production moved from `billtrack-ten.vercel.app` to **`usevireo.vercel.app`** (`vireo` and `vireo-app` were taken by others). The Vercel project keeps its name, because the baseline demo addresses depend on it.
  - The old address answers with a 308 to the new one, path and query kept (`vercel.json`). Left out of the redirect: the service worker files, so saved copies of the app can retire themselves (`client/public/old-address-sw.js`), and `/api/cron/`, because Vercel's cron doesn't follow redirects.
  - Sign-ins, installed apps and notification permissions belong to an address, so people who used the old one do those once more.
- **25 Dec · Pre-judging optimisation (v2.2.1).** Commits `eaa0632`…`HEAD`. Findings, tap counts, accessibility and speed: `docs/AUDIT-2.2.1.md`.
  - Structure: Activity (history, repeating, budgets, reports), Future (forecast, calendar, Future you, wishlist), Goals (goals, challenges, auto-save). Old links still work.
  - New checks: `smoke:a11y`, `smoke:taps`. Undo for payments, budgets, deposits and wishes (signed ten-minute token, nothing stored).
  - Reminders run hourly, repeating payments daily; both ran twice on production without doing anything twice.
  - Database: `server/src/lib/database-url.ts` adds `pgbouncer=true` behind the pooler and caps local connections. Don't remove it: without it the database runs out of memory.
  - **Lower the database limit after judging (30 Dec):** the maximum of the production `main` branch compute on Neon was raised from 0.25 to 1 CU on 25 Dec (minimum 0.25 and scale-to-zero unchanged). Set the maximum back to 0.25; steps in `docs/submission/submission-checklist.md`, section 5.
  - Local and smoke tests run on the Neon branch `dev` (child of `main`, own compute), never on the production branch.
  - No production schema change.
  - Left alone: `social/service.ts`, `RuleSheet.tsx` and `routes/social.ts` are long but well tested, so not split this close to the deadline.
  - Not covered: push on a real device, a real iPhone, a real screen reader.
- **25 Dec · P2.10 released, `v2.2.0`.** Production schema updated (additive only; `migrate diff` against production is empty), deploy READY, health 200.
  - On production: 11 smoke scripts pass (incl. two-account friends flow and four live voice sentences); demo start 0.7–1.0 s; monthly PDF 1.0–1.6 s first render; Lighthouse mobile performance 96 (landing), 97–100 (Home, warm cache), accessibility 100.
  - Not covered: push delivery to a real device, the screenshot capture script, a real iPhone.
- **25 Dec · Pre-release fixes.** Account deletion and demo cleanup now clear shared tables (`social/purge.ts`, `npm --prefix server run test:db`). The second cron runs daily so it deploys on any Vercel plan. `smoke-final`, `smoke-onboarding` and `smoke-shell` pass locally.
- **25 Dec · P2.0–P2.9 built and verified locally (`dev` schema); not deployed yet.** Commits `adf7dd0`…`HEAD`.
  - Checks: build, server load without `require(esm)`, 188 unit tests, lint, eight feature smoke scripts, `smoke-phase2-ui.mjs` (375/768/1280, both themes, no console errors).
  - Decisions: transfers (`transfer_in`/`transfer_out`) change balance, never income or spending; debt rows are the only source of balances; `pdfkit` pinned to 0.17 and `web-push` to 3 (newer releases are ESM-only and break the CommonJS server).
  - Cuts: "by item" splits are typed by hand (no Snap & Track import or receipt photo); Revolut links don't prefill the amount; voice splits are equal only; Future You can't create drafts with a confirm card; rate limits are per server instance.
  - Release order: apply the additive schema change to production **before** pushing, or the live API breaks.
