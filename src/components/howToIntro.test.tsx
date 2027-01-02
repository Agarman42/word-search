/** @vitest-environment jsdom */
import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../types';
import { FREE_REVEAL_COUNT, difficultyForDate, freeRevealLetters } from '../lib/phrase/difficulty';
import { blankSession, remainingLetters } from '../lib/phrase/play';
import { puzzleForDate } from '../lib/phrase/select';
import { addDaysToDateString, todayString } from '../lib/rng';
import { resetHowToSeenForTests } from '../lib/howToPlay';
import { ReviewUnlockToggle } from './ReviewUnlockToggle';
import { PhrasePlay } from './phrase/PhrasePlay';
import { CrosswordPlay } from './crossword/CrosswordPlay';
import { Game } from './Game';

afterEach(() => {
  cleanup();
  resetHowToSeenForTests();
  localStorage.clear();
});

function expertDate(): string {
  let date = todayString();
  for (let i = 0; i < 8; i += 1) {
    if (difficultyForDate(date) === 'expert') return date;
    date = addDaysToDateString(date, -1);
  }
  return todayString();
}

function press(container: HTMLElement, letter: string) {
  const key = container.querySelector(`[data-pf-key="${letter}"]`) as HTMLButtonElement | null;
  if (!key) throw new Error(`Missing ${letter}`);
  fireEvent.click(key);
}

function renderPhrase(date = todayString()) {
  return render(
    <PhrasePlay
      mode="daily"
      date={date}
      today={date}
      hasPlus={false}
      commerceEnabled
      haptics={false}
      reduceMotion
      onBack={() => undefined}
      onArchive={() => undefined}
      onPlayTarget={() => undefined}
      onHome={() => undefined}
    />,
  );
}

