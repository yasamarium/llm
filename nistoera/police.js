// nistoera/police.js — 1-5 Star Wanted Level & Intelligent AI Police Pursuit System
import * as THREE from 'three';
import { KENNEY_CARS_CDN } from './data.js';

function makeFallbackCruiser() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(1.95, 0.72, 4.45),
    new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.28, metalness: 0.55 })
  );
  body.position.y = 0.62;
  g.add(body);
  const stripe = new THREE.Mesh(
    new THREE.BoxGeometry(1.98, 0.42, 2.0),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3 })
  );
  stripe.position.set(0, 0.65, 0);
  g.add(stripe);
  const cab = new THREE.Mesh(
    new THREE.BoxGeometry(1.68, 0.62, 2.15),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.08, metalness: 0.9 })
  );
  cab.position.set(0, 1.24, -0.1);
  g.add(cab);
  return g;
}

export class PoliceSystem {
  constructor(scene, gltfLoader, callbacks = {}) {
    this.scene = scene;
    this.gltfLoader = gltfLoader;
    this.onStarChange = callbacks.onStarChange;
    this.onBustOrEscape = callbacks.onBustOrEscape;
    this.onCollision = callbacks.onCollision;
    this.group = new THREE.Group();
    scene.add(this.group);

    this.policeTemplate = null;
    this.units = [];
    this.stars = 0;           // 0..5 Wanted Stars
    this.heat = 0;            // 0..100 heat towards next star
    this.escapeTimer = 0;     // counts up when out of visual range
    this.neverWanted = false;
    this.lastRamMs = 0;
    this.buildingRects = [];
    this._loadTemplate();
  }

