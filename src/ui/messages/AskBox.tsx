import { useState } from 'react';
import { encodePubkey, truncateNpub } from '../../core/keys';
import type { Ask } from '../../core/store/groupLinks';
import { Box, Button, Row } from '../components/parts';
import { useNav } from '../context/NavContext';
import { useAddToGroup } from './groups';
import { useNames } from './names';

// Somebody has the link to a group and asks to be let in
export function AskBox({ ask: { message, room }, onNo, named }: { ask: Ask; onNo: () => void; named?: boolean }) { // named: says which group
  const { push } = useNav();
  const add = useAddToGroup();
  const everyone = [message.from, ...room.people];
  const nameOf = useNames(everyone);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const letIn = async () => {
    setBusy(true);
    setError('');
    try {
      await add(room, [message.from], nameOf);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'It did not work. Try again.');
      setBusy(false);
    }
  };
  return (
    <Box className="m-3 shrink-0">
      <Row className="bg-accent/5 text-xs">
        <p className="text-sm">
          <button type="button" onClick={() => push({ view: 'profile', pubkey: message.from })} className="font-medium hover:underline">{nameOf(message.from)}</button>{' '}
          wants to join {named ? <strong>{room.subject || room.people.map(nameOf).join(', ')}</strong> : 'this group'}
        </p>
        <p className="mt-0.5 text-zinc-400"><span className="font-mono">{truncateNpub(encodePubkey(message.from))}</span> has your link. Anyone can take any name, so be sure who it is.</p>
        <p className="mt-2 flex gap-2">
          <Button look="main" onClick={() => void letIn()} disabled={busy}>{busy ? 'Letting in...' : 'Let them in'}</Button>
          <Button onClick={onNo} disabled={busy}>No</Button>
        </p>
        {error && <p role="alert" className="mt-1 text-red-500">{error}</p>}
      </Row>
    </Box>
  );
}
