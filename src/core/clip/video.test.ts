import { afterEach, describe, expect, it, vi } from 'vitest';
import { asksPage, clipFrom, clipText, hasSource, lookInPage, nameOfLink, posterOnPage, sourceOf, tidyName, tidyPoster, withoutQuote, swapLine, withSeen } from './clip';
import { clock, startOf, startingAt, tidySeen, titleInList, videoFile, youtubeId, videoOnPage, videoTitle, youtubeVideo } from './video';

const VIDEO = 'https://www.youtube.com/watch?v=abcdefghijk';
const PAGE = 'https://news.test/a';
const tab = { title: '(3) A talk - YouTube', url: VIDEO, windowId: 7 };
const pick = (click: object, from = tab) => clipFrom({ pageUrl: from.url, ...click }, from, 'panel', 1000)!;
const elsewhere = { ...tab, title: 'News', url: PAGE };

afterEach(() => { vi.unstubAllGlobals(); });

describe('addresses of videos', () => {
  it('are one for the same YouTube video', () => {
    for (const url of ['https://youtu.be/abcdefghijk?t=9', 'https://m.youtube.com/watch?list=L&v=abcdefghijk', 'https://www.youtube-nocookie.com/embed/abcdefghijk?autoplay=1', 'https://www.youtube.com/shorts/abcdefghijk']) {
      expect(youtubeVideo(url)).toBe(VIDEO);
    }
    for (const url of ['https://www.youtube.com/@someone', 'https://notyoutube.com/watch?v=abcdefghijk', 'javascript:1', '', undefined]) expect(youtubeVideo(url)).toBeNull();
  });

  it('are files only when others can open them later too', () => {
    expect(videoFile('https://cdn.test/a/film.mp4?v=2#t=5')).toBe('https://cdn.test/a/film.mp4?v=2');
    for (const url of ['blob:https://a.test/1', 'http://cdn.test/a.mp4', 'https://cdn.test/a.m3u8', 'https://cdn.test/a.mp4?X-Amz-Signature=1', 'https://cdn.test/a.mp4?token=1&e=2', undefined]) expect(videoFile(url)).toBeNull();
  });

  it('say where they start, in all the ways that YouTube writes it', () => {
    expect(['&t=155s', '&t=155', '&start=155', '&t=1h2m3s', '&t=2m', '', '&t=x'].map(end => startOf(VIDEO + end))).toEqual([155, 155, 155, 3723, 120, 0, 0]);
    expect([youtubeId(VIDEO), youtubeId('https://news.test/')]).toEqual(['abcdefghijk', null]);
  });

  it('say the moment in a way that people read', () => {
    expect([clock(5), clock(155), clock(3725)]).toEqual(['0:05', '2:35', '1:02:05']);
    expect([videoTitle('(3) A talk - YouTube'), videoTitle('YouTube'), videoTitle(undefined)]).toEqual(['A talk', '', '']);
  });
});

