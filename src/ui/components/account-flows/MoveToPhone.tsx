import { useCallback, useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { useAccount } from '../../context/AccountContext';
import { encodePubkey, truncateNpub } from '../../../core/keys';
import { keyForPhone } from '../../../core/keys/account';
import { proveKey, type RemoteSession } from '../../../core/remote/signer';
import { useSpKeys } from '../../wallet/useSpKeys';
import { PasswordInput } from '../PasswordInput';
import { Pair } from './ConnectSignerFlow';

const buttonClass = 'w-full py-2 rounded-lg bg-accent text-white text-xs font-medium hover:bg-accent/90 disabled:opacity-50 transition-colors';
const textClass = 'text-xs leading-relaxed text-zinc-600 dark:text-zinc-400';

// Moves the open account's key from Nostru to a signer app. Nostru lets go of its copy only after the app has signed with it.
export function MoveToPhone() {
  const { session, moveToPhone } = useAccount();
  const sp = useSpKeys();
  const [step, setStep] = useState<'start' | 'key' | 'pair' | 'check'>('start');
  const [saved, setSaved] = useState(false);
  const [password, setPassword] = useState('');
  const [picture, setPicture] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const pubkey = session.status === 'unlocked' ? session.account.pubkey : '';

  // The picture opens the account together with the password, so it goes away with this screen
  useEffect(() => () => setPicture(''), []);

  const showKey = async () => {
    if (session.status !== 'unlocked') return;
    setError('');
    setBusy(true);
    try {
      const text = keyForPhone(session.account.ncryptsec, password);
      setPicture(await QRCode.toDataURL(text, { width: 320, margin: 2, color: { dark: '#18181b', light: '#ffffff' } }));
      setStep('key');
    } catch (e) {
      setError(e instanceof Error && e.message === 'invalid tag' ? 'Wrong password' : 'The code could not be made.');
    } finally {
      setBusy(false);
    }
  };

  const onConnected = useCallback((found: RemoteSession) => {
    setError('');
    setStep('check');
    proveKey(found, pubkey)
      .then(() => moveToPhone(found, password))
      .catch((e: unknown) => {
        setError(e instanceof Error ? e.message : 'The check failed. Nothing changed.');
        setStep('pair');
      });
  }, [pubkey, password, moveToPhone]);

  const shortNpub = pubkey && truncateNpub(encodePubkey(pubkey));

  if (step === 'start') {
    return (
      <div className="space-y-3">
        <p className={textClass}>
          The secret key of <span className="font-mono">{shortNpub}</span> moves to a signer app on your phone, such as Amber for Android.
          Nostru then deletes its own copy and asks the phone for every signature.
        </p>
        <p className={textClass}>
          Private messages keep working: the phone opens them. For Silent Payments, Nostru can then only look for the payments of another
          wallet, whose scan key you paste in <strong>Wallet</strong>. To go back, import your nsec again.
        </p>
        {sp?.key && (
          <p className="text-xs leading-relaxed text-amber-600 dark:text-amber-400">
            This account has a payment key. While the Nostr key is on your phone, Nostru cannot find or move the payments made to it. The payment key stays
            saved here, encrypted, and opens again after you import your nsec.
          </p>
        )}
        <label className="flex items-start gap-2 text-xs leading-relaxed">
          <input type="checkbox" checked={saved} onChange={e => setSaved(e.target.checked)} className="mt-0.5 accent-accent" />
          My nsec is saved somewhere safe, outside this browser and outside the phone. If I lose it and the phone, the account is gone.
        </label>
        <PasswordInput label="Password" value={password} onChange={setPassword} placeholder="Your account password" />
        {error && <p className="text-xs text-red-500">{error}</p>}
        <button type="button" onClick={() => void showKey()} disabled={busy || !saved || !password} className={buttonClass}>
          {busy ? 'Encrypting...' : 'Continue'}
        </button>
      </div>
    );
  }

  if (step === 'key') {
    return (
      <div className="space-y-3">
        <p className={textClass}>
          <strong>1 of 2: give the key to the phone.</strong> In Amber, add an account, choose <strong>Use your private key</strong>, tap the QR icon
          and scan this code. Then type the same password as in Nostru: the code is encrypted with it.
        </p>
        <img src={picture} alt="Encrypted key to scan with the signer app" className="mx-auto h-60 w-60 rounded-lg" />
        <p className="text-xs leading-relaxed text-amber-600 dark:text-amber-400">Show this code to nobody else, and take no picture of it.</p>
        <button type="button" onClick={() => { setPicture(''); setStep('pair'); }} className={buttonClass}>The account is in the signer app</button>
      </div>
    );
  }

  if (step === 'pair') {
    return (
      <div className="space-y-3">
        <p className={textClass}>
          <strong>2 of 2: connect Nostru.</strong> In the signer app, first choose the account <span className="font-mono">{shortNpub}</span>.
        </p>
        {error && <p className="text-xs text-red-500">{error} Nothing changed in Nostru.</p>}
        <Pair onConnected={onConnected} />
      </div>
    );
  }

  return (
    <p className={textClass}>
      Connected. Now approve the check on your phone: it proves that the signer app has your key, and it is not published. After that, Nostru deletes
      its own copy and opens again on your feed.
    </p>
  );
}
