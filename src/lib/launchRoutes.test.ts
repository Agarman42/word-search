import { describe, expect, it } from 'vitest';
import {
  gameHomeHref,
  isLandingPath,
  landingHref,
  landingLegalHref,
  playDailyHref,
  plusScreenHref,
  readLaunchIntent,
  stripLaunchParams,
} from './launchRoutes';

describe('launch routes', () => {
  it('keeps the game home as the default path', () => {
    expect(gameHomeHref()).toBe('/word-search/');
    expect(playDailyHref()).toBe('/word-search/?daily=1');
    expect(landingHref()).toBe('/word-search/landing/');
  });

  it('preserves review mode on landing and play links', () => {
    expect(playDailyHref('?plus=1')).toBe('/word-search/?plus=1&daily=1');
    expect(landingLegalHref('privacy', '?plus=1')).toBe('/word-search/landing/?plus=1&legal=privacy');
    expect(gameHomeHref('?plus=1&daily=1')).toBe('/word-search/?plus=1');
  });

  it('reads and strips launch params without dropping plus review', () => {
    expect(readLaunchIntent('?daily=1&plus=1')).toEqual({ daily: true, legal: null, openPlus: false });
    expect(readLaunchIntent('?legal=terms')).toEqual({ daily: false, legal: 'terms', openPlus: false });
    expect(readLaunchIntent('?plus=1&open=plus')).toEqual({ daily: false, legal: null, openPlus: true });
    expect(plusScreenHref()).toBe('/word-search/?plus=1&open=plus');
    expect(stripLaunchParams('?plus=1&daily=1&legal=privacy&open=plus')).toBe('?plus=1');
  });

  it('recognizes the landing path under the GitHub Pages base', () => {
    expect(isLandingPath('/word-search/landing/')).toBe(true);
    expect(isLandingPath('/word-search/')).toBe(false);
  });
});
