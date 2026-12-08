import * as THREE from 'three';
import { assets } from './assets.js';

export const GRID = { step: 60, road: 19, half: 3, extent: 420 };

function canvas2d(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}

function tex(canvas, repX = 1, repY = 1, srgb = true) {
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repX, repY);
  t.anisotropy = 8;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  return t;
}

function noise(ctx, w, h, amount, alpha) {
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (Math.random() - 0.5) * amount;
    d[i] = Math.min(255, Math.max(0, d[i] + n));
    d[i + 1] = Math.min(255, Math.max(0, d[i + 1] + n));
    d[i + 2] = Math.min(255, Math.max(0, d[i + 2] + n));
    if (alpha !== undefined) d[i + 3] = Math.min(255, d[i + 3] * alpha);
  }
  ctx.putImageData(img, 0, 0);
}

function asphaltTexture() {
  const [c, x] = canvas2d(256, 256);
  x.fillStyle = '#2f343b'; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 900; i++) {
    x.fillStyle = `rgba(${120 + Math.random() * 60},${125 + Math.random() * 60},${135 + Math.random() * 60},${Math.random() * 0.05})`;
    x.fillRect(Math.random() * 256, Math.random() * 256, Math.random() * 3 + 1, Math.random() * 3 + 1);
  }
  noise(x, 256, 256, 26);
  return tex(c, 4, 4);
}

function sidewalkTexture() {
  const [c, x] = canvas2d(256, 256);
  x.fillStyle = '#6d7176'; x.fillRect(0, 0, 256, 256);
  x.strokeStyle = 'rgba(20,22,26,.55)'; x.lineWidth = 3;
  for (let i = 0; i <= 4; i++) {
    x.beginPath(); x.moveTo(i * 64, 0); x.lineTo(i * 64, 256); x.stroke();
    x.beginPath(); x.moveTo(0, i * 64); x.lineTo(256, i * 64); x.stroke();
  }
  for (let i = 0; i < 260; i++) {
    x.fillStyle = `rgba(0,0,0,${Math.random() * 0.07})`;
    x.fillRect(Math.random() * 256, Math.random() * 256, Math.random() * 8, Math.random() * 8);
  }
  noise(x, 256, 256, 18);
  return tex(c, 4, 4);
}

// Roughness map for a rain-soaked road: dark blotches are mirror-smooth puddles.
function puddleRoughness() {
  const [c, x] = canvas2d(512, 512);
  x.fillStyle = '#9a9a9a';
  x.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 120; i++) {
    const px = Math.random() * 512, py = Math.random() * 512;
    const r = 8 + Math.random() * 46;
    const g = x.createRadialGradient(px, py, 0, px, py, r);
    g.addColorStop(0, 'rgba(6,6,6,.95)');
    g.addColorStop(0.7, 'rgba(20,20,20,.55)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g;
    x.beginPath(); x.arc(px, py, r, 0, 7); x.fill();
  }
  noise(x, 512, 512, 20);
  return tex(c, 3, 3);
}

function grassTexture() {
  const [c, x] = canvas2d(256, 256);
  x.fillStyle = '#3c5c37'; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2600; i++) {
    const g = 50 + Math.random() * 70;
    x.fillStyle = `rgba(${g * 0.55},${g},${g * 0.45},.5)`;
    x.fillRect(Math.random() * 256, Math.random() * 256, 2, 3);
  }
  noise(x, 256, 256, 20);
  return tex(c, 6, 6);
}

// Building facade: window grid, a lit shop band at street level, plus matching
// normal and roughness maps so the windows read as recessed glass in 3D.
function facadeMaps(base, win, litRatio, cols, rows, baseImg = null) {
  const W = 128, H = 256;
  const [c, x] = canvas2d(W, H);
  if (baseImg) {
    // photo skin underneath the procedural windows
    for (let ty = 0; ty < 2; ty++) {
      for (let tx = 0; tx < 2; tx++) x.drawImage(baseImg, tx * (W / 2), ty * (H / 2), W / 2, H / 2);
    }
    x.fillStyle = 'rgba(8,12,18,.45)';
    x.fillRect(0, 0, W, H);
  } else {
    x.fillStyle = base;
    x.fillRect(0, 0, W, H);
  }

  const cw = W / cols, ch = H / rows;
  const shopTop = H * 0.86;
  const winRects = [];

  for (let r = 0; r < rows; r++) {
    const py = r * ch + ch * 0.18;
    if (py + ch * 0.6 > shopTop) break;
    for (let col = 0; col < cols; col++) {
      const px = col * cw + cw * 0.18;
      const w = cw * 0.64, h = ch * 0.6;
      winRects.push([px, py, w, h]);
      const lit = Math.random() < litRatio;
      if (lit) {
        const warm = Math.random();
        x.fillStyle = `rgb(255,${Math.round(190 + warm * 45)},${Math.round(110 + warm * 70)})`;
        x.shadowColor = 'rgba(255,200,120,.9)';
        x.shadowBlur = 9;
      } else {
        x.fillStyle = win;
        x.shadowColor = 'transparent'; x.shadowBlur = 0;
      }
      x.fillRect(px, py, w, h);
      x.shadowBlur = 0;
      x.fillStyle = 'rgba(0,0,0,.22)';
      x.fillRect(px, py + h, w, Math.max(1, ch * 0.06));
    }
  }

  // street-level shops: bright window band with dark mullions
  const sg = x.createLinearGradient(0, shopTop, 0, H);
  sg.addColorStop(0, 'rgba(255,196,120,.95)');
  sg.addColorStop(1, 'rgba(255,150,70,.6)');
  x.fillStyle = sg;
  x.fillRect(0, shopTop, W, H - shopTop);
  x.fillStyle = 'rgba(30,20,12,.55)';
  for (let i = 0; i < 6; i++) x.fillRect(i * (W / 6), shopTop, 3, H - shopTop);
  x.fillRect(0, shopTop, W, 4);
  x.fillRect(0, H - 3, W, 3);

  // horizontal floor bands
  x.fillStyle = 'rgba(0,0,0,.16)';
  for (let r = 0; r <= rows; r++) x.fillRect(0, r * ch - 1, W, 2);
  noise(x, W, H, 14);
  const map = tex(c);

  // normal map: recessed window panes with beveled edges
  const [nc, nx] = canvas2d(W, H);
  nx.fillStyle = 'rgb(128,128,255)';
  nx.fillRect(0, 0, W, H);
  for (const [px, py, w, h] of winRects) {
    nx.fillStyle = 'rgb(116,116,255)';
    nx.fillRect(px + 2, py + 2, w - 4, h - 4);
    nx.fillStyle = 'rgb(176,128,255)';
    nx.fillRect(px, py, 2, h);
    nx.fillStyle = 'rgb(80,128,255)';
    nx.fillRect(px + w - 2, py, 2, h);
    nx.fillStyle = 'rgb(128,176,255)';
    nx.fillRect(px, py, w, 2);
    nx.fillStyle = 'rgb(128,80,255)';
    nx.fillRect(px, py + h - 2, w, 2);
  }
  const normalMap = tex(nc, 1, 1, false);

  // roughness: concrete is rough, glazing is smooth
  const [rc, rx] = canvas2d(W, H);
  rx.fillStyle = '#d2d2d2';
  rx.fillRect(0, 0, W, H);
  rx.fillStyle = '#242424';
  for (const [px, py, w, h] of winRects) rx.fillRect(px, py, w, h);
  rx.fillStyle = '#151515';
  rx.fillRect(0, shopTop, W, H - shopTop);
  noise(rx, W, H, 22);
  const roughnessMap = tex(rc, 1, 1, false);

  return { map, normalMap, roughnessMap };
}

