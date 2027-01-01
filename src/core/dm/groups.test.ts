import { describe, expect, it } from 'vitest';
import { addedTags, joinTag, linkTo, newSign, newToken, printOf, readGroupLink, readGroupTags, signTag } from './groups';

const ana = 'a'.repeat(64);
const bob = 'b'.repeat(64);

describe('the signs of a group', () => {
  it('come back from the tags, and false ones do not', () => {
    const sign = newSign(printOf([ana, bob]));
    const token = newToken();
    expect(readGroupTags([signTag(sign), ...addedTags([ana, ana]), joinTag(token)])).toEqual({ group: sign, added: [ana], join: token });
    expect(readGroupTags([signTag(newSign()), ['p', bob]]).group?.from).toBeUndefined();
    expect(readGroupTags([['nostru-group', 'x'], ['nostru-added', 'y'], ['nostru-join'], ['nostru-group']])).toEqual({});
    expect(printOf([bob, ana, ana])).toBe(printOf([ana, bob]));
  });
});

describe('a link to a group', () => {
  it('says whom to ask, and nothing else counts as one', () => {
    const link = { host: ana, token: newToken() };
    expect(readGroupLink(` ${linkTo(link)}\n`)).toEqual(link);
    expect(linkTo(link)).not.toContain(ana);
    for (const bad of ['', linkTo(link).slice(0, -1), linkTo(link).replace('nostru.net', 'nostru.net.evil.test'), linkTo(link).replace('npub1', 'npub1q')]) expect(readGroupLink(bad)).toBeNull();
  });
});
