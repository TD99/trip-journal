// Runs in the build, not in the app: writes the few lines that colour the page before the app itself has loaded.
import { AUTO, resolve, STORED, THEMES } from './registry.ts';

/** Kept in step with the engine by using the same registry. Never throws: storage may be blocked. */
export function bootScript() {
  const first = Object.fromEntries(THEMES.map((t) => [t.id, [t.tokens.paper, t.tokens.ink, t.scheme]]));
  const [day, night] = [resolve(AUTO, false).id, resolve(AUTO, true).id];
  return (
    `(function(){try{var c=localStorage.getItem('${STORED}'),t=${JSON.stringify(first)},` +
    `i=t.hasOwnProperty(c)?c:(matchMedia('(prefers-color-scheme: dark)').matches?'${night}':'${day}'),v=t[i],r=document.documentElement;` +
    `r.dataset.theme=i;r.style.setProperty('--boot-paper',v[0]);r.style.setProperty('--boot-ink',v[1]);r.style.colorScheme=v[2];` +
    `document.querySelector('meta[name="theme-color"]').content=v[0]}catch(e){}})()`
  );
}
