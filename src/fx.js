import * as THREE from 'three';

const _v = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _up = new THREE.Vector3(0, 0, 1);

function radialTexture(inner, outer, stops) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  stops.forEach(([o, col]) => g.addColorStop(o, col));
  x.fillStyle = g;
  x.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

function bulletHoleTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0, 'rgba(0,0,0,1)');
  g.addColorStop(0.45, 'rgba(10,10,12,.95)');
  g.addColorStop(0.72, 'rgba(40,40,44,.5)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

export class FX {
  constructor(scene) {
    this.scene = scene;
    this.shake = 0;
    this.time = 0;

    // ---------- tracers ----------
    this.tracerGeo = new THREE.BoxGeometry(0.032, 0.032, 1);
    this.tracers = [];
    for (let i = 0; i < 90; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffd08a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending,
        depthWrite: false, toneMapped: false,
      });
      const m = new THREE.Mesh(this.tracerGeo, mat);
      m.visible = false;
      m.frustumCulled = false;
      scene.add(m);
      this.tracers.push({ mesh: m, life: 0, max: 1 });
    }
    this.tracerIdx = 0;

    // ---------- sparks ----------
    this.SPARKS = 900;
    const sg = new THREE.BufferGeometry();
    this.sparkPos = new Float32Array(this.SPARKS * 3);
    this.sparkCol = new Float32Array(this.SPARKS * 3);
    this.sparkVel = new Float32Array(this.SPARKS * 3);
    this.sparkLife = new Float32Array(this.SPARKS);
    this.sparkMax = new Float32Array(this.SPARKS);
    for (let i = 0; i < this.SPARKS * 3; i++) this.sparkPos[i] = 0;
    sg.setAttribute('position', new THREE.BufferAttribute(this.sparkPos, 3));
    sg.setAttribute('color', new THREE.BufferAttribute(this.sparkCol, 3));
    this.sparkMesh = new THREE.Points(sg, new THREE.PointsMaterial({
      size: 0.17, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending,
      depthWrite: false, sizeAttenuation: true, toneMapped: false,
    }));
    this.sparkMesh.frustumCulled = false;
    scene.add(this.sparkMesh);
    this.sparkIdx = 0;

    // ---------- fire / glow points ----------
    this.FIRE = 400;
    const fg = new THREE.BufferGeometry();
    this.firePos = new Float32Array(this.FIRE * 3);
    this.fireCol = new Float32Array(this.FIRE * 3);
    this.fireVel = new Float32Array(this.FIRE * 3);
    this.fireLife = new Float32Array(this.FIRE);
    this.fireMax = new Float32Array(this.FIRE);
    fg.setAttribute('position', new THREE.BufferAttribute(this.firePos, 3));
    fg.setAttribute('color', new THREE.BufferAttribute(this.fireCol, 3));
    this.fireMesh = new THREE.Points(fg, new THREE.PointsMaterial({
      size: 1.15, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending,
      depthWrite: false, sizeAttenuation: true, toneMapped: false,
    }));
    this.fireMesh.frustumCulled = false;
    scene.add(this.fireMesh);
    this.fireIdx = 0;

    // ---------- smoke sprites ----------
    const smokeTex = radialTexture(0, 1, [[0, 'rgba(120,120,125,.85)'], [0.55, 'rgba(60,60,66,.45)'], [1, 'rgba(30,30,34,0)']]);
    this.smokePool = [];
    for (let i = 0; i < 70; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({
        map: smokeTex, transparent: true, opacity: 0, depthWrite: false, color: 0x9aa0aa,
      }));
      s.visible = false;
      scene.add(s);
      this.smokePool.push({ sprite: s, life: 0, max: 1, vy: 0, scale: 1, spin: 0 });
    }
    this.smokeIdx = 0;

    // ---------- muzzle flashes ----------
    const flashTex = radialTexture(0, 1, [[0, 'rgba(255,255,235,1)'], [0.25, 'rgba(255,210,120,.95)'], [0.6, 'rgba(255,120,40,.45)'], [1, 'rgba(255,80,0,0)']]);
    this.flashPool = [];
    for (let i = 0; i < 14; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({
        map: flashTex, transparent: true, opacity: 0, blending: THREE.AdditiveBlending,
        depthWrite: false, toneMapped: false,
      }));
      s.visible = false;
      scene.add(s);
      this.flashPool.push({ sprite: s, life: 0, max: 0.06, base: 1 });
    }
    this.flashIdx = 0;
    this.flashTex = flashTex;

    // short-lived light so gunfire actually lights the surroundings
    this.muzzleLights = [];
    for (let i = 0; i < 3; i++) {
      const l = new THREE.PointLight(0xffb060, 0, 16, 2);
      l.visible = false;
      scene.add(l);
      this.muzzleLights.push({ light: l, life: 0, power: 0 });
    }
    this.muzzleLightIdx = 0;

    // ---------- decals ----------
    this.decalGeo = new THREE.PlaneGeometry(1, 1);
    this.decalMap = bulletHoleTexture();
    this.decals = [];
    for (let i = 0; i < 60; i++) {
      const m = new THREE.Mesh(this.decalGeo, new THREE.MeshBasicMaterial({
        map: this.decalMap, transparent: true, opacity: 0, depthWrite: false,
        polygonOffset: true, polygonOffsetFactor: -4, toneMapped: false,
      }));
      m.visible = false;
      scene.add(m);
      this.decals.push({ mesh: m, life: 0, max: 24 });
    }
    this.decalIdx = 0;

    // ---------- explosion fireballs + lights ----------
    this.fireballs = [];
    const fbTex = radialTexture(0, 1, [
      [0, 'rgba(255,255,240,1)'], [0.18, 'rgba(255,225,150,1)'],
      [0.45, 'rgba(255,140,50,.85)'], [0.75, 'rgba(200,50,10,.35)'], [1, 'rgba(120,20,0,0)'],
    ]);
    for (let i = 0; i < 10; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({
        map: fbTex, transparent: true, opacity: 0, blending: THREE.AdditiveBlending,
        depthWrite: false, toneMapped: false,
      }));
      s.visible = false;
      scene.add(s);
      this.fireballs.push({ sprite: s, life: 0, max: 0.55, size: 10 });
    }
    this.fbIdx = 0;
    this.fbTex = fbTex;

    this.lights = [];
    for (let i = 0; i < 4; i++) {
      const l = new THREE.PointLight(0xffa040, 0, 40, 2);
      l.visible = false;
      scene.add(l);
      this.lights.push({ light: l, life: 0, max: 0.42, power: 0 });
    }
    this.lightIdx = 0;

    // ---------- shock ring ----------
    this.rings = [];
    const ringGeo = new THREE.RingGeometry(0.6, 0.9, 40);
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({
        color: 0xffb066, transparent: true, opacity: 0, side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
      }));
      m.rotation.x = -Math.PI / 2;
      m.visible = false;
      scene.add(m);
      this.rings.push({ mesh: m, life: 0, max: 0.5 });
    }
    this.ringIdx = 0;
  }

  // ---------------------------------------------------------------- tracers
  tracer(from, to, color = 0xffd08a, width = 1) {
    const t = this.tracers[this.tracerIdx++ % this.tracers.length];
    _v.subVectors(to, from);
    const len = _v.length();
    if (len < 0.1) return;
    t.mesh.position.copy(from).addScaledVector(_v, 0.5);
    t.mesh.quaternion.setFromUnitVectors(_up, _v.clone().normalize());
    t.mesh.scale.set(width, width, len);
    t.mesh.material.color.setHex(color);
    t.mesh.material.opacity = 0.95;
    t.mesh.visible = true;
    t.life = t.max = 0.07 + Math.min(0.05, len * 0.0004);
  }

  // ---------------------------------------------------------------- sparks
  _spark(x, y, z, vx, vy, vz, life, r, g, b) {
    const i = this.sparkIdx++ % this.SPARKS;
    const i3 = i * 3;
    this.sparkPos[i3] = x; this.sparkPos[i3 + 1] = y; this.sparkPos[i3 + 2] = z;
    this.sparkVel[i3] = vx; this.sparkVel[i3 + 1] = vy; this.sparkVel[i3 + 2] = vz;
    this.sparkCol[i3] = r; this.sparkCol[i3 + 1] = g; this.sparkCol[i3 + 2] = b;
    this.sparkLife[i] = life; this.sparkMax[i] = life;
  }

  impact(pos, normal, kind = 'concrete') {
    const base = kind === 'metal' ? [1, 0.9, 0.6] : kind === 'blood' ? [0.9, 0.06, 0.08] : [1, 0.75, 0.35];
    const n = 9 + ((Math.random() * 6) | 0);
    for (let i = 0; i < n; i++) {
      const s = 2 + Math.random() * 6;
      this._spark(
        pos.x, pos.y, pos.z,
        normal.x * s + (Math.random() - 0.5) * 4,
        normal.y * s + Math.random() * 4.5,
        normal.z * s + (Math.random() - 0.5) * 4,
        0.25 + Math.random() * 0.35,
        base[0], base[1], base[2]
      );
    }
    if (kind !== 'blood') {
      // dust puff
      for (let i = 0; i < 2; i++) this.smoke(pos, 0.45 + Math.random() * 0.3, 0.5);
    }
  }

  blood(pos, dir) {
    for (let i = 0; i < 14; i++) {
      const s = 1 + Math.random() * 4;
      this._spark(
        pos.x, pos.y, pos.z,
        dir.x * s * 0.6 + (Math.random() - 0.5) * 3,
        dir.y * s * 0.4 + Math.random() * 2.5,
        dir.z * s * 0.6 + (Math.random() - 0.5) * 3,
        0.3 + Math.random() * 0.4, 0.75, 0.03, 0.05
      );
    }
  }

  decal(pos, normal) {
    const d = this.decals[this.decalIdx++ % this.decals.length];
    d.mesh.position.copy(pos).addScaledVector(normal, 0.012);
    d.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal.clone().normalize());
    d.mesh.rotateZ(Math.random() * Math.PI * 2);
    const s = 0.16 + Math.random() * 0.08;
    d.mesh.scale.set(s, s, s);
    d.mesh.material.opacity = 0.95;
    d.mesh.visible = true;
    d.life = d.max;
  }

  smoke(pos, scale = 1, life = 1.4) {
    const p = this.smokePool[this.smokeIdx++ % this.smokePool.length];
    p.sprite.position.copy(pos);
    p.sprite.scale.setScalar(scale);
    p.sprite.material.opacity = 0.5;
    p.sprite.material.rotation = Math.random() * Math.PI * 2;
    p.sprite.visible = true;
    p.life = p.max = life;
    p.scale = scale;
    p.vy = 0.5 + Math.random() * 0.7;
    p.spin = (Math.random() - 0.5) * 0.6;
  }

  muzzle(pos, dir, scale = 1) {
    const f = this.flashPool[this.flashIdx++ % this.flashPool.length];
    f.sprite.position.copy(pos);
    f.sprite.scale.setScalar((0.55 + Math.random() * 0.3) * scale);
    f.sprite.material.rotation = Math.random() * Math.PI * 2;
    f.sprite.material.opacity = 1;
    f.sprite.visible = true;
    f.life = f.max = 0.055;
    f.base = scale;

    const ml = this.muzzleLights[this.muzzleLightIdx++ % this.muzzleLights.length];
    ml.light.position.copy(pos);
    ml.light.visible = true;
    ml.light.intensity = 26 * scale;
    ml.life = ml.max = 0.055;
    ml.power = 26 * scale;
  }

  explosion(pos, scale = 1) {
    const fb = this.fireballs[this.fbIdx++ % this.fireballs.length];
    fb.sprite.position.copy(pos);
    fb.sprite.scale.setScalar(2 * scale);
    fb.sprite.material.opacity = 1;
    fb.sprite.visible = true;
    fb.life = fb.max = 0.5;
    fb.size = 12 * scale;

    const li = this.lights[this.lightIdx++ % this.lights.length];
    li.light.position.copy(pos).add(new THREE.Vector3(0, 1, 0));
    li.light.visible = true;
    li.light.intensity = 260 * scale;
    li.life = li.max = 0.4;
    li.power = 260 * scale;

    const rg = this.rings[this.ringIdx++ % this.rings.length];
    rg.mesh.position.copy(pos);
    rg.mesh.position.y = 0.15;
    rg.mesh.scale.setScalar(1);
    rg.mesh.material.opacity = 0.9;
    rg.mesh.visible = true;
    rg.life = rg.max = 0.55;

    for (let i = 0; i < 46; i++) {
      const dir = new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.9, Math.random() - 0.5).normalize();
      const sp = 3 + Math.random() * 13 * scale;
      const i2 = this.fireIdx++ % this.FIRE;
      const i3 = i2 * 3;
      this.firePos[i3] = pos.x + dir.x * 0.4;
      this.firePos[i3 + 1] = pos.y + dir.y * 0.4;
      this.firePos[i3 + 2] = pos.z + dir.z * 0.4;
      this.fireVel[i3] = dir.x * sp;
      this.fireVel[i3 + 1] = dir.y * sp + 2;
      this.fireVel[i3 + 2] = dir.z * sp;
      this.fireCol[i3] = 1; this.fireCol[i3 + 1] = 0.72 + Math.random() * 0.28; this.fireCol[i3 + 2] = 0.25;
      this.fireLife[i2] = this.fireMax[i2] = 0.4 + Math.random() * 0.5;
    }
    for (let i = 0; i < 10; i++) {
      const p = pos.clone().add(new THREE.Vector3(
        (Math.random() - 0.5) * 3 * scale, Math.random() * 2 * scale, (Math.random() - 0.5) * 3 * scale));
      this.smoke(p, 1.6 + Math.random() * 1.8 * scale, 1.8 + Math.random());
    }
    for (let i = 0; i < 20; i++) {
      const dir = new THREE.Vector3(Math.random() - 0.5, Math.random(), Math.random() - 0.5).normalize();
      this._spark(pos.x, pos.y, pos.z, dir.x * 18, dir.y * 18 + 4, dir.z * 18,
        0.5 + Math.random() * 0.6, 1, 0.85, 0.5);
    }
    this.shake = Math.min(1.4, this.shake + 0.55 * scale);
  }

  update(dt) {
    this.time += dt;

    // tracers
    for (const t of this.tracers) {
      if (t.life <= 0) continue;
      t.life -= dt;
      t.mesh.material.opacity = Math.max(0, t.life / t.max) * 0.95;
      if (t.life <= 0) t.mesh.visible = false;
    }
    // sparks
    for (let i = 0; i < this.SPARKS; i++) {
      if (this.sparkLife[i] <= 0) continue;
      this.sparkLife[i] -= dt;
      const i3 = i * 3;
      if (this.sparkLife[i] <= 0) {
        this.sparkCol[i3] = this.sparkCol[i3 + 1] = this.sparkCol[i3 + 2] = 0;
        this.sparkPos[i3 + 1] = -999;
        continue;
      }
      this.sparkVel[i3 + 1] -= 15 * dt;
      this.sparkPos[i3] += this.sparkVel[i3] * dt;
      this.sparkPos[i3 + 1] += this.sparkVel[i3 + 1] * dt;
      this.sparkPos[i3 + 2] += this.sparkVel[i3 + 2] * dt;
      if (this.sparkPos[i3 + 1] < 0.05) {
        this.sparkPos[i3 + 1] = 0.05;
        this.sparkVel[i3 + 1] *= -0.35;
        this.sparkVel[i3] *= 0.6; this.sparkVel[i3 + 2] *= 0.6;
      }
      const f = this.sparkLife[i] / this.sparkMax[i];
      const i3c = i3;
      this.sparkCol[i3c] *= 0.995; this.sparkCol[i3c + 1] *= 0.992; this.sparkCol[i3c + 2] *= 0.99;
      if (f < 0.3) {
        this.sparkCol[i3c] *= 0.94; this.sparkCol[i3c + 1] *= 0.94; this.sparkCol[i3c + 2] *= 0.94;
      }
    }
    this.sparkMesh.geometry.attributes.position.needsUpdate = true;
    this.sparkMesh.geometry.attributes.color.needsUpdate = true;

    // fire
    for (let i = 0; i < this.FIRE; i++) {
      if (this.fireLife[i] <= 0) continue;
      this.fireLife[i] -= dt;
      const i3 = i * 3;
      if (this.fireLife[i] <= 0) {
        this.fireCol[i3] = this.fireCol[i3 + 1] = this.fireCol[i3 + 2] = 0;
        this.firePos[i3 + 1] = -999;
        continue;
      }
      this.fireVel[i3 + 1] -= 3.5 * dt;
      this.fireVel[i3] *= 0.965; this.fireVel[i3 + 2] *= 0.965;
      this.firePos[i3] += this.fireVel[i3] * dt;
      this.firePos[i3 + 1] += this.fireVel[i3 + 1] * dt;
      this.firePos[i3 + 2] += this.fireVel[i3 + 2] * dt;
      const f = this.fireLife[i] / this.fireMax[i];
      this.fireCol[i3] = f; this.fireCol[i3 + 1] = f * 0.62; this.fireCol[i3 + 2] = f * 0.16;
    }
    this.fireMesh.geometry.attributes.position.needsUpdate = true;
    this.fireMesh.geometry.attributes.color.needsUpdate = true;

    // smoke
    for (const p of this.smokePool) {
      if (p.life <= 0) continue;
      p.life -= dt;
      const f = Math.max(0, p.life / p.max);
      p.sprite.position.y += p.vy * dt;
      p.sprite.position.x += Math.sin(this.time * 1.3 + p.spin * 10) * 0.12 * dt * 4;
      p.sprite.scale.setScalar(p.scale * (1.6 - f * 0.6));
      p.sprite.material.opacity = f * 0.42;
      p.sprite.material.rotation += p.spin * dt;
      if (p.life <= 0) p.sprite.visible = false;
    }

    // muzzle flashes
    for (const f of this.flashPool) {
      if (f.life <= 0) continue;
      f.life -= dt;
      const k = Math.max(0, f.life / f.max);
      f.sprite.material.opacity = k;
      f.sprite.scale.setScalar(f.base * (0.6 + (1 - k) * 0.8));
      if (f.life <= 0) f.sprite.visible = false;
    }

    // muzzle lights
    for (const ml of this.muzzleLights) {
      if (ml.life <= 0) continue;
      ml.life -= dt;
      ml.light.intensity = Math.max(0, ml.life / ml.max) * ml.power;
      if (ml.life <= 0) ml.light.visible = false;
    }

    // decals
    for (const d of this.decals) {
      if (d.life <= 0) continue;
      d.life -= dt;
      if (d.life < 3) d.mesh.material.opacity = Math.max(0, d.life / 3) * 0.95;
      if (d.life <= 0) d.mesh.visible = false;
    }

    // fireballs
    for (const fb of this.fireballs) {
      if (fb.life <= 0) continue;
      fb.life -= dt;
      const f = Math.max(0, fb.life / fb.max);
      const t = 1 - f;
      fb.sprite.scale.setScalar(2 + t * fb.size);
      fb.sprite.material.opacity = Math.pow(f, 0.7);
      if (fb.life <= 0) fb.sprite.visible = false;
    }

    // lights
    for (const l of this.lights) {
      if (l.life <= 0) continue;
      l.life -= dt;
      l.light.intensity = Math.max(0, l.life / l.max) * l.power;
      if (l.life <= 0) l.light.visible = false;
    }

    // rings
    for (const r of this.rings) {
      if (r.life <= 0) continue;
      r.life -= dt;
      const f = Math.max(0, r.life / r.max);
      const s = 1 + (1 - f) * 16;
      r.mesh.scale.set(s, s, s);
      r.mesh.material.opacity = Math.pow(f, 1.6) * 0.75;
      if (r.life <= 0) r.mesh.visible = false;
    }

    this.shake = Math.max(0, this.shake - dt * 1.8);
  }

  takeShake() {
    const s = this.shake;
    return s;
  }
}
