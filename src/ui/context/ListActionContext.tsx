import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { IconX } from '@tabler/icons-react';
import { ListNotFoundError } from '../../core/events/lists';
import { ListNotFoundConfirm } from '../components/ListNotFoundConfirm';

type ConfirmFn = (error: ListNotFoundError) => Promise<boolean>;

const noop: ConfirmFn = () => Promise.resolve(false);
const Ctx = createContext<ConfirmFn>(noop);
const MessageCtx = createContext<(text: string, calm?: boolean) => void>(() => {});

export function useListActionConfirm(): ConfirmFn {
  return useContext(Ctx);
}

// For an error whose own place on the screen is gone, like a note that Mute has just hidden
// calm: it is no error
export function useShowMessage(): (text: string, calm?: boolean) => void {
  return useContext(MessageCtx);
}

function kindLabel(kind: number): string {
  switch (kind) {
    case 0: return 'profile';
    case 3: return 'follow list';
    case 10000: return 'mute list';
    case 10001: return 'pin list';
    case 10002: return 'relay list';
    case 10003: return 'bookmark list';
    case 10008: return 'badge list';
    default: return 'list';
  }
}

const CALM_MS = 20_000; // long enough to go to another window and paste

interface Pending { error: ListNotFoundError; resolve: (create: boolean) => void }

export function ListActionProvider({ children }: { children: ReactNode }) {
  // Two actions may ask at the same time. Each question waits for its turn.
  const [questions, setQuestions] = useState<Pending[]>([]);
  const [{ text: message, calm }, setShown] = useState({ text: '', calm: false });
  const setMessage = useCallback((text: string, quiet = false) => setShown({ text, calm: quiet }), []);
  useEffect(() => {
    if (!message || !calm) return;
    const timer = setTimeout(() => setMessage(''), CALM_MS);
    return () => clearTimeout(timer);
  }, [message, calm, setMessage]);

  const confirm = useCallback<ConfirmFn>(
    error => new Promise<boolean>(resolve => setQuestions(q => [...q, { error, resolve }])),
    [],
  );

  const pending = questions[0];
  const reply = (create: boolean) => {
    pending?.resolve(create);
    setQuestions(q => q.slice(1));
  };

  return (
    <Ctx.Provider value={confirm}>
      <MessageCtx.Provider value={setMessage}>
        {children}
        {message && (
          <div role={calm ? 'status' : 'alert'} className={`fixed inset-x-4 bottom-16 z-[60] mx-auto flex max-w-sm items-start gap-2 rounded-lg border bg-white px-3 py-2 text-xs shadow-lg dark:bg-zinc-900 ${calm ? 'border-zinc-200 text-zinc-700 dark:border-zinc-700 dark:text-zinc-200' : 'border-red-200 text-red-500 dark:border-red-900'}`}>
            <span className="flex-1">{message}</span>
            <button type="button" onClick={() => setMessage('')} aria-label="Close message"><IconX size={13} /></button>
          </div>
        )}
        {pending && (
          <ListNotFoundConfirm
            error={pending.error}
            kindLabel={kindLabel(pending.error.kind)}
            onConfirm={() => reply(true)}
            onCancel={() => reply(false)}
          />
        )}
      </MessageCtx.Provider>
    </Ctx.Provider>
  );
}
