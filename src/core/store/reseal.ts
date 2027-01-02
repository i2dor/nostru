import { seal, unseal } from '../keys/seal';
import { LABEL as WALLET_LINK, SEALED, walletLinkKey } from '../wallet/storage';
import { ARTICLES_LABEL, articlesKey } from './articles';
import { BOX_LABEL, boxKey } from './draft';
import { DM_PEOPLE_LABEL, dmPeopleKey } from './dmPeople';
import { DM_ROOMS_LABEL, dmRoomsKey } from './dmRooms';
import { DRAFTS_LABEL, draftsKey } from './drafts';
import { FEEDBACK_LABEL, feedbackKey } from './feedback';
import { GROUP_LINKS_LABEL, groupLinksKey } from './groupLinks';
import { KEPT_NOTES_LABEL, keptNotesKey } from './keptNotes';
import { MESSAGE_MARKS_LABEL, messageMarksKey } from './sharedMessages';
import { SCAN_KEY_LABEL, scanWalletKey } from './scanWallet';

// All that Nostru encrypts with the key it holds for an account, except the payment keys: those open with the nsec only
const sealed = (): { keyOf: (pubkey: string) => string; label: string; start?: string }[] => [
  { keyOf: draftsKey, label: DRAFTS_LABEL },
  { keyOf: articlesKey, label: ARTICLES_LABEL },
  { keyOf: keptNotesKey, label: KEPT_NOTES_LABEL },
  { keyOf: dmPeopleKey, label: DM_PEOPLE_LABEL },
  { keyOf: dmRoomsKey, label: DM_ROOMS_LABEL },
  { keyOf: groupLinksKey, label: GROUP_LINKS_LABEL },
  { keyOf: messageMarksKey, label: MESSAGE_MARKS_LABEL },
  { keyOf: feedbackKey, label: FEEDBACK_LABEL },
  { keyOf: scanWalletKey, label: SCAN_KEY_LABEL },
  { keyOf: walletLinkKey, label: WALLET_LINK, start: SEALED },
  { keyOf: boxKey, label: BOX_LABEL, start: SEALED },
];

async function saved(pubkey: string): Promise<Record<string, unknown>> {
  return chrome.storage.local.get(sealed().map(({ keyOf }) => keyOf(pubkey)));
}

export async function hasSealed(pubkey: string): Promise<boolean> {
  const found = await saved(pubkey);
  return sealed().some(({ keyOf, start = '' }) => String(found[keyOf(pubkey)] ?? '').startsWith(start) && found[keyOf(pubkey)] !== undefined);
}

// The account gets another key: it moves to a signer app or back, or the app is connected anew. Written in one go, so
// that nothing stays half way. What the old key does not open is left as it is.
export async function moveSealed(pubkey: string, oldSecretHex: string, newSecretHex: string): Promise<void> {
  if (oldSecretHex === newSecretHex) return;
  const before = await saved(pubkey);
  const after: Record<string, string> = {};
  for (const { keyOf, label, start = '' } of sealed()) {
    const text = before[keyOf(pubkey)];
    if (typeof text !== 'string' || !text.startsWith(start)) continue;
    const plain = await unseal(text.slice(start.length), oldSecretHex, label);
    if (plain !== null) after[keyOf(pubkey)] = start + await seal(plain, newSecretHex, label);
  }
  if (Object.keys(after).length > 0) await chrome.storage.local.set(after);
}
