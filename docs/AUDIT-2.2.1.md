# Pre-judging audit (v2.2.0 → v2.2.1)

What a full review of v2.2.0 found, and what happened to each finding. Severity: **high** = wrong money or someone
else's data, **medium** = a feature misbehaves, **low** = cosmetic or unlikely.

## Bugs

| # | Severity | Finding | Status |
|---|---|---|---|
| 1 | high | Correcting the amount of a loan left both people's cash rows at the old figure | fixed |
| 2 | high | Two payments sent at the same moment could both be accepted for one debt | fixed |
| 3 | high | Saving, editing or confirming shared money took several separate writes; a failure midway left the two sides disagreeing | fixed, one transaction each |
| 4 | high | A group owner could write off money the removed person owed to somebody else | fixed |
| 5 | medium | Whoever wrote a debt could clear the other person's dispute about it | fixed |
| 6 | medium | Linking a guest to a real account dropped them from repeating bills and broke split-by-item lines | fixed |
| 7 | medium | Changing currency with open balances mixed currencies in friends' totals | fixed: settle first; otherwise everything is relabelled |
| 8 | medium | Repeating payments and Impulse Guard purchases were stored in EUR whatever your currency was | fixed |
| 9 | medium | A blocked person could still send nudges | fixed |
| 10 | medium | Reminders ran once a day, so quiet hours, due dates and the weekly recap could be hours late | fixed: hourly |
| 11 | low | Closed groups still took new splits, bills and members through the API | fixed |
| 12 | low | "Make it repeat" accepted friend transfers and planned rows | fixed |
| 13 | low | A challenge invite could show a demo account's internal handle suffix | fixed |
| 14 | low | Friend codes came from a predictable random source | fixed |
| 15 | low | Buying a wishlist item marked it bought before the expense was saved | fixed, one transaction |
| 16 | medium | Six data hooks subscribed twice to "something changed", so every edit fetched the same data twice | fixed |
| 17 | medium | Setup, auto-save and goal purchases failed after 2 s when the database was busy | fixed: they wait up to 10 s |
| 18 | medium | On a computer the wishlist had no add button once it held items | fixed |
| 19 | low | In the demo, asking about a late debt or auto-savings used AI quota and could fail | fixed, ready answers |
| 20 | low | The balance, month ranges and monthly amounts were each worked out in two places | fixed, one helper each |
| 21 | high | "Try the demo" could answer with an error when several people opened it: every bulk insert was cached as a new statement on each pooled connection, until the database ran out of memory. Found by load-testing the live site on 25 Dec, which was unreliable for about 25 minutes while this was tracked down | fixed: no statements are kept behind the pooler (4 MB per connection, flat; before 11 MB and growing) |
| 23 | high | The demo sent several 400-row inserts at once, enough on their own to exhaust a 1 GB database server under load | changed: 100 rows at a time, three side by side (`server/src/lib/batch.ts`) |
| 24 | medium | Deleting an account failed if a friend deleted theirs at the same moment | fixed |
| 22 | medium | The local app opened up to 33 connections to the same small server | fixed: five |

## Screens and tasks

Structure: **Home** what do I have · **Activity** where did it go (history, repeating, budgets, reports) · **Friends** · **Future**
what's next (forecast, calendar, Future you, wishlist) · **Goals** goals, challenges, auto-save.

Taps from Home on a phone until you can do the job; typing and saving not counted. "After" is measured by `npm run smoke:taps`,
"before" is counted from the v2.2.0 source.

| Job | Before | After |
|---|---|---|
| Add an expense | 2 | 2 |
| Speak an expense | 2 | 2 (or hold +) |
| Split a bill | 2 | 2 |
| Write down a loan | 3 | 2 |
| See who owes me | 1 | 1 |
| Nudge a late friend | 1, then Nudge | 1, then Nudge |
| Settle up | 2 | 2 |
| Can I afford this? | 2 | 1 |
| Start a challenge | 3 | 2 |
| Set an auto-save rule | 3 | 2 |
| Last month's spending on food | 3 | 2 |
| Monthly PDF | 2, then the PDF button | 1, then the PDF button |
| Add a friend | 2 | 2 |
| Change currency | 2, then scroll and save | 2, saves on tap |
| Change theme | 1, then the switch | 1, then the switch |

## Accessibility

axe with the WCAG 2.2 AA rules, 30 screens and sheets × phone and desktop × dark and light: **63 serious elements before, 0 after**.
Fixed: light-theme contrast, names that didn't match their visible text, small close buttons, focus on each setup question.
Automated checks don't replace a session with a real screen reader, which hasn't been done.

## Performance

Lighthouse, phone, cold load, on production. One run each, so read a few points either way as noise.

| | Before | After |
|---|---|---|
| Landing | 97 | 99 |
| Home | 91 | 99 |
| Home blocking time | 293 ms | 0 ms |

Fourteen people opening the demo in quick waves: 112 requests, none failed, demo start 0.8 s in the middle and 2.3 s at worst. API reads
take a few milliseconds to a few dozen longer than before, the price of not running out of memory.

## Final checks on production

- After the last server change: the judge path on a phone (18 screens and the PDF) and a new account that skips the setup, picks a handle and
  adds @vireo.buddy, with no console errors; plus the friends, import, voice, report, onboarding and final scripts.
- Just before it, with the same screens: the other scripts, and the accessibility scan (120 of 120, 0 serious).
- Not covered: push on a real device, a real iPhone, a real screen reader.
