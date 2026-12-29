import { useState } from 'react';
import { IconKey, IconPlus, IconDownload, IconDeviceMobile, IconMessage2, IconBolt, IconAt } from '@tabler/icons-react';
import { encodePubkey, generateKeypair, encodePrivkey } from '../../core/keys';
import { CreateAccountFlow } from '../components/account-flows/CreateAccountFlow';
import { ImportKeyFlow } from '../components/account-flows/ImportKeyFlow';
import { ConnectSignerFlow } from '../components/account-flows/ConnectSignerFlow';

type Step = 'welcome' | 'setup';
type Tab = 'create' | 'import' | 'signer';

const FEATURES = [
  { icon: IconAt, text: 'Claim your own name@nostru.net identity' },
  { icon: IconMessage2, text: 'Post, follow people, reply - no algorithms' },
  { icon: IconBolt, text: 'Zap anyone with Bitcoin, instantly' },
  { icon: IconKey, text: 'Your key, your account - no one can take it away' },
] as const;

function WelcomeStep({ onContinue }: { onContinue: () => void }) {
  return (
    <div className="flex flex-col h-full items-center justify-center px-6 py-8">
      <div className="w-full max-w-sm space-y-8">
        <div className="text-center space-y-2">
          <div className="text-3xl font-bold tracking-tight text-accent dark:text-accent-light">Nostru</div>
          <p className="text-sm text-zinc-500 leading-relaxed">
            A Nostr client where you own your identity.<br />
            No server can ban you. No company can delete you.
          </p>
        </div>

        <ul className="space-y-3">
          {FEATURES.map(({ icon: Icon, text }) => (
            <li key={text} className="flex items-start gap-3">
              <span className="mt-0.5 shrink-0 w-7 h-7 rounded-lg bg-accent/10 dark:bg-accent-light/10 flex items-center justify-center">
                <Icon size={15} className="text-accent dark:text-accent-light" />
              </span>
              <span className="text-sm text-zinc-600 dark:text-zinc-300 leading-snug">{text}</span>
            </li>
          ))}
        </ul>

        <button
          onClick={onContinue}
          className="w-full py-2.5 rounded-lg bg-accent text-white text-sm font-medium hover:bg-accent/90 transition-colors"
        >
          Get started
        </button>
      </div>
    </div>
  );
}

interface Preview {
  privkey: Uint8Array;
  pubkey: string;
  nsec: string;
  npub: string;
}

function SetupStep() {
  const [tab, setTab] = useState<Tab>('create');
  // Keypair generated once here; switching tabs does not regenerate it.
  const [preview] = useState<Preview>(() => {
    const { privkey, pubkey } = generateKeypair();
    return { privkey, pubkey, nsec: encodePrivkey(privkey), npub: encodePubkey(pubkey) };
  });

  if (tab === 'signer') return <ConnectSignerFlow onBack={() => setTab('create')} />;

  return (
    <div className="flex flex-col h-full items-center justify-center px-6 py-8">
      <div className="w-full max-w-sm space-y-6">
        <div className="text-center space-y-1">
          <div className="flex justify-center">
            <IconKey size={32} className="text-accent" />
          </div>
          <h1 className="text-lg font-medium">Set up your identity</h1>
          <p className="text-xs text-zinc-500">Create a new key or import an existing one</p>
        </div>
        <div className="flex rounded-lg border border-zinc-200 dark:border-zinc-700 p-0.5 gap-0.5">
          <button
            onClick={() => setTab('create')}
            className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
              tab === 'create' ? 'bg-accent text-white' : 'text-zinc-500 hover:text-zinc-700'
            }`}
          >
            <IconPlus size={14} /> New account
          </button>
          <button
            onClick={() => setTab('import')}
            className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
              tab === 'import' ? 'bg-accent text-white' : 'text-zinc-500 hover:text-zinc-700'
            }`}
          >
            <IconDownload size={14} /> Import key
          </button>
        </div>
        {tab === 'create' ? <CreateAccountFlow preview={preview} /> : <ImportKeyFlow />}
        <button type="button" onClick={() => setTab('signer')} className="flex w-full items-center justify-center gap-1.5 text-xs text-accent hover:underline">
          <IconDeviceMobile size={14} /> Keep my key on my phone: use a signer app
        </button>
      </div>
    </div>
  );
}

export function OnboardingScreen() {
  const [step, setStep] = useState<Step>('welcome');

  if (step === 'welcome') return <WelcomeStep onContinue={() => setStep('setup')} />;
  return <SetupStep />;
}
