// nistoera/city.js — Los Bay City: 720m x 720m GTA-Style Multi-District Coastal Open World
import * as THREE from 'three';
import {
  CITY_HALF, HIGHWAY_RING, AVE_POS, ROAD_W, HWY_W, SIDEWALK_W,
  PROPS_CDN, KENNEY_CITY_CDN, LOCAL_MODELS, SPEED_TRAPS,
} from './data.js';
import { applyWorldBoxUVs } from './textures.js';
import { buildLosBayLandmarks } from './landmarks.js';

function makeBayHeightSampler() {
  const flatLimit = HIGHWAY_RING + 42;
  return (x, z) => {
    // East Bay water channel (runs N-S on East side)
    if (x > CITY_HALF - 46) {
      const t = THREE.MathUtils.clamp((x - (CITY_HALF - 46)) / 36, 0, 1);
      return THREE.MathUtils.lerp(0, -4.5, t);
    }
    // Flat cleared zones for Bay Airport (West) & Container Dockyard (South)
    if (x >= -428 && x <= -255 && z >= -265 && z <= 250) return 0;
    if (x >= -58 && x <= 212 && z >= 246 && z <= 392) return 0;
    const maxAbs = Math.max(Math.abs(x), Math.abs(z));
    if (maxAbs <= flatLimit) return 0;
    const blend = THREE.MathUtils.smoothstep(maxAbs, flatLimit, flatLimit + 95);
    const rolling =
      Math.sin(x * 0.011) * Math.cos(z * 0.010) * 28 +
      Math.sin((x + z) * 0.018) * 9 +
      Math.cos((x - z) * 0.008) * 14 +
      16;
    return Math.max(0, rolling) * blend;
  };
}

function buildTrafficLightRig(group, x, z, rotY, phaseGroup) {
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x2a2f38, roughness: 0.55, metalness: 0.65 });
  const housingMat = new THREE.MeshStandardMaterial({ color: 0x15181e, roughness: 0.5, metalness: 0.4 });
  const rig = new THREE.Group();
  rig.position.set(x, 0, z);
  rig.rotation.y = rotY;

  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.20, 6.4, 8), poleMat);
  pole.position.set(0, 3.2, 0);
  rig.add(pole);

  const arm = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.16, 0.16), poleMat);
  arm.position.set(-2.3, 6.1, 0);
  rig.add(arm);

  const box = new THREE.Mesh(new THREE.BoxGeometry(0.68, 1.85, 0.48), housingMat);
  box.position.set(-3.6, 5.75, 0);
  rig.add(box);

  const mkBulb = (dy, col) => {
    const m = new THREE.MeshBasicMaterial({ color: col });
    const s = new THREE.Mesh(new THREE.CircleGeometry(0.19, 10), m);
    s.position.set(-3.6, 5.75 + dy, 0.25);
    rig.add(s);
    const sb = s.clone();
    sb.position.z = -0.25;
    sb.rotation.y = Math.PI;
    rig.add(sb);
    return m;
  };
  const red = mkBulb(0.54, 0x3a0e0e);
  const yel = mkBulb(0, 0x3a3008);
  const grn = mkBulb(-0.54, 0x0b3a16);
  group.add(rig);

  return {
    x, z, rotY, phaseGroup, red, yel, grn, state: phaseGroup === 0 ? 'green' : 'red',
  };
}

function buildYacht(x, z, rotY, hullCol = 0xf4f6f9) {
  const g = new THREE.Group();
  g.position.set(x, -1.0, z);
  g.rotation.y = rotY;

  const hull = new THREE.Mesh(
    new THREE.BoxGeometry(4.8, 2.1, 14.5),
    new THREE.MeshStandardMaterial({ color: hullCol, roughness: 0.25, metalness: 0.2 })
  );
  hull.position.y = 0.6;
  g.add(hull);

  const bow = new THREE.Mesh(
    new THREE.ConeGeometry(3.4, 5.6, 4),
    new THREE.MeshStandardMaterial({ color: hullCol, roughness: 0.25, metalness: 0.2 })
  );
  bow.rotation.x = Math.PI / 2;
  bow.rotation.y = Math.PI / 4;
  bow.scale.set(1, 1, 0.62);
  bow.position.set(0, 0.75, 9.8);
  g.add(bow);

  const stripe = new THREE.Mesh(
    new THREE.BoxGeometry(4.92, 0.32, 14.0),
    new THREE.MeshStandardMaterial({ color: 0x0a84ff, roughness: 0.3 })
  );
  stripe.position.y = 0.9;
  g.add(stripe);

  const cabin = new THREE.Mesh(
    new THREE.BoxGeometry(3.6, 2.0, 7.6),
    new THREE.MeshStandardMaterial({ color: 0xeef1f5, roughness: 0.22 })
  );
  cabin.position.set(0, 2.55, -0.8);
  g.add(cabin);

  const glass = new THREE.Mesh(
    new THREE.BoxGeometry(3.7, 0.85, 6.2),
    new THREE.MeshStandardMaterial({ color: 0x162436, roughness: 0.08, metalness: 0.9 })
  );
  glass.position.set(0, 2.75, -0.4);
  g.add(glass);

  const mast = new THREE.Mesh(
    new THREE.CylinderGeometry(0.1, 0.16, 4.2, 6),
    new THREE.MeshStandardMaterial({ color: 0xd1d5db, metalness: 0.8, roughness: 0.25 })
  );
  mast.position.set(0, 5.2, -1.5);
  g.add(mast);

  return g;
}

function buildSteelBridge(group, xCenter, zPos, width, len, concreteMat, steelMat, asphaltMat, addStaticBox) {
  const bGroup = new THREE.Group();
  bGroup.position.set(xCenter, 0, zPos);

  // Elevated roadway deck flush with city asphalt (top y = +0.10!)
  const deck = new THREE.Mesh(new THREE.BoxGeometry(len, 1.2, width), asphaltMat);
  deck.position.set(0, -0.50, 0);
  deck.receiveShadow = true;
  bGroup.add(deck);

  // Side concrete parapets
  for (const sz of [-width / 2 - 0.5, width / 2 + 0.5]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(len, 1.6, 1.0), concreteMat);
    rail.position.set(0, 0.9, sz);
    bGroup.add(rail);
  }
  // Physics colliders for bridge deck & side walls
  addStaticBox(xCenter, -0.50, zPos, len, 1.2, width, 0, 0, 1.28);
  addStaticBox(xCenter, 0.9, zPos - width / 2 - 0.5, len, 1.8, 1.0, 0, 0, 0.2);
  addStaticBox(xCenter, 0.9, zPos + width / 2 + 0.5, len, 1.8, 1.0, 0, 0, 0.2);

  // Iconic dual red/steel suspension towers + arched trusses + cables
  const towerMat = new THREE.MeshStandardMaterial({ color: 0xc2362a, roughness: 0.42, metalness: 0.55 });
  for (const tx of [-len * 0.28, len * 0.28]) {
    for (const tz of [-width / 2 - 0.6, width / 2 + 0.6]) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(2.6, 26, 2.6), towerMat);
      pier.position.set(tx, 10, tz);
      bGroup.add(pier);
    }
    const crossTop = new THREE.Mesh(new THREE.BoxGeometry(1.8, 2.0, width + 3.2), towerMat);
    crossTop.position.set(tx, 21, 0);
    bGroup.add(crossTop);
    const crossMid = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.5, width + 2.4), towerMat);
    crossMid.position.set(tx, 12.5, 0);
    bGroup.add(crossMid);
  }

  // Sweeping truss arch & vertical suspenders
  const segs = 14;
  for (const tz of [-width / 2 - 0.6, width / 2 + 0.6]) {
    const cablePts = [];
    for (let i = 0; i <= segs; i++) {
      const u = i / segs;
      const cx = (u - 0.5) * len;
      const archY = i === 0 || i === segs ? 1.8 : (Math.abs(u - 0.5) < 0.24 ? 10 + Math.pow((u - 0.5) / 0.24, 2) * 12.5 : 22.2 - (Math.abs(u - 0.5) - 0.22) * 68);
      cablePts.push(new THREE.Vector3(cx, Math.max(1.8, archY), tz));
      if (i > 0 && i < segs && i % 2 === 0) {
        const h = Math.max(1.8, archY) - 1.2;
        const hanger = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, h, 5), steelMat);
        hanger.position.set(cx, 1.2 + h / 2, tz);
        bGroup.add(hanger);
      }
    }
    const cableGeom = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(cablePts), 24, 0.28, 6, false);
    bGroup.add(new THREE.Mesh(cableGeom, steelMat));
  }
  group.add(bGroup);
}

