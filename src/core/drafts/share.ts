import type { NostrEvent } from 'nostr-tools';
import { alone } from '../store/alone';
import { dropArticle, getArticles, putArticle } from '../store/articles';
import { copyPictures, dropPictures } from '../store/draftPictures';
import { dropDrafts, getDrafts, newDraftId, putDraft } from '../store/drafts';
import { getScheduled } from '../store/scheduled';
import { changeShared, getSharedDrafts, notGone, setCopy, type Copy } from '../store/sharedDrafts';
import { getUploads } from '../store/uploads';
import { openDrafts } from './open';
import { isAhead } from '../time';
import { bothOf, DRAFT_KIND, innerOf, knowsAll, markOf, readInner, SHOWN_DRAFTS, versionsIn, withOwnPictures, withVersions, type Shared } from './wrap';

// The same drafts on every computer of the user. Each draft lies on the relays once, encrypted, and the newest one
// counts. What both sides changed is never lost: one of the two becomes a draft of its own.
const DAY = 24 * 3600;
export const KEPT_DAYS = 90;      // so long a relay should keep a draft after its last change
const AGAIN_DAYS = 60;            // after that it is sent again, as long as it is still here
const MOST_BYTES = 65_535;        // NIP-44 takes no longer text
const LONGEST_ID = 200;
const AT_ONCE = 3;               // seconds. Another computer needs longer to get a change, and to send one that was made on top of it.

export interface Line {
  encrypt(text: string): Promise<string>;
  decrypt(text: string): Promise<string>;
  relays?: string[]; // where it goes
  slow?: boolean; // a phone answers, so what is still being written waits until it is closed
  send(event: { kind: number; content: string; tags: string[][]; created_at: number }): Promise<string | void>; // the id of what went out. Throws when no relay took it.
}

const idOf = (event: Pick<NostrEvent, 'tags'>) => event.tags.find(t => t[0] === 'd')?.[1] ?? '';
const nowIs = () => Math.floor(Date.now() / 1000);

// The newest version of each
export function newestOf(events: NostrEvent[], pubkey: string): Map<string, NostrEvent> {
  const newest = new Map<string, NostrEvent>();
  for (const event of events) {
    const id = idOf(event), before = newest.get(id);
    if (event.kind !== DRAFT_KIND || event.pubkey !== pubkey || !id || id.length > LONGEST_ID) continue;
    if (!before || event.created_at > before.created_at || (event.created_at === before.created_at && event.id < before.id)) newest.set(id, event);
  }
  return newest;
}

// Those that wait for their hour or their video go out from this computer. Elsewhere they would only be posted twice.
async function waitingHere(pubkey: string, drafts: { id: string; scheduled?: boolean }[]): Promise<Set<string>> {
  const [scheduled, uploads] = await Promise.all([getScheduled(pubkey), getUploads(pubkey)]);
  return new Set([...drafts.filter(d => d.scheduled).map(d => d.id), ...scheduled.map(s => s.id), ...uploads.filter(u => !u.why).map(u => u.id)]);
}

async function draftsHere(pubkey: string, secretHex: string): Promise<{ all: Map<string, Shared>; waiting: Set<string> }> {
  const [posts, articles] = await Promise.all([getDrafts(pubkey, secretHex), getArticles(pubkey, secretHex)]);
  const waiting = await waitingHere(pubkey, posts);
  return { all: new Map<string, Shared>([...posts.map(post => [post.id, { post }] as const), ...articles.map(article => [article.id, { article }] as const)]), waiting };
}

const isChanged = (here: Shared, copy: Copy | undefined) => copy?.mark !== markOf(here);

// Those that are only on this computer yet, and those that are too long for relays
export async function onlyHere(pubkey: string, secretHex: string): Promise<{ yet: string[]; large: string[] }> {
  const [{ all, waiting }, { copies }] = await Promise.all([draftsHere(pubkey, secretHex), getSharedDrafts(pubkey)]);
  const left = [...all].filter(([id, here]) => !waiting.has(id) && isChanged(here, copies[id]));
  const large = left.filter(([id, here]) => copies[id]?.large === markOf(here)).map(([id]) => id);
  return { yet: left.map(([id]) => id).filter(id => !large.includes(id)), large };
}

const put = (pubkey: string, secretHex: string, shared: Shared) => ('post' in shared ? putDraft(pubkey, secretHex, shared.post) : putArticle(pubkey, secretHex, shared.article));

async function asNew(pubkey: string, shared: Shared): Promise<Shared> {
  const id = newDraftId();
  if ('post' in shared) return { post: { ...shared.post, id, pictures: await copyPictures(pubkey, shared.post.id, id, shared.post.pictures) } };
  const { article } = shared;
  return { article: { ...article, id, ...(article.pictures ? { pictures: await copyPictures(pubkey, article.id, id, article.pictures) } : {}) } };
}

