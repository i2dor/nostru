import { useState } from 'react';
import { useProfile } from '../feed/hooks';
import type { Colour } from './colours';

// The picture of someone in a group, with a ring in their colour. Without trust only letters: asking for the picture of
// a stranger would tell its server that the message was seen.
export function GroupFace({ pubkey, name, colour, trusted, onOpen }: { pubkey: string; name: string; colour: Colour; trusted: boolean; onOpen: () => void }) {
  const picture = useProfile(pubkey, false, true)?.picture;
  const [failed, setFailed] = useState('');
  const cls = `h-6 w-6 shrink-0 overflow-hidden rounded-full ring-2 ${colour.ring}`;
  return (
    <button type="button" onClick={onOpen} title={name} aria-label={`Profile of ${name}`} className={cls}>
      {trusted && picture && failed !== picture
        ? <img src={picture} alt="" loading="lazy" decoding="async" onError={() => setFailed(picture)} className="h-full w-full object-cover" />
        : <span className={`flex h-full w-full items-center justify-center text-[10px] font-medium ${colour.bubble} ${colour.name}`}>{name.slice(0, 2).toUpperCase()}</span>}
    </button>
  );
}
