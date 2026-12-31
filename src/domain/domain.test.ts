import { diff } from './history.ts';
import { describe, expect, it } from 'vitest';
import { answeredShare, blockPresence, ideasFor, isThere, memberFit, statusOn } from './availability.ts';
import { range, today, travelWindow } from './dates.ts';
import { deckOrder, openCards, takenBack, undoable } from './deck.ts';
import { toCsv } from './export.ts';
import { emptyContent, findDuplicates, parseImport, toContent, validate, cleanText, priceLabel } from './ideas.ts';
import { ideaResults, inBucket, progress } from './results.ts';
import { emptyAvailability, type Availability, type Ballots, type Choice, type Idea } from './types.ts';

const people = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const item = (title: string, region = 'Northport', version = 1): Idea => ({ ...emptyContent(), id: title, title, region, version, status: 'published', createdBy: 'a', updatedBy: 'a' });
const ballots = (ideaId: string, choices: Choice[], into: Ballots = {}) => {
  choices.forEach((c, i) => {
    (into[people[i]] ??= {})[ideaId] = { c, v: 1, t: 0 };
  });
  return into;
};
const avail = (from: string, to: string, status: 'yes' | 'maybe' | 'no' = 'yes', extra: Partial<Availability> = {}): Availability => ({
  ...emptyAvailability(),
  days: Object.fromEntries(range(from, to).map((d) => [d, status])),
  ...extra,
});

describe('results', () => {
  const r = { A: item('A'), B: item('B') };
  const b = ballots('A', ['yes', 'yes', 'yes', 'must']);
  ballots('B', ['yes', 'yes', 'yes', 'yes', 'must', 'no', 'no', 'no'], b);
  const one = (c: Choice[], version = 1) => ideaResults({ A: item('A', 'Northport', version) }, ballots('A', c), people)[0];

  it('ranks demonstrated support above unanimous partial support (brief example)', () => {
    const [first, second] = ideaResults(r, b, people);
    expect(first).toMatchObject({ ideaId: 'B', positive: 5, responses: 8, eligible: 8, ready: true });
    expect(second).toMatchObject({ ideaId: 'A', positive: 4, responses: 4, unanswered: 4, decisiveSupport: 1, support: 0.5, ready: false });
  });

  it('keeps every response type separate', () => {
    expect(one(['yes', 'must', 'no', 'skip'])).toMatchObject({ yes: 1, must: 1, no: 1, skip: 1, unanswered: 4, positive: 2, decisive: 3, responses: 4 });
  });

  it('needs 6 responses and 5 decisive out of 8', () => {
    expect(one(['yes', 'yes', 'yes', 'yes', 'yes', 'skip']).ready).toBe(true);
    expect(one(['yes', 'yes', 'yes', 'yes', 'skip', 'skip']).ready).toBe(false);
    expect(one(['yes', 'yes', 'yes', 'yes', 'yes']).ready).toBe(false);
  });

  it('never calls incomplete support agreement and shows opposition', () => {
    expect(inBucket(one(['yes', 'yes', 'yes']), 'agreed')).toBe(false);
    expect(inBucket(one(['must', 'must', 'yes', 'no', 'no', 'yes']), 'split')).toBe(true);
  });

  it('uses the chosen cohort as the denominator', () => {
    const [x] = ideaResults({ A: item('A') }, ballots('A', ['yes', 'yes', 'no']), ['a', 'c', 'h']);
    expect(x).toMatchObject({ eligible: 3, positive: 1, no: 1, unanswered: 1 });
  });

  it('flags votes cast on an older version', () => {
    expect(one(['yes', 'yes', 'yes', 'yes', 'yes', 'yes'], 2)).toMatchObject({ stale: 6, ready: false });
  });

  it('reports personal progress', () => {
    expect(progress(r, b, 'h')).toMatchObject({ answered: 1, total: 2 });
    expect(progress(r, b, 'a')).toMatchObject({ answered: 2 });
  });
});

describe('deck', () => {
  const items = Object.fromEntries(Array.from({ length: 30 }, (_, i) => [`i${i}`, item(`Idea ${i}`, i < 20 ? 'Northport' : 'Eastvale')]));
  it('gives everyone the same cards in their own stable order', () => {
    expect(deckOrder(items, 'a')).toEqual(deckOrder(items, 'a'));
    expect(deckOrder(items, 'a')).not.toEqual(deckOrder(items, 'b'));
    expect([...deckOrder(items, 'a')].sort()).toEqual(Object.keys(items).sort());
  });
  it('interleaves regions', () => {
    expect(
      deckOrder(items, 'a')
        .slice(0, 10)
        .filter((id) => items[id].region === 'Eastvale'),
    ).toHaveLength(5);
  });
  it('drops answered cards, including skipped, and brings changed ones back first', () => {
    const [x, y] = deckOrder(items, 'a');
    expect(openCards(items, 'a', { [x]: { c: 'skip', v: 1, t: 0 } })[0]).toBe(y);
    const changed = { ...items, [y]: { ...items[y], version: 2 } };
    expect(openCards(changed, 'a', { [y]: { c: 'yes', v: 1, t: 0 } })[0]).toBe(y);
  });
});

