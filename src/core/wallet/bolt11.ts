import { decode } from 'light-bolt11-decoder';

export function checkBolt11Amount(bolt11: string, expectedMsat: number): void {
  let decoded;
  try {
    decoded = decode(bolt11);
  } catch {
    throw new Error('Invalid invoice');
  }

  const tsSection = decoded.sections.find(s => s.name === 'timestamp');
  const expirySection = decoded.sections.find(s => s.name === 'expiry');
  if (tsSection && tsSection.name === 'timestamp') {
    const ts = tsSection.value as number;
    const expiry =
      expirySection && expirySection.name === 'expiry' ? (expirySection.value as number) : 3600;
    if (Math.floor(Date.now() / 1000) > ts + expiry) {
      throw new Error('Invoice expired');
    }
  }

  const amountSection = decoded.sections.find(s => s.name === 'amount');
  if (!amountSection || amountSection.name !== 'amount' || !amountSection.value) {
    throw new Error('Invoice has no amount - cannot pay safely');
  }

  const invoiceMsat = BigInt(amountSection.value as string);
  if (invoiceMsat !== BigInt(expectedMsat)) {
    throw new Error(
      `Invoice amount mismatch: expected ${expectedMsat} msat, got ${String(invoiceMsat)} msat`,
    );
  }
}
