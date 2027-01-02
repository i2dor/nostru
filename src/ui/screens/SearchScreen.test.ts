import { describe, it, expect, vi } from 'vitest';
import { buildFilter } from './SearchScreen';
import { SEARCH_RELAYS, relaysForFilter } from '../../core/search/searchRelays';
import { authorState } from '../../core/search/searchState';
import { parseQuery } from '../../core/search/parseQuery';

vi.mock('../feed/hooks', () => ({ useFeed: vi.fn(() => ({ events: [], eose: false })) }));
vi.mock('../context/AccountContext', () => ({ useAccount: vi.fn(() => ({ session: { status: 'locked' } })) }));
vi.mock('../components/NoteCard', () => ({ NoteCard: vi.fn(() => null) }));

describe('buildFilter', () => {
  it('uses NIP-50 search field for plain text', () => {
    const f = buildFilter('bitcoin');
    expect(f.search).toBe('bitcoin');
    expect(f['#t']).toBeUndefined();
    expect(f.kinds).toContain(1);
  });

  it('uses #t tag for hashtag queries', () => {
    const f = buildFilter('#nostr');
    expect(f['#t']).toEqual(['nostr']);
    expect(f.search).toBeUndefined();
  });

  it('lowercases the hashtag', () => {
    const f = buildFilter('#Bitcoin');
    expect(f['#t']).toEqual(['bitcoin']);
  });

  it('limits results', () => {
    expect(buildFilter('test').limit).toBe(50);
    expect(buildFilter('#tag').limit).toBe(50);
  });
});

const author = '7'.padStart(64, '0');
const mine = ['wss://a.example', 'wss://b.example'];

describe('what a search asks, and where', () => {
  it('sends words only to search relays, also with an author', () => {
    expect(relaysForFilter(buildFilter('bitcoin', 'notes'), mine)).toEqual([...SEARCH_RELAYS]);
    expect(relaysForFilter(buildFilter('bitcoin', 'notes', author), mine)).toEqual([...SEARCH_RELAYS]);
    expect(relaysForFilter(buildFilter('#bitcoin', 'notes'), mine)).toEqual([...mine, ...SEARCH_RELAYS]);
    expect(relaysForFilter(buildFilter('', 'notes', author), mine)).toEqual([...mine, ...SEARCH_RELAYS]);
  });

  it('looks for a hashtag among tags, for articles too', () => {
    const filter = buildFilter('#Bitcoin', 'articles');
    expect(filter['#t']).toEqual(['bitcoin']);
    expect('search' in filter).toBe(false);
    expect(filter.kinds).toEqual([30023]);
  });

  it('finds the answers that someone got, among notes', () => {
    const filter = buildFilter('', 'notes', '', '', '', author);
    expect(filter).toMatchObject({ kinds: [1, 1111, 1244], '#p': [author] });
    expect('#p' in buildFilter('x', 'articles', '', '', '', author)).toBe(false);
  });

  it('never searches with half an author', () => {
    expect(authorState('npub1abc')).toEqual({ invalid: true });
    expect(authorState('  ')).toEqual({ invalid: false });
    expect(authorState(author)).toEqual({ pubkey: author, invalid: false });
    expect('authors' in buildFilter('x', 'notes', 'npub1abc')).toBe(false);
    expect(parseQuery(author)).toEqual({ action: 'open-profile', pubkey: author });
  });
});

describe('SearchScreen module API', () => {
  it('exports SearchScreen as a function', async () => {
    const { SearchScreen } = await import('./SearchScreen');
    expect(typeof SearchScreen).toBe('function');
  });
});
