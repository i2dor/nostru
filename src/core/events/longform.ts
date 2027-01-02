import type { NostrEvent } from 'nostr-tools';
import type { ArticleDraft, ArticleText } from '../store/articles';
import type { Post } from './publish';

// Articles (NIP-23). Nostru writes them, and shows them in ArticleView.
export const ARTICLE_KIND = 30023;
const MAX_TOPICS = 12;
const OWN_TAGS = ['d', 'title', 'summary', 'image', 'published_at', 't'];

type Event = Pick<NostrEvent, 'tags' | 'content' | 'created_at'>;
const tagOf = (event: Pick<Event, 'tags'>, name: string) => event.tags.find(t => t[0] === name)?.[1] ?? '';

// With a comma a topic can have several words
export function topicsIn(typed: string): string[] {
  const pieces = typed.split(typed.includes(',') ? /,/ : /\s+/);
  return [...new Set(pieces.map(p => p.replace(/#/g, '').replace(/\s+/g, ' ').trim().toLowerCase()).filter(Boolean))].slice(0, MAX_TOPICS);
}

// The name that the article keeps across all its versions. People see it in some links.
export function nameFor(title: string, id: string): string {
  const words = title.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 60).replace(/^-+|-+$/g, '');
  return [words, id.replace(/-/g, '').slice(0, 8)].filter(Boolean).join('-');
}

export function textOf(event: Event): ArticleText {
  const topics = event.tags.filter(t => t[0] === 't' && t[1]).map(t => t[1]);
  return {
    title: tagOf(event, 'title'),
    summary: tagOf(event, 'summary'),
    image: tagOf(event, 'image'),
    topics: topics.length === 1 && /\s/.test(topics[0]) ? `${topics[0]},` : topics.join(', '), // the comma keeps the words of one together
    text: event.content,
  };
}

// An article that is changed keeps its name, its first date and what other apps wrote into it. Relays take only a
// version that is newer than the one they have.
export function articleOf(draft: ArticleText & Pick<ArticleDraft, 'id' | 'of' | 'name'>, now = Math.floor(Date.now() / 1000)): { post: Post; at: number } {
  const { of, id } = draft;
  const title = draft.title.trim();
  const at = Math.max(now, (of?.created_at ?? 0) + 1);
  const summary = draft.summary.replace(/\s+/g, ' ').trim();
  const image = draft.image.trim();
  const tags = [
    ['d', of ? tagOf(of, 'd') : draft.name || nameFor(title, id)],
    ['title', title],
    ...(summary ? [['summary', summary]] : []),
    ...(image ? [['image', image]] : []),
    ['published_at', of ? tagOf(of, 'published_at') || String(of.created_at) : String(at)],
    ...topicsIn(draft.topics).map(topic => ['t', topic]),
    ...(of?.tags.filter(t => !OWN_TAGS.includes(t[0])) ?? []),
  ];
  return { post: { kind: ARTICLE_KIND, content: draft.text, tags }, at };
}
