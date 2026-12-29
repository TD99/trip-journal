// The one place that decides how the app looks. It turns the chosen theme into CSS variables on the page,
// fetches what that theme needs on top (typefaces, a skin, a scene) and tells everyone who asks when it changes.
import { useSyncExternalStore, type ComponentType } from 'react';
import type { Theme, Tokens } from './contract.ts';
import { AUTO, resolve, STORED } from './registry.ts';

/** Found by their place: themes/<id>/skin.css and themes/<id>/Scene.tsx. Each is only fetched for a device that uses it. */
const skins = import.meta.glob('../themes/*/skin.css');
const scenes = import.meta.glob<{ default: ComponentType }>('../themes/*/Scene.tsx');

const night = matchMedia('(prefers-color-scheme: dark)');
const listeners = new Set<() => void>();
const read = () => {
  try {
    return localStorage.getItem(STORED);
  } catch {
    return null;
  }
};

interface State {
  choice: string;
  theme: Theme;
  Scene: ComponentType | null;
}
/** Held here too, so a choice lasts as long as the page even where storage is blocked. */
let kept = read();
const wanted = () => {
  const choice = kept;
  const theme = resolve(choice, night.matches);
  return { choice: theme.id === choice ? theme.id : AUTO, theme };
};
let state: State = { ...wanted(), Scene: null };

/** The tokens as custom properties, for a style sheet or for a `style` of one element. */
const variables = (tokens: Tokens) => Object.fromEntries(Object.entries(tokens).map(([name, value]) => [`--${name}`, value]));

const sheet = document.createElement('style');
sheet.id = 'theme';

function paint({ id, scheme, tokens }: Theme) {
  sheet.textContent = `:root{color-scheme:${scheme};${Object.entries(variables(tokens))
    .map(([k, v]) => `${k}:${v}`)
    .join(';')}}`;
  if (!sheet.isConnected) document.head.append(sheet);
  const root = document.documentElement;
  root.dataset.theme = id;
  root.style.setProperty('--boot-paper', tokens.paper);
  root.style.setProperty('--boot-ink', tokens.ink);
  root.style.colorScheme = '';
}

/** What the theme brings along. Without a connection it may be missing; the tokens alone still make a whole theme. */
async function fetchParts({ id }: Theme) {
  const [, scene] = await Promise.all([skins[`../themes/${id}/skin.css`]?.().catch(() => undefined), scenes[`../themes/${id}/Scene.tsx`]?.().catch(() => undefined)]);
  return scene?.default ?? null;
}

let turn = 0;
/** Changes over once everything is there, in one step, so no half-dressed page is ever seen. */
async function follow() {
  const mine = ++turn;
  const next = wanted();
  if (next.theme === state.theme) {
    if (next.choice !== state.choice) {
      state = { ...state, choice: next.choice };
      listeners.forEach((l) => l());
    }
    return;
  }
  const Scene = await fetchParts(next.theme);
  // Someone who tries one after the other gets the last one they pressed.
  if (mine !== turn) return;
  const change = () => {
    state = { ...next, Scene };
    paint(next.theme);
    listeners.forEach((l) => l());
  };
  if (document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    document.documentElement.dataset.changing = '';
    const done = () => {
      delete document.documentElement.dataset.changing;
    };
    document.startViewTransition(change).finished.then(done, done);
  } else change();
}

/** Longest the first screen waits for a theme's extras. */
const PATIENCE = 1500;

/** Runs once, before anything is drawn. */
export async function startTheme() {
  paint(state.theme);
  night.addEventListener('change', () => void follow());
  // Another tab on this device changed it.
  addEventListener('storage', (e) => {
    if (e.key === STORED || e.key === null) {
      kept = read();
      void follow();
    }
  });
  const parts = fetchParts(state.theme).then((Scene) => {
    if (Scene) {
      state = { ...state, Scene };
      listeners.forEach((l) => l());
    }
  });
  await Promise.race([parts, new Promise((r) => setTimeout(r, PATIENCE))]);
}

/** Sets this device to a theme, or to `AUTO`. */
export function chooseTheme(choice: string) {
  kept = choice;
  try {
    localStorage.setItem(STORED, choice);
  } catch {
    /* storage blocked: it lasts until the page closes */
  }
  void follow();
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};
/** The theme in use, the choice behind it, and its scene. */
export const useTheme = () => useSyncExternalStore(subscribe, () => state);
/** For code outside React. */
export const currentTheme = () => state.theme;
/** Runs whenever the theme changes. */
export const onTheme = subscribe;
