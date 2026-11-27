// Концепт v2: игра нарисована поверх готового фона (тропа, тарелка, норки, муравейник уже на картинке).
// Всё в 2D на холсте, координаты - пиксели картинки фона 1024x1535. Логика - та же Sim.
import '@fontsource/nunito/cyrillic-800.css';
import '@fontsource/nunito/cyrillic-900.css';
import '@fontsource/nunito/latin-900.css';
import './style.css';
import { getSmallLevel, PALETTE } from './levels.js';
import { Sim, makeSolvable, walkPoint, TRAIL_MAX } from './sim.js';
import { progress, save, firstTime } from './progress.js';
import { popup, coach, hideCoach, updateCoach, setCoachFace, hand, ICONS } from './screens.js';
import { sfx, unlockAudio, buzz, setMuted, isMuted } from './audio.js';

const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const BG = { w: 1024, h: 1535 };
const SRC = './sprites/c2/';

// ---------- разметка фона ----------
const T = { x0: 105, x1: 937, y0: 232, y1: 850, R: 125 };
const ENTRY = { x: 521, y: T.y1 };
const PLATE = { x: 525, y: 540 };
const SLOT_PX = [
  { x: 125, y: 925 },
  { x: 278, y: 962 },
  { x: 752, y: 962 },
  { x: 905, y: 922 },
];
const ARCH = [
  { x: 343, y: 1352 },
  { x: 515, y: 1265 },
  { x: 680, y: 1348 },
];
const FORK = { x: 515, y: 1090 };
const WALK_Y = 888;

// Тропа на картинке из тех же 9 кусков, что и в логике: точка куска k на доле t.
function trailSeg(k, t) {
  const { x0, x1, y0, y1, R } = T;
  const L = (ax, ay, bx, by) => ({ x: ax + (bx - ax) * t, y: ay + (by - ay) * t, dx: Math.sign(bx - ax) });
  const A = (cx, cy, a0, a1) => {
    const a = a0 + (a1 - a0) * t;
    return { x: cx + Math.cos(a) * R, y: cy + Math.sin(a) * R, dx: Math.sign(-Math.sin(a) * (a1 - a0)) };
  };
  switch (k) {
    case 0: return L(ENTRY.x, y1, x1 - R, y1);
    case 1: return A(x1 - R, y1 - R, Math.PI / 2, 0);
    case 2: return L(x1, y1 - R, x1, y0 + R);
    case 3: return A(x1 - R, y0 + R, 0, -Math.PI / 2);
    case 4: return L(x1 - R, y0, x0 + R, y0);
    case 5: return A(x0 + R, y0 + R, -Math.PI / 2, -Math.PI);
    case 6: return L(x0, y0 + R, x0, y1 - R);
    case 7: return A(x0 + R, y1 - R, -Math.PI, -1.5 * Math.PI);
    default: return L(x0 + R, y1, ENTRY.x, y1);
  }
}
function trailAt(s) {
  const L = lay.L;
  s = ((s % L) + L) % L;
  const segs = lay.segs;
  let k = segs.length - 1;
  for (let i = 0; i < segs.length; i++) if (s < segs[i].s0 + segs[i].len) { k = i; break; }
  return trailSeg(k, (s - segs[k].s0) / segs[k].len);
}

// ---------- картинки ----------
const IMG = {};
function load(name, file) {
  return new Promise((res) => {
    const im = new Image();
    const L = window.__loader;
    L?.add();
    im.onload = () => (L?.tick(), res((IMG[name] = im)));
    im.onerror = () => (L?.tick(), res(null));
    im.src = SRC + file.replace(/\.(png|jpg)$/, '.webp');
  });
}
const KEYS = Object.keys(PALETTE);
const ready = Promise.all([
  load('bg', 'bg.jpg'),
  load('fly', 'butterfly.png'),
  ...KEYS.flatMap((k) => [load('ant-' + k, `ant-${k}.png`), load('cube-' + k, `cube-${k}.png`)]),
]);

