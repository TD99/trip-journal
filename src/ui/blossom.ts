// The cherry tree and its falling petals, built to cost nothing while it just stands there.
// The tree is painted once from a fixed seed (so it never changes shape). Petal paths are worked out in advance and
// handed to the browser to animate, and the scroll marker is only redrawn when you scroll. No frame loop.

/** Design units: the tree is drawn in a box this wide, its trunk on the right edge. */
const W = 520;
/** Room to the right of that box, so the whole trunk and its scroll marker stay on screen. */
const EDGE = 110;
const FULL = W + EDGE;

type Bloom = { x: number; y: number };
type Petal = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  tone: number;
  angle: number;
  spin: number;
  /** Flutter: the petal rocks about its long axis. Face on it drags most, edge on it slips. */
  tilt: number;
  rate: number;
  /** Fall speed this petal settles at when flat on the air, in px/s. */
  terminal: number;
};

const seeded = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
};

type Ctx = CanvasRenderingContext2D;
type Point = [number, number];

const along = (a: Point, c: Point, b: Point, t: number): Point => [(1 - t) ** 2 * a[0] + 2 * (1 - t) * t * c[0] + t * t * b[0], (1 - t) ** 2 * a[1] + 2 * (1 - t) * t * c[1] + t * t * b[1]];

/**
 * A tapering, slightly knotted limb with cherry bark: dark body, lit upper edge, short horizontal bands.
 * Returns a painter, so the dice are all rolled when the tree is planned.
 */
function limb(rand: () => number, a: Point, c: Point, b: Point, from: number, to: number) {
  const steps = 40;
  const pts = Array.from({ length: steps + 1 }, (_, i) => {
    const [x, y] = along(a, c, b, i / steps);
    const knot = (rand() - 0.5) * from * 0.07;
    return { x: x + knot, y: y + knot, w: from + (to - from) * (i / steps) };
  });
  // Lenticels and furrows.
  const marks: { color: string; width: number; line: [number, number, number, number] }[] = [];
  for (let i = 1; i < steps; i++) {
    const p = pts[i],
      q = pts[i + 1];
    const nx = -(q.y - p.y),
      ny = q.x - p.x,
      len = Math.hypot(nx, ny) || 1;
    for (let k = 0; k < p.w / 9; k++) {
      const off = (rand() - 0.5) * p.w * 0.8,
        half = p.w * (0.05 + rand() * 0.12);
      const x = p.x + (nx / len) * off,
        y = p.y + (ny / len) * off;
      const color = rand() < 0.5 ? '#2a1a1e99' : '#a9838480';
      marks.push({ color, width: 0.7 + rand() * 1.1, line: [x - (nx / len) * half, y - (ny / len) * half, x + (nx / len) * half, y + (ny / len) * half] });
    }
  }
  return (g: Ctx) => {
    g.lineCap = 'round';
    const stroke = (color: string, scale: number, offset: number) => {
      g.strokeStyle = color;
      for (let i = 1; i <= steps; i++) {
        g.lineWidth = Math.max(0.8, pts[i].w * scale);
        g.beginPath();
        g.moveTo(pts[i - 1].x + offset * pts[i].w, pts[i - 1].y + offset * pts[i].w);
        g.lineTo(pts[i].x + offset * pts[i].w, pts[i].y + offset * pts[i].w);
        g.stroke();
      }
    };
    stroke('#3b272c', 1, 0);
    stroke('#5b3d44', 0.66, -0.1);
    stroke('#7d5a5f', 0.22, -0.24);
    for (const m of marks) {
      g.strokeStyle = m.color;
      g.lineWidth = m.width;
      g.beginPath();
      g.moveTo(m.line[0], m.line[1]);
      g.lineTo(m.line[2], m.line[3]);
      g.stroke();
    }
  };
}

