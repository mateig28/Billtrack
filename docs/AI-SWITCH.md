# AI kill switch

`AI_LIVE` is an environment variable on Vercel (production). It takes effect with the next deployment.

**Now: on** (since 24 December 2026).

- `off`: no request goes to Gemini. Typed questions to Future You and Snap say the AI helper is offline, import falls back to simple rules and picking columns by hand, and "Roast me again" uses the hand-written lines.
- `on` (or not set): live AI as usual.

The demo's ready answers (the five suggested questions, the first roasts, the sample statement and receipt) and everything that isn't AI work either way.

## Turn it back on

Easiest: ask Claude Code *"Set AI_LIVE=on on Vercel production, redeploy, and check that a typed question gets an answer."*

By hand, on the Vercel website:

1. Open the `billtrack` project, then **Settings** → **Environment Variables**.
2. Find `AI_LIVE`, open its **⋯** menu, choose **Edit**, change the value to `on` and save.
3. Go to **Deployments**, open the **⋯** menu of the top (current production) deployment, choose **Redeploy** and confirm.
4. When it says **Ready**, open the demo and type your own question to Future You. A real answer means the AI is back.

From a terminal, in the project folder:

```bash
vercel env rm AI_LIVE production --yes
printf on | vercel env add AI_LIVE production
vercel redeploy https://billtrack-ten.vercel.app
```

To switch it off again, do the same with `off`.
