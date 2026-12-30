import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { auth } from '../data/firebase.ts';
import { createTrip } from '../data/actions.ts';
import { reportError } from '../data/sync.ts';
import { ask } from '../data/ask.ts';
import { Modal } from './bits.tsx';
import { newStop, routeDates, Stops } from './Stops.tsx';
import { touch } from './native.ts';
import { discardQuestion, PickedUp, useDraft, useKeepDraft } from './drafts.tsx';
import type { RouteBlock } from '../domain/types.ts';

const DISCARD = discardQuestion('Discard this new trip?');

export function NewTrip({ email, name, onClose }: { email: string; name: string; onClose: () => void }) {
  const navigate = useNavigate();
  const draft = useDraft<{ fields: Record<string, string>; stops: RouteBlock[] }>('-', 'new-trip');
  const [stops, setStops] = useState(() => draft.value?.stops ?? [newStop([])]);
  const [fields, setFields] = useState<Record<string, string>>(() => draft.value?.fields ?? {});
  const [busy, setBusy] = useState(false);
  const typed = ['name', 'description', 'countries'].some((k) => fields[k]) || stops.some((b) => b.name || b.start);
  useKeepDraft(draft, typed ? { fields, stops } : null);
  const discard = async () => {
    if (typed && !(await ask(DISCARD))) return;
    draft.clear();
    onClose();
  };
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    if (busy) return;
    const dates = routeDates(stops);
    if (typeof dates === 'string') return reportError(dates);
    const { id, done } = createTrip(
      {
        name: f.name.trim(),
        description: f.description.trim(),
        countries: f.countries
          .split(',')
          .map((c) => c.trim())
          .filter(Boolean),
        timezone: f.timezone,
        cover: { image: '', credit: '', creditUrl: '', accent: f.accent },
        windowStart: dates.windowStart!,
        windowEnd: dates.windowEnd!,
        confirmedStart: null,
        confirmedEnd: null,
        route: dates.route,
        createdBy: auth.currentUser!.uid,
      },
      { email, name },
    );
    setBusy(true);
    const wait = (ms: number) => new Promise<null>((r) => setTimeout(() => r(null), ms));
    // A moment for the server's answer. A slow or missing connection never keeps the dialog open: the trip is already on this device.
    const ok = navigator.onLine ? await Promise.race([done, wait(2500)]) : null;
    if (ok === false) return setBusy(false);
    draft.clear();
    onClose();
    if (ok === null && navigator.onLine) return;
    // The new card shows in the list first, and the trip opens out of it.
    await wait(350);
    navigate(`/t/${id}`);
  };
  return (
    <Modal
      label="New trip"
      onClose={discard}
      focus={touch() ? undefined : 'input[name=name]'}
      footer={
        <button className="btn solid block" form="new-trip" disabled={busy}>
          {busy ? 'Creating…' : 'Create trip'}
        </button>
      }
    >
      <h2>New trip</h2>
      <PickedUp
        draft={draft}
        question={DISCARD}
        onStartOver={() => {
          setStops([newStop([])]);
          setFields({});
        }}
      />
      <form key={draft.round} id="new-trip" className="form" onSubmit={submit} onChange={(e) => setFields(Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>)}>
        <label className="field">
          Trip name
          <input name="name" required maxLength={80} enterKeyHint="next" defaultValue={fields.name} />
        </label>
        <label className="field">
          What is it about?
          <textarea name="description" maxLength={600} defaultValue={fields.description} />
        </label>
        <label className="field">
          Countries or destinations, separated by commas
          <input name="countries" defaultValue={fields.countries} />
        </label>
        <label className="field">
          Timezone at the destination
          <select name="timezone" defaultValue={fields.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone}>
            {Intl.supportedValuesOf('timeZone').map((z) => (
              <option key={z}>{z}</option>
            ))}
          </select>
        </label>
        <h3>Route</h3>
        <Stops draft={stops} onChange={setStops} keepOne />
        <label className="field">
          Cover colour
          <input type="color" name="accent" defaultValue={fields.accent ?? '#1d735d'} />
        </label>
      </form>
    </Modal>
  );
}
