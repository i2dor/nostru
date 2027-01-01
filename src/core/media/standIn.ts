import type { Post } from '../events/publish';

// A post is put together before its video is on a server. Until then these stand where the addresses will be.
const START = 'https://upload.invalid/';
export const standIn = (hash: string) => `${START}${hash}`;
const STAND_INS = new RegExp(`${START.replace(/[.]/g, '\\.')}([0-9a-f]{64})`, 'g');

// urls: by hash. The first one goes into the text, the others are named as copies.
export function fillIn({ kind, content, tags }: Post, urls: Record<string, string[]>): Post {
  const fill = (text: string) => text.replace(STAND_INS, (whole, hash: string) => urls[hash]?.[0] ?? whole);
  return {
    kind,
    content: fill(content),
    tags: tags.map(tag => {
      if (tag[0] !== 'imeta') return tag.map(fill);
      const copies: string[] = [];
      const parts = tag.flatMap(part => {
        const [name, address] = part.split(' ', 2);
        const hash = address?.startsWith(START) ? address.slice(START.length) : null;
        if (!hash) return [part];
        const found = urls[hash] ?? [];
        if (name === 'image') return found.slice(0, 2).map(url => `image ${url}`);
        copies.push(...found.slice(1));
        return [fill(part)];
      });
      return [...parts, ...copies.map(copy => `fallback ${copy}`)];
    }),
  };
}
