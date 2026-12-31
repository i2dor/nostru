// NavContext is React glue; behaviour is verified through Shell integration.
// This file confirms the module exports are present after the conversation nav addition.

import { describe, it, expect } from 'vitest';

describe('NavContext module API', () => {
  it('exports NavProvider and useNav as functions', async () => {
    const { NavProvider, useNav } = await import('./NavContext');
    expect(typeof NavProvider).toBe('function');
    expect(typeof useNav).toBe('function');
  });
});

describe('sameState', () => {
  const event = (id: string, kind = 1, d = '') => ({ id, kind, pubkey: 'aa', tags: d ? [['d', d]] : [] }) as never;

  it('knows what would only load again', async () => {
    const { sameState } = await import('./NavContext');
    expect(sameState({ view: 'thread', event: event('1') }, { view: 'thread', event: event('1') })).toBe(true);
    expect(sameState({ view: 'thread', event: event('1') }, { view: 'thread', event: event('2') })).toBe(false);
    expect(sameState({ view: 'thread', event: event('1') }, { view: 'event-ref', eventId: '1' })).toBe(false);
    expect(sameState({ view: 'live', event: event('1', 30311, 'x') }, { view: 'live', event: event('2', 30311, 'x') })).toBe(true);
    expect(sameState({ view: 'search', query: 'a' }, { view: 'search', query: 'a' })).toBe(false);
  });

  it('opens a conversation again when it brings something along', async () => {
    const { sameState } = await import('./NavContext');
    const open = { view: 'conversation' as const, people: ['bb', 'aa'] };
    expect(sameState(open, { view: 'conversation', people: ['aa', 'bb'] })).toBe(true);
    expect(sameState(open, { ...open, post: event('1') })).toBe(false);
    expect(sameState(open, { ...open, keep: { content: 'x' } })).toBe(false);
    expect(sameState(open, { ...open, subject: 'New name' })).toBe(false);
  });
});
