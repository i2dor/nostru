import type NDK from '@nostr-dev-kit/ndk';
import { NDKEvent } from '@nostr-dev-kit/ndk';
import { fetchLatestEvent, recordPublished } from './fetch';
import { ListNotFoundError, UncertainRelaysError } from './lists';

// Serial queue for kind 3: prevents two follow/unfollow ops from racing.
let followSerial: Promise<void> = Promise.resolve();

function nextTs(oldTs: number | undefined): number {
  return Math.max(Math.floor(Date.now() / 1000), (oldTs ?? 0) + 1);
}

interface FollowOptions {
  force?: boolean; // start a list when the relays hold none
  isNew?: boolean; // the account was made here a moment ago: silent relays cannot hold an older list of it
}

export async function follow(ndk: NDK, targetPubkey: string, options?: FollowOptions): Promise<void> {
  return followAll(ndk, [targetPubkey], options);
}

// One new list for all of them
export async function followAll(ndk: NDK, targets: string[], options?: FollowOptions): Promise<void> {
  const work = followSerial.then(async () => {
    const user = await ndk.signer!.user();
    const result = await fetchLatestEvent(ndk, { kinds: [3], authors: [user.pubkey] });

    // with no answer at all the browser is most likely offline, so a new account stops there too
    if (result.status === 'uncertain' && !(options?.isNew && result.responded > 0)) throw new UncertainRelaysError(result.responded, result.total);
    if (result.status === 'not_found' && !options?.force) throw new ListNotFoundError(3, result.responded, result.total);

    const existing = result.status === 'found' ? result.event : null;
    const tags = existing?.tags ?? [];

    // NIP-02: p-tags may carry petname (pos 2) and relay hint (pos 3) - preserve them
    const missing = [...new Set(targets)].filter(pk => !tags.some(t => t[0] === 'p' && t[1] === pk));
    if (missing.length === 0) return;

    const ev = new NDKEvent(ndk, {
      kind: 3,
      content: existing?.content ?? '',
      tags: [...tags, ...missing.map(pk => ['p', pk])],
      created_at: nextTs(existing?.created_at),
    });
    await ev.sign();
    await ev.publish();
    recordPublished(user.pubkey, 3, ev);
  });
  followSerial = work.catch(() => {});
  return work;
}

export async function unfollow(ndk: NDK, targetPubkey: string): Promise<void> {
  const work = followSerial.then(async () => {
    const user = await ndk.signer!.user();
    const result = await fetchLatestEvent(ndk, { kinds: [3], authors: [user.pubkey] });

    if (result.status === 'uncertain') throw new UncertainRelaysError(result.responded, result.total);
    if (result.status === 'not_found') return; // nothing to unfollow

    const existing = result.event;
    const newTags = existing.tags.filter(t => !(t[0] === 'p' && t[1] === targetPubkey));
    if (newTags.length === existing.tags.length) return; // not following

    const ev = new NDKEvent(ndk, {
      kind: 3,
      content: existing.content ?? '',
      tags: newTags,
      created_at: nextTs(existing.created_at),
    });
    await ev.sign();
    await ev.publish();
    recordPublished(user.pubkey, 3, ev);
  });
  followSerial = work.catch(() => {});
  return work;
}

// Used by ProfileView for optimistic display (doesn't publish)
export function addToFollows(current: string[], target: string): string[] {
  return current.includes(target) ? current : [...current, target];
}

export function removeFromFollows(current: string[], target: string): string[] {
  return current.filter(pk => pk !== target);
}

