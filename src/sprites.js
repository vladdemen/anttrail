import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { CONCEPT } from './variant.js';

// Нарисованные спрайты: грузим заранее, перекрашиваем на холсте, кладём плоскостями на землю.
const NAMES = ['ant-side', 'ant-front', 'ant-back', 'anthill', 'cloth', 'hole', 'cube'];
export const IMG = {};

export function loadSprites() {
  return Promise.all(
    NAMES.map(
      (n) =>
        new Promise((res, rej) => {
          const im = new Image();
          const L = window.__loader;
          L?.add();
          im.onload = () => (L?.tick(), res((IMG[n] = im)));
          im.onerror = (e) => (L?.tick(), rej(e));
          im.src = CONCEPT ? `./sprites/concept/${n}.png` : `./sprites/${n}.webp`;
        }),
    ),
  );
}

function tex(canvasOrImg) {
  const t = new THREE.Texture(canvasOrImg);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

function toCanvas(img) {
  const c = document.createElement('canvas');
  c.width = img.width;
  c.height = img.height;
  c.getContext('2d').drawImage(img, 0, 0);
  return c;
}

// Бирюзовое брюшко перекрашивается в цвет сахара; тени и блики сохраняются.
const tinted = {};
export function antTexture(hex, view = 'ant-side') {
  const key = view + hex;
  if (tinted[key]) return tinted[key];
  const c = toCanvas(IMG[view]);
  const g = c.getContext('2d');
  const d = g.getImageData(0, 0, c.width, c.height);
  const p = d.data;
  const tr = (hex >> 16) & 255;
  const tg = (hex >> 8) & 255;
  const tb = hex & 255;
  for (let i = 0; i < p.length; i += 4) {
    const r = p[i];
    const gg = p[i + 1];
    const b = p[i + 2];
    const mask = Math.min(1, Math.max(0, (Math.min(gg, b) - r - 40) / 90));
    if (mask <= 0) {
      // на концепте муравей шоколадно-коричневый: красную голову и лапки уводим в коричневый
      if (false) {
        const k = Math.min(1, (r - gg - 30) / 60);
        p[i] = r + (r * 0.62 - r) * k;
        p[i + 1] = gg + (r * 0.36 + gg * 0.15 - gg) * k;
        p[i + 2] = b + (r * 0.2 - b) * k;
      }
      continue;
    }
    const lum = Math.max(gg, b) / 235; // тень брюшка темнее, середина около 1
    const white = Math.max(0, (r - 150) / 105); // блик: оставить светлым
    const nr = tr * lum + (255 - tr * lum) * white;
    const ng = tg * lum + (255 - tg * lum) * white;
    const nb = tb * lum + (255 - tb * lum) * white;
    p[i] = r + (nr - r) * mask;
    p[i + 1] = gg + (ng - gg) * mask;
    p[i + 2] = b + (nb - b) * mask;
  }
  g.putImageData(d, 0, 0);
  return (tinted[key] = tex(c));
}

// Мягкая тень по силуэту спрайта: тёмный размытый отпечаток.
export function shadowTexture(img, blur = 6, alpha = 0.5) {
  const pad = blur * 3;
  const c = document.createElement('canvas');
  c.width = img.width + pad * 2;
  c.height = img.height + pad * 2;
  const g = c.getContext('2d');
  g.filter = `blur(${blur}px)`;
  g.drawImage(img, pad, pad);
  g.filter = 'none';
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = `rgba(70,35,8,${alpha})`;
  g.fillRect(0, 0, c.width, c.height);
  const t = tex(c);
  t.userData = { pad };
  return t;
}

// Тень под скатертью: размытый прямоугольник со скруглением.
export function clothShadow(w, h) {
  const ppu = 24;
  const pad = 1.2;
  const c = document.createElement('canvas');
  c.width = Math.round((w + pad * 2) * ppu);
  c.height = Math.round((h + pad * 2) * ppu);
  const g = c.getContext('2d');
  g.filter = `blur(${ppu * 0.45}px)`;
  g.fillStyle = 'rgba(80,40,10,0.45)';
  g.beginPath();
  g.roundRect(pad * ppu, pad * ppu, w * ppu, h * ppu, ppu * 0.8);
  g.fill();
  return flatSprite(tex(c), w + pad * 2, (h + pad * 2) / (w + pad * 2));
}

// Искорка-звёздочка для сахара.
export const starTex = (() => {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 30);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.25, 'rgba(255,252,230,0.9)');
  gr.addColorStop(1, 'rgba(255,240,200,0)');
  g.fillStyle = gr;
  g.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const r = i % 2 ? 7 : 31;
    g.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r);
  }
  g.fill();
  return tex(c);
})();

let _cubeTex = null;
export const cubeTex = () => (_cubeTex ||= tex(IMG.cube));

