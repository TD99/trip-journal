import { useState } from 'react';
import { useHistory, useTrip } from '../data/trip.tsx';
import { ask } from '../data/ask.ts';
import { notify } from '../data/sync.ts';
import { archiveIdea, decide, saveAvailability, saveIdeas, saveNote, savePlanningNotes, setRsvp, updateTrip } from '../data/actions.ts';
import { diff, GROUPS, type Entry, type Values } from '../domain/history.ts';
import { fmt, fmtRange } from '../domain/dates.ts';
import { categoryLabel, type Availability, type Day, type DayStatus, type Decision, type IdeaContent, type RouteBlock, type Rsvp, type Trip } from '../domain/types.ts';
import { Icon, Unfold, type IconName } from './bits.tsx';
import { Person } from './Person.tsx';
import { targetLabel } from './Notes.tsx';
import { DECISIONS } from './Decision.tsx';

const ICONS: Record<Entry['kind'], IconName> = {
  idea: 'cards',
  route: 'pin',
  files: 'folder',
  trip: 'gear',
  planning: 'pen',
  decision: 'check',
  person: 'people',
  rsvp: 'ticket',
  calendar: 'calendar',
  note: 'pen',
  vote: 'star',
};
const ANSWER: Record<string, string> = { coming: 'coming', maybe: 'maybe coming', no: 'not coming', none: 'no answer' };
const DAY: Record<string, string> = { yes: 'free', maybe: 'tentative', no: 'can’t' };
const FIELD: Record<string, string> = {
  title: 'Title',
  summary: 'Description',
  category: 'Category',
  region: 'Area',
  sources: 'Links',
  route: 'Route',
  text: 'Text',
  windowStart: 'First day',
  windowEnd: 'Last day',
  extraDays: 'Days before and after',
  name: 'Name',
  description: 'Description',
  countries: 'Countries',
  timezone: 'Timezone',
  decisionsOpen: 'Group decisions',
  deleted: 'Deleted',
  folders: 'Folders',
  showFiles: 'Files page',
  role: 'Role',
  rsvp: 'Coming',
  decision: 'Group decision',
  signInEmail: 'Sign-in email',
  status: 'Status',
  tags: 'Tags',
  'image.url': 'Photo',
  'image.credit': 'Photo credit',
  'cover.image': 'Cover photo',
  'cover.accent': 'Cover colour',
  'facts.priceMin': 'Price from',
  'facts.priceMax': 'Price to',
  'facts.currency': 'Currency',
  'facts.durationHours': 'Hours needed',
  'facts.booking': 'Booking',
  'facts.setting': 'Setting',
  'facts.season': 'Season',
  arriveFrom: 'Arriving',
  arriveTo: 'Arriving until',
  leaveFrom: 'Leaving',
  leaveTo: 'Leaving until',
  origin: 'Travelling from',
};
const label = (key: string) =>
  FIELD[key] ??
  key
    .replace(/^facts\./, '')
    .replace(/([A-Z])/g, ' $1')
    .replace(/^./, (c) => c.toUpperCase());

function show(key: string, v: unknown): string {
  if (key.startsWith('days.') && !v) return 'not answered';
  if (v === null || v === '' || (Array.isArray(v) && !v.length)) return 'nothing';
  if (key.startsWith('days.')) return DAY[v as string] ?? String(v);
  if (key === 'rsvp') return ANSWER[String(v)] ?? String(v);
  if (key === 'route') return (v as RouteBlock[]).map((b) => `${b.name} (${fmtRange(b.start, b.end)})`).join(', ') || 'no stops';
  if (key === 'folders') return (v as Trip['folders'])!.map((f) => f.name).join(', ');
  if (key === 'decision') return DECISIONS.find((d) => d.id === v)?.label ?? String(v);
  if (key === 'category') return categoryLabel(String(v));
  return Array.isArray(v) ? v.join(', ') : typeof v === 'boolean' ? (v ? 'yes' : 'no') : String(v);
}
/** Old against new, one field per block. */
function changes(e: Entry) {
  return diff(e.before, e.after)
    .filter((d) => !['provenance', 'verification', 'lastChecked'].includes(d.key))
    .map((d) => ({
      ...d,
      name: d.key.startsWith('days.') ? fmt(d.key.slice(5)) : label(d.key),
    }));
}

