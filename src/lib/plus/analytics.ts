export type AnalyticsEvent =
  | 'paywall_view'
  | 'plus_tap'
  | 'test_purchase'
  | 'daily_complete'
  | 'share';

export type AnalyticsProps = Record<string, string | number | boolean>;

export interface AnalyticsClient {
  track: (event: AnalyticsEvent, props?: AnalyticsProps) => void;
}

export const noopAnalytics: AnalyticsClient = {
  track() {
    /* default: no vendor, no cookies, no network */
  },
};

let client: AnalyticsClient = noopAnalytics;

export function setAnalyticsClient(next: AnalyticsClient): void {
  client = next;
}

export function getAnalyticsClient(): AnalyticsClient {
  return client;
}

export function trackEvent(event: AnalyticsEvent, props?: AnalyticsProps): void {
  try {
    client.track(event, props);
  } catch {
    /* analytics must never break play */
  }
}
