// nistoera/main.js — NistoEra 2.0 Core Engine (Three.js r160 + Rapier3D WASM + Bloom + Open World + AI Traffic/Race)
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import RAPIER from '@dimforge/rapier3d-compat';

import {
  CITY_HALF, HIGHWAY_RING, AVE_POS, ROAD_W, HWY_W,
  HDR_URLS, MAP_CATALOG, CAR_CATALOG, PAINT_SWATCHES, PAINT_FINISHES,
  WEATHER_MODES, RADIO_STATIONS, GAME_MODES, TUNING_ITEMS, CAM_MODES, SPEED_TRAPS,
} from './data.js';
import { TextureBank } from './textures.js';
import { AudioEngine } from './audio.js';
import { WorldFX } from './fx.js';
import { buildLosBayCity } from './city.js';
import { buildRealF1Circuit, loadCustomMapGlb } from './circuits.js';
import { TrafficAndRivals } from './traffic.js';
import { MissionSystem } from './missions.js';
import { getHandlingProfile, applyHandlingToController, computeGearAndRpm, stepFlyMode } from './handling.js';
import { TELEPORT_SPOTS, createTrainerController, formatClockHour } from './trainer.js';

const $ = (id) => document.getElementById(id);
const isTouchDevice = window.matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;

// Three.js / PostFX / Loaders
let scene, camera, renderer, composer = null, bloomPass = null, usePostFX = false;
let sunLight, rimLight, hemiLight, pmremGen, texLoader, gltfLoader, rgbeLoader;
let autoDpr = 1.5;
let texBank, audioEngine, worldFX, trafficSys, missionSys, trainerApi;
const hdrCache = {};
const trainerState = {
  flyMode: false,
  boostMult: 1.0,
  gravityScale: 1.0,
  timeScale: 1.0,
  clockHour: 12.5,
  autoClock: false,
  clockActive: false,
};

// Rapier3D WASM
let world = null, rapierReady = false, chassisBody = null, vehicleController = null;
const FIXED_DT = 1 / 60;
let physicsAccum = 0;
let activeMapBodies = [];
const dynamicProps = [];

// World & Map State
let activeMapGroup = null;
let activeMapInfo = null;
let currentMapId = MAP_CATALOG[0].id; // Default: Los Bay City Open World!
let currentMode = 'freeroam';
let currentWeather = 'day';
let currentQuality = isTouchDevice ? 'balanced' : 'high';
let mapLoadToken = 0;
let lastSpawnPos = new THREE.Vector3(0, 0.25, 16);
let lastSpawnYaw = 0;
let minSafeWorldY = -14;

// Player Car State
const carRoot = new THREE.Group();
let currentCarDef = CAR_CATALOG[0];
let currentCarModel = null;
let carPaintMaterials = [], carWheelNodes = [], brakeLightMats = [];
let currentPaintHex = CAR_CATALOG[0].defaultPaint;
let currentFinishId = 'gloss';
let headlightsOn = false, headlightSpotL = null, headlightSpotR = null;
let nitroFlameL = null, nitroFlameR = null;
let nitroAmount = 1.0, currentSpeedKmh = 0, wheelSpinAngle = 0, currentSteerVis = 0, steerSmooth = 0;
let fbState = { x: 0, y: 0.45, z: 16, yaw: 0, speed: 0 };

// Smooth Physics-to-Render Interpolation Buffers (eliminates high-speed jitter!)
const prevCarPos = new THREE.Vector3(0, 1.4, 16), currCarPos = new THREE.Vector3(0, 1.4, 16);
const prevCarQuat = new THREE.Quaternion(), currCarQuat = new THREE.Quaternion();

// Camera, Pointer-Lock Mouse-Look, UI & Input State
let gameStarted = false, photoMode = false, lookBack = false, pointerLocked = false;
let lookYawOffset = 0, lookPitchOffset = 0.22, lastMouseLookMs = 0;
let camModeIdx = 0, orbitAngle = 0.56, orbitPitch = 0.16, orbitDist = 6.2;
let orbitPointerId = null, lastDragX = 0, lastDragY = 0;
const camSmoothPos = new THREE.Vector3(0, 4, 18), camSmoothLook = new THREE.Vector3(0, 1, 10);
let camRollVis = 0;
let touchControlsEnabled = isTouchDevice;
const keys = {};
const touch = { left: false, right: false, gas: false, brake: false, handbrake: false, nitro: false };
const activeTouches = new Map(), activePointers = new Map();

// Timers & Counters
let lapCount = 1, passedHalfway = false, lapStartMs = 0, bestLapMs = null, lastLapHudMs = 0;
let minimapTimer = 0, fpsFrames = 0, fpsTimer = performance.now();
let toastTimer = null, bannerTimer = null;

// Scratch Vectors / Quaternions (zero per-frame allocations!)
const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _v4 = new THREE.Vector3();
const _q1 = new THREE.Quaternion(), _euler = new THREE.Euler(0, 0, 0, 'YXZ'), _upVec = new THREE.Vector3(0, 1, 0);

function fmtTime(ms) {
  const s = Math.max(0, ms / 1000), m = Math.floor(s / 60), sec = Math.floor(s % 60), t = Math.floor((s * 10) % 10);
  return `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}.${t}`;
}

function setLoadProgress(pct, msg) {
  if ($('loadFill')) $('loadFill').style.width = `${pct}%`;
  if ($('loadStatus')) $('loadStatus').textContent = msg;
}

function showToast(msg, ms = 2200) {
  const el = $('toast'); if (!el) return;
  el.textContent = msg; el.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), ms);
}

function showBanner(title, sub = '') {
  const el = $('actionBanner'); if (!el) return;
  $('bannerTitle').textContent = title;
  $('bannerSub').textContent = sub;
  el.classList.add('show');
  clearTimeout(bannerTimer); bannerTimer = setTimeout(() => el.classList.remove('show'), 1750);
}

function updateCashHUD(cash) {
  const txt = `$${Number(cash || 0).toLocaleString()}`;
  if ($('cashBadge')) $('cashBadge').textContent = txt;
  if ($('garageCash')) $('garageCash').textContent = txt;
}

// ---------------------------------------------------------------------------
// Physics World Helpers
// ---------------------------------------------------------------------------
function clearActiveMap() {
  if (activeMapGroup) {
    scene.remove(activeMapGroup);
    activeMapGroup.traverse((o) => { if (o.isMesh && o.geometry) o.geometry.dispose(); });
    activeMapGroup = null;
  }
  if (world) {
    for (const b of activeMapBodies) { try { world.removeRigidBody(b); } catch {} }
    for (const dp of dynamicProps) { try { scene.remove(dp.mesh); world.removeRigidBody(dp.body); } catch {} }
  } else {
    for (const dp of dynamicProps) scene.remove(dp.mesh);
  }
  activeMapBodies = [];
  dynamicProps.length = 0;
  activeMapInfo = null;
  worldFX.oceanMesh.visible = false;
  worldFX.clearSkids();
  trafficSys?.clear();
  $('lapBadge')?.classList.remove('show');
  $('posBadge')?.classList.remove('show');
}

function addStaticBox(x, y, z, sx, sy, sz, rotY = 0, rotX = 0, friction = 1.0) {
  if (!world) return null;
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rotX, rotY, 0, 'YXZ'));
  const body = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(x, y, z).setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }));
  world.createCollider(RAPIER.ColliderDesc.cuboid(sx / 2, sy / 2, sz / 2).setFriction(friction), body);
  activeMapBodies.push(body);
  return body;
}

function addDynamicProp(mesh, x, y, z, sx, sy, sz, mass = 1.2) {
  activeMapGroup.add(mesh);
  if (!world) { mesh.position.set(x, y, z); return; }
  const body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(x, y, z).setLinearDamping(0.22).setAngularDamping(0.32));
  world.createCollider(RAPIER.ColliderDesc.cuboid(sx / 2, sy / 2, sz / 2).setMass(mass).setRestitution(0.32).setFriction(0.65), body);
  dynamicProps.push({ body, mesh });
}

function placeCarAt(pos, yaw = 0) {
  lastSpawnPos.copy(pos); lastSpawnYaw = yaw;
  const q = new THREE.Quaternion().setFromAxisAngle(_upVec, yaw);
  if (rapierReady && chassisBody) {
    chassisBody.setTranslation({ x: pos.x, y: pos.y + 0.95, z: pos.z }, true);
    chassisBody.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }, true);
    chassisBody.setLinvel({ x: 0, y: 0, z: 0 }, true);
    chassisBody.setAngvel({ x: 0, y: 0, z: 0 }, true);
  }
  fbState = { x: pos.x, y: pos.y + 0.45, z: pos.z, yaw, speed: 0 };
  carRoot.position.set(pos.x, pos.y + 0.45, pos.z);
  carRoot.quaternion.copy(q);
  prevCarPos.set(pos.x, pos.y + 0.95, pos.z); currCarPos.copy(prevCarPos);
  prevCarQuat.copy(q); currCarQuat.copy(q);
  steerSmooth = 0; lookYawOffset = 0;
  _v1.set(0, 3.1, 8.2).applyQuaternion(q).add(pos); camSmoothPos.copy(_v1);
  _v2.set(0, 1.0, -4.5).applyQuaternion(q).add(pos); camSmoothLook.copy(_v2);
  lapCount = 1; passedHalfway = false; lapStartMs = performance.now();
}

// ---------------------------------------------------------------------------
// Map Switcher (Los Bay City + 5 Real F1 Circuits + Custom .GLB)
// ---------------------------------------------------------------------------
function makeMapCtx(token) {
  return {
    group: activeMapGroup,
    texBank,
    isTouchDevice,
    world,
    RAPIER,
    gltfLoader,
    token,
    isCancelled: (t) => t !== mapLoadToken,
    registerBody: (rb) => activeMapBodies.push(rb),
    addStaticBox,
    addDynamicProp,
    onStatus: setLoadProgress,
  };
}

async function switchMap(mapId, customUrl = null, customLabel = null) {
  const def = customUrl
    ? { id: 'custom-glb', name: customLabel || 'Custom Track', type: 'custom', url: customUrl }
    : (MAP_CATALOG.find((m) => m.id === mapId) || MAP_CATALOG[0]);

  const token = ++mapLoadToken;
  document.querySelectorAll('.map-card').forEach((c) => c.classList.toggle('active', c.dataset.mapId === def.id));
  showToast(`Loading ${def.name}...`, 2600);

  clearActiveMap();
  activeMapGroup = new THREE.Group();
  scene.add(activeMapGroup);
  currentMapId = def.id;

  const ctx = makeMapCtx(token);
  let info = null;
  try {
    if (def.type === 'city') info = await buildLosBayCity(ctx);
    else if (def.type === 'f1') info = await buildRealF1Circuit(def, ctx);
    else info = await loadCustomMapGlb(def.url, def.name, ctx);
  } catch (err) {
    console.warn('Map load fallback:', err);
    if (token === mapLoadToken && def.type !== 'city') {
      showToast(`${def.name} unavailable — loading Los Bay City`);
      clearActiveMap(); activeMapGroup = new THREE.Group(); scene.add(activeMapGroup);
      currentMapId = 'los-bay';
      info = await buildLosBayCity(makeMapCtx(token));
    }
  }
  if (!info || token !== mapLoadToken) return;

  activeMapInfo = info;
  minSafeWorldY = info.minSafeWorldY;
  if (info.oceanPos) { worldFX.oceanMesh.position.copy(info.oceanPos); worldFX.oceanMesh.visible = true; }
  placeCarAt(info.spawnPos, info.spawnYaw);

  $('minimapTag').textContent = info.tag;
  $('startMapLabel').textContent = info.label;
  $('btnRestoreCity').style.display = currentMapId === 'los-bay' ? 'none' : 'inline-flex';

  // Apply weather emissives/lights to newly built buildings & lamps
  if (trainerState.clockActive) worldFX.applyClockHour(trainerState.clockHour, sunLight, hemiLight, renderer, info.buildingMats, info.lampMats, rimLight);
  else worldFX.applyMood(currentWeather, sunLight, hemiLight, renderer, info.buildingMats, info.lampMats, rimLight);

  // Sync mode, traffic & missions
  applyGameMode(currentMode, false);
  showToast(`${def.name} ready!`);
}