// ---------- холст и вид ----------
const cv = document.createElement('canvas');
document.getElementById('app').appendChild(cv);
const g = cv.getContext('2d');
let dpr = 1, k = 1, ox = 0, oy = 0, backdrop = null;
function resize() {
  dpr = Math.min(devicePixelRatio, 2);
  cv.width = innerWidth * dpr;
  cv.height = innerHeight * dpr;
  cv.style.width = innerWidth + 'px';
  cv.style.height = innerHeight + 'px';
  // вся сцена по ширине; сверху место под панель
  const top = innerWidth < 560 ? 128 : 80;
  // края картинки (трава) можно обрезать: важное лежит в x 40..1000, y 170..1480
  k = Math.min(innerWidth / 940, (innerHeight - top - 8) / 1310);
  ox = innerWidth / 2 - (BG.w / 2) * k;
  oy = top - 170 * k + Math.max(0, (innerHeight - top - 1310 * k) / 2);
  backdrop = null;
}
addEventListener('resize', resize);
resize();
const S = (x, y) => ({ x: ox + x * k, y: oy + y * k });

function drawBackdrop() {
  if (!IMG.bg) return;
  // скрытая вкладка или панель даёт окно нулевого размера: ждём, пока появится
  if (cv.width !== Math.floor(innerWidth * dpr) || cv.height !== Math.floor(innerHeight * dpr)) resize();
  if (!cv.width || !cv.height) return;
  if (!backdrop) {
    // за краями картинки: она же, крупно и размыто
    backdrop = document.createElement('canvas');
    backdrop.width = cv.width;
    backdrop.height = cv.height;
    const b = backdrop.getContext('2d');
    const sc = Math.max(cv.width / BG.w, cv.height / BG.h) * 1.1;
    b.filter = 'blur(18px) brightness(0.85)';
    b.drawImage(IMG.bg, (cv.width - BG.w * sc) / 2, (cv.height - BG.h * sc) / 2, BG.w * sc, BG.h * sc);
  }
  g.drawImage(backdrop, 0, 0);
  g.save();
  g.setTransform(dpr * k, 0, 0, dpr * k, dpr * ox, dpr * oy);
  g.drawImage(IMG.bg, 0, 0);
  g.restore();
}

// ---------- состояние ----------
let levelIdx = progress.level;
let sim = null, lay = null;
let cubes = [];
let ants = [];
let fx = [];
let beams = [];
let fly = null, flyTimer = 9;
let paused = false, overShown = false, overTimer = -1;
let tutorial = '', taps = 0;
let streak = 0, streakT = 0, tier = -1;
let introT = 0;
let CW = 56, CH = 46;

const ui = {
  level: document.getElementById('lvl'),
  barFill: document.getElementById('barFill'),
  barText: document.getElementById('barText'),
  labels: document.getElementById('labels'),
  restart: document.getElementById('restart'),
  sound: document.getElementById('sound'),
};
document.getElementById('home').style.display = 'none'; // карты города в концепте нет
document.getElementById('map').hidden = true;
document.getElementById('hint').hidden = true;
setCoachFace(SRC + 'mascot.webp');
const streakEl = document.createElement('div');
streakEl.className = 'streak';
streakEl.hidden = true;
streakEl.innerHTML = '<b></b><span>комбо</span>';
document.body.appendChild(streakEl);

const cellPx = (r, c) => ({ x: PLATE.x + (c - (sim.W - 1) / 2) * CW, y: PLATE.y + (r - (sim.H - 1) / 2) * CH });

function loadLevel(i) {
  levelIdx = i;
  const level = getSmallLevel(i);
  const plan = makeSolvable(level, 1000 + i * 77 + Math.floor(Math.random() * 1e5));
  sim = new Sim(level, plan.tunnels);
  lay = sim.lay;
  CW = Math.min(60, 500 / level.W);
  CH = CW * 0.8; // поле видно под углом: клетка ниже, чем шире
  cubes = sim.cubes.map((c) => {
    const p = cellPx(c.r, c.c);
    return { id: c.id, k: c.color, x: p.x, y: p.y, ty: p.y, mode: 'grid', drop: c.r * 0.04 + c.c * 0.015 + Math.random() * 0.05 };
  });
  ants = sim.ants.map((a) => ({ a, x: 0, y: 0, face: 1, sq: 0, hop: 0, phase: Math.random() * 6, stack: 0, home: null, gone: false, shake: 0 }));
  fx = [];
  beams = [];
  fly = null;
  flyTimer = 9;
  overShown = false;
  overTimer = -1;
  paused = false;
  taps = 0;
  streak = 0;
  streakT = 0;
  tier = -1;
  streakEl.hidden = true;
  introT = 0;
  ui.level.textContent = `Уровень ${i + 1} · ${level.title}`;
  hideCoach();
  hand(null);
  tutorial = i === 0 && !progress.seen.c2tap ? 'tap' : '';
  updateBar();
}

