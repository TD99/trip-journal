import { useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useTrip } from '../data/trip.tsx';
import { savePlanningNotes, setRsvp, updateTrip } from '../data/actions.ts';
import { answeredShare, blockPresence, ideasFor } from '../domain/availability.ts';
import { diffDays, fmt, fmtRange, today } from '../domain/dates.ts';
import { openCards } from '../domain/deck.ts';
import { progress } from '../domain/results.ts';
import { notify, reportError } from '../data/sync.ts';
import { ask } from '../data/ask.ts';
import { stopColor, type Member, type RouteBlock, type Rsvp } from '../domain/types.ts';
import { Clip, Icon, Modal, Unfold, type IconName } from './bits.tsx';
import { PartGuard, QuietGuard, WindowGuard } from './Guard.tsx';
import { Person } from './Person.tsx';
import { Markdown } from './Markdown.tsx';
import { RichEditor } from './RichEditor.tsx';
import { phone, useInstall } from './native.ts';
import { routeDates, Stops } from './Stops.tsx';
import { useTripMorph } from './tripMorph.ts';
import { discardQuestion, PickedUp, useDraft, useKeepDraft } from './drafts.tsx';
import { useSheet } from './useSheet.ts';
import { useSettings } from '../data/settings.ts';
import { refusePaused } from '../data/commit.ts';
import { stable } from '../domain/drafts.ts';

const RSVP_LABEL: Record<Rsvp, string> = { coming: 'Coming', maybe: 'Maybe', no: 'Not coming', none: 'No answer yet' };

/** Pressing your current answer again takes it back. */
function RsvpControl() {
  const { trip, me } = useTrip();
  const paused = useSettings().app.maintenance;
  return (
    <div className="segment" role="group" aria-label="Are you coming?">
      {(['coming', 'maybe', 'no'] as const).map((r) => (
        <button key={r} aria-pressed={me.rsvp === r} disabled={paused} onClick={() => setRsvp(trip.id, me, me.rsvp === r ? 'none' : r)}>
          {r === 'no' ? 'No' : r === 'coming' ? 'Yes' : RSVP_LABEL[r]}
        </button>
      ))}
    </div>
  );
}

const ANSWER_MARK: Record<Rsvp, IconName> = { coming: 'check', maybe: 'help', no: 'x', none: 'clock' };

/**
 * How far someone has got: a pill that fills up, with the count written on it.
 * Your own unfinished ones also lead to where you finish them.
 */
function Stat({ kind, done, total, word, to }: { kind: 'days' | 'swipes'; done: number; total: number; word: string; to?: string }) {
  const full = total > 0 && done >= total;
  const body = (
    <>
      {full && <Icon name="check" size={13} />}
      <span>
        <b>{done}</b>/{total} {word}
      </span>
    </>
  );
  const name = `stat ${kind} ${full ? 'full' : ''}`;
  const style = { '--p': `${total ? (100 * done) / total : 0}%` } as React.CSSProperties;
  return to && !full ? (
    <Link className={name} style={style} to={to}>
      {body}
    </Link>
  ) : (
    <div className={name} style={style}>
      {body}
    </div>
  );
}

/** Who is coming, as a card each, with how far they have got. */
function People() {
  const { trip, roster, availability, cards, ballots, me } = useTrip();
  return (
    <section className="panel stack">
      <h2>People</h2>
      <ul className="folks">
        {roster
          .filter((m) => m.role !== 'helper')
          .map((m: Member) => {
            const days = answeredShare(availability[m.id], trip.windowStart, trip.windowEnd);
            const swipes = progress(ideasFor(cards, availability[m.id], trip.route), ballots, m.id);
            return (
              <li key={m.id} className={m.joined ? m.rsvp : `${m.rsvp} waiting`}>
                <header>
                  <div className="face">
                    <Person id={m.id} size={48} />
                    {!m.joined && <span className="sr">Hasn’t signed in yet</span>}
                    <i aria-hidden="true">
                      <Icon name={ANSWER_MARK[m.rsvp]} size={13} />
                    </i>
                  </div>
                  <strong>
                    {m.name}
                    {m.id === me.id && <small> (you)</small>}
                  </strong>
                  <span className="sr">{m.rsvp === 'none' ? 'Not said yet' : RSVP_LABEL[m.rsvp]}</span>
                </header>
                <footer>
                  {/* Their days and swipes are hidden while they are not coming. */}
                  {m.rsvp === 'no' ? (
                    <p>Sitting this one out</p>
                  ) : !m.joined && !days.answered && !swipes.answered ? (
                    <p>Hasn’t signed in yet</p>
                  ) : (
                    <>
                      <Stat kind="days" done={days.answered} total={days.total} word="days" to={m.id === me.id ? `/t/${trip.id}/calendar?view=mine` : undefined} />
                      <Stat kind="swipes" done={swipes.answered} total={swipes.total} word="swiped" to={m.id === me.id ? `/t/${trip.id}/discover?view=swipe` : undefined} />
                    </>
                  )}
                </footer>
              </li>
            );
          })}
      </ul>
    </section>
  );
}

