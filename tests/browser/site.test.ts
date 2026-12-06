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
    expect(await page.getByRole('heading', { level: 1 }).innerText())
      .toBe('Find the security risks in the AI agents your teams build and use.');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
    const useCases = page.getByRole('region', { name: 'Where do you want to start?' });
    expect(await useCases.getByRole('link', { name: 'Coding-agent skills' }).getAttribute('href'))
      .toBe('/solutions/use-cases/coding-agent-skills/');
    expect(await useCases.getByRole('link', { name: 'Runtime protection' }).getAttribute('href'))
      .toBe('/solutions/use-cases/runtime-protection/');
    const login = page.getByRole('link', { name: 'Log in', exact: true });
    await login.waitFor();
    expect(await login.getAttribute('href')).toBe('https://app.zasp.dev');
    await page.getByText('Menu', { exact: true }).click();
    const menu = page.getByRole('navigation', { name: 'Primary' });
    await menu.getByText('Use cases', { exact: true }).click();
    await menu.getByRole('link', { name: 'Use cases overview', exact: true }).click();
    await page.waitForURL('**/solutions/use-cases/');
    expect(await page.locator('main h1').count()).toBe(1);
  } finally {
    await page.close();
  }
});

test.each([
  { path: '/', source: 'homepage', useCase: 'agent-discovery', initial: '' },
  { path: '/solutions/use-cases/coding-agent-skills/', source: 'coding-agent-skills', useCase: 'coding-agent-skills', initial: 'coding-agent-skills' },
  { path: '/solutions/use-cases/runtime-protection/', source: 'runtime-protection', useCase: 'runtime-protection', initial: 'runtime-protection' },
])('the exposure review form at $path submits the workflow and campaign', async ({ path, source, useCase, initial }) => {
  const page = await browser.newPage();
  try {
    await page.route('**/api/exposure-review', async route => {
      expect(route.request().method()).toBe('POST');
      const body = new URLSearchParams(route.request().postData() ?? '');
      expect(body.get('email')).toBe('reader@example.com');
      expect(body.get('source')).toBe(source);
      expect(body.get('useCase')).toBe(useCase);
      expect(body.get('campaign')).toBe('december-outreach');
      await route.fulfill({ json: { message: 'We received your exposure review request.' } });
    });
    const startPath = source === 'coding-agent-skills' ? '/' : path;
    expect((await page.goto(`${origin}${startPath}?utm_campaign=december-outreach`))?.ok()).toBe(true);
    if (startPath !== path) {
      const useCases = page.getByRole('region', { name: 'Where do you want to start?' });
      await useCases.getByRole('link', { name: 'Coding-agent skills' }).click();
      await page.waitForURL(url => url.pathname === path);
    }
    const callToAction = page.getByRole('main').getByRole('link', { name: 'Request an exposure review', exact: true }).first();
    expect(await callToAction.count()).toBe(1);
    await callToAction.click();
    await page.waitForURL(url => url.hash === '#exposure-review');
    const form = page.locator('#exposure-review form');
    const workflow = form.getByLabel('What should we review?');
    expect(await workflow.inputValue()).toBe(initial);
    if (!initial) await workflow.selectOption(useCase);
    await form.getByLabel('Work email').fill('reader@example.com');
    await form.getByRole('button', { name: 'Request an exposure review' }).click();
    await form.getByText('We received your exposure review request.').waitFor();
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

test('pricing shows the annual terms, plan limits, and the matching inquiry links', async () => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  try {
    expect((await page.goto(`${origin}/pricing/`))?.ok()).toBe(true);
    const main = page.getByRole('main');
    const text = await main.innerText();
    expect(text).toMatch(/\$5,000\s*(?:\/|per\s+)year/i);
    expect(text).toMatch(/from\s+\$20,000\s*(?:\/|per\s+)year/i);
    expect(text).toMatch(/per organization/i);
    expect(text).toMatch(/shared SaaS/i);

    const comparison = main.getByRole('table', { name: 'Compare plans' });
    expect(await comparison.getByRole('columnheader').allTextContents())
      .toEqual(['Coverage', 'Free', 'Startup', 'Enterprise']);
    const discovery = comparison.getByRole('row').filter({ has: page.getByRole('rowheader', { name: 'Discovery' }) });
    const discoveryText = await discovery.innerText();
    expect(discoveryText).toContain('5 active connections');
    expect(discoveryText).toContain('20 active connections');
    const team = comparison.getByRole('row').filter({ has: page.getByRole('rowheader', { name: 'Team scope' }) });
    const teamText = await team.innerText();
    expect(teamText).toContain('1 workspace, 3 environments');
    expect(teamText).toContain('3 workspaces, 9 environments');
    expect(teamText).toMatch(/corporate SSO.*live sign-in test/i);

    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
    for (const plan of ['free', 'startup', 'enterprise']) {
      expect(await main.locator(`a[href="/early-access/?plan=${plan}"]`).count()).toBe(1);
    }
    await main.locator('a[href="/early-access/?plan=enterprise"]').click();
    await page.waitForURL(url => url.pathname === '/early-access/' && url.searchParams.get('plan') === 'enterprise');
    const selectedPlan = main.getByLabel('Which plan are you considering?');
    await expect.poll(() => selectedPlan.inputValue()).toBe('enterprise');
  } finally {
    await page.close();
  }
});
