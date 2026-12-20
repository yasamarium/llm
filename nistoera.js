// NistoEra — Open-World & Real F1 Circuit WebAssembly Driving Engine
// Three.js r160 PBR + HDRI + Rapier3D Rust→WASM + Real GPS/Elevation Circuits + CC0 .GLB Props
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import RAPIER from '@dimforge/rapier3d-compat';

// ---------------------------------------------------------------------------
// Configuration & Verified Free/CC0/MIT Online 3D Assets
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
  asphaltDiff: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/asphalt_track/asphalt_track_diff_1k.jpg',
  asphaltNor: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/asphalt_track/asphalt_track_nor_gl_1k.jpg',
  asphaltRough: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/asphalt_track/asphalt_track_rough_1k.jpg',
  grassDiff: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/aerial_grass_rock/aerial_grass_rock_diff_1k.jpg',
  grassNor: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/aerial_grass_rock/aerial_grass_rock_nor_gl_1k.jpg',
  concreteDiff: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/concrete_floor_worn_001/concrete_floor_worn_001_diff_1k.jpg',
};

const MAP_CATALOG = [
  { id: 'be-1925', name: 'Spa-Francorchamps', meta: '7.0 km • Real Elevation • F1', type: 'f1', defaultWidth: 15, treeColor: 0x1f4d28, water: false, samples: 400, hasWidths: true },
  { id: 'mc-1929', name: 'Monaco GP', meta: '3.3 km • Harbor Street • F1', type: 'f1', defaultWidth: 12.5, treeColor: 0x2d6634, water: true, samples: 340, hasWidths: false },
  { id: 'it-1922', name: 'Monza GP', meta: '5.8 km • High-Speed • F1', type: 'f1', defaultWidth: 15, treeColor: 0x295929, water: false, samples: 360, hasWidths: true },
  { id: 'jp-1962', name: 'Suzuka Circuit', meta: '5.8 km • Technical • F1', type: 'f1', defaultWidth: 14, treeColor: 0x24522f, water: false, samples: 380, hasWidths: true },
  { id: 'gb-1948', name: 'Silverstone GP', meta: '5.9 km • Fast Sweeps • F1', type: 'f1', defaultWidth: 16, treeColor: 0x355e2e, water: false, samples: 360, hasWidths: true },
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
    aoUrl: 'https://cdn.jsdelivr.net/gh/mrdoob/three.js@r160/examples/models/gltf/ferrari_ao.png',
    defaultPaint: '#d91616',
    topSpeed: 310,
    accel: 76,
  },
  {
    id: 'concept-gt',
    name: 'Hyper Concept GT',
    meta: 'Electric AWD • 11.8 MB • Khronos PBR',
    tag: 'HYPERCAR',
    url: 'https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/CarConcept/glTF-Binary/CarConcept.glb',
    defaultPaint: '#f2f4f8',
    topSpeed: 335,
    accel: 88,
  },
  {
    id: 'coupe-gt',
    name: 'Classic Coupe GT',
    meta: 'Clearcoat • 5.4 MB • PBR',
    tag: 'CLASSIC',
    url: 'https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/ToyCar/glTF-Binary/ToyCar.glb',
    defaultPaint: '#0a84ff',
    topSpeed: 260,
    accel: 60,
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

// Pre-allocated scratch math objects (zero GC pressure inside animate loop)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _v4 = new THREE.Vector3();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');
const _upVec = new THREE.Vector3(0, 1, 0);

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------
const isTouchDevice = ('ontouchstart' in window) || navigator.maxTouchPoints > 0 || window.innerWidth <= 900;
let touchControlsEnabled = isTouchDevice;

let scene, camera, renderer, pmremGen, gltfLoader, rgbeLoader, texLoader;
let sunLight, hemiLight, skyDome, oceanMesh, oceanMat;
let buildingMatsNight = [];
let lampGlowMats = [];
const hdrCache = {};
const propTemplateCache = {};
let pbrCache = { ready: false, asphaltDiff: null, asphaltNor: null, asphaltRough: null, grassDiff: null, grassNor: null, concreteDiff: null };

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
let activeCircuitMeta = null; // { pts, bounds, startPos, startYaw, halfPt, startLineNorm }
let currentMapId = MAP_CATALOG[0].id;
let mapLoadToken = 0;
let lastMapSpawn = new THREE.Vector3(0, 1.5, 0);
let lastMapSpawnYaw = 0;
let fallbackGroundY = 0;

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
const activeTouches = new Map();  // touch.identifier -> action string
const activePointers = new Map(); // non-touch pointerId -> action string
let orbitPointerId = null;

// HUD & Camera
let gameStarted = false;
let currentMood = 'day';
let currentQuality = isTouchDevice ? 'high' : 'ultra';
let camModeIdx = 0;
let orbitAngle = 0.72, orbitPitch = 0.23, orbitDist = 7.2, lastDragX = 0, lastDragY = 0;
const camSmoothPos = new THREE.Vector3(6, 3.2, 20);
const camSmoothLook = new THREE.Vector3(0, 1.0, 0);
let nitroAmount = 1.0;
let wheelSpinAngle = 0;
let currentSteerVis = 0;
let currentSpeedKmh = 0;
let fpsFrames = 0, fpsTimer = performance.now(), minimapTimer = 0;
let audioCtx = null, engineOsc1 = null, engineOsc2 = null, engineGain = null, engineFilter = null;
let screechGain = null, soundMuted = false;

// Smoke Particle Pool
const smokePool = [];
const activeSmoke = [];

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
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  const tenths = Math.floor((s * 10) % 10);
  return `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}.${tenths}`;
}
function yieldFrame() {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

// Fast zero-dependency BufferGeometry merger (for buildings / barriers -> 1 draw call!)
function mergeGeomsSimple(geoms) {
  if (!geoms.length) return null;
  let totalVerts = 0;
  let hasColor = false;
  const normalized = [];
  for (const raw of geoms) {
    const g = raw.index ? raw.toNonIndexed() : raw;
    if (!g.attributes.position) { if (g !== raw) g.dispose(); continue; }
    if (!g.attributes.normal) g.computeVertexNormals();
    if (g.attributes.color) hasColor = true;
    totalVerts += g.attributes.position.count;
    normalized.push(g);
  }
  if (!totalVerts) return null;
  const pos = new Float32Array(totalVerts * 3);
  const nrm = new Float32Array(totalVerts * 3);
  const uv = new Float32Array(totalVerts * 2);
  const col = hasColor ? new Float32Array(totalVerts * 3) : null;
  let offset = 0;
  for (const g of normalized) {
    const c = g.attributes.position.count;
    pos.set(g.attributes.position.array, offset * 3);
    nrm.set(g.attributes.normal.array, offset * 3);
    if (g.attributes.uv) uv.set(g.attributes.uv.array, offset * 2);
    if (col) {
      if (g.attributes.color) col.set(g.attributes.color.array, offset * 3);
      else for (let i = 0; i < c * 3; i++) col[offset * 3 + i] = 0.8;
    }
    offset += c;
    g.dispose();
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  if (col) merged.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return merged;
}

// ---------------------------------------------------------------------------
// Procedural Fallback Textures + Async Poly Haven CC0 PBR Loader
// ---------------------------------------------------------------------------
function makeAsphaltCanvasTex() {
  const sz = 512;
  const c = document.createElement('canvas'); c.width = sz; c.height = sz;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#25272d'; ctx.fillRect(0, 0, sz, sz);
  for (let i = 0; i < 16000; i++) {
    const x = Math.random() * sz, y = Math.random() * sz;
    const v = 30 + Math.floor(Math.random() * 26);
    ctx.fillStyle = `rgb(${v},${v + 1},${v + 3})`;
    ctx.fillRect(x, y, 2, 2);
  }
  // Subtle rubbered racing line tracks
  ctx.fillStyle = 'rgba(10,10,13,0.24)';
  ctx.fillRect(sz * 0.24, 0, sz * 0.14, sz);
  ctx.fillRect(sz * 0.62, 0, sz * 0.14, sz);
  // Crisp white edge lines
  ctx.fillStyle = 'rgba(245,247,250,0.92)';
  ctx.fillRect(10, 0, 12, sz);
  ctx.fillRect(sz - 22, 0, 12, sz);
  // Subtle dashed centerline
  ctx.fillStyle = 'rgba(255,214,60,0.65)';
  for (let y = 0; y < sz; y += 96) ctx.fillRect(sz / 2 - 3, y + 12, 6, 42);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  return tex;
}

function makeGrassCanvasTex() {
  const sz = 512;
  const c = document.createElement('canvas'); c.width = sz; c.height = sz;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#334d2c'; ctx.fillRect(0, 0, sz, sz);
  for (let i = 0; i < 18000; i++) {
    const x = Math.random() * sz, y = Math.random() * sz;
    const g = 58 + Math.floor(Math.random() * 40);
    ctx.fillStyle = `rgb(${Math.floor(g * 0.66)},${g},${Math.floor(g * 0.52)})`;
    ctx.fillRect(x, y, 2, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(22, 22);
  tex.anisotropy = 4;
  return tex;
}

function makeBuildingWindowTexture(tintHex = '#1f2937', glowHex = '#ffdca0', litRatio = 0.28) {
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
      const shade = 14 + Math.floor(Math.random() * 24);
      ctx.fillStyle = `rgb(${shade},${shade + 10},${shade + 22})`;
      ctx.fillRect(px, py, pw, ph);
      if (Math.random() < litRatio) {
        ectx.fillStyle = Math.random() < 0.22 ? '#7dd3fc' : glowHex;
        ectx.globalAlpha = 0.65 + Math.random() * 0.35;
        ectx.fillRect(px, py, pw, ph);
        ectx.globalAlpha = 1.0;
      }
    }
  }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping; map.wrapT = THREE.RepeatWrapping;
  const emissiveMap = new THREE.CanvasTexture(emC);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.wrapS = THREE.RepeatWrapping; emissiveMap.wrapT = THREE.RepeatWrapping;
  return { map, emissiveMap };
}

function makeRampChevronTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#2a2c32'; ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = '#ffbf00'; ctx.lineWidth = 22;
  for (let y = -64; y < 320; y += 72) {
    ctx.beginPath(); ctx.moveTo(20, y + 60); ctx.lineTo(128, y); ctx.lineTo(236, y + 60); ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function loadTexSafe(url, srgb = false) {
  return new Promise((resolve) => {
    texLoader.load(
      url,
      (t) => {
        t.wrapS = THREE.RepeatWrapping;
        t.wrapT = THREE.RepeatWrapping;
        t.anisotropy = isTouchDevice ? 4 : 8;
        if (srgb) t.colorSpace = THREE.SRGBColorSpace;
        resolve(t);
      },
      undefined,
      () => resolve(null)
    );
  });
}

async function ensurePbrTextures() {
  if (pbrCache.ready) return pbrCache;
  const [aD, aN, aR, gD, gN, cD] = await Promise.all([
    loadTexSafe(PBR_TEX_URLS.asphaltDiff, true),
    loadTexSafe(PBR_TEX_URLS.asphaltNor, false),
    loadTexSafe(PBR_TEX_URLS.asphaltRough, false),
    loadTexSafe(PBR_TEX_URLS.grassDiff, true),
    loadTexSafe(PBR_TEX_URLS.grassNor, false),
    loadTexSafe(PBR_TEX_URLS.concreteDiff, true),
  ]);
  pbrCache = { ready: true, asphaltDiff: aD, asphaltNor: aN, asphaltRough: aR, grassDiff: gD, grassNor: gN, concreteDiff: cD };
  return pbrCache;
}

// Clean, crisp high-contrast tarmac texture (no dark muddy overlay or UV smear)
function makeCircuitRoadTexture(baseImg = null) {
  const sz = 512;
  const c = document.createElement('canvas'); c.width = sz; c.height = sz;
  const ctx = c.getContext('2d');
  if (baseImg) {
    ctx.drawImage(baseImg, 0, 0, sz, sz);
    ctx.fillStyle = 'rgba(72,78,88,0.22)';
    ctx.fillRect(0, 0, sz, sz);
  } else {
    ctx.fillStyle = '#484d57'; ctx.fillRect(0, 0, sz, sz);
    for (let i = 0; i < 14000; i++) {
      const v = 64 + Math.floor(Math.random() * 24);
      ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
      ctx.fillRect(Math.random() * sz, Math.random() * sz, 2, 2);
    }
  }
  // Subtle rubbered racing lines (keeps asphalt realistic & bright)
  ctx.fillStyle = 'rgba(26,28,34,0.16)';
  ctx.fillRect(sz * 0.25, 0, sz * 0.14, sz);
  ctx.fillRect(sz * 0.61, 0, sz * 0.14, sz);
  // Crisp white FIA boundary lines
  ctx.fillStyle = 'rgba(250,251,253,0.94)';
  ctx.fillRect(10, 0, 14, sz);
  ctx.fillRect(sz - 24, 0, 14, sz);
  // Light dashed center guide for clear speed & steering feel
  ctx.fillStyle = 'rgba(255,255,255,0.26)';
  for (let y = 0; y < sz; y += 96) ctx.fillRect(sz / 2 - 3, y + 18, 6, 34);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = isTouchDevice ? 4 : 8;
  return tex;
}

// Crisp architectural grandstand / pit building facade texture (light stone + horizontal glass bands)
function makeGrandstandTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#d4d8df'; ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 64) {
    ctx.fillStyle = '#b9c0cb'; ctx.fillRect(0, y, 256, 10);
    ctx.fillStyle = '#536275'; ctx.fillRect(12, y + 18, 232, 26);
    for (let x = 12; x < 244; x += 28) {
      ctx.fillStyle = '#d4d8df'; ctx.fillRect(x, y + 18, 5, 26);
    }
    ctx.fillStyle = '#e6eaef'; ctx.fillRect(0, y + 52, 256, 12);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

// Apply clean box-projected UVs (meters -> UV) so extruded buildings never smear into solid black!
function applyWorldBoxUVs(geom, scale = 0.08) {
  if (!geom.attributes.normal) geom.computeVertexNormals();
  const pos = geom.attributes.position;
  const nrm = geom.attributes.normal;
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const ax = Math.abs(nrm.getX(i)), ay = Math.abs(nrm.getY(i)), az = Math.abs(nrm.getZ(i));
    if (ay >= ax && ay >= az) {
      uv[i * 2] = x * scale; uv[i * 2 + 1] = z * scale;
    } else if (ax >= az) {
      uv[i * 2] = z * scale; uv[i * 2 + 1] = y * scale;
    } else {
      uv[i * 2] = x * scale; uv[i * 2 + 1] = y * scale;
    }
  }
  geom.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

// Async CC0 .GLB Trackside Prop Loader (cached, non-blocking)
function loadPropTemplate(name) {
  if (propTemplateCache[name]) return propTemplateCache[name];
  propTemplateCache[name] = new Promise((resolve) => {
    gltfLoader.load(
      `${PROPS_CDN}/${name}.glb`,
      (gltf) => {
        const s = gltf.scene;
        s.traverse((o) => {
          if (o.isMesh) {
            o.castShadow = false;
            o.receiveShadow = true;
          }
        });
        resolve(s);
      },
      undefined,
      () => resolve(null)
    );
  });
  return propTemplateCache[name];
}

// ---------------------------------------------------------------------------
// Sky Dome & Coastal Ocean Shader
// ---------------------------------------------------------------------------
function buildSkyAndOcean() {
  // Radius 1050 sits safely inside camera.far (1400) so the sky dome NEVER clips to black!
  const skyGeom = new THREE.SphereGeometry(1050, 32, 18);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTop: { value: new THREE.Color(0x1d355e) },
      uHorizon: { value: new THREE.Color(0xe88b5a) },
      uSunDir: { value: new THREE.Vector3(0.62, 0.24, -0.74).normalize() },
      uSunCol: { value: new THREE.Color(0xffcfa0) },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
    `,
    fragmentShader: `
      uniform vec3 uTop, uHorizon, uSunDir, uSunCol;
      varying vec3 vDir;
      void main() {
        float h = clamp(vDir.y, 0.0, 1.0);
        vec3 col = mix(uHorizon, uTop, pow(h, 0.55));
        float sd = max(dot(normalize(vDir), normalize(uSunDir)), 0.0);
        col += uSunCol * (pow(sd, 10.0) * 0.35 + pow(sd, 220.0) * 1.35);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  skyDome = new THREE.Mesh(skyGeom, skyMat);
  scene.add(skyDome);

  oceanMat = new THREE.ShaderMaterial({
    transparent: true,
    uniforms: {
      uTime: { value: 0 },
      uSkyTop: { value: new THREE.Color(0x1d355e) },
      uSkyH: { value: new THREE.Color(0xe88b5a) },
      uSunDir: { value: new THREE.Vector3(0.62, 0.24, -0.74).normalize() },
      uSunCol: { value: new THREE.Color(0xffcfa0) },
    },
    vertexShader: `
      varying vec3 vW;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vW = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uSkyTop, uSkyH, uSunDir, uSunCol;
      varying vec3 vW;
      void main() {
        float dx = cos(vW.x * 0.14 + uTime * 1.1) * 0.08 + sin(vW.z * 0.23 - uTime * 0.85) * 0.04;
        float dz = sin(vW.z * 0.18 - uTime * 1.0) * 0.08 + cos(vW.x * 0.22 + uTime * 0.75) * 0.04;
        vec3 N = normalize(vec3(dx, 1.0, dz));
        vec3 V = normalize(cameraPosition - vW);
        float fres = pow(1.0 - max(dot(N, V), 0.0), 3.6);
        vec3 base = vec3(0.02, 0.10, 0.18);
        vec3 refl = mix(uSkyH, uSkyTop, clamp(reflect(-V, N).y * 0.8 + 0.15, 0.0, 1.0));
        vec3 H = normalize(normalize(uSunDir) + V);
        float spec = pow(max(dot(N, H), 0.0), 110.0);
        vec3 col = mix(base, refl, 0.35 + fres * 0.65) + uSunCol * spec * 1.25;
        gl_FragColor = vec4(col, 0.93);
      }
    `,
  });
  oceanMesh = new THREE.Mesh(new THREE.PlaneGeometry(3600, 3600), oceanMat);
  oceanMesh.rotation.x = -Math.PI / 2;
  oceanMesh.position.set(0, -1.6, 0);
  oceanMesh.visible = false;
  scene.add(oceanMesh);
}

// ---------------------------------------------------------------------------
// Physics Helpers
// ---------------------------------------------------------------------------
function clearActiveMap() {
  if (activeMapGroup) {
    scene.remove(activeMapGroup);
    activeMapGroup.traverse((o) => {
      if (o.isMesh && o.geometry) o.geometry.dispose();
    });
    activeMapGroup = null;
  }
  if (world) {
    for (const b of activeMapBodies) {
      try { world.removeRigidBody(b); } catch {}
    }
    for (const dp of dynamicProps) {
      try { scene.remove(dp.mesh); world.removeRigidBody(dp.body); } catch {}
    }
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
  $('lapBadge')?.classList.remove('show');
}

function addStaticBox(x, y, z, sx, sy, sz, rotY = 0, rotX = 0, friction = 1.0) {
  if (!world) return null;
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rotX, rotY, 0, 'YXZ'));
  const body = world.createRigidBody(
    RAPIER.RigidBodyDesc.fixed().setTranslation(x, y, z).setRotation({ x: q.x, y: q.y, z: q.z, w: q.w })
  );
  world.createCollider(RAPIER.ColliderDesc.cuboid(sx / 2, sy / 2, sz / 2).setFriction(friction), body);
  activeMapBodies.push(body);
  return body;
}

function addDynamicProp(mesh, x, y, z, sx, sy, sz, mass = 1.2) {
  activeMapGroup.add(mesh);
  if (!world) {
    mesh.position.set(x, y, z);
    return;
  }
  const body = world.createRigidBody(
    RAPIER.RigidBodyDesc.dynamic().setTranslation(x, y, z).setLinearDamping(0.2).setAngularDamping(0.3)
  );
  world.createCollider(
    RAPIER.ColliderDesc.cuboid(sx / 2, sy / 2, sz / 2).setMass(mass).setRestitution(0.35).setFriction(0.65),
    body
  );
  dynamicProps.push({ body, mesh });
}

function placeCarAt(pos, yaw = 0) {
  lastMapSpawn.copy(pos);
  lastMapSpawnYaw = yaw;
  const q = new THREE.Quaternion().setFromAxisAngle(_upVec, yaw);
  if (rapierReady && chassisBody) {
    chassisBody.setTranslation({ x: pos.x, y: pos.y + 1.05, z: pos.z }, true);
    chassisBody.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }, true);
    chassisBody.setLinvel({ x: 0, y: 0, z: 0 }, true);
    chassisBody.setAngvel({ x: 0, y: 0, z: 0 }, true);
  }
  fbState.x = pos.x; fbState.y = pos.y + 0.45; fbState.z = pos.z;
  fbState.yaw = yaw; fbState.speed = 0; fbState.steer = 0;
  carRoot.position.set(pos.x, pos.y + 0.45, pos.z);
  carRoot.quaternion.copy(q);
  // Snap camera behind car smoothly
  _v1.set(0, 3.0, 8.2).applyQuaternion(q).add(pos);
  camSmoothPos.copy(_v1);
  _v2.set(0, 1.0, -4.5).applyQuaternion(q).add(pos);
  camSmoothLook.copy(_v2);
  // Reset lap timer
  lapCount = 1;
  passedHalfway = false;
  lapStartTime = performance.now();
}

// ---------------------------------------------------------------------------
// REAL F1 CIRCUIT BUILDER (GPS Centerline + Real Elevation + Terrain + OSM Buildings + CC0 .GLB Props)
// ---------------------------------------------------------------------------
function smoothCircularArray(arr, passes = 3) {
  let cur = arr.slice();
  const n = cur.length;
  for (let p = 0; p < passes; p++) {
    const next = new Array(n);
    for (let i = 0; i < n; i++) {
      next[i] = cur[(i - 1 + n) % n] * 0.25 + cur[i] * 0.5 + cur[(i + 1) % n] * 0.25;
    }
    cur = next;
  }
  return cur;
}

async function buildRealF1Circuit(mapDef, token) {
  setLoadProgress(42, `Streaming ${mapDef.name} GPS & elevation...`);
  const [geoRes, elevRes, twRes, terrRes, bldRes] = await Promise.all([
    fetch(`${F1_CDN}/circuits/${mapDef.id}.geojson`).then((r) => r.json()),
    fetch(`${F1_CDN}/elevations/${mapDef.id}.json`).then((r) => r.json()).catch(() => null),
    mapDef.hasWidths === false ? Promise.resolve(null) : fetch(`${F1_CDN}/track-widths/${mapDef.id}.json`).then((r) => r.ok ? r.json() : null).catch(() => null),
    fetch(`${F1_CDN}/environments/${mapDef.id}/terrain.json`).then((r) => r.json()).catch(() => null),
    fetch(`${F1_CDN}/environments/${mapDef.id}/buildings.json`).then((r) => r.json()).catch(() => null),
  ]);
  if (token !== mapLoadToken) return false;

  const rawCoords = geoRes?.features?.[0]?.geometry?.coordinates;
  if (!Array.isArray(rawCoords) || rawCoords.length < 10) {
    throw new Error('Circuit geometry unavailable');
  }
  // Remove duplicate closing coordinate if present
  const coords = rawCoords.slice();
  const first = coords[0], last = coords[coords.length - 1];
  if (Math.hypot(first[0] - last[0], first[1] - last[1]) < 1e-5) coords.pop();

  // Compute centroid for equirectangular meter projection (North = -Z, East = +X)
  let lon0 = 0, lat0 = 0;
  for (const c of coords) { lon0 += c[0]; lat0 += c[1]; }
  lon0 /= coords.length; lat0 /= coords.length;
  const mPerLon = 111320 * Math.cos(lat0 * Math.PI / 180);
  const mPerLat = 111320;
  const project = (lon, lat) => [(lon - lon0) * mPerLon, -(lat - lat0) * mPerLat];

  const rawElevs = Array.isArray(elevRes?.elevations) && elevRes.elevations.length ? elevRes.elevations : null;
  let minElev = Infinity;
  if (rawElevs) {
    for (const e of rawElevs) if (Number.isFinite(e) && e < minElev) minElev = e;
  }
  if (!Number.isFinite(minElev)) minElev = 0;

  // Build smoothed 3D control points
  const elevAtIdx = (i) => {
    if (!rawElevs) return 0;
    const t = (i / coords.length) * rawElevs.length;
    const i0 = Math.floor(t) % rawElevs.length;
    const i1 = (i0 + 1) % rawElevs.length;
    const f = t - Math.floor(t);
    return (rawElevs[i0] * (1 - f) + rawElevs[i1] * f) - minElev;
  };
  let elevSamples = coords.map((_, i) => elevAtIdx(i) * 0.72); // tasteful authentic elevation scale
  elevSamples = smoothCircularArray(elevSamples, 4);

  const ctrlPts = coords.map((c, i) => {
    const [x, z] = project(c[0], c[1]);
    return new THREE.Vector3(x, elevSamples[i], z);
  });

  const curve = new THREE.CatmullRomCurve3(ctrlPts, true, 'centripetal', 0.5);
  const N = mapDef.samples || 360;
  const pts = curve.getSpacedPoints(N);
  pts.pop(); // closed loop, length === N

  const roadW = Math.max(12, Math.min(18, Number(twRes?.meanWidthMeters) || mapDef.defaultWidth || 14.5));
  const halfW = roadW / 2;
  const runoffW = halfW + 5.6;
  const railOff = runoffW + 0.35;

  // Precompute tangents, rights & curvature for curbs/barriers/props
  const rights = new Array(N);
  const tangents = new Array(N);
  const curvatures = new Array(N);
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity, maxY = -Infinity;
  for (let i = 0; i < N; i++) {
    const prev = pts[(i - 1 + N) % N];
    const curr = pts[i];
    const next = pts[(i + 1) % N];
    const tan = new THREE.Vector3().subVectors(next, prev);
    tan.y = 0;
    if (tan.lengthSq() < 1e-6) tan.set(0, 0, -1);
    tan.normalize();
    const right = new THREE.Vector3(-tan.z, 0, tan.x).normalize();
    tangents[i] = tan;
    rights[i] = right;

    const d1 = new THREE.Vector2(curr.x - prev.x, curr.z - prev.z).normalize();
    const d2 = new THREE.Vector2(next.x - curr.x, next.z - curr.z).normalize();
    curvatures[i] = d1.x * d2.y - d1.y * d2.x; // signed turn rate

    if (curr.x < minX) minX = curr.x; if (curr.x > maxX) maxX = curr.x;
    if (curr.z < minZ) minZ = curr.z; if (curr.z > maxZ) maxZ = curr.z;
    if (curr.y > maxY) maxY = curr.y;
  }

  // Clear previous map cleanly now that data arrived
  clearActiveMap();
  activeMapGroup = new THREE.Group();
  scene.add(activeMapGroup);
  activeMapDef = mapDef;
  currentMapId = mapDef.id;
  fallbackGroundY = 0;

  // Load Poly Haven textures in background/parallel without blocking geometry
  const pbr = pbrCache.ready ? pbrCache : await Promise.race([ensurePbrTextures(), new Promise((r) => setTimeout(() => r(pbrCache), 1800))]);
  if (token !== mapLoadToken) return false;

  // 1. Strict Zero-Overlap Track Surface Ribbon + Runoff Aprons + Raised FIA Curbs + Side Skirts
  const roadTex = makeCircuitRoadTexture(pbr.asphaltDiff?.image || null);
  const roadPos = [], roadUv = [], roadIdx = [];
  const runPos = [], runUv = [], runCol = [], runIdx = [];
  const skirtPos = [], skirtIdx = [];
  const curbPos = [], curbCol = [], curbIdx = [];
  const railPos = [], railIdx = [], railCol = [];
  const physVerts = [];
  const physIndices = [];

  let distAccum = 0;
  for (let i = 0; i <= N; i++) {
    const idx = i % N;
    const p = pts[idx];
    const r = rights[idx];
    if (i > 0) distAccum += p.distanceTo(pts[(i - 1) % N]);
    const vCoord = distAccum / 14;

    // Road vertices (left, right) at exact p.y
    const lx = p.x - r.x * halfW, lz = p.z - r.z * halfW;
    const rx = p.x + r.x * halfW, rz = p.z + r.z * halfW;
    roadPos.push(lx, p.y, lz, rx, p.y, rz);
    roadUv.push(0, vCoord, 1, vCoord);

    // Runoff shoulder STRICTLY OUTSIDE ±halfW (zero overlap beneath asphalt!)
    const rlx = p.x - r.x * runoffW, rlz = p.z - r.z * runoffW;
    const rrx = p.x + r.x * runoffW, rrz = p.z + r.z * runoffW;
    runPos.push(rlx, p.y - 0.01, rlz, lx, p.y, lz, rx, p.y, rz, rrx, p.y - 0.01, rrz);
    runUv.push(0, vCoord, 1, vCoord, 0, vCoord, 1, vCoord);
    const gravel = mapDef.water ? [0.50, 0.52, 0.56] : [0.56, 0.51, 0.42];
    for (let k = 0; k < 4; k++) runCol.push(...gravel);

    // Vertical embankment skirts dropping down into terrain (eliminates any floating gaps or black seams!)
    skirtPos.push(rlx, p.y - 4.0, rlz, rlx, p.y - 0.01, rlz, rrx, p.y - 0.01, rrz, rrx, p.y - 4.0, rrz);

    // Unified smooth physics drivable deck (covers road + shoulders cleanly, zero seam bumps!)
    physVerts.push(rlx, p.y, rlz, rrx, p.y, rrz);

    // Red/white FIA apex rumble curbs clearly raised +0.06m (zero z-fighting at any distance!)
    const cw = 1.35;
    const isRed = (i % 2 === 0);
    const cc = isRed ? [0.88, 0.16, 0.16] : [0.96, 0.96, 0.97];
    const clOutX = p.x - r.x * (halfW + cw), clOutZ = p.z - r.z * (halfW + cw);
    const crOutX = p.x + r.x * (halfW + cw), crOutZ = p.z + r.z * (halfW + cw);
    curbPos.push(clOutX, p.y + 0.06, clOutZ, lx, p.y + 0.045, lz, rx, p.y + 0.045, rz, crOutX, p.y + 0.06, crOutZ);
    for (let k = 0; k < 4; k++) curbCol.push(...cc);

    // Clean galvanized steel ARMCO guardrail barriers
    const wallH = 1.25;
    const gLx = p.x - r.x * railOff, gLz = p.z - r.z * railOff;
    const gRx = p.x + r.x * railOff, gRz = p.z + r.z * railOff;
    const rcBand = (i % 4 < 2) ? [0.82, 0.85, 0.89] : [0.68, 0.72, 0.78];
    railPos.push(gLx, p.y - 0.25, gLz, gLx, p.y + wallH, gLz, gRx, p.y - 0.25, gRz, gRx, p.y + wallH, gRz);
    for (let k = 0; k < 4; k++) railCol.push(...rcBand);

    if (i < N) {
      const a = i * 2, b = i * 2 + 1, c = a + 2, d = b + 2;
      // Strict +Y upward-facing winding order: (right x tangent) = +Y
      roadIdx.push(a, b, c, b, d, c);
      physIndices.push(a, b, c, b, d, c);

      const rBase = i * 4, rNext = (i + 1) * 4;
      runIdx.push(rBase, rBase + 1, rNext, rBase + 1, rNext + 1, rNext);
      runIdx.push(rBase + 2, rBase + 3, rNext + 2, rBase + 3, rNext + 3, rNext + 2);

      // Embankment skirts
      skirtIdx.push(rBase, rNext, rBase + 1, rBase + 1, rNext, rNext + 1);
      skirtIdx.push(rBase + 2, rNext + 2, rBase + 3, rBase + 3, rNext + 2, rNext + 3);

      // Curbs on corners (or all along Monaco street kerbs)
      const isCorner = mapDef.id === 'mc-1929' || Math.abs(curvatures[idx]) > 0.032;
      if (isCorner) {
        curbIdx.push(rBase, rBase + 1, rNext, rBase + 1, rNext + 1, rNext);
        curbIdx.push(rBase + 2, rBase + 3, rNext + 2, rBase + 3, rNext + 3, rNext + 2);
      }

      // Guardrail vertical ribbons (visual + smooth containment physics walls)
      railIdx.push(rBase, rNext, rBase + 1, rBase + 1, rNext, rNext + 1);
      railIdx.push(rBase + 2, rBase + 3, rNext + 2, rBase + 3, rNext + 3, rNext + 2);
    }
  }

  const roadGeom = new THREE.BufferGeometry();
  roadGeom.setAttribute('position', new THREE.Float32BufferAttribute(roadPos, 3));
  roadGeom.setAttribute('uv', new THREE.Float32BufferAttribute(roadUv, 2));
  roadGeom.setIndex(roadIdx);
  roadGeom.computeVertexNormals();
  // Clean un-distorted asphalt PBR material (eliminates dark stretched normal/roughness artifacts!)
  const roadMat = new THREE.MeshStandardMaterial({
    map: roadTex,
    roughness: 0.78,
    metalness: 0.04,
    side: THREE.FrontSide,
  });
  const roadMesh = new THREE.Mesh(roadGeom, roadMat);
  roadMesh.receiveShadow = true;
  activeMapGroup.add(roadMesh);

  const runGeom = new THREE.BufferGeometry();
  runGeom.setAttribute('position', new THREE.Float32BufferAttribute(runPos, 3));
  runGeom.setAttribute('uv', new THREE.Float32BufferAttribute(runUv, 2));
  runGeom.setAttribute('color', new THREE.Float32BufferAttribute(runCol, 3));
  runGeom.setIndex(runIdx);
  runGeom.computeVertexNormals();
  const runMesh = new THREE.Mesh(
    runGeom,
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.92,
      metalness: 0.02,
      side: THREE.FrontSide,
    })
  );
  runMesh.receiveShadow = true;
  activeMapGroup.add(runMesh);

  const skirtGeom = new THREE.BufferGeometry();
  skirtGeom.setAttribute('position', new THREE.Float32BufferAttribute(skirtPos, 3));
  skirtGeom.setIndex(skirtIdx);
  skirtGeom.computeVertexNormals();
  const skirtMesh = new THREE.Mesh(
    skirtGeom,
    new THREE.MeshStandardMaterial({ color: 0x5c5b4c, roughness: 0.95, metalness: 0.0, side: THREE.DoubleSide })
  );
  activeMapGroup.add(skirtMesh);

  if (curbIdx.length) {
    const curbGeom = new THREE.BufferGeometry();
    curbGeom.setAttribute('position', new THREE.Float32BufferAttribute(curbPos, 3));
    curbGeom.setAttribute('color', new THREE.Float32BufferAttribute(curbCol, 3));
    curbGeom.setIndex(curbIdx);
    curbGeom.computeVertexNormals();
    const curbMesh = new THREE.Mesh(
      curbGeom,
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.56, metalness: 0.04, side: THREE.FrontSide })
    );
    curbMesh.receiveShadow = true;
    activeMapGroup.add(curbMesh);
  }

  const railGeom = new THREE.BufferGeometry();
  railGeom.setAttribute('position', new THREE.Float32BufferAttribute(railPos, 3));
  railGeom.setAttribute('color', new THREE.Float32BufferAttribute(railCol, 3));
  railGeom.setIndex(railIdx);
  railGeom.computeVertexNormals();
  const railMesh = new THREE.Mesh(
    railGeom,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.48, metalness: 0.35, side: THREE.DoubleSide })
  );
  railMesh.castShadow = false; // avoids dark shadow-acne stripes along barriers
  railMesh.receiveShadow = true;
  activeMapGroup.add(railMesh);

  // Checkered Start / Finish Line Banner Strip on Asphalt
  const sfCanvas = document.createElement('canvas'); sfCanvas.width = 256; sfCanvas.height = 64;
  const sctx = sfCanvas.getContext('2d');
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 16; x++) {
      sctx.fillStyle = (x + y) % 2 === 0 ? '#ffffff' : '#111111';
      sctx.fillRect(x * 16, y * 16, 16, 16);
    }
  }
  const sfTex = new THREE.CanvasTexture(sfCanvas);
  sfTex.colorSpace = THREE.SRGBColorSpace;
  const sfStrip = new THREE.Mesh(
    new THREE.PlaneGeometry(roadW, 3.2),
    new THREE.MeshBasicMaterial({ map: sfTex, polygonOffset: true, polygonOffsetFactor: -2 })
  );
  const startYaw = Math.atan2(-tangents[0].x, -tangents[0].z);
  sfStrip.position.set(pts[0].x, pts[0].y + 0.03, pts[0].z);
  sfStrip.rotation.order = 'YXZ';
  sfStrip.rotation.y = startYaw;
  sfStrip.rotation.x = -Math.PI / 2;
  activeMapGroup.add(sfStrip);

  // Build ultra-fast smooth Rapier3D physics TriMesh (road + shoulders + containment rails!)
  if (world) {
    const deckRb = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    const dVerts = new Float32Array(physVerts);
    const dIdx = new Uint32Array(physIndices);
    world.createCollider(RAPIER.ColliderDesc.trimesh(dVerts, dIdx).setFriction(1.35), deckRb);
    activeMapBodies.push(deckRb);

    // Side guardrails collider
    const wallRb = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    world.createCollider(RAPIER.ColliderDesc.trimesh(new Float32Array(railPos), new Uint32Array(railIdx)).setFriction(0.18).setRestitution(0.25), wallRb);
    activeMapBodies.push(wallRb);

    // Safety floor below everything
    const safeRb = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0, -18, 0));
    world.createCollider(RAPIER.ColliderDesc.cuboid(4000, 1, 4000), safeRb);
    activeMapBodies.push(safeRb);
  }

  // Helper: fast nearest-track-point lookup on coarse stride (keeps terrain & buildings clear of asphalt!)
  const stride = 2;
  const coarsePts = [];
  for (let i = 0; i < N; i += stride) coarsePts.push(pts[i]);
  function nearestTrack(x, z) {
    let bestD2 = Infinity, bestY = 0;
    for (let i = 0; i < coarsePts.length; i++) {
      const p = coarsePts[i];
      const dx = x - p.x, dz = z - p.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestD2) { bestD2 = d2; bestY = p.y; }
    }
    return { dist: Math.sqrt(bestD2), y: bestY };
  }

  // 2. Sculpted Real Terrain Mesh (well below track ribbon so zero triangles ever poke through!)
  const pad = 340;
  const tW = (maxX - minX) + pad * 2;
  const tH = (maxZ - minZ) + pad * 2;
  const tCX = (minX + maxX) / 2;
  const tCZ = (minZ + maxZ) / 2;
  const seg = isTouchDevice ? 72 : 96;
  const tGeom = new THREE.PlaneGeometry(tW, tH, seg, seg);
  tGeom.rotateX(-Math.PI / 2);
  tGeom.translate(tCX, 0, tCZ);
  const tPos = tGeom.attributes.position;
  const tCols = new Float32Array(tPos.count * 3);
  const hasRealTerr = Boolean(terrRes && Array.isArray(terrRes.heights) && terrRes.gridSize > 2);
  const gs = hasRealTerr ? terrRes.gridSize : 0;
  const tMinE = hasRealTerr ? terrRes.minElevation : minElev;

  const grassBase = new THREE.Color(0x4b773c);
  const rockCol = new THREE.Color(0x888477);
  for (let i = 0; i < tPos.count; i++) {
    const vx = tPos.getX(i), vz = tPos.getZ(i);
    const { dist, y: trackY } = nearestTrack(vx, vz);
    let h = trackY - 2.6;
    if (hasRealTerr) {
      const u = THREE.MathUtils.clamp((vx - tCX) / (terrRes.widthMeters || tW) + 0.5, 0, 1);
      const v = THREE.MathUtils.clamp((vz - tCZ) / (terrRes.heightMeters || tH) + 0.5, 0, 1);
      const gx = Math.min(gs - 1, Math.floor(u * (gs - 1)));
      const gz = Math.min(gs - 1, Math.floor(v * (gs - 1)));
      h = (terrRes.heights[gz * gs + gx] - tMinE) * 0.58 - 10;
    } else {
      h = Math.sin(vx * 0.008) * Math.cos(vz * 0.007) * 16 + Math.sin((vx + vz) * 0.015) * 5 - 4;
    }
    // Deep clearance buffer guarantees coarse terrain triangles NEVER slice through asphalt/curbs!
    if (dist < runoffW + 52) {
      const blend = THREE.MathUtils.smoothstep(dist, runoffW + 22, runoffW + 52);
      h = THREE.MathUtils.lerp(trackY - 2.6, Math.min(h, trackY + 24), blend);
    }
    if (mapDef.water && h < -0.5) h = -2.4;
    tPos.setY(i, h);

    const elevFactor = THREE.MathUtils.clamp((h - 2) / 55, 0, 1);
    const c = _v3.set(grassBase.r, grassBase.g, grassBase.b).lerp(new THREE.Vector3(rockCol.r, rockCol.g, rockCol.b), elevFactor * 0.45);
    const tint = 0.90 + (Math.sin(vx * 0.035) * Math.cos(vz * 0.035) + 1) * 0.12;
    tCols[i * 3] = c.x * tint; tCols[i * 3 + 1] = c.y * tint; tCols[i * 3 + 2] = c.z * tint;
  }
  tGeom.setAttribute('color', new THREE.BufferAttribute(tCols, 3));
  tGeom.computeVertexNormals();
  const gTex = pbr.grassDiff ? pbr.grassDiff.clone() : makeGrassCanvasTex();
  gTex.needsUpdate = true;
  gTex.wrapS = THREE.RepeatWrapping; gTex.wrapT = THREE.RepeatWrapping;
  gTex.repeat.set(40, 40);
  const tMesh = new THREE.Mesh(
    tGeom,
    new THREE.MeshStandardMaterial({
      map: gTex,
      vertexColors: true,
      roughness: 0.94,
      metalness: 0.0,
    })
  );
  tMesh.receiveShadow = true;
  activeMapGroup.add(tMesh);

  if (mapDef.water) {
    oceanMesh.position.set(tCX, -1.35, tCZ);
    oceanMesh.visible = true;
  }

  // 3. Real OSM Grandstands, Pit Garages & Trackside Buildings (clean box-projected UVs — zero black walls!)
  if (bldRes && Array.isArray(bldRes.buildings) && bldRes.buildings.length) {
    const bGeoms = [];
    const maxB = isTouchDevice ? 100 : 190;
    let added = 0;
    for (const b of bldRes.buildings) {
      if (added >= maxB) break;
      const fp = b.footprint;
      if (!Array.isArray(fp) || fp.length < 3) continue;
      const shapePts = [];
      let cx = 0, cz = 0;
      for (const p of fp) {
        const [bx, bz] = project(p[0], p[1]);
        shapePts.push(new THREE.Vector2(bx, -bz));
        cx += bx; cz += bz;
      }
      cx /= fp.length; cz /= fp.length;
      const near = nearestTrack(cx, cz);
      if (near.dist < runoffW + 14 || near.dist > 300) continue;
      const bh = Math.max(5, Math.min(mapDef.id === 'mc-1929' ? 36 : 16, Number(b.height) || 9));
      try {
        const shape = new THREE.Shape(shapePts);
        const eg = new THREE.ExtrudeGeometry(shape, { depth: bh, bevelEnabled: false });
        eg.rotateX(-Math.PI / 2);
        eg.translate(0, near.y - 2.0, 0);
        applyWorldBoxUVs(eg, 0.07);
        bGeoms.push(eg);
        added++;
      } catch {}
    }
    const mergedB = mergeGeomsSimple(bGeoms);
    if (mergedB) {
      const facadeTex = makeGrandstandTexture();
      const bMat = new THREE.MeshStandardMaterial({
        color: mapDef.id === 'mc-1929' ? 0xf0ebe1 : 0xe4e8ee,
        map: facadeTex,
        emissive: new THREE.Color(0xfff1d6),
        emissiveIntensity: mapDef.id === 'mc-1929' ? 0.06 : 0.02,
        roughness: 0.72,
        metalness: 0.12,
      });
      buildingMatsNight.push(bMat);
      const bMesh = new THREE.Mesh(mergedB, bMat);
      bMesh.receiveShadow = true;
      activeMapGroup.add(bMesh);
    }
  }

  // 4. Instanced Forest Trees around the Circuit (2 draw calls total for 260+ realistic pines!)
  const treeCount = mapDef.id === 'mc-1929' ? 90 : (isTouchDevice ? 190 : 300);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4b3828, roughness: 0.92 });
  const leafMat = new THREE.MeshStandardMaterial({ color: mapDef.treeColor, roughness: 0.84 });
  const tData = [];
  for (let i = 0; i < treeCount; i++) {
    const idx = Math.floor((i / treeCount) * N);
    const side = i % 2 === 0 ? -1 : 1;
    const off = railOff + 10 + Math.random() * 95;
    const tx = pts[idx].x + rights[idx].x * side * off;
    const tz = pts[idx].z + rights[idx].z * side * off;
    if (nearestTrack(tx, tz).dist < railOff + 6) continue;
    const ty = pts[idx].y - 0.8;
    const s = 0.85 + Math.random() * 0.75;
    tData.push([tx, ty, tz, s]);
  }
  if (tData.length) {
    const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.22, 0.4, 7.2, 6), trunkMat, tData.length);
    const cone1 = new THREE.InstancedMesh(new THREE.ConeGeometry(3.2, 8.2, 7), leafMat, tData.length);
    const cone2 = new THREE.InstancedMesh(new THREE.ConeGeometry(2.2, 6.2, 7), leafMat, tData.length);
    const d = new THREE.Object3D();
    tData.forEach(([tx, ty, tz, s], idx) => {
      d.position.set(tx, ty + 3.4 * s, tz);
      d.scale.set(s, s, s);
      d.rotation.set(0, idx * 1.1, 0);
      d.updateMatrix();
      trunks.setMatrixAt(idx, d.matrix);
      d.position.set(tx, ty + 7.4 * s, tz);
      d.updateMatrix();
      cone1.setMatrixAt(idx, d.matrix);
      d.position.set(tx, ty + 11.2 * s, tz);
      d.updateMatrix();
      cone2.setMatrixAt(idx, d.matrix);
    });
    activeMapGroup.add(trunks, cone1, cone2);
  }

  // Save circuit metadata for Minimap & Lap Counter
  activeCircuitMeta = {
    pts,
    bounds: { minX, maxX, minZ, maxZ },
    startPos: pts[0].clone(),
    halfPos: pts[Math.floor(N / 2)].clone(),
  };

  // Spawn car straight along pit straight heading into Turn 1
  placeCarAt(pts[0], startYaw);
  // Tighter depth range eliminates distant z-fighting stripes completely
  camera.far = 1400;
  camera.updateProjectionMatrix();
  $('minimapTag').textContent = mapDef.name.toUpperCase().slice(0, 18);
  $('startMapLabel').textContent = `${mapDef.name} • Real 3D Circuit`;
  $('lapBadge').classList.add('show');
  $('btnRestoreSector01').style.display = 'none';

  // Stream CC0 3D .GLB motorsport props asynchronously (zero startup stall!)
  populateCircuitGlbProps(pts, rights, tangents, curvatures, halfW, railOff, token);
  return true;
}

