import type { ButtonHTMLAttributes, ReactNode } from 'react';

// The pieces that the screens are built from: one border, one corner, one kind of button. A new screen takes them from here.
const LINE = 'border-zinc-200 dark:border-zinc-800';

// A frame around rows that belong together, with what they are on top
export function Box({ title, side, children, className = '' }: { title?: ReactNode; side?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`divide-y divide-zinc-200 overflow-hidden rounded-md border dark:divide-zinc-800 ${LINE} ${className}`}>
      {(title || side) && (
        <div className="flex min-h-9 items-center justify-between gap-3 bg-zinc-50 px-3 py-1.5 dark:bg-zinc-900">
          <h2 className="min-w-0 truncate text-xs font-semibold text-zinc-600 dark:text-zinc-300">{title}</h2>
          {side}
        </div>
      )}
      {children}
    </section>
  );
}

// Posts, articles and lives in one frame. It cuts nothing off, because their menus reach over its edge.
export function PostList({ children }: { children: ReactNode }) {
  return <div className={`m-3 rounded-md border empty:hidden [&>:first-child]:rounded-t-md [&>:last-child]:rounded-b-md [&>:last-child]:border-b-0 [&>div>article]:border-b-0 ${LINE}`}>{children}</div>;
}

export const ROW = 'px-3 py-2.5';
export const ROW_BUTTON = `block w-full text-left transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-900/60 ${ROW}`;

export function Row({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`${ROW} ${className}`}>{children}</div>;
}

export function Count({ n }: { n: number }) {
  return <span className="rounded-full bg-zinc-200/70 px-1.5 text-[11px] font-medium leading-[18px] tabular-nums text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">{n.toLocaleString()}</span>;
}

export function Label({ children, strong = false }: { children: ReactNode; strong?: boolean }) {
  return <span className={`shrink-0 whitespace-nowrap rounded-full border px-1.5 text-[11px] font-medium leading-4 ${strong ? 'border-accent/40 bg-accent/10 text-accent' : 'border-zinc-300 text-zinc-500 dark:border-zinc-700 dark:text-zinc-400'}`}>{children}</span>;
}

// The parts of one screen, with a line under the open one
export function Tabs<T extends string>({ label, tabs, now, onChange, again, side }: {
  label: string;
  tabs: readonly { id: T; name: string; count?: number }[];
  now: T;
  onChange: (id: T) => void;
  again?: string;   // what a click on the open one does
  side?: ReactNode; // at the right end
}) {
  return (
    <div className={`flex shrink-0 border-b ${LINE}`}>
      <div role="group" aria-label={label} className="-mb-px flex min-w-0 flex-1 overflow-x-auto px-2">
        {tabs.map(({ id, name, count }) => (
          <button key={id} type="button" aria-pressed={now === id} title={now === id ? again : undefined} onClick={() => onChange(id)}
            className={`flex items-center gap-1.5 whitespace-nowrap border-b-2 px-2.5 py-2 text-xs transition-colors ${now === id
              ? 'border-accent font-semibold' : 'border-transparent text-zinc-500 hover:border-zinc-300 hover:text-zinc-800 dark:text-zinc-400 dark:hover:border-zinc-700 dark:hover:text-zinc-200'}`}>
            {name}{count !== undefined && count > 0 && <Count n={count} />}
          </button>
        ))}
      </div>
      {side}
    </div>
  );
}

const LOOKS = {
  main: 'border-transparent bg-accent text-white hover:bg-accent/90',
  plain: 'border-zinc-300 bg-zinc-50 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800/60 dark:text-zinc-200 dark:hover:bg-zinc-800',
};

const BASE = 'inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-md border px-3 py-1.5 text-xs font-medium transition-colors disabled:opacity-50';
// For a link that looks like a plain button
export const BUTTON = `${BASE} ${LOOKS.plain}`;

// main: the one thing that the screen is for. Everything else is plain
export function Button({ look = 'plain', className = '', ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { look?: keyof typeof LOOKS }) {
  return <button type="button" {...rest} className={`${BASE} ${LOOKS[look]} ${className}`} />;
}

// Where one line is typed
export const FIELD = 'w-full rounded-md border border-zinc-300 bg-transparent px-2 py-1.5 text-sm focus:border-accent focus:outline-none dark:border-zinc-700';

// One of a few
export function Segmented<T extends string | number>({ label, options, value, onChange, wide = false }: { label: string; options: readonly (readonly [T, string])[]; value: T; onChange: (v: T) => void; wide?: boolean }) {
  return (
    <div role="group" aria-label={label} className={`flex rounded-md bg-zinc-100 p-0.5 dark:bg-zinc-800 ${wide ? 'w-full' : 'shrink-0'}`}>
      {options.map(([option, name]) => (
        <button key={option} type="button" aria-pressed={value === option} onClick={() => onChange(option)}
          className={`rounded-md border px-2.5 py-1 text-xs transition-colors ${wide ? 'flex-1' : ''} ${value === option
            ? 'border-zinc-300 bg-white font-medium text-accent dark:border-zinc-600 dark:bg-zinc-950' : 'border-transparent text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200'}`}>
          {name}
        </button>
      ))}
    </div>
  );
}

// Several of a few: each is on or off by itself
export function Pick({ on, onClick, children, className = '' }: { on: boolean; onClick: () => void; children: ReactNode; className?: string }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick}
      className={`rounded-full border px-2.5 py-0.5 text-xs transition-colors ${on
        ? 'border-accent/50 bg-accent/10 font-medium text-accent' : 'border-zinc-300 text-zinc-500 hover:text-zinc-800 dark:border-zinc-700 dark:text-zinc-400 dark:hover:text-zinc-200'} ${className}`}>
      {children}
    </button>
  );
}
