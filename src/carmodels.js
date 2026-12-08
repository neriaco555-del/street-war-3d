import * as THREE from 'three';
import { merge, M, tapered, cylY, cylZ, cylX } from './geom.js';
import { assets } from './assets.js';

const PAINT = (color) => new THREE.MeshPhysicalMaterial({
  color, metalness: 0.7, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 1.4,
});
const TRIM = new THREE.MeshStandardMaterial({ color: 0x121417, metalness: 0.5, roughness: 0.6 });
const RUBBER = new THREE.MeshStandardMaterial({ color: 0x0b0c0e, roughness: 0.95, metalness: 0.05 });
const RIM = new THREE.MeshPhysicalMaterial({ color: 0xbcc2cc, metalness: 1, roughness: 0.22, envMapIntensity: 1.6 });
const GLASS = new THREE.MeshPhysicalMaterial({
  color: 0x0a1822, metalness: 1, roughness: 0.03, envMapIntensity: 2.0,
});
const CHROME = new THREE.MeshPhysicalMaterial({ color: 0xdfe4ea, metalness: 1, roughness: 0.1, envMapIntensity: 1.8 });
const PLATE = new THREE.MeshStandardMaterial({ color: 0xe8e6dd, roughness: 0.5, metalness: 0.1 });

const HEAD_MAT = () => new THREE.MeshBasicMaterial({ color: 0xfff2cf, toneMapped: false });
const TAIL_MAT = () => new THREE.MeshBasicMaterial({ color: 0xff2a1a, toneMapped: false });

// Profile of the body in the side view, then extruded across the width and
// bevelled, which is what gives the shell its rounded shoulders.
function bodyGeometry(t) {
  const halfL = t.L / 2;
  const belt = t.belt;
  const s = new THREE.Shape();
  const r = 0.14;
  s.moveTo(-halfL, 0.34);
  s.lineTo(-halfL, belt * 0.72);
  s.quadraticCurveTo(-halfL - 0.02, belt * 0.95, -halfL + r, belt);
  s.lineTo(halfL - r * 1.6, belt);
  s.quadraticCurveTo(halfL + 0.02, belt * 0.97, halfL, belt * 0.74);
  s.lineTo(halfL, 0.34);
  s.lineTo(-halfL, 0.34);

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: t.W, bevelEnabled: true, bevelSize: 0.055, bevelThickness: 0.05,
    bevelSegments: 3, curveSegments: 6, steps: 1,
  });
  geo.translate(0, 0, -t.W / 2);
  geo.rotateY(-Math.PI / 2); // shape X -> car length (Z), extrusion -> width (X)

  // plan-view taper: nose and tail pull in a little
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const z = p.getZ(i);
    const k = Math.min(1, Math.abs(z) / (halfL * 0.72));
    p.setX(i, p.getX(i) * (1 - 0.1 * k * k));
  }
  geo.computeVertexNormals();
  return geo;
}

function cabinShape(t) {
  const L = t.L;
  const belt = t.belt;
  const roof = t.roofY;
  const front = t.cabinFront * L;
  const rear = t.cabinRear * L;
  const frontTop = t.cabinFrontTop * L;
  const rearTop = t.cabinRearTop * L;
  const s = new THREE.Shape();
  s.moveTo(rear, belt);
  s.lineTo(rearTop, roof - 0.02);
  s.quadraticCurveTo(rearTop + 0.06, roof, rearTop + 0.2, roof);
  s.lineTo(frontTop - 0.2, roof);
  s.quadraticCurveTo(frontTop - 0.06, roof, frontTop, roof - 0.02);
  s.lineTo(front, belt);
  s.lineTo(rear, belt);
  return s;
}

function extrude(shape, width, opts = {}) {
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: width, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04,
    bevelSegments: 2, curveSegments: 6, steps: 1, ...opts,
  });
  geo.translate(0, 0, -width / 2);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function makeWheel(r, width) {
  const g = new THREE.Group();
  const tire = merge([
    { geo: cylX(r, width, 20) },
    { geo: cylX(r * 0.74, width * 1.02, 18) },
  ]);
  const tireMesh = new THREE.Mesh(tire, RUBBER);

  const spokes = [];
  for (let i = 0; i < 5; i++) {
    spokes.push({ geo: new THREE.BoxGeometry(width * 0.88, r * 1.05, 0.06), matrix: M(0, 0, 0, (i / 5) * Math.PI * 2) });
  }
  const rimGeo = merge([
    { geo: cylX(r * 0.64, width * 0.8, 18) },
    { geo: cylX(r * 0.18, width * 0.98, 10) },
    { geo: cylX(r * 0.68, width * 0.1, 16), matrix: M(0, 0, 0) },
    ...spokes,
  ]);
  const rimMesh = new THREE.Mesh(rimGeo, RIM);
  tireMesh.castShadow = true;
  g.add(tireMesh, rimMesh);
  return g;
}

