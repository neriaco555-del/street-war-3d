import * as THREE from 'three';
import { WEAPONS, buildViewModel } from './weapons.js';
import { buildSoldier } from './bots.js';

const _v = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _q = new THREE.Quaternion();
const EYE = 1.66;

export class Player {
  constructor(game) {
    this.game = game;
    this.pos = new THREE.Vector3(6, 0, 30);
    this.vel = new THREE.Vector3();
    this.yaw = Math.PI;
    this.pitch = 0;
    this.keys = {};
    this.mouseDown = false;
    this.mouse2Down = false;
    this.hp = 100;
    this.maxHp = 100;
    this.armor = 100;
    this.dead = false;
    this.deadT = 0;
    this.onGround = true;
    this.crouch = false;
    this.ads = 0;
    this.recoilVis = 0;
    this.recoilPitch = 0;
    this.recoilYaw = 0;
    this.bob = 0;
    this.t = 0;
    this.vehicle = null;
    this.thirdPerson = false;
    this.switchT = 0;
    this.reloadT = 0;
    this.fireCd = 0;
    this.minigunSpin = 0;
    this.damageFlash = 0;
    this.lastDamageT = 99;
    this.sensitivity = 0.0023;
    this.cameraYaw = Math.PI;
    this.locked = false;
    this.grenades = 4;
    this.throwCd = 0;
    this.stepDist = 0;

    this.idx = 2; // AK-47
    this.ammo = WEAPONS.map((w) => ({ mag: w.mag, reserve: w.reserve }));
    this.def = WEAPONS[this.idx];

    this.camera = game.camera;
    this.camera.rotation.order = 'YXZ';

    // body for third person
    this.body = buildSoldier({ body: 0x3d4a58, vest: 0x1f2833, accent: 0x54d6ff });
    this.body.root.visible = false;
    game.scene.add(this.body.root);

    // invisible hit sphere used by bot raycasts
    this.hitMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.46, 8, 6),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.hitMesh.userData.player = true;
    this.hitMesh.visible = false;
    game.scene.add(this.hitMesh);

    this.buildViewmodel();
    this.attach();
    this.ensureSpawn();

