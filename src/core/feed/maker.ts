// The account of the person who makes Nostru. Only this key wears the maker's badge: a copied name or picture does not.
export const MAKER = 'f06f5ead66e65a7d53370965a6ad3708a45e8a94733833b440d2ea4d46206678';

export function isMaker(pubkey: string | null | undefined): boolean {
  return pubkey === MAKER;
}

// The account of Nostru itself, nostru@nostru.net. Only this key is shown as the official one.
export const OFFICIAL = 'ef6038aef4a5cca6e7816497fbf639a1079645c8fa781c4b1fbe968cb99e93e7';

export function isOfficial(pubkey: string | null | undefined): boolean {
  return pubkey === OFFICIAL;
}

// Has a mark of its own beside the name, so it needs no check mark
export const hasOwnMark = (pubkey: string | null | undefined) => isMaker(pubkey) || isOfficial(pubkey);