function updateBar() {
  const total = sim.cubes.length;
  ui.barFill.style.transform = `scaleX(${(total - sim.left) / total})`;
  ui.barText.textContent = sim.left;
}

// ---------- где стоит муравей ----------
function antTarget(v, dt) {
  const a = v.a;
  if (a.state === 'queue') {
    const q = sim.tunnels[a.tunnel].indexOf(a);
    const p = ARCH[a.tunnel];
    return { x: p.x, y: p.y - q * 42, sc: q === 0 ? 1 : 0.8, dark: q > 0, hidden: q > 1, face: 1, moving: false, q };
  }
  if (a.state === 'enter' || a.state === 'toSlot') {
    const u = Math.min(1, a.t / a.dur);
    let path;
    if (a.state === 'enter') {
      path = a.path[0].z > lay.junction.z + 0.5
        ? [ARCH[a.tunnel], FORK, ENTRY]
        : (() => { const s = SLOT_PX[slotOf(a)] || SLOT_PX[0]; return [s, { x: s.x, y: WALK_Y }, { x: ENTRY.x, y: WALK_Y }, ENTRY]; })();
    } else {
      const s = SLOT_PX[a.slot];
      path = [ENTRY, { x: ENTRY.x, y: WALK_Y }, { x: s.x, y: WALK_Y }, s];
    }
    const p = walkPoint(path.map((q) => ({ x: q.x, z: q.y })), u);
    return { x: p.x, y: p.z, sc: 1, face: p.dx > 0.1 ? -1 : p.dx < -0.1 ? 1 : v.face, moving: u < 1 };
  }
  if (a.state === 'trail') {
    const p = trailAt(a.s);
    return { x: p.x, y: p.y, sc: 1, face: p.dx > 0 ? -1 : p.dx < 0 ? 1 : v.face, moving: true };
  }
  if (a.state === 'slot' || a.state === 'stuck') {
    const s = SLOT_PX[a.slot] || { x: v.x, y: v.y };
    return { x: s.x, y: s.y + 8, sc: 1, face: v.face, moving: false };
  }
  if (a.state === 'home') {
    // собрал всё: бегом до конца круга и в главную арку муравейника
    if (!v.home) v.home = { s: a.s, t: 0 };
    const h = v.home;
    h.t += dt;
    if (h.t < 0.3) return { x: v.x, y: v.y, sc: 1, face: v.face, moving: false, jump: Math.sin((h.t / 0.3) * Math.PI) };
    h.s += sim.speed * 2.6 * dt;
    if (h.s < lay.L) {
      const p = trailAt(h.s);
      return { x: p.x, y: p.y, sc: 1, face: p.dx > 0 ? -1 : p.dx < 0 ? 1 : v.face, moving: true };
    }
    h.u = Math.min(1, (h.u || 0) + dt * 1.6);
    const p = walkPoint([ENTRY, FORK, ARCH[1]].map((q) => ({ x: q.x, z: q.y })), h.u);
    if (h.u >= 1 && !v.gone) {
      v.gone = true;
      spark(p.x, p.z - 30, '#ffe066', 8);
      sfx.deliver();
    }
    return { x: p.x, y: p.z, sc: 1 - h.u * 0.3, face: v.face, moving: true };
  }
  return { x: v.x, y: v.y, sc: 1, face: v.face, moving: false };
}
const slotOf = (a) => Math.max(0, lay.slots.findIndex((q) => Math.abs(q.x - a.path[0].x) < 0.01));

