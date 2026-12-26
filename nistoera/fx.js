// nistoera/fx.js — Photorealistic Atmospheric Sky, Dual-Layer Self-Shadowed Clouds, Moon/Stars, Ocean, Storm, Smoke & Skids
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
    this._flashDir = new THREE.Vector2(0.4, -0.9).normalize();
  }

  init() {
    this.texBank.ensureProcedural();

    // Radius 1050 safely sits inside camera.far (1400) — NEVER clips to black!
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uTime: { value: 0 },
        uTop: { value: new THREE.Color(0x0d3fa6) },
        uMid: { value: new THREE.Color(0x2c7ee0) },
        uHorizon: { value: new THREE.Color(0xb9dcf6) },
        uGround: { value: new THREE.Color(0x4b6a88) },
        uCloudLit: { value: new THREE.Color(0xfafcff) },
        uCloudShade: { value: new THREE.Color(0x6f89ab) },
        uCloudAmt: { value: 0.50 },
        uCirrusAmt: { value: 0.45 },
        uSunDir: { value: new THREE.Vector3(0.45, 0.56, -0.69).normalize() },
        uMoonDir: { value: new THREE.Vector3(-0.42, 0.34, -0.84).normalize() },
        uSunCol: { value: new THREE.Color(0xfff4d2) },
        uStars: { value: 0.0 },
        uNight: { value: 0.0 },
        uSunset: { value: 0.0 },
        uStorm: { value: 0.0 },
        uFogAmt: { value: 0.0 },
        uFlash: { value: 0.0 },
        uFlashDir: { value: this._flashDir.clone() },
      },
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime, uCloudAmt, uCirrusAmt, uStars, uNight, uSunset, uStorm, uFogAmt, uFlash;
        uniform vec3 uTop, uMid, uHorizon, uGround, uCloudLit, uCloudShade, uSunDir, uMoonDir, uSunCol;
        uniform vec2 uFlashDir;
        varying vec3 vDir;

        const mat2 ROT = mat2(0.80, 0.60, -0.60, 0.80);

        // Fast sin-free hash (zero mediump banding on mobile/SwiftShader!)
        float hash21(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }
        vec2 hash22(vec2 p) {
          vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
          p3 += dot(p3, p3.yzx + 33.33);
          return fract((p3.xx + p3.yz) * p3.zy);
        }
        float vnoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          float a = hash21(i);
          float b = hash21(i + vec2(1.0, 0.0));
          float c = hash21(i + vec2(0.0, 1.0));
          float d = hash21(i + vec2(1.0, 1.0));
          return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
        }
        float fbm2(vec2 p) {
          float v = vnoise(p) * 0.62;
          p = ROT * p * 2.06 + vec2(11.3, 7.1);
          v += vnoise(p) * 0.38;
          return v;
        }
        float fbm3(vec2 p) {
          float v = vnoise(p) * 0.54;
          p = ROT * p * 2.03 + vec2(5.2, 13.7);
          v += vnoise(p) * 0.30;
          p = ROT * p * 2.07 + vec2(17.1, 3.9);
          v += vnoise(p) * 0.16;
          return v;
        }
        float fbm4(vec2 p) {
          float v = vnoise(p) * 0.50;
          p = ROT * p * 2.02 + vec2(3.7, 9.1);
          v += vnoise(p) * 0.27;
          p = ROT * p * 2.05 + vec2(14.3, 2.4);
          v += vnoise(p) * 0.14;
          p = ROT * p * 2.08 + vec2(6.8, 19.2);
          v += vnoise(p) * 0.09;
          return v;
        }

        // Crisp sculptural cumulus density (combined soft dome + subtle billow ridges)
        float cumulusBase(vec2 uv, float thresh, float edge) {
          float n = fbm4(uv);
          float billow = 1.0 - abs(vnoise(uv * 2.15 + vec2(1.9, -4.3)) * 2.0 - 1.0);
          float raw = n * 0.80 + billow * 0.20;
          return smoothstep(thresh, thresh + edge, raw);
        }

        // Multi-scale circular pinpoint twinkling star layer
        vec3 starLayer(vec2 dirProj, float scale, float densityCutoff, float brightness) {
          vec2 gv = fract(dirProj * scale) - 0.5;
          vec2 id = floor(dirProj * scale);
          vec2 rnd = hash22(id);
          float exists = step(densityCutoff, rnd.x);
          if (exists < 0.5) return vec3(0.0);
          vec2 offset = (rnd - 0.5) * 0.62;
          float dist = length(gv - offset);
          float rad = mix(0.045, 0.115, hash21(id + 19.7));
          float core = smoothstep(rad, rad * 0.12, dist);
          float twinkle = 0.76 + 0.24 * sin(uTime * (1.6 + rnd.y * 2.4) + rnd.x * 62.0);
          float temp = hash21(id + 7.3);
          vec3 tint = mix(vec3(1.0, 0.86, 0.70), mix(vec3(0.97, 0.98, 1.0), vec3(0.72, 0.85, 1.0), temp), smoothstep(0.15, 0.85, temp));
          return tint * core * core * twinkle * brightness * (0.45 + 0.85 * pow(rnd.x, 4.0));
        }

        void main() {
          vec3 d = normalize(vDir);
          vec3 sunDir = normalize(uSunDir);
          vec3 moonDir = normalize(uMoonDir);
          float h = max(d.y, 0.0);
          float sunCos = dot(d, sunDir);
          float sd = max(sunCos, 0.0);

          // 1. Physical Optical-Depth Rayleigh Sky Gradient (calibrated so vivid blue sits in driving FOV!)
          float midT = 1.0 - exp(-h * 11.2);
          float topT = 1.0 - exp(-h * 4.4);
          vec3 col = mix(uHorizon, uMid, midT);
          col = mix(col, uTop, topT);

          // Smooth lower hemisphere bounce (zero hard line over ocean/fly mode)
          if (d.y < 0.0) {
            col = mix(uHorizon, uGround, clamp(-d.y * 4.2, 0.0, 1.0));
          }

          // 2. Horizon Atmospheric Scattering & Belt of Venus (Golden Hour / Sunset Realism!)
          float hLen = length(d.xz);
          vec2 dFlat = hLen > 1e-4 ? d.xz / hLen : vec2(0.0, -1.0);
          float sLen = length(sunDir.xz);
          vec2 sFlat = sLen > 1e-4 ? sunDir.xz / sLen : vec2(0.0, -1.0);
          float horizSun = max(dot(dFlat, sFlat), 0.0);
          float antiSun = max(dot(dFlat, -sFlat), 0.0);

          // Warm horizon Mie band facing sun
          float clearFactor = (1.0 - uStorm * 0.88) * (1.0 - uFogAmt * 0.65);
          col += uSunCol * pow(horizSun, 3.0) * exp(-h * 6.5) * (0.14 + uSunset * 0.42) * clearFactor * (1.0 - uNight * 0.92);

          // Subtle Belt of Venus rose-violet arch opposite low sun
          if (uSunset > 0.01 && d.y > -0.02) {
            float vb = (h - 0.11) / 0.095;
            float venusBand = exp(-vb * vb) * (0.35 + 0.65 * antiSun);
            float earthShadow = exp(-h * 19.0) * antiSun;
            col = mix(col, col + vec3(0.42, 0.18, 0.28) * uSunset * 0.55, venusBand * clearFactor);
            col = mix(col, vec3(0.09, 0.11, 0.22), earthShadow * uSunset * 0.36 * clearFactor);
          }

          // Tight luminous horizon aerial band (blends ocean/mountains seamlessly!)
          col = mix(col, uHorizon, exp(-h * 18.0) * (0.32 + uFogAmt * 0.38));

          // 3. Night Sky: Subtle Tilted Milky Way + Twinkling Pinpoint Stars + Urban City Sky-Glow + Cratered Moon
          if (uNight > 0.01 || uStars > 0.01) {
            // Warm urban city-lights horizon bounce
            col += vec3(0.28, 0.17, 0.10) * exp(-h * 8.5) * 0.42 * uNight * (1.0 - uStorm * 0.5);

            if (uStars > 0.01 && d.y > 0.04) {
              float starVis = uStars * smoothstep(0.04, 0.28, d.y) * (1.0 - uStorm * 0.95) * (1.0 - uFogAmt * 0.9);
              // Subtle tilted Milky Way dust band
              float mwPlane = dot(d, normalize(vec3(0.52, 0.34, -0.78)));
              float mwBand = exp(-mwPlane * mwPlane * 16.0);
              vec2 mwUv = d.xz / (h + 0.35) * 2.4;
              float mwClouds = fbm3(mwUv + vec2(3.1, 1.7));
              float mwRift = smoothstep(0.32, 0.72, fbm2(mwUv * 1.9 - vec2(mwPlane * 5.0, 2.0)));
              vec3 mwCol = mix(vec3(0.09, 0.13, 0.26), vec3(0.26, 0.30, 0.46), mwClouds) * mwBand * (0.45 + 0.55 * mwRift);
              col += mwCol * starVis * 0.55;

              vec2 spUv = d.xz / (h + 0.22);
              vec3 stars = starLayer(spUv, 68.0, 0.972, 1.55) + starLayer(spUv + vec2(13.7, 5.9), 125.0, 0.968, 0.75);
              col += stars * starVis;
            }

            // Realistic cratered Moon disc with gentle lunar maria & soft icy corona
            if (uNight > 0.04 && d.y > 0.02) {
              float mCos = dot(d, moonDir);
              float mVis = uNight * (1.0 - uStorm * 0.85) * (1.0 - uFogAmt * 0.75);
              col += vec3(0.45, 0.58, 0.86) * pow(max(mCos, 0.0), 38.0) * 0.22 * mVis;
              col += vec3(0.68, 0.78, 0.96) * pow(max(mCos, 0.0), 220.0) * 0.40 * mVis;
              if (mCos > 0.9965) {
                vec3 mRight = normalize(cross(vec3(0.0, 1.0, 0.0), moonDir));
                vec3 mUp = cross(moonDir, mRight);
                vec2 mUv = vec2(dot(d, mRight), dot(d, mUp)) / 0.042;
                float r2 = dot(mUv, mUv);
                if (r2 < 1.0) {
                  float z = sqrt(max(1.0 - r2, 0.0));
                  float maria = fbm3(mUv * 2.5 + vec2(1.8, -0.9));
                  vec3 surfCol = mix(vec3(0.50, 0.53, 0.60), vec3(0.92, 0.94, 0.98), smoothstep(0.32, 0.72, maria));
                  // Soft gibbous lunar phase shading
                  float phase = clamp(dot(normalize(vec3(mUv, z)), normalize(vec3(0.32, 0.14, 0.94))), 0.12, 1.0);
                  float limbM = smoothstep(1.0, 0.82, r2);
                  col = mix(col, surfCol * (0.28 + 0.92 * phase), limbM * mVis * 0.96);
                }
              }
            }
          }

          // 4. Crisp Mie Aureole + Limb-Darkened Solar Disc (pre-cloud so clouds occlude naturally!)
          float sunVis = (1.0 - uNight * 0.95) * (1.0 - uStorm * 0.90) * (1.0 - uFogAmt * 0.80);
          float mieHalo = (pow(sd, 6.0) * 0.14 + pow(sd, 26.0) * 0.22 + pow(sd, 140.0) * 0.52) * sunVis;
          float sunDisc = smoothstep(0.99875, 0.99945, sunCos) * sunVis;
          float sunCore = smoothstep(0.99915, 0.99975, sunCos) * sunVis;
          col += uSunCol * (mieHalo + sunDisc * 1.45 + sunCore * 1.15);

          // 5. Dual-Layer Photorealistic Clouds (High Cirrus Streaks + Self-Shadowed Billowing Cumulus!)
          float stormFlashGlow = 0.0;
          if (d.y > 0.008) {
            float horizonFade = smoothstep(0.012, 0.22, d.y);

            // 5a. High-Altitude Feathery Cirrus Ice-Crystal Streaks
            if (uCirrusAmt > 0.02 && uStorm < 0.85) {
              vec2 ciUv = d.xz / (h + 0.22) * 0.92 + vec2(uTime * 0.0035, uTime * 0.0012);
              vec2 ciWarp = vec2(fbm2(ciUv * 0.65), fbm2(ciUv * 0.65 + vec2(4.2, -2.1)));
              vec2 ciStretched = (ciUv + (ciWarp - 0.5) * 0.55) * vec2(0.85, 2.85);
              float ciN = fbm3(ciStretched);
              float ci = smoothstep(0.56 - uCirrusAmt * 0.18, 0.92, ciN) * smoothstep(0.06, 0.30, d.y) * (1.0 - uStorm * 0.85) * (1.0 - uFogAmt * 0.5);
              vec3 ciCol = mix(uCloudShade * 1.18, uCloudLit, 0.72 + sd * 0.28);
              ciCol += uSunCol * pow(sd, 6.0) * 0.22 * (1.0 - uNight);
              col = mix(col, ciCol, ci * (0.34 + 0.22 * uSunset));
            }

            // 5b. Low/Mid-Altitude Sculptural Cumulus & Storm Anvil Deck
            float distScale = 1.0 / (h + 0.17 + h * 0.38);
            vec2 baseUv = d.xz * distScale * 1.16 + vec2(uTime * 0.0085, uTime * 0.0036);
            vec2 warp = vec2(
              fbm2(baseUv * 0.56 + vec2(1.7, 9.2)),
              fbm2(baseUv * 0.56 + vec2(8.3, 2.8))
            );
            vec2 wUv = baseUv + (warp - 0.5) * 0.68;

            float thresh = mix(0.72, 0.30, uCloudAmt);
            float edge = mix(0.18, 0.32, uStorm);
            float dens = cumulusBase(wUv, thresh, edge);

            if (dens > 0.004) {
              // Real 2-tap Beer-Lambert directional self-shadowing along sun vector!
              vec2 sunStep = sFlat * (0.085 + 0.065 * (1.0 - clamp(sunDir.y, 0.0, 1.0)));
              float occNear = fbm3((wUv + sunStep * 0.72) * 1.02);
              float occFar = fbm3((wUv + sunStep * 2.10) * 1.02);
              float shadowRaw = smoothstep(thresh - 0.04, thresh + edge + 0.12, occNear * 0.58 + occFar * 0.42);
              float lightEnergy = clamp(exp(-shadowRaw * (1.75 + uStorm * 0.85)), 0.0, 1.0);

              // Subtle top-puff illumination vs darker underside ambient occlusion
              float detail = vnoise(wUv * 4.2 + vec2(-uTime * 0.004, uTime * 0.002));
              float topMask = clamp(0.25 + (1.0 - dens) * 0.48 + (detail - 0.5) * 0.22, 0.0, 1.0);
              float lit = clamp(lightEnergy * 0.78 + topMask * 0.28 + sd * 0.14, 0.0, 1.0);

              vec3 cCol = mix(uCloudShade, uCloudLit, lit);
              // Henyey-Greenstein inspired silver-lining forward scattering near sun!
              float hg = 0.036 / pow(max(1.0 + 0.72 * 0.72 - 1.44 * sunCos, 0.04), 1.5);
              float silver = clamp(hg * 0.075, 0.0, 1.0) * (1.0 - dens * 0.52) * (1.0 - uStorm * 0.78) * (1.0 - uNight * 0.85);
              cCol += uSunCol * (silver * 0.85 + pow(sd, 9.0) * (1.0 - dens * 0.45) * 0.28 * sunVis);

              // Subtle warm sky-horizon aerial fade on distant low clouds
              vec3 distantCloud = mix(uHorizon, cCol, mix(0.28, 1.0, smoothstep(0.015, 0.28, d.y)));
              float alpha = clamp(dens * horizonFade * (0.90 + uStorm * 0.08), 0.0, 0.96);

              // Soft cloud-interior transmittance dims solar disc naturally!
              col = mix(col, distantCloud, alpha);
              stormFlashGlow = dens * horizonFade;
            }
          }

          // 6. Localized Sheet Lightning inside Storm Anvil Clouds (never washes whole screen flat!)
          if (uFlash > 0.004) {
            float cell = pow(max(dot(dFlat, uFlashDir), 0.0), 4.5);
            float cloudGlow = 0.10 + stormFlashGlow * (0.42 + 1.35 * cell);
            col += vec3(0.68, 0.82, 1.0) * uFlash * cloudGlow;
          }

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.skyDome = new THREE.Mesh(new THREE.SphereGeometry(1050, 48, 28), this.skyMat);
    this.skyDome.renderOrder = -10;
    this.scene.add(this.skyDome);

    // Subtle optical glare sprite synced to solar disc (never overpowers clouds!)
    this.sunFlare = new THREE.Sprite(new THREE.SpriteMaterial({
      map: this.texBank.sunFlare, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.22,
    }));
    this.sunFlare.scale.set(145, 145, 1);
    this.scene.add(this.sunFlare);

    this.oceanMat = new THREE.ShaderMaterial({
      transparent: true,
      uniforms: {
        uTime: { value: 0 },
        uSkyTop: { value: new THREE.Color(0x0d3fa6) },
        uSkyMid: { value: new THREE.Color(0x2c7ee0) },
        uSkyH: { value: new THREE.Color(0xb9dcf6) },
        uCloudLit: { value: new THREE.Color(0xfafcff) },
        uCloudAmt: { value: 0.50 },
        uSunDir: { value: new THREE.Vector3(0.45, 0.56, -0.69).normalize() },
        uSunCol: { value: new THREE.Color(0xfff4d2) },
        uNight: { value: 0.0 },
      },
      vertexShader: `varying vec3 vW; void main(){ vec4 wp = modelMatrix * vec4(position,1.0); vW = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }`,
      fragmentShader: `
        uniform float uTime, uCloudAmt, uNight;
        uniform vec3 uSkyTop, uSkyMid, uSkyH, uCloudLit, uSunDir, uSunCol;
        varying vec3 vW;
        float hash21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(hash21(i),hash21(i+vec2(1,0)),f.x),mix(hash21(i+vec2(0,1)),hash21(i+vec2(1,1)),f.x),f.y); }
        void main(){
          vec3 V = cameraPosition - vW;
          float dist = length(V);
          V /= max(dist, 0.001);
          float w1 = sin(vW.x * 0.075 + vW.z * 0.048 + uTime * 1.15) * 0.042;
          float w2 = cos(vW.z * 0.115 - vW.x * 0.068 - uTime * 0.88) * 0.032;
          float w3 = sin((vW.x + vW.z) * 0.26 + uTime * 1.75) * 0.016;
          float w4 = (vnoise(vW.xz * 0.18 + vec2(uTime * 0.12, -uTime * 0.08)) - 0.5) * 0.055;
          vec3 N = normalize(vec3(w1 + w3 + w4, 1.0, w2 - w3 - w4 * 0.7));
          float fres = pow(max(1.0 - max(dot(N, V), 0.0), 0.0), 3.8);
          float shallow = clamp(1.0 - (vW.x - 314.0) / 140.0, 0.0, 1.0);
          vec3 deepCol = mix(vec3(0.012, 0.085, 0.21), vec3(0.006, 0.022, 0.065), uNight);
          vec3 shoreCol = mix(vec3(0.035, 0.26, 0.34), vec3(0.012, 0.06, 0.11), uNight);
          vec3 base = mix(deepCol, shoreCol, shallow * 0.65);

          vec3 R = reflect(-V, N);
          float ry = max(R.y, 0.0);
          vec3 refl = mix(uSkyH, uSkyMid, 1.0 - exp(-ry * 10.0));
          refl = mix(refl, uSkyTop, 1.0 - exp(-ry * 4.0));
          // Subtle moving cloud sheen reflected in ocean water!
          if (ry > 0.02) {
            float rCl = vnoise(R.xz / (ry + 0.25) * 1.6 + vec2(uTime * 0.01, 0.0));
            refl = mix(refl, uCloudLit * 0.92, smoothstep(0.66 - uCloudAmt * 0.22, 0.92, rCl) * 0.34 * smoothstep(0.02, 0.22, ry));
          }

          vec3 H = normalize(normalize(uSunDir) + V);
          float ndh = max(dot(N, H), 0.0);
          float spec = pow(ndh, 300.0) * 1.9 + pow(ndh, 38.0) * 0.15;
          vec3 water = mix(base, refl, 0.30 + fres * 0.67) + uSunCol * spec * (1.0 - uNight * 0.45);
          float fogF = smoothstep(220.0, 980.0, dist);
          gl_FragColor = vec4(mix(water, uSkyH, fogF), 0.96);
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

  applyMood(mood, sunLight, hemiLight, renderer, buildingMats, lampMats, rimLight = null) {
    const u = this.skyMat.uniforms;
    this.raining = mood === 'storm';
    this.rainLines.visible = this.raining;

    if (mood === 'day') {
      u.uTop.value.setHex(0x0d3fa6); u.uMid.value.setHex(0x2c7ee0); u.uHorizon.value.setHex(0xb9dcf6); u.uGround.value.setHex(0x4b6a88);
      u.uCloudLit.value.setHex(0xfafcff); u.uCloudShade.value.setHex(0x6f89ab); u.uCloudAmt.value = 0.50; u.uCirrusAmt.value = 0.48;
      u.uSunDir.value.set(0.45, 0.56, -0.69).normalize(); u.uSunCol.value.setHex(0xfff4d2);
      u.uStars.value = 0; u.uNight.value = 0; u.uSunset.value = 0; u.uStorm.value = 0; u.uFogAmt.value = 0;
      sunLight.color.setHex(0xfff4dc); sunLight.intensity = 2.65;
      hemiLight.color.setHex(0x9ecaff); hemiLight.groundColor.setHex(0x524c3e); hemiLight.intensity = 0.88;
      if (rimLight) { rimLight.color.setHex(0x88bfff); rimLight.intensity = 0.72; }
      this.scene.fog.color.setHex(0xb9dcf6); this.scene.fog.density = 0.00052;
      this.scene.background = new THREE.Color(0x2c7ee0);
      renderer.toneMappingExposure = 1.00;
      this.sunFlare.material.color.setHex(0xfff4d2); this.sunFlare.material.opacity = 0.24; this.sunFlare.scale.set(145, 145, 1); this.sunFlare.visible = true;
      buildingMats.forEach((m) => m.emissiveIntensity = 0.02);
      lampMats.forEach((m) => { m.color.setHex(0x9ca3af); if ('emissiveIntensity' in m) m.emissiveIntensity = 0.25; });
    } else if (mood === 'night') {
      u.uTop.value.setHex(0x01030b); u.uMid.value.setHex(0x070f26); u.uHorizon.value.setHex(0x131d38); u.uGround.value.setHex(0x050812);
      u.uCloudLit.value.setHex(0x2e3f6e); u.uCloudShade.value.setHex(0x080d1a); u.uCloudAmt.value = 0.36; u.uCirrusAmt.value = 0.22;
      u.uSunDir.value.set(-0.42, 0.36, -0.83).normalize(); u.uMoonDir.value.copy(u.uSunDir.value); u.uSunCol.value.setHex(0x82a8ff);
      u.uStars.value = 1.0; u.uNight.value = 1.0; u.uSunset.value = 0; u.uStorm.value = 0; u.uFogAmt.value = 0;
      sunLight.color.setHex(0x7aa4f8); sunLight.intensity = 0.42;
      hemiLight.color.setHex(0x243666); hemiLight.groundColor.setHex(0x0c0e16); hemiLight.intensity = 0.36;
      if (rimLight) { rimLight.color.setHex(0x4a6bb5); rimLight.intensity = 0.42; }
      this.scene.fog.color.setHex(0x10182e); this.scene.fog.density = 0.00105;
      this.scene.background = new THREE.Color(0x050918);
      renderer.toneMappingExposure = 1.12;
      this.sunFlare.visible = false; // Real cratered moon + corona rendered in sky shader!
      buildingMats.forEach((m) => m.emissiveIntensity = 1.18);
      lampMats.forEach((m) => { m.color.setHex(0xffe7aa); if ('emissiveIntensity' in m) m.emissiveIntensity = 4.2; });
    } else if (mood === 'storm') {
      u.uTop.value.setHex(0x111a26); u.uMid.value.setHex(0x233040); u.uHorizon.value.setHex(0x49586b); u.uGround.value.setHex(0x182028);
      u.uCloudLit.value.setHex(0x738499); u.uCloudShade.value.setHex(0x1a222c); u.uCloudAmt.value = 0.96; u.uCirrusAmt.value = 0.0;
      u.uSunDir.value.set(0.22, 0.46, -0.86).normalize(); u.uSunCol.value.setHex(0x9cb6d4);
      u.uStars.value = 0; u.uNight.value = 0; u.uSunset.value = 0; u.uStorm.value = 1.0; u.uFogAmt.value = 0.15;
      sunLight.color.setHex(0x9db4cc); sunLight.intensity = 1.15;
      hemiLight.color.setHex(0x5c6e85); hemiLight.groundColor.setHex(0x232a33); hemiLight.intensity = 0.90;
      if (rimLight) { rimLight.color.setHex(0x728aa6); rimLight.intensity = 0.52; }
      this.scene.fog.color.setHex(0x49586b); this.scene.fog.density = 0.0017;
      this.scene.background = new THREE.Color(0x2d3a49);
      renderer.toneMappingExposure = 1.02;
      this.sunFlare.visible = false;
      buildingMats.forEach((m) => m.emissiveIntensity = 0.65);
      lampMats.forEach((m) => { m.color.setHex(0xffe6a6); if ('emissiveIntensity' in m) m.emissiveIntensity = 2.8; });
    } else if (mood === 'fog') {
      u.uTop.value.setHex(0x5e7388); u.uMid.value.setHex(0x90a3b6); u.uHorizon.value.setHex(0xcad4e0); u.uGround.value.setHex(0x6e7b89);
      u.uCloudLit.value.setHex(0xe2e8f0); u.uCloudShade.value.setHex(0x7c8d9e); u.uCloudAmt.value = 0.88; u.uCirrusAmt.value = 0.15;
      u.uSunDir.value.set(0.32, 0.42, -0.85).normalize(); u.uSunCol.value.setHex(0xf1f5f9);
      u.uStars.value = 0; u.uNight.value = 0; u.uSunset.value = 0; u.uStorm.value = 0; u.uFogAmt.value = 1.0;
      sunLight.color.setHex(0xe2e8f0); sunLight.intensity = 1.45;
      hemiLight.color.setHex(0xdbeafe); hemiLight.groundColor.setHex(0x475569); hemiLight.intensity = 0.95;
      if (rimLight) { rimLight.color.setHex(0xcbd5e1); rimLight.intensity = 0.55; }
      this.scene.fog.color.setHex(0xcad4e0); this.scene.fog.density = 0.0040;
      this.scene.background = new THREE.Color(0xb6c4d2);
      renderer.toneMappingExposure = 0.96;
      this.sunFlare.visible = false;
      buildingMats.forEach((m) => m.emissiveIntensity = 0.35);
      lampMats.forEach((m) => { m.color.setHex(0xffe7aa); if ('emissiveIntensity' in m) m.emissiveIntensity = 2.2; });
    } else if (mood === 'haze') {
      u.uTop.value.setHex(0x26569c); u.uMid.value.setHex(0x7aa0c8); u.uHorizon.value.setHex(0xf2c98e); u.uGround.value.setHex(0x806a52);
      u.uCloudLit.value.setHex(0xfff0d4); u.uCloudShade.value.setHex(0xb38a68); u.uCloudAmt.value = 0.42; u.uCirrusAmt.value = 0.52;
      u.uSunDir.value.set(0.62, 0.34, -0.70).normalize(); u.uSunCol.value.setHex(0xffe1a4);
      u.uStars.value = 0; u.uNight.value = 0; u.uSunset.value = 0.35; u.uStorm.value = 0; u.uFogAmt.value = 0.25;
      sunLight.color.setHex(0xffe0aa); sunLight.intensity = 2.60;
      hemiLight.color.setHex(0xffdfba); hemiLight.groundColor.setHex(0x5c4b37); hemiLight.intensity = 0.85;
      if (rimLight) { rimLight.color.setHex(0xffcfa0); rimLight.intensity = 0.62; }
      this.scene.fog.color.setHex(0xedd0a4); this.scene.fog.density = 0.00125;
      this.scene.background = new THREE.Color(0xdcb98f);
      renderer.toneMappingExposure = 1.04;
      this.sunFlare.material.color.setHex(0xffe4ae); this.sunFlare.material.opacity = 0.32; this.sunFlare.scale.set(170, 170, 1); this.sunFlare.visible = true;
      buildingMats.forEach((m) => m.emissiveIntensity = 0.14);
      lampMats.forEach((m) => { m.color.setHex(0xffe4aa); if ('emissiveIntensity' in m) m.emissiveIntensity = 1.0; });
    } else {
      u.uTop.value.setHex(0x102452); u.uMid.value.setHex(0x4c4a7e); u.uHorizon.value.setHex(0xf58b4e); u.uGround.value.setHex(0x4b2f35);
      u.uCloudLit.value.setHex(0xffcfa0); u.uCloudShade.value.setHex(0x5c3c58); u.uCloudAmt.value = 0.58; u.uCirrusAmt.value = 0.62;
      u.uSunDir.value.set(0.58, 0.20, -0.79).normalize(); u.uSunCol.value.setHex(0xffc982);
      u.uStars.value = 0.08; u.uNight.value = 0.0; u.uSunset.value = 1.0; u.uStorm.value = 0; u.uFogAmt.value = 0;
      sunLight.color.setHex(0xffc992); sunLight.intensity = 2.45;
      hemiLight.color.setHex(0xffc092); hemiLight.groundColor.setHex(0x3b2f3d); hemiLight.intensity = 0.82;
      if (rimLight) { rimLight.color.setHex(0x9a82c4); rimLight.intensity = 0.64; }
      this.scene.fog.color.setHex(0xdc8c62); this.scene.fog.density = 0.00072;
      this.scene.background = new THREE.Color(0x9c6564);
      renderer.toneMappingExposure = 1.04;
      this.sunFlare.material.color.setHex(0xffcf94); this.sunFlare.material.opacity = 0.34; this.sunFlare.scale.set(175, 175, 1); this.sunFlare.visible = true;
      buildingMats.forEach((m) => m.emissiveIntensity = 0.32);
      lampMats.forEach((m) => { m.color.setHex(0xffdfa0); if ('emissiveIntensity' in m) m.emissiveIntensity = 2.0; });
    }
    this._syncOceanFromSky();
  }

  _syncOceanFromSky() {
    const u = this.skyMat.uniforms;
    const o = this.oceanMat.uniforms;
    o.uSkyTop.value.copy(u.uTop.value);
    o.uSkyMid.value.copy(u.uMid.value);
    o.uSkyH.value.copy(u.uHorizon.value);
    o.uCloudLit.value.copy(u.uCloudLit.value);
    o.uCloudAmt.value = u.uCloudAmt.value;
    o.uSunDir.value.copy(u.uSunDir.value);
    o.uSunCol.value.copy(u.uSunCol.value);
    o.uNight.value = u.uNight.value;
  }

  // Smooth 24-Hour Dynamic Sky/Sun/Fog Clock (0..24)
  applyClockHour(hr, sunLight, hemiLight, renderer, buildingMats, lampMats, rimLight = null) {
    const h = ((hr % 24) + 24) % 24;
    const u = this.skyMat.uniforms;
    // Sun arc: rises 6:00, zenith 12:30, sets 19:00
    const sunAng = ((h - 6) / 13) * Math.PI;
    const elev = Math.sin(sunAng);
    const sx = Math.cos(sunAng) * 0.85;
    const sy = Math.max(0.09, Math.abs(elev) * 0.84);
    const night = Math.max(0, Math.min(1, elev < -0.16 ? 1 : (elev < 0.07 ? (0.07 - elev) / 0.23 : 0)));
    const sunset = Math.exp(-Math.pow((elev - 0.12) / 0.22, 2));

    u.uSunDir.value.set(sx, elev > 0 ? sy : 0.36, -0.68).normalize();
    u.uMoonDir.value.set(-0.42, 0.38, -0.82).normalize();
    if (night > 0.5) u.uSunDir.value.copy(u.uMoonDir.value);
    u.uNight.value = night;
    u.uSunset.value = sunset * (1 - night * 0.65);
    u.uStars.value = Math.max(0, Math.min(1, (night - 0.40) / 0.45));
    u.uStorm.value = this.raining ? 1.0 : 0.0;
    u.uFogAmt.value = 0.0;
    u.uCirrusAmt.value = this.raining ? 0.0 : (0.48 + sunset * 0.18 - night * 0.24);
    u.uCloudAmt.value = this.raining ? 0.96 : (0.50 + sunset * 0.08 - night * 0.12);

    const cDayTop = new THREE.Color(0x0d3fa6), cSetTop = new THREE.Color(0x102452), cNitTop = new THREE.Color(0x020511);
    const cDayMid = new THREE.Color(0x2c7ee0), cSetMid = new THREE.Color(0x4c4a7e), cNitMid = new THREE.Color(0x0b1634);
    const cDayH = new THREE.Color(0xb9dcf6), cSetH = new THREE.Color(0xf58b4e), cNitH = new THREE.Color(0x1f2b4d);
    const cDayG = new THREE.Color(0x4b6a88), cSetG = new THREE.Color(0x4b2f35), cNitG = new THREE.Color(0x070b18);

    u.uTop.value.copy(cDayTop).lerp(cSetTop, sunset * 0.85).lerp(cNitTop, night);
    u.uMid.value.copy(cDayMid).lerp(cSetMid, sunset * 0.88).lerp(cNitMid, night);
    u.uHorizon.value.copy(cDayH).lerp(cSetH, sunset * 0.92).lerp(cNitH, night);
    u.uGround.value.copy(cDayG).lerp(cSetG, sunset * 0.85).lerp(cNitG, night);
    u.uCloudLit.value.setHex(0xfafcff).lerp(new THREE.Color(0xffcfa0), sunset * 0.88).lerp(new THREE.Color(0x3b4d7c), night);
    u.uCloudShade.value.setHex(0x6f89ab).lerp(new THREE.Color(0x5c3c58), sunset * 0.80).lerp(new THREE.Color(0x0b1122), night);
    u.uSunCol.value.setHex(0xfff4d2).lerp(new THREE.Color(0xffbe7a), sunset).lerp(new THREE.Color(0x8db2ff), night);

    sunLight.intensity = Math.max(0.68, 2.65 * (1 - night * 0.74));
    sunLight.color.copy(u.uSunCol.value);
    hemiLight.color.setHex(0x9ecaff).lerp(new THREE.Color(0xffc092), sunset * 0.75).lerp(new THREE.Color(0x30457d), night);
    hemiLight.intensity = 0.88 - night * 0.16;
    if (rimLight) {
      rimLight.color.setHex(0x88bfff).lerp(new THREE.Color(0x9a82c4), sunset * 0.8).lerp(new THREE.Color(0x5274bd), night);
      rimLight.intensity = 0.72 - night * 0.26;
    }
    this.scene.fog.color.copy(u.uHorizon.value).lerp(u.uMid.value, night * 0.22);
    this.scene.fog.density = 0.00052 + night * 0.00046 + sunset * 0.00020;
    this.scene.background = u.uTop.value.clone().lerp(u.uMid.value, 0.55);
    renderer.toneMappingExposure = 1.00 + night * 0.24 + sunset * 0.04;
    this.sunFlare.visible = !this.raining && night < 0.45;
    if (this.sunFlare.visible) {
      this.sunFlare.material.color.copy(u.uSunCol.value);
      this.sunFlare.material.opacity = (0.24 + sunset * 0.10) * (1 - night * 1.4);
    }

    buildingMats.forEach((m) => m.emissiveIntensity = 0.04 + night * 0.92 + sunset * 0.28);
    lampMats.forEach((m) => {
      m.color.setHex(night > 0.25 || sunset > 0.35 ? 0xffe4a0 : 0x9ca3af);
      if ('emissiveIntensity' in m) m.emissiveIntensity = 0.25 + night * 3.4 + sunset * 1.8;
    });
    this._syncOceanFromSky();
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
        this.lightningFlash = 1.0;
        const fAng = Math.random() * Math.PI * 2;
        this._flashDir.set(Math.cos(fAng), Math.sin(fAng));
        this.skyMat.uniforms.uFlashDir.value.copy(this._flashDir);
        this.lightningTimer = 6.5 + Math.random() * 9.5;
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
