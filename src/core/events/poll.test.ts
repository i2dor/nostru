import { describe, it, expect } from 'vitest';
import { chosenIn, EMPTY_POLL, hasAnswers, hasEnded, lastVotes, movedTo, pollOf, readPoll, tally, voteOf, whatIsMissing, type Poll } from './poll';

const ID = 'f'.repeat(64);
const NOW = 1_800_000_000;
const poll: Poll = { answers: [{ id: 'y', label: 'Yes' }, { id: 'n', label: 'No' }], multiple: false, relays: [] };
let count = 0;
const vote = (who: string, chosen: string[], at = NOW - 10, more = {}) => ({ id: String(++count).padStart(64, '0'), pubkey: who, created_at: at, ...voteOf(ID, chosen), ...more });
const result = (votes: ReturnType<typeof vote>[], p = poll, among?: Set<string>) => {
  const { people, counts } = tally(lastVotes(ID, p, votes, NOW), p, among);
  return [people, ...counts.values()];
};

describe('readPoll', () => {
  const tags = [['option', 'a1', 'Yay'], ['option', 'b2', ' Nay '], ['option', 'a1', 'again'], ['relay', 'wss://a.test/'], ['relay', 'ws://b.test'], ['relay', 'wss://localhost'], ['endsAt', '1720000000']];
  it('reads the example of NIP-88', () => {
    expect(readPoll({ kind: 1068, tags })).toEqual({
      answers: [{ id: 'a1', label: 'Yay' }, { id: 'b2', label: 'Nay' }], multiple: false, endsAt: 1720000000, relays: ['wss://a.test'],
    });
    expect(readPoll({ kind: 1068, tags: [...tags, ['polltype', 'multiplechoice']] })?.multiple).toBe(true);
  });
  it('is not one without answers or of another kind', () => {
    expect(readPoll({ kind: 1068, tags: [['endsAt', 'x']] })).toBeNull();
    expect(readPoll({ kind: 1, tags })).toBeNull();
  });
  it('asks a few relays at most', () => {
    const many = Array.from({ length: 50 }, (_, i) => ['relay', `wss://r${i}.test`]);
    expect(readPoll({ kind: 1068, tags: [...tags, ...many] })!.relays).toHaveLength(6);
  });
});

describe('counting', () => {
  it('counts one vote for each account, the last one', () => {
    expect(result([vote('a', ['y'], NOW - 20), vote('a', ['n'], NOW - 10), vote('b', ['y'])])).toEqual([2, 1, 1]);
  });
  it('leaves out votes after the end, from the future, for other posts and for unknown answers', () => {
    const ends = { ...poll, endsAt: NOW - 100 };
    expect(result([vote('a', ['y'], NOW - 200), vote('a', ['n'], NOW - 50)], ends)).toEqual([1, 1, 0]);
    expect(result([vote('a', ['y'], NOW - 200), vote('a', ['n'], NOW + 9999)])).toEqual([1, 1, 0]);
    expect(result([vote('a', ['x']), vote('b', []), vote('c', ['y'], NOW - 1, { tags: [['e', 'other'], ['response', 'y']] }), vote('d', ['y'], NOW - 1, { kind: 1 })])).toEqual([0, 0, 0]);
  });
  it('takes only the first answer, unless several are allowed', () => {
    expect(result([vote('a', ['y', 'n'])])).toEqual([1, 1, 0]);
    expect(result([vote('a', ['y', 'n', 'y'])], { ...poll, multiple: true })).toEqual([1, 1, 1]);
    expect(chosenIn(voteOf(ID, ['x', 'y']), poll)).toEqual([]);
  });
  it('counts only some accounts when asked', () => {
    expect(result([vote('a', ['y']), vote('b', ['n'])], poll, new Set(['b']))).toEqual([1, 0, 1]);
  });
  it('knows when it is over', () => {
    expect([hasEnded(poll, NOW), hasEnded({ ...poll, endsAt: NOW }, NOW), hasEnded({ ...poll, endsAt: NOW + 1 }, NOW)]).toEqual([false, true, false]);
  });
});

describe('a new poll', () => {
  const made = { answers: ['Yes', ' No ', ''], multiple: true, lasts: 3600 };
  it('says what is missing', () => {
    expect(whatIsMissing('', made)).toContain('question');
    expect(whatIsMissing('Well?', EMPTY_POLL)).toContain('two answers');
    expect(whatIsMissing('Well?', { ...made, answers: ['Yes', 'yes '] })).toContain('the same');
    expect(whatIsMissing('Well?', made)).toBe('');
    expect([hasAnswers(null), hasAnswers(EMPTY_POLL), hasAnswers(made)]).toEqual([false, false, true]);
  });
  it('is read back as it was written', () => {
    const post = pollOf('Well?', made, ['wss://a.test', 'ws://192.168.1.2'], NOW, [['t', 'x']]);
    expect(post).toMatchObject({ kind: 1068, content: 'Well?' });
    const read = readPoll(post)!;
    expect(read.answers.map(a => a.label)).toEqual(['Yes', 'No']);
    expect(read).toMatchObject({ multiple: true, endsAt: NOW + 3600, relays: ['wss://a.test'] });
    for (const { id } of read.answers) expect(/^[a-z0-9]{9}$/.test(id)).toBe(true);
    expect(post.tags.at(-1)).toEqual(['t', 'x']);
    expect(readPoll(pollOf('Well?', { ...made, lasts: null }, [], NOW))!.endsAt).toBeUndefined();
  });
  it('stays open for as long when it goes out at another time', () => {
    const post = { ...pollOf('Well?', made, [], NOW), created_at: NOW };
    expect(readPoll(movedTo(post, NOW + 500))!.endsAt).toBe(NOW + 500 + 3600);
    expect(movedTo({ kind: 1, content: 'x', tags: [['endsAt', '5']], created_at: NOW }, 0)).toEqual({ kind: 1, content: 'x', tags: [['endsAt', '5']] });
  });
});
