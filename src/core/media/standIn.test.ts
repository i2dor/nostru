import { describe, expect, it } from 'vitest';
import { fillIn, standIn } from './standIn';

const video = 'a'.repeat(64), picture = 'b'.repeat(64), lost = 'c'.repeat(64);
const post = {
  kind: 1,
  content: `look\n\n${standIn(video)}`,
  tags: [
    ['imeta', `url ${standIn(video)}`, 'm video/mp4', `image ${standIn(picture)}`, 'alt a cat on a roof'],
    ['r', standIn(video)],
    ['t', 'cats'],
  ],
};

describe('fillIn', () => {
  it('puts the addresses where the stand-ins were, and names the copies', () => {
    expect(fillIn(post, { [video]: ['https://a.test/1.mp4', 'https://b.test/1.mp4'], [picture]: ['https://a.test/2.jpg', 'https://b.test/2.jpg', 'https://c.test/2.jpg'] })).toEqual({
      kind: 1,
      content: 'look\n\nhttps://a.test/1.mp4',
      tags: [
        ['imeta', 'url https://a.test/1.mp4', 'm video/mp4', 'image https://a.test/2.jpg', 'image https://b.test/2.jpg', 'alt a cat on a roof', 'fallback https://b.test/1.mp4'],
        ['r', 'https://a.test/1.mp4'],
        ['t', 'cats'],
      ],
    });
  });

  it('leaves out the picture of a video that no server took', () => {
    const { tags } = fillIn(post, { [video]: ['https://a.test/1.mp4'] });
    expect(tags[0]).toEqual(['imeta', 'url https://a.test/1.mp4', 'm video/mp4', 'alt a cat on a roof']);
  });

  it('touches no address that only looks alike', () => {
    const other = { kind: 1, content: `https://upload.invalid/x ${standIn(lost)}`, tags: [] };
    expect(fillIn(other, { [video]: ['https://a.test/1.mp4'] })).toEqual(other);
  });
});
