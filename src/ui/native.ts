// What an installed app does that a web page does not do on its own.
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { currentTheme, onTheme } from '../theming/engine.ts';
import { buzz } from './haptics.ts';

/** Finger rather than mouse. */
export const touch = () => matchMedia('(pointer: coarse)').matches;
export const phone = () => matchMedia('(max-width: 599px)').matches;

const ua = navigator.userAgent;
const ios = /iphone|ipad|ipod/i.test(ua) || (ua.includes('Macintosh') && navigator.maxTouchPoints > 1);
const standalone = () => matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;

type Prompt = Event & { prompt: () => Promise<unknown> };
let prompt: Prompt | null = null;
/** 'pending': the person said yes, but the app is not known to be on the device yet. */
export type Installed = 'no' | 'pending' | 'yes';
let installed: Installed = 'no';
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((l) => l());
const become = (next: Installed) => {
  installed = next;
  changed();
};

/** Asks the system whether the app is on it. Only Chromium can say; elsewhere nothing is found. */
const onDevice = async () => {
  const nav = navigator as { getInstalledRelatedApps?: () => Promise<unknown[]> };
  try {
    return !!(await nav.getInstalledRelatedApps?.())?.length;
  } catch {
    return false;
  }
};

let watching = 0;
/** Keeps asking while the device is still adding the app. */
function watch() {
  if (watching) return;
  watching = window.setInterval(async () => {
    if (installed === 'pending' && (await onDevice())) become('yes');
    if (installed !== 'pending') {
      clearInterval(watching);
      watching = 0;
    }
  }, 1500);
}

void onDevice().then((found) => {
  if (found) become('yes');
});
// The browser only offers to install what is not installed, so an offer also means it was removed.
addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  prompt = e as Prompt;
  become('no');
});
addEventListener('appinstalled', () => {
  prompt = null;
  // Android says this as soon as the person agrees, well before the app is there. A computer says it when done.
  if (installed === 'yes' || !/android/i.test(ua)) become('yes');
  else {
    become('pending');
    watch();
  }
});

/**
 * How this device can install the app: with the browser's own prompt, by hand
 * from the Share menu (Apple), or not at all (already installed, or unsupported).
 */
export function useInstall(): { how: 'prompt' | 'share' | null; install: () => Promise<boolean> } {
  const how = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => (installed !== 'no' || standalone() ? null : prompt ? ('prompt' as const) : ios ? ('share' as const) : null),
  );
  // Resolves to whether the person said yes.
  const install = async () => {
    const asked = prompt?.prompt() as Promise<{ outcome?: string }> | undefined;
    prompt = null;
    changed();
    const yes = (await asked)?.outcome === 'accepted';
    if (yes && installed === 'no') {
      become('pending');
      watch();
    }
    return yes;
  };
  return { how, install };
}

export type Device = 'iphone' | 'android' | 'computer';

/** What is being held, for instructions that differ by it. */
export const device = {
  kind: (ios ? 'iphone' : /android/i.test(ua) ? 'android' : 'computer') as Device,
  /** A browser inside another app, which cannot install anything. */
  embedded: /FBAN|FBAV|Instagram|Line\/|MicroMessenger|; wv\)/i.test(ua),
  /** Matters on a computer, where each family installs in its own way or not at all. */
  browser: (/firefox|fxios/i.test(ua) ? 'firefox' : /chrome|chromium|crios|edg\//i.test(ua) ? 'chromium' : /safari/i.test(ua) ? 'safari' : 'chromium') as 'chromium' | 'safari' | 'firefox',
  get standalone() {
    return standalone();
  },
};

/** Whether the app is on this device, as far as the browser can tell. */
export const useInstalled = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => installed,
  );

/** Whether the page has moved away from its top, so the bar above it can set itself apart. */
export function useScrolled(past = 8) {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const check = () => setScrolled(scrollY > past);
    check();
    addEventListener('scroll', check, { passive: true });
    return () => removeEventListener('scroll', check);
  }, [past]);
  return scrolled;
}

const OVERLAY = 'dialog[open]:not(.ghost)';

/** Whether something between the finger and the sheet can still scroll the way the finger is going. */
function scrollsWithin(from: Element | null, overlay: Element, dx: number, dy: number) {
  for (let el = from; el && overlay.contains(el); el = el.parentElement) {
    const vertical = Math.abs(dy) >= Math.abs(dx);
    const [at, size, full] = vertical ? [el.scrollTop, el.clientHeight, el.scrollHeight] : [el.scrollLeft, el.clientWidth, el.scrollWidth];
    const overflow = getComputedStyle(el)[vertical ? 'overflowY' : 'overflowX'];
    if (full > size + 1 && /auto|scroll/.test(overflow) && ((vertical ? dy : dx) > 0 ? at > 0 : at + size < full - 1)) return true;
  }
  return false;
}

