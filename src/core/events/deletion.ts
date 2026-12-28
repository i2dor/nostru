type Post = { id: string; pubkey: string; kind?: number; created_at?: number; tags: string[][] };
type Request = { kind?: number; pubkey: string; created_at?: number; tags: string[][] };

// Articles and the like keep one address across their versions, so a request can name the address
export function addressOf(post: Post): string | null {
  const kind = post.kind ?? 1;
  if (kind < 30000 || kind >= 40000) return null;
  return `${kind}:${post.pubkey}:${post.tags.find(t => t[0] === 'd')?.[1] ?? ''}`;
}

// Anyone can send a deletion request for any post. Only the author's counts.
export function isDeletedBy(post: Post, requests: Request[]): boolean {
  const address = addressOf(post);
  return requests.some(r =>
    r.kind === 5 && r.pubkey === post.pubkey && r.tags.some(t =>
      (t[0] === 'e' && t[1] === post.id) ||
      (t[0] === 'a' && address !== null && t[1] === address && (r.created_at ?? 0) >= (post.created_at ?? 0))));
}