async function populateCircuitGlbProps(pts, rights, tangents, curvatures, halfW, railOff, token) {
  const [archTpl, lightTpl, tireTpl, flagTpl, chevTpl, bushTpl] = await Promise.all([
    loadPropTemplate('inflatable_start_arch'),
    loadPropTemplate('light_tower'),
    loadPropTemplate('tire_barrier'),
    loadPropTemplate('checkered_flag'),
    loadPropTemplate('chevron_sign_left'),
    loadPropTemplate('bush'),
  ]);
  if (token !== mapLoadToken || !activeMapGroup) return;

  const group = activeMapGroup;
  const N = pts.length;
  const place = (tpl, pos, yaw, scaleXZ, scaleY = scaleXZ) => {
    if (!tpl) return;
    const c = tpl.clone(true);
    c.position.copy(pos);
    c.rotation.y = yaw;
    c.scale.set(scaleXZ, scaleY, scaleXZ);
    group.add(c);
  };

  // Start / Finish Inflatable Arch spanning track cleanly
  if (archTpl) {
    const box = new THREE.Box3().setFromObject(archTpl);
    const sz = box.getSize(new THREE.Vector3());
    const s = (halfW * 2 + 5.0) / Math.max(sz.x, sz.z, 1);
    const yaw0 = Math.atan2(-tangents[0].x, -tangents[0].z) + (sz.z > sz.x ? Math.PI / 2 : 0);
    place(archTpl, new THREE.Vector3(pts[0].x, pts[0].y, pts[0].z), yaw0, s);
  }

  // Checkered flags flanking Start Grid
  if (flagTpl) {
    for (const side of [-1, 1]) {
      const p = pts[0].clone().addScaledVector(rights[0], side * (halfW + 3.2));
      place(flagTpl, p, Math.atan2(-tangents[0].x, -tangents[0].z), 1.85);
    }
  }

  // Stadium Light Towers along pit straight & key sections
  if (lightTpl) {
    for (let i = 0; i < N; i += Math.floor(N / 10)) {
      const side = (i % 2 === 0) ? -1 : 1;
      const p = pts[i].clone().addScaledVector(rights[i], side * (railOff + 2.2));
      const yaw = Math.atan2(-rights[i].x * side, -rights[i].z * side);
      place(lightTpl, p, yaw, 2.2);
    }
  }

  // Tire Barriers & Corner Chevron Signs at sharp curves
  let cornerCount = 0;
  for (let i = 4; i < N - 4; i += 6) {
    if (Math.abs(curvatures[i]) > 0.055 && cornerCount < 28) {
      const outSide = curvatures[i] > 0 ? -1 : 1;
      const pTire = pts[i].clone().addScaledVector(rights[i], outSide * (railOff - 1.1));
      const yaw = Math.atan2(-tangents[i].x, -tangents[i].z);
      place(tireTpl, pTire, yaw, 1.55);
      const pChev = pts[i].clone().addScaledVector(rights[i], outSide * (railOff + 0.5));
      place(chevTpl, pChev, yaw + (outSide > 0 ? Math.PI : 0), 1.5);
      cornerCount++;
    }
  }

  // Trackside greenery bushes
  if (bushTpl) {
    for (let i = 0; i < N; i += 14) {
      const side = i % 28 === 0 ? 1 : -1;
      const p = pts[i].clone().addScaledVector(rights[i], side * (railOff + 4.5 + (i % 5)));
      p.y -= 0.25;
      place(bushTpl, p, i * 0.7, 1.6);
    }
  }
}

