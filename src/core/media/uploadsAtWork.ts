import type { NostrEvent } from 'nostr-tools';
import type { Post } from '../events/publish';
import { schedule } from '../store/scheduled';
import { changeUpload, dropUpload, getUploads, isGoing, type Uploading } from '../store/uploads';
import { fillIn } from './standIn';
import type { UploadNews, UploadOrder } from './uploader';

// The background's part: it opens the page that sends the videos, and puts out each post whose video is there.
const PAGE = 'uploads.html';

const isOpen = async () => (await chrome.runtime.getContexts({ contextTypes: [chrome.runtime.ContextType.OFFSCREEN_DOCUMENT] })).length > 0;

async function openPage(): Promise<void> {
  if (await isOpen()) return;
  await chrome.offscreen.createDocument({
    url: PAGE, reasons: [chrome.offscreen.Reason.BLOBS], justification: 'Sends the video of a post to its server, also after the panel was closed.',
  }).catch(async (e: unknown) => { if (!await isOpen()) throw e; });
}

const clock = () => Math.floor(Date.now() / 1000);

export interface Work {
  pubkeys: () => Promise<string[]>;
  // Signs for an account. null: it is not open now. It throws when the signer app says no.
  sign: (pubkey: string, event: Post & { created_at: number }) => Promise<NostrEvent | null>;
  marked: (pubkey: string, id: string) => Promise<void>; // that the draft is on its way out
  tell: (what: 'waits' | 'failed', why?: string) => void;
}

async function putOut(pubkey: string, { id, post, at, urls, event, told }: Uploading, { sign, marked, tell }: Work): Promise<boolean> {
  let signed = event;
  if (!signed) {
    try {
      signed = await sign(pubkey, { ...fillIn(post, urls!), created_at: Math.max(at ?? 0, clock()) }) ?? undefined;
    } catch (e) {
      const why = e instanceof Error ? e.message : 'It was not signed.';
      await changeUpload(pubkey, id, { why });
      tell('failed', why);
      return false;
    }
    if (!signed) {
      if (!told) { await changeUpload(pubkey, id, { told: true }); tell('waits'); }
      return false;
    }
    await changeUpload(pubkey, id, { event: signed });
  }
  await schedule(pubkey, id, signed);
  await marked(pubkey, id); // after that, so that it does not look as if it went out
  await dropUpload(pubkey, id);
  return true;
}

// true: a post is ready to go out
export async function lookAtUploads(work: Work): Promise<boolean> {
  let ready = false;
  let going = 0;
  for (const pubkey of await work.pubkeys()) {
    for (const upload of await getUploads(pubkey)) {
      if (upload.why) continue;
      if (upload.urls) { ready = await putOut(pubkey, upload, work) || ready; continue; }
      going++;
      await openPage();
      await chrome.runtime.sendMessage({ type: 'uploads:run', pubkey, upload } satisfies UploadOrder).catch(() => { /* asked again at the next look */ });
    }
  }
  if (going === 0 && await isOpen()) await chrome.offscreen.closeDocument().catch(() => { /* closed already */ });
  return ready;
}

// What the page says. The change in the store wakes the next look.
export async function takeNews(news: UploadNews, tell: Work['tell']): Promise<void> {
  if (news.type === 'uploads:done') await changeUpload(news.pubkey, news.id, { urls: news.urls });
  if (news.type === 'uploads:failed') {
    await changeUpload(news.pubkey, news.id, { why: news.why });
    tell('failed', news.why);
  }
}

export const anyGoing = async (pubkeys: string[]): Promise<boolean> => (await Promise.all(pubkeys.map(getUploads))).flat().some(isGoing);
