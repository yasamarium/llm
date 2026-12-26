// nistoera/handling.js — Original Per-Car Handling Profiles, Anti-Roll, Weight Transfer & Fly Physics
import * as THREE from 'three';

// Per-car arcade-sim handling profiles (100% original tuning math)
export const HANDLING_PROFILES = {
  'apex-gt53': {
    mass: 1360, frontBias: 0.34, rearBias: 0.66,
    suspStiff: 64, suspComp: 7.8, suspRelax: 8.6, suspTravel: 0.24,
    frontGrip: 3.65, rearGrip: 3.18, driftSlip: 1.18, sideStiffF: 2.22, sideStiffR: 1.84,
    brakeBiasF: 0.66, downforceBase: 3400, downforceQuad: 7.8, antiRoll: 0.90,
    steerLow: 0.60, steerHigh: 0.23, yawTorque: 56,
    gears: [0, 62, 118, 178, 238, 298, 366],
    driftRating: 86, accelRating: 96, gripRating: 95,
  },
  'ferrari-458': {
    mass: 1420, frontBias: 0.36, rearBias: 0.64,
    suspStiff: 56, suspComp: 6.8, suspRelax: 7.8, suspTravel: 0.28,
    frontGrip: 3.35, rearGrip: 2.85, driftSlip: 1.12, sideStiffF: 1.95, sideStiffR: 1.62,
    brakeBiasF: 0.64, downforceBase: 2900, downforceQuad: 6.4, antiRoll: 0.86,
    steerLow: 0.60, steerHigh: 0.24, yawTorque: 50,
    gears: [0, 56, 108, 162, 214, 266, 330],
    driftRating: 78, accelRating: 86, gripRating: 88,
  },
  'concept-gt': {
    mass: 1480, frontBias: 0.48, rearBias: 0.52,
    suspStiff: 62, suspComp: 7.4, suspRelax: 8.2, suspTravel: 0.26,
    frontGrip: 3.55, rearGrip: 3.25, driftSlip: 1.35, sideStiffF: 2.15, sideStiffR: 1.88,
    brakeBiasF: 0.62, downforceBase: 3200, downforceQuad: 7.2, antiRoll: 0.88,
    steerLow: 0.56, steerHigh: 0.23, yawTorque: 54,
    gears: [0, 62, 118, 178, 236, 294, 360],
    driftRating: 72, accelRating: 95, gripRating: 94,
  },
  'gt-coupe': {
    mass: 1380, frontBias: 0.28, rearBias: 0.72,
    suspStiff: 50, suspComp: 6.2, suspRelax: 7.2, suspTravel: 0.30,
    frontGrip: 3.20, rearGrip: 2.65, driftSlip: 1.02, sideStiffF: 1.85, sideStiffR: 1.48,
    brakeBiasF: 0.66, downforceBase: 2600, downforceQuad: 5.8, antiRoll: 0.84,
    steerLow: 0.62, steerHigh: 0.25, yawTorque: 52,
    gears: [0, 50, 96, 148, 198, 248, 305],
    driftRating: 88, accelRating: 80, gripRating: 82,
  },
  'coupe-classic': {
    mass: 1340, frontBias: 0.25, rearBias: 0.75,
    suspStiff: 42, suspComp: 5.2, suspRelax: 6.2, suspTravel: 0.34,
    frontGrip: 2.95, rearGrip: 2.40, driftSlip: 0.92, sideStiffF: 1.65, sideStiffR: 1.35,
    brakeBiasF: 0.60, downforceBase: 2200, downforceQuad: 4.5, antiRoll: 0.80,
    steerLow: 0.64, steerHigh: 0.27, yawTorque: 48,
    gears: [0, 46, 88, 134, 180, 224, 275],
    driftRating: 92, accelRating: 70, gripRating: 72,
  },
  'formula-pro': {
    mass: 1120, frontBias: 0.32, rearBias: 0.68,
    suspStiff: 74, suspComp: 8.8, suspRelax: 9.6, suspTravel: 0.22,
    frontGrip: 4.10, rearGrip: 3.75, driftSlip: 1.50, sideStiffF: 2.45, sideStiffR: 2.18,
    brakeBiasF: 0.68, downforceBase: 4100, downforceQuad: 9.5, antiRoll: 0.92,
    steerLow: 0.58, steerHigh: 0.22, yawTorque: 62,
    gears: [0, 68, 130, 192, 250, 308, 372],
    driftRating: 66, accelRating: 100, gripRating: 100,
  },
  'cyber-racer': {
    mass: 1180, frontBias: 0.45, rearBias: 0.55,
    suspStiff: 70, suspComp: 8.4, suspRelax: 9.2, suspTravel: 0.23,
    frontGrip: 3.95, rearGrip: 3.60, driftSlip: 1.40, sideStiffF: 2.38, sideStiffR: 2.12,
    brakeBiasF: 0.66, downforceBase: 3900, downforceQuad: 8.8, antiRoll: 0.91,
    steerLow: 0.57, steerHigh: 0.22, yawTorque: 58,
    gears: [0, 65, 124, 184, 244, 302, 365],
    driftRating: 70, accelRating: 97, gripRating: 98,
  },
  'police-interceptor': {
    mass: 1580, frontBias: 0.46, rearBias: 0.54,
    suspStiff: 50, suspComp: 6.4, suspRelax: 7.4, suspTravel: 0.30,
    frontGrip: 3.25, rearGrip: 2.90, driftSlip: 1.15, sideStiffF: 1.92, sideStiffR: 1.65,
    brakeBiasF: 0.62, downforceBase: 2800, downforceQuad: 5.5, antiRoll: 0.85,
    steerLow: 0.60, steerHigh: 0.25, yawTorque: 48,
    gears: [0, 50, 96, 144, 194, 242, 298],
    driftRating: 76, accelRating: 82, gripRating: 84,
  },
  'sedan-sports': {
    mass: 1450, frontBias: 0.22, rearBias: 0.78,
    suspStiff: 48, suspComp: 6.0, suspRelax: 7.0, suspTravel: 0.30,
    frontGrip: 3.28, rearGrip: 2.38, driftSlip: 0.84, sideStiffF: 1.88, sideStiffR: 1.32,
    brakeBiasF: 0.64, downforceBase: 2500, downforceQuad: 5.0, antiRoll: 0.83,
    steerLow: 0.66, steerHigh: 0.27, yawTorque: 56,
    gears: [0, 48, 92, 140, 188, 236, 292],
    driftRating: 98, accelRating: 78, gripRating: 74,
  },
  'suv-luxury': {
    mass: 1920, frontBias: 0.50, rearBias: 0.50,
    suspStiff: 44, suspComp: 5.6, suspRelax: 6.6, suspTravel: 0.38,
    frontGrip: 3.45, rearGrip: 3.25, driftSlip: 1.42, sideStiffF: 1.95, sideStiffR: 1.78,
    brakeBiasF: 0.58, downforceBase: 3100, downforceQuad: 4.4, antiRoll: 0.82,
    steerLow: 0.58, steerHigh: 0.26, yawTorque: 42,
    gears: [0, 42, 82, 124, 168, 212, 258],
    driftRating: 58, accelRating: 72, gripRating: 88,
  },
  'taxi-drift': {
    mass: 1520, frontBias: 0.24, rearBias: 0.76,
    suspStiff: 46, suspComp: 5.8, suspRelax: 6.8, suspTravel: 0.32,
    frontGrip: 3.20, rearGrip: 2.40, driftSlip: 0.82, sideStiffF: 1.82, sideStiffR: 1.30,
    brakeBiasF: 0.62, downforceBase: 2450, downforceQuad: 4.8, antiRoll: 0.82,
    steerLow: 0.66, steerHigh: 0.28, yawTorque: 54,
    gears: [0, 46, 90, 136, 182, 228, 282],
    driftRating: 96, accelRating: 75, gripRating: 72,
  },
  'ambulance-gt': {
    mass: 2250, frontBias: 0.48, rearBias: 0.52,
    suspStiff: 42, suspComp: 5.4, suspRelax: 6.4, suspTravel: 0.36,
    frontGrip: 3.15, rearGrip: 3.00, driftSlip: 1.30, sideStiffF: 1.80, sideStiffR: 1.65,
    brakeBiasF: 0.58, downforceBase: 3200, downforceQuad: 3.8, antiRoll: 0.80,
    steerLow: 0.54, steerHigh: 0.24, yawTorque: 38,
    gears: [0, 38, 74, 114, 154, 194, 240],
    driftRating: 52, accelRating: 66, gripRating: 78,
  },
  'firetruck-heavy': {
    mass: 2800, frontBias: 0.50, rearBias: 0.50,
    suspStiff: 40, suspComp: 5.2, suspRelax: 6.2, suspTravel: 0.38,
    frontGrip: 3.25, rearGrip: 3.15, driftSlip: 1.40, sideStiffF: 1.82, sideStiffR: 1.70,
    brakeBiasF: 0.56, downforceBase: 3600, downforceQuad: 3.6, antiRoll: 0.82,
    steerLow: 0.50, steerHigh: 0.22, yawTorque: 34,
    gears: [0, 34, 68, 102, 136, 172, 215],
    driftRating: 44, accelRating: 60, gripRating: 80,
  },
  'heavy-hauler': {
    mass: 2550, frontBias: 0.45, rearBias: 0.55,
    suspStiff: 42, suspComp: 5.4, suspRelax: 6.4, suspTravel: 0.36,
    frontGrip: 3.20, rearGrip: 3.05, driftSlip: 1.30, sideStiffF: 1.80, sideStiffR: 1.65,
    brakeBiasF: 0.56, downforceBase: 3300, downforceQuad: 3.8, antiRoll: 0.80,
    steerLow: 0.52, steerHigh: 0.23, yawTorque: 36,
    gears: [0, 36, 72, 110, 148, 186, 228],
    driftRating: 48, accelRating: 62, gripRating: 76,
  },
  'hatch-turbo': {
    mass: 1260, frontBias: 0.42, rearBias: 0.58,
    suspStiff: 54, suspComp: 6.6, suspRelax: 7.5, suspTravel: 0.29,
    frontGrip: 3.40, rearGrip: 2.75, driftSlip: 0.96, sideStiffF: 1.98, sideStiffR: 1.54,
    brakeBiasF: 0.65, downforceBase: 2650, downforceQuad: 5.4, antiRoll: 0.85,
    steerLow: 0.65, steerHigh: 0.27, yawTorque: 55,
    gears: [0, 48, 94, 144, 194, 244, 298],
    driftRating: 90, accelRating: 84, gripRating: 86,
  },
  'brawler-suv': {
    mass: 2050, frontBias: 0.50, rearBias: 0.50,
    suspStiff: 45, suspComp: 5.6, suspRelax: 6.6, suspTravel: 0.42,
    frontGrip: 3.55, rearGrip: 3.40, driftSlip: 1.48, sideStiffF: 2.02, sideStiffR: 1.88,
    brakeBiasF: 0.58, downforceBase: 3150, downforceQuad: 4.5, antiRoll: 0.82,
    steerLow: 0.58, steerHigh: 0.25, yawTorque: 44,
    gears: [0, 40, 78, 118, 158, 198, 246],
    driftRating: 56, accelRating: 70, gripRating: 92,
  },
};

