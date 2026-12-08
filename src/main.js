import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';

import { World } from './world.js';
import { FX } from './fx.js';
import { Audio } from './audio.js';
import { HUD } from './hud.js';
import { Player } from './player.js';
import { Bots } from './bots.js';
import { Vehicles } from './vehicles.js';
import { Weather } from './weather.js';
import { Loot } from './loot.js';
import { GradePass } from './grade.js';
import { Civilians } from './civilians.js';
import { Police } from './police.js';
import { preloadTextures } from './assets.js';
import { WEAPONS as WEAPONS_REF } from './weapons.js';
import { PRESETS, QUALITY_ORDER, detectQuality } from './quality.js';
import { setFerrariBudget } from './carmodels.js';

// Visible error surface: a failed shader or a bad import shows up on screen instead of
// dying silently in the console.
const errBox = document.createElement('div');
errBox.style.cssText = 'position:fixed;z-index:99;inset:auto 12px 12px 12px;max-height:38vh;overflow:auto;'
  + 'background:rgba(60,6,10,.94);color:#ffd9dc;border:1px solid #ff5a6a;border-radius:10px;padding:12px 14px;'
  + 'font:12px/1.5 ui-monospace,monospace;white-space:pre-wrap;display:none;direction:ltr;text-align:left';
document.body.appendChild(errBox);
let errCount = 0;
function showError(msg) {
  errCount++;
  errBox.style.display = 'block';
  errBox.textContent += (errCount > 1 ? '\n' : '') + msg;
}
window.addEventListener('error', (e) => showError('ERROR: ' + (e.message || e.error) + (e.filename ? ' @ ' + e.filename.split('/').pop() + ':' + e.lineno : '')));
window.addEventListener('unhandledrejection', (e) => showError('PROMISE: ' + (e.reason && (e.reason.stack || e.reason.message) || e.reason)));

const canvas = document.getElementById('gl');
const QS = new URLSearchParams(location.search);
const LOW_FX = QS.has('lowfx');
const startScreen = document.getElementById('startScreen');
const pauseScreen = document.getElementById('pauseScreen');
const loading = document.getElementById('loading');

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(LOW_FX ? 0.6 : Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = !LOW_FX;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.28;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(74, window.innerWidth / window.innerHeight, 0.04, 1500);
camera.position.set(6, 2, 34);

// viewmodel light: short range so it lifts the gun without touching the world
const vmLight = new THREE.PointLight(0xfff0dd, 5.5, 2.4, 2);
vmLight.position.set(0.25, 0.05, 0.1);
camera.add(vmLight);

// ---------------------------------------------------------------- lighting
const hemi = new THREE.HemisphereLight(0x8fb0dc, 0x2a2420, 1.35);
scene.add(hemi);

// warm street-light pools that hop to the lamps nearest the player
const lampLights = [];
for (let i = 0; i < 5; i++) {
  const l = new THREE.PointLight(0xffc078, 0, 34, 2);
  l.visible = false;
  scene.add(l);
  lampLights.push(l);
}
let lampTick = 0;
function updateLampLights(dt) {
  lampTick -= dt;
  if (lampTick > 0) return;
  lampTick = 0.25;
  if (!world.lampPositions) return;
  const p = player.pos;
  const near = [];
  for (const [x, z] of world.lampPositions) {
    const d = (x - p.x) * (x - p.x) + (z - p.z) * (z - p.z);
    if (d < 3000) near.push({ d, x, z });
  }
  near.sort((a, b) => a.d - b.d);
  lampLights.forEach((l, i) => {
    const n = near[i];
    if (!n) { l.visible = false; return; }
    l.visible = true;
    l.position.set(n.x, 6.0, n.z);
    l.intensity = 60;
  });
}

const sun = new THREE.DirectionalLight(0xffd2a6, 3.1);
sun.position.set(-70, 95, 55);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.near = 1;
sun.shadow.camera.far = 320;
const SH = 62;
sun.shadow.camera.left = -SH;
sun.shadow.camera.right = SH;
sun.shadow.camera.top = SH;
sun.shadow.camera.bottom = -SH;
sun.shadow.bias = -0.0006;
sun.shadow.normalBias = 0.035;
scene.add(sun);
scene.add(sun.target);

// IBL: a tiny procedural sky baked into an env map. This is what makes the wet
// asphalt, glass and gun metal actually reflect something.
function buildEnvMap(renderer) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 256;
  const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, '#0a1322');
  g.addColorStop(0.42, '#28405f');
  g.addColorStop(0.5, '#9a7350');
  g.addColorStop(0.53, '#2b2622');
  g.addColorStop(1, '#0b0d10');
  x.fillStyle = g;
  x.fillRect(0, 0, 512, 256);
  for (let i = 0; i < 90; i++) {
    x.fillStyle = `rgba(255,${150 + Math.random() * 80},${60 + Math.random() * 80},${0.1 + Math.random() * 0.4})`;
    x.fillRect(Math.random() * 512, 118 + Math.random() * 26, 2 + Math.random() * 12, 1 + Math.random() * 5);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromEquirectangular(tex).texture;
  pmrem.dispose();
  tex.dispose();
  return env;
}
let hdriReady = false;
scene.environment = buildEnvMap(renderer);

