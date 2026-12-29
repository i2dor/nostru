import { useCallback, useEffect, useState } from 'react';
import { bytesToHex } from '@noble/hashes/utils.js';
import { useAccount } from '../context/AccountContext';
import { loadPaymentKeys } from '../../core/store/paymentKey';
import { madeAt, makeNewPaymentKey, switchToPastedKey } from '../../core/store/newPaymentKey';
import { getSpSettings, setSpSettings, type SpSettings } from '../../core/store/spSettings';
import { getMaxIdentityIndex } from '../../core/store/identityIndex';
import { listSources, type PaymentSource } from '../../core/sp/sources';

export interface SpKeys {
  settings: SpSettings;
  key: string | null;
  oldKeys: string[]; // the ones used before, newest first
  socialPrivHex: string;
  sources: PaymentSource[];
  turnOn: (importedKey?: string) => Promise<void>;
  newKey: () => Promise<void>;
  change: (part: Partial<SpSettings>) => Promise<void>;
}

// null while loading or locked
export function useSpKeys(): SpKeys | null {
  const { session } = useAccount();
  const [state, setState] = useState<Pick<SpKeys, 'settings' | 'key' | 'oldKeys' | 'socialPrivHex' | 'sources'> | null>(null);

  const load = useCallback(async () => {
    if (session.status !== 'unlocked' || !session.privkey) { setState(null); return; }
    const pubkey = session.account.pubkey;
    const socialPrivHex = bytesToHex(session.privkey);
    const [stored, keys, maxIndex] = await Promise.all([
      getSpSettings(pubkey), loadPaymentKeys(pubkey, socialPrivHex), getMaxIdentityIndex(pubkey),
    ]);
    // A payment key from an older version keeps working, but it could not be saved until now
    const settings = stored ?? { on: keys.length > 0, saved: false };
    setState({
      settings,
      key: keys[0] ?? null,
      oldKeys: keys.slice(1),
      socialPrivHex,
      sources: listSources(pubkey, socialPrivHex, keys, maxIndex)
        .map(s => s.mode === 'independent' ? { ...s, since: madeAt(settings, keys[s.index - 1], s.index === 1) } : s),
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
        await switchToPastedKey(pubkey, importedKey, socialPrivHex, settings);
      } else if (key) {
        await setSpSettings(pubkey, { ...settings, on: true });
      } else {
        await makeNewPaymentKey(pubkey, socialPrivHex, settings);
      }
      await load();
    },
    newKey: async () => {
      await makeNewPaymentKey(pubkey, socialPrivHex, settings);
      await load();
    },
    change: async part => {
      await setSpSettings(pubkey, { ...settings, ...part });
      await load();
    },
  };
}
