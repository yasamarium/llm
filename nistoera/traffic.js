// nistoera/traffic.js — AI City Traffic (Obeys Red Lights + Near Misses) & 3 Competitive Race Rivals
import * as THREE from 'three';
import { KENNEY_CARS_CDN, TRAFFIC_MODELS } from './data.js';

const RIVAL_COLORS = [
  { hex: 0x0a84ff, name: 'APEX-01' },
  { hex: 0xff9f0a, name: 'NOVA-07' },
  { hex: 0x30d158, name: 'VIPER-9' },
];

const TRAFFIC_TINTS = [0xe5e7eb, 0x2563eb, 0xdc2626, 0x16a34a, 0xf59e0b, 0x334155, 0xf8fafc, 0x0ea5e9, 0x9333ea];

function makeFallbackCar(hexCol = 0x3b82f6) {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: hexCol, roughness: 0.3, metalness: 0.65 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.08, metalness: 0.9 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.72, 4.3), bodyMat);
  body.position.y = 0.62;
  g.add(body);
  const cab = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.62, 2.2), glassMat);
  cab.position.set(0, 1.22, -0.15);
  g.add(cab);
  const hl = new THREE.MeshBasicMaterial({ color: 0xfffbeb });
  const tl = new THREE.MeshBasicMaterial({ color: 0xff2d20 });
  for (const sx of [-0.66, 0.66]) {
    const f = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.08), hl);
    f.position.set(sx, 0.68, -2.17);
    g.add(f);
    const r = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.16, 0.08), tl);
    r.position.set(sx, 0.68, 2.17);
    g.add(r);
  }
  const wMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.9 });
  const wG = new THREE.CylinderGeometry(0.34, 0.34, 0.24, 10);
  wG.rotateZ(Math.PI / 2);
  [[-0.92, 0.34, -1.32], [0.92, 0.34, -1.32], [-0.92, 0.34, 1.32], [0.92, 0.34, 1.32]].forEach(([x, y, z]) => {
    const w = new THREE.Mesh(wG, wMat); w.position.set(x, y, z); g.add(w);
  });
  return g;
}

export class TrafficAndRivals {
  constructor(scene, gltfLoader) {
    this.scene = scene;
    this.gltfLoader = gltfLoader;
    this.group = new THREE.Group();
    scene.add(this.group);

    this.templates = {};
    this.trafficUnits = [];
    this.rivals = [];
    this.trafficLights = [];
    this.circuitMeta = null;
    this.activeMode = 'freeroam';
    this.lastHitTime = 0;
    this.spawnToken = 0;
  }