// Real HDRI probe (Poly Haven, CC0): sharp reflections and honest fill light.
new RGBELoader().load('./assets/hdri/potsdamer_platz_1k.hdr', (hdr) => {
  hdr.mapping = THREE.EquirectangularReflectionMapping;
  const pm = new THREE.PMREMGenerator(renderer);
  const env = pm.fromEquirectangular(hdr).texture;
  pm.dispose();
  hdr.dispose();
  scene.environment = env;
  hdriReady = true;
  window.__hdri = true;
  // settings may not exist yet when the probe lands during boot
  try { applyQuality(settings.quality); } catch (e) { /* applied on start */ }
}, undefined, () => { window.__hdri = false; });

const fill = new THREE.DirectionalLight(0x6a8fc9, 0.55);
fill.position.set(60, 40, -70);
scene.add(fill);

// keeps the player lit even when the sun is behind a building
const rim = new THREE.DirectionalLight(0x8fb4e0, 0.3);
rim.position.set(-20, 30, -60);
scene.add(rim);

// ---------------------------------------------------------------- composer
const rt = new THREE.WebGLRenderTarget(window.innerWidth, window.innerHeight, {
  type: THREE.HalfFloatType,
  samples: 4,
});
const composer = new EffectComposer(renderer, rt);
composer.setPixelRatio(LOW_FX ? 0.6 : Math.min(window.devicePixelRatio, 1.5));
composer.setSize(window.innerWidth, window.innerHeight);
composer.addPass(new RenderPass(scene, camera));
const gtao = new GTAOPass(scene, camera, window.innerWidth, window.innerHeight);
gtao.output = GTAOPass.OUTPUT.Default;
gtao.blendIntensity = 1.0;
gtao.updateGtaoMaterial({ radius: 0.42, distanceExponent: 1.6, thickness: 1.0, scale: 1.0, samples: 16, distanceFallOff: 1.0, screenSpaceRadius: false });
composer.addPass(gtao);
const bloom = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.48, 0.72, 0.66);
if (!LOW_FX) composer.addPass(bloom);
composer.addPass(new OutputPass());
composer.addPass(new GradePass());

// ---------------------------------------------------------------- game
const game = {
  scene, camera, renderer, composer, canvas,
  clock: new THREE.Clock(),
  running: false,
  started: false,
  stats: { score: 0, kills: 0, headshots: 0, shotsFired: 0, shotsHit: 0, time: 0 },
  rockets: [],
};

