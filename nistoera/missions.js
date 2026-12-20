// nistoera/missions.js — Drift Combos, Big Air, Near Miss, Speed Traps, Checkpoint Run & Economy
import * as THREE from 'three';
import {
  SPEED_TRAPS, CITY_CHECKPOINTS, CAR_CATALOG, TUNING_ITEMS, loadProgress, saveProgress,
} from './data.js';

export class MissionSystem {
  constructor(scene, onBanner, onCashChange, audioEngine) {
    this.scene = scene;
    this.onBanner = onBanner;
    this.onCashChange = onCashChange;
    this.audio = audioEngine;
    this.save = loadProgress();

    // Live drift combo state
    this.driftScore = 0;
    this.driftMult = 1;
    this.driftGrace = 0;
    this.driftTime = 0;

    // Air jump state
    this.airTime = 0;
    this.wasGrounded = true;

    // Speed trap cooldowns
    this.trapCooldown = new Map();

    // Checkpoint time trial state
    this.mode = 'freeroam';
    this.cpIndex = 0;
    this.cpStartMs = 0;
    this.cpGroup = new THREE.Group();
    this.cpMesh = null;
    this.cpPillar = null;
    this._buildCheckpointMesh();
    scene.add(this.cpGroup);
    this.cpGroup.visible = false;
  }

  _buildCheckpointMesh() {
    this.cpMesh = new THREE.Mesh(
      new THREE.TorusGeometry(6.2, 0.35, 10, 32),
      new THREE.MeshBasicMaterial({ color: 0x32ade6 })
    );
    this.cpMesh.rotation.x = Math.PI / 2;
    this.cpMesh.position.y = 1.6;
    this.cpGroup.add(this.cpMesh);

    this.cpPillar = new THREE.Mesh(
      new THREE.CylinderGeometry(3.8, 5.2, 42, 16, 1, true),
      new THREE.MeshBasicMaterial({ color: 0x32ade6, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false })
    );
    this.cpPillar.position.y = 21;
    this.cpGroup.add(this.cpPillar);
  }

  setMode(mode, isCity = true) {
    this.mode = mode;
    if (mode === 'timetrial' && isCity) {
      this.cpIndex = 0;
      this.cpStartMs = performance.now();
      this.cpGroup.visible = true;
      this._placeActiveCheckpoint();
      this.onBanner?.('CHECKPOINT RUN', 'Hit all 8 cyan gates!');
    } else {
      this.cpGroup.visible = false;
    }
  }

  _placeActiveCheckpoint() {
    const cp = CITY_CHECKPOINTS[this.cpIndex % CITY_CHECKPOINTS.length];
    this.cpGroup.position.set(cp.x, 0, cp.z);
  }

  getActiveCheckpoint() {
    if (!this.cpGroup.visible) return null;
    return CITY_CHECKPOINTS[this.cpIndex % CITY_CHECKPOINTS.length];
  }

  addCash(amount, reason = null) {
    if (amount <= 0) return;
    this.save.cash += Math.round(amount);
    saveProgress(this.save);
    this.onCashChange?.(this.save.cash);
    if (reason) this.onBanner?.(`+$${Math.round(amount)}`, reason);
  }

  buyCar(carId) {
    const def = CAR_CATALOG.find((c) => c.id === carId);
    if (!def) return false;
    if (this.save.unlockedCars.includes(carId)) return true;
    if (this.save.cash < def.cost) return false;
    this.save.cash -= def.cost;
    this.save.unlockedCars.push(carId);
    saveProgress(this.save);
    this.onCashChange?.(this.save.cash);
    this.audio?.playChime(587, 880);
    return true;
  }

  upgradeTuning(id) {
    const spec = TUNING_ITEMS.find((t) => t.id === id);
    if (!spec) return false;
    const lv = this.save.tuning[id] || 0;
    if (lv >= spec.max) return false;
    const cost = spec.costPerLv * (lv + 1);
    if (this.save.cash < cost) return false;
    this.save.cash -= cost;
    this.save.tuning[id] = lv + 1;
    saveProgress(this.save);
    this.onCashChange?.(this.save.cash);
    this.audio?.playChime(659, 987);
    return true;
  }

