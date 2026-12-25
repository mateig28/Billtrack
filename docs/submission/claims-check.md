# How each patch note was checked

Every line of the [patch notes](patch-notes.md), and what proves it. Checked on 25 December 2026 against https://usevireo.vercel.app with demo copies and fresh accounts, unless the table says otherwise. The scripts are in [`scripts/`](../../scripts/README.md); the accounts they sign up are deleted afterwards.

**Live** = a script did it on the live site. **Old code** = read in the [baseline commit](https://github.com/mateig28/Billtrack/tree/checkpoint-baseline). **Local** = tested on our computer, because it can't be triggered safely on the live site.

## Added

| Line | How | Proof |
|---|---|---|
| Snap & Track: receipt, split by item | Live | `smoke-final` (real AI call), `smoke-smart` |
| Snap & Track: banking screenshot | Live | `smoke-claims` with `LIVE=1` (real AI call) |
| Speak it: several items, income, split, IOU | Live | `smoke-voice` with `LIVE=1` (real AI calls, typed sentences) |
| Speak it: 30 seconds | Live | `smoke-claims` |
| Statement import: Revolut, duplicates, 24-hour undo | Live | `smoke-smart`, `smoke-claims` |
| Categories that learn | Live | `smoke-claims` |
| Repeating payments: weekly, monthly, yearly | Live | `smoke-claims`, `smoke-api` |
| Split a bill 5 ways, or split a logged payment | Live | `smoke-friends`, `smoke-claims` |
| Groups: fewest payments, monthly bills | Live | `smoke-friends` |
| IOUs: due dates, instalments, part payments | Live | `smoke-friends` |
| IOUs: forgiveness | Local | Database tests. Live: only that the person who owes can't forgive their own debt |
| Settle up with confirmation | Live | `smoke-friends` |
| Nudges: three tones, once a day per debt | Live | `smoke-claims`, `smoke-friends` |
| Adding people by handle, code, link, QR; what friends see | Live | `smoke-friends`, `smoke-claims` |
| Guests and Vee | Live | `smoke-friends` |
| Forecast, safe to spend, Can I afford it? | Live | `smoke-planning`, `smoke-claims` |
| Money calendar | Live | `smoke-calendar` |
| Forgotten subscriptions, yearly cost, price rises | Live | `smoke-planning`, `smoke-claims` |
| Notifications: inbox, kinds, quiet hours | Live | `smoke-notifications` |
| Notifications: push arriving on a real phone | **Not checked** | Listed under Known limitations |
| Search, Reports ranges, a year ago | Live | `smoke-history` |
| Monthly PDF report, five pages | Live | `smoke-report` |
| Roast my month, two tones, save the card | Live | `smoke-planning`, `smoke-claims` |
| Future You and What-if | Live | `smoke-final`, `smoke-claims` |
| Ask Future You: suggested questions | Live | `smoke-chat` |
| Ask Future You: a question you type | Live | One real question in a demo; the answer matched the transactions to the cent |
| Impulse Guard: 1, 2, 3 or 7 days, hours of work | Live | `smoke-claims`, `smoke-planning` |
| Auto-save: 5 kinds, cap, undo | Live | `smoke-autosave`, `smoke-claims` |
| Challenges: 8 plus your own, friends, streaks, 10 badges | Live | `smoke-challenges`, `smoke-claims` |
| Demo: private, 18 months, 24 hours | Live | `smoke-history`, `smoke-claims` |
| Your own account, 18 or older | Live | `smoke-final`, `smoke-api` |
| Setup: 11 steps that create things | Live | `smoke-onboarding`, `smoke-claims` |
| Undo for payments, budgets, deposits, wishes | Live | `smoke-api` |
| Install it | Live | `smoke-claims` (manifest and service worker) |
| Delete my account | Live | Every script that signs up |

## Changed

| Line | How | Proof |
|---|---|---|
| Name, look, language | Live and old code | `smoke-claims`; the old app's `index.html` and styles |
| Any currency; it was RON only | Live and old code | `smoke-claims` |
| Home order | Live | `smoke-claims` |
| Everyday jobs within two taps | Live | `smoke-taps`, 15 jobs |
| Your own budgets; only an admin could before | Live and old code | `smoke-claims`; `server/src/routes/budgets.ts` |
| Goals: target date, order | Live | `smoke-claims` |
| Shop names; only a note before | Live and old code | `smoke-claims`; no such field in the old database |
| Categories for student life | Live | `smoke-claims` |
| Accessibility: 0 in 120 scans | Live | `smoke-a11y` |
| Accessibility: 67 on 5 old screens | Old app, live | The same axe rules on login, dashboard, transactions, savings and settings; phone, dark theme, English copy |

## Fixed

| Line | How | Proof |
|---|---|---|
| Bought goal: money taken once, filed under Other | Live and old code | `smoke-claims`, `smoke-api`; `server/src/routes/goals.ts` |
| A dropped connection keeps you signed in | Live and old code | `smoke-shell`; `AuthContext.tsx` |
| “Not found” page | Live and old code | `smoke-claims`; `App.tsx` |
| The 31st stays the 31st | Live | `smoke-claims` |
| A corrected IOU updates both people | Live | `smoke-claims` |
| Two settle-ups at once count once | Live | `smoke-claims` |
| Many people opening the demo at once | Live | Load test in [AUDIT-2.2.1](../AUDIT-2.2.1.md) |

## Removed and known limitations

| Line | How | Proof |
|---|---|---|
| The guest role, Romanian version | Live and old code | `smoke-claims`; `server/src/routes/budgets.ts` |
| By-item splits typed by hand; spoken splits equal only | Code | `SplitSheet.tsx`, `voice/save.ts` |
| PayPal fills in the amount, Revolut doesn't | Live | `smoke-claims` |
| No splits across currencies | Live | `smoke-claims` |
| What happens when the AI is busy | Local | `smoke-ai-errors`, with the AI over its limit and with the AI returning nonsense |
| Prepared answers in the demo | Live | `smoke-chat` |

## Under the hood

| Line | How | Proof |
|---|---|---|
| 207 automated tests | Local | All pass: 197 with `npm test`, 10 more with `npm --prefix server run test:db` |
| AI calls run on our server, with checks, a cache and backup models | Code | `server/src/ai/` |
| Home, Reports, the forecast and the PDF agree | Local | Unit tests on the shared money code |

## What changed because of this check

- “Shop names now save” and “goal deadlines now save” are gone from the fixes. The old app never offered either, so they are listed as new.
- The old app wasn't built for desktop: it was a phone-width page with zoom blocked. The Before → After table says that.
- Push delivery to a real phone was never tested, so it's now a known limitation.
