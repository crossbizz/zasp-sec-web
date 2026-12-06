import { rm, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { loadEnvFile } from 'node:process';

const configPath = resolve(process.argv[2] ?? 'dist', 'analytics-config.json');
await rm(configPath, { force: true });

try {
  loadEnvFile();
} catch (error) {
  if (error.code !== 'ENOENT') throw new Error('Could not load the local PostHog configuration from .env.');
}

const projectKey = process.env.POSTHOG_API_KEY || process.env.PUBLIC_POSTHOG_KEY;
if (projectKey) {
  if (!/^phc_[A-Za-z0-9_-]+$/.test(projectKey) || projectKey.trim() !== projectKey) {
    throw new Error('POSTHOG_API_KEY must be a public PostHog project token beginning with phc_.');
  }

  const defaultHost = 'https://us.i.posthog.com';
  const configuredHost = process.env.POSTHOG_HOST || process.env.PUBLIC_POSTHOG_HOST || defaultHost;
  const hostUrl = URL.parse(configuredHost);
  if (!hostUrl || !/^https:\/\/[^/@\\?#\s]+\/?$/i.test(configuredHost)) {
    throw new Error('POSTHOG_HOST must be an HTTPS origin without credentials, a path, a query or a fragment.');
  }

  const cloudIngestionHosts = {
    'https://us.posthog.com': defaultHost,
    'https://eu.posthog.com': 'https://eu.i.posthog.com',
  };
  const host = cloudIngestionHosts[hostUrl.origin] ?? hostUrl.origin;
  await writeFile(configPath, `${JSON.stringify({ projectKey, host })}\n`);
}
