import { describe, it, expect } from 'vitest';
import { naddrEncode, npubEncode, noteEncode, nprofileEncode, neventEncode } from 'nostr-tools/nip19';
import { parseQuery, parseNpubToHex } from './parseQuery';
import { buildFilter } from '../../ui/screens/SearchScreen';

const TEST_PUBKEY = 'deadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeef';
const TEST_NOTE_ID = 'cafe1234cafe1234cafe1234cafe1234cafe1234cafe1234cafe1234cafe1234';
const TEST_NPUB = npubEncode(TEST_PUBKEY);
const TEST_NPROFILE = nprofileEncode({ pubkey: TEST_PUBKEY, relays: [] });
const TEST_NOTE = noteEncode(TEST_NOTE_ID);
const TEST_NEVENT = neventEncode({ id: TEST_NOTE_ID, relays: [] });

describe('parseQuery', () => {
  it('[2f-05] should navigate to profile for npub input', () => {
    const result = parseQuery(TEST_NPUB);
    expect(result).toEqual({ action: 'open-profile', pubkey: TEST_PUBKEY });
  });

  it('[2f-06] should navigate to profile for nprofile input', () => {
    const result = parseQuery(TEST_NPROFILE);
    expect(result).toEqual({ action: 'open-profile', pubkey: TEST_PUBKEY });
  });

  it('[2f-07] should navigate to note for note bech32 input', () => {
    const result = parseQuery(TEST_NOTE);
    expect(result).toEqual({ action: 'open-note', id: TEST_NOTE_ID });
  });

  it('[2f-07] should navigate to note for nevent bech32 input', () => {
    const result = parseQuery(TEST_NEVENT);
    expect(result).toEqual({ action: 'open-note', id: TEST_NOTE_ID });
  });

  it('opens a code at the end of a link', () => {
    expect(parseQuery(`https://njump.me/${TEST_NEVENT}`)).toEqual({ action: 'open-note', id: TEST_NOTE_ID });
    expect(parseQuery(`nostr:${TEST_NPUB}`)).toEqual({ action: 'open-profile', pubkey: TEST_PUBKEY });
    expect(parseQuery('https://a.test/news')).toBeNull();
    expect(parseQuery(`look at ${TEST_NEVENT}`)).toBeNull();
  });

  it('opens an address, such as that of a live or an article', () => {
    const code = naddrEncode({ kind: 30311, pubkey: TEST_PUBKEY, identifier: 'my:live' });
    const address = { action: 'open-address', kind: 30311, pubkey: TEST_PUBKEY, identifier: 'my:live' };
    expect(parseQuery(code)).toEqual(address);
    expect(parseQuery(`https://zap.stream/${code}`)).toEqual(address);
  });

  it('[2f-08] should decode npub to hex in author field', () => {
    const hexResult = parseNpubToHex(TEST_NPUB);
    expect(hexResult).toBe(TEST_PUBKEY);
  });

  it('[2f-08] should accept hex as author input unchanged', () => {
    const hexResult = parseNpubToHex(TEST_PUBKEY);
    expect(hexResult).toBe(TEST_PUBKEY);
  });

  it('[2f-08] should produce authors filter using decoded pubkey from npub', () => {
    const filter = buildFilter('', 'notes', TEST_NPUB);
    expect(filter.authors).toEqual([TEST_PUBKEY]);
  });

  it('should return null for a plain search query', () => {
    expect(parseQuery('bitcoin')).toBeNull();
  });

  it('should return null for empty input', () => {
    expect(parseQuery('')).toBeNull();
  });
});
