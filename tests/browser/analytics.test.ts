import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { chromium, type Browser, type Request } from 'playwright';
import { afterAll, beforeAll, expect, test } from 'vitest';

const website = 'https://www.zasp.dev';
const analytics = 'https://us.i.posthog.com';
const proxyPath = '/edge/events';
const flag = 'zasp-homepage-copy';
const baseline = 'Find security risks in your AI agents.';
const mime: Record<string, string> = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
};

let browser: Browser;

beforeAll(async () => {
  browser = await chromium.launch({ executablePath: process.env.ZASP_CHROMIUM_PATH || undefined });
});

afterAll(async () => { await browser?.close(); });

function requestData(request: Request) {
  const bytes = request.postDataBuffer();
  if (!bytes) return {};
  if (bytes[0] === 0x1f && bytes[1] === 0x8b) return JSON.parse(gunzipSync(bytes).toString('utf8'));
  if (new URL(request.url()).searchParams.get('compression') === 'base64') {
    const data = bytes.toString('utf8');
    const encoded = data.startsWith('data=') ? new URLSearchParams(data).get('data') ?? '' : data;
    return JSON.parse(Buffer.from(encoded, 'base64').toString('utf8'));
  }
  return request.postDataJSON();
}

async function openPage(variant: string, payload?: unknown) {
  // Keep the production bot filter enabled while exercising normal browser captures.
  const page = await browser.newPage({
    userAgent: `Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${browser.version()} Safari/537.36`,
  });
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { value: false });
    // Chrome Headless Shell still advertises a HeadlessChrome client-hint brand.
    Object.defineProperty(navigator, 'userAgentData', { value: undefined });
  });
  const events: { event: string; properties: Record<string, unknown> }[] = [];
  const flagRequests: Record<string, unknown>[] = [];
  const postHogRequests: string[] = [];
  const configRequests: string[] = [];
  await page.context().route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin === website && url.pathname.startsWith(proxyPath + '/')) {
      postHogRequests.push(url.pathname);
      const endpoint = url.pathname.slice(proxyPath.length);
      if (endpoint.startsWith('/flags/')) {
        flagRequests.push(requestData(route.request()));
        return route.fulfill({
          json: {
            featureFlags: { [flag]: variant },
            featureFlagPayloads: payload === undefined ? {} : { [flag]: JSON.stringify(payload) },
          },
        });
      }
      if (endpoint.startsWith('/array/')) return route.fulfill({ json: { hasFeatureFlags: true } });
      if (route.request().method() === 'POST') {
        const data = requestData(route.request());
        events.push(...(Array.isArray(data.batch) ? data.batch : [data]));
      }
      return route.fulfill({ json: { status: 1 } });
    }
    if (url.origin !== website && url.hostname !== 'localhost') return route.abort();
    if (url.pathname === '/analytics-config.json') {
      configRequests.push(url.origin);
      return route.fulfill({ json: { projectKey: 'phc_browser_test', host: analytics } });
    }
    if (url.pathname.startsWith('/api/')) {
      const successful = !route.request().postData()?.includes('failed%40');
      return route.fulfill({ status: successful ? 200 : 400, json: { message: successful ? 'Received.' : 'Try again.' } });
    }
    const pathname = url.pathname.endsWith('/') ? url.pathname + 'index.html' : url.pathname;
    const body = await readFile(join('dist', pathname)).catch(() => undefined);
    return body
      ? route.fulfill({ body, contentType: mime[extname(pathname)] ?? 'application/octet-stream' })
      : route.fulfill({ status: 404 });
  });
  return { page, configRequests, flagRequests, postHogRequests, events };
}

