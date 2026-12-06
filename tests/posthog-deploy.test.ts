import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { expect, test } from 'vitest';

const script = fileURLToPath(new URL('../scripts/configure-posthog-deploy.mjs', import.meta.url));

function configure(projectKey: string, host: string) {
  const outDir = mkdtempSync(join(tmpdir(), 'zasp-posthog-'));
  try {
    const result = spawnSync(process.execPath, [script, outDir], {
      cwd: outDir,
      env: { ...process.env, POSTHOG_API_KEY: projectKey, POSTHOG_HOST: host, PUBLIC_POSTHOG_KEY: '', PUBLIC_POSTHOG_HOST: '' },
      encoding: 'utf8',
    });
    const configFile = join(outDir, 'analytics-config.json');
    let config: unknown;
    try {
      config = JSON.parse(readFileSync(configFile, 'utf8'));
    } catch (error) {
      if (!(error instanceof Error && 'code' in error && error.code === 'ENOENT')) throw error;
    }
    return { status: result.status, logs: result.stdout + result.stderr, config };
  } finally {
    rmSync(outDir, { recursive: true, force: true });
  }
}

test('deploy writes a public project configuration using the ingestion host', () => {
  const result = configure('phc_example_public_project', 'https://us.posthog.com');
  expect(result.status).toBe(0);
  expect(result.config).toEqual({ projectKey: 'phc_example_public_project', host: 'https://us.i.posthog.com' });
  expect(result.logs).not.toContain('phc_example_public_project');
});

test('deploy never publishes a personal API key', () => {
  const result = configure('phx_example_private_token', 'https://us.posthog.com');
  expect(result.status).not.toBe(0);
  expect(result.config).toBeUndefined();
  expect(result.logs).not.toContain('phx_example_private_token');
});
