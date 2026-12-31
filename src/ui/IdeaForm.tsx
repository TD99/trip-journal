import { useState, type FormEvent, type ReactNode } from 'react';
import { refusePaused } from '../data/commit.ts';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useTrip } from '../data/trip.tsx';
import { archiveIdea, saveIdeas } from '../data/actions.ts';
import { ask } from '../data/ask.ts';
import { notify } from '../data/sync.ts';
import { emptyContent, findDuplicates, LIMITS, validate } from '../domain/ideas.ts';
import { tidyLink } from '../domain/links.ts';
import { CATEGORIES, categoryLabel, FACT_CHOICES, type Facts, type IdeaContent } from '../domain/types.ts';
import { Art, FactBlocks, Icon, Modal } from './bits.tsx';
import { CATEGORY_ICON } from './categories.ts';
import { touch } from './native.ts';
import { PickedUp, useDraft, useKeepDraft } from './drafts.tsx';
import { stable } from '../domain/drafts.ts';

export const missing = (onClose: () => void) => (
  <Modal label="Idea" onClose={onClose}>
    <p className="empty">That idea is not on the list.</p>
  </Modal>
);

const STEPS = [
  { id: 'what', name: 'What', title: 'What is the idea?' },
  { id: 'where', name: 'Where', title: 'Where is it?' },
  { id: 'why', name: 'Why', title: 'Why should we go?' },
  { id: 'details', name: 'Details', title: 'Anything good to know?' },
] as const;
type StepId = (typeof STEPS)[number]['id'];

/** What has to be right before moving on from a step. */
function problems(step: StepId, c: IdeaContent) {
  const all = validate(c);
  const about: Record<StepId, RegExp> = { what: /title|category/i, where: /source link/i, why: /description/i, details: /./ };
  return all.filter((e) => about[step].test(e));
}

/** The links as they are saved. */
const tidied = (c: IdeaContent): IdeaContent => ({ ...c, sources: c.sources.map(tidyLink), image: c.image && { ...c.image, url: tidyLink(c.image.url), page: tidyLink(c.image.page) } });

