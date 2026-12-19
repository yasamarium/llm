// NistoEra — Open-World WebAssembly Driving Sandbox (Three.js r160 + Rapier3D WASM)
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import RAPIER from '@dimforge/rapier3d-compat';

// ---------------------------------------------------------------------------
// Configuration & Verified Online 3D Supercar Catalog
// ---------------------------------------------------------------------------
const WORLD_HALF = 206; // Sector 01: ~412m x 412m compact expandable block
const RING_POS = 152;   // Outer high-speed ring highway centerline
const ROAD_W = 16;

const HDR_URLS = {
  sunset: 'https://cdn.jsdelivr.net/gh/mrdoob/three.js@r160/examples/textures/equirectangular/venice_sunset_1k.hdr',
  day: 'https://cdn.jsdelivr.net/gh/mrdoob/three.js@r160/examples/textures/equirectangular/royal_esplanade_1k.hdr',
};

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
    topSpeed: 295,
    accel: 68,
  },
  {
    id: 'concept-gt',
    name: 'Hyper Concept GT',
    meta: 'Electric AWD • 11.8 MB • Khronos PBR',
    tag: 'HYPERCAR',
    url: 'https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/CarConcept/glTF-Binary/CarConcept.glb',
    defaultPaint: '#f2f4f8',
    topSpeed: 325,
    accel: 82,
  },
  {
    id: 'coupe-gt',
    name: 'Classic Coupe GT',
    meta: 'Showpiece Clearcoat • 5.4 MB • PBR',
    tag: 'CLASSIC',
    url: 'https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/ToyCar/glTF-Binary/ToyCar.glb',
    defaultPaint: '#0a84ff',
    topSpeed: 245,
    accel: 54,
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

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------
const isMobile = ('ontouchstart' in window) || navigator.maxTouchPoints > 0 || window.innerWidth <= 820;

let scene, camera, renderer, pmremGen, gltfLoader, rgbeLoader;
let sunLight, hemiLight, skyDome, oceanMat;
let buildingMatsNight = [];
let lampGlowMats = [];
const hdrCache = {};

// Physics (Rapier3D WASM with clean arcade fallback)
let rapierReady = false;
let world = null;
let chassisBody = null;
let vehicleController = null;
const dynamicProps = []; // { body, mesh }

// Vehicle visuals
let carRoot = new THREE.Group();
let currentCarModel = null;
let currentCarDef = CAR_CATALOG[0];
let currentPaintHex = CAR_CATALOG[0].defaultPaint;
let carPaintMaterials = [];
let carGlassMaterials = [];
let carWheelNodes = []; // { obj, isFront, isFerrariStyle }
let brakeLightMats = [];
let headlightSpotL = null, headlightSpotR = null, headlightGlowMeshL = null, headlightGlowMeshR = null;
let nitroFlameL = null, nitroFlameR = null;
let headlightsOn = false;

// Fallback kinematic driving state (used only if WASM blocked)
const fbState = { x: 0, y: 0.45, z: 12, yaw: 0, speed: 0, steer: 0 };

// Controls & HUD
const keys = {};
const touch = { left: false, right: false, gas: false, brake: false, handbrake: false, nitro: false };
let gameStarted = false;
let currentMood = 'sunset'; // 'sunset' | 'day' | 'night'
let currentQuality = isMobile ? 'high' : 'ultra';
let camModeIdx = 0;
let orbitAngle = 0.72, orbitPitch = 0.24, orbitDist = 7.4, isDraggingOrbit = false, lastDragX = 0, lastDragY = 0;
let camSmoothPos = new THREE.Vector3(6, 3.2, 20);
let camSmoothLook = new THREE.Vector3(0, 1.0, 12);
let nitroAmount = 1.0;
let wheelSpinAngle = 0;
let currentSteerVis = 0;
let currentSpeedKmh = 0;
let fpsFrames = 0, fpsTimer = performance.now(), minimapTimer = 0;
let audioCtx = null, engineOsc1 = null, engineOsc2 = null, engineGain = null, engineFilter = null;
let screechGain = null, soundMuted = false;

// Smoke particles (pooled)
const smokePool = [];
const activeSmoke = [];

// Minimap static metadata & Map switching
const buildingRects = [];
const rampRects = [];
let activeStaticBodies = [];
let sector01Objects = [];
let sector01Bodies = [];
let customMapGroup = null;
let customMapBodies = [];
let isCustomMapActive = false;
let lastMapSpawn = new THREE.Vector3(0, 1.5, 12);

// Helpers
const $ = (id) => document.getElementById(id);
function setLoadProgress(pct, msg) {
  const fill = $('loadFill'); const st = $('loadStatus');
  if (fill) fill.style.width = `${Math.min(100, Math.max(4, pct))}%`;
  if (st && msg) st.textContent = msg;
}
function showToast(msg) {
  const el = $('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.remove('show'), 2500);
}

// ---------------------------------------------------------------------------
// Procedural High-Res PBR Textures
// ---------------------------------------------------------------------------
function makeAsphaltTextures() {
  const sz = 512;
  const c = document.createElement('canvas'); c.width = sz; c.height = sz;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#25272d'; ctx.fillRect(0, 0, sz, sz);
  // Micro aggregate noise
  for (let i = 0; i < 18000; i++) {
    const x = Math.random() * sz, y = Math.random() * sz;
    const v = 28 + Math.floor(Math.random() * 28);
    ctx.fillStyle = `rgb(${v},${v + 1},${v + 3})`;
    ctx.fillRect(x, y, 2, 2);
  }
  // Tire polish streaks
  ctx.fillStyle = 'rgba(12,12,15,0.22)';
  ctx.fillRect(sz * 0.22, 0, sz * 0.14, sz);
  ctx.fillRect(sz * 0.64, 0, sz * 0.14, sz);
  // Edge white lines
  ctx.fillStyle = 'rgba(240,242,245,0.88)';
  ctx.fillRect(14, 0, 10, sz);
  ctx.fillRect(sz - 24, 0, 10, sz);
  // Dashed amber centerline
  ctx.fillStyle = 'rgba(255,198,64,0.92)';
  for (let y = 0; y < sz; y += 96) {
    ctx.fillRect(sz / 2 - 4, y + 10, 8, 48);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  return tex;
}

function makeGroundTexture() {
  const sz = 512;
  const c = document.createElement('canvas'); c.width = sz; c.height = sz;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#334d30'; ctx.fillRect(0, 0, sz, sz);
  for (let i = 0; i < 20000; i++) {
    const x = Math.random() * sz, y = Math.random() * sz;
    const g = 60 + Math.floor(Math.random() * 38);
    const r = Math.floor(g * 0.68);
    const b = Math.floor(g * 0.56);
    ctx.fillStyle = `rgb(${r},${g},${b})`;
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
  // Concrete mullions
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  const cols = 8, rows = 20;
  const cw = 256 / cols, ch = 512 / rows;
  const emC = document.createElement('canvas'); emC.width = 256; emC.height = 512;
  const ectx = emC.getContext('2d');
  ectx.fillStyle = '#000'; ectx.fillRect(0, 0, 256, 512);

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

// ---------------------------------------------------------------------------
// Physics World Helpers (Modular Expandable Sector Architecture)
// ---------------------------------------------------------------------------
function addStaticBox(x, y, z, sx, sy, sz, rotY = 0, rotX = 0, friction = 1.0) {
  if (!world) return;
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rotX, rotY, 0, 'YXZ'));
  const desc = RAPIER.RigidBodyDesc.fixed()
    .setTranslation(x, y, z)
    .setRotation({ x: q.x, y: q.y, z: q.z, w: q.w });
  const body = world.createRigidBody(desc);
  world.createCollider(
    RAPIER.ColliderDesc.cuboid(sx / 2, sy / 2, sz / 2).setFriction(friction),
    body
  );
  activeStaticBodies.push(body);
  return body;
}

function addDynamicProp(mesh, x, y, z, sx, sy, sz, mass = 1.2) {
  scene.add(mesh);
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

// ---------------------------------------------------------------------------
// Sky Dome & Coastal Ocean Shader
// ---------------------------------------------------------------------------
function buildSkyAndOcean() {
  const skyGeom = new THREE.SphereGeometry(760, 32, 20);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTop: { value: new THREE.Color(0x1f365c) },
      uHorizon: { value: new THREE.Color(0xe88b5a) },
      uSunDir: { value: new THREE.Vector3(0.55, 0.24, -0.8).normalize() },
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
        col += uSunCol * (pow(sd, 10.0) * 0.35 + pow(sd, 220.0) * 1.4);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  skyDome = new THREE.Mesh(skyGeom, skyMat);
  scene.add(skyDome);

  // Rippling Coastal Bay Ocean (East edge of Sector 01)
  oceanMat = new THREE.ShaderMaterial({
    transparent: true,
    uniforms: {
      uTime: { value: 0 },
      uSkyTop: { value: new THREE.Color(0x1f365c) },
      uSkyH: { value: new THREE.Color(0xe88b5a) },
      uSunDir: { value: new THREE.Vector3(0.55, 0.24, -0.8).normalize() },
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
        float dx = cos(vW.x * 0.19 + uTime * 1.2) * 0.08 + sin(vW.z * 0.31 - uTime * 0.9) * 0.04;
        float dz = sin(vW.z * 0.23 - uTime * 1.1) * 0.08 + cos(vW.x * 0.29 + uTime * 0.8) * 0.04;
        vec3 N = normalize(vec3(dx, 1.0, dz));
        vec3 V = normalize(cameraPosition - vW);
        float fres = pow(1.0 - max(dot(N, V), 0.0), 3.6);
        vec3 base = vec3(0.02, 0.09, 0.16);
        vec3 refl = mix(uSkyH, uSkyTop, clamp(reflect(-V, N).y * 0.8 + 0.15, 0.0, 1.0));
        vec3 H = normalize(normalize(uSunDir) + V);
        float spec = pow(max(dot(N, H), 0.0), 120.0);
        vec3 col = mix(base, refl, 0.35 + fres * 0.65) + uSunCol * spec * 1.3;
        gl_FragColor = vec4(col, 0.93);
      }
    `,
  });
  const ocean = new THREE.Mesh(new THREE.PlaneGeometry(520, 900), oceanMat);
  ocean.rotation.x = -Math.PI / 2;
  ocean.position.set(WORLD_HALF + 250, -1.6, 0);
  scene.add(ocean);
}

// ---------------------------------------------------------------------------
// Modular Compact Open-World Builder (Sector 01 — expandable to 02, 03...)
// ---------------------------------------------------------------------------
function buildWorldSector01() {
  const groundTex = makeGroundTexture();
  const roadTexZ = makeAsphaltTextures();
  const roadTexX = roadTexZ.clone();
  roadTexX.needsUpdate = true;
  roadTexX.rotation = Math.PI / 2;
  roadTexX.center.set(0.5, 0.5);

  // Main ground slab
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(WORLD_HALF * 2, WORLD_HALF * 2),
    new THREE.MeshStandardMaterial({ map: groundTex, roughness: 0.94, metalness: 0.02 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);
  addStaticBox(0, -1, 0, WORLD_HALF * 2 + 20, 2, WORLD_HALF * 2 + 20, 0, 0, 1.25);

  // Sandy promenade along east waterfront
  const beach = new THREE.Mesh(
    new THREE.BoxGeometry(28, 0.3, WORLD_HALF * 2),
    new THREE.MeshStandardMaterial({ color: 0xcbb68c, roughness: 0.95 })
  );
  beach.position.set(WORLD_HALF + 6, -0.35, 0);
  scene.add(beach);

  // Concrete coastal seawall
  const seawallMat = new THREE.MeshStandardMaterial({ color: 0x8e9299, roughness: 0.78 });
  const seawall = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.2, WORLD_HALF * 2), seawallMat);
  seawall.position.set(WORLD_HALF - 4, 0.3, 0);
  seawall.receiveShadow = true; seawall.castShadow = true;
  scene.add(seawall);

  // Helper to lay asphalt road segment cleanly above ground (y = 0.04)
  function addRoad(cx, cz, w, len, alongX) {
    const tex = alongX ? roadTexX.clone() : roadTexZ.clone();
    tex.needsUpdate = true;
    if (alongX) tex.repeat.set(1, len / 18);
    else tex.repeat.set(1, len / 18);
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.62,
      metalness: 0.08,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    const geom = new THREE.PlaneGeometry(alongX ? len : w, alongX ? w : len);
    const mesh = new THREE.Mesh(geom, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(cx, 0.04 + (alongX ? 0.005 : 0), cz);
    mesh.receiveShadow = true;
    scene.add(mesh);
  }

  // Grand Boulevard (N-S) & Cross Avenue (E-W)
  addRoad(0, 0, ROAD_W, RING_POS * 2 + ROAD_W, false);
  addRoad(0, 0, ROAD_W, RING_POS * 2 + ROAD_W, true);
  // Outer Bay Ring Highway (smooth drifting loop!)
  addRoad(-RING_POS, 0, ROAD_W + 2, RING_POS * 2 + ROAD_W + 2, false);
  addRoad(RING_POS, 0, ROAD_W + 2, RING_POS * 2 + ROAD_W + 2, false);
  addRoad(0, -RING_POS, ROAD_W + 2, RING_POS * 2 + ROAD_W + 2, true);
  addRoad(0, RING_POS, ROAD_W + 2, RING_POS * 2 + ROAD_W + 2, true);

  // Central Polished Showroom Plaza
  const plazaMat = new THREE.MeshStandardMaterial({ color: 0x353942, roughness: 0.28, metalness: 0.18 });
  const plaza = new THREE.Mesh(new THREE.BoxGeometry(36, 0.14, 36), plazaMat);
  plaza.position.set(0, 0.01, 12);
  plaza.receiveShadow = true;
  scene.add(plaza);

  // Architectural Modern Car Showroom Canopy near spawn
  const canopyMat = new THREE.MeshStandardMaterial({ color: 0x181a20, roughness: 0.3, metalness: 0.65 });
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(16, 0.55, 11), canopyMat);
  canopy.position.set(-22, 5.2, 12);
  canopy.castShadow = true; canopy.receiveShadow = true;
  scene.add(canopy);
  const stripMat = new THREE.MeshBasicMaterial({ color: 0x64d2ff });
  const strip = new THREE.Mesh(new THREE.BoxGeometry(15.2, 0.12, 0.18), stripMat);
  strip.position.set(-22, 4.9, 17.4);
  scene.add(strip);
  lampGlowMats.push(stripMat);
  for (const px of [-28.5, -15.5]) {
    for (const pz of [7.5, 16.5]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 5.2, 12), canopyMat);
      col.position.set(px, 2.6, pz);
      col.castShadow = true;
      scene.add(col);
      addStaticBox(px, 2.6, pz, 0.65, 5.2, 0.65);
    }
  }

  // Downtown Skyscrapers & Mid-rises in the 4 inner city quadrants
  const winPalettes = [
    makeBuildingWindowTexture('#1d2430', '#ffd29a', 0.30),
    makeBuildingWindowTexture('#242830', '#ffe4b5', 0.25),
    makeBuildingWindowTexture('#1a222c', '#9ee6ff', 0.34),
  ];
  const buildingSpecs = [
    // NW Quadrant
    [-46, -42, 22, 62, 22, 0], [-82, -46, 26, 44, 24, 1], [-116, -44, 20, 32, 22, 2],
    [-48, -86, 24, 82, 24, 2], [-86, -88, 22, 56, 26, 0], [-120, -90, 22, 28, 20, 1],
    [-50, -124, 26, 38, 18, 1], [-94, -124, 24, 48, 20, 0],
    // SW Quadrant
    [-46, 48, 22, 54, 22, 1], [-84, 52, 28, 36, 24, 2], [-118, 52, 20, 28, 20, 0],
    [-48, 92, 24, 68, 22, 0], [-88, 94, 24, 42, 22, 1], [-120, 96, 20, 24, 22, 2],
    [-58, 126, 30, 30, 18, 2],
    // NE Quadrant (Skyline overlooking Bay)
    [46, -44, 22, 74, 22, 2], [86, -46, 26, 48, 24, 0], [118, -42, 18, 26, 20, 1],
    [48, -88, 24, 96, 24, 0], [88, -90, 24, 52, 24, 1], [118, -92, 18, 30, 18, 2],
    [54, -124, 26, 40, 18, 1],
    // SE Quadrant (Waterfront Suites + Park space)
    [48, 48, 22, 46, 20, 0], [84, 48, 20, 32, 22, 1], [48, 92, 24, 58, 22, 2],
  ];

  const roofCapMat = new THREE.MeshStandardMaterial({ color: 0x2a2e38, roughness: 0.7, metalness: 0.35 });
  buildingSpecs.forEach(([x, z, w, h, d, palIdx]) => {
    const pal = winPalettes[palIdx];
    const mat = new THREE.MeshStandardMaterial({
      map: pal.map,
      emissiveMap: pal.emissiveMap,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0.12,
      roughness: 0.24,
      metalness: 0.68,
    });
    buildingMatsNight.push(mat);
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    body.position.set(x, h / 2, z);
    body.castShadow = true; body.receiveShadow = true;
    scene.add(body);

    const cap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.8, 1.2, d + 0.8), roofCapMat);
    cap.position.set(x, h + 0.6, z);
    scene.add(cap);

    addStaticBox(x, h / 2, z, w, h, d);
    buildingRects.push({ x, z, w, d });
  });

  // Two Wide Stunt Jump Ramps on the Outer Highway & Central Boulevard
  const rampMat = new THREE.MeshStandardMaterial({ map: makeRampChevronTexture(), roughness: 0.55, metalness: 0.25 });
  function addRamp(x, z, w, h, len, rotY) {
    const hyp = Math.hypot(len, h);
    const angle = Math.atan2(h, len);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, 0.45, hyp), rampMat);
    mesh.position.set(x, h / 2 - 0.15, z);
    mesh.rotation.order = 'YXZ';
    mesh.rotation.y = rotY;
    mesh.rotation.x = angle;
    mesh.castShadow = true; mesh.receiveShadow = true;
    scene.add(mesh);
    addStaticBox(x, h / 2 - 0.15, z, w, 0.45, hyp, rotY, angle, 1.15);
    rampRects.push({ x, z, w, d: len });
  }
  addRamp(0, -82, 8.5, 3.2, 16, 0);
  addRamp(112, 152, 8.5, 3.6, 17, Math.PI / 2);

  // Instanced Trees (Palm-like tall boulevard trees — 2 draw calls total!)
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c4632, roughness: 0.9 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x265c2b, roughness: 0.78 });
  const treeCoords = [];
  for (let z = -140; z <= 140; z += 22) {
    if (Math.abs(z) < 18) continue;
    treeCoords.push([-12.5, z], [12.5, z]);
  }
  for (let x = -140; x <= 140; x += 26) {
    if (Math.abs(x) < 18) continue;
    treeCoords.push([x, -12.5], [x, 12.5]);
  }
  // Waterfront promenade palms
  for (let z = -170; z <= 170; z += 18) {
    treeCoords.push([174, z]);
  }
  // Park cluster in SE open corner
  for (let i = 0; i < 18; i++) {
    treeCoords.push([95 + Math.random() * 44, 78 + Math.random() * 54]);
  }
  const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.16, 0.30, 6.0, 8), trunkMat, treeCoords.length);
  const crowns = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(2.2, 1), leafMat, treeCoords.length);
  const crownsTop = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1.45, 1), leafMat, treeCoords.length);
  trunks.castShadow = true; crowns.castShadow = true;
  const dummy = new THREE.Object3D();
  treeCoords.forEach(([tx, tz], idx) => {
    const s = 0.85 + Math.random() * 0.45;
    dummy.position.set(tx, 3.0 * s, tz);
    dummy.scale.set(1, s, 1);
    dummy.rotation.set(0, Math.random() * Math.PI, 0);
    dummy.updateMatrix();
    trunks.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(tx, 6.3 * s, tz);
    dummy.scale.set(1.12 * s, 0.82 * s, 1.12 * s);
    dummy.updateMatrix();
    crowns.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(tx + 0.35, 7.6 * s, tz - 0.25);
    dummy.scale.set(0.9 * s, 0.72 * s, 0.9 * s);
    dummy.updateMatrix();
    crownsTop.setMatrixAt(idx, dummy.matrix);
  });
  scene.add(trunks, crowns, crownsTop);

  // Street Lamps lining main boulevard
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x22252b, roughness: 0.4, metalness: 0.8 });
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xfff0c8 });
  lampGlowMats.push(bulbMat);
  for (let z = -126; z <= 126; z += 36) {
    for (const side of [-1, 1]) {
      const lx = side * 9.8;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.14, 7.2, 6), poleMat);
      pole.position.set(lx, 3.6, z);
      scene.add(pole);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.14, 0.18), poleMat);
      arm.position.set(lx - side * 0.8, 7.15, z);
      scene.add(arm);
      const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.12, 0.28), bulbMat);
      bulb.position.set(lx - side * 1.25, 7.04, z);
      scene.add(bulb);
    }
  }

  // World Perimeter Concrete Guardrails (keeps player inside compact Sector 01)
  const barrierMat = new THREE.MeshStandardMaterial({ color: 0x7a808a, roughness: 0.72, metalness: 0.1 });
  const barriers = [
    [0, -WORLD_HALF, WORLD_HALF * 2, 3.2, 1.8],
    [0, WORLD_HALF, WORLD_HALF * 2, 3.2, 1.8],
    [-WORLD_HALF, 0, 1.8, 3.2, WORLD_HALF * 2],
    [WORLD_HALF - 4, 0, 1.8, 2.2, WORLD_HALF * 2],
  ];
  barriers.forEach(([bx, bz, w, h, d]) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), barrierMat);
    m.position.set(bx, h / 2, bz);
    m.receiveShadow = true;
    scene.add(m);
    addStaticBox(bx, h / 2, bz, w, h, d);
  });

  // Dynamic Physics Traffic Cones & Crates (smashable in WASM!)
  const coneMat = new THREE.MeshStandardMaterial({ color: 0xff5500, roughness: 0.5 });
  const crateMat = new THREE.MeshStandardMaterial({ color: 0x9c7244, roughness: 0.85 });
  for (let i = 0; i < 12; i++) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.82, 8), coneMat);
    cone.castShadow = true;
    addDynamicProp(cone, -6 + (i % 6) * 2.4, 0.55, -24 - Math.floor(i / 6) * 3.2, 0.58, 0.82, 0.58, 0.6);
  }
  for (let i = 0; i < 8; i++) {
    const crate = new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.05, 1.05), crateMat);
    crate.castShadow = true; crate.receiveShadow = true;
    addDynamicProp(crate, 20 + (i % 4) * 1.4, 0.65 + Math.floor(i / 4) * 1.15, -20, 1.05, 1.05, 1.05, 1.8);
  }
}

// ---------------------------------------------------------------------------
// Smoke Particle Pool (Drift & Burnout Tire Smoke)
// ---------------------------------------------------------------------------
function initSmokePool() {
  const sGeom = new THREE.SphereGeometry(0.36, 7, 7);
  for (let i = 0; i < 48; i++) {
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
  activeSmoke.push({ mesh, life: 0.75, maxLife: 0.75, vy: 0.9 + Math.random() * 0.7 });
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
    const sc = 0.7 + t * 2.4;
    s.mesh.scale.set(sc, sc, sc);
    s.mesh.material.opacity = (1 - t) * 0.36;
  }
}

// ---------------------------------------------------------------------------
// Vehicle Physics Setup (Rapier3D WASM Raycast Vehicle Controller)
// ---------------------------------------------------------------------------
function buildVehiclePhysics() {
  if (!world) return;
  const bodyDesc = RAPIER.RigidBodyDesc.dynamic()
    .setTranslation(0, 1.15, 12)
    .setLinearDamping(0.08)
    .setAngularDamping(0.55)
    .setCanSleep(false);
  chassisBody = world.createRigidBody(bodyDesc);

  const colDesc = RAPIER.ColliderDesc.cuboid(0.95, 0.46, 2.15)
    .setTranslation(0, 0.32, 0)
    .setMass(1450)
    .setFriction(0.25)
    .setRestitution(0.08);
  world.createCollider(colDesc, chassisBody);

  vehicleController = world.createVehicleController(chassisBody);
  vehicleController.indexUpAxis = 1;
  vehicleController.setIndexForwardAxis = 2; // Rapier 0.14 setter name

  const wheelPts = [
    { x: -0.88, y: 0.02, z: -1.36 }, // FL
    { x:  0.88, y: 0.02, z: -1.36 }, // FR
    { x: -0.88, y: 0.02, z:  1.32 }, // RL
    { x:  0.88, y: 0.02, z:  1.32 }, // RR
  ];
  const dirCs = { x: 0, y: -1, z: 0 };
  const axleCs = { x: -1, y: 0, z: 0 };

  wheelPts.forEach((pt, idx) => {
    vehicleController.addWheel(pt, dirCs, axleCs, 0.42, 0.36);
    vehicleController.setWheelSuspensionStiffness(idx, 42);
    vehicleController.setWheelSuspensionCompression(idx, 5.2);
    vehicleController.setWheelSuspensionRelaxation(idx, 6.2);
    vehicleController.setWheelMaxSuspensionTravel(idx, 0.32);
    vehicleController.setWheelMaxSuspensionForce(idx, 35000);
    vehicleController.setWheelFrictionSlip(idx, idx >= 2 ? 2.45 : 2.75);
    vehicleController.setWheelSideFrictionStiffness(idx, 1.35);
  });
}

function resetCar() {
  if (rapierReady && chassisBody) {
    if (isCustomMapActive) {
      chassisBody.setTranslation({ x: lastMapSpawn.x, y: lastMapSpawn.y + 1.5, z: lastMapSpawn.z }, true);
    } else {
      const t = chassisBody.translation();
      chassisBody.setTranslation({ x: Math.max(-WORLD_HALF + 8, Math.min(WORLD_HALF - 12, t.x)), y: 1.5, z: Math.max(-WORLD_HALF + 8, Math.min(WORLD_HALF - 8, t.z)) }, true);
    }
    chassisBody.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
    chassisBody.setLinvel({ x: 0, y: 0, z: 0 }, true);
    chassisBody.setAngvel({ x: 0, y: 0, z: 0 }, true);
  } else {
    fbState.x = lastMapSpawn.x; fbState.y = lastMapSpawn.y; fbState.z = lastMapSpawn.z;
    fbState.speed = 0; fbState.steer = 0;
  }
  showToast('Car Reset');
}

// ---------------------------------------------------------------------------
// Custom 3D Track / Map Loader (.GLB / .GLTF + Rapier3D WASM TriMesh Colliders)
// ---------------------------------------------------------------------------
function clearCustomMap() {
  if (customMapGroup) {
    scene.remove(customMapGroup);
    customMapGroup.traverse((o) => {
      if (o.isMesh && o.geometry) o.geometry.dispose();
    });
    customMapGroup = null;
  }
  if (world) {
    for (const b of customMapBodies) {
      try { world.removeRigidBody(b); } catch {}
    }
  }
  customMapBodies = [];
}

function restoreSector01() {
  clearCustomMap();
  isCustomMapActive = false;
  sector01Objects.forEach((o) => { o.visible = true; });
  dynamicProps.forEach((dp) => { dp.mesh.visible = true; });
  // Ensure Sector 01 ground collider is active
  if (world && !sector01Bodies.length) {
    activeStaticBodies = [];
    addStaticBox(0, -1, 0, WORLD_HALF * 2 + 20, 2, WORLD_HALF * 2 + 20, 0, 0, 1.25);
    sector01Bodies = activeStaticBodies.slice();
  }
  camera.far = 950;
  camera.updateProjectionMatrix();
  lastMapSpawn.set(0, 1.2, 12);
  if (rapierReady && chassisBody) {
    chassisBody.setTranslation({ x: 0, y: 1.2, z: 12 }, true);
    chassisBody.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
    chassisBody.setLinvel({ x: 0, y: 0, z: 0 }, true);
    chassisBody.setAngvel({ x: 0, y: 0, z: 0 }, true);
  }
  document.querySelector('.minimap-tag').textContent = 'SECTOR 01 • BAY';
  $('btnRestoreSector01').style.display = 'none';
  showToast('Returned to Bay Sector 01');
}

async function loadCustomMapGlb(url, label = 'Custom Track') {
  showToast(`Loading map: ${label}...`);
  const gltf = await new Promise((resolve, reject) => gltfLoader.load(url, resolve, undefined, reject));
  const mapScene = gltf.scene;

  // Center track horizontally and seat bottom cleanly at y = 0
  mapScene.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(mapScene);
  const sz = box.getSize(new THREE.Vector3());
  const maxDim = Math.max(sz.x, sz.z, 1);
  if (maxDim > 8000) {
    mapScene.scale.setScalar(2500 / maxDim);
    mapScene.updateMatrixWorld(true);
    box.setFromObject(mapScene);
  }
  const center = box.getCenter(new THREE.Vector3());
  mapScene.position.set(-center.x, -box.min.y, -center.z);
  mapScene.updateMatrixWorld(true);

  // Hide Sector 01 visuals & swap to custom map
  clearCustomMap();
  sector01Objects.forEach((o) => { o.visible = false; });
  dynamicProps.forEach((dp) => { dp.mesh.visible = false; });
  // Remove Sector 01 static box colliders safely while on custom map
  if (world && sector01Bodies.length) {
    for (const b of sector01Bodies) {
      try { world.removeRigidBody(b); } catch {}
    }
    sector01Bodies = [];
  }

  customMapGroup = mapScene;
  scene.add(customMapGroup);

  // Build Rapier3D WASM TriMesh colliders for drivable geometry
  let colliderCount = 0;
  let totalTris = 0;
  let roadCandidate = null;
  const skipRegex = /tree|bush|foliage|leaf|leaves|crowd|spectator|flag|banner|sky|cloud|wire|cable|lamp|light_glow|glass/i;
  const vTmp = new THREE.Vector3();

  mapScene.traverse((obj) => {
    if (!obj.isMesh || !obj.geometry) return;
    obj.receiveShadow = true;
    const g = obj.geometry;
    const posAttr = g.attributes?.position;
    if (!posAttr || posAttr.count < 3) return;
    const meshName = String(obj.name || obj.parent?.name || '').toLowerCase();
    if (/road|asphalt|track|tarmac|circuit|surface|pit/i.test(meshName) && !roadCandidate) {
      roadCandidate = obj;
    }
    if (!world || skipRegex.test(meshName)) return;

    const indexAttr = g.index;
    const triCount = indexAttr ? Math.floor(indexAttr.count / 3) : Math.floor(posAttr.count / 3);
    if (triCount <= 0 || triCount > 350000) return;

    try {
      const worldVerts = new Float32Array(posAttr.count * 3);
      for (let i = 0; i < posAttr.count; i++) {
        vTmp.fromBufferAttribute(posAttr, i).applyMatrix4(obj.matrixWorld);
        worldVerts[i * 3] = vTmp.x;
        worldVerts[i * 3 + 1] = vTmp.y;
        worldVerts[i * 3 + 2] = vTmp.z;
      }
      let indices;
      if (indexAttr) {
        indices = new Uint32Array(indexAttr.count);
        for (let i = 0; i < indexAttr.count; i++) indices[i] = indexAttr.getX(i);
      } else {
        indices = new Uint32Array(posAttr.count);
        for (let i = 0; i < posAttr.count; i++) indices[i] = i;
      }
      const rb = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
      world.createCollider(RAPIER.ColliderDesc.trimesh(worldVerts, indices).setFriction(1.25), rb);
      customMapBodies.push(rb);
      colliderCount++;
      totalTris += triCount;
    } catch {}
  });

  // Safety floor far below track
  if (world) {
    const safeRb = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0, -18, 0));
    world.createCollider(RAPIER.ColliderDesc.cuboid(5000, 1, 5000), safeRb);
    customMapBodies.push(safeRb);
  }

  // Raycast down to seat car cleanly on road/track surface
  const spawnOrigin = new THREE.Vector3(0, 600, 0);
  if (roadCandidate) {
    const rBox = new THREE.Box3().setFromObject(roadCandidate);
    const rc = rBox.getCenter(new THREE.Vector3());
    spawnOrigin.set(rc.x, rBox.max.y + 80, rc.z);
  }
  const ray = new THREE.Raycaster(spawnOrigin, new THREE.Vector3(0, -1, 0), 0, 1200);
  const hits = ray.intersectObject(customMapGroup, true);
  if (hits.length) {
    lastMapSpawn.copy(hits[0].point).add(new THREE.Vector3(0, 1.4, 0));
  } else {
    lastMapSpawn.set(0, 6, 0);
  }

  if (rapierReady && chassisBody) {
    chassisBody.setTranslation({ x: lastMapSpawn.x, y: lastMapSpawn.y, z: lastMapSpawn.z }, true);
    chassisBody.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
    chassisBody.setLinvel({ x: 0, y: 0, z: 0 }, true);
    chassisBody.setAngvel({ x: 0, y: 0, z: 0 }, true);
  } else {
    fbState.x = lastMapSpawn.x; fbState.y = lastMapSpawn.y; fbState.z = lastMapSpawn.z;
  }

  isCustomMapActive = true;
  camera.far = 4200;
  camera.updateProjectionMatrix();
  if (scene.fog) scene.fog.density = 0.00055;
  document.querySelector('.minimap-tag').textContent = label.toUpperCase().slice(0, 18);
  $('btnRestoreSector01').style.display = 'inline-flex';
  showToast(`${label} ready (${colliderCount} WASM colliders, ${(totalTris / 1000).toFixed(0)}k tris)`);
}

// ---------------------------------------------------------------------------
// Headlights & Twin Nitro Exhaust Flames
// ---------------------------------------------------------------------------
function attachCarEffects() {
  // Dual spotlights for Night mode
  headlightSpotL = new THREE.SpotLight(0xeef6ff, 0, 56, Math.PI / 5.2, 0.55, 1.4);
  headlightSpotR = new THREE.SpotLight(0xeef6ff, 0, 56, Math.PI / 5.2, 0.55, 1.4);
  headlightSpotL.position.set(-0.68, 0.72, -1.9);
  headlightSpotR.position.set( 0.68, 0.72, -1.9);
  const tgtL = new THREE.Object3D(); tgtL.position.set(-1.1, 0.1, -18);
  const tgtR = new THREE.Object3D(); tgtR.position.set( 1.1, 0.1, -18);
  headlightSpotL.target = tgtL; headlightSpotR.target = tgtR;
  carRoot.add(headlightSpotL, headlightSpotR, tgtL, tgtR);

  const glowMat = new THREE.MeshBasicMaterial({ color: 0xeef6ff, transparent: true, opacity: 0.0 });
  const glowGeom = new THREE.SphereGeometry(0.06, 8, 8);
  headlightGlowMeshL = new THREE.Mesh(glowGeom, glowMat);
  headlightGlowMeshR = new THREE.Mesh(glowGeom, glowMat);
  headlightGlowMeshL.position.set(-0.68, 0.24, -1.78);
  headlightGlowMeshR.position.set( 0.68, 0.24, -1.78);
  headlightGlowMeshL.visible = false;
  headlightGlowMeshR.visible = false;
  carRoot.add(headlightGlowMeshL, headlightGlowMeshR);

  // Twin Nitro Exhaust Cones
  const flameGeom = new THREE.ConeGeometry(0.11, 1.05, 10);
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
  const intensity = headlightsOn ? 65 : 0;
  if (headlightSpotL) headlightSpotL.intensity = intensity;
  if (headlightSpotR) headlightSpotR.intensity = intensity;
  if (currentCarModel) {
    const fl = currentCarModel.getObjectByName('lights');
    if (fl && fl.material && 'emissive' in fl.material) {
      fl.material.emissive.setHex(headlightsOn ? 0xddeeff : 0x000000);
      fl.material.emissiveIntensity = headlightsOn ? 2.4 : 0;
    }
  }
  $('btnHudLights')?.classList.toggle('active', headlightsOn);
}

// ---------------------------------------------------------------------------
// GLB Supercar Loader (Supports Built-In, Online URL & Local File Upload)
// ---------------------------------------------------------------------------
function applyPaintColor(hex) {
  currentPaintHex = hex;
  const col = new THREE.Color(hex);
  for (const m of carPaintMaterials) {
    m.color.copy(col);
    if ('metalness' in m) m.metalness = Math.max(m.metalness, 0.78);
    if ('roughness' in m) m.roughness = Math.min(m.roughness, 0.22);
    if ('clearcoat' in m) { m.clearcoat = 1.0; m.clearcoatRoughness = 0.04; }
  }
  document.querySelectorAll('.swatch').forEach((s) => s.classList.toggle('active', s.dataset.hex === hex));
}

async function loadCarModel(carDef, customLabel = null) {
  const label = customLabel || carDef.name;
  showToast(`Loading ${label}...`);
  const tryLoad = (url) => new Promise((resolve, reject) => gltfLoader.load(url, resolve, undefined, reject));

  let gltf;
  try {
    gltf = await tryLoad(carDef.url);
  } catch (err) {
    if (carDef.fallbackUrl) {
      gltf = await tryLoad(carDef.fallbackUrl);
    } else {
      throw err;
    }
  }

  // Cleanup old car visual
  if (currentCarModel) {
    carRoot.remove(currentCarModel);
    currentCarModel = null;
  }
  carPaintMaterials = [];
  carGlassMaterials = [];
  carWheelNodes = [];
  brakeLightMats = [];

  const model = gltf.scene;
  const isFerrari = carDef.id === 'ferrari-458';

  if (isFerrari) {
    // Official Ferrari 458 exact material & wheel binding
    const bodyMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(currentPaintHex),
      metalness: 0.9, roughness: 0.18,
      clearcoat: 1.0, clearcoatRoughness: 0.03,
      envMapIntensity: 1.35,
    });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff, metalness: 0.25, roughness: 0.02,
      transmission: 0.92, transparent: true, opacity: 0.9,
    });
    const detailMat = new THREE.MeshStandardMaterial({ color: 0x1e2026, metalness: 0.85, roughness: 0.35 });
    const tailMat = new THREE.MeshStandardMaterial({ color: 0x991111, emissive: 0xff1111, emissiveIntensity: 0.35, roughness: 0.15 });
    brakeLightMats.push(tailMat);

    const bodyNode = model.getObjectByName('body');
    if (bodyNode) bodyNode.material = bodyMat;
    carPaintMaterials.push(bodyMat);

    const glassNode = model.getObjectByName('glass');
    if (glassNode) glassNode.material = glassMat;
    carGlassMaterials.push(glassMat);

    ['rim_fl', 'rim_fr', 'rim_rl', 'rim_rr', 'trim'].forEach((n) => {
      const o = model.getObjectByName(n);
      if (o) o.material = detailMat;
    });
    const lightsRed = model.getObjectByName('lights_red');
    if (lightsRed) lightsRed.material = tailMat;

    ['wheel_fl', 'wheel_fr', 'wheel_rl', 'wheel_rr'].forEach((n) => {
      const w = model.getObjectByName(n);
      if (w) carWheelNodes.push({ obj: w, isFront: n.endsWith('fl') || n.endsWith('fr'), isFerrari: true });
    });

    // Ground AO contact shadow under Ferrari
    if (carDef.aoUrl) {
      const aoTex = new THREE.TextureLoader().load(carDef.aoUrl);
      const aoMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(0.62 * 4, 1.24 * 4),
        new THREE.MeshBasicMaterial({ map: aoTex, blending: THREE.MultiplyBlending, premultipliedAlpha: true, transparent: true, opacity: 0.72, depthWrite: false })
      );
      aoMesh.rotation.x = -Math.PI / 2;
      aoMesh.position.y = 0.025;
      model.add(aoMesh);
    }
    model.position.y = -0.34;
  } else {
    // Auto-scale & ground any arbitrary online GLB car model cleanly
    const box = new THREE.Box3().setFromObject(model);
    const sz = box.getSize(new THREE.Vector3());
    if (sz.x > sz.z * 1.15) {
      model.rotation.y = Math.PI / 2;
      box.setFromObject(model);
      box.getSize(sz);
    }
    const maxHoriz = Math.max(sz.x, sz.z, 0.01);
    const scale = 4.45 / maxHoriz;
    model.scale.setScalar(scale);
    box.setFromObject(model);
    const center = box.getCenter(new THREE.Vector3());
    model.position.x -= center.x;
    model.position.z -= center.z;
    model.position.y -= box.min.y + 0.34;

    let fallbackPaintMat = null;
    model.traverse((obj) => {
      if (!obj.isMesh || !obj.material) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      mats.forEach((m) => {
        const mn = String(m.name || obj.name || '').toLowerCase();
        if (/paint|body|carmine|exterior|car_col/.test(mn)) {
          carPaintMaterials.push(m);
        } else if (/brake|tail/.test(mn) && 'emissive' in m) {
          brakeLightMats.push(m);
        } else if (!fallbackPaintMat && !/tire|wheel|rim|glass|wind|interior|seat|dash|floor|disc|metal|chrome|light/.test(mn)) {
          fallbackPaintMat = m;
        }
      });
      if (/wheel|rim|tire/i.test(obj.name || '') && obj.parent === model) {
        carWheelNodes.push({ obj, isFront: /f|front/i.test(obj.name || ''), isFerrari: false });
      }
    });
    if (!carPaintMaterials.length && fallbackPaintMat) carPaintMaterials.push(fallbackPaintMat);
  }

  model.traverse((obj) => {
    if (obj.isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });

  currentCarDef = carDef;
  currentCarModel = model;
  carRoot.add(model);
  $('hudCarName').textContent = label;
  document.querySelectorAll('.car-card').forEach((c) => c.classList.toggle('active', c.dataset.carId === carDef.id));
  applyPaintColor(carDef.defaultPaint || currentPaintHex);
  showToast(`${label} ready`);
}

// ---------------------------------------------------------------------------
// HDR Environment & Lighting Moods (Sunset / Daylight / Night)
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
    sunLight.color.setHex(0xfff4dc); sunLight.intensity = 2.6;
    sunLight.position.set(55, 110, -70);
    hemiLight.color.setHex(0xb8dcff); hemiLight.groundColor.setHex(0x4b4439); hemiLight.intensity = 0.85;
    scene.fog.color.setHex(0x9bcaff); scene.fog.density = 0.0022;
    renderer.toneMappingExposure = 0.96;
    buildingMatsNight.forEach((m) => m.emissiveIntensity = 0.05);
    lampGlowMats.forEach((m) => m.color.setHex(0x9ca3af));
    setHeadlights(false);
  } else if (currentMood === 'night') {
    skyU.uTop.value.setHex(0x040714); skyU.uHorizon.value.setHex(0x1a1e38);
    skyU.uSunDir.value.set(-0.4, 0.35, -0.8).normalize(); skyU.uSunCol.value.setHex(0x5274b5);
    sunLight.color.setHex(0x7ca2ff); sunLight.intensity = 0.45;
    sunLight.position.set(-40, 65, -75);
    hemiLight.color.setHex(0x2d3f75); hemiLight.groundColor.setHex(0x11121a); hemiLight.intensity = 0.55;
    scene.fog.color.setHex(0x101324); scene.fog.density = 0.0038;
    renderer.toneMappingExposure = 1.18;
    buildingMatsNight.forEach((m) => m.emissiveIntensity = 0.95);
    lampGlowMats.forEach((m) => m.color.setHex(0xffe7aa));
    setHeadlights(true);
  } else {
    skyU.uTop.value.setHex(0x1d355e); skyU.uHorizon.value.setHex(0xe88b5a);
    skyU.uSunDir.value.set(0.62, 0.24, -0.74).normalize(); skyU.uSunCol.value.setHex(0xffcfa0);
    sunLight.color.setHex(0xffbe88); sunLight.intensity = 2.15;
    sunLight.position.set(82, 34, -92);
    hemiLight.color.setHex(0xffb485); hemiLight.groundColor.setHex(0x2a2433); hemiLight.intensity = 0.68;
    scene.fog.color.setHex(0xc98468); scene.fog.density = 0.0026;
    renderer.toneMappingExposure = 1.05;
    buildingMatsNight.forEach((m) => m.emissiveIntensity = 0.32);
    lampGlowMats.forEach((m) => m.color.setHex(0xffdfa0));
    setHeadlights(false);
  }

  oceanMat.uniforms.uSkyTop.value.copy(skyU.uTop.value);
  oceanMat.uniforms.uSkyH.value.copy(skyU.uHorizon.value);
  oceanMat.uniforms.uSunDir.value.copy(skyU.uSunDir.value);
  oceanMat.uniforms.uSunCol.value.copy(skyU.uSunCol.value);

  const hdrKey = currentMood === 'day' ? 'day' : 'sunset';
  if (!hdrCache[hdrKey]) {
    try {
      const tex = await new Promise((res, rej) => rgbeLoader.load(HDR_URLS[hdrKey], res, undefined, rej));
      const env = pmremGen.fromEquirectangular(tex).texture;
      tex.dispose();
      hdrCache[hdrKey] = env;
    } catch {
      hdrCache[hdrKey] = pmremGen.fromScene(new RoomEnvironment(), 0.04).texture;
    }
  }
  scene.environment = hdrCache[hdrKey];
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
    sunLight.shadow.mapSize.set(2048, 2048);
  }
  if (sunLight.shadow.map) { sunLight.shadow.map.dispose(); sunLight.shadow.map = null; }
  renderer.setSize(window.innerWidth, window.innerHeight);
  document.querySelectorAll('[data-qual]').forEach((b) => b.classList.toggle('active', b.dataset.qual === q));
}

// ---------------------------------------------------------------------------
// Web Audio Procedural Supercar Engine + Tire Screech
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

    // Filtered noise for drift tire screech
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
  const gearStep = 50;
  const gear = Math.max(1, Math.min(6, Math.floor(speedKmh / gearStep) + 1));
  const rpmNorm = Math.min(1, ((speedKmh % gearStep) / gearStep) * 0.8 + (speedKmh < 12 ? throttle * 0.25 : 0.2));
  const baseFreq = 58 + rpmNorm * 145 + (boosting ? 35 : 0) + gear * 8;
  engineOsc1.frequency.setTargetAtTime(baseFreq, audioCtx.currentTime, 0.05);
  engineOsc2.frequency.setTargetAtTime(baseFreq * 1.98, audioCtx.currentTime, 0.05);
  engineFilter.frequency.setTargetAtTime(220 + rpmNorm * 950 + (boosting ? 500 : 0), audioCtx.currentTime, 0.06);
  engineGain.gain.setTargetAtTime(0.035 + throttle * 0.055 + (boosting ? 0.03 : 0), audioCtx.currentTime, 0.06);
  const screechVol = drifting && speedKmh > 25 ? Math.min(0.055, (speedKmh - 20) * 0.0006) : 0;
  screechGain.gain.setTargetAtTime(screechVol, audioCtx.currentTime, 0.05);
}

// ---------------------------------------------------------------------------
// Minimap Radar Renderer (10 Hz)
// ---------------------------------------------------------------------------
function renderMinimap(px, pz, yaw) {
  const canvas = $('minimapCanvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const sz = canvas.width;
  const scale = sz / (WORLD_HALF * 2.18);
  const cx = sz / 2, cy = sz / 2;

  ctx.fillStyle = '#0c1118';
  ctx.fillRect(0, 0, sz, sz);
  // Ocean East side
  ctx.fillStyle = '#0b3554';
  ctx.fillRect(cx + (WORLD_HALF - 4) * scale, 0, sz, sz);

  // Roads
  ctx.fillStyle = '#2d323c';
  const rw = ROAD_W * scale;
  ctx.fillRect(cx - rw / 2, cy - RING_POS * scale, rw, RING_POS * 2 * scale);
  ctx.fillRect(cx - RING_POS * scale, cy - rw / 2, RING_POS * 2 * scale, rw);
  ctx.strokeStyle = '#3a404c'; ctx.lineWidth = rw;
  ctx.strokeRect(cx - RING_POS * scale, cy - RING_POS * scale, RING_POS * 2 * scale, RING_POS * 2 * scale);

  // Buildings
  ctx.fillStyle = '#4b5563';
  for (const b of buildingRects) {
    ctx.fillRect(cx + (b.x - b.w / 2) * scale, cy + (b.z - b.d / 2) * scale, Math.max(2, b.w * scale), Math.max(2, b.d * scale));
  }
  // Ramps
  ctx.fillStyle = '#ffd60a';
  for (const r of rampRects) {
    ctx.fillRect(cx + (r.x - r.w / 2) * scale, cy + (r.z - r.d / 2) * scale, Math.max(2, r.w * scale), Math.max(2, r.d * scale));
  }

  // Player arrow
  const mx = cx + px * scale, mz = cy + pz * scale;
  ctx.save();
  ctx.translate(mx, mz);
  ctx.rotate(-yaw);
  ctx.fillStyle = '#ff3b30';
  ctx.beginPath();
  ctx.moveTo(0, -6.5); ctx.lineTo(4.2, 5); ctx.lineTo(0, 2.5); ctx.lineTo(-4.2, 5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

// ---------------------------------------------------------------------------
// Garage & Controls UI Setup
// ---------------------------------------------------------------------------
function setupUI() {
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
  sw.querySelectorAll('.swatch').forEach((btn) => {
    btn.addEventListener('click', () => applyPaintColor(btn.dataset.hex));
  });

  $('btnLoadGlbUrl').addEventListener('click', async () => {
    const u = $('customGlbUrl').value.trim();
    if (!u || !/^https?:\/\//i.test(u)) return showToast('Enter a valid https:// .glb URL');
    try {
      await loadCarModel({ id: 'custom-url', name: 'Custom Online Car', url: u, defaultPaint: currentPaintHex, topSpeed: 310, accel: 76 });
    } catch (e) {
      showToast('Failed to load URL (check CORS / .glb format)');
    }
  });
  $('btnPickGlbFile').addEventListener('click', () => $('customGlbFile').click());
  $('customGlbFile').addEventListener('change', async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const objUrl = URL.createObjectURL(f);
    try {
      await loadCarModel({ id: 'custom-local', name: f.name.replace(/\.(glb|gltf)$/i, ''), url: objUrl, defaultPaint: currentPaintHex, topSpeed: 310, accel: 76 });
    } catch {
      showToast('Could not parse .glb/.gltf file');
    }
    e.target.value = '';
  });

  // Custom 3D Track / Map (.GLB) Loader (e.g. Circuit de Spa-Francorchamps 2009)
  $('btnLoadMapUrl').addEventListener('click', async () => {
    const u = $('customMapUrl').value.trim();
    if (!u || !/^https?:\/\//i.test(u)) return showToast('Enter a valid https:// map .glb URL');
    try {
      await loadCustomMapGlb(u, 'Custom Track');
    } catch (e) {
      showToast('Map load failed (check CORS / .glb format)');
    }
  });
  $('btnPickMapFile').addEventListener('click', () => $('customMapFile').click());
  $('customMapFile').addEventListener('change', async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const objUrl = URL.createObjectURL(f);
    try {
      await loadCustomMapGlb(objUrl, f.name.replace(/\.(glb|gltf)$/i, ''));
    } catch (err) {
      showToast('Could not parse map .glb/.gltf file');
    }
    e.target.value = '';
  });
  $('btnRestoreSector01').addEventListener('click', restoreSector01);

  const openGarage = () => $('garageOverlay').classList.add('open');
  const closeGarage = () => $('garageOverlay').classList.remove('open');
  $('btnOpenGarageStart').addEventListener('click', openGarage);
  $('btnHudGarage').addEventListener('click', openGarage);
  $('btnCloseGarage').addEventListener('click', closeGarage);
  $('garageOverlay').addEventListener('click', (e) => { if (e.target === $('garageOverlay')) closeGarage(); });

  const cycleMood = () => setMood(currentMood === 'sunset' ? 'day' : (currentMood === 'day' ? 'night' : 'sunset'));
  $('btnMoodCycleStart').addEventListener('click', cycleMood);
  $('moodBadge').addEventListener('click', cycleMood);
  document.querySelectorAll('[data-mood]').forEach((b) => b.addEventListener('click', () => setMood(b.dataset.mood)));
  document.querySelectorAll('[data-qual]').forEach((b) => b.addEventListener('click', () => setQuality(b.dataset.qual)));

  $('btnStartDrive').addEventListener('click', () => {
    gameStarted = true;
    camModeIdx = 0;
    $('startOverlay').classList.remove('open');
    $('driveHUD').classList.add('active');
    if (isMobile) $('touchControls').classList.add('active');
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

  // Orbit drag support on showroom / orbit camera
  const wrap = $('canvasWrap');
  wrap.addEventListener('pointerdown', (e) => { isDraggingOrbit = true; lastDragX = e.clientX; lastDragY = e.clientY; });
  window.addEventListener('pointermove', (e) => {
    if (!isDraggingOrbit) return;
    orbitAngle -= (e.clientX - lastDragX) * 0.0065;
    orbitPitch = Math.max(0.08, Math.min(0.68, orbitPitch + (e.clientY - lastDragY) * 0.0045));
    lastDragX = e.clientX; lastDragY = e.clientY;
  });
  window.addEventListener('pointerup', () => { isDraggingOrbit = false; });

  // Mobile touch buttons
  document.querySelectorAll('.t-btn[data-t]').forEach((btn) => {
    const k = btn.dataset.t;
    const on = (e) => { e.preventDefault(); touch[k] = true; btn.classList.add('pressed'); ensureAudio(); };
    const off = (e) => { e.preventDefault(); touch[k] = false; btn.classList.remove('pressed'); };
    btn.addEventListener('touchstart', on, { passive: false });
    btn.addEventListener('touchend', off, { passive: false });
    btn.addEventListener('touchcancel', off, { passive: false });
    btn.addEventListener('mousedown', on);
    btn.addEventListener('mouseup', off);
    btn.addEventListener('mouseleave', off);
  });
}

// ---------------------------------------------------------------------------
// Main Physics & Render Loop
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

  // Inputs
  const gas = gameStarted && (keys['KeyW'] || keys['ArrowUp'] || touch.gas);
  const brake = gameStarted && (keys['KeyS'] || keys['ArrowDown'] || touch.brake);
  const left = gameStarted && (keys['KeyA'] || keys['ArrowLeft'] || touch.left);
  const right = gameStarted && (keys['KeyD'] || keys['ArrowRight'] || touch.right);
  const handbrake = gameStarted && (keys['Space'] || touch.handbrake);
  const wantsNitro = gameStarted && (keys['ShiftLeft'] || keys['ShiftRight'] || touch.nitro) && gas && nitroAmount > 0.04;

  if (wantsNitro) nitroAmount = Math.max(0, nitroAmount - dt * 0.28);
  else nitroAmount = Math.min(1, nitroAmount + dt * 0.14);

  const steerInput = (left ? 1 : 0) - (right ? 1 : 0);
  currentSteerVis += (steerInput * 0.48 - currentSteerVis) * Math.min(1, dt * 10);

  let carPos = carRoot.position;
  let carYaw = 0;

  if (rapierReady && world && chassisBody && vehicleController) {
    // Negate because Rapier forward axis +Z opposes Ferrari -Z nose direction
    const rawSpeedMs = vehicleController.currentVehicleSpeed();
    const speedMs = -rawSpeedMs;
    const speedKmh = Math.abs(speedMs) * 3.6;
    currentSpeedKmh = speedKmh;

    const maxSteer = Math.max(0.18, 0.56 - speedKmh * 0.0014);
    const steerAngle = steerInput * maxSteer;
    vehicleController.setWheelSteering(0, steerAngle);
    vehicleController.setWheelSteering(1, steerAngle);

    const maxSpd = currentCarDef.topSpeed || 295;
    const baseForce = (currentCarDef.accel || 68) * 185;
    const boostMult = wantsNitro ? 1.85 : 1.0;

    let engineForce = 0;
    if (gas && speedKmh < (wantsNitro ? maxSpd + 65 : maxSpd)) engineForce = -baseForce * boostMult;
    else if (brake && speedMs < 2.0) engineForce = baseForce * 0.55;

    const brakeForce = (brake && speedMs > 2.0) ? 420 : (handbrake ? 520 : 0);
    // AWD power distribution (biased rear)
    vehicleController.setWheelEngineForce(0, engineForce * 0.35);
    vehicleController.setWheelEngineForce(1, engineForce * 0.35);
    vehicleController.setWheelEngineForce(2, engineForce * 0.65);
    vehicleController.setWheelEngineForce(3, engineForce * 0.65);
    vehicleController.setWheelBrake(0, handbrake ? 0 : brakeForce * 0.6);
    vehicleController.setWheelBrake(1, handbrake ? 0 : brakeForce * 0.6);
    vehicleController.setWheelBrake(2, brakeForce);
    vehicleController.setWheelBrake(3, brakeForce);

    // Lower rear grip smoothly while handbraking for buttery drifts
    vehicleController.setWheelFrictionSlip(2, handbrake ? 1.15 : 2.45);
    vehicleController.setWheelFrictionSlip(3, handbrake ? 1.15 : 2.45);

    vehicleController.updateVehicle(dt);
    world.timestep = dt;
    world.step();

    const t = chassisBody.translation();
    const r = chassisBody.rotation();
    carRoot.position.set(t.x, t.y, t.z);
    carRoot.quaternion.set(r.x, r.y, r.z, r.w);
    carPos = carRoot.position;

    const euler = new THREE.Euler().setFromQuaternion(carRoot.quaternion, 'YXZ');
    carYaw = euler.y;
    wheelSpinAngle -= speedMs * dt * 2.8;

    // Update dynamic props from WASM
    for (const dp of dynamicProps) {
      const pt = dp.body.translation();
      const pr = dp.body.rotation();
      dp.mesh.position.set(pt.x, pt.y, pt.z);
      dp.mesh.quaternion.set(pr.x, pr.y, pr.z, pr.w);
    }

    // Drift smoke behind rear wheels
    if ((handbrake || (Math.abs(steerInput) > 0.5 && speedKmh > 75)) && speedKmh > 22 && Math.random() < 0.72) {
      const pL = new THREE.Vector3(-0.85, 0.14, 1.35).applyMatrix4(carRoot.matrixWorld);
      const pR = new THREE.Vector3( 0.85, 0.14, 1.35).applyMatrix4(carRoot.matrixWorld);
      spawnSmoke(pL); spawnSmoke(pR);
    }
  } else {
    // Clean kinematic fallback
    const accel = (gas ? (wantsNitro ? 36 : 22) : 0) - (brake ? 26 : 0);
    fbState.speed = Math.max(-22, Math.min(72, fbState.speed + accel * dt));
    fbState.speed *= Math.pow(handbrake ? 0.35 : 0.78, dt);
    fbState.yaw += steerInput * Math.min(1, Math.abs(fbState.speed) * 0.08) * 1.9 * dt * (fbState.speed >= 0 ? 1 : -1);
    fbState.x -= Math.sin(fbState.yaw) * fbState.speed * dt;
    fbState.z -= Math.cos(fbState.yaw) * fbState.speed * dt;
    fbState.x = Math.max(-WORLD_HALF + 6, Math.min(WORLD_HALF - 10, fbState.x));
    fbState.z = Math.max(-WORLD_HALF + 6, Math.min(WORLD_HALF - 6, fbState.z));
    carRoot.position.set(fbState.x, fbState.y, fbState.z);
    carRoot.rotation.set(0, fbState.yaw, 0);
    carYaw = fbState.yaw;
    currentSpeedKmh = Math.abs(fbState.speed) * 3.6;
    wheelSpinAngle -= fbState.speed * dt * 2.8;
  }

  // Spin & steer visual wheels
  for (const w of carWheelNodes) {
    if (w.isFerrari) {
      w.obj.rotation.order = 'YXZ';
      w.obj.rotation.x = wheelSpinAngle;
      w.obj.rotation.y = w.isFront ? currentSteerVis : 0;
    } else {
      w.obj.rotation.x = wheelSpinAngle;
    }
  }

  // Dynamic Brake Lights & Nitro Exhaust Cones
  const braking = brake || handbrake;
  for (const bm of brakeLightMats) {
    if ('emissiveIntensity' in bm) bm.emissiveIntensity = braking ? 2.8 : (headlightsOn ? 0.9 : 0.3);
  }
  if (nitroFlameL && nitroFlameR) {
    const fOp = wantsNitro ? (0.72 + Math.random() * 0.25) : 0;
    nitroFlameL.material.opacity = fOp;
    nitroFlameR.material.opacity = fOp;
    const sc = wantsNitro ? (0.85 + Math.random() * 0.4) : 0.5;
    nitroFlameL.scale.set(1, 1, sc); nitroFlameR.scale.set(1, 1, sc);
  }

  // Keep sky & sun shadow box tracking car smoothly
  if (skyDome) skyDome.position.set(carPos.x, 0, carPos.z);
  if (oceanMat) oceanMat.uniforms.uTime.value = now * 0.001;
  if (sunLight) {
    const dir = currentMood === 'day' ? [55, 110, -70] : (currentMood === 'night' ? [-40, 65, -75] : [82, 34, -92]);
    sunLight.position.set(carPos.x + dir[0], dir[1], carPos.z + dir[2]);
    sunLight.target.position.set(carPos.x, 0, carPos.z);
    sunLight.target.updateMatrixWorld();
  }

  // Smooth Camera Rig
  if (!gameStarted || camModeIdx === 3) {
    if (!isDraggingOrbit && !gameStarted) orbitAngle += dt * 0.14;
    const dist = gameStarted ? orbitDist : 6.4;
    const cx = carPos.x + Math.sin(orbitAngle) * Math.cos(orbitPitch) * dist;
    const cy = carPos.y + Math.sin(orbitPitch) * dist + 0.55;
    const cz = carPos.z + Math.cos(orbitAngle) * Math.cos(orbitPitch) * dist;
    camera.position.lerp(new THREE.Vector3(cx, cy, cz), Math.min(1, dt * 6));
    camera.lookAt(carPos.x, carPos.y + 0.85, carPos.z);
  } else if (camModeIdx === 2) {
    // Hood / Bumper Cam
    const hoodPos = new THREE.Vector3(0, 1.18, -1.05).applyMatrix4(carRoot.matrixWorld);
    const lookTgt = new THREE.Vector3(0, 0.95, -24).applyMatrix4(carRoot.matrixWorld);
    camera.position.copy(hoodPos);
    camera.lookAt(lookTgt);
  } else {
    // Chase Cam / Far Cinematic
    const backDist = camModeIdx === 1 ? 10.6 : 6.8 + (currentSpeedKmh / 290) * 1.4;
    const height = camModeIdx === 1 ? 4.2 : 2.65;
    const desired = new THREE.Vector3(0, height, backDist).applyMatrix4(carRoot.matrixWorld);
    if (desired.y < 1.1) desired.y = 1.1;
    const targetLook = new THREE.Vector3(0, 1.05, -4.5).applyMatrix4(carRoot.matrixWorld);
    camSmoothPos.lerp(desired, Math.min(1, dt * 7.5));
    camSmoothLook.lerp(targetLook, Math.min(1, dt * 11));
    camera.position.copy(camSmoothPos);
    camera.lookAt(camSmoothLook);
  }

  // Speed-linked FOV boost
  const targetFov = gameStarted ? (56 + Math.min(18, currentSpeedKmh * 0.055) + (wantsNitro ? 8 : 0)) : 46;
  if (Math.abs(targetFov - camera.fov) > 0.05) {
    camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 6);
    camera.updateProjectionMatrix();
  }

  updateSmoke(dt);
  updateAudio(currentSpeedKmh, gas ? 1 : 0, handbrake || (Math.abs(steerInput) > 0.5 && currentSpeedKmh > 75), wantsNitro);

  // HUD Readouts
  if (gameStarted) {
    const spd = Math.round(currentSpeedKmh);
    $('speedVal').textContent = spd;
    const gear = spd < 2 ? 'N' : (brake && !gas && spd < 45 ? 'R' : String(Math.max(1, Math.min(6, Math.floor(spd / 48) + 1))));
    $('gearVal').textContent = gear;
    const rpm = Math.min(100, Math.max(8, ((spd % 48) / 48) * 88 + (gas ? 18 : 6)));
    $('rpmFill').style.width = `${rpm}%`;
    $('nitroFill').style.width = `${Math.round(nitroAmount * 100)}%`;
    $('nitroPct').textContent = `${Math.round(nitroAmount * 100)}%`;
    minimapTimer += dt;
    if (minimapTimer >= 0.1) { minimapTimer = 0; renderMinimap(carPos.x, carPos.z, carYaw); }
  }

  renderer.render(scene, camera);
}

// ---------------------------------------------------------------------------
// Boot Sequence
// ---------------------------------------------------------------------------
async function boot() {
  setLoadProgress(12, 'Creating WebGL2 PBR Renderer...');
  renderer = new THREE.WebGLRenderer({ antialias: !isMobile, powerPreference: 'high-performance' });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.25 : 1.75));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  $('canvasWrap').appendChild(renderer.domElement);

  scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0xc98468, 0.0026);
  camera = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 0.25, 950);
  pmremGen = new THREE.PMREMGenerator(renderer);
  pmremGen.compileEquirectangularShader();

  sunLight = new THREE.DirectionalLight(0xffbe88, 2.15);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(isMobile ? 1024 : 2048, isMobile ? 1024 : 2048);
  sunLight.shadow.camera.near = 10; sunLight.shadow.camera.far = 260;
  sunLight.shadow.camera.left = -48; sunLight.shadow.camera.right = 48;
  sunLight.shadow.camera.top = 48; sunLight.shadow.camera.bottom = -48;
  sunLight.shadow.bias = -0.0004;
  sunLight.shadow.normalBias = 0.03;
  scene.add(sunLight, sunLight.target);

  hemiLight = new THREE.HemisphereLight(0xffb485, 0x2a2433, 0.68);
  scene.add(hemiLight);

  // Setup GLTF + Draco WASM Decoder + HDR Loader
  gltfLoader = new GLTFLoader();
  const dracoLoader = new DRACOLoader();
  dracoLoader.setDecoderPath('https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/libs/draco/gltf/');
  gltfLoader.setDRACOLoader(dracoLoader);
  rgbeLoader = new RGBELoader();

  setLoadProgress(28, 'Booting Rapier3D Rust → WASM Physics...');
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

  setLoadProgress(48, 'Building NistoEra Sector 01...');
  buildSkyAndOcean();
  const sectorStartIdx = scene.children.length;
  activeStaticBodies = [];
  buildWorldSector01();
  sector01Objects = scene.children.slice(sectorStartIdx);
  sector01Bodies = activeStaticBodies.slice();
  initSmokePool();
  scene.add(carRoot);
  attachCarEffects();
  buildVehiclePhysics();

  setLoadProgress(68, 'Loading HDR Reflections...');
  await setMood('sunset');

  setLoadProgress(84, 'Streaming Ferrari 458 Italia (.GLB)...');
  try {
    await loadCarModel(CAR_CATALOG[0]);
  } catch (err) {
    console.warn('Primary car load fallback:', err);
    // Clean geometric supercar silhouette fallback so game always runs
    const fb = new THREE.Mesh(
      new THREE.BoxGeometry(1.9, 0.9, 4.3),
      new THREE.MeshPhysicalMaterial({ color: 0xd91616, metalness: 0.9, roughness: 0.2, clearcoat: 1 })
    );
    fb.position.y = 0.55;
    carRoot.add(fb);
  }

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
  }, 260);

  lastT = performance.now();
  requestAnimationFrame(animate);
}

boot().catch((err) => {
  console.error('NistoEra boot error:', err);
  setLoadProgress(100, 'Error: ' + err.message);
});
