import { expect, it } from 'vitest';
import { buildCommentTags } from './nip22';
import { hasMedia, linkedFiles, voiceIn } from './media';
import { answeredId } from './tree';
import { voiceOnly } from './publish';
import { barsOf } from '../media/shape';
import { pictureTag } from '../media/blossom';
import { barsFor } from '../../ui/components/VoicePlayer';

const URL = 'https://a.test.com/x.m4a';
const A = 'a'.repeat(64), B = 'b'.repeat(64);

it('reads a voice post, and nothing that is not one', () => {
  const imeta = ['imeta', `url ${URL}`, 'm audio/mp4', 'waveform 0 7 200 35', 'duration 8', 'alt hello', 'fallback https://b.test.com/x.m4a', 'fallback http://c.test.com/x'];
  expect(voiceIn({ kind: 1222, content: ` ${URL} `, tags: [imeta] })).toEqual({ type: 'audio', urls: [URL, 'https://b.test.com/x.m4a'], alt: 'hello', seconds: 8, waveform: [0, 7, 100, 35] });
  expect(voiceIn({ kind: 1244, content: URL, tags: [] })).toEqual({ type: 'audio', urls: [URL] });
  expect(voiceIn({ kind: 1222, content: URL, tags: [['imeta', 'url https://other.test.com/y.mp3', 'duration 3']] })).toEqual({ type: 'audio', urls: [URL] });
  expect(voiceIn({ kind: 1222, content: 'http://192.168.1.1/x', tags: [] })).toBeNull();
  expect(voiceIn({ kind: 1, content: URL, tags: [] })).toBeNull();
  // what stands in the text is what plays, and a long text under it is cut
  expect(voiceIn({ kind: 1222, content: 'Good morning', tags: [imeta] })).toBeNull();
  expect(voiceIn({ kind: 1222, content: URL, tags: [['imeta', `url ${URL}`, `alt ${'x'.repeat(9000)}`]] })?.alt).toHaveLength(3003);
  const odd = (duration: string, waveform: string) => voiceIn({ kind: 1222, content: URL, tags: [['imeta', `url ${URL}`, `duration ${duration}`, `waveform ${waveform}`]] });
  expect([odd('-1', '1 x 2'), odd('1e99', '5')].map(file => [file?.seconds, file?.waveform])).toEqual([[undefined, undefined], [undefined, undefined]]);
});

it('plays a sound in a note, which is no picture for that', () => {
  expect(linkedFiles([['imeta', `url ${URL}`, 'm audio/mp4', 'duration 8']]).get(URL)).toMatchObject({ type: 'audio', seconds: 8 });
  expect(hasMedia({ kind: 1, content: URL, tags: [['imeta', `url ${URL}`, 'm audio/mp4']] })).toBe(false);
  expect(hasMedia({ kind: 1, content: 'https://a.test.com/x.jpg', tags: [] })).toBe(true);
});

it('says how long and how loud it is, and nothing about a size', () => {
  const voice = { bytes: new Uint8Array(3), type: 'audio/mp4' as const, width: 0, height: 0, hash: A, seconds: 4.25, waveform: [0, 50, 100] };
  const tag = pictureTag(voice, [URL], 'what I say');
  expect(tag).toEqual(['imeta', `url ${URL}`, 'm audio/mp4', `x ${A}`, 'size 3', 'duration 4.3', 'waveform 0 50 100', 'alt what I say']);
  expect(voiceIn(voiceOnly(URL, [tag]))).toMatchObject({ seconds: 4.3, waveform: [0, 50, 100], alt: 'what I say' });
});

it('draws the loud and the quiet', () => {
  expect(barsOf(new Float32Array([0, 0, 0.5, -0.5, 1, -1]), 3)).toEqual([0, 50, 100]);
  expect(barsOf(new Float32Array(10), 2)).toEqual([0, 0]);
  expect(barsFor([0, 100], 4)).toEqual([8, 8, 100, 100]);
  expect(barsFor([1, 90, 3, 4], 2)).toEqual([90, 8]);
  expect(barsFor(undefined, 2)).toEqual([20, 20]);
});

it('a spoken answer stands under what it answers', () => {
  const post = { id: A, pubkey: B, kind: 1222, tags: [] };
  const tags = buildCommentTags(post);
  expect(tags).toContainEqual(['K', '1222']);
  const answer = { id: B, pubkey: A, kind: 1244, tags };
  expect(answeredId(answer)).toBe(A);
  expect(buildCommentTags(answer).filter(t => /^[EK]$/.test(t[0]))).toEqual([['E', A, '', B], ['K', '1222']]);
});
