import { useCallback, useEffect, useState } from 'react';
import { bytesToHex } from '@noble/hashes/utils.js';
import { useAccount } from '../context/AccountContext';
import { generatePaymentPriv, loadPaymentKeys, setPaymentKey } from '../../core/store/paymentKey';
import { getSpSettings, setSpSettings, type SpSettings } from '../../core/store/spSettings';
import { getMaxIdentityIndex } from '../../core/store/identityIndex';
import { listSources, type PaymentSource } from '../../core/sp/sources';

export interface SpKeys {
  settings: SpSettings;
  key: string | null;
  socialPrivHex: string;
  sources: PaymentSource[];
  turnOn: (importedKey?: string) => Promise<void>;
  change: (part: Partial<SpSettings>) => Promise<void>;
}

// null while loading or locked
export function useSpKeys(): SpKeys | null {
  const { session } = useAccount();
  const [state, setState] = useState<Pick<SpKeys, 'settings' | 'key' | 'socialPrivHex' | 'sources'> | null>(null);

  const load = useCallback(async () => {
    if (session.status !== 'unlocked' || !session.privkey) { setState(null); return; }
    const pubkey = session.account.pubkey;
    const socialPrivHex = bytesToHex(session.privkey);
    const [stored, keys, maxIndex] = await Promise.all([
      getSpSettings(pubkey), loadPaymentKeys(pubkey, socialPrivHex), getMaxIdentityIndex(pubkey),
    ]);
    setState({
      // A payment key from an older version keeps working, but it could not be saved until now
      settings: stored ?? { on: keys.length > 0, saved: false },
      key: keys[0] ?? null,
      socialPrivHex,
      sources: listSources(pubkey, socialPrivHex, keys, maxIndex),
    });
  }, [session]);

  useEffect(() => { void load(); }, [load]);

  if (!state || session.status !== 'unlocked') return null;
  const { settings, key, socialPrivHex } = state;
  const pubkey = session.account.pubkey;

  return {
    ...state,
    turnOn: async importedKey => {
      if (importedKey) {
        await setPaymentKey(pubkey, importedKey, socialPrivHex);
        await setSpSettings(pubkey, { on: true, saved: true });
      } else if (key) {
        await setSpSettings(pubkey, { ...settings, on: true });
      } else {
        await setPaymentKey(pubkey, generatePaymentPriv(), socialPrivHex);
        await setSpSettings(pubkey, { on: true, saved: false, since: Math.floor(Date.now() / 1000) });
      }
      await load();
    },
    change: async part => {
      await setSpSettings(pubkey, { ...settings, ...part });
      await load();
    },
  };
}
