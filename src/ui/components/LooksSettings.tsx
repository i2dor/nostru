import { useEffect, useState } from 'react';
import { IconCheck } from '@tabler/icons-react';
import { ACCENTS, getLooks, getTheme, MENUS, setLooks, setTheme, TEXT_SIZES, THEMES, type Accent, type Looks, type Menu, type TextSize, type Theme } from '../../core/store/theme';
import { Switch } from './Switch';

export const THEME_NAMES: Record<Theme, string> = { system: 'System', light: 'Light', dark: 'Dark', black: 'Black' };
export const TEXT_NAMES: Record<TextSize, string> = { small: 'Small', normal: 'Normal', large: 'Large', larger: 'Larger' };
const MENU_NAMES: Record<Menu, string> = { top: 'On top', left: 'Left', right: 'Right' };

// What is saved now. Changes of another window count too.
export function useLooks(): { theme: Theme; looks: Looks } | null {
  const [state, setState] = useState<{ theme: Theme; looks: Looks } | null>(null);
  useEffect(() => {
    let gone = false;
    const load = () => { void Promise.all([getTheme(), getLooks()]).then(([theme, looks]) => { if (!gone) setState({ theme, looks }); }); };
    const onStored = (c: Record<string, chrome.storage.StorageChange>) => { if ('theme' in c || 'looks' in c) load(); };
    load();
    chrome.storage.local.onChanged.addListener(onStored);
    return () => { gone = true; chrome.storage.local.onChanged.removeListener(onStored); };
  }, []);
  return state;
}

function Choice<T extends string>({ label, options, value, onChange }: { label: string; options: readonly (readonly [T, string])[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 w-full py-2">
      <span className="text-sm">{label}</span>
      <div className="flex rounded-lg border border-zinc-200 dark:border-zinc-700 p-0.5 gap-0.5 shrink-0">
        {options.map(([option, name]) => (
          <button key={option} type="button" aria-pressed={value === option} onClick={() => onChange(option)}
            className={`px-2 py-1 rounded-md text-xs transition-colors ${value === option ? 'bg-accent text-white' : 'text-zinc-500 hover:text-zinc-700 dark:hover:text-zinc-300'}`}>
            {name}
          </button>
        ))}
      </div>
    </div>
  );
}

export function LooksSettings() {
  const state = useLooks();
  if (!state) return null;
  const { theme, looks } = state;
  return (
    <>
      <Choice label="Theme" options={THEMES.map(t => [t, THEME_NAMES[t]] as const)} value={theme} onChange={t => void setTheme(t)} />
      <div className="flex items-center justify-between w-full py-2">
        <span className="text-sm">Color</span>
        <div className="flex gap-1.5">
          {(Object.keys(ACCENTS) as Accent[]).map(accent => (
            <button key={accent} type="button" onClick={() => void setLooks({ accent })} aria-label={accent} title={accent} aria-pressed={looks.accent === accent}
              className="w-6 h-6 rounded-full flex items-center justify-center text-white" style={{ backgroundColor: `rgb(${ACCENTS[accent]})` }}>
              {looks.accent === accent && <IconCheck size={14} />}
            </button>
          ))}
        </div>
      </div>
      <Choice label="Text size" options={(Object.keys(TEXT_SIZES) as TextSize[]).map(t => [t, TEXT_NAMES[t]] as const)} value={looks.text} onChange={text => void setLooks({ text })} />
      <Choice label="Menu" options={MENUS.map(m => [m, MENU_NAMES[m]] as const)} value={looks.menu} onChange={menu => void setLooks({ menu })} />
      <Switch on={looks.compact} label="Compact" onChange={compact => void setLooks({ compact })}>
        Less space between posts and smaller pictures, so that more fits on the screen
      </Switch>
      <Switch on={looks.discreet} label="Discreet mode" onChange={discreet => void setLooks({ discreet })}>
        Private messages and amounts in your wallet are blurred until the mouse is on them. <strong>More</strong> in the menu turns it on and off too
      </Switch>
    </>
  );
}