function applyGameMode(mode, notify = true) {
  currentMode = mode;
  document.querySelectorAll('[data-mode]').forEach((b) => b.classList.toggle('active', b.dataset.mode === mode));
  if (!activeMapInfo) return;
  const isCity = Boolean(activeMapInfo.cityMeta?.isCity);

  if (mode === 'race' && !activeMapInfo.cityMeta?.pts) {
    currentMode = 'freeroam';
    if (notify) showToast('Switch to Los Bay City or an F1 Circuit for AI Race!');
  }
  trafficSys.setupForMap(activeMapInfo, currentMode, isTouchDevice);
  missionSys.setMode(currentMode, isCity);

  const showLap = Boolean(activeMapInfo.cityMeta?.pts) && (currentMode === 'race' || !isCity);
  $('lapBadge')?.classList.toggle('show', showLap);
  $('posBadge')?.classList.toggle('show', currentMode === 'race');

  if (currentMode === 'race' && activeMapInfo.cityMeta?.pts) {
    placeCarAt(activeMapInfo.spawnPos, activeMapInfo.spawnYaw);
    if (notify) showBanner('RACE START', '4 Cars • Beat APEX-01!');
  } else if (notify) {
    showToast(`Mode: ${GAME_MODES.find((m) => m.id === currentMode)?.label || currentMode}`);
  }
}

// ---------------------------------------------------------------------------
// Proven Anti-Wheelie Rapier3D Vehicle Physics (CoM 0.14 + 45/55 AWD + Downforce)
// ---------------------------------------------------------------------------
function buildVehiclePhysics() {
  if (!world) return;
  chassisBody = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(0, 1.4, 16).setLinearDamping(0.14).setAngularDamping(1.45).setCanSleep(false));
  const colDesc = RAPIER.ColliderDesc.cuboid(0.95, 0.42, 2.15).setTranslation(0, 0.14, 0).setMass(1420).setFriction(0.22).setRestitution(0.02);
  world.createCollider(colDesc, chassisBody);

  vehicleController = world.createVehicleController(chassisBody);
  vehicleController.indexUpAxis = 1;
  vehicleController.setIndexForwardAxis = 2;

  [{ x: -0.88, y: 0.10, z: -1.36 }, { x: 0.88, y: 0.10, z: -1.36 }, { x: -0.88, y: 0.10, z: 1.32 }, { x: 0.88, y: 0.10, z: 1.32 }].forEach((pt, idx) => {
    vehicleController.addWheel(pt, { x: 0, y: -1, z: 0 }, { x: -1, y: 0, z: 0 }, 0.42, 0.36);
    vehicleController.setWheelSuspensionStiffness(idx, 60);
    vehicleController.setWheelSuspensionCompression(idx, 10.2);
    vehicleController.setWheelSuspensionRelaxation(idx, 11.4);
    vehicleController.setWheelMaxSuspensionTravel(idx, 0.25);
    vehicleController.setWheelMaxSuspensionForce(idx, 56000);
    vehicleController.setWheelFrictionSlip(idx, idx < 2 ? 3.25 : 2.75);
    vehicleController.setWheelSideFrictionStiffness(idx, idx < 2 ? 1.9 : 1.55);
  });
}

function resetCar() { placeCarAt(lastSpawnPos, lastSpawnYaw); showToast('Car Reset'); }

// ---------------------------------------------------------------------------
// Headlights, Nitro Cones, Paint Finishes & Supercar .GLB Loader
// ---------------------------------------------------------------------------
function attachCarEffects() {
  headlightSpotL = new THREE.SpotLight(0xeef6ff, 0, 74, Math.PI / 5.0, 0.55, 1.3);
  headlightSpotR = new THREE.SpotLight(0xeef6ff, 0, 74, Math.PI / 5.0, 0.55, 1.3);
  headlightSpotL.position.set(-0.68, 0.72, -1.9); headlightSpotR.position.set(0.68, 0.72, -1.9);
  const tL = new THREE.Object3D(); tL.position.set(-1.1, 0.08, -24);
  const tR = new THREE.Object3D(); tR.position.set(1.1, 0.08, -24);
  headlightSpotL.target = tL; headlightSpotR.target = tR;
  carRoot.add(headlightSpotL, headlightSpotR, tL, tR);

  const fG = new THREE.ConeGeometry(0.11, 1.2, 10); fG.rotateX(Math.PI / 2);
  const fM = new THREE.MeshBasicMaterial({ color: 0x60d5ff, transparent: true, opacity: 0 });
  nitroFlameL = new THREE.Mesh(fG, fM); nitroFlameR = new THREE.Mesh(fG, fM);
  nitroFlameL.position.set(-0.42, 0.36, 2.55); nitroFlameR.position.set(0.42, 0.36, 2.55);
  carRoot.add(nitroFlameL, nitroFlameR);
}

function setHeadlights(on) {
  headlightsOn = Boolean(on);
  if (headlightSpotL) headlightSpotL.intensity = headlightsOn ? 90 : 0;
  if (headlightSpotR) headlightSpotR.intensity = headlightsOn ? 90 : 0;
  if (currentCarModel) {
    const fl = currentCarModel.getObjectByName('lights');
    if (fl?.material && 'emissive' in fl.material) {
      fl.material.emissive.setHex(headlightsOn ? 0xddeeff : (currentCarDef.id === 'apex-gt53' ? 0xd4eeff : 0x000000));
      fl.material.emissiveIntensity = headlightsOn ? 4.2 : (currentCarDef.id === 'apex-gt53' ? 1.85 : 0);
    }
  }
  $('btnHudLights')?.classList.toggle('active', headlightsOn);
}

function applyPaint(hex = currentPaintHex, finishId = currentFinishId) {
  currentPaintHex = hex;
  currentFinishId = finishId;
  const col = new THREE.Color(hex);
  const fin = PAINT_FINISHES.find((f) => f.id === finishId) || PAINT_FINISHES[0];
  for (const m of carPaintMaterials) {
    m.color.copy(col);
    if ('metalness' in m) m.metalness = fin.metalness;
    if ('roughness' in m) m.roughness = fin.roughness;
    if ('clearcoat' in m) { m.clearcoat = fin.clearcoat; m.clearcoatRoughness = fin.ccRough; }
    if ('envMapIntensity' in m) m.envMapIntensity = finishId === 'chrome' ? 2.1 : 1.55;
    m.needsUpdate = true;
  }
  document.querySelectorAll('.swatch').forEach((s) => s.classList.toggle('active', s.dataset.hex === hex));
  document.querySelectorAll('[data-finish]').forEach((b) => b.classList.toggle('active', b.dataset.finish === finishId));
}

async function loadCarModel(carDef, customLabel = null) {
  const label = customLabel || carDef.name;
  showToast(`Loading ${label}...`);
  const tryLoad = (u) => new Promise((res, rej) => gltfLoader.load(u, res, undefined, rej));
  let gltf;
  try { gltf = await tryLoad(carDef.url); } catch (e) { if (carDef.fallbackUrl) gltf = await tryLoad(carDef.fallbackUrl); else throw e; }

  if (currentCarModel) { carRoot.remove(currentCarModel); currentCarModel = null; }
  carPaintMaterials = []; carWheelNodes = []; brakeLightMats = [];
  const model = gltf.scene;

  if (carDef.id === 'apex-gt53') {
    const bodyMat = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(currentPaintHex), metalness: 0.90, roughness: 0.13, clearcoat: 1.0, clearcoatRoughness: 0.015, envMapIntensity: 1.85 });
    const glassMat = new THREE.MeshPhysicalMaterial({ color: 0x0b121c, metalness: 0.18, roughness: 0.03, clearcoat: 1.0, reflectivity: 0.95, transparent: true, opacity: 0.80, envMapIntensity: 1.8 });
    const headMat = new THREE.MeshStandardMaterial({ color: 0xf4f9ff, emissive: 0xdff2ff, emissiveIntensity: 1.85, roughness: 0.05 });
    const tailMat = new THREE.MeshStandardMaterial({ color: 0xc20c0c, emissive: 0xff1616, emissiveIntensity: 2.0, roughness: 0.08 });
    brakeLightMats.push(tailMat);

    // Upgrade embedded Blender 5.3 PBR textures (woven carbon, drilled rotors, forged alloy rims)
    const maxA = renderer.capabilities.getMaxAnisotropy();
    model.traverse((o) => {
      if (!o.isMesh) return;
      const nm = String(o.name || '').toLowerCase();
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      mats.forEach((m) => {
        if (!m) return;
        if (m.map) m.map.anisotropy = maxA;
        if (/trim|rim|exhaust|rotor|caliper/.test(String(m.name || nm))) {
          m.envMapIntensity = 1.65;
          m.needsUpdate = true;
        }
      });
    });

    const bN = model.getObjectByName('body'); if (bN) bN.material = bodyMat; carPaintMaterials.push(bodyMat);
    const gN = model.getObjectByName('glass'); if (gN) gN.material = glassMat;
    const hlN = model.getObjectByName('lights'); if (hlN) hlN.material = headMat;
    const lrN = model.getObjectByName('lights_red'); if (lrN) lrN.material = tailMat;

    ['wheel_fl', 'wheel_fr', 'wheel_rl', 'wheel_rr'].forEach((n) => {
      const w = model.getObjectByName(n);
      if (!w) return;
      // Keep red Brembo brake calipers stationary while tires, forged rims & drilled rotors spin!
      const spinParts = w.children.filter((ch) => !/caliper/i.test(String(ch.name || '')));
      carWheelNodes.push({ obj: w, isFront: n.endsWith('fl') || n.endsWith('fr'), isApex: true, spinParts });
    });
    model.position.y = -0.34;
  } else if (carDef.id === 'ferrari-458') {
    const bodyMat = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(currentPaintHex), metalness: 0.92, roughness: 0.14, clearcoat: 1.0, clearcoatRoughness: 0.02, envMapIntensity: 1.6 });
    const glassMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, metalness: 0.25, roughness: 0.02, transmission: 0.92, transparent: true, opacity: 0.9 });
    const detailMat = new THREE.MeshStandardMaterial({ color: 0x1e2026, metalness: 0.86, roughness: 0.32 });
    const tailMat = new THREE.MeshStandardMaterial({ color: 0x991111, emissive: 0xff1616, emissiveIntensity: 0.45, roughness: 0.15 });
    brakeLightMats.push(tailMat);

    const bN = model.getObjectByName('body'); if (bN) bN.material = bodyMat; carPaintMaterials.push(bodyMat);
    const gN = model.getObjectByName('glass'); if (gN) gN.material = glassMat;
    ['rim_fl', 'rim_fr', 'rim_rl', 'rim_rr', 'trim'].forEach((n) => { const o = model.getObjectByName(n); if (o) o.material = detailMat; });
    const lr = model.getObjectByName('lights_red'); if (lr) lr.material = tailMat;
    ['wheel_fl', 'wheel_fr', 'wheel_rl', 'wheel_rr'].forEach((n) => { const w = model.getObjectByName(n); if (w) carWheelNodes.push({ obj: w, isFront: n.endsWith('fl') || n.endsWith('fr'), isFerrari: true }); });
    model.position.y = -0.34;
  } else {
    const box = new THREE.Box3().setFromObject(model), sz = box.getSize(new THREE.Vector3());
    if (sz.x > sz.z * 1.15) { model.rotation.y = Math.PI / 2; box.setFromObject(model); box.getSize(sz); }
    model.scale.setScalar(4.45 / Math.max(sz.x, sz.z, 0.01));
    box.setFromObject(model); const c = box.getCenter(new THREE.Vector3());
    model.position.set(-c.x, -box.min.y - 0.34, -c.z);
    let fbMat = null;
    model.traverse((obj) => {
      if (!obj.isMesh || !obj.material) return;
      (Array.isArray(obj.material) ? obj.material : [obj.material]).forEach((m) => {
        const mn = String(m.name || obj.name || '').toLowerCase();
        if (/paint|body|carmine|exterior|car_col/.test(mn)) carPaintMaterials.push(m);
        else if (/brake|tail/.test(mn) && 'emissive' in m) brakeLightMats.push(m);
        else if (!fbMat && !/tire|wheel|rim|glass|wind|interior|seat|dash|floor|disc|metal|chrome|light/.test(mn)) fbMat = m;
      });
      if (/wheel|rim|tire/i.test(obj.name || '') && obj.parent === model) carWheelNodes.push({ obj, isFront: /f|front/i.test(obj.name || ''), isFerrari: false });
    });
    if (!carPaintMaterials.length && fbMat) carPaintMaterials.push(fbMat);
  }

  texBank.ensureProcedural();
  const aoMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(2.55, 5.25),
    new THREE.MeshBasicMaterial({ map: texBank.contactShadow, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 })
  );
  aoMesh.rotation.x = -Math.PI / 2; aoMesh.position.y = 0.03;
  model.add(aoMesh);

  model.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  currentCarDef = carDef; currentCarModel = model; carRoot.add(model);
  applyHandlingToController(vehicleController, carDef.id);
  audioEngine.setCarPitch(carDef.enginePitch || 1.0);
  $('hudCarName').textContent = label;
  renderCarList();
  applyPaint(carDef.defaultPaint || currentPaintHex, currentFinishId);
  setHeadlights(headlightsOn);
}

