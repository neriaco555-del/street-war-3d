import * as THREE from 'three';
import { Bot } from './bots.js';
import { Car } from './vehicles.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

// GTA-style heat: stars, responding police cars and officers that pile out.
export class Police {
  constructor(game) {
    this.game = game;
    this.stars = 0;
    this.heat = 0;
    this.cars = [];
    this.spawnCd = 2;
    this.sirenOn = false;
    this.deployT = 0;
  }

  add(n = 1, reason = '') {
    const before = this.stars;
    this.stars = Math.min(5, this.stars + n);
    this.heat = 34;
    this.game.hud.setStars(this.stars, reason);
    if (this.stars > before) this.game.audio.click(320, 0.12, 0.12);
  }

  clear() {
    this.stars = 0;
    this.heat = 0;
    this.game.hud.setStars(0);
  }

  get officers() {
    return this.game.bots.list.filter((b) => b.faction === 'police' && !b.dead);
  }

  update(dt) {
    const g = this.game;
    const p = g.player;

    // cleanup wrecked / abandoned cars
    for (let i = this.cars.length - 1; i >= 0; i--) {
      const c = this.cars[i];
      if (c.dead || c.player) { this.cars.splice(i, 1); }
    }

    if (this.stars === 0) {
      if (this.cars.length) this._standDown();
      return;
    }

    // heat cools only when no officer or cruiser is close
    let near = false;
    for (const c of this.cars) if (c.pos.distanceTo(p.pos) < 75) near = true;
    for (const o of this.officers) if (o.pos.distanceTo(p.pos) < 70) near = true;
    if (near) this.heat = Math.min(60, this.heat + dt * 0.6);
    else this.heat -= dt;
    if (this.heat <= 0) {
      this.stars -= 1;
      this.heat = 26;
      if (this.stars <= 0) {
        this.stars = 0;
        this._standDown();
        g.hud.banner('התחמקת', 'אין חיפוש פעיל', 2.2);
      }
      g.hud.setStars(this.stars);
    }

    // spawn cruisers
    this.spawnCd -= dt;
    const wanted = this.stars;
    if (this.spawnCd <= 0 && this.cars.length < Math.min(3, 1 + Math.floor(wanted / 2))) {
      this.spawnCd = 7 + Math.random() * 4;
      this._spawnCruiser();
    }

    // driving the cruiser + deploying officers
    for (const c of this.cars) {
      const d = c.pos.distanceTo(p.pos);
      if (d < 30 && c.speed < 8 && c.deployCd <= 0) {
        c.deployCd = 12;
        this._deploy(c);
      }
    }

    this._siren(near);
  }

  _standDown() {
    for (const c of this.cars) {
      c.auto = null;
      c.policeChase = false;
      c.dead = c.dead || false;
    }
    this.cars.length = 0;
    this._siren(false);
  }

  _spawnCruiser() {
    const g = this.game;
    const p = g.player;
    // Spawn on the street the player is on (or the nearest one) so the cruiser can
    // drive straight in instead of negotiating the whole grid.
    const roadX = Math.round(p.pos.x / 60) * 60;
    const roadZ = Math.round(p.pos.z / 60) * 60;
    const distX = Math.abs(p.pos.x - roadX);
    const distZ = Math.abs(p.pos.z - roadZ);
    const gap = 110 + Math.random() * 45;
    let spot;
    if (distX <= distZ) {
      const z = THREE.MathUtils.clamp(p.pos.z + (Math.random() < 0.5 ? -1 : 1) * gap, -185, 185);
      spot = V(roadX + (p.pos.x > roadX ? 4.5 : -4.5), 0, z);
    } else {
      const x = THREE.MathUtils.clamp(p.pos.x + (Math.random() < 0.5 ? -1 : 1) * gap, -185, 185);
      spot = V(x, 0, roadZ + (p.pos.z > roadZ ? 4.5 : -4.5));
    }
    if (g.world.pointInsideBuilding(spot.x, spot.z, 2.6)) return;
    const yaw = Math.atan2(p.pos.x - spot.x, p.pos.z - spot.z);
    const car = new Car(g, spot, yaw, { type: 'police' });
    car.policeChase = true;
    car.deployCd = 0;
    car.hp = car.maxHp = 420;
    g.vehicles.list.push(car);
    this.cars.push(car);
    g.hud.banner('משטרה', 'ניידת בדרך אליך', 1.8);
    g.audio.click(180, 0.16, 0.1);
  }

  _deploy(car) {
    const g = this.game;
    const p = g.player;
    if (this.officers.length >= 2 + this.stars) return;
    for (const side of [-1, 1]) {
      const off = new THREE.Vector3(Math.cos(car.yaw) * 2.4 * side, 0, -Math.sin(car.yaw) * 2.4 * side);
      const pos = car.pos.clone().add(off);
      pos.y = g.world.groundHeightAt(pos.x, pos.z);
      if (g.world.pointInsideBuilding(pos.x, pos.z, 1)) continue;
      const bot = new Bot(g, pos, {
        className: 'rifle',
        faction: 'police',
        hpMul: 1.1,
        accBonus: 0.16,
        dmgMul: 0.95,
      });
      // repaint: dark navy uniform with a light stripe
      bot.model.mats.matBody.color.setHex(0x22304a);
      bot.model.mats.matVest.color.setHex(0x16233a);
      bot.model.mats.matAccent.color.setHex(0x4fb3ff);
      bot.model.mats.matAccent.emissive.setHex(0x1e6bb8);
      bot.className = 'שוטר';
      g.bots.list.push(bot);
    }
  }

  _siren(on) {
    if (on === this.sirenOn) return;
    this.sirenOn = on;
    if (!this.game.audio.ctx) return;
    if (on) {
      if (!this.siren) {
        this.siren = this.game.audio.siren ? this.game.audio.siren() : null;
      } else {
        this.siren.start();
      }
    } else if (this.siren) {
      this.siren.stop();
    }
  }
}