function withPicturesOf(shared: Shared, own: Shared | undefined): Shared {
  if ('post' in shared) return { post: { ...shared.post, pictures: withOwnPictures(shared.post.pictures, own && 'post' in own ? own.post.pictures : []) } };
  const { pictures } = shared.article;
  return pictures ? { article: { ...shared.article, pictures: withOwnPictures(pictures, own && 'article' in own ? own.article.pictures : []) } } : shared;
}

// Two computers sent the same draft in the same moment, so neither knew of the other. Of one second, relays keep the one with the lower number.
function isAtOnce({ id, created_at }: NostrEvent, copy: Copy | undefined): boolean {
  if (!copy?.sent || id === copy.sent) return false;
  return created_at === copy.seen ? id < copy.sent : created_at > copy.seen && created_at - copy.seen <= AT_ONCE;
}

class NotNow extends Error {} // it is open, or the sharing was turned off

async function takeOne(pubkey: string, secretHex: string, line: Line, event: NostrEvent, copy: Copy | undefined): Promise<void> {
  const id = idOf(event), seen = event.created_at;
  const text = event.content.trim() ? await line.decrypt(event.content) : ''; // first, since a phone may have to answer
  const here = (await draftsHere(pubkey, secretHex)).all.get(id);
  if ((await openDrafts()).has(id)) throw new NotNow(); // while the phone answered
  if (!(await getSharedDrafts(pubkey)).on) throw new NotNow();
  const found = text ? readInner(text, id) : null;
  const there = found && withPicturesOf(found, here);
  const theirs = text ? versionsIn(text) : null;
  const v = bothOf(copy?.v, theirs ?? {}); // whatever comes of it, nothing of either side is lost
  const differs = !!here && !!there && markOf(there) !== markOf(here);
  const apart = theirs ? !knowsAll(theirs, copy?.v) : isAtOnce(event, copy); // written without knowing what this computer sent
  let changed = !!here && isChanged(here, copy);
  // What is here gets a place of its own: it went out already, or it is too long to go out at all
  if (here && (text ? differs && (changed ? copy?.large === markOf(here) : apart) : !changed && apart)) {
    await put(pubkey, secretHex, await asNew(pubkey, here));
    changed = false;
  }
  if (text) await notGone(pubkey, id);
  if (!text) {
    if (here && !changed) {
      if ('post' in here) await dropDrafts(pubkey, secretHex, [id], true);
      else await dropArticle(pubkey, secretHex, id, true);
      await dropPictures(pubkey, id).catch(() => { /* nobody can open them without the draft */ });
    }
    await setCopy(pubkey, id, { mark: '', seen, v }); // also of one that never was here: a slow relay may still have its text
    return;
  }
  if (!there) { await setCopy(pubkey, id, { mark: 'other', seen }); return; }
  if (here && changed && differs) {
    await put(pubkey, secretHex, await asNew(pubkey, there)); // goes out as a draft of its own, and this computer's version stays in its place
    await setCopy(pubkey, id, { mark: copy?.mark ?? 'changed', seen, v });
    return;
  }
  if (!here || !changed) await put(pubkey, secretHex, there);
  await setCopy(pubkey, id, { mark: markOf(there), seen, v });
}

const expires = (from: number, days = KEPT_DAYS) => ['expiration', String(from + days * DAY)];
const why = (e: unknown, otherwise: string) => (e instanceof Error ? e.message : otherwise);

const ASK_AGAIN_MS = 5 * 60_000;
const failed = new Map<string, number>(); // events that could not be opened, and when: a phone is not asked all the time

