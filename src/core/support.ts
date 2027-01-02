import { hasEnded, readPoll } from './events/poll';
import { OFFICIAL } from './feed/maker';

// Where others can get Nostru. The first one stands in a post about it.
export const GET_IT = [{ name: 'GitHub', url: 'https://github.com/i2dor/nostru' }] as const;
export const SHARE_TEXT = `Nostru puts Nostr in the side panel of Chrome. Free, without ads: ${GET_IT[0].url}`;

// What people can tell those who make Nostru. It goes to the account of Nostru as a private message.
export const FEEDBACK = {
  idea: {
    name: 'An idea',
    questions: [
      'What would you like in a Nostr app that none has yet?',
      'What do you miss here that another app has?',
      'Which NIPs would you like to see here? Or do you have one to propose?',
    ],
  },
  problem: { name: 'A problem', questions: ['What did you do, and what happened?', 'What did you expect?'] },
  thanks: { name: 'Thanks', questions: ['What do you like in Nostru?'] },
} as const;

export type FeedbackKind = keyof typeof FEEDBACK;
export const FEEDBACK_KINDS = Object.keys(FEEDBACK) as FeedbackKind[];

export const MAX_ANSWER = 3000;

// The versions, for somebody who looks for the cause of a problem
export function versionsIn(nostru: string, userAgent: string): string {
  const chrome = /Chrome\/(\d+)/.exec(userAgent)?.[1];
  const system = /Windows|Mac OS X|CrOS|Linux/.exec(userAgent)?.[0];
  return [`Nostru ${nostru}`, chrome && `Chrome ${chrome}`, system && ({ 'Mac OS X': 'macOS', CrOS: 'ChromeOS' }[system] ?? system)].filter(Boolean).join(', ');
}

// Each answer under its question. '' when nothing was written.
export function feedbackText(kind: FeedbackKind, answers: Readonly<Record<string, string>>, versions = ''): string {
  const said = FEEDBACK[kind].questions.flatMap(question => {
    const answer = answers[question]?.trim().slice(0, MAX_ANSWER);
    return answer ? [`${question}\n${answer}`] : [];
  });
  return said.length ? [`Feedback for Nostru: ${FEEDBACK[kind].name.toLowerCase()}`, ...said, ...(versions ? [versions] : [])].join('\n\n') : '';
}

const SHOWN_AFTER = 14 * 24 * 3600; // seconds, so that people see how a poll ended

type Event = { id: string; pubkey: string; kind?: number; created_at?: number; tags: string[][] };

// The newest poll of the account of Nostru that is open, or else the last one that ended a short while ago
export function pollToShow<T extends Event>(events: T[], now = Math.floor(Date.now() / 1000)): T | null {
  const polls = events
    .flatMap(event => { const poll = event.pubkey === OFFICIAL && (event.created_at ?? 0) <= now + 600 && readPoll(event); return poll ? [{ event, poll }] : []; })
    .sort((a, b) => (b.event.created_at ?? 0) - (a.event.created_at ?? 0));
  const open = polls.find(({ poll }) => !hasEnded(poll, now));
  return (open ?? polls.find(({ poll }) => poll.endsAt! > now - SHOWN_AFTER))?.event ?? null;
}
