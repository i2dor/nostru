import { NDKEvent } from '@nostr-dev-kit/ndk';
import type NDK from '@nostr-dev-kit/ndk';
import type { NostrEvent } from 'nostr-tools';
import { publishWornList } from '../events/lists';
import { awardOf, definitionOf, wornTags, type Badge, type Held } from './badges';
import { sendEverywhere } from './spread';
import { noteBadgeEvent } from './store';

async function signed(ndk: NDK, plain: { kind: number; content: string; tags: string[][] }): Promise<NDKEvent> {
  const event = new NDKEvent(ndk, { ...plain, created_at: Math.floor(Date.now() / 1000) });
  await event.sign();
  return event;
}

// Two events to sign: what the badge is, for other apps, and who gets it. Returns the relays that did not take them.
export async function giveBadge(ndk: NDK, relays: string[], badge: Badge, people: string[], first: number | null): Promise<string[]> {
  const award = awardOf(badge, people, first); // before anything is signed
  const events = [await signed(ndk, definitionOf(badge)), await signed(ndk, award)];
  const took = await sendEverywhere(relays, events.map(event => event.rawEvent() as NostrEvent));
  if (took.length === 0) throw new Error('No relay took it, so nobody got the badge. Check your internet connection and try again.');
  noteBadgeEvent(events[1]);
  return relays.filter(url => !took.includes(url));
}

// Everything the user wears goes in the list, because a badge given earlier that is not there counts as taken off
export async function wearBadges(ndk: NDK, worn: Held[], force: boolean): Promise<void> {
  const event = await publishWornList(ndk, tags => wornTags(tags, worn), { force });
  if (event) noteBadgeEvent(event);
}
