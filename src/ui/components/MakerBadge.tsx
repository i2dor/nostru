import { isMaker } from '../../core/feed/maker';

const WHO = 'Maker of Nostru';

// The badge of the one account that makes Nostru, in the colors of its icon. Each part draws nothing for anyone else.

// Around a picture. Its parent is as large as the picture and has a position.
export function MakerRing({ pubkey }: { pubkey: string }) {
  if (!isMaker(pubkey)) return null;
  return (
    <svg viewBox="0 0 100 100" aria-hidden className="pointer-events-none absolute -inset-1 h-[calc(100%+0.5rem)] w-[calc(100%+0.5rem)] max-w-none">
      <path d="M50 2.5a47.5 47.5 0 0 0 0 95" fill="none" strokeWidth="5" className="stroke-indigo-700 dark:stroke-indigo-400" />
      <path d="M50 2.5a47.5 47.5 0 0 1 0 95" fill="none" strokeWidth="5" className="stroke-orange-500" />
      <circle cx="84" cy="84" r="16" strokeWidth="3" className="fill-orange-500 stroke-white dark:stroke-zinc-950" />
      <path d="M86.5 72 76 86h7l-3 11 11.5-14h-7z" fill="#fff" />
    </svg>
  );
}

// Beside a name, in place of the check mark
export function MakerMark({ pubkey, size = 14 }: { pubkey: string; size?: number }) {
  if (!isMaker(pubkey)) return null;
  return (
    <svg viewBox="0 0 128 128" width={size} height={size} role="img" aria-label={WHO} className="shrink-0">
      <title>{WHO}</title>
      <rect width="128" height="128" rx="28" className="fill-indigo-700 dark:fill-indigo-500" />
      <path d="M24 27a3 3 0 0 1 3-3h37l20 40V27a3 3 0 0 1 3-3h14a3 3 0 0 1 3 3v74a3 3 0 0 1-3 3H84L44 24v77a3 3 0 0 1-3 3H27a3 3 0 0 1-3-3z" fill="#fff" />
      <circle cx="100" cy="100" r="28" className="fill-orange-500" />
    </svg>
  );
}

// On the profile
export function MakerPill({ pubkey }: { pubkey: string }) {
  if (!isMaker(pubkey)) return null;
  return (
    <span title={WHO} className="inline-flex shrink-0 overflow-hidden rounded-full bg-indigo-700 text-[11px] font-semibold leading-5 text-white">
      <span className="px-2">Maker</span>
      <span className="bg-indigo-950 px-1.5">#0</span>
    </span>
  );
}
