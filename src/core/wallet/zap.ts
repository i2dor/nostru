import type NDK from '@nostr-dev-kit/ndk';
import { NDKEvent } from '@nostr-dev-kit/ndk';
import type { NostrEvent } from 'nostr-tools';
import { addressOf } from '../events/deletion';
import { hideSender, PRIVATE_ZAP_KIND } from './privateZap';

export interface ZapRequestParams {
  recipientPubkey: string;
  lnurl: string;
  amountMsats: number;
  relayUrls: string[];
  comment?: string;
  note?: NDKEvent;
  hidden?: boolean; // only whoever gets it learns from whom it is
}

export async function buildZapRequest(ndk: NDK, params: ZapRequestParams): Promise<string> {
  const { recipientPubkey, lnurl, amountMsats, relayUrls, comment = '', note, hidden = false } = params;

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

  const event = new NDKEvent(ndk, { kind: hidden ? PRIVATE_ZAP_KIND : 9734, content: comment, tags });
  // By itself NDK turns #words and mentions of the comment into tags. Everyone sees the tags, also of a private zap,
  // and a service may refuse a request with a second person in it.
  await event.sign(undefined, { skipContentTagging: true });
  const signed = event.rawEvent();
  return JSON.stringify(hidden ? hideSender(signed as NostrEvent, recipientPubkey) : signed);
}
