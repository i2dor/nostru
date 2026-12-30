import { deriveScanPriv, deriveSpendPriv, deriveSpendPub, derivePaymentPriv, privToXonlyPubHex } from '../nsp';
import { loadPaymentKeys } from '../store/paymentKey';
import { loadScanWallet } from '../store/scanWallet';

export type PaymentMode = 'social' | 'deterministic' | 'independent' | 'watched';

export interface ScanKeys {
  scanPriv: string;
  spendPub: string;
  spendPriv?: string; // not there when the key that spends is in another wallet
}

export async function resolveScanKeys(
  mode: PaymentMode | undefined,
  socialPrivHex: string,
  socialPubkeyHex: string,
  index = 1,
): Promise<ScanKeys> {
  if (mode === 'watched') {
    const wallet = await loadScanWallet(socialPubkeyHex, socialPrivHex);
    if (!wallet) throw new Error('No scan key on this account');
    return wallet;
  }

  if (mode === 'deterministic') {
    const payPriv = derivePaymentPriv(socialPrivHex, index);
    return {
      scanPriv:  deriveScanPriv(payPriv),
      spendPub:  deriveSpendPub(privToXonlyPubHex(payPriv)),
      spendPriv: deriveSpendPriv(payPriv),
    };
  }

  if (mode === 'independent') {
    // index 1 is the key in use, then the ones before it
    const payPriv = (await loadPaymentKeys(socialPubkeyHex, socialPrivHex))[index - 1];
    if (!payPriv) throw new Error('No such payment key on this account');
    return {
      scanPriv:  deriveScanPriv(payPriv),
      spendPub:  deriveSpendPub(privToXonlyPubHex(payPriv)),
      spendPriv: deriveSpendPriv(payPriv),
    };
  }

  return {
    scanPriv:  deriveScanPriv(socialPrivHex),
    spendPub:  deriveSpendPub(socialPubkeyHex),
    spendPriv: deriveSpendPriv(socialPrivHex),
  };
}
