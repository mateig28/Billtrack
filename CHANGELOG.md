# Changelog

All notable changes to Vireo (formerly Billtrack) are listed here, written for the people who use it.
In a hurry? The [patch notes](docs/submission/patch-notes.md) sum up the whole week.
Format based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [2.2.3] — Clearer words

### Fixed
- **Home greeting** — when you've spent more than you earned this month, Home now says it in plain English.
- **Same names everywhere** — the front page now calls each feature what the app calls it, and its picture shows today's Home.

## [2.2.2] — A new address

### Changed
- **usevireo.vercel.app** — Vireo has an address with its own name. Old links, invites and QR codes still work and take you there. If you were signed in, installed the app or had notifications on at the old address, do that once more at the new one.

## [2.2.1] — Smoother, clearer, steadier

### Added
- **Undo** — deleted a payment, budget, deposit or wish by mistake? Tap Undo and it's back.
- **First steps** — a new account opens on a short checklist of what to do first, and it ticks itself off.

### Changed
- **Calmer Home** — your balance and what's safe to spend, then the next 7 days. The rest is there when you want it.
- **Everything in one obvious place** — Activity is where money went: history, repeating payments, budgets and reports. Future is what's next: forecast, calendar, Future You and wishlist. Goals holds goals, challenges and auto-save.
- **Everyday jobs in two taps** — split a bill, note an IOU, settle up, check a price, get the monthly PDF, change currency.
- **Reports** — the PDF button sits at the top, and one tap takes you to last month.
- **Settings** — theme and currency come first and save as you tap.
- **Easier for everyone** — clearer contrast in the light theme, bigger buttons, a close button on every sheet, and a calendar that screen readers can read out.
- **Faster Home** — each part appears as soon as it's ready instead of waiting for the slowest.

### Fixed
- **Corrected loans** — change the amount of an IOU and both people's balances follow.
- **Settling up** — two payments sent at the same second can't both count, and a dropped connection can't leave a split half saved.
- **Disputes** — only the person who raised one can settle it; whoever wrote the debt can change or delete it.
- **Groups** — the owner can write off only what's owed to them, and a closed group stays closed.
- **Guests who join** — they keep their place in repeating bills and split-by-item receipts.
- **Changing currency** — everything you have switches together. If a friend still owes you, Vireo asks you to settle first.
- **Your currency everywhere** — repeating payments and Impulse Guard buys now show in your currency on the calendar.
- **Blocked means blocked** — someone you blocked can't nudge you.
- **Setting a budget** — the button for a category without a limit now says which one it sets.
- **Wishlist on a computer** — the add button is back.
- **The demo opens for everyone** — many people starting it at once no longer makes it fail.
- **Deleting your account** — it now works even if a friend deletes theirs at the same moment.
- **Demo answers** — asking Future You about a late friend or your auto-savings answers at once, even when the AI is busy.
- **Reminders on time** — due dates, quiet hours and your weekly recap are checked every hour, not once a day.

### Under the hood
- One source for your balance, month comparisons and monthly amounts, so Home, Reports, the forecast and the PDF can't disagree.
- Reminders run every hour; repeating payments once a day. Both are safe to run twice.
- An accessibility scan of 120 screens in both themes, and a test that counts the taps for 15 everyday jobs.
- About 1,000 lines of leftovers removed.

## [2.2.0] — Money with friends

