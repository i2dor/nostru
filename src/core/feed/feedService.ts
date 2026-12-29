import { finalizeEvent, generateSecretKey, verifyEvent, type NostrEvent } from 'nostr-tools';
import { deliver, listen } from '../dm/socket';
import { FEED_JOB, readFeedAnswer, type FeedItems, type FeedService } from './explore';

const ANSWER_MS = 25_000;
const FEEDBACK_KIND = 7000;

export type ServiceAnswer = { status: 'feed'; items: FeedItems } | { status: 'payment' | 'error' | 'silent' };

// Asks a service for its feed. The request is signed with a key made for this one question, so neither the service
// nor the relays learn who asks. me: only for a feed made for one person, which cannot work without the public key.
// more: relays where the service itself reads. They join when they are found.
export function askFeedService(service: FeedService, relays: string[], me: string | null, more: Promise<string[]>, onAnswer: (answer: ServiceAnswer) => void): () => void {
  const key = generateSecretKey();
  const request = finalizeEvent({
    kind: FEED_JOB,
    content: '',
    tags: [
      ['p', service.pubkey],
      ['output', 'text/plain'],
      ['relays', ...relays],
      ['param', 'max_results', '100'],
      ...(me ? [['param', 'user', me]] : []),
    ],
    created_at: Math.floor(Date.now() / 1000),
  }, key);

  let over = false;
  const stops: (() => void)[] = [];
  const stop = () => {
    over = true;
    clearTimeout(timer);
    for (const end of stops) end();
  };
  const answer = (result: ServiceAnswer) => {
    if (over) return;
    stop();
    onAnswer(result);
  };
  const timer = setTimeout(() => answer({ status: 'silent' }), ANSWER_MS);

  const onEvent = (event: NostrEvent) => {
    if (event.pubkey !== service.pubkey || !event.tags.some(t => t[0] === 'e' && t[1] === request.id) || !verifyEvent(event)) return;
    if (event.kind === FEED_JOB + 1000) {
      answer({ status: 'feed', items: readFeedAnswer(event.content) });
    } else if (event.kind === FEEDBACK_KIND) {
      const status = event.tags.find(t => t[0] === 'status')?.[1];
      if (status === 'payment-required') answer({ status: 'payment' });
      if (status === 'error') answer({ status: 'error' });
    }
  };
  const filter = { kinds: [FEED_JOB + 1000, FEEDBACK_KIND], '#e': [request.id] };
  const ask = (urls: string[]) => {
    if (over || urls.length === 0) return;
    stops.push(...urls.map(url => listen(url, filter, key, { onEvent })));
    void deliver(urls, request, key);
  };
  ask(relays);
  void more.then(urls => ask(urls.filter(url => !relays.some(r => r.replace(/\/$/, '') === url))), () => { /* the first relays are enough */ });
  return stop;
}