// ---------- эффекты ----------
function crumbs(x, y, key, n) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * 6.28;
    const sp = 120 + Math.random() * 220;
    fx.push({ t: 'crumb', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 260, life: 0.6, max: 0.6, size: 10 + Math.random() * 8, rot: Math.random() * 6, key });
  }
}
function spark(x, y, color, n) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * 6.28;
    const sp = 80 + Math.random() * 260;
    fx.push({ t: 'star', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 120, life: 0.7, max: 0.7, size: 12 + Math.random() * 12, color });
  }
}
function glow(x, y, color, size, life = 0.35) {
  fx.push({ t: 'glow', x, y, vx: 0, vy: 0, life, max: life, size, color });
}
function floatText(x, y, text, kind) {
  const p = S(x, y);
  const el = document.createElement('div');
  el.className = `float ${kind}`;
  el.textContent = text;
  el.style.left = `${Math.min(innerWidth - 70, Math.max(70, p.x))}px`;
  el.style.top = `${p.y}px`;
  ui.labels.appendChild(el);
  el.addEventListener('animationend', () => el.remove());
  setTimeout(() => el.remove(), 1600);
}

const TIERS = [
  { n: 6, word: 'Отлично!', cls: 't1' },
  { n: 12, word: 'Супер!', cls: 't2' },
  { n: 20, word: 'Мега!', cls: 't3' },
  { n: 30, word: 'Невероятно!', cls: 't4' },
];
function addStreak(x, y) {
  streak++;
  streakT = 1;
  if (streak >= 3) {
    streakEl.hidden = false;
    streakEl.firstChild.textContent = `x${streak}`;
    streakEl.dataset.tier = tier >= 0 ? TIERS[tier].cls : '';
  }
  const next = TIERS.findLastIndex((t) => streak >= t.n);
  if (next > tier) {
    tier = next;
    document.querySelectorAll('.float.tier').forEach((e) => e.remove());
    floatText(PLATE.x, PLATE.y - 120, TIERS[next].word, `tier ${TIERS[next].cls}`);
    sfx.tier(next);
    buzz([10, 30, 10, 30, 20]);
    spark(x, y, '#ffe066', 12 + next * 6);
  }
}

// ---------- события логики ----------
function handleEvents() {
  for (const ev of sim.events) {
    if (ev.type === 'grab') {
      const c = cubes[ev.cube.id];
      const v = ants[ev.ant.id];
      c.mode = 'fly';
      c.t = 0;
      c.sx = c.x;
      c.sy = c.y;
      c.ant = v;
      c.dur = 0.22 + Math.hypot(c.x - v.x, c.y - v.y) / 2600;
      beams.push({ ax: v.x, ay: v.y - 40, bx: c.x, by: c.y, life: 0.3, max: 0.3, color: '#' + PALETTE[c.k].hex.toString(16).padStart(6, '0') });
      glow(c.x, c.y, 'rgba(255,255,255,0.9)', 70, 0.25);
      crumbs(c.x, c.y, c.k, 3);
    } else if (ev.type === 'slide') {
      for (const m of ev.moves) cubes[m.id].ty = cellPx(m.to, sim.cubes[m.id].c).y;
    } else if (ev.type === 'lap') {
      ev.ant.prevSlot = ev.ant.slot;
      sfx.slot();
      if (levelIdx === 0 && firstTime('c2slot')) coach('Не всё собрал? Муравей ждёт у норки. <b>Нажми на него</b>, и он пойдёт ещё круг', 5);
    } else if (ev.type === 'launch') {
      if (ev.ant.slot >= 0) ev.ant.prevSlot = ev.ant.slot;
    } else if (ev.type === 'home') {
      const v = ants[ev.ant.id];
      floatText(v.x, v.y - 90, 'Готово!', 'done');
      glow(v.x, v.y - 40, 'rgba(255,215,90,0.9)', 160, 0.45);
      spark(v.x, v.y - 40, '#ffd23f', 12);
      sfx.home();
    } else if (ev.type === 'finale') {
      floatText(PLATE.x, PLATE.y - 60, 'Финишный рывок!', 'boost');
      sfx.tier(1);
      buzz([20, 40, 20]);
    } else if (ev.type === 'boost') {
      floatText(PLATE.x, PLATE.y - 60, ev.kind === 'magnet' ? 'Магнит!' : 'Турбо!', 'boost');
      sfx.home();
    } else if (ev.type === 'win') {
      overTimer = 1.6;
      floatText(PLATE.x, PLATE.y, 'Ура!', 'win');
      sfx.win();
      buzz([30, 60, 30, 60, 60]);
      for (let i = 0; i < 5; i++) setTimeout(() => spark(200 + Math.random() * 620, 300 + Math.random() * 450, ['#ffd23f', '#ff6b6b', '#7be05a', '#6bb8ff'][i % 4], 14), i * 180);
    } else if (ev.type === 'lose') {
      overTimer = 1.1;
      sfx.lose();
      buzz([80, 60, 80]);
      if (ev.ant) ants[ev.ant.id].shake = 1;
    }
  }
  sim.events.length = 0;
}

