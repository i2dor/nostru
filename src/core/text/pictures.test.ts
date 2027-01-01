import { describe, expect, it } from 'vitest';
import { forPreview, nextName, picturesIn, pictureText, putPreviews, withAddresses } from './pictures';

describe('pictures of an article that is not out yet', () => {
  const article = { image: 'picture-2', text: `Hi ${pictureText('picture-1')}\n![a cat](picture-1 "Title") and picture-1, ![](https://a.test/picture-3) [x](picture-4)` };

  it('have names that are not used twice', () => {
    expect(nextName([])).toBe('picture-1');
    expect(nextName(['picture-2', 'picture-10'])).toBe('picture-11');
    expect(picturesIn(article)).toEqual(['picture-2', 'picture-1']);
    expect(picturesIn({ text: '', image: 'https://a.test/x.jpg' })).toEqual([]);
  });

  it('get their addresses when it goes out, and nothing else changes', () => {
    const out = withAddresses(article, name => ({ 'picture-1': 'https://b.test/1.jpg', 'picture-2': 'https://b.test/2.jpg' })[name]);
    expect(out).toEqual({ image: 'https://b.test/2.jpg', text: 'Hi ![](https://b.test/1.jpg)\n![a cat](https://b.test/1.jpg "Title") and picture-1, ![](https://a.test/picture-3) [x](picture-4)' });
    expect(withAddresses(article, () => undefined)).toEqual(article);
  });

  it('show in the preview from this computer', () => {
    const here = new Map([['picture-1', 'blob:one']]);
    const text = forPreview('![](picture-1) ![](picture-2)', here);
    expect(text).toBe('![](https://picture-1.nostru.invalid/) ![](picture-2)');
    expect(putPreviews('<p><img src="https://picture-1.nostru.invalid/" alt=""></p>', here)).toBe('<p><img src="blob:one" alt=""></p>');
  });
});
