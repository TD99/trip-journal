// The view: Mount Fuji over a lake, with a torii, a pagoda and cherry trees. Drawn pixel by pixel from a fixed seed.

type Ctx = CanvasRenderingContext2D;
const dice = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
};
const dot = (g: Ctx, colour: string, x: number, y: number, w = 1, h = 1) => {
  g.fillStyle = colour;
  g.fillRect(Math.round(x), Math.round(y), w, h);
};

const SKY = ['#5aa9e2', '#78bfec', '#97d1f3', '#b6e1f7', '#d3eefa', '#ffe9d2'];

/** Bands of sky that run into each other through a checkerboard, the way sixteen colours make do. */
function sky(g: Ctx, w: number, to: number) {
  const band = Math.ceil(to / SKY.length);
  SKY.forEach((colour, i) => {
    dot(g, colour, 0, i * band, w, band);
    if (i) for (let y = 0; y < 6; y++) for (let x = (y % 2) * (y < 3 ? 1 : 2); x < w; x += y < 3 ? 2 : 4) dot(g, SKY[i - 1], x, i * band + y);
  });
}

/** A skyline of steps. `at` gives its height above `base` for each column. */
function ridge(g: Ctx, w: number, base: number, colour: string, lit: string, at: (x: number) => number) {
  for (let x = 0; x < w; x++) {
    const h = Math.round(at(x));
    dot(g, colour, x, base - h, 1, h);
    dot(g, lit, x, base - h, 1, 2);
  }
}

function fuji(g: Ctx, cx: number, base: number, height: number) {
  const rand = dice(5);
  for (let y = 0; y < height; y++) {
    const down = y / height;
    const half = Math.round(height * 0.09 + height * 1.35 * down ** 1.45);
    const snow = height * 0.36;
    for (let x = -half; x <= half; x++) {
      const shade = x > half * 0.12 + Math.sin(y / 3) * 2;
      // The snow runs down in tongues.
      const tongue = snow + Math.abs(((x + 400) % 14) - 7) * 1.6 - 4 + (rand() < 0.1 ? 2 : 0);
      dot(g, y < tongue ? (shade ? '#c3d3ee' : '#ffffff') : shade ? '#4b5f9e' : '#6279b8', cx + x, base - height + y);
    }
  }
}

function pine(g: Ctx, x: number, base: number, size: number, dark = '#1f5e44', lit = '#2f8154') {
  dot(g, '#4a3328', x, base - 2, 2, 3);
  for (let i = 0; i < size; i++) {
    const half = Math.max(1, Math.round(((i % 4) + 1 + i / 3) * 0.8));
    dot(g, dark, x - half + 1, base - 2 - size + i, half * 2, 1);
    dot(g, lit, x - half + 1, base - 2 - size + i, half, 1);
  }
}

function cherry(g: Ctx, x: number, base: number, r: number, rand: () => number) {
  dot(g, '#54343b', x - 1, base - r, 3, r);
  dot(g, '#7a5058', x - 1, base - r, 1, r);
  const blob = (cx: number, cy: number, s: number) => {
    for (let dy = -s; dy <= s; dy++)
      for (let dx = -s; dx <= s; dx++)
        if (dx * dx + dy * dy <= s * s + 1) {
          const light = dx + dy * 1.4 + (rand() - 0.5) * s;
          dot(g, light < -s * 0.5 ? '#ffe3ec' : light < s * 0.6 ? '#ffb3cb' : '#e67fa4', cx + dx, cy + dy);
        }
  };
  blob(x - r * 0.7, base - r * 1.2, Math.round(r * 0.6));
  blob(x + r * 0.7, base - r * 1.25, Math.round(r * 0.6));
  blob(x, base - r * 1.7, Math.round(r * 0.75));
  for (let i = 0; i < r; i++) dot(g, '#ffc4d6', x + (rand() - 0.5) * r * 4, base + rand() * 5);
}

function torii(g: Ctx, x: number, base: number) {
  const red = '#d8392f',
    deep = '#9c2230';
  for (const px of [4, 24]) {
    dot(g, red, x + px, base - 28, 4, 28);
    dot(g, deep, x + px + 3, base - 28, 1, 28);
    dot(g, '#2a2540', x + px - 1, base - 3, 6, 3);
  }
  dot(g, red, x + 1, base - 24, 30, 3);
  dot(g, deep, x + 1, base - 22, 30, 1);
  dot(g, red, x - 2, base - 33, 36, 3);
  dot(g, '#2a2540', x - 4, base - 36, 40, 3);
  dot(g, '#2a2540', x - 5, base - 37, 4, 2);
  dot(g, '#2a2540', x + 33, base - 37, 4, 2);
  dot(g, '#ffc23d', x + 14, base - 30, 4, 6);
  // Its reflection, broken up by the water.
  for (let i = 0; i < 16; i += 2) for (const px of [4, 24]) dot(g, '#d8392f88', x + px + (i % 4 ? 1 : 0), base + 1 + i, 4, 1);
}

