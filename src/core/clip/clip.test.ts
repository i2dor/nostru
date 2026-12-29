import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

let session: Record<string, unknown> = {};
vi.stubGlobal('chrome', {
  storage: {
    session: {
      get: vi.fn(async (key: string) => (key in session ? { [key]: session[key] } : {})),
      set: vi.fn(async (data: Record<string, unknown>) => { Object.assign(session, data); }),
      remove: vi.fn(async (key: string) => { delete session[key]; }),
    },
  },
});

import { altOf, altOnPage, clipFrom, clipText, fetchPicture, hasSource, plainLink, saveClip, sourceOf, takeClip, withSource } from './clip';

const PAGE = 'https://news.test/a';
const tab = { title: ' A  title ', url: PAGE, windowId: 7 };
const pick = (click: object, from = tab) => clipFrom({ pageUrl: PAGE, ...click }, from, 'panel', 1000);
const fetchMock = vi.fn();

beforeEach(() => { session = {}; fetchMock.mockReset(); vi.stubGlobal('fetch', fetchMock); });
afterEach(() => { vi.useRealTimers(); });

describe('plainLink', () => {
  it('leaves a clean address exactly as it is', () => {
    for (const url of [PAGE, 'https://a.test', 'https://a.test/?b=2&a=1%20x', 'http://a.test/#part', 'https://a.test/?id=5#a']) expect(plainLink(url)).toBe(url);
  });

  it('takes out what only follows the visitor, and any password', () => {
    expect(plainLink('https://a.test/x?utm_source=n&id=5&fbclid=abc&UTM_Medium=y#part')).toBe('https://a.test/x?id=5#part');
    expect(plainLink('https://a.test/x?gclid=1')).toBe('https://a.test/x');
    expect(plainLink('https://a.test/x#:~:text=hello')).toBe('https://a.test/x');
    expect(plainLink('https://a.test/x#part:~:text=hello')).toBe('https://a.test/x#part');
    expect(plainLink('https://me:secret@a.test/x')).toBe('https://a.test/x');
  });

  it('takes only addresses of web pages', () => {
    for (const url of [undefined, '', 'x', 'javascript:alert(1)', 'file:///etc/passwd', 'chrome://settings', 'data:text/html,x']) expect(plainLink(url)).toBeNull();
  });
});

describe('clipFrom', () => {
  it('takes the picture, or else the marked words, the link, the page', () => {
    const everything = { mediaType: 'image', srcUrl: 'https://cdn.test/p.jpg', selectionText: ' words ', linkUrl: 'https://b.test/?utm_source=x' } as const;
    expect(pick(everything)).toEqual({ page: PAGE, picture: 'https://cdn.test/p.jpg', surface: 'panel', windowId: 7, at: 1000 });
    expect(pick({ ...everything, mediaType: undefined })).toMatchObject({ text: 'words' });
    expect(pick({ linkUrl: everything.linkUrl })).toMatchObject({ link: 'https://b.test/' });
    expect(pick({})).toMatchObject({ title: 'A title', page: PAGE });
  });

  it('gives nothing for a page that has no web address', () => {
    expect(pick({ pageUrl: 'chrome://settings' })).toBeNull();
  });

  it('cuts very long words and leaves out a title that is only the address', () => {
    expect(pick({ selectionText: 'a'.repeat(9000) })?.text).toHaveLength(5003);
    expect(pick({}, { ...tab, title: PAGE })?.title).toBeUndefined();
  });
});

describe('clipText', () => {
  const base = { page: PAGE, surface: 'panel', windowId: 7, at: 1 } as const;
  it('says where it comes from, unless the user does not want that', () => {
    expect(clipText({ ...base, text: 'words' }, false)).toBe('"words"');
    expect(clipText({ ...base, picture: 'https://cdn.test/p.jpg' }, false)).toBe('');
    expect(clipText(base, false)).toBe(PAGE); // the page is all there is
    expect([sourceOf({ ...base, text: 'words' }), sourceOf(base), sourceOf({ ...base, link: 'https://b.test/' })]).toEqual([PAGE, null, null]);
    expect(clipText({ ...base, text: 'words' })).toBe(`"words"\n\n${PAGE}`);
    expect(clipText({ ...base, picture: 'https://cdn.test/p.jpg' })).toBe(PAGE);
    expect(clipText({ ...base, title: 'A title' })).toBe(`A title\n${PAGE}`);
    expect(clipText(base)).toBe(PAGE);
    expect(clipText({ ...base, link: 'https://b.test/' })).toBe('https://b.test/');
  });
});

