import { useState, type ReactNode } from 'react';
import { Box } from '../components/parts';
import { Switch } from '../components/Switch';

interface SharingBoxProps {
  on: boolean;
  label: string;
  children: ReactNode; // what goes to the relays
  trouble: string | null | undefined;
  status: string;      // how things stand when nothing went wrong
  copies: number;      // how many are on the relays
  turn: (on: boolean) => Promise<void>;
  forget: () => Promise<string[]>; // gives the relays that did not answer
  className?: string;
}

// One switch for the same on every computer. Off until the user wants it, since relays then know that something is there, and when it changes.
export function SharingBox({ on, label, children, trouble, status, copies, turn, forget, className = '' }: SharingBoxProps) {
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState('');
  const work = async () => {
    setBusy(true);
    setSaid('');
    try {
      const silent = (await forget()).map(url => url.replace(/^wss:\/\//, '').replace(/\/+$/, ''));
      setSaid(silent.length ? `Your relays were asked to delete them. ${silent.join(', ')} did not answer, so a copy may still be there.` : 'Your relays were asked to delete them.');
    } catch (e) {
      setSaid(e instanceof Error ? e.message : 'That did not work. Try again.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Box className={`shrink-0 ${className}`}>
      <div className="px-3 py-2.5">
        <Switch on={on} label={label} onChange={to => { setSaid(''); turn(to).catch(() => setSaid('That could not be saved. Try again.')); }}>{children}</Switch>
      </div>
      {on && (
        <p role="status" className="px-3 py-2 text-xs text-zinc-500">
          {trouble ? <span className="text-amber-600 dark:text-amber-400">{trouble} Nostru tries again by itself.</span> : trouble === undefined ? 'Asking your relays...' : status}
        </p>
      )}
      {!on && (copies > 0 || said) && (
        <p role="status" className="px-3 py-2 text-xs text-zinc-500">
          {said || <>Your relays still have {copies === 1 ? '1 encrypted copy' : `${copies} encrypted copies`}.{' '}
            <button type="button" disabled={busy} onClick={() => void work()} className="text-accent hover:underline disabled:opacity-40">Delete {copies === 1 ? 'it' : 'them'} there</button></>}
        </p>
      )}
    </Box>
  );
}