function pagoda(g: Ctx, x: number, base: number) {
  const roof = '#3a3560',
    edge = '#5b5590';
  for (let s = 0; s < 5; s++) {
    const half = 15 - s * 2,
      y = base - 11 - s * 11;
    dot(g, '#f6ead0', x - half + 5, y + 3, (half - 5) * 2, 8);
    for (let p = -half + 5; p < half - 4; p += 4) dot(g, '#c43a34', x + p, y + 3, 1, 8);
    dot(g, '#ffd66e', x - 1, y + 5, 3, 4);
    dot(g, roof, x - half, y, half * 2, 3);
    dot(g, edge, x - half, y, half * 2, 1);
    dot(g, roof, x - half + 3, y - 2, (half - 3) * 2, 2);
    dot(g, roof, x - half - 2, y - 1, 2, 2);
    dot(g, roof, x + half, y - 1, 2, 2);
  }
  dot(g, '#c9962e', x, base - 72, 1, 14);
  dot(g, '#c9962e', x - 1, base - 68, 3, 1);
  dot(g, '#c9962e', x - 1, base - 65, 3, 1);
}

export function landscape(canvas: HTMLCanvasElement, w: number, h: number) {
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext('2d')!;
  const rand = dice(20270822);
  const shore = Math.round(h * 0.74);
  sky(g, w, shore);
  // A pale sun, stepped at the edge.
  const sx = Math.round(w * 0.865),
    sy = Math.round(h * 0.2);
  for (let y = -11; y <= 11; y++) {
    const half = Math.round(Math.sqrt(121 - y * y));
    dot(g, '#fff3b8', sx - half, sy + y, half * 2, 1);
  }
  // To the right of the page, where there is room for all of it.
  fuji(g, Math.round(w * 0.92), shore, Math.round(h * 0.44));
  ridge(g, w, shore, '#5c8fb0', '#7aabc6', (x) => 16 + Math.sin(x / 31) * 8 + Math.sin(x / 11) * 3);
  ridge(g, w, shore, '#3b7f79', '#559a8c', (x) => 9 + Math.sin(x / 19 + 2) * 5 + Math.sin(x / 7) * 1.5);
  // The lake, with the mountain's light on it.
  dot(g, '#3f8fc4', 0, shore, w, h - shore);
  for (let y = shore + 1; y < h; y += 2) for (let i = 0; i < w / 26; i++) dot(g, rand() < 0.5 ? '#8fd0ee' : '#2f78ad', rand() * w, y, 3 + rand() * 9, 1);
  for (let y = shore + 2; y < h; y += 3) dot(g, '#d9ecf7', w * 0.92 - 10 + rand() * 12, y, 4 + rand() * 12, 1);
  torii(g, Math.round(w * 0.855), shore + Math.round((h - shore) * 0.42));
  // The near bank on both sides of the page.
  const bank = (x: number) => Math.max(0, 1 - Math.abs(x - w * 0.2) / (w * 0.14), 1 - (w - x) / (w * 0.16) - 0.15, 1 - x / (w * 0.3)) * (h - shore) * 0.6 + 14 + Math.sin(x / 13) * 2;
  ridge(g, w, h, '#4a9c55', '#8fd06a', bank);
  for (let i = 0; i < w * 1.2; i++) {
    const x = rand() * w,
      y = h - rand() * bank(x) + 3;
    if (y < h) dot(g, rand() < 0.5 ? '#3c8248' : '#6fbb5c', x, y, 1, 2);
  }
  pagoda(g, Math.round(w * 0.215), h - Math.round(bank(w * 0.215)) + 4);
  for (let i = 0; i < 16; i++) {
    const x = rand() * w;
    if (Math.abs(x - w * 0.215) > 20) pine(g, Math.round(x), h - Math.round(bank(x)) + 4 + Math.round(rand() * 6), 12 + Math.round(rand() * 10));
  }
  for (const at of [0.165, 0.27, 0.965, 0.825]) {
    const x = Math.round(w * at);
    cherry(g, x, h - Math.round(bank(x)) + 8, 11 + Math.round(rand() * 5), rand);
  }
}

/** A strip of clouds, the same picture twice over so that it can go round. */
export function clouds(canvas: HTMLCanvasElement) {
  const half = 640;
  canvas.width = half * 2;
  canvas.height = 60;
  const g = canvas.getContext('2d')!;
  const rand = dice(11);
  for (let i = 0; i < 9; i++) {
    const x = 20 + i * 70 + rand() * 20,
      y = 14 + rand() * 30,
      n = 3 + Math.round(rand() * 3);
    for (const shift of [0, half]) {
      for (let k = 0; k < n; k++) {
        const r = 4 + ((k * 7 + i * 3) % 5),
          cx = x + k * 7 + shift;
        dot(g, '#ffffff', cx, y - r, 9, r);
        dot(g, '#ffffff', cx - 2, y - r + 2, 13, r - 2);
      }
      dot(g, '#ffffff', x - 5 + shift, y - 2, n * 7 + 12, 3);
      dot(g, '#c7e2f4', x - 3 + shift, y + 1, n * 7 + 8, 2);
    }
  }
}
