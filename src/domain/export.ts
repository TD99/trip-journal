import { inBucket, MIN_DECISIVE, MIN_RESPONSE, type ItemResult } from './results.ts';
import { categoryLabel } from './types.ts';

export interface ExportInput {
  tripName: string;
  results: ItemResult[];
  cohortName: string;
  cohortSize: number;
  memberNames: Record<string, string>;
  notes: { memberId: string; ideaId: string; text: string }[];
  analysedOn: string;
}

const state = (r: ItemResult) => (!r.ready ? 'needs input' : inBucket(r, 'split') ? 'split' : inBucket(r, 'agreed') ? 'broad agreement' : 'ready to discuss');

const rows = ({ results, notes, memberNames }: ExportInput) =>
  results.map((r) => ({
    id: r.ideaId,
    title: r.item.title,
    category: categoryLabel(r.item.category),
    region: r.item.region,
    eligible: r.eligible,
    yes: r.yes,
    mustDo: r.must,
    no: r.no,
    skipped: r.skip,
    unanswered: r.unanswered,
    changedSinceVoting: r.stale,
    support: `${r.positive}/${r.eligible}`,
    decisiveSupport: r.decisive ? `${r.positive}/${r.decisive}` : '',
    participation: `${r.responses}/${r.eligible}`,
    state: state(r),
    sourceStatus: r.item.verification,
    lastChecked: r.item.lastChecked ?? '',
    sources: r.item.sources.join(' '),
    notes: notes
      .filter((n) => n.ideaId === r.ideaId)
      .map((n) => `${memberNames[n.memberId] ?? 'Former member'}: ${n.text}`)
      .join(' | '),
  }));

// A leading =, +, - or @ would run as a formula in a spreadsheet.
const cell = (v: unknown) => {
  let s = String(v ?? '');
  if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function toCsv(input: ExportInput) {
  const data = rows(input).map((r) => ({ ...r, cohort: input.cohortName, analysedOn: input.analysedOn }));
  if (!data.length) return '';
  const head = Object.keys(data[0]);
  return [head.join(','), ...data.map((d) => head.map((h) => cell(d[h as keyof typeof d])).join(','))].join('\n');
}

export function toJson(input: ExportInput) {
  return JSON.stringify(
    {
      trip: input.tripName,
      cohort: { name: input.cohortName, size: input.cohortSize },
      analysedOn: input.analysedOn,
      ideas: rows(input),
    },
    null,
    2,
  );
}

export function toMarkdown(input: ExportInput) {
  const e = input.cohortSize;
  const line = (r: ReturnType<typeof rows>[number]) =>
    `- **${r.title.replace(/[*_[\]<>]/g, '')}** (${r.region || 'anywhere'}): support ${r.support}, ${r.mustDo} must-do, ${r.no} no, ${r.skipped} skipped, ${r.unanswered} unanswered; sources ${r.sourceStatus}${r.lastChecked ? `, checked ${r.lastChecked}` : ''}${r.notes ? `\n  - Notes: ${r.notes}` : ''}`;
  const all = rows(input);
  const section = (title: string, s: string) => {
    const list = all.filter((r) => r.state === s);
    return list.length ? `\n## ${title}\n\n${list.map(line).join('\n')}\n` : '';
  };
  return `# ${input.tripName}

Analysed ${input.analysedOn}. Cohort: ${input.cohortName} (${e} people).
Each idea counts only those who will be in its area. It is ready to discuss once ${MIN_RESPONSE * 100}% of them have answered and ${MIN_DECISIVE * 100}% said yes, must-do or no.
${section('Broad agreement', 'broad agreement')}${section('Ready to discuss', 'ready to discuss')}${section('Split opinions', 'split')}${section('Needs more input (not a group result)', 'needs input')}`;
}