function neonTexture(text, color) {
  const [c, x] = canvas2d(256, 64);
  x.clearRect(0, 0, 256, 64);
  x.fillStyle = color;
  x.font = 'bold 44px system-ui, Arial';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.shadowColor = color;
  x.shadowBlur = 22;
  x.fillText(text, 128, 34);
  x.shadowBlur = 0;
  x.fillStyle = 'rgba(255,255,255,.85)';
  x.font = 'bold 42px system-ui, Arial';
  x.fillText(text, 128, 33);
  return tex(c);
}

function cloudTexture() {
  const S = 512;
  const [c, x] = canvas2d(S, S);
  x.clearRect(0, 0, S, S);
  for (let i = 0; i < 160; i++) {
    const px = Math.random() * S, py = Math.random() * S;
    const r = 24 + Math.random() * 96;
    const g = x.createRadialGradient(px, py, 0, px, py, r);
    const a = 0.05 + Math.random() * 0.09;
    g.addColorStop(0, `rgba(168,188,214,${a})`);
    g.addColorStop(0.55, `rgba(140,160,190,${a * 0.5})`);
    g.addColorStop(1, 'rgba(120,140,170,0)');
    x.fillStyle = g;
    x.beginPath(); x.arc(px, py, r, 0, 7); x.fill();
  }
  return tex(c, 2, 2);
}

function billboardTexture(text, c1, c2) {
  const [c, x] = canvas2d(512, 256);
  const g = x.createLinearGradient(0, 0, 512, 256);
  g.addColorStop(0, c1); g.addColorStop(1, c2);
  x.fillStyle = g; x.fillRect(0, 0, 512, 256);
  x.fillStyle = 'rgba(0,0,0,.25)';
  for (let i = 0; i < 256; i += 4) x.fillRect(0, i, 512, 2);
  x.fillStyle = '#fff';
  x.font = 'bold 92px system-ui, Arial';
  x.textAlign = 'center'; x.textBaseline = 'middle';
  x.shadowColor = 'rgba(0,0,0,.6)'; x.shadowBlur = 18;
  x.fillText(text, 256, 132);
  return tex(c);
}

export class World {
  constructor(scene) {
    this.scene = scene;
    this.colliders = [];      // { box: Box3, kind, mesh? }
    this.blocks = [];         // { x0, x1, z0, z1, park }
    this.barrels = [];
    this.targets = [];        // meshes bullets should hit
    this.botSpawns = [];
    this.carSpawns = [];
    this.heliSpawns = [];
    this.dynamic = [];        // objects with update(dt)
    this.lamps = [];
    this.builders = [];
    this.treeSpots = [];

    this._materials();
    this._sky();
    this._ground();
    this._prepareBuildings();
    this._city();
    this._plantTrees();
    this._benches();
    this._props();
  }

  _materials() {
    this.mat = {
      asphalt: new THREE.MeshStandardMaterial({ map: asphaltTexture(), roughness: 0.92, metalness: 0.05, color: 0xffffff }),
      sidewalk: new THREE.MeshStandardMaterial(
        assets.textures.brushed_concrete_03
          ? {
              map: (() => { const t = assets.textures.brushed_concrete_03.map.clone(); t.repeat.set(7, 7); t.needsUpdate = true; return t; })(),
              normalMap: (() => { const t = assets.textures.brushed_concrete_03.normalMap.clone(); t.repeat.set(7, 7); t.needsUpdate = true; return t; })(),
              roughnessMap: (() => { const t = assets.textures.brushed_concrete_03.roughnessMap.clone(); t.repeat.set(7, 7); t.needsUpdate = true; return t; })(),
              roughness: 1, metalness: 0.1, envMapIntensity: 0.65,
            }
          : { map: sidewalkTexture(), roughness: 0.9, metalness: 0.02 }
      ),
      grass: new THREE.MeshStandardMaterial({ map: grassTexture(), roughness: 1 }),
      concrete: assets.textures.brushed_concrete_03
        ? new THREE.MeshStandardMaterial({
            map: assets.textures.brushed_concrete_03.map,
            normalMap: assets.textures.brushed_concrete_03.normalMap,
            roughnessMap: assets.textures.brushed_concrete_03.roughnessMap,
            roughness: 1, metalness: 0.12, envMapIntensity: 0.7,
          })
        : new THREE.MeshStandardMaterial({ color: 0x6b6f76, roughness: 0.85 }),
      darkMetal: new THREE.MeshStandardMaterial({ color: 0x30343a, roughness: 0.45, metalness: 0.8 }),
      roof: assets.textures.brushed_concrete_03
        ? new THREE.MeshStandardMaterial({
            map: assets.textures.brushed_concrete_03.map,
            normalMap: assets.textures.brushed_concrete_03.normalMap,
            color: 0x6a6d74, roughness: 1, metalness: 0.1, envMapIntensity: 0.5,
          })
        : new THREE.MeshStandardMaterial({ color: 0x2a2d33, roughness: 0.95 }),
      trunk: new THREE.MeshStandardMaterial({ color: 0x3b2b20, roughness: 0.95 }),
      leaf: new THREE.MeshStandardMaterial({ color: 0x2c4b2b, roughness: 0.95, flatShading: true }),
      glass: new THREE.MeshStandardMaterial({ color: 0x0d1822, roughness: 0.12, metalness: 0.9 }),
      barrel: new THREE.MeshStandardMaterial({ color: 0xb8341f, roughness: 0.55, metalness: 0.55 }),
      lampGlow: new THREE.MeshBasicMaterial({ color: 0xffd9a0 }),
      line: new THREE.MeshBasicMaterial({ color: 0xf2e8c8 }),
    };
    const facadeImg = assets.images.rectangular_facade_tiles_02 || null;
    const brickImg = assets.images.brick_4 || null;
    const facades = [
      ['#3b414b', '#141c26', 0.4, facadeImg], ['#4a453d', '#171312', 0.34, brickImg],
      ['#2f3845', '#0f1a26', 0.48, facadeImg], ['#524436', '#1b1310', 0.28, brickImg],
      ['#2b3138', '#0d1218', 0.55, brickImg], ['#424952', '#131a22', 0.37, facadeImg],
    ];
    this.mat.facades = facades.map(([b, w, l, img]) => {
      const maps = facadeMaps(b, w, l, 6, 16, img);
      return new THREE.MeshStandardMaterial({
        map: maps.map,
        normalMap: maps.normalMap,
        normalScale: new THREE.Vector2(1.1, 1.1),
        roughnessMap: maps.roughnessMap,
        roughness: 1.0,
        metalness: 0.3,
        envMapIntensity: 0.9,
      });
    });
    // windows glow: reuse the map as emissive with a warm tint
    this.mat.facades.forEach((m) => {
      m.emissiveMap = m.map;
      m.emissive = new THREE.Color(0xffc98a);
      m.emissiveIntensity = 0.75;
    });
    this.mat.facadesTall = this.mat.facades;
  }

