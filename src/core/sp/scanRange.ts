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

export async function newestBlock(explorer: string): Promise<number> {
  const res = await fetch(`${explorer.replace(/\/+$/, '')}/api/blocks/tip/height`);
  const height = res.ok ? Number(await res.text()) : NaN;
  if (!Number.isInteger(height) || height <= 0) throw new Error('Could not find out the newest block. Fill in the tip height.');
  return height;
}