/** One petal with the notch at its tip, pointing up from the origin. */
function petalPath(g: Ctx, r: number) {
  g.beginPath();
  g.moveTo(0, 0);
  g.bezierCurveTo(-r * 0.55, -r * 0.2, -r * 0.72, -r * 0.92, -r * 0.2, -r * 1.05);
  g.lineTo(0, -r * 0.86);
  g.lineTo(r * 0.2, -r * 1.05);
  g.bezierCurveTo(r * 0.72, -r * 0.92, r * 0.55, -r * 0.2, 0, 0);
}

function flower(g: Ctx, rand: () => number, x: number, y: number, r: number) {
  g.save();
  g.translate(x, y);
  g.rotate(rand() * 6.3);
  g.scale(1, 0.62 + rand() * 0.38); // seen at an angle
  const pale = rand();
  for (let i = 0; i < 5; i++) {
    g.save();
    g.rotate((i * Math.PI * 2) / 5 + (rand() - 0.5) * 0.18);
    const fill = g.createLinearGradient(0, 0, 0, -r);
    fill.addColorStop(0, '#e8759c');
    fill.addColorStop(0.35, pale > 0.5 ? '#fbd0de' : '#f7b9cd');
    fill.addColorStop(1, pale > 0.5 ? '#fffafb' : '#fde3ec');
    petalPath(g, r);
    g.fillStyle = fill;
    g.shadowColor = '#7a2f4a30';
    g.shadowBlur = 3;
    g.fill();
    g.shadowBlur = 0;
    g.strokeStyle = '#d9789a70';
    g.lineWidth = 0.6;
    g.stroke();
    g.beginPath();
    g.moveTo(0, -r * 0.15);
    g.lineTo(0, -r * 0.62);
    g.strokeStyle = '#d9678f45';
    g.stroke();
    g.restore();
  }
  for (let i = 0; i < 11; i++) {
    const a = rand() * 6.3,
      len = r * (0.25 + rand() * 0.3);
    g.strokeStyle = '#b84d74';
    g.lineWidth = 0.55;
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(Math.cos(a) * len, Math.sin(a) * len);
    g.stroke();
    g.fillStyle = rand() < 0.75 ? '#f4c04a' : '#a8385f';
    g.beginPath();
    g.arc(Math.cos(a) * len, Math.sin(a) * len, r * 0.055 + 0.3, 0, 6.3);
    g.fill();
  }
  g.restore();
}

function bud(g: Ctx, rand: () => number, x: number, y: number) {
  g.save();
  g.translate(x, y);
  g.rotate((rand() - 0.5) * 2.4 + Math.PI);
  g.fillStyle = '#7d4a3d';
  g.beginPath();
  g.ellipse(0, -2, 2.4, 3.6, 0, 0, 6.3);
  g.fill();
  g.fillStyle = rand() < 0.5 ? '#e46c93' : '#ef95b0';
  g.beginPath();
  g.ellipse(0, -7, 3.6, 5.4, 0, 0, 6.3);
  g.fill();
  g.restore();
}

function leaf(g: Ctx, rand: () => number, x: number, y: number) {
  g.save();
  g.translate(x, y);
  g.rotate(rand() * 6.3);
  const l = 13 + rand() * 9;
  g.fillStyle = rand() < 0.5 ? '#8c9a55' : '#a9774c';
  g.beginPath();
  g.moveTo(0, 0);
  g.quadraticCurveTo(l * 0.45, -l * 0.36, l, 0);
  g.quadraticCurveTo(l * 0.45, l * 0.36, 0, 0);
  g.fill();
  g.strokeStyle = '#5f4a2f80';
  g.lineWidth = 0.6;
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(l * 0.9, 0);
  g.stroke();
  g.restore();
}

const trunk = (H: number): [Point, Point, Point][] => [
  [
    [505, H + 40],
    [440, H * 0.62],
    [500, H * 0.3],
  ],
  [
    [500, H * 0.3],
    [535, H * 0.14],
    [470, -30],
  ],
];

/** A picture painted once and then only copied: `half` is how far it reaches from its middle, in design units. */
type Sprite = { image: HTMLCanvasElement; half: number };

