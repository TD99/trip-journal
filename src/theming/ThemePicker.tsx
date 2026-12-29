import { useSyncExternalStore } from 'react';
import { Icon, Modal } from '../ui/bits.tsx';
import { chooseTheme, useTheme } from './engine.ts';
import { AUTO, resolve, THEMES } from './registry.ts';
import './picker.css';

// The menu that opens the picker is gone by the time it shows, so whether it is open is kept out here.
let open = false;
const listeners = new Set<() => void>();
const show = (next: boolean) => {
  open = next;
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};

/** The row in the account menu. */
export function ThemeSetting() {
  const { choice, theme } = useTheme();
  return (
    <button type="button" className="pop-item theme-setting" onClick={() => show(true)}>
      Theme<span>{choice === AUTO ? 'Automatic' : theme.name}</span>
    </button>
  );
}

/** One line each, like any other menu. A theme is put on at once, so the page behind is the preview. */
export function ThemePicker() {
  const { choice } = useTheme();
  if (!useSyncExternalStore(subscribe, () => open)) return null;
  const row = (id: string, name: string, dot: string) => (
    <button key={id} type="button" aria-pressed={choice === id} className="pop-item theme-row" onClick={() => chooseTheme(id)}>
      <i style={{ background: dot }} aria-hidden="true" />
      {name}
      {choice === id && <Icon name="check" size={18} />}
    </button>
  );
  return (
    <Modal label="Theme" onClose={() => show(false)} focus=".theme-row[aria-pressed='true']">
      <h2>Theme</h2>
      <div className="theme-list" role="group" aria-label="Theme">
        {row(AUTO, 'Automatic', `linear-gradient(135deg, ${resolve(AUTO, false).tokens.paper} 50%, ${resolve(AUTO, true).tokens.paper} 50%)`)}
        {THEMES.map((t) => row(t.id, t.name, t.backdrop))}
      </div>
    </Modal>
  );
}