const audio = new Audio();
game.audio = audio;
const fx = new FX(scene);
game.fx = fx;
const hud = new HUD(game);
game.hud = hud;
// photo-scanned CC0 PBR textures (Poly Haven) load before the city is built
await preloadTextures();
const world = new World(scene);
game.world = world;
const vehicles = new Vehicles(game);
game.vehicles = vehicles;
vehicles.spawnAll(world);
const bots = new Bots(game);
game.bots = bots;
const loot = new Loot(game);
game.loot = loot;
const weather = new Weather(game);
game.weather = weather;
const civilians = new Civilians(game, 9);
game.civilians = civilians;
const police = new Police(game);
game.police = police;
const player = new Player(game);
game.player = player;

// ---------------------------------------------------------------- helpers
game.botTargets = function () {
  const arr = world.targets.slice();
  for (const v of vehicles.list) if (!v.dead) arr.push(v.hitMesh);
  return arr;
};

game.shootTargets = function (includeBots = true) {
  const arr = world.targets.slice();
  for (const b of bots.list) {
    if (b.dead) continue;
    for (const h of b.hit) arr.push(h);
  }
  for (const v of vehicles.list) {
    if (v.dead) continue;
    arr.push(v.hitMesh);
  }
  return arr;
};

game.damageBarrel = function (barrel, dmg, point) {
  if (!barrel.alive) return;
  barrel.hp -= dmg;
  fx.impact(point, new THREE.Vector3(0, 1, 0), 'metal');
  if (barrel.hp <= 0) {
    barrel.alive = false;
    barrel.mesh.visible = false;
    if (barrel.col) {
      const i = world.colliders.indexOf(barrel.col);
      if (i >= 0) world.colliders.splice(i, 1);
    }
    const ti = world.targets.indexOf(barrel.mesh);
    if (ti >= 0) world.targets.splice(ti, 1);
    fx.explosion(barrel.pos.clone(), 1.2);
    audio.explosion(barrel.pos.distanceTo(player.pos), 0);
    game.explodeRadius(barrel.pos.clone(), 7.5, 95, null);
  }
};

game.explodeRadius = function (pos, radius, dmg, source) {
  const hitPoint = pos.clone();
  for (const b of bots.list) {
    if (b.dead) continue;
    const d = b.pos.clone().setY(b.pos.y + 1).distanceTo(hitPoint);
    if (d > radius) continue;
    const f = 1 - d / radius;
    const dir = b.pos.clone().sub(hitPoint).setY(0.3).normalize();
    b.takeDamage(dmg * f * f, 'body', dir, game);
  }
  for (const v of vehicles.list) {
    if (v.dead || v === source) continue;
    const d = v.pos.distanceTo(hitPoint);
    if (d > radius * 1.2) continue;
    v.damage(dmg * (1 - d / (radius * 1.2)) * 1.4, game);
  }
  for (const bar of world.barrels) {
    if (!bar.alive) continue;
    const d = bar.pos.distanceTo(hitPoint);
    if (d < radius * 0.85) {
      setTimeout(() => game.damageBarrel(bar, 200, bar.pos.clone()), 90 + Math.random() * 120);
    }
  }
  if (!player.vehicle) {
    const d = player.pos.clone().setY(player.pos.y + 1).distanceTo(hitPoint);
    if (d < radius) {
      player.damage(dmg * (1 - d / radius) * 0.65, hitPoint, game);
    }
  } else {
    const d = player.pos.distanceTo(hitPoint);
    if (d < radius) player.damage(dmg * (1 - d / radius) * 0.8, hitPoint, game);
  }
  fx.shake = Math.min(1.5, fx.shake + 0.4);
};

