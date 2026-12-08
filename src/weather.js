import * as THREE from 'three';

// Rain, wind, lightning and a wet-road sheen. Everything is procedural.
export class Weather {
  constructor(game) {
    this.game = game;
    this.scene = game.scene;
    this.count = 3200;
    this.area = 55;
    this.height = 34;
    this.wind = 2.4;

    const positions = new Float32Array(this.count * 6);
    this.base = new Float32Array(this.count * 4); // x, y, z, speed
    for (let i = 0; i < this.count; i++) {
      const x = (Math.random() - 0.5) * this.area * 2;
      const y = Math.random() * this.height;
      const z = (Math.random() - 0.5) * this.area * 2;
      const speed = 26 + Math.random() * 16;
      this.base[i * 4] = x;
      this.base[i * 4 + 1] = y;
      this.base[i * 4 + 2] = z;
      this.base[i * 4 + 3] = speed;
      this._writeSegment(positions, i, x, y, z);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.positions = positions;
    this.rain = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({
      color: 0xbcd6f0, transparent: true, opacity: 0.34, depthWrite: false, fog: true,
    }));
    this.rain.frustumCulled = false;
    this.rain.renderOrder = 3;
    this.scene.add(this.rain);

    // ground splashes
    this.splashCount = 90;
    const sGeo = new THREE.BufferGeometry();
    this.splashPos = new Float32Array(this.splashCount * 3);
    sGeo.setAttribute('position', new THREE.BufferAttribute(this.splashPos, 3));
    this.splashGeo = sGeo;
    this.splashes = new THREE.Points(sGeo, new THREE.PointsMaterial({
      color: 0xcfe4ff, size: 0.09, transparent: true, opacity: 0.5, depthWrite: false,
      blending: THREE.AdditiveBlending, toneMapped: false,
    }));
    this.splashes.frustumCulled = false;
    this.scene.add(this.splashes);
    this.splashT = 0;

    this.lightningT = 8 + Math.random() * 10;
    this.flashT = 0;
    this.puddlePhase = 0;

    // lightning flash overlay lives in the HUD layer
    this.flashEl = document.createElement('div');
    this.flashEl.style.cssText = 'position:absolute;inset:0;background:#cfe3ff;opacity:0;pointer-events:none;'
      + 'mix-blend-mode:screen;z-index:5;transition:opacity .12s';
    document.getElementById('hud').appendChild(this.flashEl);
  }

  _writeSegment(arr, i, x, y, z) {
    const o = i * 6;
    const len = 1.1;
    arr[o] = x;
    arr[o + 1] = y;
    arr[o + 2] = z;
    arr[o + 3] = x + this.wind * 0.05;
    arr[o + 4] = y + len;
    arr[o + 5] = z + 0.04;
  }

  flash() {
    this.flashT = 0.18;
    this.flashEl.style.opacity = '0.55';
    setTimeout(() => { this.flashEl.style.opacity = '0.12'; }, 60);
    setTimeout(() => { this.flashEl.style.opacity = '0'; }, 190);
    const d = Math.random() * 3;
    setTimeout(() => this.game.audio.thunder && this.game.audio.thunder(d), 260 + Math.random() * 900);
  }

  setDensity(frac) {
    const n = Math.max(60, Math.round(this.count * Math.max(0, Math.min(1, frac))));
    this.rain.geometry.setDrawRange(0, n * 2);
    if (this.splashGeo) this.splashGeo.setDrawRange(0, Math.round(this.splashCount * Math.max(0, Math.min(1, frac))));
  }

  update(dt, playerPos) {
    const cx = playerPos.x, cz = playerPos.z;
    const arr = this.positions;
    for (let i = 0; i < this.count; i++) {
      const o4 = i * 4;
      let y = this.base[o4 + 1] - this.base[o4 + 3] * dt;
      let x = this.base[o4] - this.wind * dt;
      if (y < 0) {
        y += this.height;
        x = (Math.random() - 0.5) * this.area * 2;
        this.base[o4 + 2] = (Math.random() - 0.5) * this.area * 2;
      }
      if (x < -this.area) x += this.area * 2;
      this.base[o4] = x;
      this.base[o4 + 1] = y;
      this._writeSegment(arr, i, cx + x, y, cz + this.base[o4 + 2]);
    }
    this.rain.geometry.attributes.position.needsUpdate = true;

    // splashes near the player
    this.splashT -= dt;
    if (this.splashT <= 0) {
      this.splashT = 0.05;
      for (let k = 0; k < 6; k++) {
        const i = (Math.random() * this.splashCount) | 0;
        this.splashPos[i * 3] = cx + (Math.random() - 0.5) * 24;
        this.splashPos[i * 3 + 1] = 0.06;
        this.splashPos[i * 3 + 2] = cz + (Math.random() - 0.5) * 24;
      }
      this.splashes.geometry.attributes.position.needsUpdate = true;
    }

    // lightning
    this.lightningT -= dt;
    if (this.lightningT <= 0) {
      this.lightningT = 10 + Math.random() * 16;
      this.flash();
    }
    if (this.flashT > 0) this.flashT -= dt;
  }
}