describe('a right click on a video', () => {
  it('on YouTube takes the title and the video, then the moment from the page', () => {
    const clip = pick({ mediaType: 'video', srcUrl: 'blob:https://www.youtube.com/1' }, { ...tab, url: `${VIDEO}&list=L&index=2` });
    expect(clip).toMatchObject({ page: VIDEO, title: 'A talk' });
    expect(asksPage(clip, { mediaType: 'video' })).toBe(true);
    const seen = withSeen(clip, { time: 155, title: 'other', post: '' }, true);
    expect(clipText(seen)).toBe(`A talk\n${VIDEO}&t=155s`);
    expect(clipText(withSeen(clip, { time: 0, title: '', post: '' }, true))).toBe(`A talk\n${VIDEO}`);
    expect(sourceOf(seen)).toBeNull();
  });

  it('beside the video only offers the moment', () => {
    const clip = pick({});
    expect(asksPage(clip, {})).toBe(true);
    const seen = withSeen(clip, { time: 155, title: '', post: '' }, false);
    expect(seen.start).toBe(155);
    expect(clipText(seen)).toBe(`A talk\n${VIDEO}`);
  });

  it('in a YouTube player on another site takes the video and its own title', () => {
    const clip = pick({ mediaType: 'video', srcUrl: 'blob:x', frameUrl: 'https://www.youtube.com/embed/abcdefghijk' }, elsewhere);
    expect(clip.page).toBe(VIDEO);
    expect(clip.title).toBeUndefined();
    const seen = withSeen(clip, { time: 10, title: 'A talk - YouTube', post: '' }, true);
    expect(clipText(seen)).toBe(`A talk\n${VIDEO}&t=10s\n\n${PAGE}`);
    expect(clipText(seen, false)).toBe(`A talk\n${VIDEO}&t=10s`);
    expect(sourceOf(seen)).toBe(PAGE);
    expect(pick({ frameUrl: 'https://www.youtube.com/embed/abcdefghijk' }, elsewhere)).toEqual(clip); // before it plays
  });

  it('on a preview in a list takes the video that it leads to', () => {
    const clip = pick({ mediaType: 'video', srcUrl: 'blob:x', linkUrl: `${VIDEO}&pp=1` }, { ...tab, title: 'YouTube', url: 'https://www.youtube.com/' });
    expect(clipText(clip)).toBe(VIDEO);
    expect(asksPage(clip, { mediaType: 'video', linkUrl: `${VIDEO}&pp=1` })).toBe(true);
    expect(clipText(withSeen(clip, { time: 0, title: 'A talk', post: '' }, true))).toBe(`A talk\n${VIDEO}`);
    const small = pick({ mediaType: 'image', srcUrl: 'https://i.ytimg.com/vi/abcdefghijk/hq720.jpg', linkUrl: VIDEO }, { ...tab, title: 'YouTube', url: 'https://www.youtube.com/' });
    expect(small).toEqual(clip);
    expect(pick({ linkUrl: VIDEO }, { ...tab, title: 'YouTube', url: 'https://www.youtube.com/' })).toEqual(clip);
    expect(pick({ mediaType: 'image', srcUrl: 'https://news.test/p.jpg', linkUrl: VIDEO }, elsewhere).picture).toBe('https://news.test/p.jpg');
    expect(clipText(pick({ linkUrl: VIDEO }, elsewhere))).toBe(`${VIDEO}\n\n${PAGE}`);
    expect(pick({ mediaType: 'image', srcUrl: 'https://i.ytimg.com/vi/abcdefghijk/hq720.jpg', linkUrl: VIDEO }, elsewhere)).toMatchObject({ page: VIDEO, shownOn: PAGE });
    expect(clipText(pick({ linkUrl: `${VIDEO}&t=95s` }))).toBe(`A talk\n${VIDEO}&t=95s`); // a chapter of the same video
  });

  it('takes the address of a file, with the page as its source', () => {
    const clip = pick({ mediaType: 'video', srcUrl: 'https://cdn.test/film.mp4' }, elsewhere);
    expect(clipText(clip)).toBe(`News\nhttps://cdn.test/film.mp4\n\n${PAGE}`);
    expect(clipText(clip, false)).toBe('News\nhttps://cdn.test/film.mp4');
    expect(sourceOf(clip)).toBe(PAGE);
    expect(asksPage(clip, { mediaType: 'video' })).toBe(true); // for its picture
    const alone = pick({ mediaType: 'video', srcUrl: 'https://cdn.test/film.mp4' }, { ...tab, title: 'film.mp4', url: 'https://cdn.test/film.mp4' });
    expect(clipText(alone)).toBe('film.mp4\nhttps://cdn.test/film.mp4');
    expect(sourceOf(alone)).toBeNull();
  });

  it('on other sites takes the page, or the post that the video is in', () => {
    const clip = pick({ mediaType: 'video', srcUrl: 'blob:x' }, elsewhere);
    expect(clipText(withSeen(clip, { time: 50, title: 'x', post: '' }, true))).toBe(`News\n${PAGE}`);
    expect(clipText(withSeen(clip, { time: 50, title: 'x', post: 'https://news.test/someone/status/1' }, true))).toBe('https://news.test/someone/status/1');
    expect(withSeen(clip, { time: 0, title: '', post: 'https://other.test/1' }, true)).toBe(clip);
    expect(withSeen(clip, { time: 0, title: '', post: 'javascript:1' }, true)).toBe(clip);
  });

  it('goes on without the moment when the page is out of reach', async () => {
    vi.stubGlobal('chrome', { scripting: { executeScript: vi.fn(async () => { throw new Error('no access'); }) } });
    const clip = pick({ mediaType: 'video', srcUrl: 'blob:x' });
    expect(await lookInPage(clip, { mediaType: 'video', srcUrl: 'blob:x' }, { id: 5, title: 'x' })).toEqual(clip);
    const player = pick({ mediaType: 'video', srcUrl: 'blob:x', frameUrl: 'https://www.youtube.com/embed/abcdefghijk' }, elsewhere);
    expect(await lookInPage(player, { mediaType: 'video', srcUrl: 'blob:x' }, { id: 5, title: 'News' })).toEqual({ ...player, title: 'News' });
  });
});