export function useSentence() {
  const { trip, names, ideas } = useTrip();
  const where = (target: string) => (target.startsWith('idea:') ? (ideas.find((i) => i.id === target.slice(5))?.title ?? 'an idea') : targetLabel(target));
  return (e: Entry): string => {
    const restored = e.action === 'restore';
    switch (e.kind) {
      case 'idea':
        return `${{ add: 'added', edit: 'edited', remove: 'removed', restore: 'restored' }[e.action]} ${e.label}`;
      case 'route':
        return restored ? 'brought back an earlier route' : 'changed the route';
      case 'files':
        return restored ? 'brought back earlier folders' : 'changed the folders';
      case 'trip':
        return e.after && 'deleted' in e.after
          ? e.after.deleted
            ? 'deleted the trip'
            : 'restored the trip'
          : e.action === 'add'
            ? `started ${e.label || trip.name}`
            : restored
              ? 'brought back earlier trip details'
              : 'changed the trip details';
      case 'planning':
        return restored ? 'brought back earlier planning notes' : 'edited the planning notes';
      case 'decision': {
        const next = DECISIONS.find((d) => d.id === (e.after?.decision ?? null))!;
        return `marked ${e.label} as ${next.label.toLowerCase()}`;
      }
      case 'person':
        // An admin's own coming and going reads as such.
        if (e.target === e.by) return e.action === 'add' ? 'joined as admin' : e.action === 'remove' ? 'left the trip' : 'changed their own role';
        return e.action === 'add' ? (e.after?.admin ? 'joined as admin' : `added ${e.label}`) : e.action === 'remove' ? `removed ${e.label}` : `changed ${e.label}’s access`;
      case 'rsvp':
        return e.target === e.by ? `answered: ${ANSWER[String(e.after?.rsvp)]}` : `set ${e.label} to ${ANSWER[String(e.after?.rsvp)]}`;
      case 'calendar': {
        const n = Object.keys((e.after?.days as Values) ?? {}).length;
        return n ? `marked ${n} day${n === 1 ? '' : 's'}` : 'updated their travel details';
      }
      case 'note':
        return `${{ add: 'wrote', edit: 'edited', remove: 'deleted', restore: 'brought back' }[e.action]} a note on ${where(e.target)}`;
      case 'vote':
        return `${e.action === 'remove' ? 'took back an answer on' : 'answered'} ${names[e.target] ?? e.label}`;
    }
  };
}

/** Whether putting `was` back would change anything. */
const differs = (was: Values, now: object) =>
  diff(was, now as Values).some((d) => {
    const [top, sub] = d.key.split('.');
    return top === 'days' ? sub in (was.days as Values) : top in was;
  });

/** Puts back what was there before this change. That is itself a new change: the log only ever grows. */
function useRestore() {
  const { trip, me, roster, ideas, decisions, notes, planningNotes, availability, canEdit, isOrganizer } = useTrip();
  return (e: Entry): (() => void) | null => {
    const was = e.before as Record<string, unknown> | null;
    const idea = ideas.find((i) => i.id === e.target);
    switch (e.kind) {
      case 'route':
        return canEdit && was && differs(was, trip) ? () => updateTrip(trip, was as Partial<Trip>, 'restore') : null;
      case 'files':
        return canEdit && was && differs(was, trip) ? () => updateTrip(trip, was as Partial<Trip>, 'restore') : null;
      case 'trip':
        return isOrganizer && was && differs(was, trip) ? () => updateTrip(trip, was as Partial<Trip>, 'restore') : null;
      case 'planning':
        return canEdit && was && was.text !== planningNotes ? () => savePlanningNotes(trip.id, String(was.text), planningNotes, 'restore') : null;
      case 'decision': {
        const now = decisions[e.target] ?? null;
        return canEdit && was && idea && was.decision !== now ? () => decide(trip.id, idea, me.id, was.decision as Decision | null, now, 'restore') : null;
      }
      case 'idea':
        if (!canEdit || !idea) return null;
        if (e.action === 'remove') return idea.status === 'archived' ? () => archiveIdea(trip.id, me.id, idea, 'published') : null;
        return was?.title && differs(was, idea) ? () => saveIdeas(trip.id, me.id, [{ draft: was as unknown as IdeaContent, existing: idea }], 'restore') : null;
      // Notes and days are their owner's to put back.
      case 'note': {
        const now = notes.find((n) => n.memberId === me.id && n.target === e.target)?.text ?? '';
        const then = String(was?.text ?? '');
        return e.by === me.id && now !== then ? () => saveNote(trip.id, me.id, e.target, then, now, 'restore') : null;
      }
      case 'calendar':
        return e.by === me.id && was && me.rsvp !== 'no' && differs(was, availability[me.id] ?? {})
          ? () => saveAvailability(trip.id, me.id, was as { days?: Record<Day, DayStatus | null> } & Partial<Availability>, availability[me.id], 'restore')
          : null;
      case 'rsvp': {
        const who = roster.find((m) => m.id === e.target);
        return who && was && who.rsvp !== was.rsvp && (who.id === me.id || isOrganizer) ? () => setRsvp(trip.id, who, was.rsvp as Rsvp) : null;
      }
      default:
        return null;
    }
  };
}

