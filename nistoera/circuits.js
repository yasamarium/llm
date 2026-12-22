// nistoera/circuits.js — Real GPS F1 Circuits (Solid Off-Road Terrain + PBR + Props) & Custom .GLB Tracks
import * as THREE from 'three';
import { F1_CDN, PROPS_CDN } from './data.js';
import { mergeGeomsSimple, applyWorldBoxUVs } from './textures.js';

function smoothCircular(arr, passes = 4) {
  let cur = arr.slice(), n = cur.length;
  for (let p = 0; p < passes; p++) {
    const next = new Array(n);
    for (let i = 0; i < n; i++) next[i] = cur[(i - 1 + n) % n] * 0.25 + cur[i] * 0.5 + cur[(i + 1) % n] * 0.25;
    cur = next;
  }
  return cur;
}

const propCache = {};
function loadProp(gltfLoader, name) {
  if (propCache[name]) return propCache[name];
  propCache[name] = new Promise((resolve) => {
    gltfLoader.load(`${PROPS_CDN}/${name}.glb`, (gltf) => {
      gltf.scene.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = true; } });
      resolve(gltf.scene);
    }, undefined, () => resolve(null));
  });
  return propCache[name];
}

export async function buildRealF1Circuit(mapDef, ctx) {
  const { group, texBank, isTouchDevice, world, RAPIER, gltfLoader, token, isCancelled, onStatus } = ctx;
  onStatus?.(40, `Streaming ${mapDef.name} GPS, elevation & PBR...`);

  const [geoRes, elevRes, twRes, terrRes, bldRes] = await Promise.all([
    fetch(`${F1_CDN}/circuits/${mapDef.id}.geojson`).then((r) => r.json()),
    fetch(`${F1_CDN}/elevations/${mapDef.id}.json`).then((r) => r.json()).catch(() => null),
    mapDef.hasWidths === false ? Promise.resolve(null) : fetch(`${F1_CDN}/track-widths/${mapDef.id}.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null),
    fetch(`${F1_CDN}/environments/${mapDef.id}/terrain.json`).then((r) => r.json()).catch(() => null),
    fetch(`${F1_CDN}/environments/${mapDef.id}/buildings.json`).then((r) => r.json()).catch(() => null),
  ]);
  if (isCancelled(token)) return null;

  const rawCoords = geoRes?.features?.[0]?.geometry?.coordinates;
  if (!Array.isArray(rawCoords) || rawCoords.length < 10) throw new Error('Circuit geometry unavailable');
  const coords = rawCoords.slice();
  if (Math.hypot(coords[0][0] - coords[coords.length - 1][0], coords[0][1] - coords[coords.length - 1][1]) < 1e-5) coords.pop();

  let lon0 = 0, lat0 = 0;
  for (const c of coords) { lon0 += c[0]; lat0 += c[1]; }
  lon0 /= coords.length; lat0 /= coords.length;
  const mPerLon = 111320 * Math.cos((lat0 * Math.PI) / 180);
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
  elevSamples = smoothCircular(elevSamples, 4);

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
    tan.normalize(); tangents[i] = tan;
    rights[i] = new THREE.Vector3(-tan.z, 0, tan.x).normalize();
    const d1 = new THREE.Vector2(curr.x - prev.x, curr.z - prev.z).normalize();
    const d2 = new THREE.Vector2(next.x - curr.x, next.z - curr.z).normalize();
    curvatures[i] = d1.x * d2.y - d1.y * d2.x;
    if (curr.x < minX) minX = curr.x; if (curr.x > maxX) maxX = curr.x;
    if (curr.z < minZ) minZ = curr.z; if (curr.z > maxZ) maxZ = curr.z;
  }

  await texBank.loadRemotePBR(2200);
  if (isCancelled(token)) return null;
  texBank.ensureProcedural();

  // Separate non-overlapping road, gravel runoff, curb, skirt & rail ribbons (zero z-fighting!)
  const roadTex = texBank.makeRoadTexture(false, false);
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

    const cw = 1.4, isRed = i % 2 === 0;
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
    const rc = i % 4 < 2 ? [0.80, 0.83, 0.88] : [0.66, 0.70, 0.76];
    railPos.push(gLx, p.y - 0.35, gLz, gLx, p.y + wallH, gLz, gRx, p.y - 0.35, gRz, gRx, p.y + wallH, gRz);
    for (let k = 0; k < 4; k++) railCol.push(...rc);

    if (i < N) {
      const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
      roadIdx.push(a, b, c, b, d, c);
      physIndices.push(a, b, c, b, d, c);
      const rB = i * 4, rN = (i + 1) * 4;
      runIdx.push(rB, rB + 1, rN, rB + 1, rN + 1, rN, rB + 2, rB + 3, rN + 2, rB + 3, rN + 3, rN + 2);
      skirtIdx.push(rB, rN, rB + 1, rB + 1, rN, rN + 1, rB + 2, rN + 2, rB + 3, rB + 3, rN + 2, rN + 3);
      if (mapDef.id === 'mc-1929' || Math.abs(curvatures[idx]) > 0.03) {
        curbIdx.push(rB, rB + 1, rN, rB + 1, rN + 1, rN, rB + 2, rB + 3, rN + 2, rB + 3, rN + 3, rN + 2);
      }
      railIdx.push(rB, rN, rB + 1, rB + 1, rN, rN + 1, rB + 2, rN + 2, rB + 3, rB + 3, rN + 2, rN + 3);
    }
  }

  const mkMesh = (pos, idx, mat, uv = null, col = null) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    if (col) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; group.add(m); return m;
  };

  mkMesh(roadPos, roadIdx, new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.72, metalness: 0.06, envMapIntensity: 0.85 }), roadUv);
  const gravelTex = mapDef.water ? texBank.pbr.concreteDiff : texBank.pbr.gravelDiff;
  mkMesh(runPos, runIdx, new THREE.MeshStandardMaterial({
    map: gravelTex || null,
    color: gravelTex ? (mapDef.water ? 0xc8ccd2 : 0xdccbb0) : (mapDef.water ? 0x8a9099 : 0x9b8e78),
    roughness: 0.94,
  }), runUv);
  mkMesh(skirtPos, skirtIdx, new THREE.MeshStandardMaterial({ color: 0x5c604f, roughness: 0.96, side: THREE.DoubleSide }));
  if (curbIdx.length) mkMesh(curbPos, curbIdx, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.56 }), null, curbCol);
  mkMesh(railPos, railIdx, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.35, side: THREE.DoubleSide }), null, railCol);

  // Checkered start line
  const sfC = document.createElement('canvas'); sfC.width = 256; sfC.height = 64;
  const sCtx = sfC.getContext('2d');
  for (let y = 0; y < 4; y++) for (let x = 0; x < 16; x++) { sCtx.fillStyle = (x + y) % 2 === 0 ? '#fff' : '#111'; sCtx.fillRect(x * 16, y * 16, 16, 16); }
  const sfTex = new THREE.CanvasTexture(sfC); sfTex.colorSpace = THREE.SRGBColorSpace;
  const startYaw = Math.atan2(-tangents[0].x, -tangents[0].z);
  const sfStrip = new THREE.Mesh(new THREE.PlaneGeometry(roadW, 3.2), new THREE.MeshBasicMaterial({ map: sfTex, polygonOffset: true, polygonOffsetFactor: -2 }));
  sfStrip.position.set(pts[0].x, pts[0].y + 0.035, pts[0].z);
  sfStrip.rotation.order = 'YXZ'; sfStrip.rotation.y = startYaw; sfStrip.rotation.x = -Math.PI / 2;
  group.add(sfStrip);

  const coarsePts = [];
  for (let i = 0; i < N; i += 2) coarsePts.push(pts[i]);
  const nearestTrack = (x, z) => {
    let bestD2 = Infinity, bestY = 0;
    for (let i = 0; i < coarsePts.length; i++) {
      const p = coarsePts[i], d2 = (x - p.x) ** 2 + (z - p.z) ** 2;
      if (d2 < bestD2) { bestD2 = d2; bestY = p.y; }
    }
    return { dist: Math.sqrt(bestD2), y: bestY };
  };

  // Sculpted Terrain + Solid TriMesh Physics Collider (car never falls through off-road!)
  const pad = 380;
  const tW = (maxX - minX) + pad * 2, tH = (maxZ - minZ) + pad * 2;
  const tCX = (minX + maxX) / 2, tCZ = (minZ + maxZ) / 2;
  const seg = isTouchDevice ? 66 : 90;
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
      const gx = Math.min(gs - 1, Math.floor(u * (gs - 1))), gz = Math.min(gs - 1, Math.floor(v * (gs - 1)));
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
  const grassCol = new THREE.Color(0x527d3f), rockCol = new THREE.Color(0x8e897d), tmp = new THREE.Color();
  for (let i = 0; i < tPos.count; i++) {
    const vx = tPos.getX(i), vz = tPos.getZ(i), h = sampleTerrainY(vx, vz);
    tPos.setY(i, h);
    if (h < minTY) minTY = h;
    tmp.copy(grassCol).lerp(rockCol, THREE.MathUtils.clamp((h - 4) / 48, 0, 1) * 0.45);
    const tint = 0.90 + (Math.sin(vx * 0.03) * Math.cos(vz * 0.03) + 1) * 0.12;
    tCols[i * 3] = tmp.r * tint; tCols[i * 3 + 1] = tmp.g * tint; tCols[i * 3 + 2] = tmp.b * tint;
  }
  tGeom.setAttribute('color', new THREE.BufferAttribute(tCols, 3));
  tGeom.computeVertexNormals();
  const tMesh = new THREE.Mesh(tGeom, new THREE.MeshStandardMaterial({ map: texBank.makeGrassTexture(42), vertexColors: true, roughness: 0.95 }));
  tMesh.receiveShadow = true; group.add(tMesh);

  if (world) {
    const deckRb = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    world.createCollider(RAPIER.ColliderDesc.trimesh(new Float32Array(physVerts), new Uint32Array(physIndices)).setFriction(1.38), deckRb);
    ctx.registerBody(deckRb);
    const terrRb = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    world.createCollider(RAPIER.ColliderDesc.trimesh(new Float32Array(tPos.array), new Uint32Array(tGeom.index.array)).setFriction(1.15), terrRb);
    ctx.registerBody(terrRb);
    const wallRb = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    world.createCollider(RAPIER.ColliderDesc.trimesh(new Float32Array(railPos), new Uint32Array(railIdx)).setFriction(0.16).setRestitution(0.22), wallRb);
    ctx.registerBody(wallRb);
    const safeRb = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(tCX, minTY - 6, tCZ));
    world.createCollider(RAPIER.ColliderDesc.cuboid(5000, 1, 5000).setFriction(1.0), safeRb);
    ctx.registerBody(safeRb);
  }

  const buildingMats = [];
  if (bldRes && Array.isArray(bldRes.buildings) && bldRes.buildings.length) {
    const bGeoms = [], maxB = isTouchDevice ? 100 : 190;
    let added = 0;
    for (const b of bldRes.buildings) {
      if (added >= maxB) break;
      const fp = b.footprint; if (!Array.isArray(fp) || fp.length < 3) continue;
      const shapePts = []; let cx = 0, cz = 0;
      for (const p of fp) { const [bx, bz] = project(p[0], p[1]); shapePts.push(new THREE.Vector2(bx, -bz)); cx += bx; cz += bz; }
      cx /= fp.length; cz /= fp.length;
      const near = nearestTrack(cx, cz);
      if (near.dist < runoffW + 14 || near.dist > 300) continue;
      const bh = Math.max(6, Math.min(mapDef.id === 'mc-1929' ? 36 : 16, Number(b.height) || 9));
      try {
        const eg = new THREE.ExtrudeGeometry(new THREE.Shape(shapePts), { depth: bh, bevelEnabled: false });
        eg.rotateX(-Math.PI / 2); eg.translate(0, Math.min(near.y - 1.5, sampleTerrainY(cx, cz) - 1.2), 0);
        applyWorldBoxUVs(eg, 0.065); bGeoms.push(eg); added++;
      } catch {}
    }
    const mergedB = mergeGeomsSimple(bGeoms);
    if (mergedB) {
      const bMat = new THREE.MeshStandardMaterial({
        color: mapDef.id === 'mc-1929' ? 0xf2ede4 : 0xe9edf2,
        map: texBank.makeGrandstandTexture(),
        emissive: new THREE.Color(0xffe9c2),
        emissiveIntensity: mapDef.id === 'mc-1929' ? 0.06 : 0.02,
        roughness: 0.68, metalness: 0.14,
      });
      buildingMats.push(bMat);
      const bm = new THREE.Mesh(mergedB, bMat); bm.receiveShadow = true; group.add(bm);
    }
  }

  const treeCount = mapDef.id === 'mc-1929' ? 110 : (isTouchDevice ? 220 : 380);
  const tData = [];
  for (let i = 0; i < treeCount; i++) {
    const idx = Math.floor((i / treeCount) * N), side = i % 2 === 0 ? -1 : 1;
    const off = railOff + 10 + Math.random() * 110;
    const tx = pts[idx].x + rights[idx].x * side * off, tz = pts[idx].z + rights[idx].z * side * off;
    if (nearestTrack(tx, tz).dist < railOff + 7) continue;
    const ty = sampleTerrainY(tx, tz);
    tData.push([tx, ty, tz, 0.85 + Math.random() * 0.65]);
    if (world && off < railOff + 22) {
      const tb = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(tx, ty + 4.0, tz));
      world.createCollider(RAPIER.ColliderDesc.cylinder(4.0, 0.48).setFriction(0.3).setRestitution(0.22), tb);
      ctx.registerBody(tb);
    }
  }
  texBank.buildForest(tData, mapDef.treeColor, group, mapDef.id === 'mc-1929');

  // Stream CC0 .GLB trackside props asynchronously
  Promise.all([
    loadProp(gltfLoader, 'inflatable_start_arch'),
    loadProp(gltfLoader, 'light_tower'),
    loadProp(gltfLoader, 'tire_barrier'),
    loadProp(gltfLoader, 'checkered_flag'),
    loadProp(gltfLoader, 'chevron_sign_left'),
    loadProp(gltfLoader, 'flowering_bush'),
    loadProp(gltfLoader, 'folding_canopy_tent'),
    loadProp(gltfLoader, 'countdown_sign_3_bars'),
    loadProp(gltfLoader, 'countdown_sign_2_bars'),
    loadProp(gltfLoader, 'countdown_sign_1_bar'),
    mapDef.water ? loadProp(gltfLoader, 'palm_tree_small') : Promise.resolve(null),
  ]).then(([archTpl, lightTpl, tireTpl, flagTpl, chevTpl, bushTpl, tentTpl, s3, s2, s1, palmTpl]) => {
    if (isCancelled(token)) return;
    const place = (tpl, pos, yaw, sx) => {
      if (!tpl) return;
      const c = tpl.clone(true); c.position.copy(pos); c.rotation.y = yaw; c.scale.setScalar(sx); group.add(c);
    };
    if (archTpl) {
      const sz = new THREE.Box3().setFromObject(archTpl).getSize(new THREE.Vector3());
      const s = (halfW * 2 + 5.2) / Math.max(sz.x, sz.z, 1);
      place(archTpl, pts[0].clone(), startYaw + (sz.z > sz.x ? Math.PI / 2 : 0), s);
    }
    if (tentTpl) for (let k = -2; k <= 2; k++) { const i = (N + k * 2) % N, p = pts[i].clone().addScaledVector(rights[i], railOff + 5.5); p.y = sampleTerrainY(p.x, p.z); place(tentTpl, p, Math.atan2(-tangents[i].x, -tangents[i].z), 1.8); }
    if (flagTpl) for (const side of [-1, 1]) place(flagTpl, pts[0].clone().addScaledVector(rights[0], side * (halfW + 3.2)), startYaw, 1.9);
    if (lightTpl) for (let i = 0; i < N; i += Math.floor(N / 12)) { const s = i % 2 === 0 ? -1 : 1; place(lightTpl, pts[i].clone().addScaledVector(rights[i], s * (railOff + 2.4)), Math.atan2(-rights[i].x * s, -rights[i].z * s), 2.3); }
    let cc = 0;
    for (let i = 8; i < N - 6; i += 6) {
      if (Math.abs(curvatures[i]) > 0.055 && cc < 28) {
        const out = curvatures[i] > 0 ? -1 : 1, yaw = Math.atan2(-tangents[i].x, -tangents[i].z);
        place(tireTpl, pts[i].clone().addScaledVector(rights[i], out * (railOff - 1.1)), yaw, 1.55);
        place(chevTpl, pts[i].clone().addScaledVector(rights[i], out * (railOff + 0.5)), yaw + (out > 0 ? Math.PI : 0), 1.5);
        if (cc % 3 === 0) [[s3, 6], [s2, 4], [s1, 2]].forEach(([bt, b]) => { const bi = (i - b + N) % N; place(bt, pts[bi].clone().addScaledVector(rights[bi], out * (halfW + 3.4)), Math.atan2(-tangents[bi].x, -tangents[bi].z), 1.45); });
        cc++;
      }
    }
    if (bushTpl) for (let i = 0; i < N; i += 12) { const s = i % 24 === 0 ? 1 : -1, p = pts[i].clone().addScaledVector(rights[i], s * (railOff + 4.8 + (i % 6))); p.y = sampleTerrainY(p.x, p.z); place(bushTpl, p, i * 0.7, 1.75); }
    if (palmTpl) for (let i = 0; i < N; i += 16) { const p = pts[i].clone().addScaledVector(rights[i], -(railOff + 6.0)); p.y = sampleTerrainY(p.x, p.z); place(palmTpl, p, i * 0.5, 2.2); }
  });

  return {
    minSafeWorldY: minTY - 10,
    trafficLights: [],
    trafficPaths: [],
    cityMeta: { pts, coarsePts, halfW, runoffW, bounds: { minX, maxX, minZ, maxZ }, startPos: pts[0].clone(), halfPos: pts[Math.floor(N / 2)].clone(), nearestTrack, isCity: false },
    buildingMats,
    lampMats: [],
    oceanPos: mapDef.water ? new THREE.Vector3(tCX, -1.35, tCZ) : null,
    spawnPos: pts[0].clone(),
    spawnYaw: startYaw,
    tag: mapDef.name.toUpperCase().slice(0, 18),
    label: `${mapDef.name} • Real 3D Circuit`,
    update: () => {},
  };
}

export async function loadCustomMapGlb(url, label, ctx) {
  const { group, world, RAPIER, gltfLoader, token, isCancelled, onStatus } = ctx;
  onStatus?.(40, `Loading 3D map: ${label}...`);
  const gltf = await new Promise((resolve, reject) => gltfLoader.load(url, resolve, undefined, reject));
  if (isCancelled(token)) return null;

  const mapScene = gltf.scene;
  mapScene.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(mapScene), sz = box.getSize(new THREE.Vector3());
  const maxDim = Math.max(sz.x, sz.z, 1);
  if (maxDim > 4500) { mapScene.scale.setScalar(2200 / maxDim); mapScene.updateMatrixWorld(true); box.setFromObject(mapScene); }
  const center = box.getCenter(new THREE.Vector3());
  mapScene.position.set(-center.x, -box.min.y, -center.z);
  mapScene.updateMatrixWorld(true);
  group.add(mapScene);

  const skipRegex = /tree|bush|foliage|leaf|leaves|crowd|spectator|flag|banner|sky|cloud|wire|cable|lamp|glass|wheel|arrow/i;
  let colliderCount = 0, totalTris = 0, roadCandidate = null;
  const meshes = []; mapScene.traverse((o) => { if (o.isMesh && o.geometry) meshes.push(o); });
  const vTmp = new THREE.Vector3();
  for (let mIdx = 0; mIdx < meshes.length; mIdx++) {
    if (isCancelled(token)) return null;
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
      for (let i = 0; i < posAttr.count; i++) {
        vTmp.fromBufferAttribute(posAttr, i).applyMatrix4(obj.matrixWorld);
        wv[i * 3] = vTmp.x; wv[i * 3 + 1] = vTmp.y; wv[i * 3 + 2] = vTmp.z;
      }
      const inds = new Uint32Array(idxAttr ? idxAttr.count : posAttr.count);
      if (idxAttr) for (let i = 0; i < idxAttr.count; i++) inds[i] = idxAttr.getX(i); else for (let i = 0; i < posAttr.count; i++) inds[i] = i;
      const rb = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
      world.createCollider(RAPIER.ColliderDesc.trimesh(wv, inds).setFriction(1.25), rb);
      ctx.registerBody(rb); colliderCount++; totalTris += triCount;
    } catch {}
    if (mIdx % 6 === 5) await new Promise((r) => requestAnimationFrame(r));
  }
  if (world) {
    const safeRb = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0, -1, 0));
    world.createCollider(RAPIER.ColliderDesc.cuboid(5000, 1, 5000).setFriction(1.0), safeRb);
    ctx.registerBody(safeRb);
  }
  const spO = new THREE.Vector3(0, 400, 0);
  if (roadCandidate) { const rb = new THREE.Box3().setFromObject(roadCandidate), rc = rb.getCenter(new THREE.Vector3()); spO.set(rc.x, rb.max.y + 80, rc.z); }
  const hits = new THREE.Raycaster(spO, new THREE.Vector3(0, -1, 0), 0, 900).intersectObject(group, true);
  const sp = hits.length ? hits[0].point.clone().add(new THREE.Vector3(0, 0.8, 0)) : new THREE.Vector3(0, 2, 0);

  return {
    minSafeWorldY: -14,
    trafficLights: [],
    trafficPaths: [],
    cityMeta: null,
    buildingMats: [],
    lampMats: [],
    oceanPos: null,
    spawnPos: sp,
    spawnYaw: 0,
    tag: label.toUpperCase().slice(0, 18),
    label: `${label} • ${colliderCount} colliders`,
    update: () => {},
  };
}
