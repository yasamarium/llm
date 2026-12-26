// nistoera/data.js — Complete Catalogs: Maps, Cars, Traffic, Paints, Tuning, Weather & Radio

export const CITY_HALF = 360;      // Massive 720m x 720m multi-district open world
export const HIGHWAY_RING = 232;   // Outer coastal expressway loop centerline
export const AVE_POS = 112;        // Inner avenue grid lines
export const ROAD_W = 16;          // Multi-lane avenue width
export const HWY_W = 20;           // 4-lane expressway width
export const SIDEWALK_W = 3.6;

export const F1_CDN = 'https://cdn.jsdelivr.net/gh/Makakashan/F1TrackViewer@main/public';
export const PROPS_CDN = 'https://cdn.jsdelivr.net/gh/kayquer/race-track-street-props-low-poly-3d@main/models';
export const KENNEY_CARS_CDN = 'https://cdn.jsdelivr.net/gh/CagriCatik/RaceTrack@main/assets/kenney_car-kit/Models/GLB%20format';
export const KENNEY_CITY_CDN = 'https://cdn.jsdelivr.net/gh/CagriCatik/RaceTrack@main/assets/kenney_city-kit/Models';
export const RACETRACK_CAR_URL = 'https://cdn.jsdelivr.net/gh/CagriCatik/RaceTrack@main/assets/car.glb';
export const PMNDRS_TRACK_URL = 'https://cdn.jsdelivr.net/gh/pmndrs/racing-game@main/public/models/track-draco.glb';

export const HDR_URLS = {
  day: 'https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/kloofendal_48d_partly_cloudy_puresky_1k.hdr',
  sunset: 'https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/venice_sunset_1k.hdr',
  night: 'https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/shanghai_bund_1k.hdr',
  storm: 'https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/kloofendal_48d_partly_cloudy_puresky_1k.hdr',
  fallbackDay: 'https://cdn.jsdelivr.net/gh/mrdoob/three.js@r160/examples/textures/equirectangular/royal_esplanade_1k.hdr',
  fallbackSunset: 'https://cdn.jsdelivr.net/gh/mrdoob/three.js@r160/examples/textures/equirectangular/venice_sunset_1k.hdr',
};

export const PBR_TEX_URLS = {
  asphaltDiff: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/asphalt_04/asphalt_04_diff_1k.jpg',
  asphaltNor: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/asphalt_04/asphalt_04_nor_gl_1k.jpg',
  asphaltRough: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/asphalt_04/asphalt_04_rough_1k.jpg',
  gravelDiff: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/gravel_road/gravel_road_diff_1k.jpg',
  grassDiff: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/sparse_grass/sparse_grass_diff_1k.jpg',
  grassNor: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/sparse_grass/sparse_grass_nor_gl_1k.jpg',
  grassRough: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/sparse_grass/sparse_grass_rough_1k.jpg',
  concreteDiff: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/concrete_wall_004/concrete_wall_004_diff_1k.jpg',
  concreteNor: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/concrete_wall_004/concrete_wall_004_nor_gl_1k.jpg',
  concreteRough: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/concrete_wall_004/concrete_wall_004_rough_1k.jpg',
  woodDiff: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/wood_planks/wood_planks_diff_1k.jpg',
  woodNor: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/wood_planks/wood_planks_nor_gl_1k.jpg',
};

export const MAP_CATALOG = [
  { id: 'los-bay', name: 'Los Bay City', meta: 'Open World • Traffic • Bridge • Hills', type: 'city', badge: 'OPEN WORLD' },
  { id: 'be-1925', name: 'Spa-Francorchamps', meta: '7.0 km • Real Elevation • F1', type: 'f1', defaultWidth: 15, treeColor: 0x26542d, water: false, samples: 400, hasWidths: true, badge: 'CIRCUIT' },
  { id: 'mc-1929', name: 'Monaco GP', meta: '3.3 km • Harbor Street • F1', type: 'f1', defaultWidth: 12.5, treeColor: 0x326939, water: true, samples: 340, hasWidths: false, badge: 'STREET' },
  { id: 'it-1922', name: 'Monza GP', meta: '5.8 km • High-Speed • F1', type: 'f1', defaultWidth: 15, treeColor: 0x2d6130, water: false, samples: 360, hasWidths: true, badge: 'CIRCUIT' },
  { id: 'jp-1962', name: 'Suzuka Circuit', meta: '5.8 km • Technical • F1', type: 'f1', defaultWidth: 14, treeColor: 0x285732, water: false, samples: 380, hasWidths: true, badge: 'CIRCUIT' },
  { id: 'gb-1948', name: 'Silverstone GP', meta: '5.9 km • Fast Sweeps • F1', type: 'f1', defaultWidth: 16, treeColor: 0x3b6932, water: false, samples: 360, hasWidths: true, badge: 'CIRCUIT' },
  { id: 'alpine-glb', name: 'Canyon Bridge', meta: '606 KB • 3D .GLB Track', type: 'glb', url: PMNDRS_TRACK_URL, badge: '3D MESH' },
];

