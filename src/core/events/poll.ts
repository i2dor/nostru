import { safeRelay } from '../relays/safe';
import type { Post } from './publish';

// Polls (NIP-88): a question with its answers, and one vote for each account. Votes are public, like likes.
export const POLL_KIND = 1068;
export const VOTE_KIND = 1018;
export const MIN_ANSWERS = 2;
export const MAX_ANSWERS = 10;
const MAX_SHOWN = 50;    // of a poll that somebody else made
const LONGEST = 300;     // characters of an answer
const MAX_RELAYS = 6;    // each one is a connection more
const CLOCKS_DIFFER = 600;

type PollEvent = { id: string; pubkey: string; kind?: number; created_at?: number; tags: string[][] };
type VoteEvent = PollEvent;

export interface Answer { id: string; label: string }
export interface Poll { answers: Answer[]; multiple: boolean; endsAt?: number; relays: string[] }

export function readPoll(event: Pick<PollEvent, 'kind' | 'tags'>): Poll | null {
  if (event.kind !== POLL_KIND) return null;
  const answers = new Map<string, string>();
  for (const [name, id, label] of event.tags) {
    if (name === 'option' && id && !answers.has(id) && answers.size < MAX_SHOWN) answers.set(id, label?.trim().slice(0, LONGEST) || id);
  }
  if (answers.size === 0) return null;
  const first = (name: string) => event.tags.find(t => t[0] === name)?.[1];
  const endsAt = Number(first('endsAt'));
  const relays = event.tags.flatMap(t => (t[0] === 'relay' && t[1] && safeRelay(t[1])) || []);
  return {
    answers: Array.from(answers, ([id, label]) => ({ id, label })),
    multiple: first('polltype') === 'multiplechoice',
    ...(endsAt > 0 ? { endsAt } : {}),
    relays: Array.from(new Set(relays)).slice(0, MAX_RELAYS),
  };
}

export const hasEnded = (poll: Poll, now: number) => poll.endsAt !== undefined && poll.endsAt <= now;

// The vote that counts for each account: its last one before the poll ended
export function lastVotes<T extends VoteEvent>(pollId: string, poll: Poll, votes: T[], now: number): Map<string, T> {
  const last = new Map<string, T>();
  for (const vote of votes) {
    const at = vote.created_at ?? 0;
    if (vote.kind !== VOTE_KIND || !vote.tags.some(t => t[0] === 'e' && t[1] === pollId)) continue;
    if (at > (poll.endsAt ?? now + CLOCKS_DIFFER) || at > now + CLOCKS_DIFFER) continue;
    const before = last.get(vote.pubkey);
    if (!before || at > (before.created_at ?? 0) || (at === before.created_at && vote.id < before.id)) last.set(vote.pubkey, vote);
  }
  return last;
}

// The answers that a vote names. Of a poll with one answer only the first counts.
export function chosenIn(vote: { tags: string[][] }, poll: Poll): string[] {
  const given = vote.tags.flatMap(t => (t[0] === 'response' && t[1] ? [t[1]] : []));
  const known = new Set(poll.answers.map(a => a.id));
  return (poll.multiple ? Array.from(new Set(given)) : given.slice(0, 1)).filter(id => known.has(id));
}

export interface Tally { people: number; counts: Map<string, number> }

// among: count only these accounts
export function tally(last: Map<string, VoteEvent>, poll: Poll, among?: ReadonlySet<string>): Tally {
  const counts = new Map(poll.answers.map(a => [a.id, 0]));
  let people = 0;
  for (const [pubkey, vote] of last) {
    const chosen = chosenIn(vote, poll);
    if (chosen.length === 0 || (among && !among.has(pubkey))) continue;
    people++;
    for (const id of chosen) counts.set(id, counts.get(id)! + 1);
  }
  return { people, counts };
}

export const voteOf = (pollId: string, chosen: string[]): Post =>
  ({ kind: VOTE_KIND, content: '', tags: [['e', pollId], ...chosen.map(id => ['response', id])] });

// --- a poll that the user makes ---

export interface NewPoll { answers: string[]; multiple: boolean; lasts: number | null } // seconds from when it is posted

export const EMPTY_POLL: NewPoll = { answers: ['', ''], multiple: false, lasts: 3 * 24 * 3600 };

export const hasAnswers = (poll: NewPoll | null | undefined) => !!poll?.answers.some(a => a.trim());

// Why it cannot go out yet. Empty when it can.
export function whatIsMissing(question: string, poll: NewPoll): string {
  const answers = poll.answers.map(a => a.trim()).filter(Boolean);
  if (!question.trim()) return 'Write the question first.';
  if (answers.length < MIN_ANSWERS) return 'A poll needs at least two answers.';
  if (new Set(answers.map(a => a.toLowerCase())).size < answers.length) return 'Two answers are the same.';
  return '';
}

function newId(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(9)), n => (n % 36).toString(36)).join('');
}

// relays: where the votes are to go
export function pollOf(question: string, poll: NewPoll, relays: string[], at: number, tags: string[][] = []): Post {
  return {
    kind: POLL_KIND,
    content: question,
    tags: [
      ...poll.answers.map(a => a.trim()).filter(Boolean).map(label => ['option', newId(), label]),
      ...relays.map(safeRelay).filter(url => url !== null).slice(0, MAX_RELAYS).map(url => ['relay', url]),
      ['polltype', poll.multiple ? 'multiplechoice' : 'singlechoice'],
      ...(poll.lasts === null ? [] : [['endsAt', String(at + poll.lasts)]]),
      ...tags,
    ],
  };
}

// A post that goes out at another time than planned. A poll stays open for as long as before.
export function movedTo<T extends Post & { created_at: number }>(post: T, at: number): Post {
  const { kind, content, tags } = post;
  if (kind !== POLL_KIND) return { kind, content, tags };
  return { kind, content, tags: tags.map(t => (t[0] === 'endsAt' && Number(t[1]) > 0 ? ['endsAt', String(Number(t[1]) + at - post.created_at)] : t)) };
}
