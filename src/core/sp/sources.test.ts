import { describe, it, expect, vi } from 'vitest';
import { secp256k1 } from '@noble/curves/secp256k1.js';
import { bytesToHex } from '@noble/hashes/utils.js';
import { bech32m } from '@scure/base';
import { addressOf, listSources } from './sources';
import { resolveScanKeys } from './scanKeys';
import { deriveNspAddress, derivePaymentPriv, privToXonlyPubHex } from '../nsp';
import { loadPaymentKeys, setPaymentKey } from '../store/paymentKey';

const store: Record<string, unknown> = {};
vi.stubGlobal('chrome', {
  storage: {
    local: {
      get: async (keys: string[]) => Object.fromEntries(keys.filter(k => k in store).map(k => [k, store[k]])),
      set: async (items: Record<string, unknown>) => { Object.assign(store, items); },
    },
  },
});

const PRIV = '1'.padStart(64, '0');
const PUB = privToXonlyPubHex(PRIV);
const [now, before] = ['5', '6'].map(d => d.padStart(64, '0'));

describe('listSources', () => {
  it('lists the key in use first, then every address that older versions showed', () => {
    const list = listSources(PUB, PRIV, [now, before], 2);
    expect(list.map(s => s.id)).toEqual(['independent:1', 'independent:2', 'social:1', 'deterministic:1', 'deterministic:2']);
    expect(list.map(s => s.address)).toEqual([
      addressOf(now), addressOf(before), deriveNspAddress(PUB),
      addressOf(derivePaymentPriv(PRIV, 1)), addressOf(derivePaymentPriv(PRIV, 2)),
    ]);
    expect(new Set(list.map(s => s.address)).size).toBe(5);
  });

  it('still finds the old addresses when there is no payment key', () => {
    expect(listSources(PUB, PRIV, [], 1).map(s => s.id)).toEqual(['social:1', 'deterministic:1']);
  });

  it('money sent to any listed address can be found and spent with the keys the scanner gets', async () => {
    const social = 'b'.repeat(64);
    const pub = privToXonlyPubHex(social);
    await setPaymentKey(pub, before, social);
    await setPaymentKey(pub, 'c'.repeat(64), social);
    const publicKey = (priv: string) => bytesToHex(secp256k1.Point.BASE.multiply(BigInt('0x' + priv)).toBytes(true));
    for (const s of listSources(pub, social, await loadPaymentKeys(pub, social), 3)) {
      const keys = await resolveScanKeys(s.mode, social, pub, s.index);
      const { words } = bech32m.decode(s.address as `${string}1${string}`, 1023);
      const inAddress = bytesToHex(bech32m.fromWords(words.slice(1)));
      expect(inAddress, s.id).toBe(publicKey(keys.scanPriv) + publicKey(keys.spendPriv!));
      expect(keys.spendPub, s.id).toBe(publicKey(keys.spendPriv!));
    }
  });
});