// ---------------------------------------------------------------------------
// Sector 01 Bay City (Upgraded PBR + Shared Materials + CC0 .GLB Props)
// ---------------------------------------------------------------------------
async function buildCitySector01(token) {
  clearActiveMap();
  activeMapGroup = new THREE.Group();
  scene.add(activeMapGroup);
  activeMapDef = MAP_CATALOG.find((m) => m.id === 'sector-01');
  currentMapId = 'sector-01';

  const pbr = pbrCache.ready ? pbrCache : await Promise.race([ensurePbrTextures(), new Promise((r) => setTimeout(() => r(pbrCache), 1500))]);
  if (token !== mapLoadToken) return false;

  const gTex = pbr.grassDiff ? pbr.grassDiff.clone() : makeGrassCanvasTex();
  gTex.needsUpdate = true; gTex.wrapS = THREE.RepeatWrapping; gTex.wrapT = THREE.RepeatWrapping; gTex.repeat.set(22, 22);
  const roadTexZ = pbr.asphaltDiff ? makeCircuitRoadTexture(pbr.asphaltDiff.image) : makeAsphaltCanvasTex();
  const roadTexX = roadTexZ.clone();
  roadTexX.needsUpdate = true; roadTexX.rotation = Math.PI / 2; roadTexX.center.set(0.5, 0.5);

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(WORLD_HALF * 2, WORLD_HALF * 2),
    new THREE.MeshStandardMaterial({ map: gTex, roughness: 0.94, metalness: 0.02 })
  );
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true;
  activeMapGroup.add(ground);
  addStaticBox(0, -1, 0, WORLD_HALF * 2 + 20, 2, WORLD_HALF * 2 + 20, 0, 0, 1.25);

  const beach = new THREE.Mesh(new THREE.BoxGeometry(28, 0.3, WORLD_HALF * 2), new THREE.MeshStandardMaterial({ color: 0xcbb68c, roughness: 0.95 }));
  beach.position.set(WORLD_HALF + 6, -0.35, 0);
  activeMapGroup.add(beach);

  const seawall = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.2, WORLD_HALF * 2), new THREE.MeshStandardMaterial({ color: 0x8e9299, roughness: 0.78 }));
  seawall.position.set(WORLD_HALF - 4, 0.3, 0); seawall.receiveShadow = true;
  activeMapGroup.add(seawall);

  // Shared road materials (saves shader swaps & boosts FPS!)
  const roadMatZ = new THREE.MeshStandardMaterial({ map: roadTexZ, normalMap: pbr.asphaltNor || null, normalScale: new THREE.Vector2(0.35, 0.35), roughness: 0.65, metalness: 0.08, polygonOffset: true, polygonOffsetFactor: -1 });
  const roadMatX = new THREE.MeshStandardMaterial({ map: roadTexX, normalMap: pbr.asphaltNor || null, normalScale: new THREE.Vector2(0.35, 0.35), roughness: 0.65, metalness: 0.08, polygonOffset: true, polygonOffsetFactor: -1 });
  roadTexZ.repeat.set(1, 18); roadTexX.repeat.set(1, 18);

  const addRoad = (cx, cz, w, len, alongX) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(alongX ? len : w, alongX ? w : len), alongX ? roadMatX : roadMatZ);
    mesh.rotation.x = -Math.PI / 2; mesh.position.set(cx, 0.04 + (alongX ? 0.006 : 0), cz);
    mesh.receiveShadow = true;
    activeMapGroup.add(mesh);
  };
  addRoad(0, 0, ROAD_W, RING_POS * 2 + ROAD_W, false);
  addRoad(0, 0, ROAD_W, RING_POS * 2 + ROAD_W, true);
  addRoad(-RING_POS, 0, ROAD_W + 2, RING_POS * 2 + ROAD_W + 2, false);
  addRoad(RING_POS, 0, ROAD_W + 2, RING_POS * 2 + ROAD_W + 2, false);
  addRoad(0, -RING_POS, ROAD_W + 2, RING_POS * 2 + ROAD_W + 2, true);
  addRoad(0, RING_POS, ROAD_W + 2, RING_POS * 2 + ROAD_W + 2, true);

  // Shared 3 building materials instead of 25 separate allocations!
  const winPalettes = [
    makeBuildingWindowTexture('#1d2430', '#ffd29a', 0.30),
    makeBuildingWindowTexture('#242830', '#ffe4b5', 0.25),
    makeBuildingWindowTexture('#1a222c', '#9ee6ff', 0.34),
  ];
  const sharedBuildingMats = winPalettes.map((pal) => {
    const mat = new THREE.MeshStandardMaterial({ map: pal.map, emissiveMap: pal.emissiveMap, emissive: 0xffffff, emissiveIntensity: 0.16, roughness: 0.24, metalness: 0.65 });
    buildingMatsNight.push(mat);
    return mat;
  });
  const roofCapMat = new THREE.MeshStandardMaterial({ color: 0x2a2e38, roughness: 0.7, metalness: 0.35 });
  const buildingSpecs = [
    [-46, -42, 22, 62, 22, 0], [-82, -46, 26, 44, 24, 1], [-116, -44, 20, 32, 22, 2],
    [-48, -86, 24, 82, 24, 2], [-86, -88, 22, 56, 26, 0], [-120, -90, 22, 28, 20, 1],
    [-50, -124, 26, 38, 18, 1], [-94, -124, 24, 48, 20, 0],
    [-46, 48, 22, 54, 22, 1], [-84, 52, 28, 36, 24, 2], [-118, 52, 20, 28, 20, 0],
    [-48, 92, 24, 68, 22, 0], [-88, 94, 24, 42, 22, 1], [-120, 96, 20, 24, 22, 2],
    [-58, 126, 30, 30, 18, 2],
    [46, -44, 22, 74, 22, 2], [86, -46, 26, 48, 24, 0], [118, -42, 18, 26, 20, 1],
    [48, -88, 24, 96, 24, 0], [88, -90, 24, 52, 24, 1], [118, -92, 18, 30, 18, 2],
    [54, -124, 26, 40, 18, 1],
    [48, 48, 22, 46, 20, 0], [84, 48, 20, 32, 22, 1], [48, 92, 24, 58, 22, 2],
  ];
  buildingSpecs.forEach(([x, z, w, h, d, palIdx]) => {
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), sharedBuildingMats[palIdx]);
    body.position.set(x, h / 2, z); body.receiveShadow = true;
    activeMapGroup.add(body);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.8, 1.2, d + 0.8), roofCapMat);
    cap.position.set(x, h + 0.6, z);
    activeMapGroup.add(cap);
    addStaticBox(x, h / 2, z, w, h, d);
    buildingRects.push({ x, z, w, d });
  });

  // Stunt ramps
  const rampMat = new THREE.MeshStandardMaterial({ map: makeRampChevronTexture(), roughness: 0.55, metalness: 0.25 });
  const addRamp = (x, z, w, h, len, rotY) => {
    const hyp = Math.hypot(len, h), angle = Math.atan2(h, len);
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.45, hyp), rampMat);
    m.position.set(x, h / 2 - 0.15, z); m.rotation.order = 'YXZ'; m.rotation.y = rotY; m.rotation.x = angle;
    m.receiveShadow = true; activeMapGroup.add(m);
    addStaticBox(x, h / 2 - 0.15, z, w, 0.45, hyp, rotY, angle, 1.15);
    rampRects.push({ x, z, w, d: len });
  };
  addRamp(0, -82, 8.5, 3.2, 16, 0);
  addRamp(112, 152, 8.5, 3.6, 17, Math.PI / 2);

  // Instanced Trees (2 draw calls)
  const treeCoords = [];
  for (let z = -140; z <= 140; z += 22) { if (Math.abs(z) >= 18) treeCoords.push([-12.5, z], [12.5, z]); }
  for (let x = -140; x <= 140; x += 26) { if (Math.abs(x) >= 18) treeCoords.push([x, -12.5], [x, 12.5]); }
  for (let z = -170; z <= 170; z += 18) treeCoords.push([174, z]);
  const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.16, 0.3, 6, 7), new THREE.MeshStandardMaterial({ color: 0x5c4632, roughness: 0.9 }), treeCoords.length);
  const crowns = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(2.1, 1), new THREE.MeshStandardMaterial({ color: 0x265c2b, roughness: 0.8 }), treeCoords.length);
  const d = new THREE.Object3D();
  treeCoords.forEach(([tx, tz], i) => {
    const s = 0.85 + (i % 4) * 0.12;
    d.position.set(tx, 3 * s, tz); d.scale.set(1, s, 1); d.rotation.set(0, i * 0.7, 0); d.updateMatrix(); trunks.setMatrixAt(i, d.matrix);
    d.position.set(tx, 6.4 * s, tz); d.scale.set(1.15 * s, 0.85 * s, 1.15 * s); d.updateMatrix(); crowns.setMatrixAt(i, d.matrix);
  });
  activeMapGroup.add(trunks, crowns);

  // Perimeter Walls
  const barrierMat = new THREE.MeshStandardMaterial({ color: 0x7a808a, roughness: 0.72, metalness: 0.1 });
  [[0, -WORLD_HALF, WORLD_HALF * 2, 3.2, 1.8], [0, WORLD_HALF, WORLD_HALF * 2, 3.2, 1.8], [-WORLD_HALF, 0, 1.8, 3.2, WORLD_HALF * 2], [WORLD_HALF - 4, 0, 1.8, 2.2, WORLD_HALF * 2]].forEach(([bx, bz, w, h, dz]) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, dz), barrierMat);
    m.position.set(bx, h / 2, bz); m.receiveShadow = true; activeMapGroup.add(m);
    addStaticBox(bx, h / 2, bz, w, h, dz);
  });

  // Dynamic Physics Cones
  const coneMat = new THREE.MeshStandardMaterial({ color: 0xff5500, roughness: 0.5 });
  for (let i = 0; i < 10; i++) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.82, 8), coneMat);
    addDynamicProp(cone, -5 + (i % 5) * 2.5, 0.55, -24 - Math.floor(i / 5) * 3.4, 0.58, 0.82, 0.58, 0.6);
  }

  oceanMesh.position.set(WORLD_HALF + 1800, -1.6, 0);
  oceanMesh.visible = true;
  placeCarAt(new THREE.Vector3(0, 0.2, 12), 0);
  camera.far = 950; camera.updateProjectionMatrix();
  $('minimapTag').textContent = 'SECTOR 01 • BAY';
  $('startMapLabel').textContent = 'Bay City Sector 01 • Open World';
  $('btnRestoreSector01').style.display = 'none';

  // Stream CC0 .glb start arch & light towers into Bay City
  loadPropTemplate('inflatable_start_arch').then((tpl) => {
    if (!tpl || token !== mapLoadToken || !activeMapGroup) return;
    const c = tpl.clone(true);
    const sz = new THREE.Box3().setFromObject(c).getSize(new THREE.Vector3());
    c.scale.setScalar((ROAD_W + 4) / Math.max(sz.x, sz.z, 1));
    c.position.set(0, 0, -6);
    activeMapGroup.add(c);
  });
  return true;
}