game.spawnRocket = function (origin, dir, dmg, splash, owner) {
  const mesh = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(0.075, 0.075, 0.5, 8),
    new THREE.MeshStandardMaterial({ color: 0x9aa0a6, metalness: 0.9, roughness: 0.3, emissive: 0xff5a10, emissiveIntensity: 0.6 })
  );
  body.rotation.x = Math.PI / 2;
  const flame = new THREE.Mesh(
    new THREE.ConeGeometry(0.12, 0.5, 8),
    new THREE.MeshBasicMaterial({ color: 0xffb066, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })
  );
  flame.rotation.x = Math.PI / 2;
  flame.position.z = 0.42;
  mesh.add(body, flame);
  mesh.position.copy(origin);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, -1), dir.clone().normalize());
  scene.add(mesh);
  game.rockets.push({
    mesh, dir: dir.clone().normalize(), speed: 62, life: 5, dmg, splash: splash || 6, owner, trailT: 0,
  });
};

game.grenadeList = [];
const grenadeMat = new THREE.MeshStandardMaterial({ color: 0x39443a, roughness: 0.5, metalness: 0.6, emissive: 0x113311, emissiveIntensity: 0.5 });
const grenadeGeo = new THREE.SphereGeometry(0.11, 8, 6);

game.throwGrenade = function (origin, dir, owner) {
  const mesh = new THREE.Mesh(grenadeGeo, grenadeMat);
  mesh.position.copy(origin);
  mesh.castShadow = true;
  scene.add(mesh);
  game.grenadeList.push({
    mesh,
    vel: dir.clone().multiplyScalar(19).add(new THREE.Vector3(0, 4.6, 0)),
    fuse: 2.3,
    trail: 0,
  });
};

function updateGrenades(dt) {
  for (let i = game.grenadeList.length - 1; i >= 0; i--) {
    const g = game.grenadeList[i];
    g.fuse -= dt;
    g.vel.y -= 21 * dt;
    g.mesh.position.addScaledVector(g.vel, dt);
    g.mesh.rotation.x += dt * 9;
    g.mesh.rotation.z += dt * 6;

    if (g.mesh.position.y < 0.14) {
      g.mesh.position.y = 0.14;
      if (g.vel.y < -1.5) audio.click(160, 0.05, 0.08);
      g.vel.y *= -0.42;
      g.vel.x *= 0.62;
      g.vel.z *= 0.62;
    }
    if (world.resolve(g.mesh.position, 0.12, 0.2)) {
      g.vel.x *= -0.5; g.vel.z *= -0.5;
      audio.click(180, 0.04, 0.06);
    }
    g.trail -= dt;
    if (g.trail <= 0) { g.trail = 0.12; fx.smoke(g.mesh.position.clone(), 0.1, 0.4); }

    if (g.fuse <= 0) {
      scene.remove(g.mesh);
      game.grenadeList.splice(i, 1);
      fx.explosion(g.mesh.position.clone(), 1.25);
      audio.explosion(g.mesh.position.distanceTo(player.pos), 0);
      game.explodeRadius(g.mesh.position.clone(), 7, 125, null);
    }
  }
}

let streak = 0, streakT = 0;
game.onVehicleDestroyed = function (v) {
  if (v.type === 'police') police.add(1, 'השמדת ניידת');
  else police.add(1, 'פיצוץ רכב');
};

game.onBotKilled = function (bot, head) {
  if (bot.faction === 'police') {
    police.add(1, 'פגיעה בשוטר');
    hud.kill(head ? 'שוטר · פגיעת ראש' : 'שוטר חוסל', head, '');
    return;
  }
  game.stats.kills++;
  game.stats.score += head ? 150 : 100;
  if (head) game.stats.headshots++;
  hud.kill(head ? 'פגיעת ראש' : 'חוסל', head, bot.className);
  streak = streakT > 0 ? streak + 1 : 1;
  streakT = 2.6;
  if (streak === 2) { hud.banner('כפול', 'שני חיסולים ברצף', 1.3); audio.hit(true); }
  else if (streak === 3) { hud.banner('משולש', 'שלושה ברצף', 1.3); audio.hit(true); }
  else if (streak >= 4) { hud.banner('קטלני', `${streak} ברצף`, 1.3); audio.hit(true); }
  loot.randomDrops(bot.pos.clone());
  const p = player;
  p.hp = Math.min(100, p.hp + 6);
  p.armor = Math.min(100, p.armor + 4);
  hud.setHealth(p.hp, p.armor);
  // reward ammo
  const a = p.ammo[p.idx];
  a.reserve = Math.min(p.def.reserve * 2, a.reserve + Math.ceil(p.def.mag * 1.2));
  hud.setAmmo(a.mag, a.reserve, p.def);
};

