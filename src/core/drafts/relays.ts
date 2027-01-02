import type NDK from '@nostr-dev-kit/ndk';
import { NDKEvent } from '@nostr-dev-kit/ndk';
import { fetchLatestEvent } from '../events/fetch';
import { readPrivateItems } from '../events/privateItems';
import { sendTo } from '../events/publish';
import { safeRelay } from '../relays/safe';
import { getSavedRelays } from '../store/relays';
import type { Line } from './share';

const PRIVATE_RELAYS_KIND = 10013; // where an account keeps what is only for itself. Set in other apps.
const MOST_RELAYS = 6;

export async function draftRelays(ndk: NDK, pubkey: string): Promise<string[]> {
  const found = await fetchLatestEvent(ndk, { kinds: [PRIVATE_RELAYS_KIND as number], authors: [pubkey] }).catch(() => null);
  const items = found?.status === 'found' ? await readPrivateItems(ndk, found.event.content).catch(() => []) : [];
  const own = items.flatMap(([name, url]) => (name === 'relay' && safeRelay(url)) || []);
  const relays = own.length ? own : (await getSavedRelays(pubkey)).filter(r => r.write).map(r => r.url);
  return [...new Set(relays)].slice(0, MOST_RELAYS);
}

export function lineTo(ndk: NDK, relays: string[], slow: boolean): Line {
  const signer = ndk.signer!;
  const publish = async (draft: Parameters<Line['send']>[0]) => {
    const event = new NDKEvent(ndk, { ...draft, pubkey: '' });
    await event.sign();
    await sendTo(ndk, event, relays);
  };
  return {
    slow, send: publish,
    encrypt: async text => signer.encrypt(await signer.user(), text, 'nip44'),
    decrypt: async text => signer.decrypt(await signer.user(), text, 'nip44'),
  };
}

// Relays that keep to it forget the copies. The drafts on the user's computers stay.
export async function forgetCopies(ndk: NDK, addresses: string[], relays: string[]): Promise<void> {
  if (!addresses.length) return;
  await lineTo(ndk, relays, false).send({
    kind: 5, content: '', tags: [...addresses.map(address => ['a', address]), ['k', '31234']], created_at: Math.floor(Date.now() / 1000),
  });
}
