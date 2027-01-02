import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { NostrEvent } from 'nostr-tools';

vi.mock('../store/draftPictures', () => ({ dropPictures: vi.fn(async () => {}), copyPictures: vi.fn(async (_p: string, _f: string, _t: string, pictures: object[]) => pictures) }));
import { dropArticle, getArticles, putArticle } from '../store/articles';
import { dropDrafts, getDrafts, markScheduled, putDraft, type Draft } from '../store/drafts';
import { changeShared, getSharedDrafts } from '../store/sharedDrafts';
import { copiesOf, onlyHere, shareDrafts, type Line } from './share';
import { DRAFT_KIND } from './wrap';

const ME = 'a'.repeat(64);
const KEY = '1'.repeat(64);
type Store = Record<string, unknown>;
let store: Store = {};
let relay: NostrEvent[] = [];
let held: string[] = [];
let clock = 1_800_000_000;
let count = 0;
let broken = false;
const pc: { a: Store; b: Store } = { a: {}, b: {} };

const line: Line = {
  encrypt: async text => `sealed:${text}`,
  decrypt: async text => { if (!text.startsWith('sealed:')) throw new Error('not for you'); return text.slice(7); },
  send: async event => {
    if (broken) throw new Error('No relay took it.');
    const d = event.tags[0][1];
    const old = relay.find(e => e.tags[0][1] === d);
    if (old && old.created_at >= event.created_at) return; // as a relay does
    const id = String(++count).padStart(64, '0');
    relay = [...relay.filter(e => e !== old), { ...event, pubkey: ME, sig: '', id }];
    return id;
  },
};

beforeEach(() => {
  pc.a = {}; pc.b = {}; store = pc.a; relay = []; held = []; broken = false; clock += 1_000_000;
  vi.spyOn(Date, 'now').mockImplementation(() => clock * 1000);
  const copy = (x: unknown) => JSON.parse(JSON.stringify(x)) as unknown;
  vi.stubGlobal('navigator', { locks: { request: (_n: string, what: () => Promise<unknown>) => what(), query: async () => ({ held: held.map(name => ({ name })) }) } });
  vi.stubGlobal('chrome', { storage: { local: {
    get: async (k: string | string[]) => Object.fromEntries([k].flat().filter(x => x in store).map(x => [x, copy(store[x])])),
    set: async (o: object) => { Object.assign(store, copy(o)); },
    remove: async (k: string) => { delete store[k]; },
  } } });
});

const draft = (id: string, text: string): Draft => ({ id, at: clock, text, pictures: [], source: null });
const write = (id: string, text: string) => putDraft(ME, KEY, draft(id, text));
const turnOn = () => changeShared(ME, before => ({ ...before, on: true }));
const sync = async () => { clock += 10; return shareDrafts(ME, KEY, relay, line); };
const at = async <T>(who: 'a' | 'b', what: () => Promise<T>): Promise<T> => { store = pc[who]; return what(); };
const texts = async () => (await getDrafts(ME, KEY)).map(d => d.text).sort();
const both = async () => [await at('a', texts), await at('b', texts)];
const begin = async () => {
  await at('a', async () => { await turnOn(); await write('one', 'hello'); await sync(); });
  await at('b', async () => { await turnOn(); await sync(); });
};

