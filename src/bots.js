import * as THREE from 'three';

const GEO = {
  leg: new THREE.BoxGeometry(0.22, 0.78, 0.26),
  boot: new THREE.BoxGeometry(0.24, 0.16, 0.34),
  torso: new THREE.BoxGeometry(0.52, 0.62, 0.3),
  vest: new THREE.BoxGeometry(0.56, 0.4, 0.34),
  head: new THREE.BoxGeometry(0.24, 0.26, 0.24),
  helmet: new THREE.SphereGeometry(0.19, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.62),
  arm: new THREE.BoxGeometry(0.14, 0.5, 0.16),
  gun: new THREE.BoxGeometry(0.07, 0.1, 0.62),
  gunMag: new THREE.BoxGeometry(0.05, 0.16, 0.08),
};

export function buildSoldier(opts = {}) {
  const bodyCol = opts.body ?? 0x39424c;
  const vestCol = opts.vest ?? 0x232a31;
  const accent = opts.accent ?? 0xcc3322;
  const matBody = new THREE.MeshStandardMaterial({ color: bodyCol, roughness: 0.85, metalness: 0.05 });
  const matVest = new THREE.MeshStandardMaterial({ color: vestCol, roughness: 0.7, metalness: 0.25 });
  const matSkin = new THREE.MeshStandardMaterial({ color: 0xc79a72, roughness: 0.8 });
  const matAccent = new THREE.MeshStandardMaterial({ color: accent, roughness: 0.6, emissive: accent, emissiveIntensity: 0.25 });
  const matGun = new THREE.MeshStandardMaterial({ color: 0x1a1d21, roughness: 0.5, metalness: 0.8 });

  const root = new THREE.Group();
  const hips = new THREE.Group();
  hips.position.y = 0.86;
  root.add(hips);

  const legL = new THREE.Group();
  legL.position.set(-0.14, 0, 0);
  const legLMesh = new THREE.Mesh(GEO.leg, matBody);
  legLMesh.position.y = -0.39;
  const bootL = new THREE.Mesh(GEO.boot, matVest);
  bootL.position.set(0, -0.78, 0.04);
  legL.add(legLMesh, bootL);
  const legR = legL.clone();
  legR.position.x = 0.14;
  hips.add(legL, legR);

  const upper = new THREE.Group();
  upper.position.y = 0.02;
  hips.add(upper);

  const torso = new THREE.Mesh(GEO.torso, matBody);
  torso.position.y = 0.32;
  const vest = new THREE.Mesh(GEO.vest, matVest);
  vest.position.y = 0.34;
  upper.add(torso, vest);

  const badge = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.09, 0.02), matAccent);
  badge.position.set(0.16, 0.42, 0.17);
  upper.add(badge);

  if (opts.plate) {
    const plateMat = new THREE.MeshStandardMaterial({ color: 0x1b1e24, roughness: 0.5, metalness: 0.7 });
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.5, 0.1), plateMat);
    plate.position.set(0, 0.36, 0.19);
    const shoulders = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.16, 0.4), plateMat);
    shoulders.position.set(0, 0.6, 0);
    upper.add(plate, shoulders);
  }

  const headGroup = new THREE.Group();
  headGroup.position.y = 0.78;
  const head = new THREE.Mesh(GEO.head, matSkin);
  const helmet = new THREE.Mesh(GEO.helmet, matVest);
  helmet.position.y = 0.04;
  headGroup.add(head, helmet);
  upper.add(headGroup);

  const armL = new THREE.Group();
  armL.position.set(-0.33, 0.52, 0);
  const armLMesh = new THREE.Mesh(GEO.arm, matBody);
  armLMesh.position.y = -0.22;
  armL.add(armLMesh);
  const armR = new THREE.Group();
  armR.position.set(0.33, 0.52, 0);
  const armRMesh = new THREE.Mesh(GEO.arm, matBody);
  armRMesh.position.y = -0.22;
  armR.add(armRMesh);
  upper.add(armL, armR);

  const gun = new THREE.Group();
  const gunBody = new THREE.Mesh(GEO.gun, matGun);
  const gunMag = new THREE.Mesh(GEO.gunMag, matGun);
  gunMag.position.set(0, -0.1, 0.05);
  gun.add(gunBody, gunMag);
  gun.position.set(0.2, 0.44, 0.3);
  upper.add(gun);

  root.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });

  return { root, hips, upper, legL, legR, armL, armR, headGroup, gun, mats: { matBody, matVest, matAccent } };
}