export function getHandlingProfile(carId) {
  return HANDLING_PROFILES[carId] || HANDLING_PROFILES['ferrari-458'];
}

export function applyHandlingToController(vc, carId) {
  if (!vc) return;
  const h = getHandlingProfile(carId);
  for (let i = 0; i < 4; i++) {
    const front = i < 2;
    // Stronger damping + higher max force prevents high-speed pogo oscillation!
    vc.setWheelSuspensionStiffness(i, h.suspStiff * 1.12);
    vc.setWheelSuspensionCompression(i, Math.max(9.5, h.suspComp * 1.48));
    vc.setWheelSuspensionRelaxation(i, Math.max(10.5, h.suspRelax * 1.42));
    vc.setWheelMaxSuspensionTravel(i, Math.min(0.26, h.suspTravel));
    vc.setWheelMaxSuspensionForce(i, 56000);
    vc.setWheelFrictionSlip(i, front ? h.frontGrip : h.rearGrip);
    vc.setWheelSideFrictionStiffness(i, front ? h.sideStiffF : h.sideStiffR);
  }
}

export function computeGearAndRpm(speedKmh, gears, gas, brake) {
  if (speedKmh < 2) return { gear: 'N', rpm: gas ? 0.35 : 0.08 };
  if (brake && !gas && speedKmh < 48) return { gear: 'R', rpm: Math.min(1, speedKmh / 48) };
  for (let g = 1; g < gears.length; g++) {
    if (speedKmh <= gears[g] || g === gears.length - 1) {
      const lo = gears[g - 1], hi = Math.max(lo + 10, gears[g]);
      const frac = Math.min(1, Math.max(0, (speedKmh - lo) / (hi - lo)));
      return { gear: String(g), rpm: Math.min(1, frac * 0.85 + (gas ? 0.16 : 0.05)) };
    }
  }
  return { gear: '6', rpm: 0.92 };
}

