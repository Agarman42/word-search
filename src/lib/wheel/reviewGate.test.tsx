/** @vitest-environment jsdom */
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { GatedSwitcher } from '../../components/wheel/GameSwitcher';
import { bootScreen, canShowLetterWheel, coerceReviewScreen, selectInitialScreen } from './reviewGate';

afterEach(() => cleanup());

describe('letter wheel review gate', () => {
  it('hides the wheel and the switcher from normal visitors', () => {
    expect(canShowLetterWheel({ search: '', envFlag: '', storedReview: null })).toBe(false);
    expect(canShowLetterWheel({ search: '?plus=0', envFlag: '', storedReview: '1' })).toBe(false);
    expect(canShowLetterWheel({ search: '?plus=off', envFlag: '', storedReview: null })).toBe(false);
    expect(selectInitialScreen({
      legal: null,
      openPlus: false,
      daily: false,
      packs: false,
      commerceEnabled: false,
    })).toBe('home');
    expect(bootScreen({ legal: null, openPlus: false, daily: false, packs: false }, false)).toBe('home');
    expect(coerceReviewScreen('games', false)).toBe('home');
    expect(coerceReviewScreen('wheel', false)).toBe('home');
    expect(coerceReviewScreen('crossword', false)).toBe('home');

    const hidden = render(
      <GatedSwitcher
        commerceEnabled={false}
        lightBackground
        onToggleLight={() => undefined}
        onWordSearch={() => undefined}
        onLetterWheel={() => undefined}
        onMiniCrossword={() => undefined}
      />,
    );
    expect(hidden.container.querySelector('[data-game-switcher]')).toBeNull();
    expect(hidden.container.textContent ?? '').not.toContain('Letter Wheel');
    hidden.unmount();
  });

  it('shows the switcher in review mode and still honors launch intents', () => {
    expect(canShowLetterWheel({ search: '?plus=1', envFlag: '', storedReview: null })).toBe(true);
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
        onLetterWheel={() => undefined}
        onMiniCrossword={() => undefined}
      />,
    );
    expect(shown.container.querySelector('[data-game-switcher]')).not.toBeNull();
    expect(shown.container.querySelector('[data-games-wheel]')).not.toBeNull();
    const crossword = shown.container.querySelector('[data-games-crossword]') as HTMLButtonElement | null;
    expect(crossword).not.toBeNull();
    expect(crossword?.disabled).toBe(false);
  });
});
