import * as THREE from 'three';

export const WEAPONS = [
  {
    id: 'pistol', name: 'M9', he: 'אקדח', mag: 15, reserve: 90, rpm: 420, dmg: 26, head: 2.2,
    pellets: 1, spread: 1.1, adsSpread: 0.35, recoil: 0.9, range: 85, auto: false, reload: 1.15,
    sound: 'pistol', tracer: 0xffe0a8, zoom: 62, ads: [0.0, -0.085, -0.36],
  },
  {
    id: 'smg', name: 'MP5', he: 'תת־מקלע', mag: 30, reserve: 210, rpm: 900, dmg: 18, head: 1.9,
    pellets: 1, spread: 1.8, adsSpread: 0.55, recoil: 0.55, range: 95, auto: true, reload: 1.55,
    sound: 'smg', tracer: 0xffdca0, zoom: 60, ads: [0.0, -0.095, -0.34],
  },
  {
    id: 'rifle', name: 'AK-47', he: 'רובה סער', mag: 30, reserve: 240, rpm: 620, dmg: 31, head: 2.0,
    pellets: 1, spread: 1.3, adsSpread: 0.3, recoil: 1.15, range: 170, auto: true, reload: 1.9,
    sound: 'rifle', tracer: 0xffcf80, zoom: 55, ads: [0.0, -0.1, -0.36],
  },
  {
    id: 'shotgun', name: 'SPAS-12', he: 'שוטגאן', mag: 8, reserve: 56, rpm: 95, dmg: 14, head: 1.6,
    pellets: 9, spread: 6.5, adsSpread: 5.2, recoil: 2.6, range: 48, auto: false, reload: 2.4,
    sound: 'shotgun', tracer: 0xffb060, zoom: 62, ads: [0.0, -0.1, -0.36],
  },
  {
    id: 'sniper', name: 'AWP', he: 'צלף', mag: 5, reserve: 40, rpm: 52, dmg: 135, head: 2.5,
    pellets: 1, spread: 0.9, adsSpread: 0.02, recoil: 3.2, range: 420, auto: false, reload: 2.7,
    sound: 'sniper', tracer: 0xd6f0ff, zoom: 22, ads: [0.0, -0.075, -0.3], scope: true,
  },
  {
    id: 'lmg', name: 'M249', he: 'מקלע כבד', mag: 100, reserve: 300, rpm: 760, dmg: 27, head: 1.8,
    pellets: 1, spread: 2.5, adsSpread: 0.7, recoil: 1.35, range: 150, auto: true, reload: 3.4,
    sound: 'lmg', tracer: 0xffc46a, zoom: 58, ads: [0.0, -0.1, -0.36],
  },
  {
    id: 'minigun', name: 'M134', he: 'מיניגאן', mag: 200, reserve: 600, rpm: 1350, dmg: 20, head: 1.5,
    pellets: 1, spread: 3.4, adsSpread: 1.4, recoil: 0.85, range: 120, auto: true, reload: 4.2,
    sound: 'minigun', tracer: 0xffd47a, zoom: 58, ads: [0.0, -0.11, -0.4], spin: true,
  },
  {
    id: 'rocket', name: 'RPG-7', he: 'משגר רקטות', mag: 1, reserve: 9, rpm: 32, dmg: 140, head: 1,
    pellets: 1, spread: 0.4, adsSpread: 0.15, recoil: 3.6, range: 400, auto: false, reload: 2.9,
    sound: 'rocket', tracer: 0xff8a3a, zoom: 58, ads: [0.0, -0.1, -0.36], projectile: true, splash: 7.5,
  },
];

const M = {
  metal: new THREE.MeshStandardMaterial({ color: 0x2c3138, metalness: 0.95, roughness: 0.3 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x15181c, metalness: 0.6, roughness: 0.55 }),
  polymer: new THREE.MeshStandardMaterial({ color: 0x1c1f24, metalness: 0.2, roughness: 0.85 }),
  wood: new THREE.MeshStandardMaterial({ color: 0x6a4526, metalness: 0.05, roughness: 0.75 }),
  tan: new THREE.MeshStandardMaterial({ color: 0x8a7a5e, metalness: 0.2, roughness: 0.7 }),
  accent: new THREE.MeshStandardMaterial({ color: 0xff7a2f, metalness: 0.4, roughness: 0.4, emissive: 0xff5a10, emissiveIntensity: 0.5 }),
  glass: new THREE.MeshStandardMaterial({ color: 0x123040, metalness: 0.9, roughness: 0.1 }),
};

function b(w, h, d, mat, x, y, z, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  return m;
}
function cyl(r1, r2, h, mat, x, y, z, seg = 10) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, seg), mat);
  m.position.set(x, y, z);
  m.rotation.x = Math.PI / 2;
  return m;
}

