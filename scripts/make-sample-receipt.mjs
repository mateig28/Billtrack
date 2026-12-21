// Renders a fictional supermarket receipt as a photo-like JPEG for the Snap demo.
// Usage: node scripts/make-sample-receipt.mjs  → client/public/demo/sample-receipt.jpg
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';

const items = [
  ['Oat milk 1L', 1, 1.89], ['Bananas 1kg', 1, 1.29], ['Pasta fusilli 500g', 2, 0.99], ['Tomato sauce', 1, 1.49],
  ['Greek yogurt 4x', 1, 2.39], ['Granola bar 6x', 1, 2.79], ['Apples 1kg', 1, 1.99], ['Sparkling water 6x', 1, 2.49],
  ['Toothpaste', 1, 1.85], ['Chocolate 100g', 2, 1.15],
];
const total = items.reduce((s, [, q, p]) => s + q * p, 0);
const d = new Date();
const date = `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${d.getFullYear()}`;
const rows = items.map(([n, q, p]) => `<tr><td>${q > 1 ? `${q} x ${p.toFixed(2)}<br>` : ''}${n}</td><td class="r">${(q * p).toFixed(2)}</td></tr>`).join('');

const html = `<!doctype html><html><head><style>
body{margin:0;width:900px;height:1200px;display:grid;place-items:center;
 background:radial-gradient(circle at 30% 20%,#8a7a68,#5b4f43 60%,#3f362e);font-family:'Courier New',monospace}
.paper{width:430px;padding:34px 32px 46px;background:linear-gradient(180deg,#fbf8f0,#f1ebdd);color:#2b2a27;
 transform:rotate(-3.5deg);box-shadow:0 30px 60px rgba(0,0,0,.45),0 6px 14px rgba(0,0,0,.3);font-size:17px;line-height:1.45;
 filter:contrast(.95) blur(.25px)}
h1{text-align:center;font-size:30px;margin:0;letter-spacing:3px}.c{text-align:center}.r{text-align:right;vertical-align:bottom}
table{width:100%;border-collapse:collapse;margin:14px 0}td{padding:3px 0;vertical-align:bottom}hr{border:0;border-top:2px dashed #8d887c;margin:12px 0}
.tot{font-size:24px;font-weight:bold}
</style></head><body><div class="paper">
<h1>FRESHMART</h1><div class="c">Fresh food, fair prices<br>12 Example Street · Store 041</div><hr>
<div>Date: ${date} &nbsp; Time: 17:42<br>Receipt no. 0041-2287</div><hr>
<table>${rows}</table><hr>
<table><tr class="tot"><td>TOTAL EUR</td><td class="r">${total.toFixed(2)}</td></tr>
<tr><td>Card ****4821</td><td class="r">${total.toFixed(2)}</td></tr></table><hr>
<div class="c">Thank you for shopping!<br>This receipt is fictional demo data.</div></div></body></html>`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 900, height: 1200 } });
await page.setContent(html);
await page.screenshot({ path: fileURLToPath(new URL('../client/public/demo/sample-receipt.jpg', import.meta.url)), type: 'jpeg', quality: 82 });
await browser.close();
console.log(`total ${total.toFixed(2)}`);
