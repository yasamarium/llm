// nistoera/textures.js — High-Res Procedural + Poly Haven CC0 PBR Texture Atlas Factory
import * as THREE from 'three';
import { PBR_TEX_URLS } from './data.js';

export function mergeGeomsSimple(geoms) {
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

export function applyWorldBoxUVs(geom, scale = 0.08) {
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

export class TextureBank {
  constructor(texLoader, isLowPower = false, maxAniso = 8) {
    this.texLoader = texLoader;
    this.aniso = isLowPower ? Math.min(8, maxAniso) : Math.min(16, maxAniso);
    this.pbr = {
      ready: false,
      asphaltDiff: null, asphaltNor: null, asphaltRough: null,
      gravelDiff: null,
      grassDiff: null, grassNor: null, grassRough: null,
      concreteDiff: null, concreteNor: null, concreteRough: null,
      woodDiff: null, woodNor: null,
    };
    this.pineCard = null;
    this.leafCard = null;
    this.bark = null;
    this.buildingPalettes = [];
    this.grandstand = null;
    this.sidewalk = null;
    this.billboards = [];
    this.sunFlare = null;
    this.contactShadow = null;
    this.rampChevron = null;
    this.crosswalk = null;
    this.asphaltBump = null;
    this.smokePuff = null;
    this.smokePuffs = [];
  }

  _loadSafe(url, srgb = true) {
    return new Promise((resolve) => {
      this.texLoader.load(url, (t) => {
        t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping;
        t.anisotropy = this.aniso;
        if (srgb) t.colorSpace = THREE.SRGBColorSpace;
        resolve(t);
      }, undefined, () => resolve(null));
    });
  }

  async loadRemotePBR(timeoutMs = 3600) {
    if (this.pbr.ready) return this.pbr;
    const p = Promise.all([
      this._loadSafe(PBR_TEX_URLS.asphaltDiff, true),
      this._loadSafe(PBR_TEX_URLS.asphaltNor, false),
      this._loadSafe(PBR_TEX_URLS.asphaltRough, false),
      this._loadSafe(PBR_TEX_URLS.gravelDiff, true),
      this._loadSafe(PBR_TEX_URLS.grassDiff, true),
      this._loadSafe(PBR_TEX_URLS.grassNor, false),
      this._loadSafe(PBR_TEX_URLS.grassRough, false),
      this._loadSafe(PBR_TEX_URLS.concreteDiff, true),
      this._loadSafe(PBR_TEX_URLS.concreteNor, false),
      this._loadSafe(PBR_TEX_URLS.concreteRough, false),
      this._loadSafe(PBR_TEX_URLS.woodDiff, true),
      this._loadSafe(PBR_TEX_URLS.woodNor, false),
    ]).then(([
      asphaltDiff, asphaltNor, asphaltRough,
      gravelDiff,
      grassDiff, grassNor, grassRough,
      concreteDiff, concreteNor, concreteRough,
      woodDiff, woodNor,
    ]) => {
      this.pbr = {
        ready: true,
        asphaltDiff, asphaltNor, asphaltRough,
        gravelDiff,
        grassDiff, grassNor, grassRough,
        concreteDiff, concreteNor, concreteRough,
        woodDiff, woodNor,
      };
      return this.pbr;
    });
    return Promise.race([p, new Promise((r) => setTimeout(() => r(this.pbr), timeoutMs))]);
  }

  ensureProcedural() {
    if (this.pineCard) return;
    this._buildFoliageAndBark();
    this._buildBuildingPalettes();
    this.sidewalk = this._makeSidewalkTex();
    this.rampChevron = this._makeRampTex();
    this.crosswalk = this._makeCrosswalkTex();
    this.billboards = this._makeBillboardTextures();
    this.sunFlare = this._makeSunFlareTex();
    this.contactShadow = this._makeContactShadowTex();
    this.asphaltBump = this._makeAsphaltBumpTex();
    this.smokePuffs = [0, 1, 2].map((seed) => this._makeSmokePuffTex(seed));
    this.smokePuff = this.smokePuffs[0];
  }

  _makeSmokePuffTex(seed = 0) {
    // Multi-lobe turbulent volumetric smoke puff w/ shadowed underside & wispy edges
    const c = document.createElement('canvas'); c.width = 160; c.height = 160;
    const ctx = c.getContext('2d');
    const rnd = (n) => { const s = Math.sin(seed * 91.7 + n * 12.9898) * 43758.5453; return s - Math.floor(s); };
    // Soft outer billowing halo
    const og = ctx.createRadialGradient(80, 78, 8, 80, 80, 74);
    og.addColorStop(0.0, 'rgba(255,255,255,0.52)');
    og.addColorStop(0.42, 'rgba(242,245,250,0.28)');
    og.addColorStop(0.75, 'rgba(218,224,234,0.09)');
    og.addColorStop(1.0, 'rgba(218,224,234,0.0)');
    ctx.fillStyle = og; ctx.fillRect(0, 0, 160, 160);
    // 14 overlapping irregular cloud lobes (bright crown, subtle shaded bottom!)
    for (let i = 0; i < 14; i++) {
      const a = rnd(i * 3.1) * Math.PI * 2;
      const dist = 10 + rnd(i * 5.7) * 34;
      const bx = 80 + Math.cos(a) * dist;
      const by = 80 + Math.sin(a) * dist;
      const br = 22 + rnd(i * 7.3) * 26;
      const shade = by > 86 ? 210 : 252;
      const alpha = 0.22 + rnd(i * 9.1) * 0.24;
      const g = ctx.createRadialGradient(bx, by - 4, 2, bx, by, br);
      g.addColorStop(0.0, `rgba(${shade},${shade + 2},${Math.min(255, shade + 6)},${alpha})`);
      g.addColorStop(0.55, `rgba(${shade - 10},${shade - 8},${shade - 2},${alpha * 0.45})`);
      g.addColorStop(1.0, `rgba(210,216,226,0.0)`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 160, 160);
    }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  _makeAsphaltBumpTex() {
    const c = document.createElement('canvas'); c.width = 256; c.height = 256;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#808080'; ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 18000; i++) {
      const v = 90 + Math.floor(Math.random() * 82);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping;
    return t;
  }

  _buildFoliageAndBark() {
    // Pine conifer bough alpha-cutout card
    const pC = document.createElement('canvas'); pC.width = 256; pC.height = 256;
    const pCtx = pC.getContext('2d');
    pCtx.strokeStyle = '#3b2b1d'; pCtx.lineWidth = 5;
    pCtx.beginPath(); pCtx.moveTo(128, 250); pCtx.lineTo(128, 18); pCtx.stroke();
    for (let row = 0; row < 13; row++) {
      const y = 232 - row * 17, span = (1 - row / 14.5) * 106 + 10;
      for (let side = -1; side <= 1; side += 2) {
        for (let b = 0; b < 5; b++) {
          const bx = 128 + side * (b / 4) * span, by = y + b * 2.2 - row * 0.4;
          const g = 66 + Math.floor(Math.random() * 44) + row * 2;
          pCtx.strokeStyle = `rgb(${Math.floor(g * 0.42)},${g},${Math.floor(g * 0.36)})`;
          pCtx.lineWidth = 3.2;
          for (let n = 0; n < 7; n++) {
            const ang = side * (0.2 + n * 0.28) - Math.PI / 2 + (Math.random() - 0.5) * 0.35;
            const len = 14 + Math.random() * 14;
            pCtx.beginPath(); pCtx.moveTo(bx, by); pCtx.lineTo(bx + Math.cos(ang) * len, by + Math.sin(ang) * len); pCtx.stroke();
          }
        }
      }
    }
    this.pineCard = new THREE.CanvasTexture(pC);
    this.pineCard.colorSpace = THREE.SRGBColorSpace; this.pineCard.anisotropy = 4;

    // Broadleaf oak/street tree card
    const lC = document.createElement('canvas'); lC.width = 256; lC.height = 256;
    const lCtx = lC.getContext('2d');
    for (let i = 0; i < 180; i++) {
      const a = Math.random() * Math.PI * 2, rad = Math.pow(Math.random(), 0.65) * 96;
      const g = 82 + Math.floor(Math.random() * 58);
      lCtx.fillStyle = `rgb(${Math.floor(g * 0.50)},${g},${Math.floor(g * 0.34)})`;
      lCtx.save(); lCtx.translate(128 + Math.cos(a) * rad, 128 + Math.sin(a) * rad); lCtx.rotate(Math.random() * Math.PI);
      lCtx.beginPath(); lCtx.ellipse(0, 0, 14 + Math.random() * 8, 8 + Math.random() * 5, 0, 0, Math.PI * 2); lCtx.fill(); lCtx.restore();
    }
    this.leafCard = new THREE.CanvasTexture(lC);
    this.leafCard.colorSpace = THREE.SRGBColorSpace; this.leafCard.anisotropy = 4;

    // Bark
    const bC = document.createElement('canvas'); bC.width = 128; bC.height = 256;
    const bCtx = bC.getContext('2d');
    bCtx.fillStyle = '#523c28'; bCtx.fillRect(0, 0, 128, 256);
    for (let i = 0; i < 420; i++) {
      const v = Math.floor((Math.random() - 0.5) * 28);
      bCtx.fillStyle = `rgb(${82 + v},${60 + v},${40 + v})`;
      bCtx.fillRect(Math.random() * 128, Math.random() * 256, 4 + Math.random() * 5, 18 + Math.random() * 35);
    }
    this.bark = new THREE.CanvasTexture(bC);
    this.bark.colorSpace = THREE.SRGBColorSpace;
    this.bark.wrapS = THREE.RepeatWrapping; this.bark.wrapT = THREE.RepeatWrapping;
  }

  _buildBuildingPalettes() {
    const specs = [
      { wall: '#28364a', glow: '#ffd699', mullion: '#5a708c', lit: 0.34, rows: 24, cols: 10 }, // Glass Curtain Financial
      { wall: '#d6cfc2', glow: '#ffe7ba', mullion: '#b8b0a2', lit: 0.28, rows: 16, cols: 8 },  // Warm Limestone Art-Deco
      { wall: '#2e333c', glow: '#8be0ff', mullion: '#475060', lit: 0.38, rows: 20, cols: 8 },  // Modern Cyber Office
      { wall: '#c9bfb2', glow: '#ffd28e', mullion: '#9b9185', lit: 0.24, rows: 12, cols: 6 },  // Coastal Hotel / Suites
      { wall: '#464d59', glow: '#ffdfaa', mullion: '#687180', lit: 0.30, rows: 18, cols: 9 },  // Steel Mid-Rise
      { wall: '#b8765c', glow: '#ffe3a8', mullion: '#965c45', lit: 0.26, rows: 10, cols: 6 },  // Terracotta Apartments
    ];
    this.buildingPalettes = specs.map((sp) => {
      const c = document.createElement('canvas'); c.width = 256; c.height = 512;
      const ctx = c.getContext('2d');
      ctx.fillStyle = sp.wall; ctx.fillRect(0, 0, 256, 512);
      const emC = document.createElement('canvas'); emC.width = 256; emC.height = 512;
      const ectx = emC.getContext('2d');
      ectx.fillStyle = '#000'; ectx.fillRect(0, 0, 256, 512);

      const cw = 256 / sp.cols, ch = 512 / sp.rows;
      for (let r = 0; r < sp.rows; r++) {
        // Horizontal architectural slab band
        ctx.fillStyle = sp.mullion;
        ctx.fillRect(0, r * ch, 256, 3);
        for (let col = 0; col < sp.cols; col++) {
          const px = col * cw + 3, py = r * ch + 5, pw = cw - 6, ph = ch - 8;
          const s = 26 + Math.floor(Math.random() * 44);
          ctx.fillStyle = `rgb(${s},${s + 14},${s + 30})`;
          ctx.fillRect(px, py, pw, ph);
          // Window highlight gradient reflection
          ctx.fillStyle = 'rgba(180,220,255,0.14)';
          ctx.fillRect(px, py, pw, ph * 0.35);
          if (Math.random() < sp.lit) {
            ectx.fillStyle = Math.random() < 0.2 ? '#7dd3fc' : sp.glow;
            ectx.globalAlpha = 0.65 + Math.random() * 0.35;
            ectx.fillRect(px, py, pw, ph);
            ectx.globalAlpha = 1;
          }
        }
      }
      const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace;
      map.wrapS = THREE.RepeatWrapping; map.wrapT = THREE.RepeatWrapping; map.anisotropy = this.aniso;
      const emissiveMap = new THREE.CanvasTexture(emC); emissiveMap.colorSpace = THREE.SRGBColorSpace;
      emissiveMap.wrapS = THREE.RepeatWrapping; emissiveMap.wrapT = THREE.RepeatWrapping;
      return { map, emissiveMap };
    });
  }

  makeRoadTexture(multiLane = true, isHighway = false) {
    const sz = 512;
    const c = document.createElement('canvas'); c.width = sz; c.height = sz;
    const ctx = c.getContext('2d');
    const baseImg = this.pbr.asphaltDiff?.image;
    if (baseImg) {
      ctx.drawImage(baseImg, 0, 0, sz, sz);
      ctx.fillStyle = 'rgba(56,62,72,0.24)'; ctx.fillRect(0, 0, sz, sz);
    } else {
      ctx.fillStyle = '#444a54'; ctx.fillRect(0, 0, sz, sz);
      for (let i = 0; i < 18000; i++) {
        const v = 56 + Math.floor(Math.random() * 28);
        ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
        ctx.fillRect(Math.random() * sz, Math.random() * sz, 2, 2);
      }
    }
    // Subtle worn asphalt tone variation (smooth — no harsh stripes!)
    if (multiLane) {
      ctx.fillStyle = 'rgba(18,20,26,0.08)';
      [0.24, 0.76].forEach((f) => ctx.fillRect(sz * f - 24, 0, 48, sz));
    } else {
      const grad = ctx.createLinearGradient(0, 0, sz, 0);
      grad.addColorStop(0, 'rgba(0,0,0,0.08)');
      grad.addColorStop(0.5, 'rgba(255,255,255,0.03)');
      grad.addColorStop(1, 'rgba(0,0,0,0.08)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, sz, sz);
    }
    // Crisp white edge shoulders
    ctx.fillStyle = 'rgba(250,252,255,0.95)';
    ctx.fillRect(8, 0, 12, sz); ctx.fillRect(sz - 20, 0, 12, sz);
    if (multiLane) {
      // Double yellow median line (authentic American/GTA highway feel!)
      ctx.fillStyle = isHighway ? '#f5b700' : '#ffcf40';
      ctx.fillRect(sz / 2 - 9, 0, 5, sz);
      ctx.fillRect(sz / 2 + 4, 0, 5, sz);
      // Dashed lane dividers
      ctx.fillStyle = 'rgba(248,250,255,0.86)';
      for (let y = 0; y < sz; y += 96) {
        ctx.fillRect(sz * 0.255 - 3, y + 14, 6, 42);
        ctx.fillRect(sz * 0.745 - 3, y + 14, 6, 42);
      }
    } else {
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      for (let y = 0; y < sz; y += 96) ctx.fillRect(sz / 2 - 3, y + 18, 6, 36);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = this.aniso;
    return tex;
  }

  makeGrassTexture(repeat = 40) {
    let tex;
    if (this.pbr.grassDiff) {
      tex = this.pbr.grassDiff.clone(); tex.needsUpdate = true;
    } else {
      const sz = 512, c = document.createElement('canvas'); c.width = sz; c.height = sz;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#4e733b'; ctx.fillRect(0, 0, sz, sz);
      for (let i = 0; i < 20000; i++) {
        const g = 74 + Math.floor(Math.random() * 48);
        ctx.fillStyle = `rgb(${Math.floor(g * 0.68)},${g},${Math.floor(g * 0.44)})`;
        ctx.fillRect(Math.random() * sz, Math.random() * sz, 2, 2);
      }
      tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    }
    tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat, repeat); tex.anisotropy = this.aniso;
    return tex;
  }

  makeGrandstandTexture() {
    const c = document.createElement('canvas'); c.width = 256; c.height = 256;
    const ctx = c.getContext('2d');
    if (this.pbr.concreteDiff?.image) ctx.drawImage(this.pbr.concreteDiff.image, 0, 0, 256, 256);
    else { ctx.fillStyle = '#dce0e6'; ctx.fillRect(0, 0, 256, 256); }
    ctx.fillStyle = 'rgba(220,226,235,0.52)'; ctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 64) {
      ctx.fillStyle = '#aeb6c4'; ctx.fillRect(0, y, 256, 9);
      ctx.fillStyle = '#334256'; ctx.fillRect(8, y + 16, 240, 28);
      ctx.fillStyle = 'rgba(130,180,230,0.22)'; ctx.fillRect(8, y + 16, 240, 10);
      for (let x = 8; x < 248; x += 30) { ctx.fillStyle = '#dde2ea'; ctx.fillRect(x, y + 16, 4, 28); }
      ctx.fillStyle = '#eef1f5'; ctx.fillRect(0, y + 52, 256, 12);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
    return tex;
  }

  _makeSidewalkTex() {
    const c = document.createElement('canvas'); c.width = 256; c.height = 256;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#b4b8bf'; ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = 'rgba(70,74,82,0.35)'; ctx.lineWidth = 3;
    for (let i = 0; i <= 256; i += 64) { ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 256); ctx.moveTo(0, i); ctx.lineTo(256, i); ctx.stroke(); }
    for (let i = 0; i < 4000; i++) {
      const v = 165 + Math.floor(Math.random() * 28);
      ctx.fillStyle = `rgba(${v},${v},${v + 2},0.35)`; ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
    }
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
    return tex;
  }

  _makeCrosswalkTex() {
    const c = document.createElement('canvas'); c.width = 256; c.height = 128;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 256, 128);
    ctx.fillStyle = 'rgba(248,250,252,0.92)';
    for (let x = 12; x < 244; x += 32) ctx.fillRect(x, 12, 18, 104);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  _makeRampTex() {
    const c = document.createElement('canvas'); c.width = 256; c.height = 256;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#343a44'; ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#ffbe0b'; ctx.lineWidth = 22;
    for (let y = -64; y < 320; y += 72) { ctx.beginPath(); ctx.moveTo(20, y + 60); ctx.lineTo(128, y); ctx.lineTo(236, y + 60); ctx.stroke(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  _makeBillboardTextures() {
    const ads = [
      { bg: '#0c1020', fg: '#38bdf8', title: 'NISTOERA', sub: 'OPEN WORLD DRIVE' },
      { bg: '#1e0a16', fg: '#ff453a', title: 'AS CLOUD', sub: 'SPEED BEYOND LIMITS' },
      { bg: '#071d14', fg: '#30d158', title: 'APEX GT', sub: 'DOWNTOWN SHOWROOM' },
      { bg: '#1f1606', fg: '#ffd60a', title: 'PIER BAY', sub: 'COASTAL EXPRESS EXIT 2' },
    ];
    return ads.map((a) => {
      const c = document.createElement('canvas'); c.width = 512; c.height = 256;
      const ctx = c.getContext('2d');
      ctx.fillStyle = a.bg; ctx.fillRect(0, 0, 512, 256);
      ctx.strokeStyle = a.fg; ctx.lineWidth = 10; ctx.strokeRect(10, 10, 492, 236);
      ctx.fillStyle = a.fg; ctx.font = '900 72px Inter, Arial, sans-serif'; ctx.textAlign = 'center'; ctx.fillText(a.title, 256, 128);
      ctx.fillStyle = '#ffffff'; ctx.font = '700 28px monospace'; ctx.fillText(a.sub, 256, 190);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
      return t;
    });
  }

  _makeSunFlareTex() {
    const c = document.createElement('canvas'); c.width = 128; c.height = 128;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
    g.addColorStop(0, 'rgba(255,252,235,1.0)'); g.addColorStop(0.22, 'rgba(255,232,175,0.6)');
    g.addColorStop(0.55, 'rgba(255,190,115,0.12)'); g.addColorStop(1, 'rgba(255,180,100,0.0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  _makeContactShadowTex() {
    const c = document.createElement('canvas'); c.width = 128; c.height = 256;
    const ctx = c.getContext('2d');
    ctx.save(); ctx.translate(64, 128); ctx.scale(0.88, 1.0);
    const rg = ctx.createRadialGradient(0, 0, 14, 0, 0, 108);
    rg.addColorStop(0, 'rgba(0,0,0,0.70)'); rg.addColorStop(0.62, 'rgba(0,0,0,0.34)'); rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rg; ctx.fillRect(-128, -128, 256, 256); ctx.restore();
    return new THREE.CanvasTexture(c);
  }

  // Reusable Instanced Alpha-Cutout Forest Builder
  buildForest(treePositions, colorTint, targetGroup, isBroadleaf = false) {
    if (!treePositions.length) return;
    this.ensureProcedural();
    const n = treePositions.length;
    const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.18, 0.44, 7.6, 6), new THREE.MeshStandardMaterial({ map: this.bark, roughness: 0.94 }), n);
    const planes = [];
    const pH = isBroadleaf ? 8.2 : 12.6, pW = isBroadleaf ? 8.8 : 7.8;
    for (let k = 0; k < 3; k++) { const g = new THREE.PlaneGeometry(pW, pH); g.rotateY((k * Math.PI) / 3); planes.push(g); }
    if (isBroadleaf) { const tp = new THREE.PlaneGeometry(pW * 0.86, pW * 0.86); tp.rotateX(-Math.PI / 2); tp.translate(0, 1.4, 0); planes.push(tp); }
    const crowns = new THREE.InstancedMesh(
      mergeGeomsSimple(planes),
      new THREE.MeshStandardMaterial({ map: isBroadleaf ? this.leafCard : this.pineCard, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.85, color: 0xffffff }),
      n
    );
    const d = new THREE.Object3D(), base = new THREE.Color(colorTint), tmp = new THREE.Color();
    treePositions.forEach(([tx, ty, tz, s], idx) => {
      d.position.set(tx, ty + 3.4 * s, tz); d.scale.set(s, s, s); d.rotation.set(0, idx * 1.37, 0); d.updateMatrix();
      trunks.setMatrixAt(idx, d.matrix);
      d.position.set(tx, ty + (isBroadleaf ? 7.6 : 8.4) * s, tz); d.rotation.set(0, idx * 1.37 + 0.4, 0); d.updateMatrix();
      crowns.setMatrixAt(idx, d.matrix);
      const lum = 0.84 + ((idx * 37) % 100) / 280;
      tmp.copy(base).offsetHSL((((idx * 19) % 10) - 5) * 0.008, 0.05, (lum - 1) * 0.25).lerp(new THREE.Color(0xffffff), 0.35);
      crowns.setColorAt(idx, tmp);
    });
    crowns.instanceColor.needsUpdate = true;
    targetGroup.add(trunks, crowns);
  }
}
