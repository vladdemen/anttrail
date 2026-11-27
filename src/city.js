// Муравьиный город на карте: строится из сахаринок, заработанных на уровнях.
// Каждая сахаринка - один кубик в постройке. Рисуется на 2D-холсте тем же кубиком, что и на поле.
import { IMG, cubeTexture } from './sprites.js';
import { PALETTE } from './levels.js';

// Постройки вокруг муравейника: x, y - клетка, w x d - основание, h - этажи, roof - ступенчатая крыша.
const PLAN = [
  { x: -9, y: 1, w: 2, d: 2, h: 3, wall: 'Y', top: 'R' },
  { x: 7, y: 1, w: 2, d: 2, h: 3, wall: 'U', top: 'Y' },
  { x: -9, y: 6, w: 3, d: 2, h: 2, wall: 'W', top: 'R', roof: true },
  { x: 6, y: 6, w: 3, d: 2, h: 2, wall: 'P', top: 'G', roof: true },
  { x: -2, y: -7, w: 4, d: 2, h: 2, wall: 'B', top: 'O', roof: true },
  { x: -10, y: -3, w: 2, d: 2, h: 4, wall: 'R', top: 'W' },
  { x: 8, y: -3, w: 2, d: 2, h: 4, wall: 'U', top: 'W' },
  { x: -1, y: 8, w: 2, d: 1, h: 1, wall: 'O', top: 'O' },
  { x: -4, y: 10, w: 1, d: 1, h: 2, wall: 'G', top: 'G' },
  { x: 3, y: 10, w: 1, d: 1, h: 2, wall: 'G', top: 'G' },
  { x: -9, y: -9, w: 3, d: 2, h: 3, wall: 'P', top: 'V', roof: true },
  { x: 6, y: -9, w: 3, d: 2, h: 3, wall: 'Y', top: 'R', roof: true },
  { x: -10, y: 11, w: 3, d: 3, h: 3, wall: 'V', top: 'Y', roof: true },
  { x: 7, y: 11, w: 3, d: 3, h: 3, wall: 'G', top: 'W', roof: true },
  { x: -11, y: -14, w: 2, d: 2, h: 5, wall: 'K', top: 'Y', roof: true },
  { x: 9, y: -14, w: 2, d: 2, h: 5, wall: 'K', top: 'Y', roof: true },
  { x: -2, y: -14, w: 4, d: 3, h: 5, wall: 'W', top: 'R', roof: true },
];

// Все кубики города в порядке стройки: дом за домом, снизу вверх.
export const CUBES = [];
PLAN.forEach((b, bi) => {
  for (let z = 0; z < b.h; z++)
    for (let y = 0; y < b.d; y++) for (let x = 0; x < b.w; x++) CUBES.push({ x: b.x + x, y: b.y + y, z, k: z === b.h - 1 ? b.top : b.wall, b: bi });
  if (b.roof)
    for (let k = 1; b.w - 2 * k > 0 && b.d - 2 * k > 0; k++)
      for (let y = k; y < b.d - k; y++) for (let x = k; x < b.w - k; x++) CUBES.push({ x: b.x + x, y: b.y + y, z: b.h + k - 1, k: b.top, b: bi });
  // одиночные башенки без крыши получают шпиль
  if (!b.roof && b.w <= 2) CUBES.push({ x: b.x, y: b.y, z: b.h, k: b.top, b: bi });
});
export const CITY_SIZE = CUBES.length;

const BOUNDS = (() => {
  let x0 = 0, x1 = 0, y0 = 0, y1 = 0;
  for (const c of CUBES) {
    x0 = Math.min(x0, c.x);
    x1 = Math.max(x1, c.x + 1);
    y0 = Math.min(y0, c.y - c.z * 0.7);
    y1 = Math.max(y1, c.y + 1);
  }
  return { x0: x0 - 1, x1: x1 + 1, y0: y0 - 1, y1: y1 + 1.5 };
})();

export class City {
  constructor(canvas) {
    this.cv = canvas;
    this.g = canvas.getContext('2d');
    this.shown = 0; // сколько кубиков уже стоит
    this.drops = []; // кубики в падении: { i, t }
    this.levels = 0;
  }

