import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, it } from 'vitest';

const root = path.resolve(__dirname, '../../..');

// The browser refuses the inline theme script if its hash isn't the one in the security headers.
it('allows the inline theme script in the content security policy', () => {
  const html = readFileSync(path.join(root, 'client/index.html'), 'utf8').replace(/\r\n/g, '\n');
  const script = /<script>([\s\S]*?)<\/script>/.exec(html)?.[1] ?? '';
  const hash = createHash('sha256').update(script).digest('base64');
  expect(readFileSync(path.join(root, 'vercel.json'), 'utf8')).toContain(`'sha256-${hash}'`);
});