function sprite(half: number, px: number, paint: (g: Ctx) => void): Sprite {
  const image = document.createElement('canvas');
  image.width = image.height = Math.max(1, Math.ceil(half * 2 * px));
  const g = image.getContext('2d')!;
  g.setTransform(px, 0, 0, px, image.width / 2, image.height / 2);
  paint(g);
  return { image, half };
}

const stamp = (g: Ctx, s: Sprite, x: number, y: number, size = 1) => g.drawImage(s.image, x - s.half * size, y - s.half * size, s.half * 2 * size, s.half * 2 * size);

/** A few of each kind, at `px` device pixels per design unit; the tree repeats them at different sizes. */
function palette(px: number) {
  const dice = seeded(7);
  const set = (n: number, half: number, paint: (g: Ctx) => void) => Array.from({ length: n }, () => sprite(half, px, paint));
  return {
    flowers: set(14, 20, (g) => flower(g, dice, 0, 0, 14)),
    leaves: set(4, 24, (g) => leaf(g, dice, 0, 0)),
    buds: set(4, 16, (g) => bud(g, dice, 0, 0)),
  };
}

/** One thing to paint; flowers also say where they are, so petals can fall from them. */
type Job = { paint: (g: Ctx) => void; bloom?: Bloom };

/** Plan the tree for a FULL × height box: everything it is made of, back to front. */
function grow(height: number, art: ReturnType<typeof palette>): Job[] {
  const rand = seeded(20270822);
  const jobs: Job[] = [];
  const twigs: { a: Point; c: Point; b: Point }[] = [];
  const H = Math.max(height, 620);
  const wood = (...shape: [Point, Point, Point, number, number]) => jobs.push({ paint: limb(rand, ...shape) });

  // A main limb with side twigs curving off it.
  const tuck = ([x, y]: Point): Point => [500 - (500 - x) * 0.55, y];
  const bough = (from: Point, bend: Point, to: Point, width: number) => {
    const a = tuck(from),
      c = tuck(bend),
      b = tuck(to);
    wood(a, c, b, width, 3);
    twigs.push({ a, c, b });
    for (let i = 0; i < 6; i++) {
      const t = 0.22 + i * 0.13 + rand() * 0.06;
      const start = along(a, c, b, t);
      const side = i % 2 ? 1 : -0.75;
      const out = b[0] > a[0] ? 1 : -1; // twigs lean the way their bough grows
      const end: Point = [start[0] + out * (16 + rand() * 40), start[1] + side * (24 + rand() * 62)];
      const mid: Point = [(start[0] + end[0]) / 2 + out * rand() * 14, (start[1] + end[1]) / 2 - side * 12];
      wood(start, mid, end, width * (1 - t) * 0.45 + 2.4, 1.4);
      twigs.push({ a: start, c: mid, b: end });
    }
  };

  // Trunk: comes up out of the ground and leans out, thinning into the crown.
  const [low, high] = trunk(H);
  wood(...low, 58, 32);
  wood(...high, 32, 14);
  bough([497, H * 0.31], [370, H * 0.14], [150, 148], 30);
  bough([490, 62], [380, 22], [235, 52], 18);
  bough([470, H * 0.47], [390, H * 0.36], [262, H * 0.41], 22);
  bough([506, H * 0.2], [430, H * 0.22], [356, H * 0.3], 14);
  // The far side of the trunk, shorter so it stays within the margin.
  bough([515, H * 0.23], [590, H * 0.15], [668, H * 0.17], 16);
  bough([462, H * 0.45], [560, H * 0.37], [650, H * 0.39], 15);
  bough([495, 90], [555, 34], [645, 58], 11);

  const pick = (list: Sprite[]) => list[Math.floor(rand() * list.length)];
  /** A flower, leaf or bud, with its stalk if it has one. */
  const piece = (picture: Sprite, x: number, y: number, size: number, bloom?: Bloom, stalk?: Point) => {
    jobs.push({
      bloom,
      paint: (g) => {
        if (stalk) {
          g.strokeStyle = '#7d6a3f';
          g.lineWidth = 0.9;
          g.beginPath();
          g.moveTo(...stalk);
          g.quadraticCurveTo((stalk[0] + x) / 2, (stalk[1] + y) / 2 - 4, x, y);
          g.stroke();
        }
        stamp(g, picture, x, y, size);
      },
    });
  };

  twigs.forEach(({ a, c, b }, n) => {
    const clusters = n % 7 === 0 ? 7 : 4;
    for (let i = 1; i <= clusters; i++) {
      const [x, y] = along(a, c, b, Math.min(1, (i / clusters) * 0.82 + 0.18 + (rand() - 0.5) * 0.1));
      if (rand() < 0.3) piece(pick(art.leaves), x, y, 1);
      const count = 2 + Math.floor(rand() * 4);
      for (let k = 0; k < count; k++) {
        const fx = x + (rand() - 0.5) * 34,
          fy = y + (rand() - 0.5) * 30,
          r = 8 + rand() * 6;
        piece(pick(art.flowers), fx, fy, r / 14, { x: fx, y: fy }, [x, y]);
      }
      if (rand() < 0.45) {
        const bx = x + (rand() - 0.5) * 40,
          by = y + (rand() - 0.3) * 34;
        piece(pick(art.buds), bx, by, 1);
      }
    }
  });
  return jobs;
}