### Added
- **Friends** — add people by handle, friend code, invite link or QR. They never see your money.
- **Split a bill** — equally, by amount, percentage, shares or item, with every share shown before you save. You can also split a payment you already logged.
- **Groups** — flats and trips with balances, the fewest payments to settle, stats and monthly bills that split themselves.
- **IOUs** — due dates, instalments, part payments, history and forgiveness.
- **Settle up** — record cash, bank, Revolut or PayPal payments, confirmed by the other side, with Pay buttons when a friend shares their links.
- **Nudges** — friendly, funny or firm reminders, one a day, written by AI if you like.
- **Guests** — keep track with people who aren't on Vireo, and send them a reminder.
- **Vee, your test friend** — try splits and debts without a second account.
- **Speak it** — say “12 euro pizza with Mara and Leo, I paid” or “Coffee 3.50 and bus 2”, check the card, save. No mic or AI busy? Type the same sentence. Your audio is never stored.
- **Challenges** — no-spend weekends, delivery detox, coffee caps and more, or make your own.
- **Challenge your friends** — run one together and cheer each other on.
- **Streaks and badges** — see how many days running you've logged, collect badges and share your wins.
- **Auto-save rules** — save a slice of every paycheck, round up spending, charge yourself for delivery or sweep what's left at month end. Capped, undoable and never below zero.
- **Money calendar** — each month day by day in Activity → Calendar, with what's coming: bills, paydays, due dates, challenges and your forecast balance.
- **Next 7 days** — the week ahead at a glance on Home.
- **Notification inbox** — splits, due dates, budgets and more in one place, a tap from the thing that needs you.
- **Push notifications** — on your phone or computer, only the kinds you pick, with quiet hours.
- **Monthly PDF report** — download any month from Reports as a tidy five-page recap.
- **Demo with friends** — Alex now has a flat, four friends, open debts, a challenge and savings on autopilot.

### Changed
- **Navigation** — Friends has its own tab; Wishlist moved into Future.
- **Home** — what friends owe you, what's due, your challenge, auto-savings and the week ahead.
- **Future You knows about friends** — ask who owes you money, or whether a trip works if they pay you back.
- **Forecast** — counts what you owe and your planned auto-saves.
- **Setup** — pick your @handle so friends can find you.

### Fixed
- **Delete my account** — now also clears you from friends’ groups, repeating bills, challenges and notifications, and leaves their records editable.

## [2.1.0] — Checkpoint week (21–27 Dec 2026)

The final Checkpoint release. It lists everything new since the original Billtrack, including what was already in v2.0.0, a build tagged earlier the same week.

