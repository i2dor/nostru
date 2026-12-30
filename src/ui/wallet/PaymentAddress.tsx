import { useEffect, useState } from 'react';
import { IconAlertTriangle, IconLoader2 } from '@tabler/icons-react';
import { useNDK } from '../../core/ndk';
import { fetchNip352Address, publishNip352Address } from '../../core/events/nip352';
import { privToXonlyPubHex } from '../../core/nsp';
import { encodePaymentKey, parsePaymentKey } from '../../core/store/paymentKey';
import { addressOf, type PaymentSource } from '../../core/sp/sources';
import { dayOf } from '../../core/sp/scanRange';
import { CopyButton } from '../components/CopyButton';
import type { SpKeys } from './useSpKeys';

const Field = 'input';
const linkClass = 'text-xs text-accent hover:underline disabled:opacity-40';
const mainClass = 'w-full py-2 rounded-lg bg-accent text-white text-sm font-medium hover:bg-accent/90 disabled:opacity-50 transition-colors';
const fieldClass = 'w-full px-2 py-1.5 text-xs font-mono rounded border border-zinc-200 dark:border-zinc-700 bg-transparent focus:outline-none focus:ring-1 focus:ring-accent';

const short = (text: string) => `${text.slice(0, 14)}...${text.slice(-6)}`;

function TextForm({ label, action, onSubmit, onCancel }: {
  label: string; action: string; onSubmit: (text: string) => Promise<void>; onCancel: () => void;
}) {
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const submit = async () => {
    setError('');
    try { await onSubmit(text); } catch (e) { setError(e instanceof Error ? e.message : 'Could not save'); }
  };
  return (
    <div className="space-y-2">
      <label className="block text-xs text-zinc-500">
        {label}
        <Field value={text} onChange={e => setText(e.target.value)} autoComplete="off" spellCheck={false} className={`mt-1 ${fieldClass}`} />
      </label>
      {error && <p className="text-xs text-red-500">{error}</p>}
      <div className="flex gap-3">
        <button type="button" onClick={() => void submit()} disabled={!text.trim()} className={linkClass}>{action}</button>
        <button type="button" onClick={onCancel} className="text-xs text-zinc-500 hover:underline">Cancel</button>
      </div>
    </div>
  );
}

const madeOn = (sources: PaymentSource[], index: number) => sources.find(s => s.mode === 'independent' && s.index === index)?.since;

function PaymentKeyRow({ paymentKey, since, older = false }: { paymentKey: string; since?: number; older?: boolean }) {
  const [shown, setShown] = useState(false);
  const text = encodePaymentKey(paymentKey);
  return (
    <div className="space-y-1">
      {!older && <p className="text-xs font-medium text-red-500">This is a secret key, not an address. Never give it to anyone.</p>}
      <p className="text-xs font-mono break-all">{shown ? text : `${text.slice(0, 10)}${'•'.repeat(12)}`}</p>
      <div className="flex items-center gap-3">
        <button type="button" onClick={() => setShown(s => !s)} className={linkClass}>{shown ? 'Hide' : 'Show'}</button>
        <CopyButton text={text} label="Copy payment key" />
      </div>
      {since && <p className="text-xs text-zinc-500">Made here on {dayOf(since)}. A search for its payments can start on that day.</p>}
    </div>
  );
}

// The numbers are the ones that "Look for payments to" shows
function OlderKeys({ keys, sources }: { keys: string[]; sources: PaymentSource[] }) {
  return (
    <div className="space-y-3 pt-3 border-t border-zinc-100 dark:border-zinc-800">
      <p className="text-xs text-zinc-500">Your older addresses still work. Each has its own key, secret too: only that key can spend what arrives there.</p>
      {keys.map((k, i) => (
        <div key={k} className="space-y-1">
          <p className="text-xs text-zinc-500">
            Payment address before ({i + 1}): <span className="font-mono">{short(addressOf(k))}</span>
          </p>
          <PaymentKeyRow paymentKey={k} since={madeOn(sources, i + 2)} older />
        </div>
      ))}
    </div>
  );
}

