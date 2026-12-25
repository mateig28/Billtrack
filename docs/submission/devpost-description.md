# Vireo — Money that grows with you.

## What it is

Vireo is a money app built for students and first-jobbers (18–25): barista shifts, family support, a scholarship, rent to split. It takes on four things that make people quit money apps:

1. **“I never log anything.”** Vireo does the typing.
2. **“Where did it all go?”** Vireo shows where it went, and where it's heading.
3. **“Saving feels pointless.”** Vireo introduces you to the person your habits are building.
4. **“Who owes who?”** Vireo keeps score with your friends, politely.

**Try it:** open https://usevireo.vercel.app and tap **Try the demo — no sign-up**. You get your own copy of Alex, a fictional 20-year-old student with a year and a half of money life. Poke at anything.

## Where it started

Vireo is the next version of **Billtrack**, a personal budgeting app we had left unfinished.

| | Before: Billtrack | After: Vireo |
|---|---|---|
| **Language and currency** | Romanian only, RON only | English, any currency |
| **Who can use it** | Only people an admin made an account for | Any adult can sign up. Built for students 18–25, with an age check |
| **Logging a payment** | One form, typed by hand | A photo, a sentence, a bank file or a repeating payment. Or by hand |
| **AI** | None | Reads receipts, sorts imports, understands sentences, chats as Future You |
| **Friends** | You, alone | Friends, groups, split bills, IOUs and confirmed settle-ups |
| **Accessibility** | 67 serious issues on 5 screens, zoom blocked | 0 serious issues in 120 scans |
| **On a phone** | A phone-width web page | An app you can install, with push and a real desktop layout |
| **Trying it** | Ask the admin | One tap, no sign-up, your own private demo |
| **Automated tests** | None | 207 unit tests, plus browser checks run on the live site |

- **Last commit before kickoff** (30 April 2026): https://github.com/mateig28/Billtrack/commit/452f367ea4cf763536ce58960b3f777d4ce5b961
- **The old app is still live**, translated so you can read it: https://billtrack-git-baseline-demo-en-mateig28s-projects.vercel.app (log in with `judge` / `checkpoint2026`)

## What we shipped

**Logging without the typing**

- **Snap & Track** turns a photo of a receipt or a banking screenshot into transactions.
- **Speak it** turns “12 euro pizza with Mara and Leo, I paid” into a split you check and save.
- **Statement import** reads a CSV from Revolut or almost any bank, skips duplicates and remembers your corrections.
- **Repeating payments** add themselves on the day.

**Knowing where it goes**

- A **90-day forecast**, a **safe-to-spend** figure and a straight answer to **“Can I afford it?”**
- A **money calendar**, **forgotten subscriptions**, **notifications** and a five-page **monthly PDF report**.
- Search through your whole history, and **Roast my month**, gentle or brutal.

**Making saving feel real**

- **Future You** projects your habits to an age you pick, and **Ask Future You** answers from your own numbers.
- **Impulse Guard** makes you sleep on a want and shows its price in hours of work.
- **Auto-save rules**, **challenges**, streaks and badges. Auto-save is on paper: Vireo never moves real money.

**Money with friends**

- **Split a bill** five ways, run **groups** for a flat or a trip, and track **IOUs** with due dates and instalments.
- **Settle up** with a confirmation from the other side, or send a **nudge**. Friends never see your balance.

**Ready for anyone**

- An 11-step **setup** that creates your repeating payments, goals and budgets.
- Every everyday job starts within two taps of Home, and deletes can be undone.

## How we built it

We ran Vireo like a tiny product team with an AI engineer. We wrote detailed plans, Claude Code carried them out in long runs and wrote the code, and fresh sessions then audited it for bugs, security, accessibility and speed.

- **Front:** React 19, TypeScript, Vite, Tailwind CSS v4, shadcn/ui.
- **Back:** Express and Prisma on PostgreSQL (Neon), hosted on Vercel, with scheduled jobs, Web Push and PDFKit.
- **AI:** Gemini through the Vercel AI SDK, with checked output, a cache and backup models. AI reads photos and writes words. The money maths is plain, tested code.
- **The film:** Claude Code assembled and edited it: motion graphics, app recordings, cuts, and the music and voice mix. Adrian generated the sketch story inside it in ComfyUI on his own computer and cut it in DaVinci Resolve. The narration is an AI voice.

**Team:** Matei Gabriel Galis (lead: product, plans, directing Claude Code, infrastructure, audits) and Adrian Mihai Marcu (creative direction, feature and UI co-design, the film's sketch story, testing on real phones).

## Challenges

- **Shared money without double counting.** If you pay a €60 dinner for three, only €20 is your spending. Home, Reports, the forecast and the PDF all have to agree on that.
- **AI terms changed our audience.** Gemini's API is for adults, so Vireo moved from teens to 18–25 and got an age check on the server.
- **Free-tier AI is often busy.** Every AI feature has backup models and a way to carry on without it. The demo's suggested answers are prepared ahead.
- **A green deploy with a dead API.** A library update passed the build, then broke every request on the live site. Now we check the live site after every push.
- **Testing friends alone.** Splits and nudges need a second person, so the demo has friends who answer by themselves.

## What we learned

This was our first hackathon, for both of us.

- **Matei** learned to build with agents from a plan, to write specs an AI engineer can follow, to have a fresh session check the work, to change a live database safely, to run Vercel and Neon, and to read AI terms and age rules before designing around them.
- **Adrian** set up a local ComfyUI and Pika pipeline, and learned DaVinci Resolve from zero to cut the sketch story.
- **Both of us** learned to ship under a deadline: cut early, freeze features, leave time to check.

## What's next

- Bank sync through Open Banking
- Shared savings goals with friends
- Multi-currency conversion
- Logging by Telegram message
- A native app