// ---------------------------------------------------------------------------
// Custom / Built-In .GLB 3D Track Loader (Non-Blocking & Anti-Freeze!)
// ---------------------------------------------------------------------------
async function loadCustomMapGlb(url, label = 'Custom Track', mapId = 'custom-glb', tokenOverride = null) {
  const token = tokenOverride ?? ++mapLoadToken;
  showToast(`Loading 3D map: ${label}...`);
  const gltf = await new Promise((resolve, reject) => gltfLoader.load(url, resolve, undefined, reject));
  if (token !== mapLoadToken) return false;

  const mapScene = gltf.scene;
  mapScene.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(mapScene);
  const sz = box.getSize(new THREE.Vector3());
  const maxDim = Math.max(sz.x, sz.z, 1);
  if (maxDim > 4500) {
    mapScene.scale.setScalar(2200 / maxDim);
    mapScene.updateMatrixWorld(true);
    box.setFromObject(mapScene);
  }
  const center = box.getCenter(new THREE.Vector3());
  mapScene.position.set(-center.x, -box.min.y, -center.z);
  mapScene.updateMatrixWorld(true);

  clearActiveMap();
  activeMapGroup = mapScene;
  scene.add(activeMapGroup);
  currentMapId = mapId;

  // Non-blocking chunked TriMesh collider builder (hard cap 180k tris so tab NEVER freezes!)
  const skipRegex = /tree|bush|foliage|leaf|leaves|crowd|spectator|flag|banner|sky|cloud|wire|cable|lamp|glass|wheel|arrow/i;
  let colliderCount = 0;
  let totalTris = 0;
  let roadCandidate = null;
  const meshes = [];
  mapScene.traverse((o) => { if (o.isMesh && o.geometry) meshes.push(o); });

  const vTmp = new THREE.Vector3();
  for (let mIdx = 0; mIdx < meshes.length; mIdx++) {
    if (token !== mapLoadToken) return false;
    const obj = meshes[mIdx];
    obj.receiveShadow = true;
    const g = obj.geometry;
    const posAttr = g.attributes?.position;
    if (!posAttr || posAttr.count < 3) continue;
    const meshName = String(obj.name || obj.parent?.name || '').toLowerCase();
    if (/road|asphalt|track|tarmac|circuit|ground|floor|surface/i.test(meshName) && !roadCandidate) {
      roadCandidate = obj;
    }
    if (!world || skipRegex.test(meshName) || totalTris >= 180000) continue;

    const indexAttr = g.index;
    const triCount = indexAttr ? Math.floor(indexAttr.count / 3) : Math.floor(posAttr.count / 3);
    if (triCount <= 0 || triCount > 85000 || totalTris + triCount > 180000) continue;

    try {
      const worldVerts = new Float32Array(posAttr.count * 3);
      for (let i = 0; i < posAttr.count; i++) {
        vTmp.fromBufferAttribute(posAttr, i).applyMatrix4(obj.matrixWorld);
        worldVerts[i * 3] = vTmp.x; worldVerts[i * 3 + 1] = vTmp.y; worldVerts[i * 3 + 2] = vTmp.z;
      }
      const indices = new Uint32Array(indexAttr ? indexAttr.count : posAttr.count);
      if (indexAttr) {
        for (let i = 0; i < indexAttr.count; i++) indices[i] = indexAttr.getX(i);
      } else {
        for (let i = 0; i < posAttr.count; i++) indices[i] = i;
      }
      const rb = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
      world.createCollider(RAPIER.ColliderDesc.trimesh(worldVerts, indices).setFriction(1.25), rb);
      activeMapBodies.push(rb);
      colliderCount++;
      totalTris += triCount;
    } catch {}
    if (mIdx % 6 === 5) await yieldFrame(); // keeps UI 100% responsive!
  }

  if (world) {
    const safeRb = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0, -10, 0));
    world.createCollider(RAPIER.ColliderDesc.cuboid(4000, 1, 4000), safeRb);
    activeMapBodies.push(safeRb);
  }

  const spawnOrigin = new THREE.Vector3(0, 400, 0);
  if (roadCandidate) {
    const rb = new THREE.Box3().setFromObject(roadCandidate);
    const rc = rb.getCenter(new THREE.Vector3());
    spawnOrigin.set(rc.x, rb.max.y + 80, rc.z);
  }
  const ray = new THREE.Raycaster(spawnOrigin, new THREE.Vector3(0, -1, 0), 0, 900);
  const hits = ray.intersectObject(activeMapGroup, true);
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
    console.warn('Map load failed, falling back to Bay City:', err);
    if (token === mapLoadToken) {
      showToast(`${def.name} failed, loading Bay City`);
      await buildCitySector01(token);
    }
  }
}