describe('sharing drafts', () => {
  it('sends nothing before it is turned on', async () => {
    await write('one', 'hello');
    await sync();
    expect(relay).toEqual([]);
    expect((await getSharedDrafts(ME)).copies).toEqual({});
  });

  it('brings drafts and articles to the other computer, and sends them only once', async () => {
    await begin();
    await at('a', async () => { await putArticle(ME, KEY, { id: 'art', at: 1, title: 'T', summary: '', image: '', topics: '', text: 'x' }); await sync(); await sync(); });
    await at('b', async () => { await sync(); await sync(); });
    expect(await both()).toEqual([['hello'], ['hello']]);
    expect((await at('b', () => getArticles(ME, KEY)))[0]).toMatchObject({ id: 'art', title: 'T' });
    expect(count).toBe(relay.length);
    expect(relay.map(e => [e.kind, e.tags[1]])).toEqual([[DRAFT_KIND, ['k', '1']], [DRAFT_KIND, ['k', '30023']]]);
    expect(relay[0].tags[2]).toEqual(['expiration', String(relay[0].created_at + 90 * 24 * 3600)]);
  });

  it('follows changes and deletions, both ways', async () => {
    await begin();
    await at('b', async () => { await write('one', 'changed'); await sync(); });
    await at('a', sync);
    expect(await both()).toEqual([['changed'], ['changed']]);
    await at('a', async () => { await dropDrafts(ME, KEY, ['one']); await sync(); });
    expect(relay[0].content).toBe('');
    await at('b', sync);
    expect(await both()).toEqual([[], []]);
    await at('b', sync);
    expect(relay[0].content).toBe('');
  });

  it('keeps both versions when both changed', async () => {
    await begin();
    await at('a', async () => { await write('one', 'from a'); await sync(); });
    await at('b', async () => { await write('one', 'from b'); await sync(); });
    await at('a', sync);
    expect(await both()).toEqual([['from a', 'from b'], ['from a', 'from b']]);
  });

  it('keeps both versions when both were sent in the same moment', async () => {
    for (const later of [0, 2]) {
      pc.a = {}; pc.b = {}; relay = [];
      await begin();
      clock += 10;
      const before = relay;
      await at('a', async () => { await write('one', 'from a'); await shareDrafts(ME, KEY, before, line); });
      const fromA = relay;
      relay = before; // what a sent is not here yet
      clock += later;
      await at('b', async () => { await write('one', 'from b'); await shareDrafts(ME, KEY, before, line); });
      // Of one second relays keep the lower number
      if (!later) relay = [{ ...relay[0], id: '0'.repeat(64) }];
      await at('b', () => shareDrafts(ME, KEY, [...fromA, ...relay], line));
      await at('a', () => shareDrafts(ME, KEY, [...fromA, ...relay], line));
      const sent = count;
      for (let i = 0; i < 3; i++) { await at('b', sync); await at('a', sync); }
      expect(await both()).toEqual([['from a', 'from b'], ['from a', 'from b']]);
      expect(count).toBe(sent); // and they come to rest
    }
  });

  it('keeps both versions when one computer sent its own without having seen the other, however much later', async () => {
    await begin();
    const before = relay;
    await at('a', async () => { await write('one', 'from a'); await sync(); });
    clock += 5000; relay = before;
    await at('b', async () => { await write('one', 'from b'); await sync(); });
    for (let i = 0; i < 3; i++) { await at('a', sync); await at('b', sync); }
    expect(await both()).toEqual([['from a', 'from b'], ['from a', 'from b']]);
    const sent = count;
    await at('a', sync); await at('b', sync);
    expect(count).toBe(sent);
  });

  it('makes no second draft of changes that follow each other, also within a second', async () => {
    await begin();
    await at('b', async () => { await write('one', 'two'); await shareDrafts(ME, KEY, relay, line); });
    await at('a', async () => { await shareDrafts(ME, KEY, relay, line); await write('one', 'three'); await shareDrafts(ME, KEY, relay, line); });
    await at('b', () => shareDrafts(ME, KEY, relay, line));
    await at('a', () => shareDrafts(ME, KEY, relay, line));
    expect(await both()).toEqual([['three'], ['three']]);
  });

  it('is not held up by a clock that runs a year ahead', async () => {
    await begin();
    const right = clock;
    clock += 365 * 24 * 3600;
    await at('b', async () => { await write('one', 'from next year'); await sync(); });
    clock = right;
    const asked: string[][] = [];
    const real: Line = { ...line, send: async event => {
      if (event.kind === 5) { asked.push(event.tags[0]); relay = relay.filter(e => e.id !== event.tags[0][1]); return; }
      return line.send(event);
    } };
    const wrong = relay[0].id;
    await at('a', () => shareDrafts(ME, KEY, relay, real));
    expect(asked).toEqual([['e', wrong]]);
    expect(relay[0].created_at).toBeLessThan(right + 60);
    await at('a', async () => { await write('one', 'now'); clock += 10; await shareDrafts(ME, KEY, relay, real); });
    await at('b', () => shareDrafts(ME, KEY, relay, real));
    expect((await both())[0]).toEqual(['now']);
    expect((await both())[1]).toContain('now');
  });

  it('sends all again to relays that have nothing yet', async () => {
    await at('a', async () => { await turnOn(); await write('one', 'hello'); await shareDrafts(ME, KEY, relay, { ...line, relays: ['wss://a'] }); });
    const before = count;
    await at('a', () => shareDrafts(ME, KEY, relay, { ...line, relays: ['wss://a'] }));
    expect(count).toBe(before);
    relay = [];
    await at('a', () => shareDrafts(ME, KEY, relay, { ...line, relays: ['wss://a', 'wss://b'] }));
    await at('a', () => shareDrafts(ME, KEY, relay, { ...line, relays: ['wss://a', 'wss://b'] }));
    expect(count).toBe(before + 1);
    expect((await at('a', () => getSharedDrafts(ME))).relays).toEqual(['wss://a', 'wss://b']);
  });

  it('does not bring back what was deleted, when a slow relay still has the text', async () => {
    await begin();
    const old = relay;
    await at('a', async () => { await dropDrafts(ME, KEY, ['one']); await sync(); });
    pc.b = {};
    await at('b', async () => { await turnOn(); await sync(); });
    relay = old;
    await at('b', sync);
    expect(await at('b', texts)).toEqual([]);
  });

  it('keeps what is too long for relays here, and makes no heap of copies', async () => {
    await begin();
    await at('b', async () => { await write('one', 'x'.repeat(70_000)); await sync(); });
    for (const text of ['two', 'three', 'four']) {
      await at('a', async () => { await write('one', text); await sync(); });
      await at('b', sync);
    }
    expect((await at('b', texts)).map(t => t.length)).toEqual([4, 70_000]);
    expect(await at('a', texts)).toEqual(['four']);
  });

  it('leaves a draft alone that is opened while a phone answers', async () => {
    await begin();
    await at('a', async () => { await write('one', 'from a'); await sync(); });
    await at('b', () => shareDrafts(ME, KEY, relay, { ...line, decrypt: async text => { held = ['nostru:draft:one']; return line.decrypt(text); } }));
    expect(await at('b', texts)).toEqual(['hello']);
    held = [];
    await at('b', sync);
    expect(await at('b', texts)).toEqual(['from a']);
  });

  it('sends nothing any more once it is turned off', async () => {
    await turnOn();
    await write('one', 'hello');
    await shareDrafts(ME, KEY, relay, { ...line, encrypt: async text => { await changeShared(ME, before => ({ ...before, on: false })); return line.encrypt(text); } });
    expect(relay).toEqual([]);
  });

  it('keeps what one changed while the other deleted it', async () => {
    await begin();
    await at('a', async () => { await write('one', 'changed'); await sync(); });
    await at('b', async () => { await dropDrafts(ME, KEY, ['one']); await sync(); });
    await at('a', sync);
    expect(await both()).toEqual([['changed'], ['changed']]);
    await at('b', async () => { await write('one', 'again'); });
    await at('a', async () => { await dropDrafts(ME, KEY, ['one']); await sync(); });
    await at('b', sync);
    await at('a', sync);
    expect(await both()).toEqual([['again'], ['again']]);
  });

  it('never deletes there only because nothing is found here', async () => {
    await begin();
    await at('a', async () => { delete store[`nostru:drafts:${ME}`]; await sync(); });
    expect(relay[0].content).not.toBe('');
  });

  it('does not touch a draft that is open, and sends nothing over the newer one', async () => {
    await begin();
    await at('a', async () => { await write('one', 'from a'); await sync(); });
    held = ['nostru:draft:one'];
    await at('b', async () => { await sync(); await write('one', 'typing'); await sync(); });
    expect(await at('b', texts)).toEqual(['typing']);
    expect(relay).toHaveLength(1);
    held = [];
    await at('b', sync);
    expect(await at('b', texts)).toEqual(['from a', 'typing']);
  });

  it('waits for the end of the writing when a phone signs', async () => {
    await turnOn();
    await write('one', 'typing');
    held = ['nostru:draft:one'];
    await shareDrafts(ME, KEY, relay, { ...line, slow: true });
    expect(relay).toEqual([]);
    held = [];
    await shareDrafts(ME, KEY, relay, { ...line, slow: true });
    expect(relay).toHaveLength(1);
  });

  it('takes a post that waits for its hour away from the others, and gives it back', async () => {
    await begin();
    await at('a', async () => { await markScheduled(ME, KEY, 'one', true); await sync(); });
    await at('b', sync);
    expect(await both()).toEqual([['hello'], []]);
    await at('a', async () => { await markScheduled(ME, KEY, 'one', false); await sync(); });
    await at('b', sync);
    expect(await both()).toEqual([['hello'], ['hello']]);
  });

  it('says what did not go out, and tries it again', async () => {
    await turnOn();
    await write('one', 'hello');
    await write('two', 'x'.repeat(70_000));
    broken = true;
    expect(await sync()).toBe('No relay took it.');
    expect((await onlyHere(ME, KEY)).yet).toContain('one');
    broken = false;
    expect(await sync()).toBeNull();
    expect(await onlyHere(ME, KEY)).toEqual({ yet: [], large: ['two'] });
    expect(relay).toHaveLength(1);
    expect(await copiesOf(ME)).toContain(`31234:${ME}:one`);
  });

  it('deletes there too what was deleted while it was on its way', async () => {
    await turnOn();
    await write('one', 'hello');
    await shareDrafts(ME, KEY, relay, { ...line, encrypt: async text => { await dropDrafts(ME, KEY, ['one']); return line.encrypt(text); } });
    expect(relay[0].content).not.toBe('');
    await sync();
    expect(relay[0].content).toBe('');
  });

  it('goes on past a copy that cannot be opened, and leaves it alone', async () => {
    await turnOn();
    const bad = { id: 'f'.repeat(64), sig: '', pubkey: ME, kind: DRAFT_KIND, created_at: clock, content: 'broken', tags: [['d', 'bad'], ['k', '1']] };
    relay = [bad, { ...bad, id: 'e'.repeat(64), pubkey: 'b'.repeat(64), tags: [['d', 'theirs'], ['k', '1']] }];
    await write('one', 'hello');
    expect(await sync()).toBe('not for you');
    expect(relay).toHaveLength(3);
    expect(await sync()).toBeNull(); // not asked again at once
    expect(relay).toContain(bad);
  });

  it('sends a draft again before the relays forget it', async () => {
    await begin();
    clock += 61 * 24 * 3600;
    const before = count;
    await at('a', sync);
    expect(count).toBe(before + 1);
    await at('b', sync);
    expect(await both()).toEqual([['hello'], ['hello']]);
    await at('a', async () => { await dropArticle(ME, KEY, 'never'); });
    expect((await at('a', () => getSharedDrafts(ME))).gone).toEqual([]);
  });
});