const TYPES = {
  sedan: {
    L: 4.42, W: 1.84, wheelR: 0.33, wheelW: 0.23, base: 2.66, belt: 0.96, roofY: 1.45,
    cabinFront: 0.21, cabinRear: -0.3, cabinFrontTop: 0.06, cabinRearTop: -0.2,
    hp: 320, maxSpeed: 31, name: 'סדאן',
    mass: 1450, maxForce: 7800, topSpeed: 45, drag: 0.42, a: 1.28, b: 1.38,
  },
  sports: {
    L: 4.2, W: 1.95, wheelR: 0.36, wheelW: 0.3, base: 2.5, belt: 0.86, roofY: 1.24,
    cabinFront: 0.2, cabinRear: -0.3, cabinFrontTop: 0.03, cabinRearTop: -0.2,
    hp: 260, maxSpeed: 42, name: 'ספורט',
    mass: 1330, maxForce: 11500, topSpeed: 58, drag: 0.36, a: 1.2, b: 1.26,
  },
  suv: {
    L: 4.78, W: 2.02, wheelR: 0.42, wheelW: 0.29, base: 2.86, belt: 1.14, roofY: 1.86,
    cabinFront: 0.23, cabinRear: -0.4, cabinFrontTop: 0.12, cabinRearTop: -0.36,
    hp: 430, maxSpeed: 26, name: 'SUV',
    mass: 2100, maxForce: 9200, topSpeed: 41, drag: 0.58, a: 1.34, b: 1.5,
  },
  van: {
    L: 5.1, W: 2.04, wheelR: 0.39, wheelW: 0.27, base: 3.1, belt: 1.2, roofY: 2.02,
    cabinFront: 0.26, cabinRear: -0.46, cabinFrontTop: 0.2, cabinRearTop: -0.44,
    hp: 470, maxSpeed: 23, name: 'ואן',
    mass: 2350, maxForce: 8200, topSpeed: 37, drag: 0.66, a: 1.5, b: 1.6,
  },
  compact: {
    L: 4.02, W: 1.78, wheelR: 0.31, wheelW: 0.22, base: 2.5, belt: 0.94, roofY: 1.5,
    hp: 240, maxSpeed: 29, name: 'קומפקט',
    mass: 1150, maxForce: 6200, topSpeed: 41, drag: 0.4, a: 1.2, b: 1.3,
  },
  coupe: {
    L: 4.45, W: 1.86, wheelR: 0.33, wheelW: 0.26, base: 2.7, belt: 0.9, roofY: 1.32,
    hp: 300, maxSpeed: 35, name: 'קופה',
    mass: 1350, maxForce: 9800, topSpeed: 52, drag: 0.36, a: 1.22, b: 1.28,
  },
  hatchback: {
    L: 4.05, W: 1.8, wheelR: 0.32, wheelW: 0.23, base: 2.55, belt: 0.96, roofY: 1.52,
    hp: 250, maxSpeed: 28, name: 'הצ\'בק',
    mass: 1250, maxForce: 6400, topSpeed: 42, drag: 0.42, a: 1.2, b: 1.3,
  },
  offroad: {
    L: 4.62, W: 2.0, wheelR: 0.44, wheelW: 0.31, base: 2.8, belt: 1.2, roofY: 1.95,
    cabinFront: 0.24, cabinRear: -0.42, cabinFrontTop: 0.14, cabinRearTop: -0.38,
    hp: 400, maxSpeed: 26, name: 'שטח',
    mass: 2050, maxForce: 10200, topSpeed: 40, drag: 0.62, a: 1.36, b: 1.5,
  },
  pickup: {
    L: 5.3, W: 2.05, wheelR: 0.42, wheelW: 0.3, base: 3.3, belt: 1.16, roofY: 1.85,
    cabinFront: 0.24, cabinRear: -0.44, cabinFrontTop: 0.15, cabinRearTop: -0.4,
    hp: 420, maxSpeed: 27, name: 'טנדר',
    mass: 2250, maxForce: 10800, topSpeed: 44, drag: 0.6, a: 1.4, b: 1.55,
  },
  wagon: {
    L: 4.8, W: 1.86, wheelR: 0.33, wheelW: 0.24, base: 2.85, belt: 0.98, roofY: 1.5,
    cabinFront: 0.22, cabinRear: -0.34, cabinFrontTop: 0.08, cabinRearTop: -0.26,
    hp: 320, maxSpeed: 31, name: 'סטיישן',
    mass: 1550, maxForce: 7600, topSpeed: 46, drag: 0.44, a: 1.28, b: 1.4,
  },
  police: {
    L: 4.56, W: 1.88, wheelR: 0.34, wheelW: 0.25, base: 2.72, belt: 0.98, roofY: 1.47,
    cabinFront: 0.21, cabinRear: -0.3, cabinFrontTop: 0.06, cabinRearTop: -0.2,
    hp: 380, maxSpeed: 36, name: 'ניידת',
    mass: 1620, maxForce: 9800, topSpeed: 49, drag: 0.44, a: 1.3, b: 1.38,
  },
};

