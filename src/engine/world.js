// Abidjan 3D — Édition Ultime : moteur 3D, ciel & météo tropicale, sol/lagune, overlays, 363k bâtiments OSM, routes, métro & communes
import * as THREE from 'three';
import { MapControls } from 'three/addons/controls/MapControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import {
  U, BASE_VE, GEO, BLD, MW, MH, SX, SZ,
  mx, mz, invX, invZ, lonX, latY, xLon, yLat, Y, LL, vecToLatLon,
  clamp, lerp, sstep, hash, dec, COL, nextFrame,
  SH, OVERLAY_MODES, GLSL_NOISE, Mesher, isCleared,
  GLOW_MATS, emissiveMat, registerGlowMat,
  bus, APP, getVE, setVE,
} from '../core/config.js';

// ============================================================ Presets Qualité & Météo
export const QUALITY_PRESETS = {
  ultra:       { id: 'ultra',       label: 'Ultra',       maxDpr: 1.75, shadowSize: 2048, samples: 4, bloom: true,  shadows: true,  lodScale: 1.00, rainRatio: 1.00 },
  balanced:    { id: 'balanced',    label: 'Équilibré',   maxDpr: 1.35, shadowSize: 1024, samples: 2, bloom: true,  shadows: true,  lodScale: 0.72, rainRatio: 0.65 },
  performance: { id: 'performance', label: 'Performance', maxDpr: 1.00, shadowSize: 1024, samples: 0, bloom: false, shadows: false, lodScale: 0.48, rainRatio: 0.35 },
};

export const WEATHER_PRESETS = {
  sun: {
    id: 'sun', label: 'Soleil Tropical', icon: '☀️',
    rain: 0, harmattan: 0, wet: 0, cloud: 0.30,
    fogMult: 1.0, sunMult: 1.05, ambMult: 1.05, bloomAdd: 0.0, sunGlow: 1.0, warmShift: 0.0, starBoost: 1.0,
  },
  golden: {
    id: 'golden', label: 'Heure Dorée Cinéma', icon: '✨', suggestedHour: 17.85,
    rain: 0, harmattan: 0.18, wet: 0.08, cloud: 0.38,
    fogMult: 1.18, sunMult: 1.15, ambMult: 0.98, bloomAdd: 0.20, sunGlow: 1.65, warmShift: 0.38, starBoost: 1.0,
  },
  harmattan: {
    id: 'harmattan', label: "Brume d'Harmattan", icon: '🌫️',
    rain: 0, harmattan: 0.94, wet: 0, cloud: 0.42,
    fogMult: 2.35, sunMult: 0.72, ambMult: 1.12, bloomAdd: 0.12, sunGlow: 1.35, warmShift: 0.65, starBoost: 0.35,
  },
  storm: {
    id: 'storm', label: 'Orage Tropical', icon: '⛈️',
    rain: 1.0, harmattan: 0, wet: 0.95, cloud: 0.94,
    fogMult: 2.05, sunMult: 0.38, ambMult: 0.74, bloomAdd: 0.12, sunGlow: 0.35, warmShift: -0.15, starBoost: 0.04,
  },
  clear_night: {
    id: 'clear_night', label: 'Nuit Étoilée', icon: '🌙', suggestedHour: 21.8,
    rain: 0, harmattan: 0, wet: 0.10, cloud: 0.08,
    fogMult: 0.72, sunMult: 1.0, ambMult: 0.96, bloomAdd: 0.24, sunGlow: 1.05, warmShift: -0.05, starBoost: 2.2,
  },
};

// ============================================================ Éphémérides solaires réelles pour Abidjan (5.33° N, -4.02° O)
const ABIDJAN_LAT_RAD = (5.33 * Math.PI) / 180;
const SOLAR_NOON_UTC = 12.268; // Abidjan est en GMT+0, longitude -4.02° -> midi solaire ~12h16

export function getSunInfo(hour, month = 3) {
  const h = ((hour % 24) + 24) % 24;
  const dayOfYear = ((clamp(month, 1, 12) - 1) * 30.44) + 15;
  // Déclinaison solaire en radians
  const decl = 0.4091 * Math.sin(((2 * Math.PI) / 365) * (dayOfYear - 81));
  const ha = ((h - SOLAR_NOON_UTC) * 15 * Math.PI) / 180; // angle horaire (rad)

  const sinAlt = Math.sin(ABIDJAN_LAT_RAD) * Math.sin(decl) +
    Math.cos(ABIDJAN_LAT_RAD) * Math.cos(decl) * Math.cos(ha);
  const altRad = Math.asin(clamp(sinAlt, -1, 1));
  const cosAlt = Math.max(0.0001, Math.cos(altRad));

  // Azimut astronomique (0° Nord, 90° Est, 180° Sud, 270° Ouest)
  const cosAz = clamp(
    (Math.sin(decl) - Math.sin(altRad) * Math.sin(ABIDJAN_LAT_RAD)) / (cosAlt * Math.cos(ABIDJAN_LAT_RAD)),
    -1, 1,
  );
  let azRad = Math.acos(cosAz);
  if (ha > 0) azRad = Math.PI * 2 - azRad;

  // Vecteur 3D en coordonnées scène (+X Est, +Y Haut, -Z Nord)
  const dir = new THREE.Vector3(
    Math.cos(altRad) * Math.sin(azRad),
    Math.sin(altRad),
    -Math.cos(altRad) * Math.cos(azRad),
  ).normalize();

  // Lever / coucher approchés
  const cosH0 = clamp(-Math.tan(ABIDJAN_LAT_RAD) * Math.tan(decl), -1, 1);
  const halfDayH = (Math.acos(cosH0) * 180) / (Math.PI * 15);
  const altDeg = (altRad * 180) / Math.PI;
  return {
    hour: h,
    month,
    altitudeDeg: altDeg,
    elevationDeg: altDeg,
    azimuthDeg: (azRad * 180) / Math.PI,
    sunriseHour: SOLAR_NOON_UTC - halfDayH,
    sunsetHour: SOLAR_NOON_UTC + halfDayH,
    isDay: altRad > -0.04,
    dir,
  };
}

// ============================================================ Utilitaires Canvas / OSM
const CS = 4096;
const mkCanvas = s => {
  const c = document.createElement('canvas');
  c.width = c.height = s;
  return c;
};

function trace(ctx, e, S, close) {
  const kx = S / MW, ky = S / MH;
  let x = 0, y = 0;
  for (let i = 0; i < e.length; i += 2) {
    x += e[i];
    y += e[i + 1];
    if (i) ctx.lineTo(x * kx, S - y * ky);
    else ctx.moveTo(x * kx, S - y * ky);
  }
  if (close) ctx.closePath();
}

function fillPolys(ctx, polys, S) {
  if (!polys) return;
  for (const rings of polys) {
    ctx.beginPath();
    for (const r of rings) trace(ctx, r, S, true);
    ctx.fill('evenodd');
  }
}

function strokeLines(ctx, lines, S) {
  if (!lines) return;
  ctx.beginPath();
  for (const l of lines) trace(ctx, l, S, false);
  ctx.stroke();
}

function drawOcean(ctx, S) {
  const kx = S / MW;
  for (const c of (GEO.coast || [])) {
    const p = dec(c);
    ctx.beginPath();
    trace(ctx, c, S, false);
    ctx.lineTo(p[p.length - 2] * kx, S + 400);
    ctx.lineTo(p[0] * kx, S + 400);
    ctx.closePath();
    ctx.fill();
  }
}

function drawWater(ctx, S) {
  drawOcean(ctx, S);
  fillPolys(ctx, GEO.water, S);
}

function normStr(s) {
  return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
}

// Point-dans-polygone 2D (anneau Float32Array [x0,y0,x1,y1,...])
function pointInRing(px, py, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 2; i < pts.length; j = i, i += 2) {
    const xi = pts[i], yi = pts[i + 1], xj = pts[j], yj = pts[j + 1];
    if (((yi > py) !== (yj > py)) && (px < ((xj - xi) * (py - yi)) / ((yj - yi) || 1e-9) + xi)) {
      inside = !inside;
    }
  }
  return inside;
}

// ============================================================ Clés d'éclairage horaire
const TIME_KEYS = [
  { h: 0.0,  zen: '#040819', hor: '#111b36', sun: '#aec2ff', si: 0.16, amb: 0.15, night: 1.00, fog: 0.000085, bloom: 0.58 },
  { h: 5.3,  zen: '#070e24', hor: '#192544', sun: '#b0c4ff', si: 0.16, amb: 0.15, night: 1.00, fog: 0.000090, bloom: 0.58 },
  { h: 6.25, zen: '#496fb9', hor: '#ffc79a', sun: '#ffb076', si: 1.75, amb: 0.72, night: 0.28, fog: 0.000135, bloom: 0.48 },
  { h: 7.6,  zen: '#5497e0', hor: '#ffedd6', sun: '#ffe4bf', si: 2.75, amb: 1.02, night: 0.00, fog: 0.000115, bloom: 0.28 },
  { h: 12.5, zen: '#4292ea', hor: '#dfeffa', sun: '#fffaf0', si: 3.35, amb: 1.22, night: 0.00, fog: 0.000088, bloom: 0.22 },
  { h: 16.2, zen: '#4f94e2', hor: '#ffeed9', sun: '#ffe6c0', si: 3.10, amb: 1.10, night: 0.00, fog: 0.000100, bloom: 0.28 },
  { h: 17.7, zen: '#5572c4', hor: '#ffc895', sun: '#ffaa6b', si: 2.50, amb: 0.86, night: 0.16, fog: 0.000128, bloom: 0.46 },
  { h: 18.6, zen: '#28367c', hor: '#ef8354', sun: '#ff8048', si: 1.05, amb: 0.56, night: 0.74, fog: 0.000138, bloom: 0.56 },
  { h: 19.6, zen: '#050b20', hor: '#121d3c', sun: '#aec2ff', si: 0.16, amb: 0.15, night: 1.00, fog: 0.000088, bloom: 0.60 },
  { h: 24.0, zen: '#040819', hor: '#111b36', sun: '#aec2ff', si: 0.16, amb: 0.15, night: 1.00, fog: 0.000085, bloom: 0.58 },
].map(k => ({ ...k, zen: COL(k.zen), hor: COL(k.hor), sun: COL(k.sun) }));

const PERIOD_NAMES = [
  [0, 'Nuit'],
  [5.2, 'Aube'],
  [7.2, 'Matin'],
  [11.0, 'Milieu de journée'],
  [14.5, 'Après-midi'],
  [16.6, "Fin d'après-midi"],
  [17.9, 'Coucher du soleil'],
  [18.9, 'Crépuscule'],
  [19.8, 'Nuit'],
];

// Palettes architecturales OSM
const WALLS = ['#efe7d8', '#e6d7bd', '#dcc8a9', '#f3efe7', '#d8ba9c', '#cfd4d8', '#ead3b9', '#cbbba6', '#e2ddd0', '#d6c2a0'].map(COL);
const TOWERS = ['#dfe5ea', '#cfd8de', '#e9e4da', '#bfcad3', '#d9d2c4', '#aebdc9'].map(COL);
const HFIX = [
  [5.32657, -4.00463, 60, 14],
  [5.31944, -4.01574, 30, 13],
  [5.32724, -4.00504, 40, 14],
].map(([la, lo, r, h]) => [lonX(lo), latY(la), r * r, h]);