  _sky() {
    const geo = new THREE.SphereGeometry(1200, 32, 20);
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false,
      uniforms: {
        top: { value: new THREE.Color(0x070b16) },
        mid: { value: new THREE.Color(0x16233a) },
        bot: { value: new THREE.Color(0x5d4a55) },
        sunColor: { value: new THREE.Color(0xff9d5c) },
      },
      vertexShader: `varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `
        uniform vec3 top, mid, bot, sunColor; varying vec3 vP;
        void main(){
          float h = normalize(vP).y;
          vec3 col = mix(bot, mid, smoothstep(-0.05, 0.28, h));
          col = mix(col, top, smoothstep(0.22, 0.85, h));
          float glow = pow(max(0.0, 1.0 - abs(h - 0.04) * 6.0), 3.0);
          col += sunColor * glow * 0.6;
          gl_FragColor = vec4(col, 1.0);
        }`,
    });
    this.scene.add(new THREE.Mesh(geo, mat));

    // stars
    const N = 900, pos = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      const v = new THREE.Vector3().setFromSphericalCoords(1000, Math.acos(Math.random() * 0.85), Math.random() * Math.PI * 2);
      pos[i * 3] = v.x; pos[i * 3 + 1] = Math.abs(v.y) + 60; pos[i * 3 + 2] = v.z;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.scene.add(new THREE.Points(g, new THREE.PointsMaterial({
      color: 0xbcd2ff, size: 2.2, sizeAttenuation: true, transparent: true, opacity: 0.75,
      depthWrite: false,
    })));

    // sun disc
    const sunC = document.createElement('canvas');
    sunC.width = sunC.height = 128;
    const sx = sunC.getContext('2d');
    const rad = sx.createRadialGradient(64, 64, 0, 64, 64, 64);
    rad.addColorStop(0, 'rgba(255,240,210,1)');
    rad.addColorStop(0.25, 'rgba(255,170,90,.9)');
    rad.addColorStop(1, 'rgba(255,120,40,0)');
    sx.fillStyle = rad; sx.fillRect(0, 0, 128, 128);
    const sunTex = new THREE.CanvasTexture(sunC);
    const sun = new THREE.Sprite(new THREE.SpriteMaterial({
      map: sunTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false,
    }));
    sun.scale.set(420, 420, 1);
    sun.position.set(-600, 120, -500);
    this.scene.add(sun);

    // low clouds catching the city glow
    const cloudMat = new THREE.MeshBasicMaterial({
      map: cloudTexture(), transparent: true, opacity: 0.85, depthWrite: false,
      side: THREE.DoubleSide, color: 0x8fa6c4, fog: false,
    });
    const clouds = new THREE.Mesh(new THREE.PlaneGeometry(1500, 1500), cloudMat);
    clouds.rotation.x = Math.PI / 2;
    clouds.position.y = 190;
    clouds.renderOrder = -1;
    this.scene.add(clouds);
    this.clouds = clouds;

    // soft moon behind the clouds
    const moonC = document.createElement('canvas');
    moonC.width = moonC.height = 128;
    const mx = moonC.getContext('2d');
    const mg = mx.createRadialGradient(64, 64, 8, 64, 64, 64);
    mg.addColorStop(0, 'rgba(230,240,255,1)');
    mg.addColorStop(0.16, 'rgba(200,220,255,.85)');
    mg.addColorStop(0.5, 'rgba(150,180,230,.18)');
    mg.addColorStop(1, 'rgba(120,150,210,0)');
    mx.fillStyle = mg; mx.fillRect(0, 0, 128, 128);
    const moon = new THREE.Sprite(new THREE.SpriteMaterial({
      map: new THREE.CanvasTexture(moonC), blending: THREE.AdditiveBlending,
      depthWrite: false, transparent: true, fog: false, opacity: 0.9,
    }));
    moon.scale.set(220, 220, 1);
    moon.position.set(520, 340, -700);
    this.scene.add(moon);

    this.fogColor = new THREE.Color(0x1d2836);
    this.scene.fog = new THREE.FogExp2(0x1d2836, 0.0032);
  }

  _ground() {
    // City ground texture: roads, lane markings and crossings baked into one map.
    const S = 2048, EXT = GRID.extent;
    const [c, x] = canvas2d(S, S);
    const u = S / EXT; // px per world unit
    const cx = (v) => (v + EXT / 2) * u;

    x.fillStyle = '#282c33'; x.fillRect(0, 0, S, S);

    const streetIdx = [];
    for (let i = -GRID.half; i <= GRID.half; i++) streetIdx.push(i * GRID.step);

    // roads
    x.fillStyle = '#3a3f46';
    for (const s of streetIdx) {
      x.fillRect(cx(s - GRID.road / 2), 0, GRID.road * u, S);
      x.fillRect(0, cx(s - GRID.road / 2), S, GRID.road * u);
    }
    // road edge tint
    x.strokeStyle = 'rgba(120,125,135,.18)'; x.lineWidth = 2;
    for (const s of streetIdx) {
      for (const o of [-GRID.road / 2, GRID.road / 2]) {
        x.beginPath(); x.moveTo(cx(s + o), 0); x.lineTo(cx(s + o), S); x.stroke();
        x.beginPath(); x.moveTo(0, cx(s + o)); x.lineTo(S, cx(s + o)); x.stroke();
      }
    }
    // dashed centre lines
    x.strokeStyle = 'rgba(245,232,190,.5)'; x.lineWidth = 3;
    x.setLineDash([26, 30]);
    for (const s of streetIdx) {
      x.beginPath(); x.moveTo(cx(s), 0); x.lineTo(cx(s), S); x.stroke();
      x.beginPath(); x.moveTo(0, cx(s)); x.lineTo(S, cx(s)); x.stroke();
    }
    x.setLineDash([]);
    // crossings
    x.fillStyle = 'rgba(240,240,240,.55)';
    for (const s of streetIdx) {
      for (const t of streetIdx) {
        for (let k = -3; k <= 3; k++) {
          x.fillRect(cx(s) + k * 9 - 3, cx(t) - GRID.road / 2 - 4, 5, 12);
          x.fillRect(cx(s) - GRID.road / 2 - 4, cx(t) + k * 9 - 3, 12, 5);
        }
      }
    }
    // real asphalt grain over the whole layout
    if (assets.images.asphalt_04) {
      x.save();
      x.globalAlpha = 0.55;
      x.globalCompositeOperation = 'overlay';
      x.drawImage(assets.images.asphalt_04, 0, 0, S, S);
      x.globalCompositeOperation = 'source-over';
      x.globalAlpha = 1;
      // keep the road readable at night
      x.fillStyle = 'rgba(150,165,190,.10)';
      x.fillRect(0, 0, S, S);
      x.restore();
    }

    // grime
    for (let i = 0; i < 700; i++) {
      x.fillStyle = `rgba(0,0,0,${Math.random() * 0.05})`;
      const r = Math.random() * 140 + 20;
      x.beginPath(); x.arc(Math.random() * S, Math.random() * S, r, 0, 7); x.fill();
    }
    noise(x, S, S, 12);

    const groundTex = new THREE.CanvasTexture(c);
    groundTex.colorSpace = THREE.SRGBColorSpace;
    groundTex.anisotropy = 8;
    const a = assets.textures.asphalt_04;
    const tiled = (t, r) => { const c = t.clone(); c.repeat.set(r, r); c.needsUpdate = true; return c; };
    const gm = new THREE.MeshStandardMaterial({
      map: groundTex,
      normalMap: a ? tiled(a.normalMap, 26) : null,
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughnessMap: a ? tiled(a.roughnessMap, 12) : puddleRoughness(),
      roughness: a ? 0.9 : 0.72,
      metalness: 0.22,
      envMapIntensity: 1.15,
    });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(EXT, EXT), gm);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.scene.add(ground);
    this.targets.push(ground);
    this.ground = ground;

    // outer wasteland so the horizon doesn't end at a texture seam
    const outer = new THREE.Mesh(
      new THREE.PlaneGeometry(1400, 1400),
      new THREE.MeshStandardMaterial({ color: 0x14171c, roughness: 1 })
    );
    outer.rotation.x = -Math.PI / 2;
    outer.position.y = -0.08;
    this.scene.add(outer);

    // block rectangles (walkable kerbs)
    for (let i = -GRID.half; i < GRID.half; i++) {
      for (let j = -GRID.half; j < GRID.half; j++) {
        const cxi = i * GRID.step + GRID.step / 2;
        const czi = j * GRID.step + GRID.step / 2;
        const size = GRID.step - GRID.road;
        this.blocks.push({
          cx: cxi, cz: czi, size,
          x0: cxi - size / 2, x1: cxi + size / 2,
          z0: czi - size / 2, z1: czi + size / 2,
          park: false,
        });
      }
    }
    // keep some blocks as parks
    const parkBlocks = [];
    for (const b of this.blocks) {
      if (Math.random() < 0.16 && Math.abs(b.cx) < 200 && Math.abs(b.cz) < 200) {
        b.park = true; parkBlocks.push(b);
      }
    }
    this.parkBlocks = parkBlocks;
  }

  _city() {
    const sidewalkH = 0.32;
    const blockGeo = new THREE.BoxGeometry(1, 1, 1);
    const usedSpawns = [];

    for (const b of this.blocks) {
      if (b.park) continue;

      // kerb / sidewalk slab
      const kerb = new THREE.Mesh(blockGeo, this.mat.sidewalk);
      kerb.scale.set(b.size, sidewalkH, b.size);
      kerb.position.set(b.cx, sidewalkH / 2, b.cz);
      kerb.receiveShadow = true;
      this.scene.add(kerb);

      // 1-3 buildings per block, aligned to the block edge
      const layout = Math.random() < 0.45 ? 2 : 1;
      const sub = [];
      if (layout === 1) sub.push([0, 0, 1, 1]);
      else if (Math.random() < 0.5) sub.push([-0.25, 0, 0.5, 1], [0.25, 0, 0.5, 1]);
      else sub.push([0, -0.25, 1, 0.5], [0, 0.25, 1, 0.5]);

      for (const [ox, oz, sx, sz] of sub) {
        const pad = 2.2 + Math.random() * 2.2;
        const w = (b.size - pad * 2) * sx - 1.4;
        const d = (b.size - pad * 2) * sz - 1.4;
        const px = b.cx + ox * (b.size - pad * 2) + (Math.random() - 0.5) * 1.2;
        const pz = b.cz + oz * (b.size - pad * 2) + (Math.random() - 0.5) * 1.2;
        const central = Math.max(0, 1 - Math.hypot(px, pz) / 210);
        let h = 7 + Math.random() * 20 + central * Math.random() * 34;
        if (Math.hypot(px, pz) < 40) h = Math.max(h, 18);
        h = Math.round(h / 4) * 4;

        const downloaded = Math.random() < 0.65 ? this._downloadBuilding(w, h, d) : null;
        if (downloaded) {
          downloaded.position.set(px, sidewalkH, pz);
          this.scene.add(downloaded);
          downloaded.traverse((o) => { if (o.isMesh) this.targets.push(o); });
        } else {
          const mat = this.mat.facades[(Math.random() * this.mat.facades.length) | 0];
          const mesh = new THREE.Mesh(blockGeo, mat);
          mesh.scale.set(w, h, d);
          mesh.position.set(px, sidewalkH + h / 2, pz);
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          this.scene.add(mesh);
          this.targets.push(mesh);
        }

        // roof
        const roof = new THREE.Mesh(blockGeo, this.mat.roof);
        roof.scale.set(w + 0.4, 0.35, d + 0.4);
        roof.position.set(px, sidewalkH + h + 0.15, pz);
        roof.castShadow = false; roof.receiveShadow = true;
        this.scene.add(roof);

        const box = new THREE.Box3(
          new THREE.Vector3(px - w / 2, sidewalkH, pz - d / 2),
          new THREE.Vector3(px + w / 2, sidewalkH + h, pz + d / 2)
        );
        this.colliders.push({ box, kind: 'building' });

        // rooftop clutter
        const clutter = (Math.random() * 3) | 0;
        for (let k = 0; k < clutter; k++) {
          const cw = 1.2 + Math.random() * 2.4, cd = 1.2 + Math.random() * 2.4, chh = 0.7 + Math.random() * 1.4;
          const ac = new THREE.Mesh(blockGeo, this.mat.darkMetal);
          ac.scale.set(cw, chh, cd);
          ac.position.set(
            px + (Math.random() - 0.5) * (w - cw - 1),
            sidewalkH + h + chh / 2 + 0.2,
            pz + (Math.random() - 0.5) * (d - cd - 1)
          );
          this.scene.add(ac);
        }
        if (Math.random() < 0.3 && h > 16) {
          const tank = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.9, 3.4, 10), this.mat.darkMetal);
          tank.position.set(px + (Math.random() - 0.5) * w * 0.6, sidewalkH + h + 2, pz + (Math.random() - 0.5) * d * 0.6);
          tank.castShadow = true;
          this.scene.add(tank);
        }

        // billboards on a few tall facades
        if (h > 22 && Math.random() < 0.22) {
          const texts = [['STREET WAR', '#ff7a2f', '#7a1f00'], ['CAPY', '#54d6ff', '#083a5a'], ['NIGHT CITY', '#ffd166', '#6a2c00'], ['24/7', '#ff4d6d', '#4a0018']];
          const [t, a, bb] = texts[(Math.random() * texts.length) | 0];
          const sign = new THREE.Mesh(
            new THREE.PlaneGeometry(w * 0.7, w * 0.35),
            new THREE.MeshBasicMaterial({ map: billboardTexture(t, a, bb), toneMapped: false })
          );
          sign.position.set(px, sidewalkH + h * 0.72, pz + d / 2 + 0.3);
          this.scene.add(sign);
          const glow = new THREE.PointLight(0xff8a3c, 6, 26, 2);
          glow.position.copy(sign.position).add(new THREE.Vector3(0, 0, 2));
          this.scene.add(glow);
        }

        // neon shop sign facing the street
        if (Math.random() < 0.34) {
          const words = ['פיצה', 'מועדון', 'מוסך', '24/7', 'בר', 'סושי', 'קזינו', 'חנות', 'HOTEL', 'CLUB'];
          const colors = ['#ff4d8d', '#54d6ff', '#ffcf4d', '#7dff9a', '#ff8a3c', '#b47bff'];
          const word = words[(Math.random() * words.length) | 0];
          const color = colors[(Math.random() * colors.length) | 0];
          const nz = pz >= b.cz ? 1 : -1;
          const sign = new THREE.Mesh(
            new THREE.PlaneGeometry(Math.min(6.4, w * 0.8), 1.15),
            new THREE.MeshBasicMaterial({
              map: neonTexture(word, color), transparent: true, toneMapped: false,
              side: THREE.DoubleSide, depthWrite: false,
            })
          );
          sign.position.set(px, 3.6, pz + nz * (d / 2 + 0.08));
          if (nz < 0) sign.rotation.y = Math.PI;
          this.scene.add(sign);
        }

        // remember street-level spawn spots
        if (Math.hypot(px, pz) > 70) {
          this.botSpawns.push(new THREE.Vector3(px + (Math.random() - 0.5) * 8, 0, pz + (Math.random() - 0.5) * 8));
        }
      }
    }

    // parks: grass, trees, benches
    for (const b of this.parkBlocks) {
      const grass = new THREE.Mesh(blockGeo, this.mat.grass);
      grass.scale.set(b.size, 0.3, b.size);
      grass.position.set(b.cx, 0.15, b.cz);
      grass.receiveShadow = true;
      this.scene.add(grass);

      const trees = 5 + ((Math.random() * 5) | 0);
      for (let i = 0; i < trees; i++) {
        const tx = b.cx + (Math.random() - 0.5) * (b.size - 6);
        const tz = b.cz + (Math.random() - 0.5) * (b.size - 6);
        this.treeSpots.push([tx, tz]);
      }
      // low wall around the park with gaps
      const wallH = 0.9;
      for (let s = 0; s < 4; s++) {
        const horiz = s < 2;
        const off = (s % 2 === 0 ? -1 : 1) * (b.size / 2 - 0.6);
        const len = b.size * 0.62;
        const seg = new THREE.Mesh(blockGeo, this.mat.concrete);
        seg.scale.set(horiz ? len : 0.8, wallH, horiz ? 0.8 : len);
        seg.position.set(b.cx + (horiz ? 0 : off), wallH / 2 + 0.3, b.cz + (horiz ? off : 0));
        seg.castShadow = true;
        this.scene.add(seg);
        this.targets.push(seg);
        const bx = new THREE.Box3().setFromObject(seg);
        this.colliders.push({ box: bx, kind: 'wall' });
      }
      this.botSpawns.push(new THREE.Vector3(b.cx, 0, b.cz));
    }

    // street lamps along every road, instanced
    const lampGeo = new THREE.CylinderGeometry(0.09, 0.13, 6.2, 6);
    const headGeo = new THREE.SphereGeometry(0.32, 8, 6);
    const positions = [];
    for (let i = -GRID.half; i <= GRID.half; i++) {
      for (let j = -GRID.half; j <= GRID.half; j++) {
        const x = i * GRID.step + GRID.road / 2 + 1.4;
        const z = j * GRID.step + GRID.road / 2 + 1.4;
        positions.push([x, z]);
        if (Math.random() < 0.5) positions.push([x - 3, z + 20]);
      }
    }
    this.lampPositions = positions;
    const lampMesh = new THREE.InstancedMesh(lampGeo, this.mat.darkMetal, positions.length);
    const headMesh = new THREE.InstancedMesh(headGeo, this.mat.lampGlow, positions.length);
    const m4 = new THREE.Matrix4();
    positions.forEach(([x, z], i) => {
      m4.makeTranslation(x, 3.1, z); lampMesh.setMatrixAt(i, m4);
      m4.makeTranslation(x, 6.25, z); headMesh.setMatrixAt(i, m4);
    });
    lampMesh.castShadow = false; lampMesh.receiveShadow = true;
    this.scene.add(lampMesh, headMesh);

    // volumetric-looking light shafts under every lamp
    const coneGeo = new THREE.ConeGeometry(3.1, 6.2, 10, 1, true);
    const coneMat = new THREE.MeshBasicMaterial({
      color: 0xffb46a, transparent: true, opacity: 0.05, blending: THREE.AdditiveBlending,
      depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
    });
    const cones = new THREE.InstancedMesh(coneGeo, coneMat, positions.length);
    positions.forEach(([x, z], i) => {
      const m = new THREE.Matrix4().makeTranslation(x, 3.3, z);
      cones.setMatrixAt(i, m);
    });
    cones.frustumCulled = false;
    this.scene.add(cones);

    // traffic islands / planters for silhouette variety
    for (let i = 0; i < 22; i++) {
      const b = this.blocks[(Math.random() * this.blocks.length) | 0];
      if (b.park) continue;
      const px = b.cx + (Math.random() - 0.5) * b.size * 0.8;
      const pz = b.z0 + 1.8;
      const planter = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.7, 1.1), this.mat.concrete);
      planter.position.set(px, 0.65, pz);
      planter.castShadow = true;
      this.scene.add(planter);
      this.targets.push(planter);
      const bx = new THREE.Box3().setFromObject(planter);
      this.colliders.push({ box: bx, kind: 'prop' });
    }
  }

  // Planted once all parks are laid out: downloaded trees render as instanced meshes
  // (one draw call per tree part), with the procedural tree as the fallback.
  // Downloaded Sketchfab buildings (CC BY) are used in place of the plain boxes where
  // one fits the block; the box stays as the collision shape either way.
  _prepareBuildings() {
    const roots = [assets.models.buildingsA, assets.models.buildingsB, assets.models.buildingsC].filter(Boolean);
    const list = [];
    for (const root of roots) {
      root.updateMatrixWorld(true);
      // every pack nests its parts differently: take whichever node holds the most children
      let host = root;
      let best = -1;
      root.traverse((o) => {
        const n = o.children.filter((c) => c.isMesh || c.children.length).length;
        if (o !== root && n > best) { best = n; host = o; }
      });
      for (const child of host.children) {
        let tris = 0;
        let meshes = 0;
        child.traverse((m) => {
          if (!m.isMesh) return;
          meshes++;
          const idx = m.geometry.index;
          tris += (idx ? idx.count : m.geometry.attributes.position.count) / 3;
        });
        if (!meshes || tris < 8 || tris > 8000) continue;
        if (/ground|floor|plane/i.test(child.name || '')) continue;
        const box = new THREE.Box3().setFromObject(child);
        const size = box.getSize(new THREE.Vector3());
        if (size.y < 0.3 || size.x < 0.1 || size.z < 0.1) continue;
        list.push({ node: child, size, minY: box.min.y, tris });
      }
    }
    this.buildingVariants = list;
  }

  _downloadBuilding(w, h, d) {
    const variants = this.buildingVariants;
    if (!variants || !variants.length) return null;
    const v = variants[(Math.random() * variants.length) | 0];
    // turn the model when its long side would fit the footprint better that way
    const aspect = w / d;
    const modelAspect = v.size.x / v.size.z;
    const swap = Math.abs(Math.log(aspect / modelAspect)) > Math.abs(Math.log(aspect * modelAspect));
    const sx = (swap ? w / v.size.z : w / v.size.x) * 0.98;
    const sz = (swap ? d / v.size.x : d / v.size.z) * 0.98;
    const sy = h / v.size.y;

    const holder = new THREE.Group();
    holder.userData.downloaded = true;
    const clone = v.node.clone(true);
    holder.add(clone);
    holder.rotation.y = swap ? Math.PI / 2 : 0;
    holder.scale.set(sx, sy, sz);
    clone.position.y -= v.minY;
    holder.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = true;
      o.receiveShadow = true;
      if (o.material) o.material.envMapIntensity = 0.8;
    });
    return holder;
  }

  _benches() {
    const src = assets.models.parkBench;
    const spots = [];
    for (const b of this.parkBlocks) {
      for (let i = 0; i < 3; i++) {
        const x = b.cx + (Math.random() - 0.5) * (b.size - 8);
        const z = b.cz + (Math.random() - 0.5) * (b.size - 8);
        spots.push([x, z, Math.random() * Math.PI * 2]);
      }
    }
    if (!src) return;
    src.updateWorldMatrix(true);
    let host = src;
    src.traverse((o) => { if (/GLTF_SceneRootNode/i.test(o.name || '')) host = o; });
    const part = host.children[0] || src;
    const box = new THREE.Box3().setFromObject(part);
    const size = box.getSize(new THREE.Vector3());
    const k = 1.8 / Math.max(size.z, size.x, 0.01);
    const minY = box.min.y;
    for (const [x, z, rot] of spots) {
      const holder = new THREE.Group();
      const clone = part.clone(true);
      clone.scale.setScalar(k);
      clone.position.y = -minY * k;
      clone.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      holder.add(clone);
      holder.position.set(x, 0.32, z);
      holder.rotation.y = rot;
      this.scene.add(holder);
      this.colliders.push({
        box: new THREE.Box3(new THREE.Vector3(x - 1, 0.32, z - 1), new THREE.Vector3(x + 1, 0.9, z + 1)),
        kind: 'bench',
      });
    }
  }

  _plantTrees() {
    const src = assets.models.cityTrees;
    if (!src || !this.treeSpots.length) {
      for (const [x, z] of this.treeSpots) this._tree(x, z);
      return;
    }
    src.updateMatrixWorld(true);
    const variants = [];
    src.traverse((o) => {
      if (!o.name || !/^Tree/i.test(o.name)) return;
      if (!o.children.some((k) => k.isMesh)) return;
      if (variants.some((v) => v.node === o)) return;
      variants.push({ node: o });
    });
    if (!variants.length) {
      for (const [x, z] of this.treeSpots) this._tree(x, z);
      return;
    }
    for (const v of variants) {
      const box = new THREE.Box3().setFromObject(v.node);
      const size = box.getSize(new THREE.Vector3());
      v.height = Math.max(size.y, 0.01);
      v.minY = box.min.y;
      const inv = new THREE.Matrix4().copy(v.node.matrixWorld).invert();
      v.parts = [];
      v.node.traverse((o) => {
        if (!o.isMesh) return;
        v.parts.push({ geo: o.geometry, mat: o.material, rel: new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld) });
      });
    }

    const buckets = variants.map(() => []);
    for (const spot of this.treeSpots) buckets[(Math.random() * variants.length) | 0].push(spot);

    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const pos = new THREE.Vector3();
    const scl = new THREE.Vector3();
    variants.forEach((v, vi) => {
      const spots = buckets[vi];
      if (!spots.length) return;
      for (const part of v.parts) {
        const inst = new THREE.InstancedMesh(part.geo, part.mat, spots.length);
        inst.castShadow = true;
        inst.receiveShadow = true;
        spots.forEach(([x, z], i) => {
          const h = 5.4 + Math.random() * 4.2;
          const k = h / v.height;
          pos.set(x, -v.minY * k, z);
          q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.random() * Math.PI * 2);
          scl.setScalar(k);
          m.compose(pos, q, scl).multiply(part.rel);
          inst.setMatrixAt(i, m);
        });
        inst.instanceMatrix.needsUpdate = true;
        this.scene.add(inst);
      }
      for (const [x, z] of spots) {
        this.colliders.push({
          box: new THREE.Box3(new THREE.Vector3(x - 0.4, 0, z - 0.4), new THREE.Vector3(x + 0.4, 6, z + 0.4)),
          kind: 'tree',
        });
      }
    });
  }

  _tree(x, z) {
    const trunkH = 2.2 + Math.random() * 1.6;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.28, trunkH, 6), this.mat.trunk);
    trunk.position.set(x, trunkH / 2, z);
    trunk.rotation.z = (Math.random() - 0.5) * 0.06;
    trunk.castShadow = true;
    this.scene.add(trunk);

    const conifer = Math.random() < 0.45;
    if (conifer) {
      // layered conifer: stacked cones
      const tint = 0.85 + Math.random() * 0.3;
      const mat = this.mat.leaf.clone();
      mat.color.setRGB(0.16 * tint, 0.3 * tint, 0.18 * tint);
      const layers = 4 + ((Math.random() * 2) | 0);
      let y = trunkH;
      let r = 1.5 + Math.random() * 0.5;
      for (let i = 0; i < layers; i++) {
        const cone = new THREE.Mesh(new THREE.ConeGeometry(r, 1.7 + Math.random() * 0.5, 7), mat);
        cone.position.set(x, y + 0.85, z);
        cone.rotation.y = Math.random() * 3;
        cone.castShadow = true;
        this.scene.add(cone);
        y += 1.15;
        r *= 0.74;
      }
    } else {
      // broadleaf: a few overlapping crowns
      const tint = 0.8 + Math.random() * 0.45;
      const mat = this.mat.leaf.clone();
      mat.color.setRGB(0.2 * tint, 0.36 * tint, 0.2 * tint);
      const crownBase = trunkH + 0.9;
      const blobs = 3 + ((Math.random() * 2) | 0);
      for (let i = 0; i < blobs; i++) {
        const r = 1.3 + Math.random() * 0.7;
        const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 0), mat);
        crown.position.set(
          x + (Math.random() - 0.5) * 1.6,
          crownBase + Math.random() * 1.1,
          z + (Math.random() - 0.5) * 1.6
        );
        crown.rotation.set(Math.random() * 2, Math.random() * 3, Math.random() * 2);
        crown.castShadow = true;
        this.scene.add(crown);
      }
    }

    this.colliders.push({
      box: new THREE.Box3(new THREE.Vector3(x - 0.4, 0, z - 0.4), new THREE.Vector3(x + 0.4, trunkH, z + 0.4)),
      kind: 'tree',
    });
  }

  _props() {
    // explosive barrels
    const barrelGeo = new THREE.CylinderGeometry(0.52, 0.52, 1.25, 12);
    for (let i = 0; i < 34; i++) {
      const b = this.blocks[(Math.random() * this.blocks.length) | 0];
      if (b.park) continue;
      const x = b.cx + (Math.random() - 0.5) * (b.size - 3);
      const z = b.cz + (Math.random() - 0.5) * (b.size - 3);
      const m = new THREE.Mesh(barrelGeo, this.mat.barrel);
      m.position.set(x, 0.95, z);
      m.castShadow = true;
      this.scene.add(m);
      this.targets.push(m);
      const bz = new THREE.Box3(new THREE.Vector3(x - 0.55, 0.32, z - 0.55), new THREE.Vector3(x + 0.55, 1.6, z + 0.55));
      const col = { box: bz, kind: 'barrel' };
      this.colliders.push(col);
      this.barrels.push({ mesh: m, pos: new THREE.Vector3(x, 1.2, z), hp: 32, alive: true, col });
      m.userData.barrel = this.barrels[this.barrels.length - 1];
    }

    // crates, stacked here and there
    const crateGeo = new THREE.BoxGeometry(1.1, 1.1, 1.1);
    const crateMat = new THREE.MeshStandardMaterial({ color: 0x6b4a2a, roughness: 0.9 });
    for (let i = 0; i < 30; i++) {
      const b = this.blocks[(Math.random() * this.blocks.length) | 0];
      if (b.park) continue;
      const x = b.cx + (Math.random() - 0.5) * (b.size - 3);
      const z = b.cz + (Math.random() - 0.5) * (b.size - 3);
      const n = 1 + ((Math.random() * 3) | 0);
      for (let k = 0; k < n; k++) {
        const m = new THREE.Mesh(crateGeo, crateMat);
        m.position.set(x + (Math.random() - 0.5) * 0.3, 0.32 + 0.55 + k * 1.1, z + (Math.random() - 0.5) * 0.3);
        m.rotation.y = Math.random() * 0.6;
        m.castShadow = true;
        this.scene.add(m);
        this.targets.push(m);
      }
      this.colliders.push({
        box: new THREE.Box3(new THREE.Vector3(x - 0.7, 0.3, z - 0.7), new THREE.Vector3(x + 0.7, 0.3 + 0.6 + n * 1.1, z + 0.7)),
        kind: 'prop',
      });
    }

    // car parking spots along the kerbs
    for (let i = -2; i <= 2; i++) {
      for (let j = -2; j <= 2; j++) {
        if (Math.random() < 0.55) continue;
        const x = i * GRID.step + (Math.random() < 0.5 ? -1 : 1) * (GRID.road / 2 - 2.6);
        const z = j * GRID.step + (Math.random() - 0.5) * 30;
        const rot = Math.random() < 0.5 ? 0 : Math.PI;
        this.carSpawns.push({ pos: new THREE.Vector3(x, 0, z), rot });
      }
    }
    // a couple of wide-open spawn spots near the middle
    this.carSpawns.push({ pos: new THREE.Vector3(-8, 0, 26), rot: Math.PI / 2 });
    this.carSpawns.push({ pos: new THREE.Vector3(30, 0, -14), rot: 0 });

    // helicopter pads: one on a roof, one at ground level
    let tallest = null;
    for (const c of this.colliders) {
      if (c.kind !== 'building') continue;
      if (!tallest || c.box.max.y > tallest.box.max.y) tallest = c;
    }
    if (tallest) {
      const cx = (tallest.box.min.x + tallest.box.max.x) / 2;
      const cz = (tallest.box.min.z + tallest.box.max.z) / 2;
      const top = tallest.box.max.y + 0.4;
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(7, 7, 0.3, 28), new THREE.MeshStandardMaterial({ color: 0x1b2027, roughness: 0.8 }));
      pad.position.set(cx, top, cz);
      this.scene.add(pad);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(6.2, 0.16, 6, 40), new THREE.MeshBasicMaterial({ color: 0xffd166, toneMapped: false }));
      ring.rotation.x = Math.PI / 2;
      ring.position.set(cx, top + 0.2, cz);
      this.scene.add(ring);
      const hGeo = new THREE.BoxGeometry(2.6, 0.02, 1.2);
      const hMat = new THREE.MeshBasicMaterial({ color: 0xfdf6e3, toneMapped: false });
      for (let k = 0; k < 2; k++) {
        const bar = new THREE.Mesh(hGeo, hMat);
        bar.position.set(cx, top + 0.21, cz + (k ? 1.1 : -1.1));
        bar.scale.z = 0.55;
        this.scene.add(bar);
      }
      this.heliSpawns.push({ pos: new THREE.Vector3(cx, top + 1.1, cz), rot: 0.4 });
    }
    // ground-level helipad in an open intersection
    const gx = 0, gz = -GRID.step * 1.5;
    const gpad = new THREE.Mesh(new THREE.CircleGeometry(8, 32), new THREE.MeshStandardMaterial({ color: 0x22262c, roughness: 0.9 }));
    gpad.rotation.x = -Math.PI / 2;
    gpad.position.set(gx, 0.03, gz);
    this.scene.add(gpad);
    this.heliSpawns.push({ pos: new THREE.Vector3(gx, 1.2, gz), rot: 0 });

    // distant skyline: unlit silhouettes that give the city an edge
    const far = new THREE.MeshBasicMaterial({ color: 0x121b28, fog: true });
    const litFar = new THREE.MeshBasicMaterial({ color: 0x2c3f57, fog: true });
    for (let i = 0; i < 110; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 250 + Math.random() * 300;
      const wgt = 14 + Math.random() * 34;
      const hgt = 26 + Math.random() * 120;
      const b = new THREE.Mesh(new THREE.BoxGeometry(wgt, hgt, wgt), Math.random() < 0.25 ? litFar : far);
      b.position.set(Math.cos(a) * r, hgt / 2 - 2, Math.sin(a) * r);
      b.rotation.y = Math.random() * 3;
      this.scene.add(b);
    }

    // ---------------------------------------------------------------- street furniture
    const edge = [];
    for (const b of this.blocks) {
      if (b.park) continue;
      for (let i = 0; i < 10; i++) {
        const side = i % 4;
        const t = (Math.random() - 0.5) * (b.size - 4);
        const off = b.size / 2 - 1.3;
        const x = side < 2 ? b.cx + t : b.cx + (side === 2 ? -off : off);
        const z = side < 2 ? b.cz + (side === 0 ? -off : off) : b.cz + t;
        if (this.pointInsideBuilding(x, z, 1.4)) continue;
        edge.push({ x, z, rot: Math.random() * Math.PI * 2 });
      }
    }
    // deterministic-ish shuffle
    for (let i = edge.length - 1; i > 0; i--) {
      const j = (Math.random() * (i + 1)) | 0;
      [edge[i], edge[j]] = [edge[j], edge[i]];
    }

    const m4 = new THREE.Matrix4();
    const place = (geo, mat, n, yOff, scale = 1) => {
      const inst = new THREE.InstancedMesh(geo, mat, n);
      for (let i = 0; i < n; i++) {
        const e = edge[i % edge.length];
        const m = new THREE.Matrix4().makeRotationY(e.rot);
        m.setPosition(e.x, 0.32 + yOff, e.z);
        if (scale !== 1) m.scale(new THREE.Vector3(scale, scale, scale));
        inst.setMatrixAt(i, m);
      }
      inst.castShadow = true;
      inst.receiveShadow = true;
      this.scene.add(inst);
      return inst;
    };

    place(new THREE.CylinderGeometry(0.13, 0.17, 0.62, 8), new THREE.MeshStandardMaterial({ color: 0xb43a2a, roughness: 0.6, metalness: 0.25 }), 22, 0.31);
    place(new THREE.CylinderGeometry(0.3, 0.26, 0.86, 10), new THREE.MeshStandardMaterial({ color: 0x2a3a2f, roughness: 0.85 }), 28, 0.43);
    place(new THREE.BoxGeometry(1.9, 0.09, 0.52), new THREE.MeshStandardMaterial({ color: 0x4a3a2a, roughness: 0.9 }), 16, 0.46);
    place(new THREE.BoxGeometry(1.7, 0.34, 0.5), new THREE.MeshStandardMaterial({ color: 0x3a3f46, roughness: 0.7, metalness: 0.5 }), 12, 0.78);

    // traffic lights at the corners of intersections
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x22262b, roughness: 0.6, metalness: 0.6 });
    const lightMat = (c) => new THREE.MeshBasicMaterial({ color: c, toneMapped: false });
    const lampR = lightMat(0xff2a20), lampY = lightMat(0xffb020), lampG = lightMat(0x30ff60);
    for (let i = 0; i < 10; i++) {
      const gi = (Math.floor(Math.random() * 5) - 2) * 60;
      const gj = (Math.floor(Math.random() * 5) - 2) * 60;
      const x = gi + GRID.road / 2 + 1.2;
      const z = gj + GRID.road / 2 + 1.2;
      if (this.pointInsideBuilding(x, z, 1.2)) continue;
      const g = new THREE.Group();
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 5.2, 6), poleMat);
      pole.position.y = 2.6;
      const arm = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.1, 0.1), poleMat);
      arm.position.set(-1.0, 5.1, 0);
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.9, 0.28), poleMat);
      head.position.set(-2.0, 4.8, 0);
      const dot = (mat, y) => {
        const m = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), mat);
        m.position.set(-2.0, 4.8 + y, 0.16);
        return m;
      };
      g.add(pole, arm, head, dot(lampR, 0.28), dot(lampY, 0), dot(lampG, -0.28));
      g.position.set(x, 0.32, z);
      g.rotation.y = Math.random() < 0.5 ? Math.PI / 2 : 0;
      this.scene.add(g);
    }

    // spawn safety: nothing inside a building
    this.botSpawns = this.botSpawns.filter((p) => !this.pointInsideBuilding(p.x, p.z));
    this.carSpawns = this.carSpawns.filter((s) => !this.pointInsideBuilding(s.pos.x, s.pos.z));
  }

  pointInsideBuilding(x, z, pad = 1) {
    for (const c of this.colliders) {
      if (c.kind !== 'building') continue;
      const b = c.box;
      if (x > b.min.x - pad && x < b.max.x + pad && z > b.min.z - pad && z < b.max.z + pad) return true;
    }
    return false;
  }

  groundHeightAt(x, z) {
    let h = 0;
    for (const b of this.blocks) {
      if (x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1) { h = 0.32; break; }
    }
    return h;
  }

  // Push a capsule out of solid colliders. Returns true if it hit something.
  resolve(pos, radius, height, onHit) {
    let hit = false;
    for (const c of this.colliders) {
      const b = c.box;
      if (pos.y > b.max.y - 0.05 || pos.y + height < b.min.y) continue;
      const nx = Math.max(b.min.x, Math.min(pos.x, b.max.x));
      const nz = Math.max(b.min.z, Math.min(pos.z, b.max.z));
      const dx = pos.x - nx, dz = pos.z - nz;
      const d2 = dx * dx + dz * dz;
      if (d2 > radius * radius) continue;
      const d = Math.sqrt(d2);
      if (d > 0.0001) {
        pos.x = nx + (dx / d) * radius;
        pos.z = nz + (dz / d) * radius;
      } else {
        // centre inside the box: push out along the shallowest axis
        const l = Math.abs(pos.x - b.min.x), r = Math.abs(b.max.x - pos.x);
        const t = Math.abs(pos.z - b.min.z), bo = Math.abs(b.max.z - pos.z);
        const m = Math.min(l, r, t, bo);
        if (m === l) pos.x = b.min.x - radius;
        else if (m === r) pos.x = b.max.x + radius;
        else if (m === t) pos.z = b.min.z - radius;
        else pos.z = b.max.z + radius;
      }
      hit = true;
      if (onHit) onHit(c);
    }
    return hit;
  }

  update(dt, time) {
    if (this.clouds) {
      const t = this.clouds.material.map;
      t.offset.x = (t.offset.x + dt * 0.0018) % 1;
      t.offset.y = (t.offset.y + dt * 0.0007) % 1;
    }
    for (const d of this.dynamic) d.update(dt, time);
  }
}