// Ready-made sports car (three.js Ferrari sample, MIT) fitted into the same rig.
// The GLB is ~360k triangles, so only a couple of them live in the world at once.
const glbCars = new Set();
let MAX_GLB_CARS = 2;
export function setFerrariBudget(n) { MAX_GLB_CARS = Math.max(0, n | 0); }
function glbBudgetFree() {
  for (const r of glbCars) if (!r.parent && !r.userData.keepAlive) glbCars.delete(r);
  return glbCars.size < MAX_GLB_CARS;
}

function buildFerrari(t) {
  const root = new THREE.Group();
  const chassis = new THREE.Group();
  root.add(chassis);
  const model = assets.models.ferrari.clone(true);
  glbCars.add(root);

  const box = new THREE.Box3().setFromObject(model);
  const size = box.getSize(new THREE.Vector3());
  const len = Math.max(size.z, size.x) || 4.4;
  const s = t.L / len;
  model.scale.setScalar(s);
  model.position.set(
    -((box.min.x + box.max.x) / 2) * s,
    -box.min.y * s,
    -((box.min.z + box.max.z) / 2) * s
  );
  chassis.add(model);

  let hit = null;
  let tailMat = null;
  model.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = true;
    o.receiveShadow = true;
    const n = o.geometry.attributes.position.count;
    if (!hit || n > hit.geometry.attributes.position.count) hit = o;
    const m = o.material;
    if (m && /lights_red/i.test(m.name || '')) tailMat = m;
  });

  return {
    root, chassis, wheels: [], type: 'sports',
    lights: { head: null, tail: tailMat || null, bar: null },
    stats: t,
    hitMesh: hit,
    halfExtents: new THREE.Vector3(t.W / 2, 1.2, t.L / 2),
    glb: true,
  };
}

// Downloaded Sketchfab bodies (CC-BY 4.0). One GLB holds ten car bodies plus wheels:
// sedan / sport / SUV / minivan, 3-5k triangles each, with their own PBR textures.
//
// Fits a downloaded node into the rig: the source sits under a chain of scaled parents,
// so that chain is carried over as a raw matrix (decomposing it drops the shear and
// stretches the model), then the whole thing is scaled to the rig's length.
function fitNode(node, targetLen) {
  node.updateWorldMatrix(true, false);
  const clone = node.clone(true);

  const carry = new THREE.Group();
  carry.matrixAutoUpdate = false;
  if (node.parent) carry.matrix.copy(node.parent.matrixWorld);
  carry.add(clone);

  // rotation lives inside the sizer so the per-axis fit below maps to the right axes
  const rotator = new THREE.Group();
  rotator.add(carry);
  const sizer = new THREE.Group();
  sizer.add(rotator);

  let box = new THREE.Box3().setFromObject(sizer);
  let size = box.getSize(new THREE.Vector3());
  if (size.x > size.z) {
    rotator.rotation.y = Math.PI / 2;
    box = new THREE.Box3().setFromObject(sizer);
    size = box.getSize(new THREE.Vector3());
  }
  // fit each axis to the rig: some bodies in the pack carry a non-uniform parent
  // scale, and a uniform factor would leave them stretched.
  const target = typeof targetLen === 'object' ? targetLen : { L: targetLen };
  sizer.scale.set(
    (target.W || size.x * (target.L / size.z)) / Math.max(size.x, 1e-6),
    (target.H || size.y * (target.L / size.z)) / Math.max(size.y, 1e-6),
    target.L / Math.max(size.z, 1e-6)
  );
  sizer.updateMatrixWorld(true);

  box = new THREE.Box3().setFromObject(sizer);
  const c = box.getCenter(new THREE.Vector3());
  sizer.position.set(-c.x, -box.min.y, -c.z);
  return sizer;
}

