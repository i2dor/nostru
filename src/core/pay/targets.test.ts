import { bech32 } from '@scure/base';
import { describe, expect, it } from 'vitest';
import { deriveNspAddress } from '../nsp';
import { cleanAddress, payCode, payName, payProblem, payTargets, PAY_TYPES } from './targets';

const OLD = '1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa';
const SEGWIT = 'bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4';
const SP = deriveNspAddress('79be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798');

describe('where people can be paid', () => {
  it('takes only addresses that can be right', () => {
    const right: [string, string][] = [
      ['bitcoin', OLD], ['bitcoin', '3J98t1WpEZ73CNmQviecrnyiWrnqRhWNLy'], ['bitcoin', SEGWIT], ['bip352', SP], ['lightning', 'me@wallet.test'], ['bip353', 'me@domain.test'],
      ['monero', `4${'A'.repeat(94)}`], ['monero', `8${'B'.repeat(94)}`],
      ['paypal', 'somebody'], ['cashme', '$somebody'], ['revolut', 'somebody'], ['venmo', 'some-body'],
    ];
    for (const [type, address] of right) expect(payProblem(type, address, []), `${type} ${address}`).toBe('');
    const wrong: [string, string][] = [
      ['bitcoin', `${OLD.slice(0, -1)}b`], ['bitcoin', `${SEGWIT.slice(0, -1)}5`], ['bitcoin', bech32.encode('ltc', [0, ...bech32.toWords(new Uint8Array(20))])], ['bip352', SP.slice(0, -1)],
      ['lightning', 'me'], ['monero', 'x'], ['paypal', 'a b'], ['cashme', 'name'],
    ];
    for (const [type, address] of wrong) expect(payProblem(type, address, []), `${type} ${address}`).toContain('is not a');
  });

  it('never lets a secret key out', () => {
    for (const key of ['nsec1abc', 'nostrupay1abc', 'spspend1abc', 'spscan1abc', 'xprv9s21', '5HueCGU8rMjxEXxiPuD5BDku4MkFqeZyd4dZ1jvhTVqvbTLvyTJ']) expect(payProblem('bitcoin', key, [])).toContain('secret key');
  });

  it('says what is there already, and when there are too many', () => {
    expect(payProblem('paypal', 'me', [{ type: 'paypal', address: 'me' }])).toContain('already');
    expect(payProblem('paypal', 'me', Array.from({ length: 12 }, (_, i) => ({ type: 'paypal', address: `p${i}` })))).toContain('No more than 12');
  });

  it('takes the address out of a link', () => {
    expect(cleanAddress('bitcoin', ` bitcoin:${SEGWIT.toUpperCase()}?amount=1 `)).toBe(SEGWIT);
    expect(cleanAddress('lightning', 'lightning:Me@Wallet.test')).toBe('me@wallet.test');
    expect(cleanAddress('bip353', '₿me@domain.test')).toBe('me@domain.test');
    expect(cleanAddress('paypal', 'https://www.paypal.me/somebody/25?x=1')).toBe('somebody');
    expect(cleanAddress('cashme', 'https://cash.app/$some')).toBe('$some');
    expect(cleanAddress('cashme', 'some')).toBe('$some');
    expect(cleanAddress('venmo', '@some-body')).toBe('some-body');
  });

  it('shows those of others, without what is wrong, doubled or strange', () => {
    const shown = payTargets([['payto', 'bitcoin', OLD], ['payto', 'bitcoin', OLD], ['payto', 'bitcoin', 'nonsense'], ['p', 'x'], ['payto', 'paypal', 'me'], ['payto', 'constructor', 'x'], ['payto', 'paypal']]);
    expect(shown).toEqual([{ type: 'bitcoin', address: OLD }, { type: 'paypal', address: 'me' }]);
    expect(shown.map(t => payName(t.type))).toEqual(['Bitcoin', 'PayPal']);
    expect(shown.map(payCode)).toEqual([`bitcoin:${OLD}`, 'https://paypal.me/me']);
    expect(payTargets(Array.from({ length: 50 }, (_, i) => ['payto', 'paypal', `n${i}`]))).toHaveLength(12);
  });

  it('knows no coins besides Bitcoin and Monero', () => {
    expect(Object.keys(PAY_TYPES)).toEqual(['lightning', 'bip352', 'bitcoin', 'bip353', 'monero', 'paypal', 'revolut', 'cashme', 'venmo']);
    for (const type of ['ethereum', 'litecoin', 'solana', 'bitcoincash', 'tron', 'zcash', 'nano']) expect(payTargets([['payto', type, 'abc']]), type).toEqual([]);
  });

  it('opens only pages of the service itself', () => {
    const pages = Object.entries(PAY_TYPES).filter(([, type]) => type.page);
    expect(pages.map(([id, type]) => new URL(type.code(id === 'cashme' ? '$me' : 'me')).hostname)).toEqual(['paypal.me', 'revolut.me', 'cash.app', 'venmo.com']);
  });
});