  resize() {
    const r = this.cv.getBoundingClientRect();
    const dpr = Math.min(devicePixelRatio, 2);
    this.cv.width = Math.max(1, Math.round(r.width * dpr));
    this.cv.height = Math.max(1, Math.round(r.height * dpr));
    const bw = BOUNDS.x1 - BOUNDS.x0;
    const bh = BOUNDS.y1 - BOUNDS.y0;
    this.s = Math.min(this.cv.width / bw, this.cv.height / bh);
    this.ox = (this.cv.width - bw * this.s) / 2 - BOUNDS.x0 * this.s;
    this.oy = (this.cv.height - bh * this.s) / 2 - BOUNDS.y0 * this.s;
    this.draw();
  }

  set(count, levels) {
    this.shown = Math.min(CITY_SIZE, count);
    this.levels = levels;
    this.drops.length = 0;
    this.draw();
  }

  // Достроить до count: новые кубики падают по одному. onCube - на каждый кубик (вибрация, звук).
  build(count, onCube) {
    const to = Math.min(CITY_SIZE, count);
    for (let i = this.shown; i < to; i++) this.drops.push({ i, t: -(i - this.shown) * 0.06 });
    this.shown = to;
    this.onCube = onCube;
    return this.drops.length * 0.06 + 0.35;
  }

  update(dt) {
    if (!this.drops.length) return false;
    for (const d of this.drops) {
      const was = d.t;
      d.t += dt;
      if (was < 0.3 && d.t >= 0.3 && this.onCube) this.onCube(d.i);
    }
    this.drops = this.drops.filter((d) => d.t < 0.45);
    this.draw();
    return true;
  }

  draw() {
    const { g, s } = this;
    if (!s || !IMG.cube) return;
    g.clearRect(0, 0, this.cv.width, this.cv.height);
    const P = (x, y) => [this.ox + x * s, this.oy + y * s];
    const falling = new Map(this.drops.map((d) => [d.i, d.t]));
    // тени под постройками, где уже есть хоть один кубик
    const started = new Set();
    for (let i = 0; i < this.shown; i++) if (!falling.has(i) || falling.get(i) > 0.3) started.add(CUBES[i].b);
    g.fillStyle = 'rgba(90, 50, 15, 0.22)';
    for (const bi of started) {
      const b = PLAN[bi];
      const [x, y] = P(b.x + 0.25, b.y + 0.35);
      g.beginPath();
      g.roundRect(x, y, b.w * s, b.d * s, s * 0.4);
      g.fill();
    }
    // муравейник растёт с каждым пройденным уровнем
    const hill = IMG.anthill;
    if (hill) {
      const k = Math.min(1.25, 1 + this.levels * 0.03);
      const hw = 10 * s * k;
      const hh = (hw * hill.height) / hill.width;
      const [cx, cy] = P(0, 1.2);
      g.drawImage(hill, cx - hw / 2, cy - hh / 2, hw, hh);
    }
    // кубики: дальние раньше, нижние раньше
    const list = [];
    for (let i = 0; i < this.shown; i++) list.push(i);
    list.sort((a, b) => CUBES[a].y - CUBES[b].y || CUBES[a].z - CUBES[b].z || CUBES[a].x - CUBES[b].x);
    const cw = s * 1.18;
    const ch = (cw * IMG.cube.height) / IMG.cube.width;
    for (const i of list) {
      const c = CUBES[i];
      let lift = 0;
      let a = 1;
      if (falling.has(i)) {
        const t = falling.get(i);
        if (t < 0) continue;
        const u = Math.min(1, t / 0.3);
        lift = (1 - u * u) * s * 6; // падает сверху
        a = Math.min(1, t * 8);
      }
      const [x, y] = P(c.x + 0.5, c.y + 0.5 - c.z * 0.62);
      g.globalAlpha = a;
      g.drawImage(cubeTexture(PALETTE[c.k].hex).image, x - cw / 2, y - ch / 2 - lift, cw, ch);
    }
    g.globalAlpha = 1;
  }
}
