// Логика игры без графики: её же гоняет проверка проходимости уровня.
import { SCALE as K } from './variant.js';
export const TRAIL_MAX = 5; // сколько муравьёв одновременно на тропе
export const SLOTS = 4; // лунки ожидания
export const TUNNELS = 3; // ходы муравейника
const LAP_TIME = 8.5; // секунд на круг
const GAP = 1.15 * K; // минимальная дистанция между муравьями на тропе
const WALK_K = 1.25; // по дорожке к тропе муравей идёт чуть быстрее, чем по самой тропе
export const BOOST_TIME = 8;

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Геометрия поля, тропы, лунок и муравейника (общая для логики и графики).
export function makeLayout(W, H, trailM = 1.7) {
  const hx = W / 2;
  const hz = H / 2;
  const m = trailM; // отступ тропы от сахара и радиус её поворотов
  const A = (Math.PI * m) / 2;
  const segs = [];
  const line = (ax, az, bx, bz) => segs.push({ k: 'l', ax, az, bx, bz, len: Math.hypot(bx - ax, bz - az) });
  const arc = (cx, cz, a0) => segs.push({ k: 'a', cx, cz, a0, a1: a0 - Math.PI / 2, len: A });
  line(0, hz + m, hx, hz + m);
  arc(hx, hz, Math.PI / 2);
  line(hx + m, hz, hx + m, -hz);
  arc(hx, -hz, 0);
  line(hx, -hz - m, -hx, -hz - m);
  arc(-hx, -hz, -Math.PI / 2);
  line(-hx - m, -hz, -hx - m, hz);
  arc(-hx, hz, -Math.PI);
  line(-hx, hz + m, 0, hz + m);
  let acc = 0;
  for (const s of segs) {
    s.s0 = acc;
    acc += s.len;
  }
  const L = acc;
  const cum = segs.map((s) => s.s0);
  const colX = (c) => -hx + 0.5 + c;
  const rowZ = (r) => -hz + 0.5 + r;

  // Полосы: проходя мимо, муравей заглядывает внутрь по столбцу или строке.
  const lanes = [];
  for (let c = 0; c < W; c++) if (colX(c) >= 0) lanes.push({ s: colX(c), side: 0, i: c });
  for (let r = 0; r < H; r++) lanes.push({ s: cum[2] + (hz - rowZ(r)), side: 1, i: r });
  for (let c = 0; c < W; c++) lanes.push({ s: cum[4] + (hx - colX(c)), side: 2, i: c });
  for (let r = 0; r < H; r++) lanes.push({ s: cum[6] + (rowZ(r) + hz), side: 3, i: r });
  for (let c = 0; c < W; c++) if (colX(c) < 0) lanes.push({ s: cum[8] + (colX(c) + hx), side: 0, i: c });
  lanes.sort((a, b) => a.s - b.s);

  const trailOuter = hz + m;
  const entry = { x: 0, z: trailOuter };
  const slotZ = trailOuter + 2.5 * K;
  const slots = [];
  // лунки по бокам, посередине свободный проход от муравейника к тропе
  for (let i = 0; i < SLOTS; i++) {
    const side = i < SLOTS / 2 ? -1 : 1;
    const k = side < 0 ? SLOTS / 2 - 1 - i : i - SLOTS / 2;
    slots.push({ x: side * (2.75 + k * 2.45) * K, z: slotZ });
  }
  const junction = { x: 0, z: slotZ }; // развилка у лунок
  const walkZ = slotZ - 1.3 * K; // поперечная дорожка над лунками
  const hillZ = slotZ + 2.9 * K;
  const tunnels = [];
  for (let i = 0; i < TUNNELS; i++) tunnels.push({ x: (i - (TUNNELS - 1) / 2) * 3.4 * K, z: hillZ + 1.4 * K });
  const queueStep = 2.25 * K;
  const queueShow = K > 1 ? 2 : 3; // на крупном варианте видно по два муравья в колонне

  function pointAt(s) {
    s = ((s % L) + L) % L;
    let seg = segs[segs.length - 1];
    for (const g of segs) if (s < g.s0 + g.len) { seg = g; break; }
    const t = (s - seg.s0) / seg.len;
    if (seg.k === 'l') {
      const dx = seg.bx - seg.ax;
      const dz = seg.bz - seg.az;
      return { x: seg.ax + dx * t, z: seg.az + dz * t, dx: dx / seg.len, dz: dz / seg.len };
    }
    const a = seg.a0 + (seg.a1 - seg.a0) * t;
    return { x: seg.cx + Math.cos(a) * m, z: seg.cz + Math.sin(a) * m, dx: Math.sin(a), dz: -Math.cos(a) };
  }

  return { W, H, hx, hz, m, L, segs, lanes, colX, rowZ, entry, junction, walkZ, slots, tunnels, hillZ, queueStep, queueShow, pointAt, trailOuter };
}

