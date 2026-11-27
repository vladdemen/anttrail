import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

// Муравей по концепту: тёмно-коричневые голова, грудь и лапки, цветное глянцевое брюшко,
// большие глаза спереди на голове (видны сверху), кубики мармелада на спине.
const sphere = new THREE.SphereGeometry(1, 28, 18);
const legGeo = new THREE.CapsuleGeometry(0.075, 1, 4, 8);
legGeo.translate(0, 0.5, 0);
const BROWN = 0x5a2d1a;
const brown = new THREE.MeshStandardMaterial({ color: BROWN, roughness: 0.28, metalness: 0, emissive: 0x2a1208, emissiveIntensity: 0.4 });
const eyeMat = new THREE.MeshStandardMaterial({ color: 0xfffaf0, roughness: 0.2 });
const pupilMat = new THREE.MeshStandardMaterial({ color: 0x2a1408, roughness: 0.1 });
const shineMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
const cheekMat = new THREE.MeshBasicMaterial({ color: 0xff8f9c, transparent: true, opacity: 0.8 });
const glossBrown = new THREE.MeshBasicMaterial({ color: 0xb97a5a });
const lineMat = new THREE.MeshBasicMaterial({ color: 0x24120a, side: THREE.BackSide });
const hitMat = new THREE.MeshBasicMaterial({ visible: false });
const cubeGeo = new RoundedBoxGeometry(0.44, 0.36, 0.44, 2, 0.08);
const cubeLineGeo = new RoundedBoxGeometry(0.5, 0.42, 0.5, 2, 0.1);

function part(geo, mat, sx, sy, sz, x, y, z, outline = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.scale.set(sx, sy, sz);
  m.position.set(x, y, z);
  m.castShadow = true;
  if (outline) {
    const o = new THREE.Mesh(geo, lineMat);
    o.scale.setScalar(1 + outline);
    m.add(o);
  }
  return m;
}

function segment(a, b) {
  const m = new THREE.Mesh(legGeo, brown);
  const d = new THREE.Vector3().subVectors(b, a);
  m.position.copy(a);
  m.scale.set(1, d.length(), 1);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  m.castShadow = true;
  return m;
}

export function makeAnt(hex, sugarMat) {
  const color = new THREE.Color(hex);
  const light = color.clone().lerp(new THREE.Color(0xffffff), 0.6);
  const body = new THREE.MeshStandardMaterial({ color, roughness: 0.22, metalness: 0, emissive: color, emissiveIntensity: 0.18 });
  const gloss = new THREE.MeshBasicMaterial({ color: light });

  const root = new THREE.Group();
  const bodyG = new THREE.Group();
  root.add(bodyG);

  // брюшко: главное цветное пятно, по нему ребёнок узнаёт цвет муравья
  bodyG.add(part(sphere, body, 0.46, 0.38, 0.54, 0, 0.48, -0.56, 0.07));
  bodyG.add(part(sphere, gloss, 0.14, 0.05, 0.2, -0.17, 0.82, -0.48));
  bodyG.add(part(sphere, gloss, 0.05, 0.03, 0.05, -0.06, 0.86, -0.72));
  // грудь
  bodyG.add(part(sphere, brown, 0.22, 0.2, 0.26, 0, 0.5, -0.02, 0.1));

  const head = new THREE.Group();
  head.position.set(0, 0.58, 0.46);
  bodyG.add(head);
  head.add(part(sphere, brown, 0.38, 0.33, 0.36, 0, 0, 0, 0.07));
  head.add(part(sphere, glossBrown, 0.1, 0.04, 0.1, -0.18, 0.3, -0.06));
  for (const s of [-1, 1]) {
    // глаза сидят спереди и чуть сверху: их видно и с камеры, и сбоку
    head.add(part(sphere, eyeMat, 0.16, 0.16, 0.12, s * 0.16, 0.13, 0.25, 0.1));
    head.add(part(sphere, pupilMat, 0.1, 0.11, 0.06, s * 0.16, 0.16, 0.34));
    head.add(part(sphere, shineMat, 0.035, 0.035, 0.02, s * 0.16 - 0.04, 0.22, 0.38));
    head.add(part(sphere, shineMat, 0.018, 0.018, 0.01, s * 0.16 + 0.03, 0.11, 0.38));
    head.add(part(sphere, cheekMat, 0.08, 0.04, 0.05, s * 0.29, -0.02, 0.24));
    const curve = new THREE.CubicBezierCurve3(
      new THREE.Vector3(s * 0.12, 0.27, 0.06),
      new THREE.Vector3(s * 0.16, 0.6, 0.1),
      new THREE.Vector3(s * 0.34, 0.55, 0.42),
      new THREE.Vector3(s * 0.34, 0.4, 0.52),
    );
    const ant = new THREE.Mesh(new THREE.TubeGeometry(curve, 14, 0.045, 8), brown);
    ant.castShadow = true;
    head.add(ant);
    head.add(part(sphere, body, 0.1, 0.1, 0.1, s * 0.34, 0.4, 0.54, 0.15));
  }

  // лапки «колбасками» с круглыми ступнями, как на концепте
  const legs = [];
  const hipsZ = [0.12, -0.02, -0.16];
  for (let i = 0; i < 3; i++)
    for (const s of [-1, 1]) {
      const hip = new THREE.Group();
      hip.position.set(s * 0.15, 0.44, hipsZ[i]);
      const spread = (1 - i) * 0.42;
      const knee = new THREE.Vector3(s * 0.42, 0.18, spread * 0.55);
      const foot = new THREE.Vector3(s * 0.58, -0.38, spread);
      hip.add(segment(new THREE.Vector3(), knee));
      hip.add(segment(knee, foot));
      hip.add(part(sphere, brown, 0.1, 0.1, 0.1, knee.x, knee.y, knee.z));
      hip.add(part(sphere, brown, 0.13, 0.09, 0.15, foot.x, foot.y + 0.02, foot.z + 0.03));
      bodyG.add(hip);
      legs.push({ hip, phase: (i + (s > 0 ? 1 : 0)) % 2 === 0 ? 0 : Math.PI });
    }

  // груз: до двух мармеладных кубиков на спине
  const pile = new THREE.Group();
  pile.position.set(0, 0.9, -0.34);
  bodyG.add(pile);
  const grains = [];
  [
    [0, 0, 0, 0.2],
    [0.02, 0.34, -0.03, -0.25],
  ].forEach(([x, y, z, r]) => {
    const g = new THREE.Mesh(cubeGeo, sugarMat(hex));
    g.position.set(x, y, z);
    g.rotation.y = r;
    g.castShadow = true;
    g.visible = false;
    g.add(new THREE.Mesh(cubeLineGeo, lineMat));
    pile.add(g);
    grains.push(g);
  });

  const hit = new THREE.Mesh(new THREE.SphereGeometry(0.95, 8, 6), hitMat);
  hit.position.y = 0.5;
  root.add(hit);

  return { root, bodyG, head, legs, grains, body, limb: brown, hit };
}
