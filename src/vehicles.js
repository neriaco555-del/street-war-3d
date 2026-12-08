import * as THREE from 'three';
import { buildCarModel, buildHeliModel } from './carmodels.js';
import { CarDynamics } from './vehiclePhysics.js';

const CAR_COLORS = [0x9b1c26, 0x1f3f66, 0x2a2d33, 0xb8bcc4, 0x214a3a, 0x7a4a12, 0x5a1a5a, 0x15181c];
const _v = new THREE.Vector3();
const _v2 = new THREE.Vector3();

function wheel() {
  const g = new THREE.Group();
  const tire = new THREE.Mesh(
    new THREE.CylinderGeometry(0.42, 0.42, 0.3, 14),
    new THREE.MeshStandardMaterial({ color: 0x0c0e11, roughness: 0.95 })
  );
  tire.rotation.z = Math.PI / 2;
  const rim = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.22, 0.32, 8),
    new THREE.MeshStandardMaterial({ color: 0x9aa0aa, metalness: 0.95, roughness: 0.3 })
  );
  rim.rotation.z = Math.PI / 2;
  g.add(tire, rim);
  return g;
}

const TRAFFIC_TYPES = [
  ['sedan', 22], ['compact', 14], ['hatchback', 12], ['wagon', 10], ['coupe', 8],
  ['suv', 13], ['offroad', 6], ['pickup', 6], ['van', 6], ['sports', 3],
];

function pickCarType() {
  const total = TRAFFIC_TYPES.reduce((a, [, w]) => a + w, 0);
  let r = Math.random() * total;
  for (const [type, w] of TRAFFIC_TYPES) {
    r -= w;
    if (r <= 0) return type;
  }
  return 'sedan';
}