/** One note for the whole group; anyone who may edit can rewrite it. */
function PlanningNotes() {
  const { planningNotes, canEdit } = useTrip();
  const { sheet, show, hide } = useSheet();
  const [all, setAll] = useState(false);
  const long = phone() && planningNotes.length > 320;
  return (
    <section className="panel stack">
      <div className="row between">
        <h2>Notes</h2>
        {canEdit && (
          <button className="btn quiet small" onClick={() => show('notes')}>
            <Icon name="pen" size={18} />
            {planningNotes ? 'Edit' : 'Write'}
          </button>
        )}
      </div>
      {planningNotes &&
        (long ? (
          <Clip open={all}>
            <Markdown text={planningNotes} />
          </Clip>
        ) : (
          <Markdown text={planningNotes} />
        ))}
      {long && (
        <button type="button" className="link small" aria-expanded={all} onClick={() => setAll(!all)}>
          {all ? 'Show less' : 'Show all'}
        </button>
      )}
      {sheet === 'notes' && canEdit && (
        <WindowGuard part="editing the notes" onClose={hide}>
          <PlanningEditor onClose={hide} />
        </WindowGuard>
      )}
    </section>
  );
}

const DISCARD_NOTES = discardQuestion(undefined, 'The notes stay as they were.');
const DISCARD_ROUTE = discardQuestion(undefined, 'The route stays as it was.');

/** Written as a draft and saved on purpose, like the route. */
function PlanningEditor({ onClose }: { onClose: () => void }) {
  const { trip, planningNotes } = useTrip();
  const draft = useDraft<string>(trip.id, 'notes', planningNotes);
  const [before, setBefore] = useState<string>(() => JSON.parse(draft.base()));
  const [text, setText] = useState(draft.value ?? before);
  const typed = text.trim() !== before.trim();
  useKeepDraft(draft, typed ? text : null);
  const close = () => {
    draft.clear();
    onClose();
  };
  const discard = async () => {
    if (!typed || (await ask(DISCARD_NOTES))) close();
  };
  const submit = async () => {
    if (!typed) return close();
    if (refusePaused()) return;
    if (planningNotes !== before && !(await ask({ title: 'Replace their notes?', text: 'Someone else changed the notes while you were editing.', yes: 'Replace with mine' }))) return;
    savePlanningNotes(trip.id, text.trim(), planningNotes);
    close();
    notify('Notes saved');
  };
  return (
    <Modal
      label="Notes"
      focus="textarea"
      onClose={discard}
      footer={
        <button type="button" className="btn solid block" onClick={submit}>
          Save
        </button>
      }
    >
      <h2>Notes</h2>
      <PickedUp
        draft={draft}
        question={DISCARD_NOTES}
        onStartOver={() => {
          setBefore(planningNotes);
          setText(planningNotes);
        }}
      />
      <div className="note-editor">
        <RichEditor key={draft.round} label="Notes" initial={text} max={4000} onChange={setText} />
      </div>
    </Modal>
  );
}