const healthCanvas = () => {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 20;
  return c;
};


// Four enemy archetypes. Each one changes how the fight feels, not just the numbers.
export const BOT_CLASSES = {
  rifle: {
    label: 'לוחם', hp: 100, speed: 3.4, acc: 0.58, dmg: 9, interval: 0.55, range: 95,
    preferred: [10, 24], accent: 0xd83a2a, body: 0x3a434d, scale: 1, armor: 0,
  },
  rusher: {
    label: 'מסתער', hp: 78, speed: 5.4, acc: 0.4, dmg: 7, interval: 0.26, range: 46,
    preferred: [2, 8], accent: 0xff9226, body: 0x4a3a2c, scale: 0.94, armor: 0,
  },
  sniper: {
    label: 'צלף', hp: 88, speed: 2.4, acc: 0.86, dmg: 27, interval: 1.7, range: 175,
    preferred: [42, 80], accent: 0x9bff5a, body: 0x2c3a2c, scale: 1.02, armor: 0, laser: true,
  },
  heavy: {
    label: 'כבד', hp: 240, speed: 2.3, acc: 0.5, dmg: 13, interval: 0.42, range: 70,
    preferred: [8, 20], accent: 0xff2a6d, body: 0x2b2b33, scale: 1.2, armor: 60, plate: true,
  },
};

