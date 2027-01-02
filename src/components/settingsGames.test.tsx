import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../types';
import { Settings } from './Settings';

function html(commerceEnabled: boolean): string {
  return renderToStaticMarkup(
    createElement(Settings, {
      settings: DEFAULT_SETTINGS,
      onChange: () => undefined,
      commerceEnabled,
    }),
  );
}

describe('per-game settings', () => {
  it('shows a section for each game in review mode', () => {
    const review = html(true);
    expect(review).toContain('Word Search settings');
    expect(review).toContain('Crossword settings');
    expect(review).toContain('Phrase Flip settings');
    expect(review).toContain('Skip filled squares');
    expect(review).toContain('Large keys');
    expect(review).toContain('Paper, every game');
    expect(review).toContain('See Plus');
  });

  it('hides Crossword and Phrase Flip settings when those games are hidden', () => {
    const production = html(false);
    expect(production).toContain('Word Search settings');
    expect(production).not.toContain('Crossword settings');
    expect(production).not.toContain('Phrase Flip settings');
    expect(production).toContain('Paper, every game');
  });
});