export class Car {
  constructor(game, pos, rot = 0, opts = {}) {
    this.game = game;
    this.kind = 'car';
    this.name = 'מכונית';
    this.pos = pos.clone();
    this.pos.y = 0;
    this.yaw = rot;
    this.speed = 0;
    this.steer = 0;
    this.maxSpeed = 30;
    this.accel = 10;
    this.hp = this.maxHp = 320;
    this.player = null;
    this.dead = false;
    this.engineSound = null;
    this.siren = 0;
    this.roll = 0;
    this.pitch = 0;
    this.wheelSpin = 0;
    this.smokeT = 0;
    this.parts = {};

    const type = opts.type || pickCarType();
    const color = type === 'police' ? 0x15171b : CAR_COLORS[(Math.random() * CAR_COLORS.length) | 0];
    const model = buildCarModel(type, color);
    const root = model.root;

    this.type = type;
    this.carStats = model.stats;
    this.name = model.stats.name;
    this.maxSpeed = model.stats.maxSpeed;
    this.accel = model.stats.accel;
    this.hp = this.maxHp = model.stats.hp;
    this.halfExtents = model.halfExtents;
    this.auto = opts.auto || null;
    this.policeChase = !!opts.policeChase;
    this.deployCd = 0;
    this.wheelBase = model.stats.base;
    this.chassis = model.chassis;
    this.dyn = new CarDynamics(model.stats);
    this.dyn.reset(this.pos.x, this.pos.z, this.yaw);
    this.speed = 0;
    this.pitchV = 0;
    this.rollV = 0;

    root.position.copy(this.pos);
    root.rotation.y = this.yaw;
    root.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
        o.userData.vehicle = this;
      }
    });

    // headlight beam + light pool on the road
    const head = new THREE.SpotLight(0xfff0c0, 0, 42, 0.58, 0.55, 1.35);
    head.position.set(0, 0.95, 2.2);
    head.target.position.set(0, 0, 17);
    head.visible = false;
    root.add(head, head.target);
    this.headlight = head;

    game.scene.add(root);
    this.root = root;
    this.parts = { wheels: model.wheels, body: model.hitMesh };
    this.hitMesh = model.hitMesh;
    this.lights = model.lights;
    this.sirenT = 0;
  }


  get speedKmh() { return Math.abs(this.dyn ? this.dyn.vLong : this.speed) * 3.6; }

  enter(player) {
    this.player = player;
    player.enterVehicle(this);
    this.engineSound = this.game.audio.engine('car');
    if (this.type === 'police' && this.game.police) this.game.police.add(1, 'גניבת ניידת');
    this.headlight.visible = true;
    this.headlight.intensity = 90;
    // hide driver body if visible
  }

  exit() {
    if (this.engineSound) { this.engineSound.stop(); this.engineSound = null; }
    this.headlight.intensity = 0;
    this.headlight.visible = false;
    this.player = null;
  }

  damage(amount, game) {
    if (this.dead) return;
    this.hp -= amount;
    if (this.hp <= 0) this.explode(game);
    else if (this.hp < this.maxHp * 0.35) {
      this.smokeT -= 0.016;
      if (this.smokeT <= 0) {
        this.smokeT = 0.09;
        game.fx.smoke(this.pos.clone().add(new THREE.Vector3(0, 1.2, 0)), 0.7, 1.1);
      }
    }
  }

  explode(game) {
    if (this.dead) return;
    this.dead = true;
    const p = this.pos.clone().add(new THREE.Vector3(0, 0.8, 0));
    game.fx.explosion(p, 1.5);
    game.audio.explosion(p.distanceTo(game.player.pos), 0);
    game.explodeRadius(p, 8.5, 70, this);
    if (game.onVehicleDestroyed) game.onVehicleDestroyed(this);
    if (this.player) this.player.ejectFromVehicle(game, true);
    this.root.visible = false;
    this.onFire = 0;
  }

  update(dt, game) {
    if (this.dead) return;
    const p = game.player;
    const driving = this.player === p;
    const dyn = this.dyn;

    let throttle = 0, steer = 0, brake = false, handbrake = false;

    if (driving) {
      const k = p.keys;
      throttle = (k['w'] || k['arrowup'] ? 1 : 0) - (k['s'] || k['arrowdown'] ? 1 : 0);
      steer = (k['a'] || k['arrowleft'] ? 1 : 0) - (k['d'] || k['arrowright'] ? 1 : 0);
      brake = !!k[' '];
      handbrake = !!k['shift'];
    } else if (this.policeChase) {
      const d = this.pos.distanceTo(p.pos);
      const want = Math.atan2(p.pos.x - this.pos.x, p.pos.z - this.pos.z);
      let diff = want - this.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      steer = THREE.MathUtils.clamp(diff * 1.6, -1, 1);
      throttle = d > 42 ? 1 : 0;
      brake = d < 42;
      if (Math.abs(this.speed) < 1.2 && throttle > 0) {
        this.stuckT = (this.stuckT || 0) + dt;
        if (this.stuckT > 1.4) { this.reversing = 0.9; this.stuckT = 0; }
      } else {
        this.stuckT = 0;
      }
      if (this.reversing > 0) {
        this.reversing -= dt;
        throttle = -1;
        steer = -steer;
      }
    } else if (this.auto) {
      const target = this.auto.speed;
      throttle = this.speed < target ? 0.6 : 0;
      brake = this.speed > target * 1.25;
      // hold the lane
      const laneError = this.auto.axis === 'x'
        ? (this.pos.z - this.auto.lane)
        : (this.pos.x - this.auto.lane);
      const laneLeft = this.auto.axis === 'x' ? this.auto.dir : -this.auto.dir;
      steer = THREE.MathUtils.clamp(laneError * laneLeft * 0.35, -0.35, 0.35);
    }

    dyn.step(dt, { throttle, steer, brake, handbrake });

    // world sync
    this.pos.x = dyn.x;
    this.pos.z = dyn.z;
    this.yaw = dyn.yaw;
    this.speed = dyn.vLong;

    const gh = game.world.groundHeightAt(this.pos.x, this.pos.z);
    this.pos.y = THREE.MathUtils.lerp(this.pos.y, gh, Math.min(1, dt * 8));

    // traffic wraps around the map so the streets never empty out
    if (this.auto && !driving) {
      const lim = 196;
      if (this.pos.x > lim) { this.pos.x = -lim; dyn.x = -lim; }
      if (this.pos.x < -lim) { this.pos.x = lim; dyn.x = lim; }
      if (this.pos.z > lim) { this.pos.z = -lim; dyn.z = -lim; }
      if (this.pos.z < -lim) { this.pos.z = lim; dyn.z = lim; }
    }

    // collision with the world: kill some momentum and bounce back
    const impactSpeed = Math.abs(dyn.vLong);
    const hit = game.world.resolve(this.pos, 1.18, 1.5, (c) => {
      if (c.kind === 'barrel') return;
      if (impactSpeed > 7) {
        this.damage(impactSpeed * 1.5, game);
        game.audio.click(90, 0.16, 0.3);
        game.fx.impact(this.pos.clone().add(new THREE.Vector3(0, 0.8, 0)), new THREE.Vector3(0, 1, 0), 'metal');
        if (this.player === p) game.fx.shake = Math.min(1, game.fx.shake + 0.18);
      }
    });
    if (hit) {
      dyn.x = this.pos.x;
      dyn.z = this.pos.z;
      dyn.vLong *= -0.22;
      dyn.vLat *= 0.35;
      dyn.yawRate *= 0.45;
    } else {
      dyn.x = this.pos.x;
      dyn.z = this.pos.z;
    }

    this.root.position.copy(this.pos);
    this.root.rotation.y = this.yaw;

    // suspension: dive under braking, lean in the corners
    const targetPitch = THREE.MathUtils.clamp(-dyn.ax * 0.0055, -0.075, 0.075);
    const targetRoll = THREE.MathUtils.clamp(dyn.ay * 0.0075, -0.09, 0.09);
    this.pitchV = THREE.MathUtils.lerp(this.pitchV, targetPitch, Math.min(1, dt * 7));
    this.rollV = THREE.MathUtils.lerp(this.rollV, targetRoll, Math.min(1, dt * 7));
    if (this.chassis) {
      this.chassis.rotation.x = this.pitchV;
      this.chassis.rotation.z = this.rollV;
    }
    this.roll = this.rollV;

    // wheels: spin + steering lock
    this.wheelSpin += dyn.vLong * dt * 2.2;
    this.parts.wheels.forEach((w, i) => {
      w.rotation.x = this.wheelSpin;
      if (i < 2) w.rotation.y = dyn.steerAngle;
    });

    // brake lights
    if (this.lights && this.lights.tail) {
      const lit = brake || handbrake;
      this.lights.tail.color.setRGB(lit ? 1 : 0.6, lit ? 0.13 : 0.03, lit ? 0.09 : 0.02);
    }

    // police light bar
    if (this.lights && this.lights.bar) {
      this.sirenT += dt;
      const k = Math.sin(this.sirenT * 9);
      this.lights.bar.red.color.setRGB(k > 0 ? 1 : 0.12, 0.02, 0.03);
      this.lights.bar.blue.color.setRGB(0.03, 0.05, k > 0 ? 0.15 : 1);
    }

    if (this.engineSound) {
      this.engineSound.set(Math.min(1, Math.abs(dyn.vLong) / 45), throttle > 0 ? 1 : 0.35);
    }

    // run over bots
    if (Math.abs(dyn.vLong) > 6) {
      const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
      for (const b of game.bots.list) {
        if (b.dead) continue;
        const dx = b.pos.x - this.pos.x, dz = b.pos.z - this.pos.z;
        const fwd = dx * fx + dz * fz;
        const side = Math.abs(dx * fz - dz * fx);
        if (fwd > -1.5 && fwd < 3.2 && side < 1.6) {
          b.takeDamage(220, 'body', new THREE.Vector3(fx, 0.4, fz), game);
          dyn.vLong *= 0.82;
        }
      }
    }

    // tyre smoke when the rear lets go (handbrake, hard cornering or a burnout)
    const sliding = Math.abs(dyn.vLat) > 2.2 && Math.abs(dyn.vLong) > 4;
    const burnout = throttle > 0.7 && Math.abs(dyn.vLong) < 4;
    this.smokeT = (this.smokeT || 0) - dt;
    if ((sliding || burnout || handbrake) && this.smokeT <= 0) {
      this.smokeT = 0.05;
      const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
      for (const side of [-1, 1]) {
        const p2 = new THREE.Vector3(
          this.pos.x - fx * 1.4 + Math.cos(this.yaw) * 0.9 * side,
          this.pos.y + 0.25,
          this.pos.z - fz * 1.4 - Math.sin(this.yaw) * 0.9 * side
        );
        game.fx.smoke(p2, 0.42, 0.9);
      }
    }

    if (this.hp < this.maxHp * 0.6 && Math.random() < dt * 8) {
      game.fx.smoke(this.pos.clone().add(new THREE.Vector3((Math.random() - 0.5), 1.4, (Math.random() - 0.5))), 0.6, 1.4);
    }
  }

  cameraTarget() {
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    return {
      pos: new THREE.Vector3(this.pos.x - fx * 8.2, this.pos.y + 3.4, this.pos.z - fz * 8.2),
      look: new THREE.Vector3(this.pos.x + fx * 6, this.pos.y + 1.3, this.pos.z + fz * 6),
    };
  }
}

