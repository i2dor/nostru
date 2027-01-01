import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type NDK from '@nostr-dev-kit/ndk';

const { made } = vi.hoisted(() => ({ made: [] as { kind: number; tags: string[][]; content: string; created_at: number }[] }));
vi.mock('@nostr-dev-kit/ndk', () => ({
  NDKEvent: class {
    constructor(_ndk: unknown, private props: (typeof made)[number]) { made.push(props); }
    async sign() { /* nothing */ }
    rawEvent() { return { ...this.props, sig: 'ab' }; }
  },
}));

import { MAX_SERVERS, authHeader, pictureTag, safeServer, serversIn, uploadPicture, uploadVideo, withPictures } from './blossom';
import type { Picture } from './prepare';

const ndk = {} as NDK;
const HASH = 'c'.repeat(64);
const picture: Picture = { bytes: new Uint8Array([1, 2, 3]), type: 'image/jpeg', width: 30, height: 20, hash: HASH };
const [A, B] = ['https://a.test', 'https://b.test'];
const answer = (status: number, body: unknown = {}) => ({ ok: status < 300, status, json: async () => body });
const taken = (url: string, sha256 = HASH) => answer(201, { url, sha256 });
const fetchMock = vi.fn();

beforeEach(() => { made.length = 0; fetchMock.mockReset(); vi.stubGlobal('fetch', fetchMock); });
afterEach(() => { vi.useRealTimers(); });

describe('safeServer', () => {
  it('takes an address with or without its beginning, and keeps the server part', () => {
    expect(safeServer(' Blossom.Example.com ')).toBe('https://blossom.example.com');
    expect(safeServer('https://a.test/upload?x=1')).toBe(A);
    for (const bad of ['', 'x', 'http://a.test', 'ftp://a.test', 'localhost', 'https://192.168.1.1', 'nas.local', 'https://u:p@a.test']) expect(safeServer(bad)).toBeNull();
  });

  it('reads a public list, once each, and not without end', () => {
    expect(serversIn([['server', `${A}/`], ['server', A], ['r', B], ['server', 'http://c.test'], ['server']])).toEqual([A]);
    expect(serversIn(Array.from({ length: 20 }, (_, i) => ['server', `https://s${i}.test`]))).toHaveLength(MAX_SERVERS);
  });
});

describe('authHeader', () => {
  it('reads the same in both kinds of base64, whatever the length', () => {
    for (const content of ['a', 'ab', 'abc', 'abcd']) {
      const event = { content, tags: [['server', 'a.test']], sig: '0123456789abcdef' };
      const token = authHeader(event).replace(/^Nostr /, '');
      expect(token).toMatch(/^[A-Za-z0-9]+$/);
      expect(JSON.parse(atob(token))).toEqual(event);
    }
  });
});

