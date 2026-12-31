// The highlight behind the chosen tab slides to the next one. CSS can follow a choice by itself
// only in Chrome (anchor positioning), so the place of the chosen one is measured here.

const ROWS = '.segment, .tabs';
const CHOSEN = ':scope > [aria-pressed="true"], :scope > .tab.active, :scope > .pop:has(.more.on)';

function place(row: HTMLElement) {
  const chosen = row.querySelector<HTMLElement>(CHOSEN);
  if (!chosen?.offsetWidth) return delete row.dataset.thumb;
  for (const [name, value] of [
    ['x', chosen.offsetLeft],
    ['y', chosen.offsetTop],
    ['w', chosen.offsetWidth],
    ['h', chosen.offsetHeight],
  ] as const)
    row.style.setProperty(`--thumb-${name}`, `${value}px`);
  row.dataset.thumb = '';
}

/** Keeps every row of tabs on the page told where its chosen one is. */
export function followChosen() {
  let waiting = 0;
  const sizes = new ResizeObserver(() => soon());
  const update = () => {
    waiting = 0;
    for (const row of document.querySelectorAll<HTMLElement>(ROWS)) {
      // A row that changes size moves its tabs.
      sizes.observe(row);
      place(row);
    }
  };
  const soon = () => {
    waiting ||= requestAnimationFrame(update);
  };
  new MutationObserver(soon).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['aria-pressed', 'class'] });
  soon();
}