// Four spinning wheels taken from the downloaded pack, sized and placed against the
// fitted body so they always sit under the arches instead of floating beside it.
function packWheels(srcWheel, root, body, t) {
  const wheels = [];
  if (!srcWheel) return wheels;
  const box = new THREE.Box3().setFromObject(body);
  const size = box.getSize(new THREE.Vector3());
  const halfW = size.x / 2;
  const halfL = size.z / 2;
  const r = t.wheelR;

  srcWheel.updateWorldMatrix(true, false);
  for (const [sx, sz] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) {
    const holder = new THREE.Group();
    const mesh = srcWheel.clone(true);
    mesh.applyMatrix4(srcWheel.matrixWorld);
    holder.add(mesh);

    let b = new THREE.Box3().setFromObject(mesh);
    const d = b.getSize(new THREE.Vector3());
    const k = (2 * r) / Math.max(d.x, d.y, d.z, 1e-6);
    mesh.scale.multiplyScalar(k);
    b = new THREE.Box3().setFromObject(mesh);
    const c = b.getCenter(new THREE.Vector3());
    mesh.position.sub(c);

    mesh.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    holder.position.set(sx * (halfW - r * 0.34), r, sz * Math.min(halfL * 0.74, t.base / 2));
    root.add(holder);
    wheels.push(holder);
  }
  return wheels;
}

function findWheelSource(scope) {
  let found = null;
  (scope || assets.models.carPack).traverse((o) => {
    if (found || !o.name) return;
    if (/^Wheel/i.test(o.name) && (o.isMesh || o.children.some((k) => k.isMesh))) found = o;
  });
  return found;
}

function dressMaterials(obj, color, opts = {}) {
  let hit = null;
  let tail = null;
  obj.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = true;
    o.receiveShadow = true;
    if (!hit || o.geometry.attributes.position.count > hit.geometry.attributes.position.count) hit = o;
    const m = o.material;
    if (!m) return;
    // clones share materials with the source GLB, so fork before tinting
    const mat = m.clone();
    o.material = mat;
    mat.envMapIntensity = 1.0;
    mat.userData.hdriScaled = true; // keep the tuned values; the global probe dimming skips them
    const n = (mat.name || '').toLowerCase();
    if (n.includes('body') && opts.paint) {
      // the pack bakes its own paint colour into the texture; a solid tint plus the
      // probe reads far better at night than multiplying a dark map by a dark colour
      mat.map = null;
      mat.color = new THREE.Color(color);
      mat.roughness = 0.3;
      mat.metalness = 0.55;
      mat.envMapIntensity = 1.35;
      if ('clearcoat' in mat) {
        mat.clearcoat = 0.8;
        mat.clearcoatRoughness = 0.12;
      }
      mat.needsUpdate = true;
    }
    if (n.includes('glass')) {
      mat.transparent = true;
      mat.opacity = 0.55;
      mat.roughness = 0.06;
      mat.depthWrite = false;
    }
    if (n.includes('optic')) tail = mat;
  });
  return { hit, tail };
}

const PACK_BODIES = {
  sedan: 'Sedan_Body', sports: 'Sport_body', suv: 'SUV_Body', van: 'minivan_body',
  compact: 'Compact_Body', coupe: 'Coupe_Body', hatchback: 'Hatchback_Body',
  offroad: 'Offroad_Body', pickup: 'Pickup_Body', wagon: 'Wagon_Body',
};

function buildPackCar(t, type, color) {
  const src = assets.models.carPack;
  const bodyName = PACK_BODIES[type];
  if (!src || !bodyName) return null;
  const node = src.getObjectByName(bodyName);
  if (!node) return null;

  const root = new THREE.Group();
  const chassis = new THREE.Group();
  root.add(chassis);
  const body = fitNode(node, { L: t.L, W: t.W, H: t.roofY });
  chassis.add(body);

  const { hit, tail } = dressMaterials(body, color, { paint: true });
  const halfW = t.W / 2;
  const wheels = packWheels(findWheelSource(src), root, body, t);

  return {
    root, chassis, wheels, type,
    lights: { head: null, tail, bar: null },
    stats: t,
    hitMesh: hit,
    halfExtents: new THREE.Vector3(halfW, t.roofY + 0.2, t.L / 2),
    glb: true,
  };
}

