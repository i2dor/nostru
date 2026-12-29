import { describe, it, expect } from 'vitest';
import { articleDate, newestVersions, rankLiked, readFeedAnswer, readFeedService, readPack, sortPacks, type Pack } from './explore';

const hex = (n: number) => n.toString(16).padStart(64, '0');
const event = (over: object) => ({ id: hex(999), kind: 1, pubkey: hex(1), created_at: 1000, content: '', tags: [] as string[][], ...over });

describe('newestVersions and articleDate', () => {
  it('keeps one version of each address', () => {
    const old = event({ id: hex(1), kind: 30023, created_at: 10, tags: [['d', 'a']] });
    const fresh = event({ id: hex(2), kind: 30023, created_at: 20, tags: [['d', 'a']] });
    const other = event({ id: hex(3), kind: 30023, created_at: 5, tags: [['d', 'b']] });
    expect(newestVersions([fresh, old, other]).map(e => e.id)).toEqual([hex(2), hex(3)]);
  });

  it('dates an article by its first day, but never in the future', () => {
    expect(articleDate(event({ created_at: 500, tags: [['published_at', '100']] }))).toBe(100);
    expect(articleDate(event({ created_at: 500, tags: [['published_at', '9999']] }))).toBe(500);
    expect(articleDate(event({ created_at: 500, tags: [['published_at', 'soon']] }))).toBe(500);
  });
});

describe('follow packs', () => {
  const tags = [['d', 'x'], ['title', 'Bitcoiners'], ['image', 'http://a.test/p.png'], ...[1, 2, 3, 3].map(n => ['p', hex(n)]), ['p', 'npub1bad']];

  it('reads a pack, each person once', () => {
    expect(readPack(event({ kind: 39089, tags }))).toMatchObject({
      address: `39089:${hex(1)}:x`, maker: hex(1), title: 'Bitcoiners', people: [hex(1), hex(2), hex(3)], picture: undefined,
    });
  });

  it('leaves out packs without a name or with almost nobody', () => {
    expect(readPack(event({ kind: 39089, tags: tags.filter(t => t[0] !== 'title') }))).toBeNull();
    expect(readPack(event({ kind: 39089, tags: tags.slice(0, 4) }))).toBeNull();
    expect(readPack(event({ kind: 1, tags }))).toBeNull();
  });

  it('puts the packs of people close to me first', () => {
    const pack = (maker: number, madeAt: number) => ({ maker: hex(maker), madeAt, address: `${maker}-${madeAt}` } as Pack);
    const { close, others } = sortPacks([pack(9, 1), pack(2, 1), pack(8, 5), pack(1, 1), pack(1, 7)], [hex(1), hex(2)]);
    expect(close.map(p => p.address)).toEqual(['1-7', '1-1', '2-1']);
    expect(others.map(p => p.address)).toEqual(['8-5', '9-1']);
  });
});

describe('feed services', () => {
  const now = 100 * 24 * 3600;
  const service = (data: object, over: object = {}) => readFeedService(event({
    kind: 31990, created_at: now - 100, tags: [['d', 's'], ['k', '5300']], content: JSON.stringify(data), ...over,
  }), now);

  it('reads the announcement', () => {
    expect(service({ name: 'Trending', about: 'x', image: 'https://a.test/i.png', amount: 'free' })).toEqual({
      address: `31990:${hex(1)}:s`, pubkey: hex(1), name: 'Trending', about: 'x', picture: 'https://a.test/i.png', personal: false,
    });
    expect(service({ name: 'For you', personalized: true })?.personal).toBe(true);
  });

  it('leaves out services that cost money, do other work, have no name or went silent', () => {
    expect(service({ name: 'Paid', amount: '5000' })).toBeNull();
    expect(service({ name: 'Translate' }, { tags: [['d', 's'], ['k', '5005']] })).toBeNull();
    expect(service({ about: 'no name' })).toBeNull();
    expect(service({ name: 'Old' }, { created_at: 5 })).toBeNull();
    expect(service({}, { content: 'not json' })).toBeNull();
    expect(service({}, { content: 'null' })).toBeNull();
  });

  it('reads the answer, with or without the outer brackets, and nothing else', () => {
    const tags = [['e', hex(5), 'wss://a.test'], ['a', `30023:${hex(6)}:my:article`], ['e', 'short'], ['p', hex(7)], 'x', null];
    const items = { ids: [hex(5)], addresses: [{ kind: 30023, pubkey: hex(6), d: 'my:article' }] };
    expect(readFeedAnswer(JSON.stringify(tags))).toEqual(items);
    expect(readFeedAnswer(JSON.stringify(tags).slice(1, -1))).toEqual(items);
    expect(readFeedAnswer('sorry')).toEqual({ ids: [], addresses: [] });
    expect(readFeedAnswer('{"a":1}')).toEqual({ ids: [], addresses: [] });
  });
});

describe('rankLiked', () => {
  const like = (who: number, post: number, over: object = {}) => event({ kind: 7, pubkey: hex(who), content: '+', tags: [['e', hex(post)]], ...over });

  it('counts people, not likes, and leaves out dislikes', () => {
    const ranked = rankLiked([
      like(1, 100), like(1, 100), like(2, 100), like(1, 200), like(2, 200), like(3, 200),
      like(4, 100, { content: '-' }), event({ kind: 6, pubkey: hex(5), tags: [['e', hex(200)]] }),
    ]);
    expect(ranked).toEqual([{ id: hex(200), people: 4 }, { id: hex(100), people: 2 }]);
  });

  it('a like in a conversation counts for the last post named', () => {
    expect(rankLiked([like(1, 1, { tags: [['e', hex(300)], ['e', hex(400)]] })])).toEqual([{ id: hex(400), people: 1 }]);
  });

  it('leaves out posts with one like when there are enough others', () => {
    const many = Array.from({ length: 10 }, (_, i) => [like(1, i + 1), like(2, i + 1)]).flat();
    expect(rankLiked([...many, like(3, 500)])).toHaveLength(10);
  });
});
