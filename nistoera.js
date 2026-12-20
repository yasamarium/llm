// NistoEra — Hyper-Realistic Open-World & F1 Circuit WebAssembly Driving Engine
// Three.js r160 PBR + HDRI + FBM Cloud Atmosphere + Bloom + Rapier3D WASM (Solid Off-Road Terrain)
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

// ---------------------------------------------------------------------------
// Configuration & Verified CC0 / MIT Online Assets
// ---------------------------------------------------------------------------
const WORLD_HALF = 206;
const RING_POS = 152;
const ROAD_W = 16;

const F1_CDN = 'https://cdn.jsdelivr.net/gh/Makakashan/F1TrackViewer@main/public';
const PROPS_CDN = 'https://cdn.jsdelivr.net/gh/kayquer/race-track-street-props-low-poly-3d@main/models';
const PMNDRS_TRACK_URL = 'https://cdn.jsdelivr.net/gh/pmndrs/racing-game@main/public/models/track-draco.glb';

const HDR_URLS = {
  sunset: 'https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/venice_sunset_1k.hdr',
  day: 'https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/kloofendal_48d_partly_cloudy_puresky_1k.hdr',
  night: 'https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/shanghai_bund_1k.hdr',
  fallbackSunset: 'https://cdn.jsdelivr.net/gh/mrdoob/three.js@r160/examples/textures/equirectangular/venice_sunset_1k.hdr',
  fallbackDay: 'https://cdn.jsdelivr.net/gh/mrdoob/three.js@r160/examples/textures/equirectangular/royal_esplanade_1k.hdr',
};

const PBR_TEX_URLS = {
  asphaltDiff: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/asphalt_04/asphalt_04_diff_1k.jpg',
  gravelDiff: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/gravel_road/gravel_road_diff_1k.jpg',
  grassDiff: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/sparse_grass/sparse_grass_diff_1k.jpg',
  concreteDiff: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/concrete_wall_004/concrete_wall_004_diff_1k.jpg',
};

const MAP_CATALOG = [
  { id: 'be-1925', name: 'Spa-Francorchamps', meta: '7.0 km • Real Elevation • F1', type: 'f1', defaultWidth: 15, treeColor: 0x26542d, water: false, samples: 400, hasWidths: true },
  { id: 'mc-1929', name: 'Monaco GP', meta: '3.3 km • Harbor Street • F1', type: 'f1', defaultWidth: 12.5, treeColor: 0x326939, water: true, samples: 340, hasWidths: false },
  { id: 'it-1922', name: 'Monza GP', meta: '5.8 km • High-Speed • F1', type: 'f1', defaultWidth: 15, treeColor: 0x2d6130, water: false, samples: 360, hasWidths: true },
  { id: 'jp-1962', name: 'Suzuka Circuit', meta: '5.8 km • Technical • F1', type: 'f1', defaultWidth: 14, treeColor: 0x285732, water: false, samples: 380, hasWidths: true },
  { id: 'gb-1948', name: 'Silverstone GP', meta: '5.9 km • Fast Sweeps • F1', type: 'f1', defaultWidth: 16, treeColor: 0x3b6932, water: false, samples: 360, hasWidths: true },
  { id: 'alpine-glb', name: 'Canyon Bridge', meta: '606 KB • 3D .GLB Track', type: 'glb', url: PMNDRS_TRACK_URL },
  { id: 'sector-01', name: 'Bay City Sector 01', meta: 'Open World • Ramps & City', type: 'city' },
];

const CAR_CATALOG = [
  {
    id: 'ferrari-458',
    name: 'Ferrari 458 Italia',
    meta: 'V8 • 1.68 MB • Draco PBR',
    tag: 'SUPERCAR',
    url: 'https://cdn.jsdelivr.net/gh/mrdoob/three.js@r160/examples/models/gltf/ferrari.glb',
    fallbackUrl: 'https://threejs.org/examples/models/gltf/ferrari.glb',
    defaultPaint: '#d91616',
    topSpeed: 315,
    accel: 78,
  },
  {
    id: 'concept-gt',
    name: 'Hyper Concept GT',
    meta: 'Electric AWD • 11.8 MB • Khronos PBR',
    tag: 'HYPERCAR',
    url: 'https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/CarConcept/glTF-Binary/CarConcept.glb',
    defaultPaint: '#f2f4f8',
    topSpeed: 340,
    accel: 88,
  },
  {
    id: 'coupe-gt',
    name: 'Classic Coupe GT',
    meta: 'Clearcoat • 5.4 MB • PBR',
    tag: 'CLASSIC',
    url: 'https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/ToyCar/glTF-Binary/ToyCar.glb',
    defaultPaint: '#0a84ff',
    topSpeed: 265,
    accel: 62,
  },
];

const PAINT_SWATCHES = [
  { name: 'Rosso Corsa', hex: '#d91616' },
  { name: 'Pearl White', hex: '#f2f4f8' },
  { name: 'Obsidian', hex: '#14161c' },
  { name: 'Miami Cyan', hex: '#00c7ff' },
  { name: 'Acid Lime', hex: '#8ef01a' },
  { name: 'Solar Gold', hex: '#f5b700' },
  { name: 'Royal Blue', hex: '#1d4ed8' },
  { name: 'Stealth Slate', hex: '#4a5568' },
];

const CAM_MODES = ['Chase Cam', 'Far Cinematic', 'Hood Cam', 'Orbit Showroom'];

// Zero-GC scratch objects for 60 FPS animate loop
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _v4 = new THREE.Vector3();
const _q1 = new THREE.Quaternion();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');
const _upVec = new THREE.Vector3(0, 1, 0);

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------
const isTouchDevice = ('ontouchstart' in window) || navigator.maxTouchPoints > 0 || window.innerWidth <= 900;
let touchControlsEnabled = isTouchDevice;

let scene, camera, renderer, composer = null, bloomPass = null, usePostFX = false;
let pmremGen, gltfLoader, rgbeLoader, texLoader;
let sunLight, hemiLight, skyDome, skyMat, oceanMesh, oceanMat, sunFlare;
let buildingMatsNight = [];
let lampGlowMats = [];
const hdrCache = {};
const propTemplateCache = {};
let pbrCache = { ready: false, asphaltDiff: null, gravelDiff: null, grassDiff: null, concreteDiff: null };
let foliageTexPine = null, foliageTexLeaf = null, barkTex = null;

// Physics (Rapier3D WASM with fixed-timestep accumulator)
let rapierReady = false;
let world = null;
let chassisBody = null;
let vehicleController = null;
let physicsAccum = 0;
const FIXED_DT = 1 / 60;
const dynamicProps = [];

// Active Map State
let activeMapDef = MAP_CATALOG[0];
let activeMapGroup = null;
let activeMapBodies = [];
let activeCircuitMeta = null; // { pts, coarsePts, halfW, bounds, startPos, halfPos, terrainYAt }
let currentMapId = MAP_CATALOG[0].id;
let mapLoadToken = 0;
let lastMapSpawn = new THREE.Vector3(0, 1.5, 0);
let lastMapSpawnYaw = 0;
let fallbackGroundY = 0;
let minSafeWorldY = -20;

// Lap Timer State
let lapCount = 1;
let lapStartTime = 0;
let bestLapMs = null;
let passedHalfway = false;
let lastLapUpdate = 0;

// Sector 01 City Metadata
const buildingRects = [];
const rampRects = [];

// Vehicle Visuals
const carRoot = new THREE.Group();
let currentCarModel = null;
let currentCarDef = CAR_CATALOG[0];
let currentPaintHex = CAR_CATALOG[0].defaultPaint;
let carPaintMaterials = [];
let carWheelNodes = [];
let brakeLightMats = [];
let headlightSpotL = null, headlightSpotR = null;
let nitroFlameL = null, nitroFlameR = null;
let headlightsOn = false;

// Fallback kinematic driving state
const fbState = { x: 0, y: 0.45, z: 0, yaw: 0, speed: 0, steer: 0 };

// Input state (native Touch ID map + non-touch Pointer ID map + keyboard)
const keys = {};
const touch = { left: false, right: false, gas: false, brake: false, handbrake: false, nitro: false };
const activeTouches = new Map();
const activePointers = new Map();
let orbitPointerId = null;

// HUD & Camera
let gameStarted = false;
let currentMood = 'day';
let currentQuality = isTouchDevice ? 'high' : 'ultra';
let camModeIdx = 0;
let orbitAngle = 0.68, orbitPitch = 0.22, orbitDist = 7.0, lastDragX = 0, lastDragY = 0;
const camSmoothPos = new THREE.Vector3(6, 3.2, 20);
const camSmoothLook = new THREE.Vector3(0, 1.0, 0);
let camRollVis = 0;
let nitroAmount = 1.0;
let wheelSpinAngle = 0;
let currentSteerVis = 0;
let currentSpeedKmh = 0;
let fpsFrames = 0, fpsTimer = performance.now(), minimapTimer = 0;
let audioCtx = null, engineOsc1 = null, engineOsc2 = null, engineGain = null, engineFilter = null;
let screechGain = null, soundMuted = false;

// Particle Pools (Smoke/Dust + Tire Skid Marks)
const smokePool = [];
const activeSmoke = [];
let skidInst = null, skidCursor = 0, skidLastX = 0, skidLastZ = 0;
const MAX_SKIDS = 180;
const _skidDummy = new THREE.Object3D();

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
const $ = (id) => document.getElementById(id);
function setLoadProgress(pct, msg) {
  const fill = $('loadFill'); const st = $('loadStatus');
  if (fill) fill.style.width = `${Math.min(100, Math.max(4, pct))}%`;
  if (st && msg) st.textContent = msg;
}
function showToast(msg, ms = 2400) {
  const el = $('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.remove('show'), ms);
}
function fmtTime(ms) {
  const s = Math.max(0, ms) / 1000;
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}.${Math.floor((s * 10) % 10)}`;
}
function yieldFrame() { return new Promise((r) => setTimeout(r, 0)); }

function mergeGeomsSimple(geoms) {
  if (!geoms.length) return null;
  let totalVerts = 0, hasColor = false;
  const norm = [];
  for (const raw of geoms) {
    const g = raw.index ? raw.toNonIndexed() : raw;
    if (!g.attributes.position) { if (g !== raw) g.dispose(); continue; }
    if (!g.attributes.normal) g.computeVertexNormals();
    if (g.attributes.color) hasColor = true;
    totalVerts += g.attributes.position.count;
    norm.push(g);
  }
  if (!totalVerts) return null;
  const pos = new Float32Array(totalVerts * 3);
  const nrm = new Float32Array(totalVerts * 3);
  const uv = new Float32Array(totalVerts * 2);
  const col = hasColor ? new Float32Array(totalVerts * 3) : null;
  let off = 0;
  for (const g of norm) {
    const c = g.attributes.position.count;
    pos.set(g.attributes.position.array, off * 3);
    nrm.set(g.attributes.normal.array, off * 3);
    if (g.attributes.uv) uv.set(g.attributes.uv.array, off * 2);
    if (col) {
      if (g.attributes.color) col.set(g.attributes.color.array, off * 3);
      else for (let i = 0; i < c * 3; i++) col[off * 3 + i] = 1;
    }
    off += c;
    g.dispose();
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  if (col) merged.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return merged;
}

function applyWorldBoxUVs(geom, scale = 0.08) {
  if (!geom.attributes.normal) geom.computeVertexNormals();
  const pos = geom.attributes.position, nrm = geom.attributes.normal;
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const ax = Math.abs(nrm.getX(i)), ay = Math.abs(nrm.getY(i)), az = Math.abs(nrm.getZ(i));
    if (ay >= ax && ay >= az) { uv[i * 2] = x * scale; uv[i * 2 + 1] = z * scale; }
    else if (ax >= az) { uv[i * 2] = z * scale; uv[i * 2 + 1] = y * scale; }
    else { uv[i * 2] = x * scale; uv[i * 2 + 1] = y * scale; }
  }
  geom.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

// ---------------------------------------------------------------------------
// Realistic Procedural Alpha-Cutout Foliage, Bark & PBR Texture Library
// ---------------------------------------------------------------------------
function makeFoliageTextures() {
  // 1. Conifer Pine Bough Card (realistic layered needles with alpha cutout)
  const pC = document.createElement('canvas'); pC.width = 256; pC.height = 256;
  const pCtx = pC.getContext('2d');
  pCtx.clearRect(0, 0, 256, 256);
  // Central stem
  pCtx.strokeStyle = '#3b2b1d'; pCtx.lineWidth = 5;
  pCtx.beginPath(); pCtx.moveTo(128, 250); pCtx.lineTo(128, 20); pCtx.stroke();
  for (let row = 0; row < 13; row++) {
    const y = 232 - row * 17;
    const span = (1 - row / 14.5) * 106 + 10;
    for (let side = -1; side <= 1; side += 2) {
      for (let b = 0; b < 5; b++) {
        const bx = 128 + side * (b / 4) * span;
        const by = y + b * 2.2 - row * 0.4;
        const g = 62 + Math.floor(Math.random() * 44) + row * 2;
        const r = Math.floor(g * 0.42);
        const bl = Math.floor(g * 0.36);
        pCtx.strokeStyle = `rgb(${r},${g},${bl})`;
        pCtx.lineWidth = 3.2;
        for (let n = 0; n < 7; n++) {
          const ang = side * (0.2 + n * 0.28) - Math.PI / 2 + (Math.random() - 0.5) * 0.35;
          const len = 14 + Math.random() * 14;
          pCtx.beginPath();
          pCtx.moveTo(bx, by);
          pCtx.lineTo(bx + Math.cos(ang) * len, by + Math.sin(ang) * len);
          pCtx.stroke();
        }
      }
    }
  }
  foliageTexPine = new THREE.CanvasTexture(pC);
  foliageTexPine.colorSpace = THREE.SRGBColorSpace;
  foliageTexPine.anisotropy = 4;

  // 2. Broadleaf Oak / Urban Canopy Card
  const lC = document.createElement('canvas'); lC.width = 256; lC.height = 256;
  const lCtx = lC.getContext('2d');
  lCtx.clearRect(0, 0, 256, 256);
  for (let i = 0; i < 165; i++) {
    const a = Math.random() * Math.PI * 2;
    const rad = Math.pow(Math.random(), 0.65) * 96;
    const x = 128 + Math.cos(a) * rad, y = 128 + Math.sin(a) * rad;
    const g = 78 + Math.floor(Math.random() * 58);
    lCtx.fillStyle = `rgb(${Math.floor(g * 0.50)},${g},${Math.floor(g * 0.34)})`;
    lCtx.save(); lCtx.translate(x, y); lCtx.rotate(Math.random() * Math.PI);
    lCtx.beginPath(); lCtx.ellipse(0, 0, 14 + Math.random() * 8, 8 + Math.random() * 5, 0, 0, Math.PI * 2); lCtx.fill();
    lCtx.restore();
  }
  foliageTexLeaf = new THREE.CanvasTexture(lC);
  foliageTexLeaf.colorSpace = THREE.SRGBColorSpace;
  foliageTexLeaf.anisotropy = 4;

  // 3. Textured Bark
  const bC = document.createElement('canvas'); bC.width = 128; bC.height = 256;
  const bCtx = bC.getContext('2d');
  bCtx.fillStyle = '#4e3927'; bCtx.fillRect(0, 0, 128, 256);
  for (let i = 0; i < 420; i++) {
    const v = Math.floor((Math.random() - 0.5) * 28);
    bCtx.fillStyle = `rgb(${78 + v},${57 + v},${39 + v})`;
    bCtx.fillRect(Math.random() * 128, Math.random() * 256, 4 + Math.random() * 5, 18 + Math.random() * 35);
  }
  barkTex = new THREE.CanvasTexture(bC);
  barkTex.colorSpace = THREE.SRGBColorSpace;
  barkTex.wrapS = THREE.RepeatWrapping; barkTex.wrapT = THREE.RepeatWrapping;
}

// Build realistic multi-card crossed pine tree (3 draw calls for 360+ dense realistic forest trees!)
function buildRealisticForest(treePositions, colorTint, targetGroup, isBroadleaf = false) {
  if (!treePositions.length) return;
  if (!foliageTexPine) makeFoliageTextures();
  const n = treePositions.length;
  const trunkMat = new THREE.MeshStandardMaterial({ map: barkTex, roughness: 0.94 });
  const cardMat = new THREE.MeshStandardMaterial({
    map: isBroadleaf ? foliageTexLeaf : foliageTexPine,
    alphaTest: 0.42,
    side: THREE.DoubleSide,
    roughness: 0.85,
    metalness: 0.0,
    color: 0xffffff,
  });

  const trunkGeom = new THREE.CylinderGeometry(0.18, 0.44, 7.6, 6);
  const trunks = new THREE.InstancedMesh(trunkGeom, trunkMat, n);

  // Build 3-plane crossed foliage cluster geometry (super lightweight, 6 tris per tree card set!)
  const planes = [];
  const pH = isBroadleaf ? 8.2 : 12.6;
  const pW = isBroadleaf ? 8.8 : 7.8;
  for (let k = 0; k < 3; k++) {
    const g = new THREE.PlaneGeometry(pW, pH);
    g.rotateY((k * Math.PI) / 3);
    planes.push(g);
  }
  if (isBroadleaf) {
    const topP = new THREE.PlaneGeometry(pW * 0.86, pW * 0.86);
    topP.rotateX(-Math.PI / 2);
    topP.translate(0, 1.4, 0);
    planes.push(topP);
  }
  const crownGeom = mergeGeomsSimple(planes);
  const crowns = new THREE.InstancedMesh(crownGeom, cardMat, n);

  const d = new THREE.Object3D();
  const baseCol = new THREE.Color(colorTint);
  const cTmp = new THREE.Color();
  treePositions.forEach(([tx, ty, tz, s], idx) => {
    d.position.set(tx, ty + 3.4 * s, tz);
    d.scale.set(s, s, s);
    d.rotation.set(0, idx * 1.37, 0);
    d.updateMatrix();
    trunks.setMatrixAt(idx, d.matrix);

    d.position.set(tx, ty + (isBroadleaf ? 7.6 : 8.4) * s, tz);
    d.scale.set(s, s, s);
    d.rotation.set(0, idx * 1.37 + 0.4, 0);
    d.updateMatrix();
    crowns.setMatrixAt(idx, d.matrix);

    // Subtle natural forest color variation (sunlit olive, deep spruce, mossy green)
    const lum = 0.82 + ((idx * 37) % 100) / 280;
    cTmp.copy(baseCol).offsetHSL((((idx * 19) % 10) - 5) * 0.008, 0.06, (lum - 1) * 0.25);
    cTmp.lerp(new THREE.Color(0xffffff), 0.35);
    crowns.setColorAt(idx, cTmp);
  });
  crowns.instanceColor.needsUpdate = true;
  targetGroup.add(trunks, crowns);
}

function makeAsphaltCanvasTex() {
  const sz = 512;
  const c = document.createElement('canvas'); c.width = sz; c.height = sz;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#474c55'; ctx.fillRect(0, 0, sz, sz);
  for (let i = 0; i < 20000; i++) {
    const v = 58 + Math.floor(Math.random() * 28);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 4})`;
    ctx.fillRect(Math.random() * sz, Math.random() * sz, 2, 2);
  }
  ctx.fillStyle = 'rgba(20,22,28,0.18)';
  ctx.fillRect(sz * 0.24, 0, sz * 0.14, sz);
  ctx.fillRect(sz * 0.62, 0, sz * 0.14, sz);
  ctx.fillStyle = 'rgba(250,251,253,0.94)';
  ctx.fillRect(10, 0, 13, sz);
  ctx.fillRect(sz - 23, 0, 13, sz);
  ctx.fillStyle = 'rgba(255,214,68,0.82)';
  for (let y = 0; y < sz; y += 96) ctx.fillRect(sz / 2 - 3, y + 14, 6, 40);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = isTouchDevice ? 4 : 8;
  return tex;
}

