import { createContext, useMemo, useSyncExternalStore } from 'react';
import { hiddenBy, NO_RULES, readRules, type FeedRules, type Judged } from '../../core/feed/rules';
import { FEED_RULES_KEY, getFeedRules } from '../../core/store/feedRules';
import { useAccount } from '../context/AccountContext';
import { useBlocks, useMutes } from './hooks';

// Read once for all the posts on the screen
let rules: FeedRules = NO_RULES;
const watchers = new Set<() => void>();

function set(next: FeedRules) {
  rules = next;
  for (const tell of watchers) tell();
}

function onChange(changes: Record<string, chrome.storage.StorageChange>) {
  if (FEED_RULES_KEY in changes) set(readRules(changes[FEED_RULES_KEY].newValue));
}

function watch(tell: () => void): () => void {
  if (watchers.size === 0) {
    chrome.storage.local.onChanged.addListener(onChange);
    void getFeedRules().then(set);
  }
  watchers.add(tell);
  return () => {
    watchers.delete(tell);
    if (watchers.size === 0) chrome.storage.local.onChanged.removeListener(onChange);
  };
}

export function useFeedRules(): FeedRules {
  return useSyncExternalStore(watch, () => rules);
}

export type Hides = (event: Judged) => boolean;

// Set around a feed. A repost learns by it whether the post that it had to fetch stays out.
export const HidesContext = createContext<Hides | null>(null);

// Whether a feed leaves a post out: blocked and muted people, hidden words, sensitive posts.
// sorts: also the kinds of posts that are switched off for Following and Global
export function useHides(sorts = false): Hides {
  const { session } = useAccount();
  const me = session.status === 'unlocked' ? session.account.pubkey : '';
  const blocks = useBlocks();
  const mutes = useMutes();
  const now = useFeedRules();
  return useMemo(() => hiddenBy(now, me, pk => blocks.has(pk) || mutes.has(pk), sorts), [now, me, blocks, mutes, sorts]);
}
