// Vibration feedback for touch screens. Android browsers support it; iPhones offer web apps no vibration, so it stays silent there.

const PATTERNS = { tick: 6, tap: 10, yes: 18, no: [14, 50, 14], must: [14, 40, 30], error: [30, 60, 30] };
export type Feel = keyof typeof PATTERNS;

export function buzz(feel: Feel) {
  if (matchMedia('(pointer: coarse)').matches) navigator.vibrate?.(PATTERNS[feel]);
}

/** Every control answers a tap; the three votes each feel different. */
export function listenForTaps() {
  addEventListener(
    'click',
    (e) => {
      const el = (e.target as Element).closest?.('button:not(:disabled), a[href], summary, input[type="checkbox"]');
      if (!el) return;
      const vote = el.closest('.answer') && (['yes', 'no', 'must'] as const).find((c) => el.classList.contains(c));
      buzz(vote || 'tap');
    },
    true,
  );
}