export class Bot {
  constructor(game, pos, opts = {}) {
    this.game = game;
    this.pos = pos.clone();
    this.vel = new THREE.Vector3();
    const cls = BOT_CLASSES[opts.className || 'rifle'] || BOT_CLASSES.rifle;
    this.faction = opts.faction || 'enemy';
    this.cls = cls;
    this.className = cls.label;
    this.hp = this.maxHp = Math.round(cls.hp * (opts.hpMul || 1));
    this.armor = Math.round(cls.armor * (opts.hpMul || 1));
    this.speed = cls.speed;
    this.accuracy = Math.min(0.92, cls.acc + (opts.accBonus || 0));
    this.dmg = cls.dmg * (opts.dmgMul || 1);
    this.interval = cls.interval;
    this.range = cls.range;
    this.preferred = cls.preferred[0] + Math.random() * (cls.preferred[1] - cls.preferred[0]);
    this.state = 'patrol';
    this.alert = false;
    this.dead = false;
    this.deadT = 0;
    this.headshot = false;
    this.fireCd = 1 + Math.random();
    this.losT = Math.random() * 0.2;
    this.hasLos = false;
    this.patrolTarget = new THREE.Vector3();
    this.strafeDir = Math.random() < 0.5 ? 1 : -1;
    this.strafeT = 1 + Math.random() * 2;
    this.t = Math.random() * 10;
    this.animPhase = 0;
    this.dist = 999;
    this.spawnT = 0;

    this.model = buildSoldier({ accent: cls.accent, body: cls.body, plate: cls.plate });
    this.root = this.model.root;
    this.root.scale.setScalar(cls.scale);
    this.root.position.copy(this.pos);
    game.scene.add(this.root);

    this.hit = [];
    this.root.traverse((o) => {
      if (!o.isMesh) return;
      o.userData.bot = this;
      o.userData.part = o === this.model.headGroup.children[0] ? 'head'
        : (o === this.model.legL.children[0] || o === this.model.legR.children[0]) ? 'leg'
        : (o === this.model.headGroup.children[1] ? 'head' : 'body');
      this.hit.push(o);
    });

    this.hpCanvas = healthCanvas();
    this.hpTex = new THREE.CanvasTexture(this.hpCanvas);
    this.hpTex.colorSpace = THREE.SRGBColorSpace;
    this.hpSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.hpTex, depthTest: false, transparent: true, opacity: 0 }));
    this.hpSprite.scale.set(1.15, 0.18, 1);
    this.hpSprite.position.y = 2.15;
    this.root.add(this.hpSprite);
    this._drawHp();

    if (cls.laser) {
      const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, 1)]);
      this.laser = new THREE.Line(geo, new THREE.LineBasicMaterial({
        color: 0xff3b3b, transparent: true, opacity: 0.55, depthWrite: false, toneMapped: false,
      }));
      this.laser.frustumCulled = false;
      this.laser.visible = false;
      game.scene.add(this.laser);
    }

    this._pickPatrol();
    // spawn-in flash
    game.fx.muzzle(this.pos.clone().setY(this.pos.y + 1.1), new THREE.Vector3(0, 1, 0), 2.2);
  }

  _drawHp() {
    const c = this.hpCanvas, x = c.getContext('2d');
    x.clearRect(0, 0, 128, 20);
    x.fillStyle = 'rgba(0,0,0,.6)';
    x.fillRect(0, 0, 128, 20);
    const f = Math.max(0, this.hp / this.maxHp);
    const g = x.createLinearGradient(0, 0, 128, 0);
    g.addColorStop(0, '#ff3b46'); g.addColorStop(1, '#ff9160');
    x.fillStyle = g;
    x.fillRect(2, 2, 124 * f, 16);
    x.strokeStyle = 'rgba(255,255,255,.5)';
    x.lineWidth = 2;
    x.strokeRect(1, 1, 126, 18);
    this.hpTex.needsUpdate = true;
  }

  _pickPatrol() {
    const p = this.pos;
    const a = Math.random() * Math.PI * 2;
    const r = 8 + Math.random() * 22;
    this.patrolTarget.set(p.x + Math.cos(a) * r, 0, p.z + Math.sin(a) * r);
    if (this.game.world.pointInsideBuilding(this.patrolTarget.x, this.patrolTarget.z, 2)) {
      this.patrolTarget.set(p.x, 0, p.z);
    }
  }

  takeDamage(amount, part, dir, game) {
    if (this.dead) return false;
    if (this.armor > 0) {
      const soaked = Math.min(this.armor, amount * 0.45);
      this.armor -= soaked;
      amount -= soaked;
    }
    this.hp -= amount;
    this.alert = true;
    this.hpSprite.material.opacity = 1;
    this._drawHp();
    // hit flash
    this.flashT = 0.09;
    game.fx.blood(new THREE.Vector3(this.pos.x, this.pos.y + (part === 'head' ? 1.62 : 1.1), this.pos.z), dir);
    if (this.hp <= 0) {
      this.die(part === 'head', game);
      return true;
    }
    // get pushed a little
    this.vel.addScaledVector(dir, 0.7);
    return false;
  }

  die(headshot, game) {
    this.dead = true;
    this.deadT = 0;
    this.headshot = headshot;
    this.hpSprite.visible = false;
    for (const h of this.hit) h.userData.bot = null;
    game.onBotKilled(this, headshot);
  }

  canSee(game) {
    const from = new THREE.Vector3(this.pos.x, this.pos.y + 1.55, this.pos.z);
    const to = game.player.aimPoint();
    const dir = to.clone().sub(from);
    const len = dir.length();
    if (len > 200) return false;
    dir.normalize();
    const ray = new THREE.Raycaster(from, dir, 0.1, len);
    const hits = ray.intersectObjects(game.botTargets(), false);
    if (!hits.length) return true;
    return false;
  }

  shoot(game) {
    const from = new THREE.Vector3(this.pos.x, this.pos.y + 1.45, this.pos.z);
    const target = game.player.aimPoint();
    // bots aim at the player body, with accuracy based on skill and distance
    const dist = target.distanceTo(from);
    const spreadBase = 0.055 + dist * 0.0011;
    const spread = spreadBase * (2.1 - this.accuracy);
    const dir = target.clone().sub(from).normalize();
    dir.x += (Math.random() - 0.5) * spread * 2;
    dir.y += (Math.random() - 0.5) * spread * 2;
    dir.z += (Math.random() - 0.5) * spread * 2;
    dir.normalize();

    this.model.gun.updateWorldMatrix(true, false);
    const muzzle = new THREE.Vector3(0.2, 0.44, 0.66).applyMatrix4(this.model.upper.matrixWorld);
    game.fx.muzzle(muzzle, dir, 0.85);
    game.audio.shot('rifle', from.distanceTo(game.player.pos), this._pan(game));

    const ray = new THREE.Raycaster(from, dir, 0.2, this.range + 40);
    const targets = game.botTargets();
    const playerHit = game.player.hitSphere();
    if (playerHit) targets.push(playerHit);
    const hits = ray.intersectObjects(targets, false);
    const end = from.clone().addScaledVector(dir, this.range + 40);
    if (hits.length) {
      end.copy(hits[0].point);
      const h = hits[0].object;
      if (h.userData.player) {
        game.player.damage(this.dmg * (0.85 + Math.random() * 0.3), this.pos, game);
        game.fx.impact(hits[0].point, hits[0].face ? hits[0].face.normal.clone().transformDirection(hits[0].object.matrixWorld) : dir.negate(), 'blood');
      } else if (h.userData.vehicle) {
        h.userData.vehicle.damage(this.dmg * 0.8, game);
        game.fx.impact(hits[0].point, hits[0].face ? hits[0].face.normal.clone().transformDirection(hits[0].object.matrixWorld) : new THREE.Vector3(0, 1, 0), 'metal');
      } else if (h.userData.barrel) {
        game.damageBarrel(h.userData.barrel, this.dmg, hits[0].point);
      } else {
        game.fx.impact(hits[0].point, hits[0].face ? hits[0].face.normal.clone().transformDirection(hits[0].object.matrixWorld) : new THREE.Vector3(0, 1, 0), 'concrete');
        if (Math.random() < 0.5) game.fx.decal(hits[0].point, hits[0].face ? hits[0].face.normal.clone().transformDirection(hits[0].object.matrixWorld) : new THREE.Vector3(0, 1, 0));
      }
    }
    game.fx.tracer(muzzle, end, 0xffb070, 0.8);
  }

  _pan(game) {
    const p = game.player;
    const rel = this.pos.clone().sub(p.pos);
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(p.camera.quaternion);
    return THREE.MathUtils.clamp(rel.normalize().dot(right), -1, 1) * 0.75;
  }

  update(dt, game) {
    this.t += dt;
    if (this.dead) {
      this.deadT += dt;
      const k = Math.min(1, this.deadT / 0.55);
      this.root.rotation.x = -Math.PI / 2 * k * 0.92;
      this.root.position.y = this.pos.y + 0.1 * k;
      if (this.deadT > 4) {
        this.root.position.y -= dt * 0.6;
        this.root.scale.setScalar(Math.max(0.01, 1 - (this.deadT - 4) * 0.35));
      }
      return;
    }

    // hit flash
    if (this.flashT > 0) {
      this.flashT -= dt;
      const on = this.flashT > 0;
      this.model.mats.matBody.emissive.setHex(on ? 0xff2020 : 0x000000);
      this.model.mats.matBody.emissiveIntensity = on ? 0.8 : 0;
    }

    const player = game.player;
    const toPlayer = new THREE.Vector3().subVectors(player.pos, this.pos);
    this.dist = toPlayer.length();
    const flat = new THREE.Vector3(toPlayer.x, 0, toPlayer.z);
    const flatLen = flat.length();

    this.losT -= dt;
    if (this.losT <= 0) {
      this.losT = 0.16 + Math.random() * 0.12;
      this.hasLos = this.dist < this.range + 20 && this.canSee(game);
      if (this.hasLos) this.alert = true;
    }
    if (this.dist < 26) this.alert = true;

    // face the player when engaged, otherwise face where we walk
    let desiredYaw = null;
    if (this.alert && flatLen > 0.1) desiredYaw = Math.atan2(flat.x, flat.z);

    let move = new THREE.Vector3();
    if (!this.alert) {
      // patrol
      const d = new THREE.Vector3(this.patrolTarget.x - this.pos.x, 0, this.patrolTarget.z - this.pos.z);
      if (d.length() < 2.2) this._pickPatrol();
      else move.copy(d).normalize();
      if (move.lengthSq() > 0) desiredYaw = Math.atan2(move.x, move.z);
    } else {
      // engage: close distance or hold and strafe
      const dirTo = flatLen > 0.001 ? flat.clone().normalize() : new THREE.Vector3();
      this.strafeT -= dt;
      if (this.strafeT <= 0) { this.strafeT = 1.1 + Math.random() * 2; this.strafeDir *= -1; }
      const right = new THREE.Vector3(-dirTo.z, 0, dirTo.x);
      if (!this.hasLos || flatLen > this.preferred + 6) {
        move.copy(dirTo);
      } else if (flatLen < this.preferred - 4) {
        move.copy(dirTo).multiplyScalar(-1);
      }
      move.addScaledVector(right, this.strafeDir * (this.hasLos ? 0.85 : 0.2));
      if (move.lengthSq() > 0) move.normalize();
    }

    // separation from other bots
    for (const b of game.bots.list) {
      if (b === this || b.dead) continue;
      const dx = this.pos.x - b.pos.x, dz = this.pos.z - b.pos.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < 2.4 && d2 > 0.001) {
        const d = Math.sqrt(d2);
        move.x += (dx / d) * 0.9; move.z += (dz / d) * 0.9;
      }
    }
    if (move.lengthSq() > 0) move.normalize();

    const speed = this.speed * (this.alert ? 1.0 : 0.55) * (this.hasLos ? 0.75 : 1.05);
    this.vel.x = THREE.MathUtils.lerp(this.vel.x, move.x * speed, Math.min(1, dt * 10));
    this.vel.z = THREE.MathUtils.lerp(this.vel.z, move.z * speed, Math.min(1, dt * 10));

    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.z * dt;
    game.world.resolve(this.pos, 0.45, 1.8);
    this.pos.y = game.world.groundHeightAt(this.pos.x, this.pos.z);

    // stay inside the city
    const lim = 200;
    this.pos.x = THREE.MathUtils.clamp(this.pos.x, -lim, lim);
    this.pos.z = THREE.MathUtils.clamp(this.pos.z, -lim, lim);

    // animation
    const spd = Math.hypot(this.vel.x, this.vel.z);
    this.animPhase += dt * (2 + spd * 2.4);
    const swing = Math.sin(this.animPhase * 2.2) * Math.min(0.75, spd * 0.22);
    this.model.legL.rotation.x = swing;
    this.model.legR.rotation.x = -swing;
    this.model.armL.rotation.x = -0.9 - swing * 0.2;
    this.model.armL.rotation.z = 0.55;
    this.model.armR.rotation.x = -1.15;
    this.model.armR.rotation.z = -0.25;
    this.model.upper.position.y = 0.02 + Math.abs(Math.sin(this.animPhase * 2.2)) * 0.03;
    if (this.alert) {
      this.model.armL.rotation.x = -1.35;
      this.model.armR.rotation.x = -1.5;
      this.model.armR.rotation.z = -0.5;
      this.model.armL.rotation.z = 0.62;
    }

    // smooth yaw
    if (desiredYaw !== null) {
      let diff = desiredYaw - this.root.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.root.rotation.y += diff * Math.min(1, dt * 8);
    }

    this.root.position.copy(this.pos);

    // shooting
    if (this.alert && this.hasLos && this.dist < this.range) {
      this.fireCd -= dt;
      if (this.fireCd <= 0) {
        this.fireCd = this.interval * (0.8 + Math.random() * 0.6);
        if (Math.random() < 0.85) this.shoot(game);
      }
    } else {
      this.fireCd = Math.max(this.fireCd, 0.35);
    }

    if (this.laser) {
      const show = this.alert && this.hasLos && !this.dead;
      this.laser.visible = show;
      if (show) {
        const a = new THREE.Vector3(this.pos.x, this.pos.y + 1.45, this.pos.z);
        const b = player.aimPoint();
        const arr = this.laser.geometry.attributes.position.array;
        arr[0] = a.x; arr[1] = a.y; arr[2] = a.z;
        arr[3] = b.x; arr[4] = b.y; arr[5] = b.z;
        this.laser.geometry.attributes.position.needsUpdate = true;
        this.laser.material.opacity = 0.35 + Math.sin(this.t * 12) * 0.2;
      }
    }

    if (this.hpSprite.material.opacity > 0 && this.t > 3) {
      this.hpSprite.material.opacity = Math.max(0, this.hpSprite.material.opacity - dt * 0.25);
    }
  }

  dispose(game) {
    game.scene.remove(this.root);
    if (this.laser) game.scene.remove(this.laser);
  }
}