const HAND_MATS = {
  glove: new THREE.MeshStandardMaterial({ color: 0x24282e, roughness: 0.82, metalness: 0.1 }),
  sleeve: new THREE.MeshStandardMaterial({ color: 0x3c4550, roughness: 0.92 }),
  strap: new THREE.MeshStandardMaterial({ color: 0x14181d, roughness: 0.9 }),
};

// Both hands on the gun: right hand on the grip, left on the handguard.
function addHands(g, foreZ = -0.26, foreY = -0.02) {
  g.add(b(0.1, 0.075, 0.14, HAND_MATS.glove, 0.005, -0.075, 0.055, -0.25));
  g.add(b(0.105, 0.105, 0.42, HAND_MATS.sleeve, 0.05, -0.17, 0.28, 0.62, 0.08, 0.12));
  g.add(b(0.1, 0.075, 0.14, HAND_MATS.glove, -0.005, foreY, foreZ, -0.15));
  g.add(b(0.105, 0.105, 0.46, HAND_MATS.sleeve, -0.03, -0.13, foreZ + 0.28, 0.66, -0.12, -0.22));
  g.add(b(0.03, 0.03, 0.1, HAND_MATS.strap, -0.02, foreY + 0.04, foreZ + 0.02));
}

// All models point down -Z, origin roughly at the grip.
function buildPistol() {
  const g = new THREE.Group();
  g.add(b(0.055, 0.075, 0.3, M.metal, 0, 0.01, -0.09));
  g.add(b(0.05, 0.045, 0.2, M.dark, 0, -0.04, -0.02));
  g.add(b(0.048, 0.14, 0.07, M.polymer, 0, -0.1, 0.05, 0.22));
  g.add(b(0.03, 0.03, 0.06, M.dark, 0, 0.055, 0.02));
  g.add(cyl(0.013, 0.013, 0.06, M.dark, 0, 0.012, -0.235));
  addHands(g, -0.19, -0.035);
  return { group: g, muzzle: new THREE.Vector3(0, 0.012, -0.28) };
}

function buildSmg() {
  const g = new THREE.Group();
  g.add(b(0.07, 0.1, 0.42, M.metal, 0, 0, -0.08));
  g.add(b(0.055, 0.06, 0.16, M.polymer, 0, -0.05, 0.12));
  g.add(b(0.04, 0.11, 0.06, M.polymer, 0, -0.11, 0.07, 0.18));
  g.add(b(0.045, 0.19, 0.07, M.dark, 0, -0.12, -0.09, -0.12));
  g.add(cyl(0.016, 0.016, 0.2, M.dark, 0, 0.01, -0.38));
  g.add(b(0.03, 0.035, 0.12, M.dark, 0, 0.06, -0.2));
  g.add(b(0.012, 0.05, 0.012, M.metal, 0, 0.075, -0.32));
  g.add(b(0.012, 0.05, 0.012, M.metal, 0, 0.075, -0.1));
  addHands(g, -0.26);
  return { group: g, muzzle: new THREE.Vector3(0, 0.01, -0.5) };
}

function buildRifle() {
  const g = new THREE.Group();
  g.add(b(0.075, 0.11, 0.46, M.metal, 0, 0, -0.06));
  g.add(b(0.062, 0.075, 0.24, M.wood, 0, -0.005, -0.3));
  g.add(b(0.05, 0.16, 0.08, M.dark, 0, -0.14, -0.02, -0.25));
  g.add(b(0.045, 0.11, 0.06, M.polymer, 0, -0.11, 0.12, 0.2));
  g.add(b(0.05, 0.1, 0.24, M.wood, 0, -0.02, 0.26));
  g.add(cyl(0.017, 0.017, 0.34, M.dark, 0, 0.012, -0.5));
  g.add(b(0.02, 0.045, 0.02, M.dark, 0, 0.055, -0.58));
  g.add(b(0.03, 0.03, 0.1, M.dark, 0, 0.07, -0.16));
  g.add(b(0.018, 0.03, 0.02, M.accent, 0, 0.055, -0.47));
  addHands(g, -0.31);
  return { group: g, muzzle: new THREE.Vector3(0, 0.012, -0.69) };
}

function buildShotgun() {
  const g = new THREE.Group();
  g.add(b(0.072, 0.1, 0.4, M.metal, 0, 0, -0.06));
  g.add(cyl(0.028, 0.028, 0.46, M.dark, 0, 0.015, -0.42));
  g.add(cyl(0.024, 0.024, 0.34, M.dark, 0, -0.03, -0.36));
  g.add(b(0.075, 0.075, 0.2, M.polymer, 0, -0.025, -0.26));
  g.add(b(0.05, 0.12, 0.06, M.polymer, 0, -0.1, 0.14, 0.22));
  g.add(b(0.05, 0.09, 0.26, M.polymer, 0, -0.01, 0.28));
  g.add(b(0.02, 0.03, 0.02, M.accent, 0, 0.06, -0.62));
  addHands(g, -0.28);
  return { group: g, muzzle: new THREE.Vector3(0, 0.015, -0.66) };
}

