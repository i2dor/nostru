import type NDK from '@nostr-dev-kit/ndk';

// The part of a list that only its owner can read (NIP-51): tags in the content of the event, encrypted by the owner
// for the owner. Older apps used NIP-04 for it.

export class PrivateItemsError extends Error {
  constructor() {
    super('The private part of this list could not be read, so nothing was changed.');
    this.name = 'PrivateItemsError';
  }
}

export async function readPrivateItems(ndk: NDK, content: string): Promise<string[][]> {
  if (!content.trim()) return [];
  try {
    const me = await ndk.signer!.user();
    const text = await ndk.signer!.decrypt(me, content, content.includes('?iv=') ? 'nip04' : 'nip44');
    const items: unknown = JSON.parse(text);
    if (!Array.isArray(items) || !items.every(tag => Array.isArray(tag) && tag.every(part => typeof part === 'string'))) throw new Error('not a list of tags');
    return items as string[][];
  } catch {
    throw new PrivateItemsError();
  }
}

const MOST_BYTES = 65_535; // NIP-44 takes no longer text

export async function sealPrivateItems(ndk: NDK, items: string[][]): Promise<string> {
  if (items.length === 0) return '';
  const text = JSON.stringify(items);
  if (new TextEncoder().encode(text).length > MOST_BYTES) throw new Error('Your private list is full. Nothing was changed.');
  return ndk.signer!.encrypt(await ndk.signer!.user(), text, 'nip44');
}
