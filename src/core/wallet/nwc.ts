import { NDKEvent, type NDKFilter, type default as NDK } from '@nostr-dev-kit/ndk';
import { nip04, getPublicKey } from 'nostr-tools';
import { hexToBytes } from '@noble/hashes/utils.js';
import { createWalletNDK } from '../ndk/instance';
import { isPaidBy } from './invoice';

export interface NwcInfo {
  walletPubkey: string;
  relayUrl: string;
  secretHex: string;
  lud16?: string;
}

// The wallet did not say a clear yes or no, so a payment may have gone out all the same
export class NoAnswerError extends Error {
  constructor(message: string, public readonly words = false) { super(message); } // words: worth showing
}

// After these nothing can have been paid. Any other trouble, such as a wait that ran out, leaves it open.
const SURE_NO = ['INSUFFICIENT_BALANCE', 'QUOTA_EXCEEDED', 'RESTRICTED', 'UNAUTHORIZED', 'NOT_IMPLEMENTED', 'RATE_LIMITED'];

export interface NwcBalance {
  balance: number; // sats
}

export interface NwcPayResult {
  preimage: string;
}

const messageOf = (e: unknown) => (e instanceof Error ? e.message : 'The wallet did not answer.');
const PAY_MS = 60_000; // a payment looks for its way through the network

interface NwcResponse {
  result_type: string;
  error?: { code: string; message: string };
  result?: Record<string, unknown>;
}

const HEX = /^[0-9a-f]{64}$/i;
function isRelay(address: string): boolean {
  try {
    const { protocol, username, password } = new URL(address);
    return (protocol === 'wss:' || protocol === 'ws:') && !username && !password;
  } catch {
    return false;
  }
}

// Not every 64 letters are a key
function fits(walletPubkey: string, secretHex: string): boolean {
  try { return !!nip04.encrypt(secretHex, walletPubkey, '') && !!getPublicKey(hexToBytes(secretHex)); } catch { return false; }
}

export function parseNwcUri(uri: string): NwcInfo {
  if (!uri.startsWith('nostr+walletconnect://')) {
    throw new Error('Invalid NWC URI: must start with nostr+walletconnect://');
  }
  // nostr+walletconnect://<pubkey>?relay=<relay>&secret=<secret>[&lud16=<lud16>]
  const withoutScheme = uri.slice('nostr+walletconnect://'.length);
  const qIdx = withoutScheme.indexOf('?');
  const walletPubkey = qIdx === -1 ? withoutScheme : withoutScheme.slice(0, qIdx);
  const params = new URLSearchParams(qIdx === -1 ? '' : withoutScheme.slice(qIdx + 1));

  const relayUrl = params.get('relay');
  const secretHex = params.get('secret');
  if (!relayUrl) throw new Error('Invalid NWC URI: missing relay');
  if (!secretHex) throw new Error('Invalid NWC URI: missing secret');

  // A wallet at home may use plain ws: what goes through is encrypted either way
  if (!HEX.test(walletPubkey) || !HEX.test(secretHex) || !isRelay(relayUrl) || !fits(walletPubkey, secretHex)) throw new Error('This connection string is not complete, or something in it is wrong. Copy it again from your wallet.');

  return { walletPubkey, relayUrl, secretHex, lud16: params.get('lud16') ?? undefined };
}

export class NwcClient {
  private ndk: NDK;
  private info: NwcInfo;
  private clientPubkey: string;

  constructor(info: NwcInfo) {
    this.info = info;
    this.ndk = createWalletNDK(info.secretHex, info.relayUrl);
    this.clientPubkey = getPublicKey(hexToBytes(info.secretHex));
  }

  async connect(): Promise<void> {
    await this.ndk.connect(3000);
  }

  private async sendRequest(method: string, params: Record<string, unknown>, waitMs = 30_000): Promise<Record<string, unknown>> {
    const payload = JSON.stringify({ method, params });
    const encrypted = await nip04.encrypt(this.info.secretHex, this.info.walletPubkey, payload);

    const reqEvent = new NDKEvent(this.ndk, {
      kind: 23194,
      content: encrypted,
      tags: [['p', this.info.walletPubkey]],
    });
    await reqEvent.sign();

    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        sub.stop();
        reject(new NoAnswerError('The wallet did not answer in time.'));
      }, waitMs);

      const filter: NDKFilter = {
        kinds: [23195 as number],
        authors: [this.info.walletPubkey],
        '#p': [this.clientPubkey],
        '#e': [reqEvent.id ?? ''],
        since: Math.floor(Date.now() / 1000) - 5,
      };

      const sub = this.ndk.subscribe(filter, { closeOnEose: false });

      sub.on('event', async (ev: NDKEvent) => {
        try {
          const decrypted = await nip04.decrypt(this.info.secretHex, this.info.walletPubkey, ev.content);
          const resp = JSON.parse(decrypted) as NwcResponse;
          if (resp.result_type !== method) return; // the answer to something else, which a relay sends again
          clearTimeout(timeout);
          sub.stop();
          if (resp.error) {
            const says = `${resp.error.message || 'no reason'} (${resp.error.code})`;
            reject(method !== 'pay_invoice' || SURE_NO.includes(resp.error.code) ? new Error(says) : new NoAnswerError(says, true));
          } else {
            resolve(resp.result ?? {});
          }
        } catch (err) {
          clearTimeout(timeout);
          sub.stop();
          reject(new NoAnswerError(messageOf(err)));
        }
      });

      // Publish after subscribing to avoid missing the response
      reqEvent.publish().catch((err: unknown) => {
        clearTimeout(timeout);
        sub.stop();
        reject(new NoAnswerError(messageOf(err))); // a relay may have passed it on before the connection broke
      });
    });
  }

  async getBalance(): Promise<number> {
    const result = await this.sendRequest('get_balance', {});
    const balanceMsats = result['balance'] as number;
    return Math.floor(balanceMsats / 1000);
  }

  async payInvoice(invoice: string): Promise<string> {
    const { preimage } = await this.sendRequest('pay_invoice', { invoice }, PAY_MS);
    // The relay in between can send an old answer again. Only the proof of this very invoice shows that it was paid.
    if (typeof preimage !== 'string' || !isPaidBy(invoice, preimage)) throw new NoAnswerError('paid, without a proof', true);
    return preimage;
  }

  disconnect(): void {
    for (const relay of this.ndk.pool.relays.values()) {
      relay.disconnect();
    }
  }
}
