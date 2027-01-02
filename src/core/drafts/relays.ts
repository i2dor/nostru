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

// Somebody with relays of their own for this does not want it on the others. So it goes there only when it is sure that there is no such list.
export async function draftRelays(ndk: NDK, pubkey: string): Promise<string[]> {
  const found = await fetchLatestEvent(ndk, { kinds: [PRIVATE_RELAYS_KIND as number], authors: [pubkey] });
  if (found.status === 'uncertain') throw new Error('Too few of your relays answered to say whether you keep private relays.');
  const items = found.status === 'found' ? await readPrivateItems(ndk, found.event.content).catch(() => { throw new Error('Your list of private relays could not be read, so nothing was sent.'); }) : [];
  const listed = items.filter(([name, url]) => name === 'relay' && url);
  const own = listed.flatMap(([, url]) => safeRelay(url) ?? []);
  if (listed.length && !own.length) throw new Error('Nostru cannot reach the private relays on your list, so nothing was sent.');
  const relays = own.length ? own : (await getSavedRelays(pubkey)).filter(r => r.write).map(r => r.url);
  return [...new Set(relays)].slice(0, MOST_RELAYS);
}

export function lineTo(ndk: NDK, relays: string[], slow: boolean): Line {
  const signer = ndk.signer!;
  const publish = async (draft: Parameters<Line['send']>[0]) => {
    const event = new NDKEvent(ndk, { ...draft, pubkey: '' });
    await event.sign();
    await sendTo(ndk, event, relays);
    return event.id;
  };
  return {
    slow, relays, send: publish,
    encrypt: async text => signer.encrypt(await signer.user(), text, 'nip44'),
    decrypt: async text => signer.decrypt(await signer.user(), text, 'nip44'),
  };
}

// Where the copies are to be deleted: everywhere they went, also when the list of private relays cannot be read now
export async function relaysWithCopies(ndk: NDK, pubkey: string, sent: string[] = []): Promise<string[]> {
  const now = await draftRelays(ndk, pubkey).catch((e: unknown) => { if (!sent.length) throw e; return []; });
  return [...new Set([...sent, ...now])];
}

// Relays that keep to it forget the copies. What is on the user's computers stays.
export async function forgetCopies(ndk: NDK, addresses: string[], relays: string[]): Promise<void> {
  if (!addresses.length) return;
  await lineTo(ndk, relays, false).send({
    kind: 5, content: '', tags: [...addresses.map(address => ['a', address]), ['k', addresses[0].split(':')[0]]], created_at: Math.floor(Date.now() / 1000),
  });
}
