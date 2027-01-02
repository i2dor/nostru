import type { NostrEvent } from 'nostr-tools';
import { alone } from './alone';
import type { DraftPicture } from './drafts';
import { noteGone } from './sharedDrafts';
import { readSealed, writeSealed } from './sealedStore';

// Articles that are being written, encrypted like the other drafts (see drafts.ts)
export const articlesKey = (pubkey: string) => `nostru:articles:${pubkey}`;
export const ARTICLES_LABEL = 'nostru:articles-v1';

export interface ArticleText {
  title: string;
  summary: string;
  image: string;   // the address of the cover
  topics: string;  // as they were typed
  text: string;
}

export interface ArticleDraft extends ArticleText {
  id: string;
  at: number;      // when it was saved, in seconds
  of?: NostrEvent; // the published article that it changes
  name?: string;   // the one that another app gave it, before it was ever published
  pictures?: DraftPicture[]; // by the names that the text has for them, see text/pictures.ts
}

export const NO_ARTICLE: ArticleText = { title: '', summary: '', image: '', topics: '', text: '' };
export const isEmptyArticle = (a: ArticleText) => !(a.title + a.summary + a.image + a.topics + a.text).trim();

export async function getArticles(pubkey: string, secretHex: string): Promise<ArticleDraft[]> {
  const plain = await readSealed(articlesKey(pubkey), secretHex, ARTICLES_LABEL);
  return plain ? JSON.parse(plain) as ArticleDraft[] : [];
}

const change = (pubkey: string, secretHex: string, how: (before: ArticleDraft[]) => ArticleDraft[]) => alone('nostru:articles', async () => {
  const after = how(await getArticles(pubkey, secretHex));
  await writeSealed(pubkey, articlesKey(pubkey), secretHex, ARTICLES_LABEL, after.length ? JSON.stringify(after) : null);
});

// The newest first
export const putArticle = (pubkey: string, secretHex: string, draft: ArticleDraft) =>
  change(pubkey, secretHex, before => [draft, ...before.filter(d => d.id !== draft.id)]);

export async function dropArticle(pubkey: string, secretHex: string, id: string, deletedThere = false): Promise<void> {
  await change(pubkey, secretHex, before => before.filter(d => d.id !== id));
  if (!deletedThere) await noteGone(pubkey, [id]);
}