describe('uploadPicture', () => {
  it('sends the file to every server, with one permission for this file and these servers', async () => {
    fetchMock.mockImplementation(async (url: string) => taken(`https://cdn.${new URL(url).hostname}/${HASH}.jpg`));
    expect(await uploadPicture(ndk, picture, [A, B])).toEqual({ urls: [`https://cdn.a.test/${HASH}.jpg`, `https://cdn.b.test/${HASH}.jpg`], failed: [] });
    expect(fetchMock.mock.calls.map(c => c[0])).toEqual([`${A}/upload`, `${B}/upload`]);
    const { method, body, headers, credentials, redirect } = fetchMock.mock.calls[0][1];
    expect({ method, body, credentials, redirect }).toEqual({ method: 'PUT', body: picture.bytes, credentials: 'omit', redirect: 'error' });
    expect(headers).toMatchObject({ 'Content-Type': 'image/jpeg', 'X-SHA-256': HASH });
    expect(made).toHaveLength(1);
    const now = Date.now() / 1000;
    expect(made[0].kind).toBe(24242);
    expect(made[0].created_at).toBeLessThan(now);
    expect(made[0].tags.filter(t => t[0] !== 'expiration')).toEqual([['t', 'upload'], ['x', HASH], ['server', 'a.test'], ['server', 'b.test']]);
    expect(Number(made[0].tags.find(t => t[0] === 'expiration')?.[1])).toBeGreaterThan(now);
  });

  it('is content with one server, and says why the others do not have it', async () => {
    fetchMock.mockImplementation(async (url: string) => (url.startsWith(A) ? answer(413) : taken(`${B}/${HASH}.jpg`)));
    expect(await uploadPicture(ndk, picture, [A, B])).toEqual({ urls: [`${B}/${HASH}.jpg`], failed: ['a.test finds the picture too large'] });
  });

  it('gives up when no server takes it', async () => {
    fetchMock.mockImplementation(async (url: string) => { if (url.startsWith(A)) throw new TypeError('net'); return answer(403); });
    await expect(uploadPicture(ndk, picture, [A, B])).rejects.toThrow('a.test did not answer, b.test does not take files from your account');
    await expect(uploadPicture(ndk, picture, [])).rejects.toThrow('Choose a server');
  });

  it('does not accept a file that the server changed, nor an address for another file', async () => {
    fetchMock.mockResolvedValueOnce(taken(`${A}/x.jpg`, 'd'.repeat(64)));
    await expect(uploadPicture(ndk, picture, [A])).rejects.toThrow('a.test changed the picture');
    for (const url of ['https://a.test/other.jpg', `http://a.test/${HASH}.jpg`, undefined]) {
      fetchMock.mockResolvedValueOnce(answer(200, { url, sha256: HASH }));
      expect((await uploadPicture(ndk, picture, [A])).urls).toEqual([`${A}/${HASH}.jpg`]);
    }
  });

  it('does not wait long for a slow server once another one has the picture', async () => {
    vi.useFakeTimers();
    fetchMock.mockImplementation((url: string) => (url.startsWith(A) ? new Promise(() => {}) : Promise.resolve(taken(`${B}/${HASH}.jpg`))));
    const upload = uploadPicture(ndk, picture, [A, B]);
    await vi.advanceTimersByTimeAsync(16_000);
    expect(await upload).toEqual({ urls: [`${B}/${HASH}.jpg`], failed: ['a.test is too slow'] });
  });
});

describe('the post', () => {
  it('describes the picture and names the copies', () => {
    expect(pictureTag(picture, [`${A}/x.jpg`, `${B}/x.jpg`], ' A cat\n on a roof ')).toEqual([
      'imeta', `url ${A}/x.jpg`, 'm image/jpeg', `x ${HASH}`, 'dim 30x20', 'size 3', 'alt A cat on a roof', `fallback ${B}/x.jpg`]);
    expect(pictureTag(picture, [`${A}/x.jpg`], '  ')).toHaveLength(6);
  });

  it('puts the addresses after the text', () => {
    expect(withPictures(' Hi ', ['u1', 'u2'])).toBe('Hi\n\nu1\nu2');
    expect(withPictures('', ['u1'])).toBe('u1');
    expect(withPictures('Hi', [])).toBe('Hi');
  });

  it('puts the descriptions that everyone should read above the source, once', () => {
    const page = 'https://news.test/a';
    expect(withPictures(`Hi\n\n${page}`, ['u1', 'u2'], [' A \n cat ', '', 'A cat', 'A dog'], page)).toBe(`Hi\n\nA cat\nA dog\n\n${page}\n\nu1\nu2`);
    expect(withPictures(`\n\n${page}`, ['u1'], ['A cat'], page)).toBe(`A cat\n\n${page}\n\nu1`);
    expect(withPictures('Hi', ['u1'], ['A cat'], page)).toBe('Hi\n\nA cat\n\nu1');
    expect(withPictures('A cat', ['u1'], ['A cat'])).toBe('A cat\n\nu1');
    expect(withPictures('Category', ['u1'], ['Cat'])).toBe('Category\n\nCat\n\nu1');
  });
});

