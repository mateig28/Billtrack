# Submission checklist

**Deadline: Sunday 27 December, 14:00 Romania time. Aim to submit by 13:00.** Devpost closes by itself; there are no extensions.

Items marked **FILL IN** are the only things you need to add yourself.

## 1. Link to your last commit before kickoff

```
https://github.com/mateig28/Billtrack/commit/452f367ea4cf763536ce58960b3f777d4ce5b961
```

Tag with the same commit: `checkpoint-baseline` — https://github.com/mateig28/Billtrack/tree/checkpoint-baseline

**Final release:** `v2.2.3` — https://github.com/mateig28/Billtrack/tree/v2.2.3

Everything between the two: https://github.com/mateig28/Billtrack/compare/checkpoint-baseline...v2.2.3

(`v2.0.0`, `v2.1.0`, `v2.2.0`, `v2.2.1` and `v2.2.2` are earlier builds from the same week. Leave them as they are, and always link `v2.2.3`.)

## 2. Before you open Devpost

- [x] Final release tagged `v2.2.3` and checked on the live site (25 December).
- [x] Live AI is back on (24 December) and checked with new questions, photos and files. If it ever needs switching off: [AI-SWITCH.md](../AI-SWITCH.md).
- [ ] **Saturday 26 December, after 22:00 (feature freeze), once every commit is pushed:** run the final Lineage report. Sunday 11:00 is the latest safe moment, because its GitHub checks can take up to an hour. Open PowerShell and run these two lines:
  ```
  cd C:\Users\matei\Desktop\BILLTRACK
  npx uselineage --since 2026-12-21T19:00+07:00
  ```
  Say yes to reading Claude Code sessions, type `Vireo` if it asks for a title, look through the preview, then press `u` and Enter to upload. Keep the start time exactly as written: the same start updates the same link, so the final report replaces the 24 December test. Don't add `--new`, which makes a separate report.
- [ ] Open the report in an incognito window and check that it loads and says **This week on GitHub: Verified**. If it says GitHub was busy, wait 10 minutes and reload. "Partly verified" at the top is expected: the work from before the week reached GitHub in one push. Lineage report link: **FILL IN**
- [ ] Demo video (`vireo-demo.mp4`, in the `Vireo-video` folder on the Desktop) watched through once, then uploaded to YouTube as **Unlisted**. YouTube link: **FILL IN**
- [ ] The video link plays in an incognito window.

## 3. Devpost form

Field names on Devpost may differ slightly; match them by meaning.

**Project name**
```
Vireo
```

**Tagline / elevator pitch**
```
Built for students and first-jobbers: Vireo logs your spending for you, shows where it's heading, and introduces you to the person your habits are building.
```

**About the project**
Paste everything in [devpost-description.md](devpost-description.md) below its first heading.

**Built with**
```
typescript, react, vite, tailwindcss, shadcn-ui, recharts, express, node.js, prisma, postgresql, neon, vercel, vercel-ai-sdk, gemini, zod, pdfkit, web-push, playwright, vitest
```

**Try it out — live app**
```
https://usevireo.vercel.app
```

**Try it out — code repository**
```
https://github.com/mateig28/Billtrack
```

**Pre-kickoff commit** (if asked again)
```
https://github.com/mateig28/Billtrack/commit/452f367ea4cf763536ce58960b3f777d4ce5b961
```

**The "before" version** (if there is a field for it, otherwise it is already in the description)
```
https://billtrack-git-baseline-demo-en-mateig28s-projects.vercel.app
Login: judge / checkpoint2026
```

**Patch notes** (release v2.2.3)
Paste [patch-notes.md](patch-notes.md). If there is no separate field, add it under the description.

**AI disclosure** (if asked)
Paste [ai-disclosure.md](ai-disclosure.md).

**Video demo link:** **FILL IN**

**Lineage report link:** **FILL IN**

**Image gallery** — upload from `docs/submission/screenshots/` in this order:

1. `11-chat.png` — Ask Future You, right from Home
2. `05-future-you.png` — Meet the you your habits are building
3. `03-snap.png` — Snap a receipt, skip the typing
4. `04-import.png` — A month of bank statement, sorted
5. `12-setup.png` — A setup where every answer does something
6. `13-setup-ready.png` — Payments, goals and budgets, ready in two minutes
7. `14-reports.png` — A year and a half, side by side
8. `06-forecast.png` — 90 days ahead, and "Can I afford it?"
9. `07-wishlist.png` — Impulse Guard: sleep on it
10. `08-subscriptions.png` — Subscriptions you forgot about
11. `09-roast.png` — Roast my month
12. `02-home.png` — Home on desktop
13. `10-home-light.png` — Light theme
14. `01-landing.png` — Try the demo, no sign-up
15. `15-friends.png` — Who owes who, sorted
16. `16-voice.png` — Say it, check it, save it
17. `17-challenges.png` — Saving is easier with company
18. `18-calendar.png` — Every day of the month, past and coming

If Devpost limits the number of images, start with 1, 15, 16, 3, 8, 18, 17, 2.

**Team members:** add the teammate. Their Devpost username: **FILL IN**

**Category:** tick **Best Beginner Update**.

## 4. Submit, then check

- [ ] Press **Submit**.
- [ ] Open the submission page in an incognito window.
- [ ] Every link opens: live app, repository, pre-kickoff commit, release v2.2.3, old version, video, Lineage report.
- [ ] "Try the demo" works from the live link.
- [ ] The old version accepts the `judge` login.
- [ ] Keep the `baseline-demo` deployments online until at least 30 December, and don't clear the Claude Code history on the computer before the 27th.

## 5. After judging (30 December)

- [ ] Lower the production database's maximum size back to 0.25 CU. It was raised to 1 CU on 25 December for the judging days. Ask Claude Code: "Lower the Neon maximum on the production main branch back to 0.25 CU", or run this in PowerShell:
  ```
  npx neonctl api /projects/royal-cake-23253636/endpoints/ep-patient-snow-bl52p46s -X PATCH --data '{"endpoint":{"autoscaling_limit_min_cu":0.25,"autoscaling_limit_max_cu":0.25}}'
  ```
