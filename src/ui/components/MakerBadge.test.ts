import { describe, expect, it } from 'vitest';
import { nip19 } from 'nostr-tools';
import { MAKER, OFFICIAL, hasOwnMark, isMaker, isOfficial } from '../../core/feed/maker';
import { MakerMark, MakerPill, MakerRing } from './MakerBadge';

const parts = [MakerMark, MakerPill, MakerRing];

describe('the badge of the maker', () => {
  it('is drawn for the one account, with a name for it', () => {
    for (const part of parts) expect(part({ pubkey: MAKER })).not.toBeNull();
    expect(MakerMark({ pubkey: MAKER })?.props['aria-label']).toBe('Maker of Nostru');
  });

  it('is another one for the account of Nostru itself', () => {
    for (const part of parts) expect(part({ pubkey: OFFICIAL })).not.toBeNull();
    expect(MakerMark({ pubkey: OFFICIAL })?.props.alt).toBe('The official account of Nostru');
    expect(isMaker(OFFICIAL)).toBe(false); // gives no badges and tells of no versions
    expect(nip19.npubEncode(OFFICIAL)).toBe('npub1aasr3th55hx2deupvjtlha3e5yrev3wglfupcjclh6tgewv7j0nsgvglre');
  });

  it('is not drawn for any other key, even one that looks alike', () => {
    for (const other of ['', '0'.repeat(64), MAKER.slice(0, 63), `${MAKER.slice(0, 63)}9`, MAKER.toUpperCase(), ` ${MAKER}`, `${OFFICIAL.slice(0, 63)}8`, OFFICIAL.toUpperCase()]) {
      expect(isMaker(other)).toBe(false);
      expect(isOfficial(other)).toBe(false);
      expect(hasOwnMark(other)).toBe(false);
      for (const part of parts) expect(part({ pubkey: other })).toBeNull();
    }
    expect(isMaker(undefined)).toBe(false);
  });
});
