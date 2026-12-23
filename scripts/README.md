# Scripts

Run them from the repo root. Browser scripts use Playwright; screenshots land in `docs/screenshots/` (git-ignored).
`BASE_URL` picks the target and defaults to `http://localhost:5173`. Production is `https://billtrack-ten.vercel.app`.
In Git Bash on Windows, put `MSYS_NO_PATHCONV=1` in front when passing `PATHS=/…`.

## Checks

Each has a shortcut: `npm run smoke:final`, `smoke:api`, `smoke:pages`, `smoke:shell`, `smoke:smart`, `smoke:future`, `smoke:planning`, `smoke:chat`, `smoke:onboarding`, `smoke:history`, `smoke:agegate`, `smoke:ai-errors`, and `npm run demo:warm`.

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