test('the site honors consent before tracking and when cookie settings change', async () => {
  const { page, postHogRequests, events } = await openPage('control');
  try {
    await page.goto(website);
    const preferences = page.getByRole('region', { name: 'Analytics cookies' });
    await preferences.waitFor({ timeout: 3_000 });
    expect(await page.context().cookies()).toEqual([]);
    expect(postHogRequests).toEqual([]);
    await preferences.getByRole('button', { name: 'Decline analytics cookies' }).click();
    await preferences.waitFor({ state: 'hidden' });

    await page.goto(`${website}/early-access/?plan=startup`);
    const access = page.locator('main form');
    await access.getByLabel('Work email').fill('signup@example.com');
    await access.getByRole('button', { name: 'Request Startup access' }).click();
    await access.getByText('Received.').waitFor();
    expect(await preferences.isVisible()).toBe(false);
    expect(postHogRequests).toEqual([]);

    const settings = page.getByRole('button', { name: 'Cookie settings' });
    await settings.click();
    await preferences.getByRole('button', { name: 'Accept analytics cookies' }).click();
    await expect.poll(() => events.filter(event => event.event === '$pageview').length, { timeout: 6_000 }).toBe(1);
    const pageview = events.find(event => event.event === '$pageview');
    expect(pageview?.properties).toMatchObject({ $current_url: `${website}/early-access/`, $geoip_disable: false });
    expect(pageview?.properties.distinct_id).not.toBe('$posthog_cookieless');
    expect((await page.context().cookies()).filter(cookie => cookie.name.startsWith('ph_'))).toEqual([
      expect.objectContaining({ domain: 'www.zasp.dev', secure: true }),
    ]);
    expect(events.some(event => event.event === 'early_access_submitted')).toBe(false);

    await settings.click();
    await preferences.getByRole('button', { name: 'Decline analytics cookies' }).click();
    await expect.poll(async () => (await page.context().cookies()).filter(cookie => cookie.name.startsWith('ph_'))).toEqual([]);
    const captured = events.length;
    await page.reload();
    await page.getByRole('button', { name: 'Cookie settings' }).waitFor();
    expect(await preferences.isVisible()).toBe(false);
    expect(events).toHaveLength(captured);
  } finally {
    await page.close();
  }
});

test('the homepage applies a valid copy variant for a visitor who accepted analytics', async () => {
  const { page, configRequests, flagRequests, events } = await openPage('skills-first', {
    headline: 'Review the skills your agents use.',
    cta: 'Review one workflow',
  });
  try {
    await page.addInitScript(() => localStorage.setItem('zasp-website-analytics-choice', 'accepted'));
    await page.goto(website);
    await page.getByRole('heading', { level: 1, name: 'Review the skills your agents use.' }).waitFor({ timeout: 4_000 });
    const main = page.getByRole('main');
    expect(await main.getByText('AI SPM', { exact: true }).isVisible()).toBe(true);
    expect(await main.getByText('AI security posture management', { exact: true }).isVisible()).toBe(true);
    const link = main.getByRole('link', { name: 'Review one workflow' });
    expect(await link.getAttribute('href')).toBe('#exposure-review');
    expect(await link.locator('svg').count()).toBe(1);
    await link.click();
    await expect.poll(() => events.some(event => event.event === 'homepage_review_clicked'), { timeout: 6_000 }).toBe(true);
    expect(configRequests).toEqual([website]);
    expect(flagRequests).toEqual([expect.objectContaining({ distinct_id: expect.any(String), flag_keys: [flag] })]);
    expect(flagRequests[0].distinct_id).not.toBe('$posthog_cookieless');
    expect(events.filter(event => event.event === '$feature_flag_called')).toHaveLength(1);
  } finally {
    await page.close();
  }
});

