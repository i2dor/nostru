import { bech32, bech32m } from '@scure/base';

// What the helper program can pay to: an address of the main network that starts with bc1, written exactly as the rules
// say (BIP-173, BIP-350). Money sent to one that is only almost right may be lost.
export function isSegwitAddress(written: string): boolean {
  const text = written.trim();
  if (text.length > 90 || (text !== text.toLowerCase() && text !== text.toUpperCase())) return false;
  const address = text.toLowerCase();
  if (!address.startsWith('bc1')) return false;
  for (const [kind, versions] of [[bech32, [0]], [bech32m, [1]]] as const) {
    try {
      const { prefix, words } = kind.decode(address as `${string}1${string}`, 90);
      const program = kind.fromWords(words.slice(1)); // refuses spare bits that are not zero
      const [version] = words;
      if (prefix !== 'bc' || !(versions as readonly number[]).includes(version)) continue;
      // Of the later versions only Taproot is in use: whoever mines a block could take what is sent to another
      return version === 0 ? program.length === 20 || program.length === 32 : program.length === 32;
    } catch { /* the other kind, or none */ }
  }
  return false;
}
