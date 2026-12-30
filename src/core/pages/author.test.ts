import { afterEach, describe, expect, it, vi } from 'vitest';
import { naddrEncode, neventEncode, nprofileEncode, npubEncode } from 'nostr-tools/nip19';
import { authorOfSite, authorsFrom, namesSite } from './author';

const A = 'a'.repeat(64), B = 'b'.repeat(64);
const PAGE = 'https://example.com/post';

describe('who made a page', () => {
  it('believes first what the page says about its author', () => {
    expect(authorsFrom(PAGE, { said: [`nostr:${nprofileEncode({ pubkey: A })}`], linked: [npubEncode(B)], text: [] })).toEqual([{ pubkey: A, in: 'said' }]);
  });

  it('reads the person from the address of the page', () => {
    expect(authorsFrom(`https://njump.me/${npubEncode(A)}`, null)).toEqual([{ pubkey: A, in: 'address' }]);
    expect(authorsFrom(`https://habla.news/a/${naddrEncode({ identifier: 'x', pubkey: B, kind: 30023 })}`, null)).toEqual([{ pubkey: B, in: 'address' }]);
    expect(authorsFrom(`https://njump.me/${neventEncode({ id: A })}`, null)).toEqual([]);
  });

  it('takes a link only when it is the only person there', () => {
    const link = (pubkey: string) => `https://primal.net/p/${npubEncode(pubkey)}`;
    expect(authorsFrom(PAGE, { said: [], linked: [link(A), `nostr:${npubEncode(A)}`], text: [npubEncode(B)] })).toEqual([{ pubkey: A, in: 'linked' }]);
    expect(authorsFrom(PAGE, { said: [], linked: [link(A), link(B)], text: [] })).toEqual([]);
    expect(authorsFrom(PAGE, { said: [], linked: [], text: [npubEncode(B)] })).toEqual([{ pubkey: B, in: 'linked' }]);
  });

  it('stands a page that answers nonsense', () => {
    for (const found of [undefined, 'x', { said: 5 }, { linked: [{}, null, 'npub1qqqqqqqqqqqqqqqqqqqqqqqqqqqqq'] }]) expect(authorsFrom(PAGE, found)).toEqual([]);
    expect(authorsFrom('https://example.com/%E0%A4%A', null)).toEqual([]);
  });

  it('says when the profile names the site too', () => {
    expect(namesSite({ website: 'www.Example.com/me' }, false, PAGE)).toBe(true);
    expect(namesSite({ nip05: 'ana@example.com' }, true, PAGE)).toBe(true);
    expect(namesSite({ nip05: 'ana@example.com' }, false, PAGE)).toBe(false);
    expect(namesSite({ website: 'https://example.com.evil.test' }, true, PAGE)).toBe(false);
    expect(namesSite({ website: 'https://github.com/ana' }, true, 'https://github.com/someone/else')).toBe(false);
    expect(namesSite(null, true, PAGE)).toBe(false);
  });
});

describe('the account of a website', () => {
  afterEach(() => { vi.unstubAllGlobals(); });
  const answer = (body: unknown, status = 200) => {
    const fetcher = vi.fn(async (_url: string) => new Response(JSON.stringify(body), { status }));
    vi.stubGlobal('fetch', fetcher);
    return fetcher;
  };

  it('asks the site for the name _', async () => {
    const fetcher = answer({ names: { _: A, bob: B } });
    expect(await authorOfSite(PAGE)).toEqual({ pubkey: A, in: 'site' });
    expect(fetcher.mock.calls[0][0]).toBe('https://example.com/.well-known/nostr.json?name=_');
  });

  it('finds nobody without that name, on an error, and on sites where everyone writes', async () => {
    answer({ names: { bob: B } });
    expect(await authorOfSite(PAGE)).toBeNull();
    answer({ names: { _: 'npub' } });
    expect(await authorOfSite(PAGE)).toBeNull();
    answer({}, 404);
    expect(await authorOfSite(PAGE)).toBeNull();
    const fetcher = answer({ names: { _: A } });
    expect(await authorOfSite('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toBeNull();
    expect(await authorOfSite('https://old.reddit.com/r/nostr')).toBeNull();
    expect(fetcher).not.toHaveBeenCalled();
  });
});
