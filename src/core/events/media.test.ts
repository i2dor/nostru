import { describe, it, expect } from 'vitest';
import { captionOf, linkedFiles, mediaOf, rowsOf, frameOf, mostOf, warningOf, hasMedia } from './media';

const video = (tags: string[][], content = '', kind = 21) => ({ kind, content, tags });

describe('mediaOf', () => {
  it('leaves other posts alone', () => {
    expect(mediaOf({ kind: 1, content: 'hello', tags: [['imeta', 'url https://a.test/1.jpg']] })).toBeNull();
    expect(mediaOf({ content: 'hello', tags: [] })).toBeNull();
  });

  it('reads every picture of a picture post, with its other addresses, size and description', () => {
    const post = { kind: 20, content: '', tags: [
      ['title', 'Two boats'],
      ['imeta', 'url https://a.test/1.jpg', 'm image/jpeg', 'dim 300x200', 'alt A red boat', 'fallback https://b.test/1.jpg', 'fallback https://c.test/1.jpg'],
      ['imeta', 'url https://a.test/2'],
    ] };
    expect(mediaOf(post)).toEqual({ title: 'Two boats', files: [
      { type: 'image', urls: ['https://a.test/1.jpg', 'https://b.test/1.jpg', 'https://c.test/1.jpg'], alt: 'A red boat', width: 300, height: 200 },
      { type: 'image', urls: ['https://a.test/2'], alt: undefined, width: undefined, height: undefined },
    ] });
  });

  it('makes one video out of its versions: up to 720p first, then larger ones, and no streams', () => {
    const media = mediaOf(video([
      ['title', 'Film'],
      ['imeta', 'dim 3840x2160', 'url https://a.test/4k.mp4', 'm video/mp4', 'image https://a.test/4k.jpg'],
      ['imeta', 'dim 1920x1080', 'url https://a.test/1080.mp4', 'm video/mp4'],
      ['imeta', 'dim 640x360', 'url https://a.test/360.mp4', 'm video/mp4'],
      ['imeta', 'dim 720x1280', 'url https://a.test/720.mp4', 'm video/mp4', 'fallback https://b.test/720.mp4'],
      ['imeta', 'url https://a.test/list.m3u8', 'm application/x-mpegURL'],
      ['imeta', 'url https://a.test/sound.m4a', 'm audio/mp4'],
    ]));
    expect(media?.files).toHaveLength(1);
    expect(media?.files[0].urls).toEqual([
      'https://a.test/720.mp4', 'https://b.test/720.mp4', 'https://a.test/360.mp4', 'https://a.test/1080.mp4', 'https://a.test/4k.mp4',
    ]);
    expect(media?.files[0]).toMatchObject({ type: 'video', poster: 'https://a.test/4k.jpg', width: 720, height: 1280 });
  });

  it('reads older video posts, which name the file in a tag of its own', () => {
    const media = mediaOf(video([['url', 'https://a.test/old.mp4'], ['thumb', 'https://a.test/old.jpg'], ['dim', '640x480']], '', 34235));
    expect(media?.files[0]).toMatchObject({ urls: ['https://a.test/old.mp4'], poster: 'https://a.test/old.jpg', width: 640 });
  });

  it('gives a link when there is only a stream, and nothing when there is no file', () => {
    expect(mediaOf(video([['imeta', 'url https://a.test/list.m3u8']]))).toEqual({ title: '', files: [], link: 'https://a.test/list.m3u8' });
    expect(mediaOf(video([['title', 'Lost']]))).toEqual({ title: 'Lost', files: [], link: undefined });
  });

  it('takes only https addresses, and no made up sizes', () => {
    const bad = ['http://a.test/1.jpg', 'javascript:alert(1)', 'data:image/svg+xml,x', 'https://name:word@a.test/1.jpg', 'not an address', ''];
    for (const url of bad) expect(mediaOf({ kind: 20, content: '', tags: [['imeta', `url ${url}`]] })?.files).toEqual([]);
    const post = { kind: 20, content: '', tags: [['imeta', 'url https://a.test/1.jpg', 'dim 0x99999', 'fallback http://b.test/1.jpg']] };
    expect(mediaOf(post)?.files[0]).toEqual({ type: 'image', urls: ['https://a.test/1.jpg'], alt: undefined });
  });
});

describe('captionOf', () => {
  it('drops the addresses of files that are shown anyway, and keeps the rest', () => {
    const post = video([['imeta', 'url https://a.test/v.mp4', 'm video/mp4']], 'My trip\nhttps://a.test/v.mp4\nmore at https://a.test/blog');
    expect(captionOf(post, mediaOf(post)!)).toBe('My trip\n\nmore at https://a.test/blog');
  });
});

describe('linkedFiles', () => {
  it('knows the files of an ordinary note whose addresses do not end like a file', () => {
    const files = linkedFiles([
      ['imeta', 'url https://a.test/abc', 'm image/webp', 'dim 10x20'],
      ['imeta', 'url https://a.test/def', 'm video/mp4', 'image https://a.test/def.jpg'],
      ['imeta', 'url https://a.test/doc', 'm application/pdf'],
      ['p', 'someone'],
    ]);
    expect([...files.keys()]).toEqual(['https://a.test/abc', 'https://a.test/def']);
    expect(files.get('https://a.test/abc')).toMatchObject({ type: 'image', width: 10, height: 20 });
    expect(files.get('https://a.test/def')).toMatchObject({ type: 'video', poster: 'https://a.test/def.jpg' });
  });
});