function makeGrassCanvasTex() {
  const sz = 512;
  const c = document.createElement('canvas'); c.width = sz; c.height = sz;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#4c6e38'; ctx.fillRect(0, 0, sz, sz);
  for (let i = 0; i < 22000; i++) {
    const g = 74 + Math.floor(Math.random() * 48);
    ctx.fillStyle = `rgb(${Math.floor(g * 0.68)},${g},${Math.floor(g * 0.44)})`;
    ctx.fillRect(Math.random() * sz, Math.random() * sz, 2, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

function makeCircuitRoadTexture(baseImg = null) {
  const sz = 512;
  const c = document.createElement('canvas'); c.width = sz; c.height = sz;
  const ctx = c.getContext('2d');
  if (baseImg) {
    ctx.drawImage(baseImg, 0, 0, sz, sz);
    ctx.fillStyle = 'rgba(65,70,80,0.20)';
    ctx.fillRect(0, 0, sz, sz);
  } else {
    ctx.fillStyle = '#494f59'; ctx.fillRect(0, 0, sz, sz);
    for (let i = 0; i < 16000; i++) {
      const v = 64 + Math.floor(Math.random() * 26);
      ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
      ctx.fillRect(Math.random() * sz, Math.random() * sz, 2, 2);
    }
  }
  // Subtle rubbered twin racing grooves
  ctx.fillStyle = 'rgba(22,24,30,0.16)';
  ctx.fillRect(sz * 0.25, 0, sz * 0.14, sz);
  ctx.fillRect(sz * 0.61, 0, sz * 0.14, sz);
  // Crisp white FIA boundary markings
  ctx.fillStyle = 'rgba(250,252,255,0.95)';
  ctx.fillRect(9, 0, 14, sz);
  ctx.fillRect(sz - 23, 0, 14, sz);
  ctx.fillStyle = 'rgba(255,255,255,0.28)';
  for (let y = 0; y < sz; y += 96) ctx.fillRect(sz / 2 - 3, y + 18, 6, 36);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = isTouchDevice ? 4 : 8;
  return tex;
}

function makeGrandstandTexture(baseImg = null) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  if (baseImg) ctx.drawImage(baseImg, 0, 0, 256, 256);
  else { ctx.fillStyle = '#dce0e6'; ctx.fillRect(0, 0, 256, 256); }
  ctx.fillStyle = 'rgba(220,226,235,0.52)'; ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 64) {
    ctx.fillStyle = '#aeb6c4'; ctx.fillRect(0, y, 256, 9);
    // Crisp dark-tinted glass VIP suite ribbon
    ctx.fillStyle = '#334256'; ctx.fillRect(8, y + 16, 240, 28);
    ctx.fillStyle = 'rgba(130,180,230,0.22)'; ctx.fillRect(8, y + 16, 240, 10);
    for (let x = 8; x < 248; x += 30) {
      ctx.fillStyle = '#dde2ea'; ctx.fillRect(x, y + 16, 4, 28);
    }
    ctx.fillStyle = '#eef1f5'; ctx.fillRect(0, y + 52, 256, 12);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function makeBuildingWindowTexture(tintHex = '#2c3646', glowHex = '#ffdca0', litRatio = 0.28) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = tintHex; ctx.fillRect(0, 0, 256, 512);
  const emC = document.createElement('canvas'); emC.width = 256; emC.height = 512;
  const ectx = emC.getContext('2d');
  ectx.fillStyle = '#000'; ectx.fillRect(0, 0, 256, 512);
  const cols = 8, rows = 20, cw = 256 / cols, ch = 512 / rows;
  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      const px = col * cw + 3, py = r * ch + 4, pw = cw - 6, ph = ch - 8;
      const shade = 24 + Math.floor(Math.random() * 34);
      ctx.fillStyle = `rgb(${shade},${shade + 14},${shade + 32})`;
      ctx.fillRect(px, py, pw, ph);
      if (Math.random() < litRatio) {
        ectx.fillStyle = Math.random() < 0.22 ? '#7dd3fc' : glowHex;
        ectx.globalAlpha = 0.65 + Math.random() * 0.35;
        ectx.fillRect(px, py, pw, ph);
        ectx.globalAlpha = 1;
      }
    }
  }
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping; map.wrapT = THREE.RepeatWrapping;
  const emissiveMap = new THREE.CanvasTexture(emC); emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.wrapS = THREE.RepeatWrapping; emissiveMap.wrapT = THREE.RepeatWrapping;
  return { map, emissiveMap };
}

function makeRampChevronTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#383d47'; ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = '#ffbf00'; ctx.lineWidth = 22;
  for (let y = -64; y < 320; y += 72) {
    ctx.beginPath(); ctx.moveTo(20, y + 60); ctx.lineTo(128, y); ctx.lineTo(236, y + 60); ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeSunFlareTexture() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  g.addColorStop(0, 'rgba(255,252,235,1.0)');
  g.addColorStop(0.2, 'rgba(255,232,175,0.62)');
  g.addColorStop(0.55, 'rgba(255,190,115,0.14)');
  g.addColorStop(1, 'rgba(255,180,100,0.0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function loadTexSafe(url, srgb = false) {
  return new Promise((resolve) => {
    texLoader.load(url, (t) => {
      t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = isTouchDevice ? 4 : 8;
      if (srgb) t.colorSpace = THREE.SRGBColorSpace;
      resolve(t);
    }, undefined, () => resolve(null));
  });
}

async function ensurePbrTextures() {
  if (pbrCache.ready) return pbrCache;
  const [aD, grD, gD, cD] = await Promise.all([
    loadTexSafe(PBR_TEX_URLS.asphaltDiff, true),
    loadTexSafe(PBR_TEX_URLS.gravelDiff, true),
    loadTexSafe(PBR_TEX_URLS.grassDiff, true),
    loadTexSafe(PBR_TEX_URLS.concreteDiff, true),
  ]);
  pbrCache = { ready: true, asphaltDiff: aD, gravelDiff: grD, grassDiff: gD, concreteDiff: cD };
  return pbrCache;
}

function loadPropTemplate(name) {
  if (propTemplateCache[name]) return propTemplateCache[name];
  propTemplateCache[name] = new Promise((resolve) => {
    gltfLoader.load(`${PROPS_CDN}/${name}.glb`, (gltf) => {
      gltf.scene.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = true; } });
      resolve(gltf.scene);
    }, undefined, () => resolve(null));
  });
  return propTemplateCache[name];
}

