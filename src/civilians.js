import * as THREE from 'three';

const COATS = [0x2f3a4a, 0x4a3a30, 0x2b2b2e, 0x5a4a5e, 0x3c4a3a, 0x6a3a3a, 0x2a3f4a];
const PANTS = [0x1d222a, 0x2a2a2e, 0x33302c, 0x1a2028];
const SKINS = [0xc79a72, 0x9c6b45, 0xe0b48c, 0x6f4a30];

function box(w, h, d, mat) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

// Street-level civilians: they wander the pavements and run when the shooting starts.
export class Civilians {
  constructor(game, count = 9) {
    this.game = game;
    this.list = [];
    this.spawn(count);
  }

  spawn(count) {
    const w = this.game.world;
    for (let i = 0; i < count; i++) {
      const b = w.blocks[(Math.random() * w.blocks.length) | 0];
      const edge = Math.random() < 0.5 ? 'x' : 'z';
      const sgn = Math.random() < 0.5 ? -1 : 1;
      let x = b.cx + (Math.random() - 0.5) * b.size * 0.8;
      let z = b.cz + (Math.random() - 0.5) * b.size * 0.8;
      if (edge === 'x') z = b.cz + sgn * (b.size / 2 - 1.4);
      else x = b.cx + sgn * (b.size / 2 - 1.4);
      if (w.pointInsideBuilding(x, z, 0.8)) { i--; continue; }

      const coat = new THREE.MeshStandardMaterial({ color: COATS[(Math.random() * COATS.length) | 0], roughness: 0.85 });
      const pants = new THREE.MeshStandardMaterial({ color: PANTS[(Math.random() * PANTS.length) | 0], roughness: 0.9 });
      const skin = new THREE.MeshStandardMaterial({ color: SKINS[(Math.random() * SKINS.length) | 0], roughness: 0.8 });

      const root = new THREE.Group();
      const torso = box(0.42, 0.58, 0.26, coat);
      torso.position.y = 1.12;
      const head = box(0.22, 0.24, 0.22, skin);
      head.position.y = 1.56;
      const armL = box(0.12, 0.5, 0.14, coat);
      armL.position.set(-0.27, 1.14, 0);
      const armR = armL.clone();
      armR.position.x = 0.27;
      const legL = box(0.16, 0.78, 0.18, pants);
      legL.position.set(-0.11, 0.42, 0);
      const legR = legL.clone();
      legR.position.x = 0.11;
      root.add(torso, head, armL, armR, legL, legR);
      root.position.set(x, 0.32, z);
      this.game.scene.add(root);

      this.list.push({
        root, legL, legR, armL, armR,
        pos: new THREE.Vector3(x, 0.32, z),
        vel: new THREE.Vector3(),
        yaw: Math.random() * Math.PI * 2,
        target: null,
        state: 'walk',
        t: Math.random() * 4,
        phase: Math.random() * 6,
        fleeT: 0,
        speed: 1.3 + Math.random() * 0.5,
      });
    }
  }

  setCount(n) {
    if (this.list.length < n) {
      const need = n - this.list.length;
      for (let i = 0; i < need; i++) {
        this.spawn(1);
      }
      return;
    }
    for (const c of this.list.slice(n)) {
      if (c.root.parent) c.root.parent.remove(c.root);
      c.root.traverse((o) => {
        if (!o.isMesh) return;
        o.geometry && o.geometry.dispose && o.geometry.dispose();
      });
    }
    this.list.length = n;
  }

  _pickTarget(c) {
    const w = this.game.world;
    for (let i = 0; i < 8; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 6 + Math.random() * 22;
      const x = c.pos.x + Math.cos(a) * r;
      const z = c.pos.z + Math.sin(a) * r;
      if (Math.abs(x) > 190 || Math.abs(z) > 190) continue;
      if (w.pointInsideBuilding(x, z, 1.1)) continue;
      c.target = new THREE.Vector3(x, w.groundHeightAt(x, z), z);
      return;
    }
    c.target = null;
  }

  update(dt) {
    const g = this.game;
    const p = g.player;
    const danger = g.stats.shotsFired > 0 && g.fx.shake > 0.02;

    for (const c of this.list) {
      c.t += dt;
      const toPlayer = c.pos.distanceTo(p.pos);
      if ((danger && toPlayer < 26) || g.grenadeList.length > 0 && toPlayer < 18) {
        if (c.fleeT <= 0) c.fleeT = 3.5 + Math.random() * 2;
      }
      if (c.fleeT > 0) {
        c.fleeT -= dt;
        c.state = 'flee';
      } else if (c.state === 'flee') {
        c.state = 'walk';
        c.target = null;
      }

      let desired = new THREE.Vector3();
      if (c.state === 'flee') {
        desired.copy(c.pos).sub(p.pos);
        desired.y = 0;
        if (desired.lengthSq() < 0.001) desired.set(1, 0, 0);
        desired.normalize();
      } else {
        if (!c.target || c.pos.distanceTo(c.target) < 1.4) this._pickTarget(c);
        if (c.target) {
          desired.copy(c.target).sub(c.pos);
          desired.y = 0;
          if (desired.lengthSq() > 0.0001) desired.normalize();
        }
      }

      const spd = c.state === 'flee' ? 4.6 : c.speed;
      c.vel.x = THREE.MathUtils.lerp(c.vel.x, desired.x * spd, Math.min(1, dt * 8));
      c.vel.z = THREE.MathUtils.lerp(c.vel.z, desired.z * spd, Math.min(1, dt * 8));
      c.pos.x += c.vel.x * dt;
      c.pos.z += c.vel.z * dt;
      g.world.resolve(c.pos, 0.34, 1.7);
      c.pos.y = g.world.groundHeightAt(c.pos.x, c.pos.z);
      c.pos.x = THREE.MathUtils.clamp(c.pos.x, -196, 196);
      c.pos.z = THREE.MathUtils.clamp(c.pos.z, -196, 196);

      const speed = Math.hypot(c.vel.x, c.vel.z);
      if (speed > 0.15) {
        const want = Math.atan2(c.vel.x, c.vel.z);
        let diff = want - c.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        c.yaw += diff * Math.min(1, dt * 7);
      }
      c.phase += dt * (2 + speed * 3.2);
      const swing = Math.sin(c.phase) * Math.min(0.8, speed * 0.24);
      c.legL.rotation.x = swing;
      c.legR.rotation.x = -swing;
      c.armL.rotation.x = -swing * 0.8;
      c.armR.rotation.x = swing * 0.8;

      c.root.position.copy(c.pos);
      c.root.rotation.y = c.yaw;
    }
  }
}