describe('what the page is asked', () => {
  const video = (over: object) => ({ currentSrc: '', src: '', paused: true, duration: 600, currentTime: 0, closest: () => null, ...over });
  const page = (videos: object[], ad = false, name = '') => vi.stubGlobal('document', {
    title: 'T', querySelectorAll: () => videos, querySelector: (which: string) => (which === '.ad-showing' ? (ad ? {} : null) : name ? { innerText: name } : null),
  });

  it('is about the video under the click, or else the one that plays', () => {
    page([video({ paused: false, currentTime: 9 }), video({ currentSrc: 'blob:x', currentTime: 155.9 })]);
    expect(videoOnPage('blob:x')).toEqual({ time: 155, title: 'T', post: '' });
    expect(videoOnPage('').time).toBe(9);
    page([]);
    expect(videoOnPage('')).toEqual({ time: 0, title: 'T', post: '' });
  });

  it('has the name that the player shows', () => {
    page([video({})], false, ' A talk ');
    expect(videoOnPage('').title).toBe('A talk');
  });

  it('gives no moment for live videos and advertisements', () => {
    page([video({ duration: Infinity, currentTime: 90 })]);
    expect(videoOnPage('').time).toBe(0);
    page([video({ currentTime: 90 })], true);
    expect(videoOnPage('').time).toBe(0);
  });

  it('is about the title of the picked one in a list', async () => {
    const link = (href: string, innerText: string, title = '') => ({ href, innerText, title, querySelector: () => null });
    vi.stubGlobal('document', { querySelectorAll: () => [link('https://www.youtube.com/watch?v=zzzzzzzzzzz', 'Other'), link(VIDEO, '12:34'), link(VIDEO, 'A talk\n1K views')] });
    expect(titleInList('abcdefghijk')).toEqual({ time: 0, title: 'A talk', post: '' });
    expect(titleInList('nothing').title).toBe('');
    const executeScript = vi.fn(async () => [{ result: { time: 0, title: 'A talk', post: '' } }]);
    vi.stubGlobal('chrome', { scripting: { executeScript } });
    const clip = { page: VIDEO, surface: 'panel', windowId: 7, at: 1 } as const;
    expect(await lookInPage(clip, { linkUrl: `${VIDEO}&pp=1` }, { id: 5, title: 'YouTube' })).toEqual({ ...clip, title: 'A talk' });
    expect(executeScript).toHaveBeenCalledWith(expect.objectContaining({ args: ['abcdefghijk'] }));
  });

  it('is not trusted', () => {
    expect(tidySeen(undefined)).toEqual({ time: 0, title: '', post: '' });
    expect(tidySeen({ time: '9', title: 5, post: {} })).toEqual({ time: 0, title: '', post: '' });
    expect(tidySeen({ time: 1 }).time).toBe(0);
  });
});

describe('the switch for the moment', () => {
  it('changes only the address, wherever it stands', () => {
    const timed = startingAt(VIDEO, 155);
    const text = `Look\n\nA talk\n${timed}\n\nend`;
    const plain = swapLine(text, timed, VIDEO);
    expect(plain).toBe(`Look\n\nA talk\n${VIDEO}\n\nend`);
    expect(hasSource(plain, timed)).toBe(false);
    expect(swapLine(plain, VIDEO, timed)).toBe(text);
    expect(swapLine('Look', VIDEO, timed)).toBe(`Look\n\n${timed}`);
  });
});


describe('links', () => {
  const at = 'https://films.test/video/1?ref=2';
  const link = (more: object) => ({ href: at, title: '', innerText: '', getAttribute: () => null, querySelector: () => null, ...more });
  const page = (...links: object[]) => vi.stubGlobal('document', { querySelectorAll: () => links });

  it('have the words that the page gives them', () => {
    page(link({ innerText: 'Clip 17:46' }), link({ href: 'https://films.test/', innerText: 'All the films' }), link({ innerText: 'Clip 17:46', getAttribute: () => ' Watch the  trailer ' }));
    expect(nameOfLink(at)).toBe('Watch the trailer');
    page(link({ innerText: 'Sport\nA long day in the hills\n3 min ago' }));
    expect(nameOfLink(at)).toBe('A long day in the hills');
    page(link({ innerText: 'here' }));
    expect(nameOfLink(at)).toBe('');
  });

  it('keep no address as their title', () => {
    expect([tidyName('https://b.test/a'), tidyName('www.example.test'), tidyName(5), tidyName(' A  day ')]).toEqual(['', '', '', 'A day']);
    expect(tidyName('a '.repeat(300))).toHaveLength(203);
  });

  it('are posted with it', async () => {
    const clip = pick({ linkUrl: at }, elsewhere);
    expect(asksPage(clip, { linkUrl: at })).toBe(true);
    vi.stubGlobal('chrome', { scripting: { executeScript: async () => [{ result: 'Watch the trailer' }] } });
    expect(clipText(await lookInPage(clip, { linkUrl: at }, { id: 5, title: 'News' }))).toBe(`Watch the trailer\n${clip.link}`);
    vi.stubGlobal('chrome', { scripting: { executeScript: async () => { throw new Error('closed'); } } });
    expect(clipText(await lookInPage(clip, { linkUrl: at }, { id: 5, title: 'News' }))).toBe(clip.link);
  });
});