export const time = (at: number) => new Date(at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
export function dayName(at: number, now: number) {
  const d = new Date(at),
    today = new Date(now);
  const days = Math.round((new Date(today.toDateString()).getTime() - new Date(d.toDateString()).getTime()) / 86_400_000);
  return days === 0 ? 'Today' : days === 1 ? 'Yesterday' : d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
}

/** Short values side by side; long text as one passage with only the changed part marked. */
function Delta({ name, from, to }: { name: string; from: string; to: string }) {
  const long = from.length + to.length > 60 || (from + to).includes('\n');
  let start = 0,
    end = 0;
  if (long) {
    while (start < from.length && from[start] === to[start]) start++;
    while (end < Math.min(from.length, to.length) - start && from[from.length - 1 - end] === to[to.length - 1 - end]) end++;
  }
  const gone = from.slice(start, from.length - end),
    came = to.slice(start, to.length - end);
  return (
    <div className="delta">
      {name && <dt>{name}</dt>}
      <dd className={long ? 'passage' : 'pair'}>
        {long && (
          <>
            {start > 50 && '…'}
            {from.slice(Math.max(0, start - 50), start)}
          </>
        )}
        {gone && <del>{gone}</del>}
        {!long && <span aria-label="became">→</span>}
        {came && <ins>{came}</ins>}
        {long && (
          <>
            {from.slice(from.length - end).slice(0, 50)}
            {end > 50 && '…'}
          </>
        )}
      </dd>
    </div>
  );
}

export function Timeline({ entries }: { entries: Entry[] }) {
  const { names, now } = useTrip();
  const sentence = useSentence();
  const restore = useRestore();
  const [open, setOpen] = useState<string | null>(null);
  const days = [...new Set(entries.map((e) => dayName(e.at, now)))];
  return (
    <>
      {days.map((day) => (
        <section key={day} className="stack tight">
          <h3 className="log-day">{day}</h3>
          <ol className="log">
            {entries
              .filter((e) => dayName(e.at, now) === day)
              .map((e) => {
                const rows = changes(e);
                const back = open === e.id ? restore(e) : null;
                const expandable = rows.length > 0;
                const line = (
                  <>
                    <span className="log-text">
                      <strong>{names[e.by] ?? 'Admin'}</strong> {sentence(e)}
                      <span className="log-meta">
                        <Icon name={ICONS[e.kind]} size={14} />
                        {time(e.at)}
                      </span>
                    </span>
                    {expandable && (
                      <span className="log-more">
                        <Icon name="down" size={18} />
                      </span>
                    )}
                  </>
                );
                return (
                  <li key={e.id} className={open === e.id ? 'open' : ''}>
                    <Person id={e.by} size={32} />
                    <div>
                      {expandable ? (
                        <button type="button" className="log-head" aria-expanded={open === e.id} onClick={() => setOpen(open === e.id ? null : e.id)}>
                          {line}
                        </button>
                      ) : (
                        <div className="log-head">{line}</div>
                      )}
                      {expandable && (
                        <Unfold open={open === e.id}>
                          <div className="log-diff">
                            <dl>
                              {rows.map((r) => (
                                <Delta key={r.key} name={r.key === 'text' ? '' : r.name} from={show(r.key, r.from)} to={show(r.key, r.to)} />
                              ))}
                            </dl>
                            {back && (
                              <button
                                type="button"
                                className="btn quiet small"
                                onClick={async () => {
                                  if (await ask({ title: 'Put it back?', text: 'It returns to how it was before this change. Anything newer in the same place is replaced.', yes: 'Restore' })) {
                                    back();
                                    setOpen(null);
                                    notify('Restored');
                                  }
                                }}
                              >
                                <Icon name="undo" size={16} />
                                Restore
                              </button>
                            )}
                          </div>
                        </Unfold>
                      )}
                    </div>
                  </li>
                );
              })}
          </ol>
        </section>
      ))}
    </>
  );
}

const STEP = 100;

/** Everything, for organizers: a tab under Organize. */
export function History() {
  const { trip, roster } = useTrip();
  const [count, setCount] = useState(STEP);
  const [kind, setKind] = useState('all');
  const [who, setWho] = useState('');
  const [last, setLast] = useState<ReturnType<typeof useHistory>>(null);
  const fresh = useHistory(trip.id, count);
  // Keep the list on screen while a longer one loads.
  if (fresh && fresh !== last) setLast(fresh);
  const entries = fresh ?? last;
  const kinds = GROUPS.find((g) => g.id === kind)?.kinds;
  const shown = (entries ?? []).filter((e) => (!kinds || kinds.includes(e.kind)) && (!who || e.by === who));
  return (
    <div className="stack">
      <div className="chips scroll" role="group" aria-label="Kind of change">
        {[{ id: 'all', label: 'Everything' }, ...GROUPS].map((g) => (
          <button key={g.id} type="button" className="chip" aria-pressed={kind === g.id} onClick={() => setKind(g.id)}>
            {g.label}
          </button>
        ))}
      </div>
      <div className="chips scroll" role="group" aria-label="Person">
        {[{ id: '', name: 'Anyone' }, ...roster].map((m) => (
          <button key={m.id} type="button" className="chip" aria-pressed={who === m.id} onClick={() => setWho(m.id)}>
            {m.name}
          </button>
        ))}
      </div>
      {!entries ? (
        <p className="soft">Loading the history.</p>
      ) : shown.length ? (
        <Timeline entries={shown} />
      ) : (
        <div className="panel empty">
          <h2>Nothing yet</h2>
          <p>{entries.length ? 'No changes match these filters.' : 'Changes appear here from now on.'}</p>
        </div>
      )}
      {entries && entries.length >= count && (
        <button type="button" className="btn quiet" onClick={() => setCount(count + STEP)}>
          Show older changes
        </button>
      )}
    </div>
  );
}
