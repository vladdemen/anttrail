import * as THREE from 'three';

// Частицы-спрайты: один инстансный меш на вид частиц, всё лежит плоско (камера сверху).
// Аддитивные частицы гаснут через цвет (тёмный = прозрачный), обычные - через размер.

export function canvasTex(size, draw) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export const TEX = {
  glow: canvasTex(64, (g, n) => {
    const gr = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.3, 'rgba(255,255,255,0.55)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, n, n);
  }),
  star: canvasTex(128, (g, n) => {
    const c = n / 2;
    const gr = g.createRadialGradient(c, c, 0, c, c, c * 0.5);
    gr.addColorStop(0, 'rgba(255,255,255,0.9)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, n, n);
    g.fillStyle = '#fff';
    g.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
      const r = i % 2 ? c * 0.13 : c * 0.95;
      g.lineTo(c + Math.cos(a) * r, c + Math.sin(a) * r);
    }
    g.fill();
  }),
  rays: canvasTex(256, (g, n) => {
    const c = n / 2;
    g.translate(c, c);
    for (let i = 0; i < 14; i++) {
      g.rotate((Math.PI * 2) / 14);
      const gr = g.createLinearGradient(0, 0, c, 0);
      gr.addColorStop(0, 'rgba(255,255,255,0.9)');
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr;
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(c, -c * 0.12);
      g.lineTo(c, c * 0.12);
      g.fill();
    }
  }),
  dust: canvasTex(64, (g, n) => {
    const gr = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
    gr.addColorStop(0, 'rgba(255,255,255,0.85)');
    gr.addColorStop(0.6, 'rgba(255,255,255,0.4)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, n, n);
  }),
  confetti: canvasTex(32, (g, n) => {
    g.fillStyle = '#fff';
    g.fillRect(n * 0.2, n * 0.35, n * 0.6, n * 0.3);
  }),
  petal: canvasTex(64, (g, n) => {
    g.fillStyle = '#fffaf2';
    g.strokeStyle = 'rgba(120,90,60,0.5)';
    g.lineWidth = 3;
    g.beginPath();
    g.ellipse(n / 2, n / 2, n * 0.18, n * 0.4, 0, 0, Math.PI * 2);
    g.fill();
    g.stroke();
  }),
};

export class Particles {
  constructor(scene, tex, n, { additive = false, order = 50, boost = 1 } = {}) {
    const geo = new THREE.PlaneGeometry(1, 1);
    geo.rotateX(-Math.PI / 2);
    // своя прозрачность у каждой частицы: пыль и конфетти тают, а не сжимаются
    this.alpha = new THREE.InstancedBufferAttribute(new Float32Array(n), 1);
    this.alpha.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aAlpha', this.alpha);
    this.boost = boost;
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    mat.onBeforeCompile = (sh) => {
      sh.vertexShader = 'attribute float aAlpha;\nvarying float vAlpha;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vAlpha = aAlpha;');
      sh.fragmentShader = 'varying float vAlpha;\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.a *= vAlpha;');
    };
    this.mesh = new THREE.InstancedMesh(geo, mat, n);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = order;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.additive = additive;
    this.items = Array.from({ length: n }, () => ({ life: 0, color: new THREE.Color() }));
    this.next = 0;
    this.n = n;
    this.o = new THREE.Object3D();
    this.c = new THREE.Color();
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < n; i++) {
      this.mesh.setMatrixAt(i, zero);
      this.mesh.setColorAt(i, this.c.set(0));
    }
    scene.add(this.mesh);
  }

  // p: x y z vx vy vz life size size1 rot vrot color gravity drag flutter
  spawn(p) {
    const it = this.items[this.next];
    this.next = (this.next + 1) % this.n;
    const { color = 0xffffff, ...rest } = p; // цвет храним как THREE.Color, не затираем числом
    Object.assign(it, { vx: 0, vy: 0, vz: 0, size1: p.size, rot: Math.random() * 6.28, vrot: 0, gravity: 0, drag: 0, flutter: 0, floor: -1 }, rest);
    it.max = it.life;
    it.color.set(color);
    return it;
  }

  update(dt) {
    const { o, c } = this;
    for (let i = 0; i < this.n; i++) {
      const p = this.items[i];
      if (p.life <= 0) {
        if (p.dirty) {
          o.scale.setScalar(0);
          o.updateMatrix();
          this.mesh.setMatrixAt(i, o.matrix);
          p.dirty = false;
        }
        continue;
      }
      p.dirty = true;
      p.life -= dt;
      const k = Math.max(0, p.life / p.max); // 1 -> 0
      const u = 1 - k;
      const dr = Math.exp(-p.drag * dt);
      p.vx *= dr;
      p.vz *= dr;
      p.vy = p.vy * dr - p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.floor >= 0 && p.y < p.floor) {
        p.y = p.floor;
        p.vy *= -0.3;
        p.vx *= 0.5;
        p.vz *= 0.5;
      }
      p.rot += p.vrot * dt;
      const s = p.size + (p.size1 - p.size) * u;
      const fl = p.flutter ? 0.25 + 0.75 * Math.abs(Math.sin(p.rot * 2.5)) : 1; // конфетти кувыркается
      o.position.set(p.x, p.y, p.z);
      o.rotation.set(0, p.rot, 0);
      o.scale.set(s * fl, 1, s);
      o.updateMatrix();
      this.mesh.setMatrixAt(i, o.matrix);
      const a = Math.min(1, u * 8) * Math.pow(k, 0.8); // быстро вспыхнуть и плавно погаснуть
      this.alpha.setX(i, this.additive ? 1 : Math.min(1, k * 3));
      // аддитивные гаснут цветом; цвет ярче единицы ловит свечение (bloom)
      this.mesh.setColorAt(i, this.additive ? c.copy(p.color).multiplyScalar(a * this.boost) : p.color);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    this.alpha.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}