  getTuningMultipliers() {
    const t = this.save.tuning || {};
    return {
      engine: 1 + (t.engine || 0) * 0.14,
      turbo: 1 + (t.turbo || 0) * 0.20,
      tires: 1 + (t.tires || 0) * 0.12,
      brakes: 1 + (t.brakes || 0) * 0.18,
    };
  }

  onNearMiss(speedKmh) {
    const bonus = 75 + (speedKmh > 170 ? 50 : 0);
    this.audio?.playNearMiss();
    this.addCash(bonus, `NEAR MISS • ${Math.round(speedKmh)} KM/H`);
  }

  update(dt, now, carPos, speedKmh, drifting, grounded, isCity) {
    // Track top speed record
    if (speedKmh > (this.save.topSpeedKmh || 0) + 1) {
      this.save.topSpeedKmh = Math.round(speedKmh);
    }

    // 1. Live Drift Combo Multiplier
    if (drifting && grounded && speedKmh > 36) {
      this.driftTime += dt;
      this.driftGrace = 1.6;
      this.driftMult = Math.min(5, 1 + Math.floor(this.driftTime / 1.4));
      this.driftScore += speedKmh * dt * 1.35 * this.driftMult;
      this.onBanner?.(`DRIFT ${Math.round(this.driftScore)}`, `×${this.driftMult} COMBO`);
    } else if (this.driftGrace > 0) {
      this.driftGrace -= dt;
      if (this.driftGrace <= 0 && this.driftScore > 0) {
        if (this.driftScore >= 120) {
          const payout = Math.min(1200, Math.round(this.driftScore * 0.35));
          if (this.driftScore > this.save.bestDrift) this.save.bestDrift = Math.round(this.driftScore);
          this.audio?.playChime(523, 784);
          this.addCash(payout, `DRIFT BANKED • ${Math.round(this.driftScore)} PTS`);
        }
        this.driftScore = 0;
        this.driftMult = 1;
        this.driftTime = 0;
      }
    }

    // 2. Big Air Jump Detection
    if (!grounded && speedKmh > 30) {
      this.airTime += dt;
    } else if (grounded && !this.wasGrounded) {
      if (this.airTime >= 0.72) {
        const bonus = Math.round(this.airTime * 160);
        this.audio?.playChime(660, 880);
        this.addCash(bonus, `BIG AIR • ${this.airTime.toFixed(1)}s`);
      }
      this.airTime = 0;
    }
    this.wasGrounded = grounded;

    // 3. Los Bay City Speed Traps
    if (isCity) {
      for (let i = 0; i < SPEED_TRAPS.length; i++) {
        const tr = SPEED_TRAPS[i];
        const cd = this.trapCooldown.get(i) || 0;
        if (cd > 0) { this.trapCooldown.set(i, cd - dt); continue; }
        if (Math.hypot(carPos.x - tr.x, carPos.z - tr.z) < 12) {
          this.trapCooldown.set(i, 6.0);
          if (speedKmh >= tr.targetKmh) {
            this.audio?.playChime(784, 1046);
            this.addCash(220, `${tr.label} • ${Math.round(speedKmh)} KM/H!`);
          } else {
            this.onBanner?.(`${Math.round(speedKmh)} KM/H`, `TARGET ${tr.targetKmh} KM/H`);
          }
        }
      }
    }

    // 4. Checkpoint Time Trial Loop
    if (this.cpGroup.visible) {
      this.cpMesh.rotation.z += dt * 1.4;
      this.cpPillar.rotation.y += dt * 0.6;
      const cp = CITY_CHECKPOINTS[this.cpIndex % CITY_CHECKPOINTS.length];
      if (Math.hypot(carPos.x - cp.x, carPos.z - cp.z) < 12.5) {
        this.cpIndex++;
        this.audio?.playChime(660, 990);
        if (this.cpIndex >= CITY_CHECKPOINTS.length) {
          const secs = ((now - this.cpStartMs) / 1000).toFixed(1);
          this.addCash(1000, `RUN COMPLETE • ${secs}s!`);
          this.cpIndex = 0;
          this.cpStartMs = now;
        } else {
          this.addCash(100, `CHECKPOINT ${this.cpIndex}/8 • ${cp.label}`);
        }
        this._placeActiveCheckpoint();
      }
    }
  }
}
