/** @vitest-environment jsdom */
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { GatedSwitcher } from '../components/games/GameSwitcher';
import { bootScreen, canShowReviewGames, coerceReviewScreen, selectInitialScreen } from './reviewGate';

afterEach(() => cleanup());

describe('review game gate', () => {
  it('hides the switcher from normal visitors', () => {
    expect(canShowReviewGames({ search: '', envFlag: '', storedReview: null })).toBe(false);
    expect(canShowReviewGames({ search: '?plus=0', envFlag: '', storedReview: '1' })).toBe(false);
    expect(canShowReviewGames({ search: '?plus=off', envFlag: '', storedReview: null })).toBe(false);
    expect(selectInitialScreen({
      legal: null,
      openPlus: false,
      daily: false,
      packs: false,
      commerceEnabled: false,
    })).toBe('home');
    expect(bootScreen({ legal: null, openPlus: false, daily: false, packs: false }, false)).toBe('home');
    expect(coerceReviewScreen('games', false)).toBe('home');
    expect(coerceReviewScreen('phrase', false)).toBe('home');
    expect(coerceReviewScreen('crossword', false)).toBe('home');

    const hidden = render(
      <GatedSwitcher
        commerceEnabled={false}
        lightBackground
        onToggleLight={() => undefined}
        onWordSearch={() => undefined}
        onPhraseFlip={() => undefined}
        onMiniCrossword={() => undefined}
      />,
    );
    expect(hidden.container.querySelector('[data-game-switcher]')).toBeNull();
    expect(hidden.container.textContent ?? '').not.toContain('Phrase Flip');
    expect(hidden.container.textContent ?? '').not.toContain('Letter Wheel');
    hidden.unmount();
  });

  it('shows the switcher in review mode and still honors launch intents', () => {
    expect(canShowReviewGames({ search: '?plus=1', envFlag: '', storedReview: null })).toBe(true);
    expect(selectInitialScreen({
      legal: null,
      openPlus: false,
      daily: false,
      packs: false,
      commerceEnabled: true,
    })).toBe('games');
    expect(selectInitialScreen({
      legal: null,
      openPlus: true,
      daily: false,
      packs: false,
      commerceEnabled: true,
    })).toBe('plus');
    expect(selectInitialScreen({
      legal: 'privacy',
      openPlus: false,
      daily: false,
      packs: false,
      commerceEnabled: true,
    })).toBe('privacy');
    expect(bootScreen({ legal: null, openPlus: false, daily: true, packs: false }, true)).toBe('home');
    expect(bootScreen({ legal: null, openPlus: false, daily: false, packs: false }, true)).toBe('games');
    expect(coerceReviewScreen('home', true)).toBe('home');

    const shown = render(
      <GatedSwitcher
        commerceEnabled
        lightBackground
        onToggleLight={() => undefined}
        onWordSearch={() => undefined}
        onPhraseFlip={() => undefined}
        onMiniCrossword={() => undefined}
      />,
    );
    expect(shown.container.querySelector('[data-game-switcher]')).not.toBeNull();
    expect(shown.container.querySelector('[data-games-phrase]')).not.toBeNull();
    expect(shown.container.querySelector('[data-games-wheel]')).toBeNull();
    const crossword = shown.container.querySelector('[data-games-crossword]') as HTMLButtonElement | null;
    expect(crossword).not.toBeNull();
    expect(crossword?.disabled).toBe(false);
  });
});