test('an accepted visit captures page exits and Web Vitals without URL or element data', async () => {
  const { page, events } = await openPage('control');
  try {
    await page.goto(`${website}/pricing/?q=private-value#private-fragment`);
    await page.getByRole('button', { name: 'Accept analytics cookies' }).click();
    await expect.poll(() => events.find(event => event.event === '$pageview'), { timeout: 6_000 }).toBeDefined();

    const pageview = events.find(event => event.event === '$pageview');
    expect(pageview?.properties.$lib_custom_api_host).toBe(`${website}${proxyPath}`);
    await expect.poll(() => events.find(event => event.event === '$web_vitals'), { timeout: 8_000 }).toBeDefined();
    // Drive the SDK's unload handler while keeping the test page attached to the route interceptor.
    await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide')));
    await expect.poll(() => events.find(event => event.event === '$pageleave'), { timeout: 6_000 }).toBeDefined();

    const pageleave = events.find(event => event.event === '$pageleave');
    expect(pageleave?.properties).toMatchObject({
      $current_url: `${website}/pricing/`,
      $prev_pageview_id: pageview?.properties.$pageview_id,
      $prev_pageview_duration: expect.any(Number),
    });
    const vitals = events.find(event => event.event === '$web_vitals');
    expect(vitals?.properties).toMatchObject({
      $current_url: `${website}/pricing/`,
      $web_vitals_FCP_value: expect.any(Number),
      $web_vitals_FCP_event: expect.objectContaining({ $current_url: `${website}/pricing/` }),
    });
    expect(JSON.stringify([pageleave, vitals])).not.toMatch(/private-value|private-fragment|"attribution"|"entries"/);
  } finally {
    await page.close();
  }
});

test('invalid copy stays in the static control without an exposure event', async () => {
  const { page, flagRequests, events } = await openPage('invalid', { cta: '<strong>Injected copy</strong>' });
  try {
    await page.addInitScript(() => localStorage.setItem('zasp-website-analytics-choice', 'accepted'));
    await page.goto(website);
    await expect.poll(() => flagRequests.length).toBe(1);
    await page.getByRole('heading', { level: 1, name: baseline }).waitFor();
    await expect.poll(() => events.some(event => event.event === '$pageview'), { timeout: 6_000 }).toBe(true);
    expect(events.some(event => event.event === '$feature_flag_called')).toBe(false);
  } finally {
    await page.close();
  }
});

test('successful forms send only the approved classifications', async () => {
  const { page, flagRequests, events } = await openPage('control');
  try {
    await page.goto(`${website}/solutions/use-cases/runtime-protection/?utm_campaign=private-campaign`);
    await page.getByRole('button', { name: 'Accept analytics cookies' }).click();
    const review = page.locator('#exposure-review form');
    const email = review.getByLabel('Work email');
    await email.fill('failed@example.com');
    await review.getByRole('button', { name: 'Request an exposure review' }).click();
    await review.getByText('Try again.').waitFor();
    await email.fill('reviewer@example.com');
    await review.getByRole('button', { name: 'Request an exposure review' }).click();
    await review.getByText('Received.').waitFor();
    await expect.poll(() => events.filter(event => event.event === 'exposure_review_submitted').length, { timeout: 6_000 }).toBe(1);
    const submitted = events.find(event => event.event === 'exposure_review_submitted');
    expect(submitted?.properties).toMatchObject({ source: 'runtime-protection', use_case: 'runtime-protection' });
    expect(JSON.stringify(events)).not.toMatch(/reviewer@example\.com|failed@example\.com|private-campaign/);
    expect(JSON.stringify(await page.context().cookies())).not.toContain('private-campaign');

    await page.goto(`${website}/early-access/?plan=startup`);
    const access = page.locator('main form');
    await access.getByLabel('Work email').fill('signup@example.com');
    await access.getByRole('button', { name: 'Request Startup access' }).click();
    await access.getByText('Received.').waitFor();
    await expect.poll(() => events.some(event => event.event === 'early_access_submitted'), { timeout: 6_000 }).toBe(true);
    expect(events.find(event => event.event === 'early_access_submitted')?.properties)
      .toMatchObject({ source: 'early-access', plan: 'startup' });
    expect(JSON.stringify(events)).not.toContain('signup@example.com');
    expect(flagRequests).toEqual([]);
  } finally {
    await page.close();
  }
});

test('localhost does not fetch runtime analytics config', async () => {
  const { page, configRequests } = await openPage('control');
  try {
    await page.goto('http://localhost/');
    expect(configRequests).toEqual([]);
    expect(await page.getByRole('region', { name: 'Analytics cookies' }).isVisible()).toBe(false);
  } finally {
    await page.close();
  }
});
