import { useEffect, useState } from 'react';
import { IconCheck } from '@tabler/icons-react';
import { ACCENTS, getLooks, getTheme, MENUS, setLooks, setTheme, TEXT_SIZES, THEMES, type Accent, type Looks, type Menu, type TextSize, type Theme } from '../../core/store/theme';
import { Box, Row, Segmented } from './parts';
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
    <Row className="flex flex-wrap items-center justify-between gap-2">
      <span className="text-sm">{label}</span>
      <Segmented label={label} options={options} value={value} onChange={onChange} />
    </Row>
  );
}

export function LooksSettings() {
  const state = useLooks();
  if (!state) return null;
  const { theme, looks } = state;
  return (
    <Box title="Looks">
      <Choice label="Theme" options={THEMES.map(t => [t, THEME_NAMES[t]] as const)} value={theme} onChange={t => void setTheme(t)} />
      <Row className="flex items-center justify-between">
        <span className="text-sm">Color</span>
        <div className="flex gap-1.5">
          {(Object.keys(ACCENTS) as Accent[]).map(accent => (
            <button key={accent} type="button" onClick={() => void setLooks({ accent })} aria-label={accent} title={accent} aria-pressed={looks.accent === accent}
              className="w-6 h-6 rounded-full flex items-center justify-center text-white" style={{ backgroundColor: `rgb(${ACCENTS[accent]})` }}>
              {looks.accent === accent && <IconCheck size={14} />}
            </button>
          ))}
        </div>
      </Row>
      <Choice label="Text size" options={(Object.keys(TEXT_SIZES) as TextSize[]).map(t => [t, TEXT_NAMES[t]] as const)} value={looks.text} onChange={text => void setLooks({ text })} />
      <Choice label="Menu" options={MENUS.map(m => [m, MENU_NAMES[m]] as const)} value={looks.menu} onChange={menu => void setLooks({ menu })} />
      <Row><Switch on={looks.compact} label="Compact" onChange={compact => void setLooks({ compact })}>
        Less space between posts and smaller pictures, so that more fits on the screen
      </Switch></Row>
      <Row><Switch on={looks.statuses} label="Status under names" onChange={statuses => void setLooks({ statuses })}>
        What the people you follow say they are doing, in their posts. It always stands on their profiles
      </Switch></Row>
      <Row><Switch on={looks.discreet} label="Discreet mode" onChange={discreet => void setLooks({ discreet })}>
        Private messages and amounts in your wallet are blurred until the mouse is on them. <strong>More</strong> in the menu turns it on and off too
      </Switch></Row>
    </Box>
  );
}