export async function buildLosBayCity(ctx) {
  const {
    group, texBank, isTouchDevice, world, RAPIER, addStaticBox, addDynamicProp, gltfLoader, token, isCancelled,
  } = ctx;

  await texBank.loadRemotePBR(2200);
  if (isCancelled(token)) return null;
  texBank.ensureProcedural();

  const buildingMats = [];
  const lampMats = [];
  const buildingRects = [];
  const rampRects = [];
  const trafficLights = [];
  const beacons = [];
  const yachts = [];
  const speedTrapMeshes = [];

  const sampleH = makeBayHeightSampler();

  // 1. Solid Surrounding Terrain & Coastal Hills (with Rapier3D TriMesh collider!)
  const terrainSpan = CITY_HALF * 3.1; // 1116m x 1116m
  const seg = isTouchDevice ? 54 : 74;
  const tGeom = new THREE.PlaneGeometry(terrainSpan, terrainSpan, seg, seg);
  tGeom.rotateX(-Math.PI / 2);
  const tPos = tGeom.attributes.position;
  const tCols = new Float32Array(tPos.count * 3);
  const colGrass = new THREE.Color(0x4c733a);
  const colSand = new THREE.Color(0xd2bd93);
  const colRock = new THREE.Color(0x7c7a72);
  const colTmp = new THREE.Color();
  let minY = 0;

  for (let i = 0; i < tPos.count; i++) {
    const vx = tPos.getX(i), vz = tPos.getZ(i);
    const h = sampleH(vx, vz);
    // Slight clearance below city slab (y = -0.18) prevents any z-fighting with roads/sidewalks!
    const finalY = h === 0 ? -0.22 : h - 0.18;
    tPos.setY(i, finalY);
    if (finalY < minY) minY = finalY;

    if (vx > CITY_HALF - 56) colTmp.copy(colSand);
    else if (h > 10) colTmp.copy(colGrass).lerp(colRock, THREE.MathUtils.clamp((h - 10) / 38, 0, 0.72));
    else colTmp.copy(colGrass);
    const nTint = 0.90 + (Math.sin(vx * 0.04) * Math.cos(vz * 0.04) + 1) * 0.10;
    tCols[i * 3] = colTmp.r * nTint;
    tCols[i * 3 + 1] = colTmp.g * nTint;
    tCols[i * 3 + 2] = colTmp.b * nTint;
  }
  tGeom.setAttribute('color', new THREE.BufferAttribute(tCols, 3));
  tGeom.computeVertexNormals();

  const grassNor = texBank.pbr.grassNor ? texBank.pbr.grassNor.clone() : null;
  if (grassNor) { grassNor.needsUpdate = true; grassNor.repeat.set(44, 44); }
  const grassRough = texBank.pbr.grassRough ? texBank.pbr.grassRough.clone() : null;
  if (grassRough) { grassRough.needsUpdate = true; grassRough.repeat.set(44, 44); }
  const grassMat = new THREE.MeshStandardMaterial({
    map: texBank.makeGrassTexture(44),
    normalMap: grassNor,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: grassRough,
    vertexColors: true,
    roughness: 0.92,
    metalness: 0.0,
  });
  const tMesh = new THREE.Mesh(tGeom, grassMat);
  tMesh.receiveShadow = true;
  group.add(tMesh);

  if (world) {
    // Solid flat city base + solid hillside TriMesh + absolute deep safety net
    addStaticBox(0, -1.0, 0, (CITY_HALF - 40) * 2, 2.0, CITY_HALF * 2.2, 0, 0, 1.25);
    const terrRb = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    world.createCollider(
      RAPIER.ColliderDesc.trimesh(new Float32Array(tPos.array), new Uint32Array(tGeom.index.array)).setFriction(1.12),
      terrRb
    );
    ctx.registerBody(terrRb);
    const safeRb = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0, -18, 0));
    world.createCollider(RAPIER.ColliderDesc.cuboid(5000, 1, 5000).setFriction(1.0), safeRb);
    ctx.registerBody(safeRb);
  }

  // 2. Sidewalk Slab Base & Urban Concrete Apron (Poly Haven normal/roughness!)
  const swTex = texBank.sidewalk.clone();
  swTex.needsUpdate = true; swTex.repeat.set(60, 60);
  const swNor = texBank.pbr.concreteNor ? texBank.pbr.concreteNor.clone() : null;
  if (swNor) { swNor.needsUpdate = true; swNor.repeat.set(36, 36); }
  const swRough = texBank.pbr.concreteRough ? texBank.pbr.concreteRough.clone() : null;
  if (swRough) { swRough.needsUpdate = true; swRough.repeat.set(36, 36); }
  const swMat = new THREE.MeshStandardMaterial({
    map: swTex, normalMap: swNor, normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: swRough, roughness: 0.85, metalness: 0.04,
  });
  const urbanApron = new THREE.Mesh(new THREE.BoxGeometry((HIGHWAY_RING + 26) * 2, 0.22, (HIGHWAY_RING + 26) * 2), swMat);
  urbanApron.position.set(-8, -0.05, 0);
  urbanApron.receiveShadow = true;
  group.add(urbanApron);

  // 3. Multi-Lane Boulevard Grid + Outer 4-Lane Coastal Expressway Loop
  const roadTexZ = texBank.makeRoadTexture(true, false);
  const roadTexX = roadTexZ.clone(); roadTexX.needsUpdate = true; roadTexX.rotation = Math.PI / 2; roadTexX.center.set(0.5, 0.5);
  const hwyTexZ = texBank.makeRoadTexture(true, true);
  const hwyTexX = hwyTexZ.clone(); hwyTexX.needsUpdate = true; hwyTexX.rotation = Math.PI / 2; hwyTexX.center.set(0.5, 0.5);

  const mkRoadMat = (tex, repY, yOff = 0) => {
    const t = tex.clone(); t.needsUpdate = true; t.repeat.set(1, repY);
    const nm = texBank.pbr.asphaltNor ? texBank.pbr.asphaltNor.clone() : null;
    if (nm) { nm.needsUpdate = true; nm.repeat.set(2, repY); }
    const rm = texBank.pbr.asphaltRough ? texBank.pbr.asphaltRough.clone() : null;
    if (rm) { rm.needsUpdate = true; rm.repeat.set(2, repY); }
    const bm = (!nm && texBank.asphaltBump) ? texBank.asphaltBump.clone() : null;
    if (bm) { bm.needsUpdate = true; bm.repeat.set(4, repY * 2); }
    return new THREE.MeshStandardMaterial({
      map: t, normalMap: nm, normalScale: new THREE.Vector2(0.65, 0.65),
      roughnessMap: rm, bumpMap: bm, bumpScale: 0.045,
      roughness: 0.72, metalness: 0.12, envMapIntensity: 1.05,
      polygonOffset: true, polygonOffsetFactor: -1 - yOff,
    });
  };
  const matAveZ = mkRoadMat(roadTexZ, 26, 0);
  const matAveX = mkRoadMat(roadTexX, 26, 1);
  const matHwyZ = mkRoadMat(hwyTexZ, 28, 0);
  const matHwyX = mkRoadMat(hwyTexX, 28, 1);
  const roadMats = [matAveZ, matAveX, matHwyZ, matHwyX];

  const addRoadStrip = (cx, cz, w, len, alongX, isHwy = false) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(alongX ? len : w, alongX ? w : len),
      alongX ? (isHwy ? matHwyX : matAveX) : (isHwy ? matHwyZ : matAveZ)
    );
    m.rotation.x = -Math.PI / 2;
    m.position.set(cx, alongX ? 0.095 : 0.085, cz);
    m.receiveShadow = true;
    group.add(m);
  };

  // Inner Avenues: x = -112, 0, +112 and z = -112, 0, +112
  const innerSpan = HIGHWAY_RING * 2 + HWY_W;
  for (const p of [-AVE_POS, 0, AVE_POS]) {
    addRoadStrip(p, 0, ROAD_W, innerSpan, false, false);
    addRoadStrip(0, p, ROAD_W, innerSpan, true, false);
  }
  // Outer Coastal Expressway Ring: x = +-232, z = +-232
  addRoadStrip(-HIGHWAY_RING, 0, HWY_W, innerSpan + HWY_W, false, true);
  addRoadStrip(HIGHWAY_RING, 0, HWY_W, innerSpan + HWY_W, false, true);
  addRoadStrip(0, -HIGHWAY_RING, HWY_W, innerSpan + HWY_W, true, true);
  addRoadStrip(0, HIGHWAY_RING, HWY_W, innerSpan + HWY_W, true, true);

  // Dark asphalt junction boxes + Zebra Crosswalks at every avenue intersection
  const juncMat = new THREE.MeshStandardMaterial({ color: 0x3f444e, roughness: 0.72, metalness: 0.05 });
  const cwMat = new THREE.MeshBasicMaterial({ map: texBank.crosswalk, transparent: true, polygonOffset: true, polygonOffsetFactor: -3 });
  const coords = [-HIGHWAY_RING, -AVE_POS, 0, AVE_POS, HIGHWAY_RING];
  for (const ix of coords) {
    for (const iz of coords) {
      const isOuter = Math.abs(ix) === HIGHWAY_RING || Math.abs(iz) === HIGHWAY_RING;
      const rw = isOuter ? HWY_W : ROAD_W;
      const box = new THREE.Mesh(new THREE.PlaneGeometry(rw, rw), juncMat);
      box.rotation.x = -Math.PI / 2;
      box.position.set(ix, 0.102, iz);
      box.receiveShadow = true;
      group.add(box);

      if (!isOuter) {
        const cwOff = rw / 2 + 1.8;
        [[0, cwOff, 0], [0, -cwOff, 0], [cwOff, 0, Math.PI / 2], [-cwOff, 0, Math.PI / 2]].forEach(([dx, dz, rot]) => {
          const cw = new THREE.Mesh(new THREE.PlaneGeometry(rw - 1.5, 2.8), cwMat);
          cw.rotation.x = -Math.PI / 2; cw.rotation.z = rot;
          cw.position.set(ix + dx, 0.108, iz + dz);
          group.add(cw);
        });
      }
    }
  }

  // Fast solid cylinder collider helper (smooth round glance-off — cars CANNOT pass through trees/poles!)
  const addSolidPole = (x, baseY, z, radius, height) => {
    if (!world) return;
    const body = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(x, baseY + height / 2, z));
    world.createCollider(RAPIER.ColliderDesc.cylinder(height / 2, radius).setFriction(0.28).setRestitution(0.24), body);
    ctx.registerBody(body);
  };

  // 4. Cycling Traffic Lights at Inner Intersections (AI traffic stops on red + SOLID poles!)
  const lightSpots = [[-AVE_POS, -AVE_POS], [0, -AVE_POS], [AVE_POS, -AVE_POS], [-AVE_POS, 0], [0, 0], [AVE_POS, 0], [-AVE_POS, AVE_POS], [0, AVE_POS], [AVE_POS, AVE_POS]];
  lightSpots.forEach(([ix, iz], idx) => {
    const cornerOff = ROAD_W / 2 + 2.2;
    const phase = idx % 2;
    trafficLights.push(buildTrafficLightRig(group, ix + cornerOff, iz + cornerOff, 0, phase));
    addSolidPole(ix + cornerOff, 0, iz + cornerOff, 0.28, 6.4);
    trafficLights.push(buildTrafficLightRig(group, ix - cornerOff, iz - cornerOff, Math.PI, phase));
    addSolidPole(ix - cornerOff, 0, iz - cornerOff, 0.28, 6.4);
  });

  // 5. Seawall, Golden Waterfront Beach, Boardwalk Pier & Floating Yachts
  const concMat = new THREE.MeshStandardMaterial({ map: texBank.pbr.concreteDiff || null, color: 0xc2c8d0, roughness: 0.78 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.38, metalness: 0.78 });
  const bridgeDeckMat = new THREE.MeshStandardMaterial({ color: 0x3b4048, roughness: 0.72, metalness: 0.08 });

  // Segmented seawall with clean drivable openings for North Bridge, Central Bridge & Pier!
  const wallX = CITY_HALF - 46;
  const wallSpans = [[-CITY_HALF * 1.05, -HIGHWAY_RING - 9.5], [-HIGHWAY_RING + 9.5, -10.5], [10.5, AVE_POS - 9.5], [AVE_POS + 9.5, CITY_HALF * 1.05]];
  for (const [z0, z1] of wallSpans) {
    const len = z1 - z0, zMid = (z0 + z1) / 2;
    const seg = new THREE.Mesh(new THREE.BoxGeometry(3.4, 3.0, len), concMat);
    seg.position.set(wallX, 0.5, zMid); seg.receiveShadow = true; group.add(seg);
    addStaticBox(wallX, 0.5, zMid, 3.4, 3.0, len, 0, 0, 0.3);
  }

  // Approach roads connecting Outer Coastal Expressway (x=232) cleanly to both bridges & pier!
  const appLen = wallX - HIGHWAY_RING + 4;
  const appCx = (HIGHWAY_RING + wallX) / 2;
  addRoadStrip(appCx, 0, HWY_W - 2, appLen, true, true);
  addRoadStrip(appCx, -HIGHWAY_RING, ROAD_W, appLen, true, false);
  addRoadStrip(appCx, AVE_POS, ROAD_W, appLen, true, false);

  // Iconic Steel Truss Suspension Bridges extending east over the bay!
  buildSteelBridge(group, wallX + 78, 0, HWY_W - 2, 160, concMat, steelMat, bridgeDeckMat, addStaticBox);
  buildSteelBridge(group, wallX + 68, -HIGHWAY_RING, ROAD_W, 140, concMat, steelMat, bridgeDeckMat, addStaticBox);

  // Boardwalk Pier on SE Waterfront (Poly Haven real wood planks PBR diffuse + normal!)
  let pierTex = null, pierNor = null;
  if (texBank.pbr.woodDiff) {
    pierTex = texBank.pbr.woodDiff.clone(); pierTex.needsUpdate = true; pierTex.repeat.set(6, 1.4);
    if (texBank.pbr.woodNor) { pierNor = texBank.pbr.woodNor.clone(); pierNor.needsUpdate = true; pierNor.repeat.set(6, 1.4); }
  } else {
    const pC = document.createElement('canvas'); pC.width = 256; pC.height = 256;
    const pCtx = pC.getContext('2d');
    pCtx.fillStyle = '#8b6a4a'; pCtx.fillRect(0, 0, 256, 256);
    for (let x = 0; x < 256; x += 24) {
      pCtx.fillStyle = x % 48 === 0 ? 'rgba(0,0,0,0.12)' : 'rgba(255,235,205,0.06)';
      pCtx.fillRect(x, 0, 22, 256);
      pCtx.fillStyle = 'rgba(30,18,10,0.45)'; pCtx.fillRect(x + 22, 0, 2, 256);
    }
    pierTex = new THREE.CanvasTexture(pC); pierTex.colorSpace = THREE.SRGBColorSpace;
    pierTex.wrapS = THREE.RepeatWrapping; pierTex.wrapT = THREE.RepeatWrapping; pierTex.repeat.set(6, 1);
  }
  const pierMat = new THREE.MeshStandardMaterial({ map: pierTex, normalMap: pierNor, normalScale: new THREE.Vector2(0.9, 0.9), roughness: 0.82 });
  const pier = new THREE.Mesh(new THREE.BoxGeometry(84, 0.65, 16), pierMat);
  pier.position.set(wallX + 42, -0.22, AVE_POS);
  pier.receiveShadow = true;
  group.add(pier);
  addStaticBox(wallX + 42, -0.22, AVE_POS, 84, 0.65, 16, 0, 0, 1.1);

  const lampBulbMat = new THREE.MeshBasicMaterial({ color: 0xffe4a8 });
  lampMats.push(lampBulbMat);
  for (let px = CITY_HALF - 38; px <= CITY_HALF + 30; px += 14) {
    for (const pz of [AVE_POS - 6.8, AVE_POS + 6.8]) {
      const lp = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 4.2, 6), steelMat);
      lp.position.set(px, 2.5, pz);
      group.add(lp);
      const gl = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 8), lampBulbMat);
      gl.position.set(px, 4.7, pz);
      group.add(gl);
    }
  }

  // Animated Yachts cruising near the bridge & pier
  const yachtSpecs = [
    [CITY_HALF + 28, 56, 0.2, 0xf5f7fa],
    [CITY_HALF + 65, -75, -2.8, 0xe8ecf2],
    [CITY_HALF + 92, 145, 0.9, 0xdbeafe],
    [CITY_HALF + 45, 175, -1.6, 0xfef3c7],
  ];
  yachtSpecs.forEach(([yx, yz, yr, col], i) => {
    const y = buildYacht(yx, yz, yr, col);
    group.add(y);
    yachts.push({ mesh: y, baseY: -1.0, phase: i * 1.4 });
  });

  // 6. Downtown Multi-District Skyline (32+ detailed skyscrapers w/ podiums, rooftop beacons, 6 palettes)
  const sharedMats = texBank.buildingPalettes.map((pal, idx) => {
    const isGlass = idx === 0 || idx === 2;
    const mat = new THREE.MeshStandardMaterial({
      map: pal.map,
      emissiveMap: pal.emissiveMap,
      emissive: 0xffffff,
      emissiveIntensity: 0.08,
      roughness: isGlass ? 0.16 : 0.42,
      metalness: isGlass ? 0.80 : 0.34,
      envMapIntensity: isGlass ? 1.75 : 1.05,
    });
    buildingMats.push(mat);
    return mat;
  });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x3b404c, roughness: 0.72, metalness: 0.3 });
  const beaconMat = new THREE.MeshBasicMaterial({ color: 0xff3b30 });

  const bldSpecs = [
    // NW Downtown Financial Core (tall glass skyscrapers)
    [-56, -56, 28, 94, 28, 0], [-56, -168, 28, 72, 24, 2], [-168, -56, 28, 62, 28, 4],
    [-168, -168, 30, 48, 28, 1], [-168, -196, 24, 34, 14, 5],
    // NE Corporate Plaza
    [56, -56, 30, 112, 28, 2], [56, -168, 26, 68, 24, 0], [168, -56, 28, 52, 26, 3],
    [168, -168, 26, 44, 24, 1],
    // SW Uptown & Midtown Towers
    [-56, 56, 28, 86, 26, 0], [-168, 56, 26, 46, 26, 5], [-168, 168, 30, 38, 26, 3],
    [-56, 168, 28, 66, 24, 4],
    // SE Coastal Hotels & Luxury Residences (lower, warm tones)
    [56, 56, 28, 76, 26, 3], [56, 168, 26, 54, 24, 1], [168, 56, 28, 42, 24, 3],
    [168, 168, 26, 36, 26, 5],
    // Secondary filler towers framing each city block (leaving clear wide alleys & plaza!)
    [-86, -56, 16, 48, 24, 4], [-28, -86, 20, 60, 16, 1],
    [86, -56, 16, 64, 22, 0], [28, -86, 20, 52, 16, 5],
    [-86, 56, 16, 42, 24, 1], [86, 56, 18, 50, 22, 4],
    [-28, 168, 18, 40, 22, 2], [28, 168, 18, 46, 22, 0],
    [-168, -86, 22, 32, 16, 3], [168, -86, 22, 30, 16, 1],
    [-86, -168, 18, 44, 22, 2], [86, -168, 18, 38, 22, 5],
    [-86, 168, 18, 32, 22, 3], [86, 168, 18, 34, 22, 4],
  ];

  for (const [x, z, w, h, d, pi] of bldSpecs) {
    // Ground-level podium + warm backlit retail storefront band
    const pod = new THREE.Mesh(new THREE.BoxGeometry(w + 2.4, 4.4, d + 2.4), concMat);
    pod.position.set(x, 2.2, z);
    pod.receiveShadow = true;
    group.add(pod);
    const awning = new THREE.Mesh(
      new THREE.BoxGeometry(w + 3.1, 0.5, d + 3.1),
      new THREE.MeshStandardMaterial({ color: pi % 2 === 0 ? 0x1e293b : 0x3f2e21, roughness: 0.55, metalness: 0.3 })
    );
    awning.position.set(x, 4.45, z); group.add(awning);

    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), sharedMats[pi % sharedMats.length]);
    b.position.set(x, h / 2, z);
    b.castShadow = !isTouchDevice && h < 70;
    b.receiveShadow = true;
    group.add(b);

    // Rooftop stepped mechanical penthouse, HVAC boxes & aviation beacon
    const cap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.8, 1.4, d + 0.8), roofMat);
    cap.position.set(x, h + 0.7, z);
    group.add(cap);
    const hvac = new THREE.Mesh(new THREE.BoxGeometry(w * 0.24, 2.1, d * 0.22), concMat);
    hvac.position.set(x + w * 0.22, h + 2.1, z - d * 0.2); group.add(hvac);
    if (h >= 60) {
      const pent = new THREE.Mesh(new THREE.BoxGeometry(w * 0.56, 5.2, d * 0.56), roofMat);
      pent.position.set(x, h + 3.6, z);
      group.add(pent);
      const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.35, 11, 6), steelMat);
      spire.position.set(x, h + 11, z);
      group.add(spire);
      const bcn = new THREE.Mesh(new THREE.SphereGeometry(0.55, 6, 6), beaconMat);
      bcn.position.set(x, h + 16.8, z);
      group.add(bcn);
      beacons.push(bcn);
    }

    addStaticBox(x, h / 2, z, w + 1.8, h + 1, d + 1.8, 0, 0, 0.4);
    buildingRects.push({ x, z, w: w + 1.8, d: d + 1.8 });
  }

  // 7. Overhead Highway Gantries & Glowing Neon Billboards
  const gantrySpecs = [
    [0, -HIGHWAY_RING, HWY_W + 4, 0, 0],
    [0, HIGHWAY_RING, HWY_W + 4, 0, 1],
    [-HIGHWAY_RING, 0, HWY_W + 4, Math.PI / 2, 2],
    [HIGHWAY_RING, 0, HWY_W + 4, Math.PI / 2, 3],
  ];
  gantrySpecs.forEach(([gx, gz, span, rotY, adIdx]) => {
    const gg = new THREE.Group();
    gg.position.set(gx, 0, gz);
    gg.rotation.y = rotY;
    for (const side of [-span / 2, span / 2]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 10.5, 8), steelMat);
      post.position.set(side, 5.25, 0);
      gg.add(post);
    }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(span + 1.2, 0.9, 0.9), steelMat);
    beam.position.set(0, 9.8, 0);
    gg.add(beam);
    const adTex = texBank.billboards[adIdx % texBank.billboards.length];
    const adMat = new THREE.MeshBasicMaterial({ map: adTex, side: THREE.FrontSide });
    const signF = new THREE.Mesh(new THREE.PlaneGeometry(11.5, 5.2), adMat);
    signF.position.set(0, 10.8, 0.58);
    const signB = new THREE.Mesh(new THREE.PlaneGeometry(11.5, 5.2), adMat);
    signB.position.set(0, 10.8, -0.58); signB.rotation.y = Math.PI;
    gg.add(signF, signB);
    group.add(gg);
  });

  // Rooftop / Street Neon Billboards (double-sided FrontSide faces — NEVER mirrored!)
  [[ -40, -112 + 12, 18, 0 ], [ 40, 112 - 12, 18, 1 ], [ 112 - 12, -40, 18, 2 ], [ -112 + 12, 40, 18, 3 ]].forEach(([bx, bz, by, idx]) => {
    const bg = new THREE.Group();
    bg.position.set(bx, by, bz);
    bg.rotation.y = Math.abs(bx) > Math.abs(bz) ? Math.PI / 2 : 0;
    const bm = new THREE.MeshBasicMaterial({ map: texBank.billboards[idx], side: THREE.FrontSide });
    const f = new THREE.Mesh(new THREE.PlaneGeometry(16, 8), bm); f.position.z = 0.25;
    const b = new THREE.Mesh(new THREE.PlaneGeometry(16, 8), bm); b.position.z = -0.25; b.rotation.y = Math.PI;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(16.4, 8.4, 0.42), steelMat);
    bg.add(frame, f, b);
    group.add(bg);
  });

  // 8. Holographic Speed-Trap Arches (matches SPEED_TRAPS in data.js!)
  const trapMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.72, side: THREE.DoubleSide });
  SPEED_TRAPS.forEach((tr) => {
    const tg = new THREE.Group();
    tg.position.set(tr.x, 0, tr.z);
    tg.rotation.y = tr.rotY;
    for (const sx of [-9.5, 9.5]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.7, 7.6, 0.7), steelMat);
      p.position.set(sx, 3.8, 0);
      tg.add(p);
      const glow = new THREE.Mesh(new THREE.BoxGeometry(0.28, 7.2, 0.85), trapMat.clone());
      glow.position.set(sx, 3.8, 0);
      tg.add(glow);
      speedTrapMeshes.push(glow);
    }
    const bar = new THREE.Mesh(new THREE.BoxGeometry(19.6, 0.55, 0.55), trapMat.clone());
    bar.position.set(0, 7.5, 0);
    tg.add(bar);
    speedTrapMeshes.push(bar);
    group.add(tg);
  });

  // 9. Stunt Park Arena (mega launch ramps, boost ring & destructible cones/crates!)
  const rampMat = new THREE.MeshStandardMaterial({ map: texBank.rampChevron, roughness: 0.52, metalness: 0.25 });
  const addRamp = (x, z, w, h, len, rotY) => {
    const hyp = Math.hypot(len, h), ang = Math.atan2(h, len);
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.55, hyp), rampMat);
    m.position.set(x, h / 2 - 0.12, z);
    m.rotation.order = 'YXZ'; m.rotation.y = rotY; m.rotation.x = ang;
    m.receiveShadow = true;
    group.add(m);
    addStaticBox(x, h / 2 - 0.12, z, w, 0.55, hyp, rotY, ang, 1.25);
    rampRects.push({ x, z, w, d: len });
  };
  addRamp(0, -68, 9.2, 3.6, 17, 0);
  addRamp(-112, 168, 9.5, 4.4, 20, 0);
  addRamp(112, -168, 9.5, 4.0, 18, Math.PI);
  addRamp(HIGHWAY_RING - 26, 168, 9.0, 3.8, 17, Math.PI / 2);

  // Glowing aerial stunt ring at center plaza jump!
  const ringMesh = new THREE.Mesh(
    new THREE.TorusGeometry(6.8, 0.36, 10, 32),
    new THREE.MeshBasicMaterial({ color: 0xffd60a })
  );
  ringMesh.position.set(0, 10.5, -88);
  group.add(ringMesh);

  // Destructible Cones, Barrels & Crates
  const coneMat = new THREE.MeshStandardMaterial({ color: 0xff5500, roughness: 0.48 });
  const barrelMat = new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.42, metalness: 0.3 });
  const crateMat = new THREE.MeshStandardMaterial({ color: 0xc29258, roughness: 0.85 });
  for (let i = 0; i < 12; i++) {
    addDynamicProp(new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.84, 8), coneMat), -5.5 + (i % 6) * 2.2, 0.55, -24 - Math.floor(i / 6) * 3.8, 0.58, 0.84, 0.58, 0.6);
  }
  for (let i = 0; i < 6; i++) {
    addDynamicProp(new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.1, 10), barrelMat), -106 + (i % 3) * 2.0, 0.65, 140 + Math.floor(i / 3) * 2.2, 0.84, 1.1, 0.84, 1.1);
  }
  for (let i = 0; i < 6; i++) {
    addDynamicProp(new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.1, 1.1), crateMat), 104 + (i % 3) * 1.4, 0.65, 146 + Math.floor(i / 3) * 1.4, 1.1, 1.1, 1.1, 1.8);
  }

  // 10. Preload Local Blender 5.3.1 HQ Architectural & Foliage .GLB Pack (fast same-origin load!)
  const loadLocalHQ = (url) => new Promise((res) => gltfLoader.load(url, (g) => {
    const root = g.scene;
    root.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = true;
      o.receiveShadow = true;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      mats.forEach((m) => {
        if (!m) return;
        const mn = String(m.name || '').toLowerCase();
        if (m.map) m.map.anisotropy = texBank.aniso;
        if (/frond|leaf/.test(mn)) {
          m.alphaTest = 0.42;
          m.transparent = false;
          m.depthWrite = true;
          m.side = THREE.DoubleSide;
          m.roughness = 0.72;
          m.needsUpdate = true;
        } else if (/lamp_steel|lamp_trim|gantry_steel/.test(mn)) {
          m.envMapIntensity = 1.45;
        }
      });
    });
    res(root);
  }, undefined, () => res(null)));

  const [hqLamp, hqPalm, hqOak, hqGantry, hqBarrier] = await Promise.all([
    loadLocalHQ(LOCAL_MODELS.streetLamp),
    loadLocalHQ(LOCAL_MODELS.palm),
    loadLocalHQ(LOCAL_MODELS.oak),
    loadLocalHQ(LOCAL_MODELS.startGantry),
    loadLocalHQ(LOCAL_MODELS.jerseyBarrier),
  ]);
  if (isCancelled(token)) return null;

  // Gooseneck Boulevard Streetlamps (oriented over road centerline!) + Lush Urban Park Plazas
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x374151, roughness: 0.5, metalness: 0.7 });
  const placeLamp = (px, pz, aimX = 0, aimZ = pz) => {
    if (hqLamp) {
      const lamp = hqLamp.clone(true);
      lamp.position.set(px, 0, pz);
      lamp.rotation.y = Math.atan2(-(aimX - px), -(aimZ - pz));
      lamp.traverse((o) => {
        if (!o.isMesh) return;
        o.castShadow = false;
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        mats.forEach((m) => {
          if (m && /lamp_lens/.test(String(m.name || ''))) {
            const cm = m.clone();
            cm.emissive = new THREE.Color(0xffd27a);
            cm.emissiveIntensity = 0.35;
            o.material = cm;
            lampMats.push(cm);
          }
        });
      });
      group.add(lamp);
    } else {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 7.2, 6), poleMat);
      post.position.set(px, 3.6, pz); group.add(post);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.30, 6, 6), lampBulbMat);
      bulb.position.set(px, 7.3, pz); group.add(bulb);
    }
    addSolidPole(px, 0, pz, 0.24, 7.6);
  };
  const lampCount = isTouchDevice ? 28 : 48;
  for (let i = 0; i < lampCount; i++) {
    const a = (i / lampCount) * Math.PI * 2;
    const lx = THREE.MathUtils.clamp(Math.cos(a) * (HIGHWAY_RING + 13), -HIGHWAY_RING - 14, HIGHWAY_RING + 14);
    const lz = THREE.MathUtils.clamp(Math.sin(a) * (HIGHWAY_RING + 13), -HIGHWAY_RING - 14, HIGHWAY_RING + 14);
    placeLamp(lx, lz, lx * 0.85, lz * 0.85);
  }
  // Architectural gooseneck streetlamps lining downtown avenues pointing over the asphalt!
  for (let d = -HIGHWAY_RING + 36; d <= HIGHWAY_RING - 36; d += 44) {
    if (Math.abs(d) < 20 || Math.abs(Math.abs(d) - AVE_POS) < 20) continue;
    placeLamp(ROAD_W / 2 + 1.8, d, 0, d);
    placeLamp(-ROAD_W / 2 - 1.8, d, 0, d);
    placeLamp(d, ROAD_W / 2 + 1.8, d, 0);
    placeLamp(d, -ROAD_W / 2 - 1.8, d, 0);
  }

  // Lush green pocket park lawns & wooden benches framing downtown plaza blocks
  const parkGrassMat = new THREE.MeshStandardMaterial({ color: 0x4b7d3a, roughness: 0.94 });
  const benchMat = new THREE.MeshStandardMaterial({ color: 0x6b4f35, roughness: 0.85 });
  const parkTrees = [];
  const placeOak = (tx, tz, sc) => {
    if (hqOak) {
      const oak = hqOak.clone(true);
      oak.position.set(tx, 0, tz);
      oak.scale.setScalar(sc);
      oak.rotation.y = (tx * 0.37 + tz * 0.71) % (Math.PI * 2);
      oak.traverse((o) => { if (o.isMesh) { o.castShadow = !isTouchDevice; o.receiveShadow = true; } });
      group.add(oak);
    } else {
      parkTrees.push([tx, 0, tz, sc * 0.82]);
    }
    addSolidPole(tx, 0, tz, 0.42 * sc, 7.2);
  };
  [[-26, -26], [26, -26], [-26, 26], [26, 26]].forEach(([px, pz]) => {
    const lawn = new THREE.Mesh(new THREE.BoxGeometry(22, 0.16, 22), parkGrassMat);
    lawn.position.set(px, 0.08, pz); lawn.receiveShadow = true; group.add(lawn);
    const bench = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.55, 0.9), benchMat);
    bench.position.set(px, 0.42, pz + 7.5); group.add(bench);
    placeOak(px - 5.5, pz - 5.5, 0.96);
    placeOak(px + 5.5, pz - 5.5, 0.88);
  });

  // 11. Blender 5.3 Boulevard Oaks & Coastal Palms + Fast Distant Alpha-Cutout Hillside Forest (ALL SOLID!)
  const streetTrees = [];
  const placePalm = (tx, tz, sc = 1.0) => {
    if (!hqPalm) return false;
    const p = hqPalm.clone(true);
    p.position.set(tx, 0, tz);
    p.scale.setScalar(sc);
    p.rotation.y = (tx * 0.19 + tz * 0.43) % (Math.PI * 2);
    p.traverse((o) => { if (o.isMesh) { o.castShadow = !isTouchDevice; o.receiveShadow = true; } });
    group.add(p);
    addSolidPole(tx, 0, tz, 0.36, 7.5);
    return true;
  };
  for (let z = -HIGHWAY_RING + 24; z <= HIGHWAY_RING - 24; z += 32) {
    if (Math.abs(z) < 22 || Math.abs(Math.abs(z) - AVE_POS) < 22) continue;
    if (hqOak) {
      // Alternate lush Blender 5.3 oaks & California coastal palms along the hero boulevard!
      if (Math.abs(z) % 64 < 32 && hqPalm) {
        placePalm(-ROAD_W / 2 - 2.8, z, 0.92 + ((Math.abs(z) * 7) % 10) * 0.02);
        placePalm(ROAD_W / 2 + 2.8, z, 0.96 + ((Math.abs(z) * 11) % 10) * 0.02);
      } else {
        placeOak(-ROAD_W / 2 - 2.8, z, 1.02);
        placeOak(ROAD_W / 2 + 2.8, z, 1.08);
      }
    } else {
      streetTrees.push([-ROAD_W / 2 - 2.6, 0, z, 0.92], [ROAD_W / 2 + 2.6, 0, z, 0.96]);
      addSolidPole(-ROAD_W / 2 - 2.6, 0, z, 0.42, 7.5);
      addSolidPole(ROAD_W / 2 + 2.6, 0, z, 0.42, 7.5);
    }
  }
  if (hqPalm) {
    // Iconic Los Bay coastal beachfront palm promenade!
    for (let z = -HIGHWAY_RING + 10; z <= HIGHWAY_RING - 10; z += 28) {
      placePalm(CITY_HALF - 40, z, 1.0 + ((Math.abs(z) * 3) % 8) * 0.035);
    }
    for (let x = -HIGHWAY_RING + 36; x <= HIGHWAY_RING - 36; x += 52) {
      if (Math.abs(x) < 24 || Math.abs(Math.abs(x) - AVE_POS) < 22) continue;
      placePalm(x, HIGHWAY_RING + 16, 1.05);
      placePalm(x, -HIGHWAY_RING - 16, 1.02);
    }
  }
  if (parkTrees.length) texBank.buildForest(parkTrees, 0x3f8236, group, true);
  if (streetTrees.length) texBank.buildForest(streetTrees, 0x3c7638, group, true);

  const hillTrees = [];
  const hCount = isTouchDevice ? 190 : 340;
  for (let i = 0; i < hCount; i++) {
    const ang = (i * 2.39996) % (Math.PI * 2); // golden-angle distribution
    const rad = HIGHWAY_RING + 48 + Math.pow((i / hCount), 0.7) * 210;
    const tx = Math.cos(ang) * rad, tz = Math.sin(ang) * rad;
    if (tx > CITY_HALF - 58) continue; // keep coastal beach/ocean open
    if (tx >= -430 && tx <= -252 && tz >= -268 && tz <= 252) continue; // keep airport clear
    if (tx >= -60 && tx <= 215 && tz >= 245 && tz <= 395) continue; // keep dockyard clear
    if (tx >= -278 && tx <= -202 && tz >= -385 && tz <= -230) continue; // keep observatory & ramp clear
    const ty = sampleH(tx, tz) - 0.35;
    hillTrees.push([tx, ty, tz, 0.9 + (i % 7) * 0.12]);
    addSolidPole(tx, ty, tz, 0.48, 8.2);
  }
  texBank.buildForest(hillTrees, 0x26542d, group, false);

  // 11.4 Distant Atmospheric Mountain Range Horizon Ring (360° Vista!)
  const mtCount = 34;
  const mtMat = new THREE.MeshStandardMaterial({ color: 0x4b5c6e, roughness: 0.96, metalness: 0.0 });
  for (let i = 0; i < mtCount; i++) {
    const a = (i / mtCount) * Math.PI * 2;
    const rad = 690 + (i % 5) * 42;
    const mx = Math.cos(a) * rad, mz = Math.sin(a) * rad;
    if (mx > 320 && Math.abs(mz) < 420) continue; // keep ocean vista wide open east!
    const mh = 68 + (Math.sin(i * 1.9) * 0.5 + 0.5) * 95;
    const mr = 95 + (i % 4) * 32;
    const peak = new THREE.Mesh(new THREE.ConeGeometry(mr, mh, 6), mtMat);
    peak.position.set(mx, mh * 0.35 - 12, mz);
    peak.rotation.y = i * 1.3;
    group.add(peak);
  }

  // 11.5 Build New Districts & Interactive Landmarks (Airport, Dockyard, Observatory, Garages, Ferris Wheel, Helicopter!)
  const landmarks = buildLosBayLandmarks(group, addStaticBox, isTouchDevice, lampMats);

  // Outer perimeter low barrier only on West/North/South far hillside edge
  const bMat = new THREE.MeshStandardMaterial({ color: 0x8e96a0, roughness: 0.85 });
  [[0, -CITY_HALF * 1.48, CITY_HALF * 3, 4, 2], [0, CITY_HALF * 1.48, CITY_HALF * 3, 4, 2], [-CITY_HALF * 1.48, 0, 2, 4, CITY_HALF * 3]].forEach(([bx, bz, w, h, d]) => {
    addStaticBox(bx, h / 2, bz, w, h, d, 0, 0, 0.4);
    const wall = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), bMat);
    wall.position.set(bx, h / 2, bz);
    group.add(wall);
  });

  // 12. Build City GP Race Loop Spline (supports 4-car AI Race Mode inside Los Bay City!)
  const gpWaypoints = [
    new THREE.Vector3(0, 0, 112),
    new THREE.Vector3(0, 0, -232),
    new THREE.Vector3(232, 0, -232),
    new THREE.Vector3(232, 0, 232),
    new THREE.Vector3(-232, 0, 232),
    new THREE.Vector3(-232, 0, -232),
    new THREE.Vector3(-112, 0, -232),
    new THREE.Vector3(-112, 0, 112),
  ];
  const gpCurve = new THREE.CatmullRomCurve3(gpWaypoints, true, 'catmullrom', 0.2);
  const gpPts = gpCurve.getSpacedPoints(240); gpPts.pop();
  const nearestTrack = (x, z) => {
    let bestD2 = Infinity, bestY = 0;
    for (let i = 0; i < gpPts.length; i += 2) {
      const p = gpPts[i], d2 = (x - p.x) ** 2 + (z - p.z) ** 2;
      if (d2 < bestD2) { bestD2 = d2; bestY = p.y; }
    }
    return { dist: Math.sqrt(bestD2), y: bestY };
  };

  const cityMeta = {
    pts: gpPts,
    halfW: HWY_W / 2,
    bounds: { minX: -HIGHWAY_RING, maxX: HIGHWAY_RING, minZ: -HIGHWAY_RING, maxZ: HIGHWAY_RING },
    startPos: new THREE.Vector3(0, 0, 12),
    halfPos: new THREE.Vector3(232, 0, 0),
    nearestTrack,
    isCity: true,
    buildingRects,
    rampRects,
  };

  // Closed right-hand lane traffic paths (outer coastal expressway CCW & CW + inner boulevard loops!)
  const R = HIGHWAY_RING, A = AVE_POS, offH = 4.8, offA = 4.0;
  const trafficPaths = [
    // Outer loop CCW (right lane)
    [[-R - offH, -R - offH], [-R - offH, R + offH], [R + offH, R + offH], [R + offH, -R - offH]],
    // Outer loop CW (inner right lane)
    [[R - offH, -R + offH], [R - offH, R - offH], [-R + offH, R - offH], [-R + offH, -R + offH]],
    // Inner Avenue loop 1
    [[-A - offA, -A - offA], [-A - offA, A + offA], [A + offA, A + offA], [A + offA, -A - offA]],
    // Inner Avenue loop 2
    [[A - offA, -A + offA], [A - offA, A - offA], [-A + offA, A - offA], [-A + offA, -A + offA]],
    // Central cross avenue NS
    [[offA, R - offH], [offA, -R + offH], [-offA, -R + offH], [-offA, R - offH]],
  ];

  // Background CC0 .GLB City Props (non-blocking!)
  const loadGlb = (url) => new Promise((res) => gltfLoader.load(url, (g) => {
    g.scene.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = true; } });
    res(g.scene);
  }, undefined, () => res(null)));

  // Crisp Blender 5.3 Start/Finish Gantry Arch spanning Downtown Plaza (frames hero showroom camera!)
  if (hqGantry) {
    const gantry = hqGantry.clone(true);
    gantry.position.set(0, 0, -12);
    gantry.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = !isTouchDevice;
      o.receiveShadow = true;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      mats.forEach((m) => {
        if (m && /gantry_led/.test(String(m.name || ''))) {
          const cm = m.clone();
          cm.emissive = new THREE.Color(0x6ad8ff);
          cm.emissiveIntensity = 1.65;
          o.material = cm;
          lampMats.push(cm);
        }
      });
    });
    group.add(gantry);
    addStaticBox(-9.65, 4.8, -12, 1.8, 9.6, 2.4, 0, 0, 0.2);
    addStaticBox(9.65, 4.8, -12, 1.8, 9.6, 2.4, 0, 0, 0.2);
  } else {
    const sgStart = new THREE.Group();
    sgStart.position.set(0, 0, -12);
    for (const sx of [-9.4, 9.4]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.65, 8.4, 0.65), steelMat);
      p.position.set(sx, 4.2, 0); sgStart.add(p);
    }
    const sbBox = new THREE.Mesh(new THREE.BoxGeometry(19.6, 2.2, 0.5), steelMat);
    sbBox.position.set(0, 7.6, 0); sgStart.add(sbBox);
    const startMat = new THREE.MeshBasicMaterial({ map: texBank.billboards[0], side: THREE.FrontSide });
    const sf1 = new THREE.Mesh(new THREE.PlaneGeometry(18.6, 1.9), startMat); sf1.position.set(0, 7.6, 0.28);
    const sf2 = new THREE.Mesh(new THREE.PlaneGeometry(18.6, 1.9), startMat); sf2.position.set(0, 7.6, -0.28); sf2.rotation.y = Math.PI;
    sgStart.add(sf1, sf2);
    group.add(sgStart);
  }

  // Blender 5.3 Concrete Jersey Barriers along coastal bridge approaches & plaza chicane (SOLID!)
  if (hqBarrier) {
    const placeBarrier = (bx, bz, ry = 0) => {
      const c = hqBarrier.clone(true);
      c.position.set(bx, 0.04, bz);
      c.rotation.y = ry;
      group.add(c);
      addStaticBox(bx, 0.5, bz, 4.2, 0.96, 0.72, ry, 0, 0.35);
    };
    for (const z of [-10.2, 10.2]) {
      for (let x = HIGHWAY_RING + 20; x <= CITY_HALF - 52; x += 6.0) placeBarrier(x, z, 0);
    }
    [[-16, -34, Math.PI / 2], [16, -34, Math.PI / 2], [-16, 46, Math.PI / 2], [16, 46, Math.PI / 2]].forEach(([bx, bz, ry]) => placeBarrier(bx, bz, ry));
  }

  Promise.all([
    loadGlb(`${PROPS_CDN}/bus_shelter.glb`),
    loadGlb(`${KENNEY_CITY_CDN}/pavement-fountain.glb`),
    loadGlb(`${KENNEY_CITY_CDN}/building-garage.glb`),
    loadGlb(`${KENNEY_CITY_CDN}/building-small-a.glb`),
    loadGlb(`${KENNEY_CITY_CDN}/building-small-b.glb`),
    loadGlb(`${PROPS_CDN}/light_tower.glb`),
    loadGlb(`${PROPS_CDN}/flowering_bush.glb`),
    loadGlb(`${PROPS_CDN}/street_trash_bin.glb`),
  ]).then(([bus, fountain, garage, bSmallA, bSmallB, lTower, bush, bin]) => {
    if (isCancelled(token)) return;
    if (bus) {
      [[-ROAD_W / 2 - 2.6, -42, Math.PI / 2], [ROAD_W / 2 + 2.6, 48, -Math.PI / 2], [-64, AVE_POS + 10, 0]].forEach(([bx, bz, ry]) => {
        const c = bus.clone(true);
        c.position.set(bx, 0.06, bz);
        c.rotation.y = ry;
        c.scale.setScalar(1.3);
        group.add(c);
      });
    }
    if (fountain) {
      [[-26, -26], [26, 26]].forEach(([fx, fz]) => {
        const f = fountain.clone(true); f.position.set(fx, 0.16, fz); f.scale.setScalar(4.0); group.add(f);
        addSolidPole(fx, 0, fz, 2.3, 3.6);
      });
    }
    // Crafted CC0 Low-Rise Buildings & Parking Garages framing downtown plazas
    if (garage) {
      [[-142, 26, Math.PI], [142, -26, 0]].forEach(([gx, gz, ry]) => {
        const g = garage.clone(true); g.position.set(gx, 0.06, gz); g.rotation.y = ry; g.scale.setScalar(14); group.add(g);
      });
    }
    if (bSmallA) {
      [[142, 26, 0], [-142, -26, Math.PI], [34, -142, Math.PI / 2]].forEach(([bx, bz, ry]) => {
        const b = bSmallA.clone(true); b.position.set(bx, 0.06, bz); b.rotation.y = ry; b.scale.setScalar(12); group.add(b);
      });
    }
    if (bSmallB) {
      [[-34, 142, 0], [142, -142, -Math.PI / 2]].forEach(([bx, bz, ry]) => {
        const b = bSmallB.clone(true); b.position.set(bx, 0.06, bz); b.rotation.y = ry; b.scale.setScalar(12); group.add(b);
      });
    }
    // Stadium Floodlight Towers at Stunt Park & Container Dockyard (SOLID!)
    if (lTower) {
      [[-14, -76, 0.5], [14, -76, -0.5], [20, 272, 0.2], [132, 272, -0.2]].forEach(([lx, lz, ry]) => {
        const t = lTower.clone(true); t.position.set(lx, 0, lz); t.rotation.y = ry; t.scale.setScalar(2.6); group.add(t);
        addSolidPole(lx, 0, lz, 1.3, 9.0);
      });
    }
    // Lush flowering bushes & trash bins framing downtown pocket parks
    if (bush) {
      [[-26, -26], [26, -26], [-26, 26], [26, 26]].forEach(([px, pz]) => {
        [[-8, 8], [8, 8], [-8, -8], [8, -8]].forEach(([dx, dz]) => {
          const b = bush.clone(true); b.position.set(px + dx, 0.14, pz + dz); b.scale.setScalar(1.65); group.add(b);
        });
      });
    }
    if (bin) {
      [[-ROAD_W / 2 - 2.2, -24], [ROAD_W / 2 + 2.2, 24], [-ROAD_W / 2 - 2.2, 58], [ROAD_W / 2 + 2.2, -58]].forEach(([bx, bz]) => {
        const b = bin.clone(true); b.position.set(bx, 0.06, bz); b.scale.setScalar(1.2); group.add(b);
      });
    }
  });

  // Per-frame city animation (traffic lights, yacht bobbing, beacons, speed trap glow, landmarks)
  let lightCycle = 0;
  const update = (dt, now, playerPos = null, onServiceBay = null) => {
    lightCycle = (lightCycle + dt) % 14;
    // Phase 0 green 0..5.5s, yellow 5.5..7s, red 7..14s (Phase 1 inverted!)
    for (let i = 0; i < trafficLights.length; i++) {
      const tl = trafficLights[i];
      const t = tl.phaseGroup === 0 ? lightCycle : (lightCycle + 7) % 14;
      const st = t < 5.5 ? 'green' : (t < 7.0 ? 'yellow' : 'red');
      if (st !== tl.state) {
        tl.state = st;
        tl.red.color.setHex(st === 'red' ? 0xff3b30 : 0x3a0e0e);
        tl.yel.color.setHex(st === 'yellow' ? 0xffd60a : 0x3a3008);
        tl.grn.color.setHex(st === 'green' ? 0x30d158 : 0x0b3a16);
      }
    }
    const sec = now * 0.001;
    for (let i = 0; i < yachts.length; i++) {
      const y = yachts[i];
      y.mesh.position.y = y.baseY + Math.sin(sec * 1.15 + y.phase) * 0.28;
      y.mesh.rotation.z = Math.sin(sec * 0.85 + y.phase) * 0.032;
    }
    const blink = (Math.floor(sec * 1.8) % 2) === 0;
    for (let i = 0; i < beacons.length; i++) beacons[i].visible = blink;
    const pulse = 0.55 + Math.sin(sec * 3.8) * 0.25;
    for (let i = 0; i < speedTrapMeshes.length; i++) speedTrapMeshes[i].material.opacity = pulse;
    ringMesh.rotation.z += dt * 0.8;
    if (playerPos) landmarks.update(dt, now, playerPos, onServiceBay);
  };

  return {
    minSafeWorldY: Math.min(-14, minY - 8),
    trafficLights,
    trafficPaths,
    cityMeta,
    buildingMats,
    lampMats,
    roadMats,
    serviceBays: landmarks.serviceBays,
    oceanPos: new THREE.Vector3(CITY_HALF + 1600, -1.6, 0),
    spawnPos: new THREE.Vector3(0, 0.25, 16),
    spawnYaw: 0,
    tag: 'LOS BAY CITY',
    label: 'Los Bay City • Open World v3',
    update,
  };
}
