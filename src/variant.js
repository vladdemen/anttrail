// Вариант «как на концепте»: открывается по адресу с ?concept.
// Коричневые муравьи со стопкой сахара на спине, квадратные мармеладные кубики, маленькие поля с крупными клетками.
export const CONCEPT = typeof location !== 'undefined' && new URLSearchParams(location.search).has('concept');
// во сколько раз крупнее муравьи, лунки, муравейник и расстояния между ними
export const SCALE = CONCEPT ? 1.5 : 1;
// наклон камеры: 0 - строго сверху; на концепте поле видно под углом, спрайты встают к камере
export const TILT = CONCEPT ? (30 * Math.PI) / 180 : 0;

export const ANT_BROWN = 0x9a4f26;

// Мармеладный кубик сверху: светлая верхняя грань, тёмная полоска нижней грани, сахарные крупинки.
// Рисуется серым, цвет даёт перекраска; чистый белый (крупинки, блик) остаётся белым.
export function gummyCanvas(size = 160) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const pad = size * 0.04;
  const w = size - pad * 2;
  const r = size * 0.13;
  // нижняя грань (видна полоской снизу)
  g.fillStyle = 'rgb(128,128,128)';
  g.beginPath();
  g.roundRect(pad, pad + w * 0.06, w, w * 0.94, r);
  g.fill();
  // верхняя грань
  const top = g.createLinearGradient(0, pad, 0, pad + w * 0.8);
  top.addColorStop(0, 'rgb(214,214,214)');
  top.addColorStop(1, 'rgb(186,186,186)');
  g.fillStyle = top;
  g.beginPath();
  g.roundRect(pad + w * 0.03, pad, w * 0.94, w * 0.8, r * 0.9);
  g.fill();
  // мягкий объём по краям верхней грани
  const edge = g.createRadialGradient(size * 0.45, size * 0.35, w * 0.15, size / 2, size * 0.42, w * 0.62);
  edge.addColorStop(0, 'rgba(255,255,255,0.0)');
  edge.addColorStop(1, 'rgba(70,70,70,0.25)');
  g.fillStyle = edge;
  g.beginPath();
  g.roundRect(pad + w * 0.03, pad, w * 0.94, w * 0.8, r * 0.9);
  g.fill();
  // блик в левом верхнем углу
  g.fillStyle = 'rgba(255,255,255,0.95)';
  g.beginPath();
  g.roundRect(pad + w * 0.12, pad + w * 0.08, w * 0.3, w * 0.07, w * 0.035);
  g.fill();
  g.beginPath();
  g.arc(pad + w * 0.5, pad + w * 0.115, w * 0.03, 0, Math.PI * 2);
  g.fill();
  // сахарные крупинки
  let s = 7;
  const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  for (let i = 0; i < 70; i++) {
    const x = pad + w * (0.08 + rnd() * 0.84);
    const y = pad + w * (0.06 + rnd() * 0.8);
    g.fillStyle = rnd() < 0.6 ? 'rgba(255,255,255,1)' : 'rgba(255,255,255,0.55)';
    g.fillRect(x, y, size * 0.012 + rnd() * size * 0.012, size * 0.012 + rnd() * size * 0.012);
  }
  return c;
}