describe('warningOf', () => {
  it('finds a content warning, with or without a reason', () => {
    expect(warningOf([['content-warning', 'blood']])).toEqual({ reason: 'blood' });
    expect(warningOf([['content-warning']])).toEqual({ reason: '' });
    expect(warningOf([['t', 'cats']])).toBeNull();
  });

  it('takes a label or a hashtag for one', () => {
    expect(warningOf([['L', 'content-warning'], ['l', 'nudity', 'content-warning']])).toEqual({ reason: 'nudity' });
    expect(warningOf([['l', 'en', 'ISO-639-1']])).toBeNull();
    expect(warningOf([['t', 'NSFW']])).toEqual({ reason: '#nsfw' });
    expect(warningOf([], 'look #nsfw')).toEqual({ reason: '#nsfw' });
    expect(warningOf([], 'nsfw is a word, #nsfwhatever another')).toBeNull();
  });
});

describe('frameOf', () => {
  it('knows two shapes, and takes the lying one until the size is known', () => {
    expect(frameOf({ width: 1920, height: 1080 })).toBe('lying');
    expect(frameOf({ width: 1200, height: 900 })).toBe('lying');
    expect(frameOf({ width: 800, height: 800 })).toBe('upright');
    expect(frameOf({ width: 720, height: 1280 })).toBe('upright');
    expect(frameOf({})).toBe('lying');
  });
});

describe('mostOf', () => {
  it('lets a small picture grow, but not without end', () => {
    expect(mostOf({ width: 100, height: 50 })).toEqual({ maxWidth: 'min(100%, 300px)', maxHeight: 'min(100%, 150px)' });
    expect(mostOf({})).toBeUndefined();
  });
});

describe('rowsOf', () => {
  const rows = (...ratios: number[]) => rowsOf(ratios.map(r => (r ? { width: r * 100, height: 100 } : {}))).map(row => row.map(({ at }) => at));

  it('puts pictures side by side', () => {
    expect(rows(1.5, 1.5)).toEqual([[0, 1]]);
    expect(rows(1.78, 1.78)).toEqual([[0, 1]]);
    expect(rows(0.7, 0.7, 0.7)).toEqual([[0, 1, 2]]);
    expect(rows(1.5, 1.5, 1.5)).toEqual([[0], [1, 2]]);
    expect(rows(1, 1, 1, 1)).toEqual([[0, 1], [2, 3]]);
    expect(rows(1.5, 1.5, 1.5, 1.5)).toEqual([[0, 1], [2, 3]]);
    expect(rows(0.7, 0.7, 0.7, 0.7)).toEqual([[0, 1], [2, 3]]);
    expect(rows(4, 2.26, 2.12, 1.73)).toEqual([[0, 1], [2, 3]]); // four pieces of code, as people post them
    expect(rows(1.5, 1.5, 1.5, 1.5, 1.5, 1.5)).toEqual([[0, 1], [2, 3], [4, 5]]);
  });

  it('puts very wide ones under each other, whole', () => {
    expect(rows(5, 5)).toEqual([[0], [1]]);
    expect(rowsOf([{ width: 800, height: 100 }, { width: 10, height: 1000 }]).flat().map(({ ratio }) => ratio)).toEqual([8, 0.5]);
  });

  it('counts a picture of unknown size as square', () => {
    expect(rows(0, 0)).toEqual([[0, 1]]);
  });
});

describe('a file with very many other addresses', () => {
  it('keeps the first five', () => {
    const tag = ['imeta', 'url https://a.test/x.jpg', 'm image/jpeg', ...Array.from({ length: 5000 }, (_, i) => `fallback https://f${i}.test/x.jpg`)];
    expect(mediaOf({ kind: 20, content: '', tags: [tag] })?.files[0].urls).toHaveLength(6);
  });
});

describe('hasMedia', () => {
  const note = (content: string, tags: string[][] = []) => ({ kind: 1, content, tags });
  it('finds pictures and videos in notes and media posts', () => {
    expect(hasMedia(note('look https://a.test/b.JPG'))).toBe(true);
    expect(hasMedia(note('https://a.test/b.mp4?x=1 wow'))).toBe(true);
    expect(hasMedia(note('https://a.test/file', [['imeta', 'url https://a.test/file', 'm image/png']]))).toBe(true);
    expect(hasMedia({ kind: 20, content: '', tags: [['imeta', 'url https://a.test/b.jpg', 'm image/jpeg']] })).toBe(true);
    expect(hasMedia({ kind: 20, content: '', tags: [] })).toBe(false);
    expect(hasMedia(note('https://a.test/b.jpg.html and http://a.test/b.jpg'))).toBe(false);
    expect(hasMedia({ kind: 30023, content: 'https://a.test/b.jpg', tags: [] })).toBe(false);
  });
});