// ---------------------------------------------------------------------------
// Weather / HDR Lighting & Adaptive 60 FPS Quality
// ---------------------------------------------------------------------------
async function setWeather(mood) {
  trainerState.clockActive = false;
  currentWeather = WEATHER_MODES.some((w) => w.id === mood) ? mood : 'day';
  const lbl = WEATHER_MODES.find((w) => w.id === currentWeather)?.label || 'Daylight';
  $('moodBadge').textContent = lbl;
  $('btnMoodCycleStart').textContent = `Weather: ${lbl}`;
  document.querySelectorAll('[data-mood]').forEach((b) => b.classList.toggle('active', b.dataset.mood === currentWeather));

  worldFX.applyMood(currentWeather, sunLight, hemiLight, renderer, activeMapInfo?.buildingMats || [], activeMapInfo?.lampMats || [], rimLight);
  setHeadlights(currentWeather === 'night' || currentWeather === 'storm' || currentWeather === 'fog');

  // Wet Mirror-Sheen Asphalt during Rain Storm!
  const isWet = currentWeather === 'storm';
  for (const rm of activeMapInfo?.roadMats || []) {
    rm.roughness = isWet ? 0.16 : 0.72;
    rm.metalness = isWet ? 0.34 : 0.12;
    rm.envMapIntensity = isWet ? 2.25 : 1.05;
    rm.needsUpdate = true;
  }

  const hdrKey = (currentWeather === 'fog' || currentWeather === 'haze') ? 'day' : currentWeather;
  if (!hdrCache[hdrKey]) {
    const tryHdr = (u) => new Promise((res, rej) => rgbeLoader.load(u, res, undefined, rej));
    try {
      const tex = await tryHdr(HDR_URLS[hdrKey]);
      hdrCache[hdrKey] = pmremGen.fromEquirectangular(tex).texture; tex.dispose();
    } catch {
      try {
        const tex = await tryHdr(hdrKey === 'day' || hdrKey === 'storm' ? HDR_URLS.fallbackDay : HDR_URLS.fallbackSunset);
        hdrCache[hdrKey] = pmremGen.fromEquirectangular(tex).texture; tex.dispose();
      } catch {
        hdrCache[hdrKey] = pmremGen.fromScene(new RoomEnvironment(), 0.04).texture;
      }
    }
  }
  scene.environment = hdrCache[hdrKey];
}

function applyAutoGraphics() {
  const dpr = window.devicePixelRatio || 1;
  autoDpr = Math.min(dpr, isTouchDevice ? 1.35 : 1.75);
  renderer.setPixelRatio(autoDpr);
  renderer.shadowMap.enabled = true;
  sunLight.shadow.mapSize.set(isTouchDevice ? 1024 : 2048, isTouchDevice ? 1024 : 2048);
  usePostFX = !isTouchDevice && Boolean(composer);
  if (bloomPass) { bloomPass.strength = 0.20; bloomPass.radius = 0.42; bloomPass.threshold = 0.88; }
  if (sunLight.shadow.map) { sunLight.shadow.map.dispose(); sunLight.shadow.map = null; }
  renderer.setSize(window.innerWidth, window.innerHeight);
  if (composer) composer.setSize(window.innerWidth, window.innerHeight);
}

// ---------------------------------------------------------------------------
// Dynamic Vector Minimap (Roads, Channel, Buildings, Speed Traps, Traffic, Rivals, Checkpoints!)
// ---------------------------------------------------------------------------
function renderMinimap(px, pz, yaw, blips) {
  const canvas = $('minimapCanvas'); if (!canvas) return;
  const ctx = canvas.getContext('2d'), sz = canvas.width;
  ctx.fillStyle = '#080c14'; ctx.fillRect(0, 0, sz, sz);

  const drawPlayer = (cx, cy) => {
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(-yaw);
    ctx.fillStyle = '#ff3b30'; ctx.beginPath(); ctx.moveTo(0, -6.5); ctx.lineTo(4.2, 4.8); ctx.lineTo(0, 2.2); ctx.lineTo(-4.2, 4.8); ctx.closePath(); ctx.fill(); ctx.restore();
  };

  if (activeMapInfo?.cityMeta?.isCity) {
    const scale = sz / (CITY_HALF * 2.45), cx = sz / 2, cy = sz / 2;
    const rw = ROAD_W * scale, hw = HWY_W * scale;
    // Ocean East channel
    ctx.fillStyle = '#0b3554'; ctx.fillRect(cx + (CITY_HALF - 46) * scale, 0, sz, sz);
    // Airport Runway (West)
    ctx.fillStyle = '#272c35'; ctx.fillRect(cx - 362 * scale, cy - 238 * scale, 40 * scale, 456 * scale);
    ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 0.8; ctx.setLineDash([2, 2]);
    ctx.beginPath(); ctx.moveTo(cx - 342 * scale, cy - 230 * scale); ctx.lineTo(cx - 342 * scale, cy + 210 * scale); ctx.stroke(); ctx.setLineDash([]);
    // Container Dockyard (South)
    ctx.fillStyle = '#3b372e'; ctx.fillRect(cx - 34 * scale, cy + 264 * scale, 220 * scale, 108 * scale);
    // Vinehill Observatory Hill (NW)
    ctx.fillStyle = '#2d4a2d'; ctx.beginPath(); ctx.arc(cx - 240 * scale, cy - 345 * scale, 30 * scale, 0, Math.PI * 2); ctx.fill();
    // Bridge strips
    ctx.fillStyle = '#4a5568';
    ctx.fillRect(cx + (CITY_HALF - 48) * scale, cy - hw / 2, 160 * scale, hw);
    ctx.fillRect(cx + (CITY_HALF - 48) * scale, cy - HIGHWAY_RING * scale - rw / 2, 140 * scale, rw);
    // Inner Avenues
    ctx.fillStyle = '#2d333f';
    for (const p of [-AVE_POS, 0, AVE_POS]) {
      ctx.fillRect(cx + p * scale - rw / 2, cy - HIGHWAY_RING * scale, rw, HIGHWAY_RING * 2 * scale);
      ctx.fillRect(cx - HIGHWAY_RING * scale, cy + p * scale - rw / 2, HIGHWAY_RING * 2 * scale, rw);
    }
    // Outer Highway Ring
    ctx.strokeStyle = '#3f4756'; ctx.lineWidth = hw;
    ctx.strokeRect(cx - HIGHWAY_RING * scale, cy - HIGHWAY_RING * scale, HIGHWAY_RING * 2 * scale, HIGHWAY_RING * 2 * scale);
    // Buildings
    ctx.fillStyle = '#525c6b';
    for (const b of activeMapInfo.cityMeta.buildingRects || []) ctx.fillRect(cx + (b.x - b.w / 2) * scale, cy + (b.z - b.d / 2) * scale, Math.max(2, b.w * scale), Math.max(2, b.d * scale));
    // Pay-n-Spray (green) & Fuel (cyan)
    for (const sb of activeMapInfo.serviceBays || []) {
      ctx.fillStyle = sb.kind === 'spray' ? '#30d158' : '#32ade6';
      ctx.beginPath(); ctx.arc(cx + sb.x * scale, cy + sb.z * scale, 2.5, 0, Math.PI * 2); ctx.fill();
    }
    // Speed traps (cyan squares)
    ctx.fillStyle = '#38bdf8';
    SPEED_TRAPS.forEach((tr) => ctx.fillRect(cx + tr.x * scale - 2, cy + tr.z * scale - 2, 4, 4));
    // Ramps (amber)
    ctx.fillStyle = '#ffd60a';
    for (const r of activeMapInfo.cityMeta.rampRects || []) ctx.fillRect(cx + r.x * scale - 2, cy + r.z * scale - 2, 4, 4);
    // Active Time-Trial Checkpoint (glowing pulse ring!)
    const cp = missionSys.getActiveCheckpoint();
    if (cp) { ctx.strokeStyle = '#32ade6'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx + cp.x * scale, cy + cp.z * scale, 5.5, 0, Math.PI * 2); ctx.stroke(); }
    // AI Traffic Blips
    ctx.fillStyle = 'rgba(255,255,255,0.68)';
    for (const tb of blips.trafficBlips || []) ctx.fillRect(cx + tb.x * scale - 1.2, cy + tb.z * scale - 1.2, 2.4, 2.4);
    // AI Rivals Blips
    for (const rb of blips.rivalBlips || []) { ctx.fillStyle = rb.color; ctx.beginPath(); ctx.arc(cx + rb.x * scale, cy + rb.z * scale, 3.2, 0, Math.PI * 2); ctx.fill(); }
    drawPlayer(cx + px * scale, cy + pz * scale);
    return;
  }

  if (activeMapInfo?.cityMeta?.pts) {
    const { pts, bounds } = activeMapInfo.cityMeta;
    const scale = (sz - 24) / Math.max(10, bounds.maxX - bounds.minX, bounds.maxZ - bounds.minZ);
    const ox = sz / 2 - ((bounds.minX + bounds.maxX) / 2) * scale;
    const oz = sz / 2 - ((bounds.minZ + bounds.maxZ) / 2) * scale;
    ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 6.5; ctx.lineJoin = 'round';
    ctx.beginPath();
    for (let i = 0; i < pts.length; i += 2) { const mx = ox + pts[i].x * scale, mz = oz + pts[i].z * scale; if (i === 0) ctx.moveTo(mx, mz); else ctx.lineTo(mx, mz); }
    ctx.closePath(); ctx.stroke();
    ctx.strokeStyle = '#9aa4b2'; ctx.lineWidth = 2.6; ctx.stroke();
    ctx.fillStyle = '#30d158'; ctx.beginPath(); ctx.arc(ox + pts[0].x * scale, oz + pts[0].z * scale, 3.6, 0, Math.PI * 2); ctx.fill();
    for (const rb of blips.rivalBlips || []) { ctx.fillStyle = rb.color; ctx.beginPath(); ctx.arc(ox + rb.x * scale, oz + rb.z * scale, 3.2, 0, Math.PI * 2); ctx.fill(); }
    drawPlayer(ox + px * scale, oz + pz * scale);
    return;
  }

  ctx.strokeStyle = 'rgba(255,255,255,0.12)'; ctx.lineWidth = 1.5;
  [22, 42, 60].forEach((r) => { ctx.beginPath(); ctx.arc(sz / 2, sz / 2, r, 0, Math.PI * 2); ctx.stroke(); });
  drawPlayer(sz / 2, sz / 2);
}