/** The stops in order. Anyone on the trip can change them. */
function Route() {
  const { trip, members, availability, canEdit } = useTrip();
  const { sheet, show, hide } = useSheet();
  return (
    <section className="panel stack">
      <div className="row between">
        <h2>Route</h2>
        {canEdit && (
          <button className="btn quiet small" onClick={() => show('route')}>
            <Icon name="pen" size={18} />
            Edit
          </button>
        )}
      </div>
      <ol className="rail">
        {trip.route.map((b, i) => {
          const p = blockPresence(
            b,
            members.map((m) => m.id),
            availability,
          );
          const nights = diffDays(b.start, b.end);
          return (
            <li key={b.id} style={{ '--stop': stopColor(b, i) } as React.CSSProperties}>
              <h3>{b.name}</h3>
              <p className="small">
                {fmt(b.start)} to {fmt(b.end)}, {nights} night{nights === 1 ? '' : 's'}
              </p>
              <ul className="there">
                {members.map((m) => {
                  const there = p.present.some((f) => f.memberId === m.id);
                  if (!there && !p.unknown.some((f) => f.memberId === m.id)) return null;
                  const text = `${m.name}: ${there ? 'can be there' : 'not known yet'}`;
                  return (
                    <li key={m.id} className={there ? '' : 'unknown'}>
                      <Person id={m.id} size={24} fact={{ label: b.name, value: there ? 'Can be there' : 'Not known yet', tone: there ? 'coming' : 'none' }} label={text} />
                    </li>
                  );
                })}
              </ul>
            </li>
          );
        })}
      </ol>
      {sheet === 'route' && canEdit && (
        <WindowGuard part="editing the route" onClose={hide}>
          <RouteEditor onClose={hide} />
        </WindowGuard>
      )}
    </section>
  );
}

const colored = (route: RouteBlock[]) => route.map((b, i) => ({ ...b, color: stopColor(b, i) }));

function RouteEditor({ onClose }: { onClose: () => void }) {
  const { trip } = useTrip();
  const kept = useDraft<RouteBlock[]>(trip.id, 'route', trip.route);
  const [before, setBefore] = useState(() => kept.base());
  const [stops, setStops] = useState(() => kept.value ?? colored(trip.route));
  const typed = stable(stops) !== stable(colored(JSON.parse(before) as RouteBlock[]));
  useKeepDraft(kept, typed ? stops : null);
  const close = () => {
    kept.clear();
    onClose();
  };
  const discard = async () => {
    if (!typed || (await ask(DISCARD_ROUTE))) close();
  };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (refusePaused()) return;
    const next = routeDates(stops);
    if (typeof next === 'string') return reportError(next);
    const { route, windowStart, windowEnd } = next;
    if (stable(trip.route) !== before && !(await ask({ title: 'Replace their route?', text: 'Someone else changed the route while you were editing.', yes: 'Replace with mine' }))) return;
    updateTrip(trip, { route, ...(windowStart ? { windowStart, windowEnd } : {}) });
    close();
    notify('Route saved');
  };
  return (
    <Modal
      label="Edit the route"
      onClose={discard}
      footer={
        <button className="btn solid block" form="route-form">
          Save
        </button>
      }
    >
      <h2>Edit the route</h2>
      <PickedUp
        draft={kept}
        question={DISCARD_ROUTE}
        onStartOver={() => {
          setBefore(stable(trip.route));
          setStops(colored(trip.route));
        }}
      />
      <form id="route-form" className="form" onSubmit={submit}>
        <Stops draft={stops} onChange={setStops} day={trip.windowStart} />
      </form>
    </Modal>
  );
}

/** Installed, it opens full screen from the home screen. Offered once, here, and always in the account menu. */
function InstallCard() {
  const { how, install } = useInstall();
  const [hidden, setHidden] = useState(() => !!localStorage.getItem('install-hidden'));
  if (!how || hidden || !phone()) return null;
  return (
    <section className="panel install">
      <img src="/icon.svg" alt="" width={48} height={48} />
      <div>
        <h3>Install the app</h3>
        {how === 'share' && <p className="small soft">Share, then Add to Home Screen</p>}
      </div>
      {how === 'prompt' && (
        <button type="button" className="btn solid small" onClick={install}>
          Install
        </button>
      )}
      <button
        type="button"
        className="icon-btn"
        aria-label="Not now"
        onClick={() => {
          localStorage.setItem('install-hidden', '1');
          setHidden(true);
        }}
      >
        <Icon name="x" size={18} />
      </button>
    </section>
  );
}

