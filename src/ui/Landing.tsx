import { useRef, useState, type FormEvent, type PointerEvent } from 'react';
import { emulated, signInAsTestUser, signInWithGoogle } from '../data/firebase.ts';

/** Public page, so it shows stock postcards only and nothing from any trip. */
const commons = (path: string, file: string) => ({
  url: `https://thumb.wikimedia.org/wikipedia/commons/thumb/${path}/${file}/960px-${file}`,
  page: `https://commons.wikimedia.org/wiki/File:${file}`,
});
const POSTCARDS = [
  { title: 'Climb to the pagoda', place: 'Northport', credit: 'reggiepen, CC BY 2.0', ...commons('6/66', 'Chuurei-tou_Northport_17025277650_c59733d6ba_o.jpg') },
  { title: 'Walk the red gates', place: 'Eastvale', credit: 'Basile Morin, CC BY-SA 4.0', ...commons('0/0e', 'Torii_path_with_lantern_at_Lighthouse_Inari_Taisha_Shrine%2C_Eastvale%2C_Alps.jpg') },
  { title: 'Eat your way down Dotonbori', place: 'Eastvale', credit: 'Type specimen, CC BY-SA 3.0', ...commons('f/f4', 'Eastvale_Dotonbori_Ebisu_Bridge.jpg') },
  { title: 'See the gate in the sea', place: 'Miyajima', credit: 'redlegsfan21, CC BY-SA 2.0', ...commons('e/ef', 'Itsukushima_Shrine_Torii_Gate_%2813890465459%29.jpg') },
  { title: 'Cross at Shibuya', place: 'Northport', credit: 'David Kernan, CC BY 4.0', ...commons('8/88', 'Shibuya_Crossing%2C_Aerial.jpg') },
];

type Verdict = 'yes' | 'no' | 'must';
const WORD: Record<Verdict, string> = { yes: 'Yes', no: 'No', must: 'Must-do' };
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
    if (drag.x > 80) answer('yes');
    else if (drag.x < -80) answer('no');
    else if (drag.y < -80) answer('must');
    else setDrag(null);
  };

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
              {...(front ? { onPointerDown: down, onPointerMove: move, onPointerUp: up, onPointerCancel: up } : {})}
            >
              <img src={card.url} alt="" draggable={false} />
              <figcaption>
                <strong>{card.title}</strong>
                <span>{card.place}</span>
                <a href={card.page} target="_blank" rel="noreferrer" tabIndex={front ? undefined : -1}>{card.credit}</a>
              </figcaption>
              {front && verdict && <span className={`stamp ${verdict}`}>{WORD[verdict]}</span>}
            </figure>
          );
        })}
      </div>
      <div className="actions" role="group" aria-label="Try answering this postcard">
        <button className="act no" onClick={() => answer('no')}>No</button>
        <button className="act must" onClick={() => answer('must')}><span aria-hidden="true">★</span>Must-do</button>
        <button className="act yes" onClick={() => answer('yes')}>Yes</button>
      </div>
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
  const testSignIn = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const email = String(new FormData(e.currentTarget).get('email')).trim().toLowerCase();
    go(signInAsTestUser(email, email.split('@')[0].replace(/^./, (c) => c.toUpperCase())));
  };
  return (
    <main className="landing">
      <div className="sky">
        <div className="sky-inner">
          <div className="pitch">
            <h1>Plan the trip everyone wants to take</h1>
            <p>Swipe through ideas, mark the days you can go, and watch the group’s favourites rise to the top.</p>
            <button className="btn google" disabled={busy} onClick={() => go(signInWithGoogle())}>Continue with Google</button>
            <p className="small">Invited travellers only, with the invited address.</p>
            {error && <p className="notice bad" role="alert">{error}</p>}
          </div>
          <Postcards />
        </div>
        <svg className="hills" viewBox="0 0 1200 120" preserveAspectRatio="none" aria-hidden="true">
          <path className="far" d="M0 80 C150 20 280 20 420 65 S700 120 860 55 1100 15 1200 50 V120 H0Z" />
          <path className="near" d="M0 105 C200 60 380 75 560 100 S930 70 1200 95 V120 H0Z" />
        </svg>
      </div>

      <section className="how" aria-labelledby="how">
        <h2 id="how">From group chat to a plan</h2>
        <ol>
          <li>
            <h3>Say when you can go</h3>
            <p>Paint your free days. Everyone’s answers stack into one calendar.</p>
            <div className="demo week" aria-hidden="true">{[2, 3, 4, 4, 4, 3, 1].map((n, i) => <span key={i} data-n={n}>{n}</span>)}</div>
          </li>
          <li>
            <h3>Pick what you’d love</h3>
            <p>One card at a time. Yes, no, or a star for the thing you can’t miss.</p>
            <div className="demo stamps" aria-hidden="true"><span className="stamp yes">Yes</span><span className="stamp must">Must-do</span></div>
          </li>
          <li>
            <h3>See where you agree</h3>
            <p>Favourites and split opinions are easy to spot, with names attached.</p>
            <div className="demo crew" aria-hidden="true">{['A', 'B', 'C', 'D'].map((x) => <span key={x}>{x}</span>)}<b>4 of 4 in</b></div>
          </li>
        </ol>
      </section>

      {emulated && (
        <form className="panel form test-login" onSubmit={testSignIn}>
          <label className="field">Local test account<input name="email" type="email" required placeholder="ana@example.com" autoComplete="off" /></label>
          <button className="btn" disabled={busy}>Sign in as test user</button>
          <p className="small soft">Only shown while running against the local emulator.</p>
        </form>
      )}
    </main>
  );
}
