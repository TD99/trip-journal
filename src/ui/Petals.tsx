import { useEffect, useRef, useSyncExternalStore } from 'react';
import { useTheme } from '../theming/engine.ts';
import { blossom } from './blossom.ts';

function Scene() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => blossom(ref.current!), []);
  return <div ref={ref} className="petals" aria-hidden="true" />;
}

// Cherry blossom is on unless switched off, and the choice is remembered on this device.
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};
const isOn = () => localStorage.getItem('petals') !== 'off';
const useBlossom = () => useSyncExternalStore(subscribe, isOn);

// Only offered where there is room for the tree beside the content.
const wide = matchMedia('(min-width: 1280px)');
const subscribeWide = (l: () => void) => {
  wide.addEventListener('change', l);
  return () => wide.removeEventListener('change', l);
};
const useWide = () => useSyncExternalStore(subscribeWide, () => wide.matches);

/** The scene itself, always behind the content. */
export function Petals() {
  const on = useBlossom();
  const { theme } = useTheme();
  return useWide() && on && theme.blossom ? <Scene /> : null;
}

/** The switch for it, shown in the account menu. */
export function BlossomSetting() {
  const on = useBlossom();
  const fits = useWide();
  const { theme } = useTheme();
  const toggle = () => {
    localStorage.setItem('petals', on ? 'off' : 'on');
    listeners.forEach((l) => l());
  };
  if (!fits || !theme.blossom) return null;
  return (
    <button type="button" role="switch" aria-checked={on} className="pop-item blossom-setting" onClick={toggle}>
      Cherry blossom<span aria-hidden="true">{on ? 'On' : 'Off'}</span>
    </button>
  );
}
