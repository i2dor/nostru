import { describe, it, expect } from 'vitest';
import { ApprovalQueue, type SignerRequest } from './approvalQueue';
import type { SignerAction } from './policy';
import type { Decision } from '../store/permissions';

const tick = () => new Promise(resolve => setTimeout(resolve, 5));
const result = (p: Promise<void>) => p.then(() => 'ok', (e: Error) => e.message);

function setup(expiresMs = 1000, openFails = false) {
  const saved = new Map<string, Decision>();
  const opened: string[] = [];
  const closed: string[] = [];
  const key = (r: SignerRequest) => `${r.pubkey}|${r.origin}|${r.action}`;
  const queue = new ApprovalQueue({
    decide: async r => saved.get(key(r)) ?? null,
    remember: async (r, d) => { saved.set(key(r), d); },
    open: async r => { if (openFails) throw new Error('no window'); opened.push(r.id); },
    close: id => { closed.push(id); },
  }, expiresMs);
  return { queue, saved, opened, closed };
}

const request = (id: string, action: SignerAction = 'sign:1', over: Partial<SignerRequest> = {}): SignerRequest => ({
  id, action, origin: 'https://a.example', pubkey: 'me', method: 'signEvent', preview: {}, ...over,
});

describe('ApprovalQueue', () => {
  it('opens one window at a time', async () => {
    const { queue, opened, closed } = setup();
    const one = result(queue.ask(request('1')));
    const two = result(queue.ask(request('2', 'sign:7')));
    await tick();
    expect(opened).toEqual(['1']);
    await queue.answer('1', true, false);
    expect(await one).toBe('ok');
    await tick();
    expect(closed).toEqual(['1']);
    expect(opened).toEqual(['1', '2']);
    await queue.answer('2', true, false);
    expect(await two).toBe('ok');
  });

  it('allow once is asked again', async () => {
    const { queue, saved, opened } = setup();
    const one = result(queue.ask(request('1')));
    await tick();
    await queue.answer('1', true, false);
    await one;
    expect(saved.size).toBe(0);
    void result(queue.ask(request('2')));
    await tick();
    expect(opened).toEqual(['1', '2']);
  });

  it('a remembered yes does not cover a date that is still to come', async () => {
    const { queue, saved, opened } = setup();
    saved.set('me|https://a.example|sign:30023', 'allow');
    const now = Math.floor(Date.now() / 1000);
    expect(await result(queue.ask(request('1', 'sign:30023')))).toBe('ok');
    expect(await result(queue.ask(request('2', 'sign:30023', { preview: { at: now - 86400 } })))).toBe('ok');
    void result(queue.ask(request('3', 'sign:30023', { preview: { at: now + 86400 * 365 } })));
    await tick();
    expect(opened).toEqual(['3']);
  });

  it('a remembered yes covers that action only, for that site and that account', async () => {
    const { queue, opened } = setup();
    const one = result(queue.ask(request('1')));
    const same = result(queue.ask(request('2')));
    await tick();
    await queue.answer('1', true, true);
    expect(await one).toBe('ok');
    expect(await same).toBe('ok');
    expect(opened).toEqual(['1']);

    for (const r of [
      request('kind', 'sign:7'),
      request('decrypt', 'decrypt'),
      request('site', 'sign:1', { origin: 'https://b.example' }),
      request('account', 'sign:1', { pubkey: 'other' }),
    ]) {
      const asked = result(queue.ask(r));
      await tick();
      expect(opened.at(-1)).toBe(r.id);
      await queue.answer(r.id, true, false);
      expect(await asked).toBe('ok');
    }
  });

  it('never remembers a sensitive action, not even one already saved', async () => {
    const { queue, saved, opened } = setup();
    const one = result(queue.ask(request('1', 'sign:3')));
    await tick();
    await queue.answer('1', true, true);
    expect(await one).toBe('ok');
    expect(saved.size).toBe(0);
    saved.set('me|https://a.example|sign:3', 'allow');
    void result(queue.ask(request('2', 'sign:3')));
    await tick();
    expect(opened).toEqual(['1', '2']);
  });

  it('a remembered no refuses without a window', async () => {
    const { queue, opened } = setup();
    const one = result(queue.ask(request('1')));
    await tick();
    await queue.answer('1', false, true);
    expect(await one).toBe('User denied');
    expect(await result(queue.ask(request('2')))).toBe('Permission denied for this site');
    expect(opened).toEqual(['1']);
  });

  it('closing the window is a no, also for the same requests behind it', async () => {
    const { queue, opened } = setup();
    const one = result(queue.ask(request('1')));
    const same = result(queue.ask(request('2')));
    await tick();
    queue.windowClosed('1');
    expect(await one).toBe('User denied');
    expect(await same).toBe('User denied');
    expect(opened).toEqual(['1']);
  });

  it('ignores an answer for a request that is not on screen', async () => {
    const { queue } = setup();
    const one = result(queue.ask(request('1')));
    const two = result(queue.ask(request('2', 'sign:7')));
    await tick();
    await queue.answer('2', true, true);
    await queue.answer('unknown', true, true);
    await queue.answer('1', false, false);
    expect(await one).toBe('User denied');
    await tick();
    queue.windowClosed('2');
    expect(await two).toBe('User denied');
  });

  it('gives up after the time limit and closes the window', async () => {
    const { queue, closed } = setup(20);
    expect(await result(queue.ask(request('1')))).toBe('Permission request timed out');
    await tick();
    expect(closed).toEqual(['1']);
  });

  it('a window that cannot open refuses the request and does not block the next', async () => {
    const { queue } = setup(undefined, true);
    expect(await result(queue.ask(request('1')))).toBe('no window');
    expect(await result(queue.ask(request('2')))).toBe('no window');
  });

  it('limits how many requests one site can queue', async () => {
    const { queue } = setup(50);
    const all = Array.from({ length: 60 }, (_, i) => result(queue.ask(request(String(i), `sign:${i + 100}`))));
    const answers = await Promise.all(all);
    expect(answers.filter(a => a === 'Too many requests from this site').length).toBeGreaterThan(0);
  });

  it('leaves a site alone after two noes, whatever it asks for next, and no other site', async () => {
    const { queue, opened } = setup();
    const all = Array.from({ length: 6 }, (_, i) => result(queue.ask(request(String(i), `sign:${i + 100}`))));
    await tick();
    await queue.answer('0', false, false);
    await tick();
    queue.windowClosed('1');
    expect(await Promise.all(all)).toEqual(Array(6).fill('User denied'));
    expect(await result(queue.ask(request('later', 'sign:9')))).toBe('User denied');
    expect(opened).toEqual(['0', '1']);
    void result(queue.ask(request('other', 'sign:1', { origin: 'https://b.example' })));
    await tick();
    expect(opened).toEqual(['0', '1', 'other']);
  });

  it('a yes in between starts the count again', async () => {
    const { queue, opened } = setup();
    for (const [id, yes] of [['0', false], ['1', true], ['2', false], ['3', true]] as const) {
      const asked = result(queue.ask(request(id, `sign:${100 + Number(id)}`)));
      await tick();
      await queue.answer(id, yes, false);
      expect(await asked).toBe(yes ? 'ok' : 'User denied');
    }
    expect(opened).toEqual(['0', '1', '2', '3']);
  });

  it('forgets what a page asked when its tab is closed', async () => {
    const { queue, opened, closed } = setup();
    const gone = ['0', '1'].map((id, i) => result(queue.ask(request(id, `sign:${100 + i}`, { tab: 7 }))));
    void result(queue.ask(request('2', 'sign:102', { tab: 8 })));
    await tick();
    queue.tabClosed(7);
    expect(await Promise.all(gone)).toEqual(['The page was closed', 'The page was closed']);
    await tick();
    expect(closed).toEqual(['0']);
    expect(opened).toEqual(['0', '2']);
  });
});
