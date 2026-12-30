import { useCallback, useEffect, useState } from 'react';
import { bytesToHex } from '@noble/hashes/utils.js';
import { useAccount } from '../context/AccountContext';
import { isSpAddress } from '../../core/nsp';
import { getCustomSpAddress, setCustomSpAddress } from '../../core/store/customSp';
import { loadPaymentKeys } from '../../core/store/paymentKey';
import { madeAt, makeNewPaymentKey, switchToPastedKey } from '../../core/store/newPaymentKey';
import { loadScanWallet, saveScanWallet } from '../../core/store/scanWallet';
import { getSpSettings, setSpSettings, type SpSettings } from '../../core/store/spSettings';
import { getMaxIdentityIndex } from '../../core/store/identityIndex';
import { listSources, watchedSource, type PaymentSource } from '../../core/sp/sources';
import { parseScanKey, watchedAddress, type ScanWallet } from '../../core/sp/watch';

interface SpState {
  settings: SpSettings;
  key: string | null;
  oldKeys: string[]; // the ones used before, newest first
  other: string | null; // the address of another wallet, in place of the one that Nostru made
  watched: ScanWallet | null; // what finds the payments to it
  ownKeys: boolean; // false when the account's key is in a signer app: Nostru then makes and opens no payment key
  secretHex: string; // what the keys are encrypted with
  sources: PaymentSource[];
}

export interface SpKeys extends SpState {
  turnOn: (importedKey?: string) => Promise<void>;
  newKey: () => Promise<void>;
  useOther: (text: string | null) => Promise<void>;
  change: (part: Partial<SpSettings>) => Promise<void>;
}

async function read(pubkey: string, secretHex: string, ownKeys: boolean): Promise<SpState> {
  const [stored, keys, maxIndex, other, watched] = await Promise.all([
    getSpSettings(pubkey), ownKeys ? loadPaymentKeys(pubkey, secretHex) : [], getMaxIdentityIndex(pubkey),
    getCustomSpAddress(pubkey), loadScanWallet(pubkey, secretHex),
  ]);
  // A payment key from an older version keeps working, but it could not be saved until now
  const settings = stored ?? { on: keys.length > 0, saved: false };
  const own = !ownKeys ? [] : listSources(pubkey, secretHex, keys, maxIndex)
    .map(s => s.mode === 'independent' ? { ...s, since: madeAt(settings, keys[s.index - 1], s.index === 1) } : s);
  return {
    settings: { ...settings, on: settings.on && (ownKeys || !!other) },
    key: keys[0] ?? null,
    oldKeys: keys.slice(1),
    other, watched, ownKeys, secretHex,
    sources: watched ? [watchedSource(watched), ...own] : own,
  };
}

// Takes an address or a scan key. The scan key brings its address along.
export function readOther(text: string): { address: string; wallet: ScanWallet | null } {
  const value = text.trim();
  if (/^sp1/i.test(value)) {
    if (!isSpAddress(value)) throw new Error('This address has a typo.');
    return { address: value, wallet: null };
  }
  const wallet = parseScanKey(value);
  return { address: watchedAddress(wallet), wallet };
}

// null while loading or locked
export function useSpKeys(): SpKeys | null {
  const { session } = useAccount();
  const [state, setState] = useState<SpState | null>(null);

  const load = useCallback(async () => {
    if (session.status !== 'unlocked') { setState(null); return; }
    setState(await read(session.account.pubkey, bytesToHex(session.privkey ?? session.clientKey), !!session.privkey));
  }, [session]);

  useEffect(() => { void load(); }, [load]);

  if (!state || session.status !== 'unlocked') return null;
  const { settings, key, secretHex } = state;
  const pubkey = session.account.pubkey;

  return {
    ...state,
    turnOn: async importedKey => {
      if (importedKey) {
        await switchToPastedKey(pubkey, importedKey, secretHex, settings);
      } else if (key || state.other) {
        await setSpSettings(pubkey, { ...settings, on: true });
      } else {
        await makeNewPaymentKey(pubkey, secretHex, settings);
      }
      await load();
    },
    newKey: async () => {
      await makeNewPaymentKey(pubkey, secretHex, settings);
      await load();
    },
    useOther: async text => {
      const found = text === null ? null : readOther(text);
      // The scan key stays when the same address is typed in again
      const wallet = found?.wallet ?? (found && state.watched && watchedAddress(state.watched) === found.address ? state.watched : null);
      await saveScanWallet(pubkey, wallet, secretHex);
      await setCustomSpAddress(pubkey, found?.address ?? null);
      await setSpSettings(pubkey, { ...settings, on: found ? true : settings.on && !!key });
      await load();
    },
    change: async part => {
      await setSpSettings(pubkey, { ...settings, ...part });
      await load();
    },
  };
}
