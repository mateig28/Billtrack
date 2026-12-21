# Pre-Checkpoint baseline

This is the state of the project **before** the Checkpoint × Lineage kickoff (Mon 21 Dec 2026, 14:00 Romania time). Everything after it was built during Checkpoint week.

| | |
|---|---|
| **Commit** | `452f367ea4cf763536ce58960b3f777d4ce5b961` |
| **Date** | 30 Apr 2026, 09:21 (UTC+3) |
| **Message** | `feat: Vercel + Supabase deployment config` |
| **Commit link** | https://github.com/mateig28/Billtrack/commit/452f367ea4cf763536ce58960b3f777d4ce5b961 |
| **Tag** | `checkpoint-baseline` → https://github.com/mateig28/Billtrack/tree/checkpoint-baseline |

## What the app was at that point

**Billtrack** was a personal/family budgeting web app, written entirely in Romanian. It had username/password login with accounts created only by an admin, manual entry of income, expenses and savings (with categories, subcategories, cash/card and planned future transactions), a dashboard with charts, monthly budgets that only the admin could edit, saving goals filled from a shared savings pool in priority order, savings deposits, reports and an admin panel. It used a purple/neon dark theme. Stack: React 19 + Vite + TypeScript client, Express + Prisma server, PostgreSQL (Neon), deployed on Vercel.

Screenshots of this version are in [`docs/before/`](before/), and the original app is still running unchanged on the `baseline-demo` branch deployment (separate database schema) so it can be compared side by side.

## English copy for judges

The original app is Romanian-only. So judges can read it, branch `baseline-demo-en` (commit `f16905d`) is the same app as `452f367` with only UI text, server messages and comments translated — same name (BillTracker), currency (RON), look and features. It runs at https://billtrack-git-baseline-demo-en-mateig28s-projects.vercel.app on the same `baseline` database schema. The untouched original stays on `baseline-demo`.

