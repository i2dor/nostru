import { getPicture } from '../store/draftPictures';
import { isGoing, type Uploading } from '../store/uploads';
import { sendBlob, sendVideo } from './blossom';

// Runs in a page of Nostru that nobody sees. Chrome stops the background after half a minute of waiting for a server, and
// closes what the panel does along with the panel. This page stays until the videos are there.
export type UploadOrder = { type: 'uploads:run'; pubkey: string; upload: Uploading } | { type: 'uploads:stop'; id: string };
export type UploadNews =
  | { type: 'uploads:progress'; id: string; part: number }
  | { type: 'uploads:done'; pubkey: string; id: string; urls: Record<string, string[]> }
  | { type: 'uploads:failed'; pubkey: string; id: string; why: string };

const EVERY_MS = 400;
const running = new Map<string, AbortController>();

const say = (news: UploadNews): Promise<unknown> => chrome.runtime.sendMessage(news);

// What came of it must reach the background, also when Chrome is just starting it
async function report(news: UploadNews, tries = 5): Promise<void> {
  const taken = await say(news).then(answer => (answer as { result?: boolean } | undefined)?.result === true, () => false);
  if (taken || tries <= 1) return;
  await new Promise(resolve => { setTimeout(resolve, 1000); });
  await report(news, tries - 1);
}

async function send({ id, files, servers }: Uploading, pubkey: string, signal: AbortSignal): Promise<Record<string, string[]>> {
  const all = files.reduce((sum, file) => sum + file.size, 0) || 1;
  const urls: Record<string, string[]> = {};
  let before = 0;
  let last = 0;
  const onProgress = (size: number) => (part: number) => {
    if (Date.now() - last < EVERY_MS) return;
    last = Date.now();
    say({ type: 'uploads:progress', id, part: (before + size * part) / all }).catch(() => { /* nobody looks */ });
  };
  for (const file of files) {
    const bytes = await getPicture(pubkey, id, file);
    if (!bytes) throw new Error('The file is not on this computer any more.');
    const ready = { bytes, type: file.type, hash: file.hash };
    try {
      const { urls: there } = file.video
        ? await sendVideo(ready, servers, file.authorization, { onProgress: onProgress(file.size), signal })
        : await sendBlob(ready, servers, file.authorization, 'picture');
      urls[file.hash] = there;
    } catch (e) {
      if (!file.optional) throw e;
    }
    if (signal.aborted) break;
    before += file.size;
  }
  return urls;
}

export async function run(pubkey: string, upload: Uploading, now = Date.now() / 1000): Promise<void> {
  const { id } = upload;
  if (running.has(id) || !isGoing(upload)) return;
  if (now > upload.until) {
    await report({ type: 'uploads:failed', pubkey, id, why: 'Chrome was closed before it was there.' });
    return;
  }
  const control = new AbortController();
  running.set(id, control);
  try {
    const urls = await send(upload, pubkey, control.signal);
    if (!control.signal.aborted) await report({ type: 'uploads:done', pubkey, id, urls });
  } catch (e) {
    if (!control.signal.aborted) await report({ type: 'uploads:failed', pubkey, id, why: e instanceof Error ? e.message : 'The server did not answer.' });
  } finally {
    running.delete(id);
  }
}

export const stop = (id: string) => running.get(id)?.abort();

export function takeOrders(): void {
  const home = chrome.runtime.getURL('');
  chrome.runtime.onMessage.addListener((order: UploadOrder, from) => {
    if (from.id !== chrome.runtime.id || (from.url && !from.url.startsWith(home))) return; // only Nostru's own pages and its background
    if (order.type === 'uploads:run') void run(order.pubkey, order.upload);
    if (order.type === 'uploads:stop') stop(order.id);
  });
}