export class Bots {
  constructor(game) {
    this.game = game;
    this.list = [];
    this.wave = 0;
    this.spawnQueue = 0;
    this.spawnTimer = 0;
    this.waveDelay = 0;
    this.waveActive = false;
  }

  get alive() { return this.list.filter((b) => !b.dead && b.faction !== 'police').length; }

  startWave() {
    this.wave++;
    const w = this.wave;
    const n = Math.min(16, 3 + Math.floor(w * 1.5));
    const queue = [];
    for (let i = 0; i < n; i++) {
      if (w >= 4 && i % 5 === 4) queue.push('heavy');
      else if (w >= 3 && i % 4 === 3) queue.push('sniper');
      else if (w >= 2 && i % 3 === 2) queue.push('rusher');
      else queue.push(w >= 6 && i % 2 === 1 ? 'rusher' : 'rifle');
    }
    this.queue = queue;
    this.spawnQueue = n;
    this.spawnTimer = 0;
    this.waveActive = true;
    this.tuning = {
      accBonus: Math.min(0.2, w * 0.014),
      hpMul: 1 + (w - 1) * 0.09,
      dmgMul: 1 + (w - 1) * 0.07,
    };
    const counts = {};
    for (const q of queue) counts[q] = (counts[q] || 0) + 1;
    const parts = Object.keys(counts).map((k) => `${counts[k]} ${BOT_CLASSES[k].label}`).join(' · ');
    this.game.hud.banner(`גל ${this.wave}`, parts);
    this.game.audio.click(180, 0.09, 0.1);
  }

