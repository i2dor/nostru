import { describe, it, expect } from 'vitest';
import { actionFor, actionLabel, canRemember, isPlainHttp, previewFor, siteOrigin } from './policy';

const pk = 'a'.repeat(64);

describe('actionFor', () => {
  it('splits signing by event kind', () => {
    expect(actionFor('signEvent', { event: { kind: 1 } })).toBe('sign:1');
    expect(actionFor('signEvent', { event: { kind: 7 } })).toBe('sign:7');
  });

  it('refuses a missing or odd kind', () => {
    for (const kind of [undefined, '1', 1.5, -1, 70000, NaN]) {
      expect(() => actionFor('signEvent', { event: { kind } })).toThrow('invalid event kind');
    }
    expect(() => actionFor('signEvent', undefined)).toThrow('invalid event kind');
  });

  it('keeps identity, encrypt and decrypt apart', () => {
    expect(actionFor('getPublicKey', undefined)).toBe('identity');
    expect(actionFor('getRelays', undefined)).toBe('identity');
    expect(actionFor('nip04.encrypt', {})).toBe('encrypt');
    expect(actionFor('nip44.encrypt', {})).toBe('encrypt');
    expect(actionFor('nip04.decrypt', {})).toBe('decrypt');
    expect(actionFor('nip44.decrypt', {})).toBe('decrypt');
  });

  it('refuses an unknown method', () => {
    expect(() => actionFor('exportKey' as 'getPublicKey', {})).toThrow('Unknown');
  });
});

describe('canRemember', () => {
  it('always asks before profile, follows, deletion, lists, relays, website sign-in and payment address', () => {
    for (const kind of [0, 3, 5, 62, 10000, 10001, 10002, 10003, 10019, 10050, 10063, 17375, 24242, 27235, 30352]) {
      expect(canRemember(`sign:${kind}`), String(kind)).toBe(false);
    }
  });

  it('may remember the everyday actions', () => {
    for (const a of ['identity', 'encrypt', 'decrypt', 'sign:1', 'sign:7', 'sign:22242'] as const) {
      expect(canRemember(a), a).toBe(true);
    }
  });
});

describe('actionLabel', () => {
  it('names known kinds and gives the number of the others', () => {
    expect(actionLabel('sign:3')).toBe('Change who you follow');
    expect(actionLabel('sign:31990')).toBe('Sign an event of kind 31990');
  });
});

