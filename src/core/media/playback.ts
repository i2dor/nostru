export interface Player {
  readonly paused: boolean;
  pause(): void;
  checkVisibility(): boolean;
}

// Only one video or sound at a time: the one just started keeps playing
export function pauseOthers(started: unknown, players: Iterable<Player>): void {
  for (const p of players) {
    if (p !== started && !p.paused) p.pause();
  }
}

// The feed stays mounted under an open post, so its video would go on playing unseen
export function pauseHidden(players: Iterable<Player>, pictureInPicture: unknown = null): void {
  for (const p of players) {
    if (!p.paused && p !== pictureInPicture && !p.checkVisibility()) p.pause();
  }
}
