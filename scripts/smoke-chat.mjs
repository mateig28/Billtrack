// One chat, everywhere: asks Future You from Home, a wishlist item, "Can I afford it?", an insight and a goal,
// and checks that it is one conversation and that the demo answers every one of them without the AI.
// Usage: BASE_URL=http://localhost:5173 node scripts/smoke-chat.mjs   (screenshots: docs/screenshots/chat/)
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { demoLogin } from './demo-login.mjs';

const base = (process.env.BASE_URL ?? 'http://localhost:5173').replace(/\/$/, '');
const outDir = fileURLToPath(new URL('../docs/screenshots/chat/', import.meta.url));
mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch();
const problems = [];

// The server allows 8 questions a minute, so only the first view sends; the others check that the question is filled in.
const VIEWS = [['dark', 375, true], ['light', 1280, false], ['light', 375, false], ['dark', 1280, false]];

await Promise.all(
  VIEWS.map(async ([theme, width, sends]) => {
    const tag = `${theme}-${width}`;
    const check = (ok, what) => {
      console.log(`${ok ? '  ok ' : 'FAIL '} ${tag}: ${what}`);
      if (!ok) problems.push(`${tag}: ${what}`);
    };
    const context = await browser.newContext({ viewport: { width, height: width < 600 ? 812 : 900 } });
    await context.addInitScript((t) => localStorage.setItem('vireo-theme', t), theme);
    const page = await context.newPage();
    page.on('console', (m) => m.type() === 'error' && check(false, `console: ${m.text()}`));
    page.on('pageerror', (e) => check(false, `pageerror: ${e.message}`));
    const go = (path) => page.goto(`${base}${path}`, { waitUntil: 'networkidle' });
    const shot = async (name) => {
      await page.waitForTimeout(400);
      await page.screenshot({ path: `${outDir}${name}-${tag}.png` });
    };
    const chat = page.getByRole('dialog');
    const input = chat.getByLabel('Your question for Future You');
    const asked = [];

    /** Opens the chat with `click`, checks the filled-in question, sends it if this view does. */
    const entry = async (name, expected, click) => {
      try {
        await click();
        await input.waitFor();
        const question = await input.inputValue();
        check(expected.test(question), `${name} fills in the question (${question})`);
        if (sends) {
          const [res] = await Promise.all([
            page.waitForResponse((r) => r.url().endsWith('/api/chat') && r.request().method() === 'POST', { timeout: 60_000 }),
            chat.getByRole('button', { name: 'Send' }).click(),
          ]);
          check(res.headers()['x-demo-source'] === 'ready', `${name} has a ready answer`);
          const answer = (await res.json()).messages?.[1]?.content ?? '';
          check(answer.length > 40 && !/[{}]|NaN|undefined/.test(answer), `${name}: ${answer}`);
          asked.push(question);
        }
        await shot(name.replace(/\W+/g, '-'));
        await chat.getByRole('button', { name: 'Close chat' }).click();
        await chat.waitFor({ state: 'detached' });
      } catch (err) {
        check(false, `${name}: ${err.message.split('\n')[0]}`);
        await shot(`fail-${name.replace(/\W+/g, '-')}`);
      }
    };

    try {
      await demoLogin(page, base);
      await go('/');
      const card = page.getByRole('region', { name: 'Ask Future You' });
      check((await card.getByRole('listitem').count()) === 3, 'Home shows three suggested questions');
      const [weekBox, cardBox] = await Promise.all([page.locator('[data-home-card="upcoming"]').boundingBox(), card.boundingBox()]);
      check(cardBox.y >= weekBox.y + weekBox.height && cardBox.y - weekBox.y - weekBox.height < 40, 'the chat card sits right under the next 7 days');
      await shot('home');
      if (sends) {
        const [res] = await Promise.all([
          page.waitForResponse((r) => r.url().endsWith('/api/chat') && r.request().method() === 'POST'),
          card.getByRole('button', { name: "What's my biggest money leak?" }).click(),
        ]);
        check(res.headers()['x-demo-source'] === 'ready', 'a Home chip has a ready answer');
        await chat.getByText(/Still food delivery/).first().waitFor();
        asked.push("What's my biggest money leak?");
        await shot('home-answer');
      } else {
        await card.getByRole('button', { name: 'Ask', exact: true }).click();
        await chat.getByText(/Hey. It's you/).waitFor();
      }
      await page.waitForTimeout(500); // let the slide-in finish
      const box = await chat.boundingBox();
      check(width < 1024 ? box.width === width : box.x > width / 2 && box.x + box.width === width, width < 1024 ? 'the chat fills the phone' : 'the chat is a panel on the right');
      if (width >= 1024) {
        await page.getByRole('link', { name: 'Goals', exact: true }).first().click();
        await page.waitForURL(/goals/);
        check(await chat.isVisible(), 'the panel stays open while the page changes');
        await go('/');
      } else {
        await chat.getByRole('button', { name: 'Close chat' }).click();
      }
    } catch (err) {
      check(false, `home: ${err.message.split('\n')[0]}`);
      await shot('fail-home');
    }

    await go('/');
    await entry('insight', /^“.+”: what should I do about it\?$/, () => page.getByRole('button', { name: /^Ask Future You about:/ }).nth(1).click());
    await go('/wishlist');
    await entry('wishlist', /^Should I buy “Air Max sneakers” for €129\?$/, () =>
      page.getByRole('article', { name: 'Air Max sneakers' }).getByRole('button', { name: 'Ask Future You about this' }).click(),
    );
    await go('/future?tab=forecast');
    await page.getByLabel('Price').fill('50');
    await page.getByLabel(/What is it/).fill('Headphones');
    await page.getByRole('button', { name: 'Check it' }).click();
    await entry('afford', /^Is “Headphones” for €50 worth it right now\?$/, () => page.getByRole('button', { name: 'Ask Future You about this' }).click());
    await go('/goals');
    await entry('goal', /^How do I reach my “Laptop” goal sooner\?$/, () => page.getByRole('article', { name: 'Laptop goal' }).getByRole('button', { name: /get there sooner/ }).click());

    try {
      await go('/future?tab=you');
      check((await page.getByRole('region', { name: 'Conversation' }).count()) === 0, 'the Future tab has no embedded chat');
      await page.getByRole('button', { name: 'Talk to Future You' }).click();
      await chat.waitFor();
      if (sends) {
        await chat.getByText(asked[0]).first().waitFor();
        const text = await chat.innerText();
        check(asked.length === 5 && asked.every((q) => text.includes(q)), 'the same conversation is there, whichever way it was opened');
      }
      await shot('future');
    } catch (err) {
      check(false, `future: ${err.message.split('\n')[0]}`);
      await shot('fail-future');
    }
    await context.close();
  }),
);

await browser.close();
if (problems.length) {
  console.log(`\n${problems.length} problem(s)`);
  process.exit(1);
}
console.log('\nOK → docs/screenshots/chat/');