game.onWaveCleared = function (wave) {
  game.stats.score += 500 + wave * 100;
  hud.banner('גל נוקה', `בונוס ${500 + wave * 100}`, 2.8);
  const p = player;
  p.hp = 100;
  p.armor = Math.min(100, p.armor + 60);
  hud.setHealth(p.hp, p.armor);
  for (let i = 0; i < p.ammo.length; i++) {
    p.ammo[i].reserve = WEAPONS_REF[i].reserve * 2;
  }
  hud.setAmmo(p.ammo[p.idx].mag, p.ammo[p.idx].reserve, p.def);
  audio.click(400, 0.12, 0.1);
};


// ---------------------------------------------------------------- settings
const detected = detectQuality(renderer);
const DEFAULTS = { sens: 1, vol: 0.8, quality: LOW_FX ? 'low' : detected.q, auto: !LOW_FX };
let settings = { ...DEFAULTS };
try { settings = { ...DEFAULTS, ...JSON.parse(localStorage.getItem('street-war-settings') || '{}') }; } catch (e) {}
if (!PRESETS[settings.quality]) settings.quality = DEFAULTS.quality;
game.quality = { current: settings.quality, gpu: detected.gpu };

const dpr = window.devicePixelRatio || 1;
const maxAniso = renderer.capabilities.getMaxAnisotropy();

function applyQuality(q) {
  const p = PRESETS[q] || PRESETS.high;
  const pixel = Math.min(dpr, p.pixel);

  renderer.setPixelRatio(pixel);
  composer.setPixelRatio(pixel);
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  composer.setSize(window.innerWidth, window.innerHeight);

  renderer.shadowMap.enabled = p.shadows > 0;
  sun.castShadow = p.shadows > 0;
  if (p.shadows > 0 && sun.shadow.mapSize.x !== p.shadows) {
    sun.shadow.mapSize.set(p.shadows, p.shadows);
    if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
  }
  bloom.enabled = p.bloom;
  gtao.enabled = !!p.ao;

  if (scene.fog) scene.fog.density = p.fog;
  camera.far = p.far;
  camera.updateProjectionMatrix();

  weather.setDensity(p.rain);
  vehicles.setTrafficCount(p.traffic);
  civilians.setCount(p.peds);
  setFerrariBudget(p.ferraris);

  const aniso = Math.min(p.aniso, maxAniso);
  const seen = new Set();
  scene.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) {
      if (!m || seen.has(m)) continue;
      seen.add(m);
      if (hdriReady && m.envMapIntensity !== undefined && !m.userData.hdriScaled) {
        // the scanned probe is far brighter than the procedural one; keep the night mood
        m.envMapIntensity *= 0.3;
        m.userData.hdriScaled = true;
        m.needsUpdate = true;
      }
      for (const key of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap']) {
        const t = m[key];
        if (t && t.anisotropy !== aniso) { t.anisotropy = aniso; t.needsUpdate = true; }
      }
    }
  });

  game.quality.current = q;
  if (game.hud && game.hud.setQualityLabel) game.hud.setQualityLabel(PRESETS[q].label);
  window.__quality = q;
}

