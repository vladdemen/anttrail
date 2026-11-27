import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import '@fontsource/nunito/cyrillic-800.css';
import '@fontsource/nunito/cyrillic-900.css';
import '@fontsource/nunito/latin-900.css';
import './style.css';
import { getLevel as getBigLevel, getSmallLevel, plateCloth, PALETTE } from './levels.js';
import { CONCEPT, SCALE, TILT } from './variant.js';
const getLevel = CONCEPT ? getSmallLevel : getBigLevel;
import { progress, save, firstTime } from './progress.js';
import { popup, coach, hideCoach, updateCoach, setCoachFace, hand, ICONS } from './screens.js';
import { City, CITY_SIZE } from './city.js';
import { Sim, makeSolvable, walkPoint, TRAIL_MAX, SLOTS, BOOST_TIME } from './sim.js';
import { makeAnt } from './ant.js';
import { loadSprites, antTexture, makeSpriteAnt, propSprite, clothSprite, cubeTex, shadowTexture, clothShadow, starTex, flatSprite, IMG } from './sprites.js';
const HILL_W = 7.4 * (typeof location !== 'undefined' && location.search.includes('concept') ? 1.2 : 1);
import { grassTexture, dirtTexture, woodTexture, sugarTexture, clothTexture } from './textures.js';
import { sfx, unlockAudio, buzz, setMuted, isMuted } from './audio.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Particles, Ambient, TEX as FX, canvasTex, butterflyTex } from './vfx.js';

const ANT_SCALE = 1.35;
const ANT_LIFT = TILT ? 1.15 * 1.5 * Math.sin(TILT) : 0; // поднять стоящего муравья, чтобы лапы были на земле
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- рендер и сцена ----------
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.NoToneMapping; // без кривой: цвета остаются чистыми и сочными
document.getElementById('app').appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x6cc63f);
const camera = new THREE.PerspectiveCamera(32, 1, 0.5, 300);
camera.up.set(0, 0, -1);
if (TILT) camera.up.set(0, 1, 0);
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(512, 512), 0.9, 0.55, 1.0);
composer.addPass(bloom);
composer.addPass(new OutputPass()); // вид строго сверху, верх экрана = дальний край поля

scene.add(new THREE.HemisphereLight(0xffffff, 0xb8d890, 1.25));
const sun = new THREE.DirectionalLight(0xfffaf0, 1.6);
sun.position.set(-14, 30, 12);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -0.0006;
sun.shadow.normalBias = 0.02;
sun.shadow.radius = 4;
scene.add(sun, sun.target);

const TEX = { grass: grassTexture(), dirt: dirtTexture(), wood: woodTexture(), sugar: sugarTexture(), cloth: clothTexture() };
// Нарисованная поляна: размер картинки и доля песчаной середины по ширине и высоте.
const MEADOW = CONCEPT ? { w: 1024, h: 1536, sandW: 0.84, sandH: 0.76 } : { w: 941, h: 1672, sandW: 0.756, sandH: 0.816 };
TEX.meadow = new THREE.TextureLoader().load(CONCEPT ? './art/meadow-concept.webp' : './art/meadow.webp', () => renderer.render(scene, camera));
TEX.meadow.colorSpace = THREE.SRGBColorSpace;
TEX.meadow.anisotropy = 8;
const sugarMats = {};
const sugarMat = (hex) =>
  (sugarMats[hex] ||= new THREE.MeshStandardMaterial({ color: hex, map: TEX.sugar, roughness: 0.32, emissive: hex, emissiveIntensity: 0.06 }));

// ---------- состояние уровня ----------
let levelIdx = 0;
let sim = null;
let lay = null;
let world = null;
let cubeMesh = null;
let cubeLine = null;
let cubeShadow = null;
const sparkles = [];
let cubeVis = [];
let antVis = [];
let prints = null;
let particles = null;
let shake = 0;
let introT = 0; // время с начала уровня: кубики падают волной
let introEnd = 0;
const slotMeshes = [];
const rings = [];
let firstTapDone = false;
let overTimer = -1;
const flyers = [];

const ui = {
  level: document.getElementById('lvl'),
  barFill: document.getElementById('barFill'),
  barText: document.getElementById('barText'),
  labels: document.getElementById('labels'),
  hint: document.getElementById('hint'),
  home: document.getElementById('home'),
  map: document.getElementById('map'),
  sugarCount: document.getElementById('sugarCount'),
  cityCap: document.getElementById('cityCap'),
  levelRow: document.getElementById('levelRow'),
  playBtn: document.getElementById('playBtn'),
  bar: document.querySelector('.bar'),
  restart: document.getElementById('restart'),
  sound: document.getElementById('sound'),
  trailSign: document.createElement('div'),
};
ui.hint.hidden = true; // подсказки теперь говорит муравей-подсказчик
ui.trailSign.className = 'sign';
ui.labels.appendChild(ui.trailSign);

function roundedRect(shape, hw, hh, r, hole = false) {
  const s = hole ? new THREE.Path() : shape;
  s.moveTo(-hw + r, -hh);
  s.lineTo(hw - r, -hh);
  s.absarc(hw - r, -hh + r, r, -Math.PI / 2, 0, false);
  s.lineTo(hw, hh - r);
  s.absarc(hw - r, hh - r, r, 0, Math.PI / 2, false);
  s.lineTo(-hw + r, hh);
  s.absarc(-hw + r, hh - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(-hw, -hh + r);
  s.absarc(-hw + r, -hh + r, r, Math.PI, Math.PI * 1.5, false);
  return s;
}

function trailRing(hx, hz, m, half, mat, y) {
  const shape = new THREE.Shape();
  roundedRect(shape, hx + m + half, hz + m + half, m + half);
  shape.holes.push(roundedRect(null, hx + m - half, hz + m - half, m - half, true));
  const geo = new THREE.ShapeGeometry(shape, 24);
  geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = y;
  mesh.receiveShadow = true;
  return mesh;
}

// UV по мировым X/Z, чтобы клетки скатерти совпадали с сеткой кубиков
function planarUV(geo) {
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) + 0.5, -pos.getZ(i) + 0.5);
  uv.needsUpdate = true;
}

function standUp(mesh, h) {
  if (!TILT) return;
  mesh.geometry.translate(0, 0, -h / 2);
  mesh.rotation.x = TILT;
  mesh.position.z += h / 2;
}

function buildWorld() {
  if (world) scene.remove(world);
  world = new THREE.Group();
  scene.add(world);
  const { hx, hz, m } = lay;
  const rnd = (() => {
    let s = 99 + levelIdx;
    return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  })();

  // за краем нарисованной поляны: трава, чтобы на широком экране не было пустоты
  const grass = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshBasicMaterial({ map: TEX.grass }));
  grass.material.map.repeat.set(60, 60);
  grass.rotation.x = -Math.PI / 2;
  grass.position.y = -0.05;
  world.add(grass);

  // нарисованная поляна: песок в середине, клевер, грибы и пенёк по краям
  const sceneW = 2 * (hx + m + 1.2);
  const zTop = -hz - m - 1.2;
  const zBot = lay.tunnels[0].z + (lay.queueShow - 1) * lay.queueStep + 1.0 + (HILL_W * IMG.anthill.height) / IMG.anthill.width + 0.4;
  const sceneH = zBot - zTop;
  const aspect = MEADOW.h / MEADOW.w;
  const pw = Math.max(sceneW / (MEADOW.sandW * 0.94), sceneH / (MEADOW.sandH * 0.96) / aspect);
  const ph = pw * aspect;
  const meadow = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), new THREE.MeshBasicMaterial({ map: TEX.meadow }));
  meadow.rotation.x = -Math.PI / 2;
  meadow.position.set(0, -0.01, (zTop + zBot) / 2);
  world.add(meadow);
  // ловец теней: сама картинка не освещается, тени кладём сверху полупрозрачным слоем
  const catcher = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), new THREE.ShadowMaterial({ opacity: 0.22 }));
  catcher.rotation.x = -Math.PI / 2;
  catcher.position.copy(meadow.position).setY(TILT ? 0.03 : 0.005);
  if (TILT) catcher.renderOrder = 2.5;
  catcher.receiveShadow = true;
  world.add(catcher);

  // травяной остров под скатертью и утоптанная тропа вокруг него
  const islandShape = new THREE.Shape();
  roundedRect(islandShape, hx + m - 0.75, hz + m - 0.75, 1.1);
  const island = new THREE.Mesh(new THREE.ShapeGeometry(islandShape, 16), new THREE.MeshBasicMaterial({ map: TEX.grass, color: 0xe8ffd8 }));
  island.geometry.rotateX(-Math.PI / 2);
  island.material.map = TEX.grass.clone();
  island.material.map.repeat.set(0.25, 0.25);
  island.material.map.needsUpdate = true;
  island.position.y = 0.01;
  world.add(island);
  // тропа - чистая сплошная лента с тёмной кромкой, без мелочи
  const edgeMat = new THREE.MeshBasicMaterial({ color: 0x8a5426, transparent: true, opacity: 0.9, depthWrite: false });
  const roadMat = new THREE.MeshBasicMaterial({ color: 0xd9a35f, transparent: true, depthWrite: false });
  const edge = trailRing(hx, hz, m, 0.98 * SCALE, edgeMat, 0.014);
  edge.renderOrder = 1;
  const road = trailRing(hx, hz, m, 0.8 * SCALE, roadMat, 0.016);
  road.renderOrder = 1.5;
  world.add(edge, road);

  // скатерть под сахаром (нарисованный спрайт)
  // на концепте сахар выложен на тарелку, тарелка стоит на скатерти
  const C = CONCEPT ? plateCloth(lay.W, lay.H) : 0;
  const cloth = CONCEPT ? propSprite('cloth', C) : clothSprite(lay.W + 2.2, lay.H + 2.2);
  if (CONCEPT) cloth.scale.z = (C * 0.98) / ((C * IMG.cloth.height) / IMG.cloth.width); // тарелка круглая, вид сверху
  cloth.position.y = 0.02;
  cloth.renderOrder = 2;
  world.add(cloth);
  const cs = CONCEPT ? clothShadow(C, C * 0.98) : clothShadow(lay.W + 2.2, lay.H + 2.2);
  cs.position.set(0.25, 0.015, 0.35);
  cs.renderOrder = 1;
  world.add(cs);

  // дорожки от муравейника и лунок к тропе: видно, откуда муравей выходит
  const paths = [];
  const J = lay.junction;
  lay.tunnels.forEach((t) => paths.push([{ x: t.x, z: t.z }, J]));
  paths.push([J, lay.entry]);
  const sl = lay.slots;
  paths.push([{ x: sl[0].x, z: lay.walkZ }, { x: sl[sl.length - 1].x, z: lay.walkZ }]);
  sl.forEach((s) => paths.push([{ x: s.x, z: s.z }, { x: s.x, z: lay.walkZ }]));
  // дорожки такие же, как тропа: кромка снизу, заливка сверху, круглые стыки
  for (const [mat, w, order] of [
    [edgeMat, 1.36 * SCALE, 1],
    [roadMat, 1.0 * SCALE, 1.5],
  ]) {
    const cap = new THREE.CircleGeometry(w / 2, 20);
    cap.rotateX(-Math.PI / 2);
    for (const [a, b] of paths) {
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      const g = new THREE.PlaneGeometry(w, len);
      g.rotateX(-Math.PI / 2);
      const strip = new THREE.Mesh(g, mat);
      strip.position.set((a.x + b.x) / 2, 0.015, (a.z + b.z) / 2);
      strip.rotation.y = Math.atan2(b.x - a.x, b.z - a.z);
      strip.renderOrder = order;
      world.add(strip);
      for (const p of [a, b]) {
        const c = new THREE.Mesh(cap, mat);
        c.position.set(p.x, 0.015, p.z);
        c.renderOrder = order;
        world.add(c);
      }
    }
  }

  // стрелки на тропе: куда пойдёт муравей; бегут волной от входа
  chevrons.length = 0;
  const arrowAt = (x, z, dx, dz, order) => {
    const a = flatSprite(chevronTex, 0.95 * SCALE, 1);
    a.material = a.material.clone();
    a.position.set(x, 0.04, z);
    a.rotation.y = Math.atan2(-dx, -dz);
    a.renderOrder = 3;
    world.add(a);
    chevrons.push({ m: a, order });
  };
  for (let i = 0; i < 3; i++) {
    const z = lay.entry.z + 0.6 + i * ((J.z - lay.entry.z - 0.6) / 3);
    arrowAt(0, z, 0, -1, i - 3);
  }
  const cum = lay.segs.map((g) => g.s0);
  const sides = [cum[0], cum[2], cum[4], cum[6], cum[8]];
  const spots = [0.9, 2.1, 3.3];
  for (const s of spots) {
    const p = lay.pointAt(s);
    arrowAt(p.x, p.z, p.dx, p.dz, spots.indexOf(s));
  }

  // лунки ожидания
  slotMeshes.length = 0;
  lay.slots.forEach((s) => {
    const h = propSprite('hole', CONCEPT ? 2.6 * SCALE : 2.35);
    slotMeshes.push(h);
    h.position.set(s.x, 0.03, s.z + 0.05);
    standUp(h, (CONCEPT ? 2.6 * SCALE : 2.35) * (IMG.hole.height / IMG.hole.width));
    h.renderOrder = 3;
    world.add(h);
  });

  // муравейник под очередью: муравьи выходят из него колоннами
  const qEnd = lay.tunnels[0].z + (lay.queueShow - 1) * lay.queueStep;
  const hill = propSprite('anthill', HILL_W);
  const hillH = (HILL_W * IMG.anthill.height) / IMG.anthill.width;
  hill.position.set(0, 0.04, qEnd + 1.0 + hillH / 2);
  standUp(hill, hillH);
  hill.renderOrder = 4;
  world.add(hill);
  hillMesh = hill;
  // норы на картинке муравейника: левая, верхняя, правая - по ходам очереди
  holes = (
    CONCEPT
      ? [
          [0.32, 0.64],
          [0.49, 0.24],
          [0.66, 0.64],
        ]
      : [
          [0.3, 0.62],
          [0.5, 0.32],
          [0.7, 0.62],
        ]
  ).map(([nx, nz]) =>
    TILT
      ? { x: (nx - 0.5) * HILL_W, z: hill.position.z - ((1 - nz) * hillH) / Math.cos(TILT) } // точка на земле, которая видна там же, где нора
      : { x: (nx - 0.5) * HILL_W, z: hill.position.z + (nz - 0.5) * hillH },
  );
}
let hillMesh = null;
let hillPulse = 0;
let holes = [];

