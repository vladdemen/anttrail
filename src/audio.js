// Все звуки синтезируются на лету, файлов нет.
let ctx = null;
let master = null;
let muted = false;

export function unlockAudio() {
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume();
}

export function setMuted(v) {
  muted = v;
  if (master) master.gain.value = v ? 0 : 0.5;
}
export const isMuted = () => muted;

function tone({ f, f2 = f, dur = 0.12, type = 'sine', vol = 0.3, delay = 0, attack = 0.005 }) {
  if (!ctx || muted) return;
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(master);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function noise({ dur = 0.15, vol = 0.2, freq = 800, delay = 0 }) {
  if (!ctx || muted) return;
  const t = ctx.currentTime + delay;
  const len = Math.floor(ctx.sampleRate * dur);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const f = ctx.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = freq;
  const g = ctx.createGain();
  g.gain.value = vol;
  src.connect(f).connect(g).connect(master);
  src.start(t);
}

const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
let lastPick = 0;
export const sfx = {
  pick(combo) {
    const now = performance.now();
    if (now - lastPick < 28) return; // не захлёбываться на быстрых сериях
    lastPick = now;
    const semi = SCALE[Math.min(combo, SCALE.length - 1)];
    const f = 620 * Math.pow(2, semi / 12);
    tone({ f, f2: f * 1.5, dur: 0.09, type: 'triangle', vol: 0.22 });
    tone({ f: f * 2, dur: 0.05, type: 'sine', vol: 0.08 });
  },
  land() {
    tone({ f: 180, f2: 90, dur: 0.08, type: 'sine', vol: 0.12 });
  },
  launch() {
    tone({ f: 260, f2: 620, dur: 0.16, type: 'square', vol: 0.07 });
    tone({ f: 520, f2: 900, dur: 0.12, type: 'sine', vol: 0.12 });
  },
  deny() {
    tone({ f: 150, f2: 110, dur: 0.18, type: 'sawtooth', vol: 0.08 });
  },
  home() {
    tone({ f: 700, f2: 1100, dur: 0.1, type: 'sine', vol: 0.15 });
    tone({ f: 1050, f2: 1500, dur: 0.12, type: 'sine', vol: 0.12, delay: 0.07 });
    noise({ dur: 0.18, vol: 0.12, freq: 600 });
  },
  slot() {
    tone({ f: 330, f2: 260, dur: 0.12, type: 'triangle', vol: 0.12 });
  },
  win() {
    [0, 4, 7, 12, 16].forEach((s, i) => tone({ f: 523 * Math.pow(2, s / 12), dur: 0.25, type: 'triangle', vol: 0.18, delay: i * 0.09 }));
    noise({ dur: 0.5, vol: 0.08, freq: 4000, delay: 0.1 });
  },
  lose() {
    [7, 4, 0, -5].forEach((s, i) => tone({ f: 392 * Math.pow(2, s / 12), f2: 380 * Math.pow(2, s / 12), dur: 0.28, type: 'triangle', vol: 0.15, delay: i * 0.16 }));
  },
  deliver() {
    tone({ f: 880, f2: 1320, dur: 0.08, type: 'triangle', vol: 0.14 });
    tone({ f: 1320, f2: 1760, dur: 0.1, type: 'sine', vol: 0.1, delay: 0.06 });
    tone({ f: 140, f2: 80, dur: 0.12, type: 'sine', vol: 0.14 });
  },
  tier(n) {
    // восходящий аккорд, выше с каждым уровнем комбо
    const base = 523 * Math.pow(2, (n * 2) / 12);
    [0, 4, 7, 12].forEach((s, i) => tone({ f: base * Math.pow(2, s / 12), dur: 0.18, type: 'triangle', vol: 0.16, delay: i * 0.05 }));
    tone({ f: base * 2, f2: base * 3, dur: 0.3, type: 'sine', vol: 0.1, delay: 0.2 });
    noise({ dur: 0.25, vol: 0.06, freq: 5000, delay: 0.05 });
  },
  tap() {
    tone({ f: 900, f2: 700, dur: 0.05, type: 'sine', vol: 0.1 });
  },
};

export function buzz(ms) {
  try {
    if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(ms);
  } catch {
    /* вибрации нет */
  }
}