function buildSniper() {
  const g = new THREE.Group();
  g.add(b(0.07, 0.1, 0.56, M.metal, 0, 0, -0.05));
  g.add(b(0.05, 0.09, 0.3, M.polymer, 0, -0.01, 0.3));
  g.add(b(0.045, 0.13, 0.07, M.polymer, 0, -0.1, 0.06, 0.2));
  g.add(cyl(0.018, 0.018, 0.62, M.dark, 0, 0.012, -0.6));
  g.add(cyl(0.034, 0.034, 0.26, M.dark, 0, 0.09, -0.14));
  g.add(cyl(0.042, 0.042, 0.05, M.dark, 0, 0.09, -0.28));
  g.add(cyl(0.026, 0.026, 0.03, M.glass, 0, 0.09, -0.3));
  g.add(b(0.02, 0.06, 0.16, M.dark, 0.05, 0.02, 0.02));
  g.add(b(0.015, 0.02, 0.012, M.accent, 0.0, 0.075, -0.36));
  addHands(g, -0.34);
  return { group: g, muzzle: new THREE.Vector3(0, 0.012, -0.93) };
}

function buildLmg() {
  const g = new THREE.Group();
  g.add(b(0.085, 0.12, 0.5, M.metal, 0, 0, -0.04));
  g.add(b(0.06, 0.16, 0.18, M.tan, 0, -0.14, -0.02));
  g.add(b(0.05, 0.11, 0.06, M.polymer, 0, -0.11, 0.16, 0.2));
  g.add(b(0.05, 0.09, 0.22, M.tan, 0, -0.01, 0.3));
  g.add(cyl(0.021, 0.021, 0.42, M.dark, 0, 0.02, -0.54));
  g.add(cyl(0.03, 0.03, 0.12, M.dark, 0, 0.02, -0.4));
  g.add(b(0.02, 0.04, 0.02, M.metal, 0, 0.075, -0.42));
  addHands(g, -0.34);
  return { group: g, muzzle: new THREE.Vector3(0, 0.02, -0.76) };
}

function buildMinigun() {
  const g = new THREE.Group();
  const spin = new THREE.Group();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const barrel = cyl(0.011, 0.011, 0.62, M.dark, Math.cos(a) * 0.045, Math.sin(a) * 0.045, -0.62);
    spin.add(barrel);
  }
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.014, 6, 16), M.metal);
  ring.position.z = -0.4;
  spin.add(ring);
  g.add(spin);
  g.add(b(0.12, 0.13, 0.24, M.metal, 0, 0, -0.06));
  g.add(b(0.16, 0.16, 0.1, M.dark, 0, 0, -0.24));
  g.add(b(0.09, 0.5, 0.16, M.tan, 0.06, -0.26, 0.02));
  g.add(b(0.05, 0.12, 0.06, M.polymer, 0, -0.12, 0.16, 0.18));
  g.add(b(0.06, 0.06, 0.2, M.tan, 0, 0.02, 0.18));
  addHands(g, -0.3);
  return { group: g, muzzle: new THREE.Vector3(0, 0, -0.95), spin };
}

function buildRocket() {
  const g = new THREE.Group();
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.95, 10), M.metal);
  tube.rotation.x = Math.PI / 2;
  tube.position.set(0, 0.02, -0.22);
  g.add(tube);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.014, 6, 14), M.dark);
  ring.position.set(0, 0.02, -0.6);
  g.add(ring);
  const rocket = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.2, 10), M.accent);
  rocket.rotation.x = -Math.PI / 2;
  rocket.position.set(0, 0.02, -0.66);
  g.add(rocket);
  g.add(b(0.05, 0.14, 0.07, M.polymer, 0, -0.1, 0.06, 0.2));
  g.add(b(0.05, 0.12, 0.06, M.polymer, 0, -0.09, -0.2, 0.2));
  g.add(b(0.04, 0.05, 0.1, M.dark, 0.055, 0.06, -0.32));
  addHands(g, -0.2);
  return { group: g, muzzle: new THREE.Vector3(0, 0.02, -0.5) };
}

const BUILDERS = {
  pistol: buildPistol, smg: buildSmg, rifle: buildRifle, shotgun: buildShotgun,
  sniper: buildSniper, lmg: buildLmg, minigun: buildMinigun, rocket: buildRocket,
};

export function buildViewModel(id) {
  const fn = BUILDERS[id] || buildRifle;
  const out = fn();
  out.group.traverse((o) => {
    if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; o.renderOrder = 5; }
  });
  return out;
}

export const WEAPON_INDEX = Object.fromEntries(WEAPONS.map((w, i) => [w.id, i]));