const chevrons = [];
const chevronTex = canvasTex(64, (g, n) => {
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.strokeStyle = 'rgba(255,246,222,1)';
  g.lineWidth = 11;
  g.beginPath();
  g.moveTo(n * 0.2, n * 0.68);
  g.lineTo(n * 0.5, n * 0.36);
  g.lineTo(n * 0.8, n * 0.68);
  g.stroke();
});
function updateChevrons(time) {
  const busy = sim.ants.some((a) => a.state === 'enter' || a.state === 'trail');
  for (const c of chevrons) {
    const w = 0.5 + 0.5 * Math.sin(time * 5 - c.order * 0.9);
    c.m.material.opacity = (busy ? 0.35 : 0.45) + (reduceMotion ? 0.2 : w * 0.45);
  }
}

// ---------- кубики сахара ----------
// грань сахарного кубика: середина нарисованного кубика без прозрачных углов
let _sugarFace = null;
function sugarFace() {
  if (_sugarFace) return _sugarFace;
  const im = IMG.cube;
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  c.getContext('2d').drawImage(im, im.width * 0.12, im.height * 0.12, im.width * 0.76, im.height * 0.76, 0, 0, 256, 256);
  _sugarFace = new THREE.CanvasTexture(c);
  _sugarFace.colorSpace = THREE.SRGBColorSpace;
  return _sugarFace;
}

function buildCubes() {
  introEnd = 0;
  if (cubeMesh) scene.remove(cubeMesh, cubeLine);
  if (cubeShadow) scene.remove(cubeShadow);
  cubeShadow = null;
  // нарисованный белый кубик, перекрашенный в цвет сахара; блики и кристаллы остаются белыми
  const useSprite = !!IMG.cube && !TILT;
  let geo;
  let mat;
  if (useSprite) {
    const cw = CONCEPT ? 1.0 : 1.2; // мармелад - ровной сеткой, сахар - внахлёст
    geo = new THREE.PlaneGeometry(cw, (cw * IMG.cube.height) / IMG.cube.width);
    geo.rotateX(-Math.PI / 2);
    mat = new THREE.MeshBasicMaterial({ map: cubeTex(), transparent: true, depthWrite: false, alphaTest: 0.03 });
    mat.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace(
        '#include <color_fragment>',
        CONCEPT
          ? '#include <color_fragment>\n float lum = dot(sampledDiffuseColor.rgb, vec3(0.3333));\n float sp = smoothstep(0.95, 1.0, lum) * 0.55;\n diffuseColor.rgb = mix(vColor.rgb * pow(lum, 1.7) * 1.2, vec3(1.0), sp);'
          : '#include <color_fragment>\n float hl = smoothstep(0.86, 0.98, min(sampledDiffuseColor.r, sampledDiffuseColor.b));\n diffuseColor.rgb = mix(diffuseColor.rgb * 1.08, sampledDiffuseColor.rgb, hl * 0.75);',
      );
    };
  } else {
    if (TILT && IMG.cube) {
      // объёмный кубик: на гранях нарисованный сахар, свет и тени настоящие
      geo = new RoundedBoxGeometry(0.92, 0.92, 0.92, 3, 0.1);
      geo.translate(0, 0.12, 0);
      mat = new THREE.MeshStandardMaterial({ map: sugarFace(), roughness: 0.55 });
    } else {
      geo = new RoundedBoxGeometry(0.88, 0.64, 0.88, 2, 0.14);
      mat = new THREE.MeshStandardMaterial({ map: TEX.sugar, roughness: 0.45 });
    }
  }
  cubeMesh = new THREE.InstancedMesh(geo, mat, sim.cubes.length);
  cubeMesh.castShadow = cubeMesh.receiveShadow = !useSprite;
  cubeMesh.renderOrder = 5;
  cubeMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  cubeVis = sim.cubes.map((c) => {
    cubeMesh.setColorAt(c.id, new THREE.Color(PALETTE[c.color].hex));
    const intro = c.r * 0.035 + c.c * 0.012 + Math.random() * 0.06;
    introEnd = Math.max(introEnd, intro + INTRO_DROP);
    return { x: lay.colX(c.c), z: lay.rowZ(c.r), y: 0.34, s: 1, mode: 'grid', fromZ: 0, toZ: 0, t: 1, pop: 0, rot: 0, intro, landed: false, hex: PALETTE[c.color].hex };
  });
  cubeLine = new THREE.InstancedMesh(new RoundedBoxGeometry(0.98, 0.7, 0.98, 2, 0.17), new THREE.MeshBasicMaterial({ color: 0x3a2414, side: THREE.BackSide }), sim.cubes.length);
  cubeLine.instanceMatrix = cubeMesh.instanceMatrix; // те же матрицы, обводка двигается вместе с кубиком
  cubeLine.visible = !useSprite && !TILT; // у нарисованного кубика своя обводка
  if (useSprite) {
    // тень кубика: размытый отпечаток силуэта, сдвинутый вниз-вправо, на тех же матрицах
    const st = shadowTexture(IMG.cube, 5, 0.55);
    const k = 1 + (st.userData.pad * 2) / IMG.cube.width;
    const sg = geo.clone();
    sg.scale(k, 1, k);
    sg.translate(0.14, -0.3, 0.2);
    cubeShadow = new THREE.InstancedMesh(sg, new THREE.MeshBasicMaterial({ map: st, transparent: true, depthWrite: false }), sim.cubes.length);
    cubeShadow.instanceMatrix = cubeMesh.instanceMatrix;
    cubeShadow.renderOrder = 4;
    cubeShadow.frustumCulled = false;
    scene.add(cubeShadow);
  }
  scene.add(cubeMesh, cubeLine);
}

// ---------- муравьи ----------
function buildAnts() {
  antVis.forEach((v) => {
    scene.remove(v.m.root);
    v.label.remove();
  });
  antVis = sim.ants.map((a) => {
    const m = IMG['ant-side'] ? makeSpriteAnt(PALETTE[a.color].hex, sugarMat) : makeAnt(PALETTE[a.color].hex, sugarMat);
    m.root.scale.setScalar(m.sprite ? SCALE : ANT_SCALE);
    if (TILT && m.sprite) m.root.rotation.x = TILT;
    scene.add(m.root);
    const label = document.createElement('div');
    label.className = 'num';
    ui.labels.appendChild(label);
    const q = sim.queuePos(a.tunnel, sim.tunnels[a.tunnel].indexOf(a));
    m.root.position.set(q.x, 0, q.z);
    // на старте муравьи по очереди выползают из нор и идут к своим местам
    const k = sim.tunnels[a.tunnel].indexOf(a);
    let spawnAt;
    if (k < lay.queueShow) {
      spawnAt = INTRO_ANTS + k * 0.38 + a.tunnel * 0.12;
      const h = holes[a.tunnel] || q;
      introEnd = Math.max(introEnd, spawnAt + Math.hypot(q.x - h.x, q.z - h.z) / EMERGE_SPEED + 0.15);
    }
    return { a, m, label, x: q.x, z: q.z, y: 0, head: 0, phase: Math.random() * 6, squash: 0, shakeT: 0, lastCap: -1, gone: false, printAcc: 0, printSide: 1, combo: 0, comboT: 0, out: 0, spawnAt, grow: 1 };
  });
  ui.tunnelMore = ui.tunnelMore || [];
  ui.tunnelMore.forEach((e) => e.remove());
  ui.tunnelMore = lay.tunnels.map(() => {
    const e = document.createElement('div');
    e.className = 'more';
    ui.labels.appendChild(e);
    return e;
  });
}

