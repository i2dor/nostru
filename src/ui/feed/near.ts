import { createContext, useEffect, useState, type RefObject } from 'react';

// Cards further down than this wait with what they ask for: likes, quoted posts, the check of an address
const MARGIN = '900px 0px';

interface Watch { observer: IntersectionObserver; tells: Map<Element, () => void> }
const watches = new WeakMap<Element | Document, Watch>();

function watchIn(root: Element | null): Watch {
  const key = root ?? document;
  const known = watches.get(key);
  if (known) return known;
  const tells = new Map<Element, () => void>();
  const observer = new IntersectionObserver(entries => {
    for (const { target, isIntersecting } of entries) if (isIntersecting) tells.get(target)?.();
  }, { root, rootMargin: MARGIN });
  const made = { observer, tells };
  watches.set(key, made);
  return made;
}

// Whether the reader is, or was, close to it
export function useNear(ref: RefObject<Element | null>): boolean {
  const [near, setNear] = useState(false);
  useEffect(() => {
    const card = ref.current;
    if (near) return;
    if (!card) { setNear(true); return; }
    const { observer, tells } = watchIn(card.closest('.overflow-y-auto'));
    tells.set(card, () => setNear(true));
    observer.observe(card);
    return () => { tells.delete(card); observer.unobserve(card); };
  }, [ref, near]);
  return near;
}

// For what stands inside a card
export const NearContext = createContext(true);

// Whether this stands in a private message. Then only the user's own relays are asked about what it shows, at every depth.
export const PrivateContext = createContext(false);
