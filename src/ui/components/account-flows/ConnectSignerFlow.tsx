import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { IconDeviceMobile, IconLoader2 } from '@tabler/icons-react';
import { useAccount } from '../../context/AccountContext';
import { encodePubkey, truncateNpub } from '../../../core/keys';
import { connectWithLink, newInvitation, waitForScan, type RemoteSession } from '../../../core/remote/signer';
import { CopyButton } from '../CopyButton';
import { PasswordInput } from '../PasswordInput';
import { OldPasswordHint } from './OldPasswordHint';

const buttonClass = 'w-full py-2 rounded-lg bg-accent text-white text-sm font-medium hover:bg-accent/90 disabled:opacity-50 transition-colors';
const messageOf = (e: unknown) => (e instanceof Error ? e.message : 'The connection failed.');

export function Pair({ onConnected }: { onConnected: (session: RemoteSession) => void }) {
  const [round, setRound] = useState(0);
  const [code, setCode] = useState<{ uri: string; picture: string } | null>(null);
  const [byLink, setByLink] = useState(false);
  const [link, setLink] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (byLink) return;
    const stop = new AbortController();
    const invitation = newInvitation();
    setCode(null);
    setError('');
    QRCode.toDataURL(invitation.uri, { width: 320, margin: 2, color: { dark: '#18181b', light: '#ffffff' } })
      .then(picture => { if (!stop.signal.aborted) setCode({ uri: invitation.uri, picture }); })
      .catch(() => { if (!stop.signal.aborted) setError('The code could not be drawn.'); });
    waitForScan(invitation, stop.signal)
      .then(session => { if (!stop.signal.aborted) onConnected(session); })
      .catch((e: unknown) => { if (!stop.signal.aborted) setError(messageOf(e)); });
    return () => stop.abort();
  }, [byLink, round, onConnected]);

  const useLink = async () => {
    setBusy(true);
    setError('');
    try {
      onConnected(await connectWithLink(link));
    } catch (e) {
      setError(messageOf(e));
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <p className="text-xs leading-relaxed text-zinc-500">
        Your secret key stays in a signer app on your phone, such as Amber for Android. Nostru asks it to sign, and you approve there.
      </p>
      {byLink ? (
        <div className="space-y-2">
          <label className="block text-xs text-zinc-500">
            Link from the signer app
            <textarea
              value={link}
              onChange={e => setLink(e.target.value)}
              placeholder="bunker://..."
              spellCheck={false}
              autoComplete="off"
              rows={3}
              className="mt-1 w-full resize-none rounded-lg border border-zinc-200 dark:border-zinc-700 bg-transparent px-3 py-2 text-xs font-mono outline-none focus:ring-2 focus:ring-accent/40"
            />
          </label>
          <button type="button" onClick={() => void useLink()} disabled={busy || !link.trim()} className={buttonClass}>
            {busy ? 'Waiting for the signer app...' : 'Connect'}
          </button>
        </div>
      ) : (
        <div className="space-y-3 text-center">
          <p className="text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
            In Amber, open <strong>Add a new application</strong>, then <strong>Scan a QR Code</strong>. To see every request on the phone,{' '}
            choose <strong>Manually approve each permission</strong>. With <strong>Approve basic actions</strong> it opens your private
            messages for Nostru without asking each time.
          </p>
          {code
            ? <img src={code.picture} alt="Code to scan with the signer app" className="mx-auto h-60 w-60 rounded-lg" />
            : !error && <IconLoader2 size={20} className="mx-auto animate-spin text-zinc-400" />}
          {code && !error && (
            <p className="flex items-center justify-center gap-2 text-xs text-zinc-400">
              <IconLoader2 size={12} className="animate-spin" /> Waiting for your phone <CopyButton text={code.uri} label="Copy link" />
            </p>
          )}
        </div>
      )}
      {error && <p className="text-xs text-red-500">{error}</p>}
      <div className="flex justify-center gap-4 text-xs">
        {error && !byLink && <button type="button" onClick={() => setRound(r => r + 1)} className="text-accent hover:underline">New code</button>}
        <button type="button" onClick={() => { setError(''); setByLink(b => !b); }} disabled={busy} className="text-accent hover:underline">
          {byLink ? 'Scan a code instead' : 'I have a bunker:// link'}
        </button>
      </div>
    </div>
  );
}

function ChoosePassword({ found, onStartOver }: { found: RemoteSession; onStartOver: () => void }) {
  const { addRemoteAccount } = useAccount();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const save = async () => {
    if (password.length < 8) { setError('Password must be at least 8 characters'); return; }
    if (password !== confirm) { setError('Passwords do not match'); return; }
    setError('');
    setBusy(true);
    try {
      await addRemoteAccount(found, password);
    } catch (e) {
      setError(messageOf(e));
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3">
      <p className="text-xs leading-relaxed text-zinc-500">
        Connected to <span className="font-mono">{truncateNpub(encodePubkey(found.pubkey))}</span>. Choose a password for this account in Nostru.
        It locks the connection, not your key.
      </p>
      <OldPasswordHint pubkey={found.pubkey} />
      <PasswordInput label="New password" value={password} onChange={setPassword} placeholder="Min. 8 characters" />
      <PasswordInput label="Confirm password" value={confirm} onChange={setConfirm} onKeyDown={e => { if (e.key === 'Enter') void save(); }} />
      {error && <p className="text-xs text-red-500">{error}</p>}
      <button type="button" onClick={() => void save()} disabled={busy} className={buttonClass}>{busy ? 'Saving...' : 'Use this account'}</button>
      <button type="button" onClick={onStartOver} disabled={busy} className="w-full text-center text-xs text-zinc-400 hover:underline">Start over</button>
    </div>
  );
}

export function ConnectSignerFlow({ onBack }: { onBack: () => void }) {
  const [found, setFound] = useState<RemoteSession | null>(null);
  return (
    <div className="h-full overflow-y-auto px-6 py-8">
      <div className="mx-auto w-full max-w-sm space-y-5">
        <div className="flex items-center gap-3">
          <button type="button" onClick={onBack} className="text-xs text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300">&larr; Back</button>
          <h1 className="flex items-center gap-1.5 text-sm font-medium"><IconDeviceMobile size={15} className="text-accent" /> Use a signer app</h1>
        </div>
        {found ? <ChoosePassword found={found} onStartOver={() => setFound(null)} /> : <Pair onConnected={setFound} />}
      </div>
    </div>
  );
}
