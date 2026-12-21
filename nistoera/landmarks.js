// nistoera/landmarks.js — Los Bay City v3 Districts: Airport, Docks, Observatory, Garages, Ferris Wheel & Helicopter
import * as THREE from 'three';

function makeCanvasSign(w, h, bg, fg, title, sub = '') {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = fg; ctx.lineWidth = 8; ctx.strokeRect(8, 8, w - 16, h - 16);
  ctx.fillStyle = fg; ctx.font = `900 ${Math.round(h * 0.42)}px Inter, Arial, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(title, w / 2, sub ? h * 0.40 : h * 0.50);
  if (sub) {
    ctx.fillStyle = '#ffffff'; ctx.font = `700 ${Math.round(h * 0.2)}px monospace`;
    ctx.fillText(sub, w / 2, h * 0.74);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeRunwayTexture() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 1024;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#2d3138'; ctx.fillRect(0, 0, 512, 1024);
  // Subtle rubber streaks
  for (let i = 0; i < 6000; i++) {
    const v = 38 + Math.floor(Math.random() * 20);
    ctx.fillStyle = `rgb(${v},${v + 1},${v + 3})`;
    ctx.fillRect(Math.random() * 512, Math.random() * 1024, 3, 6);
  }
  // White side edge stripes
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(18, 0, 14, 1024); ctx.fillRect(480, 0, 14, 1024);
  // Threshold piano keys (both ends)
  for (let x = 58; x < 454; x += 48) {
    if (Math.abs(x - 242) < 30) continue;
    ctx.fillRect(x, 34, 28, 86);
    ctx.fillRect(x, 904, 28, 86);
  }
  // Centerline dashes
  for (let y = 165; y < 860; y += 92) ctx.fillRect(249, y, 14, 52);
  // Runway numbers
  ctx.fillStyle = '#f8fafc'; ctx.font = '900 84px monospace'; ctx.textAlign = 'center';
  ctx.fillText('09', 256, 200);
  ctx.save(); ctx.translate(256, 824); ctx.rotate(Math.PI); ctx.fillText('27', 0, 0); ctx.restore();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

function makeHelipadTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#333942'; ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = '#ffd60a'; ctx.lineWidth = 14;
  ctx.beginPath(); ctx.arc(128, 128, 102, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(82, 68, 22, 120); ctx.fillRect(152, 68, 22, 120); ctx.fillRect(82, 118, 92, 20);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeContainerTexture(hex) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = hex; ctx.fillRect(0, 0, 256, 128);
  for (let x = 8; x < 248; x += 14) {
    ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.fillRect(x, 6, 4, 116);
    ctx.fillStyle = 'rgba(255,255,255,0.10)'; ctx.fillRect(x + 4, 6, 2, 116);
  }
  ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 6; ctx.strokeRect(3, 3, 250, 122);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function buildLosBayLandmarks(group, addStaticBox, isTouchDevice, lampMats) {
  const serviceBays = []; // Interactive Pay-n-Spray & Gas Stations
  const animHooks = [];
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.4, metalness: 0.72 });
  const concMat = new THREE.MeshStandardMaterial({ color: 0xc2c7cf, roughness: 0.85 });
  const darkConc = new THREE.MeshStandardMaterial({ color: 0x3b4048, roughness: 0.80 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x1a334e, roughness: 0.1, metalness: 0.88 });
  const bulbAmber = new THREE.MeshBasicMaterial({ color: 0xffd60a });
  const bulbCyan = new THREE.MeshBasicMaterial({ color: 0x32ade6 });
  const bulbGreen = new THREE.MeshBasicMaterial({ color: 0x30d158 });
  lampMats.push(bulbAmber, bulbCyan, bulbGreen);

  // =========================================================================
  // 1. BAY INTERNATIONAL AIRPORT (West Extension: 460m Runway 09/27, Tower, 2 Hangars!)
  // =========================================================================
  const aptX = -342, aptZ = -10;
  const aptApron = new THREE.Mesh(new THREE.BoxGeometry(118, 0.22, 476), darkConc);
  aptApron.position.set(aptX, -0.05, aptZ); aptApron.receiveShadow = true; group.add(aptApron);
  addStaticBox(aptX, -1.0, aptZ, 124, 2.0, 480, 0, 0, 1.32);

  // Connecting Taxiway linking West Coastal Expressway (x=-232) to Airport!
  const taxi = new THREE.Mesh(new THREE.BoxGeometry(66, 0.14, 28), darkConc);
  taxi.position.set(-268, 0.02, -40); taxi.receiveShadow = true; group.add(taxi);

  const runway = new THREE.Mesh(
    new THREE.PlaneGeometry(38, 456),
    new THREE.MeshStandardMaterial({ map: makeRunwayTexture(), roughness: 0.76, polygonOffset: true, polygonOffsetFactor: -2 })
  );
  runway.rotation.x = -Math.PI / 2; runway.position.set(aptX, 0.095, aptZ); runway.receiveShadow = true;
  group.add(runway);

  // Runway edge guide lights
  for (let z = -220; z <= 220; z += 44) {
    for (const dx of [-20.5, 20.5]) {
      const l = new THREE.Mesh(new THREE.SphereGeometry(0.45, 6, 6), z > 150 || z < -150 ? bulbAmber : bulbCyan);
      l.position.set(aptX + dx, 0.45, aptZ + z); group.add(l);
    }
  }

  // Airport Control Tower
  const twX = aptX - 42, twZ = -70;
  const shaft = new THREE.Mesh(new THREE.BoxGeometry(8.5, 36, 8.5), concMat);
  shaft.position.set(twX, 18, twZ); group.add(shaft);
  const cab = new THREE.Mesh(new THREE.CylinderGeometry(8.2, 5.8, 6.2, 8), glassMat);
  cab.position.set(twX, 38.5, twZ); group.add(cab);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(9.0, 8.4, 1.6, 8), steelMat);
  cap.position.set(twX, 42.2, twZ); group.add(cap);
  const radarBar = new THREE.Mesh(new THREE.BoxGeometry(9.0, 1.2, 0.6), bulbCyan);
  radarBar.position.set(twX, 45.2, twZ); group.add(radarBar);
  addStaticBox(twX, 18, twZ, 9, 36, 9, 0, 0, 0.3);
  animHooks.push((dt) => { radarBar.rotation.y += dt * 1.4; });

  // 2 Open Drive-Through Hangars (cleanly offset roof prevents edge flicker!)
  const hangarMat = new THREE.MeshStandardMaterial({ color: 0xd8dee6, roughness: 0.48, metalness: 0.38 });
  [-155, 110].forEach((hz) => {
    const hx = aptX - 38;
    const roof = new THREE.Mesh(new THREE.BoxGeometry(28.4, 1.4, 42.4), steelMat);
    roof.position.set(hx, 12.22, hz); group.add(roof);
    for (const sx of [-13.4, 13.4]) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(1.2, 11.4, 41.8), hangarMat);
      wall.position.set(hx + sx, 5.7, hz); group.add(wall);
      addStaticBox(hx + sx, 5.7, hz, 1.4, 11.4, 41.8, 0, 0, 0.3);
    }
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(18, 4), new THREE.MeshBasicMaterial({ map: makeCanvasSign(512, 128, '#0f172a', '#38bdf8', 'BAY AIR HANGAR'), side: THREE.DoubleSide }));
    sign.position.set(hx, 14.4, hz + 21.3); group.add(sign);
  });

  // Parked Twin-Engine Commercial Jet Silhouette on Airport Apron!
  const jet = new THREE.Group();
  const jWhite = new THREE.MeshStandardMaterial({ color: 0xf4f6f9, roughness: 0.25, metalness: 0.35 });
  const jBlue = new THREE.MeshStandardMaterial({ color: 0x0a64b8, roughness: 0.3, metalness: 0.4 });
  const fuse = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.0, 26, 12), jWhite);
  fuse.rotation.x = Math.PI / 2; fuse.position.y = 4.2; jet.add(fuse);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(2.08, 12, 10), jWhite);
  nose.scale.set(1, 0.9, 1.7); nose.position.set(0, 4.2, -13); jet.add(nose);
  const wings = new THREE.Mesh(new THREE.BoxGeometry(28, 0.48, 5.6), jWhite);
  wings.position.set(0, 3.8, -1.0); jet.add(wings);
  const tailF = new THREE.Mesh(new THREE.BoxGeometry(0.45, 7.2, 4.8), jBlue);
  tailF.position.set(0, 7.8, 11.2); jet.add(tailF);
  const hStab = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.35, 3.0), jWhite);
  hStab.position.set(0, 4.4, 11.6); jet.add(hStab);
  [-6.8, 6.8].forEach((ex) => {
    const eng = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 3.6, 10), steelMat);
    eng.rotation.x = Math.PI / 2; eng.position.set(ex, 2.8, -2.5); jet.add(eng);
  });
  jet.position.set(aptX - 38, 0, -24); jet.rotation.y = Math.PI / 2.2;
  group.add(jet);

  // =========================================================================
  // 2. INDUSTRIAL CONTAINER DOCKYARD (South Waterfront: Cranes + Stacked Containers!)
  // =========================================================================
  const dockX = 76, dockZ = 318;
  const dockPad = new THREE.Mesh(new THREE.BoxGeometry(220, 0.25, 108), darkConc);
  dockPad.position.set(dockX, -0.04, dockZ); dockPad.receiveShadow = true; group.add(dockPad);
  addStaticBox(dockX, -1.0, dockZ, 224, 2.0, 114, 0, 0, 1.24);

  const contCols = ['#c2362a', '#0a64b8', '#1f7a4c', '#d97706', '#334155'];
  const contMats = contCols.map((hex) => new THREE.MeshStandardMaterial({ map: makeContainerTexture(hex), roughness: 0.65, metalness: 0.28 }));
  const cGeo = new THREE.BoxGeometry(12.2, 3.4, 3.8);
  let ci = 0;
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 5; col++) {
      const cx = dockX - 78 + col * 36;
      const cz = dockZ - 32 + row * 19;
      if (col === 2 && row === 1) continue; // open drift lane!
      const stack = (row + col) % 3 === 0 ? 2 : 1;
      for (let st = 0; st < stack; st++) {
        const m = new THREE.Mesh(cGeo, contMats[(ci++) % contMats.length]);
        m.position.set(cx, 1.7 + st * 3.45, cz); m.receiveShadow = true; group.add(m);
      }
      addStaticBox(cx, stack * 1.75, cz, 12.2, stack * 3.5, 3.8, 0, 0, 0.35);
    }
  }

  // 2 Towering Port Gantry Cranes
  const craneYellow = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.45, metalness: 0.45 });
  [dockX - 36, dockX + 54].forEach((gx) => {
    const cz = dockZ + 38;
    for (const sx of [-6, 6]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(1.6, 36, 1.6), craneYellow);
      leg.position.set(gx + sx, 18, cz); group.add(leg);
      addStaticBox(gx + sx, 18, cz, 1.8, 36, 1.8, 0, 0, 0.2);
    }
    const boom = new THREE.Mesh(new THREE.BoxGeometry(16, 2.2, 54), craneYellow);
    boom.position.set(gx, 36, cz - 4); group.add(boom);
    const tower = new THREE.Mesh(new THREE.BoxGeometry(14, 14, 3), craneYellow);
    tower.position.set(gx, 43, cz); group.add(tower);
  });

  // =========================================================================
  // 3. VINEHILL OBSERVATORY & DRIVABLE MOUNTAIN RAMP (North-West Hilltop!)
  // =========================================================================
  const obsX = -240, obsZ = -345, obsY = 18.2;
  // Smooth straight elevated switchback ramp connecting North Expressway (z=-232) up to Summit!
  const rLen = 104, rH = obsY, hyp = Math.hypot(rLen, rH), rAng = Math.atan2(rH, rLen);
  const rampDeck = new THREE.Mesh(new THREE.BoxGeometry(13.5, 1.0, hyp), darkConc);
  rampDeck.position.set(obsX, rH / 2 - 0.35, -284);
  rampDeck.rotation.x = rAng; rampDeck.receiveShadow = true; group.add(rampDeck);
  addStaticBox(obsX, rH / 2 - 0.35, -284, 13.5, 1.0, hyp, 0, rAng, 1.28);

  // Summit concrete plaza + iconic white triple-dome Observatory!
  const plaza = new THREE.Mesh(new THREE.BoxGeometry(62, 2.0, 52), concMat);
  plaza.position.set(obsX, obsY - 0.85, obsZ); plaza.receiveShadow = true; group.add(plaza);
  addStaticBox(obsX, obsY - 0.85, obsZ, 62, 2.0, 52, 0, 0, 1.25);

  const obsWhite = new THREE.MeshStandardMaterial({ color: 0xf4f5f7, roughness: 0.42, metalness: 0.12 });
  const baseHall = new THREE.Mesh(new THREE.BoxGeometry(36, 9, 18), obsWhite);
  baseHall.position.set(obsX, obsY + 4.5, obsZ - 14); group.add(baseHall);
  const mainDome = new THREE.Mesh(new THREE.SphereGeometry(8.5, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2), obsWhite);
  mainDome.position.set(obsX, obsY + 9, obsZ - 14); group.add(mainDome);
  [-14, 14].forEach((dx) => {
    const sm = new THREE.Mesh(new THREE.SphereGeometry(4.6, 12, 10, 0, Math.PI * 2, 0, Math.PI / 2), obsWhite);
    sm.position.set(obsX + dx, obsY + 9, obsZ - 14); group.add(sm);
  });
  addStaticBox(obsX, obsY + 4.5, obsZ - 14, 36, 9, 18, 0, 0, 0.4);

  // =========================================================================
  // 4. INTERACTIVE PAY-N-SPRAY REPAIR GARAGES (2) & BAY FUEL STATIONS (3)
  // =========================================================================
  const buildServiceBay = (x, z, rotY, title, colorHex, kind) => {
    const sg = new THREE.Group();
    sg.position.set(x, 0, z); sg.rotation.y = rotY;
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(16, 0.9, 11), steelMat);
    canopy.position.set(0, 5.4, 0); sg.add(canopy);
    for (const sx of [-6.8, 6.8]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.9, 5.4, 0.9), steelMat);
      col.position.set(sx, 2.7, -4.4); sg.add(col);
      const col2 = col.clone(); col2.position.z = 4.4; sg.add(col2);
    }
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(14, 2.8),
      new THREE.MeshBasicMaterial({ map: makeCanvasSign(512, 112, '#090c12', colorHex, title), side: THREE.DoubleSide })
    );
    sign.position.set(0, 6.4, 5.6); sg.add(sign);
    // Glowing interactive floor pad
    const pad = new THREE.Mesh(
      new THREE.PlaneGeometry(12, 8.5),
      new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.24, polygonOffset: true, polygonOffsetFactor: -3 })
    );
    pad.rotation.x = -Math.PI / 2; pad.position.y = 0.13; sg.add(pad);
    group.add(sg);
    serviceBays.push({ x, z, radius: 9.0, kind, title, cooldown: 0, pad });
  };

  buildServiceBay(-78, 8, Math.PI / 2, 'PAY & SPRAY', '#30d158', 'spray');
  buildServiceBay(146, 152, 0, 'PAY & SPRAY', '#30d158', 'spray');
  buildServiceBay(26, -158, 0, 'BAY FUEL + NITRO', '#32ade6', 'fuel');
  buildServiceBay(-188, -112, Math.PI / 2, 'BAY FUEL + NITRO', '#32ade6', 'fuel');
  buildServiceBay(192, -162, 0, 'BAY FUEL + NITRO', '#32ade6', 'fuel');

  // =========================================================================
  // 5. ROTATING FERRIS WHEEL ON BOARDWALK PIER + HELIPAD
  // =========================================================================
  const fwX = 406, fwZ = 112;
  const fwMount = new THREE.Group();
  fwMount.position.set(fwX, 17.5, fwZ);
  fwMount.rotation.y = Math.PI / 2;
  const fwHub = new THREE.Group();
  fwMount.add(fwHub);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(13.5, 0.42, 8, 28), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3, metalness: 0.6 }));
  fwHub.add(rim);
  const rim2 = rim.clone(); rim2.position.z = 2.6; fwHub.add(rim2);
  const spokeMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
  const gondolaCols = [0xff3b30, 0xffd60a, 0x30d158, 0x0a84ff, 0xf97316];
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 27, 5), spokeMat);
    sp.rotation.z = a; sp.position.z = 1.3; fwHub.add(sp);
    const gond = new THREE.Mesh(new THREE.BoxGeometry(2.0, 1.8, 2.2), new THREE.MeshStandardMaterial({ color: gondolaCols[k % gondolaCols.length], roughness: 0.35 }));
    gond.position.set(Math.cos(a) * 13.5, Math.sin(a) * 13.5, 1.3);
    fwHub.add(gond);
  }
  const legL = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.72, 21, 6), steelMat);
  legL.position.set(fwX, 9.5, fwZ - 6.8); legL.rotation.x = 0.24; group.add(legL);
  const legR = legL.clone(); legR.position.z = fwZ + 6.8; legR.rotation.x = -0.24; group.add(legR);
  group.add(fwMount);
  animHooks.push((dt) => { fwHub.rotation.z += dt * 0.28; });

  // Helipad H on South-East Plaza
  const heliPad = new THREE.Mesh(
    new THREE.PlaneGeometry(18, 18),
    new THREE.MeshStandardMaterial({ map: makeHelipadTexture(), roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2 })
  );
  heliPad.rotation.x = -Math.PI / 2; heliPad.position.set(168, 0.14, 168); group.add(heliPad);

  // =========================================================================
  // 6. CIRCLING NEWS / POLICE HELICOPTER WITH SWEEPING SPOTLIGHT BEAM!
  // =========================================================================
  const heli = new THREE.Group();
  const hBody = new THREE.Mesh(new THREE.BoxGeometry(2.8, 2.2, 7.6), new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.3, metalness: 0.7 }));
  heli.add(hBody);
  const hTail = new THREE.Mesh(new THREE.BoxGeometry(0.85, 1.1, 6.2), new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.3, metalness: 0.7 }));
  hTail.position.set(0, 0.5, 6.4); heli.add(hTail);
  const hGlass = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.4, 2.8), glassMat);
  hGlass.position.set(0, 0.35, -3.2); heli.add(hGlass);
  const mainRotor = new THREE.Mesh(new THREE.BoxGeometry(15.5, 0.14, 0.65), steelMat);
  mainRotor.position.set(0, 1.65, -0.2); heli.add(mainRotor);
  const tailRotor = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.8, 0.38), steelMat);
  tailRotor.position.set(0.55, 0.8, 9.2); heli.add(tailRotor);
  const heliBeam = new THREE.Mesh(
    new THREE.ConeGeometry(16, 68, 12, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.10, side: THREE.DoubleSide, depthWrite: false })
  );
  heliBeam.position.set(0, -34, -8); heliBeam.rotation.x = 0.22;
  heli.add(heliBeam);
  group.add(heli);

  let hAng = 0;
  animHooks.push((dt, now, playerPos, wantedStars) => {
    hAng += dt * (wantedStars > 0 ? 0.38 : 0.16);
    mainRotor.rotation.y += dt * 26;
    tailRotor.rotation.x += dt * 32;
    const cx = wantedStars > 0 ? playerPos.x : 0;
    const cz = wantedStars > 0 ? playerPos.z : 0;
    const rad = wantedStars > 0 ? 48 : 135;
    const hx = cx + Math.cos(hAng) * rad;
    const hz = cz + Math.sin(hAng) * rad;
    heli.position.set(hx, 68 + Math.sin(now * 0.0012) * 3.5, hz);
    heli.rotation.y = Math.atan2(Math.sin(hAng), -Math.cos(hAng)) + Math.PI / 2;
    heliBeam.visible = wantedStars > 0 || !isTouchDevice;
  });

  // =========================================================================
  // 7. HIGHWAY DIRECTIONAL SIGNBOARDS
  // =========================================================================
  [
    [-198, -12, '← AIRPORT', 'RUNWAY 09/27', Math.PI / 2],
    [18, 212, '↓ DOCKYARD', 'CONTAINERS', 0],
    [-212, -214, '↑ OBSERVATORY', 'VINEHILL', 0],
    [214, 18, '→ BRIDGE & PIER', 'COASTAL BAY', -Math.PI / 2],
  ].forEach(([sx, sz, t1, t2, ry]) => {
    const sg = new THREE.Group();
    sg.position.set(sx, 0, sz); sg.rotation.y = ry;
    const p1 = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 7.2, 6), steelMat);
    p1.position.set(-4.2, 3.6, 0); sg.add(p1);
    const p2 = p1.clone(); p2.position.x = 4.2; sg.add(p2);
    const board = new THREE.Mesh(
      new THREE.PlaneGeometry(10.4, 3.4),
      new THREE.MeshBasicMaterial({ map: makeCanvasSign(512, 168, '#065f46', '#f8fafc', t1, t2), side: THREE.DoubleSide })
    );
    board.position.set(0, 6.8, 0); sg.add(board);
    group.add(sg);
  });

  // Coastal Bay Lighthouse with Rotating Beacon on South-East Point!
  const lhX = 310, lhZ = 212;
  const lhTower = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 3.2, 26, 12), new THREE.MeshStandardMaterial({ color: 0xf4f5f7, roughness: 0.65 }));
  lhTower.position.set(lhX, 13, lhZ); group.add(lhTower);
  const lhStripe = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.7, 7, 12), new THREE.MeshStandardMaterial({ color: 0xc2362a, roughness: 0.6 }));
  lhStripe.position.set(lhX, 14, lhZ); group.add(lhStripe);
  const lhBeacon = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.9, 10), new THREE.MeshBasicMaterial({ color: 0xfff5d6, transparent: true, opacity: 0.55 }));
  lhBeacon.position.set(lhX, 27.2, lhZ); group.add(lhBeacon);
  addStaticBox(lhX, 13, lhZ, 6.2, 26, 6.2, 0, 0, 0.3);
  animHooks.push((dt) => { lhBeacon.rotation.y += dt * 1.1; });

  const update = (dt, now, playerPos, wantedStars, onServiceBay) => {
    for (let i = 0; i < animHooks.length; i++) animHooks[i](dt, now, playerPos, wantedStars);
    for (let i = 0; i < serviceBays.length; i++) {
      const sb = serviceBays[i];
      if (sb.cooldown > 0) sb.cooldown -= dt;
      sb.pad.material.opacity = 0.16 + Math.sin(now * 0.004 + i) * 0.10;
      if (sb.cooldown <= 0 && Math.hypot(playerPos.x - sb.x, playerPos.z - sb.z) < sb.radius && playerPos.y < 4.5) {
        sb.cooldown = 7.0;
        onServiceBay?.(sb);
      }
    }
  };

  return { serviceBays, update };
}