// Brings both sides together. `events`: all that the relays sent. Returns what could not be done, if anything.
export const shareDrafts = (pubkey: string, secretHex: string, events: NostrEvent[], line: Line): Promise<string | null> => alone('nostru:shareDrafts', async () => {
  let state = await getSharedDrafts(pubkey);
  if (!state.on) return null;
  const newest = newestOf(events.filter(event => !isAhead(event.created_at)), pubkey);
  const open = await openDrafts();
  let problem: string | null = null;
  if (!state.pc) await changeShared(pubkey, before => ({ ...before, pc: newDraftId().slice(0, 8) }));

  // The clock of one computer may be wrong. A copy from next year would win over every other one until then, so its words
  // are taken, its date is not, and the relays are asked to forget it.
  const now0 = nowIs();
  const odd = [...newestOf(events.filter(event => isAhead(event.created_at)), pubkey)].filter(([, event]) => !state.odd?.includes(event.id));
  const seenOf = (copy: Copy | undefined) => (isAhead(copy?.seen) ? 0 : copy?.seen ?? 0);

  const { waiting } = await draftsHere(pubkey, secretHex);
  const unread = new Set<string>(); // newer there than what is known here, so nothing is sent over them
  for (const [id, event] of [...[...newest].sort(([, a], [, b]) => a.created_at - b.created_at), ...odd]) {
    const kind = event.tags.find(t => t[0] === 'k')?.[1];
    const copy = (await getSharedDrafts(pubkey)).copies[id];
    if ((event.created_at <= seenOf(copy) && !isAtOnce(event, copy)) || (event.content.trim() && kind && !SHOWN_DRAFTS.includes(Number(kind)))) continue;
    if (open.has(id) || waiting.has(id) || Date.now() - (failed.get(event.id) ?? 0) < ASK_AGAIN_MS) { unread.add(id); continue; }
    try {
      if (isAhead(event.created_at)) {
        await takeOne(pubkey, secretHex, line, { ...event, created_at: now0 }, copy);
        await changeShared(pubkey, before => ({ ...before, odd: [...before.odd ?? [], event.id].slice(-50) }));
        if ((await draftsHere(pubkey, secretHex)).all.has(id)) {
          await setCopy(pubkey, id, { ...(await getSharedDrafts(pubkey)).copies[id], mark: 'changed' }); // it goes out again, with the right date
          await line.send({ kind: 5, content: '', tags: [['e', event.id], ['k', String(DRAFT_KIND)]], created_at: now0 });
        }
        continue;
      }
      await takeOne(pubkey, secretHex, line, event, copy);
      failed.delete(event.id);
    } catch (e) {
      unread.add(id);
      if (e instanceof NotNow) continue;
      failed.set(event.id, Date.now());
      problem ??= why(e, 'A draft from your relays could not be opened.');
    }
  }

  state = await getSharedDrafts(pubkey);
  const { all: here, waiting: now } = await draftsHere(pubkey, secretHex);
  const after = (id: string) => Math.max(nowIs(), seenOf(state.copies[id]) + 1); // or relays keep the old one
  const kindOf = (id: string) => newest.get(id)?.tags.find(t => t[0] === 'k')?.[1] ?? '1';
  const isOn = async () => (await getSharedDrafts(pubkey)).on; // it can be turned off while a phone answers
  const moved = !!state.relays && !!line.relays?.some(url => !state.relays!.includes(url)); // other relays have nothing yet
  try {
    for (const id of new Set([...state.gone, ...[...now].filter(id => state.copies[id]?.mark)])) {
      if (unread.has(id)) continue;
      if (!await isOn()) return null;
      const at = after(id);
      const sent = await line.send({ kind: DRAFT_KIND, content: '', tags: [['d', id], ['k', kindOf(id)], expires(at, 365)], created_at: at });
      await setCopy(pubkey, id, { mark: '', seen: at, v: state.copies[id]?.v, ...(sent ? { sent } : {}) });
    }
    for (const [id, shared] of here) {
      const copy = state.copies[id], mark = markOf(shared);
      if (now.has(id) || unread.has(id) || (line.slow && open.has(id))) continue;
      if (copy?.large === mark || (copy?.mark === mark && !moved && nowIs() - copy.seen < AGAIN_DAYS * DAY)) continue;
      const v = { ...copy?.v, [state.pc!]: (copy?.v?.[state.pc!] ?? 0) + 1 };
      const inner = innerOf(shared), text = JSON.stringify(withVersions(inner, v)), at = after(id);
      const until = { mark: copy?.mark || 'sending', seen: copy?.seen ?? 0, v: copy?.v }; // written first, so that it is deleted there too if that happens meanwhile
      if (new TextEncoder().encode(text).length > MOST_BYTES) { await setCopy(pubkey, id, { ...until, mark: copy?.mark ?? '', large: mark }); continue; }
      if (!copy?.mark) await setCopy(pubkey, id, until);
      const content = await line.encrypt(text);
      if (!await isOn()) return null;
      if ((await waitingHere(pubkey, [])).has(id)) continue; // it got its hour meanwhile
      const sent = await line.send({ kind: DRAFT_KIND, content, tags: [['d', id], ['k', String(inner.kind)], expires(at)], created_at: at });
      await setCopy(pubkey, id, { mark, seen: at, v, ...(sent ? { sent } : {}) });
    }
    if (line.relays) await changeShared(pubkey, before => ({ ...before, relays: [...new Set([...before.relays ?? [], ...line.relays!])].slice(-30) }));
  } catch (e) {
    problem = why(e, 'Your relays did not take a draft.');
  }
  return problem;
});

// The addresses of all copies, to have them deleted there. Only what this computer knows of.
export const copiesOf = async (pubkey: string): Promise<string[]> =>
  Object.entries((await getSharedDrafts(pubkey)).copies).flatMap(([id, copy]) => (copy.mark ? [`${DRAFT_KIND}:${pubkey}:${id}`] : []));

// What is under way ends first, or it would bring them back
export const whenDone = (what: () => Promise<void>): Promise<void> => alone('nostru:shareDrafts', what);