    // never start inside a wall
  }

  ensureSpawn() {
    const w = this.game.world;
    if (!w.pointInsideBuilding(this.pos.x, this.pos.z, 1.5)) return;
    for (let r = 2; r < 80; r += 2) {
      for (let a = 0; a < 12; a++) {
        const x = this.pos.x + Math.cos(a / 12 * Math.PI * 2) * r;
        const z = this.pos.z + Math.sin(a / 12 * Math.PI * 2) * r;
        if (!w.pointInsideBuilding(x, z, 1.5)) {
          this.pos.set(x, w.groundHeightAt(x, z), z);
          return;
        }
      }
    }
  }

  // ------------------------------------------------------------------ input
  attach() {
    const canvas = this.game.canvas;

    // Physical key codes, so WASD works on Hebrew/Arabic/Russian layouts too:
    // with a Hebrew layout the *character* of the W key is "ם", not "w".
    const nameFor = (e) => {
      const c = e.code || '';
      if (c.startsWith('Key')) return c.slice(3).toLowerCase();
      if (c.startsWith('Digit')) return c.slice(5);
      if (c.startsWith('Numpad')) return c.slice(6).toLowerCase();
      const named = {
        Space: ' ', ShiftLeft: 'shift', ShiftRight: 'shift', ControlLeft: 'control',
        ControlRight: 'control', AltLeft: 'alt', AltRight: 'alt', Escape: 'escape',
        ArrowUp: 'arrowup', ArrowDown: 'arrowdown', ArrowLeft: 'arrowleft', ArrowRight: 'arrowright',
        Enter: 'enter', Tab: 'tab', Backquote: '`',
      };
      if (named[c]) return named[c];
      return (e.key || '').toLowerCase();
    };

    window.addEventListener('keydown', (e) => {
      const k = nameFor(e);
      this.keys[k] = true;
      if ([' ', 'tab', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
      if (!this.game.running || e.repeat) return;
      if (k >= '1' && k <= '8') this.select(parseInt(k, 10) - 1);
      if (k === 'r') this.reload();
      if (k === 'f') this.toggleVehicle();
      if (k === 'v') this.thirdPerson = !this.thirdPerson;
      if (k === 'c') this.crouch = !this.crouch;
      if (k === 'q') this.select((this.idx + WEAPONS.length - 1) % WEAPONS.length);
      if (k === 'g') this.throwGrenade();
    });
    window.addEventListener('keyup', (e) => { this.keys[nameFor(e)] = false; });
    window.addEventListener('blur', () => { this.keys = {}; this.mouseDown = false; this.mouse2Down = false; });

    document.addEventListener('mousemove', (e) => {
      if (!this.locked || !this.game.running) return;
      const s = this.sensitivity * (this.ads > 0.5 ? 0.55 : 1);
      this.yaw -= e.movementX * s;
      this.pitch -= e.movementY * s;
      this.pitch = THREE.MathUtils.clamp(this.pitch, -1.45, 1.45);
    });

    document.addEventListener('mousedown', (e) => {
      if (!this.locked || !this.game.running) return;
      if (e.button === 0) { this.mouseDown = true; this.tryFire(); }
      if (e.button === 2) this.mouse2Down = true;
    });
    document.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.mouseDown = false;
      if (e.button === 2) this.mouse2Down = false;
    });
    document.addEventListener('contextmenu', (e) => e.preventDefault());
    document.addEventListener('wheel', (e) => {
      if (!this.locked || !this.game.running) return;
      if (e.deltaY > 0) this.select((this.idx + 1) % WEAPONS.length);
      else this.select((this.idx + WEAPONS.length - 1) % WEAPONS.length);
    }, { passive: true });

    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === canvas;
      if (!this.locked && this.game.running) this.game.pause();
    });
  }

  lock() {
    if (new URLSearchParams(location.search).has('nolock')) return;
    const canvas = this.game.canvas;
    try {
      const req = canvas.requestPointerLock?.({ unadjustedMovement: true });
      if (req && req.catch) req.catch(() => { try { canvas.requestPointerLock(); } catch (e) {} });
    } catch (e) {
      try { canvas.requestPointerLock(); } catch (e2) { /* pointer lock is a nicety, not a requirement */ }
    }
  }

  // ------------------------------------------------------------------ weapons
  buildViewmodel() {
    if (this.vm) {
      this.camera.remove(this.vm.group);
      this.vm.group.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
    }
    this.vm = buildViewModel(this.def.id);
    this.vm.group.position.set(0.26, -0.26, -0.46);
    this.camera.add(this.vm.group);
    this.game.scene.add(this.camera);
    this.game.hud.setWeapon(this.def, this.ammo[this.idx].mag, this.ammo[this.idx].reserve);
  }

  select(i) {
    if (this.vehicle) return;
    if (i === this.idx || this.dead) return;
    this.idx = i;
    this.def = WEAPONS[i];
    this.switchT = 0.4;
    this.reloadT = 0;
    this.game.audio.click(300, 0.05, 0.12);
    this.buildViewmodel();
  }

  reload() {
    if (this.vehicle || this.dead) return;
    const a = this.ammo[this.idx];
    if (this.reloadT > 0 || a.mag >= this.def.mag || a.reserve <= 0) return;
    this.reloadT = this.def.reload;
    this.game.audio.click(180, 0.06, 0.16);
    setTimeout(() => this.game.audio.click(140, 0.05, 0.14), 320);
    setTimeout(() => this.game.audio.click(260, 0.05, 0.14), 720);
  }

  _finishReload() {
    const a = this.ammo[this.idx];
    const need = this.def.mag - a.mag;
    const take = Math.min(need, a.reserve);
    a.mag += take;
    a.reserve -= take;
    this.game.hud.setAmmo(a.mag, a.reserve, this.def);
  }

  tryFire() {
    if (this.dead || this.reloadT > 0 || this.vehicle) return;
    const a = this.ammo[this.idx];
    if (a.mag <= 0) {
      this.game.audio.click(90, 0.05, 0.12);
      this.reload();
      return;
    }
    if (this.fireCd > 0) return;
    this.fireCd = 60 / this.def.rpm;
    if (!this.def.auto && !this.mouseDown) return;
    this.fire();
  }

  fire() {
    const def = this.def;
    const a = this.ammo[this.idx];
    a.mag--;
    this.game.hud.setAmmo(a.mag, a.reserve, def);
    this.game.audio.shot(def.sound, 0, 0);
    this.game.fx.shake = Math.min(1, this.game.fx.shake + def.recoil * 0.045);

    // camera kick
    this.recoilPitch = Math.min(0.14, this.recoilPitch + def.recoil * 0.0075);
    this.recoilYaw = (Math.random() - 0.5) * def.recoil * 0.004;
    this.recoilVis = Math.min(1, this.recoilVis + def.recoil * 0.14);
    this.pitch += def.recoil * 0.008 * (this.crouch ? 0.7 : 1);
    this.yaw += (Math.random() - 0.5) * def.recoil * 0.004;

    const origin = this.camera.getWorldPosition(new THREE.Vector3());
    const dirBase = this.camera.getWorldDirection(new THREE.Vector3());
    const spreadDeg = (this.ads > 0.5 ? def.adsSpread : def.spread) * (this.crouch ? 0.72 : 1)
      * (Math.hypot(this.vel.x, this.vel.z) > 3 ? 1.25 : 1);
    const spreadRad = THREE.MathUtils.degToRad(spreadDeg);

    this.vm.group.updateMatrixWorld(true);
    const muzzle = this.vm.muzzle.clone().applyMatrix4(this.vm.group.matrixWorld);

    if (def.projectile) {
      const dir = dirBase.clone();
      dir.x += (Math.random() - 0.5) * spreadRad;
      dir.y += (Math.random() - 0.5) * spreadRad;
      dir.z += (Math.random() - 0.5) * spreadRad;
      this.game.spawnRocket(muzzle, dir.normalize(), def.dmg, def.splash, null);
      this.game.fx.muzzle(muzzle, dir, 1.8);
      this.game.fx.smoke(muzzle, 0.7, 0.8);
      return;
    }

    const targets = this.game.shootTargets();
    const ray = new THREE.Raycaster();
    let anyHead = false, anyHit = false;

    for (let i = 0; i < def.pellets; i++) {
      const dir = dirBase.clone();
      const r = spreadRad * Math.sqrt(Math.random());
      const ang = Math.random() * Math.PI * 2;
      const right = new THREE.Vector3(1, 0, 0).applyQuaternion(this.camera.quaternion);
      const up = new THREE.Vector3(0, 1, 0).applyQuaternion(this.camera.quaternion);
      dir.addScaledVector(right, Math.cos(ang) * r).addScaledVector(up, Math.sin(ang) * r);
      dir.normalize();
      ray.set(origin, dir);
      ray.far = def.range;
      const hits = ray.intersectObjects(targets, false);
      const end = origin.clone().addScaledVector(dir, def.range);
      if (hits.length) {
        const h = hits[0];
        end.copy(h.point);
        const obj = h.object;
        const n = h.face ? h.face.normal.clone().transformDirection(h.object.matrixWorld) : dir.clone().negate();
        if (obj.userData.bot) {
          const head = obj.userData.part === 'head';
          const dmg = def.dmg * (head ? def.head : 1);
          obj.userData.bot.takeDamage(dmg, obj.userData.part, dir, this.game);
          anyHead = anyHead || head;
          anyHit = true;
          this.game.hud.hit(head);
          this.game.hud.damageNumber(h.point, dmg, head);
          this.game.audio.hit(head);
        } else if (obj.userData.vehicle) {
          obj.userData.vehicle.damage(def.dmg * 0.6, this.game);
          this.game.fx.impact(h.point, n, 'metal');
        } else if (obj.userData.barrel) {
          this.game.damageBarrel(obj.userData.barrel, def.dmg, h.point);
        } else {
          this.game.fx.impact(h.point, n, 'concrete');
          if (Math.random() < 0.7) this.game.fx.decal(h.point, n);
        }
      }
      this.game.fx.tracer(muzzle, end, def.tracer, i === 0 ? 1 : 0.7);
    }
    this.game.fx.muzzle(muzzle, dirBase, this.def.pellets > 1 ? 1.6 : 1);

    if (anyHit) this.game.stats.shotsHit += 1;
    this.game.stats.shotsFired += 1;
  }

  throwGrenade() {
    if (this.dead || this.vehicle || this.grenades <= 0 || this.throwCd > 0) return;
    this.grenades--;
    this.throwCd = 0.6;
    this.game.hud.setGrenades(this.grenades);
    const dir = this.camera.getWorldDirection(new THREE.Vector3());
    const origin = this.camera.getWorldPosition(new THREE.Vector3()).addScaledVector(dir, 0.4);
    this.game.throwGrenade(origin, dir, this);
    this.game.audio.click(140, 0.06, 0.1);
    // a little arm animation: kick the viewmodel down
    this.recoilVis = Math.min(1, this.recoilVis + 0.35);
  }

  // ------------------------------------------------------------------ vehicles
  toggleVehicle() {
    if (this.dead) return;
    if (this.vehicle) { this.exitVehicle(); return; }
    const near = this.game.vehicles.nearest(this.pos, 4.6);
    if (!near) return;
    const v = near.veh;
    const dist = v.pos.distanceTo(this.pos);
    if (dist < 4.6 && Math.abs(v.pos.y - this.pos.y) < 3.5) v.enter(this);
  }

  enterVehicle(v) {
    this.vehicle = v;
    this.body.root.visible = false;
    this.game.hud.setVehicle(v);
    this.game.hud.prompt(null);
    this.mouseDown = false;
    this.ads = 0;
    if (this.vm) this.vm.group.visible = false;
    this.game.hud.setScope(false);
  }

  exitVehicle() {
    if (!this.vehicle) return;
    const v = this.vehicle;
    v.exit();
    const off = new THREE.Vector3(Math.cos(v.yaw) * 2.6, 0, -Math.sin(v.yaw) * 2.6);
    this.pos.set(v.pos.x + off.x, v.pos.y, v.pos.z + off.z);
    this.pos.y = Math.max(this.pos.y, this.game.world.groundHeightAt(this.pos.x, this.pos.z));
    this.vel.set(0, 0, 0);
    this.onGround = false;
    this.vehicle = null;
    if (this.vm) this.vm.group.visible = true;
    this.game.hud.setVehicle(null);
  }

  ejectFromVehicle(game, hurt) {
    this.stayPutAfterEject = true;
    const v = this.vehicle;
    if (!v) return;
    v.exit();
    this.vehicle = null;
    if (hurt) this.damage(45, v.pos, game);
    this.pos.y = Math.max(game.world.groundHeightAt(this.pos.x, this.pos.z), v.pos.y);
    if (this.vm) this.vm.group.visible = true;
    game.hud.setVehicle(null);
  }

  // ------------------------------------------------------------------ combat
  aimPoint() {
    if (this.vehicle) return this.vehicle.pos.clone().add(new THREE.Vector3(0, 1, 0));
    return new THREE.Vector3(this.pos.x, this.pos.y + (this.crouch ? 1.0 : 1.3), this.pos.z);
  }

  hitSphere() { return this.hitMesh; }

  damage(amount, from, game) {
    if (this.dead || game.player === null) return;
    if (this.vehicle) {
      this.vehicle.damage(amount * 1.2, game);
      return;
    }
    let dmg = amount;
    if (this.armor > 0) {
      const absorbed = Math.min(this.armor, dmg * 0.65);
      this.armor -= absorbed;
      dmg -= absorbed;
    }
    this.hp -= dmg;
    // where did that come from? (screen-relative wedge)
    if (from) {
      const dx = from.x - this.pos.x;
      const dz = from.z - this.pos.z;
      const rel = Math.atan2(dx, dz) - (this.yaw + Math.PI);
      game.hud.hitDirection(-rel * 180 / Math.PI);
    }
    this.damageFlash = Math.min(0.8, this.damageFlash + 0.28);
    this.lastDamageT = 0;
    game.audio.hurt();
    game.hud.setHealth(Math.max(0, this.hp), this.armor);
    game.hud.damageFlash(this.damageFlash);
    game.fx.shake = Math.min(1, game.fx.shake + 0.1);
    this.game.hud.el.vignette.style.opacity = this.damageFlash;
    if (this.hp <= 0) this.die(game);
  }

  die(game) {
    if (this.dead) return;
    this.dead = true;
    this.deadT = 0;
    if (this.vehicle) this.ejectFromVehicle(game, false);
    this.hp = 0;
    game.hud.setHealth(0, this.armor);
    game.hud.banner('חיסול', 'חזרה לשטח בעוד רגע', 2.4);
    game.audio.explosion(0, 0);
    this.body.root.visible = false;
  }

  respawn(game) {
    const spots = game.world.botSpawns.length ? game.world.botSpawns : [new THREE.Vector3(0, 0, 0)];
    let best = spots[0], bd = -1;
    for (let i = 0; i < 14; i++) {
      const s = spots[(Math.random() * spots.length) | 0];
      let min = 999;
      for (const b of game.bots.list) {
        if (b.dead) continue;
        min = Math.min(min, b.pos.distanceTo(s));
      }
      if (min > bd) { bd = min; best = s; }
    }
    this.pos.copy(best);
    this.pos.y = game.world.groundHeightAt(best.x, best.z);
    this.vel.set(0, 0, 0);
    this.hp = 100;
    this.armor = 100;
    this.dead = false;
    this.ammo = WEAPONS.map((w, i) => ({
      mag: w.mag,
      reserve: i === this.idx ? w.reserve : Math.floor(w.reserve * 0.5),
    }));
    this.game.hud.setAmmo(this.ammo[this.idx].mag, this.ammo[this.idx].reserve, this.def);
    this.game.hud.setHealth(this.hp, this.armor);
    this.game.hud.setVehicle(null);
    this.grenades = 4;
    this.game.hud.setGrenades(this.grenades);
    this.damageFlash = 0;
    this.game.hud.el.vignette.style.opacity = 0;
    if (this.vm) this.vm.group.visible = true;
  }

  // ------------------------------------------------------------------ update
  update(dt, game) {
    this.t += dt;
    this.lastDamageT += dt;
    this.damageFlash = Math.max(0, this.damageFlash - dt * 1.6);
    if (this.lastDamageT > 5 && this.hp < 100 && !this.dead) {
      this.hp = Math.min(100, this.hp + dt * 5);
      game.hud.setHealth(this.hp, this.armor);
    }
    if (this.dead) {
      this.deadT += dt;
      if (this.deadT > 2.6) this.respawn(game);
      this._updateCamera(dt, game);
      return;
    }

    this.ads = THREE.MathUtils.lerp(this.ads, this.mouse2Down && !this.vehicle ? 1 : 0, Math.min(1, dt * 12));
    this.recoilVis = Math.max(0, this.recoilVis - dt * 3.5);
    this.recoilPitch *= Math.max(0, 1 - dt * 9);
    this.recoilYaw *= Math.max(0, 1 - dt * 9);

    if (this.vehicle) {
      this.pos.copy(this.vehicle.pos);
      this._updateCamera(dt, game);
      this._updateHudVehicle(game);
      return;
    }

    // ---- movement
    const k = this.keys;
    let ix = 0, iz = 0;
    if (k['w'] || k['arrowup']) iz -= 1;
    if (k['s'] || k['arrowdown']) iz += 1;
    if (k['a'] || k['arrowleft']) ix -= 1;
    if (k['d'] || k['arrowright']) ix += 1;
    const sprint = k['shift'] && !this.ads && !this.crouch;
    const speed = this.crouch ? 2.6 : this.ads > 0.5 ? 3.3 : sprint ? 9.2 : 5.4;

    const fwd = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const wish = new THREE.Vector3().addScaledVector(fwd, -iz).addScaledVector(right, ix);
    if (wish.lengthSq() > 0) wish.normalize();

    const accel = this.onGround ? 12 : 4;
    this.vel.x = THREE.MathUtils.lerp(this.vel.x, wish.x * speed, Math.min(1, dt * accel));
    this.vel.z = THREE.MathUtils.lerp(this.vel.z, wish.z * speed, Math.min(1, dt * accel));

    if (k[' '] && this.onGround) {
      this.vel.y = 6.4;
      this.onGround = false;
      game.audio.click(120, 0.05, 0.08);
    }
    this.vel.y -= 19 * dt;

    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.z * dt;
    this.pos.y += this.vel.y * dt;

    game.world.resolve(this.pos, 0.42, 1.75);
    const gh = game.world.groundHeightAt(this.pos.x, this.pos.z);
    if (this.pos.y <= gh) {
      if (!this.onGround && this.vel.y < -8) game.audio.click(100, 0.06, 0.12);
      this.pos.y = gh;
      this.vel.y = 0;
      this.onGround = true;
    } else {
      this.onGround = false;
    }

    // keep the player inside the map
    this.pos.x = THREE.MathUtils.clamp(this.pos.x, -198, 198);
    this.pos.z = THREE.MathUtils.clamp(this.pos.z, -198, 198);

    // ---- footsteps
    const groundSpeed = Math.hypot(this.vel.x, this.vel.z);
    if (this.onGround && groundSpeed > 0.7) {
      this.stepDist += groundSpeed * dt;
      const stride = sprint ? 2.0 : 2.5;
      if (this.stepDist > stride) {
        this.stepDist = 0;
        game.audio.step(sprint);
      }
    } else {
      this.stepDist = Math.min(this.stepDist, 1.4);
    }

    // ---- weapon timers
    this.throwCd = Math.max(0, this.throwCd - dt);
    this.fireCd = Math.max(0, this.fireCd - dt);
    if (this.reloadT > 0) {
      this.reloadT -= dt;
      if (this.reloadT <= 0) { this.reloadT = 0; this._finishReload(); }
    }
    if (this.switchT > 0) this.switchT = Math.max(0, this.switchT - dt);

    if (this.mouseDown && this.def.auto && !this.reloadT) this.tryFire();
    if (this.mouseDown && this.def.spin) this.minigunSpin += dt * 26;
    else this.minigunSpin *= 0.9;
    if (this.vm.spin) this.vm.spin.rotation.z = this.minigunSpin;

    // auto reload when dry
    if (this.ammo[this.idx].mag === 0 && this.reloadT === 0 && this.ammo[this.idx].reserve > 0) this.reload();

    // ---- prompt for vehicles
    if (!this.dead && !this.vehicle) {
      const near = game.vehicles.nearest(this.pos, 4.6);
      if (near) game.hud.prompt(`להיכנס ל${near.veh.name}`);
      else game.hud.prompt(null);
    }

    this._updateCamera(dt, game);
    this._updateViewmodel(dt, game);
    this._updateBody();
  }

  _updateCamera(dt, game) {
    const cam = this.camera;
    if (this.vehicle) {
      const { pos, look } = this.vehicle.cameraTarget();
      const desired = pos.clone();
      if (!this._camLerp) this._camLerp = desired.clone();
      this._camLerp.lerp(desired, Math.min(1, dt * 6));
      cam.position.copy(this._camLerp);
      cam.lookAt(look);
      cam.fov = THREE.MathUtils.lerp(cam.fov, 74, Math.min(1, dt * 5));
      cam.updateProjectionMatrix();
      cam.rotation.z += (this.vehicle.roll || 0) * 0.35;
      game.hud.setScope(false);
      this.thirdPerson = false;
      return;
    }
    this._camLerp = null;

    const bobSpeed = Math.hypot(this.vel.x, this.vel.z);
    this.bob += dt * bobSpeed * 1.5;
    const bobY = this.onGround ? Math.sin(this.bob * 2) * Math.min(0.045, bobSpeed * 0.006) : 0;

    const eyeY = this.pos.y + (this.crouch ? 1.05 : EYE) + bobY;
    const shake = game.fx.takeShake();
    const shakeAmt = shake * 0.06;

    // recoil pushed onto camera
    const finalPitch = this.pitch + this.recoilPitch + (Math.random() - 0.5) * shakeAmt;
    const finalYaw = this.yaw + this.recoilYaw + (Math.random() - 0.5) * shakeAmt;
    this.cameraYaw = this.yaw;

    const targetFov = this.ads > 0.5 ? this.def.zoom : 74;
    cam.fov = THREE.MathUtils.lerp(cam.fov, targetFov, Math.min(1, dt * 14));
    cam.updateProjectionMatrix();

    if (this.thirdPerson) {
      const dir = new THREE.Vector3(
        Math.sin(finalYaw) * Math.cos(finalPitch),
        -Math.sin(finalPitch),
        Math.cos(finalYaw) * Math.cos(finalPitch)
      );
      const rightV = new THREE.Vector3(Math.cos(finalYaw), 0, -Math.sin(finalYaw));
      const desired = new THREE.Vector3(this.pos.x, eyeY + 0.25, this.pos.z)
        .addScaledVector(dir, 3.6).addScaledVector(rightV, 0.75);
      // simple wall check
      const origin = new THREE.Vector3(this.pos.x, eyeY, this.pos.z);
      const toCam = desired.clone().sub(origin);
      const ray = new THREE.Raycaster(origin, toCam.clone().normalize(), 0.1, toCam.length());
      const hits = ray.intersectObjects(game.world.targets, false);
      if (hits.length) desired.copy(origin).addScaledVector(toCam.clone().normalize(), Math.max(0.8, hits[0].distance - 0.35));
      cam.position.copy(desired);
      cam.lookAt(origin.clone().add(new THREE.Vector3(0, 0.2, 0)));
      cam.rotation.z = 0;
      this.body.root.visible = true;
    } else {
      cam.position.set(this.pos.x, eyeY, this.pos.z);
      cam.rotation.set(finalPitch, finalYaw, Math.sin(this.bob) * Math.min(0.012, bobSpeed * 0.0015));
      this.body.root.visible = false;
      cam.rotation.order = 'YXZ';
    }

    cam.updateMatrixWorld();

    // scope
    const scoped = this.ads > 0.6 && this.def.scope;
    game.hud.setScope(scoped);
    if (this.vm) this.vm.group.visible = !scoped;
    this.hitMesh.position.set(this.pos.x, this.pos.y + 1.2, this.pos.z);
  }

  _updateBody() {
    if (!this.thirdPerson) { this.body.root.visible = false; return; }
    this.body.root.position.copy(this.pos);
    this.body.root.rotation.y = this.yaw + Math.PI;
    const spd = Math.hypot(this.vel.x, this.vel.z);
    const phase = this.t * (4 + spd * 1.5);
    const swing = Math.sin(phase) * Math.min(0.7, spd * 0.18);
    this.body.legL.rotation.x = swing;
    this.body.legR.rotation.x = -swing;
    this.body.armL.rotation.x = -1.2;
    this.body.armR.rotation.x = -1.35;
    this.body.armR.rotation.z = -0.4;
    this.body.armL.rotation.z = 0.5;
    this.body.headGroup.rotation.x = -this.pitch * 0.6;
  }

  _updateViewmodel(dt, game) {
    if (!this.vm) return;
    const g = this.vm.group;
    const def = this.def;
    const ads = this.ads;

    const hip = new THREE.Vector3(0.27, -0.245, -0.46);
    const adsPos = new THREE.Vector3(...def.ads);
    const base = hip.clone().lerp(adsPos, ads);

    // sway
    const sway = Math.min(1, Math.hypot(this.vel.x, this.vel.z) / 6);
    base.x += Math.sin(this.t * 6) * 0.012 * sway * (1 - ads * 0.7);
    base.y += Math.cos(this.t * 12) * 0.009 * sway * (1 - ads * 0.7);
    base.y += Math.sin(this.t * 2.2) * 0.004 * (1 - ads);

    // recoil kick
    const kick = this.recoilVis;
    base.z += kick * 0.075;
    base.y += kick * 0.012;

    // switch animation
    if (this.switchT > 0) {
      const f = this.switchT / 0.4;
      base.y -= f * 0.35;
    }
    // reload animation
    if (this.reloadT > 0) {
      const total = def.reload;
      const f = 1 - this.reloadT / total;
      const drop = Math.sin(Math.min(1, f * 1.05) * Math.PI);
      base.y -= drop * 0.26;
      base.z += drop * 0.1;
      g.rotation.z = drop * 0.5;
      g.rotation.x = -drop * 0.55;
    } else {
      g.rotation.x = THREE.MathUtils.lerp(g.rotation.x, -kick * 0.22, Math.min(1, dt * 16));
      g.rotation.z = THREE.MathUtils.lerp(g.rotation.z, 0, Math.min(1, dt * 12));
    }
    g.position.lerp(base, Math.min(1, dt * 18));
    g.rotation.y = THREE.MathUtils.lerp(g.rotation.y, 0, Math.min(1, dt * 10));
  }

  _updateHudVehicle(game) {
    const v = this.vehicle;
    game.hud.setVehicle(v);
    if (v.speedKmh) game.hud.setVehicle(v);
  }
}
