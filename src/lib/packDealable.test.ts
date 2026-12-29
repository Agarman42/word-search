import { describe, expect, it } from 'vitest';
import { PACK_WORD_POOLS, packCanDealWord } from './packLevels';
import { getPack, getPlusPacks, getPublicPacks } from './packs';

describe('pack dealable words', () => {
  it('lets every public pack word appear on at least one of that pack\'s levels', () => {
    for (const pack of [...getPublicPacks(), ...getPlusPacks()]) {
      const pool = PACK_WORD_POOLS[pack.id];
      if (!pool) continue;
      const blocked = pool.filter((word) => !packCanDealWord(pack.id, pack.puzzleCount, word));
      expect(blocked, `${pack.id} has words its levels never deal`).toEqual([]);
    }
  });

  it('keeps Long Words on the 8 to 12 letter window', () => {
    const pack = getPack('long-words');
    expect(pack).toBeTruthy();
    const pool = PACK_WORD_POOLS['long-words'] ?? [];
    expect(pool.length).toBeGreaterThan(20);
    for (const word of pool) {
      expect(word.length).toBeGreaterThanOrEqual(8);
      expect(word.length).toBeLessThanOrEqual(12);
    }
  });
});