describe('the picture of a video or a link', () => {
  const at = 'https://films.test/video/1?ref=2';
  const image = (src: string, naturalWidth = 300) => ({ src, currentSrc: '', naturalWidth });
  const box = (links: object[], images: object[], parentElement: object | null = null) => ({
    parentElement, querySelectorAll: (which: string) => (which === 'img' ? images : links),
  });
  const link = (href: string, parentElement: object | null = null, images: object[] = []) => ({ ...box([], images, parentElement), href, origin: new URL(href).origin, pathname: new URL(href).pathname });
  const page = (links: object[], videos: object[] = [], named = '') => vi.stubGlobal('document', {
    baseURI: 'https://films.test/video/1', querySelectorAll: (which: string) => (which === 'video' ? videos : links), querySelector: () => (named ? { content: named } : null),
  });
  const video = (over: object = {}) => ({ currentSrc: 'blob:x', src: '', paused: false, poster: '', closest: () => null, ...over });

  it('is in the link, or under it', () => {
    page([link(at, null, [image('https://films.test/dot.png', 1), image('https://films.test/in.jpg')])]);
    expect(posterOnPage(at)).toBe('https://films.test/in.jpg');
    const twin = link('https://films.test/video/1?ref=3');
    page([link(at, box([twin], [image('https://films.test/under.jpg')]))]);
    expect(posterOnPage(at)).toBe('https://films.test/under.jpg');
  });

  it('is not the one of another link', () => {
    page([link(at, box([link('https://films.test/video/2')], [image('https://films.test/2.jpg')]))], [video({ poster: 'https://films.test/p.jpg' })]);
    expect(posterOnPage(at)).toBe('');
  });

  it('is the one of the video, or else of the page', () => {
    page([], [video({ poster: 'https://films.test/p.jpg' })], '/big.jpg');
    expect(posterOnPage('blob:x')).toBe('https://films.test/p.jpg');
    page([], [video()], '/big.jpg');
    expect(posterOnPage('blob:x')).toBe('https://films.test/big.jpg');
    page([], [video({ closest: () => ({}) })], '/big.jpg');
    expect(posterOnPage('blob:x')).toBe('');
    page([], [], '/big.jpg');
    expect(posterOnPage('')).toBe('');
  });

  it('has an address that Nostru can fetch', () => {
    expect(['https://a.test/1.jpg', 'data:image/png;base64,AA', 'http://a.test/1.jpg', 'javascript:1', '', 5].map(tidyPoster)).toEqual(['https://a.test/1.jpg', 'data:image/png;base64,AA', '', '', '', '']);
  });

  it('is offered with a clip, but not for YouTube, which has its own', async () => {
    const asked = vi.fn(async () => [{ result: 'https://films.test/p.jpg' }]);
    vi.stubGlobal('chrome', { scripting: { executeScript: asked } });
    const file = { mediaType: 'video' as const, srcUrl: 'https://cdn.test/film.mp4' };
    expect(await lookInPage(pick(file, elsewhere), file, { id: 5, title: 'News' })).toEqual({ ...pick(file, elsewhere), poster: 'https://films.test/p.jpg' });
    expect(asked).toHaveBeenCalledTimes(1);
    const youtube = { mediaType: 'video' as const, srcUrl: 'blob:x' };
    expect((await lookInPage(pick(youtube), youtube, { id: 5, title: 'x' })).poster).toBeUndefined();
    expect(asked).toHaveBeenCalledTimes(2);
  });
});

describe('marked words', () => {
  it('take the words around them along, and can leave the post again', async () => {
    const clip = pick({ selectionText: 'Good words' }, elsewhere);
    expect(asksPage(clip, {})).toBe(true);
    vi.stubGlobal('chrome', { scripting: { executeScript: async () => [{ result: 'Some good words. Good words here.' }] } });
    expect(await lookInPage(clip, {}, { id: 5, title: 'News' })).toEqual({ ...clip, context: 'Some good words. Good words here.' });
    vi.stubGlobal('chrome', { scripting: { executeScript: async () => [{ result: 'Good words' }] } });
    expect(await lookInPage(clip, {}, { id: 5, title: 'News' })).toEqual(clip);
    expect(withoutQuote(`I agree\n\n${clipText(clip)}`, clip)).toBe('I agree');
    expect(withoutQuote(clipText(clip, false), clip)).toBe('');
  });
});