/** How many petals are in the air at once. */
const PETALS = 6;
/** How long the tree takes to fade in, in ms. */
const FADE = 600;

/**
 * A petal is a light flat plate: gravity pulls, air drag opposes its motion relative to the wind and is far
 * stronger face on than edge on, and a tilted plate glides sideways, which gives the swinging fall.
 */
function step(p: Petal, clock: number, dt: number) {
  const GRAVITY = 260;
  const gust = Math.max(0, Math.sin(clock * 0.23) * Math.sin(clock * 0.61)) * 70;
  const wind = -14 - gust + Math.sin(clock * 1.7 + p.y * 0.012) * 9;
  p.tilt += p.rate * dt;
  p.angle += (p.spin + Math.sin(p.tilt) * 0.9) * dt;
  const face = Math.abs(Math.cos(p.tilt));
  const k = (GRAVITY / p.terminal ** 2) * (0.35 + 0.65 * face);
  const rx = p.vx - wind,
    ry = p.vy;
  const speed = Math.hypot(rx, ry);
  const glide = Math.sin(2 * p.tilt) * Math.abs(ry) * 2.4;
  // Drag is applied implicitly so a long step cannot overshoot.
  const damp = 1 / (1 + k * speed * dt);
  p.vx = wind + (rx + glide * dt) * damp;
  p.vy = (ry + GRAVITY * dt) * damp;
  p.x += p.vx * dt;
  p.y += p.vy * dt;
}

/** One whole fall from a blossom to the ground, as keyframes. */
function fall(x: number, y: number, floor: number) {
  const p: Petal = {
    x,
    y,
    vx: 0,
    vy: 0,
    size: 0,
    tone: 0,
    angle: Math.random() * 6.3,
    spin: (Math.random() - 0.5) * 1.6,
    tilt: Math.random() * 6.3,
    rate: 2.2 + Math.random() * 3,
    terminal: 38 + Math.random() * 34,
  };
  const frames: Keyframe[] = [];
  const began = Math.random() * 100,
    dt = 1 / 60;
  let t = 0;
  for (let i = 0; p.y < floor + 20 && t < 40; i++, t += dt) {
    if (i % 9 === 0)
      frames.push({ transform: `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px) rotate(${p.angle.toFixed(2)}rad) scaleY(${(0.18 + 0.82 * Math.abs(Math.cos(p.tilt))).toFixed(2)})`, opacity: 1 });
    step(p, began + t, dt);
  }
  return { frames, duration: t * 1000 };
}

