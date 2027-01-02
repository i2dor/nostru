import { getNwcUri, setNwcUri, clearNwcUri } from './storage';
import { NwcClient, parseNwcUri } from './nwc';

export interface SessionCallbacks {
  onUri: (uri: string | null) => void;
  onBalance: (bal: number | null) => void;
  onConnected: (connected: boolean) => void;
}

export class WalletSession {
  private gen = 0;
  private client: NwcClient | null = null;
  private refreshTimer: ReturnType<typeof setInterval> | null = null;
  private readonly callbacks: SessionCallbacks;

  constructor(callbacks: SessionCallbacks) {
    this.callbacks = callbacks;
  }

  get currentClient(): NwcClient | null { return this.client; }

  close(): void {
    this.gen++;
    this.client?.disconnect();
    this.client = null;
    if (this.refreshTimer !== null) {
      clearInterval(this.refreshTimer);
      this.refreshTimer = null;
    }
    this.callbacks.onUri(null);
    this.callbacks.onBalance(null);
    this.callbacks.onConnected(false);
  }

  async loadAndConnect(pubkey: string): Promise<void> {
    const myGen = this.gen;
    const uri = await getNwcUri(pubkey);
    if (this.gen !== myGen || !uri) return;
    this.callbacks.onUri(uri);
    await this.connectClient(uri, myGen);
  }

  async connect(pubkey: string, uri: string): Promise<void> {
    parseNwcUri(uri); // what is wrong is not saved, and the wallet of before stays
    this.close(); // increments gen
    const myGen = this.gen;

    await setNwcUri(pubkey, uri);
    if (this.gen !== myGen) return;

    this.callbacks.onUri(uri);
    await this.connectClient(uri, myGen);
  }

  async disconnect(pubkey: string): Promise<void> {
    const myGen = this.gen;
    await clearNwcUri(pubkey);
    if (this.gen !== myGen) return; // account switched while awaiting storage
    this.close();
  }

  private async connectClient(uri: string, myGen: number): Promise<void> {
    const client = new NwcClient(parseNwcUri(uri));
    await client.connect();
    if (this.gen !== myGen) { client.disconnect(); return; }

    this.client = client;
    this.callbacks.onConnected(true);

    try {
      const bal = await client.getBalance();
      if (this.gen !== myGen) { client.disconnect(); return; }
      this.callbacks.onBalance(bal);
    } catch {
      if (this.gen !== myGen) return;
      this.callbacks.onBalance(null);
    }

    this.startRefresh(myGen, client);
  }

  private startRefresh(myGen: number, client: NwcClient): void {
    if (this.refreshTimer !== null) clearInterval(this.refreshTimer);
    this.refreshTimer = setInterval(async () => {
      if (this.gen !== myGen) {
        clearInterval(this.refreshTimer!);
        this.refreshTimer = null;
        return;
      }
      const balGen = this.gen;
      try {
        const bal = await client.getBalance();
        if (this.gen !== balGen) return;
        this.callbacks.onBalance(bal);
      } catch {
        // silent; balance will refresh next tick
      }
    }, 60_000);
  }
}
