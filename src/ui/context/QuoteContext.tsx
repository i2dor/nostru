import { createContext, useContext } from 'react';
import type { NDKEvent } from '@nostr-dev-kit/ndk';
import type { Draft } from '../../core/store/drafts';

// Opens the box for a new post, with this post quoted in it. null where there is no such box.
export const QuoteContext = createContext<((event: NDKEvent) => void) | null>(null);

export const useQuote = () => useContext(QuoteContext);

// Opens the box for a new post with these words in it. Nothing is posted by itself.
export const WriteContext = createContext<((text: string) => void) | null>(null);

export const useWrite = () => useContext(WriteContext);

// Opens a saved draft in the box for a new post
export const DraftContext = createContext<((draft: Draft) => void) | null>(null);

export const useOpenDraft = () => useContext(DraftContext);