describe('uploadVideo', () => {
  const C = 'https://c.test';
  const video: Picture = { bytes: new Uint8Array([7, 8]), type: 'video/mp4', width: 640, height: 360, hash: HASH, seconds: 12.345 };
  let says: Record<string, { status: number; response?: unknown } | 'waits'>;
  let calls: { url: string; headers: Record<string, string>; body?: unknown }[];

  class Call {
    upload: { onprogress?: (e: { loaded: number; total: number }) => void } = {};
    headers: Record<string, string> = {};
    url = '';
    status = 0;
    response: unknown = null;
    onload?: () => void;
    onerror?: () => void;
    onabort?: () => void;
    open(_method: string, url: string) { this.url = url; }
    setRequestHeader(name: string, value: string) { this.headers[name] = value; }
    abort() { this.onabort?.(); }
    send(body: unknown) {
      calls.push({ url: this.url, headers: this.headers, body });
      this.upload.onprogress?.({ loaded: 1, total: 2 });
      const what = says[new URL(this.url).origin];
      if (what === 'waits') return;
      this.status = what.status;
      this.response = what.response ?? null;
      setTimeout(() => (what.status === 0 ? this.onerror : this.onload)?.(), 0);
    }
  }
  beforeEach(() => { calls = []; vi.stubGlobal('XMLHttpRequest', Call); });
  const go = (servers: string[], signal = new AbortController().signal, onProgress = vi.fn()) => uploadVideo(ndk, video, servers, { signal, onProgress });

  it('sends it once, to the first server that takes it, and has the others copy it from there', async () => {
    says = { [A]: { status: 413 }, [B]: { status: 200, response: { url: `https://cdn.b.test/${HASH}.mp4`, sha256: HASH } } };
    fetchMock.mockImplementation(async (url: string) => (url.startsWith(C) ? taken(`${C}/${HASH}.mp4`) : answer(404)));
    const onProgress = vi.fn();
    expect(await go([A, B, C], undefined, onProgress)).toEqual({ urls: [`https://cdn.b.test/${HASH}.mp4`, `${C}/${HASH}.mp4`], failed: [] });
    expect(calls.map(c => c.url)).toEqual([`${A}/upload`, `${B}/upload`]);
    expect(calls[1]).toMatchObject({ body: video.bytes, headers: { 'Content-Type': 'video/mp4', 'X-SHA-256': HASH } });
    expect(onProgress).toHaveBeenCalledWith(0.5);
    expect(fetchMock.mock.calls.map(c => [c[0], c[1].body])).toEqual([A, C].map(s => [`${s}/mirror`, JSON.stringify({ url: `https://cdn.b.test/${HASH}.mp4` })]));
    expect(made).toHaveLength(1);
  });

  it('names every server that did not take it', async () => {
    says = { [A]: { status: 0 }, [B]: { status: 200, response: { url: `${B}/x.mp4`, sha256: 'd'.repeat(64) } }, [C]: { status: 403 } };
    await expect(go([A, B, C])).rejects.toThrow('No server took the video: a.test did not answer, b.test changed the video, c.test does not take files from your account.');
  });

  it('ends at once when the user stops it, and asks no other server', async () => {
    says = { [A]: 'waits', [B]: { status: 200 } };
    const control = new AbortController();
    const going = go([A, B], control.signal);
    setTimeout(() => control.abort(), 5);
    await expect(going).rejects.toThrow('Stopped. Nothing was posted.');
    expect(calls.map(c => c.url)).toEqual([`${A}/upload`]);
  });

  it('says in the post how long it is and what shows before it plays', () => {
    const tag = pictureTag(video, [`${A}/v.mp4`, `${B}/v.mp4`], '', [`${A}/p.jpg`]);
    expect(tag).toEqual(['imeta', `url ${A}/v.mp4`, 'm video/mp4', `x ${HASH}`, 'dim 640x360', 'size 2', 'duration 12.3', `image ${A}/p.jpg`, `fallback ${B}/v.mp4`]);
  });
});
