import type { Decision } from '../store/permissions';
import type { NIP07Method, RequestPreview } from './types';
import { canRemember, type SignerAction } from './policy';

export interface SignerRequest {
  id: string;
  origin: string;
  pubkey: string;
  method: NIP07Method;
  action: SignerAction;
  preview: RequestPreview;
  tab?: number; // of Chrome, where the page is open
}

export interface ApprovalDeps {
  decide(r: SignerRequest): Promise<Decision | null>;
  remember(r: SignerRequest, decision: Decision): Promise<void>;
  open(r: SignerRequest): Promise<void>;
  close(id: string): void;
}

interface Waiting {
  request: SignerRequest;
  settle(error: Error | null): void;
  done: Promise<void>;
  over: boolean;
}

const MAX_PER_SITE = 20;
const DENY_PAUSE_MS = 10_000;
const NOES = 2;                 // one after the other, and the site is left alone for a while
const SITE_PAUSE_MS = 5 * 60_000;
const EXPIRES_MS = 280_000; // the page gives up after 300 s

// One window at a time. An answer that is remembered also settles the requests behind it.
export class ApprovalQueue {
  private queue: Waiting[] = [];
  private active: Waiting | null = null;
  private pumping = false;
  private pausedUntil = new Map<string, number>();
  private noes = new Map<string, number>();
  private quietUntil = new Map<string, number>();

  constructor(private deps: ApprovalDeps, private expiresMs = EXPIRES_MS) {}

  async ask(request: SignerRequest): Promise<void> {
    if (await this.known(request)) return;
    if (Date.now() < (this.quietUntil.get(request.origin) ?? 0)) throw new Error('User denied');
    const sameSite = this.queue.filter(w => w.request.origin === request.origin).length;
    if (sameSite >= MAX_PER_SITE) throw new Error('Too many requests from this site');

    let timer: ReturnType<typeof setTimeout> | undefined;
    const answer = new Promise<void>((resolve, reject) => {
      let finish: () => void = () => {};
      const waiting: Waiting = {
        request,
        over: false,
        done: new Promise<void>(r => { finish = r; }),
        settle: error => {
          if (waiting.over) return;
          waiting.over = true;
          clearTimeout(timer);
          finish();
          if (error) reject(error);
          else resolve();
        },
      };
      timer = setTimeout(() => waiting.settle(new Error('Permission request timed out')), this.expiresMs);
      this.queue.push(waiting);
    });
    void this.pump();
    return answer;
  }

  async answer(id: string, approved: boolean, remember: boolean): Promise<void> {
    const waiting = this.active;
    if (!waiting || waiting.over || waiting.request.id !== id) return;
    const { request } = waiting;
    if (remember && canRemember(request.action)) await this.deps.remember(request, approved ? 'allow' : 'deny');
    if (approved) { this.noes.delete(request.origin); waiting.settle(null); }
    else this.deny(waiting);
  }

  // Closing the window is a no
  windowClosed(id: string): void {
    const waiting = this.active;
    if (waiting && waiting.request.id === id) this.deny(waiting);
  }

  // Nobody is there any more to get the answer
  tabClosed(tab: number): void {
    for (const waiting of [...this.queue, ...(this.active ? [this.active] : [])]) {
      if (waiting.request.tab === tab) waiting.settle(new Error('The page was closed'));
    }
  }

  private deny(waiting: Waiting): void {
    if (waiting.over) return;
    const { origin } = waiting.request;
    this.pausedUntil.set(this.keyOf(waiting.request), Date.now() + DENY_PAUSE_MS);
    const noes = (this.noes.get(origin) ?? 0) + 1;
    this.noes.set(origin, noes);
    if (noes >= NOES) {
      this.noes.delete(origin);
      this.quietUntil.set(origin, Date.now() + SITE_PAUSE_MS);
      for (const other of this.queue) if (other.request.origin === origin) other.settle(new Error('User denied'));
    }
    waiting.settle(new Error('User denied'));
  }

  private keyOf(r: SignerRequest): string {
    return JSON.stringify([r.pubkey, r.origin, r.action]);
  }

  // true = allowed, throws = denied, false = has to be asked
  private async known(r: SignerRequest): Promise<boolean> {
    const decision = await this.deps.decide(r);
    // A date that is still to come is asked about all the same: a list or an article from the year 2100 could not be replaced
    const ahead = (r.preview.at ?? 0) > Date.now() / 1000;
    if (decision === 'allow' && canRemember(r.action) && !ahead) return true;
    if (decision === 'deny') throw new Error('Permission denied for this site');
    const key = this.keyOf(r);
    const until = this.pausedUntil.get(key);
    if (until !== undefined) {
      if (Date.now() < until) throw new Error('User denied');
      this.pausedUntil.delete(key);
    }
    return false;
  }

  private async pump(): Promise<void> {
    if (this.pumping) return;
    this.pumping = true;
    try {
      for (let next = this.queue.shift(); next; next = this.queue.shift()) {
        if (next.over) continue;
        try {
          if (await this.known(next.request)) { next.settle(null); continue; }
          this.active = next;
          await this.deps.open(next.request);
          await next.done;
        } catch (e) {
          next.settle(e instanceof Error ? e : new Error('Could not ask for permission'));
        } finally {
          if (this.active === next) {
            this.active = null;
            this.deps.close(next.request.id);
          }
        }
      }
    } finally {
      this.pumping = false;
    }
  }
}
