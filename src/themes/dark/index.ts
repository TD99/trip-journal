import { defineTheme } from '../../theming/define.ts';

/** The last train home: indigo night outside, lamplight on paper inside. */
export const dark = defineTheme({
  id: 'dark',
  name: 'Dark',
  scheme: 'dark',
  blossom: true,
  palette: { paper: '#12152d', card: '#1c2042', ink: '#f7e9e1', soft: '#aeb0d2', line: '#373d69', red: '#cf4039', gold: '#f2b84b', pine: '#23806a', plum: '#8f63b5', night: '#0c0f24' },
  tokens: {
    // A lit window rather than a white one: the strongest button glows like the lamp.
    face: 'linear-gradient(#fbd68c, #f2b84b)',
    'on-face': '#1c2042',
    'lift-panel': 'inset 0 0 0 1px #ffffff0d',
    'lift-card': 'inset 0 0 0 1px #ffffff0f, 0 10px 30px #0006',
    // The sky before dawn: more people, more light.
    'heat-0': '#262b55',
    'heat-1': '#4a3d86',
    'heat-2': '#7d4796',
    'heat-3': '#b84c7f',
    'heat-4': '#e8804f',
    'heat-5': '#ffd884',
    'on-heat-0': '#f7e9e1',
    'on-heat-1': '#ffffff',
    'on-heat-2': '#ffffff',
    'on-heat-3': '#ffffff',
    'on-heat-4': '#0c0f24',
    'on-heat-5': '#0c0f24',
    'tab-pill': '#3a3f74',
    sunken: '#0b0d20',
  },
  backdrop: 'linear-gradient(160deg, #1b2050, #0c0f24)',
});
