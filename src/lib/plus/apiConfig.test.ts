import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { plusApiUrl } from './apiConfig';
import { resolvePlusCommerceEnabled } from './flags';
import { getPaymentAdapter } from './payments';

function stubBrowser(search: string): void {
  vi.stubGlobal('window', {
    location: { search, origin: 'https://agarman42.github.io' },
  });
  vi.stubGlobal('sessionStorage', {
    getItem: () => null,
    setItem: () => undefined,
    removeItem: () => undefined,
  });
}

describe('Plus worker URL configuration', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('stays on the local test adapter when no worker URL is configured', () => {
    vi.stubEnv('VITE_PLUS_API_URL', '');
    vi.stubEnv('VITE_PLUS_ENABLED', 'true');
    expect(plusApiUrl()).toBeNull();
    expect(getPaymentAdapter().id).toBe('test');
  });

  it('uses the configured worker URL in review mode and ignores a query worker URL', () => {
    vi.stubEnv('VITE_PLUS_API_URL', 'https://wordseek-plus.example.workers.dev/');
    stubBrowser('?plus=1&worker=https://evil.example&api=https://also-evil.example');
    expect(plusApiUrl()).toBe('https://wordseek-plus.example.workers.dev');
    expect(getPaymentAdapter().id).toBe('stripe-checkout');
    expect(resolvePlusCommerceEnabled({ search: '?worker=https://evil.example' })).toBe(false);
  });

  it('does not show Plus just because a worker URL is configured', () => {
    vi.stubEnv('VITE_PLUS_API_URL', 'https://wordseek-plus.example.workers.dev');
    vi.stubEnv('VITE_PLUS_ENABLED', '');
    expect(plusApiUrl()).toBe('https://wordseek-plus.example.workers.dev');
    expect(resolvePlusCommerceEnabled({})).toBe(false);
    expect(getPaymentAdapter().id).toBe('test');
  });

  it('passes the repository variable through the Pages build and does not enable Plus there', () => {
    const workflow = readFileSync('.github/workflows/deploy.yml', 'utf8');
    expect(workflow).toContain('VITE_PLUS_API_URL: ${{ vars.VITE_PLUS_API_URL }}');
    expect(workflow).not.toMatch(/VITE_PLUS_ENABLED:\s*['"]?(true|1)/);
    const apiSource = readFileSync('src/lib/plus/apiConfig.ts', 'utf8');
    const plusApiSource = apiSource.slice(0, apiSource.indexOf('export function checkoutReturnUrls'));
    expect(plusApiSource).not.toMatch(/location|searchParams|URLSearchParams/);
  });
});