// ---------------------------------------------------------------------------
// Native Multi-Touch Input (Simultaneous Gas + Steer + Nitro + Drift)
// ---------------------------------------------------------------------------
function syncTouchState() {
  touch.left = touch.right = touch.gas = touch.brake = touch.handbrake = touch.nitro = false;
  for (const a of activeTouches.values()) if (a in touch) touch[a] = true;
  for (const a of activePointers.values()) if (a in touch) touch[a] = true;
  document.querySelectorAll('.t-btn[data-t]').forEach((b) => b.classList.toggle('pressed', Boolean(touch[b.dataset.t])));
}

function clearAllInputs() {
  for (const k of Object.keys(keys)) keys[k] = false;
  activeTouches.clear(); activePointers.clear(); orbitPointerId = null;
  syncTouchState();
}

function bindTouchControls() {
  const controls = $('touchControls'), steerPad = $('touchSteerPad');
  if (!controls || !steerPad) return;
  const rightBtns = Array.from(document.querySelectorAll('.touch-pad-right .t-btn[data-t]'));

  const hitSteer = (cx, cy) => {
    const r = steerPad.getBoundingClientRect();
    if (cy >= r.top - 52 && cy <= r.bottom + 52 && cx >= r.left - 36 && cx <= r.right + 36) return cx < r.left + r.width / 2 ? 'left' : 'right';
    return null;
  };
  const hitRight = (cx, cy) => {
    for (const btn of rightBtns) {
      const r = btn.getBoundingClientRect();
      if (cx >= r.left - 12 && cx <= r.right + 12 && cy >= r.top - 12 && cy <= r.bottom + 12) return btn.dataset.t;
    }
    return null;
  };

  const handleTouch = (e) => {
    let changed = false;
    if (e.type === 'touchend' || e.type === 'touchcancel') {
      for (let i = 0; i < e.changedTouches.length; i++) if (activeTouches.delete(e.changedTouches[i].identifier)) changed = true;
      if (changed) { e.preventDefault(); e.stopPropagation(); syncTouchState(); }
      return;
    }
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i], act = hitSteer(t.clientX, t.clientY) || hitRight(t.clientX, t.clientY);
      if (e.type === 'touchstart' && act) { activeTouches.set(t.identifier, act); changed = true; audioEngine.ensure(); audioEngine.resume(); }
      else if (e.type === 'touchmove' && activeTouches.has(t.identifier)) {
        if (act && act !== activeTouches.get(t.identifier)) { activeTouches.set(t.identifier, act); changed = true; }
        e.preventDefault(); e.stopPropagation();
      }
    }
    if (changed) { e.preventDefault(); e.stopPropagation(); syncTouchState(); }
  };
  [controls, steerPad].forEach((el) => {
    el.addEventListener('touchstart', handleTouch, { passive: false });
    el.addEventListener('touchmove', handleTouch, { passive: false });
    el.addEventListener('touchend', handleTouch, { passive: false });
    el.addEventListener('touchcancel', handleTouch, { passive: false });
  });
  document.querySelectorAll('.t-btn[data-t]').forEach((btn) => {
    const action = btn.dataset.t;
    btn.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') return; e.preventDefault(); e.stopPropagation(); activePointers.set(e.pointerId, action); syncTouchState(); audioEngine.ensure(); });
    const endP = (e) => { if (e.pointerType === 'touch' || !activePointers.has(e.pointerId)) return; e.preventDefault(); e.stopPropagation(); activePointers.delete(e.pointerId); syncTouchState(); };
    btn.addEventListener('pointerup', endP); btn.addEventListener('pointercancel', endP); btn.addEventListener('pointerleave', endP);
  });
}

// ---------------------------------------------------------------------------
// Tabbed Garage UI Builders
// ---------------------------------------------------------------------------
function renderCarList() {
  const cList = $('carList'); if (!cList) return;
  const unlocked = missionSys.save.unlockedCars || [];
  cList.innerHTML = CAR_CATALOG.map((c) => {
    const own = unlocked.includes(c.id) || c.cost === 0;
    const tag = own ? c.tag : `$${c.cost.toLocaleString()}`;
    const h = getHandlingProfile(c.id);
    const spdPct = Math.min(100, Math.round((c.topSpeed / 360) * 100));
    return `<button type="button" class="car-card${c.id === currentCarDef.id ? ' active' : ''}" data-car-id="${c.id}">
      <div style="flex:1;min-width:0;">
        <strong>${c.name}</strong>
        <small>${c.meta} • ${c.topSpeed} KM/H</small>
        <div class="car-stats">
          <span>SPD <i class="stat-track"><b style="width:${spdPct}%"></b></i></span>
          <span>GRP <i class="stat-track"><b style="width:${h.gripRating}%"></b></i></span>
          <span>DRF <i class="stat-track"><b style="width:${h.driftRating}%"></b></i></span>
        </div>
      </div>
      <span class="car-tag${own ? '' : ' locked'}">${tag}</span>
    </button>`;
  }).join('');
  cList.querySelectorAll('.car-card').forEach((b) => b.addEventListener('click', () => {
    const d = CAR_CATALOG.find((x) => x.id === b.dataset.carId); if (!d) return;
    if (d.cost > 0 && !missionSys.save.unlockedCars.includes(d.id)) {
      if (missionSys.buyCar(d.id)) showToast(`Purchased ${d.name}!`);
      else return showToast(`Need $${d.cost.toLocaleString()} cash! Drift/Race or use Mod Menu.`);
    }
    loadCarModel(d).catch((e) => showToast('Model error: ' + e.message));
  }));
}

function renderTuningList() {
  const el = $('tuningList'); if (!el) return;
  el.innerHTML = TUNING_ITEMS.map((t) => {
    const lv = missionSys.save.tuning[t.id] || 0;
    const maxed = lv >= t.max;
    const cost = t.costPerLv * (lv + 1);
    const bars = Array.from({ length: t.max }, (_, i) => `<i class="${i < lv ? 'on' : ''}"></i>`).join('');
    return `<div class="tune-row">
      <div><strong>${t.label}</strong><small>${t.desc}</small><div class="tune-bars">${bars}</div></div>
      <button type="button" class="btn-glass btn-sm${maxed ? '' : ' active'}" data-tune="${t.id}" ${maxed ? 'disabled' : ''}>${maxed ? 'MAX' : `$${cost}`}</button>
    </div>`;
  }).join('');
  el.querySelectorAll('[data-tune]').forEach((b) => b.addEventListener('click', () => {
    if (missionSys.upgradeTuning(b.dataset.tune)) { showToast('Upgrade Installed!'); renderTuningList(); }
    else showToast('Not enough cash!');
  }));
}

function renderStatsPanel() {
  const el = $('statsBox'); if (!el) return;
  el.innerHTML = `
    <div class="stat-pill"><span>Cash</span><strong>$${missionSys.save.cash.toLocaleString()}</strong></div>
    <div class="stat-pill"><span>Best Drift</span><strong>${missionSys.save.bestDrift.toLocaleString()} PTS</strong></div>
    <div class="stat-pill"><span>Top Speed</span><strong>${missionSys.save.topSpeedKmh} KM/H</strong></div>
    <div class="stat-pill"><span>Cars Owned</span><strong>${missionSys.save.unlockedCars.length}/${CAR_CATALOG.length}</strong></div>
  `;
}

