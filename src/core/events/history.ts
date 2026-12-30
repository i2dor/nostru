type Post = { id: string; created_at?: number };
export type Page<E> = { events: E[]; answered: boolean };

interface Place { until?: number; seen: Set<string>; silent: number; over: boolean }

const MAX_SILENT = 2;
const plain = (url: string) => url.replace(/\/+$/, '').toLowerCase();

// Everything that someone posted, page by page. Each relay keeps its own place in the past: one relay holds the posts of
// a week and another those of a year, so a common place would jump over what the second one has not sent yet.
export class History<E extends Post> {
  private found = new Map<string, E>();
  private places = new Map<string, { url: string; place: Place }>();

  // ask: the newest posts of that relay that are not newer than until
  constructor(private ask: (url: string, until?: number) => Promise<Page<E>>) {}

  add(urls: string[]): void {
    for (const url of urls) {
      if (!this.places.has(plain(url))) this.places.set(plain(url), { url, place: { seen: new Set(), silent: 0, over: false } });
    }
  }

  get over(): boolean {
    return [...this.places.values()].every(p => p.place.over);
  }

  // Below this moment a relay may still have posts that are not here, so they would show up between others later
  get since(): number {
    const open = [...this.places.values()].filter(p => !p.place.over && p.place.silent === 0).map(p => p.place.until ?? 0);
    return Math.max(0, ...open);
  }

  list(): E[] {
    const { since } = this;
    return [...this.found.values()]
      .filter(e => (e.created_at ?? 0) >= since)
      .sort((a, b) => (b.created_at ?? 0) - (a.created_at ?? 0));
  }

  // For what is counted and not read in order
  all(): E[] {
    return [...this.found.values()];
  }

  async older(onChange: () => void): Promise<void> {
    await Promise.all([...this.places.values()].filter(p => !p.place.over).map(async ({ url, place }) => {
      const { events, answered } = await this.ask(url, place.until);
      const fresh = events.filter(e => !place.seen.has(e.id));
      for (const event of fresh) {
        place.seen.add(event.id);
        this.found.set(event.id, event);
        place.until = Math.min(place.until ?? Infinity, event.created_at ?? 0);
      }
      place.silent = answered || fresh.length > 0 ? 0 : place.silent + 1;
      // A page can be short because the relay sends few at a time. Only one with nothing new is the last.
      place.over = fresh.length === 0 && (answered || place.silent >= MAX_SILENT);
      onChange();
    }));
  }
}
