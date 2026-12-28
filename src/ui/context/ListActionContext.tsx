import { createContext, useContext, useRef, useState, type ReactNode } from 'react';
import { ListNotFoundError } from '../../core/events/lists';
import { ListNotFoundConfirm } from '../components/ListNotFoundConfirm';

type ConfirmFn = (error: ListNotFoundError) => Promise<boolean>;

const noop: ConfirmFn = () => Promise.resolve(false);
const Ctx = createContext<ConfirmFn>(noop);

export function useListActionConfirm(): ConfirmFn {
  return useContext(Ctx);
}

function kindLabel(kind: number): string {
  switch (kind) {
    case 0: return 'profile';
    case 3: return 'follow list';
    case 10000: return 'mute list';
    case 10001: return 'pin list';
    case 10002: return 'relay list';
    case 10003: return 'bookmark list';
    default: return 'list';
  }
}

interface Pending { error: ListNotFoundError; label: string }

export function ListActionProvider({ children }: { children: ReactNode }) {
  const [pending, setPending] = useState<Pending | null>(null);
  const resolveRef = useRef<((v: boolean) => void) | null>(null);

  const confirm: ConfirmFn = (error) =>
    new Promise<boolean>(resolve => {
      resolveRef.current = resolve;
      setPending({ error, label: kindLabel(error.kind) });
    });

  const handleConfirm = () => {
    resolveRef.current?.(true);
    resolveRef.current = null;
    setPending(null);
  };

  const handleCancel = () => {
    resolveRef.current?.(false);
    resolveRef.current = null;
    setPending(null);
  };

  return (
    <Ctx.Provider value={confirm}>
      {children}
      {pending && (
        <ListNotFoundConfirm
          error={pending.error}
          kindLabel={pending.label}
          onConfirm={handleConfirm}
          onCancel={handleCancel}
        />
      )}
    </Ctx.Provider>
  );
}
