// Follows the on-screen keyboard. Closing it (back gesture, its own button) leaves the field
// focused, so focus says nothing about whether it is there; the height left on screen does.

/** A keyboard leaves less than this share of the height; a browser's own bars leave more. */
const LEFT_OVER = 0.75;

const TYPING = 'textarea, [contenteditable="true"], input:not([type="checkbox"], [type="radio"], [type="range"], [type="color"], [type="date"], [type="file"], [type="button"], [type="submit"])';

/** Whether the keyboard is up, from the width, the visible height and whether a text field has the focus. */
export function keyboardTracker() {
  // The height without a keyboard, for each width the screen has had.
  const full = new Map<number, number>();
  let last = 0;
  return (width: number, height: number, typing: boolean) => {
    // A width first seen while typing means the phone was turned: the old width is about the new height.
    full.set(width, typing ? Math.max(full.get(width) ?? (last || height), height) : height);
    last = width;
    return typing && height < full.get(width)! * LEFT_OVER;
  };
}

/** Sets `data-keyboard` on the page while the keyboard is up, for the styles to move the bars away. */
export function watchKeyboard() {
  const view = window.visualViewport;
  if (!view) return;
  const track = keyboardTracker();
  const page = document.documentElement;
  let open = false;
  const measure = () => {
    const field = document.activeElement?.closest<HTMLElement>(TYPING);
    // Times the scale, so that zooming in does not look like a keyboard.
    const now = track(page.clientWidth, view.height * view.scale, !!field);
    if (now === open) return;
    open = now;
    page.toggleAttribute('data-keyboard', open);
    if (open) requestAnimationFrame(() => field?.scrollIntoView({ block: 'nearest' }));
    // Putting the keyboard away is being done with a one-line field, which saves when it loses focus.
    else if (field instanceof HTMLInputElement) field.blur();
  };
  view.addEventListener('resize', measure);
  addEventListener('focusin', measure);
  measure();
}
