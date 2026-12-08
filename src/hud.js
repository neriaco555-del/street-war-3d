import { WEAPONS } from './weapons.js';

const $ = (id) => document.getElementById(id);

export class HUD {
  constructor(game) {
    this.game = game;
    this.el = {
      hud: $('hud'), healthFill: $('healthFill'), armorFill: $('armorFill'),
      healthVal: $('healthVal'), armorVal: $('armorVal'),
      weaponName: $('weaponName'), ammoMag: $('ammoMag'), ammoRes: $('ammoRes'), ammoNum: $('ammoNum'),
      weaponBar: $('weaponBar'), crosshair: $('crosshair'), hitmarker: $('hitmarker'),
      killfeed: $('killfeed'), banner: $('banner'), bannerTop: $('bannerTop'), bannerMain: $('bannerMain'),
      prompt: $('prompt'), promptText: $('promptText'), vehHud: $('vehHud'), vehName: $('vehName'),
      vehHealth: $('vehHealth'), vehSpeed: $('vehSpeed'), vignette: $('vignette'), fps: $('fps'),
      minimap: $('minimap'), waveLabel: $('waveLabel'), enemiesLabel: $('enemiesLabel'), scope: $('scope'),
      pauseStats: $('pauseStats'), damageLayer: $('damageLayer'), hitDir: $('hitDir'),
      pickupLayer: $('pickupLayer'), nadeCount: $('nadeCount'), nadeRow: $('nadeRow'),
      stars: $('stars'),
    };
    this.mapCtx = this.el.minimap.getContext('2d');
    this.bannerT = 0;
    this.hitT = 0;
    this.promptOn = false;
    this.fpsAcc = 0;
    this.fpsFrames = 0;
    this._buildWeaponBar();
  }

  show() { this.el.hud.classList.add('on'); }

  _buildWeaponBar() {
    const bar = this.el.weaponBar;
    bar.innerHTML = '';
    WEAPONS.forEach((w, i) => {
      const d = document.createElement('div');
      d.className = 'wslot';
      d.innerHTML = `<div class="n">${w.he}</div><div class="k">${i + 1}</div>`;
      d.dataset.id = w.id;
      bar.appendChild(d);
    });
  }

  setWeapon(def, mag, reserve) {
    this.el.weaponName.textContent = `${def.name} · ${def.he}`;
    this.el.ammoMag.textContent = mag;
    this.el.ammoRes.textContent = reserve;
    this.el.ammoNum.classList.toggle('warn', mag <= Math.ceil(def.mag * 0.25));
    for (const slot of this.el.weaponBar.children) {
      slot.classList.toggle('on', slot.dataset.id === def.id);
    }
  }

  setStars(n, reason = '') {
    const kids = this.el.stars.children;
    for (let i = 0; i < kids.length; i++) kids[i].classList.toggle('on', i < n);
    this.el.stars.classList.toggle('active', n > 0);
    if (reason) this.el.stars.title = reason;
  }

  setGrenades(n) {
    this.el.nadeCount.textContent = n;
    this.el.nadeRow.classList.toggle('low', n === 0);
  }

  // floating hit numbers, placed at the projected impact point
  damageNumber(worldPos, amount, head) {
    if (this.el.damageLayer.children.length > 20) this.el.damageLayer.firstChild.remove();
    const v = worldPos.clone().project(this.game.camera);
    if (v.z > 1 || Math.abs(v.x) > 1.2 || Math.abs(v.y) > 1.2) return;
    const x = (v.x * 0.5 + 0.5) * window.innerWidth;
    const y = (-v.y * 0.5 + 0.5) * window.innerHeight;
    const el = document.createElement('div');
    el.className = 'dmg' + (head ? ' head' : '');
    el.textContent = Math.round(amount);
    el.style.left = x + 'px';
    el.style.top = y + 'px';
    this.el.damageLayer.appendChild(el);
    setTimeout(() => el.remove(), 800);
  }

  hitDirection(deg) {
    this.el.hitDir.style.transform = `rotate(${deg.toFixed(1)}deg)`;
    this.el.hitDir.style.opacity = '1';
    clearTimeout(this._hitDirT);
    this._hitDirT = setTimeout(() => { this.el.hitDir.style.opacity = '0'; }, 700);
  }

