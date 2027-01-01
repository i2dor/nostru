// Someone who just started has no network yet, and would find every page empty. Then the comments of everyone are
// shown, until someone else from the network says something about the page. The user's own comment does not count.
export function everyoneFirst(near: { pubkey: string }[], others: unknown[], me: string): boolean {
  return others.length > 0 && near.every(event => event.pubkey === me);
}
