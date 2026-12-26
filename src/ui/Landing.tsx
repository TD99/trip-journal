import { useEffect, useRef, useState, type FormEvent, type PointerEvent } from 'react';
import { AnswerBar, Stamp, swipeChoice } from './bits.tsx';
import { emulated, signInAsTestUser, signInReturn, signInWithGoogle } from '../data/firebase.ts';

/** Public page, so it shows stock postcards only and nothing from any trip. */
const commons = (path: string, file: string) => ({
  url: `https://thumb.wikimedia.org/wikipedia/commons/thumb/${path}/${file}/960px-${file}`,
  page: `https://commons.wikimedia.org/wiki/File:${file}`,
});
const POSTCARDS = [
  { title: 'Climb to the pagoda', place: 'Northport', credit: 'reggiepen, CC BY 2.0', ...commons('6/66', 'Chuurei-tou_Northport_17025277650_c59733d6ba_o.jpg') },
  { title: 'Walk the red gates', place: 'Eastvale', credit: 'Basile Morin, CC BY-SA 4.0', ...commons('0/0e', 'Torii_path_with_lantern_at_Lighthouse_Inari_Taisha_Shrine%2C_Eastvale%2C_Alps.jpg') },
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
  const start = useRef<{ x: number; y: number } | null>(null);

  const answer = (v: Verdict) => {
    if (verdict) return;
    setDrag(null); setVerdict(v);
    setTimeout(() => { setVerdict(null); setTop((n) => n + 1); }, 650);
  };
  const down = (e: PointerEvent<HTMLElement>) => {
    if (verdict || (e.target as Element).closest('a')) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    start.current = { x: e.clientX, y: e.clientY };
  };
  const move = (e: PointerEvent) => { if (start.current) setDrag({ x: e.clientX - start.current.x, y: e.clientY - start.current.y }); };
  const up = () => {
    start.current = null;
    if (!drag) return;
    const swiped = swipeChoice(drag.x, drag.y, 80);
    if (swiped) answer(swiped);
    else setDrag(null);
  };
  // A gesture the browser takes away is not an answer.
  const cancel = () => { start.current = null; setDrag(null); };
  const heading = drag && swipeChoice(drag.x, drag.y, 20);

  return (
    <div className="try">
      <div className="pile">
        {[0, 1, 2].map((depth) => {
          const card = POSTCARDS[(top + depth) % POSTCARDS.length];
          const front = depth === 0;
          const transform = front && verdict ? FLY[verdict] : front && drag ? `translate(${drag.x}px, ${drag.y}px) rotate(${drag.x / 20}deg)` : undefined;
          return (
            <figure
              key={card.title} className={`postcard d${depth}${front && drag ? ' held' : ''}${front && verdict ? ' gone' : ''}`}
              style={transform ? { transform } : undefined} aria-hidden={!front}
              {...(front ? { onPointerDown: down, onPointerMove: move, onPointerUp: up, onPointerCancel: cancel } : {})}
            >
              <img src={card.url} alt="" draggable={false} />
              <figcaption>
                <strong>{card.title}</strong>
                <span>{card.place}</span>
                <a href={card.page} target="_blank" rel="noreferrer" tabIndex={front ? undefined : -1}>{card.credit}</a>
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
    setBusy(true); setError('');
    p.catch((e) => { console.error(e); setError('Sign-in did not finish. Allow pop-ups for this site and try again.'); }).finally(() => setBusy(false));
  };
  useEffect(() => {
    signInReturn().catch((e) => { console.error(e); setError('Sign-in did not finish. Try again.'); });
    // Coming back from Google with the back button finds the page as it was left.
    const back = (e: PageTransitionEvent) => { if (e.persisted) setBusy(false); };
    addEventListener('pageshow', back);
    return () => removeEventListener('pageshow', back);
  }, []);
  const testSignIn = (email: string) => go(signInAsTestUser(email, email.split('@')[0].replace(/^./, (c) => c.toUpperCase())));
  const otherSignIn = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); testSignIn(String(new FormData(e.currentTarget).get('email')).trim().toLowerCase()); };
  return (
    <main className="landing">
      <div className="sky">
        <div className="sky-inner">
          <div className="pitch">
            <h1>Plan the trip everyone wants to take</h1>
            <p>Swipe through ideas, mark the days you can go, and watch the group’s favourites rise to the top.</p>
            <button className="btn google" disabled={busy} onClick={() => go(signInWithGoogle())}>{busy ? 'Signing in…' : 'Continue with Google'}</button>
            <p className="small">Invited travellers only, with the invited address.</p>
            {error && <p className="notice bad" role="alert">{error}</p>}
            {emulated && (
              <form className="dev-login" onSubmit={otherSignIn} aria-label="Local test sign-in">
                <span>Local test</span>
                <button type="button" disabled={busy} onClick={() => testSignIn('boss@example.com')}>Organizer</button>
                <button type="button" disabled={busy} onClick={() => testSignIn('ana@example.com')}>Editor</button>
                <input name="email" type="email" required placeholder="other email" aria-label="Other test email" autoComplete="off" />
              </form>
            )}
          </div>
          <Postcards />
        </div>
        <svg className="hills" viewBox="0 0 1200 120" preserveAspectRatio="none" aria-hidden="true">
          <path className="far" d="M0 80 C150 20 280 20 420 65 S700 120 860 55 1100 15 1200 50 V120 H0Z" />
        </svg>
      </div>

    </main>
  );
}