// Smooth 3D Car Fly Mode Controller ([F9] / Trainer Toggle)
const _flyFwd = new THREE.Vector3();
const _flyRight = new THREE.Vector3();
const _flyQuat = new THREE.Quaternion();
const _flyEuler = new THREE.Euler(0, 0, 0, 'YXZ');

export function stepFlyMode(chassisBody, dt, input, boostMult = 1.0) {
  if (!chassisBody) return 0;
  const r = chassisBody.rotation();
  _flyQuat.set(r.x, r.y, r.z, r.w);
  _flyEuler.setFromQuaternion(_flyQuat, 'YXZ');

  // Turn smoothly with A/D (Left/Right) while flying
  const yawDelta = input.steer * 1.9 * dt;
  _flyEuler.y += yawDelta;
  // Subtle banking pitch & roll visual feel during flight
  const targetPitch = input.gas ? -0.14 : (input.brake ? 0.10 : 0);
  const targetRoll = input.steer * 0.28;
  _flyEuler.x += (targetPitch - _flyEuler.x) * Math.min(1, dt * 6);
  _flyEuler.z += (targetRoll - _flyEuler.z) * Math.min(1, dt * 6);
  _flyQuat.setFromEuler(_flyEuler);

  const speed = (input.nitro ? 86 : 44) * Math.min(2.5, Math.max(0.8, boostMult * 0.65));
  _flyFwd.set(0, 0, -1).applyQuaternion(_flyQuat);
  _flyRight.set(1, 0, 0).applyQuaternion(_flyQuat);

  const move = (input.gas ? 1 : 0) - (input.brake ? 0.65 : 0);
  const lift = (input.up ? 1 : 0) - (input.down ? 1 : 0);

  const vx = _flyFwd.x * move * speed;
  const vy = lift * (input.nitro ? 38 : 22) + _flyFwd.y * move * speed * 0.25;
  const vz = _flyFwd.z * move * speed;

  const t = chassisBody.translation();
  chassisBody.setTranslation({ x: t.x + vx * dt, y: Math.max(0.65, Math.min(260, t.y + vy * dt)), z: t.z + vz * dt }, true);
  chassisBody.setRotation({ x: _flyQuat.x, y: _flyQuat.y, z: _flyQuat.z, w: _flyQuat.w }, true);
  chassisBody.setLinvel({ x: 0, y: 0, z: 0 }, true);
  chassisBody.setAngvel({ x: 0, y: 0, z: 0 }, true);

  return Math.hypot(vx, vy, vz) * 3.6;
}
