import type NDK from '@nostr-dev-kit/ndk';
import type { EventTemplate, NostrEvent } from 'nostr-tools';
import { OPENED_KEY, SESSION_KEY } from '../keys/session';
import { openLine, remoteDmSigner, signRemote, type RemoteLine, type RemoteSession } from '../remote/signer';
import { rememberEnvelope } from './erase';
import { expiryIn, isOver } from './expiry';
import { followMessages } from './listening';
import { openNip04 } from './nip04';
import { readRumor, readSeal } from './nip17';
import type { DmSigner } from './signer';
import type { DecryptedMessage } from './types';

// Private messages of an account whose key is in a signer app. The app has to open every message, and may ask its
// owner each time, so nothing is opened before the user says so, and then only a few at once, the newest first.

export const BATCH = 10;
const QUIET_MS = 1500;    // relays send what they hold in one go
const SETTLE_MS = 10_000; // what comes later than this after the start is new
const MAX_SIGN_INS = 3;   // for each relay, or a bad connection would ask the phone again and again
const MAX_ALONE = 30;    // opened without a press on a button, so that a flood of spam does not reach the phone
const MAX_KEPT = 1000;

interface Sealed {
  event: NostrEvent;
  seal?: NostrEvent; // the inner envelope, when only the last step is missing
  tries: number;
  isNew: boolean;
}

export type Opening = { message: DecryptedMessage | null } | { error: Error; seal?: NostrEvent };

// Opens several messages in two rounds, so that a signer app gets all questions of a round together
export async function openBatch(items: { event: NostrEvent; seal?: NostrEvent }[], signer: DmSigner): Promise<Opening[]> {
  const failed = (e: unknown, seal?: NostrEvent): Opening => ({ error: e instanceof Error ? e : new Error(String(e)), seal });
  const first = await Promise.all(items.map(async ({ event, seal }) => {
    if (seal) return { seal };
    try {
      if (event.kind === 4) return { done: { message: await openNip04(event, signer) } };
      const inner = readSeal(await signer.decrypt(event.pubkey, event.content, 'nip44'));
      return inner ? { seal: inner } : { done: { message: null } };
    } catch (e) {
      return { done: failed(e) };
    }
  }));
  return Promise.all(first.map(async (result, i): Promise<Opening> => {
    if (result.done) return result.done;
    const { seal } = result as { seal: NostrEvent };
    try {
      return { message: readRumor(await signer.decrypt(seal.pubkey, seal.content, 'nip44'), seal, signer.pubkey, items[i].event) };
    } catch (e) {
      return failed(e, seal);
    }
  }));
}

export interface InboxState {
  on: boolean;       // the user let Nostru ask the signer app
  opening: boolean;
  messages: DecryptedMessage[];
  sealed: number;    // not opened yet
  error: string;
}

interface Kept {
  pubkey: string;
  on: boolean;
  opened: Record<string, DecryptedMessage | null>; // by the id of the envelope; null: it held no message
  left: string[]; // known, but not opened
}

export class Inbox {
  readonly ready: Promise<void>;
  private state: InboxState = { on: false, opening: false, messages: [], sealed: 0, error: '' };
  private sealed = new Map<string, Sealed>();
  private opened: Kept['opened'] = {};
  private left = new Set<string>();
  private views = new Set<() => void>();
  private ndk: NDK | null = null;
  private stopListening: (() => void) | null = null;
  private startedAt = 0;
  private resumed = false;
  private begun = false; // the first batch was asked for
  private alone = MAX_ALONE;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private signIns = new Map<string, number>();
  private halt: () => void = () => {};
  private over = false;

  constructor(readonly session: RemoteSession, private readonly line = () => openLine(session)) {
    this.ready = this.load();
    chrome.storage.session.onChanged.addListener(this.onSession);
  }

  subscribe = (view: () => void): (() => void) => {
    this.views.add(view);
    if (this.views.size === 1) this.schedule(); // what came while nobody looked
    return () => { this.views.delete(view); };
  };

  getState = (): InboxState => this.state;

  // The connections to use from now on. Listens only once the user has started it.
  connect(ndk: NDK): void {
    if (this.over || ndk === this.ndk) return;
    this.ndk = ndk;
    this.stopListening?.();
    this.stopListening = null;
    void this.ready.then(() => this.listen());
  }

  async start(): Promise<void> {
    await this.ready;
    if (this.state.on) return;
    this.set({ on: true });
    this.listen();
    this.schedule();
    await this.save();
  }

  // One batch, or all that is left. Stops when the signer app opens nothing of a batch.
  async open(all = false): Promise<void> {
    if (this.over || this.state.opening || this.sealed.size === 0) return;
    this.begun = true;
    this.alone = MAX_ALONE;
    const asked = new Set<string>();
    await this.work(() => this.next(asked), all);
  }

  // The phone may take long to answer. Nobody has to wait for it.
  stop(): void { this.halt(); }

  get isClosed(): boolean { return this.over; }

  // A message that was just sent, with the id of the copy that comes back from the relay
  async sent(message: DecryptedMessage, copyId: string): Promise<void> {
    await this.ready;
    if (this.over) return;
    this.opened[copyId] = message;
    this.sealed.delete(copyId);
    this.show();
    await this.save();
  }

  add(event: NostrEvent): void {
    if (this.over || event.id in this.opened || this.sealed.has(event.id) || isOver(expiryIn(event.tags))) return;
    const isNew = !this.left.has(event.id) && (this.resumed || Date.now() - this.startedAt > SETTLE_MS);
    this.sealed.set(event.id, { event, tries: 0, isNew });
    this.set({ sealed: this.sealed.size });
    this.schedule();
  }

