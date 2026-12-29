import { describe, expect, it, vi } from 'vitest';
import { getAnalyticsClient, noopAnalytics, setAnalyticsClient, trackEvent } from './analytics';

describe('analytics hooks', () => {
  it('defaults to a no-op client', () => {
    expect(getAnalyticsClient()).toBe(noopAnalytics);
    expect(() => trackEvent('paywall_view')).not.toThrow();
  });

  it('forwards events to a plugged-in client', () => {
    const track = vi.fn();
    setAnalyticsClient({ track });
    trackEvent('share', { method: 'copy' });
    expect(track).toHaveBeenCalledWith('share', { method: 'copy' });
    setAnalyticsClient(noopAnalytics);
  });
});
