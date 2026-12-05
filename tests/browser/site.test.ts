import { createServer, type Server } from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { extname, join } from 'node:path';
import { chromium, type Browser } from 'playwright';
import { afterAll, beforeAll, expect, test } from 'vitest';

const mimeTypes: Record<string, string> = {
  '.css': 'text/css',
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.xml': 'application/xml',
};
let server: Server;
let browser: Browser;
let origin: string;

beforeAll(async () => {
  expect(existsSync('dist/index.html'), 'Build the site before running Chromium checks').toBe(true);
  server = createServer(async (request, response) => {
    const url = new URL(request.url ?? '/', 'http://127.0.0.1');
    const path = url.pathname.endsWith('/') ? `${url.pathname}index.html` : url.pathname;
    try {
      const file = await readFile(join('dist', path));
      response.writeHead(200, { 'Content-Type': mimeTypes[extname(path)] ?? 'application/octet-stream' });
      response.end(file);
    } catch {
      response.writeHead(404);
      response.end();
    }
  });
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Could not start the static test server');
  origin = `http://127.0.0.1:${address.port}`;
  browser = await chromium.launch({ executablePath: process.env.ZASP_CHROMIUM_PATH || undefined });
});

afterAll(async () => {
  await browser?.close();
  if (server) await new Promise<void>(resolve => server.close(() => resolve()));
});

test('mobile navigation reaches the solutions and the homepage fits the screen', async () => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  try {
    const response = await page.goto(origin);
    expect(response?.ok()).toBe(true);
    await page.getByRole('heading', { level: 1, name: 'Secure your AI agents from code to cloud' }).waitFor();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
    const login = page.getByRole('link', { name: 'Log in', exact: true });
    await login.waitFor();
    expect(await login.getAttribute('href')).toBe('https://app.zasp.dev');
    await page.getByText('Menu', { exact: true }).click();
    const menu = page.getByRole('navigation', { name: 'Primary' });
    await menu.getByText('Solutions', { exact: true }).click();
    await menu.getByRole('link', { name: 'Use cases', exact: true }).click();
    await page.waitForURL('**/solutions/use-cases/');
    expect(await page.locator('main h1').count()).toBe(1);
  } finally {
    await page.close();
  }
});

test('the homepage sends the form and displays the response', async () => {
  const page = await browser.newPage();
  try {
    await page.route('**/api/waitlist', async route => {
      expect(route.request().method()).toBe('POST');
      const body = new URLSearchParams(route.request().postData() ?? '');
      expect(body.get('email')).toBe('reader@example.com');
      expect(body.get('source')).toBe('demo');
      await route.fulfill({ json: { message: 'Demo request received.' } });
    });
    await page.goto(`${origin}/#demo`);
    const form = page.locator('#demo form');
    await form.getByLabel('Work email').fill('reader@example.com');
    await form.getByRole('button', { name: 'Get a demo' }).click();
    await form.getByText('Demo request received.').waitFor();
  } finally {
    await page.close();
  }
});

test('the supplied homepage code tabs support keyboard selection', async () => {
  const page = await browser.newPage();
  try {
    await page.goto(`${origin}/#app`);
    const python = page.getByRole('tab', { name: 'Python' });
    const node = page.getByRole('tab', { name: 'Node.js' });
    await python.focus();
    await page.keyboard.press('ArrowRight');
    expect(await node.getAttribute('aria-selected')).toBe('true');
    expect(await page.getByRole('tabpanel').innerText()).toContain('npm install @zasp/firewall');
  } finally {
    await page.close();
  }
});