// ---------- кадр ----------
function update(dt) {
  introT += dt;
  if (!paused) {
    let n = 0;
    acc += dt;
    while (acc >= 1 / 60 && n < 8) {
      sim.step(1 / 60);
      acc -= 1 / 60;
      n++;
    }
    handleEvents();
  }
  for (const c of cubes) {
    if (c.mode === 'grid') c.y += (c.ty - c.y) * Math.min(1, dt * 14);
    else if (c.mode === 'fly') {
      c.t += dt;
      const u = Math.min(1, c.t / c.dur);
      const e = 1 - Math.pow(1 - u, 3);
      const tx = c.ant.x;
      const ty = c.ant.y - 55;
      c.x = c.sx + (tx - c.sx) * e;
      c.y = c.sy + (ty - c.sy) * e - Math.sin(u * Math.PI) * 50;
      if (u >= 1) {
        c.mode = 'gone';
        c.ant.sq = 1;
        c.ant.stack++;
        sfx.pick(streak);
        buzz(streak >= 12 ? 12 : streak >= 6 ? 9 : 6);
        crumbs(tx, ty, c.k, 3);
        addStreak(tx, ty);
        updateBar();
      }
    }
  }
  for (const v of ants) {
    const t = antTarget(v, dt);
    v.t = t;
    const follow = v.a.state === 'queue' ? Math.min(1, dt * 10) : 1;
    v.x += (t.x - v.x) * follow;
    v.y += (t.y - v.y) * follow;
    if (t.face) v.face = t.face;
    if (t.moving) v.phase += dt * 22;
    v.sq = Math.max(0, v.sq - dt * 6);
    v.shake = Math.max(0, v.shake - dt);
  }
  streakT -= dt;
  if (streakT <= 0 && streak) {
    streak = 0;
    tier = -1;
    streakEl.hidden = true;
  }
  fx = fx.filter((p) => (p.life -= dt) > 0);
  for (const p of fx) {
    p.vy += (p.t === 'crumb' ? 900 : 300) * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.rot = (p.rot || 0) + dt * 6;
  }
  beams = beams.filter((b) => (b.life -= dt) > 0);
  updateFly(dt);
  updateTutorial();
  updateCoach(dt);
  if (overTimer > 0 && (overTimer -= dt) <= 0) showResult();
}

function drawAnt(v) {
  const t = v.t;
  if (!t || t.hidden || v.gone) return;
  const im = IMG['ant-' + v.a.color];
  if (!im) return;
  const H = 108 * t.sc;
  const W = (H * im.width) / im.height;
  const bob = t.moving ? Math.abs(Math.sin(v.phase)) * 4 : 0;
  const jump = (t.jump || 0) * 40;
  const p = S(v.x + (v.shake ? Math.sin(v.shake * 60) * 6 : 0), v.y - bob - jump);
  g.save();
  g.translate(p.x * dpr, p.y * dpr);
  g.scale(dpr * k, dpr * k);
  // тень
  g.fillStyle = 'rgba(60,30,10,0.28)';
  g.beginPath();
  g.ellipse(0, 4 + bob + jump, W * 0.42, H * 0.1, 0, 0, Math.PI * 2);
  g.fill();
  const sx = (1 + v.sq * 0.15) * v.face;
  const sy = 1 - v.sq * 0.15;
  g.scale(sx, sy);
  if (t.dark) g.filter = 'brightness(0.55)';
  g.rotate(t.moving ? Math.sin(v.phase) * 0.04 : 0);
  g.drawImage(im, -W / 2, -H, W, H);
  g.filter = 'none';
  // стопка сахара на брюшке
  const cube = IMG['cube-' + v.a.color];
  const n = Math.min(3, v.stack ? Math.ceil((v.stack / v.a.cap0) * 3) : 0);
  for (let i = 0; i < n; i++) g.drawImage(cube, W * 0.04 + (i % 2) * 6, -H * 0.82 - i * 20, 34, 33);
  g.restore();
}