describe('how to play first open', () => {
  it('shows Phrase Flip once, then again from the help button, and blocks game keys', () => {
    const first = renderPhrase();
    expect(first.getByRole('dialog', { name: 'How to play' }).textContent).toContain('Phrase Flip');
    expect(first.getByRole('dialog', { name: 'How to play' }).textContent).toContain('costs 30');
    expect(document.querySelectorAll('.howto-row')[0]?.querySelectorAll('circle').length).toBe(5);
    expect(first.getByText('5 strikes left')).toBeTruthy();
    expect(first.getByText('3 vowel coins left')).toBeTruthy();
    fireEvent.keyDown(window, { key: 'q' });
    expect(first.getByText('5 strikes left')).toBeTruthy();
    fireEvent.click(first.getByRole('button', { name: 'Got it' }));
    expect(first.queryByRole('dialog')).toBeNull();
    first.unmount();

    const again = renderPhrase();
    expect(again.queryByRole('dialog')).toBeNull();
    fireEvent.click(again.getByRole('button', { name: 'How to play' }));
    expect(again.getByRole('dialog').textContent).toContain('3 vowel coins');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(again.queryByRole('dialog')).toBeNull();
  });

  it('explains a vowel tap with no coins and a wrong solve', () => {
    const date = expertDate();
    const view = renderPhrase(date);
    fireEvent.click(view.getByRole('button', { name: 'Got it' }));
    for (const letter of ['A', 'E', 'I']) press(view.container, letter);
    expect(view.getByRole('status').textContent).toContain('Out of coins. Know it? Tap Solve.');
    const next = view.container.querySelector('[data-pf-key="O"]') as HTMLButtonElement;
    expect(next.disabled).toBe(false);
    fireEvent.click(next);
    expect(view.getByRole('status').textContent).toContain('Out of coins. Know it? Tap Solve.');

    const puzzle = puzzleForDate(date);
    const free = freeRevealLetters(puzzle.answer, FREE_REVEAL_COUNT.expert);
    const room = remainingLetters(puzzle.answer, blankSession(puzzle.id, free)).length;
    fireEvent.click(view.getByRole('button', { name: /^Solve now/ }));
    for (let i = 0; i < room; i += 1) press(view.container, 'Q');
    fireEvent.click(view.getByRole('button', { name: 'Check' }));
    expect(view.getByRole('status').textContent).toContain('Not quite. 1 strike. Keep going.');
    expect(view.container.querySelector('[data-pf-done="0"]')).toBeTruthy();
  });

  it('shows the normal end state when the fifth strike ends the puzzle', () => {
    const date = expertDate();
    const view = renderPhrase(date);
    fireEvent.click(view.getByRole('button', { name: 'Got it' }));
    const puzzle = puzzleForDate(date);
    const present = new Set(puzzle.answer.replace(/[^A-Z]/g, '').split(''));
    const misses = 'ZXQJVBWYM'.split('').filter((letter) => !present.has(letter) && !'AEIOU'.includes(letter));
    for (const letter of misses.slice(0, 5)) press(view.container, letter);
    expect(view.getByRole('dialog', { name: 'Not this time' })).toBeTruthy();
    expect(view.container.textContent).not.toContain('Not quite. 1 strike. Keep going.');
  });

  it('shows the crossword and word search cards per game', () => {
    const today = todayString();
    const crossword = render(
      <CrosswordPlay
        selection={{ kind: 'mini', date: today }}
        today={today}
        hasPlus={false}
        commerceEnabled
        onBack={() => undefined}
        onArchive={() => undefined}
        onHome={() => undefined}
        onOpenPlus={() => undefined}
        onPlayAnother={() => undefined}
      />,
    );
    expect(crossword.getByRole('dialog').textContent).toContain('Mini Crossword');
    fireEvent.keyDown(window, { key: 'a' });
    expect(crossword.container.querySelector('.xw-letter')?.textContent ?? '').toBe('');
    fireEvent.click(crossword.getByRole('button', { name: 'Got it' }));
    expect(crossword.queryByRole('dialog')).toBeNull();
    fireEvent.click(crossword.getByRole('button', { name: 'How to play' }));
    expect(crossword.getByRole('dialog').textContent).toContain('Two reveals are free');
    crossword.unmount();

    const search = render(
      <Game
        category="animals"
        settings={{ ...DEFAULT_SETTINGS, sound: false, haptics: false, showFacts: false }}
        isDaily={false}
        onBack={() => undefined}
        onComplete={() => undefined}
        onWordFound={() => undefined}
        onToggleFavorite={() => undefined}
        favoriteWords={[]}
        blitzHighScore={0}
        dailyStreak={0}
        totalPuzzlesCompleted={1}
        onContinueNext={() => undefined}
        onMainMenu={() => undefined}
      />,
    );
    expect(search.getByRole('dialog').textContent).toContain('Word Search');
    fireEvent.click(search.getByRole('button', { name: 'Got it' }));
    expect(search.queryByRole('dialog')).toBeNull();
    fireEvent.click(search.getByRole('button', { name: 'How to play' }));
    expect(search.getByRole('dialog').textContent).toContain('Swipe a line');
  });
  it('shows the shared crossword card with 7x7 details for Midi', () => {
    const today = '2027-01-02';
    const midi = render(
      <CrosswordPlay
        selection={{ kind: 'midi', date: today }}
        today={today}
        hasPlus={false}
        commerceEnabled
        onBack={() => undefined}
        onArchive={() => undefined}
        onHome={() => undefined}
        onOpenPlus={() => undefined}
      />,
    );
    const dialog = midi.getByRole('dialog', { name: 'How to play' });
    expect(dialog.textContent).toContain('5x5');
    expect(dialog.textContent).toContain('7x7 Midi');
    fireEvent.keyDown(window, { key: 'a' });
    expect(midi.container.querySelector('.xw-letter')?.textContent ?? '').toBe('');
    fireEvent.click(midi.getByRole('button', { name: 'Got it' }));
    expect(midi.queryByRole('dialog')).toBeNull();
    fireEvent.click(midi.getByRole('button', { name: 'How to play' }));
    expect(midi.getByRole('dialog').textContent).toContain('every 7x7 Midi');
  });

});

describe('review unlock control', () => {
  it('renders only in review mode', () => {
    const hidden = render(
      <ReviewUnlockToggle reviewMode={false} unlocked onChange={() => undefined} />,
    );
    expect(hidden.container.querySelector('[data-review-unlock]')).toBeNull();
    hidden.unmount();
    const shown = render(
      <ReviewUnlockToggle reviewMode unlocked={false} onChange={() => undefined} />,
    );
    expect(shown.getByText('Unlock everything')).toBeTruthy();
    expect(shown.getByText('Review tool')).toBeTruthy();
  });
});