// ---------------------------------------------------------------------------
// Smoke Pool (Zero runtime allocations)
// ---------------------------------------------------------------------------
function initSmokePool() {
  const sGeom = new THREE.SphereGeometry(0.36, 6, 6);
  for (let i = 0; i < 42; i++) {
    const sMat = new THREE.MeshBasicMaterial({ color: 0xd8dce3, transparent: true, opacity: 0.0, depthWrite: false });
    const mesh = new THREE.Mesh(sGeom, sMat);
    mesh.visible = false;
    scene.add(mesh);
    smokePool.push(mesh);
  }
}
function spawnSmoke(pos) {
  if (!smokePool.length) return;
  const mesh = smokePool.pop();
  mesh.position.copy(pos);
  mesh.scale.set(0.7, 0.7, 0.7);
  mesh.material.opacity = 0.42;
  mesh.visible = true;
  activeSmoke.push({ mesh, life: 0.72, maxLife: 0.72, vy: 0.9 + Math.random() * 0.65 });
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
    const sc = 0.7 + t * 2.3;
    s.mesh.scale.set(sc, sc, sc);
    s.mesh.material.opacity = (1 - t) * 0.34;
  }
}

// ---------------------------------------------------------------------------
// Vehicle Physics (Tuned GT3 Grip: Crisp Simultaneous Gas + Steering!)
// ---------------------------------------------------------------------------
function buildVehiclePhysics() {
  if (!world) return;
  const bodyDesc = RAPIER.RigidBodyDesc.dynamic()
    .setTranslation(0, 1.4, 0)
    .setLinearDamping(0.06)
    .setAngularDamping(0.65)
    .setCanSleep(false);
  chassisBody = world.createRigidBody(bodyDesc);

  // Lower center-of-mass slashes pitch-up wheelie torque so car stays glued to asphalt on GAS!
  const colDesc = RAPIER.ColliderDesc.cuboid(0.95, 0.42, 2.15)
    .setTranslation(0, 0.14, 0)
    .setMass(1420)
    .setFriction(0.22)
    .setRestitution(0.04);
  world.createCollider(colDesc, chassisBody);

  vehicleController = world.createVehicleController(chassisBody);
  vehicleController.indexUpAxis = 1;
  vehicleController.setIndexForwardAxis = 2; // Verified Rapier 0.14 setter

  const wheelPts = [
    { x: -0.88, y: 0.10, z: -1.36 }, // FL
    { x:  0.88, y: 0.10, z: -1.36 }, // FR
    { x: -0.88, y: 0.10, z:  1.32 }, // RL
    { x:  0.88, y: 0.10, z:  1.32 }, // RR
  ];
  const dirCs = { x: 0, y: -1, z: 0 };
  const axleCs = { x: -1, y: 0, z: 0 };

  wheelPts.forEach((pt, idx) => {
    vehicleController.addWheel(pt, dirCs, axleCs, 0.42, 0.36);
    vehicleController.setWheelSuspensionStiffness(idx, 52);
    vehicleController.setWheelSuspensionCompression(idx, 6.5);
    vehicleController.setWheelSuspensionRelaxation(idx, 7.5);
    vehicleController.setWheelMaxSuspensionTravel(idx, 0.30);
    vehicleController.setWheelMaxSuspensionForce(idx, 32000);
    // Higher front lateral grip keeps steering crisp while accelerating
    vehicleController.setWheelFrictionSlip(idx, idx < 2 ? 3.25 : 2.75);
    vehicleController.setWheelSideFrictionStiffness(idx, idx < 2 ? 1.9 : 1.55);
  });
}

function resetCar() {
  placeCarAt(lastMapSpawn, lastMapSpawnYaw);
  showToast('Car Reset');
}

// ---------------------------------------------------------------------------
// Headlights, Nitro Cones & Supercar .GLB Loader
// ---------------------------------------------------------------------------
function attachCarEffects() {
  headlightSpotL = new THREE.SpotLight(0xeef6ff, 0, 62, Math.PI / 5.2, 0.55, 1.35);
  headlightSpotR = new THREE.SpotLight(0xeef6ff, 0, 62, Math.PI / 5.2, 0.55, 1.35);
  headlightSpotL.position.set(-0.68, 0.72, -1.9);
  headlightSpotR.position.set( 0.68, 0.72, -1.9);
  const tgtL = new THREE.Object3D(); tgtL.position.set(-1.1, 0.08, -20);
  const tgtR = new THREE.Object3D(); tgtR.position.set( 1.1, 0.08, -20);
  headlightSpotL.target = tgtL; headlightSpotR.target = tgtR;
  carRoot.add(headlightSpotL, headlightSpotR, tgtL, tgtR);

  const flameGeom = new THREE.ConeGeometry(0.11, 1.1, 10);
  flameGeom.rotateX(Math.PI / 2);
  const flameMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.0 });
  nitroFlameL = new THREE.Mesh(flameGeom, flameMat);
  nitroFlameR = new THREE.Mesh(flameGeom, flameMat);
  nitroFlameL.position.set(-0.42, 0.36, 2.55);
  nitroFlameR.position.set( 0.42, 0.36, 2.55);
  carRoot.add(nitroFlameL, nitroFlameR);
}

function setHeadlights(on) {
  headlightsOn = Boolean(on);
  const intensity = headlightsOn ? 75 : 0;
  if (headlightSpotL) headlightSpotL.intensity = intensity;
  if (headlightSpotR) headlightSpotR.intensity = intensity;
  if (currentCarModel) {
    const fl = currentCarModel.getObjectByName('lights');
    if (fl && fl.material && 'emissive' in fl.material) {
      fl.material.emissive.setHex(headlightsOn ? 0xddeeff : 0x000000);
      fl.material.emissiveIntensity = headlightsOn ? 2.6 : 0;
    }
  }
  $('btnHudLights')?.classList.toggle('active', headlightsOn);
}

function applyPaintColor(hex) {
  currentPaintHex = hex;
  const col = new THREE.Color(hex);
  for (const m of carPaintMaterials) {
    m.color.copy(col);
    if ('metalness' in m) m.metalness = Math.max(m.metalness, 0.8);
    if ('roughness' in m) m.roughness = Math.min(m.roughness, 0.2);
    if ('clearcoat' in m) { m.clearcoat = 1.0; m.clearcoatRoughness = 0.03; }
  }
  document.querySelectorAll('.swatch').forEach((s) => s.classList.toggle('active', s.dataset.hex === hex));
}

