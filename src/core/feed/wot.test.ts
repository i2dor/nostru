import { describe, it, expect } from 'vitest';
import { computeWot, globalFilters, WOT_MAX } from './wot';

const ME = 'aaaa0000aaaa0000aaaa0000aaaa0000aaaa0000aaaa0000aaaa0000aaaa0000';
const A = 'bbbb1111bbbb1111bbbb1111bbbb1111bbbb1111bbbb1111bbbb1111bbbb1111';
const B = 'cccc2222cccc2222cccc2222cccc2222cccc2222cccc2222cccc2222cccc2222';
const C = 'dddd3333dddd3333dddd3333dddd3333dddd3333dddd3333dddd3333dddd3333';
const D = 'eeee4444eeee4444eeee4444eeee4444eeee4444eeee4444eeee4444eeee4444';

const MUTED = new Set<string>();
const BLOCKED = new Set<string>();

describe('computeWot', () => {
  it('[2f-09] should include direct follows and their follows (2-hop graph)', () => {
    const myFollows = [A, B];
    const fof = new Map([[A, [C]], [B, [D]]]);
    const result = computeWot(ME, myFollows, fof, MUTED, BLOCKED);
    expect(result).toContain(A);
    expect(result).toContain(B);
    expect(result).toContain(C);
    expect(result).toContain(D);
  });

  it('[2f-09] should sort by how many of my follows also follow them', () => {
    const myFollows = [A, B];
    const fof = new Map([[A, [C]], [B, [C, D]]]);
    const result = computeWot(ME, myFollows, fof, MUTED, BLOCKED);
    // C is followed by both A and B (score 2), D only by B (score 1)
    const cIdx = result.indexOf(C);
    const dIdx = result.indexOf(D);
    expect(cIdx).toBeLessThan(dIdx);
  });

  it('[2f-10] should exclude muted pubkeys from the result', () => {
    const myFollows = [A, B];
    const fof = new Map([[A, [C]], [B, [C]]]);
    const muted = new Set([C]);
    const result = computeWot(ME, myFollows, fof, muted, BLOCKED);
    expect(result).not.toContain(C);
  });

  it('[2f-10] should exclude blocked pubkeys from the result', () => {
    const myFollows = [A, B];
    const fof = new Map([[A, [C]]]);
    const blocked = new Set([A]);
    const result = computeWot(ME, myFollows, fof, MUTED, blocked);
    expect(result).not.toContain(A);
  });

  it('[2f-11] should not include someone who only follows me but is not in my follow list', () => {
    const myFollows = [A];
    // D follows me but I don't follow D, and nobody I follow follows D
    const fof = new Map([[A, [B]]]);
    const result = computeWot(ME, myFollows, fof, MUTED, BLOCKED);
    expect(result).not.toContain(D);
  });

  it('[2f-11] should include myself as first in the result', () => {
    const myFollows = [A];
    const fof = new Map([[A, [ME, B]]]);
    const result = computeWot(ME, myFollows, fof, MUTED, BLOCKED);
    expect(result[0]).toBe(ME);
    expect(result).toContain(ME);
  });

  it('should limit results to WOT_MAX entries', () => {
    const myFollows = [A];
    const bigList = Array.from({ length: WOT_MAX + 500 }, (_, i) => i.toString(16).padStart(64, '0'));
    const fof = new Map([[A, bigList]]);
    const result = computeWot(ME, myFollows, fof, MUTED, BLOCKED);
    expect(result.length).toBeLessThanOrEqual(WOT_MAX);
  });
});

describe('globalFilters for someone who follows nobody', () => {
  const A = 'a'.repeat(64);

  it('asks for popular accounts, never for everything', () => {
    expect(globalFilters('no-follows', [], null)).toBe(null);
    expect(globalFilters('no-follows', [], [A])).toEqual([{ kinds: [1, 6, 16, 1068, 1222, 9802, 30023, 20, 21, 22, 34235, 34236], authors: [A], limit: 50 }]);
    expect(globalFilters('all', [], [A])).toEqual([{ kinds: [1], limit: 50 }]);
  });
});
