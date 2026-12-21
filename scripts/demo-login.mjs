// Shared helper for Playwright scripts: start a fresh demo session and store the token.
// Usage: import { demoLogin } from './demo-login.mjs'; await demoLogin(page, baseUrl);
export async function demoLogin(page, baseUrl) {
  const res = await page.request.post(`${baseUrl}/api/demo/start`);
  if (!res.ok()) throw new Error(`demo/start failed: ${res.status()} ${await res.text()}`);
  const { token } = await res.json();
  await page.goto(`${baseUrl}/welcome`);
  await page.evaluate((t) => localStorage.setItem('vireo_token', t), token);
  return token;
}
