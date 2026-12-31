import { useState } from 'react';
import { IconEye, IconEyeOff } from '@tabler/icons-react';

export function PasswordInput({
  label,
  value,
  onChange,
  placeholder,
  onKeyDown,
  autoFocus,
}: {
  label?: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  onKeyDown?: (e: React.KeyboardEvent<HTMLInputElement>) => void;
  autoFocus?: boolean;
}) {
  const [show, setShow] = useState(false);
  return (
    <div className="space-y-1">
      {label && <label className="text-xs text-zinc-500">{label}</label>}
      <div className="relative">
        <input
          type={show ? 'text' : 'password'}
          value={value}
          onChange={e => onChange(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder={placeholder}
          autoFocus={autoFocus}
          spellCheck={false} // Chrome can send words to Google to check them, also a password that is shown
          className="w-full px-3 py-2 pr-9 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-transparent text-sm outline-none focus:ring-2 focus:ring-accent/40"
        />
        <button
          type="button"
          onClick={() => setShow(s => !s)}
          className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600"
          aria-label={show ? 'Hide password' : 'Show password'}
        >
          {show ? <IconEyeOff size={16} /> : <IconEye size={16} />}
        </button>
      </div>
    </div>
  );
}
