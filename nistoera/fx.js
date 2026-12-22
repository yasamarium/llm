// nistoera/fx.js — Volumetric Cloud Sky, Ocean, 3D Rain Storm, Lightning, Smoke/Dust & Tire Skids
import * as THREE from 'three';

const MAX_SKIDS = 320;
const RAIN_COUNT = 1100;

export class WorldFX {
  constructor(scene, texBank) {
    this.scene = scene;
    this.texBank = texBank;
    this.skyDome = null;
    this.skyMat = null;
    this.sunFlare = null;
    this.oceanMesh = null;
    this.oceanMat = null;
    this.smokePool = [];
    this.activeSmoke = [];
    this.skidInst = null;
    this.skidCursor = 0;
    this.skidLastX = 0;
    this.skidLastZ = 0;
    this.rainLines = null;
    this.rainGeo = null;
    this.raining = false;
    this.lightningTimer = 7;
    this.lightningFlash = 0;
    this._dummy = new THREE.Object3D();
    this._v = new THREE.Vector3();
  }

  init() {
    this.texBank.ensureProcedural();

    // Radius 1050 safely sits inside camera.far (1400) — NEVER clips to black!
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uTop: { value: new THREE.Color(0x1f62c9) },
        uHorizon: { value: new THREE.Color(0xbce0ff) },
        uCloudLit: { value: new THREE.Color(0xffffff) },
        uCloudShade: { value: new THREE.Color(0x9cb4d1) },
        uCloudAmt: { value: 0.48 },
        uSunDir: { value: new THREE.Vector3(0.45, 0.62, -0.64).normalize() },
        uSunCol: { value: new THREE.Color(0xfff5d6) },
        uStars: { value: 0.0 },
        uFlash: { value: 0.0 },
      },
      vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `
        uniform float uTime, uCloudAmt, uStars, uFlash;
        uniform vec3 uTop, uHorizon, uCloudLit, uCloudShade, uSunDir, uSunCol;
        varying vec3 vDir;
        float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453123); }
        float noise(vec2 p){
          vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
          return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y);
        }
        float fbm(vec2 p){ float v = 0.0, a = 0.5; for(int i=0;i<6;i++){ v += a*noise(p); p *= 2.04; a *= 0.5; } return v; }
        void main(){
          vec3 d = normalize(vDir);
          float h = clamp(d.y, 0.0, 1.0);
          vec3 col = mix(uHorizon, uTop, pow(h, 0.48));
          float sd = max(dot(d, normalize(uSunDir)), 0.0);
          // Warm Mie atmospheric sun scatter + crisp solar disc
          col += uSunCol * (pow(sd, 5.0)*0.26 + pow(sd, 32.0)*0.22 + pow(sd, 120.0)*0.48 + pow(sd, 620.0)*1.75);
          // Subtle horizon aerial haze band
          col = mix(col, uHorizon * 1.06, exp(-h * 9.5) * 0.35);
          if(d.y > 0.025){
            vec2 cuv = d.xz / (d.y + 0.14) * 1.38 + vec2(uTime*0.014, uTime*0.008);
            float cl = fbm(cuv);
            float dt = fbm(cuv*2.35 - vec2(uTime*0.011, 0.004*uTime));
            float dens = smoothstep(0.56 - uCloudAmt*0.24, 0.86, cl*0.74 + dt*0.26) * smoothstep(0.025, 0.22, d.y);
            float rim = clamp(1.0 - smoothstep(0.4, 0.88, fbm(cuv + uSunDir.xz*0.10)), 0.0, 1.0);
            vec3 cCol = mix(uCloudShade, uCloudLit, clamp(0.42 + sd*0.58 + rim*0.22, 0.0, 1.0));
            cCol += uSunCol * pow(sd, 8.0) * rim * 0.38;
            col = mix(col, cCol, dens * 0.86);
          }
          if(uStars > 0.01 && d.y > 0.14){
            vec2 sp = floor(d.xz / (d.y + 0.06) * 85.0);
            float st = pow(hash(sp), 64.0) * step(0.985, hash(sp + 17.3));
            col += vec3(0.92,0.96,1.0) * st * uStars * 1.4 * smoothstep(0.14, 0.42, d.y);
          }
          col += vec3(0.75, 0.86, 1.0) * uFlash;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.skyDome = new THREE.Mesh(new THREE.SphereGeometry(1050, 36, 22), this.skyMat);
    this.scene.add(this.skyDome);

    this.sunFlare = new THREE.Sprite(new THREE.SpriteMaterial({
      map: this.texBank.sunFlare, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.65,
    }));
    this.sunFlare.scale.set(220, 220, 1);
    this.scene.add(this.sunFlare);

    this.oceanMat = new THREE.ShaderMaterial({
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
        void main(){
          vec3 V = cameraPosition - vW;
          float dist = length(V);
          V /= max(dist, 0.001);
          float w1 = sin(vW.x * 0.08 + vW.z * 0.05 + uTime * 1.2) * 0.045;
          float w2 = cos(vW.z * 0.12 - vW.x * 0.065 - uTime * 0.9) * 0.035;
          float w3 = sin((vW.x + vW.z) * 0.28 + uTime * 1.8) * 0.018;
          vec3 N = normalize(vec3(w1 + w3, 1.0, w2 - w3));
          float fres = pow(1.0 - max(dot(N, V), 0.0), 3.6);
          float shallow = clamp(1.0 - (vW.x - 314.0) / 140.0, 0.0, 1.0);
          vec3 deepCol = vec3(0.015, 0.095, 0.22);
          vec3 shoreCol = vec3(0.04, 0.26, 0.34);
          vec3 base = mix(deepCol, shoreCol, shallow * 0.65);
          vec3 refl = mix(uSkyH, uSkyTop, clamp(reflect(-V, N).y * 0.88 + 0.08, 0.0, 1.0));
          vec3 H = normalize(normalize(uSunDir) + V);
          float spec = pow(max(dot(N, H), 0.0), 220.0) * 1.65 + pow(max(dot(N, H), 0.0), 36.0) * 0.16;
          vec3 water = mix(base, refl, 0.30 + fres * 0.66) + uSunCol * spec;
          float fogF = smoothstep(200.0, 960.0, dist);
          gl_FragColor = vec4(mix(water, uSkyH, fogF), 0.95);
        }
      `,
    });
    this.oceanMesh = new THREE.Mesh(new THREE.PlaneGeometry(3600, 3600), this.oceanMat);
    this.oceanMesh.rotation.x = -Math.PI / 2;
    this.oceanMesh.visible = false;
    this.scene.add(this.oceanMesh);

    // Realistic Layered Volumetric Tire Smoke / Dust / Spray Sprite Pool (220 varied organic puffs!)
    const puffs = (this.texBank.smokePuffs && this.texBank.smokePuffs.length) ? this.texBank.smokePuffs : [this.texBank.smokePuff];
    for (let i = 0; i < 220; i++) {
      const mat = new THREE.SpriteMaterial({
        map: puffs[i % puffs.length],
        color: 0xf8fafc,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const sp = new THREE.Sprite(mat);
      sp.visible = false;
      this.scene.add(sp);
      this.smokePool.push(sp);
    }

    // Thick Dark Twin Tire Skid Marks Ribbon Pool
    const skGeom = new THREE.PlaneGeometry(0.48, 1.55);
    skGeom.rotateX(-Math.PI / 2);
    this.skidInst = new THREE.InstancedMesh(skGeom, new THREE.MeshBasicMaterial({
      color: 0x0a0b0e, transparent: true, opacity: 0.62, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2,
    }), MAX_SKIDS);
    this.skidInst.frustumCulled = false;
    this.clearSkids();
    this.scene.add(this.skidInst);

    // 3D Rain Storm Streak System
    const rainPos = new Float32Array(RAIN_COUNT * 6);
    for (let i = 0; i < RAIN_COUNT; i++) {
      const x = (Math.random() - 0.5) * 90, y = Math.random() * 44, z = (Math.random() - 0.5) * 90;
      rainPos[i * 6] = x; rainPos[i * 6 + 1] = y; rainPos[i * 6 + 2] = z;
      rainPos[i * 6 + 3] = x - 0.14; rainPos[i * 6 + 4] = y - 1.9; rainPos[i * 6 + 5] = z;
    }
    this.rainGeo = new THREE.BufferGeometry();
    this.rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
    this.rainLines = new THREE.LineSegments(this.rainGeo, new THREE.LineBasicMaterial({ color: 0xc2ddff, transparent: true, opacity: 0.42 }));
    this.rainLines.frustumCulled = false;
    this.rainLines.visible = false;
    this.scene.add(this.rainLines);
  }

  applyMood(mood, sunLight, hemiLight, renderer, buildingMats, lampMats) {
    const u = this.skyMat.uniforms;
    this.raining = mood === 'storm';
    this.rainLines.visible = this.raining;

    if (mood === 'day') {
      u.uTop.value.setHex(0x1f62c9); u.uHorizon.value.setHex(0xbce0ff);
      u.uCloudLit.value.setHex(0xffffff); u.uCloudShade.value.setHex(0x9cb4d1); u.uCloudAmt.value = 0.46;
      u.uSunDir.value.set(0.45, 0.62, -0.64).normalize(); u.uSunCol.value.setHex(0xfff5d6); u.uStars.value = 0;
      sunLight.color.setHex(0xfff4dc); sunLight.intensity = 2.65;
      hemiLight.color.setHex(0xc4e2ff); hemiLight.groundColor.setHex(0x524c3e); hemiLight.intensity = 0.88;
      this.scene.fog.color.setHex(0xb8dcff); this.scene.fog.density = 0.00055;
      this.scene.background = new THREE.Color(0x6fb3f2);
      renderer.toneMappingExposure = 0.98;
      this.sunFlare.material.color.setHex(0xfff7dc); this.sunFlare.material.opacity = 0.65; this.sunFlare.visible = true;
      buildingMats.forEach((m) => m.emissiveIntensity = 0.02);
      lampMats.forEach((m) => m.color.setHex(0x9ca3af));
    } else if (mood === 'night') {
      u.uTop.value.setHex(0x04081a); u.uHorizon.value.setHex(0x1c2544);
      u.uCloudLit.value.setHex(0x3a4a78); u.uCloudShade.value.setHex(0x11182c); u.uCloudAmt.value = 0.4;
      u.uSunDir.value.set(-0.4, 0.36, -0.82).normalize(); u.uSunCol.value.setHex(0x7ca2ff); u.uStars.value = 1.0;
      sunLight.color.setHex(0x88b0ff); sunLight.intensity = 0.68;
      hemiLight.color.setHex(0x344a85); hemiLight.groundColor.setHex(0x141620); hemiLight.intensity = 0.72;
      this.scene.fog.color.setHex(0x11162a); this.scene.fog.density = 0.0011;
      this.scene.background = new THREE.Color(0x090d1e);
      renderer.toneMappingExposure = 1.24;
      this.sunFlare.material.color.setHex(0x9bbdff); this.sunFlare.material.opacity = 0.3; this.sunFlare.visible = true;
      buildingMats.forEach((m) => m.emissiveIntensity = 0.95);
      lampMats.forEach((m) => m.color.setHex(0xffe7aa));
    } else if (mood === 'storm') {
      u.uTop.value.setHex(0x1b2636); u.uHorizon.value.setHex(0x526174);
      u.uCloudLit.value.setHex(0x7b8a9c); u.uCloudShade.value.setHex(0x28323e); u.uCloudAmt.value = 0.95;
      u.uSunDir.value.set(0.2, 0.45, -0.8).normalize(); u.uSunCol.value.setHex(0x9eb8d6); u.uStars.value = 0;
      sunLight.color.setHex(0x9db4cc); sunLight.intensity = 1.15;
      hemiLight.color.setHex(0x63768c); hemiLight.groundColor.setHex(0x232a33); hemiLight.intensity = 0.9;
      this.scene.fog.color.setHex(0x4c5a6c); this.scene.fog.density = 0.0018;
      this.scene.background = new THREE.Color(0x3c4856);
      renderer.toneMappingExposure = 1.02;
      this.sunFlare.visible = false;
      buildingMats.forEach((m) => m.emissiveIntensity = 0.65);
      lampMats.forEach((m) => m.color.setHex(0xffe6a6));
    } else if (mood === 'fog') {
      u.uTop.value.setHex(0x6b7f94); u.uHorizon.value.setHex(0xcbd5e1);
      u.uCloudLit.value.setHex(0xe2e8f0); u.uCloudShade.value.setHex(0x94a3b8); u.uCloudAmt.value = 0.85;
      u.uSunDir.value.set(0.3, 0.42, -0.82).normalize(); u.uSunCol.value.setHex(0xf1f5f9); u.uStars.value = 0;
      sunLight.color.setHex(0xe2e8f0); sunLight.intensity = 1.45;
      hemiLight.color.setHex(0xdbeafe); hemiLight.groundColor.setHex(0x475569); hemiLight.intensity = 0.95;
      this.scene.fog.color.setHex(0xcbd5e1); this.scene.fog.density = 0.0042;
      this.scene.background = new THREE.Color(0xbcc8d6);
      renderer.toneMappingExposure = 0.96;
      this.sunFlare.visible = false;
      buildingMats.forEach((m) => m.emissiveIntensity = 0.35);
      lampMats.forEach((m) => m.color.setHex(0xffe7aa));
    } else if (mood === 'haze') {
      u.uTop.value.setHex(0x3a64a3); u.uHorizon.value.setHex(0xfbd399);
      u.uCloudLit.value.setHex(0xfff1d6); u.uCloudShade.value.setHex(0xd4a373); u.uCloudAmt.value = 0.38;
      u.uSunDir.value.set(0.62, 0.38, -0.68).normalize(); u.uSunCol.value.setHex(0xffe6b3); u.uStars.value = 0;
      sunLight.color.setHex(0xffe0aa); sunLight.intensity = 2.6;
      hemiLight.color.setHex(0xffdfba); hemiLight.groundColor.setHex(0x5c4b37); hemiLight.intensity = 0.85;
      this.scene.fog.color.setHex(0xefd1a8); this.scene.fog.density = 0.0014;
      this.scene.background = new THREE.Color(0xdcb98f);
      renderer.toneMappingExposure = 1.04;
      this.sunFlare.material.color.setHex(0xffe8b8); this.sunFlare.material.opacity = 0.8; this.sunFlare.visible = true;
      buildingMats.forEach((m) => m.emissiveIntensity = 0.14);
      lampMats.forEach((m) => m.color.setHex(0xffe4aa));
    } else {
      u.uTop.value.setHex(0x284378); u.uHorizon.value.setHex(0xf49b63);
      u.uCloudLit.value.setHex(0xffd7a8); u.uCloudShade.value.setHex(0x8f5b6b); u.uCloudAmt.value = 0.58;
      u.uSunDir.value.set(0.58, 0.25, -0.77).normalize(); u.uSunCol.value.setHex(0xffdca8); u.uStars.value = 0.12;
      sunLight.color.setHex(0xffc992); sunLight.intensity = 2.45;
      hemiLight.color.setHex(0xffc092); hemiLight.groundColor.setHex(0x3b2f3d); hemiLight.intensity = 0.82;
      this.scene.fog.color.setHex(0xdc9973); this.scene.fog.density = 0.0008;
      this.scene.background = new THREE.Color(0xa67068);
      renderer.toneMappingExposure = 1.06;
      this.sunFlare.material.color.setHex(0xffd6a0); this.sunFlare.material.opacity = 0.85; this.sunFlare.visible = true;
      buildingMats.forEach((m) => m.emissiveIntensity = 0.32);
      lampMats.forEach((m) => m.color.setHex(0xffdfa0));
    }
    this.oceanMat.uniforms.uSkyTop.value.copy(u.uTop.value);
    this.oceanMat.uniforms.uSkyH.value.copy(u.uHorizon.value);
    this.oceanMat.uniforms.uSunDir.value.copy(u.uSunDir.value);
    this.oceanMat.uniforms.uSunCol.value.copy(u.uSunCol.value);
  }

  // Smooth 24-Hour Dynamic Sky/Sun/Fog Clock (0..24)
  applyClockHour(hr, sunLight, hemiLight, renderer, buildingMats, lampMats) {
    const h = ((hr % 24) + 24) % 24;
    const u = this.skyMat.uniforms;
    // Sun arc: rises 6:00, zenith 12:30, sets 19:00
    const sunAng = ((h - 6) / 13) * Math.PI;
    const elev = Math.sin(sunAng);
    const sx = Math.cos(sunAng) * 0.85;
    const sy = Math.max(0.08, Math.abs(elev) * 0.88);
    const night = Math.max(0, Math.min(1, elev < 0 ? 1 : (elev < 0.25 ? 1 - elev / 0.25 : 0)));
    const sunset = Math.exp(-Math.pow((elev - 0.14) / 0.22, 2));

    u.uSunDir.value.set(sx, elev > 0 ? sy : 0.35, -0.64).normalize();
    u.uStars.value = Math.max(0, Math.min(1, (night - 0.55) / 0.40));

    const cDayTop = new THREE.Color(0x1f62c9), cSetTop = new THREE.Color(0x284378), cNitTop = new THREE.Color(0x04081a);
    const cDayH = new THREE.Color(0xbce0ff), cSetH = new THREE.Color(0xf49b63), cNitH = new THREE.Color(0x1c2544);
    u.uTop.value.copy(cDayTop).lerp(cSetTop, sunset * 0.85).lerp(cNitTop, night);
    u.uHorizon.value.copy(cDayH).lerp(cSetH, sunset * 0.92).lerp(cNitH, night);
    u.uCloudLit.value.setHex(0xffffff).lerp(new THREE.Color(0xffcfa0), sunset * 0.85).lerp(new THREE.Color(0x3a4a78), night);
    u.uCloudShade.value.setHex(0x9cb4d1).lerp(new THREE.Color(0x8f5b6b), sunset * 0.75).lerp(new THREE.Color(0x11182c), night);
    u.uSunCol.value.setHex(0xfff5d6).lerp(new THREE.Color(0xffb878), sunset).lerp(new THREE.Color(0x7ca2ff), night);

    sunLight.intensity = Math.max(0.65, 2.65 * (1 - night * 0.75));
    sunLight.color.copy(u.uSunCol.value);
    hemiLight.intensity = 0.88 - night * 0.18;
    this.scene.fog.color.copy(u.uHorizon.value);
    this.scene.fog.density = 0.00058 + night * 0.00055 + sunset * 0.00025;
    this.scene.background = u.uTop.value.clone().lerp(u.uHorizon.value, 0.45);
    renderer.toneMappingExposure = 0.98 + night * 0.24 + sunset * 0.08;
    this.sunFlare.visible = !this.raining;
    this.sunFlare.material.color.copy(u.uSunCol.value);
    this.sunFlare.material.opacity = 0.65 + sunset * 0.2 - night * 0.35;

    buildingMats.forEach((m) => m.emissiveIntensity = 0.04 + night * 0.92 + sunset * 0.28);
    lampMats.forEach((m) => m.color.setHex(night > 0.25 || sunset > 0.35 ? 0xffe4a0 : 0x9ca3af));
    this.oceanMat.uniforms.uSkyTop.value.copy(u.uTop.value);
    this.oceanMat.uniforms.uSkyH.value.copy(u.uHorizon.value);
    this.oceanMat.uniforms.uSunDir.value.copy(u.uSunDir.value);
    this.oceanMat.uniforms.uSunCol.value.copy(u.uSunCol.value);
    return { isDark: night > 0.4 };
  }

  spawnPuff(pos, kind = 'smoke', vx = 0, vz = 0, intensity = 1.0, isCore = false) {
    if (!this.smokePool.length) return;
    const m = this.smokePool.pop();
    m.position.copy(pos);
    m.position.x += (Math.random() - 0.5) * (isCore ? 0.18 : 0.42);
    m.position.z += (Math.random() - 0.5) * (isCore ? 0.18 : 0.42);
    const isDust = kind === 'dust', isSpray = kind === 'spray', isExhaust = kind === 'exhaust';
    if (isDust) {
      m.material.color.setHex(Math.random() < 0.5 ? 0xc8af86 : 0xa38b66);
      m.material.opacity = Math.min(0.68, (isCore ? 0.56 : 0.38) * intensity);
    } else if (isSpray) {
      m.material.color.setHex(0xdbeafe);
      m.material.opacity = Math.min(0.48, (isCore ? 0.38 : 0.24) * intensity);
    } else if (isExhaust) {
      m.material.color.setHex(0x94a3b8);
      m.material.opacity = 0.28 * intensity;
    } else {
      // Dense ivory-white inner tire vapor + cool light-grey outer curl!
      m.material.color.setHex(isCore ? 0xffffff : (Math.random() < 0.5 ? 0xeef2f6 : 0xdde3ec));
      m.material.opacity = Math.min(0.76, (isCore ? 0.66 : 0.36) * intensity);
    }
    m.material.rotation = Math.random() * Math.PI * 2;
    const startSz = isExhaust ? 0.5 : (isCore ? 0.72 : (isDust ? 1.15 : 1.08));
    m.scale.set(startSz, startSz, 1);
    m.visible = true;
    const maxLife = isExhaust ? 0.42 : (isCore ? 0.85 : (isDust ? 1.75 : 1.65));
    this.activeSmoke.push({
      m, life: maxLife, max: maxLife,
      vx: vx * (isCore ? 0.14 : 0.28) + (Math.random() - 0.5) * (isCore ? 0.85 : 2.1),
      vy: (isExhaust ? 0.5 : (isCore ? 0.72 : 1.15)) + Math.random() * 0.55,
      vz: vz * (isCore ? 0.14 : 0.28) + (Math.random() - 0.5) * (isCore ? 0.85 : 2.1),
      spin: (Math.random() - 0.5) * (isCore ? 2.4 : 1.6),
      baseSz: startSz,
      endSz: (isExhaust ? 1.7 : (isCore ? 3.2 : (isDust ? 5.6 : 5.2))) * Math.min(1.45, Math.max(0.8, intensity)),
      peakOp: m.material.opacity,
    });
  }

  spawnSmokeBurst(pos, kind, vx, vz, intensity = 1.0) {
    // Grounded dense inner contact puff + billowing outer drifting cloud!
    this.spawnPuff(pos, kind, vx, vz, intensity, true);
    this.spawnPuff(pos, kind, vx, vz, intensity, false);
  }

  dropSkidPair(carMat, carPos, carYaw, groundY) {
    if (Math.hypot(carPos.x - this.skidLastX, carPos.z - this.skidLastZ) < 0.75) return;
    this.skidLastX = carPos.x; this.skidLastZ = carPos.z;
    for (const side of [-0.82, 0.82]) {
      this._v.set(side, 0, 1.28).applyMatrix4(carMat);
      this._dummy.position.set(this._v.x, groundY + 0.035, this._v.z);
      this._dummy.rotation.set(0, carYaw, 0);
      this._dummy.scale.set(1, 1, 1);
      this._dummy.updateMatrix();
      this.skidInst.setMatrixAt(this.skidCursor, this._dummy.matrix);
      this.skidCursor = (this.skidCursor + 1) % MAX_SKIDS;
    }
    this.skidInst.instanceMatrix.needsUpdate = true;
  }

  clearSkids() {
    if (!this.skidInst) return;
    this._dummy.position.set(0, -999, 0); this._dummy.updateMatrix();
    for (let i = 0; i < MAX_SKIDS; i++) this.skidInst.setMatrixAt(i, this._dummy.matrix);
    this.skidInst.instanceMatrix.needsUpdate = true;
  }

  update(dt, now, carPos, audioEngine) {
    this.skyMat.uniforms.uTime.value = now * 0.001;
    this.skyDome.position.set(carPos.x, carPos.y * 0.15, carPos.z);
    if (this.sunFlare.visible) this.sunFlare.position.copy(this.skyDome.position).addScaledVector(this.skyMat.uniforms.uSunDir.value, 960);
    if (this.oceanMesh.visible) this.oceanMat.uniforms.uTime.value = now * 0.001;

    // Rain fall + periodic lightning flash
    if (this.raining) {
      this.rainLines.position.set(carPos.x, carPos.y, carPos.z);
      const arr = this.rainGeo.attributes.position.array;
      for (let i = 0; i < RAIN_COUNT; i++) {
        let y = arr[i * 6 + 1] - dt * 52;
        if (y < -4) y = 40;
        arr[i * 6 + 1] = y;
        arr[i * 6 + 4] = y - 1.9;
      }
      this.rainGeo.attributes.position.needsUpdate = true;

      this.lightningTimer -= dt;
      if (this.lightningTimer <= 0) {
        this.lightningFlash = 0.95;
        this.lightningTimer = 7 + Math.random() * 10;
        if (audioEngine) audioEngine.playThunder();
      }
    }
    if (this.lightningFlash > 0) {
      this.lightningFlash = Math.max(0, this.lightningFlash - dt * 3.8);
      this.skyMat.uniforms.uFlash.value = this.lightningFlash;
    } else if (this.skyMat.uniforms.uFlash.value !== 0) {
      this.skyMat.uniforms.uFlash.value = 0;
    }

    // Soft Billboarding Smoke & Dust Cloud Update (organic swirl, expansion & fade!)
    for (let i = this.activeSmoke.length - 1; i >= 0; i--) {
      const s = this.activeSmoke[i];
      s.life -= dt;
      if (s.life <= 0) { s.m.visible = false; this.smokePool.push(s.m); this.activeSmoke.splice(i, 1); continue; }
      const t = 1 - s.life / s.max;
      const drag = Math.exp(-2.1 * dt);
      s.vx *= drag; s.vz *= drag;
      s.m.position.x += s.vx * dt;
      s.m.position.y += s.vy * dt * (1 - t * 0.42);
      s.m.position.z += s.vz * dt;
      s.m.material.rotation += s.spin * dt;
      const sz = s.baseSz + Math.pow(t, 0.72) * (s.endSz - s.baseSz);
      s.m.scale.set(sz, sz, 1);
      // Quick bloom in first 12% of life, gentle wispy fade-out to zero
      const env = t < 0.12 ? (t / 0.12) : Math.pow(1 - (t - 0.12) / 0.88, 1.55);
      s.m.material.opacity = s.peakOp * env;
    }
  }
}