export class Heli {
  constructor(game, pos, rot = 0) {
    this.game = game;
    this.kind = 'heli';
    this.name = 'מסוק קרב';
    this.pos = pos.clone();
    this.yaw = rot;
    this.vel = new THREE.Vector3();
    this.hp = this.maxHp = 500;
    this.player = null;
    this.dead = false;
    this.rotorSpin = 0;
    this.engineSound = null;
    this.fireCd = 0;
    this.rocketCd = 0;
    this.pitch = 0;
    this.roll = 0;

    const model = buildHeliModel();
    const root = model.root;
    this.rotor = model.rotor;
    this.trotor = model.trotor;
    this.gunPos = model.gunPos;
    this.lights = model.lights;
    this.halfExtents = new THREE.Vector3(1.1, 1.1, 3.0);

    root.position.copy(this.pos);
    root.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
        o.userData.vehicle = this;
      }
    });
    game.scene.add(root);
    this.root = root;
    this.hitMesh = model.hitMesh;
  }


  get speedKmh() { return this.vel.length() * 3.6; }

  enter(player) {
    this.player = player;
    player.enterVehicle(this);
    this.engineSound = this.game.audio.engine('heli');
  }

  exit() {
    if (this.engineSound) { this.engineSound.stop(); this.engineSound = null; }
    this.player = null;
  }

  damage(amount, game) {
    if (this.dead) return;
    this.hp -= amount;
    if (this.hp <= 0) this.explode(game);
  }

  explode(game) {
    if (this.dead) return;
    this.dead = true;
    const p = this.pos.clone();
    game.fx.explosion(p, 2);
    game.audio.explosion(p.distanceTo(game.player.pos), 0);
    game.explodeRadius(p, 11, 100, this);
    if (this.player) this.player.ejectFromVehicle(game, true);
    this.root.visible = false;
  }

  update(dt, game) {
    if (this.dead) return;
    const p = game.player;
    const driving = this.player === p;
    const k = driving ? p.keys : {};
    let fwd = 0, up = 0, yawIn = 0;
    if (driving) {
      fwd = (k['w'] || k['arrowup'] ? 1 : 0) - (k['s'] || k['arrowdown'] ? 1 : 0);
      up = (k[' '] ? 1 : 0) - ((k['shift'] || k['control']) ? 1 : 0);
      yawIn = (k['a'] || k['arrowleft'] ? 1 : 0) - (k['d'] || k['arrowright'] ? 1 : 0);
    }

    this.yaw += yawIn * 0.9 * dt;
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);

    const accel = 13;
    this.vel.x += fx * fwd * accel * dt;
    this.vel.z += fz * fwd * accel * dt;
    this.vel.y += up * 16 * dt;

    // drag / gravity
    this.vel.multiplyScalar(1 - 0.9 * dt);
    this.vel.y -= 6.5 * dt;
    if (this.vel.y < -18) this.vel.y = -18;

    this.pos.addScaledVector(this.vel, dt);

    const groundY = game.world.groundHeightAt(this.pos.x, this.pos.z) + 1.35;
    if (this.pos.y < groundY) {
      this.pos.y = groundY;
      if (this.vel.y < -4) {
        // hard landing
        this.damage(-this.vel.y * 2.2, game);
        game.fx.impact(this.pos.clone(), new THREE.Vector3(0, 1, 0), 'metal');
        game.fx.shake = Math.min(1, game.fx.shake + 0.25);
      }
      this.vel.y = Math.max(0, this.vel.y);
      this.vel.x *= 0.92; this.vel.z *= 0.92;
    }
    // ceiling
    if (this.pos.y > 190) { this.pos.y = 190; this.vel.y = Math.min(0, this.vel.y); }

    // building collision
    const hit = game.world.resolve(this.pos, 2.4, 1.4, () => {
      this.damage(Math.abs(this.vel.length()) * 3 + 8, game);
      game.fx.impact(this.pos.clone(), new THREE.Vector3(0, 1, 0), 'metal');
      this.vel.multiplyScalar(-0.25);
    });

    this.root.position.copy(this.pos);
    this.root.rotation.y = this.yaw;

    // attitude: pitch by forward speed, roll by turn
    const targetPitch = -fwd * 0.13;
    const targetRoll = -yawIn * 0.14;
    this.pitch = THREE.MathUtils.lerp(this.pitch, targetPitch, Math.min(1, dt * 3));
    this.roll = THREE.MathUtils.lerp(this.roll, targetRoll, Math.min(1, dt * 3));
    this.root.rotation.x = this.pitch;
    this.root.rotation.z = this.roll;

    const spinSpeed = driving ? (14 + Math.min(1, Math.abs(up) + Math.abs(fwd)) * 14) : 6;
    this.rotorSpin += dt * spinSpeed;
    this.rotor.rotation.y = this.rotorSpin;
    this.trotor.rotation.x = this.rotorSpin * 1.4;

    if (this.engineSound) this.engineSound.set(Math.min(1, this.vel.length() / 40), driving ? 1 : 0.3);

    // weapons
    this.fireCd -= dt;
    this.rocketCd -= dt;
    if (driving && p.mouseDown && this.fireCd <= 0) {
      this.fireCd = 0.075;
      this.fireMinigun(game);
    }
    if (driving && p.mouse2Down && this.rocketCd <= 0) {
      this.rocketCd = 0.9;
      this.fireRocket(game);
    }

    if (this.hp < this.maxHp * 0.4 && Math.random() < dt * 10) {
      game.fx.smoke(this.pos.clone(), 0.9, 1.2);
    }
  }

  fireMinigun(game) {
    const p = game.player;
    const muzzle = this.gunPos.clone().applyMatrix4(this.root.matrixWorld);
    const camDir = game.camera.getWorldDirection(new THREE.Vector3());
    const dir = muzzle.clone().addScaledVector(camDir, 140).sub(muzzle).normalize();
    dir.x += (Math.random() - 0.5) * 0.014;
    dir.y += (Math.random() - 0.5) * 0.014;
    dir.z += (Math.random() - 0.5) * 0.014;
    dir.normalize();
    game.fx.muzzle(muzzle, dir, 1.1);
    game.audio.shot('minigun', 4, 0);
    const ray = new THREE.Raycaster(muzzle, dir, 1, 260);
    const targets = game.world.targets.slice();
    for (const b of game.bots.list) if (!b.dead) targets.push(...b.hit);
    const hits = ray.intersectObjects(targets, false);
    const end = muzzle.clone().addScaledVector(dir, 260);
    if (hits.length) {
      end.copy(hits[0].point);
      const h = hits[0].object;
      const n = hits[0].face ? hits[0].face.normal.clone() : dir.clone().negate();
      if (h.userData.bot) {
        h.userData.bot.takeDamage(26, h.userData.part, dir, game);
        game.fx.impact(hits[0].point, n, 'blood');
      } else if (h.userData.vehicle) {
        h.userData.vehicle.damage(30, game);
        game.fx.impact(hits[0].point, n, 'metal');
      } else if (h.userData.barrel) {
        game.damageBarrel(h.userData.barrel, 30, hits[0].point);
      } else {
        game.fx.impact(hits[0].point, n, 'concrete');
      }
    }
    game.fx.tracer(muzzle, end, 0xffd47a, 0.9);
  }

  fireRocket(game) {
    const p = game.player;
    const muzzle = this.gunPos.clone().applyMatrix4(this.root.matrixWorld);
    const camDir = game.camera.getWorldDirection(new THREE.Vector3());
    const dir = camDir.clone().normalize();
    game.spawnRocket(muzzle, dir, 160, 9, null);
    game.audio.shot('rocket', 0, 0);
    game.fx.shake = Math.min(1, game.fx.shake + 0.18);
  }

  cameraTarget() {
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    return {
      pos: new THREE.Vector3(this.pos.x - fx * 11.5, this.pos.y + 4.2, this.pos.z - fz * 11.5),
      look: new THREE.Vector3(this.pos.x + fx * 10, this.pos.y + 0.4, this.pos.z + fz * 10),
    };
  }
}

