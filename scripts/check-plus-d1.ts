import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assessD1Wrangler } from '../workers/plus/src/d1Config.ts';

const tomlPath = join(dirname(fileURLToPath(import.meta.url)), '../workers/plus/wrangler.toml');
const problem = assessD1Wrangler(readFileSync(tomlPath, 'utf8'));
if (problem) {
  console.error(`D1 is not ready (${problem}).`);
  console.error(
    'Create the free D1 database, apply workers/plus/schema.sql, then set database_id and D1_DATABASE_ID to the same real id.',
  );
  process.exit(1);
}
console.log('D1 database id is ready for deploy.');
