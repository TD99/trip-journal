import type { Ballot, Choice, IdeaContent } from './types.ts';

export type Cards = Record<string, Pick<IdeaContent, 'region' | 'category'> & { version: number }>;

/** FNV-1a, so each member gets their own order that survives reloads and new ideas. */
export function hash(s: string) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return h >>> 0;
}

/** Take one from each group in turn. */
function roundRobin<T>(groups: T[][]): T[] {
  const out: T[] = [];
  for (let i = 0; groups.some((g) => i < g.length); i++) for (const g of groups) if (i < g.length) out.push(g[i]);
  return out;
}

function groupBy<T>(list: T[], key: (t: T) => string): T[][] {
  const m = new Map<string, T[]>();
  for (const t of list) m.set(key(t), [...(m.get(key(t)) ?? []), t]);
  return [...m.values()];
}

/**
 * Every idea, shuffled for this member and interleaved by region and category.
 * Votes never influence the order.
 */
export function deckOrder(cards: Cards, seed: string): string[] {
  const shuffled = Object.keys(cards).sort((a, b) => hash(`${seed}:${a}`) - hash(`${seed}:${b}`) || a.localeCompare(b));
  const regions = groupBy(shuffled, (id) => cards[id].region);
  return roundRobin(regions.map((ids) => roundRobin(groupBy(ids, (id) => cards[id].category))));
}

/** Cards still to answer: changed ideas first, then unanswered. */
export function openCards(cards: Cards, seed: string, ballot: Ballot | undefined): string[] {
  const order = deckOrder(cards, seed);
  const stale = order.filter((id) => ballot?.[id] && ballot[id].v < cards[id].version);
  return [...stale, ...order.filter((id) => !ballot?.[id])];
}

/** One answer given on this device, which undo can take back. */
export interface Answered {
  id: string;
  choice: Choice;
  previous?: Choice;
  /** The version of the idea that was answered. */
  v: number;
}

/**
 * The history up to and including the newest answer that may still be taken back, so that it is last.
 * One changed elsewhere, or whose idea is gone, is passed over rather than overwritten.
 */
export function undoable(history: Answered[], cards: Cards, ballot: Ballot | undefined): Answered[] {
  for (let i = history.length - 1; i >= 0; i--) {
    const { id, choice, v } = history[i];
    if (cards[id] && ballot?.[id]?.c === choice && ballot[id].v === v) return history.slice(0, i + 1);
  }
  return [];
}

/** Of the cards still to answer, those that were settled in an earlier look: their answer was taken back. */
export const takenBack = (open: string[], cards: Cards, before: Ballot | undefined): string[] => open.filter((id) => (before?.[id]?.v ?? -1) >= cards[id].version);
