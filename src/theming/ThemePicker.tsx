import { Icon, Modal } from '../ui/bits.tsx';
import { useSheet } from '../ui/useSheet.ts';
import { chooseTheme, useTheme } from './engine.ts';
import { AUTO, resolve, THEMES } from './registry.ts';
import './picker.css';

/** The row in the account menu. */
export function ThemeSetting() {
  const { choice, theme } = useTheme();
  const { show } = useSheet();
  return (
    <button type="button" className="pop-item theme-setting" onClick={() => show('theme')}>
      Theme<span>{choice === AUTO ? 'Automatic' : theme.name}</span>
    </button>
  );
}

/** One line each, like any other menu. A theme is put on at once, so the page behind is the preview. */
export function ThemePicker() {
  const { choice } = useTheme();
  const { sheet, hide } = useSheet();
  if (sheet !== 'theme') return null;
  const row = (id: string, name: string, dot: string) => (
    <button key={id} type="button" aria-pressed={choice === id} className="pop-item theme-row" onClick={() => chooseTheme(id)}>
      <i style={{ background: dot }} aria-hidden="true" />
      {name}
      {choice === id && <Icon name="check" size={18} />}
    </button>
  );
  return (
    <Modal label="Theme" onClose={hide} focus=".theme-row[aria-pressed='true']">
      <h2>Theme</h2>
      <div className="theme-list" role="group" aria-label="Theme">
        {row(AUTO, 'Automatic', `linear-gradient(135deg, ${resolve(AUTO, false).tokens.paper} 50%, ${resolve(AUTO, true).tokens.paper} 50%)`)}
        {THEMES.map((t) => row(t.id, t.name, t.backdrop))}
      </div>
    </Modal>
  );
}
