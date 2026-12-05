import { readFile, writeFile } from 'node:fs/promises';

const databaseId = process.env.CLOUDFLARE_D1_DATABASE_ID?.trim().toLowerCase() ?? '';
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

if (!uuid.test(databaseId) || databaseId === '00000000-0000-0000-0000-000000000000') {
  throw new Error('CLOUDFLARE_D1_DATABASE_ID must be the production D1 database UUID.');
}

const configPath = new URL('../wrangler.json', import.meta.url);
const config = JSON.parse(await readFile(configPath, 'utf8'));
const database = config.d1_databases.find((entry) => entry.binding === 'WAITLIST_DB');

config.name = process.env.CLOUDFLARE_PAGES_PROJECT?.trim() || config.name;
config.pages_build_output_dir = './dist';
database.database_id = databaseId;

await writeFile(configPath, `${JSON.stringify(config, null, 2)}\n`);
