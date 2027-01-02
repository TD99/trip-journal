import { useEffect, useRef, useState, type FormEvent, type PointerEvent } from 'react';
import { AnswerBar, Stamp, swipeChoice } from './bits.tsx';
import { QuietGuard } from './Guard.tsx';
import { emulated, signInAsTestUser, signInReturn, signInWithGoogle } from '../data/firebase.ts';

/** Public page, so it shows stock postcards only and nothing from any trip. */
const commons = (path: string, file: string) => ({
  url: `https://thumb.wikimedia.org/wikipedia/commons/thumb/${path}/${file}/960px-${file}`,
  page: `https://commons.wikimedia.org/wiki/File:${file}`,
});
const POSTCARDS: { title: string; place: string; credit: string; url: string; page: string; focus?: string }[] = [
  { title: 'Walk on a mirror', place: 'Bolivia', focus: '39% 50%', credit: 'Christopher Crouzet, CC BY-SA 4.0', ...commons('8/8e', 'Reflection_on_the_Salar_de_Uyuni%2C_bolivia.jpg') },
  { title: 'Look down the fjord', place: 'Norway', credit: 'Ximonic, CC BY-SA 3.0', ...commons('2/2b', 'Geirangerfjord_from_%C3%98rnesvingen%2C_2013_June.jpg') },
  { title: 'Wake up above Machu Picchu', place: 'Peru', credit: 'Diego Delso, CC BY-SA 4.0', ...commons('7/71', 'Machu_Picchu%2C_Per%C3%BA%2C_2015-07-30%2C_DD_47.JPG') },
  { title: 'Chase the Matterhorn', place: 'Switzerland', credit: 'Liridon, CC BY-SA 4.0', ...commons('2/21', 'Matterhorn%2C_March_2019_%2801%29.jpg') },
];

type Verdict = 'yes' | 'no' | 'must';
const FLY: Record<Verdict, string> = { yes: 'translate(130%, 4%) rotate(18deg)', no: 'translate(-130%, 4%) rotate(-18deg)', must: 'translate(0, -120%) rotate(-4deg)' };

/** A try-it-out deck: the same gestures as the real one, nothing is saved. */
function Postcards() {
  const [top, setTop] = useState(0);
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [drag, setDrag] = useState<{ x: number; y: number } | null>(null);
  /** An answer picked on the tag swipes the postcard for you. */
  const [auto, setAuto] = useState(false);
  const start = useRef<{ x: number; y: number } | null>(null);

  const answer = (v: Verdict, forYou = false) => {
    if (verdict) return;
    setDrag(null);
    setAuto(forYou);
    setVerdict(v);
    // With no finger to start it off, it takes a little longer to get going.
    setTimeout(
      () => {
        setVerdict(null);
        setAuto(false);
        setTop((n) => n + 1);
      },
      forYou ? 780 : 650,
    );
  };
  const down = (e: PointerEvent<HTMLElement>) => {
    if (verdict || (e.target as Element).closest('a, button')) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    start.current = { x: e.clientX, y: e.clientY };
  };
  const move = (e: PointerEvent) => {
    if (start.current) setDrag({ x: e.clientX - start.current.x, y: e.clientY - start.current.y });
  };
  const up = () => {
    start.current = null;
    if (!drag) return;
    const swiped = swipeChoice(drag.x, drag.y, 80);
    if (swiped) answer(swiped);
    else setDrag(null);
  };
  // A gesture the browser takes away is not an answer.
  const cancel = () => {
    start.current = null;
    setDrag(null);
  };
  const heading = drag && swipeChoice(drag.x, drag.y, 20);
  // The tag hangs on its string, so it lags behind the way its postcard is going.
  const sway = verdict ? { yes: -14, no: 14, must: -8 }[verdict] : drag ? Math.max(-14, Math.min(14, -drag.x / 12)) : 0;

  return (
    <div className="try">
      {/* Phones only: which of the postcards is showing. */}
      <ol className="progress" aria-hidden="true">
        {POSTCARDS.map((p, i) => (
          <li key={p.title} className={i === top % POSTCARDS.length ? 'on' : undefined} />
        ))}
      </ol>
      <div className="pile">
        {[0, 1, 2].map((depth) => {
          const card = POSTCARDS[(top + depth) % POSTCARDS.length];
          const front = depth === 0;
          const transform = front && verdict ? FLY[verdict] : front && drag ? `translate(${drag.x}px, ${drag.y}px) rotate(${drag.x / 20}deg)` : undefined;
          return (
            <figure
              key={card.title}
              className={`postcard d${depth}${front && drag ? ' held' : ''}${front && auto ? ' auto' : ''}${front && verdict ? ' gone' : ''}`}
              style={transform ? { transform } : undefined}
              aria-hidden={!front}
              {...(front ? { onPointerDown: down, onPointerMove: move, onPointerUp: up, onPointerCancel: cancel } : {})}
            >
              <img src={card.url} alt="" draggable={false} style={card.focus ? { objectPosition: card.focus } : undefined} />
              {/* Phones only: a luggage tag naming the place, with the answers on its tear-off stub. */}
              <div className="ticket" inert={!front} style={front && sway ? { rotate: `${sway - 4}deg` } : undefined}>
                <p>
                  <strong>{card.title}</strong>
                  <span>{card.place}</span>
                </p>
                <AnswerBar onPick={(c) => c !== 'skip' && answer(c, true)} />
              </div>
              <figcaption>
                <strong>{card.title}</strong>
                <span>{card.place}</span>
                <a href={card.page} target="_blank" rel="noreferrer" tabIndex={front ? undefined : -1}>
                  {card.credit}
                </a>
              </figcaption>
              {front && verdict && <Stamp choice={verdict} />}
              {front && !verdict && heading && <Stamp choice={heading} strength={Math.min(1, Math.max(Math.abs(drag.x), -drag.y) / 80)} />}
            </figure>
          );
        })}
      </div>
      <AnswerBar onPick={(c) => c !== 'skip' && answer(c)} />
    </div>
  );
}