async function loadCarModel(carDef, customLabel = null) {
  const label = customLabel || carDef.name;
  showToast(`Loading ${label}...`);
  const tryLoad = (url) => new Promise((resolve, reject) => gltfLoader.load(url, resolve, undefined, reject));
  let gltf;
  try { gltf = await tryLoad(carDef.url); }
  catch (err) {
    if (carDef.fallbackUrl) gltf = await tryLoad(carDef.fallbackUrl);
    else throw err;
  }

  if (currentCarModel) { carRoot.remove(currentCarModel); currentCarModel = null; }
  carPaintMaterials = [];
  carWheelNodes = [];
  brakeLightMats = [];

  const model = gltf.scene;
  if (carDef.id === 'ferrari-458') {
    const bodyMat = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(currentPaintHex), metalness: 0.9, roughness: 0.17, clearcoat: 1.0, clearcoatRoughness: 0.03, envMapIntensity: 1.4 });
    const glassMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, metalness: 0.25, roughness: 0.02, transmission: 0.92, transparent: true, opacity: 0.9 });
    const detailMat = new THREE.MeshStandardMaterial({ color: 0x1e2026, metalness: 0.85, roughness: 0.35 });
    const tailMat = new THREE.MeshStandardMaterial({ color: 0x991111, emissive: 0xff1111, emissiveIntensity: 0.35, roughness: 0.15 });
    brakeLightMats.push(tailMat);

    const bodyNode = model.getObjectByName('body'); if (bodyNode) bodyNode.material = bodyMat;
    carPaintMaterials.push(bodyMat);
    const glassNode = model.getObjectByName('glass'); if (glassNode) glassNode.material = glassMat;
    ['rim_fl', 'rim_fr', 'rim_rl', 'rim_rr', 'trim'].forEach((n) => { const o = model.getObjectByName(n); if (o) o.material = detailMat; });
    const lightsRed = model.getObjectByName('lights_red'); if (lightsRed) lightsRed.material = tailMat;
    ['wheel_fl', 'wheel_fr', 'wheel_rl', 'wheel_rr'].forEach((n) => {
      const w = model.getObjectByName(n);
      if (w) carWheelNodes.push({ obj: w, isFront: n.endsWith('fl') || n.endsWith('fr'), isFerrari: true });
    });
    // Soft feathered elliptical ground contact shadow (no hard rectangular box artifacts)
    const shC = document.createElement('canvas'); shC.width = 128; shC.height = 256;
    const shCtx = shC.getContext('2d');
    shCtx.save(); shCtx.translate(64, 128); shCtx.scale(0.88, 1.0);
    const rg = shCtx.createRadialGradient(0, 0, 12, 0, 0, 108);
    rg.addColorStop(0, 'rgba(0,0,0,0.68)');
    rg.addColorStop(0.62, 'rgba(0,0,0,0.34)');
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    shCtx.fillStyle = rg; shCtx.fillRect(-128, -128, 256, 256); shCtx.restore();
    const shTex = new THREE.CanvasTexture(shC);
    const aoMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(2.55, 5.25),
      new THREE.MeshBasicMaterial({ map: shTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 })
    );
    aoMesh.rotation.x = -Math.PI / 2; aoMesh.position.y = 0.03;
    model.add(aoMesh);
    model.position.y = -0.34;
  } else {
    const box = new THREE.Box3().setFromObject(model);
    const sz = box.getSize(new THREE.Vector3());
    if (sz.x > sz.z * 1.15) { model.rotation.y = Math.PI / 2; box.setFromObject(model); box.getSize(sz); }
    model.scale.setScalar(4.45 / Math.max(sz.x, sz.z, 0.01));
    box.setFromObject(model);
    const center = box.getCenter(new THREE.Vector3());
    model.position.set(-center.x, -box.min.y - 0.34, -center.z);

    let fallbackMat = null;
    model.traverse((obj) => {
      if (!obj.isMesh || !obj.material) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      mats.forEach((m) => {
        const mn = String(m.name || obj.name || '').toLowerCase();
        if (/paint|body|carmine|exterior|car_col/.test(mn)) carPaintMaterials.push(m);
        else if (/brake|tail/.test(mn) && 'emissive' in m) brakeLightMats.push(m);
        else if (!fallbackMat && !/tire|wheel|rim|glass|wind|interior|seat|dash|floor|disc|metal|chrome|light/.test(mn)) fallbackMat = m;
      });
      if (/wheel|rim|tire/i.test(obj.name || '') && obj.parent === model) {
        carWheelNodes.push({ obj, isFront: /f|front/i.test(obj.name || ''), isFerrari: false });
      }
    });
    if (!carPaintMaterials.length && fallbackMat) carPaintMaterials.push(fallbackMat);
  }

  model.traverse((obj) => { if (obj.isMesh) { obj.castShadow = true; obj.receiveShadow = true; } });
  currentCarDef = carDef;
  currentCarModel = model;
  carRoot.add(model);
  $('hudCarName').textContent = label;
  document.querySelectorAll('.car-card').forEach((c) => c.classList.toggle('active', c.dataset.carId === carDef.id));
  applyPaintColor(carDef.defaultPaint || currentPaintHex);
  setHeadlights(headlightsOn);
}

