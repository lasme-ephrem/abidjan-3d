// Abidjan 3D — Édition Ultime : configuration centrale, projection géo, uniformes shaders, Mesher, bus & registre APP
import * as THREE from 'three';

// ============================================================ Données OSM (globales injectées par data/geo.js & data/buildings.js)
const _FALLBACK_GEO = {
  W: 33251, H: 33172, S: 5.2, N: 5.5, Wl: -4.14, E: -3.84,
  KX: 110835.05785362028, KY: 110574,
  water: [], coast: [], land: {}, roads: [], rail: [], minor: [],
  admin: [], places: [], cranes: [], tanks: [], stations: [],
};
const _FALLBACK_BLD = { n: 0, b64: '', big: [] };

export const GEO = (typeof window !== 'undefined' && window.ABJ_GEO) ? window.ABJ_GEO : _FALLBACK_GEO;
export const BLD = (typeof window !== 'undefined' && window.ABJ_BLD) ? window.ABJ_BLD : _FALLBACK_BLD;
export const getGEO = () => (typeof window !== 'undefined' && window.ABJ_GEO) ? window.ABJ_GEO : GEO;
export const getBLD = () => (typeof window !== 'undefined' && window.ABJ_BLD) ? window.ABJ_BLD : BLD;

// ============================================================ Constantes & projections géographiques
export const U = 10;          // 1 unité de scène = 10 m horizontaux
export const BASE_VE = 1.5;   // exagération verticale de base utilisée lors de la construction des géométries
export const MW = GEO.W;
export const MH = GEO.H;
export const SX = MW / U;
export const SZ = MH / U;

let _ve = BASE_VE;

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const sstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

