import { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import { IconBolt, IconCopy, IconExternalLink, IconQrcode } from '@tabler/icons-react';
import { readInvoice, satsText } from '../../core/wallet/invoice';
import { NoAnswerError } from '../../core/wallet/nwc';
import { exactTime } from '../../core/time';
import { useWallet } from '../context/WalletContext';

const LONGEST_WAIT = 24 * 3600 * 1000;
const paid = new Set<string>(); // since Nostru was opened, wherever the same invoice shows again

function Code({ code }: { code: string }) {
  const [picture, setPicture] = useState('');
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    let gone = false;
    // In capitals the squares of the code are larger
    QRCode.toDataURL(`LIGHTNING:${code.toUpperCase()}`, { width: 320, margin: 2, errorCorrectionLevel: 'L', color: { dark: '#18181b', light: '#ffffff' } })
      .then(url => { if (!gone) setPicture(url); }).catch(() => { /* the address can still be copied */ });
    return () => { gone = true; };
  }, [code]);
  const copy = () => {
    void navigator.clipboard.writeText(code).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };
  return (
    <div className="space-y-2">
      {picture && <img src={picture} alt="QR code of the invoice" className="w-52 max-w-full rounded-lg" />}
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
        <button type="button" onClick={copy} className="flex items-center gap-1 text-accent hover:underline"><IconCopy size={13} /> {copied ? 'Copied' : 'Copy the invoice'}</button>
        <a href={`lightning:${code}`} className="flex items-center gap-1 text-accent hover:underline"><IconExternalLink size={13} /> Open in a wallet</a>
      </div>
    </div>
  );
}

// A Lightning invoice inside a post or a message. Nothing is paid without a second click.
export function InvoiceCard({ code }: { code: string }) {
  const invoice = useMemo(() => readInvoice(code), [code]);
  const { isConnected, payInvoice } = useWallet();
  const [now, setNow] = useState(() => Date.now());
  const [showCode, setShowCode] = useState(false);
  const [state, setState] = useState<'idle' | 'sure' | 'paying'>('idle');
  const [error, setError] = useState('');

  const left = (invoice?.expiresAt ?? 0) * 1000 - now;
  useEffect(() => {
    if (left <= 0) return;
    const timer = setTimeout(() => setNow(Date.now()), Math.min(left + 500, LONGEST_WAIT));
    return () => clearTimeout(timer);
  }, [left]);

  if (!invoice) return <p className="break-all text-sm">{code}</p>;
  const expired = left <= 0;
  const done = paid.has(invoice.code);

  const pay = async () => {
    if (invoice.msats === null) return;
    setState('paying');
    setError('');
    try {
      await payInvoice(invoice.code, invoice.msats);
      paid.add(invoice.code);
    } catch (e) {
      setError(e instanceof NoAnswerError ? `${e.words ? `Your wallet says: ${e.message}.` : 'Your wallet did not answer in time.'} Look there whether it was paid.` : e instanceof Error ? e.message : 'The payment did not go through.');
    } finally {
      setState('idle');
    }
  };

  const button = 'rounded-lg px-3 py-1.5 text-xs font-medium transition-colors disabled:opacity-50';
  return (
    <div onClick={e => e.stopPropagation()} className="max-w-sm cursor-default space-y-2 whitespace-normal rounded-xl border border-zinc-200 bg-white px-3 py-2.5 text-left text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100">
      <div className="flex items-center gap-1.5 text-xs text-zinc-500">
        <IconBolt size={14} className="shrink-0 text-zap" /> Lightning invoice
      </div>
      <p className="text-base font-semibold">{invoice.msats === null ? 'Any amount' : satsText(invoice.msats)}</p>
      {invoice.about && <p className="line-clamp-3 break-words text-sm text-zinc-600 dark:text-zinc-300">{invoice.about}</p>}
      <p className={`text-xs ${expired ? 'text-red-500' : 'text-zinc-400'}`}>{expired ? 'Expired' : 'Can be paid until'} {exactTime(invoice.expiresAt)}</p>
      {done ? <p className="text-sm font-medium text-green-600 dark:text-green-400">Paid</p> : !expired && (
        <>
          {state === 'idle' ? (
            <div className="flex flex-wrap gap-2">
              {isConnected && invoice.msats !== null && (
                <button type="button" onClick={() => { setError(''); setState('sure'); }} className={`${button} bg-zap/15 text-zap hover:bg-zap/25`}>Pay</button>
              )}
              <button type="button" onClick={() => setShowCode(now => !now)} aria-expanded={showCode} className={`${button} flex items-center gap-1 border border-zinc-200 text-zinc-500 hover:bg-zinc-50 dark:border-zinc-700 dark:hover:bg-zinc-800`}>
                <IconQrcode size={13} /> {showCode ? 'Hide the QR code' : 'Show the QR code'}
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              <p className="text-xs text-zinc-500">Pay {satsText(invoice.msats ?? 0)} from your wallet? It cannot be taken back.</p>
              <div className="flex gap-2">
                <button type="button" onClick={() => void pay()} disabled={state === 'paying'} className={`${button} bg-zap text-white hover:bg-zap/90`}>{state === 'paying' ? 'Paying...' : 'Yes, pay'}</button>
                <button type="button" onClick={() => setState('idle')} disabled={state === 'paying'} className={`${button} text-zinc-500 hover:text-zinc-700 dark:hover:text-zinc-300`}>Cancel</button>
              </div>
            </div>
          )}
          {error && <p role="alert" className="text-xs text-red-500">{error}</p>}
          {showCode && <Code code={invoice.code} />}
        </>
      )}
    </div>
  );
}
