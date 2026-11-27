// Цвета сахара и муравьёв. Ключ - символ в карте уровня.
export const PALETTE = {
  R: { name: 'клубничный', hex: 0xf2343c },
  G: { name: 'мятный', hex: 0x62d43a },
  Y: { name: 'лимонный', hex: 0xffcf33 },
  W: { name: 'сливочный', hex: 0xf4e6c8 },
  B: { name: 'медовый', hex: 0xe0a35e },
  K: { name: 'шоколадный', hex: 0x6b4130 },
  P: { name: 'малиновый', hex: 0xff7eb8 },
  U: { name: 'черничный', hex: 0x4b9dff },
  O: { name: 'апельсиновый', hex: 0xff8f26 },
  V: { name: 'виноградный', hex: 0x9a5be0 },
};

// Карты рисуются строками: точка - пусто, буква - кубик сахара.
const RAW = [
  {
    title: 'Клубничка',
    caps: [8, 10, 12],
    map: [
      '......GG.G......',
      '....GGGGGGG.....',
      '...GGGGGGGGG....',
      '....RRRGRRR.....',
      '..RRRRRRRRRRR...',
      '.RRYRRRRRYRRRR..',
      '.RRRRRYRRRRRRR..',
      'RRRRRRRRRRRYRRR.',
      'RRYRRRRRRRRRRRR.',
      'RRRRRRRYRRRRRRR.',
      '.RRRRRRRRRRYRR..',
      '.RRYRRRRRRRRRR..',
      '..RRRRRYRRRRR...',
      '...RRRRRRRRR....',
      '....RRRRRRR.....',
      '......RRR.......',
    ],
  },
  {
    title: 'Мухомор',
    caps: [8, 10, 12, 15],
    map: [
      '.....RRRRRR.....',
      '...RRRRRRRRRR...',
      '..RRWWRRRRWWRR..',
      '.RRRWWRRRRWWRRR.',
      '.RRRRRRWWRRRRRR.',
      'RRWWRRRWWRRRWWRR',
      'RRWWRRRRRRRRWWRR',
      'RRRRRRRRRRRRRRRR',
      '.....BBBBBB.....',
      '.....BKBBKB.....',
      '.....BBBBBB.....',
      '.....BBPPBB.....',
      '....BBBBBBBB....',
      '...GGGGGGGGGG...',
      '..GGGGGGGGGGGG..',
      '.GGGGGGGGGGGGGG.',
    ],
  },
  {
    title: 'Кекс',
    caps: [10, 12, 15],
    map: [
      '.........RR.........',
      '........RRRR........',
      '........RRRR........',
      '......PPPKPPPP......',
      '....PPPPPPPPPPPP....',
      '...PPUPPPPYPPPUPP...',
      '..PPPPPPYPPPPPPPPP..',
      '..PPYPPPPPPUPPPYPP..',
      '.PPPPPPUPPPPPPPPPPP.',
      '.PPUPPPPPPPYPPPPUPP.',
      'PPPPPPPPPPPPPPPPPPPP',
      'WWWWWWWWWWWWWWWWWWWW',
      '.BBKBBKBBKBBKBBKBBK.',
      '.BBKBBKBBKBBKBBKBBK.',
      '..BKBBKBBKBBKBBKBB..',
      '..BKBBKBBKBBKBBKBB..',
      '...KBBKBBKBBKBBKB...',
      '...KBBKBBKBBKBBKB...',
      '....BBKBBKBBKBBK....',
      '....BBBBBBBBBBBB....',
    ],
  },
];

export const LEVELS = RAW.map((l) => {
  const W = Math.max(...l.map.map((s) => s.length));
  const H = l.map.length;
  const cells = [];
  for (let r = 0; r < H; r++) {
    const row = l.map[r].padEnd(W, '.');
    for (let c = 0; c < W; c++) cells.push(row[c] === '.' ? null : row[c]);
  }
  return { title: l.title, caps: l.caps, W, H, cells };
});

