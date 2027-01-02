import { bech32, bech32m } from '@scure/base';
import { bytesToHex, hexToBytes } from '@noble/hashes/utils.js';

// A bitcoin transaction as it goes out, read only as far as the user has to know: what it spends and whom it pays.
export interface ReadTx { inputs: string[]; outputs: { sats: number; script: string }[] } // inputs: as txid:vout

export function readTx(hex: string): ReadTx {
  const bytes = hexToBytes(hex.trim());
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let at = 4; // the version
  const take = (n: number) => {
    if (at + n > bytes.length) throw new Error('cut short');
    at += n;
    return bytes.subarray(at - n, at);
  };
  const count = (): number => {
    const first = take(1)[0];
    if (first < 0xfd) return first;
    if (first === 0xfd) { take(2); return view.getUint16(at - 2, true); }
    if (first === 0xfe) { take(4); return view.getUint32(at - 4, true); }
    throw new Error('too many');
  };
  const signed = bytes[at] === 0 && bytes[at + 1] === 1;
  if (signed) at += 2;
  const inputs: string[] = [];
  for (let left = count(); left > 0; left--) {
    const txid = bytesToHex(Uint8Array.from(take(32)).reverse());
    take(4);
    inputs.push(`${txid}:${view.getUint32(at - 4, true)}`);
    take(count());
    take(4);
  }
  const outputs: ReadTx['outputs'] = [];
  for (let left = count(); left > 0; left--) {
    take(8);
    const sats = Number(view.getBigUint64(at - 8, true));
    outputs.push({ sats, script: bytesToHex(take(count())) });
  }
  if (signed) for (const _ of inputs) for (let left = count(); left > 0; left--) take(count());
  take(4);
  if (at !== bytes.length) throw new Error('something after the end');
  return { inputs, outputs };
}

// The script that an address of the main network stands for (see isSegwitAddress, which checks it)
export function scriptOf(address: string): string {
  const text = address.trim().toLowerCase() as `bc1${string}`;
  const { words } = bech32.decodeUnsafe(text, 90) ?? bech32m.decode(text, 90);
  const program = bech32.fromWords(words.slice(1));
  return `${words[0] === 0 ? '00' : '51'}${program.length.toString(16)}${bytesToHex(program)}`;
}

const WRONG = 'The helper program built something else than you asked for. Nothing was sent. Do not use this transaction.';

// The helper program builds the transaction, and this reads what it really does: all that was chosen goes to this one address.
export function checkSweep(hex: string, address: string, chosen: { txid: string; vout: number; value: number }[], feeRate: number): { amountSats: number; feeSats: number } {
  let tx: ReadTx;
  try { tx = readTx(hex); } catch { throw new Error(WRONG); }
  const wanted = new Set(chosen.map(({ txid, vout }) => `${txid}:${vout}`));
  const [output, ...others] = tx.outputs;
  const all = tx.inputs.length === wanted.size && new Set(tx.inputs).size === wanted.size && tx.inputs.every(input => wanted.has(input));
  const feeSats = chosen.reduce((sum, { value }) => sum + value, 0) - (output?.sats ?? 0);
  // What the helper may take for this size, with some room. The amounts that go in need no check: each signature holds them,
  // so with a wrong one the network refuses the transaction.
  const most = Math.ceil((54 + 58 * wanted.size) * feeRate * 1.5);
  if (!all || !output || others.length > 0 || output.script !== scriptOf(address) || feeSats < 0 || feeSats > most) throw new Error(WRONG);
  return { amountSats: output.sats, feeSats };
}
