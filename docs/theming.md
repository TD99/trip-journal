# Theming

The app has one stylesheet, `src/styles.css`, which holds no colours, corners, shadows or typefaces of its own: it asks for **tokens** such as `var(--card)` or `var(--lift-menu)`. A **theme** answers them. The choice is kept in this browser's storage only, so every device has its own.

| File                      | What it does                                                                                 |
| ------------------------- | -------------------------------------------------------------------------------------------- |
| `src/theming/contract.ts` | The list of tokens, and the shape of a theme                                                 |
| `src/theming/define.ts`   | `defineTheme`: works every token out from ten colours, then applies what the theme overrides |
| `src/theming/registry.ts` | The themes, in the order the picker shows them, and what “Automatic” means                   |
| `src/theming/engine.ts`   | Puts the tokens on the page, loads skins and scenes, remembers the choice, tells React       |
| `src/theming/boot.ts`     | The few inline lines the build writes into `index.html`, so the first paint is already right |
| `src/themes/<id>/`        | One folder per theme                                                                         |

## Adding a theme

1. Create `src/themes/<id>/index.ts`. Ten colours are enough:

   ```ts
   import { defineTheme } from '../../define.ts';

   export const forest = defineTheme({
     id: 'forest',
     name: 'Forest',
     scheme: 'light',
     palette: { paper: '#e9f0e4', card: '#fbfdf8', ink: '#1d3326', soft: '#4c6355', line: '#c7d6c2', red: '#b93a2c', gold: '#e8b03c', pine: '#23704c', plum: '#74509a', night: '#14261c' },
   });
   ```

2. Add it to `THEMES` in `src/theming/registry.ts`.
3. Run `npm test`. It checks that the theme is complete, that text is readable on every ground (4.5 to 1), and that its skin touches no other theme.

It then shows in the picker, in the first paint, in the phone's status bar and everywhere else.

## Going further

Each step is optional.

- **Override tokens** with `tokens: { … }`. Radii (`round`, `r-card`), elevation (`lift-*`), type (`display`, `text-size`) and motion (`move`, `ease`) are tokens too.
- **`skin.css`** in the theme's folder restyles components beyond their tokens. Put everything inside one `:root[data-theme='<id>'] { … }` block. Import the theme's typefaces at its top: only devices using the theme download them. Add their file names to `globIgnores` in `vite.config.ts`, so that they are not part of everybody's offline copy.
- **`Scene.tsx`** in the theme's folder, with a default export, is drawn behind the page. Give text a ground of its own where the scene is busy, move only `transform`, and draw less on phones.
- **`blossom: true`** grows the cherry tree on wide screens. Leave it out for a theme with a scene.
- **`rail: true`** replaces the page’s scroll bar, for a mouse, with one that slides away where nothing scrolls. The skin draws it as `.scrollrail` and its handle `.scrollrail > i`, and sets its width as `--rail`.
- **`backdrop`** is any CSS background: the theme’s dot in the picker.

## Rules of thumb

- In `styles.css`, use a token. If none fits, add one to `contract.ts` with a default in `define.ts`; every theme then has it. Fixed colours are only for things that lie on photos and for the drawn devices of `/install`.
- Text on a filled ground has its own token: `on-ink`, `on-tone`, `on-gold`, `on-face`, `on-night`.
- Do not put `backdrop-filter` or `filter` on `.modal-box` or `.page`: it traps the menus that open inside. Put it on a pseudo-element.
