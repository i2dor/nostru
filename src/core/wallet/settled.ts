import type NDK from '@nostr-dev-kit/ndk';
import type { NDKFilter } from '@nostr-dev-kit/ndk';
import { holdRelays } from '../ndk/instance';
import { isSettled } from './lnurl';

const ASK_MS = 3000;
const CLOCK = 600; // seconds that two clocks may differ

export interface Bill {
  code: string;
  verify: string | null;
  receipt: { to: string; key: string; relays: string[] } | null; // who gets the zap, and with which key their service signs
}

export const canBeWatched = (bill: Bill): boolean => bill.verify !== null || bill.receipt !== null;

// Looks whether an invoice was paid outside Nostru: the service is asked, and it also sends a receipt to the relays of
// the zap. Not every service does both.
export function watchPaid(ndk: NDK | null, { code, verify, receipt }: Bill, onPaid: () => void): () => void {
  let over = false;
  const ends: (() => void)[] = [];
  const stop = () => {
    over = true;
    for (const end of ends.splice(0)) end();
  };
  const paid = () => {
    if (over) return;
    stop();
    onPaid();
  };

  if (verify) {
    let timer: ReturnType<typeof setTimeout>;
    const ask = async () => {
      if (await isSettled(verify, code)) paid();
      else if (!over) timer = setTimeout(() => void ask(), ASK_MS);
    };
    timer = setTimeout(() => void ask(), ASK_MS);
    ends.push(() => clearTimeout(timer));
  }
  if (ndk && receipt && receipt.relays.length > 0) {
    ends.push(holdRelays(ndk, receipt.relays)); // paying can take longer than NDK keeps a relay of somebody else
    const sub = ndk.subscribe(
      { kinds: [9735], '#p': [receipt.to], since: Math.floor(Date.now() / 1000) - CLOCK } as NDKFilter,
      { closeOnEose: false, groupable: false, relayUrls: receipt.relays },
    );
    sub.on('event', (event: { pubkey: string; tags: string[][] }) => {
      if (event.pubkey === receipt.key && event.tags.find(t => t[0] === 'bolt11')?.[1]?.toLowerCase() === code.toLowerCase()) paid();
    });
    ends.unshift(() => sub.stop());
  }
  return stop;
}
