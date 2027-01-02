import { describe, expect, it } from 'vitest';
import { checkSweep, readTx, scriptOf } from './tx';

const le = (n: bigint | number, bytes: number) => Array.from({ length: bytes }, (_, i) => Number((BigInt(n) >> BigInt(8 * i)) & 255n).toString(16).padStart(2, '0')).join('');
const turned = (txid: string) => txid.match(/../g)!.reverse().join('');
const ONE = '01'.repeat(31) + 'aa', TWO = '02'.repeat(31) + 'bb';
const ADDRESS = 'bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq'; // BIP-173 style, 20 bytes
const TAPROOT = 'bc1p0xlxvlhemja6c4dqv22uapctqupfhlxm9h8z3k2e72q4k9hcz7vqzk5jj0'; // BIP-350

function build(inputs: [string, number][], outputs: [number, string][], signed = true): string {
  return `02000000${signed ? '0001' : ''}${le(inputs.length, 1)}${inputs.map(([txid, vout]) => `${turned(txid)}${le(vout, 4)}00fdffffff`).join('')}${le(outputs.length, 1)}`
    + outputs.map(([sats, script]) => `${le(sats, 8)}${le(script.length / 2, 1)}${script}`).join('') + (signed ? inputs.map(() => `0140${'cc'.repeat(64)}`).join('') : '') + '00000000';
}
const chosen = [{ txid: ONE, vout: 0, value: 3000 }, { txid: TWO, vout: 300, value: 2000 }];
const spent: [string, number][] = [[ONE, 0], [TWO, 300]];

describe('scriptOf', () => {
  it('gives the scripts of the two kinds in use', () => {
    expect(scriptOf(ADDRESS)).toBe('0014e8df018c7e326cc253faac7e46cdc51e68542c42');
    expect(scriptOf(TAPROOT.toUpperCase())).toBe('512079be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798');
  });
});

describe('checkSweep', () => {
  it('reads what the transaction really pays', () => {
    for (const signed of [true, false]) expect(checkSweep(build(spent, [[4800, scriptOf(ADDRESS)]], signed), ADDRESS, chosen, 2)).toEqual({ amountSats: 4800, feeSats: 200 });
    expect(readTx(build(spent, [[4800, scriptOf(TAPROOT)]])).inputs).toEqual([`${ONE}:0`, `${TWO}:300`]);
  });

  it('refuses everything else', () => {
    const good = scriptOf(ADDRESS);
    for (const bad of [
      build(spent, [[4800, scriptOf(TAPROOT)]]), build(spent, [[4000, good], [800, scriptOf(TAPROOT)]]), build(spent, []),
      build([[ONE, 0]], [[2800, good]]), build([[ONE, 0], [ONE, 0]], [[2800, good]]), build([[ONE, 1], [TWO, 300]], [[4800, good]]),
      build(spent, [[6000, good]]), `${build(spent, [[4800, good]])}00`, build(spent, [[4800, good]]).slice(0, -2), 'zz', '',
      build(spent, [[4400, good]]), // 600 sats for the miners, at 2 for each of 170 bytes
    ]) expect(() => checkSweep(bad, ADDRESS, chosen, 2), bad.slice(0, 40)).toThrow('something else than you asked for');
  });
});