describe('withSource', () => {
  it('puts the address at the end and takes it out again, and touches nothing else', () => {
    for (const text of ['words', 'a\n\n\nb', '']) {
      const named = withSource(text, PAGE, true);
      expect(named).toBe(`${text}\n\n${PAGE}`);
      expect(hasSource(named, PAGE)).toBe(true);
      expect(withSource(named, PAGE, true)).toBe(named);
      expect(withSource(named, PAGE, false)).toBe(text);
    }
    expect(withSource(`a\n\n${PAGE}\n\nb`, PAGE, false)).toBe('a\n\nb');
    expect(withSource(`a\n${PAGE}\nb`, PAGE, false)).toBe('a\nb');
  });

  it('leaves longer addresses and sentences with the address alone', () => {
    const text = `see ${PAGE}\n${PAGE}/more`;
    expect(hasSource(text, PAGE)).toBe(false);
    expect(withSource(text, PAGE, false)).toBe(text);
  });
});

describe('takeClip', () => {
  const clip = { page: PAGE, surface: 'panel', windowId: 7, at: 0 } as const;

  it('gives a clip once, and only to the side panel of its window', async () => {
    const fresh = { ...clip, at: Date.now() };
    await saveClip(fresh);
    expect(await takeClip('tab')).toBeNull();
    expect(await takeClip('panel', 8)).toBeNull();
    expect(await takeClip('panel', 7)).toEqual(fresh);
    expect(await takeClip('panel', 7)).toBeNull();
  });

  it('forgets one that waited too long', async () => {
    await saveClip({ ...clip, at: Date.now() - 11 * 60_000 });
    expect(await takeClip('panel', 7)).toBeNull();
    expect(session).toEqual({});
  });
});

describe('the description of a picture', () => {
  const SRC = 'https://cdn.test/cat.png';
  const image = (over: object) => ({ src: SRC, currentSrc: SRC, alt: '', title: '', getAttribute: () => null, ...over });
  const executeScript = vi.fn();
  beforeEach(() => { executeScript.mockReset(); Object.assign(chrome, { scripting: { executeScript } }); });

  it('is that of the picked picture, the first one that has any', () => {
    vi.stubGlobal('document', { images: [image({ src: 'https://cdn.test/dog.png', currentSrc: 'https://cdn.test/dog.png', alt: 'A dog' }), image({}), image({ alt: ' A cat ' })] });
    expect(altOnPage(SRC)).toBe('A cat');
    expect(altOnPage('https://cdn.test/none.png')).toBe('');
    vi.stubGlobal('document', { images: [image({ src: 'https://cdn.test/small.png', title: 'Cat' })] }); // the browser chose another size
    expect(altOnPage(SRC)).toBe('Cat');
  });

  it('is read once, in the frame that was clicked, and tidied', async () => {
    executeScript.mockResolvedValue([{ result: ' A\n cat ' }]);
    expect(await altOf({ srcUrl: SRC, frameId: 3 }, 5)).toBe('A cat');
    expect(executeScript).toHaveBeenCalledTimes(1);
    expect(executeScript.mock.calls[0][0]).toMatchObject({ target: { tabId: 5, frameIds: [3] }, args: [SRC] });
    executeScript.mockResolvedValue([{ result: 'x'.repeat(900) }]);
    expect(await altOf({ srcUrl: SRC }, 5)).toHaveLength(500);
    executeScript.mockResolvedValue([{ result: 'IMG_1234.JPG' }]);
    expect(await altOf({ srcUrl: SRC }, 5)).toBe('');
  });

  it('is empty when the page is out of reach or does not answer', async () => {
    executeScript.mockRejectedValue(new Error('no access'));
    expect(await altOf({ srcUrl: SRC }, 5)).toBe('');
    expect(await altOf({ srcUrl: SRC }, undefined)).toBe('');
    vi.useFakeTimers();
    executeScript.mockReturnValue(new Promise(() => {}));
    const waiting = altOf({ srcUrl: SRC }, 5);
    await vi.advanceTimersByTimeAsync(1000);
    expect(await waiting).toBe('');
  });
});

describe('fetchPicture', () => {
  it('asks without cookies and without saying which page it was on', async () => {
    fetchMock.mockResolvedValue({ ok: true, blob: async () => new Blob(['x'], { type: 'image/png' }) });
    const file = await fetchPicture('https://cdn.test/a/cat.png?w=5');
    expect(file.name).toBe('cat.png');
    expect(file.type).toBe('image/png');
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ credentials: 'omit', referrerPolicy: 'no-referrer' });
  });

  it('fails for addresses that only the page can open, and when the server refuses', async () => {
    for (const url of ['blob:https://a.test/1', 'http://a.test/x.png', 'about:blank', 'file:///x.png', 'data:text/html,x']) await expect(fetchPicture(url)).rejects.toThrow();
    expect(fetchMock).not.toHaveBeenCalled();
    fetchMock.mockResolvedValue({ ok: false, status: 403 });
    await expect(fetchPicture('https://cdn.test/x.png')).rejects.toThrow('403');
  });
});
