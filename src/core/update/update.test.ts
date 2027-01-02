import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { NostrEvent } from 'nostr-tools';
import { deflateRawSync } from 'node:zlib';

vi.mock('nostr-tools', () => ({ verifyEvent: (event: { sig: string }) => event.sig === 'good' }));

const disk: Record<string, unknown> = {};
const have: Record<string, NostrEvent[] | 'silent'> = {};
class FakeSocket {
  onopen: () => void = () => {};
  onclose: () => void = () => {};
  onmessage: (m: { data: string }) => void = () => {};
  constructor(public url: string) { setTimeout(() => (have[url] === 'silent' ? this.onclose() : this.onopen()), 1); }
  close() {}
  say(...parts: unknown[]) { this.onmessage({ data: JSON.stringify(parts) }); }
  send(text: string) {
    const [type, one] = JSON.parse(text) as [string, string & NostrEvent];
    const events = have[this.url] as NostrEvent[];
    setTimeout(() => {
      if (type === 'REQ') { for (const event of events) this.say('EVENT', one, event); this.say('EOSE', one); }
      else { events.push(one); this.say('OK', one.id, true, ''); }
    }, 1);
  }
}

import { MAKER } from '../feed/maker';
import { isOurFolder, writeFiles, type Folder } from './folder';
import { asksMore, checkPublished, getVersion, hashOf, howItWent, restartInto } from './install';
import { archiveOf, isNewer, knownRelease, lookForRelease, readRelease, releaseEvent, spreadRelease, tellRelease } from './release';
import { isSafeName, unzip } from './zip';

type Bytes = Uint8Array<ArrayBuffer>;
const bytes = (text: string): Bytes => new Uint8Array(new TextEncoder().encode(text));
const HASH = 'ab'.repeat(32);
const word = (version: string, at: number, extra: Partial<NostrEvent> = {}): NostrEvent => ({ id: `${version}-${at}`, pubkey: MAKER, created_at: at, sig: 'good', ...releaseEvent({ version, hash: HASH, news: 'Better.' }), ...extra });

// An archive as `zip` makes it: a local header and the data for each file, then the list of them
function zip(files: Record<string, string>, packed = true): Bytes {
  const [parts, list]: [Buffer[], Buffer[]] = [[], []];
  let at = 0;
  for (const [name, text] of Object.entries(files)) {
    const raw = Buffer.from(text);
    const data = packed && raw.length ? deflateRawSync(raw) : raw;
    const method = packed && raw.length ? 8 : 0;
    const head = Buffer.alloc(30);
    head.writeUInt32LE(0x04034b50, 0); head.writeUInt16LE(method, 8); head.writeUInt32LE(data.length, 18); head.writeUInt32LE(raw.length, 22); head.writeUInt16LE(Buffer.byteLength(name), 26);
    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0); entry.writeUInt16LE(method, 10); entry.writeUInt32LE(data.length, 20); entry.writeUInt32LE(raw.length, 24); entry.writeUInt16LE(Buffer.byteLength(name), 28); entry.writeUInt32LE(at, 42);
    parts.push(head, Buffer.from(name), data);
    list.push(entry, Buffer.from(name));
    at += 30 + Buffer.byteLength(name) + data.length;
  }
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(Object.keys(files).length, 10); end.writeUInt32LE(Buffer.concat(list).length, 12); end.writeUInt32LE(at, 16);
  return new Uint8Array(Buffer.concat([...parts, ...list, end]));
}

let version = '0.1.40';
const reload = vi.fn();
beforeEach(() => {
  for (const key of Object.keys(disk)) delete disk[key];
  for (const key of Object.keys(have)) delete have[key];
  version = '0.1.40';
  reload.mockClear();
  vi.stubGlobal('WebSocket', FakeSocket);
  vi.stubGlobal('chrome', {
    storage: { local: {
      get: async (key: string) => ({ [key]: disk[key] }), set: async (items: object) => { Object.assign(disk, items); }, remove: async (key: string) => { delete disk[key]; },
    } },
    runtime: { getManifest: () => ({ version, permissions: ['storage'], host_permissions: ['https://*/*'] }), getURL: (name: string) => `chrome-extension://nostru/${name}`, reload },
  });
});

