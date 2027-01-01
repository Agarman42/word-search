import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { assessD1Wrangler, d1PlaceholderError, PLACEHOLDER_D1_DATABASE_ID } from './d1Config.ts';
import deployedWorker from './index.ts';

const REAL_ID = '11111111-2222-4333-8444-555555555555';

function toml(bindingId: string, varId = bindingId): string {
  return `
[vars]
D1_DATABASE_ID = "${varId}"

[[d1_databases]]
binding = "DB"
database_name = "wordseek-plus"
database_id = "${bindingId}"
`;
}

describe('D1 placeholder guard', () => {
  it('flags the placeholder id and accepts a matching real id', () => {
    expect(PLACEHOLDER_D1_DATABASE_ID).toBe('00000000-0000-0000-0000-000000000000');
    expect(d1PlaceholderError(PLACEHOLDER_D1_DATABASE_ID)).toBe('d1_database_id_placeholder');
    expect(d1PlaceholderError(undefined)).toBeNull();
    expect(assessD1Wrangler(toml(PLACEHOLDER_D1_DATABASE_ID))).toBe('d1_database_id_placeholder');
    expect(assessD1Wrangler(toml(REAL_ID, PLACEHOLDER_D1_DATABASE_ID))).toBe('d1_database_id_placeholder');
    expect(assessD1Wrangler(toml(REAL_ID, '99999999-9999-4999-8999-999999999999'))).toBe('d1_database_id_mismatch');
    expect(assessD1Wrangler(toml(REAL_ID))).toBeNull();
  });

  it('fails closed on the deployed worker when the placeholder id is still configured', async () => {
    const response = await deployedWorker.fetch(new Request('https://plus.example/health'), {
      DB: {
        prepare() {
          const statement = {
            bind: () => statement,
            first: async () => null,
            run: async () => ({ changes: 0 }),
            all: async () => ({ results: [] }),
          };
          return statement;
        },
      },
      STRIPE_SECRET_KEY: 'sk_test_fixture',
      STRIPE_WEBHOOK_SECRET: 'whsec_test_local_fixture',
      ENTITLEMENT_SIGNING_KEY: 'entitlement_test_fixture',
      EMAIL_PEPPER: 'email_pepper_test_fixture',
      D1_DATABASE_ID: PLACEHOLDER_D1_DATABASE_ID,
    });
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: 'd1_database_id_placeholder' });
  });

  it('accepts the committed D1 id when it is a real uuid', () => {
    const committed = readFileSync(new URL('../wrangler.toml', import.meta.url), 'utf8');
    expect(assessD1Wrangler(committed)).toBeNull();
    const match = committed.match(/database_id\s*=\s*"([^"]+)"/);
    const id = match?.[1] ?? '';
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
    expect(id).not.toBe(PLACEHOLDER_D1_DATABASE_ID);
    expect(id.includes('placeholder')).toBe(false);
  });
});