function buildCopCruiser(t, color) {
  const src = assets.models.copCar;
  if (!src) return null;
  const root = new THREE.Group();
  const chassis = new THREE.Group();
  root.add(chassis);
  const body = fitNode(src, { L: t.L, W: t.W, H: t.roofY });
  chassis.add(body);

  const { hit, tail } = dressMaterials(body, color, { paint: false });

  // roof light bar, since the downloaded cruiser ships without one
  const barR = new THREE.MeshStandardMaterial({ color: 0x25040a, emissive: 0xff2a34, emissiveIntensity: 1.6 });
  const barB = new THREE.MeshStandardMaterial({ color: 0x04102a, emissive: 0x2f7bff, emissiveIntensity: 1.6 });
  const roofY = new THREE.Box3().setFromObject(body).max.y;
  for (const [sx, mat] of [[-0.34, barR], [0.34, barB]]) {
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.14, 0.26), mat);
    lamp.position.set(sx, roofY + 0.1, -0.1);
    chassis.add(lamp);
  }

  const halfW = t.W / 2;
  const wheels = packWheels(findWheelSource(body) || findWheelSource(assets.models.carPack), root, body, t);

  return {
    root, chassis, wheels, type: 'police',
    lights: { head: null, tail, bar: { red: barR, blue: barB } },
    stats: t,
    hitMesh: hit,
    halfExtents: new THREE.Vector3(halfW, t.roofY + 0.2, t.L / 2),
    glb: true,
  };
}