// ---------------------------------------------------------------------------
// GTA-Style Atmospheric Scattering Sky Dome + Volumetric FBM Clouds + Ocean
// ---------------------------------------------------------------------------
function buildSkyAndOcean() {
  // Radius 1050 stays safely inside camera.far (1400) so the sky NEVER clips to black!
  const skyGeom = new THREE.SphereGeometry(1050, 36, 22);
  skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uTop: { value: new THREE.Color(0x1f62c9) },
      uHorizon: { value: new THREE.Color(0xbce0ff) },
      uCloudLit: { value: new THREE.Color(0xffffff) },
      uCloudShade: { value: new THREE.Color(0x9fb8d8) },
      uCloudAmt: { value: 0.48 },
      uSunDir: { value: new THREE.Vector3(0.45, 0.62, -0.64).normalize() },
      uSunCol: { value: new THREE.Color(0xfff5d6) },
      uStars: { value: 0.0 },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
    `,
    fragmentShader: `
      uniform float uTime, uCloudAmt, uStars;
      uniform vec3 uTop, uHorizon, uCloudLit, uCloudShade, uSunDir, uSunCol;
      varying vec3 vDir;

      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
      float noise(vec2 p) {
        vec2 i = floor(p); vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash(i), b = hash(i + vec2(1.0, 0.0));
        float c = hash(i + vec2(0.0, 1.0)), d = hash(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }
      float fbm(vec2 p) {
        float v = 0.0, amp = 0.5;
        for (int i = 0; i < 4; i++) { v += amp * noise(p); p *= 2.06; amp *= 0.5; }
        return v;
      }

      void main() {
        vec3 d = normalize(vDir);
        float h = clamp(d.y, 0.0, 1.0);
        vec3 col = mix(uHorizon, uTop, pow(h, 0.52));

        // Rayleigh/Mie Sun Scattering & Corona
        float sd = max(dot(d, normalize(uSunDir)), 0.0);
        col += uSunCol * (pow(sd, 7.0) * 0.24 + pow(sd, 90.0) * 0.45 + pow(sd, 480.0) * 1.45);

        // Animated Volumetric FBM Cumulus Clouds
        if (d.y > 0.03) {
          vec2 cuv = d.xz / (d.y + 0.16) * 1.45 + vec2(uTime * 0.014, uTime * 0.008);
          float cl = fbm(cuv);
          float detail = fbm(cuv * 2.2 - vec2(uTime * 0.01, 0.0));
          float density = smoothstep(0.56 - uCloudAmt * 0.22, 0.84, cl * 0.72 + detail * 0.28);
          density *= smoothstep(0.03, 0.20, d.y);
          float sunEdge = smoothstep(0.45, 0.9, fbm(cuv + uSunDir.xz * 0.12));
          vec3 cCol = mix(uCloudShade, uCloudLit, clamp(0.45 + sd * 0.55 - sunEdge * 0.25, 0.0, 1.0));
          col = mix(col, cCol, density * 0.82);
        }

        // Subtle Night Starfield
        if (uStars > 0.01 && d.y > 0.05) {
          vec2 sp = floor(d.xz / (d.y + 0.1) * 110.0);
          float st = pow(hash(sp), 26.0);
          col += vec3(0.9, 0.95, 1.0) * st * uStars * smoothstep(0.05, 0.35, d.y);
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  skyDome = new THREE.Mesh(skyGeom, skyMat);
  scene.add(skyDome);

  // Subtle Lens Sun Corona Sprite
  sunFlare = new THREE.Sprite(new THREE.SpriteMaterial({
    map: makeSunFlareTexture(),
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    transparent: true,
    opacity: 0.72,
  }));
  sunFlare.scale.set(220, 220, 1);
  scene.add(sunFlare);

  // Coastal Ocean Water Shader
  oceanMat = new THREE.ShaderMaterial({
    transparent: true,
    uniforms: {
      uTime: { value: 0 },
      uSkyTop: { value: new THREE.Color(0x1f62c9) },
      uSkyH: { value: new THREE.Color(0xbce0ff) },
      uSunDir: { value: new THREE.Vector3(0.45, 0.62, -0.64).normalize() },
      uSunCol: { value: new THREE.Color(0xfff5d6) },
    },
    vertexShader: `varying vec3 vW; void main(){ vec4 wp = modelMatrix * vec4(position,1.0); vW = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }`,
    fragmentShader: `
      uniform float uTime; uniform vec3 uSkyTop, uSkyH, uSunDir, uSunCol; varying vec3 vW;
      void main() {
        float dx = cos(vW.x * 0.14 + uTime * 1.2) * 0.09 + sin(vW.z * 0.25 - uTime * 0.9) * 0.04;
        float dz = sin(vW.z * 0.18 - uTime * 1.1) * 0.09 + cos(vW.x * 0.22 + uTime * 0.8) * 0.04;
        vec3 N = normalize(vec3(dx, 1.0, dz));
        vec3 V = normalize(cameraPosition - vW);
        float fres = pow(1.0 - max(dot(N, V), 0.0), 3.2);
        vec3 base = vec3(0.02, 0.14, 0.26);
        vec3 refl = mix(uSkyH, uSkyTop, clamp(reflect(-V, N).y * 0.8 + 0.15, 0.0, 1.0));
        vec3 H = normalize(normalize(uSunDir) + V);
        float spec = pow(max(dot(N, H), 0.0), 140.0);
        gl_FragColor = vec4(mix(base, refl, 0.35 + fres * 0.65) + uSunCol * spec * 1.4, 0.92);
      }
    `,
  });
  oceanMesh = new THREE.Mesh(new THREE.PlaneGeometry(3600, 3600), oceanMat);
  oceanMesh.rotation.x = -Math.PI / 2;
  oceanMesh.visible = false;
  scene.add(oceanMesh);
}

// ---------------------------------------------------------------------------
// Particle FX Pools (Tire Smoke, Off-Road Gravel/Grass Dust & Skid Marks)
// ---------------------------------------------------------------------------
function initSmokeAndSkids() {
  const sGeom = new THREE.SphereGeometry(0.38, 6, 6);
  for (let i = 0; i < 56; i++) {
    const sMat = new THREE.MeshBasicMaterial({ color: 0xe6e8ec, transparent: true, opacity: 0, depthWrite: false });
    const mesh = new THREE.Mesh(sGeom, sMat);
    mesh.visible = false;
    scene.add(mesh);
    smokePool.push(mesh);
  }
  // Persistent Asphalt Skid Mark Ribbon Pool (1 draw call!)
  const skGeom = new THREE.PlaneGeometry(0.38, 1.35);
  skGeom.rotateX(-Math.PI / 2);
  const skMat = new THREE.MeshBasicMaterial({ color: 0x0c0d10, transparent: true, opacity: 0.42, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  skidInst = new THREE.InstancedMesh(skGeom, skMat, MAX_SKIDS);
  skidInst.frustumCulled = false;
  _skidDummy.position.set(0, -999, 0); _skidDummy.updateMatrix();
  for (let i = 0; i < MAX_SKIDS; i++) skidInst.setMatrixAt(i, _skidDummy.matrix);
  scene.add(skidInst);
}

function spawnPuff(pos, isDust = false) {
  if (!smokePool.length) return;
  const mesh = smokePool.pop();
  mesh.position.copy(pos);
  mesh.scale.setScalar(isDust ? 0.85 : 0.72);
  mesh.material.color.setHex(isDust ? 0xbaa888 : 0xe4e7ed);
  mesh.material.opacity = isDust ? 0.48 : 0.40;
  mesh.visible = true;
  activeSmoke.push({ mesh, life: isDust ? 0.88 : 0.72, maxLife: isDust ? 0.88 : 0.72, vy: isDust ? 1.15 : 0.85 });
}

function updateSmoke(dt) {
  for (let i = activeSmoke.length - 1; i >= 0; i--) {
    const s = activeSmoke[i];
    s.life -= dt;
    if (s.life <= 0) {
      s.mesh.visible = false;
      smokePool.push(s.mesh);
      activeSmoke.splice(i, 1);
      continue;
    }
    const t = 1 - s.life / s.maxLife;
    s.mesh.position.y += s.vy * dt;
    s.mesh.scale.setScalar(0.75 + t * 2.5);
    s.mesh.material.opacity = (1 - t) * 0.36;
  }
}

function dropSkidPair(carMat, carYaw, posY) {
  if (!skidInst) return;
  if (Math.hypot(carRoot.position.x - skidLastX, carRoot.position.z - skidLastZ) < 0.75) return;
  skidLastX = carRoot.position.x; skidLastZ = carRoot.position.z;
  for (const side of [-0.82, 0.82]) {
    _v3.set(side, 0, 1.28).applyMatrix4(carMat);
    _skidDummy.position.set(_v3.x, posY + 0.03, _v3.z);
    _skidDummy.rotation.set(0, carYaw, 0);
    _skidDummy.scale.set(1, 1, 1);
    _skidDummy.updateMatrix();
    skidInst.setMatrixAt(skidCursor, _skidDummy.matrix);
    skidCursor = (skidCursor + 1) % MAX_SKIDS;
  }
  skidInst.instanceMatrix.needsUpdate = true;
}

function clearSkidMarks() {
  if (!skidInst) return;
  _skidDummy.position.set(0, -999, 0); _skidDummy.updateMatrix();
  for (let i = 0; i < MAX_SKIDS; i++) skidInst.setMatrixAt(i, _skidDummy.matrix);
  skidInst.instanceMatrix.needsUpdate = true;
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
  buildingMatsNight = [];
  lampGlowMats = [];
  buildingRects.length = 0;
  rampRects.length = 0;
  activeCircuitMeta = null;
  oceanMesh.visible = false;
  clearSkidMarks();
  $('lapBadge')?.classList.remove('show');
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
  const body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(x, y, z).setLinearDamping(0.2).setAngularDamping(0.3));
  world.createCollider(RAPIER.ColliderDesc.cuboid(sx / 2, sy / 2, sz / 2).setMass(mass).setRestitution(0.32).setFriction(0.65), body);
  dynamicProps.push({ body, mesh });
}

function placeCarAt(pos, yaw = 0) {
  lastMapSpawn.copy(pos);
  lastMapSpawnYaw = yaw;
  const q = new THREE.Quaternion().setFromAxisAngle(_upVec, yaw);
  if (rapierReady && chassisBody) {
    chassisBody.setTranslation({ x: pos.x, y: pos.y + 0.95, z: pos.z }, true);
    chassisBody.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }, true);
    chassisBody.setLinvel({ x: 0, y: 0, z: 0 }, true);
    chassisBody.setAngvel({ x: 0, y: 0, z: 0 }, true);
  }
  fbState.x = pos.x; fbState.y = pos.y + 0.45; fbState.z = pos.z; fbState.yaw = yaw; fbState.speed = 0;
  carRoot.position.set(pos.x, pos.y + 0.45, pos.z);
  carRoot.quaternion.copy(q);
  _v1.set(0, 3.1, 8.2).applyQuaternion(q).add(pos); camSmoothPos.copy(_v1);
  _v2.set(0, 1.0, -4.5).applyQuaternion(q).add(pos); camSmoothLook.copy(_v2);
  lapCount = 1; passedHalfway = false; lapStartTime = performance.now();
}

// ---------------------------------------------------------------------------
// REAL F1 CIRCUIT BUILDER (SOLID OFF-ROAD TERRAIN + PBR + REALISTIC TREES + CC0 PROPS)
// ---------------------------------------------------------------------------
function smoothCircularArray(arr, passes = 4) {
  let cur = arr.slice(), n = cur.length;
  for (let p = 0; p < passes; p++) {
    const next = new Array(n);
    for (let i = 0; i < n; i++) next[i] = cur[(i - 1 + n) % n] * 0.25 + cur[i] * 0.5 + cur[(i + 1) % n] * 0.25;
    cur = next;
  }
  return cur;
}

async function buildRealF1Circuit(mapDef, token) {
  setLoadProgress(42, `Streaming ${mapDef.name} GPS, terrain & PBR...`);
  const [geoRes, elevRes, twRes, terrRes, bldRes] = await Promise.all([
    fetch(`${F1_CDN}/circuits/${mapDef.id}.geojson`).then((r) => r.json()),
    fetch(`${F1_CDN}/elevations/${mapDef.id}.json`).then((r) => r.json()).catch(() => null),
    mapDef.hasWidths === false ? Promise.resolve(null) : fetch(`${F1_CDN}/track-widths/${mapDef.id}.json`).then((r) => r.ok ? r.json() : null).catch(() => null),
    fetch(`${F1_CDN}/environments/${mapDef.id}/terrain.json`).then((r) => r.json()).catch(() => null),
    fetch(`${F1_CDN}/environments/${mapDef.id}/buildings.json`).then((r) => r.json()).catch(() => null),
  ]);
  if (token !== mapLoadToken) return false;

  const rawCoords = geoRes?.features?.[0]?.geometry?.coordinates;
  if (!Array.isArray(rawCoords) || rawCoords.length < 10) throw new Error('Circuit geometry unavailable');
  const coords = rawCoords.slice();
  if (Math.hypot(coords[0][0] - coords[coords.length - 1][0], coords[0][1] - coords[coords.length - 1][1]) < 1e-5) coords.pop();

  let lon0 = 0, lat0 = 0;
  for (const c of coords) { lon0 += c[0]; lat0 += c[1]; }
  lon0 /= coords.length; lat0 /= coords.length;
  const mPerLon = 111320 * Math.cos(lat0 * Math.PI / 180);
  const project = (lon, lat) => [(lon - lon0) * mPerLon, -(lat - lat0) * 111320];

  const rawElevs = Array.isArray(elevRes?.elevations) && elevRes.elevations.length ? elevRes.elevations : null;
  let minElev = Infinity;
  if (rawElevs) for (const e of rawElevs) if (Number.isFinite(e) && e < minElev) minElev = e;
  if (!Number.isFinite(minElev)) minElev = 0;

  let elevSamples = coords.map((_, i) => {
    if (!rawElevs) return 0;
    const t = (i / coords.length) * rawElevs.length;
    const i0 = Math.floor(t) % rawElevs.length, i1 = (i0 + 1) % rawElevs.length, f = t - Math.floor(t);
    return ((rawElevs[i0] * (1 - f) + rawElevs[i1] * f) - minElev) * 0.68;
  });
  elevSamples = smoothCircularArray(elevSamples, 4);

  const ctrlPts = coords.map((c, i) => {
    const [x, z] = project(c[0], c[1]);
    return new THREE.Vector3(x, elevSamples[i], z);
  });

  const curve = new THREE.CatmullRomCurve3(ctrlPts, true, 'centripetal', 0.5);
  const N = mapDef.samples || 360;
  const pts = curve.getSpacedPoints(N); pts.pop();

  const roadW = Math.max(12.5, Math.min(18, Number(twRes?.meanWidthMeters) || mapDef.defaultWidth || 15));
  const halfW = roadW / 2;
  const runoffW = halfW + 5.8;
  const railOff = runoffW + 0.35;

  const rights = new Array(N), tangents = new Array(N), curvatures = new Array(N);
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (let i = 0; i < N; i++) {
    const prev = pts[(i - 1 + N) % N], curr = pts[i], next = pts[(i + 1) % N];
    const tan = new THREE.Vector3().subVectors(next, prev); tan.y = 0;
    if (tan.lengthSq() < 1e-6) tan.set(0, 0, -1);
    tan.normalize();
    tangents[i] = tan;
    rights[i] = new THREE.Vector3(-tan.z, 0, tan.x).normalize();
    const d1 = new THREE.Vector2(curr.x - prev.x, curr.z - prev.z).normalize();
    const d2 = new THREE.Vector2(next.x - curr.x, next.z - curr.z).normalize();
    curvatures[i] = d1.x * d2.y - d1.y * d2.x;
    if (curr.x < minX) minX = curr.x; if (curr.x > maxX) maxX = curr.x;
    if (curr.z < minZ) minZ = curr.z; if (curr.z > maxZ) maxZ = curr.z;
  }

  clearActiveMap();
  activeMapGroup = new THREE.Group(); scene.add(activeMapGroup);
  activeMapDef = mapDef; currentMapId = mapDef.id;

  const pbr = pbrCache.ready ? pbrCache : await Promise.race([ensurePbrTextures(), new Promise((r) => setTimeout(() => r(pbrCache), 2200))]);
  if (token !== mapLoadToken) return false;

  // 1. Track Asphalt + Gravel Runoff + Beveled FIA Curbs + Guardrails (zero overlap, zero z-fighting!)
  const roadTex = makeCircuitRoadTexture(pbr.asphaltDiff?.image || null);
  const roadPos = [], roadUv = [], roadIdx = [];
  const runPos = [], runUv = [], runIdx = [];
  const skirtPos = [], skirtIdx = [];
  const curbPos = [], curbCol = [], curbIdx = [];
  const railPos = [], railIdx = [], railCol = [];
  const physVerts = [], physIndices = [];

  let distAccum = 0;
  for (let i = 0; i <= N; i++) {
    const idx = i % N, p = pts[idx], r = rights[idx];
    if (i > 0) distAccum += p.distanceTo(pts[(i - 1) % N]);
    const vCoord = distAccum / 12;

    const lx = p.x - r.x * halfW, lz = p.z - r.z * halfW;
    const rx = p.x + r.x * halfW, rz = p.z + r.z * halfW;
    roadPos.push(lx, p.y, lz, rx, p.y, rz);
    roadUv.push(0, vCoord, 1, vCoord);

    const rlx = p.x - r.x * runoffW, rlz = p.z - r.z * runoffW;
    const rrx = p.x + r.x * runoffW, rrz = p.z + r.z * runoffW;
    runPos.push(rlx, p.y - 0.015, rlz, lx, p.y, lz, rx, p.y, rz, rrx, p.y - 0.015, rrz);
    runUv.push(0, vCoord * 0.7, 0.45, vCoord * 0.7, 0.55, vCoord * 0.7, 1, vCoord * 0.7);
    skirtPos.push(rlx, p.y - 5.5, rlz, rlx, p.y - 0.015, rlz, rrx, p.y - 0.015, rrz, rrx, p.y - 5.5, rrz);
    physVerts.push(rlx, p.y, rlz, rrx, p.y, rrz);

    const cw = 1.4, isRed = (i % 2 === 0);
    const cc = isRed ? [0.88, 0.14, 0.14] : [0.96, 0.96, 0.97];
    curbPos.push(
      p.x - r.x * (halfW + cw), p.y + 0.065, p.z - r.z * (halfW + cw),
      lx, p.y + 0.04, lz,
      rx, p.y + 0.04, rz,
      p.x + r.x * (halfW + cw), p.y + 0.065, p.z + r.z * (halfW + cw)
    );
    for (let k = 0; k < 4; k++) curbCol.push(...cc);

    const wallH = 1.25;
    const gLx = p.x - r.x * railOff, gLz = p.z - r.z * railOff;
    const gRx = p.x + r.x * railOff, gRz = p.z + r.z * railOff;
    const rc = (i % 4 < 2) ? [0.80, 0.83, 0.88] : [0.66, 0.70, 0.76];
    railPos.push(gLx, p.y - 0.35, gLz, gLx, p.y + wallH, gLz, gRx, p.y - 0.35, gRz, gRx, p.y + wallH, gRz);
    for (let k = 0; k < 4; k++) railCol.push(...rc);

    if (i < N) {
      const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
      roadIdx.push(a, b, c, b, d, c);
      physIndices.push(a, b, c, b, d, c);

      const rB = i * 4, rN = (i + 1) * 4;
      runIdx.push(rB, rB + 1, rN, rB + 1, rN + 1, rN);
      runIdx.push(rB + 2, rB + 3, rN + 2, rB + 3, rN + 3, rN + 2);
      skirtIdx.push(rB, rN, rB + 1, rB + 1, rN, rN + 1);
      skirtIdx.push(rB + 2, rN + 2, rB + 3, rB + 3, rN + 2, rN + 3);
      if (mapDef.id === 'mc-1929' || Math.abs(curvatures[idx]) > 0.03) {
        curbIdx.push(rB, rB + 1, rN, rB + 1, rN + 1, rN);
        curbIdx.push(rB + 2, rB + 3, rN + 2, rB + 3, rN + 3, rN + 2);
      }
      railIdx.push(rB, rN, rB + 1, rB + 1, rN, rN + 1);
      railIdx.push(rB + 2, rB + 3, rN + 2, rB + 3, rN + 3, rN + 2);
    }
  }

  const roadGeom = new THREE.BufferGeometry();
  roadGeom.setAttribute('position', new THREE.Float32BufferAttribute(roadPos, 3));
  roadGeom.setAttribute('uv', new THREE.Float32BufferAttribute(roadUv, 2));
  roadGeom.setIndex(roadIdx); roadGeom.computeVertexNormals();
  const roadMesh = new THREE.Mesh(roadGeom, new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.72, metalness: 0.06, envMapIntensity: 0.85 }));
  roadMesh.receiveShadow = true; activeMapGroup.add(roadMesh);

  const runGeom = new THREE.BufferGeometry();
  runGeom.setAttribute('position', new THREE.Float32BufferAttribute(runPos, 3));
  runGeom.setAttribute('uv', new THREE.Float32BufferAttribute(runUv, 2));
  runGeom.setIndex(runIdx); runGeom.computeVertexNormals();
  const gravelTex = (mapDef.water ? pbr.concreteDiff : pbr.gravelDiff);
  const runMat = new THREE.MeshStandardMaterial({
    map: gravelTex || null,
    color: gravelTex ? (mapDef.water ? 0xc8ccd2 : 0xdccbb0) : (mapDef.water ? 0x8a9099 : 0x9b8e78),
    roughness: 0.94, metalness: 0.0,
  });
  const runMesh = new THREE.Mesh(runGeom, runMat);
  runMesh.receiveShadow = true; activeMapGroup.add(runMesh);

  const skirtGeom = new THREE.BufferGeometry();
  skirtGeom.setAttribute('position', new THREE.Float32BufferAttribute(skirtPos, 3));
  skirtGeom.setIndex(skirtIdx); skirtGeom.computeVertexNormals();
  activeMapGroup.add(new THREE.Mesh(skirtGeom, new THREE.MeshStandardMaterial({ color: 0x5c604f, roughness: 0.96, side: THREE.DoubleSide })));

  if (curbIdx.length) {
    const curbGeom = new THREE.BufferGeometry();
    curbGeom.setAttribute('position', new THREE.Float32BufferAttribute(curbPos, 3));
    curbGeom.setAttribute('color', new THREE.Float32BufferAttribute(curbCol, 3));
    curbGeom.setIndex(curbIdx); curbGeom.computeVertexNormals();
    const curbMesh = new THREE.Mesh(curbGeom, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.56, metalness: 0.04 }));
    curbMesh.receiveShadow = true; activeMapGroup.add(curbMesh);
  }

  const railGeom = new THREE.BufferGeometry();
  railGeom.setAttribute('position', new THREE.Float32BufferAttribute(railPos, 3));
  railGeom.setAttribute('color', new THREE.Float32BufferAttribute(railCol, 3));
  railGeom.setIndex(railIdx); railGeom.computeVertexNormals();
  const railMesh = new THREE.Mesh(railGeom, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.35, side: THREE.DoubleSide }));
  railMesh.receiveShadow = true; activeMapGroup.add(railMesh);

  // Checkered Start / Finish Line Strip
  const sfC = document.createElement('canvas'); sfC.width = 256; sfC.height = 64;
  const sCtx = sfC.getContext('2d');
  for (let y = 0; y < 4; y++) for (let x = 0; x < 16; x++) { sCtx.fillStyle = (x + y) % 2 === 0 ? '#fff' : '#111'; sCtx.fillRect(x * 16, y * 16, 16, 16); }
  const sfTex = new THREE.CanvasTexture(sfC); sfTex.colorSpace = THREE.SRGBColorSpace;
  const sfStrip = new THREE.Mesh(new THREE.PlaneGeometry(roadW, 3.2), new THREE.MeshBasicMaterial({ map: sfTex, polygonOffset: true, polygonOffsetFactor: -2 }));
  const startYaw = Math.atan2(-tangents[0].x, -tangents[0].z);
  sfStrip.position.set(pts[0].x, pts[0].y + 0.035, pts[0].z);
  sfStrip.rotation.order = 'YXZ'; sfStrip.rotation.y = startYaw; sfStrip.rotation.x = -Math.PI / 2;
  activeMapGroup.add(sfStrip);

  // Helper: fast nearest-track lookup
  const coarsePts = [];
  for (let i = 0; i < N; i += 2) coarsePts.push(pts[i]);
  function nearestTrack(x, z) {
    let bestD2 = Infinity, bestY = 0;
    for (let i = 0; i < coarsePts.length; i++) {
      const p = coarsePts[i], dx = x - p.x, dz = z - p.z, d2 = dx * dx + dz * dz;
      if (d2 < bestD2) { bestD2 = d2; bestY = p.y; }
    }
    return { dist: Math.sqrt(bestD2), y: bestY };
  }

  // 2. Sculpted Real Terrain Mesh + EXACT HEIGHT SAMPLER + SOLID OFF-ROAD PHYSICS COLLIDER!
  const pad = 380;
  const tW = (maxX - minX) + pad * 2, tH = (maxZ - minZ) + pad * 2;
  const tCX = (minX + maxX) / 2, tCZ = (minZ + maxZ) / 2;
  const seg = isTouchDevice ? 68 : 92;
  const tGeom = new THREE.PlaneGeometry(tW, tH, seg, seg);
  tGeom.rotateX(-Math.PI / 2);
  tGeom.translate(tCX, 0, tCZ);
  const tPos = tGeom.attributes.position;
  const tCols = new Float32Array(tPos.count * 3);
  const hasRealTerr = Boolean(terrRes && Array.isArray(terrRes.heights) && terrRes.gridSize > 2);
  const gs = hasRealTerr ? terrRes.gridSize : 0, tMinE = hasRealTerr ? terrRes.minElevation : minElev;

  const sampleTerrainY = (vx, vz) => {
    const { dist, y: trackY } = nearestTrack(vx, vz);
    let h;
    if (hasRealTerr) {
      const u = THREE.MathUtils.clamp((vx - tCX) / (terrRes.widthMeters || tW) + 0.5, 0, 1);
      const v = THREE.MathUtils.clamp((vz - tCZ) / (terrRes.heightMeters || tH) + 0.5, 0, 1);
      const gx = Math.min(gs - 1, Math.floor(u * (gs - 1)));
      const gz = Math.min(gs - 1, Math.floor(v * (gs - 1)));
      h = (terrRes.heights[gz * gs + gx] - tMinE) * 0.55 - 9;
    } else {
      h = Math.sin(vx * 0.008) * Math.cos(vz * 0.007) * 16 + Math.sin((vx + vz) * 0.015) * 5 - 3;
    }
    if (dist < runoffW + 46) {
      const blend = THREE.MathUtils.smoothstep(dist, runoffW + 14, runoffW + 46);
      h = THREE.MathUtils.lerp(trackY - 1.6, Math.min(h, trackY + 26), blend);
    }
    if (mapDef.water && h < -0.5) h = -2.4;
    return h;
  };

  let minTY = Infinity;
  const grassCol = new THREE.Color(0x527d3f);
  const rockCol = new THREE.Color(0x8e897d);
  for (let i = 0; i < tPos.count; i++) {
    const vx = tPos.getX(i), vz = tPos.getZ(i);
    const h = sampleTerrainY(vx, vz);
    tPos.setY(i, h);
    if (h < minTY) minTY = h;
    const rockAmt = THREE.MathUtils.clamp((h - 4) / 48, 0, 1);
    const c = _v3.set(grassCol.r, grassCol.g, grassCol.b).lerp(_v4.set(rockCol.r, rockCol.g, rockCol.b), rockAmt * 0.45);
    const tint = 0.90 + (Math.sin(vx * 0.03) * Math.cos(vz * 0.03) + 1) * 0.12;
    tCols[i * 3] = c.x * tint; tCols[i * 3 + 1] = c.y * tint; tCols[i * 3 + 2] = c.z * tint;
  }
  tGeom.setAttribute('color', new THREE.BufferAttribute(tCols, 3));
  tGeom.computeVertexNormals();
  const gTex = pbr.grassDiff ? pbr.grassDiff.clone() : makeGrassCanvasTex();
  gTex.needsUpdate = true; gTex.wrapS = THREE.RepeatWrapping; gTex.wrapT = THREE.RepeatWrapping; gTex.repeat.set(42, 42);
  const tMesh = new THREE.Mesh(tGeom, new THREE.MeshStandardMaterial({ map: gTex, vertexColors: true, roughness: 0.95, metalness: 0.0 }));
  tMesh.receiveShadow = true; activeMapGroup.add(tMesh);

  minSafeWorldY = minTY - 10;

  // SOLID RAPIER3D PHYSICS COLLIDERS: Track Deck + Guardrails + FULL OFF-ROAD TERRAIN + Safety Floor!
  if (world) {
    const deckRb = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    world.createCollider(RAPIER.ColliderDesc.trimesh(new Float32Array(physVerts), new Uint32Array(physIndices)).setFriction(1.38), deckRb);
    activeMapBodies.push(deckRb);

    const terrRb = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    world.createCollider(RAPIER.ColliderDesc.trimesh(new Float32Array(tPos.array), new Uint32Array(tGeom.index.array)).setFriction(1.15), terrRb);
    activeMapBodies.push(terrRb);

    const wallRb = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    world.createCollider(RAPIER.ColliderDesc.trimesh(new Float32Array(railPos), new Uint32Array(railIdx)).setFriction(0.16).setRestitution(0.22), wallRb);
    activeMapBodies.push(wallRb);

    const safeRb = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(tCX, minTY - 6, tCZ));
    world.createCollider(RAPIER.ColliderDesc.cuboid(5000, 1, 5000).setFriction(1.0), safeRb);
    activeMapBodies.push(safeRb);
  }

  if (mapDef.water) { oceanMesh.position.set(tCX, -1.35, tCZ); oceanMesh.visible = true; }

  // 3. Real OSM Grandstands & Paddock Buildings (sunlit stone + VIP glass facades)
  if (bldRes && Array.isArray(bldRes.buildings) && bldRes.buildings.length) {
    const bGeoms = [], maxB = isTouchDevice ? 100 : 190;
    let added = 0;
    for (const b of bldRes.buildings) {
      if (added >= maxB) break;
      const fp = b.footprint;
      if (!Array.isArray(fp) || fp.length < 3) continue;
      const shapePts = []; let cx = 0, cz = 0;
      for (const p of fp) { const [bx, bz] = project(p[0], p[1]); shapePts.push(new THREE.Vector2(bx, -bz)); cx += bx; cz += bz; }
      cx /= fp.length; cz /= fp.length;
      const near = nearestTrack(cx, cz);
      if (near.dist < runoffW + 14 || near.dist > 300) continue;
      const bh = Math.max(6, Math.min(mapDef.id === 'mc-1929' ? 36 : 16, Number(b.height) || 9));
      try {
        const eg = new THREE.ExtrudeGeometry(new THREE.Shape(shapePts), { depth: bh, bevelEnabled: false });
        eg.rotateX(-Math.PI / 2);
        eg.translate(0, Math.min(near.y - 1.5, sampleTerrainY(cx, cz) - 1.2), 0);
        applyWorldBoxUVs(eg, 0.065);
        bGeoms.push(eg); added++;
      } catch {}
    }
    const mergedB = mergeGeomsSimple(bGeoms);
    if (mergedB) {
      const bMat = new THREE.MeshStandardMaterial({
        color: mapDef.id === 'mc-1929' ? 0xf2ede4 : 0xe9edf2,
        map: makeGrandstandTexture(pbr.concreteDiff?.image || null),
        emissive: new THREE.Color(0xffe9c2),
        emissiveIntensity: mapDef.id === 'mc-1929' ? 0.06 : 0.02,
        roughness: 0.68, metalness: 0.14,
      });
      buildingMatsNight.push(bMat);
      const bMesh = new THREE.Mesh(mergedB, bMat); bMesh.receiveShadow = true;
      activeMapGroup.add(bMesh);
    }
  }

  // 4. Realistic Alpha-Cutout Multi-Layer Forest Trees (seated flush on exact sampleTerrainY!)
  const treeCount = mapDef.id === 'mc-1929' ? 110 : (isTouchDevice ? 220 : 380);
  const tData = [];
  for (let i = 0; i < treeCount; i++) {
    const idx = Math.floor((i / treeCount) * N);
    const side = i % 2 === 0 ? -1 : 1;
    const off = railOff + 10 + Math.random() * 110;
    const tx = pts[idx].x + rights[idx].x * side * off;
    const tz = pts[idx].z + rights[idx].z * side * off;
    if (nearestTrack(tx, tz).dist < railOff + 7) continue;
    tData.push([tx, sampleTerrainY(tx, tz), tz, 0.85 + Math.random() * 0.65]);
  }
  buildRealisticForest(tData, mapDef.treeColor, activeMapGroup, mapDef.id === 'mc-1929');

  activeCircuitMeta = { pts, coarsePts, halfW, runoffW, bounds: { minX, maxX, minZ, maxZ }, startPos: pts[0].clone(), halfPos: pts[Math.floor(N / 2)].clone(), nearestTrack };
  placeCarAt(pts[0], startYaw);
  camera.far = 1400; camera.updateProjectionMatrix();
  $('minimapTag').textContent = mapDef.name.toUpperCase().slice(0, 18);
  $('startMapLabel').textContent = `${mapDef.name} • Real 3D Circuit`;
  $('lapBadge').classList.add('show');
  $('btnRestoreSector01').style.display = 'none';

  // Stream rich CC0 .GLB trackside motorsport props in background
  populateCircuitGlbProps(pts, rights, tangents, curvatures, halfW, railOff, sampleTerrainY, mapDef, token);
  return true;
}

