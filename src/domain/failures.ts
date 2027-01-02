// What is known about a part of the app that stopped working, and what may be tried next.

/** A retry that held for this long worked: a later failure is a new one. */
export const HELD = 10_000;

/** How often in a row trying again has not helped, once it has failed at `now`. */
export const triesSoFar = (tries: number, retriedAt: number, now: number) => (now - retriedAt < HELD ? tries : 0);

/** Restarting this soon after the last time means that did not help. */
export const AGAIN = 5 * 60_000;

/** Whether to pass over the copy on this device. Without a connection there would be nothing else to show. */
export const startWithoutSaved = (restartedAt: number, now: number, online: boolean) => online && now - restartedAt < AGAIN;

/** One line for a screenshot. Anything can be thrown, not only errors. */
export function reason(error: unknown): string {
  let text: string;
  try {
    text = error instanceof Error ? [error.name, error.message].filter(Boolean).join(': ') : String(error ?? 'Unknown');
  } catch {
    text = 'Unknown';
  }
  text = clean(text.replace(/\s+/g, ' ').trim()) || 'Unknown';
  return text.length > 160 ? `${text.slice(0, 159)}…` : text;
}

/** Takes out what says who it was or which trip: a report may end up in a public issue. */
export const clean = (text: string) =>
  text
    .replace(/[^\s/@"'<>()]+(?:@|%40)[^\s/@"'<>()?&#]+/gi, '(email)')
    .replace(/(\/t\/)[^/\s?#)"']+/g, '$1(trip)')
    .replace(/(\/idea\/)(?!new\b)[^/\s?#)"']+/g, '$1(idea)')
    // The rest of an address can hold what was searched for or opened.
    .replace(/(\/[^\s?#:)]*)\?[^\s:)]*/g, '$1');

export interface Failure {
  error: unknown;
  /** Which part of the app it was. */
  part: string;
  /** Where in the tree, as React tells it. */
  where?: string;
  path: string;
  version: string;
  browser: string;
}

/** What to send to whoever is asked to help. */
export function report({ error, part, where, path, version, browser }: Failure): string {
  const lines = (text: string | undefined, n: number) =>
    (text ?? '')
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
      .slice(0, n)
      .join('\n');
  return [
    `Trip Journal ${version}`,
    `Part: ${part}`,
    `Page: ${clean(path)}`,
    `Browser: ${browser}`,
    `Problem: ${reason(error)}`,
    clean(lines(error instanceof Error ? error.stack : '', 12)),
    where && `In:\n${clean(lines(where, 12))}`,
  ]
    .filter(Boolean)
    .join('\n');
}
