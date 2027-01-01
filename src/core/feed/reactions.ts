import type NDK from '@nostr-dev-kit/ndk';
import type { NDKEvent, NDKFilter, NDKSubscription } from '@nostr-dev-kit/ndk';

// What came back to a post: likes, reposts, zaps, and its deletion
const KINDS: number[] = [5, 6, 7, 16, 9735];
const TOGETHER_MS = 120;    // posts that come near at the same time are asked for in one go
const AT_ONCE = 20;         // a relay sends a limited number of events for one question
const WAIT_MS = 8000;
const LIVE_AFTER_MS = 1500;
const FRESH_MS = 60_000;
const MOST_LIVE = 300;
const MOST_KEPT = 2000;
const SHOW_AFTER_MS = 50;   // drawn together: a popular post gets thousands of likes

export const NONE: NDKEvent[] = [];

interface Post { found: Map<string, NDKEvent>; list: NDKEvent[]; asked: number; tells: Set<() => void> }

// One list for all the cards on the screen. Each card by itself would keep a question open at every relay, and relays
// drop the questions above some twenty.
export class Reactions {
  private posts = new Map<string, Post>();
  private waiting = new Set<string>();
  private changed = new Set<Post>();
  private live: { sub: NDKSubscription; ids: Set<string> } | null = null;
  private askTimer?: ReturnType<typeof setTimeout>;
  private liveTimer?: ReturnType<typeof setTimeout>;
  private showTimer?: ReturnType<typeof setTimeout>;

  constructor(private ndk: NDK) {}

  of(id: string): NDKEvent[] {
    return this.posts.get(id)?.list ?? NONE;
  }

  watch(id: string, tell: () => void): () => void {
    const post: Post = this.posts.get(id) ?? { found: new Map(), list: NONE, asked: 0, tells: new Set() };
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

  private subscribe(filter: NDKFilter): NDKSubscription {
    const sub = this.ndk.subscribe(filter, { closeOnEose: false, groupable: false });
    sub.on('event', (event: NDKEvent) => this.take(event));
    return sub;
  }

  private ask(): void {
    this.askTimer = undefined;
    const ids = [...this.waiting];
    this.waiting.clear();
    for (let i = 0; i < ids.length; i += AT_ONCE) {
      const sub = this.subscribe({ kinds: KINDS as NDKFilter['kinds'], '#e': ids.slice(i, i + AT_ONCE) });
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
      sub: this.subscribe({ kinds: KINDS as NDKFilter['kinds'], '#e': ids, since: Math.floor((Date.now() - FRESH_MS) / 1000) - 30 }),
    };
    before?.sub.stop();
  }

  private take(event: NDKEvent): void {
    for (const id of new Set(event.tags.filter(t => t[0] === 'e').map(t => t[1]))) {
      const post = this.posts.get(id);
      if (!post || post.found.has(event.id)) continue;
      post.found.set(event.id, event);
      this.changed.add(post);
    }
    if (this.changed.size > 0) this.showTimer ??= setTimeout(() => this.show(), SHOW_AFTER_MS);
  }

  private show(): void {
    this.showTimer = undefined;
    const posts = [...this.changed];
    this.changed.clear();
    for (const post of posts) {
      post.list = [...post.found.values()];
      for (const tell of [...post.tells]) tell();
    }
  }

  private tidy(): void {
    for (const [id, post] of this.posts) {
      if (this.posts.size <= MOST_KEPT) break;
      if (post.tells.size === 0) this.posts.delete(id);
    }
    if (this.live && ![...this.posts.values()].some(post => post.tells.size > 0)) {
      this.live.sub.stop();
      this.live = null;
    }
  }
}

const all = new WeakMap<NDK, Reactions>();

export function reactionsTo(ndk: NDK): Reactions {
  const known = all.get(ndk) ?? new Reactions(ndk);
  all.set(ndk, known);
  return known;
}
