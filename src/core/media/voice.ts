import { clock } from '../clip/video';

// Most phones play the first two; the last is what Chrome could always record
const TYPES = ['audio/mp4;codecs=mp4a.40.2', 'audio/mp4', 'audio/webm;codecs=opus', 'audio/webm'];

export const soundType = (canRecord: (type: string) => boolean): string | undefined => TYPES.find(canRecord);

// The length is in the name, since a file recorded in Chrome often does not say how long it is
export const voiceName = (type: string, seconds: number): string => `voice ${clock(Math.max(1, Math.round(seconds))).replace(/:/g, '.')}.${type === 'audio/mp4' ? 'm4a' : 'webm'}`;

const MADE = /^(.+) ((?:\d{1,2}\.)?\d{1,2}\.\d{2})\.(m4a|webm)$/;

// For a file that was made so, by its name: "voice 0.42.m4a" is 0:42, and "Plan for May 0.42.m4a" has a title too
export function voiceOf(name: string | undefined): { title: string; length: string } | null {
  const found = MADE.exec(name ?? '');
  return found && { title: found[1] === 'voice' ? '' : found[1], length: found[2].replace(/\./g, ':') };
}

const MAX_TITLE = 60;

// The same file with another title; without one it is only a voice again
export function withTitle(name: string, title: string): string {
  const found = MADE.exec(name);
  if (!found) return name;
  const words = title.replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').replace(/^[.\s]+/, '').trim().slice(0, MAX_TITLE).trim();
  return `${words || 'voice'} ${found[2]}.${found[3]}`;
}
