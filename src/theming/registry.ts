// Every theme there is, in the order the picker shows them. A new one is added here; see the wiki, https://github.com/TD99/trip-journal/wiki/Theming.
import type { Theme } from './contract.ts';
import { light } from '../themes/light/index.ts';
import { dark } from '../themes/dark/index.ts';
import { retro } from '../themes/retro/index.ts';
import { pixel } from '../themes/pixel/index.ts';

export const THEMES = [light, dark, retro, pixel] as const satisfies readonly Theme[];

/** Light and dark by turns as the device itself does. What a device is set to until someone chooses otherwise. */
export const AUTO = 'auto';
/** Where the choice is kept. Only ever on this device, never with the account. */
export const STORED = 'theme';

/** The theme a stored choice stands for. Nothing, or anything unknown, say from a newer version, is automatic. */
export const resolve = (choice: string | null, night: boolean): Theme => THEMES.find((t) => t.id === choice) ?? (night ? dark : light);
