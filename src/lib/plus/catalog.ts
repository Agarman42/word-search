import type { BoardThemeId, DifficultyPreset } from '../../types';

export const PLUS_PRODUCT_NAME = 'WordSeek Plus';
export const PLUS_PRICE_NOTE = 'One-time unlock. Price will be set before launch, likely $4.99 to $6.99.';

export const PLUS_FEATURES = [
  {
    id: 'archive',
    title: 'Full daily archive',
    detail: 'Replay up to 90 days of past dailies. The last 14 days stay free.',
  },
  {
    id: 'packs',
    title: 'Plus puzzle packs',
    detail: 'Four extra themed hunts: Night Market, Clockwork, Wild Orchard, and Deep Archive.',
  },
  {
    id: 'boards',
    title: 'Giant and Marathon boards',
    detail: 'Larger grids and denser word lists for a longer sit.',
  },
  {
    id: 'themes',
    title: 'Board themes',
    detail: 'Forest, Ocean, Dusk, and Ember looks on top of Paper and Night.',
  },
  {
    id: 'stats',
    title: 'Deeper stats',
    detail: 'Category pace, 30-day daily rate, and a longer accuracy view.',
  },
] as const;

export const PLUS_DIFFICULTIES: DifficultyPreset[] = ['giant', 'marathon'];

export type { BoardThemeId };

export const BOARD_THEMES: { id: BoardThemeId; label: string; plus: boolean }[] = [
  { id: 'classic', label: 'Classic', plus: false },
  { id: 'forest', label: 'Forest', plus: true },
  { id: 'ocean', label: 'Ocean', plus: true },
  { id: 'dusk', label: 'Dusk', plus: true },
  { id: 'ember', label: 'Ember', plus: true },
];

export function isPlusDifficulty(preset: DifficultyPreset): boolean {
  return PLUS_DIFFICULTIES.includes(preset);
}

export function isPlusBoardTheme(theme: BoardThemeId): boolean {
  return BOARD_THEMES.some((item) => item.id === theme && item.plus);
}
