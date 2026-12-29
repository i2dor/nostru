import type NDK from '@nostr-dev-kit/ndk';
import { NDKEvent } from '@nostr-dev-kit/ndk';
import { addressOf } from '../events/deletion';

export interface ZapRequestParams {
  recipientPubkey: string;
  lnurl: string;
  amountMsats: number;
  relayUrls: string[];
  comment?: string;
  note?: NDKEvent;
}

export async function buildZapRequest(ndk: NDK, params: ZapRequestParams): Promise<string> {
  const { recipientPubkey, lnurl, amountMsats, relayUrls, comment = '', note } = params;

  const tags: string[][] = [
    ['relays', ...relayUrls],
    ['amount', String(amountMsats)],
    ['lnurl', lnurl],
    ['p', recipientPubkey],
  ];
  if (note?.id) { // a zap for a person has no note
    const address = addressOf(note);
    tags.push(['e', note.id], ...(address ? [['a', address]] : []), ['k', String(note.kind ?? 1)]);
  }

  const event = new NDKEvent(ndk, { kind: 9734, content: comment, tags });
  await event.sign();
  return JSON.stringify(event.rawEvent());
}
