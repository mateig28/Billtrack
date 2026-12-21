#!/usr/bin/env node
// Generates favicons, PWA icons and the Open Graph image for Vireo from the
// brand SVGs in brand/. Run from the repo root: `npm run icons`.
//
// Rendering is done with Playwright (Chromium) because it handles the SVG
// gradients and the self-hosted Fraunces font far better than librsvg; sharp
// then flattens and compresses the PNGs.

import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { chromium } from 'playwright';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const brand = (f) => path.join(root, 'brand', f);
const out = (f) => path.join(root, 'client', 'public', f);

const BG = '#07120D';
const TEXT = '#F4F1E8';
const TEXT_2 = '#A9BBAF';

/** Strip XML metadata (the C2PA manifest is ~25 KB of base64 we don't need). */
const clean = (svg) =>
  svg
    .replace(/<metadata[\s\S]*?<\/metadata>/g, '')
    .replace(/\s*xmlns:c2pa="[^"]*"/g, '')
    .trim();

const loadSvg = async (f) => clean(await readFile(brand(f), 'utf8'));

/** Give every gradient id a unique suffix so several inline SVGs can share a page. */
const scopeIds = (svg, suffix) =>
  svg.replace(/id="([^"]+)"/g, `id="$1-${suffix}"`).replace(/url\(#([^)]+)\)/g, `url(#$1-${suffix})`);

/** Inline a self-hosted font as a data URL (about:blank pages can't load file:// URLs). */
const fontCache = new Map();
const fontUrl = (pkg, file) => fontCache.get(`${pkg}/${file}`);
const loadFont = async (pkg, file) => {
  const buf = await readFile(path.join(root, 'client', 'node_modules', '@fontsource-variable', pkg, 'files', file));
  fontCache.set(`${pkg}/${file}`, `data:font/woff2;base64,${buf.toString('base64')}`);
};

