// The folder that Chrome loads Nostru from. A page may write there only after the user chose it in Chrome's own window.

type Permission = 'granted' | 'denied' | 'prompt';
interface Writer { write(data: BufferSource | string): Promise<void>; close(): Promise<void> }
interface FileHandle { kind: 'file'; name: string; getFile(): Promise<Blob>; createWritable(): Promise<Writer> }
export interface Folder {
  kind: 'directory';
  name: string;
  getFileHandle(name: string, how?: { create?: boolean }): Promise<FileHandle>;
  getDirectoryHandle(name: string, how?: { create?: boolean }): Promise<Folder>;
  removeEntry(name: string): Promise<void>;
  keys(): AsyncIterable<string>;
  queryPermission?(how: { mode: 'readwrite' }): Promise<Permission>;
  requestPermission?(how: { mode: 'readwrite' }): Promise<Permission>;
}

const DB = 'nostru-update';
const STORE = 'folder';

async function inStore<T>(mode: IDBTransactionMode, what: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const asked = indexedDB.open(DB, 1);
    asked.onupgradeneeded = () => { asked.result.createObjectStore(STORE); };
    asked.onsuccess = () => resolve(asked.result);
    asked.onerror = () => reject(asked.error);
  });
  try {
    return await new Promise<T>((resolve, reject) => {
      const asked = what(db.transaction(STORE, mode).objectStore(STORE));
      asked.onsuccess = () => resolve(asked.result);
      asked.onerror = () => reject(asked.error);
    });
  } finally {
    db.close();
  }
}

export const keptFolder = async (): Promise<Folder | null> => (await inStore<Folder | undefined>('readonly', store => store.get('nostru')).catch(() => undefined)) ?? null;
export const keepFolder = (folder: Folder) => inStore('readwrite', store => store.put(folder, 'nostru'));
export const forgetFolder = () => inStore('readwrite', store => store.delete('nostru'));

// null when the user closed Chrome's window
export async function chooseFolder(): Promise<Folder | null> {
  const choose = (window as unknown as { showDirectoryPicker?: (how: object) => Promise<Folder> }).showDirectoryPicker;
  if (!choose) throw new Error('This browser does not let Nostru write into a folder.');
  try {
    return await choose.call(window, { id: 'nostru', mode: 'readwrite', startIn: 'downloads' });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') return null;
    throw err;
  }
}

export async function mayWrite(folder: Folder): Promise<boolean> {
  const how = { mode: 'readwrite' as const };
  if (await folder.queryPermission?.(how) === 'granted') return true;
  return await folder.requestPermission?.(how) === 'granted';
}

async function put(folder: Folder, name: string, data: BufferSource | string): Promise<void> {
  const writer = await (await folder.getFileHandle(name, { create: true })).createWritable();
  await writer.write(data);
  await writer.close();
}

// Chrome gives out the files of a loaded folder as they are on the disk. So a file that is put there and can then be
// read as a file of Nostru proves that it is the right folder, and not only a copy of it.
export async function isOurFolder(folder: Folder, read: (name: string) => Promise<string | null>): Promise<boolean> {
  const [name, word] = [`check-${crypto.randomUUID()}.txt`, crypto.randomUUID()];
  try {
    await folder.getFileHandle('manifest.json');
  } catch {
    return false; // nothing is written into a folder of something else
  }
  try {
    await put(folder, name, word);
    return await read(name) === word;
  } finally {
    await folder.removeEntry(name).catch(() => { /* a small text file stays */ });
  }
}

const LAST = 'manifest.json'; // Chrome goes by it, so it changes only when the rest is there

// Writes the new files over the old ones, then takes out the program parts that no version uses any more
export async function writeFiles(folder: Folder, files: Map<string, Uint8Array<ArrayBuffer>>, onDone: (done: number) => void): Promise<void> {
  const names = [...files.keys()].sort((a, b) => Number(a === LAST) - Number(b === LAST));
  const open = new Map<string, Folder>([['', folder]]);
  const folderOf = async (path: string): Promise<Folder> => {
    const known = open.get(path);
    if (known) return known;
    const cut = path.lastIndexOf('/');
    const found = await (await folderOf(cut < 0 ? '' : path.slice(0, cut))).getDirectoryHandle(path.slice(cut + 1), { create: true });
    open.set(path, found);
    return found;
  };
  let done = 0;
  for (const name of names) {
    const cut = name.lastIndexOf('/');
    await put(await folderOf(cut < 0 ? '' : name.slice(0, cut)), name.slice(cut + 1), files.get(name)!);
    onDone(++done);
  }
  const parts = open.get('chunks');
  if (!parts) return;
  const old: string[] = [];
  for await (const name of parts.keys()) if (/^[\w.-]+-[\w-]{8}\.js$/.test(name) && !files.has(`chunks/${name}`)) old.push(name);
  for (const name of old) await parts.removeEntry(name).catch(() => { /* it does no harm */ });
}