// ---------- частицы и свежие следы ----------
function makePool(geo, mat, n) {
  const mesh = new THREE.InstancedMesh(geo, mat, n);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  const items = Array.from({ length: n }, () => ({ life: 0 }));
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  for (let i = 0; i < n; i++) mesh.setMatrixAt(i, zero);
  scene.add(mesh);
  return { mesh, items, next: 0, n };
}

function initPools() {
  if (particles) scene.remove(particles.mesh);
  if (prints) scene.remove(prints.mesh);
  particles = makePool(new THREE.BoxGeometry(0.12, 0.12, 0.12), new THREE.MeshStandardMaterial({ roughness: 0.4 }), 500);
  for (let i = 0; i < particles.n; i++) particles.mesh.setColorAt(i, new THREE.Color(1, 1, 1));
  const pg = new THREE.CircleGeometry(0.06, 8);
  pg.rotateX(-Math.PI / 2);
  prints = makePool(pg, new THREE.MeshBasicMaterial({ color: 0x4e3218 }), 700);
}

let fx = null;
let ambient = null;
let winRain = 0;
function initFx() {
  if (fx) Object.values(fx).forEach((p) => scene.remove(p.mesh));
  const shardTex = IMG.cube ? cubeTex() : FX.dust;
  fx = {
    dust: new Particles(scene, FX.dust, 140, { order: 44 }),
    shards: new Particles(scene, shardTex, 260, { order: 45 }),
    glow: new Particles(scene, FX.glow, 220, { additive: true, order: 55, boost: 2.4 }),
    stars: new Particles(scene, FX.star, 140, { additive: true, order: 56, boost: 2.2 }),
    rays: new Particles(scene, FX.rays, 8, { additive: true, order: 20, boost: 1.3 }),
    confetti: new Particles(scene, FX.confetti, 320, { order: 58 }),
  };
}

const rnd = Math.random;
// крошки мармелада: маленькие копии кубика разлетаются и падают
function crumbs(x, y, z, hex, count, power = 1, gravity = 22) {
  for (let i = 0; i < count; i++) {
    const a = rnd() * 6.283;
    const sp = (2 + rnd() * 4) * power;
    fx.shards.spawn({ x, y, z, vx: Math.cos(a) * sp, vz: Math.sin(a) * sp, vy: (4 + rnd() * 5) * power, gravity, drag: 1.2, life: 0.6 + rnd() * 0.5, size: 0.34 + rnd() * 0.22, size1: 0.22, vrot: (rnd() - 0.5) * 14, color: hex, floor: 0.08 });
  }
}
// пыль: мягкие клубы расползаются и тают
function dust(x, z, hex, count, power = 1) {
  for (let i = 0; i < count; i++) {
    const a = rnd() * 6.283;
    const sp = (1.5 + rnd() * 2.5) * power;
    fx.dust.spawn({ x, y: 0.3, z, vx: Math.cos(a) * sp, vz: Math.sin(a) * sp, drag: 3.5, life: 0.5 + rnd() * 0.4, size: 0.5 + rnd() * 0.4, size1: 1.5 + rnd(), color: hex });
  }
}
// вспышка света
function glow(x, y, z, hex, size, life = 0.35) {
  fx.glow.spawn({ x, y, z, life, size: size * 0.35, size1: size, color: hex });
}
// звёздочки-искры вверх и в стороны
function stars(x, y, z, hex, count, power = 1) {
  for (let i = 0; i < count; i++) {
    const a = rnd() * 6.283;
    const sp = (2 + rnd() * 4) * power;
    fx.stars.spawn({ x, y, z, vx: Math.cos(a) * sp, vz: Math.sin(a) * sp, vy: (5 + rnd() * 5) * power, gravity: 14, drag: 1.4, life: 0.6 + rnd() * 0.5, size: 0.6 + rnd() * 0.5, size1: 0.15, vrot: (rnd() - 0.5) * 6, color: hex });
  }
}
// вращающиеся лучи за героем момента
function rays(x, z, hex, size, life) {
  fx.rays.spawn({ x, y: 0.7, z, life, size: size * 0.5, size1: size, vrot: 0.9, color: hex });
}

const DUSTY = new Set([0xb07a45, 0x9c6a3a, 0xc98a45, 0xffe9c4]);
function burst(x, y, z, hex, count, power = 1, gravity = 22) {
  if (fx) {
    if (DUSTY.has(hex)) dust(x, z, hex, count, power);
    else crumbs(x, y, z, hex, count, power, gravity);
    return;
  }
  const col = new THREE.Color(hex);
  for (let i = 0; i < count; i++) {
    const p = particles.items[particles.next];
    particles.mesh.setColorAt(particles.next, col);
    particles.next = (particles.next + 1) % particles.n;
    const a = Math.random() * Math.PI * 2;
    const sp = (2 + Math.random() * 4) * power;
    Object.assign(p, { x, y, z, vx: Math.cos(a) * sp, vz: Math.sin(a) * sp, vy: (4 + Math.random() * 5) * power, life: 0.6 + Math.random() * 0.5, max: 1.1, s: 0.6 + Math.random() * 0.9, rot: Math.random() * 6, g: gravity });
  }
  particles.mesh.instanceColor.needsUpdate = true;
}

function stampPrint(x, z, dx, dz, side) {
  return; // следы за муравьями убраны: на поле должно быть чисто
  const p = prints.items[prints.next];
  prints.next = (prints.next + 1) % prints.n;
  Object.assign(p, { x: x + dz * side * 0.16, z: z - dx * side * 0.16, life: 1.8, max: 1.8, rot: Math.atan2(dx, dz) });
}

const tmpO = new THREE.Object3D();
// Искорки: сахар время от времени поблёскивает.
let sparkleAcc = 0;
function updateSparkles(dt) {
  if (!sparkles.length) {
    for (let i = 0; i < 16; i++) {
      const s = flatSprite(starTex, 0.9, 1);
      s.material = s.material.clone();
      s.material.blending = THREE.AdditiveBlending;
      s.material.color.setScalar(2.2);
      s.renderOrder = 40;
      s.visible = false;
      scene.add(s);
      sparkles.push({ m: s, life: 0 });
    }
  }
  sparkleAcc += dt * (reduceMotion ? 0 : 2);
  while (sparkleAcc >= 1) {
    sparkleAcc -= 1;
    const free = sparkles.find((s) => s.life <= 0);
    const alive = cubeVis.filter((c) => c.mode === 'grid');
    if (!free || !alive.length) break;
    const c = alive[Math.floor(Math.random() * alive.length)];
    free.life = free.max = 0.45 + Math.random() * 0.3;
    free.m.position.set(c.x + (Math.random() - 0.5) * 0.5, 0.9, c.z + (Math.random() - 0.5) * 0.5);
    free.m.visible = true;
  }
  for (const s of sparkles) {
    if (s.life <= 0) continue;
    s.life -= dt;
    const u = 1 - s.life / s.max;
    s.m.scale.setScalar(Math.max(0.01, Math.sin(u * Math.PI)) * 0.9);
    s.m.rotation.y = u * 2;
    if (s.life <= 0) s.m.visible = false;
  }
}

function updatePools(dt) {
  for (let i = 0; i < particles.n; i++) {
    const p = particles.items[i];
    if (p.life <= 0) continue;
    p.life -= dt;
    p.vy -= p.g * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.z += p.vz * dt;
    if (p.y < 0.07) {
      p.y = 0.07;
      p.vy *= -0.35;
      p.vx *= 0.6;
      p.vz *= 0.6;
    }
    p.rot += dt * 8;
    const s = p.life <= 0 ? 0 : p.s * Math.min(1, p.life / 0.3);
    tmpO.position.set(p.x, p.y, p.z);
    tmpO.rotation.set(p.rot, p.rot * 0.7, 0);
    tmpO.scale.setScalar(s);
    tmpO.updateMatrix();
    particles.mesh.setMatrixAt(i, tmpO.matrix);
  }
  particles.mesh.instanceMatrix.needsUpdate = true;
  for (let i = 0; i < prints.n; i++) {
    const p = prints.items[i];
    if (p.life <= 0 && !p.dirty) continue;
    p.life -= dt;
    const k = Math.max(0, p.life / p.max);
    tmpO.position.set(p.x, 0.035, p.z);
    tmpO.rotation.set(0, p.rot, 0);
    tmpO.scale.set(k, 1, k * 1.5);
    tmpO.updateMatrix();
    prints.mesh.setMatrixAt(i, tmpO.matrix);
    p.dirty = p.life > 0;
  }
  prints.mesh.instanceMatrix.needsUpdate = true;
}

// ---------- кольца-вспышки и всплывающие надписи ----------
const INTRO_DROP = 0.42;
const INTRO_ANTS = 0.35; // когда первые муравьи высовываются из нор
const EMERGE_SPEED = 7;
const ringTex = (() => {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 34, 64, 64, 62);
  gr.addColorStop(0, 'rgba(255,255,255,0)');
  gr.addColorStop(0.55, 'rgba(255,255,255,1)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
})();

function ring(x, z, hex, size, dur) {
  if (reduceMotion) return;
  let r = rings.find((q) => q.life <= 0);
  if (!r) {
    if (rings.length > 24) return;
    const m = flatSprite(ringTex, 1, 1);
    m.material = m.material.clone();
    m.renderOrder = 35;
    scene.add(m);
    r = { m, life: 0 };
    rings.push(r);
  }
  r.m.material.color.setHex(hex).multiplyScalar(1.8);
  r.m.position.set(x, 0.6, z);
  r.m.visible = true;
  Object.assign(r, { life: dur, max: dur, size });
}

