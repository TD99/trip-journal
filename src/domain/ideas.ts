import { CATEGORIES, FACT_CHOICES, type CategoryId, type Facts, type Idea, type IdeaContent } from './types.ts';
import { isDay } from './dates.ts';
import { cleanLink, linkProblem, LINK_LIMIT } from './links.ts';

export const LIMITS = { title: 120, summary: 900, region: 60, tag: 30, tags: 8, sources: 6, url: LINK_LIMIT };

export function safeUrl(u: unknown): string | null {
  if (typeof u !== 'string' || u.length > LIMITS.url) return null;
  try {
    const url = new URL(u.trim());
    return url.protocol === 'https:' ? url.href : null;
  } catch {
    return null;
  }
}

/** Tags, and any `<` that could still open one, until none is left: taking one out can leave another. */
function untag(text: string) {
  let before;
  do {
    before = text;
    text = text.replace(/<[^<>]*>|<+(?=[a-z!/?])/gi, '');
  } while (text !== before);
  return text;
}

/** Imported text is untrusted: drop markup and control characters. React escapes the rest. */
export const cleanText = (v: unknown, max: number) =>
  untag(String(v ?? ''))
    .replace(/[\u0000-\u0008\u000b-\u001f]/g, '')
    .trim()
    .slice(0, max);

export const emptyContent = (provenance: IdeaContent['provenance'] = 'member'): IdeaContent => ({
  title: '',
  summary: '',
  category: 'activities',
  tags: [],
  region: '',
  facts: {},
  sources: [],
  verification: 'unchecked',
  lastChecked: null,
  image: null,
  provenance,
});

export function validate(c: IdeaContent) {
  const errors: string[] = [];
  if (c.title.trim().length < 3) errors.push('Add a title of at least 3 characters.');
  if (c.summary.trim().length < 15) errors.push('Add a description of at least 15 characters.');
  if (!CATEGORIES.some((x) => x.id === c.category)) errors.push('Choose a category.');
  if (c.title.length > LIMITS.title || c.summary.length > LIMITS.summary) errors.push('The text is too long.');
  const { priceMin: lo, priceMax: hi, currency, durationHours } = c.facts;
  if ((lo !== undefined || hi !== undefined) && !/^[A-Z]{3}$/.test(currency ?? '')) errors.push('A price needs a three-letter currency such as EUR.');
  if ([lo, hi].some((n) => n !== undefined && !(n >= 0))) errors.push('Prices cannot be negative.');
  if (lo !== undefined && hi !== undefined && lo > hi) errors.push('The lowest price is above the highest.');
  if (durationHours !== undefined && !(durationHours > 0 && durationHours <= 720)) errors.push('Duration must be above zero.');
  const links = [...c.sources.map((s) => linkProblem(s, 'source link')), linkProblem(c.image?.url ?? '', 'photo link'), linkProblem(c.image?.page ?? '', 'photo page link')];
  errors.push(...links.filter((e): e is string => !!e));
  if (c.lastChecked && !isDay(c.lastChecked)) errors.push('The last-checked date is not a date.');
  return errors;
}

const STOP = new Set(['the', 'a', 'an', 'and', 'of', 'in', 'at', 'to', 'or', 'on', 'with', 'day', 'walk', 'museum']);
export const normalise = (s: string) =>
  s
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
const tokens = (s: string) =>
  new Set(
    normalise(s)
      .split(' ')
      .filter((t) => t && !STOP.has(t)),
  );

export interface Duplicate {
  id: string;
  title: string;
  level: 'exact' | 'likely';
  why: string;
}

/** Candidates for a human to compare. Nothing is ever merged automatically. */
export function findDuplicates(c: IdeaContent, existing: (IdeaContent & { id: string })[]): Duplicate[] {
  const mine = tokens(c.title);
  const out: Duplicate[] = [];
  for (const e of existing) {
    const sameTitle = normalise(e.title) === normalise(c.title);
    const sameRegion = normalise(e.region) === normalise(c.region);
    if (sameTitle && sameRegion && e.category === c.category) {
      out.push({ id: e.id, title: e.title, level: 'exact', why: 'same name, area and category' });
      continue;
    }
    const theirs = tokens(e.title);
    const common = [...mine].filter((t) => theirs.has(t)).length;
    const similarity = common / (new Set([...mine, ...theirs]).size || 1);
    const sharedSource = c.sources.some((s) => e.sources.includes(s));
    if (sameTitle || (sameRegion && similarity >= 0.6)) out.push({ id: e.id, title: e.title, level: 'likely', why: 'similar name' });
    else if (sharedSource && similarity >= 0.34) out.push({ id: e.id, title: e.title, level: 'likely', why: 'same source and similar name' });
  }
  return out;
}

/** A change to these invalidates the opinion people gave; wording fixes and new photos do not. */
export function isMaterialChange(before: Idea, after: IdeaContent) {
  const key = (c: IdeaContent) => JSON.stringify([c.facts.priceMin, c.facts.priceMax, c.facts.currency, c.facts.season, c.facts.booking, c.region, c.category]);
  return key(before) !== key(after);
}

