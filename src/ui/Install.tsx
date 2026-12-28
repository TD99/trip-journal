// /install: how to put the app on this device. Open to anyone, signed in or not.
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { Icon } from './bits.tsx';
import { device, useInstall, useInstalled, type Device } from './native.ts';
import { dismissSplash } from './splash.ts';
import qrcode from 'qrcode-generator';

const DEVICES: { id: Device; label: string }[] = [
  { id: 'iphone', label: 'iPhone' },
  { id: 'android', label: 'Android' },
  { id: 'computer', label: 'Computer' },
];

/** What the phone in the picture shows while each step is read. */
type Scene = 'page' | 'menu' | 'sheet' | 'home';

const STEPS: Record<Device, { scene: Scene; title: string; text: string }[]> = {
  iphone: [
    { scene: 'menu', title: 'Tap Share', text: 'In Safari’s bar.' },
    { scene: 'sheet', title: 'Add to Home Screen', text: 'Scroll down to find it.' },
    { scene: 'home', title: 'Tap Add', text: 'Trips now sits with your other apps.' },
  ],
  android: [
    { scene: 'menu', title: 'Open the menu', text: 'The three dots next to the address.' },
    { scene: 'sheet', title: 'Install app', text: 'Or “Add to Home screen”.' },
    { scene: 'home', title: 'Confirm', text: 'Trips now sits with your other apps.' },
  ],
  computer: [
    { scene: 'menu', title: 'Use the address bar', text: 'The install icon at its end.' },
    { scene: 'sheet', title: 'Install', text: 'Mac Safari: File, Add to Dock.' },
    { scene: 'home', title: 'Open Trips', text: 'In its own window.' },
  ],
};

/** Where the browser can install by itself, the steps are about its own question. */
const DIRECT: (typeof STEPS)[Device] = [
  { scene: 'page', title: 'Press Install app', text: 'Right from this page.' },
  { scene: 'sheet', title: 'Confirm', text: 'Your browser asks once.' },
  { scene: 'home', title: 'Open Trips', text: 'It has its own icon from now on.' },
];

/** Computers that are not asked to install: Safari has its own menu for it, Firefox has none. */
const COMPUTER: Partial<Record<typeof device.browser, (typeof STEPS)[Device]>> = {
  safari: [
    { scene: 'menu', title: 'Open the File menu', text: 'At the top of the screen, while this page is open.' },
    { scene: 'sheet', title: 'Add to Dock', text: 'Then confirm with Add.' },
    { scene: 'home', title: 'Open Trips', text: 'It sits in your Dock with its own window.' },
  ],
  firefox: [
    { scene: 'page', title: 'Open this page in Chrome or Edge', text: 'Firefox cannot install it.' },
    { scene: 'menu', title: 'Press Install app', text: 'Or the install icon in the address bar.' },
    { scene: 'home', title: 'Open Trips', text: 'In its own window.' },
  ],
};

type Phase = 'guide' | 'installing' | 'done';

