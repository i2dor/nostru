import type { ReactNode } from 'react';

// The top of a screen: its name, and under it one line about it. Notes to yourself and the conversations look the same.
export function ScreenHead({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="shrink-0 border-b border-zinc-100 px-4 py-2 dark:border-zinc-800">
      <h1 className="truncate text-sm font-medium">{title}</h1>
      {children && <p className="mt-0.5 line-clamp-3 break-words text-xs text-zinc-400">{children}</p>}
    </div>
  );
}
