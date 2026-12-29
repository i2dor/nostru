import { describe, it, expect } from 'vitest';
import { buildCommentTags } from './nip22';

const picture = { id: 'pic', pubkey: 'anna', kind: 20, tags: [['title', 'Boat']] };

describe('buildCommentTags', () => {
  it('names a picture as both the subject and the post that is answered', () => {
    expect(buildCommentTags(picture)).toEqual([
      ['E', 'pic', '', 'anna'], ['K', '20'], ['P', 'anna'],
      ['e', 'pic', '', 'anna'], ['k', '20'], ['p', 'anna'],
    ]);
  });

  it('uses the lasting address of a video that can be edited', () => {
    expect(buildCommentTags({ id: 'v2', pubkey: 'anna', kind: 34235, tags: [['d', 'trip']] })).toEqual([
      ['A', '34235:anna:trip', '', 'anna'], ['K', '34235'], ['P', 'anna'],
      ['a', '34235:anna:trip', ''], ['e', 'v2', '', 'anna'], ['k', '34235'], ['p', 'anna'],
    ]);
  });

  it('answers a comment without losing the subject', () => {
    const comment = { id: 'c1', pubkey: 'bob', kind: 1111, tags: buildCommentTags(picture) };
    expect(buildCommentTags(comment)).toEqual([
      ['E', 'pic', '', 'anna'], ['K', '20'], ['P', 'anna'],
      ['e', 'c1', '', 'bob'], ['k', '1111'], ['p', 'bob'],
    ]);
  });
});