  spawnOne() {
    const g = this.game;
    const cands = g.world.botSpawns
      .map((p) => ({ p, d: p.distanceTo(g.player.pos) }))
      .filter((c) => c.d > 55 && c.d < 160);
    let spot;
    if (cands.length) {
      spot = cands[(Math.random() * cands.length) | 0].p;
    } else {
      const a = Math.random() * Math.PI * 2;
      const r = 70 + Math.random() * 60;
      spot = new THREE.Vector3(g.player.pos.x + Math.cos(a) * r, 0, g.player.pos.z + Math.sin(a) * r);
    }
    const pos = spot.clone();
    pos.x += (Math.random() - 0.5) * 5;
    pos.z += (Math.random() - 0.5) * 5;
    pos.y = g.world.groundHeightAt(pos.x, pos.z);
    if (g.world.pointInsideBuilding(pos.x, pos.z, 1.2)) return;
    const className = this.queue && this.queue.length ? this.queue.shift() : 'rifle';
    this.list.push(new Bot(g, pos, { className, ...this.tuning }));
    this.spawnQueue--;
  }

  update(dt) {
    const g = this.game;
    if (this.waveActive) {
      if (this.spawnQueue > 0) {
        this.spawnTimer -= dt;
        if (this.spawnTimer <= 0 && this.alive < 12) {
          this.spawnTimer = 0.45 + Math.random() * 0.5;
          this.spawnOne();
        }
      } else if (this.alive === 0) {
        this.waveActive = false;
        this.waveDelay = 4.5;
        g.onWaveCleared(this.wave);
      }
    } else if (this.waveDelay > 0) {
      this.waveDelay -= dt;
      if (this.waveDelay <= 0) this.startWave();
    }

    for (const b of this.list) b.update(dt, g);
    // cleanup
    for (let i = this.list.length - 1; i >= 0; i--) {
      const b = this.list[i];
      if (b.dead && b.deadT > 8) { b.dispose(g); this.list.splice(i, 1); }
    }
  }

  nearest(pos, maxDist = 60) {
    let best = null, bd = maxDist;
    for (const b of this.list) {
      if (b.dead) continue;
      const d = b.pos.distanceTo(pos);
      if (d < bd) { bd = d; best = b; }
    }
    return best ? { bot: best, dist: bd } : null;
  }

  clear() {
    for (const b of this.list) b.dispose(this.game);
    this.list.length = 0;
  }
}
