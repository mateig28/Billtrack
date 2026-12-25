# Devpost fields, ready to paste

Work from top to bottom. Each grey box is one field: use the copy button in its corner. Field names on Devpost may differ slightly, so match them by meaning.

**Still to fill in:** the two Lineage links in field 11, one from Matei and one from Adrian.

## 1. Project name

````text
Vireo
````

## 2. Tagline (elevator pitch, up to 200 characters)

````text
Built for students and first-jobbers: Vireo logs your spending for you, shows where it's heading, settles up with your friends, and introduces you to the person your habits are building.
````

## 3. About the project

````markdown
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
````

If the preview shows `|` characters instead of a table, replace the table with this:

````markdown
- **Language and currency:** Romanian and RON only → English, any currency
- **Who can use it:** only people an admin made an account for → any adult can sign up, built for students 18–25, with an age check
- **Logging a payment:** one form, typed by hand → a photo, a sentence, a bank file or a repeating payment
- **AI:** none → reads receipts, sorts imports, understands sentences, chats as Future You
- **Friends:** you, alone → friends, groups, split bills, IOUs and confirmed settle-ups
- **Accessibility:** 67 serious issues on 5 screens, zoom blocked → 0 serious issues in 120 scans
- **On a phone:** a phone-width web page → an app you can install, with push and a real desktop layout
- **Trying it:** ask the admin → one tap, no sign-up, your own private demo
- **Automated tests:** none → 207 unit tests, plus browser checks run on the live site
````

## 4. Patch notes

If there is no separate field, paste this at the end of field 3.

````markdown
# Vireo 2.2 — the “Billtrack → Vireo” update

