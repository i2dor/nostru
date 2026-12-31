// Where each person stands in the picture of a live, in pixels
export const WIDTH = 1280;
export const HEIGHT = 720;
const GAP = 8;
const WIDEST = 16 / 9;
const LARGE = 0.78;      // of the width, for the one that is shown large

export interface Tile { id: string; x: number; y: number; w: number; h: number }

function column(ids: string[], x: number, width: number): Tile[] {
  const h = Math.min(width / WIDEST, (HEIGHT - GAP * (ids.length + 1)) / ids.length);
  const top = (HEIGHT - ids.length * h - (ids.length - 1) * GAP) / 2;
  return ids.map((id, i) => ({ id, x, y: top + i * (h + GAP), w: width, h }));
}

// All the same size, as large as they get: no tile is taller than wide, or wider than a camera
function grid(ids: string[]): Tile[] {
  let best = { cols: 1, w: 0, h: 0 };
  for (let cols = 1; cols <= ids.length; cols++) {
    const rows = Math.ceil(ids.length / cols);
    const cellH = (HEIGHT - GAP * (rows + 1)) / rows;
    const w = Math.min((WIDTH - GAP * (cols + 1)) / cols, cellH * WIDEST);
    const h = Math.min(cellH, w);
    if (w * h > best.w * best.h) best = { cols, w, h };
  }
  const { cols, w, h } = best;
  const rows = Math.ceil(ids.length / cols);
  const top = (HEIGHT - rows * h - (rows - 1) * GAP) / 2;
  return ids.map((id, i) => {
    const row = Math.floor(i / cols);
    const inRow = Math.min(cols, ids.length - row * cols);
    const left = (WIDTH - inRow * w - (inRow - 1) * GAP) / 2;
    return { id, x: left + (i - row * cols) * (w + GAP), y: top + row * (h + GAP), w, h };
  });
}

export function layoutOf(ids: string[], large: string | null = null): Tile[] {
  if (ids.length === 0) return [];
  if (ids.length === 1) return [{ id: ids[0], x: 0, y: 0, w: WIDTH, h: HEIGHT }];
  if (!large || !ids.includes(large)) return grid(ids);
  const wide = Math.round(WIDTH * LARGE);
  return [
    { id: large, x: GAP, y: GAP, w: wide - GAP, h: HEIGHT - 2 * GAP },
    ...column(ids.filter(id => id !== large), wide + GAP, WIDTH - wide - 2 * GAP),
  ];
}

// The part of a picture of this size that fills a tile, or the place in the tile that shows all of it
export function fit(tile: Tile, width: number, height: number, whole: boolean): { sx: number; sy: number; sw: number; sh: number; x: number; y: number; w: number; h: number } {
  const scale = whole ? Math.min(tile.w / width, tile.h / height) : Math.max(tile.w / width, tile.h / height);
  const w = Math.min(tile.w, width * scale);
  const h = Math.min(tile.h, height * scale);
  const [sw, sh] = [w / scale, h / scale];
  return { sx: (width - sw) / 2, sy: (height - sh) / 2, sw, sh, x: tile.x + (tile.w - w) / 2, y: tile.y + (tile.h - h) / 2, w, h };
}
