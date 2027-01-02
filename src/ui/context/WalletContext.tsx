import { createContext, useContext, useEffect, useState, useCallback, useRef, type ReactNode } from 'react';
import { WalletSession } from '../../core/wallet/session';
import { NwcClient } from '../../core/wallet/nwc';
import { checkBolt11Amount } from '../../core/wallet/bolt11';
import { useAccount } from './AccountContext';

interface WalletContextValue {
  nwcUri: string | null;
  balance: number | null; // sats
  isConnected: boolean;
  connect: (uri: string) => Promise<void>;
  disconnect: () => Promise<void>;
  payInvoice: (bolt11: string, expectedMsat: number) => Promise<string>; // returns preimage
}

const Ctx = createContext<WalletContextValue | null>(null);

export function WalletProvider({ children }: { children: ReactNode }) {
  const { session } = useAccount();
  const pubkey = session.status === 'unlocked' ? session.account.pubkey : null;

  const [nwcUri, setNwcUriState] = useState<string | null>(null);
  const [balance, setBalance] = useState<number | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const sessRef = useRef<WalletSession | null>(null);

  useEffect(() => {
    if (!pubkey) {
      sessRef.current?.close();
      sessRef.current = null;
      return;
    }

    const sess = new WalletSession({
      onUri: setNwcUriState,
      onBalance: setBalance,
      onConnected: setIsConnected,
    });
    sessRef.current = sess;
    sess.loadAndConnect(pubkey).catch(() => {});

    return () => {
      sess.close();
      sessRef.current = null;
    };
  }, [pubkey]);

  const connect = useCallback(async (uri: string) => {
    if (!pubkey) throw new Error('No active account');
    if (!sessRef.current) throw new Error('No wallet session');
    await sessRef.current.connect(pubkey, uri);
  }, [pubkey]);

  const disconnect = useCallback(async () => {
    if (!pubkey) return;
    if (!sessRef.current) return;
    await sessRef.current.disconnect(pubkey);
  }, [pubkey]);

  // Each account gets a function of its own, which pays only while that account is open
  const open = useRef(pubkey);
  useEffect(() => { open.current = pubkey; }, [pubkey]);
  const payInvoice = useCallback(async (bolt11: string, expectedMsat: number) => {
    if (open.current !== pubkey) throw new Error('Another account is open now, so nothing was paid.');
    const client = sessRef.current?.currentClient as NwcClient | null | undefined;
    if (!client) throw new Error('Wallet not connected');
    checkBolt11Amount(bolt11, expectedMsat); // throws if amount mismatches or invoice is expired
    return client.payInvoice(bolt11);
  }, [pubkey]);

  return (
    <Ctx.Provider value={{ nwcUri, balance, isConnected, connect, disconnect, payInvoice }}>
      {children}
    </Ctx.Provider>
  );
}

export function useWallet(): WalletContextValue {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useWallet must be used inside WalletProvider');
  return ctx;
}
