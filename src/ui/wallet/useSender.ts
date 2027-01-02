import { useEffect, useMemo, useState } from 'react';
import { verifyEvent } from 'nostr-tools';
import type NDK from '@nostr-dev-kit/ndk';
import { useNDK } from '../../core/ndk';
import type { Receipt } from '../../core/events/receipt';
import { sealedIn, senderIn, type Sender } from '../../core/wallet/privateZap';
import { useAccount } from '../context/AccountContext';
import { useBlocks } from '../feed/hooks';

const opened = new Map<string, Sender | null>(); // by account and zap, so that a signer app is asked once. null: it cannot be read

async function open(ndk: NDK, request: NonNullable<Receipt['request']>, sealed: string): Promise<Sender | null> {
  return senderIn(await ndk.signer!.decrypt(ndk.getUser({ pubkey: request.pubkey }), sealed, 'nip04'), request, verifyEvent);
}

export interface ZapSender {
  by: string | null; // null: nobody knows, or not yet
  words: string;
  note: string;
  ask: (() => void) | null; // the key is on the phone, so Nostru looks inside only when the user wants to know
  blocked: boolean;
}

// From whom a zap is. A private one holds the name only for whoever got it.
export function useSender(zap: Receipt | undefined, to: string): ZapSender {
  const { ndk } = useNDK();
  const { session } = useAccount();
  const blocks = useBlocks();
  const unlocked = session.status === 'unlocked' && session.account.pubkey === to;
  const onPhone = unlocked && !!session.account.remote;
  const request = zap?.request;
  const sealed = useMemo(() => (request ? sealedIn(request) : null), [request]);
  const key = request ? `${to}:${request.id}` : '';
  const [, redraw] = useState(0);
  const [asked, setAsked] = useState(false);

  const wanted = !!ndk?.signer && unlocked && sealed !== null && !opened.has(key) && (!onPhone || asked);
  useEffect(() => {
    if (!wanted || !ndk || !request || !sealed) return;
    let gone = false;
    open(ndk, request, sealed)
      .then(sender => { opened.set(key, sender); })
      .catch(() => { if (onPhone) { if (!gone) setAsked(false); } else opened.set(key, null); }) // the phone may say yes later
      .finally(() => { if (!gone) redraw(n => n + 1); });
    return () => { gone = true; };
  }, [wanted, ndk, request, sealed, key, onPhone]);

  if (!zap || !request) return { by: zap?.by ?? null, words: zap?.words ?? '', note: '', ask: null, blocked: false };
  const sender = unlocked ? opened.get(key) : undefined;
  if (sender) return { ...sender, note: 'Private: only you see who sent it.', ask: null, blocked: blocks.has(sender.by) };
  const note = !sealed ? 'They did not say who they are.'
    : !unlocked ? 'A private zap: only whoever got it sees who sent it.'
    : sender === null ? 'A private zap. Nostru could not read who sent it.'
    : asked ? 'Waiting for your signer app...'
    : onPhone ? 'A private zap.' : '';
  return { by: null, words: zap.words, note, ask: onPhone && sealed && sender === undefined && !asked ? () => setAsked(true) : null, blocked: false };
}
