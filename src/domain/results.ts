import type { Ballots, Choice, Idea } from './types.ts';

/** An idea is ready to discuss once enough people answered, and enough of them took a side. */
export const MIN_RESPONSE = 0.75;
export const MIN_DECISIVE = 0.6;

export interface ItemResult {
  ideaId: string;
  item: Idea;
  eligible: number;
  yes: number;
  must: number;
  no: number;
  skip: number;
  unanswered: number;
  /** Responses cast on an older version of the idea, to be reconsidered. */
  stale: number;
  positive: number;
  decisive: number;
  responses: number;
  /** positive / eligible */
  support: number;
  /** positive / decisive, null when nobody decided */
  decisiveSupport: number | null;
  participation: number;
  ready: boolean;
  byMember: Record<string, Choice | null>;
}

// The epsilon keeps 0.6 * 5 from rounding up to 4.
export const needed = (share: number, eligible: number) => Math.ceil(share * eligible - 1e-9);

export function itemResult(ideaId: string, item: Idea, cohort: string[], ballots: Ballots): ItemResult {
  const n = { yes: 0, must: 0, no: 0, skip: 0 };
  let stale = 0;
  const byMember: Record<string, Choice | null> = {};
  for (const id of cohort) {
    const vote = ballots[id]?.[ideaId];
    byMember[id] = vote?.c ?? null;
    if (!vote) continue;
    n[vote.c]++;
    if (vote.v < item.version) stale++;
  }
  const eligible = cohort.length;
  const positive = n.yes + n.must;
  const decisive = positive + n.no;
  const responses = decisive + n.skip;
  return {
    ideaId,
    item,
    eligible,
    ...n,
    stale,
    positive,
    decisive,
    responses,
    unanswered: eligible - responses,
    support: eligible ? positive / eligible : 0,
    decisiveSupport: decisive ? positive / decisive : null,
    participation: eligible ? responses / eligible : 0,
    ready: eligible > 0 && stale === 0 && responses >= needed(MIN_RESPONSE, eligible) && decisive >= needed(MIN_DECISIVE, eligible),
    byMember,
  };
}

/** Group support first, must-dos break ties, then less opposition. */
export const compareResults = (a: ItemResult, b: ItemResult) => b.support - a.support || b.must - a.must || a.no - b.no || a.item.title.localeCompare(b.item.title);

/** `there` leaves out, idea by idea, those who will not be where it is: neither a vote nor somebody still to answer. */
export function ideaResults(ideas: Record<string, Idea>, ballots: Ballots, cohort: string[], there: (memberId: string, idea: Idea) => boolean = () => true): ItemResult[] {
  return Object.entries(ideas)
    .map(([id, item]) =>
      itemResult(
        id,
        item,
        cohort.filter((m) => there(m, item)),
        ballots,
      ),
    )
    .sort(compareResults);
}

export type Bucket = 'top' | 'must' | 'agreed' | 'split' | 'open' | 'skipped';

export function inBucket(r: ItemResult, bucket: Bucket) {
  const quarter = Math.max(2, needed(0.25, r.eligible));
  switch (bucket) {
    case 'top':
      return r.positive > 0;
    case 'must':
      return r.must >= quarter;
    case 'agreed':
      return r.ready && r.no === 0 && r.support >= 0.75;
    case 'split':
      return r.positive >= quarter && r.no >= quarter;
    case 'open':
      return !r.ready;
    case 'skipped':
      return r.skip > 0 || (r.ready && r.support < 0.25);
  }
}

export interface Progress {
  answered: number;
  total: number;
  skipped: number;
  reconsider: number;
}

export function progress(ideas: Record<string, Idea>, ballots: Ballots, memberId: string): Progress {
  const p: Progress = { answered: 0, total: 0, skipped: 0, reconsider: 0 };
  for (const [ideaId, item] of Object.entries(ideas)) {
    const vote = ballots[memberId]?.[ideaId];
    p.total++;
    if (!vote) continue;
    p.answered++;
    if (vote.c === 'skip') p.skipped++;
    if (vote.v < item.version) p.reconsider++;
  }
  return p;
}