/** Run the scene inside `root`, which sits behind the page. Returns a function that removes it. */
export function blossom(root: HTMLElement): () => void {
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const tree = document.createElement('canvas');
  tree.className = 'tree';
  const ink = tree.getContext('2d')!;
  // While the tree shows, its trunk is the scrollbar. This strip takes the pointer and shows the marker.
  const rail = document.createElement('canvas');
  rail.className = 'trunk-rail';
  rail.setAttribute('aria-hidden', 'true'); // keyboard and screen readers scroll the page itself
  root.append(tree);
  document.body.append(rail);
  const g = rail.getContext('2d')!;

  const TONES = ['#fbc6d6', '#f7a9c2', '#fddde7'];
  const pictures = TONES.map((tone) =>
    sprite(12, 2, (b) => {
      b.translate(0, 5);
      petalPath(b, 10);
      b.fillStyle = tone;
      b.fill();
      b.strokeStyle = '#dc7f9f80';
      b.lineWidth = 0.6;
      b.stroke();
    }).image.toDataURL(),
  );
  const petals = Array.from({ length: PETALS }, (_, i) => {
    const el = document.createElement('i');
    const size = 12 + (i % 4) * 2.5;
    el.style.cssText = `width:${size}px;height:${size}px;margin:${-size / 2}px;background-image:url(${pictures[i % 3]})`;
    root.append(el);
    return el;
  });

  let blooms: Bloom[] = [],
    line: Point[] = [];
  let vw = 0,
    vh = 0,
    dpr = 1,
    scale = 0,
    wide = 0,
    queued = 0,
    built = '',
    planted = false;
  let badge: Sprite | undefined;
  const TOP = 36,
    FOOT = 84;
  const reach = () => document.documentElement.scrollHeight - innerHeight;

  /** Send a petal down from some blossom, and another after it when it lands. */
  const release = (el: HTMLElement, delay: number) => {
    el.getAnimations().forEach((a) => a.cancel());
    if (still.matches || !blooms.length) return;
    const from = blooms[Math.floor(Math.random() * blooms.length)];
    const { frames, duration } = fall(vw - FULL * scale + from.x * scale, from.y * scale, vh);
    el.animate(frames, { duration, delay }).onfinish = () => release(el, Math.random() * 2000);
  };
  const shed = (wait: number) => petals.forEach((el, i) => release(el, wait + i * 700 + Math.random() * 600));

  const onTrunk = (y: number): Point => {
    const at = line.find((p) => p[1] * scale >= y) ?? line[line.length - 1];
    return [at[0] * scale - (FULL * scale - wide), y];
  };

  /** How far down the page you are: a lit seam up the trunk, ending in a large blossom. */
  const marker = () => {
    queued = 0;
    if (!scale || !badge) return;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, wide, vh);
    const max = reach();
    rail.style.visibility = max > 4 ? 'visible' : 'hidden';
    if (max <= 4) return;
    const end = TOP + Math.min(1, Math.max(0, scrollY / max)) * (vh - TOP - FOOT);
    g.lineCap = 'round';
    g.lineJoin = 'round';
    for (const [to, color, width] of [
      [vh - FOOT, '#fff3', 4],
      [end, '#ffc4d8', 5],
    ] as const) {
      g.beginPath();
      for (let y = TOP; y < to; y += 14) g.lineTo(...onTrunk(y));
      g.lineTo(...onTrunk(to));
      g.strokeStyle = color;
      g.lineWidth = width;
      g.stroke();
    }
    g.save();
    g.translate(...onTrunk(end));
    g.rotate(scrollY / 160); // turns as you travel
    stamp(g, badge, 0, 0);
    g.restore();
  };
  const refresh = () => {
    queued ||= requestAnimationFrame(marker);
  };

  /** Rebuild only when the window or the page type changes. */
  const layout = () => {
    // Room for a tree only where there is an empty margin beside the content.
    const room = innerWidth >= (document.querySelector('.landing, .ins') ? 1600 : 1280);
    const key = `${innerWidth}x${innerHeight}@${devicePixelRatio}:${room}`;
    if (key === built) return refresh();
    built = key;
    petals.forEach((el) => el.getAnimations().forEach((a) => a.cancel()));
    // Hide the native bar first, so the width measured below is the final one.
    document.documentElement.classList.toggle('tree-scroll', room);
    root.hidden = rail.hidden = !room;
    vw = document.documentElement.clientWidth;
    vh = innerHeight;
    dpr = Math.min(1.5, devicePixelRatio || 1);
    scale = room ? Math.min(1, ((innerWidth - 900) / 2 + 60) / FULL) : 0;
    blooms = [];
    if (!scale) return;
    tree.width = FULL * scale * dpr;
    tree.height = vh * dpr;
    tree.style.width = `${FULL * scale}px`;
    ink.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0);
    for (const job of grow(vh / scale, palette(scale * dpr))) {
      job.paint(ink);
      if (job.bloom) blooms.push(job.bloom);
    }
    wide = 210 * scale;
    rail.width = wide * dpr;
    rail.height = vh * dpr;
    rail.style.width = `${wide}px`;
    rail.style.height = `${vh}px`;
    const r = 17 * Math.max(0.75, scale);
    badge = sprite(r + 16, dpr, (b) => {
      b.shadowColor = '#ff8fb5';
      b.shadowBlur = 14;
      for (let i = 0; i < 5; i++) {
        petalPath(b, r);
        b.fillStyle = '#fff0f5';
        b.fill();
        b.strokeStyle = '#d9567f';
        b.lineWidth = 1.2;
        b.stroke();
        b.rotate((Math.PI * 2) / 5);
      }
      b.fillStyle = '#d9567f';
      b.beginPath();
      b.arc(0, 0, r * 0.26, 0, 6.3);
      b.fill();
    });
    line = trunk(Math.max(vh / scale, 620))
      .flatMap(([a, c, b]) => Array.from({ length: 41 }, (_, i) => along(a, c, b, i / 40)))
      .sort((a, b) => a[1] - b[1]);
    // It fades in the first time it appears, and the scroll marker only follows once the tree is there.
    const fading = !planted && !still.matches;
    if (fading) {
      tree.animate([{ opacity: 0 }, { opacity: 1 }], { duration: FADE, easing: 'ease-in' });
      rail.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 250, delay: FADE, fill: 'backwards' });
    }
    shed(fading ? FADE : 0);
    planted = true;
    refresh();
  };

  const seek = (e: PointerEvent) => {
    const f = Math.min(1, Math.max(0, (e.clientY - TOP) / (vh - TOP - FOOT)));
    scrollTo({ top: f * reach(), behavior: 'instant' });
  };
  rail.onpointerdown = (e) => {
    if (e.button) return;
    e.preventDefault();
    rail.setPointerCapture(e.pointerId);
    seek(e);
  };
  rail.onpointermove = (e) => {
    if (rail.hasPointerCapture(e.pointerId)) seek(e);
  };

  // Page changes show up as a change in height; nothing here needs to poll for them.
  const watch = new ResizeObserver(() => {
    if (`${innerWidth}x${innerHeight}` === built.split('@')[0]) layout();
    else resized();
  });
  watch.observe(document.body);
  // Dragging a window edge fires dozens of these; rebuild once, when it stops.
  let settle = 0;
  const resized = () => {
    clearTimeout(settle);
    settle = window.setTimeout(layout, 250);
  };
  addEventListener('resize', resized);
  addEventListener('scroll', refresh, { passive: true });
  layout();

  return () => {
    cancelAnimationFrame(queued);
    watch.disconnect();
    clearTimeout(settle);
    removeEventListener('resize', resized);
    removeEventListener('scroll', refresh);
    petals.forEach((el) => {
      el.getAnimations().forEach((a) => a.cancel());
      el.remove();
    });
    tree.remove();
    rail.remove();
    document.documentElement.classList.remove('tree-scroll');
  };
}
