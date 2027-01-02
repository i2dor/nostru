import { getNameApp } from '../store/settings';

// The app that a post was written in (NIP-89). It names itself in a tag, so it is only what the author's app says.
const TAG = ['client', 'Nostru'];
const LONGEST = 30;

// What people write in the open. Not votes, chats in a live, lists or messages.
const KINDS = new Set([1, 20, 21, 22, 1068, 1111, 1222, 1244, 9802, 30023]);

export function clientOf(event: { tags: string[][] }): string | null {
  const name = event.tags.find(t => t[0] === 'client')?.[1];
  if (typeof name !== 'string') return null;
  const clean = name.replace(/[\p{C}\s]+/gu, ' ').trim();
  return clean === '' || clean.length > LONGEST || /[/:]/.test(clean) ? null : clean; // some put an address there
}

export async function withClient(kind: number, tags: string[][]): Promise<string[][]> {
  if (!KINDS.has(kind) || tags.some(t => t[0] === 'client') || !await getNameApp().catch(() => false)) return tags;
  return [...tags, [...TAG]];
}