// Кубик для груза на спине: перекрашиваем на холсте, белые блики не трогаем.
const cubeTinted = {};
export function cubeTexture(hex) {
  if (cubeTinted[hex]) return cubeTinted[hex];
  const c = toCanvas(IMG.cube);
  const g = c.getContext('2d');
  const d = g.getImageData(0, 0, c.width, c.height);
  const p = d.data;
  const t = [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
  for (let i = 0; i < p.length; i += 4) {
    if (CONCEPT) {
      // настоящий сахар почти белый: цвет по яркости, белыми остаются только самые яркие кристаллы
      const lum = (p[i] + p[i + 1] + p[i + 2]) / 765;
      const sh = Math.pow(lum, 1.7) * 1.2;
      const sp = Math.min(1, Math.max(0, (lum - 0.95) / 0.05)) * 0.55;
      for (let k = 0; k < 3; k++) p[i + k] = Math.min(255, t[k] * sh) * (1 - sp) + 255 * sp;
      continue;
    }
    const hl = Math.min(1, Math.max(0, (Math.min(p[i], p[i + 2]) / 255 - 0.86) / 0.12)) * 0.75;
    for (let k = 0; k < 3; k++) p[i + k] = Math.min(255, (p[i + k] * t[k] * 1.08) / 255) * (1 - hl) + p[i + k] * hl;
  }
  g.putImageData(d, 0, 0);
  return (cubeTinted[hex] = tex(c));
}

// Плоский спрайт на земле: камера смотрит сверху, поэтому плоскость лежит в XZ.
export function flatSprite(texture, width, aspect) {
  const geo = new THREE.PlaneGeometry(width, width * aspect);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, alphaTest: 0.02 });
  return new THREE.Mesh(geo, mat);
}

export function propSprite(name, width) {
  const im = IMG[name];
  return flatSprite(tex(im), width, im.height / im.width);
}

// Скатерть «девятью кусками»: углы и строчка по краю как на картинке, середина - квадратные клетки.
export function clothSprite(w, h) {
  const im = IMG.cloth;
  const ppu = 48; // пикселей на единицу поля
  const c = document.createElement('canvas');
  c.width = Math.round(w * ppu);
  c.height = Math.round(h * ppu);
  const g = c.getContext('2d');
  const bx = Math.round(im.width * 0.11);
  const by = Math.round(im.height * 0.15);
  const out = Math.round(ppu * 1.0);
  const iw = im.width - 2 * bx;
  const ih = im.height - 2 * by;
  const cw = c.width - 2 * out;
  const ch = c.height - 2 * out;
  // середина: квадратный кусок клеток, растянутый без искажения пропорций
  const side = Math.min(iw, ih);
  // клетка скатерти примерно в два кубика, как на концепте
  const tiles = Math.max(1, Math.round(w / 7));
  const tw = cw / tiles;
  const tilesY = Math.max(1, Math.round(ch / tw));
  const th = ch / tilesY;
  for (let ty = 0; ty < tilesY; ty++)
    for (let tx = 0; tx < tiles; tx++)
      g.drawImage(im, bx + (iw - side) / 2, by + (ih - side) / 2, side, side, out + tx * tw, out + ty * th, tw + 1, th + 1);
  // края и углы
  g.drawImage(im, 0, 0, bx, by, 0, 0, out, out);
  g.drawImage(im, im.width - bx, 0, bx, by, c.width - out, 0, out, out);
  g.drawImage(im, 0, im.height - by, bx, by, 0, c.height - out, out, out);
  g.drawImage(im, im.width - bx, im.height - by, bx, by, c.width - out, c.height - out, out, out);
  g.drawImage(im, bx, 0, iw, by, out, 0, cw, out);
  g.drawImage(im, bx, im.height - by, iw, by, out, c.height - out, cw, out);
  g.drawImage(im, 0, by, bx, ih, 0, out, out, ch);
  g.drawImage(im, im.width - bx, by, bx, ih, c.width - out, out, out, ch);
  return flatSprite(tex(c), w, h / w);
}

const blobTex = (() => {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 2, 32, 32, 32);
  gr.addColorStop(0, 'rgba(40,20,5,0.55)');
  gr.addColorStop(1, 'rgba(40,20,5,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  return tex(c);
})();

const cubeGeo = new RoundedBoxGeometry(0.5, 0.42, 0.5, 2, 0.1);
const cubeLineGeo = new RoundedBoxGeometry(0.58, 0.5, 0.58, 2, 0.12);
const lineMat = new THREE.MeshBasicMaterial({ color: 0x24120a, side: THREE.BackSide });
const hitMat = new THREE.MeshBasicMaterial({ visible: false });
export const ANT_W = 2.9;

