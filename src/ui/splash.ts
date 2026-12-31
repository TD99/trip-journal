// The launch screen of a phone or tablet. It stays until the app knows who this is, and, where a
// newer version is to be taken at launch, until that one has taken over and reloaded the page.
import { freshSettings } from '../data/settings.ts';
import { nextStep, type Latest } from '../domain/updates.ts';
import { ASK, fetchLatest, installed, quietUntil, register, running, takeOver } from './update.ts';

/** An update that has not taken over by now is left to finish in the background. */
const INSTALL = 20_000;

/** How far the files of the newer version have arrived, 0 to 1, as far as the page can see. */
async function arriving(worker: string): Promise<() => Promise<number>> {
  // The new worker's own list of files; what is not stored yet is what it has to fetch.
  const script = await (await fetch(`/${worker}`, { cache: 'no-store' })).text();
  const wanted = [...script.matchAll(/url:"([^"]+)",revision:(null|"[^"]*")/g)].map(
    ([, url, revision]) => new URL(revision === 'null' ? url : `${url}?__WB_REVISION__=${revision.slice(1, -1)}`, location.origin + '/').href,
  );
  const missing = async () => {
    const names = (await caches.keys()).filter((n) => n.includes('precache'));
    const stored = new Set((await Promise.all(names.map(async (n) => (await (await caches.open(n)).keys()).map((r) => r.url)))).flat());
    return wanted.filter((url) => !stored.has(url)).length;
  };
  const all = await missing();
  return async () => (all ? 1 - (await missing()) / all : 1);
}

/** Percent per second the ring may move: a quick update is still seen to fill. */
const PACE = 70;

/** Fills the ring from nothing while the update installs, then reloads into it. Returns only if that will not happen. */
async function install(splash: HTMLElement, { registration, old, worker }: Update) {
  let shown = 0,
    target = 0;
  const draw = () => {
    splash.style.setProperty('--done', shown.toFixed(2));
    splash.classList.toggle('empty', shown < 0.5);
  };
  draw();
  // The ring arrives empty before it starts to fill.
  await wait(350);
  const part = await arriving(worker).catch(() => null);
  const began = Date.now();
  let last = began;
  while (Date.now() < began + INSTALL) {
    const now = Date.now();
    // Looked up afresh each time: the registration knows which worker has got how far.
    const next = registration.installing ?? registration.waiting;
    const active = registration.active;
    // Nothing on its way and the same worker still in charge: the install failed.
    if (!next && active === old) return;
    // It waits to be told; at launch there is nothing to interrupt.
    if (next?.state === 'installed') takeOver(next);
    // Fetching is nearly all of it; taking over is the rest. A slow file never looks like a standstill.
    const real = !next && active?.state === 'activated' ? 100 : next?.state === 'installing' ? 90 * (part ? await part().catch(() => 0) : 0) : 94;
    target = Math.max(target, real, Math.min(85, (now - began) / 250));
    // Quick while far behind, easing as it closes in.
    const seconds = Math.min(0.1, (now - last) / 1000);
    last = now;
    shown = Math.min(target, shown + Math.min(PACE, (target - shown) * 5 + 8) * seconds);
    draw();
    if (shown >= 100) {
      splash.classList.add('complete');
      // Long enough to see the ring close.
      await wait(550);
      location.reload();
      await wait(INSTALL);
      return;
    }
    await wait(16);
  }
}

const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

/** A newer version on its way: where it is registered, the worker it replaces and the name of its own. */
interface Update {
  registration: ServiceWorkerRegistration;
  old: ServiceWorker;
  worker: string;
}

/** Whether this device shows the launch screen: phones and tablets do, computers do not. */
const shown = (splash: HTMLElement) => getComputedStyle(splash).display !== 'none';

async function start(latest: Latest): Promise<Update> {
  const old = navigator.serviceWorker.controller!;
  return { registration: await register(latest), old, worker: latest.worker };
}

/** Takes the newer worker as soon as it has everything, and reloads into it. Rejects if it never gets there. */
function takeQuietly({ registration }: Update) {
  navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true });
  return new Promise<never>((_, failed) => {
    const coming = registration.installing;
    coming?.addEventListener('statechange', () => {
      if (coming.state === 'installed') takeOver(coming);
      if (coming.state === 'redundant') failed(new Error('The update did not install.'));
    });
    if (registration.waiting) takeOver(registration.waiting);
    // Nothing on the way: it is in charge already, and only the page is behind.
    else if (!coming) location.reload();
    setTimeout(() => failed(new Error('The update is taking too long.')), INSTALL);
  });
}

const blank = document.getElementById('splash')?.cloneNode(true) as HTMLElement | undefined;

/** Takes a newer version on request: with the launch screen and its ring where there is one. */
export async function updateNow(latest: Latest) {
  const update = await start(latest);
  const splash = blank?.cloneNode(true) as HTMLElement | undefined;
  if (splash) {
    document.body.append(splash);
    if (shown(splash)) {
      splash.classList.add('updating');
      splash.setAttribute('aria-label', 'Updating Trip Journal');
      await install(splash, update);
    }
    splash.remove();
  }
  await takeQuietly(update);
}

/** The version to take while starting, if the settings say to. */
async function atLaunch(): Promise<Latest | null> {
  const splash = document.getElementById('splash');
  if (!splash || !navigator.onLine || !installed()) return null;
  const launchScreen = shown(splash);
  const [settings, latest] = await Promise.all([freshSettings(ASK), fetchLatest()]);
  const step = nextStep({ settings, running, latest, quietUntil: quietUntil(), now: Date.now(), launching: true, launchScreen });
  return step === 'install' ? latest : null;
}

// Asked at once, so it costs no time on top of signing in.
const found = atLaunch().catch(() => null);

export async function dismissSplash() {
  const splash = document.getElementById('splash');
  if (!splash) return;
  const latest = await found;
  if (latest) {
    const update = await start(latest).catch(() => null);
    if (update && shown(splash)) {
      splash.classList.add('updating');
      splash.setAttribute('aria-label', 'Updating Trip Journal');
      await install(splash, update);
    } else if (update) {
      // A computer gets here only with a version too old to go on with.
      void takeQuietly(update).catch(() => {});
    }
  }
  splash.classList.add('out');
  setTimeout(() => splash.remove(), 400);
}