describe('availability', () => {
  const days = range('2027-09-01', '2027-09-05');
  const all = {
    full: avail('2027-09-01', '2027-09-05'),
    likely: avail('2027-09-01', '2027-09-05', 'maybe'),
    partial: avail('2027-09-01', '2027-09-05', 'yes', { leaveTo: '2027-09-03' }),
    unsure: avail('2027-09-01', '2027-09-02'),
    away: avail('2027-09-01', '2027-09-05', 'no'),
  };
  const ids = [...Object.keys(all), 'silent'];

  it('separates unknown from unavailable', () => {
    expect(statusOn(undefined, '2027-09-01')).toBe('unknown');
    expect(ids.map((id) => memberFit(id, all[id as keyof typeof all], days).fit)).toEqual(['full', 'likely', 'partial', 'unsure', 'away', 'unsure']);
  });

  it('treats an approximate arrival as tentative and earlier days as a conflict', () => {
    const a = avail('2027-09-01', '2027-09-05', 'yes', { arriveFrom: '2027-09-02', arriveTo: '2027-09-04' });
    expect(days.map((d) => statusOn(a, d))).toEqual(['no', 'maybe', 'maybe', 'yes', 'yes']);
  });

  it('counts completeness and block presence', () => {
    expect(answeredShare(all.unsure, '2027-09-01', '2027-09-05')).toEqual({ answered: 2, total: 5, missing: 3 });
    const p = blockPresence({ id: 'b', name: 'B', start: '2027-09-04', end: '2027-09-05' }, ids, all);
    expect(p.present.map((x) => x.memberId)).toEqual(['full', 'likely']);
    expect(p.absent.map((x) => x.memberId)).toEqual(['partial', 'away']);
    expect(p.unknown.map((x) => x.memberId)).toEqual(['unsure', 'silent']);
  });

  it('keeps calendar days fixed across timezones', () => {
    const instant = Date.UTC(2027, 7, 21, 16);
    expect(today('Pacific/Auckland', instant)).toBe('2027-08-22');
    expect(today('Europe/Zurich', instant)).toBe('2027-08-21');
    expect(range('2027-03-27', '2027-03-29')).toHaveLength(3);
  });
});

describe('ideas', () => {
  const base = { ...emptyContent(), title: 'Lighthouse Point', summary: 'Early walk up to the lighthouse.', region: 'Eastvale' };
  it('validates required fields, prices and links', () => {
    expect(validate(base)).toEqual([]);
    expect(validate({ ...base, facts: { priceMin: 5, priceMax: 2 } })).toHaveLength(2);
    expect(validate({ ...base, sources: ['javascript:alert(1)'] })).toHaveLength(1);
  });
  it('flags duplicates without flagging related places', () => {
    const existing = [{ ...base, id: '1' }];
    expect(findDuplicates({ ...base, title: 'Lighthouse  point' }, existing)[0].level).toBe('exact');
    expect(findDuplicates({ ...base, title: 'Eastvale Railway Museum' }, existing)).toEqual([]);
  });
  it('strips markup and unsafe links from imports, leaving unknowns empty', () => {
    const [row] = parseImport('title,description,category,sources\n"<b>Boat, night</b>",A river cruise past neon signs,activities,http://x.test;https://ok.test/a');
    const c = toContent(row, 'ai');
    expect(c).toMatchObject({ title: 'Boat, night', facts: {}, sources: ['https://ok.test/a'], verification: 'unchecked', provenance: 'ai', image: null });
  });
  it('neutralises spreadsheet formulas in CSV exports', () => {
    const results = ideaResults({ A: item('=HYPERLINK("x")') }, {}, people);
    const csv = toCsv({ tripName: 'T', results, cohortName: 'All', cohortSize: 8, memberNames: {}, notes: [], analysedOn: '2027-01-01' });
    expect(csv).toContain("'=HYPERLINK");
  });
});

describe('prices', () => {
  const range = { priceMin: 14, priceMax: 18 };
  it('shows euros and yen with their own symbol', () => {
    expect(priceLabel({ ...range, currency: 'EUR' })).toBe('€14–18');
    expect(priceLabel({ ...range, currency: 'JPY' })).toBe('¥14–18');
  });
  it('shows any other currency by its code', () => {
    expect(priceLabel({ ...range, currency: 'CHF' })).toBe('CHF 14–18');
    expect(priceLabel({ priceMin: 1500, currency: 'CHF', priceBasis: 'person' })).toBe('CHF 1,500 per person');
  });
  it('calls a price of nothing free', () => {
    expect(priceLabel({ priceMax: 0, currency: 'EUR' })).toBe('Free');
  });
});

