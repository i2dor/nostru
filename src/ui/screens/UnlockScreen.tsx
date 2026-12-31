import { useState, useCallback, useEffect } from 'react';
import { IconKey, IconPlus, IconDownload, IconDeviceMobile, IconChevronDown, IconChevronUp } from '@tabler/icons-react';
import { useAccount } from '../context/AccountContext';
import { encodePubkey, truncateNpub, parsePrivkey, derivePubkey, verifyAndReimport } from '../../core/keys';
import type { Account } from '../../core/store';
import { PasswordInput } from '../components/PasswordInput';
import { CreateAccountFlow } from '../components/account-flows/CreateAccountFlow';
import { ImportKeyFlow } from '../components/account-flows/ImportKeyFlow';
import { ConnectSignerFlow } from '../components/account-flows/ConnectSignerFlow';

// Forgot password: verifies the user's nsec matches the locked account, then re-imports with new password.
function ForgotPasswordFlow({ lockedPubkey, onBack }: { lockedPubkey: string; onBack: () => void }) {
  const { restoreAccount } = useAccount();
  const [nsecInput, setNsecInput] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [verified, setVerified] = useState(false);

  const handleVerify = useCallback(() => {
    setError('');
    const trimmed = nsecInput.trim();
    if (!trimmed) { setError('Paste your nsec'); return; }
    try {
      const privkey = parsePrivkey(trimmed);
      const derived = derivePubkey(privkey);
      if (derived !== lockedPubkey) {
        setError('This key does not match the account. Paste the nsec for this account.');
        return;
      }
      setVerified(true);
    } catch {
      setError('Invalid key format. Paste your nsec1... key.');
    }
  }, [nsecInput, lockedPubkey]);

  const handleChange = useCallback(async () => {
    if (password.length < 8) { setError('Password must be at least 8 characters'); return; }
    if (password !== confirm) { setError('Passwords do not match'); return; }
    setError('');
    setBusy(true);
    try {
      const result = verifyAndReimport(nsecInput, lockedPubkey, password);
      await restoreAccount(result.pubkey, result.ncryptsec, result.privkey);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed');
      setBusy(false);
    }
  }, [restoreAccount, nsecInput, lockedPubkey, password, confirm]);

  const handleKeyDown = useCallback((e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') void handleChange();
  }, [handleChange]);

  return (
    <div className="flex flex-col h-full items-center justify-center px-6 py-8">
      <div className="w-full max-w-sm space-y-6">
        <div className="flex items-center gap-3">
          <button onClick={onBack} className="text-xs text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300">
            &larr; Back
          </button>
          <h1 className="text-sm font-medium">Forgot password</h1>
        </div>
        <p className="text-xs text-zinc-500">
          There is no password recovery without your secret key (nsec).
          Paste your nsec below to set a new password. Other account data is preserved.
        </p>
        {!verified ? (
          <div className="space-y-3">
            <div className="space-y-1">
              <label className="text-xs text-zinc-500">Secret key (nsec)</label>
              <textarea
                value={nsecInput}
                onChange={e => setNsecInput(e.target.value)}
                placeholder="nsec1..."
                spellCheck={false}
                autoComplete="off"
                rows={3}
                className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-transparent text-xs font-mono outline-none focus:ring-2 focus:ring-accent/40 resize-none"
              />
            </div>
            {error && <p className="text-xs text-red-500">{error}</p>}
            <button
              onClick={handleVerify}
              className="w-full py-2 rounded-lg bg-accent text-white text-sm font-medium hover:bg-accent/90 transition-colors"
            >
              Verify key
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-xs text-green-600 dark:text-green-400">Key verified. Set a new password below.</p>
            <PasswordInput
              label="New password"
              value={password}
              onChange={setPassword}
              placeholder="Min. 8 characters"
              onKeyDown={handleKeyDown}
            />
            <PasswordInput
              label="Confirm password"
              value={confirm}
              onChange={setConfirm}
              onKeyDown={handleKeyDown}
            />
            {error && <p className="text-xs text-red-500">{error}</p>}
            <button
              onClick={handleChange}
              disabled={busy}
              className="w-full py-2 rounded-lg bg-accent text-white text-sm font-medium hover:bg-accent/90 disabled:opacity-50 transition-colors"
            >
              {busy ? 'Encrypting key...' : 'Set new password'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function UnlockView({
  account,
  otherAccounts,
  onCreateNew,
  onImport,
  onSigner,
  onForgotPassword,
  onSwitchAccount,
}: {
  account: Account;
  otherAccounts: Account[];
  onCreateNew: () => void;
  onImport: () => void;
  onSigner: () => void;
  onForgotPassword: () => void;
  onSwitchAccount: (pubkey: string) => void;
}) {
  const { unlock, accountNames } = useAccount();
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [showOthers, setShowOthers] = useState(false);

  const npub = encodePubkey(account.pubkey);

  const handleUnlock = useCallback(async () => {
    if (!password) return;
    setError('');
    setBusy(true);
    try {
      await unlock(password);
    } catch (e) {
      setError(e instanceof Error && e.message === 'invalid tag' ? 'Wrong password' : 'Failed to unlock - try again');
      setBusy(false);
    }
  }, [unlock, password]);

  const handleKeyDown = useCallback((e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') void handleUnlock();
  }, [handleUnlock]);

  return (
    <div className="flex flex-col h-full items-center justify-center px-6 py-8">
      <div className="w-full max-w-sm space-y-5">
        <div className="text-center space-y-1">
          <div className="flex justify-center">
            <IconKey size={28} className="text-accent" />
          </div>
          <h2 className="text-base font-medium">Nostru is locked</h2>
          <p className="text-xs text-zinc-500 font-mono">{truncateNpub(npub)}</p>
        </div>

        <div className="space-y-2">
          <PasswordInput
            label="Password"
            value={password}
            onChange={setPassword}
            placeholder="Your password"
            onKeyDown={handleKeyDown}
            autoFocus
          />
          {error && <p className="text-xs text-red-500">{error}</p>}
        </div>

        <button
          onClick={handleUnlock}
          disabled={busy || !password}
          className="w-full py-2.5 rounded-lg bg-accent text-white text-sm font-medium hover:bg-accent/90 disabled:opacity-50 transition-colors"
        >
          {busy ? 'Unlocking...' : 'Unlock'}
        </button>

        <div className="flex gap-2">
          <button
            onClick={onCreateNew}
            className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs text-zinc-600 dark:text-zinc-400 hover:border-accent hover:text-accent transition-colors"
          >
            <IconPlus size={13} /> Create new account
          </button>
          <button
            onClick={onImport}
            className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs text-zinc-600 dark:text-zinc-400 hover:border-accent hover:text-accent transition-colors"
          >
            <IconDownload size={13} /> Import key
          </button>
        </div>
        <button
          onClick={onSigner}
          className="flex w-full items-center justify-center gap-1.5 text-xs text-zinc-500 hover:text-accent"
        >
          <IconDeviceMobile size={13} /> {account.remote ? 'Connect the signer app again' : 'Use a signer app'}
        </button>

        {otherAccounts.length > 0 && (
          <div>
            <button
              onClick={() => setShowOthers(s => !s)}
              className="flex items-center gap-1 text-xs text-zinc-500 hover:text-zinc-700 dark:hover:text-zinc-300 w-full"
            >
              {showOthers ? <IconChevronUp size={13} /> : <IconChevronDown size={13} />}
              Other accounts ({otherAccounts.length})
            </button>
            {showOthers && (
              <ul className="mt-2 space-y-1">
                {otherAccounts.map(acc => (
                  <li key={acc.pubkey}>
                    <button
                      onClick={() => onSwitchAccount(acc.pubkey)}
                      className="w-full text-left px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 hover:border-accent text-xs text-zinc-600 dark:text-zinc-400 transition-colors"
                    >
                      {accountNames[acc.pubkey] && <span className="font-medium mr-1">{accountNames[acc.pubkey]}</span>}
                      <span className="font-mono">{truncateNpub(encodePubkey(acc.pubkey))}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {/* With a signer app a new connection replaces a forgotten password */}
        <button
          onClick={account.remote ? onSigner : onForgotPassword}
          className="text-xs text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300 w-full text-center"
        >
          Forgot password?
        </button>
      </div>
    </div>
  );
}

export function UnlockScreen() {
  const { session, switchAccount } = useAccount();
  const [view, setView] = useState<'unlock' | 'create' | 'import' | 'signer' | 'forgot'>('unlock');

  const activePubkey = session.status === 'locked' ? session.account.pubkey : null;
  useEffect(() => {
    setView('unlock');
  }, [activePubkey]);

  if (session.status !== 'locked') return null;

  const otherAccounts = session.allAccounts.filter(a => a.pubkey !== session.account.pubkey);

  if (view === 'create') return <CreateAccountFlow onBack={() => setView('unlock')} />;
  if (view === 'import') return <ImportKeyFlow onBack={() => setView('unlock')} />;
  if (view === 'signer') return <ConnectSignerFlow onBack={() => setView('unlock')} />;
  if (view === 'forgot') return <ForgotPasswordFlow lockedPubkey={session.account.pubkey} onBack={() => setView('unlock')} />;

  return (
    <UnlockView
      key={session.account.pubkey}
      account={session.account}
      otherAccounts={otherAccounts}
      onCreateNew={() => setView('create')}
      onImport={() => setView('import')}
      onSigner={() => setView('signer')}
      onForgotPassword={() => setView('forgot')}
      onSwitchAccount={async (pubkey) => {
        await switchAccount(pubkey);
      }}
    />
  );
}
