import type NDK from '@nostr-dev-kit/ndk';
import type { NDKEvent, NDKFilter, NDKSubscription } from '@nostr-dev-kit/ndk';
import { COMMENT_KINDS, isComment } from '../events/nip22';
import { answeredIds, isId } from '../events/tree';
import { isDeletedBy } from '../events/deletion';

// What came back to a post: likes, reposts, zaps, its deletion, and answers
const KINDS: number[] = [5, 6, 7, 16, 9735];
const ANSWERS: number[] = [1, ...COMMENT_KINDS];
const TOGETHER_MS = 120;    // posts that come near at the same time are asked for in one go
const AT_ONCE = 20;         // a relay sends a limited number of events for one question
const WAIT_MS = 8000;
const LIVE_AFTER_MS = 1500;
const FRESH_MS = 60_000;
const MOST_LIVE = 300;
const MOST_KEPT = 2000;
const SHOW_AFTER_MS = 50;   // drawn together: a popular post gets thousands of likes

export const NONE: NDKEvent[] = [];

interface Post {
  found: Map<string, NDKEvent>; list: NDKEvent[];
  answers: Map<string, NDKEvent>; talk: NDKEvent[]; stale: boolean; // stale: something changed since the talk was put together
  asked: number; tells: Set<() => void>;
  address: string | null; // of an article, which keeps it when it is changed, while the id is new each time
}

// A post that only quotes another one does not answer it. A comment names the post on top of the talk in a capital E.
const answeredBy = (event: NDKEvent): string[] => [...answeredIds(event), ...(isComment(event.kind) ? event.tags.filter(t => t[0] === 'E' && isId(t[1])).map(t => t[1]) : [])];

// One question with three parts. A relay sends a limited number of events for each part, so likes do not push out answers.
const about = (ids: string[], addresses: string[], since?: number): NDKFilter[] => [
  { kinds: KINDS as NDKFilter['kinds'], '#e': ids, ...(since ? { since } : {}) },
  { kinds: ANSWERS as NDKFilter['kinds'], '#e': ids, ...(since ? { since } : {}) },
  { kinds: COMMENT_KINDS as NDKFilter['kinds'], '#E': ids, ...(since ? { since } : {}) } as NDKFilter,
  ...(addresses.length === 0 ? [] : [
    { kinds: [...KINDS, ...ANSWERS] as NDKFilter['kinds'], '#a': addresses, ...(since ? { since } : {}) },
    { kinds: COMMENT_KINDS as NDKFilter['kinds'], '#A': addresses, ...(since ? { since } : {}) } as NDKFilter,
  ]),
];

// What the user did. Asked for by name, because a popular post has more likes than a relay sends for one question.
const byUser = (ids: string[], addresses: string[], me: string): NDKFilter[] => [
  { kinds: [6, 7, 16, ...ANSWERS] as NDKFilter['kinds'], authors: [me], '#e': ids },
  { kinds: [9735] as NDKFilter['kinds'], '#P': [me], '#e': ids } as NDKFilter,
  ...(addresses.length === 0 ? [] : [{ kinds: [6, 7, 16, ...ANSWERS] as NDKFilter['kinds'], authors: [me], '#a': addresses }]),
];

// One list for all the cards on the screen. Each card by itself would keep a question open at every relay, and relays
// drop the questions above some twenty.
export class Reactions {
  private posts = new Map<string, Post>();
  private byAddress = new Map<string, string>(); // the id of the version that is on the screen
  private waiting = new Set<string>();
  private changed = new Set<Post>();
  private live: { sub: NDKSubscription; ids: Set<string> } | null = null;
  private askTimer?: ReturnType<typeof setTimeout>;
  private liveTimer?: ReturnType<typeof setTimeout>;
  private showTimer?: ReturnType<typeof setTimeout>;

  constructor(private ndk: NDK, readonly me = '') {}

  of(id: string): NDKEvent[] {
    return this.posts.get(id)?.list ?? NONE;
  }

  // Everyone who answered, also the answers to answers. Whoever reads it leaves out the people it does not show.
  answersTo(id: string): NDKEvent[] {
    const post = this.posts.get(id);
    if (!post) return NONE;
    if (post.stale) {
      post.stale = false;
      const all = new Map<string, NDKEvent>();
      const add = (from: Post) => {
        for (const answer of from.answers.values()) {
          if (answer.id === id || all.has(answer.id)) continue;
          const own = this.posts.get(answer.id);
          if (own && isDeletedBy(answer, own.list)) continue;
          all.set(answer.id, answer);
          if (own) add(own);
        }
      };
      add(post);
      if (all.size !== post.talk.length || post.talk.some(answer => !all.has(answer.id))) post.talk = all.size > 0 ? [...all.values()] : NONE; // or every card would be drawn again
    }
    return post.talk;
  }