export class Vehicles {
  constructor(game) {
    this.game = game;
    this.list = [];
  }

  spawnAll(world) {
    for (const s of world.carSpawns) {
      this.list.push(new Car(this.game, s.pos, s.rot));
    }
    for (const s of world.heliSpawns) {
      this.list.push(new Heli(this.game, s.pos, s.rot));
    }
    this.spawnTraffic(6);
  }

  spawnTraffic(n) {
    for (let i = 0; i < n; i++) {
      const axis = Math.random() < 0.5 ? 'x' : 'z';
      const dir = Math.random() < 0.5 ? 1 : -1;
      const line = (Math.floor(Math.random() * 6) - 3) * 60; // road centre line
      const lane = line + 4.6 * dir;
      const along = (Math.random() - 0.5) * 320;
      const pos = axis === 'x'
        ? new THREE.Vector3(along, 0, lane)
        : new THREE.Vector3(lane, 0, along);
      const yaw = axis === 'x'
        ? (dir > 0 ? Math.PI / 2 : -Math.PI / 2)
        : (dir > 0 ? 0 : Math.PI);
      const car = new Car(this.game, pos, yaw, {
        type: Math.random() < 0.15 ? 'police' : undefined,
        auto: { axis, dir, lane, speed: 9 + Math.random() * 5 },
      });
      car.speed = 6;
      this.list.push(car);
    }
  }

  setTrafficCount(n) {
    const traffic = this.list.filter((v) => v.auto && !v.dead);
    if (traffic.length < n) {
      this.spawnTraffic(n - traffic.length);
      return;
    }
    for (const v of traffic.slice(n)) {
      const i = this.list.indexOf(v);
      if (i >= 0) this.list.splice(i, 1);
      if (v.root.parent) v.root.parent.remove(v.root);
      v.root.traverse((o) => {
        if (!o.isMesh) return;
        o.geometry && o.geometry.dispose && o.geometry.dispose();
      });
    }
  }

  update(dt) {
    for (const v of this.list) v.update(dt, this.game);
  }

  nearest(pos, maxDist = 4.2) {
    let best = null, bd = maxDist;
    for (const v of this.list) {
      if (v.dead) continue;
      const d = v.pos.distanceTo(pos);
      if (d < bd) { bd = d; best = v; }
    }
    return best ? { veh: best, dist: bd } : null;
  }
}