function setupUI() {
  updateCashHUD(missionSys.save.cash);

  // Garage Tabs
  const switchTab = (tabId) => {
    document.querySelectorAll('.g-tab').forEach((t) => t.classList.toggle('active', t.dataset.tab === tabId));
    document.querySelectorAll('.g-pane').forEach((p) => p.classList.toggle('active', p.id === `pane-${tabId}`));
    if (tabId === 'tune') { renderTuningList(); renderStatsPanel(); }
    if (tabId === 'cars') renderCarList();
  };
  document.querySelectorAll('.g-tab').forEach((t) => t.addEventListener('click', () => switchTab(t.dataset.tab)));

  // Maps & Game Modes
  $('mapList').innerHTML = MAP_CATALOG.map((m) => `<button type="button" class="map-card${m.id === currentMapId ? ' active' : ''}" data-map-id="${m.id}"><strong>${m.name}</strong><small>${m.meta}</small><span class="map-badge">${m.badge}</span></button>`).join('');
  $('mapList').querySelectorAll('.map-card').forEach((b) => b.addEventListener('click', () => switchMap(b.dataset.mapId)));

  $('modeRow').innerHTML = GAME_MODES.map((m) => `<button type="button" class="btn-glass btn-sm${m.id === currentMode ? ' active' : ''}" data-mode="${m.id}" style="justify-content:center;">${m.label}</button>`).join('');
  $('modeRow').querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => applyGameMode(b.dataset.mode, true)));

  renderCarList();
  renderTuningList();
  renderStatsPanel();

  // Paints & Finishes
  $('paintSwatches').innerHTML = PAINT_SWATCHES.map((p) => `<button type="button" class="swatch" data-hex="${p.hex}" title="${p.name}" style="background:${p.hex};"></button>`).join('');
  $('paintSwatches').querySelectorAll('.swatch').forEach((b) => b.addEventListener('click', () => applyPaint(b.dataset.hex, currentFinishId)));

  $('finishRow').innerHTML = PAINT_FINISHES.map((f) => `<button type="button" class="btn-glass btn-sm${f.id === currentFinishId ? ' active' : ''}" data-finish="${f.id}" style="justify-content:center;">${f.label}</button>`).join('');
  $('finishRow').querySelectorAll('[data-finish]').forEach((b) => b.addEventListener('click', () => applyPaint(currentPaintHex, b.dataset.finish)));

  // Weather & Radio
  $('weatherRow').innerHTML = WEATHER_MODES.map((w) => `<button type="button" class="btn-glass btn-sm${w.id === currentWeather ? ' active' : ''}" data-mood="${w.id}" style="justify-content:center;">${w.label}</button>`).join('');
  $('weatherRow').querySelectorAll('[data-mood]').forEach((b) => b.addEventListener('click', () => setWeather(b.dataset.mood)));

  $('radioRow').innerHTML = RADIO_STATIONS.map((r) => `<button type="button" class="btn-glass btn-sm${r.id === 'off' ? ' active' : ''}" data-radio="${r.id}" style="justify-content:center;">${r.label}</button>`).join('');
  $('radioRow').querySelectorAll('[data-radio]').forEach((b) => b.addEventListener('click', () => {
    audioEngine.setRadio(b.dataset.radio);
    document.querySelectorAll('[data-radio]').forEach((x) => x.classList.toggle('active', x.dataset.radio === b.dataset.radio));
    showToast(b.dataset.radio === 'off' ? 'Radio Off' : `Radio: ${RADIO_STATIONS.find((s) => s.id === b.dataset.radio)?.label}`);
  }));

  // Custom GLB Car / Map
  $('btnLoadGlbUrl').addEventListener('click', async () => {
    const u = $('customGlbUrl').value.trim(); if (!/^https?:\/\//i.test(u)) return showToast('Enter valid https:// .glb URL');
    try { await loadCarModel({ id: 'custom-url', name: 'Custom Online Car', url: u, defaultPaint: currentPaintHex, topSpeed: 325, accel: 82 }); } catch { showToast('Failed to load car URL'); }
  });
  $('btnPickGlbFile').addEventListener('click', () => $('customGlbFile').click());
  $('customGlbFile').addEventListener('change', async (e) => {
    const f = e.target.files?.[0]; if (!f) return;
    try { await loadCarModel({ id: 'custom-local', name: f.name.replace(/\.(glb|gltf)$/i, ''), url: URL.createObjectURL(f), defaultPaint: currentPaintHex, topSpeed: 325, accel: 82 }); } catch { showToast('Could not parse car .glb'); }
    e.target.value = '';
  });
  $('btnLoadMapUrl').addEventListener('click', () => {
    const u = $('customMapUrl').value.trim(); if (!/^https?:\/\//i.test(u)) return showToast('Enter valid https:// map .glb URL');
    switchMap('custom', u, 'Custom 3D Track');
  });
  $('btnPickMapFile').addEventListener('click', () => $('customMapFile').click());
  $('customMapFile').addEventListener('change', (e) => {
    const f = e.target.files?.[0]; if (!f) return;
    switchMap('custom', URL.createObjectURL(f), f.name.replace(/\.(glb|gltf)$/i, ''));
    e.target.value = '';
  });
  $('btnRestoreCity').addEventListener('click', () => switchMap('los-bay'));

  // Trainer / Mod Center UI Bindings (Layer 1 & 2)
  const syncTrainerUI = () => {
    if ($('btnToggleFly')) {
      $('btnToggleFly').classList.toggle('active', trainerState.flyMode);
      $('btnToggleFly').textContent = trainerState.flyMode ? 'Fly Mode: ON [F9]' : 'Fly Mode: OFF [F9]';
    }
    if ($('flyBadge')) $('flyBadge').classList.toggle('show', trainerState.flyMode);
    if ($('boostSlider')) $('boostSlider').value = String(trainerState.boostMult);
    if ($('boostVal')) $('boostVal').textContent = `${trainerState.boostMult.toFixed(1)}×`;
    if ($('timeSlider')) $('timeSlider').value = String(trainerState.timeScale);
    if ($('timeVal')) $('timeVal').textContent = `${trainerState.timeScale.toFixed(2)}×`;
    if ($('gravSlider')) $('gravSlider').value = String(trainerState.gravityScale);
    if ($('gravVal')) $('gravVal').textContent = `${trainerState.gravityScale.toFixed(2)}×`;
    if ($('clockSlider')) $('clockSlider').value = String(trainerState.clockHour);
    if ($('clockVal')) $('clockVal').textContent = formatClockHour(trainerState.clockHour);
    if ($('btnAutoClock')) $('btnAutoClock').classList.toggle('active', trainerState.autoClock);
  };

  trainerApi = createTrainerController(trainerState, {
    syncUI: syncTrainerUI,
    toast: (m) => showToast(m),
    toggleDrawer: () => {
      const ov = $('garageOverlay');
      if (ov.classList.contains('open') && $('pane-mods').classList.contains('active')) ov.classList.remove('open');
      else { switchTab('mods'); ov.classList.add('open'); }
    },
    applyGravity: (gScale) => {
      if (world) world.gravity = { x: 0, y: -9.81 * gScale, z: 0 };
    },
    applyClock: (hr) => {
      trainerState.clockActive = true;
      const res = worldFX.applyClockHour(hr, sunLight, hemiLight, renderer, activeMapInfo?.buildingMats || [], activeMapInfo?.lampMats || [], rimLight);
      $('moodBadge').textContent = formatClockHour(hr);
      setHeadlights(res.isDark || currentWeather === 'storm');
    },
    addCash: (amt) => missionSys.addCash(amt, 'TRAINER BONUS'),
    refillNitro: () => { nitroAmount = 1.0; },
    setWeather: (w) => setWeather(w),
  });

  $('btnToggleFly')?.addEventListener('click', () => trainerApi.toggleFly());
  $('boostSlider')?.addEventListener('input', (e) => trainerApi.setBoost(e.target.value));
  $('timeSlider')?.addEventListener('input', (e) => trainerApi.setTimeScale(e.target.value));
  $('gravSlider')?.addEventListener('input', (e) => trainerApi.setGravity(e.target.value));
  $('clockSlider')?.addEventListener('input', (e) => trainerApi.setClock(e.target.value));
  $('btnAutoClock')?.addEventListener('click', () => {
    trainerState.autoClock = !trainerState.autoClock;
    trainerState.clockActive = trainerState.autoClock || trainerState.clockActive;
    syncTrainerUI();
  });
  $('btnRefillNitro')?.addEventListener('click', () => { nitroAmount = 1.0; showToast('Nitro Refilled 100%!'); });
  $('btnQuickReset')?.addEventListener('click', () => { resetCar(); closeG(); });
  $('btnAddCash')?.addEventListener('click', () => missionSys.addCash(5000, 'BONUS CASH'));

  if ($('teleportGrid')) {
    $('teleportGrid').innerHTML = TELEPORT_SPOTS.map((s) => `<button type="button" class="btn-glass btn-sm" data-tp="${s.id}" style="justify-content:center;">${s.label}</button>`).join('');
    $('teleportGrid').querySelectorAll('[data-tp]').forEach((b) => b.addEventListener('click', async () => {
      const sp = TELEPORT_SPOTS.find((x) => x.id === b.dataset.tp); if (!sp) return;
      if (currentMapId !== 'los-bay') await switchMap('los-bay');
      placeCarAt(new THREE.Vector3(sp.x, sp.y, sp.z), sp.yaw);
      showToast(`Teleported: ${sp.label}`);
      closeG();
    }));
  }
  $('btnRunCheat')?.addEventListener('click', () => {
    const inp = $('cheatInput'); if (!inp) return;
    trainerApi.runCode(inp.value); inp.value = '';
  });
  $('cheatInput')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { trainerApi.runCode(e.target.value); e.target.value = ''; }
  });
  $('btnHudMods')?.addEventListener('click', () => openG('mods'));

  // Drawer open/close (releases pointer lock cleanly so cursor returns immediately!)
  const exitLock = () => { try { if (document.pointerLockElement) document.exitPointerLock(); } catch {} };
  const tryLock = () => {
    if (isTouchDevice || !gameStarted || photoMode || $('garageOverlay').classList.contains('open')) return;
    try {
      const p = renderer?.domElement?.requestPointerLock?.();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch {}
  };
  const openG = (tab = null) => { exitLock(); if (tab) switchTab(tab); $('garageOverlay').classList.add('open'); };
  const closeG = () => $('garageOverlay').classList.remove('open');
  $('btnOpenMapsStart').addEventListener('click', () => openG('maps'));
  $('btnOpenGarageStart').addEventListener('click', () => openG('cars'));
  $('btnHudGarage').addEventListener('click', () => openG());
  $('btnCloseGarage').addEventListener('click', closeG);
  $('garageOverlay').addEventListener('click', (e) => { if (e.target === $('garageOverlay')) closeG(); });
  syncTrainerUI();

  const cycleWeather = () => {
    const idx = WEATHER_MODES.findIndex((w) => w.id === currentWeather);
    setWeather(WEATHER_MODES[(idx + 1) % WEATHER_MODES.length].id);
  };
  $('btnMoodCycleStart').addEventListener('click', cycleWeather);
  $('moodBadge').addEventListener('click', cycleWeather);

  const syncTouchToggle = () => {
    const on = gameStarted && touchControlsEnabled && !photoMode;
    $('touchControls').classList.toggle('active', on);
    $('driveHUD').classList.toggle('touch-on', on);
    $('btnHudTouch').classList.toggle('active', touchControlsEnabled);
  };
  $('btnHudTouch').addEventListener('click', () => { touchControlsEnabled = !touchControlsEnabled; syncTouchToggle(); showToast(touchControlsEnabled ? 'Touch Controls ON' : 'Touch Controls OFF'); });

  const togglePhoto = () => {
    photoMode = !photoMode;
    $('driveHUD').classList.toggle('photo-hide', photoMode);
    $('photoExitBtn').classList.toggle('show', photoMode);
    syncTouchToggle();
    if (photoMode) showToast('Photo Mode • Press [P] or Exit to resume');
  };
  $('btnHudPhoto').addEventListener('click', togglePhoto);
  $('photoExitBtn').addEventListener('click', togglePhoto);

  $('btnStartDrive').addEventListener('click', () => {
    clearAllInputs(); gameStarted = true; document.body.classList.add('driving');
    camModeIdx = 0; lapStartMs = performance.now();
    $('startOverlay').classList.remove('open'); $('driveHUD').classList.add('active');
    syncTouchToggle(); audioEngine.ensure(); audioEngine.resume();
    tryLock();
  });

  const cycleCam = () => { camModeIdx = (camModeIdx + 1) % CAM_MODES.length; $('hudCamName').textContent = CAM_MODES[camModeIdx]; showToast(CAM_MODES[camModeIdx]); };
  $('btnHudCam').addEventListener('click', cycleCam);
  $('btnHudLights').addEventListener('click', () => { setHeadlights(!headlightsOn); showToast(headlightsOn ? 'Headlights On' : 'Headlights Off'); });
  $('btnHudReset').addEventListener('click', resetCar);
  $('btnHudSound').addEventListener('click', () => {
    const muted = audioEngine.toggleMute();
    $('btnHudSound').textContent = muted ? 'Muted' : 'Audio';
  });

  window.addEventListener('keydown', (e) => {
    if (document.activeElement?.tagName === 'INPUT') return;
    keys[e.code] = true;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    if (e.code === 'KeyB') lookBack = true;
    if (e.code === 'KeyG') { const open = $('garageOverlay').classList.toggle('open'); if (open) exitLock(); }
    if (e.code === 'F4') { e.preventDefault(); switchTab('mods'); const open = $('garageOverlay').classList.toggle('open'); if (open) exitLock(); }
    if (e.code === 'F9') { e.preventDefault(); trainerApi?.toggleFly(); }
    if (e.code === 'KeyC') cycleCam();
    if (e.code === 'KeyH') setHeadlights(!headlightsOn);
    if (e.code === 'KeyR') resetCar();
    if (e.code === 'KeyP') togglePhoto();
    if (e.code === 'KeyM') { const muted = audioEngine.toggleMute(); $('btnHudSound').textContent = muted ? 'Muted' : 'Audio'; }
    if (e.code === 'KeyT') cycleWeather();
    if (e.code === 'Escape') { closeG(); if (photoMode) togglePhoto(); }
  });
  window.addEventListener('keyup', (e) => { keys[e.code] = false; if (e.code === 'KeyB') lookBack = false; });
  window.addEventListener('blur', () => { clearAllInputs(); lookBack = false; });
  document.addEventListener('visibilitychange', () => { if (document.hidden) clearAllInputs(); });

  // True Pointer-Lock Mouse-Look (cursor hides automatically during gameplay!)
  document.addEventListener('pointerlockchange', () => {
    pointerLocked = document.pointerLockElement === renderer?.domElement;
    document.body.classList.toggle('pointer-locked', pointerLocked);
  });
  window.addEventListener('mousemove', (e) => {
    if (!pointerLocked || !gameStarted) return;
    if (camModeIdx === 4) {
      orbitAngle -= e.movementX * 0.0042;
      orbitPitch = Math.max(0.08, Math.min(0.72, orbitPitch + e.movementY * 0.0032));
    } else {
      lookYawOffset -= e.movementX * 0.0034;
      lookPitchOffset = Math.max(0.06, Math.min(0.72, lookPitchOffset + e.movementY * 0.0026));
      lastMouseLookMs = performance.now();
    }
  });

  const wrap = $('canvasWrap'); wrap.style.touchAction = 'none';
  wrap.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && gameStarted && !$('garageOverlay').classList.contains('open') && !photoMode && !pointerLocked) {
      tryLock();
    }
    if (activePointers.has(e.pointerId) || orbitPointerId !== null) return;
    orbitPointerId = e.pointerId; lastDragX = e.clientX; lastDragY = e.clientY;
  });
  window.addEventListener('pointermove', (e) => {
    if (pointerLocked || e.pointerId !== orbitPointerId) return;
    const dx = e.clientX - lastDragX, dy = e.clientY - lastDragY;
    if (!gameStarted || camModeIdx === 4) {
      orbitAngle -= dx * 0.006;
      orbitPitch = Math.max(0.08, Math.min(0.68, orbitPitch + dy * 0.0042));
    } else {
      lookYawOffset -= dx * 0.0052;
      lookPitchOffset = Math.max(0.06, Math.min(0.72, lookPitchOffset + dy * 0.0038));
      lastMouseLookMs = performance.now();
    }
    lastDragX = e.clientX; lastDragY = e.clientY;
  });
  const endOrbit = (e) => { if (e.pointerId === orbitPointerId) orbitPointerId = null; };
  window.addEventListener('pointerup', endOrbit); window.addEventListener('pointercancel', endOrbit);

  bindTouchControls(); syncTouchToggle();
}