*Version 2.2.3 · built 21–27 December 2026 · [play the new build](https://usevireo.vercel.app) (tap **Try the demo — no sign-up**) · [see the old one](https://billtrack-git-baseline-demo-en-mateig28s-projects.vercel.app) (`judge` / `checkpoint2026`)*

**TL;DR**

- **Before:** Billtrack, a Romanian-only budgeting app. You typed in every payment, and only an admin could open your account.
- **Now:** Vireo, a money app in English for students and first-jobbers (18–25). It logs spending from a photo, a sentence or a bank file, looks 90 days ahead, and keeps track of who owes who.
- **Try it:** one tap, no sign-up, and you get your own copy of a student's money to poke at.

## Highlights

1. **Logging without the typing.** Snap a receipt, say “Coffee 3.50 and bus ticket 2”, or drop in a bank CSV. *Why it matters: nobody types in six receipts after a night out.*
2. **Money with friends.** Split bills, run a group for the flat, track IOUs, settle up. *Why it matters: a shared flat means shared bills, and asking for €12 back is awkward.*
3. **A look ahead.** Your balance for the next 90 days, and a straight answer to “Can I afford it?”. *Why it matters: a scholarship lands once a month, and you need to know if it lasts until the next one.*
4. **Future You.** See what today's habits add up to by 30, then ask that person about your real numbers. *Why it matters: saving €20 a month feels pointless until you see where it goes.*
5. **Open to everyone.** A one-tap demo, your own account, any currency, on your phone. *Why it matters: the old app only worked if you knew the admin.*

## Added

**Logging**

- **Snap & Track:** a photo of a receipt or a banking screenshot becomes transactions. Sort one receipt into several categories, item by item.
- **Speak it:** talk for up to 30 seconds, or type the sentence. It can hold several expenses, income, a split or an IOU. You check the cards before anything is saved.
- **Statement import:** a CSV from Revolut or almost any bank. Duplicates are skipped, and you can undo the whole import for 24 hours.
- **Categories that learn:** correct a shop once, and the next import remembers.
- **Repeating payments:** weekly, monthly or yearly, added on the day.

**Friends**

- **Split a bill 5 ways:** equal, exact amounts, percentages, shares or by item. You can also split a payment you already logged.
- **Groups:** for a flat or a trip, with the fewest payments to get square and monthly bills that split themselves.
- **IOUs:** due dates, instalments, part payments and forgiveness.
- **Settle up:** you record the payment, your friend confirms it.
- **Nudges:** a friendly, funny or firm reminder, at most once a day per debt.
- **Adding people:** by handle, friend code, invite link or QR. Friends see what you share with them, never your balance.
- **Guests and Vee:** keep track with people who aren't on Vireo, or practise with Vee, a test friend who answers by itself.

**Looking ahead**

- **Forecast:** 90 days of balance, with paydays, big bills and the lowest point marked.
- **Safe to spend:** one number on Home, after bills and a cushion, until money next comes in.
- **Can I afford it?** Type a price and see the answer and what it does to your goals.
- **Money calendar:** every day of the month with its bills, paydays, due dates and challenges.
- **Forgotten subscriptions:** spots charges that keep coming back, adds up the yearly cost and flags price rises.
- **Notifications:** an inbox, plus push for the kinds you pick, with quiet hours.

**Looking back**

- **Search:** every transaction since day one, by shop, note or category.
- **Reports:** 3, 6 or 12 months or everything, next to the same time a year ago.
- **Monthly PDF report:** any month so far, in five pages.
- **Roast my month:** gentle or brutal, on a card you can save.

**Saving**

- **Future You and What-if:** pick an age, change the monthly amount, and see when each goal lands.
- **Ask Future You:** a chat that looks up your own numbers before it answers.
- **Impulse Guard:** park a want for 1, 2, 3 or 7 days. The price also shows in hours of your work.
- **Auto-save:** 5 kinds of rules, from “10% of every payday” to round-ups, with a monthly cap and undo. On paper only: Vireo never moves real money.
- **Challenges:** 8 ready-made or your own, alone or with friends, plus logging streaks and 10 badges.

**Getting started**

- **Demo:** Alex, a fictional 20-year-old student with 18 months of history. Your copy is private and resets after 24 hours.
- **Your own account:** a username, a password, and a tick that you're 18 or older.
- **Setup:** 11 quick steps that create your repeating payments, goals and budgets. You can skip most of them.
- **Undo:** bring back a payment, budget, deposit or wish you deleted by mistake.
- **Install it:** add Vireo to your home screen like an app.
- **Delete my account:** in Settings. It erases your account and your records.

## Changed

- **Name and look:** purple neon is now deep green and ivory, in a dark and a light theme.
- **Language:** every screen is in English. It was Romanian.
- **Currency:** pick any currency. It was RON only.
- **Home:** what you have, what's safe to spend and the next 7 days come first.
- **Everyday jobs:** splitting a bill, checking a price or getting the PDF start within two taps of Home.
- **Budgets:** you set your own, and each says if you're on track, close or over. Before, only an admin could set them.
- **Goals:** each can have a target date and shows how much a month gets you there. You can reorder them.
- **Payments:** each keeps the shop's name, so you can find it later. The old app only had a note.
- **Categories:** built for student life, such as Rent & Bills, Food Delivery, Part-time Job and Scholarship.
- **Accessibility:** bigger buttons, stronger contrast, and you can zoom. Our automated scan of 120 screens finds no serious issue; the same scan of 5 old screens found 67.

## Fixed

Bugs we found in Billtrack:

- Buying a finished goal took the money twice: once from savings, once from your balance.
- That purchase was filed under whichever category came first. It now goes to Other.
- A dropped connection signed you out. Now you stay signed in.
- A wrong link silently sent you to Home. Now you get a “not found” page.

Bugs we made this week, and fixed:

- A payment on the 31st slid to the 28th after February and stayed there.
- Correcting an IOU didn't always update both people's balances.
- Two settle-ups sent at the same second could both count.
- The demo could fail when many people opened it at once.

## Removed

- **The guest role:** accounts made by an admin could not set budgets. Every account can now do everything with its own money.
- **The Romanian version:** Vireo is in English only for now.

## Known limitations

- By-item splits with friends are typed by hand. A snapped receipt doesn't feed into one yet.
- The Revolut button opens your friend's page but doesn't fill in the amount. PayPal's does.
- Spoken splits are always equal shares. Edit the split afterwards to change that.
- You can only split with friends who use the same currency. Nothing is converted.
- The AI runs on a free tier and is sometimes busy. Imports, typed sentences, nudges and roasts then use simpler built-in rules; the chat and photos ask you to try again or finish by hand.
- In the demo, suggested questions and sample files use answers we prepared, filled in with your copy's live numbers. Questions you type go to the live AI.
- Push hasn't been confirmed on a real phone yet, and an iPhone needs Vireo on the home screen first. The inbox works either way.
- We haven't tested with someone who uses a screen reader every day.

## Under the hood

- The money maths is plain code with 207 automated tests. AI reads photos and writes words; it doesn't do the sums.
- Shared money has one source of truth, so Home, Reports, the forecast and the PDF agree.
- AI calls run on our server with validation, a cache and backup models.
- See for yourself: [every change since kickoff](https://github.com/mateig28/Billtrack/compare/checkpoint-baseline...v2.2.3) · [full changelog](https://github.com/mateig28/Billtrack/blob/main/CHANGELOG.md)
````

## 5. Built with (tags)

````text
typescript, react, vite, tailwindcss, shadcn-ui, recharts, express, node.js, prisma, postgresql, neon, vercel, vercel-ai-sdk, gemini, claude-code, zod, pdfkit, web-push, playwright, vitest
````

## 6. “Try it out” links

Live app:

````text
https://usevireo.vercel.app
````

Code repository:

````text
https://github.com/mateig28/Billtrack
````

The old app, for comparison:

````text
https://billtrack-git-baseline-demo-en-mateig28s-projects.vercel.app
````

If there is a box for testing instructions:

````text
Open https://usevireo.vercel.app and tap "Try the demo — no sign-up". It works on a phone or a computer, in a private window. You get your own copy with sample data; it resets after 24 hours.

To compare with the app we started from, open https://billtrack-git-baseline-demo-en-mateig28s-projects.vercel.app and log in with judge / checkpoint2026 (a shared account with sample data).
````

## 7. Last commit before kickoff

````text
https://github.com/mateig28/Billtrack/commit/452f367ea4cf763536ce58960b3f777d4ce5b961
````

## 8. Team

Add Adrian as a teammate on Devpost with the email or username of Adrian's Devpost account.

````text
Matei Gabriel Galis (@mateig28) — team lead: product, plans, directing Claude Code, infrastructure, audits
Adrian Mihai Marcu (@adimarq3) — creative direction, feature and UI co-design, the film's sketch story, testing on real phones
````

## 9. Is this your first hackathon?

````text
Yes
````

If you can choose prizes or categories, tick **Best Beginner Update** and **Best Patch Notes**.

## 10. Video

````text
https://youtu.be/fUSRnEpBm9E
````

Music credit, for the YouTube description and any credits field:

````text
Music: "Luxury Life" by Kulakovka, from Pixabay
````

## 11. Lineage reports

Matei Gabriel Galis (mateig28):

````text
<LINEAGE_LINK>
````

Lineage report — Adrian Mihai Marcu (adimarq3): to be added before the deadline

````text
<LINEAGE_LINK_ADRIAN>
````

## 12. AI disclosure

````markdown
## AI used to build Vireo

The code was written by **Claude Code** (Anthropic's coding agent) under our direction.

- **Matei** doesn't write code. He chose the goals and features, directed Claude Code run by run, and did the steps that need a person (accounts, API keys, releases).
- **Adrian** co-designed the features and the UI, tested on real phones and made the sketch story inside the film.
- **Claude Code** wrote the code, tests and documentation, including these submission texts, and deployed it. It ran parallel sub-agents for independent parts.
- **Claude (chat)** helped with planning: specs and prompts, reviewing reports and SQL, and turning the logo into vector art.
- **The film** was assembled and edited by Claude Code: motion graphics, app recordings, cuts, and the music and voice mix. Adrian's sketch story inside it was AI-generated in ComfyUI with a Pika workflow and cut by him in DaVinci Resolve. The narration is an AI text-to-speech voice.
- Adrian's only commit is a one-word README edit (4b8f6b6); all code commits are Matei's.
- Commits made with Claude Code carry a `Co-Authored-By: Claude` line. The git history and local coding sessions are verified with Lineage.

The project existed before: see the [baseline commit](https://github.com/mateig28/Billtrack/commit/452f367ea4cf763536ce58960b3f777d4ce5b961).

## AI inside the product

Vireo uses **Google Gemini** (Flash and Flash-Lite models) through the Vercel AI SDK. All calls are made on the server.

| Feature | What the AI does | What is sent |
|---|---|---|
| Speak it | Turns your sentence into entries | Your recording or typed sentence, today's date, currency and category names. Names you say are matched to your friends on our side; your friend list is not sent. The recording is not stored. If recording fails, your browser's own speech service may turn speech into text |
| Nudges (optional) | Drafts a reminder | The amount, what it was for, and the tone you chose. Not your friend's name |
| Snap & Track | Reads a receipt or banking screenshot, then suggests categories | The photo you chose, then the shop and item names read from it |
| Statement import | Suggests categories and clean shop names | Shop names and up to two raw description lines per new shop. A description can contain whatever your bank put there, including a person's name |
| Import, unfamiliar layout | Works out which column is which | Column headers and up to five rows |
| Ask Future You | Writes the answer after looking up your figures | Your question, up to 12 recent messages, display name, age, chosen future age, chosen tone, when your history starts, currency, and lookup results: totals, shop names, purchase notes, goals, wishlist, repeating payments, forecast, and what friends owe you (their display names), challenges, auto-save rules and calendar |
| Roast my month | Writes the punchlines | Month totals per category, top shops, the biggest purchase, budget overruns, goal names and progress |
| Monthly PDF report | Writes the short “note from Future You” on the last page. The rest of the report is ordinary code | Month totals, top categories, budgets kept and missed, skipped impulse buys, goal percentages. No names of people, shops or goals |

Usernames and passwords are never sent. Vireo is for adults 18+: sign-up asks you to confirm it, setup requires a birth year, and under 18 is refused.

**Not AI:** splitting and debts, challenges, badges, auto-save, the calendar, notifications, the PDF report (apart from its note), the forecast, “Can I afford it?”, Future You projections, What-if, subscription detection, insight cards, Impulse Guard, reports and the personalized setup (Home order, suggested budgets) are ordinary, tested code. Your setup answers are not sent to the AI, except the tone and age you pick for Future You.

## Guardrails

- Answers the app relies on must be structured data that passes validation. Invalid output is retried once, then a fallback is used.
- When the model is overloaded or out of quota, the app tries other models, then says so plainly. Import falls back to keyword rules and Roast, nudges and the PDF note to hand-written lines.
- The chat is instructed to use only figures it looked up, to keep things clean and suitable for a general audience, and never to recommend financial products.
- Content is labelled educational, not financial advice.

## Caching

- Successful AI results are cached in our database, keyed by a fingerprint of the request. Lifetimes vary by feature; photo results last up to seven days.
- For the public demo, the first answer on the suggested paths (the seven suggested questions, the ones that open from a wishlist item, goal, price check or insight card, the first roast for this month and last, the sample sentence and the sample statement's categories) is **written ahead and ships with the app**: drafted with AI, then reviewed and edited. Live numbers from your demo account are filled in, and no AI call is made. Questions you type yourself and "Roast me again" go to Gemini.
- The sample receipt is our own drawing, so what it says is built into the app and reading it makes no AI call. The demo's PDF note comes from a template.
- Anything else, including your own questions, is a live call.

## Free tier

Vireo runs on the free Gemini tier. Under Google's [Gemini API terms](https://ai.google.dev/gemini-api/terms), free-tier content may be used to improve Google's products and may be reviewed by people; the rules differ for users in the EEA, Switzerland and the UK. The demo contains only fictional data.
````

If the field is short, use this:

````text
The code, tests and documentation were written by Claude Code under our direction. Claude (chat) helped with planning and review. Claude Code also assembled and edited the film: motion graphics, app recordings, cuts, and the music and voice mix. Adrian's sketch story inside it was AI-generated in ComfyUI with a Pika workflow and cut by him in DaVinci Resolve. The narration is an AI text-to-speech voice. Inside the app, Google Gemini reads receipts, statements and spoken sentences and writes the chat, roasts and reminders. The money maths is ordinary code. Full version: https://github.com/mateig28/Billtrack/blob/main/docs/submission/ai-disclosure.md
````

## 13. Image gallery

The files and their order are in the [submission checklist](submission-checklist.md), under “Image gallery”.
