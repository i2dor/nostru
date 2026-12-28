import { describe, it, expect } from 'vitest';
import { SEARCH_RELAYS, relaysForFilter } from './searchRelays';
import { buildFilter } from '../../ui/screens/SearchScreen';

const CONFIGURED = ['wss://relay.damus.io', 'wss://nos.lol'];

describe('searchRelays', () => {
  it('[2f-01] should contain exactly the two correct search relays', () => {
    expect(SEARCH_RELAYS).toHaveLength(2);
    expect(SEARCH_RELAYS).toContain('wss://search.nos.today');
    expect(SEARCH_RELAYS).toContain('wss://relay.ditto.pub');
  });

  it('[2f-02] should include configured relays and SEARCH_RELAYS for hashtag search', () => {
    const result = relaysForFilter({ kinds: [1], '#t': ['bitcoin'] }, CONFIGURED);
    for (const r of CONFIGURED) expect(result).toContain(r);
    for (const r of SEARCH_RELAYS) expect(result).toContain(r);
  });

  it('[2f-03] should use only SEARCH_RELAYS for plain text search', () => {
    const result = relaysForFilter({ kinds: [1], search: 'bitcoin' }, CONFIGURED);
    expect(result).toHaveLength(SEARCH_RELAYS.length);
    for (const r of SEARCH_RELAYS) expect(result).toContain(r);
    for (const r of CONFIGURED) expect(result).not.toContain(r);
  });

  it('[2f-04] should not add a search key when query is a hashtag', () => {
    const filter = buildFilter('#bitcoin', 'notes');
    expect('search' in filter).toBe(false);
    expect(filter['#t']).toEqual(['bitcoin']);
  });
});