async function populateCircuitGlbProps(pts, rights, tangents, curvatures, halfW, railOff, sampleTerrainY, mapDef, token) {
  const [archTpl, lightTpl, tireTpl, flagTpl, chevTpl, bushTpl, tentTpl, sign3Tpl, sign2Tpl, sign1Tpl, palmTpl] = await Promise.all([
    loadPropTemplate('inflatable_start_arch'),
    loadPropTemplate('light_tower'),
    loadPropTemplate('tire_barrier'),
    loadPropTemplate('checkered_flag'),
    loadPropTemplate('chevron_sign_left'),
    loadPropTemplate('flowering_bush'),
    loadPropTemplate('folding_canopy_tent'),
    loadPropTemplate('countdown_sign_3_bars'),
    loadPropTemplate('countdown_sign_2_bars'),
    loadPropTemplate('countdown_sign_1_bar'),
    mapDef.water ? loadPropTemplate('palm_tree_small') : Promise.resolve(null),
  ]);
  if (token !== mapLoadToken || !activeMapGroup) return;

  const group = activeMapGroup, N = pts.length;
  const place = (tpl, pos, yaw, sx, sy = sx) => {
    if (!tpl) return;
    const c = tpl.clone(true);
    c.position.copy(pos); c.rotation.y = yaw; c.scale.set(sx, sy, sx);
    group.add(c);
  };

  if (archTpl) {
    const sz = new THREE.Box3().setFromObject(archTpl).getSize(new THREE.Vector3());
    const s = (halfW * 2 + 5.2) / Math.max(sz.x, sz.z, 1);
    const yaw0 = Math.atan2(-tangents[0].x, -tangents[0].z) + (sz.z > sz.x ? Math.PI / 2 : 0);
    place(archTpl, new THREE.Vector3(pts[0].x, pts[0].y, pts[0].z), yaw0, s);
  }
  // Paddock race team tents lining Start/Finish pit apron
  if (tentTpl) {
    for (let k = -2; k <= 2; k++) {
      const i = (N + k * 2) % N;
      const p = pts[i].clone().addScaledVector(rights[i], railOff + 5.5);
      p.y = sampleTerrainY(p.x, p.z);
      place(tentTpl, p, Math.atan2(-tangents[i].x, -tangents[i].z), 1.8);
    }
  }
  if (flagTpl) {
    for (const side of [-1, 1]) {
      const p = pts[0].clone().addScaledVector(rights[0], side * (halfW + 3.2));
      place(flagTpl, p, Math.atan2(-tangents[0].x, -tangents[0].z), 1.9);
    }
  }
  if (lightTpl) {
    for (let i = 0; i < N; i += Math.floor(N / 12)) {
      const side = (i % 2 === 0) ? -1 : 1;
      const p = pts[i].clone().addScaledVector(rights[i], side * (railOff + 2.4));
      place(lightTpl, p, Math.atan2(-rights[i].x * side, -rights[i].z * side), 2.3);
    }
  }
  let cornerCount = 0;
  for (let i = 8; i < N - 6; i += 6) {
    if (Math.abs(curvatures[i]) > 0.055 && cornerCount < 28) {
      const outSide = curvatures[i] > 0 ? -1 : 1;
      const yaw = Math.atan2(-tangents[i].x, -tangents[i].z);
      place(tireTpl, pts[i].clone().addScaledVector(rights[i], outSide * (railOff - 1.1)), yaw, 1.55);
      place(chevTpl, pts[i].clone().addScaledVector(rights[i], outSide * (railOff + 0.5)), yaw + (outSide > 0 ? Math.PI : 0), 1.5);
      // 300/200/100 braking countdown boards on approach to big corners
      if (cornerCount % 3 === 0) {
        const boards = [[sign3Tpl, 6], [sign2Tpl, 4], [sign1Tpl, 2]];
        for (const [bt, back] of boards) {
          const bi = (i - back + N) % N;
          const bp = pts[bi].clone().addScaledVector(rights[bi], outSide * (halfW + 3.4));
          place(bt, bp, Math.atan2(-tangents[bi].x, -tangents[bi].z), 1.45);
        }
      }
      cornerCount++;
    }
  }
  if (bushTpl) {
    for (let i = 0; i < N; i += 12) {
      const side = i % 24 === 0 ? 1 : -1;
      const p = pts[i].clone().addScaledVector(rights[i], side * (railOff + 4.8 + (i % 6)));
      p.y = sampleTerrainY(p.x, p.z);
      place(bushTpl, p, i * 0.7, 1.75);
    }
  }
  if (palmTpl) {
    for (let i = 0; i < N; i += 16) {
      const p = pts[i].clone().addScaledVector(rights[i], -(railOff + 6.0));
      p.y = sampleTerrainY(p.x, p.z);
      place(palmTpl, p, i * 0.5, 2.2);
    }
  }
}