describe('the word about a new version', () => {
  it('compares versions by number', () => {
    expect(isNewer('0.1.40', '0.1.9')).toBe(true);
    expect(isNewer('0.2', '0.1.40')).toBe(true);
    expect(isNewer('0.1.40', '0.1.40')).toBe(false);
    expect(isNewer('0.1.40', '0.1.40.1')).toBe(false);
  });

  it('counts only when the maker signed it', () => {
    expect(readRelease(word('0.1.41', 5))).toEqual({ version: '0.1.41', hash: HASH, news: 'Better.', at: 5 });
    expect(readRelease(word('0.1.41', 5, { sig: 'bad' }))).toBeNull();
    expect(readRelease(word('0.1.41', 5, { pubkey: 'cd'.repeat(32) }))).toBeNull();
    expect(readRelease(word('0.1.41/../../x', 5))).toBeNull();
    expect(readRelease(word('0.1.41', 5, { tags: [['d', 'nostru:release'], ['version', '0.1.41'], ['x', 'short']] }))).toBeNull();
    expect(readRelease(word('0.1.41', 5, { tags: [['d', 'other'], ['version', '0.1.41'], ['x', HASH]] }))).toBeNull();
  });

  it('takes the last one from all relays, keeps it, and says when nobody answered', async () => {
    Object.assign(have, { a: [word('0.1.41', 5)], b: [word('0.1.42', 9), word('9.9.9', 99, { sig: 'bad' })], c: 'silent' });
    expect(await lookForRelease(['c'], 0)).toBe(false);
    expect(await knownRelease()).toBeNull();
    expect(await lookForRelease(['a', 'b', 'c'], 0)).toBe(true);
    expect((await knownRelease())?.version).toBe('0.1.42');
    have.a = [word('0.1.43', 20)];
    await lookForRelease(['a'], 60_000);
    expect((await knownRelease())?.version).toBe('0.1.42'); // it asked just now
    have.a = [word('0.1.41', 5)];
    await lookForRelease(['a'], 0);
    expect((await knownRelease())?.version).toBe('0.1.42'); // a relay that is behind changes nothing
  });

  it('goes to all relays, later also to one that was away', async () => {
    Object.assign(have, { a: [], b: 'silent' });
    expect(await tellRelease(['a', 'b'], word('0.1.41', 5))).toEqual(['b']);
    have.b = [];
    await spreadRelease(['a', 'b']);
    expect([have.a, have.b].map(events => (events as NostrEvent[]).length)).toEqual([1, 1]);
    await expect(tellRelease(['a'], word('0.1.41', 5, { pubkey: 'cd'.repeat(32) }))).rejects.toThrow('maker');
  });
});

describe('the archive', () => {
  it('opens packed and plain files', async () => {
    for (const packed of [true, false]) {
      const files = await unzip(zip({ 'manifest.json': '{}', 'chunks/a.js': 'x'.repeat(5000), 'empty.txt': '' }, packed));
      expect([...files.keys()]).toEqual(['manifest.json', 'chunks/a.js', 'empty.txt']);
      expect(new TextDecoder().decode(files.get('chunks/a.js'))).toBe('x'.repeat(5000));
    }
  });

  it('refuses names that lead out of the folder, and what is damaged', async () => {
    for (const name of ['../x', '/x', 'a/../x', 'a\\x', 'C:x', '.git/config', '']) expect(isSafeName(name)).toBe(false);
    expect(isSafeName('icon/sign/zap-16.png')).toBe(true);
    await expect(unzip(zip({ '../x': 'y' }))).rejects.toThrow('damaged');
    await expect(unzip(bytes('not an archive, and long enough to be read'))).rejects.toThrow('damaged');
    await expect(unzip(zip({ a: 'text' }).slice(0, -30) as Bytes)).rejects.toThrow('damaged');
  });
});