export function Install() {
  const { how, install } = useInstall();
  const installed = useInstalled();
  const [on, setOn] = useState<Device>(device.kind);
  const [step, setStep] = useState(0);
  const [phase, setPhase] = useState<Phase>('guide');
  useEffect(() => {
    void dismissSplash();
    document.title = 'Install Trip Journal';
  }, []);

  // No browser says how far an install has got, so the bar slows as it goes and only the device's word fills it.
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    setElapsed(0);
    if (phase !== 'installing') return;
    const from = performance.now();
    const timer = setInterval(() => setElapsed(performance.now() - from), 200);
    return () => clearInterval(timer);
  }, [phase]);

  // Arriving by the QR code or a shared ?go link: one tap or click, anywhere, installs. A browser will not ask without it.
  // Among computers only Chromium can be asked at all.
  const [go, setGo] = useState(() => (device.kind !== 'computer' || device.browser === 'chromium') && !device.standalone && new URLSearchParams(location.search).has('go'));
  useEffect(() => {
    if (installed !== 'no') setGo(false);
  }, [installed]);
  useEffect(() => {
    if (!go || how) return;
    const timer = setTimeout(() => setGo(false), 10_000);
    return () => clearTimeout(timer);
  }, [go, how]);

  // The drawing gives up size before the page asks anyone to scroll.
  const page = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const main = page.current!;
    const fit = () => {
      const mock = main.querySelector<HTMLElement>('.mock')!;
      mock.style.zoom = '';
      const over = main.getBoundingClientRect().height - innerHeight;
      if (over <= 0) return;
      const full = Number(getComputedStyle(mock).zoom) || 1;
      const tall = mock.getBoundingClientRect().height;
      // Side by side, shrinking past the height of the steps would gain nothing.
      const beside = matchMedia('(min-width: 860px)').matches ? (main.querySelector<HTMLElement>('.ins-guide')?.offsetHeight ?? 0) : 0;
      // Below about half size the drawing says nothing, so from there the page scrolls after all.
      mock.style.zoom = String(Math.max(0.4, (full * Math.min(tall, Math.max(tall - over, beside))) / tall));
    };
    // The words above and below change height with the fonts, the step and the screen.
    const watch = new ResizeObserver(fit);
    main.querySelectorAll('.ins-pitch, .ins-guide').forEach((el) => watch.observe(el));
    addEventListener('resize', fit);
    fit();
    return () => {
      watch.disconnect();
      removeEventListener('resize', fit);
    };
  }, [on, phase]);

  // The picture walks through the steps by itself; a tap on one holds it there.
  const [held, setHeld] = useState(false);
  useEffect(() => {
    if (held || phase !== 'guide' || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = setInterval(() => setStep((s) => (s + 1) % 3), 2600);
    return () => clearInterval(timer);
  }, [held, phase]);

  // Done only when the device really has it. After an install the ring gets to finish its turn first.
  useEffect(() => {
    if (installed === 'no') setPhase('guide');
    else if (installed === 'pending') setPhase('installing');
    else if (phase !== 'installing') setPhase('done');
    else {
      const timer = setTimeout(() => setPhase('done'), 1600);
      return () => clearTimeout(timer);
    }
  }, [installed, phase]);
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    setSlow(false);
    if (phase !== 'installing') return;
    const timer = setTimeout(() => setSlow(true), 12000);
    return () => clearTimeout(timer);
  }, [phase]);

  const direct = how === 'prompt' && on === device.kind;
  const steps = direct ? DIRECT : (device.kind === 'computer' && on === 'computer' && COMPUTER[device.browser]) || STEPS[on];
  // Someone at a computer who wants it on their phone needs to get the page there.
  const scan = device.kind === 'computer' && on !== 'computer';
  // Whoever holds a phone needs no choice of devices: only its own steps.
  const choose = device.kind === 'computer';
  const done = device.standalone || phase === 'done';
  const guiding = !done && phase === 'guide';
  const scene: Scene | 'installing' | 'done' = done ? 'done' : phase === 'guide' ? steps[step].scene : 'installing';
  const progress = done || installed === 'yes' ? 1 : phase === 'installing' ? 0.92 * (1 - Math.exp(-elapsed / 9000)) : 0;
  // A link cannot reach the installed app from a phone's browser; on a computer a new window can.
  const open = device.standalone || (done && device.kind === 'computer');
  const how_to = useRef<HTMLElement>(null);
  const start = () =>
    void install().then((ok) => {
      if (!ok) return;
      how_to.current?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    });

  return (
    <main className="ins" ref={page}>
      <header className="ins-hero">
        <div className="ins-wrap ins-pitch">
          <p className="ins-brand">{APP_ICON}Trip Journal</p>
          <h1 aria-live="polite">{done ? 'Trips is installed' : phase === 'installing' ? 'Installing Trips' : 'Take the trip with you'}</h1>
          {guiding ? (
            <>
              <p>Put Trips on your home screen. Swipe ideas on the train, mark your days, and check the plan with no signal.</p>
              {device.embedded && <p className="install-warn">This browser inside another app cannot install. Open this page in {device.kind === 'iphone' ? 'Safari' : 'Chrome'} instead.</p>}
              {how === 'prompt' && (
                <button type="button" className="btn ins-cta" onClick={start}>
                  <Icon name="install" size={20} />
                  Install app
                </button>
              )}
              <a className="small" href="/">
                Use it in the browser instead
              </a>
            </>
          ) : (
            <p className="ins-status">
              {!done
                ? slow
                  ? 'Still working. The icon appears with your other apps when it is ready.'
                  : 'This takes a few seconds.'
                : open
                  ? device.standalone
                    ? 'You are all set.'
                    : 'It has its own window and icon.'
                  : 'Open it from your home screen or app list.'}
            </p>
          )}
          {phase === 'installing' && !done && (
            <div className="ins-bar" role="progressbar" aria-label="Installing">
              <i style={{ scale: `${progress} 1` }} />
            </div>
          )}
          {/* A new window is what hands the address to the installed app. */}
          {open && (
            <a className="btn ins-cta" href="/" target={device.standalone ? undefined : '_blank'}>
              Open app
            </a>
          )}
        </div>
        <svg className="hills" viewBox="0 0 1200 120" preserveAspectRatio="none" aria-hidden="true">
          <path d="M0 80 C150 20 280 20 420 65 S700 120 860 55 1100 15 1200 50 V120 H0Z" />
        </svg>
      </header>

      <section className="ins-wrap ins-how" ref={how_to}>
        <div className={guiding ? 'ins-card' : 'ins-card alone'}>
          {guiding && (
            <div className="ins-guide">
              <h2>Install it in three steps</h2>
              {choose && (
                <div className="segment" role="group" aria-label="Your device">
                  {DEVICES.map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      aria-pressed={on === d.id}
                      onClick={() => {
                        setOn(d.id);
                        setStep(0);
                        setHeld(false);
                      }}
                    >
                      {d.label}
                    </button>
                  ))}
                </div>
              )}
              <ol className="install-steps">
                {steps.map((x, i) => (
                  <li key={x.title}>
                    <button
                      type="button"
                      aria-current={step === i ? 'step' : undefined}
                      onClick={() => {
                        setStep(i);
                        setHeld(true);
                      }}
                    >
                      <b>{i + 1}</b>
                      <span>
                        <strong>{x.title}</strong>
                        <small>{x.text}</small>
                      </span>
                    </button>
                  </li>
                ))}
              </ol>
              {scan && <Code link={`${location.origin}/install?go`} />}
            </div>
          )}
          <div className="ins-show">
            <Mock device={on} scene={scene} progress={progress} />
          </div>
        </div>
      </section>

      <svg className="hills ins-ground" viewBox="0 0 1200 120" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 80 C150 20 280 20 420 65 S700 120 860 55 1100 15 1200 50 V120 H0Z" />
      </svg>

      {go && (
        <div className="ins-go">
          {how === 'prompt' ? (
            <button
              type="button"
              className="ins-go-all"
              onClick={() => {
                setGo(false);
                start();
              }}
            >
              {APP_ICON}
              <strong>Install Trips</strong>
              <span className="btn ins-cta">
                <Icon name="install" size={20} />
                {device.kind === 'computer' ? 'Click to install' : 'Tap to install'}
              </span>
            </button>
          ) : (
            <div className="ins-go-all">
              {APP_ICON}
              <strong>Install Trips</strong>
              {how === 'share' ? (
                <>
                  <p>
                    Tap <Icon name="share" size={18} /> Share, then <b>Add to Home Screen</b>.
                  </p>
                  <i className="ins-go-arrow" aria-hidden="true" />
                </>
              ) : (
                <p role="status">Getting ready…</p>
              )}
            </div>
          )}
          <button type="button" className="ins-go-skip" onClick={() => setGo(false)}>
            Show all steps
          </button>
        </div>
      )}
    </main>
  );
}

