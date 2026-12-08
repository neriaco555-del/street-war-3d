import * as THREE from 'three';

const TYPES = {
  ammo: { color: 0xffcf6a, size: [0.34, 0.26, 0.22], label: 'תחמושת' },
  health: { color: 0xff4d5e, size: [0.3, 0.3, 0.3], label: 'בריאות' },
  armor: { color: 0x54d6ff, size: [0.32, 0.32, 0.2], label: 'שריון' },
  grenade: { color: 0x7dff9a, size: [0.26, 0.26, 0.26], label: 'רימון' },
};

export class Loot {
  constructor(game) {
    this.game = game;
    this.items = [];
    this.geo = new THREE.BoxGeometry(1, 1, 1);
    this.mats = {};
    for (const k of Object.keys(TYPES)) {
      this.mats[k] = new THREE.MeshStandardMaterial({
        color: TYPES[k].color,
        emissive: TYPES[k].color,
        emissiveIntensity: 0.9,
        metalness: 0.4,
        roughness: 0.35,
      });
    }
    this.ringGeo = new THREE.RingGeometry(0.55, 0.72, 22);
    this.ringMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.25, side: THREE.DoubleSide, depthWrite: false, toneMapped: false });
  }

  spawn(pos, type) {
    const t = TYPES[type] || TYPES.ammo;
    const g = new THREE.Group();
    const box = new THREE.Mesh(this.geo, this.mats[type]);
    box.scale.set(...t.size);
    box.castShadow = true;
    g.add(box);
    const ring = new THREE.Mesh(this.ringGeo, this.ringMat.clone());
    ring.material.color.setHex(t.color);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = -0.32;
    g.add(ring);
    g.position.copy(pos);
    g.position.y = Math.max(0.45, pos.y + 0.45);
    this.game.scene.add(g);
    this.items.push({ group: g, type, life: 26, baseY: g.position.y, t: Math.random() * 6, ring });
  }

  randomDrops(pos) {
    const r = Math.random();
    if (r < 0.2) this.spawn(pos, 'ammo');
    else if (r < 0.34) this.spawn(pos, 'health');
    else if (r < 0.44) this.spawn(pos, 'armor');
    else if (r < 0.49) this.spawn(pos, 'grenade');
  }

  update(dt) {
    const p = this.game.player;
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      it.life -= dt;
      it.t += dt;
      it.group.rotation.y += dt * 1.6;
      it.group.position.y = it.baseY + Math.sin(it.t * 2.4) * 0.09;
      it.ring.rotation.z += dt * 0.8;

      const d = it.group.position.distanceTo(new THREE.Vector3(p.pos.x, p.pos.y + 0.9, p.pos.z));
      if (d < 2.1 && !p.dead) {
        if (this._take(it.type)) {
          this.game.scene.remove(it.group);
          this.items.splice(i, 1);
          continue;
        }
      }
      if (it.life < 4) it.group.scale.setScalar(Math.max(0.05, it.life / 4));
      if (it.life <= 0) {
        this.game.scene.remove(it.group);
        this.items.splice(i, 1);
      }
    }
  }

  _take(type) {
    const g = this.game;
    const p = g.player;
    if (type === 'health') {
      if (p.hp >= 100) return false;
      p.hp = Math.min(100, p.hp + 28);
      g.hud.setHealth(p.hp, p.armor);
      g.hud.pickup('+28 בריאות', '#ff6b78');
    } else if (type === 'armor') {
      if (p.armor >= 100) return false;
      p.armor = Math.min(100, p.armor + 30);
      g.hud.setHealth(p.hp, p.armor);
      g.hud.pickup('+30 שריון', '#6fd8ff');
    } else if (type === 'grenade') {
      if (p.grenades >= 6) return false;
      p.grenades = Math.min(6, p.grenades + 2);
      g.hud.setGrenades(p.grenades);
      g.hud.pickup('+2 רימונים', '#8dffaa');
    } else {
      const a = p.ammo[p.idx];
      const max = p.def.reserve * 2;
      if (a.reserve >= max) return false;
      a.reserve = Math.min(max, a.reserve + Math.ceil(p.def.mag * 2));
      g.hud.setAmmo(a.mag, a.reserve, p.def);
      g.hud.pickup(`+${Math.ceil(p.def.mag * 2)} תחמושת`, '#ffd27a');
    }
    g.audio.click(520, 0.07, 0.12);
    return true;
  }
}
