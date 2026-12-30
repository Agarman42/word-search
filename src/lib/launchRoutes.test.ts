import { describe, expect, it } from 'vitest';
import {
  gameHomeHref,
  isLandingPath,
  landingHref,
  browsePacksHref,
  landingLegalHref,
  playDailyHref,
  plusScreenHref,
  readLaunchIntent,
  stripLaunchParams,
  withPlusReview,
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
    expect(landingLegalHref('terms', withPlusReview('?legal=privacy', true))).toBe(
      '/word-search/landing/?legal=terms&plus=1',
    );
    expect(gameHomeHref('?plus=1&daily=1')).toBe('/word-search/?plus=1');
  });

  it('reads and strips launch params without dropping plus review', () => {
    expect(readLaunchIntent('?daily=1&plus=1')).toEqual({
      daily: true,
      legal: null,
      openPlus: false,
      packs: false,
    });
    expect(readLaunchIntent('?legal=terms')).toEqual({
      daily: false,
      legal: 'terms',
      openPlus: false,
      packs: false,
    });
    expect(readLaunchIntent('?plus=1&open=plus')).toEqual({
      daily: false,
      legal: null,
      openPlus: true,
      packs: false,
    });
    expect(readLaunchIntent('?packs=1')).toEqual({
      daily: false,
      legal: null,
      openPlus: false,
      packs: true,
    });
    expect(plusScreenHref()).toBe('/word-search/?plus=1&open=plus');
    expect(browsePacksHref()).toBe('/word-search/?packs=1');
    expect(stripLaunchParams('?plus=1&daily=1&legal=privacy&open=plus&packs=1')).toBe('?plus=1');
  });

  it('recognizes the landing path under the GitHub Pages base', () => {
    expect(isLandingPath('/word-search/landing/')).toBe(true);
    expect(isLandingPath('/word-search/')).toBe(false);
  });
});