/** This page's address for a phone camera. */
function Code({ link }: { link: string }) {
  const code = qrcode(0, 'M');
  code.addData(link);
  code.make();
  const size = code.getModuleCount();
  let path = '';
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (code.isDark(y, x)) path += `M${x} ${y}h1v1h-1z`;
  return (
    <figure className="ins-code">
      <svg viewBox={`-2 -2 ${size + 4} ${size + 4}`} role="img" aria-label={`QR code for ${link}`} shapeRendering="crispEdges">
        <path d={path} />
      </svg>
      <figcaption>
        <strong>On your phone?</strong>Scan this with its camera.
      </figcaption>
    </figure>
  );
}

const APP_ICON = <img src="/icon.svg" alt="" />;

/** A made-up trip's cover: a boat on the water below two hills, with the sun coming up. */
const VIEW = (
  <svg className="mock-pic" viewBox="0 0 200 180" preserveAspectRatio="xMidYMax slice">
    <defs>
      <linearGradient id="mock-sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#7f9fe0" />
        <stop offset="1" stopColor="#f8d3c9" />
      </linearGradient>
    </defs>
    <rect width="200" height="180" fill="url(#mock-sky)" />
    <circle className="mock-sun" cx="146" cy="62" r="19" fill="#f2b033" />
    <path d="M0 140 58 82q8-8 16 0l58 58Z" fill="#2b6e5f" />
    <path d="M70 140 128 98q7-5 14 0l58 42Z" fill="#1f5a4a" />
    <path d="M0 138h200v42H0Z" fill="#3c4a86" />
    <path d="M112 156h26M42 168h34M152 170h22" stroke="#fffaf766" strokeWidth="3" strokeLinecap="round" />
    <path d="M58 118v32h-22ZM62 126v24h16Z" fill="#fffaf7" />
    <path d="M32 152h52l-9 10H42Z" fill="#c9332f" />
  </svg>
);

