import { useEffect, useState } from 'react';
import { needsOldPassword } from '../../context/AccountContext';

// Shown before an account that is already here gets another key
export function OldPasswordHint({ pubkey }: { pubkey: string | null }) {
  const [needed, setNeeded] = useState<string | null>(null);
  useEffect(() => {
    if (!pubkey) return;
    let gone = false;
    needsOldPassword(pubkey).then(yes => { if (!gone && yes) setNeeded(pubkey); }).catch(() => { /* then there is nothing to say */ });
    return () => { gone = true; };
  }, [pubkey]);
  if (!pubkey || needed !== pubkey) return null;
  return (
    <p className="text-xs leading-relaxed text-amber-600 dark:text-amber-400">
      This account is already here. Type the <strong>password it has now</strong> to keep your drafts, the copy of your notes and your wallet link.
      With another password they cannot be opened any more.
    </p>
  );
}