### Added
- **Worth knowing** — short cards on Home tell you what changed: a budget running out, money that just arrived, a goal falling behind. Act in a tap or dismiss.
- **Roast my month** — a gentle or brutal recap of your spending, on a card you can save and share.
- **Forgotten subscriptions** — Vireo spots charges that keep coming back, shows what they cost a year and lets you track them or wave them off. Price rises get flagged, and a service that changed its price once is still recognised.
- **Impulse Guard** — park something you want, sleep on it, then decide. See what it costs in hours of work, and watch the money you didn't spend add up.
- **Forecast** — see your balance for the next 90 days, with paydays, big bills and your lowest point marked. Home now shows what's safe to spend until money next comes in.
- **Can I afford it?** — type a price and get a straight answer, how much it delays your goals and when it gets comfortable. Then plan it, or park it for later.
- **Future You** — pick an age and see what today's habits add up to, next to an upgraded you who trims a little and invests the difference.
- **What-if** — play with monthly amounts, years and returns, try ready-made ideas from your own numbers, and see when you'd reach each goal.
- **Apply to a goal** — like a pace? Set it on a goal: its target date moves to match, and Goals shows what to put aside each month.
- **Talk to Future You** — ask where your money goes or whether you can afford something, and get a short answer built on your real numbers.
- **Ask from anywhere** — a card right under your balance opens the chat, and so do wishlist items, price checks, goals and insight cards, with the question already typed. It's one conversation, wherever you open it: full screen on your phone, a side panel on a computer.
- **Search your whole history** — type a place, a note or a category in Activity and see every match since day one, with totals. Or tap All history and just keep scrolling.
- **This month vs last year** — Reports compares you with last month and with the same days a year ago, and shows which categories moved the most.
- **The long view** — 3, 6 or 12 months or everything, with what you kept and how it compares with before.
- **Goals you finished** — a Completed section with every goal you reached, when, and how long it took.
- **A year ago today** — Home tells you when you're keeping more than last year, or when a month is running lighter or pricier than it did.
- **Future You remembers further back** — ask "am I doing better than last year?" and the answer compares the two, month for month.
- **A new look: Vireo** — Billtrack is now Vireo. Deep forest greens, ivory and mint, an elegant serif for headings, and calm hairline cards instead of neon.
- **Light and dark themes** — dark by default, one tap to switch, remembered on your device with no flash on load.
- **Install it like an app** — add Vireo to your home screen; it opens full-screen with its own icon and loads fast even on a shaky connection.
- **New navigation** — a bottom tab bar with a big "+" in the middle on your phone, a clean sidebar on desktop. Everything else lives one tap away behind your avatar.
- **Try the demo — no sign-up** — one tap gives you your own copy of Alex, a 20-year-old student with a year and a half of real-looking money life. Poke at anything; it resets by itself after 24 hours and nobody else sees your changes.
- **A front door** — a new landing page that shows what Vireo does before you commit to anything.
- **Make your own account** — adults can sign up now, no admin needed. A username, a password, a tick that you're 18 or older, done.
- **A setup that listens** — ten quick questions, mostly taps, and every answer does something: your pay and bills go in as repeating payments, your goals are ready, and Future You talks the way you like. Skip anything.
- **Home in your order** — tell Vireo what trips you up and the right card moves to the top: Impulse Guard, Safe to spend, your subscriptions, your food budgets or Future You.
- **Budgets that fit your income** — if eating out or impulse buys are the problem, Vireo suggests a limit from what you earn. One tap to accept.
- **Personalize Vireo, any time** — change your answers in Settings. What you already set up is filled in and nothing gets doubled. Already had an account? Home offers it once.
- **Your currency, everywhere** — pick from every currency in the world; every amount in the app follows it.
- **Snap & Track** — photograph a receipt or a banking screenshot and Vireo turns it into transactions in seconds. Split a receipt by items if you like. Photos are read once and never stored.
- **Import your bank statement** — drop in a CSV from Revolut or almost any bank. Vireo works out the columns, skips duplicates and top-ups, and sorts everything into categories for you to check.
- **Categories that learn** — fix a shop's category once and every future import remembers it.
- **Undo an import** — changed your mind? Undo a whole import within 24 hours.
- **Repeating payments** — rent, bills, subscriptions, a scholarship or your paycheck: set them once and Vireo adds them on the day, every time.
- **What's coming up** — Home and Activity show the money due in the next 30 days, and a Subscriptions view adds up what they cost you each month and each year.
- **Make it recurring** — turn any transaction into a repeating one with a tap, or flip "Repeat monthly" while adding it.
- **Snapped, imported, repeating** — small badges show where each transaction came from.
- **AI that knows when to step back** — when the AI is busy, Vireo says so calmly and gives you a simple way to finish by hand. Nothing breaks.
- **Delete my account** — one place in Settings to erase everything, for good.
- **One "+" for everything** — add a transaction by hand, snap a receipt or import a statement all from the same menu.