/** A drawn phone, or browser window, that does what the steps say. */
function Mock({ device: kind, scene, progress }: { device: Device; scene: Scene | 'installing' | 'done'; progress: number }) {
  const host = new URL(location.origin).hostname;
  const phone = kind !== 'computer';
  return (
    <div className={`mock ${kind} at-${scene}`} style={{ '--p': progress } as CSSProperties} aria-hidden="true">
      {!phone && (
        <div className="mock-title">
          <i />
          <i />
          <i />
          <span>{APP_ICON}Trip Journal</span>
        </div>
      )}
      <div className="mock-screen">
        <div className="mock-home">
          {Array.from({ length: phone ? 11 : 4 }, (_, i) => (
            <i key={i} />
          ))}
          <span className="mock-app">
            {APP_ICON}
            {/* Follows the icon's own rounded square, starting at the top. */}
            <svg viewBox="0 0 100 100">
              <path d="M50 4H69A27 27 0 0 1 96 31V69A27 27 0 0 1 69 96H31A27 27 0 0 1 4 69V31A27 27 0 0 1 31 4Z" pathLength="100" />
            </svg>
            <em>
              <Icon name="check" size={12} />
            </em>
            <small>Trips</small>
            {scene === 'done' && (
              <span className="mock-petals">
                {Array.from({ length: 8 }, (_, i) => (
                  <u key={i} style={{ '--a': `${i * 45 + 20}deg` } as CSSProperties} />
                ))}
              </span>
            )}
          </span>
        </div>
        <div className="mock-page">
          {phone && (
            <div className="mock-status">
              9:41
              <b />
            </div>
          )}
          {kind !== 'iphone' && (
            <div className="mock-bar">
              <span>{host}</span>
              <b className="mock-menu">
                <Icon name={kind === 'android' ? 'more' : 'install'} size={16} />
              </b>
            </div>
          )}
          <div className="mock-content">
            {VIEW}
            <strong>Summer trip</strong>
            <span className="mock-who">
              <b />
              <b />
              <b />
              <b />
              12 days
            </span>
            <em>Swipe the ideas</em>
          </div>
          {kind === 'iphone' && (
            <div className="mock-bar">
              <span>{host}</span>
              <b className="mock-menu">
                <Icon name="share" size={16} />
              </b>
            </div>
          )}
          <div className="mock-scrim" />
          <div className="mock-over">
            {kind === 'iphone' && (
              <>
                <p>Copy</p>
                <p>Add Bookmark</p>
                <p className="pick">
                  Add to Home Screen
                  <Icon name="install" size={14} />
                </p>
                <p>Find on Page</p>
              </>
            )}
            {kind === 'android' && (
              <>
                <p>New tab</p>
                <p>Bookmarks</p>
                <p className="pick">
                  <Icon name="install" size={14} />
                  Install app
                </p>
                <p>Settings</p>
              </>
            )}
            {!phone && (
              <>
                <div>
                  {APP_ICON}
                  <span>
                    <strong>Install Trips?</strong>
                    <small>{host}</small>
                  </span>
                </div>
                <footer>
                  <p>Cancel</p>
                  <p className="pick">Install</p>
                </footer>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
