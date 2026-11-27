import * as THREE from 'three';

function canvas(size, draw) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  draw(g, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

// Детерминированный шум, чтобы картинка не менялась при перезагрузке.
function rng(seed) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

function blot(g, x, y, rx, ry, color, size) {
  // рисуем с переносом по краям, чтобы текстура тайлилась без швов
  for (const dx of [-size, 0, size])
    for (const dy of [-size, 0, size]) {
      g.fillStyle = color;
      g.beginPath();
      g.ellipse(x + dx, y + dy, rx, ry, 0, 0, Math.PI * 2);
      g.fill();
    }
}

export function grassTexture() {
  return canvas(512, (g, n) => {
    const r = rng(7);
    g.fillStyle = '#6cc63f';
    g.fillRect(0, 0, n, n);
    for (let i = 0; i < 70; i++) blot(g, r() * n, r() * n, 20 + r() * 50, 14 + r() * 36, r() < 0.5 ? 'rgba(126,206,70,0.45)' : 'rgba(76,150,44,0.4)', n);
    g.lineCap = 'round';
    for (let i = 0; i < 2600; i++) {
      const x = r() * n;
      const y = r() * n;
      const h = 5 + r() * 9;
      g.strokeStyle = r() < 0.55 ? 'rgba(150,222,90,0.55)' : 'rgba(58,124,36,0.5)';
      g.lineWidth = 1.6 + r() * 1.4;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + (r() - 0.5) * 4, y - h);
      g.stroke();
    }
  });
}

export function dirtTexture() {
  return canvas(512, (g, n) => {
    const r = rng(11);
    g.fillStyle = '#b07a45';
    g.fillRect(0, 0, n, n);
    for (let i = 0; i < 90; i++) blot(g, r() * n, r() * n, 14 + r() * 40, 10 + r() * 30, r() < 0.5 ? 'rgba(196,142,86,0.45)' : 'rgba(140,92,50,0.35)', n);
    for (let i = 0; i < 260; i++) {
      const x = r() * n;
      const y = r() * n;
      const s = 2 + r() * 5;
      blot(g, x + 1.5, y + 2, s, s * 0.8, 'rgba(90,56,30,0.45)', n);
      blot(g, x, y, s, s * 0.8, r() < 0.5 ? '#d4a06a' : '#c18d58', n);
    }
    for (let i = 0; i < 3000; i++) {
      g.fillStyle = r() < 0.5 ? 'rgba(80,50,26,0.35)' : 'rgba(230,190,140,0.3)';
      g.fillRect(r() * n, r() * n, 2, 2);
    }
  });
}

export function woodTexture() {
  return canvas(512, (g, n) => {
    const r = rng(23);
    const planks = 6;
    const ph = n / planks;
    for (let p = 0; p < planks; p++) {
      const base = [196, 128, 70].map((v) => v + (r() - 0.5) * 26);
      g.fillStyle = `rgb(${base.join(',')})`;
      g.fillRect(0, p * ph, n, ph);
      for (let i = 0; i < 18; i++) {
        g.strokeStyle = `rgba(120,70,34,${0.12 + r() * 0.2})`;
        g.lineWidth = 1 + r() * 2;
        g.beginPath();
        const y = p * ph + r() * ph;
        g.moveTo(0, y);
        for (let x = 0; x <= n; x += 32) g.lineTo(x, y + Math.sin(x * 0.02 + i) * 3);
        g.stroke();
      }
      g.fillStyle = 'rgba(92,52,24,0.75)';
      g.fillRect(0, p * ph, n, 4);
      g.fillStyle = 'rgba(240,190,130,0.35)';
      g.fillRect(0, p * ph + 4, n, 2);
      if (r() < 0.6) {
        const kx = r() * n;
        const ky = p * ph + ph * (0.3 + r() * 0.4);
        g.fillStyle = 'rgba(110,62,30,0.6)';
        g.beginPath();
        g.ellipse(kx, ky, 9, 5, 0, 0, Math.PI * 2);
        g.fill();
      }
    }
  });
}

export function clothTexture() {
  // клетчатая скатерть: одна клетка текстуры = 2x2 кубика
  return canvas(256, (g, n) => {
    const h = n / 2;
    g.fillStyle = '#f7fbff';
    g.fillRect(0, 0, n, n);
    g.fillStyle = 'rgba(96,170,240,0.45)';
    g.fillRect(0, 0, h, n);
    g.fillRect(0, 0, n, h);
    g.fillStyle = 'rgba(70,140,220,0.35)';
    g.fillRect(0, 0, h, h);
    const r = rng(3);
    for (let i = 0; i < 1400; i++) {
      g.fillStyle = r() < 0.5 ? 'rgba(255,255,255,0.35)' : 'rgba(60,110,170,0.08)';
      g.fillRect(r() * n, r() * n, 2, 1);
    }
  });
}

export function sugarTexture() {
  // мармелад в сахарной обсыпке: светлая середина, мягко темнеющий край, крупные искры кристаллов
  const t = canvas(256, (g, n) => {
    const r = rng(5);
    const rg = g.createRadialGradient(n * 0.42, n * 0.4, n * 0.05, n * 0.5, n * 0.5, n * 0.72);
    rg.addColorStop(0, '#ffffff');
    rg.addColorStop(0.55, '#f3f3f3');
    rg.addColorStop(1, '#b8b8b8');
    g.fillStyle = rg;
    g.fillRect(0, 0, n, n);
    for (let i = 0; i < 1100; i++) {
      const x = r() * n;
      const y = r() * n;
      const sz = 1.5 + r() * 3.5;
      g.fillStyle = r() < 0.7 ? `rgba(255,255,255,${0.55 + r() * 0.45})` : 'rgba(150,150,150,0.35)';
      g.save();
      g.translate(x, y);
      g.rotate(r() * Math.PI);
      g.fillRect(-sz / 2, -sz / 2, sz, sz);
      g.restore();
    }
    g.fillStyle = 'rgba(255,255,255,0.85)';
    g.beginPath();
    g.ellipse(n * 0.28, n * 0.24, n * 0.14, n * 0.06, -0.6, 0, Math.PI * 2);
    g.fill();
  });
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}
