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