export const LOCAL_MODELS = {
  apexGt53: '/nistoera/models/apex_gt53.glb',
  streetLamp: '/nistoera/models/street_lamp_hq.glb',
  palm: '/nistoera/models/palm_hq.glb',
  oak: '/nistoera/models/oak_hq.glb',
  startGantry: '/nistoera/models/start_gantry_hq.glb',
  jerseyBarrier: '/nistoera/models/jersey_barrier_hq.glb',
};

export const CAR_CATALOG = [
  {
    id: 'apex-gt53',
    name: 'NistoEra GT-53 Apex',
    meta: 'V10 Twin-Turbo • 532 KB • Blender 5.3 PBR',
    tag: 'BLENDER 5.3',
    url: LOCAL_MODELS.apexGt53,
    fallbackUrl: 'https://cdn.jsdelivr.net/gh/mrdoob/three.js@r160/examples/models/gltf/ferrari.glb',
    defaultPaint: '#b80f18',
    topSpeed: 352, accel: 94, grip: 1.14, mass: 1360,
    enginePitch: 1.24, cost: 0,
  },
  {
    id: 'ferrari-458',
    name: 'Ferrari 458 Italia',
    meta: 'V8 • 1.68 MB • Draco PBR',
    tag: 'SUPERCAR',
    url: 'https://cdn.jsdelivr.net/gh/mrdoob/three.js@r160/examples/models/gltf/ferrari.glb',
    fallbackUrl: 'https://threejs.org/examples/models/gltf/ferrari.glb',
    defaultPaint: '#d91616',
    topSpeed: 315, accel: 80, grip: 1.0, mass: 1420,
    enginePitch: 1.05, cost: 0,
  },
  {
    id: 'concept-gt',
    name: 'Hyper Concept GT',
    meta: 'Electric AWD • Khronos PBR',
    tag: 'HYPERCAR',
    url: 'https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/CarConcept/glTF-Binary/CarConcept.glb',
    defaultPaint: '#f2f4f8',
    topSpeed: 345, accel: 92, grip: 1.08, mass: 1480,
    enginePitch: 1.35, cost: 0,
  },
  {
    id: 'gt-coupe',
    name: 'Apex GT Coupe',
    meta: 'Twin-Turbo V6 • Street Spec',
    tag: 'GT SPORT',
    url: RACETRACK_CAR_URL,
    defaultPaint: '#00a8ff',
    topSpeed: 300, accel: 76, grip: 1.02, mass: 1380,
    enginePitch: 0.92, cost: 0,
  },
  {
    id: 'coupe-classic',
    name: 'Classic Coupe GT',
    meta: 'Clearcoat Showpiece • PBR',
    tag: 'CLASSIC',
    url: 'https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/ToyCar/glTF-Binary/ToyCar.glb',
    defaultPaint: '#f5b700',
    topSpeed: 270, accel: 66, grip: 0.96, mass: 1340,
    enginePitch: 0.85, cost: 0,
  },
  {
    id: 'formula-pro',
    name: 'Nisto Formula R1',
    meta: 'Open-Wheel • Ultra Light CC0',
    tag: 'RACE',
    url: `${KENNEY_CARS_CDN}/race.glb`,
    defaultPaint: '#ff3b30',
    topSpeed: 360, accel: 100, grip: 1.25, mass: 1120,
    enginePitch: 1.48, cost: 2500,
  },
  {
    id: 'cyber-racer',
    name: 'Future Proto-X',
    meta: 'Aero Prototype • Light CC0',
    tag: 'PROTO',
    url: `${KENNEY_CARS_CDN}/race-future.glb`,
    defaultPaint: '#8ef01a',
    topSpeed: 355, accel: 96, grip: 1.22, mass: 1180,
    enginePitch: 1.42, cost: 4000,
  },
  {
    id: 'police-interceptor',
    name: 'LSPD Interceptor',
    meta: 'V8 Patrol Cruiser • CC0',
    tag: 'POLICE',
    url: `${KENNEY_CARS_CDN}/police.glb`,
    defaultPaint: '#1b2230',
    topSpeed: 295, accel: 78, grip: 1.0, mass: 1580,
    enginePitch: 0.82, cost: 1500,
  },
  {
    id: 'sedan-sports',
    name: 'Velocity RS Sedan',
    meta: 'Tuned Street Drift • CC0',
    tag: 'DRIFT',
    url: `${KENNEY_CARS_CDN}/sedan-sports.glb`,
    defaultPaint: '#ff6b00',
    topSpeed: 290, accel: 75, grip: 0.90, mass: 1450,
    enginePitch: 0.95, cost: 0,
  },
  {
    id: 'suv-luxury',
    name: 'Vanguard LX SUV',
    meta: 'Off-Road AWD • High Torque',
    tag: 'SUV',
    url: `${KENNEY_CARS_CDN}/suv-luxury.glb`,
    defaultPaint: '#2c3e50',
    topSpeed: 255, accel: 70, grip: 1.12, mass: 1920,
    enginePitch: 0.68, cost: 1000,
  },
  {
    id: 'hatch-turbo',
    name: 'Kaze Hot Hatch',
    meta: 'Rally Turbo • Light CC0',
    tag: 'DRIFT',
    url: `${KENNEY_CARS_CDN}/hatchback-sports.glb`,
    defaultPaint: '#00c7ff',
    topSpeed: 295, accel: 82, grip: 1.05, mass: 1260,
    enginePitch: 1.18, cost: 0,
  },
  {
    id: 'taxi-drift',
    name: 'Metro Drift Taxi',
    meta: 'Street RWD • Yellow Cab CC0',
    tag: 'TAXI',
    url: `${KENNEY_CARS_CDN}/taxi.glb`,
    defaultPaint: '#f5b700',
    topSpeed: 280, accel: 74, grip: 0.92, mass: 1520,
    enginePitch: 0.88, cost: 0,
  },
  {
    id: 'brawler-suv',
    name: 'Apex Trail 4x4',
    meta: 'Heavy AWD • All-Terrain CC0',
    tag: 'SUV',
    url: `${KENNEY_CARS_CDN}/suv.glb`,
    defaultPaint: '#059669',
    topSpeed: 245, accel: 68, grip: 1.15, mass: 2050,
    enginePitch: 0.64, cost: 800,
  },
  {
    id: 'ambulance-gt',
    name: 'Rescue Turbo EMS',
    meta: 'Heavy Van • High Mass Ram',
    tag: 'EMS',
    url: `${KENNEY_CARS_CDN}/ambulance.glb`,
    defaultPaint: '#f2f4f8',
    topSpeed: 240, accel: 65, grip: 0.98, mass: 2250,
    enginePitch: 0.62, cost: 1200,
  },
  {
    id: 'firetruck-heavy',
    name: 'Titan Fire Engine',
    meta: 'Heavy Rig • Traffic Plow',
    tag: 'HEAVY',
    url: `${KENNEY_CARS_CDN}/firetruck.glb`,
    defaultPaint: '#d91616',
    topSpeed: 215, accel: 60, grip: 1.0, mass: 2800,
    enginePitch: 0.52, cost: 2000,
  },
  {
    id: 'heavy-hauler',
    name: 'Bay Hauler Truck',
    meta: 'Cargo Hauler • Heavy CC0',
    tag: 'TRUCK',
    url: `${KENNEY_CARS_CDN}/truck.glb`,
    defaultPaint: '#4a5568',
    topSpeed: 228, accel: 62, grip: 0.96, mass: 2550,
    enginePitch: 0.56, cost: 1500,
  },
];

