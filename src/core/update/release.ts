import { verifyEvent, type NostrEvent } from 'nostr-tools';
import { newId, talk } from '../events/talk';
import { MAKER } from '../feed/maker';

// Chrome updates only what comes from its store. Until Nostru is there, the maker signs a word about each new version,
// and it comes from the relays like everything else: no other server learns who uses Nostru. The word holds the SHA-256
// of the archive. The archive itself comes from GitHub, always from the same place, so a thief would need both.
export const RELEASE_KIND = 30078; // data of an app (NIP-78); a newer one takes the place of the last
export const RELEASE_NAME = 'nostru:release';
export const RELEASES = 'https://github.com/i2dor/nostru/releases';
export const MAX_ARCHIVE = 30 * 1024 * 1024;
const MAX_NEWS = 400;
const WAIT_MS = 10_000;

export interface Release { version: string; hash: string; news: string; at: number }

const VERSION = /^\d{1,5}(?:\.\d{1,5}){1,3}$/;

export function isNewer(one: string, than: string): boolean {
  const [a, b] = [one, than].map(version => version.split('.').map(Number));
  for (let i = 0; i < 4; i++) if ((a[i] ?? 0) !== (b[i] ?? 0)) return (a[i] ?? 0) > (b[i] ?? 0);
  return false;
}

export const archiveOf = (version: string) => `${RELEASES}/download/v${version}/nostru-${version}-chrome.zip`;
export const pageOf = (version: string) => `${RELEASES}/tag/v${version}`;

export const releaseEvent = ({ version, hash, news }: Pick<Release, 'version' | 'hash' | 'news'>) => ({
  kind: RELEASE_KIND,
  content: news.trim().slice(0, MAX_NEWS),
  tags: [['d', RELEASE_NAME], ['version', version], ['x', hash], ['alt', `Nostru ${version} is out: ${pageOf(version)}`]],
});

// null for anything that the maker did not sign in this form
export function readRelease(event: NostrEvent): Release | null {
  if (event.kind !== RELEASE_KIND || event.pubkey !== MAKER) return null;
  const tag = (name: string) => event.tags.find(t => t[0] === name)?.[1] ?? '';
  const [version, hash] = [tag('version'), tag('x')];
  if (tag('d') !== RELEASE_NAME || !VERSION.test(version) || !/^[0-9a-f]{64}$/.test(hash) || !verifyEvent(event)) return null;
  return { version, hash, news: event.content.slice(0, MAX_NEWS), at: event.created_at };
}

// What this relay has. false when it did not answer.
function askOne(url: string): Promise<NostrEvent | null | false> {
  const id = newId();
  let found: NostrEvent | null = null;
  return new Promise(resolve => {
    talk(url, [['REQ', id, { kinds: [RELEASE_KIND], authors: [MAKER], '#d': [RELEASE_NAME] }]], WAIT_MS, (type, subId, what) => {
      if (subId !== id) return false;
      if (type === 'EVENT') {
        const event = what as NostrEvent;
        if (event.created_at > (found?.created_at ?? 0) && readRelease(event)) found = event;
      }
      return type === 'EOSE' || type === 'CLOSED';
    }, answered => resolve(answered || found ? found : false));
  });
}

const KEY = 'nostru:release';
export const RELEASE_KEY = KEY;
interface Kept { event?: NostrEvent; at: number }

const kept = async (): Promise<Kept | null> => ((await chrome.storage.local.get(KEY))[KEY] as Kept | undefined) ?? null;

// The last word that is known here
export async function knownRelease(): Promise<Release | null> {
  const event = (await kept())?.event;
  return event ? readRelease(event) : null;
}

let asking: Promise<boolean> | null = null;

// Asks the relays, unless it was done just now. False when none of them answered.
export function lookForRelease(relays: string[], freshMs: number): Promise<boolean> {
  asking ??= (async () => {
    const before = await kept();
    if (before && Date.now() - before.at < freshMs) return true;
    const answers = await Promise.all(relays.map(askOne));
    if (answers.every(answer => answer === false)) return false;
    let event = before?.event;
    for (const answer of answers) if (answer && answer.created_at > (event?.created_at ?? 0)) event = answer;
    await chrome.storage.local.set({ [KEY]: { ...(event ? { event } : {}), at: Date.now() } satisfies Kept });
    return true;
  })().finally(() => { asking = null; });
  return asking;
}

function send(url: string, event: NostrEvent): Promise<boolean> {
  let took = false;
  return new Promise(resolve => {
    talk(url, [['EVENT', event]], WAIT_MS, (type, id, what) => {
      if (type !== 'OK' || id !== event.id) return false;
      took = what === true;
      return true;
    }, () => resolve(took));
  });
}

// The maker's word, to all these relays. Returns those that did not take it.
export async function tellRelease(relays: string[], event: NostrEvent): Promise<string[]> {
  if (!readRelease(event)) throw new Error('This is not signed with the key of the maker.');
  const took = await Promise.all(relays.map(url => send(url, event)));
  if (!took.some(Boolean)) throw new Error('No relay took it. Check your internet connection and try again.');
  await chrome.storage.local.set({ [KEY]: { event, at: Date.now() } satisfies Kept });
  return relays.filter((_, i) => !took[i]);
}

// Brings the last word to relays that lack it. Only the maker's Nostru does this.
export async function spreadRelease(relays: string[]): Promise<void> {
  const event = (await kept())?.event;
  if (!event || !readRelease(event)) return;
  await Promise.all(relays.map(async url => {
    const there = await askOne(url);
    if (there !== false && (there?.created_at ?? 0) < event.created_at) await send(url, event);
  }));
}

// "Later" hides one version; the next one shows again
const LATER = 'nostru:releaseLater';
export const RELEASE_LATER_KEY = LATER;
export const putOff = (version: string) => chrome.storage.local.set({ [LATER]: version });
export const putOffVersion = async () => ((await chrome.storage.local.get(LATER))[LATER] as string | undefined) ?? '';

// Chrome itself updates what comes from its store
export const fromStore = () => !!chrome.runtime.getManifest().update_url;
