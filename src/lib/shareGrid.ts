export const SHARE_TILES = ['🟪', '🟦', '🟩', '🟨', '🟧', '🟥'] as const;

/** Spoiler-free rows: one colored square per letter, no board letters. */
export function buildShareEmojiGrid(wordLengths: number[]): string {
  return wordLengths
    .filter((len) => len > 0)
    .map((len, i) => SHARE_TILES[i % SHARE_TILES.length].repeat(len))
    .join('\n');
}

export function shareTileColor(index: number): string {
  const colors = ['#7c3aed', '#0891b2', '#059669', '#d97706', '#db2777', '#dc2626'];
  return colors[index % colors.length];
}