export function buildCarModel(type, color) {
  const t = TYPES[type] || TYPES.sedan;
  if (type === 'police' && assets.models.copCar) {
    const cop = buildCopCruiser(t, color);
    if (cop) return cop;
  }
  if (type === 'sports' && assets.models.ferrari && glbBudgetFree()) return buildFerrari(t);
  if (assets.models.carPack) {
    const pack = buildPackCar(t, type, color);
    if (pack) return pack;
  }
  const { L, W } = t;
  const belt = t.belt;
  const halfL = L / 2;
  const halfW = W / 2;
  const root = new THREE.Group();
  const chassis = new THREE.Group();
  root.add(chassis);

  const paintMat = PAINT(color);
  const paint = [];
  const trim = [];
  const glass = [];

  // ---- shell
  paint.push({ geo: bodyGeometry(t) });

  // ---- greenhouse
  const cabW = W * 0.9;
  glass.push({ geo: extrude(cabinShape(t), cabW * 0.98) });
  // roof panel sits over the glass
  const roofLen = (t.cabinFrontTop - t.cabinRearTop) * L;
  const roofZ = ((t.cabinFrontTop + t.cabinRearTop) / 2) * L;
  paint.push({
    geo: tapered(cabW * 0.94, 0.06, roofLen + 0.16, cabW * 0.9, roofLen + 0.1),
    matrix: M(0, t.roofY + 0.02, roofZ),
  });
  // pillars
  for (const sx of [-1, 1]) {
    paint.push({
      geo: new THREE.BoxGeometry(0.055, t.roofY - belt + 0.04, 0.12),
      matrix: M(sx * cabW * 0.46, (belt + t.roofY) / 2, t.cabinFront * L + 0.02, 0.1, 0, -0.05 * sx),
    });
    paint.push({
      geo: new THREE.BoxGeometry(0.055, t.roofY - belt + 0.04, 0.11),
      matrix: M(sx * cabW * 0.46, (belt + t.roofY) / 2, t.cabinRear * L - 0.02, -0.12, 0, -0.05 * sx),
    });
  }

  // ---- bumpers, skirts, arches
  trim.push({ geo: new THREE.BoxGeometry(W * 0.94, 0.26, 0.22), matrix: M(0, 0.44, halfL - 0.03) });
  trim.push({ geo: new THREE.BoxGeometry(W * 0.94, 0.26, 0.22), matrix: M(0, 0.44, -halfL + 0.03) });
  trim.push({ geo: new THREE.BoxGeometry(W * 0.97, 0.11, L * 0.6), matrix: M(0, 0.3, 0) });
  for (const sx of [-1, 1]) {
    trim.push({ geo: new THREE.BoxGeometry(0.05, 0.14, L * 0.62), matrix: M(sx * halfW * 0.99, 0.36, 0) });
    for (const sz of [-1, 1]) {
      const arch = new THREE.TorusGeometry(t.wheelR + 0.04, 0.055, 6, 16, Math.PI);
      trim.push({ geo: arch, matrix: M(sx * (halfW - 0.03), t.wheelR, sz * t.base / 2, 0, Math.PI / 2, 0) });
    }
  }

  // ---- grille + intakes
  trim.push({ geo: new THREE.BoxGeometry(W * 0.52, 0.17, 0.05), matrix: M(0, belt * 0.66, halfL + 0.005) });
  for (let i = -2; i <= 2; i++) {
    trim.push({ geo: new THREE.BoxGeometry(0.035, 0.15, 0.06), matrix: M(i * W * 0.1, belt * 0.66, halfL + 0.015) });
  }
  trim.push({ geo: new THREE.BoxGeometry(W * 0.34, 0.1, 0.05), matrix: M(0, 0.52, halfL + 0.005) });

  // ---- lights
  const headMat = HEAD_MAT();
  const tailMat = TAIL_MAT();
  const lights = { head: headMat, tail: tailMat, bar: null };

  const headGeo = merge([
    { geo: new THREE.BoxGeometry(W * 0.2, 0.1, 0.06), matrix: M(-W * 0.31, belt * 0.84, halfL - 0.01) },
    { geo: new THREE.BoxGeometry(W * 0.2, 0.1, 0.06), matrix: M(W * 0.31, belt * 0.84, halfL - 0.01) },
  ]);
  const tailGeo = merge([
    { geo: new THREE.BoxGeometry(W * 0.22, 0.09, 0.06), matrix: M(-W * 0.3, belt * 0.82, -halfL + 0.01) },
    { geo: new THREE.BoxGeometry(W * 0.22, 0.09, 0.06), matrix: M(W * 0.3, belt * 0.82, -halfL + 0.01) },
  ]);
  // dark bezels around the lenses
  trim.push({ geo: new THREE.BoxGeometry(W * 0.24, 0.14, 0.05), matrix: M(-W * 0.31, belt * 0.84, halfL - 0.035) });
  trim.push({ geo: new THREE.BoxGeometry(W * 0.24, 0.14, 0.05), matrix: M(W * 0.31, belt * 0.84, halfL - 0.035) });
  trim.push({ geo: new THREE.BoxGeometry(W * 0.26, 0.13, 0.05), matrix: M(-W * 0.3, belt * 0.82, -halfL + 0.035) });
  trim.push({ geo: new THREE.BoxGeometry(W * 0.26, 0.13, 0.05), matrix: M(W * 0.3, belt * 0.82, -halfL + 0.035) });

  const headMesh = new THREE.Mesh(headGeo, headMat);
  const tailMesh = new THREE.Mesh(tailGeo, tailMat);

  // ---- plates, mirrors, handles, exhaust
  const plates = merge([
    { geo: new THREE.BoxGeometry(0.34, 0.11, 0.02), matrix: M(0, 0.46, halfL + 0.06) },
    { geo: new THREE.BoxGeometry(0.34, 0.11, 0.02), matrix: M(0, 0.46, -halfL - 0.06) },
  ]);
  trim.push({ geo: new THREE.BoxGeometry(0.38, 0.15, 0.02), matrix: M(0, 0.46, halfL + 0.045) });
  trim.push({ geo: new THREE.BoxGeometry(0.38, 0.15, 0.02), matrix: M(0, 0.46, -halfL - 0.045) });

  for (const sx of [-1, 1]) {
    // mirror: stalk + housing
    trim.push({ geo: new THREE.BoxGeometry(0.14, 0.05, 0.06), matrix: M(sx * (halfW + 0.06), belt + 0.02, t.cabinFront * L - 0.06) });
    trim.push({ geo: new THREE.BoxGeometry(0.09, 0.11, 0.19), matrix: M(sx * (halfW + 0.13), belt + 0.05, t.cabinFront * L - 0.08) });
    // door handles
    trim.push({ geo: new THREE.BoxGeometry(0.03, 0.035, 0.17), matrix: M(sx * (halfW - 0.005), belt - 0.16, 0.1) });
    trim.push({ geo: new THREE.BoxGeometry(0.03, 0.035, 0.17), matrix: M(sx * (halfW - 0.005), belt - 0.16, -0.9) });
    // exhaust
    trim.push({ geo: cylZ(0.055, 0.16, 8), matrix: M(sx * W * 0.26, 0.36, -halfL - 0.02) });
  }

  // side glass trim line
  for (const sx of [-1, 1]) {
    trim.push({ geo: new THREE.BoxGeometry(0.02, 0.03, (t.cabinFront - t.cabinRear) * L * 0.92), matrix: M(sx * cabW * 0.5, belt + 0.02, ((t.cabinFront + t.cabinRear) / 2) * L) });
  }

  // ---- body meshes
  const body = new THREE.Mesh(merge(paint), paintMat);
  const trimMesh = new THREE.Mesh(merge(trim), TRIM);
  const glassMesh = new THREE.Mesh(merge(glass), GLASS);
  const plateMesh = new THREE.Mesh(plates, PLATE);
  body.castShadow = true;
  body.receiveShadow = true;
  trimMesh.castShadow = true;
  glassMesh.castShadow = false;
  chassis.add(body, trimMesh, glassMesh, headMesh, tailMesh, plateMesh);

  // ---- type extras
  if (type === 'sports') {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(W * 0.82, 0.045, 0.3), paintMat);
    wing.position.set(0, belt + 0.14, -halfL * 0.92);
    chassis.add(wing);
    for (const sx of [-1, 1]) {
      const stand = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.16, 0.09), TRIM);
      stand.position.set(sx * W * 0.34, belt + 0.06, -halfL * 0.92);
      chassis.add(stand);
    }
  }
  if (type === 'suv' || type === 'van') {
    for (const sx of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.06, roofLen * 0.95), TRIM);
      rail.position.set(sx * cabW * 0.36, t.roofY + 0.09, roofZ);
      chassis.add(rail);
    }
  }
  if (type === 'police') {
    const barR = new THREE.MeshBasicMaterial({ color: 0xff1020, toneMapped: false });
    const barB = new THREE.MeshBasicMaterial({ color: 0x1040ff, toneMapped: false });
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.06, 0.22), TRIM);
    base.position.set(0, t.roofY + 0.08, roofZ);
    const red = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.12, 0.18), barR);
    red.position.set(-0.26, t.roofY + 0.16, roofZ);
    const blue = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.12, 0.18), barB);
    blue.position.set(0.26, t.roofY + 0.16, roofZ);
    chassis.add(base, red, blue);
    lights.bar = { red: barR, blue: barB };
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf2f4f7, metalness: 0.25, roughness: 0.45 });
    for (const sx of [-1, 1]) {
      const door = new THREE.Mesh(new THREE.BoxGeometry(0.015, belt * 0.42, L * 0.36), whiteMat);
      door.position.set(sx * (halfW - 0.002), belt * 0.6, 0);
      chassis.add(door);
    }
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(W * 0.5, 0.1, L * 0.9), whiteMat);
    stripe.position.set(0, belt * 0.55, 0);
    stripe.visible = false;
    chassis.add(stripe);
  }

  // ---- wheels
  const wheels = [];
  for (const [sx, sz] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) {
    const w = makeWheel(t.wheelR, t.wheelW);
    w.position.set(sx * (halfW - 0.12), t.wheelR, sz * t.base / 2);
    root.add(w);
    wheels.push(w);
  }

  root.traverse((o) => { if (o.isMesh) o.castShadow = true; });

  return {
    root, chassis, wheels, lights, type,
    stats: t,
    hitMesh: body,
    halfExtents: new THREE.Vector3(halfW, t.roofY + 0.2, halfL),
  };
}

