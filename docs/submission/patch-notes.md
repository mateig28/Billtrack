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
