import { describe, it, expect } from 'vitest';
import { DEFAULT_RELAYS } from './config';

describe('DEFAULT_RELAYS', () => {
  it('are six different secure addresses, written the way the settings keep them', () => {
    expect(new Set(DEFAULT_RELAYS).size).toBe(6);
    for (const url of DEFAULT_RELAYS) expect(url).toMatch(/^wss:\/\/[a-z0-9.-]+$/);
  });
});