// ---------------------------------------------------------------------------
// Bay City Sector 01 (Upgraded PBR + Realistic Alpha-Cutout Trees + Props)
// ---------------------------------------------------------------------------
async function buildCitySector01(token) {
  clearActiveMap();
  activeMapGroup = new THREE.Group(); scene.add(activeMapGroup);
  activeMapDef = MAP_CATALOG.find((m) => m.id === 'sector-01');
  currentMapId = 'sector-01';
  minSafeWorldY = -12;

  const pbr = pbrCache.ready ? pbrCache : await Promise.race([ensurePbrTextures(), new Promise((r) => setTimeout(() => r(pbrCache), 1800))]);
  if (token !== mapLoadToken) return false;

  const gTex = pbr.grassDiff ? pbr.grassDiff.clone() : makeGrassCanvasTex();
  gTex.needsUpdate = true; gTex.wrapS = THREE.RepeatWrapping; gTex.wrapT = THREE.RepeatWrapping; gTex.repeat.set(28, 28);
  const roadTexZ = pbr.asphaltDiff ? makeCircuitRoadTexture(pbr.asphaltDiff.image) : makeAsphaltCanvasTex();
  const roadTexX = roadTexZ.clone(); roadTexX.needsUpdate = true; roadTexX.rotation = Math.PI / 2; roadTexX.center.set(0.5, 0.5);
  roadTexZ.repeat.set(1, 18); roadTexX.repeat.set(1, 18);

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(WORLD_HALF * 2.4, WORLD_HALF * 2.4), new THREE.MeshStandardMaterial({ map: gTex, roughness: 0.94, metalness: 0 }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; activeMapGroup.add(ground);
  addStaticBox(0, -1, 0, WORLD_HALF * 4, 2, WORLD_HALF * 4, 0, 0, 1.25);

  const beach = new THREE.Mesh(new THREE.BoxGeometry(28, 0.3, WORLD_HALF * 2), new THREE.MeshStandardMaterial({ color: 0xcbb68c, roughness: 0.95 }));
  beach.position.set(WORLD_HALF + 6, -0.35, 0); activeMapGroup.add(beach);
  const seawall = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.2, WORLD_HALF * 2), new THREE.MeshStandardMaterial({ map: pbr.concreteDiff || null, color: 0xbac0c8, roughness: 0.78 }));
  seawall.position.set(WORLD_HALF - 4, 0.3, 0); seawall.receiveShadow = true; activeMapGroup.add(seawall);

  const roadMatZ = new THREE.MeshStandardMaterial({ map: roadTexZ, roughness: 0.72, metalness: 0.06, polygonOffset: true, polygonOffsetFactor: -1 });
  const roadMatX = new THREE.MeshStandardMaterial({ map: roadTexX, roughness: 0.72, metalness: 0.06, polygonOffset: true, polygonOffsetFactor: -1 });
  const addRoad = (cx, cz, w, len, alongX) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(alongX ? len : w, alongX ? w : len), alongX ? roadMatX : roadMatZ);
    m.rotation.x = -Math.PI / 2; m.position.set(cx, 0.04 + (alongX ? 0.008 : 0), cz); m.receiveShadow = true; activeMapGroup.add(m);
  };
  addRoad(0, 0, ROAD_W, RING_POS * 2 + ROAD_W, false); addRoad(0, 0, ROAD_W, RING_POS * 2 + ROAD_W, true);
  addRoad(-RING_POS, 0, ROAD_W + 2, RING_POS * 2 + ROAD_W + 2, false); addRoad(RING_POS, 0, ROAD_W + 2, RING_POS * 2 + ROAD_W + 2, false);
  addRoad(0, -RING_POS, ROAD_W + 2, RING_POS * 2 + ROAD_W + 2, true); addRoad(0, RING_POS, ROAD_W + 2, RING_POS * 2 + ROAD_W + 2, true);

  const winPalettes = [
    makeBuildingWindowTexture('#2c3646', '#ffd29a', 0.30),
    makeBuildingWindowTexture('#353b46', '#ffe4b5', 0.25),
    makeBuildingWindowTexture('#263242', '#9ee6ff', 0.34),
  ];
  const sharedMats = winPalettes.map((pal) => {
    const mat = new THREE.MeshStandardMaterial({ map: pal.map, emissiveMap: pal.emissiveMap, emissive: 0xffffff, emissiveIntensity: 0.14, roughness: 0.26, metalness: 0.62 });
    buildingMatsNight.push(mat); return mat;
  });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x3b404c, roughness: 0.72, metalness: 0.3 });
  [
    [-46, -42, 22, 62, 22, 0], [-82, -46, 26, 44, 24, 1], [-116, -44, 20, 32, 22, 2],
    [-48, -86, 24, 82, 24, 2], [-86, -88, 22, 56, 26, 0], [-120, -90, 22, 28, 20, 1],
    [-50, -124, 26, 38, 18, 1], [-94, -124, 24, 48, 20, 0],
    [-46, 48, 22, 54, 22, 1], [-84, 52, 28, 36, 24, 2], [-118, 52, 20, 28, 20, 0],
    [-48, 92, 24, 68, 22, 0], [-88, 94, 24, 42, 22, 1], [-120, 96, 20, 24, 22, 2],
    [-58, 126, 30, 30, 18, 2], [46, -44, 22, 74, 22, 2], [86, -46, 26, 48, 24, 0],
    [118, -42, 18, 26, 20, 1], [48, -88, 24, 96, 24, 0], [88, -90, 24, 52, 24, 1],
    [118, -92, 18, 30, 18, 2], [54, -124, 26, 40, 18, 1], [48, 48, 22, 46, 20, 0],
    [84, 48, 20, 32, 22, 1], [48, 92, 24, 58, 22, 2],
  ].forEach(([x, z, w, h, d, pi]) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), sharedMats[pi]); b.position.set(x, h / 2, z); b.receiveShadow = true; activeMapGroup.add(b);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.8, 1.2, d + 0.8), roofMat); cap.position.set(x, h + 0.6, z); activeMapGroup.add(cap);
    addStaticBox(x, h / 2, z, w, h, d); buildingRects.push({ x, z, w, d });
  });

  const rampMat = new THREE.MeshStandardMaterial({ map: makeRampChevronTexture(), roughness: 0.55, metalness: 0.25 });
  const addRamp = (x, z, w, h, len, rotY) => {
    const hyp = Math.hypot(len, h), ang = Math.atan2(h, len);
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.45, hyp), rampMat);
    m.position.set(x, h / 2 - 0.15, z); m.rotation.order = 'YXZ'; m.rotation.y = rotY; m.rotation.x = ang; m.receiveShadow = true; activeMapGroup.add(m);
    addStaticBox(x, h / 2 - 0.15, z, w, 0.45, hyp, rotY, ang, 1.15); rampRects.push({ x, z, w, d: len });
  };
  addRamp(0, -82, 8.5, 3.2, 16, 0); addRamp(112, 152, 8.5, 3.6, 17, Math.PI / 2);

  const treeCoords = [];
  for (let z = -140; z <= 140; z += 22) if (Math.abs(z) >= 18) treeCoords.push([-12.5, 0, z, 1.0], [12.5, 0, z, 1.05]);
  for (let x = -140; x <= 140; x += 26) if (Math.abs(x) >= 18) treeCoords.push([x, 0, -12.5, 0.95], [x, 0, 12.5, 1.05]);
  for (let z = -170; z <= 170; z += 18) treeCoords.push([174, 0, z, 1.15]);
  buildRealisticForest(treeCoords, 0x3b7236, activeMapGroup, true);

  const bMat = new THREE.MeshStandardMaterial({ color: 0xb0b8c4, roughness: 0.72, metalness: 0.15 });
  [[0, -WORLD_HALF, WORLD_HALF * 2, 3.2, 1.8], [0, WORLD_HALF, WORLD_HALF * 2, 3.2, 1.8], [-WORLD_HALF, 0, 1.8, 3.2, WORLD_HALF * 2], [WORLD_HALF - 4, 0, 1.8, 2.2, WORLD_HALF * 2]].forEach(([bx, bz, w, h, dz]) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, dz), bMat); m.position.set(bx, h / 2, bz); m.receiveShadow = true; activeMapGroup.add(m);
    addStaticBox(bx, h / 2, bz, w, h, dz);
  });

  const coneMat = new THREE.MeshStandardMaterial({ color: 0xff5500, roughness: 0.5 });
  for (let i = 0; i < 10; i++) addDynamicProp(new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.82, 8), coneMat), -5 + (i % 5) * 2.5, 0.55, -24 - Math.floor(i / 5) * 3.4, 0.58, 0.82, 0.58, 0.6);

  oceanMesh.position.set(WORLD_HALF + 1800, -1.6, 0); oceanMesh.visible = true;
  placeCarAt(new THREE.Vector3(0, 0.2, 12), 0);
  camera.far = 1400; camera.updateProjectionMatrix();
  $('minimapTag').textContent = 'SECTOR 01 • BAY';
  $('startMapLabel').textContent = 'Bay City Sector 01 • Open World';
  $('btnRestoreSector01').style.display = 'none';

  loadPropTemplate('inflatable_start_arch').then((tpl) => {
    if (!tpl || token !== mapLoadToken || !activeMapGroup) return;
    const c = tpl.clone(true), sz = new THREE.Box3().setFromObject(c).getSize(new THREE.Vector3());
    c.scale.setScalar((ROAD_W + 4) / Math.max(sz.x, sz.z, 1)); c.position.set(0, 0, -6); activeMapGroup.add(c);
  });
  return true;
}

// ---------------------------------------------------------------------------
// Custom / Built-In .GLB 3D Track Loader (Chunked & Non-Blocking)
// ---------------------------------------------------------------------------
async function loadCustomMapGlb(url, label = 'Custom Track', mapId = 'custom-glb', tokenOverride = null) {
  const token = tokenOverride ?? ++mapLoadToken;
  showToast(`Loading 3D map: ${label}...`);
  const gltf = await new Promise((resolve, reject) => gltfLoader.load(url, resolve, undefined, reject));
  if (token !== mapLoadToken) return false;

  const mapScene = gltf.scene;
  mapScene.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(mapScene), sz = box.getSize(new THREE.Vector3());
  const maxDim = Math.max(sz.x, sz.z, 1);
  if (maxDim > 4500) { mapScene.scale.setScalar(2200 / maxDim); mapScene.updateMatrixWorld(true); box.setFromObject(mapScene); }
  const center = box.getCenter(new THREE.Vector3());
  mapScene.position.set(-center.x, -box.min.y, -center.z); mapScene.updateMatrixWorld(true);

  clearActiveMap();
  activeMapGroup = mapScene; scene.add(activeMapGroup);
  currentMapId = mapId; minSafeWorldY = -12;

  const skipRegex = /tree|bush|foliage|leaf|leaves|crowd|spectator|flag|banner|sky|cloud|wire|cable|lamp|glass|wheel|arrow/i;
  let colliderCount = 0, totalTris = 0, roadCandidate = null;
  const meshes = []; mapScene.traverse((o) => { if (o.isMesh && o.geometry) meshes.push(o); });
  const vTmp = new THREE.Vector3();
  for (let mIdx = 0; mIdx < meshes.length; mIdx++) {
    if (token !== mapLoadToken) return false;
    const obj = meshes[mIdx]; obj.receiveShadow = true;
    const g = obj.geometry, posAttr = g.attributes?.position;
    if (!posAttr || posAttr.count < 3) continue;
    const mn = String(obj.name || obj.parent?.name || '').toLowerCase();
    if (/road|asphalt|track|tarmac|circuit|ground|floor|surface/i.test(mn) && !roadCandidate) roadCandidate = obj;
    if (!world || skipRegex.test(mn) || totalTris >= 180000) continue;
    const idxAttr = g.index, triCount = idxAttr ? Math.floor(idxAttr.count / 3) : Math.floor(posAttr.count / 3);
    if (triCount <= 0 || triCount > 85000 || totalTris + triCount > 180000) continue;
    try {
      const wv = new Float32Array(posAttr.count * 3);
      for (let i = 0; i < posAttr.count; i++) { vTmp.fromBufferAttribute(posAttr, i).applyMatrix4(obj.matrixWorld); wv[i * 3] = vTmp.x; wv[i * 3 + 1] = vTmp.y; wv[i * 3 + 2] = vTmp.z; }
      const inds = new Uint32Array(idxAttr ? idxAttr.count : posAttr.count);
      if (idxAttr) for (let i = 0; i < idxAttr.count; i++) inds[i] = idxAttr.getX(i); else for (let i = 0; i < posAttr.count; i++) inds[i] = i;
      const rb = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
      world.createCollider(RAPIER.ColliderDesc.trimesh(wv, inds).setFriction(1.25), rb);
      activeMapBodies.push(rb); colliderCount++; totalTris += triCount;
    } catch {}
    if (mIdx % 6 === 5) await yieldFrame();
  }
  if (world) {
    const safeRb = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0, -1, 0));
    world.createCollider(RAPIER.ColliderDesc.cuboid(5000, 1, 5000).setFriction(1.0), safeRb);
    activeMapBodies.push(safeRb);
  }
  const spO = new THREE.Vector3(0, 400, 0);
  if (roadCandidate) { const rb = new THREE.Box3().setFromObject(roadCandidate), rc = rb.getCenter(new THREE.Vector3()); spO.set(rc.x, rb.max.y + 80, rc.z); }
  const hits = new THREE.Raycaster(spO, new THREE.Vector3(0, -1, 0), 0, 900).intersectObject(activeMapGroup, true);
  const sp = hits.length ? hits[0].point.clone().add(new THREE.Vector3(0, 0.8, 0)) : new THREE.Vector3(0, 2, 0);
  fallbackGroundY = sp.y - 0.5;
  placeCarAt(sp, 0);
  camera.far = 1400; camera.updateProjectionMatrix();
  $('minimapTag').textContent = label.toUpperCase().slice(0, 18);
  $('startMapLabel').textContent = `${label} • 3D Mesh Track`;
  $('btnRestoreSector01').style.display = 'inline-flex';
  showToast(`${label} ready (${colliderCount} colliders, ${(totalTris / 1000).toFixed(0)}k tris)`);
  return true;
}

async function switchMap(mapId) {
  const def = MAP_CATALOG.find((m) => m.id === mapId) || MAP_CATALOG[0];
  const token = ++mapLoadToken;
  document.querySelectorAll('.map-card').forEach((c) => c.classList.toggle('active', c.dataset.mapId === def.id));
  showToast(`Loading ${def.name}...`, 2800);
  try {
    if (def.type === 'f1') await buildRealF1Circuit(def, token);
    else if (def.type === 'glb') await loadCustomMapGlb(def.url, def.name, def.id, token);
    else await buildCitySector01(token);
    if (token === mapLoadToken) {
      document.querySelectorAll('.map-card').forEach((c) => c.classList.toggle('active', c.dataset.mapId === def.id));
      showToast(`${def.name} ready!`);
    }
  } catch (err) {
    console.warn('Map load fallback:', err);
    if (token === mapLoadToken) { showToast(`${def.name} failed, loading Bay City`); await buildCitySector01(token); }
  }
}

