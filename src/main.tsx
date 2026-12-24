import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import '@fontsource-variable/bricolage-grotesque';
import '@fontsource-variable/atkinson-hyperlegible-next';
import './styles.css';
import { App } from './ui/App.tsx';
import { Petals } from './ui/Petals.tsx';
import { listenForTaps } from './ui/haptics.ts';

registerSW({ immediate: true });
listenForTaps();
createRoot(document.getElementById('root')!).render(<StrictMode><App /><Petals /></StrictMode>);