function applySettings(save = true) {
  player.sensitivity = 0.0023 * settings.sens;
  if (audio.master) audio.master.gain.value = 0.55 * settings.vol;
  applyQuality(settings.quality);
  const sEl = document.getElementById('sensRange');
  const vEl = document.getElementById('volRange');
  if (sEl) sEl.value = settings.sens;
  if (vEl) vEl.value = settings.vol;
  document.getElementById('sensVal').textContent = settings.sens.toFixed(2);
  document.getElementById('volVal').textContent = Math.round(settings.vol * 100);
  for (const b of document.getElementById('qualitySeg').children) {
    b.classList.toggle('on', b.dataset.q === (settings.auto ? 'auto' : settings.quality));
  }
  const qNote = document.getElementById('qualityNote');
  if (qNote) {
    const label = PRESETS[settings.quality] ? PRESETS[settings.quality].label : '';
    qNote.textContent = settings.auto
      ? `אוטומטי — זוהה ${label.toLowerCase()} (${detected.gpu || 'חומרה לא מזוהה'})`
      : `${label} — ${detected.gpu || 'חומרה לא מזוהה'}`;
  }
  if (save) try { localStorage.setItem('street-war-settings', JSON.stringify(settings)); } catch (e) {}
}

document.getElementById('sensRange').addEventListener('input', (e) => {
  settings.sens = parseFloat(e.target.value);
  applySettings();
});
document.getElementById('volRange').addEventListener('input', (e) => {
  settings.vol = parseFloat(e.target.value);
  applySettings();
});
for (const b of document.getElementById('qualitySeg').children) {
  b.addEventListener('click', () => {
    if (b.dataset.q === 'auto') {
      settings.quality = detectQuality(renderer).q;
      settings.auto = true;
    } else {
      settings.quality = b.dataset.q;
      settings.auto = false;
    }
    applySettings();
  });
}

// ---------------------------------------------------------------- start / pause
function startGame() {
  if (game.started) return;
  game.started = true;
  game.running = true;
  startScreen.classList.add('hide');
  document.body.classList.add('playing');
  hud.show();
  audio.init();
  audio.resume();
  player.lock();
  applySettings(false);
  game.rainSound = audio.rainLoop();
  hud.setGrenades(player.grenades);
  setTimeout(() => { if (game.running) bots.startWave(); }, 900);
}

function pauseGame() {
  if (!game.running) return;
  game.running = false;
  document.body.classList.remove('playing');
  pauseScreen.classList.remove('hide');
  hud.pauseSummary();
  document.exitPointerLock?.();
  if (document.pointerLockElement === canvas) document.exitPointerLock();
}

function resumeGame() {
  pauseScreen.classList.add('hide');
  document.body.classList.add('playing');
  game.running = true;
  audio.resume();
  player.lock();
}

game.pause = pauseGame;
game.resume = resumeGame;

document.getElementById('startBtn').addEventListener('click', startGame);
document.getElementById('resumeBtn').addEventListener('click', (e) => { e.stopPropagation(); resumeGame(); });
pauseScreen.addEventListener('click', () => { if (!game.running) resumeGame(); });
canvas.addEventListener('click', () => {
  if (!game.started) return;
  if (!game.running) resumeGame();
  else if (document.pointerLockElement !== canvas) player.lock();
});

// ---------------------------------------------------------------- resize
window.addEventListener('resize', () => {
  const w = window.innerWidth, h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  composer.setSize(w, h);
  bloom.setSize(w, h);
  gtao.setSize(w, h);
  applyQuality(settings.quality);
});

// ---------------------------------------------------------------- loop
function updateGame(dt) {
  game.stats.time += dt;
  // refresh world matrices before raycasts so bullets test this frame's positions
  scene.updateMatrixWorld();
  player.update(dt, game);
  world.update(dt, game.stats.time);
  vehicles.update(dt);
  civilians.update(dt);
  police.update(dt);
  bots.update(dt);
  updateRockets(dt);
  updateGrenades(dt);
  loot.update(dt);
  fx.update(dt);
  hud.update(dt);
  updateLampLights(dt);
  weather.update(dt, player.pos);
  if (streakT > 0) { streakT -= dt; if (streakT <= 0) streak = 0; }

  // sun follows the player so shadows stay crisp around the action
  sun.position.set(player.pos.x - 70, 95, player.pos.z + 55);
  sun.target.position.set(player.pos.x, 0, player.pos.z);
  sun.target.updateMatrixWorld();
}

