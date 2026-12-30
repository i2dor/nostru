import { createContext, useContext } from 'react';
import type { NDKEvent } from '@nostr-dev-kit/ndk';

// Opens the box for a new post, with this post quoted in it. null where there is no such box.
export const QuoteContext = createContext<((event: NDKEvent) => void) | null>(null);

export const useQuote = () => useContext(QuoteContext);
