import { deriveNspAddress, derivePaymentPriv, privToXonlyPubHex } from '../nsp';
import type { PaymentMode } from './scanKeys';
import { watchedAddress, type ScanWallet } from './watch';

export interface PaymentSource {
  id: string;
  mode: PaymentMode;
  index: number;
  label: string;
  address: string;
  since?: number; // when it was made here, in seconds, if Nostru knows
}

// The address of another wallet, whose payments Nostru finds and cannot move
export const watchedSource = (wallet: ScanWallet): PaymentSource => ({
  id: 'watched:1', mode: 'watched', index: 1, label: 'Your other wallet', address: watchedAddress(wallet),
});

export const addressOf = (paymentPrivHex: string) => deriveNspAddress(privToXonlyPubHex(paymentPrivHex));

// Every address that can hold money for this account: payment keys first, then the addresses older versions showed
export function listSources(pubkeyHex: string, socialPrivHex: string, keys: string[], maxIndex: number): PaymentSource[] {
  return [
    ...keys.map((key, i) => ({
      id: `independent:${i + 1}`, mode: 'independent' as const, index: i + 1,
      label: i === 0 ? 'Your payment address' : `Payment address before (${i})`,
      address: addressOf(key),
    })),
    { id: 'social:1', mode: 'social' as const, index: 1, label: 'Old: from your npub', address: deriveNspAddress(pubkeyHex) },
    ...Array.from({ length: maxIndex }, (_, i) => ({
      id: `deterministic:${i + 1}`, mode: 'deterministic' as const, index: i + 1,
      label: `Old: "Det." number ${i + 1}`,
      address: addressOf(derivePaymentPriv(socialPrivHex, i + 1)),
    })),
  ];
}
