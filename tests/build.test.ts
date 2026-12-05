import { readFile } from 'node:fs/promises';
import { expect, test } from 'vitest';

test('the Astro configuration builds a static site for the production domain', async () => {
  const source = await readFile('astro.config.mjs', 'utf8');
  expect(source).toMatch(/output:\s*['"]static['"]/);
  expect(source).toContain('https://www.zasp.dev');
});
