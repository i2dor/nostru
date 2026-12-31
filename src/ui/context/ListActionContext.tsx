import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import { IconX } from '@tabler/icons-react';
import { ListNotFoundError } from '../../core/events/lists';
import { ListNotFoundConfirm } from '../components/ListNotFoundConfirm';

type ConfirmFn = (error: ListNotFoundError) => Promise<boolean>;

const noop: ConfirmFn = () => Promise.resolve(false);
const Ctx = createContext<ConfirmFn>(noop);
const MessageCtx = createContext<(text: string) => void>(() => {});

export function useListActionConfirm(): ConfirmFn {
  return useContext(Ctx);
}

// For an error whose own place on the screen is gone, like a note that Mute has just hidden
export function useShowMessage(): (text: string) => void {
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

interface Pending { error: ListNotFoundError; resolve: (create: boolean) => void }

export function ListActionProvider({ children }: { children: ReactNode }) {
  // Two actions may ask at the same time. Each question waits for its turn.
  const [questions, setQuestions] = useState<Pending[]>([]);
  const [message, setMessage] = useState('');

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
          <div role="alert" className="fixed inset-x-4 bottom-16 z-40 mx-auto flex max-w-sm items-start gap-2 rounded-lg border border-red-200 bg-white px-3 py-2 text-xs text-red-500 shadow-lg dark:border-red-900 dark:bg-zinc-900">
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