// Разбить сахар каждого цвета на муравьёв и разложить по ходам.
export function buildAnts(level, seed) {
  const rnd = mulberry32(seed);
  const count = {};
  for (const k of level.cells) if (k) count[k] = (count[k] || 0) + 1;
  const ants = [];
  for (const [color, n] of Object.entries(count)) {
    let left = n;
    while (left > 0) {
      let cap = level.caps[Math.floor(rnd() * level.caps.length)];
      if (left - cap < Math.min(...level.caps) && left - cap > 0) cap = left; // без крошечных хвостов
      cap = Math.min(cap, left);
      ants.push({ color, cap });
      left -= cap;
    }
  }
  for (let i = ants.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [ants[i], ants[j]] = [ants[j], ants[i]];
  }
  const tunnels = Array.from({ length: TUNNELS }, () => []);
  ants.forEach((a, i) => tunnels[i % TUNNELS].push(a));
  return tunnels;
}

// Точка на ломаной дорожке муравья (от норы или лунки к тропе и обратно).
export function walkPoint(path, u) {
  let len = 0;
  for (let i = 1; i < path.length; i++) len += Math.hypot(path[i].x - path[i - 1].x, path[i].z - path[i - 1].z);
  let d = u * len;
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1];
    const b = path[i];
    const l = Math.hypot(b.x - a.x, b.z - a.z);
    if (d <= l || i === path.length - 1) {
      const t = l ? Math.min(1, d / l) : 1;
      return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, dx: (b.x - a.x) / (l || 1), dz: (b.z - a.z) / (l || 1) };
    }
    d -= l;
  }
  const p = path[path.length - 1];
  return { x: p.x, z: p.z, dx: 0, dz: -1 };
}

function pathLen(path) {
  let len = 0;
  for (let i = 1; i < path.length; i++) len += Math.hypot(path[i].x - path[i - 1].x, path[i].z - path[i - 1].z);
  return len;
}

export class Sim {
  constructor(level, tunnelsDef) {
    this.level = level;
    const { W, H } = level;
    this.W = W;
    this.H = H;
    this.lay = makeLayout(W, H, level.trailM);
    this.speed = this.lay.L / LAP_TIME;
    this.cell = new Int32Array(W * H).fill(-1); // id кубика или -1
    this.isVoid = new Uint8Array(W * H);
    this.cubes = [];
    level.cells.forEach((k, idx) => {
      if (!k) {
        this.isVoid[idx] = 1;
        return;
      }
      const id = this.cubes.length;
      this.cubes.push({ id, color: k, r: Math.floor(idx / W), c: idx % W, alive: true });
      this.cell[idx] = id;
    });
    this.left = this.cubes.length;
    this.ants = [];
    this.tunnels = tunnelsDef.map((list, ti) =>
      list.map((a) => {
        const ant = { id: this.ants.length, color: a.color, cap: a.cap, cap0: a.cap, state: 'queue', tunnel: ti, slot: -1, s: 0, lane: 0, t: 0, dur: 0, fx: 0, fz: 0, tx: 0, tz: 0, grabs: 0 };
        this.ants.push(ant);
        return ant;
      }),
    );
    this.slots = new Array(SLOTS).fill(null);
    this.events = [];
    this.time = 0;
    this.over = null; // 'win' | 'lose'
    this.maxSlots = 0; // сколько лунок занималось одновременно: для звёзд
    this.boosts = { magnet: 0, turbo: 0 }; // сколько секунд осталось
    this.finale = false; // финишный рывок: последние муравьи бегут сами
    this.launchCd = 0;
  }

  // Осталось муравьёв не больше, чем мест на тропе: дальше думать не о чем, пусть добегают сами.
  checkFinale(dt) {
    if (!this.finale) {
      const live = this.ants.filter((a) => ['queue', 'slot', 'toSlot', 'enter', 'trail'].includes(a.state)).length;
      const waiting = this.tunnels.some((t) => t.length) || this.slots.some(Boolean);
      if (live > 0 && live <= TRAIL_MAX && waiting) {
        this.finale = true;
        this.events.push({ type: 'finale' });
      }
      return;
    }
    this.launchCd -= dt;
    if (this.launchCd > 0 || this.onTrail() >= TRAIL_MAX) return;
    const next = this.slots.find(Boolean) || this.tunnels.map((t) => t[0]).find(Boolean);
    if (next && this.tap(next) === 'ok') this.launchCd = 0.22;
  }

