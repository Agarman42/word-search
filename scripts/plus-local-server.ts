import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createLocalMailboxSender, handleLocalPlusRequest } from '../workers/plus/src/local.ts';
import { LOCAL_ALLOWED_ORIGINS } from '../workers/plus/src/handler.ts';
import { SqlPlusStore, type SqlDatabase, type SqlStatement } from '../workers/plus/src/store.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const port = Number(process.env.PLUS_PORT ?? 8787);
const dbPath = process.env.PLUS_DB_PATH ?? ':memory:';

function randomSecret(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

class NodeSqlite implements SqlDatabase {
  constructor(private readonly db: DatabaseSync) {}

  prepare(sql: string): SqlStatement {
    const statement = this.db.prepare(sql);
    let params: unknown[] = [];
    const wrapped: SqlStatement = {
      bind: (...next: unknown[]) => {
        params = next;
        return wrapped;
      },
      first: async <T>() => (statement.get(...params) as T | undefined) ?? null,
      run: async () => statement.run(...params),
      all: async <T>() => ({ results: statement.all(...params) as T[] }),
    };
    return wrapped;
  }
}

const sqlite = new DatabaseSync(dbPath);
sqlite.exec(readFileSync(join(root, 'workers/plus/schema.sql'), 'utf8'));
const store = new SqlPlusStore(new NodeSqlite(sqlite));

const runtime = {
  store,
  stripeWebhookSecret: process.env.STRIPE_WEBHOOK_SECRET ?? `whsec_local_${randomSecret()}`,
  entitlementSigningKey: process.env.ENTITLEMENT_SIGNING_KEY ?? randomSecret(),
  emailPepper: process.env.EMAIL_PEPPER ?? randomSecret(),
  emailSender: createLocalMailboxSender(store),
  allowLocalCheckout: true,
  deployed: false,
  publicAppUrl: process.env.PUBLIC_APP_URL ?? 'http://127.0.0.1:4173/word-search/',
  allowedOrigins: LOCAL_ALLOWED_ORIGINS,
};

const server = createServer(async (req, res) => {
  const url = `http://127.0.0.1:${port}${req.url ?? '/'}`;
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  const body = chunks.length > 0 ? Buffer.concat(chunks) : undefined;
  const headers = new Headers();
  for (const [key, value] of Object.entries(req.headers)) {
    if (typeof value === 'string') headers.set(key, value);
    else if (Array.isArray(value)) headers.set(key, value.join(','));
  }
  const request = new Request(url, {
    method: req.method,
    headers,
    body: req.method === 'GET' || req.method === 'HEAD' ? undefined : body,
  });
  const pending: Promise<unknown>[] = [];
  const response = await handleLocalPlusRequest(request, {
    ...runtime,
    waitUntil: (task) => {
      pending.push(task);
    },
  });
  res.statusCode = response.status;
  response.headers.forEach((value, key) => {
    res.setHeader(key, value);
  });
  const buffer = Buffer.from(await response.arrayBuffer());
  res.end(buffer);
  await Promise.all(pending);
});

server.listen(port, '127.0.0.1', () => {
  process.stdout.write(`WordSeek Plus local checkout listening on http://127.0.0.1:${port}\n`);
});