export const TRAFFIC_MODELS = [
  'sedan.glb', 'sedan-sports.glb', 'suv.glb', 'suv-luxury.glb',
  'taxi.glb', 'police.glb', 'hatchback-sports.glb', 'van.glb',
  'delivery.glb', 'ambulance.glb', 'truck.glb',
];

export const PAINT_SWATCHES = [
  { name: 'Rosso Corsa', hex: '#d91616' },
  { name: 'Pearl White', hex: '#f2f4f8' },
  { name: 'Obsidian', hex: '#14161c' },
  { name: 'Miami Cyan', hex: '#00c7ff' },
  { name: 'Acid Lime', hex: '#8ef01a' },
  { name: 'Solar Gold', hex: '#f5b700' },
  { name: 'Royal Blue', hex: '#1d4ed8' },
  { name: 'Papaya Orange', hex: '#ff6b00' },
  { name: 'Midnight Violet', hex: '#7c3aed' },
  { name: 'Stealth Slate', hex: '#4a5568' },
  { name: 'Emerald Metallic', hex: '#059669' },
  { name: 'Rose Titanium', hex: '#e11d48' },
];

export const PAINT_FINISHES = [
  { id: 'gloss', label: 'Gloss Clearcoat', metalness: 0.92, roughness: 0.14, clearcoat: 1.0, ccRough: 0.02 },
  { id: 'matte', label: 'Stealth Matte', metalness: 0.35, roughness: 0.68, clearcoat: 0.08, ccRough: 0.65 },
  { id: 'chrome', label: 'Mirror Chrome', metalness: 1.0, roughness: 0.04, clearcoat: 1.0, ccRough: 0.01 },
  { id: 'pearl', label: 'Liquid Pearl', metalness: 0.78, roughness: 0.22, clearcoat: 1.0, ccRough: 0.04 },
];