export function PaymentAddress({ pubkey, sp }: { pubkey: string; sp: SpKeys }) {
  const { ndk } = useNDK();
  const [form, setForm] = useState<'key' | 'new' | 'custom' | null>(null);
  const [showKey, setShowKey] = useState(false);
  const [published, setPublished] = useState<string | null | undefined>(undefined); // undefined = not known yet
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!ndk) return;
    let active = true;
    fetchNip352Address(ndk, pubkey).then(a => { if (active) setPublished(a); }).catch(() => { /* stays unknown */ });
    return () => { active = false; };
  }, [ndk, pubkey]);

  const { settings, key, oldKeys, other, watched, ownKeys } = sp;
  const address = other ?? (key ? addressOf(key) : null);
  const keyWord = oldKeys.length > 0 ? 'payment keys' : 'payment key';

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setError('');
    try { await work(); } catch (e) { setError(e instanceof Error ? e.message : 'Something went wrong'); } finally { setBusy(false); }
  };

  const publish = (value: string | null) => run(async () => {
    if (!ndk) throw new Error('Not connected to relays yet');
    await publishNip352Address(ndk, value, 'mainnet', value && !other && key ? privToXonlyPubHex(key) : undefined);
    setPublished(value);
  });

  const keyForm = (
    <TextForm
      label="Payment key (nostrupay1...). Each key has its own address."
      action="Use this key"
      onCancel={() => setForm(null)}
      onSubmit={async text => { await sp.turnOn(parsePaymentKey(text, sp.secretHex)); setForm(null); }}
    />
  );
  const otherForm = (
    <div className="space-y-2">
      <p className="text-xs text-zinc-500 leading-relaxed">
        With the <strong>scan key</strong> of the other wallet (<span className="font-mono">spscan1...</span>), Nostru finds the
        payments and cannot spend them: the key for the money never comes into this browser. With only the address{' '}
        (<span className="font-mono">sp1...</span>), Nostru just shows it to others.
      </p>
      <TextForm
        label="Scan key or address from the other wallet"
        action="Use it"
        onCancel={() => setForm(null)}
        onSubmit={async text => { await sp.useOther(text); setForm(null); }}
      />
    </div>
  );
  const errorLine = error && <p className="text-xs text-red-500">{error}</p>;
  const removeButton = (
    <button type="button" onClick={() => void publish(null)} disabled={busy || !ndk} className={linkClass}>Remove from profile</button>
  );

  if (!settings.on) {
    return (
      <div className="space-y-3">
        {ownKeys ? (
          <>
            <p className="text-xs text-zinc-500 leading-relaxed">
              Receive Bitcoin without showing your payments to others. The address uses its own payment key, separate from
              your Nostr key.
            </p>
            <button type="button" onClick={() => void run(() => sp.turnOn())} disabled={busy} className={mainClass}>
              Turn on Silent Payments
            </button>
          </>
        ) : (
          <p className="text-xs text-zinc-500 leading-relaxed">
            Your Nostr key is in a signer app, so Nostru makes no payment key in this browser either. To receive Silent
            Payments, use the address of another wallet that keeps its key itself.
          </p>
        )}
        {form === 'key' && keyForm}
        {form === 'custom' && otherForm}
        {form === null && (
          <div className="flex flex-wrap gap-x-3 gap-y-1">
            {ownKeys && <button type="button" onClick={() => setForm('key')} className={linkClass}>I already have a payment key</button>}
            <button type="button" onClick={() => setForm('custom')} className={linkClass}>Use another wallet</button>
          </div>
        )}
        {published && (
          <div className="space-y-1">
            <p className="text-xs text-amber-600 dark:text-amber-400">
              An address is still on your profile: <span className="font-mono">{short(published)}</span>
            </p>
            {removeButton}
          </div>
        )}
        {errorLine}
      </div>
    );
  }

  if (!settings.saved && key) {
    return (
      <div className="space-y-3 p-3 rounded-lg bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800">
        <p className="flex gap-1.5 text-xs font-medium text-amber-700 dark:text-amber-400">
          <IconAlertTriangle size={14} className="shrink-0" />
          Save your payment key first
        </p>
        <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
          Only this key can spend the money sent to your address. Your nsec and your password do not bring it back. Keep
          it where you keep your nsec.
        </p>
        <PaymentKeyRow paymentKey={key} since={madeOn(sp.sources, 1)} />
        <button type="button" onClick={() => void run(() => sp.change({ saved: true }))} disabled={busy} className={mainClass}>
          I saved it, show my address
        </button>
        {errorLine}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {address && (
        <div className="flex items-center gap-2 p-2 rounded-lg bg-zinc-50 dark:bg-zinc-800/50">
          <span className="text-xs font-mono text-zinc-500 truncate flex-1" title={address}>{short(address)}</span>
          {other && <span className="text-[10px] text-amber-500 shrink-0">from another wallet</span>}
          <CopyButton text={address} />
        </div>
      )}

      <div className="space-y-1">
        {published === undefined && <p className="text-xs text-zinc-400">Checking your profile...</p>}
        {published === null && <p className="text-xs text-zinc-500">Not on your profile. Only people you give it to can pay you.</p>}
        {published && published === address && <p className="text-xs text-green-600 dark:text-green-400">On your profile: anyone can pay you.</p>}
        {published && published !== address && (
          <p className="text-xs text-amber-600 dark:text-amber-400">
            Your profile shows another address: <span className="font-mono">{short(published)}</span>
          </p>
        )}
        <div className="flex items-center gap-3">
          {address && published !== address && (
            <button type="button" onClick={() => void publish(address)} disabled={busy || !ndk} className={linkClass}>Put on my profile</button>
          )}
          {published && removeButton}
          {busy && <IconLoader2 size={12} className="animate-spin text-zinc-400" />}
        </div>
      </div>
      {errorLine}

      {showKey && key && <PaymentKeyRow key={key} paymentKey={key} since={madeOn(sp.sources, 1)} />}
      {showKey && oldKeys.length > 0 && <OlderKeys keys={oldKeys} sources={sp.sources} />}
      {form === 'key' && keyForm}
      {form === 'new' && (
        <div className="space-y-2 p-3 rounded-lg bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
          <p className="font-medium text-amber-700 dark:text-amber-400">Make a new address?</p>
          <p>People can then pay you at a new address (sp1...). It has its own payment key, so Nostru asks you to save that key first.</p>
          <p>
            <strong>Your old address keeps working, so keep its key too.</strong> Only that key can spend what arrives there.
            Nostru keeps it under <strong>Payment keys</strong>. To look for payments to the old address, choose{' '}
            <strong>Payment address before (1)</strong>.
          </p>
          {published === address && <p>Your profile keeps the old address until you press <strong>Put on my profile</strong>.</p>}
          <div className="flex gap-3">
            <button type="button" onClick={() => void run(async () => { await sp.newKey(); setForm(null); setShowKey(false); })} disabled={busy} className={linkClass}>Make a new address</button>
            <button type="button" onClick={() => setForm(null)} disabled={busy} className="text-xs text-zinc-500 hover:underline">Cancel</button>
          </div>
        </div>
      )}
      {form === 'custom' && otherForm}
      {other && form !== 'custom' && (watched ? (
        <p className="text-xs text-zinc-500">Nostru finds the payments to this address. Only your other wallet can spend them.</p>
      ) : (
        <p className="text-xs text-zinc-500">
          Look for payments to this address in the other wallet.{' '}
          <button type="button" onClick={() => setForm('custom')} className={linkClass}>Find them here, with its scan key</button>
        </p>
      ))}

      <div className="flex flex-wrap gap-x-3 gap-y-1">
        {key && !other && <button type="button" onClick={() => setForm('new')} className={linkClass}>New address</button>}
        {key && <button type="button" onClick={() => setShowKey(s => !s)} className={linkClass}>{showKey ? `Close ${keyWord}` : oldKeys.length > 0 ? `Payment keys (${oldKeys.length + 1})` : 'Payment key'}</button>}
        {ownKeys && !(other && !key) && <button type="button" onClick={() => setForm('key')} className={linkClass}>Use a saved payment key</button>}
        {other
          ? <button type="button" onClick={() => void run(() => sp.useOther(null))} disabled={busy} className={linkClass}>{key ? 'Use my own address' : 'Remove this address'}</button>
          : <button type="button" onClick={() => setForm('custom')} className={linkClass}>Use another wallet</button>}
        <button type="button" onClick={() => void run(() => sp.change({ on: false }))} disabled={busy} className={linkClass}>Turn off</button>
      </div>
    </div>
  );
}