export function Home() {
  const cover = useRef<HTMLElement>(null);
  const { trip, me, takesPart, availability, cards, ballots, now } = useTrip();
  const start = trip.confirmedStart ?? trip.windowStart,
    end = trip.confirmedEnd ?? trip.windowEnd;
  const daysToGo = diffDays(today(trip.timezone, now), start);
  const mine = answeredShare(availability[me.id], trip.windowStart, trip.windowEnd);
  const relevant = ideasFor(cards, availability[me.id], trip.route);
  const open = openCards(relevant, `${trip.id}:${me.id}`, ballots[me.id]).length;
  const base = `/t/${trip.id}`;
  useTripMorph(cover, trip.id, (path) => path === '/', 100);

  // What this traveller still has to do, in the order the group needs it.
  const total = Object.keys(relevant).length;
  const todo = [
    { id: 'rsvp', title: 'Are you coming?', done: me.rsvp !== 'none', status: RSVP_LABEL[me.rsvp], to: '', cta: '' },
    {
      id: 'days',
      title: 'Mark your days',
      done: mine.missing === 0,
      to: 'calendar',
      cta: 'Open my calendar',
      status: mine.answered === 0 ? `Between ${fmtRange(trip.windowStart, trip.windowEnd)}` : mine.missing ? `${mine.missing} day${mine.missing === 1 ? '' : 's'} still blank` : 'All days marked',
    },
    {
      id: 'swipe',
      title: 'Swipe the ideas',
      done: total > 0 && open === 0,
      to: 'discover',
      cta: 'Start swiping',
      status: open ? `${open} of ${total} left to look at` : total ? 'All answered' : 'No ideas yet',
    },
    { id: 'results', title: 'See what the group wants', done: false, status: 'Favourites rise as people answer', to: 'results', cta: 'See results' },
  ];
  const away = me.rsvp === 'no';
  const unsaid = me.rsvp === 'none';
  const current = away ? -1 : todo.findIndex((t) => !t.done);

  return (
    <div className="stack">
      <section
        ref={cover}
        data-image={trip.cover.image}
        data-color={trip.cover.accent}
        className="cover"
        style={{ backgroundImage: trip.cover.image ? `url("${trip.cover.image}")` : undefined, backgroundColor: trip.cover.accent }}
      >
        {trip.cover.credit && (
          <a className="credit" href={trip.cover.creditUrl || undefined} target="_blank" rel="noreferrer">
            {trip.cover.creditUrl ? (
              <>
                <span className="credit-long">{trip.cover.credit}</span>
                <span className="credit-short">Source</span>
              </>
            ) : (
              trip.cover.credit
            )}
          </a>
        )}
        <div>
          <h1>{trip.name}</h1>
          <div className="when-row">
            <p className="when">
              {fmtRange(start, end)} {end.slice(0, 4)}
            </p>
            {daysToGo > 0 && (
              <span className="to-go">
                {daysToGo} day{daysToGo === 1 ? '' : 's'} to go
              </span>
            )}
          </div>
        </div>
      </section>

      <QuietGuard>
        <InstallCard />
      </QuietGuard>

      {takesPart && (
        <section className="todo">
          <h2>Your to-dos</h2>
          <ol className={away ? 'away' : ''}>
            {todo.map((t, i) => (
              // Not coming folds every later step away; they stay mounted so they can slide back.
              <li
                key={t.id}
                inert={(away || unsaid) && i > 0}
                data-rest={i > 0 || undefined}
                className={unsaid && i > 0 ? 'waits' : t.done ? 'done' : i === current ? 'current' : ''}
                aria-current={i === current ? 'step' : undefined}
              >
                <div className="fold">
                  <span className="node" aria-hidden="true">
                    {t.done && !(unsaid && i > 0) ? <Icon name="check" size={16} /> : i + 1}
                  </span>
                  <div className="step">
                    <div>
                      <div className="step-head">
                        <h3>
                          {t.title}
                          {t.done && !(unsaid && i > 0) && <span className="sr"> (done)</span>}
                        </h3>
                        {t.to && t.id !== 'results' && (
                          <Link className={`link small ${i === current || (unsaid && i > 0) ? 'off' : ''}`} inert={i === current || (unsaid && i > 0)} to={`${base}/${t.to}`}>
                            {t.done ? 'Change' : 'Open'}
                          </Link>
                        )}
                      </div>
                      {t.id !== 'rsvp' ? (
                        <Unfold open={!(unsaid && i > 0)}>
                          <p className="small soft">{t.status}</p>
                        </Unfold>
                      ) : (
                        <Unfold open={me.rsvp === 'no'}>
                          <p className="small soft">Your days, votes and notes are hidden and paused. Change this to bring them back.</p>
                        </Unfold>
                      )}
                    </div>
                    {t.id === 'rsvp' && <RsvpControl />}
                    {t.to && (
                      <Unfold open={i === current}>
                        <Link className="btn solid" to={`${base}/${t.to}`}>
                          {t.cta}
                        </Link>
                      </Unfold>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ol>
        </section>
      )}

      <PartGuard part="the people">
        <People />
      </PartGuard>

      <PartGuard part="the route">
        <Route />
      </PartGuard>

      <PartGuard part="the notes">
        <PlanningNotes />
      </PartGuard>
    </div>
  );
}
