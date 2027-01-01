import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { NostrEvent } from 'nostr-tools';
import { getScheduled } from '../store/scheduled';
import { addUpload, changeUpload, dropUpload, getUploads, type Uploading } from '../store/uploads';
import { sendBlob, sendVideo } from './blossom';
import { standIn } from './standIn';
import { run, stop, type UploadNews } from './uploader';
import { anyGoing, lookAtUploads, takeNews, type Work } from './uploadsAtWork';

vi.mock('./blossom', () => ({ sendVideo: vi.fn(), sendBlob: vi.fn() }));
vi.mock('../store/draftPictures', () => ({ getPicture: async (_: string, __: string, { hash }: { hash: string }) => (hash === 'gone' ? null : new Uint8Array(4)) }));

const store: Record<string, unknown> = {};
const said: unknown[] = [];
let open = false;
const offscreen = { Reason: { BLOBS: 'BLOBS' }, createDocument: vi.fn(async () => { open = true; }), closeDocument: vi.fn(async () => { open = false; }) };
let line: Promise<unknown> = Promise.resolve();
const locks = { request: (_name: string, what: () => Promise<unknown>) => { const work = line.catch(() => {}).then(what); line = work; return work; } };
beforeEach(() => {
  for (const k of Object.keys(store)) delete store[k];
  said.length = 0;
  open = false;
  vi.clearAllMocks();
  vi.mocked(sendVideo).mockReset().mockResolvedValue({ urls: ['https://a.test/v.mp4'], failed: [] });
  vi.mocked(sendBlob).mockReset().mockResolvedValue({ urls: ['https://a.test/p.jpg'], failed: [] });
  vi.stubGlobal('navigator', { locks });
  vi.stubGlobal('chrome', {
    offscreen,
    runtime: { ContextType: { OFFSCREEN_DOCUMENT: 'OFFSCREEN_DOCUMENT' }, getContexts: async () => (open ? [{}] : []), sendMessage: async (m: unknown) => { said.push(m); return { result: true }; } },
    storage: { local: {
      get: async (k: string) => (k in store ? { [k]: store[k] } : {}),
      set: async (o: object) => { Object.assign(store, structuredClone(o)); },
      remove: async (k: string) => { delete store[k]; },
    } },
  });
});

const V = 'a'.repeat(64), P = 'b'.repeat(64);
const file = (hash: string, video: boolean) => ({ hash, type: video ? 'video/mp4' : 'image/jpeg', size: 4, video, optional: !video, key: 'k', nonce: 'n', authorization: `Nostr ${hash}` });
const upload = (more: Partial<Uploading> = {}): Uploading => ({
  id: 'd', post: { kind: 1, content: standIn(V), tags: [['imeta', `url ${standIn(V)}`, `image ${standIn(P)}`]] },
  files: [file(P, false), file(V, true)], servers: ['https://a.test'], until: 5000, ...more,
});
const news = () => said.filter(m => (m as UploadNews).type !== 'uploads:progress');

describe('the page that sends the videos', () => {
  it('sends each file with its own permission, and says where they are', async () => {
    vi.mocked(sendVideo).mockImplementation(async (_, __, ___, { onProgress }) => { onProgress(0.5); return { urls: ['https://a.test/v.mp4'], failed: [] }; });
    await run('me', upload(), 1000);
    expect(vi.mocked(sendBlob).mock.calls[0][2]).toBe(`Nostr ${P}`);
    expect(vi.mocked(sendVideo).mock.calls[0][2]).toBe(`Nostr ${V}`);
    expect(said).toEqual([
      { type: 'uploads:progress', id: 'd', part: 0.75 },
      { type: 'uploads:done', pubkey: 'me', id: 'd', urls: { [P]: ['https://a.test/p.jpg'], [V]: ['https://a.test/v.mp4'] } },
    ]);
  });

  it('goes on without the picture of a video, not without the video', async () => {
    vi.mocked(sendBlob).mockRejectedValue(new Error('no'));
    await run('me', upload(), 1000);
    expect(news()).toEqual([{ type: 'uploads:done', pubkey: 'me', id: 'd', urls: { [V]: ['https://a.test/v.mp4'] } }]);
    vi.mocked(sendVideo).mockRejectedValue(new Error('No server took the video: a.test is full.'));
    await run('me', upload(), 1000);
    expect(news()[1]).toEqual({ type: 'uploads:failed', pubkey: 'me', id: 'd', why: 'No server took the video: a.test is full.' });
  });

  it('says so when the permission is too old, or the file is gone', async () => {
    await run('me', upload(), 5001);
    await run('me', upload({ files: [file('gone', true)] }), 1000);
    expect(news().map(m => (m as { why: string }).why)).toEqual(['Chrome was closed before it was there.', 'The file is not on this computer any more.']);
    expect(sendVideo).not.toHaveBeenCalled();
  });

  it('runs each one once, and is quiet about one that was stopped', async () => {
    vi.mocked(sendVideo).mockImplementation((_, __, ___, { signal }) => new Promise((_done, no) => { signal.addEventListener('abort', () => no(new Error('stopped'))); }));
    const one = upload({ files: [file(V, true)] });
    const first = run('me', one, 1000);
    await run('me', one, 1000);
    await vi.waitFor(() => expect(sendVideo).toHaveBeenCalledTimes(1));
    stop('d');
    await first;
    expect(news()).toEqual([]);
  });
});