  watch(id: string, tell: () => void, address: string | null = null): () => void {
    const post: Post = this.posts.get(id) ?? { found: new Map(), list: NONE, answers: new Map(), talk: NONE, stale: false, asked: 0, tells: new Set(), address };
    if (address) this.byAddress.set(address, id);
    this.posts.delete(id);
    this.posts.set(id, post); // the last one seen goes last
    post.tells.add(tell);
    if (Date.now() - post.asked > FRESH_MS) {
      post.asked = Date.now();
      this.waiting.add(id);
      this.askTimer ??= setTimeout(() => this.ask(), TOGETHER_MS);
    }
    if (!this.live?.ids.has(id)) this.liveTimer ??= setTimeout(() => this.listen(), LIVE_AFTER_MS);
    return () => {
      post.tells.delete(tell);
      if (post.tells.size === 0) this.tidy();
    };
  }

  private subscribe(filter: NDKFilter[]): NDKSubscription {
    const sub = this.ndk.subscribe(filter, { closeOnEose: false, groupable: false });
    sub.on('event', (event: NDKEvent) => this.take(event));
    return sub;
  }

  private addressesOf(ids: string[]): string[] {
    return ids.map(id => this.posts.get(id)?.address).filter((address): address is string => !!address);
  }

  private ask(): void {
    this.askTimer = undefined;
    const ids = [...this.waiting];
    this.waiting.clear();
    for (let i = 0; i < ids.length; i += AT_ONCE) {
      const some = ids.slice(i, i + AT_ONCE);
      const sub = this.subscribe([...about(some, this.addressesOf(some)), ...(this.me ? byUser(some, this.addressesOf(some), this.me) : [])]);
      setTimeout(() => sub.stop(), WAIT_MS);
    }
  }

  // What comes in from now on, in a single question for all the posts that are looked at
  private listen(): void {
    this.liveTimer = undefined;
    const ids = [...this.posts].filter(([, post]) => post.tells.size > 0).map(([id]) => id).slice(-MOST_LIVE);
    const before = this.live;
    this.live = ids.length === 0 ? null : {
      ids: new Set(ids),
      sub: this.subscribe(about(ids, this.addressesOf(ids), Math.floor((Date.now() - FRESH_MS) / 1000) - 30)),
    };
    before?.sub.stop();
  }

  private take(event: NDKEvent): void {
    const answers = ANSWERS.includes(event.kind ?? -1);
    const named = event.tags.filter(t => (t[0] === 'a' || t[0] === 'A') && t[3] !== 'mention').map(t => this.byAddress.get(t[1])).filter((id): id is string => !!id);
    for (const id of new Set([...(answers ? answeredBy(event) : event.tags.filter(t => t[0] === 'e').map(t => t[1])), ...named])) {
      const post = this.posts.get(id);
      const into = answers ? post?.answers : post?.found;
      if (!post || !into || into.has(event.id)) continue;
      into.set(event.id, event);
      this.changed.add(post);
    }
    if (this.changed.size > 0) this.showTimer ??= setTimeout(() => this.show(), SHOW_AFTER_MS);
  }

  private show(): void {
    this.showTimer = undefined;
    const posts = [...this.changed];
    this.changed.clear();
    for (const post of this.posts.values()) post.stale = true;
    for (const post of posts) if (post.list.length !== post.found.size) post.list = [...post.found.values()];
    // An answer to an answer counts for the posts above it too, until its author deletes it
    const further = posts.some(post => post.answers.size > 0 || post.list.some(event => event.kind === 5));
    for (const post of further ? this.posts.values() : posts) {
      for (const tell of [...post.tells]) tell();
    }
  }

  private tidy(): void {
    for (const [id, post] of this.posts) {
      if (this.posts.size <= MOST_KEPT) break;
      if (post.tells.size > 0) continue;
      this.posts.delete(id);
      if (post.address && this.byAddress.get(post.address) === id) this.byAddress.delete(post.address);
    }
    if (this.live && ![...this.posts.values()].some(post => post.tells.size > 0)) {
      this.live.sub.stop();
      this.live = null;
    }
  }
}

const all = new WeakMap<NDK, Reactions>();

export function reactionsTo(ndk: NDK, me: string): Reactions {
  const known = all.get(ndk);
  if (known?.me === me) return known;
  const now = new Reactions(ndk, me); // another account looks for its own likes
  all.set(ndk, now);
  return now;
}
