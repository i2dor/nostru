import { clock } from '../clip/video';
import { sha256, type Picture } from './prepare';

// Most phones play the first two; the last is what Chrome could always record
const TYPES = ['audio/mp4;codecs=mp4a.40.2', 'audio/mp4', 'audio/webm;codecs=opus', 'audio/webm'];

export const soundType = (canRecord: (type: string) => boolean): string | undefined => TYPES.find(canRecord);

export type SoundType = 'audio/mp4' | 'audio/webm';
export const isSound = (type: string): type is SoundType => type === 'audio/mp4' || type === 'audio/webm';

export const LONGEST_POST = 60; // seconds of a voice that everyone hears (NIP-A0)

// The recordings of this window. A file of another app can have such a name too, with the place where it was recorded in it.
const made = new WeakSet<File>();
export const markRecorded = (file: File): File => { made.add(file); return file; };

// A recording from this computer, for a post. Nothing has to be taken out of it: Chrome writes nothing about the user into it.
export async function prepareVoice(file: File): Promise<Picture> {
  if (!made.has(file) || !isSound(file.type)) throw new Error('A post takes only a voice that you record here, with the microphone button. Nostru cannot tell what else another recording says about you.');
  const bytes = new Uint8Array(await file.arrayBuffer());
  return { bytes, type: file.type, width: 0, height: 0, hash: await sha256(bytes) };
}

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