describe('the background, with a post whose video is on its way', () => {
  const signed = { id: 'e', created_at: 7 } as NostrEvent;
  const work = (more: Partial<Work> = {}): Work => ({ pubkeys: async () => ['me'], sign: vi.fn(async () => signed), marked: vi.fn(async () => {}), tell: vi.fn(), ...more });

  it('opens the page, lets the post out once all is there, and closes the page', async () => {
    await addUpload('me', upload());
    const w = work();
    expect(await lookAtUploads(w)).toBe(false);
    expect(await lookAtUploads(w)).toBe(false);
    expect(offscreen.createDocument).toHaveBeenCalledTimes(1);
    expect(said[0]).toEqual({ type: 'uploads:run', pubkey: 'me', upload: upload() });
    expect(await anyGoing(['me'])).toBe(true);
    await takeNews({ type: 'uploads:done', pubkey: 'me', id: 'd', urls: { [V]: ['https://a.test/v.mp4'] } }, w.tell);
    expect(await anyGoing(['me'])).toBe(false);
    expect(await lookAtUploads(w)).toBe(true);
    expect(vi.mocked(w.sign).mock.calls[0][1]).toMatchObject({ kind: 1, content: 'https://a.test/v.mp4', tags: [['imeta', 'url https://a.test/v.mp4']] });
    expect(await getScheduled('me')).toMatchObject([{ id: 'd', event: signed }]);
    expect(w.marked).toHaveBeenCalledWith('me', 'd');
    expect(await getUploads('me')).toEqual([]);
    expect(open).toBe(false);
  });

  it('keeps the time that was chosen, unless it has passed', async () => {
    const later = Math.floor(Date.now() / 1000) + 900;
    await addUpload('me', upload({ urls: {}, at: later }));
    await addUpload('me', upload({ id: 'late', urls: {}, at: 5 }));
    const w = work();
    await lookAtUploads(w);
    const times = vi.mocked(w.sign).mock.calls.map(([, event]) => event.created_at);
    expect(times[0]).toBe(later);
    expect(times[1]).toBeGreaterThan(1_700_000_000);
  });

  it('waits for an account that is closed, and says so once', async () => {
    await addUpload('me', upload({ urls: {} }));
    const w = work({ sign: async () => null });
    await lookAtUploads(w);
    await lookAtUploads(w);
    expect(vi.mocked(w.tell).mock.calls).toEqual([['waits']]);
    expect(await lookAtUploads(work())).toBe(true);
  });

  it('keeps one that failed until the user has seen it, and never makes it twice', async () => {
    await addUpload('me', upload({ urls: {} }));
    const w = work({ sign: async () => { throw new Error('Your signer app said no.'); } });
    await lookAtUploads(w);
    await lookAtUploads(w);
    expect(vi.mocked(w.tell).mock.calls).toEqual([['failed', 'Your signer app said no.']]);
    expect((await getUploads('me'))[0].why).toBe('Your signer app said no.');
    await takeNews({ type: 'uploads:failed', pubkey: 'me', id: 'gone', why: 'x' }, w.tell);
    expect(await getUploads('me')).toHaveLength(1);
  });

  it('uses what was signed already after a start in between', async () => {
    await addUpload('me', upload({ urls: {}, event: signed }));
    const w = work();
    expect(await lookAtUploads(w)).toBe(true);
    expect(w.sign).not.toHaveBeenCalled();
  });

  it('forgets one that the user stopped', async () => {
    await addUpload('me', upload());
    await lookAtUploads(work());
    await dropUpload('me', 'd');
    await changeUpload('me', 'd', { urls: {} });
    expect(await lookAtUploads(work())).toBe(false);
    expect(store).toEqual({});
    expect(open).toBe(false);
  });
});