async function main() {
  await mkdir(path.join(root, 'client', 'public'), { recursive: true });

  await loadFont('fraunces', 'fraunces-latin-full-normal.woff2');
  await loadFont('fraunces', 'fraunces-latin-full-italic.woff2');
  await loadFont('inter', 'inter-latin-wght-normal.woff2');

  const icon = await loadSvg('vireo-icon-dark.svg');
  const mark = await loadSvg('vireo-mark-dark.svg');
  const stacked = await loadSvg('vireo-logo-stacked-dark.svg');

  // favicon.svg: a small-size variant of the app icon — the mark is cropped
  // tighter and its strokes thickened so it stays legible at 16–32 px, on a
  // #07120D rounded square that reads on both light and dark browser tabs.
  const markInner = mark.replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '');
  const markViewBox = mark.match(/viewBox="([^"]+)"/)[1];
  const favicon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">`
    + `<rect width="64" height="64" rx="14" fill="${BG}"/>`
    + `<svg x="6" y="6" width="52" height="52" viewBox="${markViewBox}" preserveAspectRatio="xMidYMid meet">`
    + markInner.replace(/<path /g, '<path stroke="url(#gm)" stroke-width="9" stroke-linejoin="round" ')
    + `</svg></svg>`;
  await writeFile(out('favicon.svg'), favicon + '\n');

  const browser = await chromium.launch();
  const page = await browser.newPage({ deviceScaleFactor: 1 });

  /** Render an HTML body at width×height and return a PNG buffer. */
  const render = async (width, height, body, { transparent = false } = {}) => {
    await page.setViewportSize({ width, height });
    await page.setContent(
      `<!doctype html><html><head><style>
        @font-face { font-family: 'Fraunces'; src: url('${fontUrl('fraunces', 'fraunces-latin-full-normal.woff2')}') format('woff2'); font-weight: 100 900; font-style: normal; }
        @font-face { font-family: 'Fraunces'; src: url('${fontUrl('fraunces', 'fraunces-latin-full-italic.woff2')}') format('woff2'); font-weight: 100 900; font-style: italic; }
        @font-face { font-family: 'Inter'; src: url('${fontUrl('inter', 'inter-latin-wght-normal.woff2')}') format('woff2'); font-weight: 100 900; }
        html, body { margin: 0; padding: 0; width: ${width}px; height: ${height}px; overflow: hidden; background: ${transparent ? 'transparent' : BG}; }
        svg { display: block; }
      </style></head><body>${body}</body></html>`,
      { waitUntil: 'load' },
    );
    await page.evaluate(() => document.fonts.ready);
    return page.screenshot({ type: 'png', omitBackground: transparent, clip: { x: 0, y: 0, width, height } });
  };

  const iconAt = (size, { transparent = true } = {}) =>
    render(size, size, `<div style="width:${size}px;height:${size}px">${icon.replace('<svg ', `<svg width="${size}" height="${size}" `)}</div>`, { transparent });

  const png = (buf) => sharp(buf).png({ compressionLevel: 9, palette: true, quality: 90, effort: 10 });

  // Rounded-square icons (transparent corners are fine for browsers / PWA "any").
  await png(await iconAt(192)).toFile(out('icon-192.png'));
  await png(await iconAt(512)).toFile(out('icon-512.png'));

  // apple-touch-icon: iOS applies its own mask and dislikes transparency, so
  // render the mark on a full-bleed square (no rounded corners).
  const appleSize = 180;
  const markSize = Math.round(appleSize * 0.66);
  const fullBleed = (size, markPct) => {
    const w = Math.round(size * markPct);
    return render(
      size,
      size,
      `<div style="width:${size}px;height:${size}px;display:flex;align-items:center;justify-content:center;background:${BG}">
        ${mark.replace('<svg ', `<svg width="${w}" style="height:auto" `)}
      </div>`,
    );
  };
  await png(await fullBleed(appleSize, markSize / appleSize)).flatten({ background: BG }).toFile(out('apple-touch-icon.png'));

  // Maskable: mark at ~60% so it survives a circular safe zone (80% diameter).
  await png(await fullBleed(512, 0.6)).flatten({ background: BG }).toFile(out('maskable-512.png'));

  // favicon.ico: a single 32×32 PNG wrapped in an ICO container.
  const ico32 = await sharp(await render(32, 32, favicon.replace('<svg ', '<svg width="32" height="32" '), { transparent: true })).png({ compressionLevel: 9 }).toBuffer();
  const header = Buffer.alloc(6 + 16);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type: icon
  header.writeUInt16LE(1, 4); // image count
  header.writeUInt8(32, 6); // width
  header.writeUInt8(32, 7); // height
  header.writeUInt8(0, 8); // palette colors
  header.writeUInt8(0, 9); // reserved
  header.writeUInt16LE(1, 10); // color planes
  header.writeUInt16LE(32, 12); // bits per pixel
  header.writeUInt32LE(ico32.length, 14); // image size
  header.writeUInt32LE(22, 18); // image offset
  await writeFile(out('favicon.ico'), Buffer.concat([header, ico32]));

  // Open Graph image 1200×630.
  const og = await render(
    1200,
    630,
    `<div style="position:relative;width:1200px;height:630px;background:
        radial-gradient(900px 520px at 22% 38%, rgba(47,143,95,0.10), transparent 70%), ${BG};
        display:flex;align-items:center;justify-content:center;gap:88px;box-sizing:border-box;padding:0 96px">
      <div style="flex:none">${scopeIds(stacked, 'og').replace('<svg ', '<svg width="300" style="height:auto" ')}</div>
      <div style="width:1px;height:220px;background:${TEXT_2};opacity:0.25;flex:none"></div>
      <div style="flex:1;max-width:560px">
        <div style="font-family:'Fraunces',Georgia,serif;font-weight:400;font-size:64px;line-height:1.08;letter-spacing:-0.01em;color:${TEXT}">
          Money that grows<br><em style="font-style:italic">with you.</em>
        </div>
        <div style="margin-top:28px;font-family:'Inter',system-ui,sans-serif;font-size:24px;line-height:1.45;color:${TEXT_2}">
          Your spending, logged for you.<br>Where it&rsquo;s heading, at a glance.
        </div>
      </div>
    </div>`,
  );
  await sharp(og).png({ compressionLevel: 9, palette: true, quality: 92, effort: 10 }).toFile(out('og-image.png'));

  await browser.close();
  console.log('Icons written to client/public/');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