// ---------------------------------------------------------------------------
// Vehicle Physics (Lower CoM + 45/55 AWD + Downforce + Anti-Wheelie)
// ---------------------------------------------------------------------------
function buildVehiclePhysics() {
  if (!world) return;
  chassisBody = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(0, 1.4, 0).setLinearDamping(0.06).setAngularDamping(0.65).setCanSleep(false));
  const colDesc = RAPIER.ColliderDesc.cuboid(0.95, 0.42, 2.15).setTranslation(0, 0.14, 0).setMass(1420).setFriction(0.22).setRestitution(0.04);
  world.createCollider(colDesc, chassisBody);

  vehicleController = world.createVehicleController(chassisBody);
  vehicleController.indexUpAxis = 1;
  vehicleController.setIndexForwardAxis = 2;

  [{ x: -0.88, y: 0.10, z: -1.36 }, { x: 0.88, y: 0.10, z: -1.36 }, { x: -0.88, y: 0.10, z: 1.32 }, { x: 0.88, y: 0.10, z: 1.32 }].forEach((pt, idx) => {
    vehicleController.addWheel(pt, { x: 0, y: -1, z: 0 }, { x: -1, y: 0, z: 0 }, 0.42, 0.36);
    vehicleController.setWheelSuspensionStiffness(idx, 52);
    vehicleController.setWheelSuspensionCompression(idx, 6.5);
    vehicleController.setWheelSuspensionRelaxation(idx, 7.5);
    vehicleController.setWheelMaxSuspensionTravel(idx, 0.30);
    vehicleController.setWheelMaxSuspensionForce(idx, 32000);
    vehicleController.setWheelFrictionSlip(idx, idx < 2 ? 3.25 : 2.75);
    vehicleController.setWheelSideFrictionStiffness(idx, idx < 2 ? 1.9 : 1.55);
  });
}

function resetCar() { placeCarAt(lastMapSpawn, lastMapSpawnYaw); showToast('Car Reset'); }

// ---------------------------------------------------------------------------
// Headlights, Nitro Cones & Supercar .GLB Loader
// ---------------------------------------------------------------------------
function attachCarEffects() {
  headlightSpotL = new THREE.SpotLight(0xeef6ff, 0, 68, Math.PI / 5.0, 0.55, 1.3);
  headlightSpotR = new THREE.SpotLight(0xeef6ff, 0, 68, Math.PI / 5.0, 0.55, 1.3);
  headlightSpotL.position.set(-0.68, 0.72, -1.9); headlightSpotR.position.set(0.68, 0.72, -1.9);
  const tL = new THREE.Object3D(); tL.position.set(-1.1, 0.08, -22);
  const tR = new THREE.Object3D(); tR.position.set(1.1, 0.08, -22);
  headlightSpotL.target = tL; headlightSpotR.target = tR;
  carRoot.add(headlightSpotL, headlightSpotR, tL, tR);

  const fG = new THREE.ConeGeometry(0.11, 1.15, 10); fG.rotateX(Math.PI / 2);
  const fM = new THREE.MeshBasicMaterial({ color: 0x60d5ff, transparent: true, opacity: 0 });
  nitroFlameL = new THREE.Mesh(fG, fM); nitroFlameR = new THREE.Mesh(fG, fM);
  nitroFlameL.position.set(-0.42, 0.36, 2.55); nitroFlameR.position.set(0.42, 0.36, 2.55);
  carRoot.add(nitroFlameL, nitroFlameR);
}

function setHeadlights(on) {
  headlightsOn = Boolean(on);
  if (headlightSpotL) headlightSpotL.intensity = headlightsOn ? 85 : 0;
  if (headlightSpotR) headlightSpotR.intensity = headlightsOn ? 85 : 0;
  if (currentCarModel) {
    const fl = currentCarModel.getObjectByName('lights');
    if (fl?.material && 'emissive' in fl.material) { fl.material.emissive.setHex(headlightsOn ? 0xddeeff : 0x000000); fl.material.emissiveIntensity = headlightsOn ? 3.2 : 0; }
  }
  $('btnHudLights')?.classList.toggle('active', headlightsOn);
}

function applyPaintColor(hex) {
  currentPaintHex = hex;
  const col = new THREE.Color(hex);
  for (const m of carPaintMaterials) {
    m.color.copy(col);
    if ('metalness' in m) m.metalness = Math.max(m.metalness, 0.85);
    if ('roughness' in m) m.roughness = Math.min(m.roughness, 0.16);
    if ('clearcoat' in m) { m.clearcoat = 1.0; m.clearcoatRoughness = 0.03; }
    if ('envMapIntensity' in m) m.envMapIntensity = 1.55;
  }
  document.querySelectorAll('.swatch').forEach((s) => s.classList.toggle('active', s.dataset.hex === hex));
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

  if (carDef.id === 'ferrari-458') {
    const bodyMat = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(currentPaintHex), metalness: 0.92, roughness: 0.15, clearcoat: 1.0, clearcoatRoughness: 0.025, envMapIntensity: 1.6 });
    const glassMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, metalness: 0.25, roughness: 0.02, transmission: 0.92, transparent: true, opacity: 0.9 });
    const detailMat = new THREE.MeshStandardMaterial({ color: 0x1e2026, metalness: 0.86, roughness: 0.32 });
    const tailMat = new THREE.MeshStandardMaterial({ color: 0x991111, emissive: 0xff1616, emissiveIntensity: 0.45, roughness: 0.15 });
    brakeLightMats.push(tailMat);

    const bN = model.getObjectByName('body'); if (bN) bN.material = bodyMat; carPaintMaterials.push(bodyMat);
    const gN = model.getObjectByName('glass'); if (gN) gN.material = glassMat;
    ['rim_fl', 'rim_fr', 'rim_rl', 'rim_rr', 'trim'].forEach((n) => { const o = model.getObjectByName(n); if (o) o.material = detailMat; });
    const lr = model.getObjectByName('lights_red'); if (lr) lr.material = tailMat;
    ['wheel_fl', 'wheel_fr', 'wheel_rl', 'wheel_rr'].forEach((n) => { const w = model.getObjectByName(n); if (w) carWheelNodes.push({ obj: w, isFront: n.endsWith('fl') || n.endsWith('fr'), isFerrari: true }); });
  } else {
    const box = new THREE.Box3().setFromObject(model), sz = box.getSize(new THREE.Vector3());
    if (sz.x > sz.z * 1.15) { model.rotation.y = Math.PI / 2; box.setFromObject(model); box.getSize(sz); }
    model.scale.setScalar(4.45 / Math.max(sz.x, sz.z, 0.01));
    box.setFromObject(model); const c = box.getCenter(new THREE.Vector3());
    model.position.set(-c.x, -box.min.y, -c.z);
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

  // Soft feathered elliptical ground contact shadow under ANY car!
  const shC = document.createElement('canvas'); shC.width = 128; shC.height = 256;
  const shCtx = shC.getContext('2d');
  shCtx.save(); shCtx.translate(64, 128); shCtx.scale(0.88, 1.0);
  const rg = shCtx.createRadialGradient(0, 0, 14, 0, 0, 108);
  rg.addColorStop(0, 'rgba(0,0,0,0.68)'); rg.addColorStop(0.62, 'rgba(0,0,0,0.32)'); rg.addColorStop(1, 'rgba(0,0,0,0)');
  shCtx.fillStyle = rg; shCtx.fillRect(-128, -128, 256, 256); shCtx.restore();
  const aoMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(2.55, 5.25),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(shC), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 })
  );
  aoMesh.rotation.x = -Math.PI / 2; aoMesh.position.y = 0.03;
  model.add(aoMesh);
  if (carDef.id === 'ferrari-458') model.position.y = -0.34;
  else model.position.y -= 0.34;

  model.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  currentCarDef = carDef; currentCarModel = model; carRoot.add(model);
  $('hudCarName').textContent = label;
  document.querySelectorAll('.car-card').forEach((c) => c.classList.toggle('active', c.dataset.carId === carDef.id));
  applyPaintColor(carDef.defaultPaint || currentPaintHex);
  setHeadlights(headlightsOn);
}

// ---------------------------------------------------------------------------
// HDR Moods (Daylight Los Santos / Golden Sunset / Midnight Shanghai)
// ---------------------------------------------------------------------------
async function setMood(mood) {
  currentMood = (mood === 'sunset' || mood === 'night') ? mood : 'day';
  $('moodBadge').textContent = currentMood === 'day' ? 'Daylight' : (currentMood === 'night' ? 'Night' : 'Sunset');
  $('btnMoodCycleStart').textContent = `Mood: ${$('moodBadge').textContent}`;
  document.querySelectorAll('[data-mood]').forEach((b) => b.classList.toggle('active', b.dataset.mood === currentMood));

  const u = skyMat.uniforms;
  if (currentMood === 'day') {
    u.uTop.value.setHex(0x1f62c9); u.uHorizon.value.setHex(0xbce0ff);
    u.uCloudLit.value.setHex(0xffffff); u.uCloudShade.value.setHex(0x9cb4d1); u.uCloudAmt.value = 0.46;
    u.uSunDir.value.set(0.45, 0.62, -0.64).normalize(); u.uSunCol.value.setHex(0xfff5d6); u.uStars.value = 0.0;
    sunLight.color.setHex(0xfff4dc); sunLight.intensity = 2.65;
    hemiLight.color.setHex(0xc4e2ff); hemiLight.groundColor.setHex(0x524c3e); hemiLight.intensity = 0.88;
    scene.fog.color.setHex(0xb8dcff); scene.fog.density = 0.00055;
    scene.background = new THREE.Color(0x6fb3f2);
    renderer.toneMappingExposure = 0.98;
    if (sunFlare) { sunFlare.material.color.setHex(0xfff7dc); sunFlare.material.opacity = 0.65; }
    buildingMatsNight.forEach((m) => m.emissiveIntensity = 0.02);
    lampGlowMats.forEach((m) => m.color.setHex(0x9ca3af));
    setHeadlights(false);
  } else if (currentMood === 'night') {
    u.uTop.value.setHex(0x04081a); u.uHorizon.value.setHex(0x1c2544);
    u.uCloudLit.value.setHex(0x3a4a78); u.uCloudShade.value.setHex(0x11182c); u.uCloudAmt.value = 0.40;
    u.uSunDir.value.set(-0.4, 0.36, -0.82).normalize(); u.uSunCol.value.setHex(0x7ca2ff); u.uStars.value = 1.0;
    sunLight.color.setHex(0x88b0ff); sunLight.intensity = 0.65;
    hemiLight.color.setHex(0x344a85); hemiLight.groundColor.setHex(0x141620); hemiLight.intensity = 0.68;
    scene.fog.color.setHex(0x11162a); scene.fog.density = 0.0012;
    scene.background = new THREE.Color(0x090d1e);
    renderer.toneMappingExposure = 1.22;
    if (sunFlare) { sunFlare.material.color.setHex(0x9bbdff); sunFlare.material.opacity = 0.32; }
    buildingMatsNight.forEach((m) => m.emissiveIntensity = 0.85);
    lampGlowMats.forEach((m) => m.color.setHex(0xffe7aa));
    setHeadlights(true);
  } else {
    // Rich GTA V Golden-Hour Sunset (bright, atmospheric, never muddy black!)
    u.uTop.value.setHex(0x284378); u.uHorizon.value.setHex(0xf49b63);
    u.uCloudLit.value.setHex(0xffd7a8); u.uCloudShade.value.setHex(0x8f5b6b); u.uCloudAmt.value = 0.58;
    u.uSunDir.value.set(0.58, 0.25, -0.77).normalize(); u.uSunCol.value.setHex(0xffdca8); u.uStars.value = 0.12;
    sunLight.color.setHex(0xffc992); sunLight.intensity = 2.45;
    hemiLight.color.setHex(0xffc092); hemiLight.groundColor.setHex(0x3b2f3d); hemiLight.intensity = 0.82;
    scene.fog.color.setHex(0xdc9973); scene.fog.density = 0.00082;
    scene.background = new THREE.Color(0xa67068);
    renderer.toneMappingExposure = 1.06;
    if (sunFlare) { sunFlare.material.color.setHex(0xffd6a0); sunFlare.material.opacity = 0.85; }
    buildingMatsNight.forEach((m) => m.emissiveIntensity = 0.28);
    lampGlowMats.forEach((m) => m.color.setHex(0xffdfa0));
    setHeadlights(false);
  }

  oceanMat.uniforms.uSkyTop.value.copy(u.uTop.value);
  oceanMat.uniforms.uSkyH.value.copy(u.uHorizon.value);
  oceanMat.uniforms.uSunDir.value.copy(u.uSunDir.value);
  oceanMat.uniforms.uSunCol.value.copy(u.uSunCol.value);

  if (!hdrCache[currentMood]) {
    const tryHdr = (url) => new Promise((res, rej) => rgbeLoader.load(url, res, undefined, rej));
    try {
      const tex = await tryHdr(HDR_URLS[currentMood]);
      hdrCache[currentMood] = pmremGen.fromEquirectangular(tex).texture; tex.dispose();
    } catch {
      try {
        const tex = await tryHdr(currentMood === 'day' ? HDR_URLS.fallbackDay : HDR_URLS.fallbackSunset);
        hdrCache[currentMood] = pmremGen.fromEquirectangular(tex).texture; tex.dispose();
      } catch {
        hdrCache[currentMood] = pmremGen.fromScene(new RoomEnvironment(), 0.04).texture;
      }
    }
  }
  scene.environment = hdrCache[currentMood];
}

function setQuality(q) {
  currentQuality = q;
  const dpr = window.devicePixelRatio || 1;
  if (q === 'balanced') {
    renderer.setPixelRatio(Math.min(dpr, 1.0));
    renderer.shadowMap.enabled = false;
    usePostFX = false;
  } else if (q === 'high') {
    renderer.setPixelRatio(Math.min(dpr, 1.25));
    renderer.shadowMap.enabled = true;
    sunLight.shadow.mapSize.set(1024, 1024);
    usePostFX = !isTouchDevice && Boolean(composer);
    if (bloomPass) bloomPass.strength = 0.14;
  } else {
    renderer.setPixelRatio(Math.min(dpr, isTouchDevice ? 1.35 : 1.75));
    renderer.shadowMap.enabled = true;
    sunLight.shadow.mapSize.set(isTouchDevice ? 1024 : 2048, isTouchDevice ? 1024 : 2048);
    usePostFX = !isTouchDevice && Boolean(composer);
    if (bloomPass) bloomPass.strength = 0.18;
  }
  if (sunLight.shadow.map) { sunLight.shadow.map.dispose(); sunLight.shadow.map = null; }
  renderer.setSize(window.innerWidth, window.innerHeight);
  if (composer) composer.setSize(window.innerWidth, window.innerHeight);
  document.querySelectorAll('[data-qual]').forEach((b) => b.classList.toggle('active', b.dataset.qual === q));
}

// ---------------------------------------------------------------------------
// Web Audio Engine Synthesizer
// ---------------------------------------------------------------------------
function ensureAudio() {
  if (audioCtx || soundMuted) return;
  try {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    engineOsc1 = audioCtx.createOscillator(); engineOsc1.type = 'sawtooth';
    engineOsc2 = audioCtx.createOscillator(); engineOsc2.type = 'triangle';
    engineFilter = audioCtx.createBiquadFilter(); engineFilter.type = 'lowpass'; engineFilter.frequency.value = 320;
    engineGain = audioCtx.createGain(); engineGain.gain.value = 0;
    engineOsc1.connect(engineFilter); engineOsc2.connect(engineFilter); engineFilter.connect(engineGain); engineGain.connect(audioCtx.destination);
    engineOsc1.start(); engineOsc2.start();
    const nBuf = audioCtx.createBuffer(1, audioCtx.sampleRate, audioCtx.sampleRate);
    const ch = nBuf.getChannelData(0); for (let i = 0; i < ch.length; i++) ch[i] = Math.random() * 2 - 1;
    const ns = audioCtx.createBufferSource(); ns.buffer = nBuf; ns.loop = true;
    const bp = audioCtx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1850; bp.Q.value = 6.5;
    screechGain = audioCtx.createGain(); screechGain.gain.value = 0;
    ns.connect(bp); bp.connect(screechGain); screechGain.connect(audioCtx.destination); ns.start();
  } catch {}
}