describe('previewFor', () => {
  it('names a date that is not now', () => {
    const now = Math.floor(Date.now() / 1000);
    expect(previewFor('signEvent', { event: { kind: 1, content: '', tags: [], created_at: now - 60 } })).not.toHaveProperty('at');
    expect(previewFor('signEvent', { event: { kind: 1, content: '', tags: [], created_at: now + 30 } })).not.toHaveProperty('at');
    expect(previewFor('signEvent', { event: { kind: 1, content: '', tags: [], created_at: now + 300 } }).at).toBe(now + 300);
    expect(previewFor('signEvent', { event: { kind: 1, content: '', tags: [], created_at: now + 86_400 } }).at).toBe(now + 86_400);
  });

  it('shows the text and the tags, both limited, and how long they are', () => {
    const tags = Array.from({ length: 2003 }, (_, i) => ['p', String(i)]);
    const p = previewFor('signEvent', { event: { kind: 1, content: 'x'.repeat(25_000), tags } });
    expect(p).toMatchObject({ cut: true, letters: 25_000, moreTags: 3 });
    expect(p.content).toHaveLength(20_000);
    expect(p.tags).toHaveLength(2000);
    expect(p.tags?.[0]).toBe('p 0');
    expect(previewFor('signEvent', { event: { kind: 1, content: '', tags: [['p', 'y'.repeat(500)]] } }).tags?.[0]).toMatch(/^p y+\.\.\. \(cut\)$/);
  });

  it('keeps the window light when the tags are very long', () => {
    const p = previewFor('signEvent', { event: { kind: 1, content: '', tags: Array.from({ length: 2000 }, () => ['x', 'y'.repeat(400)]) } });
    expect(p.tags!.join('').length).toBeLessThanOrEqual(300_000);
    expect(p.tags!.length + p.moreTags!).toBe(2000);
  });

  it('says how many posts one yes deletes, and how many people are followed after it', () => {
    const tags = [...Array.from({ length: 200 }, () => ['e', 'a'.repeat(64)]), ['a', '30023:x:y'], ['k', '1']];
    expect(previewFor('signEvent', { event: { kind: 5, content: '', tags } })).toMatchObject({ facts: [['Deletes', '201 posts']], moreTags: 0 });
    expect(previewFor('signEvent', { event: { kind: 3, content: '', tags: [['p', 'a'], ['p', 'b'], ['t', 'c']] } }).facts).toEqual([['Then you follow', '2 people']]);
  });

  it('shows signs that are not seen, or that turn the text around', () => {
    const p = previewFor('signEvent', { event: { kind: 1, content: 'a\u202eb\u200bc\nd', tags: [['x', 'e\n\n\nf\u2066']] } });
    expect(p.content).toBe('a\u25a1b\u25a1c\nd');
    expect(p.tags).toEqual(['x e f\u25a1']);
  });

  it('says first where the zaps of a new profile would go', () => {
    const facts = (content: string) => previewFor('signEvent', { event: { kind: 0, content, tags: [] } }).facts;
    expect(facts(JSON.stringify({ about: 'x'.repeat(5000), name: 'ana', lud16: 'thief@evil.example' }))).toEqual([['Zaps go to', 'thief@evil.example'], ['Name', 'ana']]);
    expect(facts('{"name":"ana"}')?.[0]).toEqual(['Zaps go to', 'nobody: it has no Lightning address']);
    for (const wrong of ['', 'null', '[]', 'x']) expect(facts(wrong)?.[0][0]).toBe('Careful');
    expect(previewFor('signEvent', { event: { kind: 1, content: '{}', tags: [] } }).facts).toBeUndefined();
  });

  it('shows the address a website sign-in is for', () => {
    const p = previewFor('signEvent', { event: { kind: 27235, content: '', tags: [['u', 'https://other.example/login']] } });
    expect(p.tags).toEqual(['u https://other.example/login']);
  });

  it('shows the other person only for a valid key, and the text that would go to them', () => {
    expect(previewFor('nip44.encrypt', { pubkey: pk.toUpperCase(), plaintext: 'secret' })).toEqual({ peer: pk, content: 'secret', cut: false, letters: 6 });
    expect(previewFor('nip44.decrypt', { pubkey: 'npub1x', ciphertext: 'c' })).toEqual({});
    expect(previewFor('signEvent', null)).toEqual({ content: '', cut: false, letters: 0, tags: [], moreTags: 0 });
  });
});

describe('siteOrigin', () => {
  it('takes websites only', () => {
    expect(siteOrigin('https://site.example')).toBe('https://site.example');
    expect(siteOrigin('https://site.example/a?b=c')).toBe('https://site.example');
    expect(siteOrigin('http://localhost:3000')).toBe('http://localhost:3000');
    for (const o of [undefined, '', 'null', 'file:///tmp/a', 'chrome-extension://abc', 'data:,x']) {
      expect(siteOrigin(o), String(o)).toBe(null);
    }
  });
});

describe('isPlainHttp', () => {
  it('is true for http pages, except on this computer', () => {
    expect(isPlainHttp('http://site.example')).toBe(true);
    expect(isPlainHttp('http://umbrel.local:3000')).toBe(true);
    for (const o of ['https://site.example', 'http://localhost:3000', 'http://127.0.0.1:8080']) {
      expect(isPlainHttp(o), o).toBe(false);
    }
  });
});

describe('the word about new versions', () => {
  it('is never signed for a website', () => {
    const ask = (d: string) => actionFor('signEvent', { event: { kind: 30078, tags: [['d', d]], content: '' } });
    expect(() => ask('nostru:release')).toThrow('only Nostru');
    expect(ask('another-app')).toBe('sign:30078');
  });
});
