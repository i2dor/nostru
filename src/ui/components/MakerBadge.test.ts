import { describe, expect, it } from 'vitest';
import { MAKER, isMaker } from '../../core/feed/maker';
import { MakerMark, MakerPill, MakerRing } from './MakerBadge';

const parts = [MakerMark, MakerPill, MakerRing];

describe('the badge of the maker', () => {
  it('is drawn for the one account, with a name for it', () => {
    for (const part of parts) expect(part({ pubkey: MAKER })).not.toBeNull();
    expect(MakerMark({ pubkey: MAKER })?.props['aria-label']).toBe('Maker of Nostru');
  });

  it('is not drawn for any other key, even one that looks alike', () => {
    for (const other of ['', '0'.repeat(64), MAKER.slice(0, 63), `${MAKER.slice(0, 63)}9`, MAKER.toUpperCase(), ` ${MAKER}`]) {
      expect(isMaker(other)).toBe(false);
      for (const part of parts) expect(part({ pubkey: other })).toBeNull();
    }
    expect(isMaker(undefined)).toBe(false);
  });
});
