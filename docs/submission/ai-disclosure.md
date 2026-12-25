# AI disclosure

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
