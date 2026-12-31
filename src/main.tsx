import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import '@fontsource-variable/bricolage-grotesque';
import '@fontsource-variable/atkinson-hyperlegible-next';
import './styles.css';
import { App } from './ui/App.tsx';
import { Petals } from './ui/Petals.tsx';
import { ScrollRail } from './theming/ScrollRail.tsx';
import { listenForTaps } from './ui/haptics.ts';
import { followChosen } from './ui/thumb.ts';
import { watchKeyboard } from './ui/keyboard.ts';
import { setUpNative } from './ui/native.ts';
import { Backdrop } from './theming/Backdrop.tsx';
import { startTheme } from './theming/engine.ts';

// Reloading is left to the launch screen and the update notice (see ui/update.ts).
registerSW({ immediate: true, onNeedReload: () => {} });
// Ask the browser not to clear the offline copy when storage runs low.
navigator.storage?.persist?.().catch(() => {});
listenForTaps();
watchKeyboard();
followChosen();
setUpNative();
await startTheme();
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Backdrop />
    <App />
    <Petals />
    <ScrollRail />
  </StrictMode>,
);