/** The page under a sheet never moves. Hiding its overflow is not enough for a finger on every phone. */
function holdPageStill() {
  let from = { x: 0, y: 0 };
  document.addEventListener(
    'touchstart',
    (e) => {
      from = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    },
    { passive: true, capture: true },
  );
  document.addEventListener(
    'touchmove',
    (e) => {
      const open = [...document.querySelectorAll(OVERLAY)];
      if (!open.length || e.touches.length !== 1) return;
      const target = e.target as Element;
      const overlay = open.find((o) => o.contains(target));
      const dx = e.touches[0].clientX - from.x,
        dy = e.touches[0].clientY - from.y;
      if (e.cancelable && !(overlay && scrollsWithin(target, overlay, dx, dy))) e.preventDefault();
    },
    { passive: false },
  );
}

/**
 * A sheet follows the finger (or mouse) downwards; far or fast enough lets go of it.
 * A finger can take it anywhere its content is already at the top; a mouse only by
 * the top strip, so text further down can still be selected.
 */
export function pullToDismiss(box: HTMLElement, dismiss: () => void, mouseAnywhere = false) {
  let from: { x: number; y: number; t: number } | null = null;
  let pulling = false;
  const offset = (y: number) => {
    box.style.translate = y ? `0 ${y}px` : '';
    box.style.transition = y ? 'none' : '';
  };
  const scroller = () => box.querySelector('.modal-body') ?? box;

  const begin = (target: Element, x: number, y: number, t: number) => {
    from = null;
    pulling = false;
    if (!phone() || target.closest('input, textarea, select, [contenteditable]')) return;
    const s = scroller();
    // The pinned title is a handle too.
    if (!target.closest('.modal-grab, .modal-body > h2') && s.contains(target) && s.scrollTop > 0) return;
    from = { x, y, t };
  };
  /** True while the sheet has the gesture. */
  const drag = (x: number, y: number) => {
    if (!from) return false;
    const dx = x - from.x,
      dy = y - from.y;
    if (!pulling) {
      if (dy < 0 || Math.abs(dx) > Math.abs(dy)) {
        if (Math.abs(dx) + Math.abs(dy) > 6) from = null;
        return false;
      }
      if (dy < 6) return true;
      pulling = true;
    }
    offset(Math.max(0, dy));
    return true;
  };
  const release = (y: number, t: number, cancelled: boolean) => {
    const was = from;
    from = null;
    if (!was || !pulling) return;
    const dy = y - was.y;
    if (!cancelled && (dy > 120 || (dy > 40 && dy / Math.max(1, t - was.t) > 0.5))) {
      buzz('tap');
      dismiss();
      // Where closing was refused, say to keep unsaved work, the sheet comes back up.
      setTimeout(() => offset(0), 60);
    } else offset(0);
  };

  // Touch events, because only they can keep the browser from scrolling once the sheet has the finger.
  const touchStart = (e: TouchEvent) => (e.touches.length === 1 ? begin(e.target as Element, e.touches[0].clientX, e.touches[0].clientY, e.timeStamp) : release(0, 0, true));
  const touchMove = (e: TouchEvent) => {
    if (drag(e.touches[0].clientX, e.touches[0].clientY) && e.cancelable) e.preventDefault();
  };
  const touchEnd = (e: TouchEvent) => release(e.changedTouches[0].clientY, e.timeStamp, e.type === 'touchcancel');

  const mouseDown = (e: PointerEvent) => {
    const target = e.target as Element;
    if (e.pointerType === 'touch' || e.button !== 0) return;
    if (!mouseAnywhere && e.clientY - box.getBoundingClientRect().top > 72) return;
    if (target.closest('button, a') && !mouseAnywhere) return;
    begin(target, e.clientX, e.clientY, e.timeStamp);
    if (!from) return;
    const move = (m: PointerEvent) => {
      drag(m.clientX, m.clientY);
    };
    const up = (u: PointerEvent) => {
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', up);
      // The click that ends a drag is not a click on whatever is under it.
      if (pulling) {
        const swallow = (c: Event) => {
          c.stopPropagation();
          c.preventDefault();
        };
        addEventListener('click', swallow, { capture: true, once: true });
        setTimeout(() => removeEventListener('click', swallow, true));
      }
      release(u.clientY, u.timeStamp, false);
    };
    addEventListener('pointermove', move);
    addEventListener('pointerup', up);
  };

  box.addEventListener('touchstart', touchStart, { passive: true });
  box.addEventListener('touchmove', touchMove, { passive: false });
  box.addEventListener('touchend', touchEnd);
  box.addEventListener('touchcancel', touchEnd);
  box.addEventListener('pointerdown', mouseDown);
  return () => {
    box.removeEventListener('touchstart', touchStart);
    box.removeEventListener('touchmove', touchMove);
    box.removeEventListener('touchend', touchEnd);
    box.removeEventListener('touchcancel', touchEnd);
    box.removeEventListener('pointerdown', mouseDown);
  };
}