/** One of a few answers as chips. Pressing the chosen one again means "not known". */
function Pick<K extends keyof typeof FACT_CHOICES>({ label, name, value, onChange }: { label: string; name: K; value?: string; onChange: (v: Facts[K]) => void }) {
  return (
    <fieldset className="pick">
      <legend>{label}</legend>
      <div className="chips">
        {Object.entries(FACT_CHOICES[name]).map(([id, text]) => (
          <button key={id} type="button" className="chip" aria-pressed={value === id} onClick={() => onChange((value === id ? undefined : id) as Facts[K])}>
            {text}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

const Group = ({ title, children }: { title: string; children: ReactNode }) => (
  <details className="detail-group">
    <summary>{title}</summary>
    <div className="form">{children}</div>
  </details>
);

function Fields({ step, c, set }: { step: StepId; c: IdeaContent; set: (c: IdeaContent) => void }) {
  const { trip, ideas } = useTrip();
  const regions = [...new Set([...trip.route.map((b) => b.name), ...ideas.map((i) => i.region)].filter(Boolean))];
  const fact = (patch: Partial<Facts>) => {
    const facts = { ...c.facts, ...patch };
    for (const k of Object.keys(facts) as (keyof Facts)[]) if (facts[k] === undefined || facts[k] === '') delete facts[k];
    set({ ...c, facts });
  };
  const num = (v: string) => (v === '' ? undefined : Number(v));
  // Once a link field is left, it shows the link as it will be saved.
  const tidy = () => set(tidied(c));
  const text = (key: 'openingHours' | 'station' | 'season' | 'tip' | 'bookAhead' | 'accessibility' | 'groupSize', label: string, placeholder: string) => (
    <label className="field">
      {label}
      <input value={c.facts[key] ?? ''} maxLength={120} placeholder={placeholder} onChange={(e) => fact({ [key]: e.target.value })} />
    </label>
  );
  if (step === 'what')
    return (
      <>
        <label className="field">
          Name it
          <input autoFocus={!touch()} enterKeyHint="next" value={c.title} maxLength={LIMITS.title} placeholder="Night boat on the canal" onChange={(e) => set({ ...c, title: e.target.value })} />
        </label>
        <fieldset className="tile-group">
          <legend>What kind of thing is it?</legend>
          <div className="options">
            {CATEGORIES.map((x) => (
              <button key={x.id} type="button" className="option" aria-pressed={c.category === x.id} onClick={() => set({ ...c, category: x.id })}>
                <span className="option-icon">
                  <Icon name={CATEGORY_ICON[x.id]} size={18} />
                </span>
                <span>
                  <strong>{x.label}</strong>
                </span>
              </button>
            ))}
          </div>
        </fieldset>
      </>
    );
  if (step === 'where')
    return (
      <>
        <fieldset className="pick">
          <legend>Pick an area, or type another</legend>
          <div className="chips">
            {regions.map((r) => (
              <button key={r} type="button" className="chip" aria-pressed={c.region === r} onClick={() => set({ ...c, region: c.region === r ? '' : r })}>
                {r}
              </button>
            ))}
          </div>
        </fieldset>
        <input aria-label="Area or city" value={c.region} maxLength={LIMITS.region} placeholder="Area or city" onChange={(e) => set({ ...c, region: e.target.value })} />
        <label className="field">
          A link to read more (optional)
          <input
            type="url"
            value={c.sources[0] ?? ''}
            placeholder="https://"
            onBlur={tidy}
            onChange={(e) => set({ ...c, sources: e.target.value ? [e.target.value, ...c.sources.slice(1)] : c.sources.slice(1) })}
          />
        </label>
      </>
    );
  if (step === 'why')
    return (
      <label className="field">
        Sell it to the group in a sentence or two
        <textarea
          autoFocus={!touch()}
          value={c.summary}
          maxLength={LIMITS.summary}
          rows={5}
          placeholder="What would we do there, and what makes it worth it?"
          onChange={(e) => set({ ...c, summary: e.target.value })}
        />
        <span className="small soft">{c.summary.trim().length < 15 ? `${15 - c.summary.trim().length} more characters at least` : `${LIMITS.summary - c.summary.length} characters left`}</span>
      </label>
    );
  return (
    <>
      <p className="small soft">All optional. Leave out whatever you do not know.</p>
      <Group title="When to go">
        <Pick label="Best time of day" name="bestTime" value={c.facts.bestTime} onChange={(bestTime) => fact({ bestTime })} />
        <label className="field">
          Hours needed
          <input type="number" min="0" step="0.5" value={c.facts.durationHours ?? ''} onChange={(e) => fact({ durationHours: num(e.target.value) })} />
        </label>
        {text('openingHours', 'Opening hours', 'Daily 9:00 to 17:00')}
        {text('season', 'Season or opening limits', 'Closed in winter')}
      </Group>
      <Group title="Cost and booking">
        <div className="grid2">
          <label className="field">
            Price from
            <input type="number" min="0" value={c.facts.priceMin ?? ''} onChange={(e) => fact({ priceMin: num(e.target.value) })} />
          </label>
          <label className="field">
            Price to
            <input type="number" min="0" value={c.facts.priceMax ?? ''} onChange={(e) => fact({ priceMax: num(e.target.value) })} />
          </label>
          <label className="field">
            Currency
            <input value={c.facts.currency ?? ''} maxLength={3} placeholder="EUR" onChange={(e) => fact({ currency: e.target.value.toUpperCase() })} />
          </label>
        </div>
        <Pick label="Price is per" name="priceBasis" value={c.facts.priceBasis} onChange={(priceBasis) => fact({ priceBasis })} />
        <Pick label="Paying" name="payment" value={c.facts.payment} onChange={(payment) => fact({ payment })} />
        <Pick label="Booking" name="booking" value={c.facts.booking} onChange={(booking) => fact({ booking })} />
        {text('bookAhead', 'How far ahead', 'Two weeks')}
      </Group>
      <Group title="Getting there and what it is like">
        {text('station', 'Nearest station', 'Kamakura, 10 min walk')}
        <Pick label="Indoors or out" name="setting" value={c.facts.setting} onChange={(setting) => fact({ setting })} />
        <Pick label="Effort" name="effort" value={c.facts.effort} onChange={(effort) => fact({ effort })} />
        {text('groupSize', 'Group size', 'Up to 8')}
        {text('accessibility', 'Access', 'Many stairs')}
        {text('tip', 'Good to know', 'Bring socks, shoes come off')}
      </Group>
      <Group title="Photo">
        <label className="field">
          Photo link (only one you may use)
          <input
            type="url"
            onBlur={tidy}
            value={c.image?.url ?? ''}
            onChange={(e) =>
              set({ ...c, image: e.target.value ? { url: e.target.value, page: c.image?.page ?? '', credit: c.image?.credit ?? '', illustrative: c.image?.illustrative ?? false } : null })
            }
          />
        </label>
        {c.image && (
          <>
            <label className="field">
              Photo credit and licence
              <input value={c.image.credit} maxLength={200} onChange={(e) => set({ ...c, image: { ...c.image!, credit: e.target.value } })} />
            </label>
            <label className="field">
              Page where the photo comes from
              <input type="url" value={c.image.page} onBlur={tidy} onChange={(e) => set({ ...c, image: { ...c.image!, page: e.target.value } })} />
            </label>
            <label className="check">
              <input type="checkbox" checked={c.image.illustrative} onChange={(e) => set({ ...c, image: { ...c.image!, illustrative: e.target.checked } })} />
              Illustrative, not the actual place
            </label>
          </>
        )}
      </Group>
      <figure className="preview">
        <figcaption className="small soft">How the card will look</figcaption>
        <Art idea={c} credit={false} />
        <div className="stack tight">
          <h3>{c.title || 'Your idea'}</h3>
          <div className="chips">
            {c.region && <span className="tag">{c.region}</span>}
            <span className="tag">{categoryLabel(c.category)}</span>
          </div>
          <FactBlocks idea={c} />
        </div>
      </figure>
    </>
  );
}

/** Add a new idea or edit one, a step at a time. Saved straight to the list, for everyone. */
export function IdeaEdit({ onClose }: { onClose: () => void }) {
  const { ideaId } = useParams();
  const { ideas } = useTrip();
  const existing = ideas.find((i) => i.id === ideaId);
  if (ideaId && !existing) return missing(onClose);
  return <Wizard key={ideaId ?? 'new'} existing={existing} onClose={onClose} />;
}

/** The part of an idea this form edits. */
const contentOf = (idea: IdeaContent) => Object.fromEntries(Object.keys(emptyContent()).map((k) => [k, idea[k as keyof IdeaContent]])) as unknown as IdeaContent;

function Wizard({ existing, onClose }: { onClose: () => void; existing?: ReturnType<typeof useTrip>['ideas'][number] }) {
  const { trip, me, ideas, canEdit } = useTrip();
  const navigate = useNavigate();
  const original = contentOf(existing ?? emptyContent());
  const draft = useDraft<{ content: IdeaContent; at: number }>(trip.id, existing ? `idea.${existing.id}` : 'idea', original);
  const [initial] = useState(original);
  const [c, set] = useState<IdeaContent>(draft.value?.content ?? original);
  const [at, setAt] = useState(draft.value?.at ?? 0);
  const typed = stable(c) !== stable(initial);
  useKeepDraft(draft, typed ? { content: c, at } : null);
  const [errors, setErrors] = useState<string[]>([]);
  // A stray tap outside the sheet should not throw away what was typed.
  const discard = async () => {
    if (typed && !(await ask({ title: 'Discard your changes?', yes: 'Discard', no: 'Keep editing', danger: true }))) return;
    draft.clear();
    onClose();
  };
  const dupes = !existing && c.title.length > 3 ? findDuplicates(c, ideas) : [];
  const step = STEPS[at];
  const last = at === STEPS.length - 1;

  /** The first step, up to `through`, that still needs something. */
  const blocked = (through: number) => STEPS.findIndex((s, i) => i <= through && (problems(s.id, c).length > 0 || (s.id === 'what' && dupes.some((d) => d.level === 'exact'))));
  const stopAt = (i: number) => {
    setAt(i);
    setErrors([...problems(STEPS[i].id, c), ...(i === 0 && dupes.some((d) => d.level === 'exact') ? ['This idea is already on the list.'] : [])]);
  };
  const goTo = (i: number) => {
    const b = blocked(i - 1);
    if (b >= 0) return stopAt(b);
    setErrors([]);
    setAt(i);
  };
  const save = async () => {
    const b = blocked(STEPS.length - 1);
    if (b >= 0) return stopAt(b);
    if (refusePaused()) return;
    if (existing && draft.changed() && !(await ask({ title: 'Replace their changes?', text: 'Someone else changed this idea since you started.', yes: 'Replace with mine' }))) return;
    draft.clear();
    const { ids } = saveIdeas(trip.id, me.id, [{ draft: tidied(c), existing }]);
    navigate(`/t/${trip.id}/idea/${ids[0]}`, { replace: true });
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (last) void save();
    else goTo(at + 1);
  };

  if (!canEdit) return missing(onClose);
  return (
    <Modal
      label={existing ? 'Edit idea' : 'Add an idea'}
      onClose={discard}
      focus={existing || touch() ? undefined : '#idea-form input'}
      footer={
        <>
          <div className="wizard-nav">
            {at > 0 && (
              <button type="button" className="btn quiet" onClick={() => goTo(at - 1)}>
                <Icon name="back" size={18} />
                Back
              </button>
            )}
            <button className="btn solid" form="idea-form">
              {last ? (existing ? 'Save changes' : 'Add to the list') : 'Next'}
            </button>
          </div>
        </>
      }
    >
      <ol className="steps" aria-label="Steps">
        {STEPS.map((s, i) => (
          <li key={s.id} className={i < at ? 'done' : ''}>
            <button type="button" aria-current={i === at ? 'step' : undefined} onClick={() => goTo(i)}>
              {s.name}
            </button>
          </li>
        ))}
      </ol>
      <h2 key={step.id} className="swap">
        {step.title}
      </h2>
      <PickedUp
        draft={draft}
        onStartOver={() => {
          set(original);
          setAt(0);
          setErrors([]);
        }}
      />
      <form id="idea-form" className="form" onSubmit={submit} noValidate>
        <div className="swap" key={step.id}>
          <Fields step={step.id} c={c} set={set} />
        </div>
        {step.id === 'what' && dupes.length > 0 && (
          <p className="notice">
            Already on the list?{' '}
            {dupes.map((d, i) => (
              <span key={d.id}>
                {i > 0 && ', '}
                <Link to={`/t/${trip.id}/idea/${d.id}`} replace>
                  {d.title}
                </Link>
              </span>
            ))}
          </p>
        )}
        {errors.map((x) => (
          <p key={x} className="notice bad" role="alert">
            {x}
          </p>
        ))}
        {existing && at === 0 && (
          <button
            type="button"
            className="btn danger"
            onClick={async () => {
              if (refusePaused()) return;
              const removing = existing.status === 'published';
              if (removing && !(await ask({ title: `Remove “${existing.title}”?`, text: 'It leaves everyone’s list. You can restore it under Organize or History.', yes: 'Remove', danger: true })))
                return;
              draft.clear();
              archiveIdea(trip.id, me.id, existing, removing ? 'archived' : 'published');
              notify(removing ? 'Removed from the list' : 'Back on the list');
              onClose();
            }}
          >
            {existing.status === 'published' ? 'Remove from the list' : 'Restore to the list'}
          </button>
        )}
      </form>
    </Modal>
  );
}