### Changed
- **Faster start** — Home downloads far less before it shows up, nothing jumps around while it loads, and the demo opens quicker on the first tap.
- **Fair comparisons** — a month that's still running is compared with the same days of other months, not with a full one.
- **Made for students and first-jobbers** — Vireo is now for adults 18 and over, mostly 18–25: the words, the examples, the categories and the advice speak to rent, shifts and scholarships.
- **18+ only** — sign-up asks you to confirm you're an adult, and setup asks for your birth year. Under 18 is refused, on screen and on the server.
- **One quick age check** — if your account is older than this rule, you confirm your age and birth year once, at your next visit. Your confirmation is saved on your account.
- **Meet you at 30** — Future You now looks to 30 by default, anywhere from 25 to 40.
- **A demo with a real story** — follow Alex through 18 months: a summer job, moving out, a chaotic first year with a €32 November, an internship, one big rail trip and a calmer second year. Finished goals, past imports, a cancelled gym and everything Impulse Guard talked Alex out of are all in there.
- **Faster to open** — the landing page loads lighter pictures, and the rest of the app downloads only once you're in.
- **Easier to tap and read** — bigger touch areas on phones, stronger green and amber text in light mode, and better keyboard and screen-reader support.
- **Instant demo answers** — in the demo, the suggested questions, roasts and sample files answer straight away, even when the AI is having a busy day.
- **Easier-to-read numbers** — every amount now uses a clean, even-width typeface, so balances and prices read at a glance.
- **A calmer dark mode** — near-black charcoal backgrounds, with green saved for what matters.
- **Home, rebuilt** — a greeting, your balance front and centre, a "safe to spend" estimate, where this month's money went, your goals and your latest moves on one screen.
- **Activity that finds things** — search by shop, note or category, filter with chips, see each day's total, and open any transaction for the full story.
- **Adding money moves is faster** — amount first in big type, categories as a tap-able grid, and the shop name saved with it.
- **Budgets that talk back** — each budget tells you if you're on track, getting close or over, and spots spending with no budget watching it.
- **Your own budgets** — everyone sets their own, and nobody else can change them. Before, only an admin could set a budget.
- **Goals with a plan** — set a target date, see how much a month gets you there, put money towards a specific goal, reorder them and celebrate when one is fully funded.
- **Shop names** — each payment keeps the shop's name, so you can find it later. The old app only had a note.
- **Reports that read at a glance** — money in vs out, where it went and your daily rhythm, compared with last month.
- **Settings in one tidy place** — profile, theme, Impulse Guard cooldown, your own subcategories and your account.
- **Vireo speaks English** — every screen, button, message and error is now in English, with amounts and dates formatted the international way.
- **Categories made for real life** — a fresh set of categories built around how students and first-jobbers actually spend and earn: Rent & Bills, Food Delivery, Clothes & Sneakers, Tech & Gaming, Subscriptions, Part-time Job, Family Support, Scholarship and more, each with its own icon. Your existing transactions were moved over automatically.
- **Smarter budget suggestions** — one tap fills in sensible budgets from this month's income and leaves room to save.

### Fixed
- **No more blank screens** — if a page trips, you get a reload card and the menu keeps working, including right after Vireo updates.
- **A real "page not found"** — wrong links now say so instead of quietly dropping you on Home.
- **Buying a finished goal** — the price now comes out of your savings only, not out of your available balance a second time.
- **Bought goals land in "Other"** — marking a goal as bought no longer files the purchase under whichever category came first.
- **Savings land where you meant** — money you put aside for a specific goal now counts toward that goal first.
- **Safer default accounts** — seeded accounts no longer ship with guessable passwords.
- **Rent on the 31st stays on the 31st** — a monthly payment that skips to the 28th in February goes back to its real day afterwards, and pausing one no longer forgets "every 2 months".
- **No doubled payments** — opening Vireo in several places at once can't add the same repeating payment twice.
- **Type amounts your way** — "1,234.50", "1.234,50" and "12,5" all work, everywhere you enter money.
- **Right for every currency** — yen and won no longer show cents, large amounts are accepted, and nothing reads "-€0" any more.
- **A bad connection won't sign you out** — if Vireo can't be reached, it says so and picks up where you were.
- **Shared phone, separate money** — signing out clears what was kept on the device for offline use.
- **Budgets count what you spent** — planned purchases no longer eat into this month's budget.
- **Buying a goal early** — if savings don't cover the price yet, only the rest comes out of your available money.
- **Cleaner imports** — minus signs, thousands separators and separate in/out columns from more banks are read correctly, and a payment and its fee can be ticked separately.
- **Receipts add up** — discounts on a receipt come off the item they belong to.
- **Rent is not a "forgotten subscription"** — the detector leaves rent and bills alone.
- **Quick month-flipping** — jumping between months fast always ends on the month you picked.

### Removed
- **The guest role** — accounts made by an admin could not set budgets. Every account can now do everything with its own money.

### Under the hood
- **Tested money maths** — 84 automated tests cover the forecast, goals, repeating payments, imports and currencies.
- **Locked doors** — every request is checked on the server, and a script tries 15 ways to touch someone else's data. All fail.
- **AI failures rehearsed** — every AI feature is tested with the AI switched off, overloaded and talking nonsense.
- **Stricter browser rules** — your browser now refuses any code that isn't Vireo's own, and nobody can hide the app inside another site.
- **Fresher parts** — the libraries we build on are updated with their latest security fixes.
- **Less to carry** — unused code and leftovers from the old app are gone, and the database looks things up faster.