function updateRings(dt) {
  for (const r of rings) {
    if (r.life <= 0) continue;
    r.life -= dt;
    const u = 1 - Math.max(0, r.life) / r.max;
    r.m.scale.setScalar(r.size * (0.3 + 0.7 * (1 - Math.pow(1 - u, 3))));
    r.m.material.opacity = 1 - u;
    if (r.life <= 0) r.m.visible = false;
  }
}

function floatText(x, z, text, kind) {
  const p = screenOf(x, 0.5, z);
  const el = document.createElement('div');
  el.className = `float ${kind}`;
  el.textContent = text;
  // не вылезать за край экрана; «Готово!» выше комбо, чтобы надписи не налезали
  const margin = kind === 'win' ? 0 : 64;
  el.style.left = `${Math.min(innerWidth - margin, Math.max(margin, p.x))}px`;
  el.style.top = `${p.y - unitPx * (kind === 'done' ? 2.8 : 1.6)}px`;
  ui.labels.appendChild(el);
  el.addEventListener('animationend', () => el.remove());
  setTimeout(() => el.remove(), 1500); // если анимации выключены
}

// ---------- загрузка уровня ----------
function loadLevel(i) {
  levelIdx = Math.max(0, i);
  const level = getLevel(levelIdx);
  const plan = makeSolvable(level, 1000 + levelIdx * 77 + Math.floor(Math.random() * 100000));
  sim = new Sim(level, plan.tunnels);
  lay = sim.lay;
  buildWorld();
  buildCubes();
  buildAnts();
  initPools();
  initFx();
  winRain = 0;
  if (ambient) ambient.dispose();
  {
    const zTop = -lay.hz - lay.m - 6;
    const zBot = lay.tunnels[0].z + lay.queueShow * lay.queueStep + 8;
    ambient = new Ambient(scene, { x0: -lay.hx - lay.m - 4, x1: lay.hx + lay.m + 4, z0: zTop, z1: zBot });
  }
  flyers.length = 0;
  levelTaps = 0;
  streak = 0;
  streakT = 0;
  tierIdx = -1;
  streakEl.hidden = true;
  boostTimer = 7;
  if (boostFly) boostFly.gone = true;
  overTimer = -1;
  introT = 0;
  shake = 0;
  ui.level.textContent = `Уровень ${levelIdx + 1} · ${level.title}`;
  hideCoach();
  hand(null);
  tutorial = levelIdx === 0 && !progress.seen.tapAnt ? 'tap' : '';
  paused = false;
  updateBar();
  fitCamera();
  sun.shadow.camera.left = -lay.hx - 10;
  sun.shadow.camera.right = lay.hx + 10;
  sun.shadow.camera.top = lay.hz + 22;
  sun.shadow.camera.bottom = -lay.hz - 14;
  sun.shadow.camera.far = 90;
  sun.target.position.set(0, 0, lay.hz * 0.4 + 3);
  sun.position.set(-7, 30, 9 + lay.hz * 0.4);
  sun.shadow.camera.updateProjectionMatrix();
}

let camBase = new THREE.Vector3();
let camTarget = new THREE.Vector3();
function fitCamera() {
  const w = innerWidth;
  const h = innerHeight;
  renderer.setSize(w, h);
  composer.setPixelRatio(renderer.getPixelRatio());
  composer.setSize(w, h);
  camera.aspect = w / h;
  camera.fov = w / h < 0.75 ? 34 : 30;
  camera.updateProjectionMatrix();
  const ox = lay.hx + lay.m + 1.1;
  const zTop = -lay.hz - lay.m - 1.1;
  const zBot = lay.tunnels[0].z + (lay.queueShow - 1) * lay.queueStep + 1.0 + (HILL_W * IMG.anthill.height) / IMG.anthill.width + 0.2;
  const center = new THREE.Vector3(0, 0, (zTop + zBot) / 2);
  const dir = new THREE.Vector3(0, Math.cos(TILT), Math.sin(TILT)); // под углом: камера сдвинута к игроку
  const pts = [];
  for (const x of [-ox, ox]) for (const z of [zTop, zBot]) for (const y of [0, 0.8]) pts.push(new THREE.Vector3(x, y, z));
  const topLimit = 1 - (80 / h) * 2; // место под верхнюю панель
  const fits = (d, cz) => {
    camera.position.copy(center).setZ(cz).addScaledVector(dir, d);
    camera.lookAt(0, 0, cz);
    camera.updateMatrixWorld();
    let minY = 9;
    let maxY = -9;
    for (const p of pts) {
      const v = p.clone().project(camera);
      if (Math.abs(v.x) > 0.95) return { ok: false };
      minY = Math.min(minY, v.y);
      maxY = Math.max(maxY, v.y);
    }
    return { ok: maxY < topLimit && minY > -0.96, minY, maxY };
  };
  let cz = center.z;
  let lo = 5;
  let hi = 200;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    const r = fits(mid, cz);
    if (r.ok) hi = mid;
    else lo = mid;
    // подтянуть кадр так, чтобы сцена делила свободное место поровну
    if (r.minY !== undefined) {
      const off = (r.maxY + r.minY) / 2 - (topLimit - 0.96) / 2;
      cz -= off * 0.6;
    }
  }
  fits(hi, cz);
  camBase.copy(camera.position);
  camTarget.set(0, 0, cz);
}
addEventListener('resize', () => lay && fitCamera());

// ---------- ввод ----------
const v3 = new THREE.Vector3();
function screenOf(x, y, z) {
  v3.set(x, y, z).project(camera);
  return { x: (v3.x * 0.5 + 0.5) * innerWidth, y: (-v3.y * 0.5 + 0.5) * innerHeight, front: v3.z < 1 };
}

renderer.domElement.addEventListener('pointerdown', (e) => {
  unlockAudio();
  if (!sim || sim.over || paused || introT < introEnd) return;
  if (tryCatchBoost(e.clientX, e.clientY)) return;
  const radius = Math.max(34, Math.min(innerWidth, innerHeight) * 0.07);
  let best = null;
  let bestD = radius;
  for (const v of antVis) {
    if (!sim.canTap(v.a)) continue;
    const p = screenOf(v.x, 0.5, v.z);
    const d = Math.hypot(p.x - e.clientX, p.y - e.clientY);
    if (d < bestD) {
      bestD = d;
      best = v;
    }
  }
  if (!best) return;
  const res = sim.tap(best.a);
  best.squash = 1;
  if (res === 'ok') {
    if (tutorial === 'tap') {
      tutorial = '';
      firstTime('tapAnt');
      hand(null);
      coach('Он заберёт <b>крайние кубики своего цвета</b> в каждом ряду, мимо которого идёт', 5);
    }
    firstTapDone = true;
    levelTaps++;
    sfx.launch();
    buzz(10);
  } else {
    best.shakeT = 0.35;
    sfx.deny();
    buzz([20, 40, 20]);
    ui.trailSign.classList.remove('flash');
    void ui.trailSign.offsetWidth;
    ui.trailSign.classList.add('flash');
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
  ui.sound.setAttribute('aria-pressed', String(!isMuted()));
});
ui.home.addEventListener('click', () => {
  unlockAudio();
  sfx.tap();
  showMap();
});
ui.playBtn.addEventListener('click', () => {
  unlockAudio();
  sfx.tap();
  hideMap();
  loadLevel(progress.level);
});

// ---------- события логики ----------
const _bp = new THREE.Vector3();
function antBackPos(v) {
  if (v.m.sprite) {
    v.m.grains[0].getWorldPosition(_bp);
    return { x: _bp.x, y: _bp.y, z: _bp.z };
  }
  const h = v.head;
  return { x: v.x - Math.sin(h) * 0.42, y: v.y + 0.85, z: v.z - Math.cos(h) * 0.42 };
}

function handleEvents() {
  for (const ev of sim.events) {
    if (ev.type === 'grab') {
      const cv = cubeVis[ev.cube.id];
      cv.mode = 'fly';
      cv.t = 0;
      cv.sx = cv.x;
      cv.sz = cv.z;
      cv.ant = antVis[ev.ant.id];
      const av = cv.ant;
      const dist = Math.hypot(cv.x - av.x, cv.z - av.z);
      cv.dur = 0.2 + dist * 0.025;
      flyers.push(cv);
      beam(av.x, av.z, cv.x, cv.z, PALETTE[ev.cube.color].hex);
      burst(cv.x, 0.5, cv.z, PALETTE[ev.cube.color].hex, 4, 0.55);
      if (fx) {
        glow(cv.x, 0.7, cv.z, 0xffffff, 1.7, 0.28);
        if (rnd() < 0.35) stars(cv.x, 0.8, cv.z, 0xffffff, 1, 0.5);
      }
    } else if (ev.type === 'slide') {
      for (const mv of ev.moves) {
        const cv = cubeVis[mv.id];
        cv.fromZ = cv.z;
        cv.toZ = lay.rowZ(mv.to);
        cv.t = 0;
        cv.slideDur = 0.16 + (mv.to - mv.from) * 0.04;
      }
    } else if (ev.type === 'home') {
      const v = antVis[ev.ant.id];
      v.homeX = v.x;
      v.homeZ = v.z;
      // муравей собрал всё: надпись, золотые искры, кольцо
      floatText(v.x, v.z, 'Готово!', 'done');
      ring(v.x, v.z, 0xffd23f, 3.2, 0.45);
      if (fx) {
        rays(v.x, v.z, 0x9a7414, 5.5, 0.9);
        glow(v.x, 1, v.z, 0x8a7a3a, 3.5, 0.5);
        stars(v.x, 1.2, v.z, 0xffd23f, 12, 1);
      }
    } else if (ev.type === 'lap') {
      sfx.slot();
      if (levelIdx === 0 && firstTime('slotHint')) coach('Не всё собрал? Муравей ждёт в лунке. <b>Нажми на него</b>, и он пойдёт ещё круг', 5);
    } else if (ev.type === 'win') {
      overTimer = 1.6;
      shake = 0.4;
      floatText(0, 0, 'Ура!', 'win');
      sfx.win();
      buzz([30, 60, 30, 60, 60]);
      winRain = 2.4;
      if (fx) {
        rays(0, 0, 0x7a5a18, lay.W * 1.6, 2.6); // аддитивно: тёмный цвет = мягкие лучи
        glow(0, 1, 0, 0x4a3a18, lay.W * 1.1, 0.8);
        stars(0, 1.5, 0, 0xffe066, 40, 1.8);
      }
    } else if (ev.type === 'lose') {
      overTimer = 1.1;
      shake = 1.2;
      sfx.lose();
      buzz([80, 60, 80]);
      if (ev.ant) antVis[ev.ant.id].shakeT = 1;
    } else if (ev.type === 'finale') {
      // осталось мало муравьёв: они сами выбегают и носятся вдвое быстрее, уровень не тянется
      floatText(0, -lay.hz * 0.15, 'Финишный рывок!', 'boost');
      sfx.tier(1);
      buzz([20, 40, 20, 40, 30]);
      shake = Math.max(shake, 0.3);
      if (fx) glow(0, 1, 0, 0x5a4a10, lay.W, 0.5);
      if (firstTime('finale')) coach('Последние муравьи <b>бегут сами</b> и вдвое быстрее', 3.5);
    } else if (ev.type === 'boost') {
      const B = BOOSTS[ev.kind];
      floatText(0, -lay.hz * 0.2, B.name, 'boost');
      sfx.home();
      buzz([15, 30, 15]);
      shake = Math.max(shake, 0.25);
      if (fx) {
        rays(0, 0, 0x5a4a10, lay.W * 1.2, 1.2);
        glow(0, 1, 0, 0x6a5a20, lay.W * 0.9, 0.5);
      }
    } else if (ev.type === 'launch') {
      const v = antVis[ev.ant.id];
      burst(v.x, 0.2, v.z, 0xb07a45, 8, 0.6);
      ring(v.x, v.z, 0xfff4dc, 2.2, 0.3);
    }
  }
  sim.events.length = 0;
}

let barFly = 0;
function flyToBar(x, z, hex) {
  if (reduceMotion || ++barFly % 2) return; // каждый второй кубик, чтобы не мельтешило
  const from = screenOf(x, 0.5, z);
  const ico = document.querySelector('.bar-ico').getBoundingClientRect();
  const el = document.createElement('div');
  el.className = 'sugar-fly';
  el.style.background = `#${hex.toString(16).padStart(6, '0')}`;
  document.body.appendChild(el);
  const tx = ico.left + ico.width / 2;
  const ty = ico.top + ico.height / 2;
  const midX = (from.x + tx) / 2 + (rnd() - 0.5) * 120;
  const midY = Math.min(from.y, ty) - 40;
  const anim = el.animate(
    [
      { transform: `translate(${from.x}px, ${from.y}px) scale(1)` },
      { transform: `translate(${midX}px, ${midY}px) scale(1.2)`, offset: 0.45 },
      { transform: `translate(${tx}px, ${ty}px) scale(0.5)` },
    ],
    { duration: 520, easing: 'cubic-bezier(0.5, 0, 0.75, 0)' },
  );
  anim.onfinish = () => {
    el.remove();
    ui.bar.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.06)' }, { transform: 'scale(1)' }], { duration: 160, easing: 'ease-out' });
  };
}