function draw() {
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, cv.width, cv.height);
  drawBackdrop();
  g.save();
  g.setTransform(dpr * k, 0, 0, dpr * k, dpr * ox, dpr * oy);
  // кубики на тарелке: дальние раньше; падают волной на старте
  const cw = CW * 1.06;
  const ch = cw * (170 / 174);
  const order = cubes.filter((c) => c.mode === 'grid').sort((a, b) => a.y - b.y);
  for (const c of order) {
    const u = Math.min(1, Math.max(0, (introT - c.drop) / 0.35));
    if (u <= 0) continue;
    const lift = (1 - u) * (1 - u) * 160;
    g.globalAlpha = Math.min(1, u * 3);
    g.drawImage(IMG['cube-' + c.k], c.x - cw / 2, c.y - ch / 2 - CH * 0.12 - lift, cw, ch);
  }
  g.globalAlpha = 1;
  // подсветка: крайние кубики цветов, которые сейчас на тропе
  const colors = new Set(sim.ants.filter((a) => a.state === 'trail' || a.state === 'enter').map((a) => a.color));
  const lit = sim.over ? new Set() : sim.targets(colors);
  const pulse = 0.5 + 0.5 * Math.sin(performance.now() / 110);
  g.globalCompositeOperation = 'lighter';
  for (const id of lit) {
    const c = cubes[id];
    g.globalAlpha = 0.18 + pulse * 0.22;
    g.drawImage(IMG['cube-' + c.k], c.x - cw / 2, c.y - ch / 2 - CH * 0.12, cw, ch);
  }
  g.globalAlpha = 1;
  // лучи
  for (const b of beams) {
    const a = b.life / b.max;
    g.strokeStyle = b.color;
    g.globalAlpha = a;
    g.lineCap = 'round';
    g.lineWidth = 14 * a + 4;
    g.beginPath();
    g.moveTo(b.ax, b.ay);
    g.lineTo(b.bx, b.by);
    g.stroke();
    g.strokeStyle = '#fff';
    g.lineWidth = 4 * a + 1;
    g.stroke();
  }
  g.globalAlpha = 1;
  g.globalCompositeOperation = 'source-over';
  g.restore();
  // муравьи по глубине
  const list = ants.filter((v) => v.t).sort((a, b) => a.y - b.y);
  list.forEach(drawAnt);
  g.save();
  g.setTransform(dpr * k, 0, 0, dpr * k, dpr * ox, dpr * oy);
  // летящие кубики поверх муравьёв
  for (const c of cubes) if (c.mode === 'fly') g.drawImage(IMG['cube-' + c.k], c.x - cw / 2, c.y - ch / 2, cw, ch);
  // частицы
  for (const p of fx) {
    const a = p.life / p.max;
    g.globalAlpha = Math.min(1, a * 2);
    if (p.t === 'crumb') {
      g.save();
      g.translate(p.x, p.y);
      g.rotate(p.rot);
      g.drawImage(IMG['cube-' + p.key], -p.size / 2, -p.size / 2, p.size, p.size);
      g.restore();
    } else if (p.t === 'star') {
      g.globalCompositeOperation = 'lighter';
      star(p.x, p.y, p.size * (0.4 + a * 0.6), p.color);
      g.globalCompositeOperation = 'source-over';
    } else {
      g.globalCompositeOperation = 'lighter';
      const r = p.size * (1.2 - a * 0.5);
      const gr = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
      gr.addColorStop(0, p.color);
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr;
      g.fillRect(p.x - r, p.y - r, r * 2, r * 2);
      g.globalCompositeOperation = 'source-over';
    }
  }
  g.globalAlpha = 1;
  // бабочка с бустом
  if (fly && IMG.fly) {
    const W = 150;
    const flap = 0.55 + 0.45 * Math.abs(Math.sin(fly.t * 12));
    g.save();
    g.translate(fly.x, fly.y);
    g.scale(flap, 1);
    if (fly.kind === 'turbo') g.filter = 'hue-rotate(150deg) saturate(1.3)';
    g.drawImage(IMG.fly, -W / 2, -W / 2, W, (W * IMG.fly.height) / IMG.fly.width);
    g.restore();
    if (fly.kind === 'turbo') {
      g.font = '900 44px Nunito';
      g.textAlign = 'center';
      g.fillText('⚡', fly.x, fly.y + 14);
    }
  }
  // числа над головами и «+N» под арками
  g.textAlign = 'center';
  g.lineJoin = 'round';
  for (const v of list) {
    const t = v.t;
    if (t.hidden || v.gone || v.a.cap <= 0 || t.dark) continue;
    label(v.x, v.y - 116 * t.sc, String(v.a.cap), sim.canTap(v.a) ? '#ffd23f' : '#fff8ea', 34);
  }
  sim.tunnels.forEach((q, i) => {
    if (q.length > 2) label(ARCH[i].x, ARCH[i].y + 60, `+${q.length - 2}`, '#fff8ea', 28);
  });
  label(905, 1015, `${sim.onTrail()}/${TRAIL_MAX}`, sim.onTrail() >= TRAIL_MAX ? '#ff8a7a' : '#fff8ea', 30);
  g.restore();
}
function label(x, y, text, fill, size) {
  g.font = `900 ${size}px Nunito, sans-serif`;
  g.lineWidth = size * 0.28;
  g.strokeStyle = '#3b2414';
  g.strokeText(text, x, y);
  g.fillStyle = fill;
  g.fillText(text, x, y);
}
function star(x, y, r, color) {
  g.fillStyle = color;
  g.beginPath();
  for (let i = 0; i < 8; i++) {
    const rr = i % 2 ? r * 0.28 : r;
    const a = (i / 8) * Math.PI * 2;
    g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  g.fill();
}

// ---------- бабочка-буст ----------
function updateFly(dt) {
  if (!fly) {
    if (taps > 0 && !sim.over && sim.left > 8 && (flyTimer -= dt) <= 0) {
      const dir = Math.random() < 0.5 ? 1 : -1;
      fly = { kind: Math.random() < 0.5 ? 'magnet' : 'turbo', t: 0, dir, y0: 380 + Math.random() * 300, x: -dir * 100 + (dir < 0 ? BG.w : 0), y: 0 };
      if (firstTime('c2fly')) coach('Лови бабочку: она даёт <b>буст</b>!', 4);
    }
    return;
  }
  fly.t += dt;
  const u = fly.t / 9;
  fly.x = fly.dir > 0 ? -100 + (BG.w + 200) * u : BG.w + 100 - (BG.w + 200) * u;
  fly.y = fly.y0 + Math.sin(fly.t * 1.4) * 90;
  if (Math.random() < dt * 12) fx.push({ t: 'star', x: fly.x, y: fly.y + 20, vx: 0, vy: 40, life: 0.5, max: 0.5, size: 10, color: '#fff1a0' });
  if (u >= 1 || sim.over) {
    fly = null;
    flyTimer = 16 + Math.random() * 8;
  }
}

// ---------- обучение ----------
function updateTutorial() {
  if (tutorial !== 'tap' || introT < 1.2 || sim.over) return hand(null);
  const exp = sim.exposure();
  let best = null;
  for (const q of sim.tunnels) if (q[0] && (!best || (exp[q[0].color] || 0) > (exp[best.color] || 0))) best = q[0];
  if (!best) return hand(null);
  const v = ants[best.id];
  const p = S(v.x, v.y - 40);
  hand(p.x, p.y);
  coach('Нажми на муравья: он побежит за сахаром <b>своего цвета</b>');
}

// ---------- ввод ----------
cv.addEventListener('pointerdown', (e) => {
  unlockAudio();
  if (!sim || sim.over || paused || introT < 1.2) return;
  const x = (e.clientX - ox) / k;
  const y = (e.clientY - oy) / k;
  if (fly && Math.hypot(fly.x - x, fly.y - y) < 110) {
    const kind = fly.kind;
    spark(fly.x, fly.y, '#ffe066', 18);
    glow(fly.x, fly.y, 'rgba(255,240,180,0.9)', 220, 0.4);
    fly = null;
    flyTimer = 18;
    if (firstTime('c2boost-' + kind)) {
      paused = true;
      popup({ icon: kind, ribbon: 'Новая фишка!', title: kind === 'magnet' ? 'Магнит' : 'Турбо', text: kind === 'magnet' ? 'Муравьи видят свой цвет сквозь чужие кубики' : 'Муравьи бегают почти вдвое быстрее', buttons: [{ label: 'Понятно!', value: 1 }] }).then(() => {
        paused = false;
        sim.boost(kind);
      });
    } else sim.boost(kind);
    return;
  }
  let best = null;
  let bd = 80;
  for (const v of ants) {
    if (!sim.canTap(v.a) || !v.t || v.t.hidden) continue;
    const d = Math.hypot(v.x - x, v.y - 45 - y);
    if (d < bd) {
      bd = d;
      best = v;
    }
  }
  if (!best) return;
  const res = sim.tap(best.a);
  best.sq = 1;
  if (res === 'ok') {
    taps++;
    sfx.launch();
    buzz(10);
    if (tutorial === 'tap') {
      tutorial = '';
      firstTime('c2tap');
      hand(null);
      coach('Он заберёт <b>крайние кубики своего цвета</b> в каждом ряду, мимо которого идёт', 5);
    }
  } else {
    best.shake = 0.35;
    sfx.deny();
    buzz([20, 40, 20]);
  }
});

ui.restart.addEventListener('click', () => {
  unlockAudio();
  sfx.tap();
  loadLevel(levelIdx);
});
ui.sound.addEventListener('click', () => {
  unlockAudio();
  setMuted(!isMuted());
  ui.sound.classList.toggle('off', isMuted());
});

async function showResult() {
  hideCoach();
  hand(null);
  if (sim.over === 'win') {
    const stars = sim.maxSlots <= 1 ? 3 : sim.maxSlots <= 3 ? 2 : 1;
    const reward = 30 + stars * 10;
    progress.level = Math.max(progress.level, levelIdx + 1);
    progress.sugar += reward;
    save();
    await popup({
      ribbon: `Уровень ${levelIdx + 1} пройден!`,
      html: `<div class="stars">${[0, 1, 2].map((i) => `<span class="${i < stars ? 'on' : ''}">★</span>`).join('')}</div><div class="pop-reward"><i class="pop-rays"></i>${ICONS.sugar}<b>+${reward}</b></div><p class="pop-note">сахаринок</p>`,
      buttons: [{ label: 'Дальше', value: 1 }],
      kind: 'win',
    });
    loadLevel(levelIdx + 1);
  } else {
    await popup({ icon: 'slots', title: 'Норки заняты', text: 'Муравью с сахаром некуда встать. Пускай на тропу тех, чей цвет сейчас открыт.', buttons: [{ label: 'Ещё раз', value: 1 }], kind: 'lose' });
    loadLevel(levelIdx);
  }
}

let acc = 0;
let last = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  update(dt);
  draw();
  requestAnimationFrame(loop);
}

ready.then(() => {
  window.__loader?.finish();
  loadLevel(progress.level);
  requestAnimationFrame(loop);
});

addEventListener('contextmenu', (e) => e.preventDefault());
window.__game = {
  get sim() {
    return sim;
  },
  run(sec, fps = 60) {
    for (let i = 0; i < sec * fps; i++) update(1 / fps);
    draw();
  },
  tapFront(t) {
    const a = sim.tunnels[t][0];
    if (!a) return 'none';
    const r = sim.tap(a);
    if (r === 'ok') taps++;
    return r;
  },
  tapSlot(i) {
    const a = sim.slots[i];
    return a ? sim.tap(a) : 'none';
  },
  load: loadLevel,
  spawnFly() {
    taps = 1;
    flyTimer = 0;
  },
};