  boost(kind) {
    this.boosts[kind] = BOOST_TIME;
    this.events.push({ type: 'boost', kind });
  }

  speedNow() {
    return this.speed * (this.boosts.turbo > 0 ? 1.8 : 1);
  }

  walk(ant, path, state) {
    ant.state = state;
    ant.path = path;
    ant.t = 0;
    ant.dur = pathLen(path) / (this.speed * WALK_K);
  }

  onTrail() {
    return this.ants.filter((a) => a.state === 'trail' || a.state === 'enter').length;
  }

  canTap(ant) {
    if (this.over) return false;
    if (ant.state === 'queue') return this.tunnels[ant.tunnel][0] === ant;
    return ant.state === 'slot';
  }

  tap(ant) {
    if (!this.canTap(ant)) return 'no';
    if (this.onTrail() >= TRAIL_MAX) return 'full';
    const from = ant.state === 'queue' ? this.queuePos(ant.tunnel, 0) : this.lay.slots[ant.slot];
    if (ant.state === 'queue') this.tunnels[ant.tunnel].shift();
    else this.slots[ant.slot] = null;
    ant.slot = -1;
    const { junction: J, walkZ, entry } = this.lay;
    const path =
      ant.state === 'queue'
        ? [{ x: from.x, z: from.z }, { x: J.x, z: J.z }, entry]
        : [{ x: from.x, z: from.z }, { x: from.x, z: walkZ }, { x: 0, z: walkZ }, entry];
    this.walk(ant, path, 'enter');
    this.events.push({ type: 'launch', ant });
    return 'ok';
  }

  queuePos(tunnel, k) {
    const t = this.lay.tunnels[tunnel];
    return { x: t.x, z: t.z + k * this.lay.queueStep };
  }

  // Крайний кубик ряда со стороны тропы; с магнитом - крайний кубик нужного цвета, сквозь чужие.
  firstCube(side, i, color = null) {
    const { W, H } = this;
    const n = side === 0 || side === 2 ? H : W;
    for (let k = 0; k < n; k++) {
      let idx;
      if (side === 0) idx = (H - 1 - k) * W + i;
      else if (side === 2) idx = k * W + i;
      else if (side === 1) idx = i * W + (W - 1 - k);
      else idx = i * W + k;
      const id = this.cell[idx];
      if (id < 0) continue;
      if (color === null || this.cubes[id].color === color) return id;
    }
    return -1;
  }

  // Кубики, которые муравьи этих цветов могут забрать прямо сейчас (для подсветки).
  targets(colors) {
    const out = new Set();
    if (!colors.size) return out;
    const magnet = this.boosts.magnet > 0;
    for (const ln of this.lay.lanes) {
      if (magnet) {
        for (const k of colors) {
          const id = this.firstCube(ln.side, ln.i, k);
          if (id >= 0) out.add(id);
        }
      } else {
        const id = this.firstCube(ln.side, ln.i);
        if (id >= 0 && colors.has(this.cubes[id].color)) out.add(id);
      }
    }
    return out;
  }

  // Осыпание: сахар над выбитым кубиком съезжает вниз, пустые клетки рисунка его держат.
  settle(c) {
    const { W, H } = this;
    const moves = [];
    for (let r = H - 1; r >= 0; r--) {
      const idx = r * W + c;
      if (this.isVoid[idx] || this.cell[idx] >= 0) continue;
      for (let r2 = r - 1; r2 >= 0; r2--) {
        const j = r2 * W + c;
        if (this.isVoid[j]) break;
        const id = this.cell[j];
        if (id >= 0) {
          this.cell[j] = -1;
          this.cell[idx] = id;
          this.cubes[id].r = r;
          moves.push({ id, from: r2, to: r });
          break;
        }
      }
    }
    if (moves.length) this.events.push({ type: 'slide', moves });
  }

  grab(ant, id) {
    const cube = this.cubes[id];
    const idx = cube.r * this.W + cube.c;
    this.cell[idx] = -1;
    cube.alive = false;
    this.left--;
    ant.cap--;
    ant.grabs++;
    this.events.push({ type: 'grab', ant, cube, r: cube.r, c: cube.c, lane: ant.lastLane });
    this.settle(cube.c);
  }

  exposure() {
    const out = {};
    for (const ln of this.lay.lanes) {
      const id = this.firstCube(ln.side, ln.i);
      if (id >= 0) {
        const k = this.cubes[id].color;
        out[k] = (out[k] || 0) + 1;
      }
    }
    return out;
  }

