// Opens the archive of a new version. Only what such an archive needs: files, plain or deflated, without a password.
const MAX_FILE = 30 * 1024 * 1024;
const MAX_FILES = 2000;

type Bytes = Uint8Array<ArrayBuffer>;

async function inflate(packed: Bytes, size: number): Promise<Bytes> {
  const out = new Uint8Array(size);
  let at = 0;
  const reader = new Blob([packed]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (at + value.length > size) throw new Error('The archive is damaged.');
    out.set(value, at);
    at += value.length;
  }
  if (at !== size) throw new Error('The archive is damaged.');
  return out;
}

// A name that stays inside the folder
export function isSafeName(name: string): boolean {
  return name.length > 0 && name.length < 300 && !/[\\:\0]/.test(name)
    && name.split('/').every(part => part !== '' && part !== '.' && part !== '..' && !part.startsWith('.'));
}

export async function unzip(bytes: Bytes): Promise<Map<string, Bytes>> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const damaged = () => new Error('The archive is damaged.');
  let end = bytes.length - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw damaged();
  const count = view.getUint16(end + 10, true);
  let at = view.getUint32(end + 16, true);
  if (count === 0 || count > MAX_FILES) throw damaged();
  const files = new Map<string, Bytes>();
  for (let i = 0; i < count; i++) {
    if (at + 46 > bytes.length || view.getUint32(at, true) !== 0x02014b50) throw damaged();
    const [flags, method] = [view.getUint16(at + 8, true), view.getUint16(at + 10, true)];
    const [packed, size] = [view.getUint32(at + 20, true), view.getUint32(at + 24, true)];
    const [nameLength, extra, comment] = [view.getUint16(at + 28, true), view.getUint16(at + 30, true), view.getUint16(at + 32, true)];
    const local = view.getUint32(at + 42, true);
    const name = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLength));
    at += 46 + nameLength + extra + comment;
    if (name.endsWith('/')) continue; // a folder
    if (!isSafeName(name) || files.has(name) || flags & 1 || size > MAX_FILE || local + 30 > bytes.length || view.getUint32(local, true) !== 0x04034b50) throw damaged();
    const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
    if (start + packed > bytes.length) throw damaged();
    const part = bytes.slice(start, start + packed);
    if (method === 0 && packed === size) files.set(name, part);
    else if (method === 8) files.set(name, await inflate(part, size));
    else throw damaged();
  }
  return files;
}