describe('installing', () => {
  const manifest = (v: string, more = {}) => JSON.stringify({ name: 'Nostru', version: v, permissions: ['storage'], host_permissions: ['https://*/*'], ...more });
  const serve = (archive: Bytes, own: Record<string, string> = {}) => vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    if (url.startsWith('https://')) return url === archiveOf('0.1.41') || url === archiveOf('0.1.40') ? new Response(archive) : new Response('', { status: 404 });
    const text = own[url.replace('chrome-extension://nostru/', '')];
    return text === undefined ? new Response('', { status: 404 }) : new Response(text);
  }));

  it('takes only the archive that was signed for', async () => {
    const archive = zip({ 'manifest.json': manifest('0.1.41'), 'a.js': 'new' });
    serve(archive);
    const { files, more } = await getVersion({ version: '0.1.41', hash: await hashOf(archive) }, () => {});
    expect([files.size, more]).toEqual([2, []]);
    await expect(getVersion({ version: '0.1.41', hash: HASH }, () => {})).rejects.toThrow('not the one');
    await expect(getVersion({ version: '0.1.50', hash: HASH }, () => {})).rejects.toThrow('not on GitHub');
    const old = zip({ 'manifest.json': manifest('0.1.39') });
    serve(old);
    await expect(getVersion({ version: '0.1.41', hash: await hashOf(old) }, () => {})).rejects.toThrow('does not hold');
  });

  it('says what the new version asks for besides', () => {
    expect(asksMore({ permissions: ['storage', 'tabs'], host_permissions: ['http://*/*'] }, { permissions: ['storage'] })).toEqual(['tabs', 'http://*/*']);
    expect(asksMore({ content_scripts: [{ matches: ['https://*/*'] }], externally_connectable: { matches: ['https://x.test/*'], ids: ['*'] }, update_url: 'https://x.test' }, {}))
      .toEqual(['a script on https://*/*', 'messages from https://x.test/*', 'messages from *', 'updates from another place']);
    expect(asksMore({ content_scripts: [{ matches: ['https://a.test/*'] }] }, { content_scripts: [{ matches: ['https://a.test/*'] }] })).toEqual([]);
  });

  it('says what else a new version could do', () => {
    const script = { matches: ['https://a.test/*'] };
    expect(asksMore({ content_scripts: [{ ...script, world: 'MAIN', all_frames: true }], optional_permissions: ['cookies'], content_security_policy: { extension_pages: 'x' } }, { content_scripts: [script] }))
      .toEqual(['a script on https://a.test/*, inside the page, in its frames too', 'to ask later for cookies', 'other rules for its own pages']);
    const files = { resources: ['a.js'], matches: ['https://a.test/*'] };
    expect(asksMore({ web_accessible_resources: [files], optional_host_permissions: ['https://*/*'] }, { web_accessible_resources: [{ matches: files.matches, resources: files.resources }], optional_host_permissions: ['https://*/*'] })).toEqual([]);
  });

  it('says so too when a rule that held so far goes away', () => {
    const now = { key: 'k', content_security_policy: { extension_pages: 'x' }, content_scripts: [{ matches: ['https://a.test/*'], exclude_matches: ['https://a.test/bank/*'] }] };
    expect(asksMore({ content_scripts: [{ matches: ['https://a.test/*'] }], devtools_page: 'd.html', author: 'x' }, now))
      .toEqual(['other rules for its own pages', 'another identity', 'a script also on https://a.test/bank/*', 'a new part: devtools_page']);
  });

  it('lets the maker sign only for the files that run here', async () => {
    const files = { 'manifest.json': manifest('0.1.40'), 'a.js': 'one' };
    const archive = zip(files);
    serve(archive, files);
    expect(await checkPublished('0.1.40', () => {})).toBe(await hashOf(archive));
    serve(archive, { ...files, 'a.js': 'two' });
    await expect(checkPublished('0.1.40', () => {})).rejects.toThrow('a.js differs');
    await expect(checkPublished('0.1.44', () => {})).rejects.toThrow('Publish it there first');
  });

  it('knows after the restart how it went', async () => {
    expect(await howItWent()).toBeNull();
    await restartInto('0.1.41');
    expect(reload).toHaveBeenCalledTimes(1);
    expect(await howItWent()).toBe('again');
    await restartInto('0.1.41');
    version = '0.1.41';
    expect(await howItWent()).toBe('done');
    expect(await howItWent()).toBeNull();
  });
});

describe('the folder', () => {
  type Tree = { [name: string]: string | Tree };
  const order: string[] = [];
  const folderOn = (tree: Tree, path = ''): Folder => ({
    kind: 'directory', name: path || 'nostru',
    getFileHandle: async (name: string, how?: { create?: boolean }) => {
      if (!(name in tree) && !how?.create) throw new Error('NotFound');
      return { kind: 'file', name, getFile: async () => new Blob([tree[name] as string]), createWritable: async () => {
        let text = '';
        return { write: async (data: BufferSource | string) => { text = typeof data === 'string' ? data : new TextDecoder().decode(data as Uint8Array); }, close: async () => { tree[name] = text; order.push(path + name); } };
      } };
    },
    getDirectoryHandle: async (name: string, how?: { create?: boolean }) => {
      if (!(name in tree)) { if (!how?.create) throw new Error('NotFound'); tree[name] = {}; }
      return folderOn(tree[name] as Tree, `${path}${name}/`);
    },
    removeEntry: async (name: string) => { delete tree[name]; },
    keys: async function* () { yield* Object.keys(tree); },
  });

  it('is ours only when Chrome shows what was put there', async () => {
    const [ours, copy]: Tree[] = [{ 'manifest.json': '{}' }, { 'manifest.json': '{}' }];
    const read = async (name: string) => (ours[name] as string | undefined) ?? null;
    expect(await isOurFolder(folderOn(ours), read)).toBe(true);
    expect(await isOurFolder(folderOn(copy), read)).toBe(false);
    const other: Tree = { photo: 'x' };
    expect(await isOurFolder(folderOn(other), read)).toBe(false);
    expect([Object.keys(ours), Object.keys(copy), Object.keys(other)]).toEqual([['manifest.json'], ['manifest.json'], ['photo']]);
  });

  it('gets all files, the manifest last, and loses only old program parts', async () => {
    order.length = 0;
    const tree: Tree = { 'manifest.json': 'old', 'mine.txt': 'keep', chunks: { 'app-Cx33tWRI.js': 'old', 'app-Dx44uXSJ.js': 'old', 'notes.js': 'keep' } };
    const done = vi.fn();
    await writeFiles(folderOn(tree), new Map([['manifest.json', bytes('new')], ['chunks/app-Dx44uXSJ.js', bytes('new')], ['icon/sign/a.png', bytes('png')]]), done);
    expect(tree).toEqual({ 'manifest.json': 'new', 'mine.txt': 'keep', chunks: { 'app-Dx44uXSJ.js': 'new', 'notes.js': 'keep' }, icon: { sign: { 'a.png': 'png' } } });
    expect(order.at(-1)).toBe('manifest.json');
    expect(done).toHaveBeenLastCalledWith(3);
  });
});
