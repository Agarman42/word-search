import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const roots = ['src', 'workers', 'docs', 'scripts'];
const skip = new Set(['node_modules', 'dist']);
const files = [];

function walk(dir) {
  for (const name of readdirSync(dir)) {
    if (skip.has(name)) continue;
    const path = join(dir, name);
    const stat = statSync(path);
    if (stat.isDirectory()) walk(path);
    else if (/\.(ts|tsx|js|mjs|css|md|toml|sql|html)$/.test(name)) files.push(path);
  }
}

for (const root of roots) walk(root);

const problems = [];
for (const file of files) {
  const text = readFileSync(file, 'utf8');
  if (text.includes('\u2014')) problems.push(`${file}: em dash`);
  if (/sk_live_[A-Za-z0-9]/.test(text) || /rk_live_[A-Za-z0-9]/.test(text)) {
    problems.push(`${file}: live Stripe key`);
  }
}

if (problems.length > 0) {
  console.error(problems.join('\n'));
  process.exit(1);
}

console.log(`hygiene ok (${files.length} files)`);
