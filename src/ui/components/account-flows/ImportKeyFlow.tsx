import { useState, useCallback } from 'react';
import { OldPasswordError, useAccount } from '../../context/AccountContext';
import { PasswordInput } from '../PasswordInput';
import { derivePubkey, parsePrivkey } from '../../../core/keys';
import { OldPasswordHint } from './OldPasswordHint';

function pubkeyOf(input: string): string | null {
  try { return derivePubkey(parsePrivkey(input)); } catch { return null; } // not a whole key yet
}

export function ImportKeyFlow({ onBack }: { onBack?: () => void }) {
  const { importKey } = useAccount();
  const [input, setInput] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [oldKept, setOldKept] = useState(false); // what is here already stays closed with this password

  const isNcryptsecInput = input.trim().startsWith('ncryptsec1');

  const handleImport = useCallback(async (withoutOld = false) => {
    setOldKept(false);
    if (!input.trim()) { setError('Paste your nsec, hex key, or ncryptsec'); return; }
    if (!isNcryptsecInput) {
      if (password.length < 8) { setError('Password must be at least 8 characters'); return; }
      if (password !== confirm) { setError('Passwords do not match'); return; }
    } else {
      if (!password) { setError('Enter your ncryptsec password to verify it'); return; }
    }
    setError('');
    setBusy(true);
    try {
      await importKey(input, password, withoutOld);
    } catch (e) {
      if (e instanceof OldPasswordError) setOldKept(true);
      else setError(e instanceof Error ? e.message : 'Import failed - check your key and password');
      setBusy(false);
    }
  }, [importKey, input, password, confirm, isNcryptsecInput]);

  const form = (
    <div className="space-y-3">
      <div className="space-y-1">
        <label className="text-xs text-zinc-500">Secret key</label>
        <textarea
          value={input}
          onChange={e => setInput(e.target.value)}
          placeholder="nsec1... or ncryptsec1... or 64-char hex"
          spellCheck={false}
          autoComplete="off"
          rows={3}
          className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-transparent text-xs font-mono outline-none focus:ring-2 focus:ring-accent/40 resize-none"
        />
      </div>
      <OldPasswordHint pubkey={pubkeyOf(input)} />
      <PasswordInput
        label={isNcryptsecInput ? 'ncryptsec password' : 'New password'}
        value={password}
        onChange={setPassword}
        placeholder={isNcryptsecInput ? 'Password to decrypt' : 'Min. 8 characters'}
      />
      {!isNcryptsecInput && (
        <PasswordInput label="Confirm password" value={confirm} onChange={setConfirm} />
      )}
      {error && <p className="text-xs text-red-500">{error}</p>}
      {oldKept && (
        <div role="alert" className="space-y-2 rounded-lg border border-amber-300 p-3 text-xs leading-relaxed text-zinc-600 dark:border-amber-800 dark:text-zinc-300">
          <p>This account is already here, and this password does not open its drafts, the copy of its notes and its wallet link. To keep them, first open the account with the password that it has now. Then import the key.</p>
          <button type="button" disabled={busy} onClick={() => void handleImport(true)} className="text-red-500 hover:underline">Import without them</button>
        </div>
      )}
      <button
        onClick={() => void handleImport()}
        disabled={busy}
        className="w-full py-2 rounded-lg bg-accent text-white text-sm font-medium hover:bg-accent/90 disabled:opacity-50 transition-colors"
      >
        {busy ? 'Importing...' : 'Import account'}
      </button>
    </div>
  );

  if (!onBack) return form;

  return (
    <div className="flex flex-col h-full items-center justify-center px-6 py-8">
      <div className="w-full max-w-sm space-y-6">
        <div className="flex items-center gap-3">
          <button onClick={onBack} className="text-xs text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300">
            &larr; Back
          </button>
          <h1 className="text-sm font-medium">Import key</h1>
        </div>
        {form}
      </div>
    </div>
  );
}
