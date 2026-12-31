// The account of the person who makes Nostru. Only this key wears the maker's badge: a copied name or picture does not.
export const MAKER = 'f06f5ead66e65a7d53370965a6ad3708a45e8a94733833b440d2ea4d46206678';

export function isMaker(pubkey: string | null | undefined): boolean {
  return pubkey === MAKER;
}
