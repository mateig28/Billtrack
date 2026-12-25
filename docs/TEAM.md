# Team & how we built Vireo

> Source text for the README "Team" and "How we built it" sections and for the Devpost form.
> Names and handles filled in.

---

## Team

**Matei Gabriel Galis** (@mateig28) — product owner & lead builder
- Owned the product: the student positioning, which features made the cut, UX decisions, the final call on every trade-off.
- Turned ideas into detailed build plans (`docs/PLAN.md`, `docs/PLAN-2.md`) and directed Claude Code through them run by run. Every code commit comes from his machine and account.
- Ran infrastructure and releases: Vercel, the Neon database, the Gemini setup, the AI kill switch, the domain move to usevireo.vercel.app, and the v2.x tags.
- Ran the independent audits (debug, security, accessibility, performance) and the final submission.

**Adrian Mihai Marcu** (@adimarq3) — creative direction, sketch story & QA
- Co-designed the features and the UI with Matei across several working sessions (what a student actually needs, what goes on Home, how friends and debts should feel).
- Built the film's sketch story from scratch. He set up a **local generative pipeline (ComfyUI with a Pika video workflow)**, designed the character and the vireo bird references, and generated the pencil-sketch storyboard and clips.
- **Learned DaVinci Resolve for this project** and cut the sketch story in it.
- Did hands-on testing on real phones and reviewed the video script and the Devpost texts.

**Built with Claude**
- **Claude Code** wrote the code under our direction. It also ran the long autonomous runs, the tests and the smoke scripts. It assembled and edited the launch film too: motion graphics and app recordings in Remotion, cuts, and the music and voice mix.
- **Claude (chat)** was our planning partner. It wrote the specs and prompts, reviewed reports and SQL before anything touched production, vectorized the logo, and checked the video frame by frame.

---

## How we built it

**One week, two people, plan-driven.** We treated Claude Code like a very fast engineer that needs a great brief.

1. **Planning before code (20 Dec).** We compared two hackathons and picked Checkpoint, then chose our own Billtrack as the base: a working but Romanian-only, manually-typed personal budgeting app. Before kickoff we only revived its database and wrote the plan. There were no commits, so the baseline stayed honest. It is marked with the tag `checkpoint-baseline`.
2. **Phase 1, 21–24 Dec: from Billtrack to Vireo.** Six autonomous runs, all from `docs/PLAN.md`:
   - an English rewrite;
   - a new brand and design system (deep greens and ivory; the vireo bird logo, picked from 10 creative directions);
   - one-click demo sessions for judges;
   - CSV import with AI categorization, Snap & Track, recurring money;
   - Future You (simulator + chat), Forecast / Can I afford it, Impulse Guard, subscriptions, insights, Roast;
   - personalized onboarding and an 18-month demo story.

   A **live copy of the original app** stays online so judges can compare before and after.
3. **Phase 2, 25 Dec: money with friends.** `docs/PLAN-2.md` added:
   - friends (handles, codes, QR), groups, split bills, and debts with deadlines, installments and nudges;
   - voice logging;
   - challenges and streaks, auto-save rules;
   - an in-app notification inbox plus Web Push;
   - a money calendar and a monthly PDF report.

   Friends never see each other's private finances. Vireo never moves money.
4. **Fresh-eyes audits.** After each phase, a new Claude Code session that hadn't written the code audited it: bugs, security (IDOR, enumeration, rate limits), accessibility, performance and a deep cleanup. One audit took serious accessibility issues from 63 to 0 across 120 screen checks. Lighthouse mobile reached 99 on the landing page and on Home. Unit tests cover the money maths, and smoke scripts check the live site with throwaway accounts.
5. **The launch film.** Claude Code assembled and edited it: motion graphics and real app footage in Remotion, cuts, and the music and voice mix. Adrian Mihai Marcu generated the sketch story inside it locally (ComfyUI with a Pika workflow) and cut it in DaVinci Resolve. The narration is an AI text-to-speech voice.

**Rules we never broke:** no rewritten git history (the Lineage report verifies the week), additive-only production database changes (we reviewed the SQL ourselves), a single source-of-truth plan with a Status Log, and every claim in the docs matching the live app.

### Challenges we hit
- **AI terms changed our audience.** Gemini's API terms require users to be 18+. We repositioned Vireo from teens to **students and first-jobbers (18–25)** and added an age gate with server-side checks.
- **Free-tier limits.** AI quotas and a tiny free database showed up under heavy testing. The fixes: ready-made answers for the demo, an AI kill switch, graceful fallbacks, a database-memory fix for concurrent demos, and a separate database branch for development and heavy tests.
- **Money math with friends.** Shared expenses, debts and settlements had to stay consistent across Home, Budgets, Reports, Forecast, Calendar and the PDF. We built one tested module as the single source of truth.

---

## Devpost — short versions

**Team (one line each)**
- **Matei Gabriel Galis**: product owner and lead. Plans, product decisions, directing Claude Code, infrastructure, audits, submission.
- **Adrian Mihai Marcu**: creative direction, feature and UI co-design, the film's sketch story (local ComfyUI pipeline, cut in DaVinci Resolve), QA on real phones.

**How we built it (short)**
We ran Vireo like a tiny product team with an AI engineer. We wrote detailed plans, Claude Code executed them in autonomous runs, and then fresh sessions audited everything for bugs, security, accessibility and performance. We kept git history honest for Lineage and a live copy of the original app for before/after. Claude Code assembled and edited the launch film. The sketch story inside it was generated locally in ComfyUI and cut in DaVinci Resolve by Adrian. The narration is an AI voice.

---

## Behind the scenes

| | |
|---|---|
| ![Local ComfyUI pipeline for the sketch story](behind-the-scenes/comfyui-story-pipeline.jpg) | ![Editing the story in DaVinci Resolve](behind-the-scenes/davinci-story-edit.jpg) |
| Local ComfyUI pipeline: character, bird and storyboard references → sketch clips | Editing the story in DaVinci Resolve |
| ![The sketch story on a DaVinci Resolve timeline next to a version of Claude Code's film](behind-the-scenes/davinci-final-cut.jpg) | |
| The sketch story on the timeline, next to a version of Claude Code's film | |