function updateAudio(speedKmh, throttle, drifting, boosting) {
  if (!audioCtx || !engineGain) return;
  if (soundMuted || !gameStarted) { engineGain.gain.setTargetAtTime(0, audioCtx.currentTime, 0.08); screechGain.gain.setTargetAtTime(0, audioCtx.currentTime, 0.08); return; }
  const gear = Math.max(1, Math.min(6, Math.floor(speedKmh / 52) + 1));
  const rpm = Math.min(1, ((speedKmh % 52) / 52) * 0.8 + (speedKmh < 12 ? throttle * 0.25 : 0.2));
  const freq = 58 + rpm * 155 + (boosting ? 40 : 0) + gear * 8;
  engineOsc1.frequency.setTargetAtTime(freq, audioCtx.currentTime, 0.05);
  engineOsc2.frequency.setTargetAtTime(freq * 1.98, audioCtx.currentTime, 0.05);
  engineFilter.frequency.setTargetAtTime(220 + rpm * 980 + (boosting ? 500 : 0), audioCtx.currentTime, 0.06);
  engineGain.gain.setTargetAtTime(0.032 + throttle * 0.052 + (boosting ? 0.03 : 0), audioCtx.currentTime, 0.06);
  screechGain.gain.setTargetAtTime(drifting && speedKmh > 28 ? Math.min(0.05, (speedKmh - 24) * 0.00055) : 0, audioCtx.currentTime, 0.05);
}

// ---------------------------------------------------------------------------
// Dynamic Minimap Radar
// ---------------------------------------------------------------------------
function renderMinimap(px, pz, yaw) {
  const canvas = $('minimapCanvas'); if (!canvas) return;
  const ctx = canvas.getContext('2d'), sz = canvas.width;
  ctx.fillStyle = '#090d14'; ctx.fillRect(0, 0, sz, sz);

  if (activeCircuitMeta) {
    const { pts, bounds } = activeCircuitMeta;
    const scale = (sz - 24) / Math.max(10, bounds.maxX - bounds.minX, bounds.maxZ - bounds.minZ);
    const ox = sz / 2 - ((bounds.minX + bounds.maxX) / 2) * scale;
    const oz = sz / 2 - ((bounds.minZ + bounds.maxZ) / 2) * scale;
    ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 6.5; ctx.lineJoin = 'round';
    ctx.beginPath(); for (let i = 0; i < pts.length; i += 2) { const mx = ox + pts[i].x * scale, mz = oz + pts[i].z * scale; if (i === 0) ctx.moveTo(mx, mz); else ctx.lineTo(mx, mz); }
    ctx.closePath(); ctx.stroke();
    ctx.strokeStyle = '#9aa4b2'; ctx.lineWidth = 2.6; ctx.stroke();
    ctx.fillStyle = '#30d158'; ctx.beginPath(); ctx.arc(ox + pts[0].x * scale, oz + pts[0].z * scale, 3.6, 0, Math.PI * 2); ctx.fill();
    ctx.save(); ctx.translate(ox + px * scale, oz + pz * scale); ctx.rotate(-yaw);
    ctx.fillStyle = '#ff3b30'; ctx.beginPath(); ctx.moveTo(0, -6.5); ctx.lineTo(4.2, 4.8); ctx.lineTo(0, 2.2); ctx.lineTo(-4.2, 4.8); ctx.closePath(); ctx.fill(); ctx.restore();
    return;
  }
  if (currentMapId !== 'sector-01') {
    const cx = sz / 2, cy = sz / 2;
    ctx.strokeStyle = 'rgba(255,255,255,0.12)'; ctx.lineWidth = 1.5;
    [22, 42, 60].forEach((r) => { ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke(); });
    ctx.fillStyle = 'rgba(255,255,255,0.45)'; ctx.font = 'bold 9px monospace'; ctx.textAlign = 'center'; ctx.fillText('N', cx, 16);
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(-yaw);
    ctx.fillStyle = '#ff3b30'; ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(5, 6); ctx.lineTo(0, 3); ctx.lineTo(-5, 6); ctx.closePath(); ctx.fill(); ctx.restore();
    return;
  }
  const scale = sz / (WORLD_HALF * 2.18), cx = sz / 2, cy = sz / 2, rw = ROAD_W * scale;
  ctx.fillStyle = '#0b3554'; ctx.fillRect(cx + (WORLD_HALF - 4) * scale, 0, sz, sz);
  ctx.fillStyle = '#2d323c'; ctx.fillRect(cx - rw / 2, cy - RING_POS * scale, rw, RING_POS * 2 * scale); ctx.fillRect(cx - RING_POS * scale, cy - rw / 2, RING_POS * 2 * scale, rw);
  ctx.strokeStyle = '#3a404c'; ctx.lineWidth = rw; ctx.strokeRect(cx - RING_POS * scale, cy - RING_POS * scale, RING_POS * 2 * scale, RING_POS * 2 * scale);
  ctx.fillStyle = '#4b5563'; for (const b of buildingRects) ctx.fillRect(cx + (b.x - b.w / 2) * scale, cy + (b.z - b.d / 2) * scale, Math.max(2, b.w * scale), Math.max(2, b.d * scale));
  ctx.fillStyle = '#ffd60a'; for (const r of rampRects) ctx.fillRect(cx + (r.x - r.w / 2) * scale, cy + (r.z - r.d / 2) * scale, Math.max(2, r.w * scale), Math.max(2, r.d * scale));
  ctx.save(); ctx.translate(cx + px * scale, cy + pz * scale); ctx.rotate(-yaw);
  ctx.fillStyle = '#ff3b30'; ctx.beginPath(); ctx.moveTo(0, -6.5); ctx.lineTo(4.2, 5); ctx.lineTo(0, 2.5); ctx.lineTo(-4.2, 5); ctx.closePath(); ctx.fill(); ctx.restore();
}

// ---------------------------------------------------------------------------
// Native Multi-Touch Input Engine (100% Simultaneous Gas + Steer + Nitro + Drift)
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
      if (e.type === 'touchstart' && act) { activeTouches.set(t.identifier, act); changed = true; ensureAudio(); }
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
    btn.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') return; e.preventDefault(); e.stopPropagation(); activePointers.set(e.pointerId, action); syncTouchState(); ensureAudio(); });
    const endP = (e) => { if (e.pointerType === 'touch' || !activePointers.has(e.pointerId)) return; e.preventDefault(); e.stopPropagation(); activePointers.delete(e.pointerId); syncTouchState(); };
    btn.addEventListener('pointerup', endP); btn.addEventListener('pointercancel', endP); btn.addEventListener('pointerleave', endP);
  });
}