window.__step = (secs) => {
  const n = Math.min(4000, Math.round(secs * 60));
  for (let i = 0; i < n; i++) updateGame(1 / 60);
  return n;
};

let frames = 0;
let fpsNow = 0;
let fpsT = 0, fpsF = 0;
function frame() {
  requestAnimationFrame(frame);
  const dtRaw = game.clock.getDelta();
  const dt = Math.min(0.05, dtRaw);
  fpsT += dtRaw; fpsF++;
  if (fpsT > 1) { fpsNow = fpsF / fpsT; fpsT = 0; fpsF = 0; }
  if (game.running) {
    updateGame(dt);
  } else {
    fx.update(dt * 0.2);
  }
  composer.render();
}
frame();

function updateRockets(dt) {
  for (let i = game.rockets.length - 1; i >= 0; i--) {
    const r = game.rockets[i];
    r.life -= dt;
    const prev = r.mesh.position.clone();
    r.mesh.position.addScaledVector(r.dir, r.speed * dt);

    r.trailT -= dt;
    if (r.trailT <= 0) {
      r.trailT = 0.035;
      fx.smoke(prev, 0.32, 0.7);
    }

    // collide
    const seg = r.mesh.position.clone().sub(prev);
    const len = seg.length();
    let boom = false;
    let hitPos = r.mesh.position.clone();

    if (len > 0.0001) {
      const ray = new THREE.Raycaster(prev, seg.clone().normalize(), 0, len + 0.4);
      const targets = game.shootTargets();
      const hits = ray.intersectObjects(targets, false);
      if (hits.length) {
        boom = true;
        hitPos = hits[0].point.clone();
        const o = hits[0].object;
        if (o.userData.bot) {
          o.userData.bot.takeDamage(160, 'body', r.dir, game);
        }
      }
    }
    if (r.mesh.position.y < 0.1) { boom = true; hitPos.y = 0.2; }
    if (r.life <= 0) boom = true;

    if (boom) {
      scene.remove(r.mesh);
      game.rockets.splice(i, 1);
      fx.explosion(hitPos, 1.5 * (r.splash / 7));
      audio.explosion(hitPos.distanceTo(player.pos), 0);
      game.explodeRadius(hitPos, r.splash, r.dmg, r.owner);
    }
  }
}

// clear heat when the player respawns (like a hospital respawn)
const _respawn = player.respawn.bind(player);
player.respawn = function (g) {
  police.clear();
  police._standDown();
  return _respawn(g);
};

// ---------------------------------------------------------------- boot
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && game.running) pauseGame();
});

loading.classList.add('hide');
setTimeout(() => loading.remove(), 800);
hud.setHealth(100, 100);
hud.setWeapon(player.def, player.ammo[player.idx].mag, player.ammo[player.idx].reserve);
hud.setGrenades(player.grenades);
hud.setStars(0);
applySettings(false);

// debug hooks for automated checks
window.__game = game;
window.__THREE = THREE;
window.__startGame = startGame;
window.__diag = () => ({
  started: game.started, running: game.running, wave: bots.wave, alive: bots.alive,
  queued: bots.spawnQueue, list: bots.list.length, hp: Math.round(player.hp), score: game.stats.score,
  pos: [+player.pos.x.toFixed(1), +player.pos.y.toFixed(2), +player.pos.z.toFixed(1)],
  calls: renderer.info.render.calls, tris: renderer.info.render.triangles,
  veh: vehicles.list.length, fps: +fpsNow.toFixed(1), errs: window.__errs.slice(0, 5),
});
window.__resume = resumeGame;

// auto-start hook for automated screenshots and quick demos
if (new URLSearchParams(location.search).has('autostart')) {
  setTimeout(startGame, 60);
}