// Уровни после нарисованных: узоры из сахара, с каждым уровнем больше цветов и крупнее муравьи.
const SHAPES = {
  heart: (x, y) => {
    const X = x * 1.25;
    const Y = -y * 1.25 + 0.25;
    return (X * X + Y * Y - 1) ** 3 - X * X * Y * Y * Y <= 0;
  },
  circle: (x, y) => x * x + y * y <= 0.92,
  diamond: (x, y) => Math.abs(x) + Math.abs(y) <= 0.98,
  square: (x, y) => Math.abs(x) <= 0.86 && Math.abs(y) <= 0.86,
  drop: (x, y) => x * x + (y - 0.15) ** 2 <= 0.62 || (y < -0.1 && Math.abs(x) <= (y + 1) * 0.75),
};
const STYLES = {
  rings: (x, y, n) => Math.floor(Math.hypot(x, y) * n * 1.15) % n,
  halves: (x, y, n) => Math.min(n - 1, Math.floor(((Math.atan2(y, x) + Math.PI) / (2 * Math.PI)) * n)),
  stripes: (x, y, n) => Math.floor((y + 1) * 0.5 * n * 1.999) % n,
  diag: (x, y, n) => Math.floor((x + y + 2) * n * 0.6) % n,
  blocks: (x, y, n) => (Math.floor((x + 1) * 2.5) + Math.floor((y + 1) * 2.5)) % n,
};
const NAMES = {
  heart: 'Сердечко',
  circle: 'Леденец',
  diamond: 'Ромбик',
  square: 'Пирожное',
  drop: 'Капелька',
};
const KEYS = ['R', 'G', 'Y', 'U', 'P', 'O', 'V', 'B', 'W', 'K'];

function genLevel(i, small = false) {
  let s = (i + 1) * 2654435761;
  const rnd = () => ((s = Math.imul(s ^ (s >>> 15), 2246822519) >>> 0) % 10000) / 10000;
  const shapeKeys = Object.keys(SHAPES);
  const styleKeys = Object.keys(STYLES);
  const shape = shapeKeys[i % shapeKeys.length];
  const style = styleKeys[Math.floor(rnd() * styleKeys.length)];
  const n = Math.min(4, 2 + Math.floor(i / 4));
  const cols = [];
  while (cols.length < n) {
    const k = KEYS[Math.floor(rnd() * KEYS.length)];
    if (!cols.includes(k)) cols.push(k);
  }
  const size = small ? (i < 8 ? 9 : 10) : i < 8 ? 16 : 18;
  const map = [];
  for (let r = 0; r < size; r++) {
    let row = '';
    for (let c = 0; c < size; c++) {
      const x = ((c + 0.5) / size) * 2 - 1;
      const y = ((r + 0.5) / size) * 2 - 1;
      row += SHAPES[shape](x, y) ? cols[STYLES[style](x, y, n)] : '.';
    }
    map.push(row);
  }
  const big = small ? Math.min(9, 5 + Math.floor(i / 4)) : Math.min(20, 10 + Math.floor(i / 3) * 2);
  return { title: NAMES[shape], caps: [big - 4, big - 2, big], map };
}

function toLevel(l) {
  const W = Math.max(...l.map.map((s) => s.length));
  const H = l.map.length;
  const cells = [];
  for (let r = 0; r < H; r++) {
    const row = l.map[r].padEnd(W, '.');
    for (let c = 0; c < W; c++) cells.push(row[c] === '.' ? null : row[c]);
  }
  return { title: l.title, caps: l.caps, W, H, cells };
}

// Номер уровня (с нуля) → уровень. Нарисованные идут первыми, «Кекс» пятым, дальше узоры.
const cache = {};
export function getLevel(i) {
  if (i === 0) return LEVELS[0];
  if (i === 1) return LEVELS[1];
  if (i === 4) return LEVELS[2];
  return (cache[i] ||= toLevel(genLevel(i)));
}

// Маленькие поля для варианта «как на концепте»: клетки крупные, муравьи крупные.
const SMALL = [
  {
    title: 'Клубничка',
    caps: [4, 5, 6],
    map: ['....G....', '..GGGGG..', '.RRGGGRR.', 'RRRRRRRRR', 'RYRRYRRYR', '.RRYRRYR.', '.RYRRRYR.', '..RRYRR..', '...RRR...'],
  },
  {
    title: 'Мухомор',
    caps: [4, 5, 6],
    map: ['..RRRRR..', '.RWRRRWR.', 'RRRRWRRRR', 'RWRRRRRWR', 'RRRRRRRRR', '...WWW...', '...WWW...', '..WWWWW..'],
  },
  {
    title: 'Сердечко',
    caps: [4, 5, 6],
    map: ['.PP...PP.', 'PPPP.PPPP', 'PPWPPPPPP', 'PPPPPPPPP', '.PPPPPPP.', '..PPPPP..', '...PPP...', '....P....'],
  },
];
const smallCache = {};
// Сахар лежит на тарелке на скатерти, тропа обходит скатерть: отступ тропы от размера поля.
export const plateCloth = (W, H) => Math.max(W, H) * 1.62;
export function getSmallLevel(i) {
  if (!smallCache[i]) {
    const l = toLevel(i < SMALL.length ? SMALL[i] : genLevel(i, true));
    l.trailM = plateCloth(l.W, l.H) / 2 - Math.min(l.W, l.H) / 2 + 0.9;
    smallCache[i] = l;
  }
  return smallCache[i];
}