// ---------------------------------------------------------------- helicopter
export function buildHeliModel() {
  const root = new THREE.Group();

  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: 0x2c333b, metalness: 0.8, roughness: 0.26, clearcoat: 0.9, clearcoatRoughness: 0.1,
    envMapIntensity: 1.35,
  });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x14181d, metalness: 0.6, roughness: 0.45 });
  const glassMat = new THREE.MeshPhysicalMaterial({ color: 0x0b2230, metalness: 1, roughness: 0.03, envMapIntensity: 2.0 });
  const accentMat = new THREE.MeshStandardMaterial({ color: 0xff7a2f, metalness: 0.4, roughness: 0.4, emissive: 0xff5a10, emissiveIntensity: 0.85 });

  const body = merge([
    { geo: tapered(1.85, 1.5, 3.5, 1.7, 3.0), matrix: M(0, 0, 0) },
    { geo: tapered(1.62, 0.9, 1.4, 1.2, 0.9, 0.1), matrix: M(0, -0.35, 2.15) },
    { geo: tapered(0.62, 3.4, 0.45, 0.3, 3.0), matrix: M(0, 0.28, -3.35) },
    { geo: new THREE.BoxGeometry(0.16, 1.15, 0.9), matrix: M(0, 0.8, -5.0) },
    { geo: tapered(2.2, 0.1, 0.5, 1.9, 0.42), matrix: M(0, 0.72, -0.4) },
  ]);
  const bodyMesh = new THREE.Mesh(body, bodyMat);

  const glass = merge([
    { geo: tapered(1.45, 0.85, 1.1, 1.15, 0.75, 0.08), matrix: M(0, 0.32, 2.0) },
    { geo: tapered(1.6, 0.55, 1.2, 1.3, 0.9), matrix: M(0, 0.5, 1.35) },
  ]);
  const glassMesh = new THREE.Mesh(glass, glassMat);

  const dark = merge([
    { geo: cylX(0.12, 3.0, 8), matrix: M(-0.95, -1.02, 0.1) },
    { geo: cylX(0.12, 3.0, 8), matrix: M(0.95, -1.02, 0.1) },
    { geo: new THREE.BoxGeometry(0.1, 0.66, 0.1), matrix: M(-0.72, -0.7, 0.95) },
    { geo: new THREE.BoxGeometry(0.1, 0.66, 0.1), matrix: M(0.72, -0.7, 0.95) },
    { geo: new THREE.BoxGeometry(0.1, 0.66, 0.1), matrix: M(-0.72, -0.7, -0.9) },
    { geo: new THREE.BoxGeometry(0.1, 0.66, 0.1), matrix: M(0.72, -0.7, -0.9) },
    { geo: cylY(0.12, 0.55, 8), matrix: M(0, 0.92, 0) },
    { geo: cylZ(0.1, 0.9, 10), matrix: M(0, -0.92, 2.95) },
  ]);
  const darkMesh = new THREE.Mesh(dark, darkMat);

  const accent = merge([
    { geo: new THREE.BoxGeometry(1.9, 0.1, 1.6), matrix: M(0, -0.36, 0.7) },
    { geo: new THREE.BoxGeometry(0.55, 0.12, 0.5), matrix: M(-0.95, -0.1, 1.3) },
    { geo: new THREE.BoxGeometry(0.55, 0.12, 0.5), matrix: M(0.95, -0.1, 1.3) },
  ]);
  const accentMesh = new THREE.Mesh(accent, accentMat);

  root.add(bodyMesh, glassMesh, darkMesh, accentMesh);

  const pods = new THREE.Group();
  for (const sx of [-1, 1]) {
    const pod = new THREE.Mesh(cylZ(0.16, 0.85, 10), darkMat);
    pod.position.set(sx * 1.05, -0.2, 1.15);
    pods.add(pod);
    for (let i = 0; i < 3; i++) {
      const tube = new THREE.Mesh(cylZ(0.045, 0.2, 8), accentMat);
      tube.position.set(sx * 1.05 + (i - 1) * 0.09, -0.2 + 0.09, 1.55);
      pods.add(tube);
    }
  }
  root.add(pods);

  const rotor = new THREE.Group();
  rotor.position.y = 1.18;
  const hub = new THREE.Mesh(cylY(0.16, 0.2, 10), darkMat);
  rotor.add(hub);
  for (let i = 0; i < 4; i++) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.035, 4.7), darkMat);
    blade.position.z = 2.2;
    const arm = new THREE.Group();
    arm.rotation.y = (i / 4) * Math.PI * 2;
    arm.add(blade);
    rotor.add(arm);
  }
  const disc = new THREE.Mesh(
    new THREE.CircleGeometry(4.7, 40),
    new THREE.MeshBasicMaterial({ color: 0x8fa3b8, transparent: true, opacity: 0.07, side: THREE.DoubleSide, depthWrite: false })
  );
  disc.rotation.x = -Math.PI / 2;
  rotor.add(disc);
  root.add(rotor);

  const trotor = new THREE.Group();
  trotor.position.set(0.24, 0.82, -5.05);
  for (let i = 0; i < 2; i++) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.5, 0.16), darkMat);
    b.rotation.x = (i / 2) * Math.PI;
    trotor.add(b);
  }
  root.add(trotor);

  const navRed = new THREE.MeshBasicMaterial({ color: 0xff2010, toneMapped: false });
  const navGreen = new THREE.MeshBasicMaterial({ color: 0x20ff60, toneMapped: false });
  const l1 = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 6), navRed);
  l1.position.set(-0.96, 0.34, 0.2);
  const l2 = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 6), navGreen);
  l2.position.set(0.96, 0.34, 0.2);
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 6), navRed.clone());
  beacon.position.set(0, 1.0, -1.4);
  root.add(l1, l2, beacon);

  root.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });

  return {
    root, rotor, trotor, hitMesh: bodyMesh,
    gunPos: new THREE.Vector3(0, -0.92, 3.4),
    lights: { navRed, navGreen, beacon },
  };
}

export { TYPES as CAR_TYPES };
