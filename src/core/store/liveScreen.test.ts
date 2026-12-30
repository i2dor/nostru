import { describe, expect, it } from 'vitest';
import { LEAST, MOST, readShare } from './liveScreen';

describe('the height of the picture of a live', () => {
  it('stays between two limits, and is nothing when it was not chosen', () => {
    expect([0.4, 0, 3].map(readShare)).toEqual([0.4, LEAST, MOST]);
    expect([undefined, null, '0.4', NaN].map(readShare)).toEqual([null, null, null, null]);
  });
});
