import { defineTheme } from '../../define.ts';

const ink = '#232a5c';

/** Dusk-peach paper, indigo ink and the rubber stamps of station counters. The one everybody starts with. */
export const light = defineTheme({
  id: 'light', name: 'Light', scheme: 'light', blossom: true,
  palette: { paper: '#fbe9e1', card: '#fffaf7', ink, soft: '#575c85', line: '#e7ccc2', red: '#c9332f', gold: '#f2ae30', pine: '#1d735d', plum: '#7a4f99', night: ink },
  tokens: {
    'on-ink': '#fffaf7', 'on-gold': ink, 'on-night': '#fffaf7', 'on-night-soft': '#dfe0f2',
    'good-ink': '#1d735d', 'bad-ink': '#c9332f', 'warn-ink': '#8a5c00', 'gold-deep': '#b97708',
    sunken: '#f3d9cf', track: '#f0d6cc', 'tab-pill': '#f6d5ca', dash: '#c4aba2', grab: '#b9a39b', scrollbar: '#cfaea2', skeleton: '#f1d8ce', shimmer: '#ffffff99', code: '#f3d9cf80',
    'good-wash': '#d8eee5', 'warn-wash': '#fdecc8', 'bad-wash': '#fbdcd8', 'plum-wash': '#eadcf3', notice: '#fff3d6',
    'good-fill': '#bfe5d5', 'gold-fill': '#ffdc94', 'fill-rest': '#f1f1f6', 'pine-bright': '#2f967a', 'stripe-a': '#fbe3ae', 'stripe-b': '#fdf1d6',
    must: 'linear-gradient(160deg, #ffc857, #ee9a1f)', 'must-edge': '#ee9a1f', 'on-must': '#ffffff',
    'heat-0': '#f4ddd3', 'heat-1': '#ffd98a', 'heat-2': '#f9a03f', 'heat-3': '#e0573c', 'heat-4': '#a92f63', 'heat-5': '#4b2476',
    'on-heat-0': ink, 'on-heat-1': ink, 'on-heat-2': ink, 'on-heat-3': '#ffffff', 'on-heat-4': '#ffffff', 'on-heat-5': '#ffd98a',
    shadow: ink, 'shadow-deep': '#0b0e2b', shade: '#151a3d', scrim: '#151a3da8',
    'lift-thumb': '0 1px 4px #232a5c26', 'lift-card': '0 10px 30px #232a5c1f', 'lift-bar': '0 10px 24px -8px #232a5c40', 'lift-deck': '0 10px 28px #232a5c2b',
    'lift-answer': '0 1px 2px #232a5c1a, 0 12px 28px -8px #232a5c38', 'lift-menu': '0 0 0 1px #232a5c14, 0 4px 10px #232a5c14, 0 18px 44px -8px #232a5c3d',
    'lift-window': '0 24px 60px #0b0e2b66', 'lift-toast': '0 12px 32px -12px #232a5c59', 'lift-fab': '0 8px 20px -6px #0b0e2b80',
  },
  bars: { dimmed: '#64607a', photo: '#2b3a6b', photoDimmed: '#1b2348' },
});