// ---------------------------------------------------------------------------
// HDR Environment & Lighting Moods (Poly Haven CC0 Sunset / Day / Night Shanghai)
// ---------------------------------------------------------------------------
async function setMood(mood) {
  currentMood = (mood === 'day' || mood === 'night') ? mood : 'sunset';
  $('moodBadge').textContent = currentMood === 'day' ? 'Daylight' : (currentMood === 'night' ? 'Night' : 'Sunset');
  $('btnMoodCycleStart').textContent = `Mood: ${$('moodBadge').textContent}`;
  document.querySelectorAll('[data-mood]').forEach((b) => b.classList.toggle('active', b.dataset.mood === currentMood));

  const skyU = skyDome.material.uniforms;
  if (currentMood === 'day') {
    skyU.uTop.value.setHex(0x1f5bb8); skyU.uHorizon.value.setHex(0x9fd0ff);
    skyU.uSunDir.value.set(0.35, 0.72, -0.5).normalize(); skyU.uSunCol.value.setHex(0xfff5db);
    sunLight.color.setHex(0xfff4dc); sunLight.intensity = 2.65;
    hemiLight.color.setHex(0xb8dcff); hemiLight.groundColor.setHex(0x4b4439); hemiLight.intensity = 0.85;
    scene.fog.color.setHex(0xb6dcff); scene.fog.density = 0.00058;
    scene.background = new THREE.Color(0x6fb3f2);
    renderer.toneMappingExposure = 0.96;
    buildingMatsNight.forEach((m) => m.emissiveIntensity = 0.05);
    lampGlowMats.forEach((m) => m.color.setHex(0x9ca3af));
    setHeadlights(false);
  } else if (currentMood === 'night') {
    skyU.uTop.value.setHex(0x040714); skyU.uHorizon.value.setHex(0x1a1e38);
    skyU.uSunDir.value.set(-0.4, 0.35, -0.8).normalize(); skyU.uSunCol.value.setHex(0x5274b5);
    sunLight.color.setHex(0x7ca2ff); sunLight.intensity = 0.55;
    hemiLight.color.setHex(0x2d3f75); hemiLight.groundColor.setHex(0x11121a); hemiLight.intensity = 0.6;
    scene.fog.color.setHex(0x101324); scene.fog.density = 0.0014;
    scene.background = new THREE.Color(0x0a0d1c);
    renderer.toneMappingExposure = 1.18;
    buildingMatsNight.forEach((m) => m.emissiveIntensity = 0.95);
    lampGlowMats.forEach((m) => m.color.setHex(0xffe7aa));
    setHeadlights(true);
  } else {
    skyU.uTop.value.setHex(0x1d355e); skyU.uHorizon.value.setHex(0xe88b5a);
    skyU.uSunDir.value.set(0.62, 0.24, -0.74).normalize(); skyU.uSunCol.value.setHex(0xffcfa0);
    sunLight.color.setHex(0xffbe88); sunLight.intensity = 2.25;
    hemiLight.color.setHex(0xffb485); hemiLight.groundColor.setHex(0x2a2433); hemiLight.intensity = 0.72;
    scene.fog.color.setHex(0xc9886b); scene.fog.density = 0.00105;
    scene.background = new THREE.Color(0x825552);
    renderer.toneMappingExposure = 1.04;
    buildingMatsNight.forEach((m) => m.emissiveIntensity = 0.32);
    lampGlowMats.forEach((m) => m.color.setHex(0xffdfa0));
    setHeadlights(false);
  }

  oceanMat.uniforms.uSkyTop.value.copy(skyU.uTop.value);
  oceanMat.uniforms.uSkyH.value.copy(skyU.uHorizon.value);
  oceanMat.uniforms.uSunDir.value.copy(skyU.uSunDir.value);
  oceanMat.uniforms.uSunCol.value.copy(skyU.uSunCol.value);

  if (!hdrCache[currentMood]) {
    const tryHdr = (u) => new Promise((res, rej) => rgbeLoader.load(u, res, undefined, rej));
    try {
      const tex = await tryHdr(HDR_URLS[currentMood]);
      const env = pmremGen.fromEquirectangular(tex).texture; tex.dispose();
      hdrCache[currentMood] = env;
    } catch {
      try {
        const fb = currentMood === 'day' ? HDR_URLS.fallbackDay : HDR_URLS.fallbackSunset;
        const tex = await tryHdr(fb);
        const env = pmremGen.fromEquirectangular(tex).texture; tex.dispose();
        hdrCache[currentMood] = env;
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
  } else if (q === 'high') {
    renderer.setPixelRatio(Math.min(dpr, 1.25));
    renderer.shadowMap.enabled = true;
    sunLight.shadow.mapSize.set(1024, 1024);
  } else {
    renderer.setPixelRatio(Math.min(dpr, 1.75));
    renderer.shadowMap.enabled = true;
    sunLight.shadow.mapSize.set(isTouchDevice ? 1024 : 2048, isTouchDevice ? 1024 : 2048);
  }
  if (sunLight.shadow.map) { sunLight.shadow.map.dispose(); sunLight.shadow.map = null; }
  renderer.setSize(window.innerWidth, window.innerHeight);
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
    engineGain = audioCtx.createGain(); engineGain.gain.value = 0.0;
    engineOsc1.connect(engineFilter); engineOsc2.connect(engineFilter);
    engineFilter.connect(engineGain); engineGain.connect(audioCtx.destination);
    engineOsc1.start(); engineOsc2.start();

    const nBuf = audioCtx.createBuffer(1, audioCtx.sampleRate, audioCtx.sampleRate);
    const ch = nBuf.getChannelData(0);
    for (let i = 0; i < ch.length; i++) ch[i] = Math.random() * 2 - 1;
    const noise = audioCtx.createBufferSource(); noise.buffer = nBuf; noise.loop = true;
    const bp = audioCtx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1850; bp.Q.value = 6.5;
    screechGain = audioCtx.createGain(); screechGain.gain.value = 0;
    noise.connect(bp); bp.connect(screechGain); screechGain.connect(audioCtx.destination);
    noise.start();
  } catch {}
}

function updateAudio(speedKmh, throttle, drifting, boosting) {
  if (!audioCtx || !engineGain) return;
  if (soundMuted || !gameStarted) {
    engineGain.gain.setTargetAtTime(0, audioCtx.currentTime, 0.08);
    screechGain.gain.setTargetAtTime(0, audioCtx.currentTime, 0.08);
    return;
  }
  const gearStep = 52;
  const gear = Math.max(1, Math.min(6, Math.floor(speedKmh / gearStep) + 1));
  const rpmNorm = Math.min(1, ((speedKmh % gearStep) / gearStep) * 0.8 + (speedKmh < 12 ? throttle * 0.25 : 0.2));
  const baseFreq = 58 + rpmNorm * 150 + (boosting ? 38 : 0) + gear * 8;
  engineOsc1.frequency.setTargetAtTime(baseFreq, audioCtx.currentTime, 0.05);
  engineOsc2.frequency.setTargetAtTime(baseFreq * 1.98, audioCtx.currentTime, 0.05);
  engineFilter.frequency.setTargetAtTime(220 + rpmNorm * 980 + (boosting ? 500 : 0), audioCtx.currentTime, 0.06);
  engineGain.gain.setTargetAtTime(0.032 + throttle * 0.052 + (boosting ? 0.03 : 0), audioCtx.currentTime, 0.06);
  screechGain.gain.setTargetAtTime(drifting && speedKmh > 28 ? Math.min(0.05, (speedKmh - 24) * 0.00055) : 0, audioCtx.currentTime, 0.05);
}

// ---------------------------------------------------------------------------
// Real Dynamic Minimap Radar (Supports F1 Circuits & Bay City!)
// ---------------------------------------------------------------------------
function renderMinimap(px, pz, yaw) {
  const canvas = $('minimapCanvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const sz = canvas.width;
  ctx.fillStyle = '#090d14';
  ctx.fillRect(0, 0, sz, sz);

  if (activeCircuitMeta) {
    const { pts, bounds } = activeCircuitMeta;
    const spanX = Math.max(10, bounds.maxX - bounds.minX);
    const spanZ = Math.max(10, bounds.maxZ - bounds.minZ);
    const pad = 12;
    const scale = (sz - pad * 2) / Math.max(spanX, spanZ);
    const ox = sz / 2 - ((bounds.minX + bounds.maxX) / 2) * scale;
    const oz = sz / 2 - ((bounds.minZ + bounds.maxZ) / 2) * scale;

    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 6.5;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    for (let i = 0; i < pts.length; i += 2) {
      const mx = ox + pts[i].x * scale, mz = oz + pts[i].z * scale;
      if (i === 0) ctx.moveTo(mx, mz); else ctx.lineTo(mx, mz);
    }
    ctx.closePath();
    ctx.stroke();

    ctx.strokeStyle = '#9aa4b2';
    ctx.lineWidth = 2.6;
    ctx.stroke();

    // Start/Finish marker dot
    ctx.fillStyle = '#30d158';
    ctx.beginPath();
    ctx.arc(ox + pts[0].x * scale, oz + pts[0].z * scale, 3.6, 0, Math.PI * 2);
    ctx.fill();

    // Player arrow
    ctx.save();
    ctx.translate(ox + px * scale, oz + pz * scale);
    ctx.rotate(-yaw);
    ctx.fillStyle = '#ff3b30';
    ctx.beginPath();
    ctx.moveTo(0, -6.5); ctx.lineTo(4.2, 4.8); ctx.lineTo(0, 2.2); ctx.lineTo(-4.2, 4.8);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    return;
  }

  // Custom / GLB Track clean radar compass (avoids drawing Bay City grid)
  if (currentMapId !== 'sector-01') {
    const cx = sz / 2, cy = sz / 2;
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 1.5;
    [22, 42, 60].forEach((rad) => { ctx.beginPath(); ctx.arc(cx, cy, rad, 0, Math.PI * 2); ctx.stroke(); });
    ctx.beginPath(); ctx.moveTo(cx, 8); ctx.lineTo(cx, sz - 8); ctx.moveTo(8, cy); ctx.lineTo(sz - 8, cy); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.font = 'bold 9px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('N', cx, 16);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-yaw);
    ctx.fillStyle = '#ff3b30';
    ctx.beginPath();
    ctx.moveTo(0, -8); ctx.lineTo(5, 6); ctx.lineTo(0, 3); ctx.lineTo(-5, 6);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    return;
  }

  // Bay City minimap
  const scale = sz / (WORLD_HALF * 2.18);
  const cx = sz / 2, cy = sz / 2;
  ctx.fillStyle = '#0b3554';
  ctx.fillRect(cx + (WORLD_HALF - 4) * scale, 0, sz, sz);
  ctx.fillStyle = '#2d323c';
  const rw = ROAD_W * scale;
  ctx.fillRect(cx - rw / 2, cy - RING_POS * scale, rw, RING_POS * 2 * scale);
  ctx.fillRect(cx - RING_POS * scale, cy - rw / 2, RING_POS * 2 * scale, rw);
  ctx.strokeStyle = '#3a404c'; ctx.lineWidth = rw;
  ctx.strokeRect(cx - RING_POS * scale, cy - RING_POS * scale, RING_POS * 2 * scale, RING_POS * 2 * scale);
  ctx.fillStyle = '#4b5563';
  for (const b of buildingRects) ctx.fillRect(cx + (b.x - b.w / 2) * scale, cy + (b.z - b.d / 2) * scale, Math.max(2, b.w * scale), Math.max(2, b.d * scale));
  ctx.fillStyle = '#ffd60a';
  for (const r of rampRects) ctx.fillRect(cx + (r.x - r.w / 2) * scale, cy + (r.z - r.d / 2) * scale, Math.max(2, r.w * scale), Math.max(2, r.d * scale));

  ctx.save();
  ctx.translate(cx + px * scale, cy + pz * scale);
  ctx.rotate(-yaw);
  ctx.fillStyle = '#ff3b30';
  ctx.beginPath();
  ctx.moveTo(0, -6.5); ctx.lineTo(4.2, 5); ctx.lineTo(0, 2.5); ctx.lineTo(-4.2, 5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

// ---------------------------------------------------------------------------
// Multi-Touch Input Engine (Native Touch ID + Non-Touch Pointer ID — 100% Simultaneous!)
// ---------------------------------------------------------------------------
function syncTouchState() {
  touch.left = false;
  touch.right = false;
  touch.gas = false;
  touch.brake = false;
  touch.handbrake = false;
  touch.nitro = false;
  for (const action of activeTouches.values()) {
    if (action in touch) touch[action] = true;
  }
  for (const action of activePointers.values()) {
    if (action in touch) touch[action] = true;
  }
  document.querySelectorAll('.t-btn[data-t]').forEach((btn) => {
    btn.classList.toggle('pressed', Boolean(touch[btn.dataset.t]));
  });
}

function clearAllInputs() {
  for (const k of Object.keys(keys)) keys[k] = false;
  activeTouches.clear();
  activePointers.clear();
  orbitPointerId = null;
  syncTouchState();
}

function bindTouchControls() {
  const controls = $('touchControls');
  if (!controls) return;
  const steerPad = $('touchSteerPad');
  const rightBtns = Array.from(document.querySelectorAll('.touch-pad-right .t-btn[data-t]'));

  // Fast bounding-rect hit-testing (zero elementFromPoint hijack during multi-touch!)
  const hitSteerAction = (cx, cy) => {
    const r = steerPad.getBoundingClientRect();
    if (cy >= r.top - 52 && cy <= r.bottom + 52 && cx >= r.left - 36 && cx <= r.right + 36) {
      return cx < r.left + r.width / 2 ? 'left' : 'right';
    }
    return null;
  };
  const hitRightAction = (cx, cy) => {
    for (const btn of rightBtns) {
      const r = btn.getBoundingClientRect();
      if (cx >= r.left - 12 && cx <= r.right + 12 && cy >= r.top - 12 && cy <= r.bottom + 12) {
        return btn.dataset.t;
      }
    }
    return null;
  };

  // Global touch listener on #touchControls tracks EVERY thumb independently by touch.identifier!
  const handleTouchUpdate = (e) => {
    const isStart = e.type === 'touchstart';
    let changed = false;
    if (e.type === 'touchend' || e.type === 'touchcancel') {
      for (let i = 0; i < e.changedTouches.length; i++) {
        if (activeTouches.delete(e.changedTouches[i].identifier)) changed = true;
      }
      if (changed) { e.preventDefault(); e.stopPropagation(); syncTouchState(); }
      return;
    }

    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      const id = t.identifier;
      const steerAct = hitSteerAction(t.clientX, t.clientY);
      const rightAct = steerAct ? null : hitRightAction(t.clientX, t.clientY);
      const act = steerAct || rightAct;

      if (isStart && act) {
        activeTouches.set(id, act);
        changed = true;
        ensureAudio();
      } else if (e.type === 'touchmove' && activeTouches.has(id)) {
        const cur = activeTouches.get(id);
        // Allow smooth thumb-slide between left<->right OR gas<->nitro/brake!
        if (act && act !== cur) {
          activeTouches.set(id, act);
          changed = true;
        }
        e.preventDefault();
        e.stopPropagation();
      }
    }
    if (changed) {
      e.preventDefault();
      e.stopPropagation();
      syncTouchState();
    }
  };

  controls.addEventListener('touchstart', handleTouchUpdate, { passive: false });
  controls.addEventListener('touchmove', handleTouchUpdate, { passive: false });
  controls.addEventListener('touchend', handleTouchUpdate, { passive: false });
  controls.addEventListener('touchcancel', handleTouchUpdate, { passive: false });

  // Also bind individual button touch events directly so browsers targeting child buttons always trigger
  steerPad.addEventListener('touchstart', handleTouchUpdate, { passive: false });
  steerPad.addEventListener('touchmove', handleTouchUpdate, { passive: false });
  steerPad.addEventListener('touchend', handleTouchUpdate, { passive: false });
  steerPad.addEventListener('touchcancel', handleTouchUpdate, { passive: false });

  // Mouse/pen fallback strictly for non-touch pointers (prevents double-firing on mobile!)
  document.querySelectorAll('.t-btn[data-t]').forEach((btn) => {
    const action = btn.dataset.t;
    btn.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch') return;
      e.preventDefault();
      e.stopPropagation();
      activePointers.set(e.pointerId, action);
      syncTouchState();
      ensureAudio();
    });
    const endP = (e) => {
      if (e.pointerType === 'touch' || !activePointers.has(e.pointerId)) return;
      e.preventDefault();
      e.stopPropagation();
      activePointers.delete(e.pointerId);
      syncTouchState();
    };
    btn.addEventListener('pointerup', endP);
    btn.addEventListener('pointercancel', endP);
    btn.addEventListener('pointerleave', endP);
  });
}

// ---------------------------------------------------------------------------
// Garage & Controls UI Setup
// ---------------------------------------------------------------------------
function setupUI() {
  // Maps Grid
  const mList = $('mapList');
  mList.innerHTML = MAP_CATALOG.map((m) => `
    <button type="button" class="map-card${m.id === currentMapId ? ' active' : ''}" data-map-id="${m.id}">
      <strong>${m.name}</strong>
      <small>${m.meta}</small>
    </button>
  `).join('');
  mList.querySelectorAll('.map-card').forEach((btn) => {
    btn.addEventListener('click', () => {
      switchMap(btn.dataset.mapId);
    });
  });

  // Cars List
  const list = $('carList');
  list.innerHTML = CAR_CATALOG.map((c) => `
    <button type="button" class="car-card${c.id === currentCarDef.id ? ' active' : ''}" data-car-id="${c.id}">
      <div><strong>${c.name}</strong><small>${c.meta}</small></div>
      <span class="car-tag">${c.tag}</span>
    </button>
  `).join('');
  list.querySelectorAll('.car-card').forEach((btn) => {
    btn.addEventListener('click', () => {
      const def = CAR_CATALOG.find((x) => x.id === btn.dataset.carId);
      if (def) loadCarModel(def).catch((e) => showToast('Model load error: ' + e.message));
    });
  });

  const sw = $('paintSwatches');
  sw.innerHTML = PAINT_SWATCHES.map((p) => `<button type="button" class="swatch" data-hex="${p.hex}" title="${p.name}" style="background:${p.hex};"></button>`).join('');
  sw.querySelectorAll('.swatch').forEach((btn) => btn.addEventListener('click', () => applyPaintColor(btn.dataset.hex)));

  $('btnLoadGlbUrl').addEventListener('click', async () => {
    const u = $('customGlbUrl').value.trim();
    if (!u || !/^https?:\/\//i.test(u)) return showToast('Enter a valid https:// .glb URL');
    try { await loadCarModel({ id: 'custom-url', name: 'Custom Online Car', url: u, defaultPaint: currentPaintHex, topSpeed: 315, accel: 78 }); }
    catch { showToast('Failed to load URL (check CORS / .glb format)'); }
  });
  $('btnPickGlbFile').addEventListener('click', () => $('customGlbFile').click());
  $('customGlbFile').addEventListener('change', async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    try { await loadCarModel({ id: 'custom-local', name: f.name.replace(/\.(glb|gltf)$/i, ''), url: URL.createObjectURL(f), defaultPaint: currentPaintHex, topSpeed: 315, accel: 78 }); }
    catch { showToast('Could not parse .glb/.gltf file'); }
    e.target.value = '';
  });

  $('btnLoadMapUrl').addEventListener('click', async () => {
    const u = $('customMapUrl').value.trim();
    if (!u || !/^https?:\/\//i.test(u)) return showToast('Enter a valid https:// map .glb URL');
    try { await loadCustomMapGlb(u, 'Custom Track'); }
    catch { showToast('Map load failed (check CORS / .glb format)'); }
  });
  $('btnPickMapFile').addEventListener('click', () => $('customMapFile').click());
  $('customMapFile').addEventListener('change', async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    try { await loadCustomMapGlb(URL.createObjectURL(f), f.name.replace(/\.(glb|gltf)$/i, '')); }
    catch { showToast('Could not parse map .glb/.gltf file'); }
    e.target.value = '';
  });
  $('btnRestoreSector01').addEventListener('click', () => switchMap('be-1925'));

  const openGarage = () => $('garageOverlay').classList.add('open');
  const closeGarage = () => $('garageOverlay').classList.remove('open');
  $('btnOpenGarageStart').addEventListener('click', openGarage);
  $('btnOpenMapsStart').addEventListener('click', openGarage);
  $('btnHudGarage').addEventListener('click', openGarage);
  $('btnCloseGarage').addEventListener('click', closeGarage);
  $('garageOverlay').addEventListener('click', (e) => { if (e.target === $('garageOverlay')) closeGarage(); });

  const cycleMood = () => setMood(currentMood === 'sunset' ? 'day' : (currentMood === 'day' ? 'night' : 'sunset'));
  $('btnMoodCycleStart').addEventListener('click', cycleMood);
  $('moodBadge').addEventListener('click', cycleMood);
  document.querySelectorAll('[data-mood]').forEach((b) => b.addEventListener('click', () => setMood(b.dataset.mood)));
  document.querySelectorAll('[data-qual]').forEach((b) => b.addEventListener('click', () => setQuality(b.dataset.qual)));

  const syncTouchToggle = () => {
    const active = gameStarted && touchControlsEnabled;
    $('touchControls').classList.toggle('active', active);
    $('driveHUD').classList.toggle('touch-on', active);
    $('btnHudTouch').classList.toggle('active', touchControlsEnabled);
  };
  $('btnHudTouch').addEventListener('click', () => {
    touchControlsEnabled = !touchControlsEnabled;
    syncTouchToggle();
    showToast(touchControlsEnabled ? 'Touch Controls ON' : 'Touch Controls OFF');
  });

  $('btnStartDrive').addEventListener('click', () => {
    clearAllInputs();
    gameStarted = true;
    document.body.classList.add('driving');
    camModeIdx = 0;
    lapStartTime = performance.now();
    $('startOverlay').classList.remove('open');
    $('driveHUD').classList.add('active');
    syncTouchToggle();
    ensureAudio();
    if (audioCtx?.state === 'suspended') audioCtx.resume().catch(() => {});
  });

  const cycleCam = () => {
    camModeIdx = (camModeIdx + 1) % CAM_MODES.length;
    $('hudCamName').textContent = CAM_MODES[camModeIdx];
    showToast(CAM_MODES[camModeIdx]);
  };
  $('btnHudCam').addEventListener('click', cycleCam);
  $('btnHudLights').addEventListener('click', () => { setHeadlights(!headlightsOn); showToast(headlightsOn ? 'Headlights On' : 'Headlights Off'); });
  $('btnHudReset').addEventListener('click', resetCar);
  $('btnHudSound').addEventListener('click', () => {
    soundMuted = !soundMuted;
    $('btnHudSound').textContent = soundMuted ? 'Muted' : 'Audio';
    if (!soundMuted) ensureAudio();
  });

  window.addEventListener('keydown', (e) => {
    if (document.activeElement?.tagName === 'INPUT') return;
    keys[e.code] = true;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    if (e.code === 'KeyG') $('garageOverlay').classList.toggle('open');
    if (e.code === 'KeyC') cycleCam();
    if (e.code === 'KeyH') setHeadlights(!headlightsOn);
    if (e.code === 'KeyR') resetCar();
    if (e.code === 'KeyM') { soundMuted = !soundMuted; $('btnHudSound').textContent = soundMuted ? 'Muted' : 'Audio'; }
    if (e.code === 'KeyT') cycleMood();
    if (e.code === 'Escape') closeGarage();
  });
  window.addEventListener('keyup', (e) => { keys[e.code] = false; });
  window.addEventListener('blur', clearAllInputs);
  document.addEventListener('visibilitychange', () => { if (document.hidden) clearAllInputs(); });

  // Single-pointer orbit drag strictly on canvas (never steals multi-touch button presses!)
  const wrap = $('canvasWrap');
  wrap.style.touchAction = 'none';
  wrap.addEventListener('pointerdown', (e) => {
    if (activePointers.has(e.pointerId)) return;
    if (orbitPointerId !== null) return;
    orbitPointerId = e.pointerId;
    lastDragX = e.clientX; lastDragY = e.clientY;
  });
  window.addEventListener('pointermove', (e) => {
    if (e.pointerId !== orbitPointerId) return;
    orbitAngle -= (e.clientX - lastDragX) * 0.0065;
    orbitPitch = Math.max(0.08, Math.min(0.68, orbitPitch + (e.clientY - lastDragY) * 0.0045));
    lastDragX = e.clientX; lastDragY = e.clientY;
  });
  const endOrbit = (e) => { if (e.pointerId === orbitPointerId) orbitPointerId = null; };
  window.addEventListener('pointerup', endOrbit);
  window.addEventListener('pointercancel', endOrbit);

  bindTouchControls();
  syncTouchToggle();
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
  if (now - fpsTimer >= 1000) {
    $('fpsBadge').textContent = `${fpsFrames} FPS`;
    fpsFrames = 0; fpsTimer = now;
  }

  // Inputs (simultaneous keyboard & multi-touch merged cleanly)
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
  if (rapierReady && world && chassisBody && vehicleController) {
    physicsAccum += dt;
    let steps = 0;
    const maxSpd = currentCarDef.topSpeed || 310;
    const baseForce = (currentCarDef.accel || 76) * 235;
    const boostMult = wantsNitro ? 1.8 : 1.0;

    while (physicsAccum >= FIXED_DT && steps < 3) {
      const rawSpeedMs = vehicleController.currentVehicleSpeed();
      const speedMs = -rawSpeedMs;
      const speedKmh = Math.abs(speedMs) * 3.6;

      // Check real wheel contact in Rapier3D (zero upward boost when airborne!)
      let wheelsOnGround = 0;
      for (let wi = 0; wi < 4; wi++) {
        if (vehicleController.wheelIsInContact(wi)) wheelsOnGround++;
      }
      const isGrounded = wheelsOnGround > 0;

      // Smooth speed-sensitive steering angle (sharp turn-in even at 250 km/h!)
      const maxSteer = Math.max(0.24, 0.58 - speedKmh * 0.0012);
      const steerAngle = steerInput * maxSteer;
      vehicleController.setWheelSteering(0, steerAngle);
      vehicleController.setWheelSteering(1, steerAngle);

      let engineForce = 0;
      if (gas && speedKmh < (wantsNitro ? maxSpd + 65 : maxSpd)) engineForce = -baseForce * boostMult;
      else if (brake && speedMs < 2.2) engineForce = baseForce * 0.65;

      const brakeForce = (brake && speedMs > 2.2) ? 460 : (handbrake ? 540 : 0);
      // Balanced 45/55 AWD prevents nose-lifting wheelie while preserving crisp turn-in!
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

      // Pure downward aerodynamic downforce glues all 4 tires firmly to the tarmac!
      if (isGrounded) {
        const downN = (2800 + speedMs * speedMs * 6.0) * FIXED_DT;
        chassisBody.applyImpulse({ x: 0, y: -downN, z: 0 }, true);

        // Strictly horizontal forward traction assist (y: 0 — NEVER lifts the car!)
        if (gas && speedKmh < (wantsNitro ? maxSpd + 45 : maxSpd)) {
          const rQ = chassisBody.rotation();
          carRoot.quaternion.set(rQ.x, rQ.y, rQ.z, rQ.w);
          _v4.set(0, 0, -1).applyQuaternion(carRoot.quaternion);
          _v4.y = 0; // Zero vertical thrust strictly!
          if (_v4.lengthSq() > 1e-4) {
            _v4.normalize();
            const pushN = (wantsNitro ? 9200 : 5200) * FIXED_DT;
            chassisBody.applyImpulse({ x: _v4.x * pushN, y: 0, z: _v4.z * pushN }, true);
          }
        }
      }

      // Anti-wheelie & anti-roll stabilization: damp pitch/roll wobble, keep yaw free!
      const av = chassisBody.angvel();
      chassisBody.setAngvel({ x: av.x * 0.84, y: av.y, z: av.z * 0.84 }, true);

      // Gentle arcade-sim yaw assist while accelerating + steering for razor-sharp cornering
      if (Math.abs(steerInput) > 0.1 && speedKmh > 6 && !handbrake) {
        const dirSign = speedMs >= 0 ? 1 : -1;
        chassisBody.applyTorqueImpulse({ x: 0, y: steerInput * dirSign * 46 * FIXED_DT, z: 0 }, true);
      }

      // Auto-upright safety if car ever rolls over
      const rCur = chassisBody.rotation();
      _v4.set(0, 1, 0).applyQuaternion(carRoot.quaternion.set(rCur.x, rCur.y, rCur.z, rCur.w));
      if (_v4.y < 0.28) {
        chassisBody.setAngvel({ x: 0, y: 0, z: 0 }, true);
        const tCur = chassisBody.translation();
        chassisBody.setTranslation({ x: tCur.x, y: tCur.y + 0.9, z: tCur.z }, true);
        chassisBody.setRotation({ x: 0, y: carRoot.quaternion.y, z: 0, w: Math.max(0.01, carRoot.quaternion.w) }, true);
      }

      vehicleController.updateVehicle(FIXED_DT);
      world.timestep = FIXED_DT;
      world.step();
      physicsAccum -= FIXED_DT;
      steps++;
    }

    const t = chassisBody.translation();
    const r = chassisBody.rotation();
    carRoot.position.set(t.x, t.y, t.z);
    carRoot.quaternion.set(r.x, r.y, r.z, r.w);
    const speedMs = -vehicleController.currentVehicleSpeed();
    currentSpeedKmh = Math.abs(speedMs) * 3.6;
    _euler.setFromQuaternion(carRoot.quaternion, 'YXZ');
    carYaw = _euler.y;
    wheelSpinAngle -= speedMs * dt * 2.8;

    // Auto-reset if car somehow falls below safety threshold
    if (t.y < -15) resetCar();

    for (let i = 0; i < dynamicProps.length; i++) {
      const dp = dynamicProps[i];
      const pt = dp.body.translation();
      const pr = dp.body.rotation();
      dp.mesh.position.set(pt.x, pt.y, pt.z);
      dp.mesh.quaternion.set(pr.x, pr.y, pr.z, pr.w);
    }

    if ((handbrake || (Math.abs(steerInput) > 0.5 && currentSpeedKmh > 80)) && currentSpeedKmh > 24 && Math.random() < 0.65) {
      _v1.set(-0.85, 0.14, 1.35).applyMatrix4(carRoot.matrixWorld);
      _v2.set( 0.85, 0.14, 1.35).applyMatrix4(carRoot.matrixWorld);
      spawnSmoke(_v1); spawnSmoke(_v2);
    }
  } else {
    const accel = (gas ? (wantsNitro ? 38 : 24) : 0) - (brake ? 28 : 0);
    fbState.speed = Math.max(-24, Math.min(78, fbState.speed + accel * dt));
    fbState.speed *= Math.pow(handbrake ? 0.35 : 0.78, dt);
    fbState.yaw += steerInput * Math.min(1, Math.abs(fbState.speed) * 0.08) * 2.1 * dt * (fbState.speed >= 0 ? 1 : -1);
    fbState.x -= Math.sin(fbState.yaw) * fbState.speed * dt;
    fbState.z -= Math.cos(fbState.yaw) * fbState.speed * dt;
    carRoot.position.set(fbState.x, fallbackGroundY + 0.45, fbState.z);
    carRoot.rotation.set(0, fbState.yaw, 0);
    carYaw = fbState.yaw;
    currentSpeedKmh = Math.abs(fbState.speed) * 3.6;
    wheelSpinAngle -= fbState.speed * dt * 2.8;
  }

  const carPos = carRoot.position;

  // Wheel animation
  for (let i = 0; i < carWheelNodes.length; i++) {
    const w = carWheelNodes[i];
    if (w.isFerrari) {
      w.obj.rotation.order = 'YXZ';
      w.obj.rotation.x = wheelSpinAngle;
      w.obj.rotation.y = w.isFront ? currentSteerVis : 0;
    } else {
      w.obj.rotation.x = wheelSpinAngle;
    }
  }

  // Brake lights & nitro flames
  const braking = brake || handbrake;
  for (let i = 0; i < brakeLightMats.length; i++) {
    const bm = brakeLightMats[i];
    if ('emissiveIntensity' in bm) bm.emissiveIntensity = braking ? 2.8 : (headlightsOn ? 0.9 : 0.3);
  }
  if (nitroFlameL && nitroFlameR) {
    const fOp = wantsNitro ? (0.72 + Math.random() * 0.25) : 0;
    nitroFlameL.material.opacity = fOp; nitroFlameR.material.opacity = fOp;
    const sc = wantsNitro ? (0.85 + Math.random() * 0.4) : 0.5;
    nitroFlameL.scale.set(1, 1, sc); nitroFlameR.scale.set(1, 1, sc);
  }

  // Sky dome & tight shadow frustum follow car
  if (skyDome) skyDome.position.set(carPos.x, carPos.y * 0.2, carPos.z);
  if (oceanMat && oceanMesh.visible) oceanMat.uniforms.uTime.value = now * 0.001;
  if (sunLight) {
    const dx = currentMood === 'day' ? 55 : (currentMood === 'night' ? -40 : 82);
    const dy = currentMood === 'day' ? 110 : (currentMood === 'night' ? 65 : 34);
    const dz = currentMood === 'day' ? -70 : (currentMood === 'night' ? -75 : -92);
    sunLight.position.set(carPos.x + dx, carPos.y + dy, carPos.z + dz);
    sunLight.target.position.set(carPos.x, carPos.y, carPos.z);
    sunLight.target.updateMatrixWorld();
  }

  // Camera rig (zero allocations!)
  if (!gameStarted || camModeIdx === 3) {
    if (orbitPointerId === null && !gameStarted) orbitAngle += dt * 0.14;
    const dist = gameStarted ? orbitDist : 6.4;
    _v1.set(
      carPos.x + Math.sin(orbitAngle) * Math.cos(orbitPitch) * dist,
      carPos.y + Math.sin(orbitPitch) * dist + 0.65,
      carPos.z + Math.cos(orbitAngle) * Math.cos(orbitPitch) * dist
    );
    camera.position.lerp(_v1, Math.min(1, dt * 6));
    camera.lookAt(carPos.x, carPos.y + 0.85, carPos.z);
  } else if (camModeIdx === 2) {
    _v1.set(0, 1.18, -1.05).applyMatrix4(carRoot.matrixWorld);
    _v2.set(0, 0.95, -24).applyMatrix4(carRoot.matrixWorld);
    camera.position.copy(_v1); camera.lookAt(_v2);
  } else {
    const backDist = camModeIdx === 1 ? 10.6 : 7.2 + (currentSpeedKmh / 310) * 1.4;
    const height = camModeIdx === 1 ? 4.4 : 3.05;
    _v1.set(0, height, backDist).applyMatrix4(carRoot.matrixWorld);
    if (_v1.y < carPos.y + 1.05) _v1.y = carPos.y + 1.05;
    _v2.set(0, 1.05, -4.8).applyMatrix4(carRoot.matrixWorld);
    camSmoothPos.lerp(_v1, Math.min(1, dt * 8.0));
    camSmoothLook.lerp(_v2, Math.min(1, dt * 11.5));
    camera.position.copy(camSmoothPos); camera.lookAt(camSmoothLook);
  }

  // Dynamic speed FOV
  const targetFov = gameStarted ? (56 + Math.min(18, currentSpeedKmh * 0.052) + (wantsNitro ? 8 : 0)) : 46;
  if (Math.abs(targetFov - camera.fov) > 0.06) {
    camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 6);
    camera.updateProjectionMatrix();
  }

  updateSmoke(dt);
  updateAudio(currentSpeedKmh, gas ? 1 : 0, handbrake || (Math.abs(steerInput) > 0.5 && currentSpeedKmh > 80), wantsNitro);

  // HUD & Lap Timer
  if (gameStarted) {
    const spd = Math.round(currentSpeedKmh);
    $('speedVal').textContent = spd;
    $('gearVal').textContent = spd < 2 ? 'N' : (brake && !gas && spd < 45 ? 'R' : String(Math.max(1, Math.min(6, Math.floor(spd / 50) + 1))));
    $('rpmFill').style.width = `${Math.min(100, Math.max(8, ((spd % 50) / 50) * 88 + (gas ? 18 : 6)))}%`;
    $('nitroFill').style.width = `${Math.round(nitroAmount * 100)}%`;
    $('nitroPct').textContent = `${Math.round(nitroAmount * 100)}%`;

    if (activeCircuitMeta) {
      const dh = Math.hypot(carPos.x - activeCircuitMeta.halfPos.x, carPos.z - activeCircuitMeta.halfPos.z);
      if (dh < 42) passedHalfway = true;
      const ds = Math.hypot(carPos.x - activeCircuitMeta.startPos.x, carPos.z - activeCircuitMeta.startPos.z);
      if (passedHalfway && ds < 22) {
        const lapMs = now - lapStartTime;
        if (bestLapMs === null || lapMs < bestLapMs) bestLapMs = lapMs;
        showToast(`LAP ${lapCount}: ${fmtTime(lapMs)} (Best: ${fmtTime(bestLapMs)})`, 3400);
        lapCount++;
        passedHalfway = false;
        lapStartTime = now;
      }
      if (now - lastLapUpdate > 100) {
        lastLapUpdate = now;
        $('lapBadge').textContent = `LAP ${lapCount} • ${fmtTime(now - lapStartTime)}`;
      }
    }

    minimapTimer += dt;
    if (minimapTimer >= 0.1) { minimapTimer = 0; renderMinimap(carPos.x, carPos.z, carYaw); }
  }

  renderer.render(scene, camera);
}