describe('history', () => {
  it('lists only the fields that changed', () => {
    expect(diff({ title: 'Old', facts: { effort: 'easy' }, tags: ['a'] }, { title: 'New', facts: { effort: 'easy' }, tags: ['a'] })).toEqual([{ key: 'title', from: 'Old', to: 'New' }]);
  });
});

it('imported text keeps no markup, however it is broken', () => {
  expect(cleanText('<b>Boat</b> night', 100)).toBe('Boat night');
  for (const nasty of ['<script', '<<a>script>alert(1)', '<scr<b></b>ipt', '<!-- <<script', '</<x']) expect(cleanText(nasty, 100)).not.toMatch(/<[a-z!/?]/i);
  expect(cleanText('under < 5 euros, rated <3', 100)).toBe('under < 5 euros, rated <3');
});

describe('days around a trip', () => {
  const trip = { windowStart: '2027-08-22', windowEnd: '2027-09-19' };
  it('are five unless the trip says otherwise', () => {
    expect(travelWindow(trip)).toEqual({ first: '2027-08-17', last: '2027-09-24' });
    expect(travelWindow({ ...trip, extraDays: 14 })).toEqual({ first: '2027-08-08', last: '2027-10-03' });
    expect(travelWindow({ ...trip, extraDays: 0 })).toEqual({ first: '2027-08-22', last: '2027-09-19' });
  });
});

describe('undo', () => {
  const cards = { a: item('A'), b: item('B') };
  const history = [
    { id: 'a', choice: 'yes' as const, v: 1 },
    { id: 'b', choice: 'no' as const, v: 1 },
  ];
  const mine = { a: { c: 'yes' as const, v: 1, t: 0 }, b: { c: 'no' as const, v: 1, t: 0 } };
  it('takes back the newest answer', () => {
    expect(undoable(history, cards, mine)).toEqual(history);
  });
  it('passes over an answer changed elsewhere', () => {
    expect(undoable(history, cards, { ...mine, b: { c: 'must', v: 1, t: 1 } })).toEqual(history.slice(0, 1));
  });
  it('passes over a removed idea', () => {
    expect(undoable(history, { a: cards.a }, mine)).toEqual(history.slice(0, 1));
    expect(undoable(history, {}, mine)).toEqual([]);
  });
});

describe('an answer taken back elsewhere', () => {
  const cards = { a: item('A'), b: item('B', 'Northport', 2) };
  const before = { a: { c: 'yes' as const, v: 1, t: 0 }, b: { c: 'no' as const, v: 1, t: 0 } };
  it('brings its card back', () => {
    expect(takenBack(['a'], cards, before)).toEqual(['a']);
  });
  it('is not a new card, nor an idea that changed since', () => {
    expect(takenBack(['b'], cards, before)).toEqual([]);
    expect(takenBack(['a'], cards, undefined)).toEqual([]);
  });
});

describe('only where you will be', () => {
  const stop = (name: string, start: string, end: string) => ({ id: name + start, name, start, end, color: '' });
  const route = [stop('Tokyo', '2027-08-22', '2027-08-24'), stop('Kyoto & Nara', '2027-08-24', '2027-08-26'), stop('Tokyo', '2027-08-26', '2027-08-28')];
  const no = (from: string, to: string) => avail(from, to, 'no');

  it('counts a day that is free, tentative or not filled in', () => {
    for (const status of ['yes', 'maybe'] as const) expect(isThere(avail('2027-08-24', '2027-08-24', status), route, 'Kyoto')).toBe(true);
    expect(isThere(undefined, route, 'Kyoto')).toBe(true);
    expect(isThere(no('2027-08-24', '2027-08-25'), route, 'Nara')).toBe(true);
  });
  it('leaves out who cannot on every day, or flies in later', () => {
    expect(isThere(no('2027-08-24', '2027-08-26'), route, 'Kyoto')).toBe(false);
    expect(isThere({ ...emptyAvailability(), arriveFrom: '2027-08-27' }, route, 'Kyoto')).toBe(false);
  });
  it('counts an area that is not a stop, and one of two visits', () => {
    expect(isThere(no('2027-08-22', '2027-08-28'), route, 'Sapporo')).toBe(true);
    expect(isThere(no('2027-08-22', '2027-08-24'), route, 'Tokyo')).toBe(true);
  });
  it('brings an idea and its old vote back when the calendar changes', () => {
    const ideas = { k: item('K', 'Kyoto') };
    const votes = ballots('k', ['yes', 'no']);
    const results = (first: Availability) => ideaResults(ideas, votes, ['a', 'b'], (m, i) => isThere(m === 'a' ? first : undefined, route, i.region))[0];
    const away = no('2027-08-24', '2027-08-26');
    expect(results(away)).toMatchObject({ eligible: 1, yes: 0, no: 1, unanswered: 0 });
    expect(ideasFor(ideas, away, route)).toEqual({});
    expect(results(emptyAvailability())).toMatchObject({ eligible: 2, yes: 1, no: 1 });
  });
});
