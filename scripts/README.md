# Scripts

Run them from the repo root. Browser scripts use Playwright; screenshots land in `docs/screenshots/` (git-ignored).
`BASE_URL` picks the target and defaults to `http://localhost:5173`. Production is `https://usevireo.vercel.app`.
In Git Bash on Windows, put `MSYS_NO_PATHCONV=1` in front when passing `PATHS=/…`.

## Checks

Each has a shortcut: `npm run smoke:final`, `smoke:api`, `smoke:pages`, `smoke:shell`, `smoke:smart`, `smoke:future`, `smoke:planning`, `smoke:chat`, `smoke:onboarding`, `smoke:history`, `smoke:agegate`, `smoke:ai-errors`, `smoke:friends`, `smoke:voice`, `smoke:challenges`, `smoke:autosave`, `smoke:notifications`, `smoke:calendar`, `smoke:report`, `smoke:a11y`, `smoke:taps`, `smoke:claims`, and `npm run demo:warm`.

| Script | What it proves | Where |
|---|---|---|
| `smoke-final.mjs` | The judge's path: landing, demo, sign-up, import, Snap, Future You, wishlist, delete account | anywhere |
| `smoke-onboarding.mjs` | A new account answers the whole setup; payments, goals, budgets, Home order and the re-run are checked | anywhere |
| `smoke-history.mjs` | Full-history search and scroll, report ranges and comparisons, completed goals | anywhere |
| `smoke-api.mjs` | Nobody reaches another account's data, bad input is refused, the money adds up | anywhere |
| `smoke.mjs` | Every page opens without errors, in both themes. `DEMO=1`, `PATHS`, `WIDTHS` | anywhere |
| `smoke-shell.mjs` | Add sheet, menu, theme, and sessions that survive a bad connection | anywhere |
| `smoke-smart.mjs` | Repeating payments, statement import with undo, Snap | anywhere |
| `smoke-future.mjs` | Future You, What-if, chat. `ASK=1` sends real questions and uses AI quota | anywhere |
| `smoke-chat.mjs` | One chat from Home, wishlist, price check, insight and goal; the demo answers all without the AI | anywhere |
| `smoke-planning.mjs` | Forecast, Can I afford it, wishlist, subscriptions, roast | anywhere |
| `demo-warm.mjs` | The demo's ready answers need no AI call | anywhere |
| `smoke-friends.mjs` | Two accounts: add each other, split, IOU, settle, confirm, groups; privacy. Takes a few minutes | anywhere |
| `smoke-voice.mjs` | Spoken sentences become the right entries. `LIVE=1` runs all four | anywhere |
| `smoke-challenges.mjs` | Start, invite, accept and progress of challenges (needs `BASE_URL`) | anywhere |
| `smoke-autosave.mjs` | Rules preview, apply once, cap and undo | anywhere |
| `smoke-notifications.mjs` | Inbox, settings and push subscription rules | anywhere |
| `smoke-calendar.mjs` | Month and next-days data adds up | anywhere |
| `smoke-report.mjs` | The monthly PDF renders | anywhere |
| `smoke-phase2-ui.mjs` | The demo's new screens at 375, 768 and 1280 px: no console errors, no sideways scroll | anywhere |
| `smoke-a11y.mjs` | Every screen and sheet, both themes, phone and desktop: no serious accessibility issue (axe, WCAG 2.2 AA) | anywhere |
| `smoke-taps.mjs` | 15 everyday jobs start within two taps of Home, on a phone | anywhere |
| `smoke-claims.mjs` | The patch-note lines no other script proves. `LIVE=1` also reads a banking screenshot with AI | anywhere |
| `smoke-agegate.mjs` | The one-time 18+ check for older accounts | local, `dev` schema |
| `smoke-ai-errors.mjs` | Every AI feature copes with 429, 503 and invalid output | local |

Accounts these scripts sign up are deleted at the end; demo sessions expire after 24 hours.

## Assets

| Script | Writes |
|---|---|
| `generate-icons.mjs` | Favicons, app icons and the sharing image, from `brand/` |
| `capture-landing.mjs` | The phone picture on the landing page |
| `capture-submission.mjs` | The Devpost gallery |
| `capture-before.mjs` | Screenshots of the original app |
| `make-sample-receipt.mjs` | The demo's sample receipt |

`demo-login.mjs` is a helper the others import.
