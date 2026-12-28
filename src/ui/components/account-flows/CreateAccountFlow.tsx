import { useState, useCallback } from 'react';
import { generateKeypair, encodePrivkey, encodePubkey } from '../../../core/keys';
import { useAccount } from '../../context/AccountContext';
import { PasswordInput } from '../PasswordInput';

interface Preview {
  privkey: Uint8Array;
  pubkey: string;
  nsec: string;
  npub: string;
}

export function CreateAccountFlow({
  preview: externalPreview,
  onBack,
}: {
  preview?: Preview;
  onBack?: () => void;
}) {
  const { createAccount } = useAccount();
  const [step, setStep] = useState<'preview' | 'password'>('preview');
  const [preview] = useState<Preview>(() => {
    if (externalPreview) return externalPreview;
    const { privkey, pubkey } = generateKeypair();
    return { privkey, pubkey, nsec: encodePrivkey(privkey), npub: encodePubkey(pubkey) };
  });
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const handleCreate = useCallback(async () => {
    if (password.length < 8) { setError('Password must be at least 8 characters'); return; }
    if (password !== confirm) { setError('Passwords do not match'); return; }
    setError('');
    setBusy(true);
    try {
      await createAccount(preview.privkey, password);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to create account');
      setBusy(false);
    }
  }, [createAccount, preview.privkey, password, confirm]);

  const handleKeyDown = useCallback((e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') void handleCreate();
  }, [handleCreate]);

  const inner = step === 'preview' ? (
    <div className="space-y-4">
      <p className="text-xs text-zinc-500">A new keypair has been generated. Save your secret key before continuing.</p>
      <div className="space-y-3">
        <div>
          <span className="text-xs text-zinc-400 uppercase tracking-wide">Public key (npub)</span>
          <p className="font-mono text-xs break-all mt-0.5 text-zinc-700 dark:text-zinc-300">{preview.npub}</p>
        </div>
        <div>
          <span className="text-xs text-zinc-400 uppercase tracking-wide">Secret key (nsec) - keep private</span>
          <p className="font-mono text-xs break-all mt-0.5 text-red-500 select-all">{preview.nsec}</p>
        </div>
      </div>
      <button
        onClick={() => setStep('password')}
        className="w-full py-2 rounded-lg bg-accent text-white text-sm font-medium hover:bg-accent/90 transition-colors"
      >
        I saved my key - continue
      </button>
    </div>
  ) : (
    <div className="space-y-3">
      <PasswordInput label="Password" value={password} onChange={setPassword} placeholder="Min. 8 characters" onKeyDown={handleKeyDown} />
      <PasswordInput label="Confirm password" value={confirm} onChange={setConfirm} onKeyDown={handleKeyDown} />
      {error && <p className="text-xs text-red-500">{error}</p>}
      <button
        onClick={handleCreate}
        disabled={busy}
        className="w-full py-2 rounded-lg bg-accent text-white text-sm font-medium hover:bg-accent/90 disabled:opacity-50 transition-colors"
      >
        {busy ? 'Encrypting key...' : 'Create account'}
      </button>
    </div>
  );

  if (!onBack) return inner;

  return (
    <div className="flex flex-col h-full items-center justify-center px-6 py-8">
      <div className="w-full max-w-sm space-y-6">
        <div className="flex items-center gap-3">
          <button
            onClick={step === 'password' ? () => setStep('preview') : onBack}
            className="text-xs text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300"
          >
            &larr; Back
          </button>
          <h1 className="text-sm font-medium">New account</h1>
        </div>
        {inner}
      </div>
    </div>
  );
}
