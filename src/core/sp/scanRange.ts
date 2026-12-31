import { reach } from '../access';

// Small enough to show progress often and to stop soon
export const BLOCKS_PER_SCAN = 250;

// Splits [from, to] into parts for the native host, which reads "end = start" as "no end given".
// So no part is a single block.
export function scanParts(from: number, to: number): [number, number][] {
  if (to < from) return [];
  const parts: [number, number][] = [];
  let start = from === to ? Math.max(0, from - 1) : from;
  while (start <= to) {
    let end = Math.min(start + BLOCKS_PER_SCAN - 1, to);
    if (to - end === 1) end = to;
    parts.push([start, end]);
    start = end + 1;
  }
  return parts;
}

const DAY = 24 * 3600;

// A day earlier, since clocks and block times are never exact
export const startOfSearch = (madeAt: number) => madeAt - DAY;

export const dayOf = (seconds: number) => new Date(seconds * 1000).toISOString().slice(0, 10);

// The last block before a moment, in seconds
export async function blockBefore(seconds: number, explorer = 'https://mempool.space'): Promise<number> {
  const res = await reach(`${explorer.replace(/\/+$/, '')}/api/v1/mining/blocks/timestamp/${Math.max(0, Math.floor(seconds))}`);
  const height = res.ok ? Number((await res.json() as { height?: unknown }).height) : NaN;
  if (!Number.isInteger(height) || height <= 0) throw new Error('Could not find out the block of that day. Fill in the birthday height.');
  return height;
}

export async function newestBlock(explorer: string): Promise<number> {
  const res = await reach(`${explorer.replace(/\/+$/, '')}/api/blocks/tip/height`);
  const height = res.ok ? Number(await res.text()) : NaN;
  if (!Number.isInteger(height) || height <= 0) throw new Error('Could not find out the newest block. Fill in the tip height.');
  return height;
}
