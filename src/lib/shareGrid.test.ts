import { describe, expect, it } from 'vitest';
import { buildShareEmojiGrid } from './shareGrid';

describe('share emoji grid', () => {
  it('builds one spoiler-free row per found word', () => {
    expect(buildShareEmojiGrid([4, 6, 3])).toBe('🟪🟪🟪🟪\n🟦🟦🟦🟦🟦🟦\n🟩🟩🟩');
  });

  it('skips empty lengths and stays letter-free', () => {
    const grid = buildShareEmojiGrid([5, 0, 4]);
    expect(grid).toBe('🟪🟪🟪🟪🟪\n🟦🟦🟦🟦');
    expect(grid).not.toMatch(/[A-Z]/);
  });
});
