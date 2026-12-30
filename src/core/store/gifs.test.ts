import { beforeEach, describe, expect, it, vi } from 'vitest';
import { addGifs, dropGif, getGifs, gifAddress, keepGif } from './gifs';

let store: Record<string, unknown> = {};
vi.stubGlobal('chrome', { storage: { local: { get: async (k: string) => ({ [k]: store[k] }), set: async (v: object) => { Object.assign(store, v); } } } });
beforeEach(() => { store = {}; });

describe('gifAddress', () => {
  it('takes GIFs, also the ones that GIPHY shows as WebP, without what says who looked', () => {
    expect(gifAddress('https://a.test/x/cat.GIF?v=2#top')).toBe('https://a.test/x/cat.GIF?v=2');
    expect(gifAddress('https://media2.giphy.com/media/v1.Y2lk/abc/200w.webp?cid=1&ct=g')).toBe('https://media2.giphy.com/media/v1.Y2lk/abc/200w.gif');
    expect(gifAddress('https://media.tenor.com/abc/cat.gif?itemid=5')).toBe('https://media.tenor.com/abc/cat.gif');
  });

  it('takes nothing else', () => {
    for (const no of [undefined, '', 'cat.gif', 'http://a.test/cat.gif', 'data:image/gif;base64,AAAA', 'https://a.test/cat.png', 'https://a.test/cat.gif/page', 'https://u:p@a.test/cat.gif', 'https://notgiphy.com/a.webp']) {
      expect(gifAddress(no)).toBeNull();
    }
  });
});

describe('the collection', () => {
  it('has the newest first, each one once', async () => {
    expect(await keepGif('https://a.test/1.gif')).toBe(true);
    await keepGif('https://a.test/2.gif');
    await keepGif('https://a.test/1.gif');
    expect(await keepGif('https://a.test/3.png')).toBe(false);
    expect(await getGifs()).toEqual(['https://a.test/1.gif', 'https://a.test/2.gif']);
    await dropGif('https://a.test/1.gif');
    await addGifs(['https://a.test/2.gif', 'https://a.test/9.gif', 'javascript:1']);
    expect(await getGifs()).toEqual(['https://a.test/2.gif', 'https://a.test/9.gif']);
  });
});
