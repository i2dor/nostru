import { describe, it, expect, vi } from 'vitest';

vi.mock('../context/AccountContext', () => ({ useAccount: vi.fn(() => ({ session: { status: 'loading' } })) }));
vi.mock('../feed/hooks', () => ({ useFeed: vi.fn(() => ({ events: [], eose: false })), useProfile: vi.fn(() => null) }));
vi.mock('../../core/keys', () => ({ encodePubkey: vi.fn(s => s), truncateNpub: vi.fn(s => s) }));
vi.mock('../context/NavContext', () => ({ useNav: vi.fn(() => ({ push: vi.fn() })) }));

describe('NotificationsScreen module API', () => {
  it('exports NotificationsScreen as a function', async () => {
    const { NotificationsScreen } = await import('./NotificationsScreen');
    expect(typeof NotificationsScreen).toBe('function');
  });

  it('puts the news by day, and by kind', async () => {
    const { byDay, partOf } = await import('./NotificationsScreen');
    const now = new Date(2027, 0, 8, 10);
    const at = (day: number, hour: number) => ({ created_at: new Date(2027, 0, day, hour).getTime() / 1000 });
    const [morning, night, before, week, old] = [at(8, 0), at(7, 23), at(7, 0), at(2, 0), at(1, 23)];
    expect(byDay([morning, night, before, week, old], now)).toEqual([
      { name: 'Today', events: [morning] }, { name: 'Yesterday', events: [night, before] }, { name: 'This week', events: [week] }, { name: 'Earlier', events: [old] },
    ]);
    expect(byDay([week], now).map(day => day.name)).toEqual(['This week']);
    expect([1, 1111, 7, 6, 16, 9735, 8].map(partOf)).toEqual(['words', 'words', 'reactions', 'reactions', 'reactions', 'zaps', 'all']);
  });
});