  _loadTemplate(name) {
    if (this.templates[name]) return this.templates[name];
    this.templates[name] = new Promise((resolve) => {
      this.gltfLoader.load(`${KENNEY_CARS_CDN}/${name}`, (gltf) => {
        const root = gltf.scene;
        const box = new THREE.Box3().setFromObject(root);
        const sz = box.getSize(new THREE.Vector3());
        if (sz.x > sz.z * 1.15) { root.rotation.y = Math.PI / 2; box.setFromObject(root); box.getSize(sz); }
        const sc = 4.35 / Math.max(sz.x, sz.z, 0.01);
        root.scale.setScalar(sc);
        box.setFromObject(root);
        const ctr = box.getCenter(new THREE.Vector3());
        root.position.set(-ctr.x, -box.min.y, -ctr.z);
        root.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = true; } });
        const wrap = new THREE.Group();
        wrap.add(root);
        resolve(wrap);
      }, undefined, () => resolve(null));
    });
    return this.templates[name];
  }

  clear() {
    this.spawnToken++;
    while (this.group.children.length) {
      const ch = this.group.children[0];
      this.group.remove(ch);
    }
    this.trafficUnits = [];
    this.rivals = [];
    this.trafficLights = [];
    this.circuitMeta = null;
  }

  setupForMap(mapInfo, mode = 'freeroam', isLowPower = false) {
    this.clear();
    this.activeMode = mode;
    this.trafficLights = mapInfo.trafficLights || [];
    this.circuitMeta = mapInfo.cityMeta || null;
    const tok = this.spawnToken;

    // 1. Spawn AI City Traffic (when map provides right-hand trafficPaths)
    if (Array.isArray(mapInfo.trafficPaths) && mapInfo.trafficPaths.length > 0 && mode !== 'race') {
      const desired = isLowPower ? 10 : 18;
      const curves = mapInfo.trafficPaths.map((pts) => {
        const v3s = pts.map(([x, z]) => new THREE.Vector3(x, 0.08, z));
        return new THREE.CatmullRomCurve3(v3s, true, 'catmullrom', 0.08);
      });

      for (let i = 0; i < desired; i++) {
        const cIdx = i % curves.length;
        const curve = curves[cIdx];
        const t = (i / desired + cIdx * 0.17) % 1;
        const modelName = TRAFFIC_MODELS[i % TRAFFIC_MODELS.length];
        const holder = new THREE.Group();
        const fallback = makeFallbackCar(TRAFFIC_TINTS[i % TRAFFIC_TINTS.length]);
        holder.add(fallback);
        this.group.add(holder);

        // Brake light glow indicators (visible when stopping at red lights or behind player)
        const brkMat = new THREE.MeshBasicMaterial({ color: 0x3a0b0b });
        for (const sx of [-0.66, 0.66]) {
          const br = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.08), brkMat);
          br.position.set(sx, 0.72, 2.22);
          holder.add(br);
        }

        const unit = {
          mesh: holder, curve, t,
          baseSpeed: (cIdx < 2 ? 15.5 : 10.5) + (i % 4) * 1.4,
          curSpeed: 10,
          brkMat,
          len: curve.getLength(),
          nearMissCooldown: 0,
        };
        const p = curve.getPointAt(t);
        const tan = curve.getTangentAt(t);
        holder.position.copy(p);
        holder.rotation.y = Math.atan2(-tan.x, -tan.z);
        this.trafficUnits.push(unit);

        // Upgrade placeholder mesh asynchronously to real CC0 Kenney .glb vehicle!
        this._loadTemplate(modelName).then((tpl) => {
          if (!tpl || tok !== this.spawnToken) return;
          holder.remove(fallback);
          holder.add(tpl.clone(true));
        });
      }
    }

    // 2. Spawn 3 Competitive AI Race Rivals (when in 'race' mode on ANY circuit or city GP!)
    if (mode === 'race' && this.circuitMeta?.pts?.length > 10) {
      this._spawnRivals(tok);
    }
  }

  _spawnRivals(tok) {
    const pts = this.circuitMeta.pts;
    const N = pts.length;
    const curve = new THREE.CatmullRomCurve3(pts, true, 'catmullrom', 0.2);
    const totalLen = curve.getLength();
    const laneOffsets = [-3.2, 3.2, 0.0];
    const modelFiles = ['race.glb', 'race-future.glb', 'sedan-sports.glb'];

    RIVAL_COLORS.forEach((cfg, idx) => {
      const holder = new THREE.Group();
      const fb = makeFallbackCar(cfg.hex);
      holder.add(fb);
      // Floating minimal chevron marker above rival car
      const marker = new THREE.Mesh(
        new THREE.ConeGeometry(0.45, 0.9, 4),
        new THREE.MeshBasicMaterial({ color: cfg.hex })
      );
      marker.rotation.x = Math.PI;
      marker.position.y = 2.65;
      holder.add(marker);
      this.group.add(holder);

      const startT = ((idx + 1) * 0.008) % 1;
      const rival = {
        name: cfg.name,
        color: `#${cfg.hex.toString(16).padStart(6, '0')}`,
        mesh: holder,
        marker,
        curve,
        totalLen,
        t: startT,
        lap: 1,
        baseSpeed: 38 + (idx === 0 ? 4.5 : idx === 1 ? 2.2 : 0),
        curSpeed: 10,
        lane: laneOffsets[idx],
        progress: startT,
        totalPts: N,
      };
      this._placeAlongCurve(rival);
      this.rivals.push(rival);

      this._loadTemplate(modelFiles[idx]).then((tpl) => {
        if (!tpl || tok !== this.spawnToken) return;
        holder.remove(fb);
        holder.add(tpl.clone(true));
      });
    });
  }

  _placeAlongCurve(r) {
    const p = r.curve.getPointAt(r.t % 1);
    const tan = r.curve.getTangentAt(r.t % 1);
    const rightX = -tan.z, rightZ = tan.x;
    r.mesh.position.set(p.x + rightX * r.lane, p.y + 0.06, p.z + rightZ * r.lane);
    r.mesh.rotation.y = Math.atan2(-tan.x, -tan.z);
  }

  setMode(mode, mapInfo, isLowPower = false) {
    this.setupForMap(mapInfo, mode, isLowPower);
  }

  _findPlayerTrackProgress(px, pz) {
    if (!this.circuitMeta?.pts?.length) return 0;
    const pts = this.circuitMeta.pts, N = pts.length;
    let bestI = 0, bestD2 = Infinity;
    for (let i = 0; i < N; i += 2) {
      const p = pts[i], d2 = (px - p.x) ** 2 + (pz - p.z) ** 2;
      if (d2 < bestD2) { bestD2 = d2; bestI = i; }
    }
    return bestI / N;
  }

  update(dt, now, playerPos, playerSpeedKmh, playerLap, callbacks) {
    const { onNearMiss, onCollision } = callbacks || {};

    // Update AI City Traffic
    for (let i = 0; i < this.trafficUnits.length; i++) {
      const u = this.trafficUnits[i];
      if (u.nearMissCooldown > 0) u.nearMissCooldown -= dt;

      const curPos = u.mesh.position;
      const tan = u.curve.getTangentAt(u.t);
      let targetSpeed = u.baseSpeed;
      let braking = false;

      // Obey cycling red traffic lights ahead!
      for (let li = 0; li < this.trafficLights.length; li++) {
        const tl = this.trafficLights[li];
        if (tl.state !== 'red') continue;
        const dx = tl.x - curPos.x, dz = tl.z - curPos.z;
        const d = Math.hypot(dx, dz);
        if (d > 5 && d < 22) {
          const dot = (dx * tan.x + dz * tan.z) / d;
          if (dot > 0.72) { targetSpeed = 0; braking = true; break; }
        }
      }

      // Yield behind player car if player stops in front
      const pdx = playerPos.x - curPos.x, pdz = playerPos.z - curPos.z;
      const pDist = Math.hypot(pdx, pdz);
      if (pDist < 12 && pDist > 0.5) {
        const dot = (pdx * tan.x + pdz * tan.z) / pDist;
        if (dot > 0.65) { targetSpeed = 0; braking = true; }
      }

      // Yield behind other traffic vehicles
      if (targetSpeed > 0) {
        for (let j = 0; j < this.trafficUnits.length; j++) {
          if (i === j) continue;
          const o = this.trafficUnits[j].mesh.position;
          const ox = o.x - curPos.x, oz = o.z - curPos.z, od = Math.hypot(ox, oz);
          if (od < 10.5 && od > 0.1) {
            const dot = (ox * tan.x + oz * tan.z) / od;
            if (dot > 0.78) { targetSpeed = Math.min(targetSpeed, this.trafficUnits[j].curSpeed * 0.6); braking = true; break; }
          }
        }
      }

      u.curSpeed += (targetSpeed - u.curSpeed) * Math.min(1, dt * (braking ? 6 : 2.5));
      u.t = (u.t + (u.curSpeed * dt) / u.len) % 1;
      const np = u.curve.getPointAt(u.t);
      const nTan = u.curve.getTangentAt(u.t);
      u.mesh.position.copy(np);
      u.mesh.rotation.y = Math.atan2(-nTan.x, -nTan.z);
      u.brkMat.color.setHex(braking ? 0xff2d20 : 0x3a0b0b);

      // Collision bounce vs player
      if (pDist < 2.85 && Math.abs(playerPos.y - curPos.y) < 2.2) {
        if (now - this.lastHitTime > 380) {
          this.lastHitTime = now;
          const nx = (playerPos.x - curPos.x) / Math.max(0.1, pDist);
          const nz = (playerPos.z - curPos.z) / Math.max(0.1, pDist);
          onCollision?.(nx, nz, Math.min(1, playerSpeedKmh / 140));
        }
      } else if (pDist < 4.6 && playerSpeedKmh > 88 && u.nearMissCooldown <= 0 && Math.abs(playerPos.y - curPos.y) < 2.5) {
        u.nearMissCooldown = 3.5;
        onNearMiss?.(playerSpeedKmh);
      }
    }

    // Update AI Race Rivals & Live Race Standing
    let playerRank = 1;
    if (this.rivals.length > 0 && this.activeMode === 'race') {
      const pFrac = this._findPlayerTrackProgress(playerPos.x, playerPos.z);
      const playerProg = (playerLap - 1) + pFrac;

      for (let i = 0; i < this.rivals.length; i++) {
        const r = this.rivals[i];
        const gap = playerProg - r.progress;
        // Fair rubberband pacing so races stay exciting!
        const rubber = THREE.MathUtils.clamp(gap * 24, -10, 14);
        const target = Math.max(22, r.baseSpeed + rubber);
        r.curSpeed += (target - r.curSpeed) * Math.min(1, dt * 1.8);
        const prevT = r.t;
        r.t = (r.t + (r.curSpeed * dt) / r.totalLen) % 1;
        if (r.t < prevT) r.lap++;
        r.progress = (r.lap - 1) + r.t;
        this._placeAlongCurve(r);
        r.marker.position.y = 2.65 + Math.sin(now * 0.005 + i) * 0.22;

        if (r.progress > playerProg) playerRank++;

        // Rival bump check
        const dx = playerPos.x - r.mesh.position.x, dz = playerPos.z - r.mesh.position.z;
        const d = Math.hypot(dx, dz);
        if (d < 2.8 && Math.abs(playerPos.y - r.mesh.position.y) < 2.2 && now - this.lastHitTime > 380) {
          this.lastHitTime = now;
          onCollision?.(dx / Math.max(0.1, d), dz / Math.max(0.1, d), 0.65);
        }
      }
    }

    return {
      rank: playerRank,
      totalRacers: this.rivals.length + 1,
      trafficBlips: this.trafficUnits.map((u) => ({ x: u.mesh.position.x, z: u.mesh.position.z })),
      rivalBlips: this.rivals.map((r) => ({ x: r.mesh.position.x, z: r.mesh.position.z, color: r.color })),
    };
  }
}