  step(dt) {
    if (this.over) return;
    this.time += dt;
    const lay = this.lay;
    const onTrail = this.ants.filter((a) => a.state === 'trail');
    for (const k in this.boosts) this.boosts[k] = Math.max(0, this.boosts[k] - dt);
    this.checkFinale(dt);
    const turbo = (this.boosts.turbo > 0 ? 1.8 : 1) * (this.finale ? 2 : 1);
    const magnet = this.boosts.magnet > 0;
    for (const ant of this.ants) {
      if (ant.state === 'enter') {
        ant.t = Math.min(ant.t + dt * turbo, ant.dur);
        if (ant.t >= ant.dur) {
          // ждать, пока у входа на тропу не освободится место
          const busy = onTrail.some((o) => o.s < GAP || o.s > lay.L - GAP);
          if (!busy) {
            ant.state = 'trail';
            ant.s = 0;
            ant.lane = 0;
            onTrail.push(ant);
          }
        }
      } else if (ant.state === 'trail') {
        ant.s += this.speed * turbo * dt;
        while (ant.lane < lay.lanes.length && lay.lanes[ant.lane].s <= ant.s && ant.cap > 0) {
          const ln = lay.lanes[ant.lane++];
          ant.lastLane = ln;
          const id = this.firstCube(ln.side, ln.i, magnet ? ant.color : null);
          if (id >= 0 && this.cubes[id].color === ant.color) this.grab(ant, id);
        }
        if (ant.cap === 0) {
          ant.state = 'home';
          ant.t = 0;
          this.events.push({ type: 'home', ant });
        } else if (ant.s >= lay.L && this.finale) {
          ant.s -= lay.L; // в финале не уходит в лунку, а бежит ещё круг
          ant.lane = 0;
        } else if (ant.s >= lay.L) {
          const free = this.slots.indexOf(null);
          if (free < 0) {
            ant.state = 'stuck';
            this.over = 'lose';
            this.events.push({ type: 'lose', ant });
            return;
          }
          this.slots[free] = ant;
          this.maxSlots = Math.max(this.maxSlots, this.slots.filter(Boolean).length);
          ant.slot = free;
          const S = lay.slots[free];
          this.walk(ant, [lay.entry, { x: 0, z: lay.walkZ }, { x: S.x, z: lay.walkZ }, { x: S.x, z: S.z }], 'toSlot');
          this.events.push({ type: 'lap', ant });
        }
      } else if (ant.state === 'toSlot') {
        ant.t = Math.min(ant.t + dt * turbo, ant.dur);
        if (ant.t >= ant.dur) ant.state = 'slot';
      } else if (ant.state === 'home') {
        ant.t += dt;
      }
    }
    if (this.left === 0) {
      this.over = 'win';
      this.events.push({ type: 'win' });
      return;
    }
    // все муравьи ушли, а сахар остался - тупик
    const active = this.ants.some((a) => ['queue', 'enter', 'trail', 'toSlot', 'slot'].includes(a.state));
    if (!active) {
      this.over = 'lose';
      this.events.push({ type: 'lose', ant: null });
    }
  }
}

// Жадный бот: проверяет, что уровень проходится без бустеров.
export function autoplay(level, tunnelsDef, maxTime = 900) {
  const sim = new Sim(level, tunnelsDef);
  const dt = 1 / 20;
  let cooldown = 0;
  while (!sim.over && sim.time < maxTime) {
    cooldown -= dt;
    if (cooldown <= 0 && sim.onTrail() < TRAIL_MAX) {
      const exp = sim.exposure();
      const cands = [];
      sim.slots.forEach((a) => a && cands.push({ a, score: (exp[a.color] || 0) + 0.5 }));
      sim.tunnels.forEach((t) => t[0] && cands.push({ a: t[0], score: exp[t[0].color] || 0 }));
      cands.sort((x, y) => y.score - x.score);
      const best = cands[0];
      const slotsUsed = sim.slots.filter(Boolean).length;
      if (best && (best.score >= 1 || sim.onTrail() === 0 || slotsUsed < 2)) {
        sim.tap(best.a);
        cooldown = 0.35;
      }
    }
    sim.events.length = 0;
    sim.step(dt);
  }
  return { win: sim.over === 'win', time: sim.time };
}

// Подобрать раскладку муравьёв, которую бот проходит.
export function makeSolvable(level, baseSeed) {
  for (let i = 0; i < 60; i++) {
    const seed = baseSeed + i * 7919;
    const tunnels = buildAnts(level, seed);
    const res = autoplay(level, tunnels);
    if (res.win) return { tunnels, seed, tries: i + 1, botTime: res.time };
  }
  return { tunnels: buildAnts(level, baseSeed), seed: baseSeed, tries: -1 };
}