export function Landing() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const go = (p: Promise<unknown>) => {
    setBusy(true);
    setError('');
    p.catch((e) => {
      console.error(e);
      setError('Sign-in did not finish. Allow pop-ups for this site and try again.');
    }).finally(() => setBusy(false));
  };
  useEffect(() => {
    signInReturn().catch((e) => {
      console.error(e);
      setError('Sign-in did not finish. Try again.');
    });
    // Coming back from Google with the back button finds the page as it was left.
    const back = (e: PageTransitionEvent) => {
      if (e.persisted) setBusy(false);
    };
    addEventListener('pageshow', back);
    return () => removeEventListener('pageshow', back);
  }, []);
  const testSignIn = (email: string) =>
    go(
      signInAsTestUser(
        email,
        email.split('@')[0].replace(/^./, (c) => c.toUpperCase()),
      ),
    );
  const otherSignIn = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    testSignIn(String(new FormData(e.currentTarget).get('email')).trim().toLowerCase());
  };
  return (
    <main className="landing">
      {/* Current iOS takes its bar colours from solid strips fixed to the screen's edges, not from theme-color. */}
      <i className="bar-tint upper" aria-hidden="true" />
      <i className="bar-tint lower" aria-hidden="true" />
      <div className="sky">
        <div className="sky-inner">
          <div className="pitch">
            <h1>Plan the trip everyone wants to take</h1>
            <p>Swipe through ideas, mark the days you can go, and watch the group’s favourites rise to the top.</p>
            <div className="enter">
              <button className="btn google" disabled={busy} onClick={() => go(signInWithGoogle())}>
                {busy ? 'Signing in…' : 'Continue with Google'}
              </button>
              <p className="small">Invited travellers only</p>
              {error && (
                <p className="notice bad" role="alert">
                  {error}
                </p>
              )}
              {emulated && (
                <form className="dev-login" onSubmit={otherSignIn} aria-label="Local test sign-in">
                  <span>Local test</span>
                  <button type="button" disabled={busy} onClick={() => testSignIn('boss@example.com')}>
                    Organizer
                  </button>
                  <button type="button" disabled={busy} onClick={() => testSignIn('ana@example.com')}>
                    Editor
                  </button>
                  <button type="button" disabled={busy} onClick={() => testSignIn('admin@example.com')}>
                    Admin
                  </button>
                  <input name="email" type="email" required placeholder="other email" aria-label="Other test email" autoComplete="off" />
                </form>
              )}
            </div>
          </div>
          <QuietGuard>
            <Postcards />
          </QuietGuard>
        </div>
        <svg className="hills" viewBox="0 0 1200 120" preserveAspectRatio="none" aria-hidden="true">
          <path className="far" d="M0 80 C150 20 280 20 420 65 S700 120 860 55 1100 15 1200 50 V120 H0Z" />
        </svg>
      </div>
    </main>
  );
}