// ============================================================ Construction du monde 3D
export async function createWorld(canvas, onProgress = async () => {}) {
  const w0 = Math.max(1, window.innerWidth || canvas.clientWidth || 1280);
  const h0 = Math.max(1, window.innerHeight || canvas.clientHeight || 720);

  // ---------- 1. Renderer, Scene, Camera, Controls, Post-Processing
  let qualityId = APP.state.quality || 'ultra';
  let qualityCfg = QUALITY_PRESETS[qualityId] || QUALITY_PRESETS.ultra;

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: false,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: true,
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, qualityCfg.maxDpr));
  renderer.setSize(w0, h0, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = qualityCfg.shadows;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.info.autoReset = false;
  let lastDrawCalls = 0;
  let lastTriangles = 0;

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0xcfe0ee, 0.00018);

  const camera = new THREE.PerspectiveCamera(42, w0 / h0, 2, 46000);
  camera.position.set(0, 2600, 3000);

  const controls = new MapControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.085;
  controls.minDistance = 12;
  controls.maxDistance = 5400;
  controls.maxPolarAngle = THREE.MathUtils.degToRad(85);
  controls.zoomToCursor = true;
  controls.screenSpacePanning = false;
  controls.zoomSpeed = 1.1;
  controls.rotateSpeed = 0.55;

  let rt = new THREE.WebGLRenderTarget(w0, h0, {
    type: THREE.HalfFloatType,
    samples: qualityCfg.samples,
  });
  const composer = new EffectComposer(renderer, rt);
  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);
  const bloom = new UnrealBloomPass(
    new THREE.Vector2(Math.max(1, w0 / 2), Math.max(1, h0 / 2)),
    0.35, 0.68, 0.90,
  );
  bloom.enabled = qualityCfg.bloom;
  composer.addPass(bloom);
  const outputPass = new OutputPass();
  composer.addPass(outputPass);

  // Lumières principales
  const hemi = new THREE.HemisphereLight(0xbfd9ff, 0x6b5a45, 1.0);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xffffff, 3.0);
  sun.castShadow = qualityCfg.shadows;
  sun.shadow.mapSize.set(qualityCfg.shadowSize, qualityCfg.shadowSize);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.6;
  scene.add(sun, sun.target);

  // Synchronisation précoce dans APP
  APP.scene = scene;
  APP.camera = camera;
  APP.renderer = renderer;
  APP.composer = composer;
  APP.controls = controls;
  APP.bloom = bloom;

  // ---------- 2. Ciel procédural nouvelle génération (Rayleigh/Mie, nuages 2 couches, Harmattan, éclairs, étoiles)
  const skyUniforms = {
    uSunDir: SH.uSunDir,
    uSunCol: SH.uSunCol,
    uZen: SH.uZen,
    uHor: SH.uHor,
    uNight: SH.uNight,
    uTime: SH.uTime,
    uSunVis: SH.uSunVis,
    uRain: SH.uRain,
    uHarmattan: SH.uHarmattan,
    uCloudCover: SH.uCloudCover,
    uLightning: SH.uLightning,
    uSunGlow: SH.uSunGlow,
    uEraTint: SH.uEraTint,
    uStarBoost: { value: 1.0 },
    uFlashDir: { value: new THREE.Vector3(0.4, 0.45, -0.7).normalize() },
  };

  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(12000, 48, 28),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      depthTest: false,
      fog: false,
      uniforms: skyUniforms,
      vertexShader: `
        varying vec3 vD;
        void main() {
          vD = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        uniform vec3 uSunDir, uSunCol, uZen, uHor, uFlashDir;
        uniform float uNight, uTime, uSunVis, uRain, uHarmattan, uCloudCover, uLightning, uSunGlow, uEraTint, uStarBoost;
        varying vec3 vD;
        ${GLSL_NOISE}
        void main() {
          vec3 d = vD / max(length(vD), 1e-4);
          float h = max(d.y, 0.0);

          // Gradient Rayleigh ciel-horizon
          vec3 col = mix(uHor, uZen, pow(max(h, 0.0001), 0.44));

          // Voile d'Harmattan (brume saharienne ocre-dorée sur l'horizon)
          vec3 harmCol = mix(vec3(0.86, 0.66, 0.41), vec3(0.18, 0.14, 0.11), uNight);
          float harmBand = exp(-h * 3.4) * 0.85 + 0.15;
          col = mix(col, harmCol, uHarmattan * harmBand * 0.72);

          // Assombrissement orageux du dôme
          vec3 stormZen = mix(vec3(0.14, 0.18, 0.24), vec3(0.03, 0.04, 0.08), uNight);
          vec3 stormHor = mix(vec3(0.28, 0.33, 0.39), vec3(0.07, 0.09, 0.14), uNight);
          col = mix(col, mix(stormHor, stormZen, pow(max(h, 0.0001), 0.5)), uRain * 0.78);

          // Halo Mie & disque solaire / lunaire
          float s = max(dot(d, uSunDir), 1e-4);
          float sunClear = (1.0 - uRain * 0.82) * (1.0 - uHarmattan * 0.45);
          float mieWide = pow(s, 5.0) * 0.24 * uSunGlow + pow(s, 40.0) * 0.52 * uSunGlow;
          col += uSunCol * mieWide * mix(1.0, 0.24, uNight) * (1.0 - uRain * 0.75) * uSunVis;
          // Disque adouci par l'Harmattan
          float diskLo = mix(0.99962, 0.9975, uHarmattan);
          float diskHi = mix(0.99986, 0.9994, uHarmattan);
          col += uSunCol * smoothstep(diskLo, diskHi, s) * mix(11.0, 3.0, uNight) * sunClear * uSunVis;

          // Couche 1 : cirrus hauts rapides
          float invH = 1.0 / (h + 0.16);
          vec2 cp1 = d.xz * invH * 1.15 + vec2(uTime * 0.0055, uTime * 0.0018);
          float cir = smoothstep(0.56, 0.88, fbm(cp1 * 1.9)) * smoothstep(0.02, 0.28, d.y);

          // Couche 2 : cumulus tropicaux volumineux (densité pilotée par uCloudCover)
          vec2 cp2 = d.xz * (1.0 / (h + 0.22)) * 1.45 + vec2(uTime * 0.0038, -uTime * 0.0014);
          float nCum = fbm(cp2 * 1.45 + vec2(fbm(cp2 * 0.8) * 0.65));
          float cThresh = mix(0.76, 0.24, clamp(uCloudCover, 0.0, 1.0));
          float cum = smoothstep(cThresh, cThresh + 0.30, nCum) * smoothstep(0.015, 0.22, d.y);

          vec3 cumBright = mix(mix(uHor, vec3(1.0), 0.62), vec3(0.42, 0.46, 0.52), uRain) * mix(1.0, 0.15, uNight);
          vec3 cumDark = mix(vec3(0.45, 0.52, 0.62), vec3(0.10, 0.12, 0.17), max(uRain, uNight * 0.85));
          vec3 cumCol = mix(cumBright, cumDark, smoothstep(0.35, 0.85, nCum) * mix(0.35, 0.82, uRain));
          // Liseré doré / argenté face au soleil
          cumCol += uSunCol * (0.18 + 0.22 * uSunGlow) * pow(s, 4.0) * (1.0 - uRain * 0.65) * (1.0 - uNight * 0.75);
          // Éclairs dans les nuages d'orage
          float flashSpot = pow(max(dot(d, uFlashDir), 1e-4), 6.0);
          cumCol += vec3(0.78, 0.88, 1.0) * uLightning * (0.45 + 2.2 * flashSpot);

          col = mix(col, mix(uHor, vec3(1.0), 0.5) * mix(1.0, 0.18, uNight), cir * 0.28 * (1.0 - uRain * 0.5));
          col = mix(col, cumCol, cum * mix(0.62, 0.94, uRain));
          col += vec3(0.55, 0.68, 0.95) * uLightning * (0.12 + 0.55 * flashSpot) * smoothstep(0.0, 0.35, d.y);

          // Étoiles tropicales (2 octaves + scintillation)
          float skyClear = (1.0 - cum * 0.88) * (1.0 - uRain * 0.95) * (1.0 - uHarmattan * 0.55);
          vec2 sp = d.xz / (abs(d.y) + 0.32) * 185.0;
          vec2 si = floor(sp);
          float st = h21(si);
          float star1 = step(0.9958, st) * smoothstep(0.48, 0.0, length(fract(sp) - 0.5)) * (0.55 + 0.45 * sin(uTime * 2.3 + st * 95.0));
          vec2 sp2 = d.xz / (abs(d.y) + 0.36) * 320.0;
          float st2 = h21(floor(sp2));
          float star2 = step(0.9972, st2) * smoothstep(0.45, 0.0, length(fract(sp2) - 0.5)) * 0.55;
          vec3 starCol = mix(vec3(0.84, 0.92, 1.0), vec3(1.0, 0.92, 0.78), fract(st * 19.3));
          col += starCol * (star1 * 2.4 + star2) * uNight * uStarBoost * smoothstep(0.02, 0.28, d.y) * skyClear;

          // Subtile teinte d'époque (1960 chaud vintage / 2030 azur futuriste)
          if (uEraTint < -0.01) {
            col = mix(col, col * vec3(1.06, 0.98, 0.86), -uEraTint * 0.65);
          } else if (uEraTint > 0.01) {
            col = mix(col, col * vec3(0.96, 1.02, 1.08), uEraTint * 0.55);
          }

          if (d.y < 0.0) col = mix(uHor, harmCol, uHarmattan * 0.65);
          gl_FragColor = vec4(clamp(col * 1.18, vec3(0.0), vec3(14.0)), 1.0);
        }`,
    }),
  );
  sky.renderOrder = -10;
  sky.frustumCulled = false;
  scene.add(sky);

  // ---------- 3. Décodage des 355 323 bâtiments OSM
  await onProgress(0.06, 'Décodage des 363 000 bâtiments OSM…');
  let BLDV = null;
  let bldCount = BLD.n || 0;
  if (BLD.b64 && bldCount > 0) {
    const bin = atob(BLD.b64);
    const u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    BLDV = new DataView(u8.buffer);
    BLD._dv = BLDV;
    BLD.b64 = null;
  } else if (BLD._dv) {
    BLDV = BLD._dv;
  } else {
    BLDV = new DataView(new ArrayBuffer(0));
    bldCount = 0;
  }

  // ---------- 4. Grille d'indexation rapide des 13 communes (lookup O(1) + polygone exact)
  const COMMUNE_RES = 256;
  const communeGrid = new Int8Array(COMMUNE_RES * COMMUNE_RES).fill(-1);
  const communePolys = (GEO.admin || []).map((a, idx) => {
    const rings = (a.r || []).map(r => dec(r));
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const pts of rings) {
      for (let i = 0; i < pts.length; i += 2) {
        if (pts[i] < minX) minX = pts[i];
        if (pts[i] > maxX) maxX = pts[i];
        if (pts[i + 1] < minY) minY = pts[i + 1];
        if (pts[i + 1] > maxY) maxY = pts[i + 1];
      }
    }
    return {
      idx,
      name: a.n,
      norm: normStr(a.n),
      rings,
      minX, maxX, minY, maxY,
      centerXm: (minX + maxX) * 0.5,
      centerYm: (minY + maxY) * 0.5,
    };
  });

  {
    const gc = mkCanvas(COMMUNE_RES);
    const gx = gc.getContext('2d', { willReadFrequently: true });
    gx.fillStyle = '#000';
    gx.fillRect(0, 0, COMMUNE_RES, COMMUNE_RES);
    (GEO.admin || []).forEach((a, idx) => {
      gx.fillStyle = `rgb(${idx + 1}, 0, 0)`;
      fillPolys(gx, [a.r], COMMUNE_RES);
    });
    const gd = gx.getImageData(0, 0, COMMUNE_RES, COMMUNE_RES).data;
    for (let i = 0; i < COMMUNE_RES * COMMUNE_RES; i++) {
      const id = gd[i * 4];
      communeGrid[i] = id > 0 && id <= communePolys.length ? id - 1 : -1;
    }
  }

  function fastCommuneIdx(xm, ym) {
    const u = Math.floor((xm / MW) * COMMUNE_RES);
    const v = COMMUNE_RES - 1 - Math.floor((ym / MH) * COMMUNE_RES);
    if (u < 0 || v < 0 || u >= COMMUNE_RES || v >= COMMUNE_RES) return -1;
    return communeGrid[v * COMMUNE_RES + u];
  }

  function findCommuneAt(xm, ym) {
    // Test polygone exact (très rapide grâce aux bounding boxes des 13 communes)
    for (let i = 0; i < communePolys.length; i++) {
      const c = communePolys[i];
      if (xm < c.minX || xm > c.maxX || ym < c.minY || ym > c.maxY) continue;
      for (const pts of c.rings) {
        if (pointInRing(xm, ym, pts)) return c.name;
      }
    }
    const fi = fastCommuneIdx(xm, ym);
    return fi >= 0 ? communePolys[fi].name : null;
  }

  function findCommuneAtLatLon(lat, lon) {
    return findCommuneAt(lonX(lon), latY(lat));
  }

  // ---------- 5. Textures du sol : masque eau, albedo 4096, lumières nuit, carte d'overlays thématiques
  await onProgress(0.16, 'Tracé de la lagune Ébrié et du littoral…');
  let WATER = null;
  const isWater = (xm, ym) => {
    if (!WATER) return ym < 0;
    const u = (xm / MW * 1024) | 0;
    const v = 1024 - ((ym / MH * 1024) | 0);
    if (u < 0 || v < 0 || u > 1023 || v > 1023) return ym < 0;
    return WATER[(v * 1024 + u) * 4 + 1] > 128;
  };
  const isWaterLatLon = (lat, lon) => isWater(lonX(lon), latY(lat));

  function buildMaskTexture() {
    const out = mkCanvas(CS), o = out.getContext('2d');
    o.fillStyle = '#000';
    o.fillRect(0, 0, CS, CS);
    const sharp = mkCanvas(CS), s = sharp.getContext('2d');
    s.fillStyle = '#f00';
    drawWater(s, CS);
    const wide = mkCanvas(1024), w = wide.getContext('2d', { willReadFrequently: true });
    w.fillStyle = '#0f0';
    drawWater(w, 1024);
    WATER = w.getImageData(0, 0, 1024, 1024).data;
    const oc = mkCanvas(1024), c = oc.getContext('2d');
    c.fillStyle = '#00f';
    drawOcean(c, 1024);

    o.globalCompositeOperation = 'lighter';
    o.filter = 'blur(1.4px)';
    o.drawImage(sharp, 0, 0);

    const pad = (src, blur) => {
      const t = mkCanvas(1024 + 128), x = t.getContext('2d');
      x.drawImage(src, 64, 64);
      x.drawImage(src, 0, 0, 1024, 1, 64, 0, 1024, 64);
      x.drawImage(src, 0, 1023, 1024, 1, 64, 1088, 1024, 64);
      x.drawImage(t, 64, 0, 1, 1152, 0, 0, 64, 1152);
      x.drawImage(t, 1087, 0, 1, 1152, 1088, 0, 64, 1152);
      const b = mkCanvas(1152), y = b.getContext('2d');
      y.filter = `blur(${blur}px)`;
      y.drawImage(t, 0, 0);
      return b;
    };
    o.filter = 'none';
    o.drawImage(pad(wide, 7), 64, 64, 1024, 1024, 0, 0, CS, CS);
    o.drawImage(pad(oc, 9), 64, 64, 1024, 1024, 0, 0, CS, CS);

    const t = new THREE.CanvasTexture(out);
    t.colorSpace = THREE.NoColorSpace;
    t.anisotropy = 8;
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    return { tex: t, sharp, waterCanvas: wide };
  }

  function buildingStamp(S, color, size) {
    const c = mkCanvas(S), x = c.getContext('2d');
    x.fillStyle = color;
    const dv = BLDV, k = S / 65535;
    for (let i = 0; i < bldCount; i++) {
      x.fillRect(
        dv.getUint16(i * 8, true) * k - size / 2,
        S - dv.getUint16(i * 8 + 2, true) * k - size / 2,
        size, size,
      );
    }
    return c;
  }

  function buildAlbedoTexture() {
    const c = mkCanvas(CS), x = c.getContext('2d'), L = GEO.land || {};
    x.fillStyle = '#9aa871';
    x.fillRect(0, 0, CS, CS);
    const fill = (k, col) => { x.fillStyle = col; fillPolys(x, L[k], CS); };
    fill('farm', '#a6b377');
    fill('grass', '#93ac68');
    fill('resid', '#c9b996');
    fill('comm', '#cdbfa3');
    fill('indus', '#b9b0a2');

    // Empreinte urbaine réelle depuis les 355k bâtiments OSM
    x.save();
    x.filter = 'blur(5px)';
    x.globalAlpha = 0.9;
    x.drawImage(buildingStamp(2048, 'rgba(205,188,154,0.55)', 3.2), 0, 0, CS, CS);
    x.restore();

    fill('wet', '#5d8a66');
    fill('park', '#74a45a');
    fill('forest', '#3f7440');
    fill('banco', '#2f6638');
    fill('cem', '#9db088');
    fill('sand', '#ead9aa');

    // Plage côtière le long de l'océan Atlantique
    x.lineJoin = x.lineCap = 'round';
    x.strokeStyle = '#efdfb3';
    x.lineWidth = 22;
    x.filter = 'blur(3px)';
    strokeLines(x, GEO.coast, CS);
    x.filter = 'none';

    fill('pitch', '#6aa457');
    fill('apron', '#a8a7a3');
    x.strokeStyle = '#8f8e8b';
    x.lineWidth = 3;
    strokeLines(x, L.taxi, CS);
    for (const r of (L.runway || [])) {
      x.strokeStyle = '#4d4f55';
      x.lineWidth = Math.max(5, (r.w / MW) * CS * 1.1);
      x.lineCap = 'butt';
      strokeLines(x, [r.p], CS);
      x.strokeStyle = 'rgba(255,255,255,.78)';
      x.lineWidth = 0.85;
      x.setLineDash([10, 9]);
      strokeLines(x, [r.p], CS);
      x.setLineDash([]);
    }
    x.lineCap = 'round';
    x.strokeStyle = 'rgba(236,224,200,.55)';
    x.lineWidth = 1.05;
    strokeLines(x, GEO.minor, CS);
    x.strokeStyle = 'rgba(120,112,102,.9)';
    x.lineWidth = 2.2;
    strokeLines(x, L.pier, CS);

    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = renderer.capabilities.getMaxAnisotropy();
    return t;
  }

  function buildLightsTexture() {
    const S = 2048, c = mkCanvas(S), x = c.getContext('2d');
    x.fillStyle = '#000';
    x.fillRect(0, 0, S, S);
    x.globalCompositeOperation = 'lighter';
    x.lineCap = 'round';
    x.filter = 'blur(1.5px)';
    x.drawImage(buildingStamp(S, 'rgba(255,152,72,0.52)', 1.7), 0, 0);
    x.filter = 'blur(0.6px)';
    x.strokeStyle = 'rgba(255,172,92,.52)';
    x.lineWidth = 0.9;
    strokeLines(x, GEO.minor, S);
    const maj = GEO.roads || [];
    x.strokeStyle = 'rgba(255,188,112,.95)';
    x.lineWidth = 1.65;
    strokeLines(x, maj.filter(r => r.c > 1).map(r => r.p), S);
    x.strokeStyle = 'rgba(255,218,158,1)';
    x.lineWidth = 2.4;
    strokeLines(x, maj.filter(r => r.c <= 1).map(r => r.p), S);
    x.filter = 'none';
    x.globalCompositeOperation = 'source-over';
    x.fillStyle = '#000';
    drawWater(x, S);

    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }

  // Texture de données thématiques (1024px) : R = densité urbaine, G = couvert végétal, B = corridor Métro L1
  function buildOverlayTexture() {
    const S = 1024, out = mkCanvas(S), o = out.getContext('2d');
    o.fillStyle = '#000';
    o.fillRect(0, 0, S, S);
    o.globalCompositeOperation = 'lighter';

    // Canal R : heatmap de densité réelle depuis les 355k bâtiments OSM
    const dens = mkCanvas(S), dx = dens.getContext('2d');
    dx.fillStyle = '#000';
    dx.fillRect(0, 0, S, S);
    dx.globalCompositeOperation = 'lighter';
    dx.fillStyle = 'rgba(18, 0, 0, 1)';
    const dv = BLDV, k = S / 65535;
    for (let i = 0; i < bldCount; i++) {
      const bx = dv.getUint16(i * 8, true) * k;
      const by = S - dv.getUint16(i * 8 + 2, true) * k;
      dx.fillRect(bx - 1.4, by - 1.4, 2.8, 2.8);
    }
    // Bonus densité sur les tours/grands bâtiments
    dx.fillStyle = 'rgba(42, 0, 0, 1)';
    for (const b of (BLD.big || [])) {
      if (b.length < 3) continue;
      const bx = (b[1] * 0.5 / MW) * S;
      const by = S - (b[2] * 0.5 / MH) * S;
      const sz = clamp(2.5 + b[0] * 0.08, 3, 10);
      dx.fillRect(bx - sz * 0.5, by - sz * 0.5, sz, sz);
    }
    o.filter = 'blur(5px)';
    o.drawImage(dens, 0, 0);

    // Canal G : espaces verts (Banco, forêts, parcs, zones humides, prairies)
    const grn = mkCanvas(S), gx = grn.getContext('2d');
    const L = GEO.land || {};
    gx.fillStyle = '#000';
    gx.fillRect(0, 0, S, S);
    gx.fillStyle = '#006800'; fillPolys(gx, L.grass, S); fillPolys(gx, L.farm, S);
    gx.fillStyle = '#00a800'; fillPolys(gx, L.wet, S); fillPolys(gx, L.pitch, S);
    gx.fillStyle = '#00d400'; fillPolys(gx, L.park, S);
    gx.fillStyle = '#00ff00'; fillPolys(gx, L.forest, S); fillPolys(gx, L.banco, S);
    gx.fillStyle = '#000'; drawWater(gx, S);
    o.filter = 'blur(1.5px)';
    o.drawImage(grn, 0, 0);

    // Canal B : corridor Métro d'Abidjan Ligne 1 + zone de chalandise (~800 m)
    const met = mkCanvas(S), mxC = met.getContext('2d');
    mxC.fillStyle = '#000';
    mxC.fillRect(0, 0, S, S);
    mxC.lineCap = mxC.lineJoin = 'round';
    const metroLines = (GEO.rail || []).filter(r => r.c === 2).map(r => r.p);
    mxC.strokeStyle = 'rgba(0, 0, 180, 0.75)';
    mxC.lineWidth = 34;
    mxC.filter = 'blur(10px)';
    strokeLines(mxC, metroLines, S);
    mxC.strokeStyle = '#0000ff';
    mxC.lineWidth = 8;
    mxC.filter = 'blur(2px)';
    strokeLines(mxC, metroLines, S);
    o.filter = 'none';
    o.drawImage(met, 0, 0);

    const t = new THREE.CanvasTexture(out);
    t.colorSpace = THREE.NoColorSpace;
    t.anisotropy = 4;
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    return t;
  }

  const mask = buildMaskTexture();
  await onProgress(0.28, 'Peinture du sol, forêts, plages et couches de données…');
  const tAlb = buildAlbedoTexture();
  const tLights = buildLightsTexture();
  const tOverlay = buildOverlayTexture();

  // ---------- 6. Sol + Lagune Ébrié + Océan Atlantique + Overlays + Reflets nocturnes
  function buildGround() {
    const mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    mat.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, {
        tAlb: { value: tAlb },
        tMask: { value: mask.tex },
        tLights: { value: tLights },
        tOverlay: { value: tOverlay },
        uTime: SH.uTime,
        uNight: SH.uNight,
        uDay: SH.uDay,
        uSunDir: SH.uSunDir,
        uSunCol: SH.uSunCol,
        uZen: SH.uZen,
        uHor: SH.uHor,
        uRain: SH.uRain,
        uWet: SH.uWet,
        uHarmattan: SH.uHarmattan,
        uLightning: SH.uLightning,
        uOverlayMode: SH.uOverlayMode,
        uOverlayMix: SH.uOverlayMix,
        uEraTint: SH.uEraTint,
      });

      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vWp;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWp = (modelMatrix * vec4(transformed, 1.0)).xyz;');

      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
          uniform sampler2D tAlb, tMask, tLights, tOverlay;
          uniform float uTime, uNight, uDay, uRain, uWet, uHarmattan, uLightning, uOverlayMode, uOverlayMix, uEraTint;
          uniform vec3 uSunDir, uSunCol, uZen, uHor;
          varying vec3 vWp;
          ${GLSL_NOISE}
          float abjWavesH(vec2 p, float t, float oc, float rough) {
            float spd = 1.0 + rough * 0.45;
            float h = sin(dot(p, vec2(0.9, 0.44)) * 0.55 + t * 1.1 * spd) * 0.5
                    + sin(dot(p, vec2(-0.5, 0.86)) * 0.9 - t * 1.4 * spd) * 0.3
                    + sin(dot(p, vec2(0.2, -0.98)) * 1.7 + t * 1.9 * spd) * 0.16;
            h += (vn(p * 1.3 + vec2(t * 0.35, t * 0.2) * spd) - 0.5) * (1.1 + rough * 0.65);
            h += (vn(p * 3.1 - vec2(t * 0.5, -t * 0.3) * spd) - 0.5) * (0.45 + rough * 0.45);
            h += oc * sin(p.y * 0.11 + t * 0.95 * spd + vn(p * 0.02) * 6.0) * (1.7 + rough * 0.85);
            return h;
          }
          vec3 abjHeatRamp(float t) {
            vec3 c0 = vec3(0.05, 0.07, 0.16);
            vec3 c1 = vec3(0.07, 0.45, 0.56);
            vec3 c2 = vec3(0.95, 0.58, 0.12);
            vec3 c3 = vec3(1.00, 0.24, 0.22);
            vec3 c4 = vec3(1.00, 0.90, 0.48);
            vec3 a = mix(c0, c1, smoothstep(0.0, 0.28, t));
            a = mix(a, c2, smoothstep(0.28, 0.58, t));
            a = mix(a, c3, smoothstep(0.58, 0.84, t));
            a = mix(a, c4, smoothstep(0.84, 1.0, t));
            return a;
          }`)
        .replace('#include <map_fragment>', `
          vec2 guv = vec2(vWp.x / ${SX.toFixed(1)} + 0.5, -vWp.z / ${SZ.toFixed(1)} + 0.5);
          vec2 cuv = clamp(guv, 0.0008, 0.9992);
          vec4 mk = texture2D(tMask, cuv);
          vec4 ov = texture2D(tOverlay, cuv);
          float outside = max(max(-guv.x, guv.x - 1.0), max(-guv.y, guv.y - 1.0));
          float inMap = 1.0 - smoothstep(0.0, 0.015, outside);
          float water = smoothstep(0.44, 0.56, mk.r);
          float ocean = mk.b;
          if (guv.y < 0.0) { water = 1.0; ocean = 1.0; }
          vec3 camDiff = cameraPosition - vWp;
          float camD = max(length(camDiff), 1e-4);
          vec3 V = camDiff / camD;

          // --- Terre
          vec3 land = texture2D(tAlb, cuv).rgb;
          land *= 0.84 + 0.30 * fbm(vWp.xz * 0.55);
          land *= 0.93 + 0.14 * vn(vWp.xz * 6.0) * smoothstep(900.0, 150.0, camD);
          land = mix(land, vec3(0.30, 0.37, 0.17), smoothstep(0.0, 0.012, outside));
          land *= mix(1.0, 0.34, uNight);
          // Sable humide au contact de l'eau
          land = mix(land, land * vec3(0.82, 0.80, 0.74), smoothstep(0.2, 0.44, mk.r));

          // Pluie : sol mouillé plus sombre + reflets de flaques
          float puddle = smoothstep(0.42, 0.74, vn(vWp.xz * 1.15)) * uWet;
          land *= mix(1.0, 0.74, uWet * 0.85);
          float landFres = pow(max(1.0 - max(V.y, 0.0), 1e-4), 3.2);
          vec3 wetSheen = (mix(uHor, uZen, 0.45) * 0.55 + vec3(0.75, 0.86, 1.0) * uLightning * 0.9) * puddle * (0.28 + 0.72 * landFres);

          // Harmattan & époque sur le sol
          land = mix(land, land * vec3(1.06, 0.95, 0.82) + vec3(0.06, 0.04, 0.01) * uDay, uHarmattan * 0.42);
          if (uEraTint < -0.01) land = mix(land, land * vec3(1.05, 0.97, 0.84), -uEraTint * 0.45);

          // --- Eau (Lagune Ébrié & Océan Atlantique)
          vec2 p = vWp.xz * 0.5;
          float t = uTime;
          float e = 0.5;
          float rough = clamp(uRain * 1.15, 0.0, 1.3);
          float h0 = abjWavesH(p, t, ocean, rough);
          float hx = abjWavesH(p + vec2(e, 0.0), t, ocean, rough);
          float hz = abjWavesH(p + vec2(0.0, e), t, ocean, rough);
          float str = mix(0.16, 0.32, ocean) * (1.0 + rough * 0.65) / (1.0 + camD * 0.0022);
          vec3 N = normalize(vec3((h0 - hx) * str, 1.0, (h0 - hz) * str));
          float fres = 0.03 + 0.97 * pow(max(1.0 - max(dot(V, N), 0.0), 1e-4), 5.0);
          vec3 R = reflect(-V, N); R.y = abs(R.y);
          vec3 skyRef = mix(uHor, uZen, pow(clamp(R.y, 0.0001, 1.0), 0.55));
          skyRef = mix(skyRef, vec3(0.78, 0.60, 0.38) * mix(1.0, 0.2, uNight), uHarmattan * 0.48);
          skyRef += vec3(0.65, 0.78, 1.0) * uLightning * 0.75;

          float sd = max(dot(R, uSunDir), 1e-4);
          float spec = (pow(sd, 240.0) * 3.4 + pow(sd, 26.0) * 0.14) * (1.0 - uRain * 0.68);
          float shore = clamp((mk.g - 0.5) * 2.0, 0.0, 1.0);
          vec3 lagS = vec3(0.05, 0.25, 0.24), lagD = vec3(0.012, 0.10, 0.14);
          vec3 ocS = vec3(0.05, 0.31, 0.37), ocD = vec3(0.006, 0.07, 0.18);
          vec3 body = mix(mix(lagS, lagD, smoothstep(0.0, 0.45, shore)), mix(ocS, ocD, smoothstep(0.0, 0.9, shore)), ocean) * mix(0.08, 1.0, uDay);
          vec3 wcol = mix(body, skyRef, fres * 0.82) + uSunCol * spec * mix(1.0, 0.35, uNight);

          // Reflets miroitants des lumières urbaines sur la lagune Ébrié la nuit !
          vec2 refOff = N.xz * 0.011;
          vec3 cityRef = (
            texture2D(tLights, clamp(cuv + refOff + vec2(0.0, 0.0045), 0.001, 0.999)).rgb +
            texture2D(tLights, clamp(cuv - refOff + vec2(0.0, -0.0045), 0.001, 0.999)).rgb +
            texture2D(tLights, clamp(cuv + refOff.yx + vec2(0.0045, 0.0), 0.001, 0.999)).rgb +
            texture2D(tLights, clamp(cuv - refOff.yx + vec2(-0.0045, 0.0), 0.001, 0.999)).rgb
          ) * 0.25;
          float lagRefMask = (1.0 - ocean) * inMap * smoothstep(0.85, 0.02, shore);
          float shimmer = 0.55 + 0.45 * sin(vWp.x * 1.9 + vWp.z * 2.3 + t * 2.8 + h0 * 3.5);
          wcol += cityRef * vec3(1.15, 0.82, 0.52) * uNight * lagRefMask * shimmer * (1.25 + 1.1 * fres);

          // Écume : barre atlantique + liseré lagunaire
          float fo = ocean * (1.0 - shore) * smoothstep(0.54, 0.94, sin(shore * 26.0 + t * 1.35 + vn(vWp.xz * 0.05) * 5.0) * 0.5 + 0.5 + (vn(vWp.xz * 0.9 + t * 0.2) - 0.5) * 0.7);
          fo += smoothstep(0.075, 0.0, shore) * (0.4 + 0.4 * vn(vWp.xz * 1.6 + t * 0.3)) * mix(0.32, 1.0, ocean);
          wcol = mix(wcol, vec3(0.95, 0.97, 1.0) * mix(0.14, 1.0, uDay), clamp(fo, 0.0, 1.0) * 0.8);

          vec3 li = texture2D(tLights, cuv).rgb * inMap;
          vec3 emissiveExtra = (1.0 - water) * (li * uNight * 1.75 * (0.65 + 0.7 * vn(vWp.xz * 1.7)) + wetSheen);

          // --- Overlays thématiques urbains (6 modes)
          if (uOverlayMix > 0.001 && uOverlayMode > 0.5) {
            vec3 ovLand = land;
            vec3 ovWater = wcol;
            vec3 ovEmiss = vec3(0.0);
            float grid = max(smoothstep(0.96, 1.0, abs(sin(vWp.x * 0.0628))), smoothstep(0.96, 1.0, abs(sin(vWp.z * 0.0628))));

            if (abs(uOverlayMode - 1.0) < 0.5) {
              // 1: Densité urbaine (heatmap 355k bâtiments)
              float dVal = clamp(ov.r * 1.35 * inMap, 0.0, 1.0);
              vec3 heat = abjHeatRamp(dVal);
              ovLand = mix(vec3(0.07, 0.09, 0.14), heat, 0.85);
              ovWater = vec3(0.02, 0.05, 0.10) + skyRef * fres * 0.22;
              ovEmiss = (1.0 - water) * heat * smoothstep(0.18, 0.95, dVal) * 0.72;
            } else if (abs(uOverlayMode - 2.0) < 0.5) {
              // 2: Hauteur des tours (socle cartographique sombre sobre)
              ovLand = mix(vec3(0.08, 0.10, 0.14), vec3(0.14, 0.17, 0.22), grid * 0.45);
              ovWater = vec3(0.03, 0.06, 0.11) + skyRef * fres * 0.25;
              ovEmiss = (1.0 - water) * vec3(0.06, 0.10, 0.15) * grid * 0.35;
            } else if (abs(uOverlayMode - 3.0) < 0.5) {
              // 3: Poumon Vert & Eau (Banco, parcs, lagune)
              float gVal = clamp(ov.g * 1.3 * inMap, 0.0, 1.0);
              float lum = dot(land, vec3(0.299, 0.587, 0.114));
              ovLand = mix(vec3(lum * 0.55), vec3(0.08, 0.68, 0.36), smoothstep(0.08, 0.78, gVal));
              ovWater = mix(vec3(0.03, 0.36, 0.42), vec3(0.08, 0.62, 0.64), 1.0 - shore) * mix(0.25, 1.0, uDay) + skyRef * fres * 0.35;
              ovEmiss = (1.0 - water) * vec3(0.08, 0.85, 0.45) * gVal * 0.45 + water * vec3(0.04, 0.42, 0.48) * 0.22;
            } else if (abs(uOverlayMode - 4.0) < 0.5) {
              // 4: Métro Ligne 1 — Vision 2030 (blueprint sombre + halo cyan)
              float mVal = clamp(ov.b * 1.45 * inMap, 0.0, 1.0);
              float pulse = 0.75 + 0.25 * sin(uTime * 2.4 - vWp.z * 0.025);
              ovLand = mix(vec3(0.05, 0.07, 0.12), vec3(0.09, 0.14, 0.22), grid * 0.4);
              ovWater = vec3(0.02, 0.05, 0.10) + skyRef * fres * 0.2;
              ovEmiss = vec3(0.10, 0.82, 0.98) * mVal * pulse * 1.15 + (1.0 - water) * vec3(0.05, 0.16, 0.24) * grid * 0.25;
            } else {
              // 5: NightGlow analytique (activité lumineuse nocturne)
              ovLand = land * 0.24;
              ovWater = wcol * 0.45 + cityRef * vec3(1.2, 0.85, 0.45) * lagRefMask * 1.4;
              ovEmiss = (1.0 - water) * li * 2.6 * (0.7 + 0.5 * vn(vWp.xz * 1.6));
            }

            land = mix(land, ovLand, uOverlayMix);
            wcol = mix(wcol, ovWater, uOverlayMix);
            emissiveExtra = mix(emissiveExtra, ovEmiss, uOverlayMix);
          }

          diffuseColor.rgb = clamp(land * (1.0 - water), vec3(0.0), vec3(4.0));
          totalEmissiveRadiance += clamp(wcol * water + emissiveExtra, vec3(0.0), vec3(12.0));
        `);
    };
    const g = new THREE.Mesh(new THREE.PlaneGeometry(90000, 90000).rotateX(-Math.PI / 2), mat);
    g.receiveShadow = true;
    g.matrixAutoUpdate = false;
    g.name = 'ground';
    scene.add(g);
    return g;
  }

  const ground = buildGround();

  // ---------- 7. Matériau avancé des bâtiments (fenêtres, style 0..3, pluie, overlays hauteur/densité/vert/métro)
  function createBuildingMaterial() {
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    mat.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, {
        uNight: SH.uNight,
        uDay: SH.uDay,
        uZen: SH.uZen,
        uHor: SH.uHor,
        uWet: SH.uWet,
        uRain: SH.uRain,
        uHarmattan: SH.uHarmattan,
        uLightning: SH.uLightning,
        uOverlayMode: SH.uOverlayMode,
        uOverlayMix: SH.uOverlayMix,
        uEraTint: SH.uEraTint,
        uTime: SH.uTime,
      });

      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', `#include <common>
          attribute vec4 aWall;
          attribute vec2 aSeed;
          varying vec4 vWall;
          varying vec2 vSeed;
          varying vec3 vBWorld;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          #ifdef USE_INSTANCING
            vec3 isc = max(vec3(length(instanceMatrix[0].xyz), abs(instanceMatrix[1].y), length(instanceMatrix[2].xyz)), vec3(1e-4));
            vWall = vec4(abs(normal.x) > 0.5 ? position.z * isc.z : position.x * isc.x, position.y * isc.y, isc.y, normal.y);
            vSeed = vec2(aSeed.x, 0.0);
            vec4 abjWp = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
          #else
            vWall = aWall;
            vSeed = aSeed;
            vec4 abjWp = modelMatrix * vec4(transformed, 1.0);
          #endif
          vBWorld = abjWp.xyz;`);

      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
          uniform float uNight, uDay, uWet, uRain, uHarmattan, uLightning, uOverlayMode, uOverlayMix, uEraTint, uTime;
          uniform vec3 uZen, uHor;
          varying vec4 vWall;
          varying vec2 vSeed;
          varying vec3 vBWorld;
          float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
          vec3 abjHeightRamp(float hm) {
            vec3 cLow  = vec3(0.24, 0.36, 0.50);
            vec3 cMid  = vec3(0.12, 0.72, 0.80);
            vec3 cHigh = vec3(0.96, 0.64, 0.14);
            vec3 cSky  = vec3(1.00, 0.34, 0.18);
            vec3 cMega = vec3(1.00, 0.22, 0.52);
            vec3 r = mix(cLow, cMid, smoothstep(5.0, 22.0, hm));
            r = mix(r, cHigh, smoothstep(22.0, 55.0, hm));
            r = mix(r, cSky, smoothstep(55.0, 120.0, hm));
            r = mix(r, cMega, smoothstep(120.0, 260.0, hm));
            return r;
          }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          {
            float bH = vWall.z, roof = step(0.5, vWall.w), sd = vSeed.x, style = vSeed.y;
            float isEmissive = step(2.5, style);
            vec3 wallC = diffuseColor.rgb;
            vec2 cell = vec2(vWall.x / 0.36, vWall.y / 0.5);
            vec2 cf = fract(cell), ci = floor(cell);
            float tall = smoothstep(0.75, 1.2, bH);
            float glassy = max(step(0.5, style) * step(style, 1.5), step(8.0, bH) * step(0.4, fract(sd * 7.31)) * step(style, 0.5));
            vec2 lo = mix(vec2(0.2, 0.3), vec2(0.05, 0.1), glassy);
            vec2 hi = mix(vec2(0.8, 0.78), vec2(0.95, 0.9), glassy);
            float win = step(lo.x, cf.x) * step(cf.x, hi.x) * step(lo.y, cf.y) * step(cf.y, hi.y);
            float lod = 1.0 - smoothstep(0.22, 0.6, max(fwidth(cell.x), fwidth(cell.y)));
            float hasWin = tall * (1.0 - roof) * step(style, 1.5);

            vec3 glassC = mix(vec3(0.07, 0.12, 0.18), uZen * 0.52 + 0.03, 0.5);
            glassC = mix(glassC, vec3(0.12, 0.22, 0.31) + uZen * 0.26, glassy * 0.62);
            vec3 c = mix(wallC, glassC, win * hasWin * lod * 0.85);
            c = mix(c, mix(wallC, glassC, mix(0.16, 0.70, glassy)), (1.0 - lod) * hasWin);

            vec3 roofC = bH < 0.8
              ? mix(vec3(0.46, 0.48, 0.52), vec3(0.50, 0.27, 0.19), step(0.5, fract(sd * 3.7))) * (0.75 + 0.5 * fract(sd * 11.0))
              : wallC * vec3(0.74, 0.75, 0.78);
            roofC = mix(roofC, wallC, step(1.5, style));
            c = mix(c, roofC, roof);
            c *= mix(1.0, mix(0.62, 1.0, smoothstep(0.0, 0.5, vWall.y)), 1.0 - roof);

            // Pluie : toits & vitres mouillés légèrement plus sombres avec reflet céleste/éclair
            c *= mix(1.0, 0.84, uWet * 0.75);
            // Contraste nocturne cinématographique (façades non éclairées plus profondes la nuit)
            c *= mix(1.0, 0.44, uNight);
            vec3 wetRef = (mix(uHor, uZen, 0.5) * 0.22 + vec3(0.72, 0.85, 1.0) * uLightning * 0.65) * uWet * max(roof * 0.85, glassy * 0.7);

            // Harmattan & époque
            c = mix(c, c * vec3(1.05, 0.96, 0.86), uHarmattan * 0.35);
            if (uEraTint < -0.01) c = mix(c, c * vec3(1.06, 0.97, 0.85), -uEraTint * 0.45);
            else if (uEraTint > 0.01) c = mix(c, c * vec3(0.96, 1.02, 1.06), uEraTint * 0.25);

            // Éclairage nocturne des fenêtres & style 3 (accent émissif)
            float rnd = h21(ci + sd * 57.0);
            float lit = step(1.0 - 0.52 * uNight, rnd);
            vec3 lc = mix(vec3(1.0, 0.72, 0.40), vec3(0.72, 0.88, 1.0), step(0.80, fract(rnd * 13.0)));
            vec3 bEmiss = wetRef;
            bEmiss += win * hasWin * lod * lit * uNight * lc * 2.45;
            bEmiss += (1.0 - lod) * hasWin * uNight * vec3(1.0, 0.72, 0.42) * 0.22;
            bEmiss += (1.0 - roof) * (1.0 - tall) * uNight * vec3(1.0, 0.60, 0.28) * 0.16 * step(0.35, fract(sd * 5.3));
            // Style 3 : couronne LED / accent lumineux
            c = mix(c, wallC, isEmissive);
            bEmiss = mix(bEmiss, wallC * mix(0.55, 2.85, uNight), isEmissive);

            // --- Overlays thématiques sur les bâtiments 3D
            if (uOverlayMix > 0.001 && uOverlayMode > 0.5) {
              float hMeters = bH * (10.0 / 1.5);
              vec3 ovC = c;
              vec3 ovE = bEmiss;

              if (abs(uOverlayMode - 1.0) < 0.5) {
                // Densité : teinte chaude ambre-corail selon la hauteur
                float tD = clamp(hMeters / 70.0, 0.0, 1.0);
                ovC = mix(vec3(0.32, 0.36, 0.46), vec3(1.0, 0.52, 0.18), 0.35 + 0.65 * tD);
                ovE = vec3(1.0, 0.46, 0.16) * (0.12 + 0.55 * tD);
              } else if (abs(uOverlayMode - 2.0) < 0.5) {
                // Hauteur réelle (m)
                vec3 hc = abjHeightRamp(hMeters);
                ovC = mix(hc * 0.82, hc * 1.08, roof);
                ovE = hc * (0.10 + 0.75 * smoothstep(25.0, 180.0, hMeters));
              } else if (abs(uOverlayMode - 3.0) < 0.5) {
                // Poumon Vert : bâtiments désaturés en gris architectural doux
                float gLum = dot(c, vec3(0.3, 0.59, 0.11));
                ovC = vec3(gLum * 0.72 + 0.16);
                ovE = bEmiss * 0.25;
              } else if (abs(uOverlayMode - 4.0) < 0.5) {
                // Métro 2030 : architecture blueprint sombre + liseré cyan sur les toits
                ovC = mix(vec3(0.11, 0.14, 0.22), vec3(0.18, 0.26, 0.38), roof);
                ovE = mix(vec3(0.03, 0.08, 0.14), vec3(0.14, 0.62, 0.82) * 0.38, roof) + bEmiss * 0.3;
              } else {
                // NightGlow analytique : fenêtres illuminées boostées
                float litAny = step(0.48, rnd);
                ovC = c * 0.35;
                ovE = win * hasWin * lod * litAny * lc * 2.8 + (1.0 - lod) * hasWin * vec3(1.0, 0.72, 0.40) * 0.36 + (1.0 - roof) * (1.0 - tall) * vec3(1.0, 0.58, 0.25) * 0.22 * step(0.35, fract(sd * 5.3));
              }

              c = mix(c, ovC, uOverlayMix * (1.0 - isEmissive * 0.7));
              bEmiss = mix(bEmiss, ovE, uOverlayMix * (1.0 - isEmissive * 0.7));
            }

            diffuseColor.rgb = clamp(c, vec3(0.0), vec3(4.0));
            totalEmissiveRadiance += clamp(bEmiss, vec3(0.0), vec3(12.0));
          }`);
    };
    return mat;
  }

  const BMAT = createBuildingMaterial();
  Mesher.defaultMaterial = BMAT;

  // ---------- 8. Groupes principaux & statistiques OSM réelles
  const buildingsGroup = new THREE.Group();
  buildingsGroup.name = 'buildingsGroup';
  scene.add(buildingsGroup);

  const stats = {
    totalBuildings: 0,
    total: 0,
    smallBuildings: 0,
    smallCount: 0,
    bigBuildings: 0,
    bigCount: 0,
    towersOver30m: 0,
    towersOver50m: 0,
    tallCount: 0,
    towersOver100m: 0,
    maxOsmHeightM: 0,
    maxHeightM: 421, // Tour F
    roadSegments: (GEO.roads || []).length,
    roadTotalKm: 0,
    communes: {},
    byCommune: {},
  };
  for (const cp of communePolys) {
    stats.communes[cp.name] = {
      buildings: 0,
      bigBuildings: 0,
      towersOver30m: 0,
      towersOver50m: 0,
      heightSumM: 0,
      avgHeightM: 0,
      maxHeightM: 0,
    };
  }

  // Centre historique d'Abidjan (Plateau / Treichville / Adjamé) pour la pondération d'époque (1960/1990)
  const coreX = mx(lonX(-4.018));
  const coreZ = mz(latY(5.324));

  // ---------- 9. 355 323 petits bâtiments OSM (InstancedMesh par tuiles + LOD + Époques)
  await onProgress(0.42, 'Construction des 355 000 bâtiments des quartiers…');
  const lodChunks = [];
  const SMALL_GC = 14;
  const smallGrid = Array.from({ length: SMALL_GC * SMALL_GC }, () => null);

  function buildSmallBuildings() {
    const dv = BLDV, n = bldCount, GC = SMALL_GC;
    const cells = Array.from({ length: GC * GC }, () => []);

    for (let i = 0; i < n; i++) {
      const x = (dv.getUint16(i * 8, true) / 65535) * MW;
      const y = (dv.getUint16(i * 8 + 2, true) / 65535) * MH;
      if (isCleared(x, y)) continue;
      const gx = Math.min(GC - 1, ((x / MW) * GC) | 0);
      const gy = Math.min(GC - 1, ((y / MH) * GC) | 0);
      cells[gy * GC + gx].push(i);

      // Statistiques réelles par commune en O(1)
      const hm = dv.getUint8(i * 8 + 7) * 0.25;
      stats.smallBuildings++;
      if (hm > 30) stats.towersOver30m++;
      if (hm > 50) stats.towersOver50m++;
      if (hm > stats.maxOsmHeightM) stats.maxOsmHeightM = hm;
      const ci = fastCommuneIdx(x, y);
      if (ci >= 0) {
        const cs = stats.communes[communePolys[ci].name];
        cs.buildings++;
        cs.heightSumM += hm;
        if (hm > cs.maxHeightM) cs.maxHeightM = hm;
      }
    }

    const box = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
    const idx = Array.from(box.index.array);
    idx.splice(18, 6); // retire la face inférieure -Y
    box.setIndex(idx);
    box.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(box.attributes.position.count * 3).fill(1), 3));

    const smallGroup = new THREE.Group();
    smallGroup.name = 'smallBuildings';

    cells.forEach((cell, cellIdx) => {
      if (!cell.length) return;
      cell.sort((a, b) => dv.getUint8(b * 8 + 4) * dv.getUint8(b * 8 + 5) - dv.getUint8(a * 8 + 4) * dv.getUint8(a * 8 + 5));
      const m = new THREE.InstancedMesh(box, BMAT, cell.length);
      const im = m.instanceMatrix.array;
      const col = new Float32Array(cell.length * 3);
      const seed = new Float32Array(cell.length * 2);
      const cellIndices = new Uint32Array(cell.length);
      let cx = 0, cz = 0;

      for (let k = 0; k < cell.length; k++) {
        const i = cell[k];
        cellIndices[k] = i;
        const x = (dv.getUint16(i * 8, true) / 65535) * MW;
        const y = (dv.getUint16(i * 8 + 2, true) / 65535) * MH;
        const w = (dv.getUint8(i * 8 + 4) * 0.4) / U;
        const d = (dv.getUint8(i * 8 + 5) * 0.4) / U;
        const a = (dv.getUint8(i * 8 + 6) / 256) * Math.PI;
        const h = Y(dv.getUint8(i * 8 + 7) * 0.25);
        const c = Math.cos(a), s = Math.sin(a), X = mx(x), Z = mz(y), o = k * 16;
        im[o] = c * w;     im[o + 1] = 0;  im[o + 2] = -s * w; im[o + 3] = 0;
        im[o + 4] = 0;     im[o + 5] = h;  im[o + 6] = 0;      im[o + 7] = 0;
        im[o + 8] = s * d; im[o + 9] = 0;  im[o + 10] = c * d; im[o + 11] = 0;
        im[o + 12] = X;    im[o + 13] = 0; im[o + 14] = Z;     im[o + 15] = 1;

        const r = hash(i, 7), wc = WALLS[(r * WALLS.length) | 0], j = 0.9 + hash(i, 3) * 0.2;
        col[k * 3] = wc.r * j;
        col[k * 3 + 1] = wc.g * j;
        col[k * 3 + 2] = wc.b * j;
        seed[k * 2] = hash(i, 11);
        cx += X;
        cz += Z;
      }

      m.instanceColor = new THREE.InstancedBufferAttribute(col, 3);
      m.geometry = box.clone();
      m.geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 2));
      m.castShadow = m.receiveShadow = true;
      m.matrixAutoUpdate = false;
      m.computeBoundingSphere();
      smallGroup.add(m);

      const mxC = cx / cell.length, mzC = cz / cell.length;
      // Distance en km depuis le cœur historique d'Abidjan
      const distKm = Math.hypot(mxC - coreX, mzC - coreZ) * (U / 1000);
      const eraWeight = {
        1960: clamp(0.76 * Math.exp(-distKm * 0.27) + 0.05, 0.05, 0.78),
        1990: clamp(0.95 * Math.exp(-distKm * 0.095) + 0.22, 0.34, 0.96),
        2026: 1.0,
        2030: 1.0,
      };
      const chunk = { m, n: cell.length, x: mxC, z: mzC, distKm, eraWeight, cellIndices };
      lodChunks.push(chunk);
      smallGrid[cellIdx] = chunk;
    });

    buildingsGroup.add(smallGroup);
  }

  buildSmallBuildings();

  // ---------- 10. 8 168 grands bâtiments & tours OSM (avec découpage spatial + buckets d'époque)
  await onProgress(0.58, 'Élévation des 8 168 grands édifices et tours du Plateau…');
  const bigBuildingMeshes = [];
  const bigEraGroups = { 1960: new THREE.Group(), 1990: new THREE.Group(), 2026: new THREE.Group() };
  bigEraGroups[1960].name = 'bigBuildings1960';
  bigEraGroups[1990].name = 'bigBuildings1990';
  bigEraGroups[2026].name = 'bigBuildings2026';
  buildingsGroup.add(bigEraGroups[1960], bigEraGroups[1990], bigEraGroups[2026]);

  // Index spatial léger pour obtenir la hauteur exacte d'un grand bâtiment lors d'un clic
  const bigIndex = [];

  function buildBigBuildings() {
    const GC = 6;
    const buckets = {
      1960: Array.from({ length: GC * GC }, () => null),
      1990: Array.from({ length: GC * GC }, () => null),
      2026: Array.from({ length: GC * GC }, () => null),
    };

    const plateauLon0 = lonX(-4.0245), plateauLon1 = lonX(-4.0218);
    const plateauLat0 = latY(5.3315), plateauLat1 = latY(5.3355);

    (BLD.big || []).forEach((b, bi) => {
      let h = b[0];
      const pts = [];
      let x = 0, y = 0, sx = 0, sy = 0;
      for (let i = 1; i < b.length; i += 2) {
        x += b[i];
        y += b[i + 1];
        pts.push([x / 2, y / 2]);
        sx += x / 2;
        sy += y / 2;
      }
      if (pts.length < 3) return;
      const cx = sx / pts.length, cy = sy / pts.length;
      if (isCleared(cx, cy)) return;
      for (const f of HFIX) {
        const dx = cx - f[0], dy = cy - f[1];
        if (dx * dx + dy * dy < f[2]) h = f[3];
      }

      // Statistiques globales & par commune
      stats.bigBuildings++;
      if (h > 30) stats.towersOver30m++;
      if (h > 50) stats.towersOver50m++;
      if (h > 100) stats.towersOver100m++;
      if (h > stats.maxOsmHeightM) stats.maxOsmHeightM = h;
      const cIdx = fastCommuneIdx(cx, cy);
      if (cIdx >= 0) {
        const cs = stats.communes[communePolys[cIdx].name];
        cs.buildings++;
        cs.bigBuildings++;
        cs.heightSumM += h;
        if (h > 30) cs.towersOver30m++;
        if (h > 50) cs.towersOver50m++;
        if (h > cs.maxHeightM) cs.maxHeightM = h;
      }

      const Xc = mx(cx), Zc = mz(cy);
      const distKm = Math.hypot(Xc - coreX, Zc - coreZ) * (U / 1000);
      // Attribution d'époque réaliste (1960 cœur colonial bas, 1990 boom moderniste Plateau/Cocody, 2026 contemporain)
      let eraKey = 2026;
      if (distKm < 4.5 && h <= 36 && hash(bi, 71) < 0.65) eraKey = 1960;
      else if (distKm < 8.5 && h <= 118 && hash(bi, 73) < 0.80) eraKey = 1990;

      const ci = Math.min(GC - 1, ((cy / MH) * GC) | 0) * GC + Math.min(GC - 1, ((cx / MW) * GC) | 0);
      const M = buckets[eraKey][ci] || (buckets[eraKey][ci] = new Mesher());

      const r = hash(bi, 21), tall = h > 30;
      const base = tall ? TOWERS[(r * TOWERS.length) | 0] : WALLS[(r * WALLS.length) | 0];
      const j = 0.9 + hash(bi, 5) * 0.2;
      const col = new THREE.Color(base.r * j, base.g * j, base.b * j);
      const ring = pts.map(([px, py]) => [mx(px), mz(py)]);

      // Cité administrative : mur-rideau verre bronze sombre
      const style = (h > 60 && cx > plateauLon0 && cx < plateauLon1 && cy > plateauLat0 && cy < plateauLat1) ? 1 : 0;
      if (style) col.set('#8a7462');

      M.prism(ring, 0, Y(h), col, hash(bi, 13), style);
      if (h > 45 && pts.length < 40) {
        const k = 0.45;
        const rr = ring.map(q => [Xc + (q[0] - Xc) * k, Zc + (q[1] - Zc) * k]);
        M.prism(rr, Y(h), Y(h + 5), col.clone().multiplyScalar(0.8), 0.3, 2, null, true, Y(h + 5));
      }

      // Rayon englobant pour inspection rapide
      let radSq = 0;
      for (const q of ring) {
        const d2 = (q[0] - Xc) ** 2 + (q[1] - Zc) ** 2;
        if (d2 > radSq) radSq = d2;
      }
      bigIndex.push({ x: Xc, z: Zc, r: Math.sqrt(radSq) + 0.4, h, era: eraKey });
    });

    for (const eraKey of [1960, 1990, 2026]) {
      for (const M of buckets[eraKey]) {
        if (M && M.p.length) {
          const mesh = M.mesh(BMAT);
          mesh.userData.eraBucket = eraKey;
          bigEraGroups[eraKey].add(mesh);
          bigBuildingMeshes.push(mesh);
        }
      }
    }
  }

  buildBigBuildings();
  stats.totalBuildings = stats.smallBuildings + stats.bigBuildings;
  stats.total = stats.totalBuildings;
  stats.smallCount = stats.smallBuildings;
  stats.bigCount = stats.bigBuildings;
  stats.tallCount = stats.towersOver50m;
  for (const name of Object.keys(stats.communes)) {
    const cs = stats.communes[name];
    cs.avgHeightM = cs.buildings > 0 ? +(cs.heightSumM / cs.buildings).toFixed(1) : 0;
    cs.maxHeightM = +cs.maxHeightM.toFixed(1);
    stats.byCommune[name] = cs.buildings;
    delete cs.heightSumM;
  }

  // ---------- 11. Routes, ponts, piles, rail & corridor Métro Ligne 1
  await onProgress(0.68, 'Routes, échangeurs, ponts et corridor Métro Ligne 1…');
  const roadsGroup = new THREE.Group();
  roadsGroup.name = 'roadsGroup';
  scene.add(roadsGroup);

  const paths = [];
  const bridgePaths = [];

  function buildRoads() {
    const WIDTH = [24, 19, 15, 11, 8.5];
    const key = (x, y) => Math.round(x) + '|' + Math.round(y);
    const ends = new Map();
    const roads = (GEO.roads || []).map(r => ({ ...r, pts: dec(r.p) }));
    for (const r of roads) {
      if (r.b) {
        const p = r.pts, n = p.length;
        for (const k of [key(p[0], p[1]), key(p[n - 2], p[n - 1])]) {
          ends.set(k, (ends.get(k) || 0) + 1);
        }
      }
    }

    const groups = [0, 1, 2, 3, 4].map(() => ({ p: [], i: [] }));
    const deck = { p: [], i: [] };
    const piers = [];
    let totalRoadMeters = 0;

    for (const r of roads) {
      let P = [];
      const src = r.pts;
      for (let i = 0; i < src.length; i += 2) P.push([src[i], src[i + 1]]);
      if (P.length < 2) continue;

      for (let i = 1; i < P.length; i++) {
        totalRoadMeters += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]);
      }

      const w = WIDTH[r.c] * (r.o ? 0.62 : 1) * (r.l ? 0.6 : 1);
      let hs = null, L = 0;
      if (r.b) {
        const Q = [P[0]];
        for (let i = 1; i < P.length; i++) {
          const a = P[i - 1], b = P[i];
          const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
          const k = Math.max(1, Math.ceil(d / 14));
          for (let j = 1; j <= k; j++) Q.push([lerp(a[0], b[0], j / k), lerp(a[1], b[1], j / k)]);
        }
        P = Q;
        const cum = [0];
        for (let i = 1; i < P.length; i++) cum.push(cum[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
        L = cum[cum.length - 1];
        const c0 = ends.get(key(P[0][0], P[0][1])) > 1;
        const c1 = ends.get(key(P[P.length - 1][0], P[P.length - 1][1])) > 1;
        let Hb = 5 + 5.5 * Math.min(3, r.b);
        if (!c0 && !c1) Hb = Math.min(Hb, 2 + L * 0.09);
        const ramp = Math.min(110, L * 0.45);
        hs = cum.map(s => Hb * (c0 ? 1 : sstep(0, ramp, s)) * (c1 ? 1 : sstep(0, ramp, L - s)));
      }

      const G = groups[r.c], base = G.p.length / 3, yb = 0.05 + (4 - r.c) * 0.012;
      const fl = new Float32Array(P.length * 3);
      for (let i = 0; i < P.length; i++) {
        const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)];
        let tx = b[0] - a[0], ty = b[1] - a[1];
        const l = Math.hypot(tx, ty) || 1;
        tx /= l; ty /= l;
        const X = mx(P[i][0]), Z = mz(P[i][1]);
        const nx = (-ty * w) / 2 / U, nz = (-tx * w) / 2 / U;
        const yy = yb + (hs ? Y(hs[i]) : 0);
        G.p.push(X + nx, yy, Z + nz, X - nx, yy, Z - nz);
        fl[i * 3] = X; fl[i * 3 + 1] = yy; fl[i * 3 + 2] = Z;
        if (i) {
          const q = base + i * 2;
          G.i.push(q - 2, q - 1, q, q - 1, q + 1, q);
        }
        if (hs && hs[i] > 1.2) {
          const db = deck.p.length / 3, t = Y(1.8);
          deck.p.push(
            X + nx * 1.06, yy + 0.02, Z + nz * 1.06,
            X + nx * 1.06, yy - t,    Z + nz * 1.06,
            X - nx * 1.06, yy + 0.02, Z - nz * 1.06,
            X - nx * 1.06, yy - t,    Z - nz * 1.06,
          );
          if (i && hs[i - 1] > 1.2) {
            deck.i.push(
              db - 4, db - 3, db, db - 3, db + 1, db,
              db - 2, db, db + 2, db - 2, db + 2, db - 1,
              db - 1, db + 2, db + 3,
              db - 3, db - 1, db + 3, db - 3, db + 3, db + 1,
            );
          }
          if (i % 4 === 2 && hs[i] > 3) {
            piers.push([X, Z, yy - t, Math.atan2(-ty, tx), (w * 0.55) / U]);
          }
        }
      }

      if (r.c <= 3 && !r.l) {
        const cum = new Float32Array(P.length);
        for (let i = 1; i < P.length; i++) {
          cum[i] = cum[i - 1] + Math.hypot(fl[i * 3] - fl[i * 3 - 3], fl[i * 3 + 2] - fl[i * 3 - 1]);
        }
        if (cum[P.length - 1] > 6) {
          const entry = { fl, cum, len: cum[P.length - 1], c: r.c, o: r.o, w: w / U, name: r.n || '', bridge: !!r.b };
          paths.push(entry);
          if (r.b) bridgePaths.push(entry);
        }
      }
    }

    stats.roadTotalKm = +(totalRoadMeters / 1000).toFixed(1);

    const roadMats = [];
    groups.forEach((G, c) => {
      if (!G.p.length) return;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(G.p, 3));
      g.setIndex(G.i);
      const nn = new Float32Array(G.p.length);
      for (let i = 1; i < nn.length; i += 3) nn[i] = 1;
      g.setAttribute('normal', new THREE.BufferAttribute(nn, 3));

      // MeshStandardMaterial sur seulement 5 classes -> asphalte mouillé spéculaire sous l'orage !
      const baseCol = c < 2 ? 0x484b54 : c < 4 ? 0x5c5e66 : 0x6f6f73;
      const m = new THREE.MeshStandardMaterial({
        color: baseCol,
        roughness: 0.88,
        metalness: 0.04,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -2 - (4 - c),
        polygonOffsetUnits: -2 - (4 - c) * 2,
        emissive: 0xff9a3c,
        emissiveIntensity: 0,
      });
      m.userData.glow = c < 2 ? 1.0 : c < 4 ? 0.55 : 0.30;
      m.userData.baseColor = new THREE.Color(baseCol);
      roadMats.push(m);
      const mesh = new THREE.Mesh(g, m);
      mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      mesh.renderOrder = 2;
      roadsGroup.add(mesh);
    });

    if (deck.p.length) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(deck.p, 3));
      g.setIndex(deck.i);
      g.computeVertexNormals();
      const conc = new THREE.MeshLambertMaterial({ color: 0xcfc8ba, side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(g, conc);
      mesh.castShadow = true;
      mesh.matrixAutoUpdate = false;
      roadsGroup.add(mesh);

      if (piers.length) {
        const pm = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, -0.5, 0), conc, piers.length);
        const o = new THREE.Object3D();
        piers.forEach((p, i) => {
          o.position.set(p[0], p[2], p[1]);
          o.rotation.set(0, p[3], 0);
          o.scale.set(0.22, p[2] + 0.6, p[4]);
          o.updateMatrix();
          pm.setMatrixAt(i, o.matrix);
        });
        pm.castShadow = true;
        pm.matrixAutoUpdate = false;
        roadsGroup.add(pm);
      }
    }

    const lp = [];
    for (const e of (GEO.minor || [])) {
      const p = dec(e);
      for (let i = 2; i < p.length; i += 2) {
        lp.push(mx(p[i - 2]), 0.035, mz(p[i - 1]), mx(p[i]), 0.035, mz(p[i + 1]));
      }
    }
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3));
    const minor = new THREE.LineSegments(
      lg,
      new THREE.LineBasicMaterial({ color: 0x6f6a61, transparent: true, opacity: 0.5, depthWrite: false }),
    );
    minor.matrixAutoUpdate = false;
    roadsGroup.add(minor);

    return { roadMats, minor };
  }

  const { roadMats, minor } = buildRoads();

  // Métadonnées graphe routier pour @sim-eng (itinéraire A* & trafic)
  const roadGraph = {
    paths,
    bridgePaths,
    roadCount: (GEO.roads || []).length,
    totalKm: stats.roadTotalKm,
  };

  // ---------- 12. Rail & Corridor Métro Ligne 1 (chaîné Nord -> Sud pour les rames 3D !)
  function buildRailAndMetro() {
    const railPos = [];
    const rawMetroSegs = [];
    for (const r of (GEO.rail || [])) {
      const p = dec(r.p);
      if (r.c === 0) {
        for (let i = 2; i < p.length; i += 2) {
          railPos.push(mx(p[i - 2]), 0.09, mz(p[i - 1]), mx(p[i]), 0.09, mz(p[i + 1]));
        }
      } else if (r.c === 2 && p.length >= 4) {
        const pts = [];
        for (let i = 0; i < p.length; i += 2) {
          pts.push(new THREE.Vector3(mx(p[i]), 0.65, mz(p[i + 1])));
        }
        rawMetroSegs.push(pts);
      }
    }

    const rg = new THREE.BufferGeometry();
    rg.setAttribute('position', new THREE.Float32BufferAttribute(railPos, 3));
    const rail = new THREE.LineSegments(
      rg,
      new THREE.LineBasicMaterial({ color: 0x2f2a28, transparent: true, opacity: 0.72 }),
    );
    rail.matrixAutoUpdate = false;
    scene.add(rail);

    // Chaînage glouton Nord -> Sud (Z minimal -> Z maximal) des 17 tronçons OSM du Métro L1
    const unused = rawMetroSegs.map(pts => pts.slice());
    const metroPolyline = [];
    if (unused.length) {
      // Choisir le segment dont une extrémité est la plus au Nord (z le plus négatif)
      let bestI = 0, bestRev = false, bestZ = Infinity;
      unused.forEach((seg, idx) => {
        if (seg[0].z < bestZ) { bestZ = seg[0].z; bestI = idx; bestRev = false; }
        if (seg[seg.length - 1].z < bestZ) { bestZ = seg[seg.length - 1].z; bestI = idx; bestRev = true; }
      });
      let first = unused.splice(bestI, 1)[0];
      if (bestRev) first.reverse();
      metroPolyline.push(...first);

      while (unused.length) {
        const tail = metroPolyline[metroPolyline.length - 1];
        let ni = -1, nRev = false, bestD = Infinity;
        for (let i = 0; i < unused.length; i++) {
          const seg = unused[i];
          const d0 = tail.distanceTo(seg[0]);
          const d1 = tail.distanceTo(seg[seg.length - 1]);
          if (d0 < bestD) { bestD = d0; ni = i; nRev = false; }
          if (d1 < bestD) { bestD = d1; ni = i; nRev = true; }
        }
        const nextSeg = unused.splice(ni, 1)[0];
        if (nRev) nextSeg.reverse();
        // Évite les doublons exacts
        if (tail.distanceTo(nextSeg[0]) < 0.25) nextSeg.shift();
        metroPolyline.push(...nextSeg);
      }
    }

    // Ruban lumineux pulsé du corridor Métro L1 le long de metroPolyline
    const pos = [], prog = [];
    let s = 0;
    for (let i = 1; i < metroPolyline.length; i++) {
      const a = metroPolyline[i - 1], b = metroPolyline[i];
      const dx = b.x - a.x, dz = b.z - a.z;
      const d = Math.hypot(dx, dz) || 1e-6;
      const nx = (-dz / d) * 0.52, nz = (dx / d) * 0.52, y = 0.62;
      pos.push(
        a.x + nx, y, a.z + nz, a.x - nx, y, a.z - nz, b.x + nx, y, b.z + nz,
        a.x - nx, y, a.z - nz, b.x - nx, y, b.z - nz, b.x + nx, y, b.z + nz,
      );
      prog.push(s, s, s + d, s, s + d, s + d);
      s += d;
    }

    const mg = new THREE.BufferGeometry();
    mg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    mg.setAttribute('aS', new THREE.Float32BufferAttribute(prog, 1));
    const metroMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        uTime: SH.uTime,
        uNight: SH.uNight,
        uOverlayMode: SH.uOverlayMode,
        uOverlayMix: SH.uOverlayMix,
        uBoost: { value: 1.0 },
      },
      vertexShader: `
        attribute float aS;
        varying float vS;
        void main() {
          vS = aS;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        uniform float uTime, uNight, uOverlayMode, uOverlayMix, uBoost;
        varying float vS;
        void main() {
          float isMetroOv = step(3.5, uOverlayMode) * step(uOverlayMode, 4.5) * uOverlayMix;
          float speed = mix(0.65, 1.45, isMetroOv);
          float dash = mix(step(0.45, fract(vS / 5.5 - uTime * speed)), 1.0, isMetroOv * 0.55);
          float pulse = pow(max(0.5 + 0.5 * sin(vS * 0.025 - uTime * 2.4), 1e-4), 5.0);
          vec3 c = mix(vec3(0.12, 0.80, 0.96), vec3(0.82, 1.0, 1.0), pulse * 0.68);
          c *= (1.0 + uNight * 1.45 + pulse * 1.7 + isMetroOv * 1.3) * uBoost;
          gl_FragColor = vec4(clamp(c, vec3(0.0), vec3(12.0)), clamp(dash * (0.88 + isMetroOv * 0.12), 0.0, 1.0));
        }`,
    });
    const metro = new THREE.Mesh(mg, metroMat);
    metro.frustumCulled = false;
    metro.renderOrder = 5;
    metro.name = 'metroCorridor';
    scene.add(metro);

    return { rail, metro, metroSegments: rawMetroSegs, metroPolyline };
  }

  const { rail, metro, metroSegments, metroPolyline } = buildRailAndMetro();

  // ---------- 13. Frontières 3D interactives des 13 communes + surbrillance pulsée
  const communesGroup = new THREE.Group();
  communesGroup.name = 'communesGroup';
  const communeBorderItems = [];
  const COMMUNE_PAL = ['#ffb14a', '#7be0c3', '#ff8f7a', '#9bd0ff', '#ffe27a', '#c9a6ff', '#8ef0a0', '#ffa3d1'];

  function buildCommunes() {
    communePolys.forEach((cp, ai) => {
      const col = new THREE.Color(COMMUNE_PAL[ai % COMMUNE_PAL.length]);
      const pos = [];
      const wallPos = [];
      const wallU = [];
      let acc = 0;

      for (const pts of cp.rings) {
        for (let i = 2; i < pts.length; i += 2) {
          const x0 = pts[i - 2], y0 = pts[i - 1], x1 = pts[i], y1 = pts[i + 1];
          const out = q => q < 5;
          if (out(x0) || out(x1) || out(MW - x0) || out(MW - x1) || out(y0) || out(y1) || out(MH - y0) || out(MH - y1)) continue;
          const X0 = mx(x0), Z0 = mz(y0), X1 = mx(x1), Z1 = mz(y1);
          pos.push(X0, 0.48, Z0, X1, 0.48, Z1);

          // Ruban vertical translucide pour l'état surligné (hauteur 14 m)
          const segL = Math.hypot(X1 - X0, Z1 - Z0);
          const yBot = 0.25, yTop = 2.6;
          wallPos.push(
            X0, yBot, Z0, X1, yBot, Z1, X1, yTop, Z1,
            X0, yBot, Z0, X1, yTop, Z1, X0, yTop, Z0,
          );
          wallU.push(0, 0, 1, 0, 1, 1);
          acc += segL;
        }
      }

      const lg = new THREE.BufferGeometry();
      lg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      const lMat = new THREE.LineBasicMaterial({
        color: col,
        transparent: true,
        opacity: 0.52,
        depthWrite: false,
        depthTest: false,
      });
      const line = new THREE.LineSegments(lg, lMat);
      line.matrixAutoUpdate = false;
      line.renderOrder = 4;
      communesGroup.add(line);

      // Ruban holographique de surbrillance (masqué par défaut)
      const wg = new THREE.BufferGeometry();
      wg.setAttribute('position', new THREE.Float32BufferAttribute(wallPos, 3));
      wg.setAttribute('aV', new THREE.Float32BufferAttribute(wallU, 1));
      const wMat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uTime: SH.uTime,
          uCol: { value: col.clone().lerp(new THREE.Color('#ff9d2e'), 0.45) },
          uAlpha: { value: 0.0 },
        },
        vertexShader: `
          attribute float aV;
          varying float vV;
          void main() {
            vV = aV;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }`,
        fragmentShader: `
          uniform float uTime, uAlpha;
          uniform vec3 uCol;
          varying float vV;
          void main() {
            float fade = pow(clamp(1.0 - vV, 1e-4, 1.0), 1.85);
            float pulse = 0.72 + 0.28 * sin(uTime * 3.4);
            gl_FragColor = vec4(clamp(uCol * 1.9, vec3(0.0), vec3(10.0)), clamp(fade * pulse * uAlpha, 0.0, 1.0));
          }`,
      });
      const wall = new THREE.Mesh(wg, wMat);
      wall.visible = false;
      wall.matrixAutoUpdate = false;
      wall.renderOrder = 5;
      scene.add(wall);

      communeBorderItems.push({
        name: cp.name,
        norm: cp.norm,
        baseColor: col,
        line,
        lMat,
        wall,
        wMat,
        highlighted: false,
      });
    });

    scene.add(communesGroup);
  }

  buildCommunes();

  let highlightedCommuneName = null;
  function highlightCommune(name) {
    const q = normStr(name);
    highlightedCommuneName = null;
    for (const item of communeBorderItems) {
      const match = !!q && (item.norm === q || item.norm.includes(q) || q.includes(item.norm));
      item.highlighted = match;
      item.wall.visible = match;
      item.wMat.uniforms.uAlpha.value = match ? 0.85 : 0.0;
      if (match) {
        highlightedCommuneName = item.name;
        item.lMat.color.set('#ffb84d');
      } else {
        item.lMat.color.copy(item.baseColor);
      }
    }
    bus.emit('commune:highlight', { name: highlightedCommuneName });
    return highlightedCommuneName;
  }

  // ---------- 14. Pluie 3D GPU-Instanced (pour Orage Tropical)
  const MAX_RAIN = 4500;
  function buildRain() {
    const plane = new THREE.PlaneGeometry(0.08, 2.6);
    const drops = new Float32Array(MAX_RAIN * 4);
    for (let i = 0; i < MAX_RAIN; i++) {
      drops[i * 4 + 0] = hash(i, 301);
      drops[i * 4 + 1] = hash(i, 302);
      drops[i * 4 + 2] = hash(i, 303);
      drops[i * 4 + 3] = hash(i, 304);
    }
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = plane.index;
    geo.attributes.position = plane.attributes.position;
    geo.attributes.uv = plane.attributes.uv;
    geo.setAttribute('aDrop', new THREE.InstancedBufferAttribute(drops, 4));
    geo.instanceCount = Math.floor(MAX_RAIN * qualityCfg.rainRatio);

    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        uTime: SH.uTime,
        uRain: SH.uRain,
        uNight: SH.uNight,
        uLightning: SH.uLightning,
        uCol: { value: new THREE.Color(0xc8dcf0) },
      },
      vertexShader: `
        attribute vec4 aDrop;
        uniform float uTime;
        varying vec2 vUv;
        varying float vFade;
        void main() {
          vUv = uv;
          vec3 span = vec3(240.0, 140.0, 240.0);
          vec3 p = aDrop.xyz * span;
          p.y -= uTime * (88.0 + aDrop.w * 42.0);
          p.x += uTime * 15.0;
          vec3 rel = mod(p - cameraPosition + span * 0.5, span) - span * 0.5;
          vec3 wPos = cameraPosition + rel;

          // Billboard cylindrique le long de la direction inclinée de la pluie
          vec3 streakDir = normalize(vec3(-0.17, 1.0, 0.04));
          vec3 camOff = cameraPosition - wPos;
          vec3 toCam = camOff / max(length(camOff), 1e-4);
          vec3 cr = cross(streakDir, toCam);
          float crLen = length(cr);
          vec3 right = crLen > 1e-4 ? (cr / crLen) : vec3(1.0, 0.0, 0.0);
          vec3 worldVert = wPos + right * position.x + streakDir * (position.y * (0.8 + aDrop.w * 0.7));

          float dCam = length(rel);
          vFade = smoothstep(5.0, 22.0, dCam) * (1.0 - smoothstep(85.0, 130.0, dCam)) * smoothstep(0.0, 3.0, wPos.y);
          gl_Position = projectionMatrix * viewMatrix * vec4(worldVert, 1.0);
        }`,
      fragmentShader: `
        uniform float uRain, uNight, uLightning;
        uniform vec3 uCol;
        varying vec2 vUv;
        varying float vFade;
        void main() {
          float core = 1.0 - abs(vUv.x - 0.5) * 2.0;
          float taper = sin(vUv.y * 3.14159);
          float alpha = core * taper * vFade * uRain * mix(0.46, 0.34, uNight);
          if (alpha < 0.01) discard;
          vec3 col = mix(uCol, vec3(0.92, 0.96, 1.0), uLightning * 0.85) * (0.85 + uLightning * 1.4);
          gl_FragColor = vec4(clamp(col, vec3(0.0), vec3(8.0)), clamp(alpha, 0.0, 1.0));
        }`,
    });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    mesh.visible = false;
    mesh.renderOrder = 10;
    mesh.name = 'tropicalRain';
    scene.add(mesh);
    return mesh;
  }

  const rainMesh = buildRain();

  // ---------- 15. État météo, époque, overlay, heure & overrides Photo Studio
  let currentHour = APP.state.hour ?? 16.9;
  let currentMonth = APP.state.month ?? 3;
  let currentWeatherId = APP.state.weather || 'sun';
  let currentEra = APP.state.era || 2026;
  let currentOverlayId = APP.state.overlay || 'standard';
  let customExposure = null;
  let customBloomStrength = null;

  const wCurr = { ...WEATHER_PRESETS[currentWeatherId] };
  let wTarget = WEATHER_PRESETS[currentWeatherId];

  let targetOverlayMode = OVERLAY_MODES[currentOverlayId] ?? 0;
  let targetOverlayMix = targetOverlayMode === 0 ? 0 : 1;
  let targetEraTint = 0;

  // Machine à états pour les éclairs en mode Orage Tropical
  let nextLightningIn = 3.2;
  let lightningTimer = 0;
  let lightningActive = false;

  const tmpColorA = new THREE.Color();
  const tmpColorB = new THREE.Color();
  const HARM_FOG_DAY = new THREE.Color('#d9b07a');
  const HARM_FOG_NIGHT = new THREE.Color('#27201a');
  const STORM_FOG_DAY = new THREE.Color('#5a6778');
  const STORM_FOG_NIGHT = new THREE.Color('#101624');
  const GOLDEN_TINT = new THREE.Color('#ffaa5a');

  function setWeather(id, instant = false) {
    const preset = WEATHER_PRESETS[id] || WEATHER_PRESETS.sun;
    currentWeatherId = preset.id;
    wTarget = preset;
    APP.state.weather = currentWeatherId;
    if (instant) {
      Object.assign(wCurr, preset);
      SH.uRain.value = wCurr.rain;
      SH.uHarmattan.value = wCurr.harmattan;
      SH.uWet.value = wCurr.wet;
      SH.uCloudCover.value = wCurr.cloud;
      SH.uSunGlow.value = wCurr.sunGlow;
      skyUniforms.uStarBoost.value = wCurr.starBoost;
      rainMesh.visible = wCurr.rain > 0.02;
    }
    applyTime(currentHour, currentMonth);
    bus.emit('weather:change', { id: currentWeatherId, preset });
    return preset;
  }

  function setOverlay(mode, instant = false) {
    const key = typeof mode === 'string' && mode in OVERLAY_MODES ? mode : 'standard';
    currentOverlayId = key;
    APP.state.overlay = key;
    const code = OVERLAY_MODES[key];
    if (code === 0) {
      targetOverlayMix = 0;
    } else {
      targetOverlayMode = code;
      SH.uOverlayMode.value = code;
      targetOverlayMix = 1;
    }
    if (instant) {
      SH.uOverlayMode.value = code;
      SH.uOverlayMix.value = targetOverlayMix;
    }
    // En mode Métro 2030, on rend visible le corridor métro automatiquement
    if (key === 'metro') metro.visible = true;
    bus.emit('overlay:change', { id: currentOverlayId, mode: code });
    return currentOverlayId;
  }

  function setEra(year) {
    const y = [1960, 1990, 2026, 2030].includes(Number(year)) ? Number(year) : 2026;
    currentEra = y;
    APP.state.era = y;

    bigEraGroups[1960].visible = true;
    bigEraGroups[1990].visible = y >= 1990;
    bigEraGroups[2026].visible = y >= 2026;

    // Le corridor Métro L1 n'existe qu'à partir de 2026 (en chantier) et brille davantage en 2030 !
    metro.material.uniforms.uBoost.value = y >= 2030 ? 1.55 : 1.0;
    if (y < 2026) metro.visible = false;

    targetEraTint = y === 1960 ? -0.35 : y === 1990 ? -0.10 : y === 2030 ? 0.28 : 0.0;
    // Rafraîchit immédiatement le nombre d'instances des tuiles selon l'époque
    updateLodChunks(camera.position);
    bus.emit('era:change', { year: currentEra });
    return currentEra;
  }

  function setQuality(preset) {
    const cfg = QUALITY_PRESETS[preset] || QUALITY_PRESETS.ultra;
    qualityId = cfg.id;
    qualityCfg = cfg;
    APP.state.quality = qualityId;

    const w = Math.max(1, window.innerWidth || canvas.clientWidth || 1280);
    const h = Math.max(1, window.innerHeight || canvas.clientHeight || 720);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, cfg.maxDpr));
    renderer.setSize(w, h, false);

    // Recréation propre du RenderTarget si le MSAA change
    const newRT = new THREE.WebGLRenderTarget(w, h, {
      type: THREE.HalfFloatType,
      samples: cfg.samples,
    });
    const oldRT = rt;
    rt = newRT;
    composer.setPixelRatio(renderer.getPixelRatio());
    composer.reset(newRT);
    composer.setSize(w, h);
    oldRT.dispose();

    bloom.enabled = cfg.bloom;
    renderer.shadowMap.enabled = cfg.shadows;
    sun.castShadow = cfg.shadows && SH.uNight.value < 0.9;
    if (sun.shadow.mapSize.x !== cfg.shadowSize) {
      sun.shadow.mapSize.set(cfg.shadowSize, cfg.shadowSize);
      if (sun.shadow.map) {
        sun.shadow.map.dispose();
        sun.shadow.map = null;
      }
    }
    rainMesh.geometry.instanceCount = Math.floor(MAX_RAIN * cfg.rainRatio);
    updateLodChunks(camera.position);
    bus.emit('quality:change', { id: qualityId, preset: cfg });
    return cfg;
  }

  function setVerticalScale(factor) {
    const f = clamp(Number(factor) || 1.0, 0.35, 2.2);
    buildingsGroup.scale.y = f;
    buildingsGroup.updateMatrixWorld(true);
    SH.uVeScale.value = f;
    // Synchronise config._ve sans récursion
    const targetVe = f * BASE_VE;
    if (Math.abs(getVE() - targetVe) > 0.001) {
      setVE(targetVe, true);
    }
    return f;
  }

  function applyTime(h, month = currentMonth) {
    currentHour = ((h % 24) + 24) % 24;
    currentMonth = clamp(Number(month) || 3, 1, 12);
    APP.state.hour = currentHour;
    APP.state.month = currentMonth;

    let i = 0;
    while (i < TIME_KEYS.length - 2 && TIME_KEYS[i + 1].h <= currentHour) i++;
    const a = TIME_KEYS[i], b = TIME_KEYS[i + 1];
    const t = clamp((currentHour - a.h) / Math.max(0.0001, b.h - a.h), 0, 1);
    const L = k => lerp(a[k], b[k], t);

    SH.uZen.value.copy(a.zen).lerp(b.zen, t);
    SH.uHor.value.copy(a.hor).lerp(b.hor, t);
    SH.uSunCol.value.copy(a.sun).lerp(b.sun, t);

    const night = L('night');
    const day = clamp(L('amb') * 1.05 - 0.12, 0.05, 1.0);
    SH.uNight.value = night;
    SH.uDay.value = day;

    // Modulation colorimétrique selon météo (Heure Dorée, Harmattan, Orage)
    if (wCurr.warmShift > 0.01) {
      SH.uHor.value.lerp(GOLDEN_TINT, wCurr.warmShift * (1 - night * 0.72) * 0.42);
      SH.uSunCol.value.lerp(GOLDEN_TINT, wCurr.warmShift * (1 - night * 0.65) * 0.35);
    }

    // Direction solaire réelle d'Abidjan (lune haute la nuit)
    const sunInfo = getSunInfo(currentHour, currentMonth);
    const d = SH.uSunDir.value;
    if (sunInfo.altitudeDeg > -3.5) {
      d.copy(sunInfo.dir);
      d.y = Math.max(d.y, 0.048);
      d.normalize();
      SH.uSunVis.value = 1.0;
    } else {
      d.set(-0.42, 0.64, 0.48).normalize();
      SH.uSunVis.value = 0.85;
    }

    const flashBoost = SH.uLightning.value;
    sun.color.copy(SH.uSunCol.value);
    if (flashBoost > 0.02) sun.color.lerp(tmpColorA.set('#d8e8ff'), flashBoost * 0.85);
    sun.intensity = L('si') * wCurr.sunMult + flashBoost * 2.8;

    hemi.color.copy(SH.uZen.value).lerp(tmpColorA.set('#ffffff'), 0.42);
    hemi.groundColor.set(0x6b5a45).lerp(SH.uHor.value, 0.32);
    hemi.intensity = L('amb') * 1.24 * wCurr.ambMult + flashBoost * 1.1;

    // Brouillard atmosphérique synchronisé avec l'horizon + Harmattan + Orage
    tmpColorA.copy(SH.uHor.value).multiplyScalar(1.16);
    if (wCurr.harmattan > 0.01) {
      tmpColorB.copy(HARM_FOG_DAY).lerp(HARM_FOG_NIGHT, night);
      tmpColorA.lerp(tmpColorB, wCurr.harmattan * 0.78);
    }
    if (wCurr.rain > 0.01) {
      tmpColorB.copy(STORM_FOG_DAY).lerp(STORM_FOG_NIGHT, night);
      tmpColorA.lerp(tmpColorB, wCurr.rain * 0.72);
    }
    scene.fog.color.copy(tmpColorA);
    SH.uFogCol.value.copy(tmpColorA);
    scene.fog.density = L('fog') * wCurr.fogMult;

    // Bloom & Exposition (respecte les réglages manuels du Photo Studio s'ils sont actifs)
    const autoBloom = clamp(L('bloom') + wCurr.bloomAdd, 0.05, 1.35);
    bloom.strength = customBloomStrength !== null ? customBloomStrength : autoBloom;
    const autoExp = lerp(1.0, 1.16, night) * (1.0 - wCurr.rain * 0.08) + flashBoost * 0.14;
    renderer.toneMappingExposure = customExposure !== null ? customExposure : autoExp;

    // Matériaux émissifs partagés (monuments, balises, véhicules, ports)
    for (let k = 0; k < GLOW_MATS.length; k++) {
      const m = GLOW_MATS[k];
      m.emissiveIntensity = lerp(m.userData.kDay ?? 0, m.userData.kNight ?? 2, night);
    }

    // Routes : éclairage nocturne + asphalte humide sous l'orage
    const roadGlow = sstep(0.25, 1.0, night) * (1.0 + wCurr.wet * 0.55);
    const wetR = lerp(0.88, 0.18, wCurr.wet);
    const wetM = lerp(0.04, 0.26, wCurr.wet);
    for (let k = 0; k < roadMats.length; k++) {
      const rm = roadMats[k];
      rm.emissiveIntensity = roadGlow * rm.userData.glow * 0.22;
      rm.roughness = wetR;
      rm.metalness = wetM;
    }

    const hh = Math.floor(currentHour) % 24;
    const mm = Math.floor((currentHour % 1) * 60);
    const hourLabel = `${hh} h ${String(mm).padStart(2, '0')}`;
    let periodName = PERIOD_NAMES[0][1];
    for (const [xh, nm] of PERIOD_NAMES) if (currentHour >= xh) periodName = nm;

    return { hour: currentHour, hourLabel, periodName, night, day, sunInfo };
  }

  // ---------- 16. LOD dynamique des tuiles de bâtiments
  function updateLodChunks(camPos) {
    const qLod = qualityCfg.lodScale;
    const eraKey = currentEra;
    for (let i = 0; i < lodChunks.length; i++) {
      const c = lodChunks[i];
      const d = Math.hypot(camPos.x - c.x, camPos.y, camPos.z - c.z);
      const distRatio = clamp(1.15 - (d - 700) / 5200, 0.30, 1.0);
      const eraRatio = c.eraWeight[eraKey] ?? 1.0;
      c.m.count = Math.max(1, Math.ceil(c.n * distRatio * qLod * eraRatio));
    }
  }

  // ---------- 17. Raycasting interactif ultra-rapide (`pickAtNDC`)
  const raycaster = new THREE.Raycaster();
  const ndcVec = new THREE.Vector2();

  function pickAtNDC(ndcX, ndcY, extraTargets = null) {
    ndcVec.set(ndcX, ndcY);
    raycaster.setFromCamera(ndcVec, camera);

    // 1. Tester les monuments modélisés à la main si disponibles
    const lmTargets = extraTargets || (APP.landmarks && typeof APP.landmarks.getLandmarkMeshes === 'function' ? APP.landmarks.getLandmarkMeshes() : []);
    if (lmTargets && lmTargets.length) {
      const lmHits = raycaster.intersectObjects(lmTargets, true);
      if (lmHits.length) {
        const hit = lmHits[0];
        const geo = vecToLatLon(hit.point);
        let obj = hit.object, landmarkId = null, landmarkH = null;
        while (obj) {
          if (obj.userData?.placeId) { landmarkId = obj.userData.placeId; landmarkH = obj.userData.heightM ?? null; break; }
          obj = obj.parent;
        }
        const xm = invX(hit.point.x), ym = invZ(hit.point.z);
        return {
          point: hit.point.clone(),
          lat: geo.lat,
          lon: geo.lon,
          altM: +geo.altM.toFixed(1),
          buildingHeightM: landmarkH ?? +Math.max(geo.altM, 8).toFixed(1),
          communeName: findCommuneAt(xm, ym),
          isWater: isWater(xm, ym),
          hitType: 'landmark',
          landmarkId,
        };
      }
    }

    // 2. Tester les 8 168 grands bâtiments visibles + le sol
    const visibleBig = bigBuildingMeshes.filter(m => m.parent && m.parent.visible);
    const hits = raycaster.intersectObjects([...visibleBig, ground], false);
    if (!hits.length) return null;

    const first = hits[0];
    const pt = first.point.clone();
    const xm = invX(pt.x), ym = invZ(pt.z);
    const geo = vecToLatLon(pt);
    const water = isWater(xm, ym);
    const communeName = findCommuneAt(xm, ym);

    // Cas A : clic direct sur un grand bâtiment OSM
    if (first.object !== ground) {
      let bestH = geo.altM;
      let bestDist = Infinity;
      for (let i = 0; i < bigIndex.length; i++) {
        const b = bigIndex[i];
        if (b.era > currentEra) continue;
        const d = Math.hypot(pt.x - b.x, pt.z - b.z);
        if (d <= b.r && d < bestDist) {
          bestDist = d;
          bestH = b.h;
        }
      }
      return {
        point: pt,
        lat: geo.lat,
        lon: geo.lon,
        altM: +geo.altM.toFixed(1),
        buildingHeightM: +Math.max(bestH, geo.altM).toFixed(1),
        communeName,
        isWater: false,
        hitType: 'building',
        landmarkId: null,
      };
    }

    // Cas B : clic au sol -> vérifie la tuile InstancedMesh locale (< 2ms) pour détecter un petit bâtiment OSM
    const gx = clamp(((xm / MW) * SMALL_GC) | 0, 0, SMALL_GC - 1);
    const gy = clamp(((ym / MH) * SMALL_GC) | 0, 0, SMALL_GC - 1);
    const chunk = smallGrid[gy * SMALL_GC + gx];
    if (chunk && chunk.m && !water) {
      const sHits = raycaster.intersectObject(chunk.m, false);
      if (sHits.length) {
        const sh = sHits[0];
        const instId = sh.instanceId;
        let hm = vecToLatLon(sh.point).altM;
        if (instId !== undefined && instId < chunk.cellIndices.length) {
          const bi = chunk.cellIndices[instId];
          hm = BLDV.getUint8(bi * 8 + 7) * 0.25;
        }
        const sGeo = vecToLatLon(sh.point);
        return {
          point: sh.point.clone(),
          lat: sGeo.lat,
          lon: sGeo.lon,
          altM: +sGeo.altM.toFixed(1),
          buildingHeightM: +Math.max(hm, 3).toFixed(1),
          communeName,
          isWater: false,
          hitType: 'building',
          landmarkId: null,
        };
      }
    }

    return {
      point: pt,
      lat: geo.lat,
      lon: geo.lon,
      altM: 0,
      buildingHeightM: 0,
      communeName,
      isWater: water,
      hitType: water ? 'water' : 'ground',
      landmarkId: null,
    };
  }

  // ---------- 18. Boucle d'actualisation `update(dt, time, cam, ctrl)`
  let frame = 0;
  let lastShadowR = 0;
  let fpsSmooth = 60;

  function update(dt, time, cam = camera, ctrl = controls) {
    const safeDt = clamp(dt || 0.016, 0.001, 0.1);
    frame++;
    SH.uTime.value = time;
    fpsSmooth = lerp(fpsSmooth, 1 / safeDt, 0.08);

    // Transition fluide de la météo
    const wRate = Math.min(1, safeDt * 2.2);
    let weatherDirty = false;
    for (const k of ['rain', 'harmattan', 'wet', 'cloud', 'fogMult', 'sunMult', 'ambMult', 'bloomAdd', 'sunGlow', 'warmShift', 'starBoost']) {
      const diff = wTarget[k] - wCurr[k];
      if (Math.abs(diff) > 0.0005) {
        wCurr[k] += diff * wRate;
        weatherDirty = true;
      } else {
        wCurr[k] = wTarget[k];
      }
    }
    SH.uRain.value = wCurr.rain;
    SH.uHarmattan.value = wCurr.harmattan;
    SH.uWet.value = wCurr.wet;
    SH.uCloudCover.value = wCurr.cloud;
    SH.uSunGlow.value = wCurr.sunGlow;
    skyUniforms.uStarBoost.value = wCurr.starBoost;
    rainMesh.visible = wCurr.rain > 0.025;

    // Transition fluide des overlays & teinte d'époque
    const ovDiff = targetOverlayMix - SH.uOverlayMix.value;
    if (Math.abs(ovDiff) > 0.001) {
      SH.uOverlayMix.value += ovDiff * Math.min(1, safeDt * 5.0);
    } else {
      SH.uOverlayMix.value = targetOverlayMix;
      if (targetOverlayMix === 0) SH.uOverlayMode.value = 0;
    }

    const eraDiff = targetEraTint - SH.uEraTint.value;
    if (Math.abs(eraDiff) > 0.001) {
      SH.uEraTint.value += eraDiff * Math.min(1, safeDt * 3.0);
    } else {
      SH.uEraTint.value = targetEraTint;
    }

    // Éclairs dynamiques en Orage Tropical
    let lightningDirty = false;
    if (wCurr.rain > 0.45) {
      if (!lightningActive) {
        nextLightningIn -= safeDt;
        if (nextLightningIn <= 0) {
          lightningActive = true;
          lightningTimer = 0;
          const ang = hash(frame, 991) * Math.PI * 2;
          skyUniforms.uFlashDir.value.set(Math.cos(ang), 0.35 + hash(frame, 997) * 0.35, Math.sin(ang)).normalize();
          bus.emit('weather:lightning', { intensity: 0.75 + hash(frame, 999) * 0.25 });
        }
      } else {
        lightningTimer += safeDt;
        // Double flash réaliste sur 0.48s
        let fVal = 0;
        if (lightningTimer < 0.07) fVal = lightningTimer / 0.07;
        else if (lightningTimer < 0.16) fVal = lerp(1.0, 0.22, (lightningTimer - 0.07) / 0.09);
        else if (lightningTimer < 0.23) fVal = lerp(0.22, 0.88, (lightningTimer - 0.16) / 0.07);
        else if (lightningTimer < 0.48) fVal = lerp(0.88, 0.0, (lightningTimer - 0.23) / 0.25);
        else {
          lightningActive = false;
          nextLightningIn = 3.8 + hash(frame, 983) * 5.2;
          fVal = 0;
        }
        SH.uLightning.value = fVal;
        lightningDirty = true;
      }
    } else if (SH.uLightning.value > 0) {
      SH.uLightning.value = 0;
      lightningActive = false;
      lightningDirty = true;
    }

    if (weatherDirty || lightningDirty) {
      applyTime(currentHour, currentMonth);
    }

    // Positionnement du dôme céleste & ombres dynamiques autour de la caméra
    const targetPos = ctrl ? ctrl.target : new THREE.Vector3();
    const camD = cam.position.distanceTo(targetPos);
    sky.position.copy(cam.position);

    const R = clamp(camD * 0.95, 70, 1150);
    if (Math.abs(R - lastShadowR) / R > 0.08) {
      lastShadowR = R;
      const sc = sun.shadow.camera;
      sc.left = -R; sc.right = R; sc.top = R; sc.bottom = -R;
      sc.near = 10; sc.far = 6500;
      sc.updateProjectionMatrix();
      sun.shadow.normalBias = R * 0.0012;
    }
    sun.target.position.copy(targetPos);
    sun.position.copy(targetPos).addScaledVector(SH.uSunDir.value, 3200);
    sun.target.updateMatrixWorld();
    sun.castShadow = qualityCfg.shadows && SH.uNight.value < 0.9;

    // Mise à jour périodique des tuiles LOD
    if (frame % 10 === 1) {
      updateLodChunks(cam.position);
    }

    // Opacité dynamique des rues secondaires & frontières des communes
    if (minor) {
      minor.material.opacity = 0.55 * sstep(1500, 500, camD);
      minor.visible = camD < 1500;
    }
    if (communesGroup.visible) {
      const baseOp = (0.18 + 0.32 * sstep(300, 2200, camD)) * (1 - 0.45 * SH.uNight.value);
      for (let i = 0; i < communeBorderItems.length; i++) {
        const it = communeBorderItems[i];
        it.lMat.opacity = it.highlighted ? (0.82 + 0.18 * Math.sin(time * 4.0)) : baseOp;
      }
    }

    const info = renderer.info;
    return {
      fps: Math.round(fpsSmooth),
      drawCalls: lastDrawCalls || info.render.calls,
      triangles: lastTriangles || info.render.triangles,
      geometries: info.memory.geometries,
      textures: info.memory.textures,
      camDistM: Math.round(camD * U),
      weather: currentWeatherId,
      era: currentEra,
      overlay: currentOverlayId,
      quality: qualityId,
      sunInfo: getSunInfo(currentHour, currentMonth),
    };
  }

  // ---------- 19. Redimensionnement & Capture HD Photo Studio
  let lastW = w0, lastH = h0;
  function resize(w, h) {
    const nw = Math.max(1, Math.floor(w || window.innerWidth || 1280));
    const nh = Math.max(1, Math.floor(h || window.innerHeight || 720));
    if (nw === lastW && nh === lastH) return false;
    lastW = nw;
    lastH = nh;
    camera.aspect = nw / nh;
    camera.updateProjectionMatrix();
    renderer.setSize(nw, nh, false);
    composer.setSize(nw, nh);
    return true;
  }

  function render() {
    renderer.info.reset();
    composer.render();
    lastDrawCalls = renderer.info.render.calls;
    lastTriangles = renderer.info.render.triangles;
  }

  function captureFrame() {
    render();
    return canvas;
  }

  function captureCanvasDataURL(mime = 'image/png', quality = 0.95) {
    render();
    return canvas.toDataURL(mime, quality);
  }

  // Application initiale de l'éclairage
  applyTime(currentHour, currentMonth);

  // ---------- 20. Contrôleur `world` exporté
  const world = {
    // Objets Three.js cœur
    scene,
    camera,
    renderer,
    composer,
    controls,
    bloom,
    hemi,
    sun,
    sky,
    ground,

    // Groupes & maillages
    buildingsGroup,
    roadsGroup,
    communes: communesGroup,
    metro,
    rail,
    minor,
    roadMats,
    lodChunks,
    bigBuildingMeshes,
    rainMesh,

    // Matériaux & helpers
    buildingMaterial: BMAT,
    emissiveMat,
    registerGlowMat,

    // Masques, données spatiales & graphes pour @landmarks-eng, @sim-eng, @ui-modules
    sharpMask: mask.sharp,
    waterCanvas: mask.waterCanvas,
    isWater,
    isWaterLatLon,
    findCommuneAt,
    findCommuneAtLatLon,
    paths,
    roadGraph,
    metroSegments,
    metroPolyline,
    stats,

    // Contrôles d'atmosphère, époque, overlays, qualité & relief
    applyTime,
    setWeather,
    getWeather: () => currentWeatherId,
    setOverlay,
    getOverlay: () => currentOverlayId,
    setEra,
    getEra: () => currentEra,
    setQuality,
    getQuality: () => qualityId,
    setVerticalScale,
    highlightCommune,
    getHighlightedCommune: () => highlightedCommuneName,
    setCommunesVisible: v => { communesGroup.visible = !!v; },
    setMetroVisible: v => { metro.visible = !!v; bus.emit('metro:visibility', { visible: !!v }); },
    setExposure: v => {
      customExposure = v === null || v === undefined ? null : clamp(Number(v), 0.4, 2.2);
      applyTime(currentHour, currentMonth);
    },
    setBloomStrength: v => {
      customBloomStrength = v === null || v === undefined ? null : clamp(Number(v), 0, 1.8);
      applyTime(currentHour, currentMonth);
    },
    getSunInfo: (h = currentHour, m = currentMonth) => getSunInfo(h, m),
    pickAtNDC,

    // Boucle & rendu
    update,
    render,
    resize,
    captureFrame,
    captureCanvasDataURL,
  };

  APP.world = world;
  return world;
}
