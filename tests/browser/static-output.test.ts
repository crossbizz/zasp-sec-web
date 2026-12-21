import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { JSDOM } from 'jsdom';
import { expect, test } from 'vitest';

test('the static output links to real pages, anchors and assets', async () => {
  const out = 'dist';
  const files = new Set(await readdir(out, { recursive: true }));
  const pages = new Map<string, Set<string>>();
  const links: Array<{ from: string; target: URL }> = [];
  const site = 'https://www.zasp.dev';

  for (const file of files) {
    if (!file.endsWith('.html')) continue;
    // The standalone demo renders its own layout and navigation in the browser.
    if (file === 'demo/index.html') continue;
    const document = new JSDOM(await readFile(join(out, file), 'utf8')).window.document;
    expect(document.querySelectorAll('main h1'), file).toHaveLength(1);
    const route = '/' + file.replace(/index\.html$/, '');
    const canonical = document.querySelector('link[rel="canonical"]');
    if (document.querySelector('meta[name="robots"][content="noindex"]')) {
      expect(canonical, file).toBeNull();
    } else {
      expect(canonical?.getAttribute('href'), file).toBe(site + route);
    }
    pages.set(file, new Set([...document.querySelectorAll('[id]')].map(element => element.id)));
    for (const element of document.querySelectorAll('a[href], img[src], script[src], link[rel="stylesheet"]')) {
      const href = element.getAttribute('href') ?? element.getAttribute('src');
      if (!href) continue;
      const target = new URL(href, site + route);
      if (target.origin === site) links.push({ from: route, target });
    }
    document.defaultView?.close();
  }

  const missing = new Set<string>();
  for (const { from, target } of links) {
    const pathname = decodeURIComponent(target.pathname).slice(1);
    const file = target.pathname.endsWith('/') ? pathname + 'index.html' : pathname;
    const hash = decodeURIComponent(target.hash).slice(1);
    if (!files.has(file) || (hash && !pages.get(file)?.has(hash))) {
      missing.add(`${from} links to ${target.pathname}${target.hash}`);
    }
  }
  expect([...missing]).toEqual([]);

  const sitemap = await readFile(join(out, 'sitemap-0.xml'), 'utf8');
  expect(sitemap).toContain(`${site}/blog/`);
  expect(sitemap).toContain(`${site}/news/`);
  expect(sitemap).not.toContain(`${site}/thanks/`);
});