export const WEATHER_MODES = [
  { id: 'day', label: 'Daylight' },
  { id: 'sunset', label: 'Golden Sunset' },
  { id: 'night', label: 'Midnight Neon' },
  { id: 'storm', label: 'Rain Storm' },
  { id: 'fog', label: 'Coastal Fog' },
  { id: 'haze', label: 'Golden Haze' },
];

export const RADIO_STATIONS = [
  { id: 'off', label: 'Radio Off', bpm: 0 },
  { id: 'synthwave', label: 'Vice Synthwave', bpm: 108 },
  { id: 'cruise', label: 'Midnight Lo-Fi', bpm: 84 },
  { id: 'turbo', label: 'Turbo Bassline', bpm: 128 },
];

export const GAME_MODES = [
  { id: 'freeroam', label: 'Free Roam' },
  { id: 'race', label: 'AI Race (4 Cars)' },
  { id: 'timetrial', label: 'Checkpoint Run' },
];

export const TUNING_ITEMS = [
  { id: 'engine', label: 'Engine Stage', max: 3, costPerLv: 800, desc: '+14% acceleration & top speed per level' },
  { id: 'turbo', label: 'Nitro Boost', max: 3, costPerLv: 650, desc: '+20% boost capacity & recharge speed' },
  { id: 'tires', label: 'Racing Tires', max: 3, costPerLv: 600, desc: '+12% cornering lateral grip' },
  { id: 'brakes', label: 'Carbon Brakes', max: 3, costPerLv: 500, desc: '+18% stopping power' },
];

export const SPEED_TRAPS = [
  { x: 0, z: -158, rotY: 0, targetKmh: 180, label: 'NORTH HWY TRAP' },
  { x: HIGHWAY_RING, z: 0, rotY: 0, targetKmh: 200, label: 'COASTAL EXPRESS' },
  { x: -HIGHWAY_RING, z: -40, rotY: 0, targetKmh: 190, label: 'WEST BAY TRAP' },
  { x: 60, z: HIGHWAY_RING, rotY: Math.PI / 2, targetKmh: 185, label: 'SOUTH LOOP TRAP' },
];

export const CITY_CHECKPOINTS = [
  { x: 0, z: -AVE_POS, label: 'Downtown Plaza' },
  { x: AVE_POS, z: -HIGHWAY_RING, label: 'Harbor Bridge N' },
  { x: HIGHWAY_RING, z: 0, label: 'Ocean Drive Pier' },
  { x: HIGHWAY_RING, z: HIGHWAY_RING, label: 'South Marina' },
  { x: -AVE_POS, z: HIGHWAY_RING, label: 'Stunt Park Entry' },
  { x: -HIGHWAY_RING, z: 0, label: 'Industrial Loop' },
  { x: -HIGHWAY_RING, z: -HIGHWAY_RING, label: 'Hillside Overlook' },
  { x: 0, z: 0, label: 'City Center Finish' },
];

export const CAM_MODES = ['Chase Cam', 'Far Cinematic', 'Hood Cam', 'Bumper Cam', 'Orbit Showroom'];

export const DEFAULT_SAVE = {
  cash: 1500,
  bestDrift: 0,
  topSpeedKmh: 0,
  unlockedCars: ['apex-gt53', 'ferrari-458', 'concept-gt', 'gt-coupe', 'coupe-classic', 'sedan-sports'],
  tuning: { engine: 0, turbo: 0, tires: 0, brakes: 0 },
  bestLaps: {},
};

export function loadProgress() {
  try {
    const raw = localStorage.getItem('nistoera_save_v2');
    if (!raw) return structuredClone(DEFAULT_SAVE);
    const parsed = JSON.parse(raw);
    return {
      ...structuredClone(DEFAULT_SAVE),
      ...parsed,
      tuning: { ...DEFAULT_SAVE.tuning, ...(parsed.tuning || {}) },
      unlockedCars: Array.isArray(parsed.unlockedCars) ? parsed.unlockedCars : [...DEFAULT_SAVE.unlockedCars],
      bestLaps: parsed.bestLaps || {},
    };
  } catch {
    return structuredClone(DEFAULT_SAVE);
  }
}

export function saveProgress(state) {
  try { localStorage.setItem('nistoera_save_v2', JSON.stringify(state)); } catch {}
}
