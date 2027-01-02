import { describe, expect, it } from 'vitest';
import { OFFICIAL } from './feed/maker';
import { FEEDBACK, feedbackText, GET_IT, pollToShow, SHARE_TEXT, versionsIn } from './support';

const [first, , nips] = FEEDBACK.idea.questions;

describe('what people tell the makers', () => {
  it('puts each answer under its question, and leaves out what was not answered', () => {
    expect(feedbackText('idea', { [first]: ' A map. ', [nips]: 'NIP-52', other: 'x' })).toBe(`Feedback for Nostru: an idea\n\n${first}\nA map.\n\n${nips}\nNIP-52`);
    expect(feedbackText('thanks', { [FEEDBACK.thanks.questions[0]]: 'The notes' }, 'Nostru 1')).toContain('The notes\n\nNostru 1');
  });

  it('is nothing without an answer, even with the versions', () => {
    expect(feedbackText('problem', { [FEEDBACK.problem.questions[0]]: '  ', [first]: 'for another kind' }, 'Nostru 1')).toBe('');
  });

  it('names only the versions and the system, not the rest of what Chrome says', () => {
    const mac = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36';
    expect(versionsIn('0.1.61', mac)).toBe('Nostru 0.1.61, Chrome 143, macOS');
    expect(versionsIn('0.1.61', 'Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) Chrome/143.0.0.0')).toBe('Nostru 0.1.61, Chrome 143, ChromeOS');
    expect(versionsIn('0.1.61', '')).toBe('Nostru 0.1.61');
  });
});

describe('the link for others', () => {
  it('is a plain address, and stands at the end of the post', () => {
    for (const { url } of GET_IT) expect(new URL(url).search + new URL(url).hash).toBe('');
    expect(SHARE_TEXT.endsWith(GET_IT[0].url)).toBe(true);
  });
});

describe('the poll on that page', () => {
  const now = 2_000_000_000;
  const poll = (id: string, at: number, endsAt?: number, pubkey = OFFICIAL, kind = 1068) =>
    ({ id, pubkey, kind, created_at: at, tags: [['option', 'a', 'Yes'], ['option', 'b', 'No'], ...(endsAt ? [['endsAt', String(endsAt)]] : [])] });

  it('is the newest open one of the account of Nostru alone', () => {
    const polls = [poll('old', now - 500), poll('new', now - 100, now + 50), poll('ended', now - 20, now - 10), poll('other', now - 1, undefined, 'f'.repeat(64)), poll('note', now - 1, undefined, OFFICIAL, 1), poll('ahead', now + 9000)];
    expect(pollToShow(polls, now)?.id).toBe('new');
  });

  it('stays for two weeks after its end when there is no other', () => {
    expect(pollToShow([poll('a', now - 99, now - 13 * 86400)], now)?.id).toBe('a');
    expect(pollToShow([poll('a', now - 99, now - 15 * 86400)], now)).toBeNull();
    expect(pollToShow([], now)).toBeNull();
  });
});