// ---------------------------------------------------------------------------
// Main Fixed-Timestep 60 FPS Loop
// ---------------------------------------------------------------------------
let lastT = performance.now();
function animate(now) {
  requestAnimationFrame(animate);
  const rawDt = Math.min(0.05, Math.max(0.001, (now - lastT) / 1000));
  lastT = now;
  const dt = rawDt * (gameStarted ? trainerState.timeScale : 1.0);

  // Auto 24-Hour Day/Night Clock progression
  if (trainerState.autoClock) {
    trainerState.clockHour = (trainerState.clockHour + rawDt * 0.28) % 24;
    worldFX.applyClockHour(trainerState.clockHour, sunLight, hemiLight, renderer, activeMapInfo?.buildingMats || [], activeMapInfo?.lampMats || [], rimLight);
    if (now % 500 < 24 && $('moodBadge')) $('moodBadge').textContent = formatClockHour(trainerState.clockHour);
  }

  fpsFrames++;
  if (now - fpsTimer >= 1000) {
    const fpsNow = fpsFrames;
    $('fpsBadge').textContent = `${fpsNow} FPS`;
    // Smart adaptive DPR auto-tuning (replaces manual Graphics Quality buttons!)
    if (gameStarted && !isTouchDevice) {
      const maxDpr = Math.min(window.devicePixelRatio || 1, 1.75);
      if (fpsNow < 26 && autoDpr > 1.0) { autoDpr = Math.max(1.0, autoDpr - 0.15); renderer.setPixelRatio(autoDpr); }
      else if (fpsNow > 55 && autoDpr < maxDpr) { autoDpr = Math.min(maxDpr, autoDpr + 0.1); renderer.setPixelRatio(autoDpr); }
    }
    fpsFrames = 0; fpsTimer = now;
  }

  const tune = missionSys.getTuningMultipliers();
  const hProf = getHandlingProfile(currentCarDef.id);
  const gas = gameStarted && !photoMode && Boolean(keys['KeyW'] || keys['ArrowUp'] || touch.gas);
  const brake = gameStarted && !photoMode && Boolean(keys['KeyS'] || keys['ArrowDown'] || touch.brake);
  const left = gameStarted && !photoMode && Boolean(keys['KeyA'] || keys['ArrowLeft'] || touch.left);
  const right = gameStarted && !photoMode && Boolean(keys['KeyD'] || keys['ArrowRight'] || touch.right);
  const handbrake = gameStarted && !photoMode && Boolean(keys['Space'] || touch.handbrake);
  const flyDown = gameStarted && !photoMode && Boolean(keys['ControlLeft'] || keys['KeyQ']);
  const wantsNitro = gameStarted && !photoMode && Boolean(keys['ShiftLeft'] || keys['ShiftRight'] || touch.nitro) && gas && nitroAmount > 0.04;

  if (wantsNitro) nitroAmount = Math.max(0, nitroAmount - dt * (0.25 / tune.turbo));
  else nitroAmount = Math.min(1, nitroAmount + dt * (0.14 * tune.turbo));

  // Silky exponential steering ramp (smooth turn-in + crisp self-centering!)
  const steerInput = (left ? 1 : 0) - (right ? 1 : 0);
  const steerRate = Math.abs(steerInput) > 0.01 ? 6.5 : 10.5;
  steerSmooth += (steerInput - steerSmooth) * (1 - Math.exp(-steerRate * dt));
  currentSteerVis += (steerSmooth * 0.46 - currentSteerVis) * (1 - Math.exp(-12 * dt));

  let carYaw = 0, isOffRoad = false, anyGrounded = true;
  if (rapierReady && world && chassisBody && vehicleController && trainerState.flyMode && gameStarted) {
    // Smooth 3D Car Fly Mode ([F9])!
    currentSpeedKmh = stepFlyMode(chassisBody, rawDt, {
      steer: steerInput, gas, brake, up: Boolean(keys['Space'] || touch.handbrake), down: flyDown, nitro: wantsNitro,
    }, trainerState.boostMult);
    const t = chassisBody.translation(), r = chassisBody.rotation();
    prevCarPos.set(t.x, t.y, t.z); currCarPos.set(t.x, t.y, t.z);
    prevCarQuat.set(r.x, r.y, r.z, r.w); currCarQuat.set(r.x, r.y, r.z, r.w);
    carRoot.position.set(t.x, t.y, t.z); carRoot.quaternion.set(r.x, r.y, r.z, r.w);
    _euler.setFromQuaternion(carRoot.quaternion, 'YXZ'); carYaw = _euler.y;
    anyGrounded = false;
  } else if (rapierReady && world && chassisBody && vehicleController) {
    physicsAccum += dt;
    let steps = 0;
    const boostSlider = trainerState.boostMult;
    const maxSpd = (currentCarDef.topSpeed || 315) * tune.engine * (boostSlider > 1 ? 1 + (boostSlider - 1) * 0.25 : 1);
    const baseForce = (currentCarDef.accel || 78) * 235 * tune.engine * boostSlider;
    const gripScale = (currentCarDef.grip || 1.0) * tune.tires;
    const boostMult = wantsNitro ? 1.85 : 1.0;
    let groundedWheels = 0;

    while (physicsAccum >= FIXED_DT && steps < 3) {
      const speedMs = -vehicleController.currentVehicleSpeed();
      const speedKmh = Math.abs(speedMs) * 3.6;

      groundedWheels = 0;
      for (let wi = 0; wi < 4; wi++) if (vehicleController.wheelIsInContact(wi)) groundedWheels++;

      // Authentic Powered Drifting / Donut / Powerslide Handling!
      const isDriftHeld = handbrake && speedKmh > 14;
      const isPoweredDrift = isDriftHeld && gas;
      const maxSteer = Math.max(hProf.steerHigh * 0.92, (isDriftHeld ? hProf.steerLow * 1.18 : hProf.steerLow) - speedKmh * 0.0012);
      vehicleController.setWheelSteering(0, steerSmooth * maxSteer);
      vehicleController.setWheelSteering(1, steerSmooth * maxSteer);

      let engineForce = 0;
      if (gas && speedKmh < (wantsNitro ? maxSpd + 85 : maxSpd)) engineForce = -baseForce * (isPoweredDrift ? boostMult * 1.12 : boostMult);
      else if (brake && speedMs < 2.2) engineForce = baseForce * 0.65;

      // When GAS + SPACE held together, rear brakes release so rear wheels SPIN & power huge smoky drifts!
      const brakeForce = ((brake && speedMs > 2.2) ? 480 : ((handbrake && !gas) ? 540 : 0)) * tune.brakes;
      vehicleController.setWheelEngineForce(0, engineForce * (isPoweredDrift ? 0.16 : hProf.frontBias));
      vehicleController.setWheelEngineForce(1, engineForce * (isPoweredDrift ? 0.16 : hProf.frontBias));
      vehicleController.setWheelEngineForce(2, engineForce * (isPoweredDrift ? 0.84 : hProf.rearBias));
      vehicleController.setWheelEngineForce(3, engineForce * (isPoweredDrift ? 0.84 : hProf.rearBias));
      vehicleController.setWheelBrake(0, handbrake ? 0 : brakeForce * hProf.brakeBiasF);
      vehicleController.setWheelBrake(1, handbrake ? 0 : brakeForce * hProf.brakeBiasF);
      vehicleController.setWheelBrake(2, brakeForce * (handbrake ? 1.05 : (1 - hProf.brakeBiasF * 0.5)));
      vehicleController.setWheelBrake(3, brakeForce * (handbrake ? 1.05 : (1 - hProf.brakeBiasF * 0.5)));
      // Sharp front bite + loose sliding rear lateral stiffness = instant epic controllable 35-60° drifts!
      const fGrip = (isDriftHeld ? hProf.frontGrip * 1.45 : hProf.frontGrip) * gripScale;
      const rGrip = (isDriftHeld ? Math.min(0.46, hProf.driftSlip * 0.48) : hProf.rearGrip) * gripScale;
      vehicleController.setWheelFrictionSlip(0, fGrip);
      vehicleController.setWheelFrictionSlip(1, fGrip);
      vehicleController.setWheelFrictionSlip(2, rGrip);
      vehicleController.setWheelFrictionSlip(3, rGrip);
      vehicleController.setWheelSideFrictionStiffness(0, isDriftHeld ? hProf.sideStiffF * 1.42 : hProf.sideStiffF);
      vehicleController.setWheelSideFrictionStiffness(1, isDriftHeld ? hProf.sideStiffF * 1.42 : hProf.sideStiffF);
      vehicleController.setWheelSideFrictionStiffness(2, isDriftHeld ? 0.28 : hProf.sideStiffR);
      vehicleController.setWheelSideFrictionStiffness(3, isDriftHeld ? 0.28 : hProf.sideStiffR);

      if (groundedWheels > 0) {
        // Clamped smooth downforce — NEVER crushes suspension into pogo bounce at 250+ km/h!
        const df = Math.min(16500, hProf.downforceBase * 0.78 + speedMs * speedMs * 2.1);
        chassisBody.applyImpulse({ x: 0, y: -df * FIXED_DT, z: 0 }, true);
        if (gas && speedKmh < (wantsNitro ? maxSpd + 55 : maxSpd)) {
          const rQ = chassisBody.rotation();
          _q1.set(rQ.x, rQ.y, rQ.z, rQ.w);
          _v4.set(0, 0, -1).applyQuaternion(_q1); _v4.y = 0;
          if (_v4.lengthSq() > 1e-4) {
            _v4.normalize();
            const pushN = (wantsNitro ? 8400 : (isPoweredDrift ? 1900 : 4900)) * tune.engine * boostSlider * FIXED_DT;
            chassisBody.applyImpulse({ x: _v4.x * pushN, y: 0, z: _v4.z * pushN }, true);
          }
        }
      }
      const av = chassisBody.angvel();
      chassisBody.setAngvel({ x: av.x * 0.72, y: av.y * (isDriftHeld ? 0.96 : 0.95), z: av.z * 0.72 }, true);
      if (Math.abs(steerSmooth) > 0.03 && speedKmh > 8) {
        const mult = isDriftHeld ? 2.85 : 0.78;
        const yAssist = steerSmooth * Math.min(1, speedKmh / 20) * (speedMs >= 0 ? 1 : -1) * hProf.yawTorque * mult;
        chassisBody.applyTorqueImpulse({ x: 0, y: yAssist * FIXED_DT, z: 0 }, true);
      }
      const rCur = chassisBody.rotation();
      _v4.set(0, 1, 0).applyQuaternion(_q1.set(rCur.x, rCur.y, rCur.z, rCur.w));
      if (_v4.y < 0.28) {
        const tC = chassisBody.translation();
        chassisBody.setAngvel({ x: 0, y: 0, z: 0 }, true);
        chassisBody.setTranslation({ x: tC.x, y: tC.y + 0.9, z: tC.z }, true);
        chassisBody.setRotation({ x: 0, y: _q1.y, z: 0, w: Math.max(0.01, _q1.w) }, true);
      }
      // Capture previous physics transform before step for silky interpolation!
      const tp = chassisBody.translation(), rp = chassisBody.rotation();
      prevCarPos.set(tp.x, tp.y, tp.z); prevCarQuat.set(rp.x, rp.y, rp.z, rp.w);
      vehicleController.updateVehicle(FIXED_DT);
      world.timestep = FIXED_DT; world.step();
      const tn = chassisBody.translation(), rn = chassisBody.rotation();
      currCarPos.set(tn.x, tn.y, tn.z); currCarQuat.set(rn.x, rn.y, rn.z, rn.w);
      physicsAccum -= FIXED_DT; steps++;
    }

    // Interpolated visual transform (ZERO sawtooth jitter at high speed!)
    const alpha = Math.max(0, Math.min(1, physicsAccum / FIXED_DT));
    carRoot.position.lerpVectors(prevCarPos, currCarPos, alpha);
    carRoot.quaternion.slerpQuaternions(prevCarQuat, currCarQuat, alpha);
    const t = currCarPos;
    const speedMs = -vehicleController.currentVehicleSpeed();
    currentSpeedKmh = Math.abs(speedMs) * 3.6;
    anyGrounded = groundedWheels > 0;
    _euler.setFromQuaternion(carRoot.quaternion, 'YXZ'); carYaw = _euler.y;
    wheelSpinAngle -= speedMs * dt * 2.8;
    if (t.y < minSafeWorldY) resetCar();

    for (let i = 0; i < dynamicProps.length; i++) {
      const dp = dynamicProps[i], pt = dp.body.translation(), pr = dp.body.rotation();
      dp.mesh.position.set(pt.x, pt.y, pt.z); dp.mesh.quaternion.set(pr.x, pr.y, pr.z, pr.w);
    }

    if (activeMapInfo?.cityMeta) {
      if (activeMapInfo.cityMeta.isCity) {
        const onCity = Math.abs(t.x) <= HIGHWAY_RING + 36 && Math.abs(t.z) <= HIGHWAY_RING + 36;
        const onAirport = t.x >= -410 && t.x <= -260 && t.z >= -255 && t.z <= 235;
        const onDockyard = t.x >= -42 && t.x <= 198 && t.z >= 256 && t.z <= 382;
        const onBridgeOrPier = t.x > 268 && t.x <= 415 && (Math.abs(t.z) <= 12 || Math.abs(t.z + 232) <= 10 || Math.abs(t.z - 112) <= 10);
        const onObservatory = t.x >= -276 && t.x <= -204 && t.z >= -376 && t.z <= -232;
        isOffRoad = !(onCity || onAirport || onDockyard || onBridgeOrPier || onObservatory);
      } else {
        isOffRoad = activeMapInfo.cityMeta.nearestTrack(t.x, t.z).dist > activeMapInfo.cityMeta.halfW + 1.0;
      }
    }
  } else {
    const accel = (gas ? (wantsNitro ? 40 : 25) * tune.engine : 0) - (brake ? 28 * tune.brakes : 0);
    fbState.speed = Math.max(-24, Math.min(82 * tune.engine, fbState.speed + accel * dt));
    fbState.speed *= Math.pow(handbrake ? 0.35 : 0.78, dt);
    fbState.yaw += steerInput * Math.min(1, Math.abs(fbState.speed) * 0.08) * 2.1 * dt * (fbState.speed >= 0 ? 1 : -1);
    fbState.x -= Math.sin(fbState.yaw) * fbState.speed * dt;
    fbState.z -= Math.cos(fbState.yaw) * fbState.speed * dt;
    carRoot.position.set(fbState.x, fbState.y, fbState.z);
    carRoot.rotation.set(0, fbState.yaw, 0); carYaw = fbState.yaw;
    currentSpeedKmh = Math.abs(fbState.speed) * 3.6; wheelSpinAngle -= fbState.speed * dt * 2.8;
  }

  const carPos = carRoot.position;
  // Real physics lateral slip speed & velocity for authentic drift smoke, skids & dust!
  let velX = 0, velZ = 0, slipSpeed = 0;
  if (rapierReady && chassisBody) {
    const lv = chassisBody.linvel();
    velX = lv.x; velZ = lv.z;
    const rx = Math.cos(carYaw), rz = -Math.sin(carYaw);
    slipSpeed = Math.abs(velX * rx + velZ * rz);
  }
  const launching = gas && anyGrounded && currentSpeedKmh > 4 && currentSpeedKmh < 42;
  const sliding = anyGrounded && currentSpeedKmh > 14 && (handbrake || slipSpeed > 2.6 || (Math.abs(steerSmooth) > 0.42 && currentSpeedKmh > 58));
  if (sliding || launching || (isOffRoad && currentSpeedKmh > 18) || (worldFX.raining && currentSpeedKmh > 48)) {
    const pKind = isOffRoad ? 'dust' : (worldFX.raining ? 'spray' : 'smoke');
    const pInt = sliding ? Math.min(1.45, 0.88 + slipSpeed * 0.09 + (handbrake ? 0.35 : 0)) : (launching ? 0.9 : 0.75);
    _v1.set(-0.90, -0.34, 1.38).applyMatrix4(carRoot.matrixWorld);
    _v2.set(0.90, -0.34, 1.38).applyMatrix4(carRoot.matrixWorld);
    if (sliding) {
      // Dense billowing twin-layer rubber vapor (inner white core + outer curling cloud!)
      worldFX.spawnSmokeBurst(_v1, pKind, velX, velZ, pInt);
      worldFX.spawnSmokeBurst(_v2, pKind, velX, velZ, pInt);
    } else if (Math.random() < 0.78) {
      worldFX.spawnPuff(_v1, pKind, velX, velZ, pInt, false);
      worldFX.spawnPuff(_v2, pKind, velX, velZ, pInt, false);
    }
    if (!isOffRoad && sliding) worldFX.dropSkidPair(carRoot.matrixWorld, carPos, carYaw, carPos.y - 0.52);
  }
  if (wantsNitro && Math.random() < 0.45) {
    _v1.set((Math.random() < 0.5 ? -0.42 : 0.42), -0.18, 2.35).applyMatrix4(carRoot.matrixWorld);
    worldFX.spawnPuff(_v1, 'exhaust', velX * 0.3, velZ * 0.3, 0.7);
  }

  // Wheel spin / steer & lights / nitro flames
  for (let i = 0; i < carWheelNodes.length; i++) {
    const w = carWheelNodes[i];
    if (w.isApex) {
      w.obj.rotation.order = 'YXZ';
      w.obj.rotation.y = w.isFront ? currentSteerVis : 0;
      for (let j = 0; j < w.spinParts.length; j++) w.spinParts[j].rotation.x = wheelSpinAngle;
    } else if (w.isFerrari) { w.obj.rotation.order = 'YXZ'; w.obj.rotation.x = wheelSpinAngle; w.obj.rotation.y = w.isFront ? currentSteerVis : 0; }
    else w.obj.rotation.x = wheelSpinAngle;
  }
  const braking = brake || handbrake;
  for (let i = 0; i < brakeLightMats.length; i++) if ('emissiveIntensity' in brakeLightMats[i]) brakeLightMats[i].emissiveIntensity = braking ? 4.0 : (headlightsOn ? 2.4 : 1.75);
  if (nitroFlameL && nitroFlameR) {
    const fOp = wantsNitro ? (0.78 + Math.random() * 0.22) : 0;
    nitroFlameL.material.opacity = fOp; nitroFlameR.material.opacity = fOp;
    const sc = wantsNitro ? (0.9 + Math.random() * 0.45) : 0.5;
    nitroFlameL.scale.set(1, 1, sc); nitroFlameR.scale.set(1, 1, sc);
  }

  // Update world systems (city traffic lights, yachts, landmarks, service bays!)
  const isCityMap = Boolean(activeMapInfo?.cityMeta?.isCity);
  activeMapInfo?.update?.(dt, now, carPos, (bay) => {
    nitroAmount = 1.0;
    audioEngine.playChime(587, 880);
    if (bay.kind === 'spray') {
      const nextPaint = PAINT_SWATCHES[Math.floor(Math.random() * PAINT_SWATCHES.length)].hex;
      applyPaint(nextPaint, currentFinishId);
      showBanner('PAY & SPRAY', 'Fresh Paint + 100% Nitro!');
    } else {
      showBanner('BAY FUEL', '100% Nitro Refilled!');
    }
  });
  worldFX.update(dt, now, carPos, audioEngine);

  const blips = trafficSys.update(dt, now, carPos, currentSpeedKmh, lapCount, {
    onNearMiss: (spd) => { if (gameStarted) missionSys.onNearMiss(spd); },
    onCollision: (nx, nz, intensity) => {
      audioEngine.playCollision(intensity);
      if (rapierReady && chassisBody) chassisBody.applyImpulse({ x: nx * 5200 * intensity, y: 0, z: nz * 5200 * intensity }, true);
      if (gameStarted && intensity > 0.25) showBanner('IMPACT', 'Watch the traffic!');
    },
  });

  if (gameStarted) {
    missionSys.update(dt, now, carPos, currentSpeedKmh, sliding && !isOffRoad, anyGrounded, isCityMap);
  }
  if ($('speedVignette')) {
    $('speedVignette').style.opacity = wantsNitro && gameStarted ? String(Math.min(0.75, 0.25 + currentSpeedKmh / 480)) : '0';
  }

  // Shadow frustum tracking synced directly to sky uSunDir so sun, shadows & road/ocean glitter align!
  const sd = worldFX.skyMat.uniforms.uSunDir.value;
  sunLight.position.set(carPos.x + sd.x * 135, carPos.y + Math.max(28, sd.y * 135), carPos.z + sd.z * 135);
  sunLight.target.position.set(carPos.x, carPos.y, carPos.z); sunLight.target.updateMatrixWorld();

  // 5 Camera Modes + Pointer-Lock Free Look + Smooth Auto-Recenter + Look-Back [B]
  if (!gameStarted || camModeIdx === 4) {
    if (!pointerLocked && orbitPointerId === null && !gameStarted) orbitAngle += rawDt * 0.14;
    const dist = gameStarted ? orbitDist : 5.95;
    _v1.set(carPos.x + Math.sin(orbitAngle) * Math.cos(orbitPitch) * dist, carPos.y + Math.sin(orbitPitch) * dist + 0.58, carPos.z + Math.cos(orbitAngle) * Math.cos(orbitPitch) * dist);
    camera.position.lerp(_v1, 1 - Math.exp(-7 * rawDt));
    camera.lookAt(carPos.x, carPos.y + 0.78, carPos.z - 0.65);
  } else if (lookBack) {
    _v1.set(0, 2.35, -7.2).applyMatrix4(carRoot.matrixWorld);
    _v2.set(0, 0.95, 18).applyMatrix4(carRoot.matrixWorld);
    camera.position.copy(_v1); camera.lookAt(_v2);
  } else if (camModeIdx === 2) {
    _v1.set(0, 1.18, -1.05).applyMatrix4(carRoot.matrixWorld);
    _v2.set(0, 0.95, -24).applyMatrix4(carRoot.matrixWorld);
    camera.position.copy(_v1); camera.lookAt(_v2);
  } else if (camModeIdx === 3) {
    _v1.set(0, 0.62, -2.05).applyMatrix4(carRoot.matrixWorld);
    _v2.set(0, 0.62, -28).applyMatrix4(carRoot.matrixWorld);
    camera.position.copy(_v1); camera.lookAt(_v2);
  } else {
    // Auto-recenter mouse look gently after 2.2s idle while driving forward!
    if (now - lastMouseLookMs > 2200 && currentSpeedKmh > 12) {
      lookYawOffset *= Math.exp(-2.8 * rawDt);
      lookPitchOffset += (0.22 - lookPitchOffset) * (1 - Math.exp(-2.2 * rawDt));
    }
    const baseDist = camModeIdx === 1 ? 10.6 : 7.0 + Math.min(1.6, (currentSpeedKmh / 340) * 1.6);
    const orbitYaw = carYaw + lookYawOffset;
    const ch = Math.sin(lookPitchOffset) * baseDist + 1.15;
    const flatR = Math.cos(lookPitchOffset) * baseDist;
    _v1.set(
      carPos.x + Math.sin(orbitYaw) * flatR,
      Math.max(carPos.y + 1.1, carPos.y + ch),
      carPos.z + Math.cos(orbitYaw) * flatR
    );
    // Gentle smooth sine rumble ONLY at extreme nitro speed (ZERO random flicker!)
    if (wantsNitro && currentSpeedKmh > 180) {
      _v1.y += Math.sin(now * 0.045) * 0.014;
    }
    _v2.set(
      carPos.x - Math.sin(orbitYaw) * 4.5,
      carPos.y + 1.02,
      carPos.z - Math.cos(orbitYaw) * 4.5
    );
    // Frame-rate independent silky exponential damping (rock-solid at 30/60/120+ FPS!)
    camSmoothPos.lerp(_v1, 1 - Math.exp(-10.5 * rawDt));
    camSmoothLook.lerp(_v2, 1 - Math.exp(-14.0 * rawDt));
    camera.position.copy(camSmoothPos); camera.lookAt(camSmoothLook);
    camRollVis += (-steerSmooth * Math.min(1, currentSpeedKmh / 160) * 0.02 - camRollVis) * (1 - Math.exp(-7 * rawDt));
    camera.rotateZ(camRollVis);
  }

  const targetFov = gameStarted ? (56 + Math.min(19, currentSpeedKmh * 0.055) + (wantsNitro ? 9 : 0)) : 46;
  if (Math.abs(targetFov - camera.fov) > 0.06) { camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 6); camera.updateProjectionMatrix(); }

  audioEngine.update({
    active: gameStarted, speedKmh: currentSpeedKmh, throttle: gas ? 1 : 0,
    drifting: sliding, offRoad: isOffRoad, boosting: wantsNitro, raining: worldFX.raining,
  });

  if (gameStarted && !photoMode) {
    const spd = Math.round(currentSpeedKmh);
    const gr = computeGearAndRpm(spd, hProf.gears, gas, brake);
    $('speedVal').textContent = spd;
    $('gearVal').textContent = trainerState.flyMode ? 'FLY' : gr.gear;
    $('rpmFill').style.width = `${Math.round(gr.rpm * 100)}%`;
    $('nitroFill').style.width = `${Math.round(nitroAmount * 100)}%`;
    $('nitroPct').textContent = `${Math.round(nitroAmount * 100)}%`;

    if (activeMapInfo?.cityMeta?.pts) {
      const m = activeMapInfo.cityMeta;
      if (Math.hypot(carPos.x - m.halfPos.x, carPos.z - m.halfPos.z) < 46) passedHalfway = true;
      if (passedHalfway && Math.hypot(carPos.x - m.startPos.x, carPos.z - m.startPos.z) < 28) {
        const lapMs = now - lapStartMs;
        if (bestLapMs === null || lapMs < bestLapMs) bestLapMs = lapMs;
        missionSys.addCash(currentMode === 'race' ? (blips.rank === 1 ? 1500 : 600) : 400, `LAP ${lapCount} • ${fmtTime(lapMs)}`);
        lapCount++; passedHalfway = false; lapStartMs = now;
      }
      if (now - lastLapHudMs > 100) {
        lastLapHudMs = now;
        if ($('lapBadge').classList.contains('show')) $('lapBadge').textContent = `LAP ${lapCount} • ${fmtTime(now - lapStartMs)}`;
        if (currentMode === 'race' && $('posBadge').classList.contains('show')) $('posBadge').textContent = `POS ${blips.rank}/${blips.totalRacers}`;
      }
    }

    minimapTimer += dt;
    if (minimapTimer >= 0.1) { minimapTimer = 0; renderMinimap(carPos.x, carPos.z, carYaw, blips); }
  }

  if (usePostFX && composer) composer.render();
  else renderer.render(scene, camera);
}