  close(): void {
    if (this.over) return;
    this.over = true;
    clearTimeout(this.timer);
    this.halt();
    this.stopListening?.();
    chrome.storage.session.onChanged.removeListener(this.onSession);
    this.sealed.clear();
    this.opened = {};
    this.set({ on: false, opening: false, messages: [], sealed: 0, error: '' });
  }

  private onSession = (changes: Record<string, chrome.storage.StorageChange>) => {
    if (!(SESSION_KEY in changes)) return;
    const now = changes[SESSION_KEY].newValue as { pubkey?: string } | undefined;
    if (now?.pubkey !== this.session.pubkey) this.close(); // locked, or another account
  };

  private async load(): Promise<void> {
    const kept = (await chrome.storage.session.get(OPENED_KEY))[OPENED_KEY] as Kept | undefined;
    if (this.over || kept?.pubkey !== this.session.pubkey) return;
    this.opened = { ...kept.opened, ...this.opened };
    this.left = new Set(kept.left);
    this.resumed = this.begun = kept.on;
    this.set({ on: kept.on });
    this.show();
  }

  private async save(): Promise<void> {
    if (this.over) return;
    // What went away leaves only its envelope's id, so that the phone is not asked about it again
    for (const [id, message] of Object.entries(this.opened)) if (isOver(message?.expires)) this.opened[id] = null;
    const kept: Kept = {
      pubkey: this.session.pubkey,
      on: this.state.on,
      opened: Object.fromEntries(Object.entries(this.opened).slice(-MAX_KEPT)),
      left: [...new Set([...this.left, ...this.sealed.keys()])].filter(id => !(id in this.opened)).slice(-MAX_KEPT * 5),
    };
    // Without room for it, the phone is only asked again next time
    await chrome.storage.session.set({ [OPENED_KEY]: kept }).catch(() => {});
  }

  private listen(): void {
    if (this.over || !this.state.on || !this.ndk || this.stopListening) return;
    this.startedAt ||= Date.now();
    this.stopListening = followMessages(this.ndk, this.session.pubkey, this.signIn, { onWrap: e => this.add(e), onOld: e => this.add(e) });
  }

  // Message relays give an account its messages only after it signed in
  private signIn = async (event: EventTemplate): Promise<NostrEvent> => {
    const relay = event.tags[0][1];
    const count = this.signIns.get(relay) ?? 0;
    if (count >= MAX_SIGN_INS) throw new Error('Asked often enough');
    this.signIns.set(relay, count + 1);
    return signRemote(this.session, event);
  };

  // Newest first; what the app did not open goes to the end
  private next(asked: Set<string>, onlyNew = false, most = BATCH): Sealed[] {
    const batch = [...this.sealed.values()]
      .filter(item => !asked.has(item.event.id) && (!onlyNew || (item.isNew && item.tries === 0)))
      .sort((a, b) => a.tries - b.tries || b.event.created_at - a.event.created_at)
      .slice(0, most);
    for (const { event } of batch) asked.add(event.id);
    return batch;
  }

  // Opens by itself the first batch after the start, and later only what is new
  private schedule(): void {
    if (this.over || !this.state.on || this.views.size === 0 || this.sealed.size === 0) return;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      if (this.state.opening) { this.schedule(); return; }
      if (!this.begun) { void this.open(); return; }
      const batch = this.next(new Set(), true, Math.min(BATCH, this.alone));
      if (batch.length === 0) return;
      this.alone -= batch.length;
      void this.work(() => batch, false);
    }, QUIET_MS);
  }

  private async work(next: () => Sealed[], all: boolean): Promise<void> {
    this.set({ opening: true, error: '' });
    let line: RemoteLine | undefined;
    const halted = new Promise<null>(resolve => { this.halt = () => resolve(null); });
    try {
      line = this.line();
      const signer = remoteDmSigner(line);
      do {
        const batch = next();
        if (batch.length === 0) break;
        const results = await Promise.race([openBatch(batch, signer), halted]);
        if (this.over) return;
        if (!results) break;
        let error = '';
        let opened = 0;
        batch.forEach((item, i) => {
          const result = results[i];
          if ('error' in result) {
            item.tries++;
            item.seal = result.seal;
            error = result.error.message;
            // The app opens others but not this one, twice: nobody can read it
            if (item.tries > 1 && results.some(r => 'message' in r)) {
              this.opened[item.event.id] = null;
              this.sealed.delete(item.event.id);
            }
          } else {
            opened++;
            this.opened[item.event.id] = result.message;
            this.sealed.delete(item.event.id);
          }
        });
        this.show();
        await this.save();
        if (opened === 0) { this.set({ error }); break; }
      } while (all);
    } catch (e) {
      this.set({ error: e instanceof Error ? e.message : 'Your signer app could not be asked.' });
    } finally {
      line?.close();
      if (!this.over) this.set({ opening: false });
    }
  }

  private show(): void {
    for (const [envelope, message] of Object.entries(this.opened)) if (message && message.id !== envelope) rememberEnvelope(message.id, envelope);
    const messages = new Map(Object.values(this.opened).filter(message => message !== null).map(message => [message.id, message]));
    this.set({ messages: [...messages.values()], sealed: this.sealed.size });
  }

  private set(change: Partial<InboxState>): void {
    this.state = { ...this.state, ...change };
    for (const view of this.views) view();
  }
}

let current: Inbox | null = null;

// One for the whole panel, so that going from one screen to another opens nothing twice
export function inboxOf(session: RemoteSession): Inbox {
  const same = current && !current.isClosed && current.session.pubkey === session.pubkey
    && current.session.info.signer === session.info.signer && current.session.clientKey.every((byte, i) => byte === session.clientKey[i]);
  if (!current || !same) {
    current?.close();
    current = new Inbox(session);
  }
  return current;
}