// Жизнь на поляне: бабочки, лепестки и тени облаков. Всё декоративное, на игру не влияет.
export function butterflyTex(wing, spot) {
  return canvasTex(128, (g, n) => {
    const c = n / 2;
    g.lineWidth = 5;
    g.strokeStyle = '#3a1d10';
    for (const s of [-1, 1]) {
      g.fillStyle = wing;
      g.beginPath();
      g.ellipse(c + s * 26, c - 14, 26, 32, s * 0.5, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.beginPath();
      g.ellipse(c + s * 20, c + 22, 17, 21, -s * 0.5, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.fillStyle = spot;
      g.beginPath();
      g.arc(c + s * 30, c - 18, 9, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = '#3a1d10';
    g.beginPath();
    g.ellipse(c, c, 6, 26, 0, 0, Math.PI * 2);
    g.fill();
  });
}

export class Ambient {
  constructor(scene, bounds) {
    this.scene = scene;
    this.b = bounds; // { x0, x1, z0, z1 }
    this.group = new THREE.Group();
    scene.add(this.group);
    const flat = (tex, w, h, opts = {}) => {
      const geo = new THREE.PlaneGeometry(w, h);
      geo.rotateX(-Math.PI / 2);
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, ...opts }));
      this.group.add(m);
      return m;
    };
    // тени облаков: огромные мягкие пятна, медленно плывут по полю
    this.clouds = [0, 1, 2].map((i) => {
      const m = flat(TEX.dust, 26, 16, { color: 0x3b2a10, opacity: 0.16 });
      m.renderOrder = 60;
      m.position.set(bounds.x0 + (bounds.x1 - bounds.x0) * (i / 3), 3, bounds.z0 + (bounds.z1 - bounds.z0) * (0.2 + i * 0.3));
      return m;
    });
    const kinds = [
      ['#ff9f3a', '#fff1c9'],
      ['#7cc7ff', '#ffffff'],
      ['#ff8fc0', '#fff4a8'],
    ];
    this.flies = [].map(([w, s], i) => {
      const m = flat(butterflyTex(w, s), 1.5, 1.5);
      m.renderOrder = 70;
      const sh = flat(TEX.dust, 1.1, 0.7, { color: 0x2a1505, opacity: 0.25 });
      sh.renderOrder = 6;
      return { m, sh, t: i * 3.7, seed: i * 1.91 + 0.4 };
    });
    this.petals = new Particles(scene, TEX.petal, 24, { order: 65 });
    this.petalAcc = 0;
  }

  update(dt, time, still) {
    const { b } = this;
    for (const c of this.clouds) {
      c.position.x += dt * 0.6;
      c.position.z += dt * 0.15;
      if (c.position.x > b.x1 + 14) c.position.x = b.x0 - 14;
      if (c.position.z > b.z1 + 10) c.position.z = b.z0 - 10;
    }
    for (const f of this.flies) {
      f.t += dt * (still ? 0 : 1);
      const t = f.t * 0.35 + f.seed;
      // плавная восьмёрка по краю поляны
      const x = Math.sin(t) * (b.x1 - b.x0) * 0.42 + Math.sin(t * 2.3 + f.seed) * 2;
      const z = (b.z0 + b.z1) / 2 + Math.sin(t * 0.7 + f.seed * 2) * (b.z1 - b.z0) * 0.45;
      const dx = x - f.m.position.x;
      const dz = z - f.m.position.z;
      f.m.position.set(x, 4 + Math.sin(f.t * 3) * 0.3, z);
      if (Math.abs(dx) + Math.abs(dz) > 1e-4) f.m.rotation.y = Math.atan2(-dx, -dz);
      const flap = still ? 1 : 0.35 + 0.65 * Math.abs(Math.sin(f.t * 16));
      f.m.scale.set(flap, 1, 1);
      f.sh.position.set(x + 1.2, 0.05, z + 1.6);
      f.sh.scale.set(flap, 1, 1);
    }
    if (!still) {
      this.petalAcc += 0; // лепестки убраны, чтобы не сорить на поле
      while (this.petalAcc >= 1) {
        this.petalAcc -= 1;
        this.petals.spawn({
          x: b.x0 - 2 + Math.random() * (b.x1 - b.x0) * 0.6,
          y: 5,
          z: b.z0 - 2,
          vx: 1.2 + Math.random(),
          vz: 1.6 + Math.random() * 1.2,
          life: 9,
          size: 0.45 + Math.random() * 0.25,
          vrot: 1 + Math.random() * 2,
          flutter: 1,
          color: Math.random() < 0.7 ? 0xffffff : 0xffd0e4,
        });
      }
    }
    this.petals.update(dt);
  }

  dispose() {
    this.scene.remove(this.group, this.petals.mesh);
  }
}
