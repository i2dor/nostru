import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { EventTemplate, NostrEvent } from 'nostr-tools';

type Upload = typeof import('../media/blossom').uploadBlob;
const { uploadBlob } = vi.hoisted(() => ({ uploadBlob: vi.fn<Upload>() }));
vi.mock('../media/blossom', async original => ({ ...await original<typeof import('../media/blossom')>(), uploadBlob }));

import { fileTags, lockFile, openFile, readFile, safeName, uploadFile } from './files';
import { DEFAULT_SERVERS, FILE_SERVERS, NoServerError, serversForFiles } from '../media/blossom';
import { kindOf, showsHere, sizeText } from './kinds';
import type { SentFile } from './types';

const bytes = new Uint8Array([1, 2, 3, 4, 5]);
const URL_A = 'https://a.test/file', URL_B = 'https://b.test/file';
let server: Record<string, Uint8Array | undefined>;
beforeEach(() => {
  server = {};
  uploadBlob.mockReset();
  vi.stubGlobal('fetch', vi.fn(async (url: string) => (server[url] ? new Response(server[url] as BodyInit) : new Response(null, { status: 404 }))));
});
afterEach(() => { vi.unstubAllGlobals(); });

const make = async (more: Partial<SentFile> = {}): Promise<SentFile> => {
  const { locked, ...keys } = await lockFile(bytes);
  server[URL_A] = locked;
  return { urls: [URL_A], type: 'image/png', ...keys, size: locked.length, ...more };
};

describe('a file in a private message', () => {
  it('lies encrypted on the server and opens with what the message says', async () => {
    const file = await make({ width: 30, height: 20, name: 'cat.png' });
    expect([...server[URL_A]!].join()).not.toContain([...bytes].join());
    const read = readFile({ content: URL_A, tags: fileTags(file) });
    expect(read).toEqual(file);
    const blob = await openFile(read!);
    expect(blob.type).toBe('image/png');
    expect(new Uint8Array(await blob.arrayBuffer())).toEqual(bytes);
  });

  it('never uses the same key twice', async () => {
    const [one, two] = [await lockFile(bytes), await lockFile(bytes)];
    expect(one.key).not.toBe(two.key);
    expect(one.hash).not.toBe(two.hash);
  });

  it('goes to a copy when the first server lost the file or gives another one', async () => {
    const file = await make();
    server[URL_B] = server[URL_A];
    server[URL_A] = new Uint8Array([9, 9]);
    expect((await openFile({ ...file, urls: [URL_A, URL_B] })).size).toBe(5);
    await expect(openFile(file)).rejects.toThrow('another file');
    await expect(openFile({ ...file, urls: ['https://c.test/x'] })).rejects.toThrow('no longer');
    server[URL_A] = server[URL_B];
    await expect(openFile({ ...file, key: '0'.repeat(64) })).rejects.toThrow('decrypted');
  });

  it('reads keys in base64 too, and refuses what it cannot open', async () => {
    const file = await make();
    const base64 = (hex: string) => btoa(String.fromCharCode(...hex.match(/../g)!.map(x => parseInt(x, 16))));
    const tags = (key: string, nonce: string, how = 'aes-gcm') => [['decryption-key', key], ['decryption-nonce', nonce], ['encryption-algorithm', how]];
    const read = readFile({ content: URL_A, tags: tags(base64(file.key), base64(file.nonce)) });
    expect(read).toMatchObject({ key: file.key, nonce: file.nonce, type: 'application/octet-stream' });
    expect(readFile({ content: URL_A, tags: tags(file.key, file.nonce, 'rot13') })).toBeNull();
    expect(readFile({ content: URL_A, tags: tags('abcd', file.nonce) })).toBeNull();
    expect(readFile({ content: 'http://a.test/x', tags: tags(file.key, file.nonce) })).toBeNull();
    expect(readFile({ content: URL_A, tags: [] })).toBeNull();
  });
});

describe('uploadFile', () => {
  const asMe = vi.fn(async (event: EventTemplate): Promise<NostrEvent> => ({ ...event, id: '1', pubkey: 'me', sig: 's' }));

  it('does not tell the server who sends it', async () => {
    uploadBlob.mockResolvedValue({ urls: [URL_A, URL_B], failed: [] });
    const file = await uploadFile({ bytes, type: 'image/png', width: 3, height: 2 }, ['https://a.test'], asMe);
    expect(file).toMatchObject({ urls: [URL_A, URL_B], type: 'image/png', width: 3, height: 2, size: 21 });
    const [blob, , sign] = uploadBlob.mock.calls[0];
    expect(blob.type).toBe('application/octet-stream');
    expect(JSON.stringify(blob)).not.toContain(file.key);
    const signed = await Promise.all([sign({ kind: 24242, content: '', tags: [], created_at: 1 })]);
    expect(signed[0].pubkey).not.toBe('me');
    expect(asMe).not.toHaveBeenCalled();
  });

  it('asks again with the account when no server takes files from someone unknown', async () => {
    uploadBlob.mockImplementation(async (_blob, servers, sign) => {
      if (sign !== asMe) throw new NoServerError('no', servers.map(s => `${s} no`), servers.filter(s => s === 'https://a.test'));
      return { urls: [URL_A], failed: [] };
    });
    expect((await uploadFile({ bytes, type: 'image/png' }, ['https://a.test'], asMe)).urls).toEqual([URL_A]);
    expect(uploadBlob.mock.calls.at(-1)?.[1]).toEqual(['https://a.test']);
  });

  it('leaves out servers that take only pictures, and asks the next ones when the first refuse', async () => {
    uploadBlob.mockRejectedValueOnce(new NoServerError('no', ['a no'])).mockResolvedValueOnce({ urls: [URL_B], failed: [] });
    expect((await uploadFile({ bytes, type: 'text/plain' }, DEFAULT_SERVERS, asMe)).urls).toEqual([URL_B]);
    expect(uploadBlob.mock.calls.map(call => call[1])).toEqual([FILE_SERVERS.slice(0, 2), FILE_SERVERS.slice(2, 4)]);
    expect(serversForFiles(['https://mine.test', ...DEFAULT_SERVERS])).toEqual(['https://mine.test', ...FILE_SERVERS]);
  });

  it('never shows who sends it to servers that refuse for another reason', async () => {
    uploadBlob.mockRejectedValue(new NoServerError('no', ['a.test is full']));
    await expect(uploadFile({ bytes, type: 'text/plain' }, [], asMe)).rejects.toThrow('No server took the file: a.test is full.');
    expect(uploadBlob.mock.calls.some(call => call[2] === asMe)).toBe(false);
  });
});

describe('what a file is', () => {
  it('shows only what is safe inside Nostru', () => {
    expect(['image/png', 'video/mp4', 'audio/mpeg'].every(showsHere)).toBe(true);
    expect(['image/svg+xml', 'text/html', 'application/pdf'].some(showsHere)).toBe(false);
    expect(['image/gif', 'image/png', 'video/mp4', 'audio/ogg', 'application/pdf'].map(kindOf)).toEqual(['GIF', 'picture', 'video', 'sound', 'file']);
    expect([sizeText(10), sizeText(2048), sizeText(3 * 1024 * 1024)]).toEqual(['1 KB', '2 KB', '3.0 MB']);
  });

  it('gives a name that cannot lead elsewhere or look like another kind of file', () => {
    expect(safeName('../../etc/passwd')).toBe('_.._etc_passwd');
    expect(safeName('report\u202Efdp.exe')).toBe('reportfdp.exe');
    expect(safeName('  .hidden')).toBe('hidden');
    expect(safeName(undefined)).toBe('');
  });
});
