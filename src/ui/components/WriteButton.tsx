import { IconFeather } from '@tabler/icons-react';
import type { WritingState } from './Composer';

// Where the menu stands at the side it is the last thing in it. Otherwise it stands next to the page when there is room,
// and over its corner when there is none.
const PLACES = {
  menu: 'mt-4 w-full gap-2 px-4 py-2.5 text-sm',
  icon: 'mt-3 h-9 w-9',
  corner: 'absolute bottom-5 right-5 z-30 h-14 w-14 shadow-lg shadow-accent/40',
  outside: 'absolute bottom-5 left-full z-30 ml-5 h-14 w-14 shadow-lg shadow-accent/40',
};

const TITLES: Record<WritingState, string> = {
  nothing: 'Write a post',
  begun: 'Write a post. You have one begun.',
  missed: 'Write a post. One that waited for its hour did not go out.',
};

export function WriteButton({ state, place, onPress }: { state: WritingState; place: keyof typeof PLACES; onPress: () => void }) {
  const round = place === 'corner' || place === 'outside';
  return (
    <button type="button" data-find-ignore onClick={onPress} title={TITLES[state]} aria-label={TITLES[state]}
      className={`${round ? '' : 'relative '}flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-accent to-accent/80 font-semibold text-white transition hover:brightness-110 active:scale-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${PLACES[place]}`}>
      <IconFeather size={round ? 26 : 18} />
      {place === 'menu' && 'New post'}
      {state !== 'nothing' && <span className={`absolute rounded-full border-2 border-white dark:border-zinc-950 ${round ? 'right-0 top-0 h-4 w-4' : '-right-0.5 -top-0.5 h-3 w-3'} ${state === 'missed' ? 'bg-red-600' : 'bg-amber-400'}`} />}
    </button>
  );
}
