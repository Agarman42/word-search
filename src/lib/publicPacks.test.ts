import { describe, expect, it } from 'vitest';
import { FEATURED_NEW_PACK_IDS } from './newPacksWave';
import { getPack, getPlusPacks, getPublicPacks, isPersonalPack, isPlusPack, PERSONAL_PACK_IDS } from './packs';

describe('public packs', () => {
  it('keeps personal lists in the repo but off the public pack shelf', () => {
    for (const id of PERSONAL_PACK_IDS) {
      expect(getPack(id)).toBeTruthy();
      expect(isPersonalPack(id)).toBe(true);
    }
    const publicIds = getPublicPacks().map((p) => p.id);
    expect(publicIds).not.toContain('family-member-names');
    expect(publicIds).not.toContain('pet-names');
    expect(publicIds).not.toContain('vacation-destinations');
    expect(publicIds).not.toContain('stadiums');
    expect(publicIds.length).toBeGreaterThan(8);
  });

  it('features public hunts a stranger would want to play', () => {
    expect(FEATURED_NEW_PACK_IDS).toHaveLength(4);
    for (const id of FEATURED_NEW_PACK_IDS) {
      expect(isPersonalPack(id)).toBe(false);
      expect(getPack(id)).toBeTruthy();
      expect(getPublicPacks().some((p) => p.id === id)).toBe(true);
    }
    expect(FEATURED_NEW_PACK_IDS).not.toContain('family-member-names');
    expect(FEATURED_NEW_PACK_IDS).not.toContain('pet-names');
  });

  it('keeps Plus packs off the free public shelf', () => {
    const publicIds = getPublicPacks().map((p) => p.id);
    for (const pack of getPlusPacks()) {
      expect(isPlusPack(pack.id)).toBe(true);
      expect(publicIds).not.toContain(pack.id);
    }
    expect(getPlusPacks()).toHaveLength(4);
  });
});