/** Runs once, at start. */
export function setUpNative() {
  // Safari only shows pressed states once something listens for touches.
  document.addEventListener('touchstart', () => {}, { passive: true });

  holdPageStill();

  // The system bar takes the colour of whatever lies right under it: the trip's picture, the paper,
  // or either one dimmed by a sheet or window.
  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  const tint = () => {
    const { bars, tokens } = currentTheme();
    const dimmed = !!document.querySelector('dialog[open]:not(.ghost)');
    const picture = innerWidth < 900 && !!document.querySelector('.app.on-home .top:not(.scrolled)');
    // The signed-out front page opens under a night sky, once the splash is out of the way.
    const night = !!document.querySelector('.landing') && !document.querySelector('#splash:not(.out)');
    const colour = night ? tokens.night : picture ? (dimmed ? bars.photoDimmed : bars.photo) : dimmed ? bars.dimmed : bars.page;
    if (meta && meta.content !== colour) meta.content = colour;
  };
  onTheme(tint);
  new MutationObserver(tint).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['open', 'class'] });

  // An installed app can stay open for days: look for a new version whenever it comes back to the front.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible')
      void navigator.serviceWorker
        ?.getRegistration()
        .then((r) => r?.update())
        .catch(() => {});
  });
}

/** Where a sideways finger already means something else: painting days, swiping a card, typing, a timeline. */
const TAKEN = '.paint [data-day], .deck, input, textarea, select, [contenteditable], .gantt, dialog, .tabs, .trunk-rail';

/**
 * Swiping the page sideways goes to the neighbouring tab of the page. The content follows
 * the finger, holds back at either end, and the next one comes in from where it was pulled.
 */
export function useSwipeTabs<T extends string>(ids: readonly T[], at: T, go: (id: T) => void) {
  const ref = useRef<HTMLDivElement>(null);
  const now = useRef({ ids, at, go });
  now.current = { ids, at, go };
  const coming = useRef(0);
  useLayoutEffect(() => {
    const el = ref.current?.querySelector<HTMLElement>(':scope > .swap');
    if (!coming.current || !el) return;
    el.animate(
      [
        { translate: `${coming.current * 45}% 0`, opacity: 0 },
        { translate: '0 0', opacity: 1 },
      ],
      { duration: 280, easing: 'cubic-bezier(0.2, 0.8, 0.3, 1)' },
    );
    coming.current = 0;
  }, [at]);
  useEffect(() => {
    let from: { x: number; y: number; t: number } | null = null;
    let pulling = false,
      armed = false;
    const body = () => ref.current?.querySelector<HTMLElement>(':scope > .swap');
    // A view that is not one of the tabs has no neighbours.
    const next = (dx: number) => {
      const i = now.current.ids.indexOf(now.current.at);
      return i < 0 ? undefined : now.current.ids[i + (dx < 0 ? 1 : -1)];
    };
    const reset = () => {
      const el = body();
      if (el && el.style.translate) {
        el.style.transition = 'translate 0.22s var(--ease), opacity 0.22s';
        el.style.translate = el.style.opacity = '';
        setTimeout(() => {
          el.style.transition = '';
        }, 230);
      }
      from = null;
      pulling = armed = false;
    };
    const start = (e: TouchEvent) => {
      reset();
      const target = e.target as Element;
      if (e.touches.length !== 1 || document.querySelector(OVERLAY) || target.closest(TAKEN)) return;
      from = { x: e.touches[0].clientX, y: e.touches[0].clientY, t: e.timeStamp };
    };
    const move = (e: TouchEvent) => {
      const el = body();
      if (!from || !el) return;
      const dx = e.touches[0].clientX - from.x,
        dy = e.touches[0].clientY - from.y;
      if (!pulling) {
        if (Math.abs(dx) < 12 && Math.abs(dy) < 12) return;
        // Mostly up or down is scrolling, and stays so for this touch.
        if (Math.abs(dx) < Math.abs(dy) * 1.4 || scrollsWithin(e.target as Element, document.body, dx, 0)) {
          from = null;
          return;
        }
        pulling = true;
      }
      if (e.cancelable) e.preventDefault();
      const open = next(dx) !== undefined;
      el.style.transition = 'none';
      el.style.translate = `${open ? dx * 0.6 : dx * 0.15}px 0`;
      el.style.opacity = open ? String(1 - Math.min(0.5, Math.abs(dx) / 500)) : '';
      // A tick the moment letting go would switch.
      const far = open && Math.abs(dx) > Math.min(110, innerWidth * 0.28);
      if (far && !armed) buzz('tick');
      armed = far;
    };
    const end = (e: TouchEvent) => {
      if (!from || !pulling) return reset();
      const dx = e.changedTouches[0].clientX - from.x;
      const id = next(dx);
      const flick = Math.abs(dx) > 45 && Math.abs(dx) / Math.max(1, e.timeStamp - from.t) > 0.45;
      if (e.type === 'touchcancel' || id === undefined || !(armed || flick)) return reset();
      from = null;
      pulling = armed = false;
      coming.current = dx < 0 ? 1 : -1;
      buzz('tap');
      now.current.go(id);
    };
    addEventListener('touchstart', start, { passive: true });
    addEventListener('touchmove', move, { passive: false });
    addEventListener('touchend', end);
    addEventListener('touchcancel', end);
    return () => {
      removeEventListener('touchstart', start);
      removeEventListener('touchmove', move);
      removeEventListener('touchend', end);
      removeEventListener('touchcancel', end);
    };
  }, []);
  return ref;
}
