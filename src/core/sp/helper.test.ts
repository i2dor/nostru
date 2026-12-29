import { describe, it, expect } from 'vitest';
import { helperStatus } from './helper';

describe('helperStatus', () => {
  it('accepts only a helper that can search and sign right', () => {
    const of = (version: unknown) => helperStatus({ result: { status: 'ok', version } });
    expect(of('1.1.0')).toBe('ready');
    expect(of('1.12.3')).toBe('ready');
    expect(of('2.0.0')).toBe('ready');
    expect(of('1.0.0')).toBe('outdated');
    expect(of('0.9')).toBe('outdated');
  });

  it('says that no helper answers', () => {
    expect(helperStatus({ error: 'Specified native messaging host not found.' })).toBe('not-installed');
    expect(helperStatus(undefined)).toBe('not-installed');
    expect(helperStatus({ result: {} })).toBe('not-installed');
  });
});
