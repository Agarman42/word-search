import type { DifficultyPreset, PuzzleOptions, Settings } from '../types';
import { getWordLengthRange } from './wordLength';

export interface DifficultyConfig {
  gridSize: number;
  wordCount: number;
  allowBackwards: boolean;
  label: string;
  desc: string;
}

export const DIFFICULTY_PRESETS: Record<Exclude<DifficultyPreset, 'custom'>, DifficultyConfig> = {
  easy: {
    gridSize: 8,
    wordCount: 8,
    allowBackwards: false,
    label: 'Easy',
    desc: '8×8 grid · forward only',
  },
  medium: {
    gridSize: 10,
    wordCount: 12,
    allowBackwards: false,
    label: 'Medium',
    desc: '10×10 grid · balanced challenge',
  },
  hard: {
    gridSize: 12,
    wordCount: 15,
    allowBackwards: true,
    label: 'Hard',
    desc: '12×12 grid · backwards allowed',
  },
  expert: {
    gridSize: 15,
    wordCount: 18,
    allowBackwards: true,
    label: 'Expert',
    desc: '15×15 grid · maximum density',
  },
  longform: {
    gridSize: 14,
    wordCount: 16,
    allowBackwards: true,
    label: 'Long Form',
    desc: '14×14 grid · built for longer words',
  },
  giant: {
    gridSize: 16,
    wordCount: 20,
    allowBackwards: true,
    label: 'Giant',
    desc: '16×16 grid · Plus board',
  },
  marathon: {
    gridSize: 18,
    wordCount: 22,
    allowBackwards: true,
    label: 'Marathon',
    desc: '18×18 grid · Plus board',
  },
};

export function getPuzzleOptions(settings: Settings, gridSize?: number): PuzzleOptions {
  const { min, max } = getWordLengthRange(settings.wordLengthPreset);
  const allowBackwards =
    settings.difficultyPreset === 'custom'
      ? settings.allowBackwards
      : DIFFICULTY_PRESETS[settings.difficultyPreset].allowBackwards;

  const size = gridSize ?? settings.gridSize;
  const maxLen = Math.min(max, size);

  return {
    allowBackwards,
    minWordLength: Math.min(min, maxLen),
    maxWordLength: maxLen,
  };
}

export function applyDifficultyPreset(preset: DifficultyPreset): Partial<Settings> {
  if (preset === 'custom') return { difficultyPreset: 'custom' };
  const p = DIFFICULTY_PRESETS[preset];
  const patch: Partial<Settings> = {
    difficultyPreset: preset,
    gridSize: p.gridSize,
    wordCount: p.wordCount,
    allowBackwards: p.allowBackwards,
  };
  if (preset === 'longform') {
    patch.wordLengthPreset = 'long';
  }
  return patch;
}

export function getEffectiveGridSettings(settings: Settings): {
  gridSize: number;
  wordCount: number;
} {
  if (settings.gameMode === 'blitz') {
    return { gridSize: 10, wordCount: 20 };
  }
  return { gridSize: settings.gridSize, wordCount: settings.wordCount };
}