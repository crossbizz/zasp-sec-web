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

test('pricing aligns every plan with its desktop comparison column', async () => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  try {
    expect((await page.goto(`${origin}/pricing/`))?.ok()).toBe(true);
    const main = page.getByRole('main');
    const text = await main.innerText();
    expect(text).toMatch(/\$5,000\s*\/year/);
    expect(text).toMatch(/from\s+\$20,000\s*\/year/i);
    expect(text).toMatch(/annually per organization on shared SaaS/i);

    const comparison = main.getByRole('table', { name: 'Compare plans' });
    expect(await comparison.getByRole('columnheader').allTextContents())
      .toEqual(['Coverage', 'Free', 'Startup', 'Enterprise']);
    for (const plan of ['Free', 'Startup', 'Enterprise']) {
      const card = await main.getByRole('article', { name: plan }).boundingBox();
      const column = await comparison.getByRole('columnheader', { name: plan }).boundingBox();
      expect(card).not.toBeNull();
      expect(column).not.toBeNull();
      expect(Math.abs(card!.x - column!.x)).toBeLessThan(2);
      expect(Math.abs(card!.width - column!.width)).toBeLessThan(2);
    }
    const discovery = comparison.getByRole('row').filter({
      has: page.getByRole('rowheader', { name: 'Discovery' }),
    });
    expect(await discovery.innerText()).toContain('5 active connections');
    expect(await discovery.innerText()).toContain('20 active connections');
    const team = comparison.getByRole('row').filter({
      has: page.getByRole('rowheader', { name: 'Team scope' }),
    });
    expect(await team.innerText()).toContain('1 workspace, 3 environments');
    expect(await team.innerText()).toContain('3 workspaces, 9 environments');
    expect(await team.innerText()).toMatch(/corporate SSO.*live sign-in test/i);
  } finally {
    await page.close();
  }
});

test('the mobile plan picker exposes the complete selected column without side scrolling', async () => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  try {
    await page.goto(`${origin}/pricing/`);
    const main = page.getByRole('main');
    await main.getByRole('link', { name: 'Compare plans' }).click();
    await page.waitForURL('**/#compare-plans');
    const picker = main.getByLabel('Plan', { exact: true });
    const comparison = main.getByRole('table', { name: 'Compare plans' });
    expect(await picker.inputValue()).toBe('startup');
    expect(await comparison.getByRole('columnheader').allTextContents()).toEqual(['Coverage', 'Startup']);
    await picker.selectOption('enterprise');
    expect(await comparison.getByRole('columnheader').allTextContents()).toEqual(['Coverage', 'Enterprise']);
    expect(await comparison.innerText()).toMatch(/20 active connections/);
    expect(await comparison.innerText()).not.toMatch(/5 active connections/);
    await picker.selectOption('free');
    expect(await comparison.getByRole('columnheader').allTextContents()).toEqual(['Coverage', 'Free']);
    expect(await comparison.innerText()).toContain('Local CLI');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
    const dimensions = await main.getByRole('region', { name: 'Plan limits' })
      .evaluate(element => ({ width: element.clientWidth, scrollWidth: element.scrollWidth }));
    expect(dimensions.scrollWidth).toBe(dimensions.width);
  } finally {
    await page.close();
  }
});

test('each pricing action carries its plan into the early-access form', async () => {
  const page = await browser.newPage();
  const plans = [
    { slug: 'free', name: 'Free', action: 'Join the free waitlist' },
    { slug: 'startup', name: 'Startup', action: 'Request Startup access' },
    { slug: 'enterprise', name: 'Enterprise', action: 'Request Enterprise access' },
  ];
  try {
    const main = page.getByRole('main');
    for (const plan of plans) {
      await page.goto(`${origin}/pricing/`);
      await main.getByRole('article', { name: plan.name }).getByRole('link', { name: plan.action }).click();
      await page.waitForURL(url => url.pathname === '/early-access/' && url.searchParams.get('plan') === plan.slug);
      await main.getByRole('heading', { name: `${plan.name} early access`, level: 1 }).waitFor();
      expect(await main.getByLabel('Which plan are you considering?').inputValue()).toBe(plan.slug);
      expect(await main.getByRole('link', { name: 'Back to pricing' }).getAttribute('href')).toBe('/pricing/');
      expect(await main.getByRole('button', { name: plan.action }).isVisible()).toBe(true);
    }

    await page.route('**/api/waitlist', async route => {
      expect(route.request().method()).toBe('POST');
      const body = new URLSearchParams(route.request().postData() ?? '');
      expect(body.get('source')).toBe('early-access');
      expect(body.get('interest')).toBe('startup');
      await route.fulfill({ json: { message: "You're on the early-access list." } });
    });
    const plan = main.getByLabel('Which plan are you considering?');
    await plan.selectOption('startup');
    await main.getByRole('heading', { name: 'Startup early access', level: 1 }).waitFor();
    await main.getByLabel('Work email').fill('reader@example.com');
    await main.getByRole('button', { name: 'Request Startup access' }).click();
    await expect.poll(() => main.getByRole('status').innerText()).toBe("You're on the early-access list.");
    expect(await plan.inputValue()).toBe('startup');
  } finally {
    await page.close();
  }
});