export function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = [[]];
  let cell = '',
    quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') {
      rows.at(-1)!.push(cell);
      cell = '';
    } else if (ch === '\n') {
      rows.at(-1)!.push(cell);
      cell = '';
      rows.push([]);
    } else if (ch !== '\r') cell += ch;
  }
  rows.at(-1)!.push(cell);
  const [head, ...body] = rows.filter((r) => r.some((c) => c.trim()));
  if (!head) return [];
  return body.map((r) => Object.fromEntries(head.map((h, i) => [h.trim(), r[i] ?? ''])));
}

const num = (v: unknown) => (v === '' || v === null || v === undefined || Number.isNaN(Number(v)) ? undefined : Number(v));
const list = (v: unknown) => (Array.isArray(v) ? v : String(v ?? '').split(/[;|]/)).map((x) => String(x).trim()).filter(Boolean);

/** Turn an untrusted JSON object or CSV row into the draft shape. Unknown stays absent. */
export function toContent(raw: Record<string, unknown>, provenance: IdeaContent['provenance']): IdeaContent {
  const f = (typeof raw.facts === 'object' && raw.facts ? raw.facts : raw) as Record<string, unknown>;
  const facts: Facts = {};
  const set = <K extends keyof Facts>(k: K, v: Facts[K] | undefined) => {
    if (v !== undefined && v !== '') facts[k] = v;
  };
  set('priceMin', num(f.priceMin));
  set('priceMax', num(f.priceMax));
  set('currency', f.currency ? cleanText(f.currency, 3).toUpperCase() : undefined);
  set('priceBasis', f.priceBasis === 'person' || f.priceBasis === 'group' ? f.priceBasis : undefined);
  set('durationHours', num(f.durationHours));
  set('booking', f.booking === 'required' || f.booking === 'recommended' ? f.booking : undefined);
  set('setting', f.setting === 'indoor' || f.setting === 'outdoor' || f.setting === 'mixed' ? f.setting : undefined);
  for (const k of ['season', 'accessibility', 'groupSize', 'openingHours', 'station', 'bookAhead', 'tip'] as const) set(k, f[k] ? cleanText(f[k], 120) : undefined);
  for (const k of ['bestTime', 'effort', 'payment'] as const) set(k, Object.hasOwn(FACT_CHOICES[k], String(f[k])) ? (f[k] as never) : undefined);
  const image = raw.image && typeof raw.image === 'object' ? (raw.image as Record<string, unknown>) : null;
  const imageUrl = cleanLink(image ? image.url : raw.imageUrl).url;
  return {
    title: cleanText(raw.title, LIMITS.title),
    summary: cleanText(raw.summary ?? raw.description, LIMITS.summary),
    category: (CATEGORIES.some((c) => c.id === raw.category) ? raw.category : 'other') as CategoryId,
    tags: list(raw.tags)
      .slice(0, LIMITS.tags)
      .map((t) => cleanText(t, LIMITS.tag)),
    region: cleanText(raw.region ?? raw.destination, LIMITS.region),
    facts,
    sources: list(raw.sources ?? raw.sourceUrl)
      .map((u) => cleanLink(u).url)
      .filter((u): u is string => !!u)
      .slice(0, LIMITS.sources),
    verification: ['checked', 'estimate', 'conflicting'].includes(raw.verification as string) && provenance !== 'ai' ? (raw.verification as IdeaContent['verification']) : 'unchecked',
    lastChecked: isDay(raw.lastChecked) ? raw.lastChecked : null,
    image: imageUrl
      ? { url: imageUrl, page: cleanLink(image?.page ?? raw.imagePage).url ?? '', credit: cleanText(image?.credit ?? raw.imageCredit, 200), illustrative: Boolean(image?.illustrative) }
      : null,
    provenance,
  };
}

export function parseImport(text: string): Record<string, unknown>[] {
  const t = text.trim();
  if (t.startsWith('[') || t.startsWith('{')) {
    const data = JSON.parse(t);
    const rows = Array.isArray(data) ? data : data.ideas;
    if (!Array.isArray(rows)) throw new Error('Expected a list of ideas, or an object with an "ideas" list.');
    return rows.filter((r) => r && typeof r === 'object');
  }
  return parseCsv(t);
}

// Currencies written with their symbol; every other code is shown as it is.
const CURRENCY_SYMBOLS: Record<string, string> = { EUR: '€', JPY: '¥' };

export function priceLabel(f: Facts) {
  if (f.priceMin === undefined && f.priceMax === undefined) return null;
  const n = (v: number) => v.toLocaleString('en-GB');
  const lo = f.priceMin ?? f.priceMax!,
    hi = f.priceMax ?? f.priceMin!;
  if (hi === 0) return 'Free';
  const unit = f.currency ? (CURRENCY_SYMBOLS[f.currency] ?? `${f.currency} `) : '';
  return `${unit}${lo === hi ? n(lo) : `${n(lo)}–${n(hi)}`}${f.priceBasis ? ` per ${f.priceBasis}` : ''}`;
}