// ---------------------------------------------------------------------------
// Boot Sequence
// ---------------------------------------------------------------------------
async function boot() {
  setLoadProgress(10, 'Initializing WebGL2 HDR Renderer...');
  renderer = new THREE.WebGLRenderer({ antialias: !isTouchDevice, powerPreference: 'high-performance' });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isTouchDevice ? 1.25 : 1.75));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.04;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  $('canvasWrap').appendChild(renderer.domElement);

  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x2c7ee0);
  scene.fog = new THREE.FogExp2(0xb9dcf6, 0.00052);
  camera = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 0.6, 1400);
  pmremGen = new THREE.PMREMGenerator(renderer); pmremGen.compileEquirectangularShader();

  if (!isTouchDevice) {
    try {
      composer = new EffectComposer(renderer);
      composer.addPass(new RenderPass(scene, camera));
      bloomPass = new UnrealBloomPass(new THREE.Vector2(Math.floor(window.innerWidth / 2), Math.floor(window.innerHeight / 2)), 0.14, 0.35, 0.92);
      composer.addPass(bloomPass);
      composer.addPass(new OutputPass());
    } catch { composer = null; }
  }

  sunLight = new THREE.DirectionalLight(0xfff4dc, 2.85);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(isTouchDevice ? 1024 : 2048, isTouchDevice ? 1024 : 2048);
  sunLight.shadow.camera.near = 10; sunLight.shadow.camera.far = 220;
  sunLight.shadow.camera.left = -38; sunLight.shadow.camera.right = 38;
  sunLight.shadow.camera.top = 38; sunLight.shadow.camera.bottom = -38;
  sunLight.shadow.bias = -0.00035; sunLight.shadow.normalBias = 0.025;
  scene.add(sunLight, sunLight.target);
  // Cool sky fill / rim light for cinematic car & skyscraper silhouette separation!
  rimLight = new THREE.DirectionalLight(0x93c5fd, 0.88);
  rimLight.position.set(-70, 55, 85);
  scene.add(rimLight);
  hemiLight = new THREE.HemisphereLight(0xc4e2ff, 0x524c3e, 0.95); scene.add(hemiLight);

  texLoader = new THREE.TextureLoader(); texLoader.setCrossOrigin('anonymous');
  gltfLoader = new GLTFLoader();
  const dracoLoader = new DRACOLoader(); dracoLoader.setDecoderPath('https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/libs/draco/gltf/');
  gltfLoader.setDRACOLoader(dracoLoader);
  rgbeLoader = new RGBELoader();

  texBank = new TextureBank(texLoader, isTouchDevice, renderer.capabilities.getMaxAnisotropy());
  audioEngine = new AudioEngine();
  worldFX = new WorldFX(scene, texBank);
  worldFX.init();
  trafficSys = new TrafficAndRivals(scene, gltfLoader);
  missionSys = new MissionSystem(scene, showBanner, updateCashHUD, audioEngine);

  setLoadProgress(26, 'Booting Rapier3D Rust → WASM Physics...');
  try {
    await RAPIER.init();
    world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    rapierReady = true;
    $('wasmBadge').textContent = 'WASM Active'; $('wasmDot').style.background = '#30d158';
  } catch (e) {
    console.warn('Rapier WASM fallback:', e);
    $('wasmBadge').textContent = 'Arcade Physics'; $('wasmDot').style.background = '#ffd60a';
  }

  scene.add(carRoot); attachCarEffects(); buildVehiclePhysics();

  setLoadProgress(46, 'Building Los Bay City with Blender 5.3 Assets...');
  await switchMap('los-bay');

  setLoadProgress(74, 'Loading HDRI & NistoEra GT-53 Apex (.GLB)...');
  await Promise.allSettled([setWeather('day'), loadCarModel(CAR_CATALOG[0])]);

  applyAutoGraphics(); setupUI();
  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight; camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    if (composer) composer.setSize(window.innerWidth, window.innerHeight);
  });

  setLoadProgress(100, 'Ready');
  setTimeout(() => { $('loadingScreen').classList.add('hidden'); $('startOverlay').classList.add('open'); }, 220);
  lastT = performance.now();
  requestAnimationFrame(animate);
}

boot().catch((e) => { console.error('NistoEra 2.0 boot error:', e); setLoadProgress(100, 'Error: ' + e.message); });