  pickup(text, color = '#fff') {
    const el = document.createElement('div');
    el.className = 'pk';
    el.style.color = color;
    el.textContent = text;
    this.el.pickupLayer.appendChild(el);
    while (this.el.pickupLayer.children.length > 4) this.el.pickupLayer.firstChild.remove();
    setTimeout(() => {
      el.style.transition = 'opacity .35s, transform .35s';
      el.style.opacity = '0';
      el.style.transform = 'translateY(-6px)';
      setTimeout(() => el.remove(), 380);
    }, 1400);
  }

  setAmmo(mag, reserve, def) {
    this.el.ammoMag.textContent = mag;
    this.el.ammoRes.textContent = reserve;
    this.el.ammoNum.classList.toggle('warn', mag <= Math.ceil(def.mag * 0.25));
  }

  setHealth(hp, armor) {
    const h = Math.max(0, Math.round(hp));
    this.el.healthFill.style.width = `${Math.max(0, Math.min(100, h))}%`;
    this.el.healthVal.textContent = Math.round(h);
    this.el.armorFill.style.width = `${Math.max(0, Math.min(100, armor))}%`;
    this.el.armorVal.textContent = Math.round(armor);
    this.el.vignette.classList.toggle('low', hp < 35 && hp > 0);
    if (hp > 35) this.el.vignette.style.opacity = Math.max(0, hp < 60 ? (60 - hp) / 90 : 0);
  }

  damageFlash(v = 0.45) {
    this.el.vignette.style.opacity = Math.min(0.9, v);
  }

  hit(head = false) {
    this.el.hitmarker.classList.toggle('head', head);
    this.el.hitmarker.style.opacity = 1;
    this.hitT = 0.13;
  }

  kill(label, head = false, sub = '') {
    if (sub) label = `${sub} · ${label}`;
    const d = document.createElement('div');
    d.className = 'kf' + (head ? ' head' : '');
    d.innerHTML = head ? `☠ ראש · <span>${label}</span>` : `✕ <span>${label}</span>`;
    this.el.killfeed.prepend(d);
    setTimeout(() => {
      d.style.transition = 'opacity .4s, transform .4s';
      d.style.opacity = '0';
      d.style.transform = 'translateX(-14px)';
      setTimeout(() => d.remove(), 420);
    }, 3600);
    while (this.el.killfeed.children.length > 5) this.el.killfeed.lastChild.remove();
  }

  banner(top, main, time = 2.6) {
    this.el.bannerTop.textContent = top;
    this.el.bannerMain.textContent = main;
    this.el.banner.classList.add('on');
    this.bannerT = time;
  }

  prompt(text) {
    if (text) {
      this.el.promptText.textContent = text;
      this.el.prompt.classList.add('on');
      this.promptOn = true;
    } else if (this.promptOn) {
      this.el.prompt.classList.remove('on');
      this.promptOn = false;
    }
  }

  setVehicle(v) {
    if (!v) { this.el.vehHud.classList.remove('on'); this.el.scope.classList.remove('on'); return; }
    this.el.vehHud.classList.add('on');
    this.el.vehName.textContent = v.name;
    const f = Math.max(0, v.hp / v.maxHp);
    this.el.vehHealth.style.width = `${f * 100}%`;
    this.el.vehHealth.style.background = f > 0.5
      ? 'linear-gradient(90deg,#3ad07a,#b6ff6a)'
      : f > 0.25 ? 'linear-gradient(90deg,#ffb066,#ffd166)' : 'linear-gradient(90deg,#ff3b46,#ff7a5a)';
    this.el.vehSpeed.textContent = Math.round(v.speedKmh);
  }

  setScope(on) {
    this.el.scope.classList.toggle('on', !!on);
  }

  update(dt) {
    // fade hitmarker
    if (this.hitT > 0) {
      this.hitT -= dt;
      if (this.hitT <= 0) this.el.hitmarker.style.opacity = 0;
    }
    if (this.bannerT > 0) {
      this.bannerT -= dt;
      if (this.bannerT <= 0) this.el.banner.classList.remove('on');
    }

    const p = this.game.player;
    // crosshair spread
    const def = p.def;
    const moving = Math.hypot(p.vel.x, p.vel.z) > 1 ? 1 : 0;
    const base = def.spread * 1.6 + moving * 4 + p.recoilVis * 12;
    this.el.crosshair.style.setProperty('--gap', `${Math.min(26, 6 + base * 0.9)}px`);
    this.el.crosshair.style.opacity = p.ads && def.scope ? 0 : 1;

    // fps
    this.fpsAcc += dt;
    this.fpsFrames++;
    if (this.fpsAcc > 0.5) {
      this.el.fps.textContent = `${Math.round(this.fpsFrames / this.fpsAcc)} FPS`;
      this.fpsAcc = 0;
      this.fpsFrames = 0;
    }

    if (p.vehicle) this.setVehicle(p.vehicle);

    this._drawMinimap();
  }

