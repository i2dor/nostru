export function Switch({ on, label, children, onChange }: { on: boolean; label: string; children: string; onChange: (on: boolean) => void }) {
  return (
    <button onClick={() => onChange(!on)} role="switch" aria-checked={on} className="flex items-center justify-between w-full py-2 text-left">
      <div>
        <span className="text-sm">{label}</span>
        <p className="text-xs text-zinc-400 mt-0.5">{children}</p>
      </div>
      <span className={`w-8 h-4 rounded-full transition-colors relative shrink-0 ml-4 ${on ? 'bg-accent' : 'bg-zinc-300 dark:bg-zinc-600'}`}>
        <span className={`absolute top-0.5 w-3 h-3 rounded-full bg-white shadow transition-transform ${on ? 'translate-x-4' : 'translate-x-0.5'}`} />
      </span>
    </button>
  );
}
