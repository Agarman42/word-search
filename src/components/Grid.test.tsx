/** @vitest-environment jsdom */
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS, type PlacedWord, type Settings } from '../types';
import { Grid } from './Grid';

const GRID = [
  ['C', 'A', 'T'],
  ['D', 'O', 'G'],
  ['X', 'Y', 'Z'],
];

const WORDS: PlacedWord[] = [
  {
    word: 'CAT',
    direction: 'right',
    cells: [
      { row: 0, col: 0 },
      { row: 0, col: 1 },
      { row: 0, col: 2 },
    ],
  },
];

const settings: Settings = {
  ...DEFAULT_SETTINGS,
  sound: false,
  soundPack: 'off',
  haptics: false,
  reduceMotion: false,
};

function press(container: HTMLElement, key: string) {
  const board = container.querySelector('.grid-board') as HTMLElement;
  board.focus();
  act(() => {
    fireEvent.keyDown(board, { key });
  });
}

function findCat(container: HTMLElement) {
  press(container, 'Enter');
  press(container, 'ArrowRight');
  press(container, 'ArrowRight');
  press(container, 'Enter');
}

function missSwipe(container: HTMLElement) {
  press(container, 'Enter');
  press(container, 'ArrowDown');
  press(container, 'Enter');
}

describe('Grid reveal timers', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('clears sparkle elements after a find once 600 ms pass', () => {
    const found: string[] = [];
    const view = render(
      <Grid
        grid={GRID}
        placedWords={WORDS}
        foundWords={new Map()}
        foundPatterns={new Map()}
        settings={settings}
        category="animals"
        onWordFound={(word) => found.push(word.word)}
        onWrongAttempt={() => undefined}
      />,
    );

    findCat(view.container);
    expect(view.container.querySelectorAll('.found-spark').length).toBeGreaterThan(0);

    act(() => {
      vi.advanceTimersByTime(220);
    });
    expect(found).toEqual(['CAT']);
    expect(view.container.querySelectorAll('.found-spark').length).toBeGreaterThan(0);

    act(() => {
      view.rerender(
        <Grid
          grid={GRID}
          placedWords={WORDS}
          foundWords={new Map([['CAT', '#fde68a']])}
          foundPatterns={new Map([['CAT', 0]])}
          settings={settings}
          category="animals"
          onWordFound={(word) => found.push(word.word)}
          onWrongAttempt={() => undefined}
        />,
      );
    });

    act(() => {
      vi.advanceTimersByTime(380);
    });
    expect(view.container.querySelectorAll('.found-spark')).toHaveLength(0);
    expect(found).toEqual(['CAT']);
  });

  it('does not commit early or leave an overlay when callbacks change mid-reveal', () => {
    const found: string[] = [];
    const view = render(
      <Grid
        grid={GRID}
        placedWords={WORDS}
        foundWords={new Map()}
        foundPatterns={new Map()}
        settings={settings}
        category="animals"
        onWordFound={(word) => found.push(word.word)}
        onWrongAttempt={() => undefined}
      />,
    );

    findCat(view.container);
    act(() => {
      vi.advanceTimersByTime(40);
    });

    act(() => {
      view.rerender(
        <Grid
          grid={GRID}
          placedWords={WORDS}
          foundWords={new Map()}
          foundPatterns={new Map()}
          settings={settings}
          category="animals"
          onWordFound={(word) => found.push(word.word)}
          onWrongAttempt={() => undefined}
          onRevealComplete={() => undefined}
        />,
      );
    });

    expect(found).toEqual([]);
    expect(view.container.querySelector('.found-line-pop, .reveal-line-trail, .found-spark')).toBeTruthy();

    act(() => {
      vi.advanceTimersByTime(600);
    });
    expect(found).toEqual(['CAT']);
    expect(view.container.querySelector('.found-spark')).toBeNull();
    expect(view.container.querySelector('.reveal-line-trail')).toBeNull();
  });

  it('clears a wrong-swipe flash after a callback identity change', () => {
    const view = render(
      <Grid
        grid={GRID}
        placedWords={WORDS}
        foundWords={new Map()}
        foundPatterns={new Map()}
        settings={settings}
        category="animals"
        onWordFound={() => undefined}
        onWrongAttempt={() => undefined}
      />,
    );

    missSwipe(view.container);
    expect(view.container.querySelector('.grid-frame.shake, .selection-trail.wrong')).toBeTruthy();

    act(() => {
      view.rerender(
        <Grid
          grid={GRID}
          placedWords={WORDS}
          foundWords={new Map()}
          foundPatterns={new Map()}
          settings={settings}
          category="animals"
          onWordFound={() => undefined}
          onWrongAttempt={() => undefined}
          onRevealComplete={() => undefined}
        />,
      );
    });

    act(() => {
      vi.advanceTimersByTime(400);
    });
    expect(view.container.querySelector('.grid-frame.shake')).toBeNull();
    expect(view.container.querySelector('.selection-trail.wrong')).toBeNull();
  });

  it('commits a word exactly once when unmounted during a reveal', () => {
    const found: string[] = [];
    const view = render(
      <Grid
        grid={GRID}
        placedWords={WORDS}
        foundWords={new Map()}
        foundPatterns={new Map()}
        settings={settings}
        category="animals"
        onWordFound={(word) => found.push(word.word)}
        onWrongAttempt={() => undefined}
      />,
    );

    findCat(view.container);
    act(() => {
      vi.advanceTimersByTime(40);
    });
    expect(found).toEqual([]);

    act(() => {
      view.unmount();
    });
    expect(found).toEqual(['CAT']);

    act(() => {
      vi.advanceTimersByTime(600);
    });
    expect(found).toEqual(['CAT']);
  });
});
