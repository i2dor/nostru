import { NDKEvent } from '@nostr-dev-kit/ndk';
import type NDK from '@nostr-dev-kit/ndk';
import { publishWornList } from '../events/lists';
import { awardOf, definitionOf, wornTags, type Badge, type Held } from './badges';
import { noteBadgeEvent } from './store';

async function send(ndk: NDK, plain: { kind: number; content: string; tags: string[][] }): Promise<NDKEvent> {
  const event = new NDKEvent(ndk, { ...plain, created_at: Math.floor(Date.now() / 1000) });
  await event.sign();
  await event.publish();
  return event;
}

// Two events to sign: what the badge is, for other apps, and who gets it
export async function giveBadge(ndk: NDK, badge: Badge, people: string[], first: number | null): Promise<void> {
  const award = awardOf(badge, people, first); // before anything is signed
  await send(ndk, definitionOf(badge));
  noteBadgeEvent(await send(ndk, award));
}

// Everything the user wears goes in the list, because a badge given earlier that is not there counts as taken off
export async function wearBadges(ndk: NDK, worn: Held[], force: boolean): Promise<void> {
  const event = await publishWornList(ndk, tags => wornTags(tags, worn), { force });
  if (event) noteBadgeEvent(event);
}