export const hash = (a, b = 0) => {
  let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

export const dec = e => {
  const n = e.length >> 1;
  const a = new Float32Array(n * 2);
  let x = 0, y = 0;
  for (let i = 0; i < n; i++) {
    x += e[2 * i];
    y += e[2 * i + 1];
    a[2 * i] = x;
    a[2 * i + 1] = y;
  }
  return a;
};

export const COL = h => (h instanceof THREE.Color ? h.clone() : new THREE.Color(h));

export const nextFrame = () => new Promise(r => {
  let done = false;
  const finish = () => { if (!done) { done = true; r(); } };
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(finish);
  setTimeout(finish, 80);
});

// Conversions mètres-carte <-> coordonnées scène 3D (X Est, Z Sud, Y Haut)
export const mx = x => (x - MW / 2) / U;
export const mz = y => -(y - MH / 2) / U;
export const invX = X => X * U + MW / 2;
export const invZ = Z => -Z * U + MH / 2;

// Conversions géographiques WGS84 <-> mètres-carte
export const lonX = lon => (lon - GEO.Wl) * GEO.KX;
export const latY = lat => (lat - GEO.S) * GEO.KY;
export const xLon = xm => GEO.Wl + xm / GEO.KX;
export const yLat = ym => GEO.S + ym / GEO.KY;

// Y(m) utilise BASE_VE = 1.5 pour la construction des maillages ;
// l'exagération verticale en direct passe par world.setVerticalScale(ve / BASE_VE).
export const Y = m => (m / U) * BASE_VE;
export const Ylive = m => (m / U) * _ve;

export const LL = (lat, lon, hm = 0) => new THREE.Vector3(mx(lonX(lon)), Y(hm), mz(latY(lat)));

export function vecToLatLon(vec3) {
  const xm = invX(vec3.x);
  const ym = invZ(vec3.z);
  return {
    lat: yLat(ym),
    lon: xLon(xm),
    altM: (vec3.y * U) / _ve,
  };
}

export function geoDistanceM(lat1, lon1, lat2, lon2) {
  const R = 6371000;
  const toRad = Math.PI / 180;
  const dLat = (lat2 - lat1) * toRad;
  const dLon = (lon2 - lon1) * toRad;
  const a = Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * toRad) * Math.cos(lat2 * toRad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
}

// Anneaux utilitaires en mètres autour d'un point P tourné d'un angle a (radians)
export const loc = (P, a, lx, lz) => [
  P.x + (lx * Math.cos(a) + lz * Math.sin(a)) / U,
  P.z + (-lx * Math.sin(a) + lz * Math.cos(a)) / U,
];

export const rectRing = (P, a, cx, cz, w, d) => [
  loc(P, a, cx - w / 2, cz - d / 2),
  loc(P, a, cx + w / 2, cz - d / 2),
  loc(P, a, cx + w / 2, cz + d / 2),
  loc(P, a, cx - w / 2, cz + d / 2),
];

export const ngonRing = (P, a, cx, cz, rx, rz, n, ph = 0) =>
  Array.from({ length: n }, (_, i) => {
    const t = ph + (i / n) * Math.PI * 2;
    return loc(P, a, cx + Math.cos(t) * rx, cz + Math.sin(t) * rz);
  });

// ============================================================ Bus d'événements léger
class EventBus {
  constructor() { this._map = new Map(); }
  on(evt, fn) {
    let set = this._map.get(evt);
    if (!set) { set = new Set(); this._map.set(evt, set); }
    set.add(fn);
    return () => this.off(evt, fn);
  }
  once(evt, fn) {
    const wrap = data => { this.off(evt, wrap); fn(data); };
    return this.on(evt, wrap);
  }
  off(evt, fn) {
    const set = this._map.get(evt);
    if (set) set.delete(fn);
  }
  emit(evt, data) {
    const set = this._map.get(evt);
    if (!set) return;
    for (const fn of [...set]) {
      try { fn(data); } catch (err) { console.error(`[bus:${evt}]`, err); }
    }
  }
}

export const bus = new EventBus();

// ============================================================ Uniformes shaders partagés & modes d'overlay
export const OVERLAY_MODES = {
  standard: 0,
  density: 1,
  height: 2,
  green: 3,
  metro: 4,
  night: 5,
};

export const SH = {
  uTime: { value: 0 },
  uNight: { value: 0 },
  uDay: { value: 1 },
  uSunDir: { value: new THREE.Vector3(0.3, 0.8, 0.2).normalize() },
  uSunCol: { value: new THREE.Color(1, 1, 1) },
  uZen: { value: new THREE.Color(0x3d8be6) },
  uHor: { value: new THREE.Color(0xcfe6f7) },
  uSunVis: { value: 1 },
  uFogCol: { value: new THREE.Color(0xcfe0ee) },
  uRain: { value: 0 },
  uHarmattan: { value: 0 },
  uWet: { value: 0 },
  uOverlayMode: { value: 0 },
  uOverlayMix: { value: 0 },
  uVeScale: { value: 1.0 },
  // Uniformes météo/atmosphère complémentaires
  uCloudCover: { value: 0.36 },
  uLightning: { value: 0 },
  uEraTint: { value: 0 }, // <0 vintage 1960, 0 moderne, >0 vision 2030
  uSunGlow: { value: 1.0 },
};

export const GLSL_NOISE = `
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1.,0.)),f.x), mix(h21(i+vec2(0.,1.)),h21(i+vec2(1.,1.)),f.x), f.y); }
float fbm(vec2 p){ float a=.5, s=0.; for(int i=0;i<4;i++){ s+=a*vn(p); p=p*2.03+17.; a*=.5; } return s; }
`;

// ============================================================ Registre global APP
export const APP = {
  scene: null,
  camera: null,
  renderer: null,
  composer: null,
  controls: null,
  bloom: null,
  world: null,
  landmarks: null,
  sim: null,
  camCtrl: null,
  audio: null,
  ui: null,
  state: {
    hour: 16.9,
    month: 3,
    weather: 'sun',
    era: 2026,
    overlay: 'standard',
    quality: 'ultra',
    ve: BASE_VE,
    selected: null,
    mode: 'orbit',
  },
};

export function getVE() { return _ve; }

export function setVE(v, _fromWorld = false) {
  const next = clamp(Number(v) || BASE_VE, 0.5, 3.0);
  _ve = next;
  const factor = _ve / BASE_VE;
  APP.state.ve = _ve;
  SH.uVeScale.value = factor;
  if (!_fromWorld && APP.world && typeof APP.world.setVerticalScale === 'function') {
    APP.world.setVerticalScale(factor);
  }
  if (!_fromWorld && APP.landmarks && typeof APP.landmarks.setVerticalScale === 'function') {
    APP.landmarks.setVerticalScale(factor);
  }
  bus.emit('ve:change', { ve: _ve, scale: factor });
  return _ve;
}

// ============================================================ Matériaux émissifs partagés pilotés par le cycle jour/nuit
export const GLOW_MATS = [];

export function emissiveMat(color, emissive, kNight, kDay = 0, extra = null) {
  const m = new THREE.MeshLambertMaterial({
    color,
    emissive,
    emissiveIntensity: kDay,
    ...(extra || {}),
  });
  m.userData.kNight = kNight;
  m.userData.kDay = kDay;
  GLOW_MATS.push(m);
  return m;
}

export function registerGlowMat(mat, kNight, kDay = 0) {
  mat.userData.kNight = kNight;
  mat.userData.kDay = kDay;
  if (!GLOW_MATS.includes(mat)) GLOW_MATS.push(mat);
  return mat;
}

// ============================================================ Zones dégagées pour les monuments modélisés à la main
// Format interne : { lat, lon, r, xm, ym, r2, name }
const _RAW_CLEAR_ZONES = [
  { lat: 5.33559, lon: -4.02222, r: 36, name: 'Tour F' },
  { lat: 5.33290, lon: -4.02008, r: 58, name: 'Cathédrale Saint-Paul' },
  { lat: 5.32232, lon: -4.01643, r: 42, name: 'La Pyramide' },
  { lat: 5.32828, lon: -4.01837, r: 150, name: 'Stade Félix-Houphouët-Boigny' },
  { lat: 5.48081, lon: -4.07439, r: 192, name: "Stade Olympique d'Ébimpé" },
  { lat: 5.32680, lon: -4.00573, r: 34, name: 'Sofitel Hôtel Ivoire' },
  { lat: 5.31226, lon: -4.01192, r: 62, name: 'Palais de la Culture' },
  { lat: 5.31832, lon: -4.02150, r: 68, name: 'Palais Présidentiel' },
  { lat: 5.33400, lon: -3.97750, r: 46, name: 'Grande Mosquée de la Riviera Golf' },
  { lat: 5.25036, lon: -4.00187, r: 16, name: 'Phare de Port-Bouët' },
  { lat: 5.25850, lon: -3.93000, r: 105, name: 'Aéroport International FHB' },
];

export const CLEAR_ZONES = _RAW_CLEAR_ZONES.map(z => ({
  ...z,
  xm: lonX(z.lon),
  ym: latY(z.lat),
  r2: z.r * z.r,
}));

export function addClearZone(lat, lon, radiusM, name = '') {
  const z = { lat, lon, r: radiusM, xm: lonX(lon), ym: latY(lat), r2: radiusM * radiusM, name };
  CLEAR_ZONES.push(z);
  return z;
}

export function isCleared(xm, ym) {
  for (let i = 0; i < CLEAR_ZONES.length; i++) {
    const c = CLEAR_ZONES[i];
    const dx = xm - c.xm;
    const dy = ym - c.ym;
    if (dx * dx + dy * dy < c.r2) return true;
  }
  return false;
}

// ============================================================ Mesher (prismes extrudés, tours effilées, monuments)
// Styles supportés par le shader bâtiment :
//   0 = façade normale avec fenêtres procédurales
//   1 = tour vitrée / mur-rideau haute brillance
//   2 = béton / pierre / toiture pleine (sans fenêtres)
//   3 = accent lumineux / couronne LED (émissif nuit & subtil jour)
export class Mesher {
  constructor() {
    this.p = [];
    this.n = [];
    this.c = [];
    this.w = [];
    this.s = [];
    this.tags = [];
  }

  v(x, y, z, nx, ny, nz, col, u, vv, H, roof, seed, style) {
    this.p.push(x, y, z);
    this.n.push(nx, ny, nz);
    this.c.push(col.r, col.g, col.b);
    this.w.push(u, vv, H, roof);
    this.s.push(seed, style);
  }

  prism(ring, y0, y1, col, seed = 0.5, style = 0, top = null, cap = true, H = null, roofCol = null, tag = null) {
    if (!ring || ring.length < 3) return;
    const cObj = col instanceof THREE.Color ? col : COL(col);
    const rcObj = roofCol ? (roofCol instanceof THREE.Color ? roofCol : COL(roofCol)) : cObj;

    let A = 0;
    const n = ring.length;
    for (let i = 0; i < n; i++) {
      const a = ring[i], b = ring[(i + 1) % n];
      A += a[0] * b[1] - b[0] * a[1];
    }
    if (A > 0) {
      ring = ring.slice().reverse();
      if (top) top = top.slice().reverse();
    }
    top = top || ring;
    H = H ?? (y1 - y0);

    const startVert = this.p.length / 3;
    let u = 0;
    for (let i = 0; i < n; i++) {
      const a = ring[i], b = ring[(i + 1) % n], ta = top[i], tb = top[(i + 1) % n];
      const dx = b[0] - a[0], dz = b[1] - a[1];
      const L = Math.hypot(dx, dz) || 1e-6;
      const nx = -dz / L, nz = dx / L, u2 = u + L;

      this.v(a[0], y0, a[1], nx, 0, nz, cObj, u, y0, H, 0, seed, style);
      this.v(b[0], y0, b[1], nx, 0, nz, cObj, u2, y0, H, 0, seed, style);
      this.v(tb[0], y1, tb[1], nx, 0, nz, cObj, u2, y1, H, 0, seed, style);

      this.v(a[0], y0, a[1], nx, 0, nz, cObj, u, y0, H, 0, seed, style);
      this.v(tb[0], y1, tb[1], nx, 0, nz, cObj, u2, y1, H, 0, seed, style);
      this.v(ta[0], y1, ta[1], nx, 0, nz, cObj, u, y1, H, 0, seed, style);
      u = u2;
    }

    if (cap) {
      const tris = n === 3
        ? [[0, 1, 2]]
        : n === 4
          ? [[0, 1, 2], [0, 2, 3]]
          : THREE.ShapeUtils.triangulateShape(top.map(q => new THREE.Vector2(q[0], q[1])), []);
      const roofStyle = roofCol ? (style === 3 ? 3 : 2) : style;
      for (const f of tris) {
        let a = top[f[0]], b = top[f[1]], c = top[f[2]];
        if ((b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1]) < 0) {
          const t = b; b = c; c = t;
        }
        for (const q of [a, b, c]) {
          this.v(q[0], y1, q[1], 0, 1, 0, rcObj, 0, y1, H, 1, seed, roofStyle);
        }
      }
    }

    if (tag !== null && tag !== undefined) {
      this.tags.push({ tag, startVert, endVert: this.p.length / 3, y0, y1, H });
    }
  }

  mesh(mat = null) {
    const material = mat || Mesher.defaultMaterial || APP.world?.buildingMaterial || new THREE.MeshLambertMaterial({ vertexColors: true });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute('aWall', new THREE.Float32BufferAttribute(this.w, 4));
    g.setAttribute('aSeed', new THREE.Float32BufferAttribute(this.s, 2));
    g.computeBoundingSphere();

    const m = new THREE.Mesh(g, material);
    m.castShadow = m.receiveShadow = true;
    m.matrixAutoUpdate = false;
    if (this.tags.length) m.userData.tags = this.tags;

    this.p = this.n = this.c = this.w = this.s = null;
    this.tags = [];
    return m;
  }
}

Mesher.defaultMaterial = null;
