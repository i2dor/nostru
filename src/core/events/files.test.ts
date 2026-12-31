import { describe, expect, it } from 'vitest';
import { fileKind, namesFile } from './files';

describe('what an address leads to', () => {
  it('is told from how its path ends', () => {
    expect(['https://a.test/b.JPG', 'https://a.test/b.webp?x=1#y', 'https://a.test/b.mp4?x=.png', 'https://a.test/b.MOV'].map(fileKind)).toEqual(['image', 'image', 'video', 'video']);
    expect(['https://a.test/b.jpg.html', 'https://a.test/?f=b.jpg', 'https://jpg', 'http://a.test/b.jpg', 'https://', 'b.jpg'].map(fileKind)).toEqual([null, null, null, null, null, null]);
    expect(namesFile('see https://a.test/x and https://a.test/b.png')).toBe(true);
    expect(namesFile('see https://a.test/x')).toBe(false);
  });

  it('takes no time, however the address is made', () => {
    const started = Date.now();
    for (const part of ['.jpg', '.jpg?', '#.png', 'http://', 'https://a.jpg/']) expect(namesFile(`https://a.test/${part.repeat(40_000)}!`)).toBe(false);
    expect(Date.now() - started).toBeLessThan(500);
  });
});
