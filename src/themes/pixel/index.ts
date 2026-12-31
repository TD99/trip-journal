import { defineTheme } from '../../theming/define.ts';

const ink = '#1d2142';
/** An outline of square pixels with its corners knocked out: four hard shadows, no blur. */
const outline = (px = 3) => `0 -${px}px ${ink}, 0 ${px}px ${ink}, -${px}px 0 ${ink}, ${px}px 0 ${ink}`;

/** A 16-bit adventure: parchment windows, chunky buttons and Mount Fuji on the horizon. */
export const pixel = defineTheme({
  id: 'pixel',
  name: 'Pixel art',
  scheme: 'light',
  rail: true,
  palette: { paper: '#cfeaf7', card: '#fff8e3', ink, soft: '#4d5278', line: '#c9b894', red: '#c4303a', gold: '#ffc23d', pine: '#1f7d4a', plum: '#7a48b0', night: '#1b1d44' },
  tokens: {
    face: ink,
    sunken: '#a9cbe0',
    track: '#d9c9a3',
    field: '#ffffff',
    dash: '#a8946b',
    focus: '#7a48b0',
    scrim: '#1b1d44b3',
    must: '#f79a2b',
    'must-edge': '#f79a2b',
    'lift-panel': outline(),
    'lift-thumb': outline(2),
    'lift-card': outline(),
    'lift-bar': outline(),
    'lift-deck': outline(4),
    'lift-answer': outline(),
    'lift-menu': outline(),
    'lift-window': outline(4),
    'lift-toast': outline(),
    'lift-fab': `${outline()}, inset -4px -4px #0005, inset 4px 4px #fff4`,
    round: '0',
    'r-control': '0px',
    'r-card': '0px',
    'r-sheet': '0px',
    'r-pill': '0px',
    'r-round': '0px',
    stroke: '2px',
    'stroke-strong': '3px',
    display: "'Jersey 15', ui-monospace, monospace",
    body: "'DotGothic16', ui-monospace, monospace",
    'text-size': '100%',
    'display-size': '1.25',
    tracking: '0',
    // Quick and smooth: the pixels give the look, and movement in a few jumps only felt slow to answer.
    move: '0.18s',
    ease: 'cubic-bezier(0.2, 0.8, 0.3, 1)',
  },
  backdrop: 'linear-gradient(#7fc4ee 0 34%, #a9dcf5 34% 62%, #5fb36a 62% 80%, #3c8a52 80%)',
});
