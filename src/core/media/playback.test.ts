import { describe, it, expect } from 'vitest';
import { pauseHidden, pauseOthers } from './playback';

function player(paused: boolean, visible = true) {
  return { paused, pauses: 0, pause() { this.paused = true; this.pauses++; }, checkVisibility: () => visible };
}

describe('playback', () => {
  it('starting one video pauses the others', () => {
    const a = player(false), b = player(false), c = player(true);
    pauseOthers(b, [a, b, c]);
    expect([a.paused, b.paused, c.paused]).toEqual([true, false, true]);
    expect(c.pauses).toBe(0);
  });

  it('pauses a video that is no longer visible', () => {
    const hidden = player(false, false), visible = player(false);
    pauseHidden([hidden, visible]);
    expect([hidden.paused, visible.paused]).toEqual([true, false]);
  });

  it('keeps a hidden video that plays in picture-in-picture', () => {
    const pip = player(false, false);
    pauseHidden([pip], pip);
    expect(pip.paused).toBe(false);
  });
});