// ---------- комбо: кубики подряд без паузы, у всех муравьёв вместе ----------
const TIERS = [
  { n: 6, word: 'Отлично!', hex: 0x7fe05a, cls: 't1' },
  { n: 12, word: 'Супер!', hex: 0x3fd0ff, cls: 't2' },
  { n: 20, word: 'Мега!', hex: 0xff7ad9, cls: 't3' },
  { n: 30, word: 'Невероятно!', hex: 0xffd23f, cls: 't4' },
];
let streak = 0;
let streakT = 0;
let tierIdx = -1;
const streakEl = document.createElement('div');
streakEl.className = 'streak';
streakEl.hidden = true;
streakEl.innerHTML = '<b></b><span>комбо</span>';
document.body.appendChild(streakEl);
const flashEl = document.createElement('div');
flashEl.className = 'combo-flash';
document.body.appendChild(flashEl);

function addStreak(b, hex) {
  streak++;
  streakT = 1.0; // секунда на следующий кубик, иначе комбо сгорает
  if (streak >= 3) {
    streakEl.hidden = false;
    if (hintTimer > 0) {
      hintTimer = 0;
      ui.hint.hidden = true; // счётчик комбо важнее подсказки
    }
    streakEl.firstChild.textContent = `x${streak}`;
    streakEl.dataset.tier = tierIdx >= 0 ? TIERS[tierIdx].cls : '';
    if (!reduceMotion) streakEl.animate([{ scale: 1.35 }, { scale: 1 }], { duration: 160, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' });
  }
  // каждые 5 подряд - мелкий салют у муравья
  if (streak % 5 === 0 && fx) stars(b.x, b.y, b.z, hex, 6, 0.7);
  const next = TIERS.findLastIndex((t) => streak >= t.n);
  const repeat = streak >= 40 && streak % 10 === 0; // после «Невероятно!» каждые 10 ещё раз
  if (next > tierIdx || repeat) {
    tierIdx = next;
    const T = TIERS[next];
    document.querySelectorAll('.float.tier').forEach((e) => e.remove()); // новое слово сменяет старое
    floatText(0, -lay.hz * 0.15, T.word, `tier ${T.cls}`);
    sfx.tier(next);
    buzz([10, 30, 10, 30, 20]);
    shake = Math.max(shake, 0.25 + next * 0.12);
    ring(b.x, b.z, T.hex, 4 + next, 0.45);
    if (fx) {
      glow(b.x, b.y, b.z, T.hex, 3 + next, 0.4);
      stars(b.x, b.y + 0.5, b.z, T.hex, 10 + next * 6, 1 + next * 0.15);
      rays(b.x, b.z, new THREE.Color(T.hex).multiplyScalar(0.45).getHex(), 4 + next * 1.5, 0.8);
      if (next >= 2) for (let i = 0; i < 18 + next * 8; i++) {
        const a = rnd() * 6.283;
        const sp = 4 + rnd() * 6;
        fx.confetti.spawn({ x: b.x, y: 2, z: b.z, vx: Math.cos(a) * sp, vz: Math.sin(a) * sp, vy: 6 + rnd() * 4, gravity: 12, drag: 1.5, life: 1.4, size: 0.5, vrot: 4, flutter: 1, color: [T.hex, 0xffffff, 0xffd23f][i % 3], floor: 0.1 });
      }
    }
    if (!reduceMotion) {
      flashEl.style.setProperty('--c', `#${T.hex.toString(16).padStart(6, '0')}`);
      flashEl.animate([{ opacity: 0.7 }, { opacity: 0 }], { duration: 500, easing: 'ease-out' });
    }
  }
}

function updateStreak(dt) {
  if (streakT > 0) {
    streakT -= dt;
    streakEl.style.setProperty('--left', Math.max(0, streakT).toFixed(3));
    if (streakT <= 0) {
      streak = 0;
      tierIdx = -1;
      streakEl.hidden = true;
    }
  }
}

function updateBar() {
  const total = sim.cubes.length;
  const done = total - sim.left;
  ui.barFill.style.transform = `scaleX(${done / total})`;
  ui.barText.textContent = `${sim.left}`;
}

const ease = {
  outCubic: (t) => 1 - Math.pow(1 - t, 3),
  outBack: (t) => {
    const c = 1.9;
    return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2);
  },
};
const angLerp = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;

// ---------- кадр ----------
const tmpC = new THREE.Color();
let colorDirty = false;
let targetSet = new Set();
function updateCubes(dt) {
  const colors = new Set();
  for (const a of sim.ants) if (a.state === 'trail' || a.state === 'enter') colors.add(a.color);
  targetSet = sim.over ? new Set() : sim.targets(colors);
  colorDirty = false;
  for (let i = 0; i < cubeVis.length; i++) {
    const cv = cubeVis[i];
    if (cv.mode === 'gone') {
      tmpO.scale.setScalar(0);
    } else if (cv.mode === 'fly') {
      cv.t += dt;
      const u = Math.min(1, cv.t / cv.dur);
      const b = antBackPos(cv.ant);
      const e = ease.outCubic(u);
      const x = cv.sx + (b.x - cv.sx) * e;
      const z = cv.sz + (b.z - cv.sz) * e;
      const y = 0.34 + (b.y - 0.34) * u + Math.sin(u * Math.PI) * 0.9; // низко, вдоль луча: видно, откуда кубик
      tmpO.position.set(x, y, z);
      tmpO.rotation.set(cubeLine.visible ? u * 5 : 0, u * 7, 0);
      cv.trail = (cv.trail || 0) + dt;
      if (fx && cv.trail > 0.016) {
        cv.trail = 0;
        glow(x, y - 0.1, z, cv.hex, 0.75, 0.22);
      }
      const pop = u < 0.15 ? 1 + (u / 0.15) * 0.25 : 1.25 - (u - 0.15) * 1.1;
      tmpO.scale.setScalar(Math.max(0.25, pop));
      if (u >= 1) {
        cv.mode = 'gone';
        const v = cv.ant;
        v.squash = 1;
        v.comboT = 0.6;
        v.combo++;
        sfx.pick(v.combo);
        ring(b.x, b.z, PALETTE[v.a.color].hex, 1.4, 0.3);
        addStreak(b, PALETTE[v.a.color].hex);
        buzz(streak >= 12 ? 12 : streak >= 6 ? 9 : 6);
        burst(b.x, b.y, b.z, PALETTE[v.a.color].hex, 3, 0.45);
        if (fx) glow(b.x, b.y, b.z, PALETTE[v.a.color].hex, 1.5, 0.25);
        flyToBar(b.x, b.z, PALETTE[v.a.color].hex);
        updateBar();
      }
    } else {
      if (cv.t < 1) {
        cv.t = Math.min(1, cv.t + dt / (cv.slideDur || 0.2));
        cv.z = cv.fromZ + (cv.toZ - cv.fromZ) * ease.outBack(cv.t);
        if (cv.t >= 1 && Math.random() < 0.25) sfx.land();
      }
      let y = 0.34;
      let grow = 1;
      if (!cv.landed) {
        // кубик падает сверху (сверху это читается как уменьшение) и пружинит при касании
        const u = (introT - cv.intro) / INTRO_DROP;
        if (u >= 1) {
          cv.landed = true;
          cv.fromZ = cv.toZ = cv.z;
          cv.t = 0;
          cv.slideDur = 0.2;
          if (Math.random() < 0.12) {
            burst(cv.x, 0.2, cv.z, 0xffe9c4, 3, 0.35);
            sfx.land();
          }
        } else {
          y = 0.34 + 7 * Math.pow(1 - Math.max(0, u), 2);
          grow = u <= 0 ? 0 : Math.min(1, u * 4);
        }
      }
      const sq = cv.t < 1 ? 1 - Math.sin(cv.t * Math.PI) * 0.12 : 1;
      // кубики, которые муравьи на тропе могут забрать, мерцают
      const lit = targetSet.has(i);
      const pulse = lit ? 0.5 + 0.5 * Math.sin(elapsed * 9 - (cv.x + cv.z) * 0.25) : 0;
      if (lit || cv.lit) {
        tmpC.setHex(cv.hex).multiplyScalar(1 + pulse * 0.35);
        cubeMesh.setColorAt(i, tmpC);
        colorDirty = true;
        cv.lit = lit;
      }
      const pop = 1 + pulse * 0.07;
      tmpO.position.set(cv.x, y + pulse * 0.15, cv.z);
      tmpO.rotation.set(0, 0, 0);
      tmpO.scale.set((1 + (1 - sq) * 0.6) * grow * pop, sq * grow, (1 - (1 - sq) * 0.8) * grow * pop);
    }
    tmpO.updateMatrix();
    cubeMesh.setMatrixAt(i, tmpO.matrix);
  }
  cubeMesh.instanceMatrix.needsUpdate = true;
  if (colorDirty) cubeMesh.instanceColor.needsUpdate = true;
}

// Луч: муравей тянется по ряду к кубику своего цвета.
const beams = [];
const beamTex = (() => {
  const c = document.createElement('canvas');
  c.width = 32;
  c.height = 128;
  const g = c.getContext('2d');
  const gx = g.createLinearGradient(0, 0, 32, 0);
  gx.addColorStop(0, 'rgba(255,255,255,0)');
  gx.addColorStop(0.5, 'rgba(255,255,255,1)');
  gx.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gx;
  g.fillRect(0, 0, 32, 128);
  g.globalCompositeOperation = 'destination-in';
  const gy = g.createLinearGradient(0, 0, 0, 128);
  gy.addColorStop(0, 'rgba(0,0,0,0.2)');
  gy.addColorStop(0.15, 'rgba(0,0,0,1)');
  gy.addColorStop(0.85, 'rgba(0,0,0,1)');
  gy.addColorStop(1, 'rgba(0,0,0,0.2)');
  g.fillStyle = gy;
  g.fillRect(0, 0, 32, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
})();
function beam(ax, az, bx, bz, hex) {
  let b = beams.find((q) => q.life <= 0);
  if (!b) {
    if (beams.length > 16) return;
    const g = new THREE.PlaneGeometry(1, 1);
    g.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: beamTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    m.renderOrder = 30;
    scene.add(m);
    b = { m, life: 0 };
    beams.push(b);
  }
  const len = Math.hypot(bx - ax, bz - az);
  b.m.position.set((ax + bx) / 2, 0.5, (az + bz) / 2);
  b.m.rotation.y = Math.atan2(bx - ax, bz - az);
  b.m.scale.set(0.9, 1, len + 0.6);
  b.hex = hex;
  b.m.visible = true;
  b.life = b.max = 0.32;
}
function updateBeams(dt) {
  for (const b of beams) {
    if (b.life <= 0) continue;
    b.life -= dt;
    const k = Math.max(0, b.life / b.max);
    b.m.material.color.setHex(b.hex).multiplyScalar(1.6 * k);
    b.m.scale.x = 0.9 * (0.4 + 0.6 * k);
    if (b.life <= 0) b.m.visible = false;
  }
}

let unitPx = 30;
function updateAnts(dt, time) {
  const o = screenOf(0, 0, 0);
  unitPx = Math.abs(o.y - screenOf(0, 0, -1).y);
  const tunnelCount = lay.tunnels.map(() => 0);
  for (const v of antVis) {
    const a = v.a;
    const m = v.m;
    let tx = v.x;
    let tz = v.z;
    let ty = 0;
    let moving = false;
    let face = v.head;
    let visible = true;
    v.grow = 1;
    if (a.state === 'queue' && v.out < 1) {
      // ещё в муравейнике: выползает из норы, когда подходит его очередь
      const k = sim.tunnels[a.tunnel].indexOf(a);
      tunnelCount[a.tunnel]++;
      const q = sim.queuePos(a.tunnel, Math.min(k, lay.queueShow));
      const h = holes[a.tunnel] || q;
      if (k < lay.queueShow && v.spawnAt === undefined) v.spawnAt = introT;
      if (v.spawnAt === undefined || introT < v.spawnAt) {
        visible = false;
        tx = h.x;
        tz = h.z;
      } else {
        if (!v.popped) {
          v.popped = true;
          dust(h.x, h.z, 0xc98a45, 6, 0.5);
          hillPulse = 1;
          if (firstTapDone || introT > 0.3) sfx.land();
        }
        const d = Math.max(0.5, Math.hypot(q.x - h.x, q.z - h.z));
        v.out = Math.min(1, v.out + (dt * EMERGE_SPEED) / d);
        const p = walkPoint([h, q], v.out);
        tx = p.x;
        tz = p.z;
        face = v.out < 1 ? Math.atan2(p.dx, p.dz) : Math.PI;
        moving = v.out < 1;
        const since = introT - v.spawnAt;
        v.grow = Math.min(1, 0.25 + since / 0.22);
        ty = 0.33 * v.out;
        if (v.out >= 1) {
          v.qk = k;
          v.squash = 1;
        }
      }
    } else if (a.state === 'queue') {
      const k = sim.tunnels[a.tunnel].indexOf(a);
      tunnelCount[a.tunnel]++;
      const q = sim.queuePos(a.tunnel, Math.min(k, lay.queueShow));
      visible = k < lay.queueShow;
      if (v.qk !== undefined && k < v.qk) v.hopT = 0.3; // очередь сдвинулась: маленький прыжок
      v.qk = k;
      tx = v.x + (q.x - v.x) * Math.min(1, dt * 10);
      tz = v.z + (q.z - v.z) * Math.min(1, dt * 10);
      moving = Math.abs(q.z - v.z) > 0.03;
      ty = 0.33;
      face = Math.PI;
      if (k === 0 && !sim.over) ty += Math.abs(Math.sin(time * 4 + a.tunnel)) * 0.08;
    } else if (a.state === 'enter' || a.state === 'toSlot') {
      // идёт по дорожке шагом, а не прыгает
      const u = Math.min(1, a.t / a.dur);
      const p = walkPoint(a.path, u);
      tx = p.x;
      tz = p.z;
      face = u < 1 ? Math.atan2(p.dx, p.dz) : Math.PI / 2;
      moving = u < 1;
      if (moving) {
        v.printAcc += Math.hypot(tx - v.x, tz - v.z);
        if (v.printAcc > 0.22) {
          v.printAcc = 0;
          v.printSide *= -1;
          stampPrint(tx, tz, p.dx, p.dz, v.printSide);
        }
      }
    } else if (a.state === 'trail') {
      const p = lay.pointAt(a.s);
      tx = p.x;
      tz = p.z;
      face = Math.atan2(p.dx, p.dz);
      moving = true;
      v.printAcc += Math.hypot(tx - v.x, tz - v.z);
      if (v.printAcc > 0.22) {
        v.printAcc = 0;
        v.printSide *= -1;
        stampPrint(tx, tz, p.dx, p.dz, v.printSide);
      }
    } else if (a.state === 'slot') {
      const s = lay.slots[a.slot];
      tx = s.x;
      tz = s.z;
      face = angLerp(v.head, Math.PI, Math.min(1, dt * 8));
      ty = 0.02;
    } else if (a.state === 'stuck') {
      face = v.head;
    } else if (a.state === 'home') {
      // собрал всё: радостный прыжок и бегом с сахаром домой, в нору муравейника
      if (!v.homePath) {
        v.puffed = true;
        sfx.home();
        burst(v.x, 0.2, v.z, 0x9c6a3a, 10, 0.6);
        const L = lay.L;
        const s = ((a.s % L) + L) % L;
        v.homeFwd = s > L / 2; // к выходу с тропы - короткой стороной
        v.homeS = s;
        v.homeTrail = v.homeFwd ? L - s : s;
        const side = v.homeFwd ? -1 : 1; // обходит очередь сбоку, не по головам
        const h = holes[side < 0 ? 0 : 2] || lay.junction;
        const qz = lay.tunnels[0].z;
        const sideX = side * (Math.abs(lay.tunnels[0].x) + 2.4);
        v.homePath = [lay.entry, lay.junction, { x: sideX, z: qz + 0.4 }, { x: sideX, z: h.z }, h];
        v.homeLen = 0;
        for (let i = 1; i < v.homePath.length; i++) v.homeLen += Math.hypot(v.homePath[i].x - v.homePath[i - 1].x, v.homePath[i].z - v.homePath[i - 1].z);
        v.homeD = 0;
        v.homeHop = 0.3;
      }
      if (v.homeHop > 0) {
        v.homeHop -= dt;
        ty = Math.sin((1 - Math.max(0, v.homeHop) / 0.3) * Math.PI) * 0.8;
      } else if (!v.delivered) {
        v.homeD += dt * sim.speed * 2.2;
        let p;
        if (v.homeD < v.homeTrail) {
          const tp = lay.pointAt(v.homeFwd ? v.homeS + v.homeD : v.homeS - v.homeD);
          p = v.homeFwd ? tp : { x: tp.x, z: tp.z, dx: -tp.dx, dz: -tp.dz };
        } else {
          const u = (v.homeD - v.homeTrail) / v.homeLen;
          p = walkPoint(v.homePath, Math.min(1, u));
          if (u >= 1) {
            v.delivered = true;
            v.diveT = 0;
            // сахар доставлен: муравейник подпрыгивает, крошки и искры из норы
            hillPulse = 1;
            sfx.deliver();
            buzz(8);
            const hex = PALETTE[a.color].hex;
            burst(p.x, 0.6, p.z, hex, 10, 0.7);
            dust(p.x, p.z, 0xc98a45, 5, 0.5);
            ring(p.x, p.z, hex, 2.6, 0.35);
            if (fx) {
              glow(p.x, 0.8, p.z, hex, 2.4, 0.3);
              stars(p.x, 1, p.z, 0xffe066, 6, 0.8);
            }
          }
        }
        tx = p.x;
        tz = p.z;
        face = Math.atan2(p.dx, p.dz);
        moving = true;
        v.printAcc += Math.hypot(tx - v.x, tz - v.z);
        if (v.printAcc > 0.22) {
          v.printAcc = 0;
          v.printSide *= -1;
          stampPrint(tx, tz, p.dx, p.dz, v.printSide);
        }
      } else {
        // ныряет в нору
        v.diveT += dt;
        v.grow = Math.max(0, 1 - v.diveT / 0.22);
        visible = v.diveT < 0.22;
      }
    }
    if (!visible && a.state === 'home') v.gone = true;
    if (v.hopT > 0) {
      v.hopT -= dt;
      ty += Math.sin((1 - v.hopT / 0.3) * Math.PI) * 0.45;
    }
    if (sim.over === 'win' && a.state !== 'home') ty += Math.abs(Math.sin(time * 9 + a.id)) * 0.6;
    if (v.prevState === 'toSlot' && a.state === 'slot') {
      v.squash = 1;
      ring(tx, tz, 0xc98a45, 2.4, 0.35);
      burst(tx, 0.2, tz, 0xc98a45, 8, 0.5);
    }
    v.prevState = a.state;
    v.x = tx;
    v.z = tz;
    v.y = ty;
    v.head = a.state === 'trail' || moving ? angLerp(v.head, face, Math.min(1, dt * 22)) : angLerp(v.head, face, Math.min(1, dt * 14));
    if (a.state === 'trail' && sim.boosts.turbo > 0 && fx && rnd() < dt * 14) dust(tx, tz, 0xc98a45, 1, 0.4);

    // сжатие от пойманного кубика и дрожь отказа
    v.squash = Math.max(0, v.squash - dt * 6);
    v.comboT -= dt;
    if (v.comboT <= 0) v.combo = 0;
    let shx = 0;
    if (v.shakeT > 0) {
      v.shakeT -= dt;
      shx = Math.sin(v.shakeT * 70) * 0.12 * Math.min(1, v.shakeT * 4);
    }
    m.root.visible = visible && !v.gone;
    m.root.position.set(v.x + shx, Math.max(0, v.y) + ANT_LIFT, v.z);
    // сверху высоту не видно, поэтому прыжок читается как рост, а нырок как уменьшение
    m.root.scale.setScalar((m.sprite ? SCALE : ANT_SCALE) * Math.max(0.05, 1 + v.y * 0.28) * v.grow);
    if (m.sprite) {
      // нарисованный муравей не вращается целиком: профиль влево или вправо и наклон головы
      m.root.rotation.y = 0;
      const still = a.state === 'queue' || a.state === 'slot';
      m.aim(still ? 1 : Math.sin(v.head), still ? 0 : Math.cos(v.head), dt);
      m.setOrder(v.z);
    } else m.root.rotation.y = v.head;
    const sq = v.squash;
    m.bodyG.scale.set(1 + sq * 0.18, 1 - sq * 0.22, 1 + sq * 0.1);

    // походка
    if (moving) v.phase += dt * (a.state === 'home' ? 34 : a.state === 'trail' ? 26 : 18);
    for (const leg of m.legs) {
      const sw = moving ? Math.sin(v.phase + leg.phase) : 0;
      leg.hip.rotation.y = sw * 0.45;
      leg.hip.rotation.z = moving ? Math.max(0, Math.cos(v.phase + leg.phase)) * 0.25 * Math.sign(leg.hip.position.x) : 0;
    }
    m.head.rotation.z = moving ? Math.sin(v.phase * 0.5) * 0.06 : Math.sin(time * 2 + a.id) * 0.05;
    if (m.sprite) m.walk(v.phase, moving, time + a.id * 1.3);
    else m.bodyG.position.y = moving ? Math.abs(Math.sin(v.phase)) * 0.04 : 0;

    // кучка сахара растёт по мере сбора
    const filled = a.cap0 ? (a.cap0 - a.cap) / a.cap0 : 0;
    // на концепте один кубик своего цвета виден сразу: это «паспорт» муравья
    const show = a.cap0 - a.cap === 0 ? 0 : Math.ceil(filled * m.grains.length);
    m.grains.forEach((g, i) => (g.visible = i < show && visible));

    // число над головой
    const lab = v.label;
    const showLab = visible && !v.gone && a.state !== 'home' && a.cap > 0;
    if (showLab) {
      const k = -ANT_SCALE * 0.48; // число на коричневой голове, цветное брюшко остаётся открытым
      const off = m.sprite ? m.headOffset().multiplyScalar(SCALE) : { x: -Math.sin(v.head) * k, z: -Math.cos(v.head) * k };
      const p = TILT ? screenOf(v.x + off.x, v.y + ANT_LIFT - off.z * Math.sin(TILT), v.z + off.z * Math.cos(TILT)) : screenOf(v.x + off.x, v.y, v.z + off.z);
      lab.style.translate = `${p.x.toFixed(1)}px ${p.y.toFixed(1)}px`; // translate отдельно: подскок (scale) не сдвигает число
      if (v.lastCap !== a.cap) {
        lab.textContent = a.cap;
        if (v.lastCap > 0) {
          lab.classList.remove('bump');
          void lab.offsetWidth;
          lab.classList.add('bump');
        }
        v.lastCap = a.cap;
      }
      lab.classList.toggle('ready', sim.canTap(a));
    }
    lab.hidden = !showLab;
  }
  // сколько ещё ждёт в каждом ходе
  lay.tunnels.forEach((t, i) => {
    const more = tunnelCount[i] - lay.queueShow;
    const e = ui.tunnelMore[i];
    e.hidden = more <= 0;
    if (more > 0) {
      const p = screenOf(t.x, 0.4, t.z + lay.queueShow * lay.queueStep - 0.2);
      e.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px) translate(-50%, -50%)`;
      e.textContent = `+${more}`;
    }
  });
  // табличка загрузки тропы
  const ls = lay.slots[lay.slots.length - 1];
  const p = screenOf(ls.x + 2.1, 0.2, ls.z);
  ui.trailSign.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px) translate(-50%, -50%)`;
  const on = sim.onTrail();
  ui.trailSign.textContent = `${on}/${TRAIL_MAX}`;
  ui.trailSign.classList.toggle('full', on >= TRAIL_MAX);
}

// ---------- бусты на бабочках ----------
const BOOSTS = {
  magnet: { name: 'Магнит!', wing: '#ffd23f', spot: '#ff4d6d', icon: '<path d="M6 3v9a6 6 0 0012 0V3h-4.5v9a1.5 1.5 0 01-3 0V3z" fill="#e8344a"/><path d="M6 3h4.5v3H6zM13.5 3H18v3h-4.5z" fill="#f4efe6"/>', hint: 'Муравьи видят свой цвет сквозь чужие кубики' },
  turbo: { name: 'Турбо!', wing: '#7cf2ff', spot: '#ffffff', icon: '<path d="M13 2L5 13.5h6L10 22l9-12h-6.5z" fill="#ffd23f"/>', hint: 'Муравьи бегают почти вдвое быстрее' },
};
let boostFly = null;
let boostTimer = 7;
let levelTaps = 0;
let hintTimer = 0;
let boostHintShown = false;
const flyTex = {};
const boostHud = document.createElement('div');
boostHud.className = 'boosts';
document.body.appendChild(boostHud);
const boostPills = Object.fromEntries(
  Object.entries(BOOSTS).map(([k, B]) => {
    const el = document.createElement('div');
    el.className = 'boost-pill';
    el.hidden = true;
    el.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${B.icon}</svg><span>${B.name.replace('!', '')}</span><i></i>`;
    boostHud.appendChild(el);
    return [k, el];
  }),
);

function showHint(text, sec) {
  coach(text, sec);
}

function spawnBoostFly() {
  const kind = rnd() < 0.5 ? 'magnet' : 'turbo';
  const B = BOOSTS[kind];
  const geo = new THREE.PlaneGeometry(1, 1);
  geo.rotateX(-Math.PI / 2);
  const mk = (tex, opts) => {
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, ...opts }));
    scene.add(m);
    return m;
  };
  const aura = mk(FX.glow, { blending: THREE.AdditiveBlending, color: new THREE.Color(B.wing).multiplyScalar(1.4) });
  aura.renderOrder = 71;
  const m = mk((flyTex[kind] ||= butterflyTex(B.wing, B.spot)));
  m.renderOrder = 72;
  const sh = mk(FX.dust, { color: 0x2a1505, opacity: 0.28 });
  sh.renderOrder = 6;
  const badge = document.createElement('div');
  badge.className = 'boost-badge';
  badge.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${B.icon}</svg>`;
  ui.labels.appendChild(badge);
  const dir = rnd() < 0.5 ? 1 : -1;
  const X = lay.hx + lay.m + 3;
  boostFly = { kind, m, aura, sh, badge, t: 0, life: 10, dir, X, z0: -lay.hz * 0.6 + rnd() * lay.hz * 1.2, seed: rnd() * 6, x: -dir * X, z: 0, gone: false };
  if (!boostHintShown) {
    boostHintShown = true;
    showHint('Лови бабочку: она даёт буст!', 4);
  }
}

function removeBoostFly() {
  const f = boostFly;
  scene.remove(f.m, f.aura, f.sh);
  f.m.material.dispose();
  f.aura.material.dispose();
  f.sh.material.dispose();
  f.badge.remove();
  boostFly = null;
  boostTimer = 16 + rnd() * 8;
}

function updateBoostFly(dt) {
  if (!boostFly) {
    if (levelTaps > 0 && !sim.over && sim.left > 8) {
      boostTimer -= dt;
      if (boostTimer <= 0) spawnBoostFly();
    }
    return;
  }
  const f = boostFly;
  if (f.gone || sim.over) return removeBoostFly();
  f.t += dt;
  const u = f.t / f.life;
  if (u >= 1) return removeBoostFly();
  // медленно перелетает поле зигзагом, зависая над сахаром
  const k = u * 1.0 + Math.sin(u * Math.PI * 4) * 0.04;
  f.x = -f.dir * f.X + f.dir * 2 * f.X * k;
  f.z = f.z0 + Math.sin(f.t * 1.3 + f.seed) * 3;
  const flap = reduceMotion ? 1 : 0.35 + 0.65 * Math.abs(Math.sin(f.t * 14));
  const bob = 1 + Math.sin(f.t * 3) * 0.06;
  const head = Math.atan2(-f.dir, -Math.cos(f.t * 1.3 + f.seed) * 0.9);
  f.m.position.set(f.x, 5, f.z);
  f.m.rotation.y = head;
  f.m.scale.set(3.2 * flap * bob, 1, 3.2 * bob);
  f.aura.position.set(f.x, 4.9, f.z);
  f.aura.scale.setScalar(5.6 + Math.sin(f.t * 6) * 0.6);
  f.sh.position.set(f.x + 1.4, 0.05, f.z + 1.9);
  f.sh.scale.set(1.8 * flap, 1, 1.1);
  if (fx && rnd() < dt * 18) fx.stars.spawn({ x: f.x + (rnd() - 0.5), y: 4.8, z: f.z + (rnd() - 0.5), vy: -1, life: 0.6, size: 0.45, size1: 0.05, color: 0xffe9a0 });
  const p = screenOf(f.x, 5, f.z);
  f.badge.style.transform = `translate(${p.x.toFixed(1)}px, ${(p.y - unitPx * 2.5).toFixed(1)}px) translate(-50%, -50%)`;
  f.badge.classList.toggle('fade', u > 0.85);
}

function tryCatchBoost(cx, cy) {
  if (!boostFly || boostFly.gone) return false;
  const f = boostFly;
  const p = screenOf(f.x, 5, f.z);
  const r = Math.max(52, unitPx * 2.6);
  if (Math.hypot(p.x - cx, p.y - cy) > r) return false;
  const kind = f.kind;
  if (firstTime(`boost-${kind}`)) {
    // в первый раз объясняем, игра стоит, буст начнётся после «Понятно!»
    paused = true;
    popup({ icon: kind, ribbon: 'Новая фишка!', title: BOOSTS[kind].name.replace('!', ''), text: BOOSTS[kind].hint, buttons: [{ label: 'Понятно!', value: 1 }] }).then(() => {
      paused = false;
      sim.boost(kind);
    });
  } else {
    sim.boost(kind);
    showHint(BOOSTS[kind].hint, 3);
  }
  ring(f.x, f.z, 0xffe066, 5, 0.45);
  if (fx) {
    glow(f.x, 5, f.z, 0xffffff, 5, 0.4);
    stars(f.x, 5, f.z, 0xffe066, 18, 1.2);
  }
  f.gone = true;
  return true;
}

function updateBoostHud() {
  document.body.classList.toggle('has-boost', sim.boosts.magnet > 0 || sim.boosts.turbo > 0);
  for (const [k, el] of Object.entries(boostPills)) {
    const left = sim.boosts[k];
    el.hidden = !(left > 0);
    if (left > 0) el.lastElementChild.style.transform = `scaleX(${(left / BOOST_TIME).toFixed(3)})`;
  }
}

async function showModal() {
  hideCoach();
  hand(null);
  if (sim.over === 'win') {
    // звёзды: чем меньше лунок пришлось занять, тем лучше
    const stars = sim.maxSlots <= 1 ? 3 : sim.maxSlots <= 3 ? 2 : 1;
    const reward = 30 + stars * 10;
    const first = progress.level <= levelIdx;
    progress.level = Math.max(progress.level, levelIdx + 1);
    progress.stars[levelIdx] = Math.max(progress.stars[levelIdx] || 0, stars);
    progress.sugar += reward;
    save();
    const starsHtml = `<div class="stars">${[0, 1, 2].map((i) => `<span class="${i < stars ? 'on' : ''}">★</span>`).join('')}</div>`;
    const rewardHtml = `<div class="pop-reward"><i class="pop-rays"></i>${ICONS.sugar}<b>+${reward}</b></div><p class="pop-note">сахаринок на стройку города</p>`;
    await popup({
      icon: '',
      ribbon: `Уровень ${levelIdx + 1} пройден!`,
      html: starsHtml + rewardHtml,
      buttons: [{ label: first ? 'Строить город' : 'Дальше', value: 1 }],
      kind: 'win',
    });
    showMap(true);
  } else {
    const v = await popup({
      icon: 'slots',
      title: 'Лунки забиты',
      text: 'Муравью с сахаром некуда встать. Пускай на тропу тех, чей цвет сейчас открыт.',
      buttons: [
        { label: 'Ещё раз', value: 'again' },
        { label: 'На карту', value: 'map' },
      ],
      kind: 'lose',
    });
    if (v === 'again') loadLevel(levelIdx);
    else showMap();
  }
}

// ---------- карта: город и уровни ----------
let city = null;
let mapOpen = false;
function renderLevelRow() {
  const cur = progress.level;
  const from = Math.max(0, cur - 1);
  ui.levelRow.innerHTML = '';
  for (let i = from; i < from + 4; i++) {
    const el = document.createElement('div');
    el.className = `lvl-node ${i < cur ? 'done' : i === cur ? 'cur' : 'next'}`;
    const st = progress.stars[i] || 0;
    el.innerHTML = `<b>${i + 1}</b>${i < cur ? `<span>${'★'.repeat(st)}</span>` : ''}`;
    ui.levelRow.appendChild(el);
  }
  ui.playBtn.textContent = `Играть · ${cur + 1}`;
}
function setSugarText(n) {
  ui.sugarCount.textContent = n;
  ui.cityCap.textContent = `построено ${Math.min(n, CITY_SIZE)} из ${CITY_SIZE} кубиков`;
}
function showMap(afterWin = false) {
  mapOpen = true;
  hideCoach();
  hand(null);
  ui.map.hidden = false;
  document.body.classList.add('on-map');
  if (!city) city = new City(document.getElementById('city'));
  city.resize();
  renderLevelRow();
  const from = Math.min(progress.built, progress.sugar);
  city.set(from, progress.level);
  setSugarText(from);
  if (progress.sugar > progress.built) {
    // новые сахаринки падают в город по одному кубику
    ui.playBtn.disabled = true;
    let n = from;
    const dur = city.build(progress.sugar, () => {
      n++;
      setSugarText(n);
      if (n % 3 === 0) buzz(5);
      if (n % 2 === 0) sfx.land();
    });
    progress.built = progress.sugar;
    save();
    setTimeout(() => {
      ui.playBtn.disabled = false;
      ui.playBtn.focus();
      if (progress.sugar >= CITY_SIZE && firstTime('cityDone')) popup({ icon: 'sugar', ribbon: 'Город построен!', text: 'Муравьи довольны. Новые кварталы скоро.' });
    }, dur * 1000 + 200);
  } else ui.playBtn.focus();
  if (!afterWin && progress.level === 0 && firstTime('mapIntro'))
    coach('Привет! Я Мура. Собирай сахар на уровнях, а из него мы построим <b>муравьиный город</b>', 6);
}
function hideMap() {
  mapOpen = false;
  ui.map.hidden = true;
  document.body.classList.remove('on-map');
  hideCoach();
}
addEventListener('resize', () => mapOpen && city && city.resize());

// ---------- обучение на первом уровне ----------
let tutorial = '';
let paused = false;
function updateTutorial() {
  if (tutorial !== 'tap' || introT < introEnd || sim.over) return hand(null);
  // рука над муравьём, чей цвет сейчас открыт
  const exp = sim.exposure();
  let best = null;
  for (const t of sim.tunnels) if (t[0] && (!best || (exp[t[0].color] || 0) > (exp[best.color] || 0))) best = t[0];
  if (!best) return hand(null);
  const v = antVis[best.id];
  const p = screenOf(v.x, 0.5, v.z);
  hand(p.x, p.y);
  coach('Нажми на муравья: он побежит за сахаром <b>своего цвета</b>');
}

const STEP = 1 / 60;
let acc = 0;
let last = performance.now();
let elapsed = 0;
function frame(dt) {
  acc += dt;
  let n = 0;
  while (acc >= STEP && n < 8) {
    sim.step(STEP);
    acc -= STEP;
    n++;
  }
  handleEvents();
  elapsed += dt;
  introT += dt;
  updateTutorial();
  updateRings(dt);
  if (sim.over === 'lose') {
    const k = 0.5 + 0.5 * Math.sin(elapsed * 14);
    slotMeshes.forEach((h) => h.material.color.setRGB(1, 0.55 + 0.45 * (1 - k), 0.55 + 0.45 * (1 - k)));
  } else slotMeshes.forEach((h) => h.material.color.setRGB(1, 1, 1));
  updateCubes(dt);
  updateBeams(dt);
  updateStreak(dt);
  if (hillMesh) {
    hillPulse = Math.max(0, hillPulse - dt * 5);
    const k = 1 + Math.sin(hillPulse * Math.PI) * 0.06;
    hillMesh.scale.set(k, 1, 2 - k);
  }
  updateChevrons(elapsed);
  updateBoostFly(dt);
  updateBoostHud();
  updateAnts(dt, elapsed);
  updatePools(dt);
  updateSparkles(dt);
  if (fx) {
    if (winRain > 0) {
      winRain -= dt;
      const cols = Object.values(PALETTE).map((p) => p.hex);
      for (let i = 0; i < 3; i++)
        fx.confetti.spawn({
          x: (rnd() - 0.5) * (lay.W + 6),
          y: 9,
          z: -lay.hz - 2 + rnd() * (lay.H + 4),
          vx: (rnd() - 0.5) * 2,
          vz: 1 + rnd(),
          vy: -1,
          gravity: 4,
          drag: 0.6,
          life: 2.4,
          size: 0.55 + rnd() * 0.3,
          vrot: 3 + rnd() * 4,
          flutter: 1,
          color: cols[Math.floor(rnd() * cols.length)],
          floor: 0.1,
        });
    }
    for (const p of Object.values(fx)) p.update(dt);
  }
  if (ambient) ambient.update(dt, elapsed, reduceMotion);
  if (overTimer > 0) {
    overTimer -= dt;
    if (overTimer <= 0) showModal();
  }
  if (shake > 0 && !reduceMotion) {
    shake = Math.max(0, shake - dt * 3);
    camera.position.copy(camBase).add(new THREE.Vector3((Math.random() - 0.5) * shake * 0.3, 0, (Math.random() - 0.5) * shake * 0.3));
  } else camera.position.copy(camBase);
  camera.lookAt(camTarget);
  composer.render();
}

function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  updateCoach(dt);
  if (mapOpen) {
    if (city) city.update(dt);
  } else frame(paused ? 0 : dt);
  requestAnimationFrame(loop);
}

loadSprites()
  .catch(() => {}) // без спрайтов остаются 3D-муравьи
  .finally(() => {
    window.__loader?.finish();
    if (IMG['ant-front']) setCoachFace(antTexture(PALETTE.R.hex, 'ant-front').image.toDataURL());
    loadLevel(progress.level);
    showMap();
    requestAnimationFrame(loop);
  });

// Приложение на телефоне: офлайн-кэш в собранной версии, без контекстного меню и двойного зума.
if ('serviceWorker' in navigator && import.meta.env.PROD) navigator.serviceWorker.register('./sw.js').catch(() => {});
addEventListener('contextmenu', (e) => e.preventDefault());
document.addEventListener('dblclick', (e) => e.preventDefault(), { passive: false });

// Ручное управление для проверки (панель браузера может не крутить кадры).
window.__game = {
  get sim() {
    return sim;
  },
  run(seconds, fps = 60) {
    for (let i = 0; i < seconds * fps; i++) frame(1 / fps);
  },
  tapFront(t) {
    const a = sim.tunnels[t][0];
    return a ? sim.tap(a) : 'none';
  },
  tapSlot(i) {
    const a = sim.slots[i];
    return a ? sim.tap(a) : 'none';
  },
  load: loadLevel,
  spawnFly: () => spawnBoostFly(),
  catchFly: () => boostFly && tryCatchBoost(...Object.values(screenOf(boostFly.x, 5, boostFly.z)).slice(0, 2)),
  SLOTS,
};