// ---------------------------------------------------------------------------
// Boot Sequence (Fast Initial Load: Spa-Francorchamps + Ferrari 458!)
// ---------------------------------------------------------------------------
async function boot() {
  setLoadProgress(12, 'Creating WebGL2 PBR Renderer...');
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
  scene.background = new THREE.Color(0x6fb3f2);
  scene.fog = new THREE.FogExp2(0xb6dcff, 0.00058);
  // Tighter near/far ratio (0.6 -> 1400) prevents distant depth-buffer z-fighting!
  camera = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 0.6, 1400);
  pmremGen = new THREE.PMREMGenerator(renderer);
  pmremGen.compileEquirectangularShader();

  sunLight = new THREE.DirectionalLight(0xfff4dc, 2.6);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(isTouchDevice ? 1024 : 2048, isTouchDevice ? 1024 : 2048);
  sunLight.shadow.camera.near = 10; sunLight.shadow.camera.far = 220;
  sunLight.shadow.camera.left = -40; sunLight.shadow.camera.right = 40;
  sunLight.shadow.camera.top = 40; sunLight.shadow.camera.bottom = -40;
  sunLight.shadow.bias = -0.0008;
  sunLight.shadow.normalBias = 0.05;
  scene.add(sunLight, sunLight.target);

  hemiLight = new THREE.HemisphereLight(0xffb485, 0x2a2433, 0.72);
  scene.add(hemiLight);

  texLoader = new THREE.TextureLoader();
  texLoader.setCrossOrigin('anonymous');
  gltfLoader = new GLTFLoader();
  const dracoLoader = new DRACOLoader();
  dracoLoader.setDecoderPath('https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/libs/draco/gltf/');
  gltfLoader.setDRACOLoader(dracoLoader);
  rgbeLoader = new RGBELoader();

  setLoadProgress(26, 'Booting Rapier3D Rust → WASM Physics...');
  try {
    await RAPIER.init();
    world = new RAPIER.World({ x: 0.0, y: -9.81, z: 0.0 });
    rapierReady = true;
    $('wasmBadge').textContent = 'WASM Physics • Active';
    $('wasmDot').style.background = '#30d158';
  } catch (err) {
    console.warn('Rapier WASM init fallback:', err);
    rapierReady = false;
    $('wasmBadge').textContent = 'Arcade Physics';
    $('wasmDot').style.background = '#ffd60a';
  }

  buildSkyAndOcean();
  initSmokePool();
  scene.add(carRoot);
  attachCarEffects();
  buildVehiclePhysics();

  setLoadProgress(48, 'Importing Spa-Francorchamps Circuit & PBR...');
  const initToken = ++mapLoadToken;
  try {
    await buildRealF1Circuit(MAP_CATALOG[0], initToken);
  } catch (err) {
    console.warn('Spa load fallback to Sector 01:', err);
    await buildCitySector01(initToken);
  }

  setLoadProgress(72, 'Loading HDR Reflections & Ferrari 458 (.GLB)...');
  await Promise.allSettled([
    setMood('day'),
    loadCarModel(CAR_CATALOG[0]),
  ]);

  setQuality(currentQuality);
  setupUI();

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  setLoadProgress(100, 'Ready');
  setTimeout(() => {
    $('loadingScreen').classList.add('hidden');
    $('startOverlay').classList.add('open');
  }, 220);

  lastT = performance.now();
  requestAnimationFrame(animate);
}

boot().catch((err) => {
  console.error('NistoEra boot error:', err);
  setLoadProgress(100, 'Error: ' + err.message);
});