  _drawMinimap() {
    const g = this.game;
    const c = this.mapCtx;
    const W = this.el.minimap.width;
    const cx = W / 2, cy = W / 2;
    const R = W / 2;
    const scale = 2.0;
    const p = g.player;

    c.save();
    c.clearRect(0, 0, W, W);
    c.beginPath(); c.arc(cx, cy, R - 2, 0, Math.PI * 2); c.clip();
    c.fillStyle = '#0c1118';
    c.fillRect(0, 0, W, W);

    // rotate so the player's facing is up
    const yaw = p.vehicle ? p.vehicle.yaw : p.cameraYaw;
    c.translate(cx, cy);
    c.rotate(yaw);
    c.translate(-p.pos.x * scale, -p.pos.z * scale);

    // blocks
    for (const b of g.world.blocks) {
      const x = b.x0 * scale, z = b.z0 * scale;
      const w = (b.x1 - b.x0) * scale;
      c.fillStyle = b.park ? 'rgba(54,92,54,.85)' : 'rgba(46,54,66,.92)';
      c.fillRect(x, z, w, w);
      c.strokeStyle = 'rgba(120,140,160,.16)';
      c.lineWidth = 1;
      c.strokeRect(x, z, w, w);
    }

    // vehicles
    for (const v of g.vehicles.list) {
      if (v.dead) continue;
      c.fillStyle = '#54d6ff';
      c.fillRect(v.pos.x * scale - 2.5, v.pos.z * scale - 2.5, 5, 5);
    }
    // enemies
    for (const b of g.bots.list) {
      if (b.dead) continue;
      c.beginPath();
      if (b.faction === 'police') {
        c.fillStyle = '#4fb3ff';
      } else {
        c.fillStyle = b.alert ? '#ff3b46' : '#ff9a5a';
      }
      c.arc(b.pos.x * scale, b.pos.z * scale, b.alert ? 4.2 : 3.2, 0, Math.PI * 2);
      c.fill();
    }
    // police cruisers
    if (g.police) {
      for (const pc of g.police.cars) {
        if (pc.dead) continue;
        c.fillStyle = '#4fb3ff';
        c.fillRect(pc.pos.x * scale - 3, pc.pos.z * scale - 3, 6, 6);
      }
    }
    c.restore();

    // player arrow
    c.save();
    c.translate(cx, cy);
    c.rotate(0);
    c.fillStyle = '#ffb066';
    c.beginPath();
    c.moveTo(0, -9); c.lineTo(7, 8); c.lineTo(0, 4.5); c.lineTo(-7, 8);
    c.closePath();
    c.fill();
    c.restore();

    // view cone
    c.save();
    c.globalAlpha = 0.12;
    const grd = c.createRadialGradient(cx, cy, 0, cx, cy, 120);
    grd.addColorStop(0, '#ffb066'); grd.addColorStop(1, 'rgba(255,176,102,0)');
    c.fillStyle = grd;
    c.beginPath(); c.moveTo(cx, cy); c.arc(cx, cy, 120, -Math.PI / 2 - 0.5, -Math.PI / 2 + 0.5); c.closePath(); c.fill();
    c.restore();

    // compass tick
    c.save();
    c.translate(cx, cy);
    c.rotate(yaw);
    c.fillStyle = 'rgba(255,255,255,.6)';
    c.font = 'bold 15px system-ui';
    c.textAlign = 'center';
    c.fillText('N', 0, -R + 22);
    c.restore();

    this.el.waveLabel.textContent = `גל ${Math.max(1, g.bots.wave)}`;
    const alive = g.bots.alive + g.bots.spawnQueue;
    this.el.enemiesLabel.textContent = `${alive} אויבים`;
  }

  pauseSummary() {
    const g = this.game;
    this.el.pauseStats.innerHTML =
      `גל <b>${Math.max(1, g.bots.wave)}</b> · הריגות <b>${g.stats.kills}</b> · ניקוד <b>${g.stats.score}</b>` +
      (g.stats.best ? ` · שיא אישי <b>${g.stats.best}</b>` : '');
  }
}