// ---------------------------------------------------------------------------
// UI Binding
// ---------------------------------------------------------------------------
function setupUI() {
  const mList = $('mapList');
  mList.innerHTML = MAP_CATALOG.map((m) => `<button type="button" class="map-card${m.id === currentMapId ? ' active' : ''}" data-map-id="${m.id}"><strong>${m.name}</strong><small>${m.meta}</small></button>`).join('');
  mList.querySelectorAll('.map-card').forEach((b) => b.addEventListener('click', () => switchMap(b.dataset.mapId)));

  const cList = $('carList');
  cList.innerHTML = CAR_CATALOG.map((c) => `<button type="button" class="car-card${c.id === currentCarDef.id ? ' active' : ''}" data-car-id="${c.id}"><div><strong>${c.name}</strong><small>${c.meta}</small></div><span class="car-tag">${c.tag}</span></button>`).join('');
  cList.querySelectorAll('.car-card').forEach((b) => b.addEventListener('click', () => { const d = CAR_CATALOG.find((x) => x.id === b.dataset.carId); if (d) loadCarModel(d).catch((e) => showToast('Model error: ' + e.message)); }));

  const sw = $('paintSwatches');
  sw.innerHTML = PAINT_SWATCHES.map((p) => `<button type="button" class="swatch" data-hex="${p.hex}" title="${p.name}" style="background:${p.hex};"></button>`).join('');
  sw.querySelectorAll('.swatch').forEach((b) => b.addEventListener('click', () => applyPaintColor(b.dataset.hex)));

  $('btnLoadGlbUrl').addEventListener('click', async () => {
    const u = $('customGlbUrl').value.trim(); if (!/^https?:\/\//i.test(u)) return showToast('Enter valid https:// .glb URL');
    try { await loadCarModel({ id: 'custom-url', name: 'Custom Online Car', url: u, defaultPaint: currentPaintHex, topSpeed: 320, accel: 80 }); } catch { showToast('Failed to load car URL'); }
  });
  $('btnPickGlbFile').addEventListener('click', () => $('customGlbFile').click());
  $('customGlbFile').addEventListener('change', async (e) => {
    const f = e.target.files?.[0]; if (!f) return;
    try { await loadCarModel({ id: 'custom-local', name: f.name.replace(/\.(glb|gltf)$/i, ''), url: URL.createObjectURL(f), defaultPaint: currentPaintHex, topSpeed: 320, accel: 80 }); } catch { showToast('Could not parse car .glb'); }
    e.target.value = '';
  });
  $('btnLoadMapUrl').addEventListener('click', async () => {
    const u = $('customMapUrl').value.trim(); if (!/^https?:\/\//i.test(u)) return showToast('Enter valid https:// map .glb URL');
    try { await loadCustomMapGlb(u, 'Custom Track'); } catch { showToast('Map load failed (check CORS / .glb)'); }
  });
  $('btnPickMapFile').addEventListener('click', () => $('customMapFile').click());
  $('customMapFile').addEventListener('change', async (e) => {
    const f = e.target.files?.[0]; if (!f) return;
    try { await loadCustomMapGlb(URL.createObjectURL(f), f.name.replace(/\.(glb|gltf)$/i, '')); } catch { showToast('Could not parse map .glb'); }
    e.target.value = '';
  });
  $('btnRestoreSector01').addEventListener('click', () => switchMap('be-1925'));

  const openG = () => $('garageOverlay').classList.add('open'), closeG = () => $('garageOverlay').classList.remove('open');
  $('btnOpenGarageStart').addEventListener('click', openG); $('btnOpenMapsStart').addEventListener('click', openG);
  $('btnHudGarage').addEventListener('click', openG); $('btnCloseGarage').addEventListener('click', closeG);
  $('garageOverlay').addEventListener('click', (e) => { if (e.target === $('garageOverlay')) closeG(); });

  const cycleMood = () => setMood(currentMood === 'day' ? 'sunset' : (currentMood === 'sunset' ? 'night' : 'day'));
  $('btnMoodCycleStart').addEventListener('click', cycleMood); $('moodBadge').addEventListener('click', cycleMood);
  document.querySelectorAll('[data-mood]').forEach((b) => b.addEventListener('click', () => setMood(b.dataset.mood)));
  document.querySelectorAll('[data-qual]').forEach((b) => b.addEventListener('click', () => setQuality(b.dataset.qual)));

  const syncTouchToggle = () => {
    const on = gameStarted && touchControlsEnabled;
    $('touchControls').classList.toggle('active', on);
    $('driveHUD').classList.toggle('touch-on', on);
    $('btnHudTouch').classList.toggle('active', touchControlsEnabled);
  };
  $('btnHudTouch').addEventListener('click', () => { touchControlsEnabled = !touchControlsEnabled; syncTouchToggle(); showToast(touchControlsEnabled ? 'Touch Controls ON' : 'Touch Controls OFF'); });
  $('btnStartDrive').addEventListener('click', () => {
    clearAllInputs(); gameStarted = true; document.body.classList.add('driving');
    camModeIdx = 0; lapStartTime = performance.now();
    $('startOverlay').classList.remove('open'); $('driveHUD').classList.add('active');
    syncTouchToggle(); ensureAudio(); if (audioCtx?.state === 'suspended') audioCtx.resume().catch(() => {});
  });

  const cycleCam = () => { camModeIdx = (camModeIdx + 1) % CAM_MODES.length; $('hudCamName').textContent = CAM_MODES[camModeIdx]; showToast(CAM_MODES[camModeIdx]); };
  $('btnHudCam').addEventListener('click', cycleCam);
  $('btnHudLights').addEventListener('click', () => { setHeadlights(!headlightsOn); showToast(headlightsOn ? 'Headlights On' : 'Headlights Off'); });
  $('btnHudReset').addEventListener('click', resetCar);
  $('btnHudSound').addEventListener('click', () => { soundMuted = !soundMuted; $('btnHudSound').textContent = soundMuted ? 'Muted' : 'Audio'; if (!soundMuted) ensureAudio(); });

  window.addEventListener('keydown', (e) => {
    if (document.activeElement?.tagName === 'INPUT') return;
    keys[e.code] = true;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    if (e.code === 'KeyG') $('garageOverlay').classList.toggle('open');
    if (e.code === 'KeyC') cycleCam(); if (e.code === 'KeyH') setHeadlights(!headlightsOn);
    if (e.code === 'KeyR') resetCar(); if (e.code === 'KeyM') { soundMuted = !soundMuted; $('btnHudSound').textContent = soundMuted ? 'Muted' : 'Audio'; }
    if (e.code === 'KeyT') cycleMood(); if (e.code === 'Escape') closeG();
  });
  window.addEventListener('keyup', (e) => { keys[e.code] = false; });
  window.addEventListener('blur', clearAllInputs);
  document.addEventListener('visibilitychange', () => { if (document.hidden) clearAllInputs(); });

  const wrap = $('canvasWrap'); wrap.style.touchAction = 'none';
  wrap.addEventListener('pointerdown', (e) => { if (activePointers.has(e.pointerId) || orbitPointerId !== null) return; orbitPointerId = e.pointerId; lastDragX = e.clientX; lastDragY = e.clientY; });
  window.addEventListener('pointermove', (e) => {
    if (e.pointerId !== orbitPointerId) return;
    orbitAngle -= (e.clientX - lastDragX) * 0.0065;
    orbitPitch = Math.max(0.08, Math.min(0.68, orbitPitch + (e.clientY - lastDragY) * 0.0045));
    lastDragX = e.clientX; lastDragY = e.clientY;
  });
  const endOrbit = (e) => { if (e.pointerId === orbitPointerId) orbitPointerId = null; };
  window.addEventListener('pointerup', endOrbit); window.addEventListener('pointercancel', endOrbit);
  bindTouchControls(); syncTouchToggle();
}

// ---------------------------------------------------------------------------
// Main Fixed-Timestep Physics & 60 FPS Render Loop
// ---------------------------------------------------------------------------
let lastT = performance.now();
function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, Math.max(0.001, (now - lastT) / 1000));
  lastT = now;

  fpsFrames++;
  if (now - fpsTimer >= 1000) { $('fpsBadge').textContent = `${fpsFrames} FPS`; fpsFrames = 0; fpsTimer = now; }

  const gas = gameStarted && Boolean(keys['KeyW'] || keys['ArrowUp'] || touch.gas);
  const brake = gameStarted && Boolean(keys['KeyS'] || keys['ArrowDown'] || touch.brake);
  const left = gameStarted && Boolean(keys['KeyA'] || keys['ArrowLeft'] || touch.left);
  const right = gameStarted && Boolean(keys['KeyD'] || keys['ArrowRight'] || touch.right);
  const handbrake = gameStarted && Boolean(keys['Space'] || touch.handbrake);
  const wantsNitro = gameStarted && Boolean(keys['ShiftLeft'] || keys['ShiftRight'] || touch.nitro) && gas && nitroAmount > 0.04;

  if (wantsNitro) nitroAmount = Math.max(0, nitroAmount - dt * 0.25);
  else nitroAmount = Math.min(1, nitroAmount + dt * 0.14);

  const steerInput = (left ? 1 : 0) - (right ? 1 : 0);
  currentSteerVis += (steerInput * 0.5 - currentSteerVis) * Math.min(1, dt * 12);

  let carYaw = 0;
  let isOffRoad = false;
  if (rapierReady && world && chassisBody && vehicleController) {
    physicsAccum += dt;
    let steps = 0;
    const maxSpd = currentCarDef.topSpeed || 315;
    const baseForce = (currentCarDef.accel || 78) * 235;
    const boostMult = wantsNitro ? 1.8 : 1.0;

    while (physicsAccum >= FIXED_DT && steps < 3) {
      const speedMs = -vehicleController.currentVehicleSpeed();
      const speedKmh = Math.abs(speedMs) * 3.6;

      let groundedWheels = 0;
      for (let wi = 0; wi < 4; wi++) if (vehicleController.wheelIsInContact(wi)) groundedWheels++;

      const maxSteer = Math.max(0.24, 0.58 - speedKmh * 0.0012);
      vehicleController.setWheelSteering(0, steerInput * maxSteer);
      vehicleController.setWheelSteering(1, steerInput * maxSteer);

      let engineForce = 0;
      if (gas && speedKmh < (wantsNitro ? maxSpd + 65 : maxSpd)) engineForce = -baseForce * boostMult;
      else if (brake && speedMs < 2.2) engineForce = baseForce * 0.65;

      const brakeForce = (brake && speedMs > 2.2) ? 460 : (handbrake ? 540 : 0);
      vehicleController.setWheelEngineForce(0, engineForce * 0.45);
      vehicleController.setWheelEngineForce(1, engineForce * 0.45);
      vehicleController.setWheelEngineForce(2, engineForce * 0.55);
      vehicleController.setWheelEngineForce(3, engineForce * 0.55);
      vehicleController.setWheelBrake(0, handbrake ? 0 : brakeForce * 0.6);
      vehicleController.setWheelBrake(1, handbrake ? 0 : brakeForce * 0.6);
      vehicleController.setWheelBrake(2, brakeForce);
      vehicleController.setWheelBrake(3, brakeForce);
      vehicleController.setWheelFrictionSlip(2, handbrake ? 1.15 : 2.75);
      vehicleController.setWheelFrictionSlip(3, handbrake ? 1.15 : 2.75);

      if (groundedWheels > 0) {
        // Pure downward aerodynamic downforce glues car smoothly at 300+ km/h
        chassisBody.applyImpulse({ x: 0, y: -(2800 + speedMs * speedMs * 6.0) * FIXED_DT, z: 0 }, true);
        // Strictly horizontal traction assist (y: 0 -> ZERO lifting/wheelie!)
        if (gas && speedKmh < (wantsNitro ? maxSpd + 45 : maxSpd)) {
          const rQ = chassisBody.rotation();
          _q1.set(rQ.x, rQ.y, rQ.z, rQ.w);
          _v4.set(0, 0, -1).applyQuaternion(_q1); _v4.y = 0;
          if (_v4.lengthSq() > 1e-4) {
            _v4.normalize();
            const pushN = (wantsNitro ? 9200 : 5200) * FIXED_DT;
            chassisBody.applyImpulse({ x: _v4.x * pushN, y: 0, z: _v4.z * pushN }, true);
          }
        }
      }
      const av = chassisBody.angvel();
      chassisBody.setAngvel({ x: av.x * 0.84, y: av.y, z: av.z * 0.84 }, true);
      if (Math.abs(steerInput) > 0.1 && speedKmh > 6 && !handbrake) {
        chassisBody.applyTorqueImpulse({ x: 0, y: steerInput * (speedMs >= 0 ? 1 : -1) * 46 * FIXED_DT, z: 0 }, true);
      }
      const rCur = chassisBody.rotation();
      _v4.set(0, 1, 0).applyQuaternion(_q1.set(rCur.x, rCur.y, rCur.z, rCur.w));
      if (_v4.y < 0.28) {
        const tC = chassisBody.translation();
        chassisBody.setAngvel({ x: 0, y: 0, z: 0 }, true);
        chassisBody.setTranslation({ x: tC.x, y: tC.y + 0.9, z: tC.z }, true);
        chassisBody.setRotation({ x: 0, y: _q1.y, z: 0, w: Math.max(0.01, _q1.w) }, true);
      }
      vehicleController.updateVehicle(FIXED_DT);
      world.timestep = FIXED_DT; world.step();
      physicsAccum -= FIXED_DT; steps++;
    }

    const t = chassisBody.translation(), r = chassisBody.rotation();
    carRoot.position.set(t.x, t.y, t.z); carRoot.quaternion.set(r.x, r.y, r.z, r.w);
    const speedMs = -vehicleController.currentVehicleSpeed();
    currentSpeedKmh = Math.abs(speedMs) * 3.6;
    _euler.setFromQuaternion(carRoot.quaternion, 'YXZ'); carYaw = _euler.y;
    wheelSpinAngle -= speedMs * dt * 2.8;
    if (t.y < minSafeWorldY) resetCar();

    for (let i = 0; i < dynamicProps.length; i++) {
      const dp = dynamicProps[i], pt = dp.body.translation(), pr = dp.body.rotation();
      dp.mesh.position.set(pt.x, pt.y, pt.z); dp.mesh.quaternion.set(pr.x, pr.y, pr.z, pr.w);
    }

    if (activeCircuitMeta) {
      const nd = activeCircuitMeta.nearestTrack(t.x, t.z).dist;
      isOffRoad = nd > activeCircuitMeta.halfW + 1.0;
    }

    // Tire smoke + Skid marks (asphalt) OR Warm Gravel/Grass Dust Plumes (off-road!)
    const sliding = (handbrake || (Math.abs(steerInput) > 0.5 && currentSpeedKmh > 78)) && currentSpeedKmh > 24;
    if (sliding || (isOffRoad && currentSpeedKmh > 22)) {
      if (Math.random() < 0.72) {
        _v1.set(-0.85, -0.35, 1.35).applyMatrix4(carRoot.matrixWorld);
        _v2.set(0.85, -0.35, 1.35).applyMatrix4(carRoot.matrixWorld);
        spawnPuff(_v1, isOffRoad); spawnPuff(_v2, isOffRoad);
      }
      if (!isOffRoad && sliding) dropSkidPair(carRoot.matrixWorld, carYaw, t.y - 0.52);
    }
  } else {
    const accel = (gas ? (wantsNitro ? 38 : 24) : 0) - (brake ? 28 : 0);
    fbState.speed = Math.max(-24, Math.min(78, fbState.speed + accel * dt));
    fbState.speed *= Math.pow(handbrake ? 0.35 : 0.78, dt);
    fbState.yaw += steerInput * Math.min(1, Math.abs(fbState.speed) * 0.08) * 2.1 * dt * (fbState.speed >= 0 ? 1 : -1);
    fbState.x -= Math.sin(fbState.yaw) * fbState.speed * dt;
    fbState.z -= Math.cos(fbState.yaw) * fbState.speed * dt;
    carRoot.position.set(fbState.x, fallbackGroundY + 0.45, fbState.z);
    carRoot.rotation.set(0, fbState.yaw, 0); carYaw = fbState.yaw;
    currentSpeedKmh = Math.abs(fbState.speed) * 3.6; wheelSpinAngle -= fbState.speed * dt * 2.8;
  }

  const carPos = carRoot.position;
  for (let i = 0; i < carWheelNodes.length; i++) {
    const w = carWheelNodes[i];
    if (w.isFerrari) { w.obj.rotation.order = 'YXZ'; w.obj.rotation.x = wheelSpinAngle; w.obj.rotation.y = w.isFront ? currentSteerVis : 0; }
    else w.obj.rotation.x = wheelSpinAngle;
  }
  const braking = brake || handbrake;
  for (let i = 0; i < brakeLightMats.length; i++) if ('emissiveIntensity' in brakeLightMats[i]) brakeLightMats[i].emissiveIntensity = braking ? 3.2 : (headlightsOn ? 1.1 : 0.45);
  if (nitroFlameL && nitroFlameR) {
    const fOp = wantsNitro ? (0.78 + Math.random() * 0.22) : 0;
    nitroFlameL.material.opacity = fOp; nitroFlameR.material.opacity = fOp;
    const sc = wantsNitro ? (0.9 + Math.random() * 0.45) : 0.5;
    nitroFlameL.scale.set(1, 1, sc); nitroFlameR.scale.set(1, 1, sc);
  }

  // Animated Volumetric Sky + Sun Flare + Shadow Frustum
  skyMat.uniforms.uTime.value = now * 0.001;
  skyDome.position.set(carPos.x, carPos.y * 0.15, carPos.z);
  if (sunFlare) sunFlare.position.copy(skyDome.position).addScaledVector(skyMat.uniforms.uSunDir.value, 960);
  if (oceanMat && oceanMesh.visible) oceanMat.uniforms.uTime.value = now * 0.001;
  const dx = currentMood === 'day' ? 55 : (currentMood === 'night' ? -40 : 82);
  const dy = currentMood === 'day' ? 110 : (currentMood === 'night' ? 65 : 34);
  const dz = currentMood === 'day' ? -70 : (currentMood === 'night' ? -75 : -92);
  sunLight.position.set(carPos.x + dx, carPos.y + dy, carPos.z + dz);
  sunLight.target.position.set(carPos.x, carPos.y, carPos.z); sunLight.target.updateMatrixWorld();

  // Dynamic Camera with subtle banking roll + high-speed vibration
  if (!gameStarted || camModeIdx === 3) {
    if (orbitPointerId === null && !gameStarted) orbitAngle += dt * 0.14;
    const dist = gameStarted ? orbitDist : 6.4;
    _v1.set(carPos.x + Math.sin(orbitAngle) * Math.cos(orbitPitch) * dist, carPos.y + Math.sin(orbitPitch) * dist + 0.65, carPos.z + Math.cos(orbitAngle) * Math.cos(orbitPitch) * dist);
    camera.position.lerp(_v1, Math.min(1, dt * 6));
    camera.lookAt(carPos.x, carPos.y + 0.85, carPos.z);
  } else if (camModeIdx === 2) {
    _v1.set(0, 1.18, -1.05).applyMatrix4(carRoot.matrixWorld);
    _v2.set(0, 0.95, -24).applyMatrix4(carRoot.matrixWorld);
    camera.position.copy(_v1); camera.lookAt(_v2);
  } else {
    const backDist = camModeIdx === 1 ? 10.6 : 7.1 + (currentSpeedKmh / 315) * 1.4;
    const height = camModeIdx === 1 ? 4.35 : 3.0;
    _v1.set(0, height, backDist).applyMatrix4(carRoot.matrixWorld);
    if (_v1.y < carPos.y + 1.05) _v1.y = carPos.y + 1.05;
    if (wantsNitro || isOffRoad) {
      const sh = (wantsNitro ? 0.045 : 0.032) * Math.min(1, currentSpeedKmh / 90);
      _v1.x += (Math.random() - 0.5) * sh; _v1.y += (Math.random() - 0.5) * sh;
    }
    _v2.set(0, 1.05, -4.8).applyMatrix4(carRoot.matrixWorld);
    camSmoothPos.lerp(_v1, Math.min(1, dt * 8.2)); camSmoothLook.lerp(_v2, Math.min(1, dt * 11.5));
    camera.position.copy(camSmoothPos); camera.lookAt(camSmoothLook);
    // Subtle cinematic cornering roll
    const targetRoll = -steerInput * Math.min(1, currentSpeedKmh / 140) * 0.025;
    camRollVis += (targetRoll - camRollVis) * Math.min(1, dt * 6);
    camera.rotateZ(camRollVis);
  }

  const targetFov = gameStarted ? (56 + Math.min(19, currentSpeedKmh * 0.055) + (wantsNitro ? 9 : 0)) : 46;
  if (Math.abs(targetFov - camera.fov) > 0.06) { camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 6); camera.updateProjectionMatrix(); }

  updateSmoke(dt);
  updateAudio(currentSpeedKmh, gas ? 1 : 0, (handbrake || (Math.abs(steerInput) > 0.5 && currentSpeedKmh > 78)) && !isOffRoad, wantsNitro);

  if (gameStarted) {
    const spd = Math.round(currentSpeedKmh);
    $('speedVal').textContent = spd;
    $('gearVal').textContent = spd < 2 ? 'N' : (brake && !gas && spd < 45 ? 'R' : String(Math.max(1, Math.min(6, Math.floor(spd / 50) + 1))));
    $('rpmFill').style.width = `${Math.min(100, Math.max(8, ((spd % 50) / 50) * 88 + (gas ? 18 : 6)))}%`;
    $('nitroFill').style.width = `${Math.round(nitroAmount * 100)}%`;
    $('nitroPct').textContent = `${Math.round(nitroAmount * 100)}%`;
    if (activeCircuitMeta) {
      if (Math.hypot(carPos.x - activeCircuitMeta.halfPos.x, carPos.z - activeCircuitMeta.halfPos.z) < 44) passedHalfway = true;
      if (passedHalfway && Math.hypot(carPos.x - activeCircuitMeta.startPos.x, carPos.z - activeCircuitMeta.startPos.z) < 24) {
        const lapMs = now - lapStartTime;
        if (bestLapMs === null || lapMs < bestLapMs) bestLapMs = lapMs;
        showToast(`LAP ${lapCount}: ${fmtTime(lapMs)} (Best: ${fmtTime(bestLapMs)})`, 3400);
        lapCount++; passedHalfway = false; lapStartTime = now;
      }
      if (now - lastLapUpdate > 100) { lastLapUpdate = now; $('lapBadge').textContent = `LAP ${lapCount} • ${fmtTime(now - lapStartTime)}`; }
    }
    minimapTimer += dt;
    if (minimapTimer >= 0.1) { minimapTimer = 0; renderMinimap(carPos.x, carPos.z, carYaw); }
  }

  if (usePostFX && composer) composer.render();
  else renderer.render(scene, camera);
}

// ---------------------------------------------------------------------------
// Boot Sequence
// ---------------------------------------------------------------------------
async function boot() {
  setLoadProgress(12, 'Creating WebGL2 HDR Renderer...');
  renderer = new THREE.WebGLRenderer({ antialias: !isTouchDevice, powerPreference: 'high-performance' });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isTouchDevice ? 1.25 : 1.75));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.98;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  $('canvasWrap').appendChild(renderer.domElement);

  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x6fb3f2);
  scene.fog = new THREE.FogExp2(0xb8dcff, 0.00055);
  camera = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 0.6, 1400);
  pmremGen = new THREE.PMREMGenerator(renderer); pmremGen.compileEquirectangularShader();

  // Desktop High/Ultra Bloom Post-Processing Pipeline (auto-off on mobile/Balanced for locked 60 FPS!)
  if (!isTouchDevice) {
    try {
      composer = new EffectComposer(renderer);
      composer.addPass(new RenderPass(scene, camera));
      bloomPass = new UnrealBloomPass(new THREE.Vector2(Math.floor(window.innerWidth / 2), Math.floor(window.innerHeight / 2)), 0.16, 0.35, 0.92);
      composer.addPass(bloomPass);
      composer.addPass(new OutputPass());
    } catch { composer = null; }
  }

  sunLight = new THREE.DirectionalLight(0xfff4dc, 2.65);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(isTouchDevice ? 1024 : 2048, isTouchDevice ? 1024 : 2048);
  sunLight.shadow.camera.near = 10; sunLight.shadow.camera.far = 210;
  sunLight.shadow.camera.left = -36; sunLight.shadow.camera.right = 36;
  sunLight.shadow.camera.top = 36; sunLight.shadow.camera.bottom = -36;
  sunLight.shadow.bias = -0.0008; sunLight.shadow.normalBias = 0.05;
  scene.add(sunLight, sunLight.target);
  hemiLight = new THREE.HemisphereLight(0xc4e2ff, 0x524c3e, 0.88); scene.add(hemiLight);

  texLoader = new THREE.TextureLoader(); texLoader.setCrossOrigin('anonymous');
  gltfLoader = new GLTFLoader();
  const dracoLoader = new DRACOLoader(); dracoLoader.setDecoderPath('https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/libs/draco/gltf/');
  gltfLoader.setDRACOLoader(dracoLoader);
  rgbeLoader = new RGBELoader();

  setLoadProgress(26, 'Booting Rapier3D Rust → WASM Physics...');
  try {
    await RAPIER.init();
    world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    rapierReady = true;
    $('wasmBadge').textContent = 'WASM Physics • Active'; $('wasmDot').style.background = '#30d158';
  } catch (e) {
    console.warn('Rapier WASM fallback:', e);
    $('wasmBadge').textContent = 'Arcade Physics'; $('wasmDot').style.background = '#ffd60a';
  }

  buildSkyAndOcean(); initSmokeAndSkids();
  scene.add(carRoot); attachCarEffects(); buildVehiclePhysics();

  setLoadProgress(48, 'Building Spa-Francorchamps & Off-Road Terrain...');
  const tok = ++mapLoadToken;
  try { await buildRealF1Circuit(MAP_CATALOG[0], tok); }
  catch (e) { console.warn('Spa fallback:', e); await buildCitySector01(tok); }

  setLoadProgress(72, 'Streaming Volumetric HDRI & Ferrari 458 (.GLB)...');
  await Promise.allSettled([setMood('day'), loadCarModel(CAR_CATALOG[0])]);

  setQuality(currentQuality); setupUI();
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

boot().catch((e) => { console.error('NistoEra boot error:', e); setLoadProgress(100, 'Error: ' + e.message); });