// Муравей-спрайт: три ракурса (профиль, к камере, от камеры), устройство как у 3D-муравья для main.js.
const VIEW_H = 2.05; // высота любого ракурса на экране, в единицах поля
export function makeSpriteAnt(hex, sugarMat) {
  const root = new THREE.Group();
  const shadow = flatSprite(blobTex, ANT_W * 0.78, 0.32);
  shadow.position.set(0, 0.02, VIEW_H * 0.36);
  root.add(shadow);
  const bodyG = new THREE.Group(); // сжатие
  root.add(bodyG);
  const tilt = new THREE.Group(); // наклон профиля и покачивание
  bodyG.add(tilt);
  const flip = new THREE.Group(); // зеркало профиля
  tilt.add(flip);

  const views = {};
  for (const name of ['ant-side', 'ant-front', 'ant-back']) {
    const im = IMG[name];
    // вид спереди и сзади узкий, поэтому рисуем его выше профиля, чтобы муравей не казался мельче
    const h = name === 'ant-side' ? VIEW_H : VIEW_H * 1.3;
    const w = (h * im.width) / im.height;
    const plane = flatSprite(antTexture(hex, name), w, im.height / im.width);
    plane.position.y = 0.5;
    plane.visible = name === 'ant-side';
    (name === 'ant-side' ? flip : tilt).add(plane);
    views[name] = plane;
  }

  // груз: место на спине зависит от ракурса
  const pile = new THREE.Group();
  tilt.add(pile);
  const PILE = {
    'ant-side': [-ANT_W * 0.33, -VIEW_H * 0.3],
    'ant-front': [0, -VIEW_H * 0.52], // брюшко за головой: кубики торчат сверху
    'ant-back': [0, VIEW_H * 0.05], // брюшко внизу картинки, кубики на нём
  };
  // на концепте муравей несёт стопку кубиков своего цвета: по ней и видно, какой сахар он ищет
  const grainSpots = CONCEPT
    ? [
        [0, 0, 0.1, 0.08],
        [0.04, 0.08, -0.42, -0.1],
        [-0.03, 0.16, -0.92, 0.12],
      ]
    : [
        [0, 0, 0, 0.15],
        [0.08, 0.1, -0.42, -0.2],
      ];
  const grains = grainSpots.map(([x, y, z, r]) => {
    const gm = IMG.cube ? flatSprite(cubeTexture(hex), CONCEPT ? 0.92 : 0.78, IMG.cube.height / IMG.cube.width) : new THREE.Mesh(cubeGeo, sugarMat(hex));
    if (!IMG.cube) gm.add(new THREE.Mesh(cubeLineGeo, lineMat));
    gm.position.set(x, 1.0 + y, z);
    gm.rotation.y = r;
    gm.visible = false;
    gm.renderOrder = 30;
    pile.add(gm);
    return gm;
  });

  const hit = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6), hitMat);
  root.add(hit);

  let face = 1;
  let view = 'ant-side';
  const show = (v) => {
    if (v === view) return;
    views[view].visible = false;
    views[v].visible = true;
    view = v;
  };
  return {
    sprite: true,
    root,
    bodyG,
    head: new THREE.Object3D(),
    legs: [],
    grains,
    hit,
    // куда идёт: вбок - профиль (зеркально влево), вниз - к камере, вверх - от камеры
    aim(dx, dz, dt) {
      const ax = Math.abs(dx);
      const az = Math.abs(dz);
      if (az > ax * 1.25) show(dz > 0 ? 'ant-front' : 'ant-back');
      else if (ax > az * 1.25 || view === 'ant-side') show('ant-side');
      if (ax > 0.2) face = dx >= 0 ? 1 : -1;
      flip.scale.x = face;
      const want = view === 'ant-side' ? THREE.MathUtils.clamp(Math.atan2(dz, ax + 1e-3) * 0.35, -0.4, 0.4) : 0;
      tilt.rotation.y += (-want * face - tilt.rotation.y) * Math.min(1, dt * 10);
      const [px, pz] = PILE[view];
      pile.position.set(view === 'ant-side' ? px * face : px, 0, pz);
    },
    walk(phase, moving, t = 0) {
      const p = views[view];
      p.position.z = moving ? -Math.abs(Math.sin(phase * 0.5)) * 0.14 : 0;
      p.rotation.y = moving ? Math.sin(phase * 0.5) * 0.06 : 0;
      // стоит - дышит: чуть раздувается и опадает
      const breath = moving ? 0 : Math.sin(t * 3) * 0.03;
      p.scale.x = (moving && view !== 'ant-side' ? 1 + Math.sin(phase) * 0.03 : 1) + breath;
      p.scale.z = 1 - breath * 0.6;
    },
    headOffset() {
      // число над головой, в любом ракурсе
      const v = view === 'ant-side' ? new THREE.Vector3(ANT_W * 0.2 * face, 0, -VIEW_H * 0.62) : new THREE.Vector3(0, 0, -VIEW_H * 0.62);
      v.applyAxisAngle(new THREE.Vector3(0, 1, 0), tilt.rotation.y);
      return v;
    },
    setOrder(z) {
      for (const p of Object.values(views)) p.renderOrder = 10 + z * 0.01;
      shadow.renderOrder = 1;
    },
  };
}
