// How a picture lies on the screen: how large it is next to its own size, and how far its middle is from the middle
export interface View { scale: number; x: number; y: number }
export interface Size { width: number; height: number }

const LARGEST = 8;
const ENLARGED = 4; // a small picture gets no larger than this by itself: it would only be a blur

const filling = (picture: Size, screen: Size) => Math.min(screen.width / picture.width, screen.height / picture.height);

// All of it on the screen, and no larger than it is
export const fitting = (picture: Size, screen: Size): number => Math.min(1, filling(picture, screen));

// What the first click shows closer: the picture in its own size, or enlarged when that is no difference
export function closer(picture: Size, screen: Size): number {
  const fit = fitting(picture, screen);
  if (fit < 1) return Math.max(1, fit * 1.6);
  const fill = Math.min(ENLARGED, filling(picture, screen));
  return fill >= 1.2 ? fill : 2;
}

// A picture larger than the screen can be moved until its edge, a smaller one stays in the middle
function within({ scale, x, y }: View, picture: Size, screen: Size): View {
  const room = (length: number, available: number) => Math.max(0, (length * scale - available) / 2);
  const [h, v] = [room(picture.width, screen.width), room(picture.height, screen.height)];
  const keep = (value: number, most: number) => (most === 0 ? 0 : Math.min(most, Math.max(-most, value)));
  return { scale, x: keep(x, h), y: keep(y, v) };
}

// Another size, with what is under the mouse staying there. at: from the middle of the screen
export function zoomTo(view: View, scale: number, at: { x: number; y: number }, picture: Size, screen: Size): View {
  const next = Math.min(LARGEST, Math.max(Math.min(fitting(picture, screen), 0.25), scale));
  const by = next / view.scale;
  return within({ scale: next, x: at.x - (at.x - view.x) * by, y: at.y - (at.y - view.y) * by }, picture, screen);
}

export const moveBy = (view: View, dx: number, dy: number, picture: Size, screen: Size): View =>
  within({ ...view, x: view.x + dx, y: view.y + dy }, picture, screen);

// What a click on the picture does. null: it closes.
export function afterClick(view: View, at: { x: number; y: number }, picture: Size, screen: Size): View | null {
  const near = closer(picture, screen);
  return view.scale < near * 0.98 ? zoomTo(view, near, at, picture, screen) : null;
}
