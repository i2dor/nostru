import type NDK from '@nostr-dev-kit/ndk';
import { NDKEvent } from '@nostr-dev-kit/ndk';
import { addressOf } from './deletion';

// Kind 6 is only for notes. Posts of other kinds have a repost of their own (NIP-18), and say what they are.
function otherKind(target: NDKEvent): string[][] {
  if ((target.kind ?? 1) === 1) return [];
  const address = addressOf(target);
  return [['k', String(target.kind)], ...(address ? [['a', address]] : [])];
}

export async function publishLike(ndk: NDK, targetEvent: NDKEvent): Promise<NDKEvent> {
  const reaction = new NDKEvent(ndk, {
    kind: 7,
    content: '+',
    tags: [
      ['e', targetEvent.id],
      ['p', targetEvent.pubkey],
      ...otherKind(targetEvent),
    ],
  });
  await reaction.sign();
  await reaction.publish();
  return reaction;
}

export async function publishRepost(ndk: NDK, targetEvent: NDKEvent): Promise<NDKEvent> {
  const repost = new NDKEvent(ndk, {
    kind: (targetEvent.kind ?? 1) === 1 ? 6 : 16,
    content: JSON.stringify(targetEvent.rawEvent()),
    tags: [
      ['e', targetEvent.id, '', 'mention'],
      ['p', targetEvent.pubkey],
      ...otherKind(targetEvent),
    ],
  });
  await repost.sign();
  await repost.publish();
  return repost;
}
