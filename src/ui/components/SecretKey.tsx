import { useEffect, useRef, useState } from 'react';
import { IconCheck, IconCopy, IconEye, IconEyeOff } from '@tabler/icons-react';
import { Button } from './parts';

// The secret key of a new account. Covered, so that it does not get into a screenshot or a shared screen by accident.
export function SecretKey({ nsec }: { nsec: string }) {
  const [shown, setShown] = useState(false);
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(timer.current), []);
  const copy = () => {
    navigator.clipboard.writeText(nsec).then(() => {
      setCopied(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 2000);
    }).catch(() => setShown(true)); // the browser did not allow it, so it can be marked by hand
  };
  return (
    <div className="space-y-2">
      <span className="text-xs text-zinc-400 uppercase tracking-wide">Secret key (nsec) - keep private</span>
      <p className={`font-mono text-xs break-all text-red-500 ${shown ? 'select-all' : 'select-none'}`}>{shown ? nsec : `nsec1${'•'.repeat(24)}`}</p>
      <div className="flex gap-2">
        <Button onClick={() => setShown(s => !s)} aria-pressed={shown}>{shown ? <><IconEyeOff size={13} /> Hide</> : <><IconEye size={13} /> Show</>}</Button>
        <Button onClick={copy}>{copied ? <><IconCheck size={13} className="text-green-500" /> Copied</> : <><IconCopy size={13} /> Copy</>}</Button>
      </div>
      <p className="text-xs text-zinc-400">Keep it in a password manager or on paper, never in a picture. Once it is there, copy something else, so that it does not stay in the clipboard.</p>
    </div>
  );
}
