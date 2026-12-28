import { defineTheme } from '../../define.ts';

/** 2007: glass windows over an aurora, glossy black taskbar, buttons with a lit upper half. */
export const retro = defineTheme({
  id: 'retro', name: 'Retro', scheme: 'light', rail: true,
  palette: { paper: '#eef4fa', card: '#ffffff', ink: '#14202c', soft: '#4c5d6e', line: '#c6d3df', red: '#c62d1f', gold: '#f5b62a', pine: '#2b7d1e', plum: '#6a4fa3', night: '#06303f' },
  tokens: {
    face: 'linear-gradient(#6db7e8, #2f86c8 49%, #14649f 51%, #2a86b8)', 'on-face': '#ffffff',
    focus: '#2a7fc0', 'good-ink': '#236a18', 'tab-pill': '#cfe6f8', track: '#e2e7ec', sunken: '#dfe8f0',
    'pine-bright': '#4dbb3a',
    scrim: '#0a22337a',
    'lift-panel': '0 0 0 1px #c6d3df, 0 1px 3px #1c3b5514',
    'lift-thumb': '0 0 0 1px #9ab4cc, 0 1px 2px #0002',
    'lift-card': '0 0 0 1px #b4c4d3, 0 4px 14px #1c3b5529',
    'lift-bar': '0 0 0 1px #9fb1c1, 0 6px 16px -4px #1c3b5566',
    'lift-deck': '0 0 0 1px #7f93a5, 0 0 0 5px #ffffffb3, 0 0 0 6px #7f93a5, 0 10px 26px #06203080',
    'lift-answer': '0 0 0 1px #9fb1c1, 0 6px 16px -4px #1c3b5555',
    'lift-menu': '0 0 0 1px #979ea6, 3px 4px 6px #0006',
    'lift-window': '0 0 0 1px #13283aa6, 0 14px 44px #000a',
    'lift-toast': '0 0 0 1px #767676, 2px 4px 9px #0007',
    'lift-fab': '0 0 0 1px #0d3f66, 0 4px 14px #0a4a7a99',
    round: '0.3', 'r-control': '3px', 'r-card': '5px', 'r-sheet': '7px', 'r-pill': '4px', stroke: '1px', 'stroke-strong': '1px',
    display: "'Segoe UI', 'Open Sans Variable', system-ui, sans-serif", body: "'Segoe UI', 'Open Sans Variable', system-ui, sans-serif", 'display-size': '0.92', tracking: '-0.005em',
    move: '0.2s', ease: 'ease-out',
  },
  bars: { page: '#c5dcec' },
  backdrop: 'radial-gradient(120% 90% at 20% 110%, #b6dd6acc, transparent 60%), radial-gradient(90% 80% at 90% 10%, #3fc1c9, transparent 65%), linear-gradient(150deg, #0d4a6b, #14808c 55%, #0b3c58)',
});