  _loadTemplate() {
    this.gltfLoader.load(`${KENNEY_CARS_CDN}/police.glb`, (gltf) => {
      const root = gltf.scene;
      const box = new THREE.Box3().setFromObject(root);
      const sz = box.getSize(new THREE.Vector3());
      if (sz.x > sz.z * 1.15) { root.rotation.y = Math.PI / 2; box.setFromObject(root); box.getSize(sz); }
      root.scale.setScalar(4.45 / Math.max(sz.x, sz.z, 0.01));
      box.setFromObject(root);
      const ctr = box.getCenter(new THREE.Vector3());
      root.position.set(-ctr.x, -box.min.y, -ctr.z);
      root.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = true; } });
      const wrap = new THREE.Group();
      wrap.add(root);
      this.policeTemplate = wrap;
      // Upgrade any already-spawned placeholders
      this.units.forEach((u) => {
        if (u.fallback) {
          u.holder.remove(u.fallback);
          u.fallback = null;
          u.holder.add(this.policeTemplate.clone(true));
        }
      });
    }, undefined, () => {});
  }

  setBuildings(rects = []) {
    this.buildingRects = Array.isArray(rects) ? rects : [];
  }

  setStars(n, reason = '') {
    const clamped = this.neverWanted ? 0 : Math.max(0, Math.min(5, Math.round(n)));
    const changed = clamped !== this.stars;
    this.stars = clamped;
    this.heat = 0;
    this.escapeTimer = 0;
    if (changed) this.onStarChange?.(this.stars, reason);
    if (this.stars === 0) this.clearUnits();
  }

  addHeat(amount, reason = '') {
    if (this.neverWanted) return;
    if (this.stars >= 5) { this.escapeTimer = 0; return; }
    this.heat += amount;
    this.escapeTimer = 0;
    if (this.heat >= 100) {
      this.heat = 0;
      this.stars = Math.min(5, this.stars + 1);
      this.onStarChange?.(this.stars, reason);
    }
  }

  clearUnits() {
    while (this.group.children.length) this.group.remove(this.group.children[0]);
    this.units = [];
  }

  _spawnUnit(playerPos, idx) {
    const ang = (idx / 5) * Math.PI * 2 + Math.random() * 0.9;
    const dist = 56 + Math.random() * 34;
    let sx = Math.min(304, playerPos.x + Math.cos(ang) * dist);
    let sz = playerPos.z + Math.sin(ang) * dist;
    if (sx > 296) sx = 250 + Math.random() * 42;

    // Keep outside buildings
    for (const b of this.buildingRects) {
      if (Math.abs(sx - b.x) < b.w / 2 + 4 && Math.abs(sz - b.z) < b.d / 2 + 4) {
        sx += b.w + 8; sz += b.d + 8;
      }
    }

    const holder = new THREE.Group();
    let fallback = null;
    if (this.policeTemplate) holder.add(this.policeTemplate.clone(true));
    else { fallback = makeFallbackCruiser(); holder.add(fallback); }

    // Flashing Red & Blue Roof Lightbar!
    const barRed = new THREE.Mesh(
      new THREE.BoxGeometry(0.62, 0.16, 0.24),
      new THREE.MeshBasicMaterial({ color: 0xff2d20 })
    );
    barRed.position.set(-0.34, 1.85, -0.05);
    const barBlu = new THREE.Mesh(
      new THREE.BoxGeometry(0.62, 0.16, 0.24),
      new THREE.MeshBasicMaterial({ color: 0x0a84ff })
    );
    barBlu.position.set(0.34, 1.85, -0.05);
    holder.add(barRed, barBlu);

    // Lightbar halo ground beacon so pursuit reads unmistakably even at night/rain
    const halo = new THREE.Mesh(
      new THREE.SphereGeometry(0.45, 6, 6),
      new THREE.MeshBasicMaterial({ color: 0x3b82f6, transparent: true, opacity: 0.45 })
    );
    halo.position.set(0, 2.35, -0.05);
    holder.add(halo);

    holder.position.set(sx, 0.08, sz);
    this.group.add(holder);

    this.units.push({
      holder, fallback, barRed, barBlu, halo,
      yaw: Math.atan2(-(playerPos.x - sx), -(playerPos.z - sz)),
      speed: 22,
      flankOffset: (idx % 2 === 0 ? 1 : -1) * (2.5 + idx * 1.4),
      phase: idx * 1.1,
    });
  }

  update(dt, now, playerPos, playerSpeedKmh, isCity) {
    if (!isCity) {
      if (this.units.length) this.clearUnits();
      return { blips: [], nearestDist: Infinity, escaping: false, sirenIntensity: 0 };
    }

    // Scale active police units with Wanted Stars (1..5 cruisers)
    const desiredUnits = this.neverWanted ? 0 : this.stars;
    while (this.units.length < desiredUnits) this._spawnUnit(playerPos, this.units.length);
    while (this.units.length > desiredUnits) {
      const rem = this.units.pop();
      this.group.remove(rem.holder);
    }

    if (this.stars === 0) return { blips: [], nearestDist: Infinity, escaping: false, sirenIntensity: 0 };

    const sec = now * 0.001;
    let nearestDist = Infinity;
    const blips = [];

    for (let i = 0; i < this.units.length; i++) {
      const u = this.units[i];
      const dx = playerPos.x - u.holder.position.x;
      const dz = playerPos.z - u.holder.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist < nearestDist) nearestDist = dist;

      // Respawn far-behind cruisers ahead of player so chase stays intense!
      if (dist > 230) {
        const a = Math.random() * Math.PI * 2;
        u.holder.position.set(playerPos.x + Math.cos(a) * 95, 0.08, playerPos.z + Math.sin(a) * 95);
      }

      // Compute steering vector with flank offset + building avoidance
      const leadX = dx + Math.cos(sec + u.phase) * u.flankOffset;
      const leadZ = dz + Math.sin(sec + u.phase) * u.flankOffset;
      let tx = leadX, tz = leadZ;

      for (let b = 0; b < this.buildingRects.length; b++) {
        const rect = this.buildingRects[b];
        const bx = u.holder.position.x - rect.x;
        const bz = u.holder.position.z - rect.z;
        const hw = rect.w / 2 + 6.5, hd = rect.d / 2 + 6.5;
        if (Math.abs(bx) < hw && Math.abs(bz) < hd) {
          tx += bx * 4.5;
          tz += bz * 4.5;
        }
      }

      const targetYaw = Math.atan2(-tx, -tz);
      let dYaw = ((targetYaw - u.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      u.yaw += THREE.MathUtils.clamp(dYaw, -2.6 * dt, 2.6 * dt);

      const targetSpeed = Math.min(54, (24 + this.stars * 5.8) + (dist > 35 ? 10 : 0));
      u.speed += (targetSpeed - u.speed) * Math.min(1, dt * 2.2);

      u.holder.position.x -= Math.sin(u.yaw) * u.speed * dt;
      u.holder.position.z -= Math.cos(u.yaw) * u.speed * dt;
      // Keep police cruisers off open ocean water (allow bridges & pier only!)
      const pz = u.holder.position.z;
      const onDeck = Math.abs(pz) < 9.5 || Math.abs(pz + 232) < 8.5 || Math.abs(pz - 112) < 7.5;
      if (!onDeck && u.holder.position.x > 308) {
        u.holder.position.x = 308;
        u.yaw = Math.PI - u.yaw;
      } else if (u.holder.position.x > 392) {
        u.holder.position.x = 392;
      }
      u.holder.position.y = Math.max(0.06, Math.min(playerPos.y, 0.25));
      u.holder.rotation.y = u.yaw;

      // Alternate Red/Blue strobe lightbar!
      const redPhase = Math.floor(sec * 8.5 + u.phase) % 2 === 0;
      u.barRed.material.color.setHex(redPhase ? 0xff2d20 : 0x3a0909);
      u.barBlu.material.color.setHex(redPhase ? 0x09183a : 0x0a84ff);
      u.halo.material.color.setHex(redPhase ? 0xff2d20 : 0x0a84ff);

      // Ram collision check
      if (dist < 3.0 && Math.abs(playerPos.y - u.holder.position.y) < 2.5 && now - this.lastRamMs > 650) {
        this.lastRamMs = now;
        const nx = dx / Math.max(0.1, dist), nz = dz / Math.max(0.1, dist);
        this.onCollision?.(nx, nz, Math.min(1, 0.55 + this.stars * 0.1));
      }

      blips.push({ x: u.holder.position.x, z: u.holder.position.z, color: redPhase ? '#ff3b30' : '#0a84ff' });
    }

    // Escape cooldown when far from all cruisers (12s escape!)
    let escaping = false;
    if (nearestDist > 85) {
      escaping = true;
      this.escapeTimer += dt;
      if (this.escapeTimer >= 12.0) {
        this.setStars(0, 'ESCAPED POLICE!');
        this.onBustOrEscape?.('escaped');
      }
    } else {
      this.escapeTimer = Math.max(0, this.escapeTimer - dt * 2.5);
    }

    const sirenIntensity = this.stars > 0 ? Math.max(0, Math.min(1, 1 - nearestDist / 140)) : 0;
    return { blips, nearestDist, escaping, sirenIntensity };
  }
}
