// Abidjan 3D — Édition Ultime : Monuments architecturaux, Métro Ligne 1, Flore tropicale & Balise holographique
import * as THREE from 'three';
import {
  U, BASE_VE, getGEO, MW, MH, mx, mz, lonX, latY, Y, LL,
  clamp, lerp, sstep, hash, dec, COL, loc, rectRing, ngonRing,
  SH, Mesher, emissiveMat, registerGlowMat, bus, APP,
} from '../core/config.js';

// ============================================================ Données de secours : 18 stations réelles Métro Ligne 1 (Nord → Sud, alignées sur OSM GEO.rail c===2)
const FALLBACK_METRO_STATIONS = [
  { id: 'm01-anyama-centre', n: 'Anyama Centre', lat: 5.49651, lon: -4.05553, km: 0.0, commune: 'Anyama', elevated: true },
  { id: 'm02-anyama-sud', n: 'Anyama Sud', lat: 5.47903, lon: -4.05713, km: 2.1, commune: 'Anyama', elevated: false },
  { id: 'm03-abobo-nord', n: 'Abobo Nord', lat: 5.45806, lon: -4.05916, km: 4.5, commune: 'Abobo', elevated: true },
  { id: 'm04-abobo-pk18', n: 'Abobo PK18', lat: 5.43910, lon: -4.04710, km: 7.0, commune: 'Abobo', elevated: true },
  { id: 'm05-abobo-centre', n: 'Abobo Centre', lat: 5.42404, lon: -4.02106, km: 10.3, commune: 'Abobo', elevated: true },
  { id: 'm06-abobo-sud', n: 'Abobo Sud', lat: 5.40981, lon: -4.02113, km: 12.0, commune: 'Abobo', elevated: false },
  { id: 'm07-abobo-universite', n: 'Abobo Université', lat: 5.39426, lon: -4.02277, km: 13.8, commune: 'Abobo', elevated: true },
  { id: 'm08-agban', n: 'Agban · Macaci', lat: 5.37899, lon: -4.03111, km: 15.8, commune: 'Adjamé', elevated: true },
  { id: 'm09-adjame-nord', n: 'Adjamé Nord', lat: 5.36466, lon: -4.03077, km: 17.5, commune: 'Adjamé', elevated: true },
  { id: 'm10-adjame-centre', n: 'Adjamé Centre', lat: 5.35192, lon: -4.02646, km: 19.1, commune: 'Adjamé', elevated: true },
  { id: 'm11-plateau-nord', n: 'Plateau Nord · Indénié', lat: 5.33916, lon: -4.02933, km: 20.6, commune: 'Le Plateau', elevated: true },
  { id: 'm12-plateau-centre', n: 'Plateau Centre', lat: 5.32507, lon: -4.02649, km: 22.3, commune: 'Le Plateau', elevated: true },
  { id: 'm13-plateau-lagune', n: 'Plateau Lagune', lat: 5.31425, lon: -4.01967, km: 23.8, commune: 'Le Plateau', elevated: true },
  { id: 'm14-treichville', n: 'Treichville · Gare', lat: 5.29920, lon: -4.01328, km: 25.8, commune: 'Treichville', elevated: true },
  { id: 'm15-marcory-vge', n: 'Marcory · Bd VGE', lat: 5.28759, lon: -3.98538, km: 29.2, commune: 'Marcory', elevated: true },
  { id: 'm16-bietry-zone4', n: 'Biétry · Zone 4', lat: 5.27561, lon: -3.96612, km: 31.8, commune: 'Marcory', elevated: true },
  { id: 'm17-akwaba', n: 'Akwaba · Port-Bouët', lat: 5.26390, lon: -3.96094, km: 34.4, commune: 'Port-Bouët', elevated: true },
  { id: 'm18-aeroport-fhb', n: 'Aérocité · Aéroport FHB', lat: 5.25112, lon: -3.95573, km: 37.4, commune: 'Port-Bouët', elevated: true },
];

// ============================================================ Utilitaires géométriques, textures & matériaux
function createPitchTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 340;
  const x = c.getContext('2d');
  // Bandes tondues alternées
  const stripes = 14;
  for (let i = 0; i < stripes; i++) {
    x.fillStyle = i % 2 === 0 ? '#2f8e3d' : '#3ba249';
    x.fillRect((i * c.width) / stripes, 0, c.width / stripes + 1, c.height);
  }
  // Léger grain organique
  x.fillStyle = 'rgba(255,255,255,0.03)';
  for (let i = 0; i < 600; i++) {
    x.fillRect(hash(i, 3) * c.width, hash(i, 7) * c.height, 2, 2);
  }
  // Marquages blancs réglementaires FIFA
  const pad = 22;
  const W = c.width - pad * 2;
  const H = c.height - pad * 2;
  x.strokeStyle = 'rgba(255,255,255,0.92)';
  x.lineWidth = 3;
  x.strokeRect(pad, pad, W, H);
  // Ligne médiane & rond central
  x.beginPath();
  x.moveTo(c.width / 2, pad);
  x.lineTo(c.width / 2, pad + H);
  x.stroke();
  x.beginPath();
  x.arc(c.width / 2, c.height / 2, 42, 0, Math.PI * 2);
  x.stroke();
  x.fillStyle = '#ffffff';
  x.beginPath();
  x.arc(c.width / 2, c.height / 2, 3.5, 0, Math.PI * 2);
  x.fill();
  // Surfaces de réparation
  const penW = 76, penH = 178, goalW = 26, goalH = 84;
  x.strokeRect(pad, (c.height - penH) / 2, penW, penH);
  x.strokeRect(pad, (c.height - goalH) / 2, goalW, goalH);
  x.strokeRect(c.width - pad - penW, (c.height - penH) / 2, penW, penH);
  x.strokeRect(c.width - pad - goalW, (c.height - goalH) / 2, goalW, goalH);
  // Arcs de réparation
  x.beginPath();
  x.arc(pad + 52, c.height / 2, 40, -0.68, 0.68);
  x.stroke();
  x.beginPath();
  x.arc(c.width - pad - 52, c.height / 2, 40, Math.PI - 0.68, Math.PI + 0.68);
  x.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createStainedGlassTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const x = c.getContext('2d');
  x.fillStyle = '#0e1726';
  x.fillRect(0, 0, 256, 512);
  const cols = ['#1d6fe8', '#ff9f2e', '#e5423c', '#18b88a', '#7c4dff', '#ffd24d', '#24b0df'];
  const gx = 8, gy = 18;
  const cw = 256 / gx, ch = 512 / gy;
  for (let r = 0; r < gy; r++) {
    for (let col = 0; col < gx; col++) {
      const k = Math.floor(hash(r * 19 + col * 7, 41) * cols.length);
      x.fillStyle = cols[k];
      x.fillRect(col * cw + 2, r * ch + 2, cw - 4, ch - 4);
      x.fillStyle = 'rgba(255,255,255,0.22)';
      x.fillRect(col * cw + 3, r * ch + 3, (cw - 6) * 0.45, (ch - 6) * 0.45);
    }
  }
  // Motifs verticaux de meneaux sombres
  x.fillStyle = '#11161f';
  for (let col = 0; col <= gx; col += 2) x.fillRect(col * cw - 1.5, 0, 3, 512);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createLighthouseStripeTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 256;
  const x = c.getContext('2d');
  const bands = 6;
  for (let i = 0; i < bands; i++) {
    x.fillStyle = i % 2 === 0 ? '#f6f3ec' : '#d63329';
    x.fillRect(0, (i * 256) / bands, 64, 256 / bands + 1);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createPalmCanopyGeometry() {
  // Couronne de cocotier fusionnée (8 palmes arquées retombantes — 1 seul geometry partagé)
  const positions = [];
  const normals = [];
  const fronds = 8;
  const segs = 4;

  const pushTri = (a, b, c) => {
    const abx = b[0] - a[0], aby = b[1] - a[1], abz = b[2] - a[2];
    const acx = c[0] - a[0], acy = c[1] - a[1], acz = c[2] - a[2];
    let nx = aby * acz - abz * acy;
    let ny = abz * acx - abx * acz;
    let nz = abx * acy - aby * acx;
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l; ny /= l; nz /= l;
    positions.push(...a, ...b, ...c);
    normals.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
  };

  for (let f = 0; f < fronds; f++) {
    const ang = (f / fronds) * Math.PI * 2 + (f % 2) * 0.16;
    const ca = Math.cos(ang), sa = Math.sin(ang);
    const px = -sa, pz = ca;
    const len = 0.85 + (f % 2) * 0.22;
    const archH = 0.28 + (f % 2) * 0.14;
    const droop = 0.34 + (f % 3) * 0.08;

    let prevL = null, prevR = null, prevC = null;
    for (let s = 0; s <= segs; s++) {
      const t = s / segs;
      const r = t * len;
      const y = Math.sin(t * Math.PI * 0.82) * archH - t * t * droop;
      const w = Math.sin(t * Math.PI) * 0.22 + (1 - t) * 0.03;
      const cx = ca * r, cz = sa * r;
      const midY = y + 0.04 * (1 - t * 0.4);
      const sideY = y - 0.05 * Math.sin(t * Math.PI);
      const curC = [cx, midY, cz];
      const curL = [cx + px * w, sideY, cz + pz * w];
      const curR = [cx - px * w, sideY, cz - pz * w];

      if (prevC) {
        pushTri(prevC, prevL, curC);
        pushTri(prevL, curL, curC);
        pushTri(prevC, curC, prevR);
        pushTri(prevR, curC, curR);
      }
      prevC = curC; prevL = curL; prevR = curR;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  g.computeBoundingSphere();
  return g;
}

function createPalmTrunkGeometry() {
  // Tronc légèrement courbé de cocotier (hauteur normalisée 0..1)
  const segs = 5;
  const radial = 5;
  const positions = [];
  const normals = [];
  const indices = [];
  for (let s = 0; s <= segs; s++) {
    const t = s / segs;
    const rad = lerp(0.085, 0.042, t);
    const bendX = Math.sin(t * Math.PI * 0.55) * 0.18;
    const y = t;
    for (let r = 0; r < radial; r++) {
      const a = (r / radial) * Math.PI * 2;
      const nx = Math.cos(a), nz = Math.sin(a);
      positions.push(bendX + nx * rad, y, nz * rad);
      normals.push(nx, 0.08, nz);
    }
  }
  for (let s = 0; s < segs; s++) {
    for (let r = 0; r < radial; r++) {
      const r2 = (r + 1) % radial;
      const i0 = s * radial + r;
      const i1 = s * radial + r2;
      const i2 = (s + 1) * radial + r;
      const i3 = (s + 1) * radial + r2;
      indices.push(i0, i1, i3, i0, i3, i2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  g.setIndex(indices);
  g.computeBoundingSphere();
  return g;
}

// Utilitaire de construction de segment de câble cylindrique ou ligne nette
function makeLineSegments(pts, color, opacity = 0.9, parent = null) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  const l = new THREE.LineSegments(
    g,
    new THREE.LineBasicMaterial({ color, transparent: opacity < 1, opacity })
  );
  l.matrixAutoUpdate = false;
  if (parent) parent.add(l);
  return l;
}

function addStaticMesh(parent, geo, mat, pos, rotY = 0, scale = null, shadows = true) {
  const m = new THREE.Mesh(geo, mat);
  if (pos) m.position.copy(pos);
  m.rotation.y = rotY;
  if (scale) m.scale.copy(scale);
  m.castShadow = shadows;
  m.receiveShadow = shadows;
  m.updateMatrix();
  m.matrixAutoUpdate = false;
  parent.add(m);
  return m;
}

function tagGroupMeshes(group, placeId, landmarkName, heightM, pickList) {
  group.userData.placeId = placeId;
  group.userData.landmarkName = landmarkName;
  group.userData.heightM = heightM;
  group.traverse(obj => {
    if (obj.isMesh && !obj.userData.noPick) {
      obj.userData.isLandmark = true;
      obj.userData.placeId = placeId;
      obj.userData.landmarkName = landmarkName;
      obj.userData.heightM = heightM;
      pickList.push(obj);
    }
  });
}

// Helper dessin canvas pour masque végétation/eau
function tracePoly(ctx, e, S, close) {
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

function fillPolysCanvas(ctx, polys, S) {
  if (!polys) return;
  for (const rings of polys) {
    ctx.beginPath();
    for (const r of rings) tracePoly(ctx, r, S, true);
    ctx.fill('evenodd');
  }
}

function drawOceanCanvas(ctx, G, S) {
  if (!G.coast) return;
  const kx = S / MW;
  for (const c of G.coast) {
    const p = dec(c);
    ctx.beginPath();
    tracePoly(ctx, c, S, false);
    ctx.lineTo(p[p.length - 2] * kx, S + 400);
    ctx.lineTo(p[0] * kx, S + 400);
    ctx.closePath();
    ctx.fill();
  }
}

// ============================================================ Construction du système complet
export function buildLandmarksSystem(world = {}, data = {}) {
  const G = getGEO();
  const scene = world.scene || APP.scene;
  const bmat = world.buildingMaterial || Mesher.defaultMaterial || new THREE.MeshLambertMaterial({ vertexColors: true });

  const group = new THREE.Group();
  group.name = 'abidjan-landmarks-root';
  const landmarksGroup = new THREE.Group();
  landmarksGroup.name = 'abidjan-landmarks-scaled';
  const bridgeAnchorGroup = new THREE.Group();
  bridgeAnchorGroup.name = 'abidjan-bridge-anchored';
  const metroGroup = new THREE.Group();
  metroGroup.name = 'abidjan-metro-l1';
  const treesGroup = new THREE.Group();
  treesGroup.name = 'abidjan-tropical-flora';

  group.add(landmarksGroup, bridgeAnchorGroup, metroGroup, treesGroup);

  const pickableMeshes = [];
  const blinkingMeshes = [];
  const animatedCranes = [];
  const floatingBoatMasts = [];
  const eraRecords = []; // { obj, minEra, maxEra, isVision2030 }

  let currentEra = APP.state?.era || 2026;
  let currentVeScale = (APP.state?.ve || BASE_VE) / BASE_VE;
  let metroVisible = true;
  let treesVisible = true;
  let visionProgress = currentEra >= 2030 ? 1 : 0;

  // Textures & matériaux partagés
  const pitchTex = createPitchTexture();
  const pitchMat = new THREE.MeshLambertMaterial({
    map: pitchTex,
    polygonOffset: true,
    polygonOffsetFactor: -8,
    polygonOffsetUnits: -8,
  });
  const stainedGlassTex = createStainedGlassTexture();
  const lighthouseTex = createLighthouseStripeTexture();

  // Matériaux réutilisables
  const matWhiteStone = new THREE.MeshLambertMaterial({ color: 0xf5f2eb });
  const matCreamStone = new THREE.MeshLambertMaterial({ color: 0xe9e1d2 });
  const matDarkSteel = new THREE.MeshLambertMaterial({ color: 0x35404d });
  const matGoldAccent = new THREE.MeshLambertMaterial({ color: 0xd9a83e, emissive: 0xffb830, emissiveIntensity: 0.1 });
  registerGlowMat(matGoldAccent, 1.35, 0.08);

  const matWarmFlood = emissiveMat(0xffffff, 0xfff1cc, 6.2, 0.05);
  const matWarmUplight = emissiveMat(0xffe7bd, 0xffb347, 3.2, 0.03);
  const matCyanGlow = emissiveMat(0x88f4ff, 0x26e2ff, 4.2, 0.38);
  const matEmeraldGlow = emissiveMat(0x7ff5d4, 0x1fc8a9, 3.6, 0.25);
  const matPoolWater = emissiveMat(0x16b8c4, 0x1de6f2, 2.4, 0.22);
  const matRedBlink = emissiveMat(0xff3b30, 0xff2218, 9.5, 1.8);
  const matCraneYellow = new THREE.MeshLambertMaterial({ color: 0xe9a31c });
  const matWorkLight = emissiveMat(0xfff1d0, 0xffaa33, 5.5, 0.25);

  // Vérification eau robuste (priorité à world.isWater, fallback raster si absent)
  let fallbackWaterData = null;
  const checkWater = (xm, ym) => {
    if (typeof world.isWater === 'function') return world.isWater(xm, ym);
    if (!fallbackWaterData) return ym < 0;
    const u = Math.floor((xm / MW) * 1024);
    const v = 1024 - Math.floor((ym / MH) * 1024);
    if (u < 0 || v < 0 || u > 1023 || v > 1023) return ym < 0;
    return fallbackWaterData[(v * 1024 + u) * 4] > 128;
  };

  // ============================================================
  // 1. MONUMENTS ARCHITECTURAUX D'ABIDJAN
  // ============================================================

  // ---------- 1A. TOUR F (421 m, Plateau) ----------
  let tourF2026Group = null;
  let tourF2030Group = null;
  let tourFCraneArm = null;
  let tourFCrownMat = null;
  {
    const g = new THREE.Group();
    g.name = 'landmark-tour-f';
    const P = LL(5.33559, -4.02222);
    const M = new Mesher();

    // Podium monumental en terrasses + parvis
    M.prism(ngonRing(P, 0.3, 0, 0, 29, 26, 8), 0, Y(4), COL('#e5dfd4'), 0.2, 2);
    M.prism(ngonRing(P, 0.3, 0, 0, 22, 20, 12), Y(4), Y(16), COL('#9bb6c8'), 0.4, 1);

    // Fût principal effilé (16 segments, silhouette sculptée inspirée de Pierre Fakhoury)
    const H = 421;
    const segs = 16;
    const glassCol = COL('#b8d4e6');
    const bandCol = COL('#7e9cb0');
    const prof = t => 15.8 * (0.85 + 0.35 * Math.sin(Math.PI * Math.min(1, t * 1.08) ** 0.8) * (1 - t * 0.34)) * (1 - 0.52 * t ** 3);
    for (let s = 0; s < segs; s++) {
      const t0 = s / segs, t1 = (s + 1) / segs;
      const h0 = 16 + 356 * t0, h1 = 16 + 356 * t1;
      const isMech = s === 4 || s === 9 || s === 13;
      const r0 = prof(t0), r1 = prof(t1);
      M.prism(
        ngonRing(P, 0.3, 0, 0, r0, r0 * 0.91, 16),
        Y(h0), Y(h1),
        isMech ? bandCol : glassCol,
        0.77 + s * 0.01,
        isMech ? 2 : 1,
        ngonRing(P, 0.3, 0, 0, r1, r1 * 0.91, 16),
        s === segs - 1,
        Y(H)
      );
    }

    // 8 nervures structurelles verticales (exosquelette sculptural)
    const ribCol = COL('#e8eef3');
    for (let k = 0; k < 8; k++) {
      const ang = 0.3 + (k / 8) * Math.PI * 2;
      for (let s = 0; s < 10; s++) {
        const t0 = s / 10, t1 = (s + 1) / 10;
        const h0 = 12 + 360 * t0, h1 = 12 + 360 * t1;
        const r0 = prof(t0) * 0.99, r1 = prof(t1) * 0.99;
        const c0 = loc(P, 0.3, Math.cos((k / 8) * Math.PI * 2) * r0, Math.sin((k / 8) * Math.PI * 2) * r0 * 0.91);
        const c1 = loc(P, 0.3, Math.cos((k / 8) * Math.PI * 2) * r1, Math.sin((k / 8) * Math.PI * 2) * r1 * 0.91);
        const p0 = new THREE.Vector3(c0[0], 0, c0[1]);
        const p1 = new THREE.Vector3(c1[0], 0, c1[1]);
        M.prism(rectRing(p0, ang, 0, 0, 1.4, 1.1), Y(h0), Y(h1), ribCol, 0.2, 2, rectRing(p1, ang, 0, 0, 1.1, 0.9), false);
      }
    }

    // Couronne sommitale effilée (372..400m) + flèche aiguille (400..421m)
    M.prism(ngonRing(P, 0.3, 0, 0, 6.2, 5.8, 12), Y(372), Y(398), COL('#eef3f7'), 0.3, 2, ngonRing(P, 0.3, 0, 0, 2.1, 2.1, 12), true, Y(H));
    M.prism(ngonRing(P, 0.3, 0, 0, 1.4, 1.4, 8), Y(398), Y(421), COL('#f7f9fb'), 0.3, 2, ngonRing(P, 0.3, 0, 0, 0.26, 0.26, 8), true, Y(H));

    g.add(M.mesh(bmat));

    // Couronne lumineuse animée (shimmer nocturne subtil)
    tourFCrownMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: {
        uTime: SH.uTime,
        uNight: SH.uNight,
        uBoost: { value: 1.0 },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime, uNight, uBoost;
        varying vec2 vUv;
        void main() {
          float ribs = pow(max(0.5 + 0.5 * cos(vUv.x * 50.265), 1e-4), 4.0);
          float shimmer = 0.55 + 0.45 * sin(vUv.y * 14.0 - uTime * 2.8 + vUv.x * 6.28);
          vec3 col = mix(vec3(1.0, 0.72, 0.32), vec3(0.42, 0.92, 1.0), 0.35 + 0.35 * sin(uTime * 0.5 + vUv.y * 3.0));
          float alpha = (0.25 + 0.75 * ribs) * shimmer * smoothstep(0.05, 0.95, uNight) * 0.85 * uBoost;
          vec3 outCol = clamp(col * (1.8 * uBoost), vec3(0.0), vec3(10.0));
          gl_FragColor = vec4(outCol, clamp(alpha, 0.0, 0.95));
        }
      `,
    });
    const crownGlow = new THREE.Mesh(
      new THREE.CylinderGeometry(2.3 / U, 6.8 / U, Y(30), 16, 1, true),
      tourFCrownMat
    );
    crownGlow.position.set(P.x, Y(385), P.z);
    crownGlow.userData.noPick = true;
    g.add(crownGlow);

    // Balises aéronautiques clignotantes (sommet 423m + 4 angles à 370m)
    const topBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 8), matRedBlink.clone());
    registerGlowMat(topBeacon.material, 9.5, 1.8);
    topBeacon.position.set(P.x, Y(423), P.z);
    topBeacon.userData.phase = 0;
    g.add(topBeacon);
    blinkingMeshes.push(topBeacon);

    for (let k = 0; k < 4; k++) {
      const q = loc(P, 0.3, Math.cos((k * Math.PI) / 2) * 7.2, Math.sin((k * Math.PI) / 2) * 6.8);
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), topBeacon.material);
      b.position.set(q[0], Y(371), q[1]);
      b.userData.phase = 1.5;
      g.add(b);
      blinkingMeshes.push(b);
    }

    // Sous-groupe Ère 2026 : grue à tour sommitale + éclairages chauds de chantier
    tourF2026Group = new THREE.Group();
    tourF2026Group.name = 'tour-f-2026-crane';
    const cranePos = loc(P, 0.3, 9.5, -2.5);
    const mast = new THREE.Mesh(new THREE.BoxGeometry(0.24, Y(46), 0.24), matCraneYellow);
    mast.position.set(cranePos[0], Y(356), cranePos[1]);
    tourF2026Group.add(mast);

    tourFCraneArm = new THREE.Group();
    tourFCraneArm.position.set(cranePos[0], Y(378), cranePos[1]);
    const jib = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.16, 0.16), matCraneYellow);
    jib.position.set(1.2, 0.4, 0);
    jib.rotation.z = 0.22;
    const counterJib = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.22, 0.28), matDarkSteel);
    counterJib.position.set(-0.7, 0.0, 0);
    const craneTipLight = new THREE.Mesh(new THREE.SphereGeometry(0.14, 6, 5), matWorkLight);
    craneTipLight.position.set(3.0, 0.85, 0);
    tourFCraneArm.add(jib, counterJib, craneTipLight);
    tourF2026Group.add(tourFCraneArm);

    // Bandes chaudes d'éclairage chantier sur les derniers niveaux en finition
    for (const hm of [332, 348, 362]) {
      const workRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.82, 0.08, 6, 16).rotateX(Math.PI / 2),
        matWorkLight
      );
      workRing.position.set(P.x, Y(hm), P.z);
      workRing.userData.noPick = true;
      tourF2026Group.add(workRing);
    }
    g.add(tourF2026Group);

    // Sous-groupe Ère 2030 : couronne LED achevée + anneau doré & faisceau d'éclat
    tourF2030Group = new THREE.Group();
    tourF2030Group.name = 'tour-f-2030-crown';
    const haloMat = emissiveMat(0xfff5db, 0xffca58, 7.5, 0.55);
    for (const [hm, rad] of [[372, 0.72], [386, 0.48], [398, 0.24]]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(rad, 0.09, 8, 24).rotateX(Math.PI / 2), haloMat);
      ring.position.set(P.x, Y(hm), P.z);
      tourF2030Group.add(ring);
    }
    const spireBeam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.48, Y(75), 12, 1, true).translate(0, Y(37.5), 0),
      new THREE.MeshBasicMaterial({
        color: 0xffe49e,
        transparent: true,
        opacity: 0.28,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    spireBeam.position.set(P.x, Y(405), P.z);
    spireBeam.userData.noPick = true;
    spireBeam.userData.isNightBeam = true;
    tourF2030Group.add(spireBeam);
    g.add(tourF2030Group);

    tagGroupMeshes(g, 'tour-f', 'Tour F (421 m)', 421, pickableMeshes);
    landmarksGroup.add(g);
    eraRecords.push({ obj: g, minEra: 2026, maxEra: 9999 });
  }

  // ---------- 1B. CATHÉDRALE SAINT-PAUL (Plateau) ----------
  {
    const g = new THREE.Group();
    g.name = 'landmark-cathedrale';
    const A = LL(5.33256, -4.01976);
    const B1 = LL(5.33334, -4.01998);
    const B2 = LL(5.33287, -4.02050);
    const white = COL('#f7f4ed');
    const ivory = COL('#ebe5d8');
    const mid = new THREE.Vector3().addVectors(B1, B2).multiplyScalar(0.5);
    const ax = new THREE.Vector3().subVectors(mid, A).normalize();
    const px = new THREE.Vector3(-ax.z, 0, ax.x);
    const rot = Math.atan2(-ax.z, ax.x);
    const M = new Mesher();

    // Parvis cérémoniel en gradins devant la tour-croix
    const parvisC = A.clone().addScaledVector(ax, -2.4);
    M.prism(rectRing(parvisC, rot, 0, 0, 34, 42), 0, Y(1.4), ivory, 0.2, 2);
    M.prism(rectRing(parvisC, rot, 3, 0, 22, 30), Y(1.4), Y(2.8), white, 0.2, 2);

    // Nef triangulaire à toit rampant
    const hA = Y(35), hB = Y(9.5);
    const a0 = A.clone().addScaledVector(ax, 1.55).addScaledVector(px, -1.28);
    const a1 = A.clone().addScaledVector(ax, 1.55).addScaledVector(px, 1.28);
    const V = [
      [a0.x, hA, a0.z], [a1.x, hA, a1.z], [B1.x, hB, B1.z], [B2.x, hB, B2.z],
      [a0.x, 0, a0.z], [a1.x, 0, a1.z], [B1.x, 0, B1.z], [B2.x, 0, B2.z],
    ];
    const F = [[0, 1, 2], [0, 2, 3], [4, 0, 3], [4, 3, 7], [1, 5, 6], [1, 6, 2], [3, 2, 6], [3, 6, 7], [4, 5, 1], [4, 1, 0]];
    const npos = [];
    for (const f of F) for (const i of f) npos.push(...V[i]);
    const ng = new THREE.BufferGeometry();
    ng.setAttribute('position', new THREE.Float32BufferAttribute(npos, 3));
    ng.computeVertexNormals();
    const nave = new THREE.Mesh(ng, new THREE.MeshLambertMaterial({ color: 0xf5f1e9, side: THREE.DoubleSide }));
    nave.castShadow = nave.receiveShadow = true;
    nave.matrixAutoUpdate = false;
    g.add(nave);

    // Vitraux polychromes illuminés la nuit sur les deux flancs de la nef
    const vg = new THREE.BufferGeometry();
    const vp = [], vuv = [];
    for (const [s, e, hs, he, sideSign] of [[a0, B2, hA, hB, -1], [a1, B1, hA, hB, 1]]) {
      for (let k = 0; k < 9; k++) {
        const t0 = 0.06 + k * 0.1, t1 = t0 + 0.075;
        const p0 = s.clone().lerp(e, t0), p1 = s.clone().lerp(e, t1);
        const y0 = lerp(hs, he, t0) * 0.84, y1 = lerp(hs, he, t1) * 0.84;
        const off = px.clone().multiplyScalar(sideSign * 0.045);
        p0.add(off); p1.add(off);
        vp.push(
          p0.x, 0.2, p0.z, p1.x, 0.2, p1.z, p1.x, y1, p1.z,
          p0.x, 0.2, p0.z, p1.x, y1, p1.z, p0.x, y0, p0.z
        );
        vuv.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1);
      }
    }
    vg.setAttribute('position', new THREE.Float32BufferAttribute(vp, 3));
    vg.setAttribute('uv', new THREE.Float32BufferAttribute(vuv, 2));
    vg.computeVertexNormals();
    const stainedMat = emissiveMat(0xffffff, 0xffb866, 2.8, 0.08, {
      map: stainedGlassTex,
      emissiveMap: stainedGlassTex,
      side: THREE.DoubleSide,
    });
    const vit = new THREE.Mesh(vg, stainedMat);
    vit.matrixAutoUpdate = false;
    g.add(vit);

    // Tour-croix monumentale blanche
    const T = A.clone().addScaledVector(ax, -1.0);
    M.prism(rectRing(T, rot, 0, 0, 12, 8.8), 0, Y(52), white, 0.5, 2, rectRing(T, rot, 0, 0, 5.2, 4.8), true, Y(72));
    M.prism(rectRing(T, rot, 0, 0, 5.2, 4.8), Y(52), Y(72), white, 0.5, 2, rectRing(T, rot, 0, 0, 2.5, 2.5), true, Y(72));
    // Bras de la croix ouverts vers la lagune
    M.prism(rectRing(T, rot, 0, 0, 3.2, 26), Y(53.5), Y(58.5), white, 0.5, 2);
    // Accent lumineux doré subtil sur la croix la nuit
    M.prism(rectRing(T, rot, 0, 0, 3.6, 25), Y(55.4), Y(56.6), COL('#ffe6b0'), 0.5, 3);
    g.add(M.mesh(bmat));

    // 7 haubans tendus de la tour vers le toit
    const cab = [];
    const top = new THREE.Vector3(T.x, Y(60.5), T.z);
    for (let k = 0; k < 7; k++) {
      const t = (k + 0.5) / 7;
      const e = B2.clone().lerp(B1, t).lerp(A, 0.22);
      cab.push(top.x, top.y, top.z, e.x, lerp(hB, hA, 0.22) + 0.08, e.z);
    }
    makeLineSegments(cab, 0xffffff, 0.96, g);

    // Bornes d'éclairage chaud sur le parvis
    for (let k = -2; k <= 2; k++) {
      const lp = loc(parvisC, rot, -14, k * 7);
      addStaticMesh(g, new THREE.SphereGeometry(0.14, 6, 5), matWarmUplight, new THREE.Vector3(lp[0], Y(2.2), lp[1]), 0, null, false);
    }

    tagGroupMeshes(g, 'cathedrale', 'Cathédrale Saint-Paul', 72, pickableMeshes);
    landmarksGroup.add(g);
    eraRecords.push({ obj: g, minEra: 1990, maxEra: 9999 });
  }

  // ---------- 1C. PONT ALASSANE-OUATTARA (5e Pont — animé tricolore la nuit!) ----------
  let pontLedMat = null;
  {
    const g = new THREE.Group();
    g.name = 'landmark-pont-ado';
    const P = LL(5.33490, -4.01600);
    const white = COL('#f5f3ed');
    const dy = Y(16.5);
    const M = new Mesher();

    // Pylône sculptural en Y inversé (jambes obliques + entretoise tablier + mât aiguille)
    for (const s of [-1, 1]) {
      M.prism(rectRing(P, 0, 0, s * 13.5, 6.4, 4.8), 0, Y(74), white, 0.5, 2, rectRing(P, 0, 0, s * 2.2, 4.6, 3.6), true, Y(114));
      // Socle massif dans la baie
      M.prism(rectRing(P, 0, 0, s * 13.5, 9.5, 7.5), 0, Y(4.5), COL('#d7d2c7'), 0.3, 2);
    }
    M.prism(rectRing(P, 0, 0, 0, 5.2, 8.0), Y(74), Y(113), white, 0.5, 2, rectRing(P, 0, 0, 0, 2.6, 3.4), true, Y(114));
    M.prism(rectRing(P, 0, 0, 0, 5.4, 30), Y(14.8), Y(18.6), white, 0.5, 2);
    g.add(M.mesh(bmat));

    // Éventail de haubans (2×12 câbles par côté)
    const cab = [];
    for (const dir of [-1, 1]) {
      for (let k = 1; k <= 12; k++) {
        for (const s of [-1, 1]) {
          const topY = Y(73 + (111 - 73) * (k / 12));
          const e = loc(P, 0, dir * (26 + k * 19.5), s * 9.2);
          cab.push(P.x, topY, P.z + s * 0.14, e[0], dy + 0.06, e[1]);
        }
      }
    }
    makeLineSegments(cab, 0xfafafa, 0.92, g);

    // Rubans LED architecturaux animés (cycle doux Orange ivoirien · Blanc · Vert émeraude · Or chaud)
    pontLedMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: {
        uTime: SH.uTime,
        uNight: SH.uNight,
      },
      vertexShader: `
        attribute float aPhase;
        varying float vPhase;
        void main() {
          vPhase = aPhase;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime, uNight;
        varying float vPhase;
        void main() {
          float cyc = fract(vPhase * 0.45 - uTime * 0.085);
          vec3 orange = vec3(1.0, 0.51, 0.05);
          vec3 ivory  = vec3(1.0, 0.97, 0.90);
          vec3 green  = vec3(0.05, 0.78, 0.44);
          vec3 gold   = vec3(1.0, 0.78, 0.30);
          vec3 col;
          if (cyc < 0.25) col = mix(orange, ivory, smoothstep(0.0, 0.25, cyc));
          else if (cyc < 0.50) col = mix(ivory, green, smoothstep(0.25, 0.50, cyc));
          else if (cyc < 0.75) col = mix(green, gold, smoothstep(0.50, 0.75, cyc));
          else col = mix(gold, orange, smoothstep(0.75, 1.0, cyc));
          float pulse = 0.78 + 0.22 * sin(vPhase * 8.0 - uTime * 2.2);
          float vis = smoothstep(0.08, 0.75, uNight);
          vec3 outCol = clamp(col * (2.4 * pulse), vec3(0.0), vec3(10.0));
          gl_FragColor = vec4(outCol, clamp(vis * 0.92, 0.0, 1.0));
        }
      `,
    });

    // Construire bandes LED le long des jambes du pylône, du mât et des bords du tablier
    const ledPos = [], ledPhase = [];
    const addLedRibbon = (pA, pB, halfW, ph0, ph1) => {
      const dx = pB[0] - pA[0], dz = pB[2] - pA[2];
      const l = Math.hypot(dx, dz) || 1;
      const nx = (-dz / l) * halfW, nz = (dx / l) * halfW;
      // Si presque vertical, épaissir selon X
      const ox = Math.hypot(dx, dz) < 0.05 ? halfW : nx;
      const oz = Math.hypot(dx, dz) < 0.05 ? 0 : nz;
      ledPos.push(
        pA[0] - ox, pA[1], pA[2] - oz,
        pA[0] + ox, pA[1], pA[2] + oz,
        pB[0] + ox, pB[1], pB[2] + oz,
        pA[0] - ox, pA[1], pA[2] - oz,
        pB[0] + ox, pB[1], pB[2] + oz,
        pB[0] - ox, pB[1], pB[2] - oz
      );
      ledPhase.push(ph0, ph0, ph1, ph0, ph1, ph1);
    };
    for (const s of [-1, 1]) {
      for (const faceX of [-0.34, 0.34]) {
        addLedRibbon([P.x + faceX, Y(4), P.z + s * 1.38], [P.x + faceX, Y(74), P.z + s * 0.26], 0.09, 0.0, 0.65);
        addLedRibbon([P.x + faceX, Y(74), P.z + s * 0.24], [P.x + faceX, Y(112.5), P.z + s * 0.16], 0.08, 0.65, 1.0);
      }
      // Liserés LED lumineux sur les deux rives du tablier (520 m)
      addLedRibbon([P.x - 26.5, dy + 0.14, P.z + s * 1.06], [P.x + 26.5, dy + 0.14, P.z + s * 1.06], 0.11, 0.0, 2.0);
    }
    const ledGeo = new THREE.BufferGeometry();
    ledGeo.setAttribute('position', new THREE.Float32BufferAttribute(ledPos, 3));
    ledGeo.setAttribute('aPhase', new THREE.Float32BufferAttribute(ledPhase, 1));
    const ledMesh = new THREE.Mesh(ledGeo, pontLedMat);
    ledMesh.renderOrder = 6;
    ledMesh.userData.noPick = true;
    g.add(ledMesh);

    // Faisceau lumineux subtil sur les haubans principaux la nuit
    const cabLedGeo = new THREE.BufferGeometry();
    const cabLedPos = [], cabLedPh = [];
    for (let i = 0; i < cab.length; i += 6) {
      cabLedPos.push(cab[i], cab[i + 1], cab[i + 2], cab[i + 3], cab[i + 4], cab[i + 5]);
      cabLedPh.push(1.0, 0.15);
    }
    cabLedGeo.setAttribute('position', new THREE.Float32BufferAttribute(cabLedPos, 3));
    cabLedGeo.setAttribute('aPhase', new THREE.Float32BufferAttribute(cabLedPh, 1));
    const cabLed = new THREE.LineSegments(cabLedGeo, pontLedMat);
    cabLed.userData.noPick = true;
    g.add(cabLed);

    // Balise rouge clignotante au sommet du pylône
    const adoBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6), matRedBlink.clone());
    registerGlowMat(adoBeacon.material, 9.5, 1.2);
    adoBeacon.position.set(P.x, Y(114.8), P.z);
    adoBeacon.userData.phase = 0.8;
    g.add(adoBeacon);
    blinkingMeshes.push(adoBeacon);

    tagGroupMeshes(g, 'pont-ado', 'Pont Alassane-Ouattara', 114, pickableMeshes);
    // Ancré au tablier réel OSM dans bridgeAnchorGroup pour ne jamais se décoller du pont
    bridgeAnchorGroup.add(g);
    eraRecords.push({ obj: g, minEra: 2026, maxEra: 9999 });
  }

  // ---------- 1D. LA PYRAMIDE (Plateau — brutalisme moderniste + réhabilitation dorée 2030) ----------
  let pyramide2030Group = null;
  {
    const g = new THREE.Group();
    g.name = 'landmark-pyramide';
    const basePts = [
      [5.32267, -4.01637], [5.32212, -4.01614], [5.32204, -4.01618], [5.32203, -4.01647],
      [5.32207, -4.01668], [5.32221, -4.01671], [5.32240, -4.01658], [5.32266, -4.01641],
    ].map(([la, lo]) => { const p = LL(la, lo); return [p.x, p.z]; });
    const cx = basePts.reduce((s, p) => s + p[0], 0) / basePts.length;
    const cz = basePts.reduce((s, p) => s + p[1], 0) / basePts.length;
    const col = COL('#ddd1bc');
    const colAlt = COL('#cfc2aa');
    const dark = COL('#534b42');
    const M = new Mesher();

    // Socle colonnade brutaliste
    M.prism(basePts, 0, Y(4.2), COL('#c4b7a0'), 0.3, 2);
    const L = 15;
    for (let i = 0; i < L; i++) {
      const k = 1 - 0.82 * (i / L) ** 1.08;
      const r = basePts.map(q => [cx + (q[0] - cx) * k, cz + (q[1] - cz) * k]);
      const y0 = 4.2 + (58 * i) / L;
      const yMid = 4.2 + (58 * (i + 1)) / L - 1.1;
      const y1 = 4.2 + (58 * (i + 1)) / L;
      M.prism(r, Y(y0), Y(yMid), i % 2 ? col : colAlt, 0.4, 2, null, true, Y(64));
      const r2 = basePts.map(q => [cx + (q[0] - cx) * k * 0.94, cz + (q[1] - cz) * k * 0.94]);
      M.prism(r2, Y(yMid), Y(y1), dark, 0.4, 0, null, false, Y(64));
    }
    // Couronnement sommital
    const topRing = basePts.map(q => [cx + (q[0] - cx) * 0.16, cz + (q[1] - cz) * 0.16]);
    const tipRing = basePts.map(q => [cx + (q[0] - cx) * 0.04, cz + (q[1] - cz) * 0.04]);
    M.prism(topRing, Y(62.2), Y(66.5), COL('#e5dac4'), 0.4, 2, tipRing, true, Y(67));
    g.add(M.mesh(bmat));

    // Réhabilitation 2030 : éclairage doré chaleureux sur chaque terrasse + lanterne sommitale
    pyramide2030Group = new THREE.Group();
    pyramide2030Group.name = 'pyramide-2030-lights';
    const M2 = new Mesher();
    for (let i = 0; i < L; i += 2) {
      const k = 1 - 0.82 * (i / L) ** 1.08;
      const r = basePts.map(q => [cx + (q[0] - cx) * k * 1.01, cz + (q[1] - cz) * k * 1.01]);
      const yStrip = 4.2 + (58 * (i + 0.85)) / L;
      M2.prism(r, Y(yStrip - 0.45), Y(yStrip), COL('#ffbe55'), 0.5, 3, null, false, Y(64));
    }
    pyramide2030Group.add(M2.mesh(bmat));
    addStaticMesh(pyramide2030Group, new THREE.OctahedronGeometry(0.42, 0), matGoldAccent, new THREE.Vector3(cx, Y(67.2), cz), 0, null, false);
    g.add(pyramide2030Group);

    tagGroupMeshes(g, 'pyramide', 'La Pyramide', 66, pickableMeshes);
    landmarksGroup.add(g);
    eraRecords.push({ obj: g, minEra: 1990, maxEra: 9999 });
  }

  // ---------- 1E. STADES (FHB "Le Félicia" & Stade Olympique d'Ébimpé) ----------
  function buildStadiumGroup({ placeId, name, lat, lon, rot, a, b, hm, shell, seat, roof, isEbimpe, minEra }) {
    const g = new THREE.Group();
    g.name = `landmark-${placeId}`;
    const P = LL(lat, lon);
    const M = new Mesher();
    const N = 56;
    const white = COL(shell);
    const seatCol = COL(seat);
    const seatAlt = COL('#f7f2e8');
    const roofC = COL(roof);
    const ring = (ka, kb) => ngonRing(P, rot, 0, 0, a * ka, b * kb, N);

    // Gradins en terrasses rayés orange/blanc
    const steps = isEbimpe ? 6 : 5;
    for (let s = 0; s < steps; s++) {
      const k0 = 0.50 + (1 - 0.50) * (s / steps);
      const k1 = 0.50 + (1 - 0.50) * ((s + 1) / steps);
      const y1 = Y(hm * (0.16 + 0.84 * ((s + 1) / steps)));
      const outer = ring(k1, k1), inner = ring(k0, k0);
      const col = s === steps - 1 ? white : (s % 2 === 0 ? seatCol : seatAlt);
      for (let i = 0; i < N; i++) {
        const j = (i + 1) % N;
        M.prism([inner[i], inner[j], outer[j], outer[i]], 0, y1, col, 0.5, 2, null, true, y1, col);
      }
    }

    // Coque extérieure nervurée (arches monumentales pour Ébimpé, colonnade pour FHB)
    const ribCount = isEbimpe ? 32 : 24;
    const ribRing = ngonRing(P, rot, 0, 0, a * 1.03, b * 1.03, ribCount);
    for (let i = 0; i < ribCount; i++) {
      const rp = new THREE.Vector3(ribRing[i][0], 0, ribRing[i][1]);
      const ang = rot + (i / ribCount) * Math.PI * 2;
      M.prism(rectRing(rp, ang, 0, 0, isEbimpe ? 4.2 : 3.0, isEbimpe ? 3.2 : 2.4), 0, Y(hm * 1.15), white, 0.3, 2);
      if (isEbimpe) {
        // Uplighting architectural sur chaque arche extérieure la nuit
        M.prism(rectRing(rp, ang, 0.9, 0, 1.4, 2.2), Y(hm * 0.25), Y(hm * 0.98), COL('#ffca72'), 0.4, 3);
      }
    }

    // Auvent périphérique
    const o1 = ring(isEbimpe ? 1.09 : 1.06, isEbimpe ? 1.09 : 1.06);
    const o0 = ring(isEbimpe ? 0.66 : 0.72, isEbimpe ? 0.66 : 0.72);
    for (let i = 0; i < N; i++) {
      const j = (i + 1) % N;
      // Pour FHB, toit plus prononcé sur les tribunes latérales ; pour Ébimpé, anneau complet
      if (!isEbimpe && ((i > 10 && i < 18) || (i > 38 && i < 46))) continue;
      M.prism([o0[i], o0[j], o1[j], o1[i]], Y(hm * 1.11), Y(hm * 1.22), roofC, 0.5, 2);
    }

    // Anneau lumineux périphérique nocturne (Ébimpé)
    if (isEbimpe) {
      const glowOuter = ring(1.095, 1.095);
      const glowInner = ring(1.065, 1.065);
      for (let i = 0; i < N; i++) {
        const j = (i + 1) % N;
        M.prism([glowInner[i], glowInner[j], glowOuter[j], glowOuter[i]], Y(hm * 1.18), Y(hm * 1.25), COL('#ffd98a'), 0.5, 3);
      }
    }

    g.add(M.mesh(bmat));

    // Piste d'athlétisme rouge ocre (Ébimpé & FHB)
    const track = new THREE.Mesh(
      new THREE.RingGeometry((a * 0.38) / U, (a * 0.49) / U, 48).rotateX(-Math.PI / 2),
      new THREE.MeshLambertMaterial({ color: 0xb64b35, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 })
    );
    track.position.set(P.x, 0.08, P.z);
    track.scale.set(1, 1, b / a);
    track.rotation.y = rot;
    track.receiveShadow = true;
    track.matrixAutoUpdate = false;
    track.updateMatrix();
    g.add(track);

    // Pelouse texturée avec lignes FIFA
    const pitch = new THREE.Mesh(new THREE.PlaneGeometry(105 / U, 68 / U).rotateX(-Math.PI / 2), pitchMat);
    pitch.position.set(P.x, 0.14, P.z);
    pitch.rotation.y = rot + Math.PI / 2;
    pitch.receiveShadow = true;
    pitch.matrixAutoUpdate = false;
    pitch.updateMatrix();
    g.add(pitch);

    // 4 mâts projecteurs pour le Félicia (et projecteurs de couronne pour Ébimpé)
    if (!isEbimpe) {
      for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const q = loc(P, rot, sx * a * 0.84, sz * b * 0.84);
        const pPos = new THREE.Vector3(q[0], 0, q[1]);
        addStaticMesh(g, new THREE.CylinderGeometry(0.12, 0.24, Y(hm * 1.68), 6).translate(0, Y(hm * 0.84), 0), matDarkSteel, pPos, 0);
        const head = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.55, 0.22), matWarmFlood);
        head.position.set(q[0], Y(hm * 1.68), q[1]);
        head.lookAt(P.x, 0, P.z);
        head.updateMatrix();
        head.matrixAutoUpdate = false;
        g.add(head);
      }
    } else {
      for (let k = 0; k < 8; k++) {
        const ang = rot + (k / 8) * Math.PI * 2;
        const q = loc(P, rot, Math.cos((k / 8) * Math.PI * 2) * a * 0.72, Math.sin((k / 8) * Math.PI * 2) * b * 0.72);
        addStaticMesh(g, new THREE.SphereGeometry(0.42, 8, 6), matWarmFlood, new THREE.Vector3(q[0], Y(hm * 1.14), q[1]), ang, null, false);
      }
    }

    tagGroupMeshes(g, placeId, name, hm * 1.3, pickableMeshes);
    landmarksGroup.add(g);
    eraRecords.push({ obj: g, minEra, maxEra: 9999 });
  }

  buildStadiumGroup({
    placeId: 'stade-fhb',
    name: 'Stade Félix-Houphouët-Boigny',
    lat: 5.32828, lon: -4.01837, rot: 0.0, a: 122, b: 138, hm: 26,
    shell: '#f3f0e8', seat: '#f08a2a', roof: '#faf8f3', isEbimpe: false, minEra: 1960,
  });
  buildStadiumGroup({
    placeId: 'ebimpe',
    name: "Stade Olympique d'Ébimpé",
    lat: 5.48081, lon: -4.07439, rot: 0.25, a: 152, b: 174, hm: 46,
    shell: '#f7f5ef', seat: '#f08a2a', roof: '#ffffff', isEbimpe: true, minEra: 2026,
  });

  // ---------- 1F. SOFITEL HÔTEL IVOIRE & PALAIS DES CONGRÈS ----------
  {
    const g = new THREE.Group();
    g.name = 'landmark-ivoire';
    const P = LL(5.32680, -4.00573);
    const M = new Mesher();

    // Tour emblématique facettée blanche (84m + couronnement 94m)
    M.prism(ngonRing(P, 0.2, 0, 0, 24.5, 13.5, 6), 0, Y(84), COL('#f3efe6'), 0.62, 0, null, true, Y(92));
    // Bandeaux horizontaux de balcons
    for (let h = 14; h < 80; h += 12) {
      M.prism(ngonRing(P, 0.2, 0, 0, 25.2, 14.1, 6), Y(h), Y(h + 1.1), COL('#fbf9f4'), 0.2, 2, null, false);
    }
    M.prism(ngonRing(P, 0.2, 0, 0, 12.5, 7.2, 6), Y(84), Y(92), COL('#dcd6ca'), 0.3, 2);
    M.prism(ngonRing(P, 0.2, 0, 0, 13.0, 7.6, 6), Y(91), Y(93), COL('#ffcf78'), 0.3, 3);

    // Aile podium basse + Palais des Congrès au sud-ouest face à la lagune
    M.prism(rectRing(P, 0.2, -28, 12, 34, 24), 0, Y(14), COL('#ede8dd'), 0.4, 0, null, true, Y(14));
    M.prism(ngonRing(P, 0.2, -34, 26, 18, 14, 14), 0, Y(16), COL('#f6f3ec'), 0.3, 2, ngonRing(P, 0.2, -34, 26, 14, 11, 14), true, Y(18));
    // Terrasse piscine côté lagune
    M.prism(rectRing(P, 0.2, -6, 26, 38, 22), 0, Y(2.2), COL('#e9dfc9'), 0.2, 2);
    g.add(M.mesh(bmat));

    // Piscine turquoise lumineuse face à la lagune
    const poolCenter = loc(P, 0.2, -6, 26);
    const pool = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.14, 1.3), matPoolWater);
    pool.position.set(poolCenter[0], Y(2.35), poolCenter[1]);
    pool.rotation.y = 0.2;
    pool.updateMatrix();
    pool.matrixAutoUpdate = false;
    g.add(pool);

    tagGroupMeshes(g, 'ivoire', 'Sofitel Hôtel Ivoire', 94, pickableMeshes);
    landmarksGroup.add(g);
    eraRecords.push({ obj: g, minEra: 1990, maxEra: 9999 });
  }

  // ---------- 1G. GRANDE MOSQUÉE DU PLATEAU & GRANDE MOSQUÉE DE LA RIVIERA GOLF ----------
  function buildMosqueGroup({ placeId, name, lat, lon, domeColor, accentColor, twinMinarets, minEra }) {
    const g = new THREE.Group();
    g.name = `landmark-${placeId}`;
    const P = LL(lat, lon);
    const M = new Mesher();

    // Salle de prière & tambour
    if (twinMinarets) {
      // Grande Mosquée de la Riviera Golf (complexe monumental blanc & émeraude)
      M.prism(rectRing(P, 0.15, 0, 0, 56, 48), 0, Y(2.2), COL('#eae4d7'), 0.2, 2);
      M.prism(rectRing(P, 0.15, 0, 0, 40, 36), Y(2.2), Y(15), COL('#f6f4ee'), 0.3, 2);
      M.prism(ngonRing(P, 0.15, 0, 0, 14, 14, 16), Y(15), Y(20), COL('#f2eee5'), 0.3, 2);
      M.prism(ngonRing(P, 0.15, 0, 0, 14.3, 14.3, 16), Y(18.5), Y(19.7), COL('#ffd478'), 0.3, 3);
    } else {
      // Mosquée Salam du Plateau (tambour octogonal sur le socle OSM)
      M.prism(ngonRing(P, 0, 0, 0, 15.5, 15.5, 12), Y(11.5), Y(15), COL('#f5f1e8'), 0.3, 2);
      M.prism(ngonRing(P, 0, 0, 0, 15.8, 15.8, 12), Y(14.0), Y(14.9), COL('#ffd478'), 0.3, 3);
    }

    const domeMat = new THREE.MeshLambertMaterial({ color: domeColor });
    const mainDomeY = twinMinarets ? Y(19.8) : Y(14.6);
    const domeR = twinMinarets ? 1.38 : 1.52;
    addStaticMesh(
      g,
      new THREE.SphereGeometry(domeR, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2),
      domeMat,
      new THREE.Vector3(P.x, mainDomeY, P.z),
      0,
      new THREE.Vector3(1, 1.22, 1)
    );
    // Finial doré & croissant au sommet de la coupole
    const finialY = mainDomeY + domeR * 1.22;
    addStaticMesh(g, new THREE.CylinderGeometry(0.05, 0.08, 0.55, 6), matGoldAccent, new THREE.Vector3(P.x, finialY + 0.25, P.z), 0, null, false);
    addStaticMesh(g, new THREE.TorusGeometry(0.22, 0.055, 6, 14, Math.PI * 1.45), matGoldAccent, new THREE.Vector3(P.x, finialY + 0.62, P.z), 0.3, null, false);

    // 4 coupoles satellites aux angles
    const satOff = twinMinarets ? 15 : 13;
    const satY = twinMinarets ? Y(15) : Y(13.2);
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const q = loc(P, twinMinarets ? 0.15 : 0, sx * satOff, sz * satOff);
      addStaticMesh(
        g,
        new THREE.SphereGeometry(0.55, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2),
        domeMat,
        new THREE.Vector3(q[0], satY, q[1]),
        0,
        new THREE.Vector3(1, 1.15, 1)
      );
    }

    // Minaret(s) élancé(s) avec galerie lumineuse & flèche conique + croissant
    const minarets = twinMinarets ? [[-24, -20], [24, -20]] : [[26, -14]];
    const minH = twinMinarets ? 52 : 46;
    for (const [mxOff, mzOff] of minarets) {
      const rot = twinMinarets ? 0.15 : 0;
      M.prism(ngonRing(P, rot, mxOff, mzOff, 2.7, 2.7, 8), 0, Y(minH), COL('#f6f3ec'), 0.5, 2, ngonRing(P, rot, mxOff, mzOff, 1.65, 1.65, 8));
      // Galerie lumineuse
      M.prism(ngonRing(P, rot, mxOff, mzOff, 2.9, 2.9, 8), Y(minH - 6), Y(minH - 4.2), COL('#ffd980'), 0.4, 3);
      // Flèche colorée
      M.prism(ngonRing(P, rot, mxOff, mzOff, 2.2, 2.2, 8), Y(minH), Y(minH + 9.5), COL(accentColor), 0.5, 2, ngonRing(P, rot, mxOff, mzOff, 0.22, 0.22, 8));
      const mp = loc(P, rot, mxOff, mzOff);
      addStaticMesh(g, new THREE.TorusGeometry(0.18, 0.045, 6, 12, Math.PI * 1.45), matGoldAccent, new THREE.Vector3(mp[0], Y(minH + 10.6), mp[1]), 0.4, null, false);
      addStaticMesh(g, new THREE.SphereGeometry(0.2, 8, 6), matWarmUplight, new THREE.Vector3(mp[0], Y(minH - 4), mp[1]), 0, null, false);
    }

    g.add(M.mesh(bmat));
    tagGroupMeshes(g, placeId, name, minH + 10, pickableMeshes);
    landmarksGroup.add(g);
    eraRecords.push({ obj: g, minEra, maxEra: 9999 });
  }

  buildMosqueGroup({
    placeId: 'mosquee',
    name: 'Grande Mosquée du Plateau',
    lat: 5.31944, lon: -4.01574,
    domeColor: 0x2a7cd0, accentColor: '#2a7cd0', twinMinarets: false, minEra: 1990,
  });
  buildMosqueGroup({
    placeId: 'mosquee-riviera',
    name: 'Grande Mosquée de la Riviera Golf',
    lat: 5.3340, lon: -3.9775,
    domeColor: 0x1ea38d, accentColor: '#1ea38d', twinMinarets: true, minEra: 1990,
  });

  // ---------- 1H. NOUVEAU — PALAIS DE LA CULTURE DE TREICHVILLE ----------
  {
    const g = new THREE.Group();
    g.name = 'landmark-culture';
    const P = LL(5.31226, -4.01192);
    const rot = -0.18;
    const M = new Mesher();

    // Esplanade & promenade lagunaire face au Plateau
    M.prism(rectRing(P, rot, 0, -4, 118, 72), 0, Y(2.2), COL('#e7dfd1'), 0.2, 2);
    // Corps principal vitré du foyer culturel
    M.prism(rectRing(P, rot, 0, 2, 88, 42), Y(2.2), Y(14.5), COL('#d7c8b4'), 0.45, 1);
    // Bandeau lumineux de promenade côté lagune
    M.prism(rectRing(P, rot, 0, -37, 114, 3.2), Y(2.2), Y(3.2), COL('#ffae42'), 0.3, 3);
    g.add(M.mesh(bmat));

    // 3 coques de toiture courbes sculpturales emblématiques
    const shellMat = new THREE.MeshLambertMaterial({ color: 0xf5f1e8, side: THREE.DoubleSide });
    const ribAccent = new THREE.MeshLambertMaterial({ color: 0xd96b27 });
    const shells = [
      { ox: -28, oz: 2, rx: 1.55, ry: 1.35, len: 3.8 },
      { ox: 0, oz: 0, rx: 2.15, ry: 1.85, len: 4.5 },
      { ox: 28, oz: 2, rx: 1.55, ry: 1.35, len: 3.8 },
    ];
    for (const sh of shells) {
      const q = loc(P, rot, sh.ox, sh.oz);
      const cyl = new THREE.CylinderGeometry(sh.rx, sh.rx * 1.06, sh.len, 18, 1, false, -Math.PI * 0.48, Math.PI * 0.96);
      cyl.rotateZ(Math.PI / 2);
      cyl.rotateY(Math.PI / 2);
      addStaticMesh(g, cyl, shellMat, new THREE.Vector3(q[0], Y(11.5), q[1]), rot, new THREE.Vector3(1, sh.ry / sh.rx, 1));
      // Nervure terracotta sur la voûte
      const arch = new THREE.TorusGeometry(sh.rx * 1.01, 0.08, 6, 18, Math.PI * 0.96);
      arch.rotateZ(-Math.PI * 0.0);
      addStaticMesh(g, arch, ribAccent, new THREE.Vector3(q[0], Y(11.5), q[1]), rot, new THREE.Vector3(1, sh.ry / sh.rx, 1), false);
    }

    // Lampadaires chauds le long de la promenade lagunaire
    for (let k = -4; k <= 4; k++) {
      const lp = loc(P, rot, k * 12, -34);
      addStaticMesh(g, new THREE.SphereGeometry(0.16, 6, 5), matWarmUplight, new THREE.Vector3(lp[0], Y(5.2), lp[1]), 0, null, false);
    }

    tagGroupMeshes(g, 'culture', 'Palais de la Culture', 28, pickableMeshes);
    landmarksGroup.add(g);
    eraRecords.push({ obj: g, minEra: 1990, maxEra: 9999 });
  }

  // ---------- 1I. NOUVEAU — PALAIS PRÉSIDENTIEL (Plateau) ----------
  {
    const g = new THREE.Group();
    g.name = 'landmark-palais';
    const P = LL(5.31832, -4.02150);
    const rot = 0.08;
    const M = new Mesher();

    // Terrasses et jardins géométriques à la française surplombant la lagune
    M.prism(rectRing(P, rot, 0, 14, 126, 114), 0, Y(1.4), COL('#e9e2d2'), 0.2, 2);
    // 4 parterres verts symétriques
    for (const [gx, gz] of [[-32, 34], [32, 34], [-32, -10], [32, -10]]) {
      M.prism(rectRing(P, rot, gx, gz, 42, 30), Y(1.4), Y(2.0), COL('#3d8546'), 0.3, 2);
    }
    // Pavillon présidentiel principal blanc monumental
    M.prism(rectRing(P, rot, 0, -14, 76, 34), Y(1.4), Y(21), COL('#f7f4ed'), 0.4, 0, null, true, Y(24));
    // Ailes latérales symétriques
    M.prism(rectRing(P, rot, -44, -2, 18, 42), Y(1.4), Y(15), COL('#f2eee5'), 0.4, 0, null, true, Y(16));
    M.prism(rectRing(P, rot, 44, -2, 18, 42), Y(1.4), Y(15), COL('#f2eee5'), 0.4, 0, null, true, Y(16));
    // Fronton / corniche solennelle + attique doré
    M.prism(rectRing(P, rot, 0, -14, 79, 36.5), Y(20.5), Y(22.6), COL('#fbf9f4'), 0.2, 2);
    M.prism(rectRing(P, rot, 0, -14, 34, 18), Y(22.6), Y(26.5), COL('#f4efe4'), 0.2, 2);
    M.prism(rectRing(P, rot, 0, 4, 24, 12), Y(1.4), Y(19.5), COL('#f8f5ee'), 0.2, 2); // Portique central
    // Bandeaux chauds d'éclairage de façade
    M.prism(rectRing(P, rot, 0, -14, 77, 35.2), Y(21.0), Y(21.7), COL('#ffe09c'), 0.3, 3);
    g.add(M.mesh(bmat));

    // Colonnade monumentale (10 colonnes blanches sur la façade sud)
    const colGeo = new THREE.CylinderGeometry(0.11, 0.13, Y(18), 8).translate(0, Y(9), 0);
    for (let k = -4; k <= 4; k++) {
      const q = loc(P, rot, k * 8.2, 3.8);
      addStaticMesh(g, colGeo, matWhiteStone, new THREE.Vector3(q[0], Y(1.4), q[1]), rot);
    }

    // Bassin fontaine circulaire au centre des jardins
    const fPos = loc(P, rot, 0, 34);
    addStaticMesh(g, new THREE.CylinderGeometry(1.15, 1.25, Y(1.4), 20), matCreamStone, new THREE.Vector3(fPos[0], Y(1.9), fPos[1]), 0, null, false);
    addStaticMesh(g, new THREE.CylinderGeometry(0.95, 0.95, Y(0.35), 20), matPoolWater, new THREE.Vector3(fPos[0], Y(2.55), fPos[1]), 0, null, false);

    tagGroupMeshes(g, 'palais', 'Palais Présidentiel', 28, pickableMeshes);
    landmarksGroup.add(g);
    eraRecords.push({ obj: g, minEra: 1960, maxEra: 9999 });
  }

  // ---------- 1J. NOUVEAU — AÉROPORT INTERNATIONAL FHB (Terminal + Tour ATC + Feux de piste animés!) ----------
  let atcRadarDish = null;
  let runwayLightsMat = null;
  {
    const g = new THREE.Group();
    g.name = 'landmark-aeroport';
    const P = LL(5.2585, -3.9300);

    // Angle exact de la piste réelle OSM 03/21
    const rwList = (G.land && G.land.runway ? G.land.runway : []).map(r => dec(r.p)).sort((a, b) => b.length - a.length);
    let rwAng = 1.18;
    let rwA = null, rwB = null;
    if (rwList.length && rwList[0].length >= 4) {
      const r0 = rwList[0];
      rwA = new THREE.Vector3(mx(r0[0]), 0, mz(r0[1]));
      rwB = new THREE.Vector3(mx(r0[r0.length - 2]), 0, mz(r0[r0.length - 1]));
      rwAng = Math.atan2(-(rwB.z - rwA.z), rwB.x - rwA.x);
    }

    const M = new Mesher();
    // Aérogare moderne (hall vitré + ailes d'embarquement) alignée sur la piste
    M.prism(rectRing(P, rwAng, 0, 0, 154, 44), 0, Y(13.5), COL('#d3dfe8'), 0.5, 1, null, true, Y(15));
    M.prism(rectRing(P, rwAng, -92, 6, 46, 22), 0, Y(10.5), COL('#cfdbe4'), 0.4, 1);
    M.prism(rectRing(P, rwAng, 92, 6, 46, 22), 0, Y(10.5), COL('#cfdbe4'), 0.4, 1);
    // Grande toiture aérodynamique en porte-à-faux
    M.prism(rectRing(P, rwAng, 0, 0, 168, 54), Y(13.5), Y(15.6), COL('#f2f4f7'), 0.3, 2, rectRing(P, rwAng, 0, 0, 152, 42), true, Y(16));
    M.prism(rectRing(P, rwAng, 0, -24, 156, 3.2), Y(13.0), Y(14.0), COL('#56ccf2'), 0.3, 3);

    // 5 passerelles télescopiques vers le tarmac (côté piste : lz > 0)
    for (let k = -2; k <= 2; k++) {
      M.prism(rectRing(P, rwAng, k * 28, 34, 4.2, 26), Y(4.2), Y(7.4), COL('#e5e9ee'), 0.3, 2);
      M.prism(rectRing(P, rwAng, k * 28, 45, 5.2, 5.2), 0, Y(4.2), COL('#88929b'), 0.3, 2);
    }

    // Tour de contrôle ATC (46 m) au nord-ouest du terminal
    const atcC = loc(P, rwAng, 118, -18);
    const atcP = new THREE.Vector3(atcC[0], 0, atcC[1]);
    M.prism(ngonRing(atcP, 0, 0, 0, 5.2, 5.2, 8), 0, Y(32), COL('#eae6dc'), 0.3, 2, ngonRing(atcP, 0, 0, 0, 3.6, 3.6, 8));
    M.prism(ngonRing(atcP, 0, 0, 0, 3.8, 3.8, 8), Y(32), Y(36), COL('#ced5dc'), 0.3, 2, ngonRing(atcP, 0, 0, 0, 6.8, 6.8, 8));
    // Vigie panoramique vitrée émeraude/cyan
    M.prism(ngonRing(atcP, 0, 0, 0, 6.8, 6.8, 8), Y(36), Y(42.5), COL('#3d9ca8'), 0.6, 1, ngonRing(atcP, 0, 0, 0, 7.6, 7.6, 8));
    M.prism(ngonRing(atcP, 0, 0, 0, 7.8, 7.8, 8), Y(42.5), Y(44.5), COL('#f3f5f7'), 0.2, 2, ngonRing(atcP, 0, 0, 0, 4.5, 4.5, 8));
    g.add(M.mesh(bmat));

    // Antenne radar rotative au sommet de la tour ATC
    atcRadarDish = new THREE.Group();
    atcRadarDish.position.set(atcP.x, Y(45.6), atcP.z);
    const radMast = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.45, 6), matDarkSteel);
    const radBar = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.22, 0.14), matWhiteStone);
    radBar.position.y = 0.25;
    const radLed = new THREE.Mesh(new THREE.SphereGeometry(0.11, 6, 5), matRedBlink);
    radLed.position.y = 0.52;
    atcRadarDish.add(radMast, radBar, radLed);
    g.add(atcRadarDish);

    // Feux de piste & rampe d'approche animés (ALSF-2 + feux de bord & seuil) le long de la piste réelle OSM
    if (rwA && rwB) {
      const rwDir = new THREE.Vector3().subVectors(rwB, rwA);
      const rwLen = rwDir.length();
      rwDir.normalize();
      const rwPerp = new THREE.Vector3(-rwDir.z, 0, rwDir.x);

      const lPos = [], lCol = [], lPhase = [];
      const pushLight = (vx, vy, vz, r, gr, b, ph) => {
        lPos.push(vx, vy, vz);
        lCol.push(r, gr, b);
        lPhase.push(ph);
      };

      // Feux de bord de piste (tous les ~55 m)
      const edgeSteps = 54;
      const halfRw = 2.6;
      for (let i = 0; i <= edgeSteps; i++) {
        const t = i / edgeSteps;
        const base = rwA.clone().addScaledVector(rwDir, t * rwLen);
        const isEndZone = t < 0.15 || t > 0.85;
        const cr = 1.0, cg = isEndZone ? 0.72 : 0.95, cb = isEndZone ? 0.25 : 0.82;
        for (const s of [-1, 1]) {
          pushLight(base.x + rwPerp.x * halfRw * s, 0.22, base.z + rwPerp.z * halfRw * s, cr, cg, cb, -1.0);
        }
      }
      // Feux de seuil (vert émeraude côté approche sud, rouge extrémité nord)
      for (let k = -3; k <= 3; k++) {
        const off = k * 0.72;
        pushLight(rwA.x + rwPerp.x * off, 0.24, rwA.z + rwPerp.z * off, 0.12, 1.0, 0.45, -1.0);
        pushLight(rwB.x + rwPerp.x * off, 0.24, rwB.z + rwPerp.z * off, 1.0, 0.18, 0.15, -1.0);
      }
      // Rampe d'approche pulsée séquentielle ("rabbit lights") sur 650 m avant le seuil sud
      for (let k = 1; k <= 16; k++) {
        const dist = k * 4.0;
        const pt = rwA.clone().addScaledVector(rwDir, -dist);
        // Phase décroissante vers la piste pour que l'onde lumineuse coure vers le seuil !
        pushLight(pt.x, 0.26, pt.z, 0.92, 0.97, 1.0, (16 - k) / 16);
      }

      const lGeo = new THREE.BufferGeometry();
      lGeo.setAttribute('position', new THREE.Float32BufferAttribute(lPos, 3));
      lGeo.setAttribute('aColor', new THREE.Float32BufferAttribute(lCol, 3));
      lGeo.setAttribute('aPhase', new THREE.Float32BufferAttribute(lPhase, 1));

      runwayLightsMat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uTime: SH.uTime,
          uNight: SH.uNight,
          uRain: SH.uRain,
          uPx: { value: Math.min(typeof window !== 'undefined' ? (window.devicePixelRatio || 1) : 1, 2) },
        },
        vertexShader: `
          attribute vec3 aColor;
          attribute float aPhase;
          varying vec3 vColor;
          varying float vIntensity;
          uniform float uTime, uNight, uRain, uPx;
          void main() {
            vColor = aColor;
            float env = clamp(max(uNight, uRain * 0.78), 0.12, 1.0);
            float pulse = 1.0;
            if (aPhase >= 0.0) {
              float wave = clamp(fract(uTime * 1.15 - aPhase), 0.0, 1.0);
              pulse = 0.25 + 2.6 * exp(-wave * 11.0);
            } else {
              pulse = 0.85 + 0.15 * sin(uTime * 2.0 + position.x);
            }
            vIntensity = clamp(env * pulse, 0.0, 3.0);
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            gl_Position = projectionMatrix * mv;
            float baseSz = aPhase >= 0.0 ? 280.0 : 185.0;
            gl_PointSize = clamp(uPx * baseSz * (0.55 + 0.55 * env) / max(-mv.z, 1.0), 2.0, 12.0);
          }
        `,
        fragmentShader: `
          varying vec3 vColor;
          varying float vIntensity;
          void main() {
            float d = length(gl_PointCoord - 0.5);
            float core = smoothstep(0.5, 0.04, d);
            vec3 outCol = clamp(vColor * (1.7 + vIntensity * 1.8), vec3(0.0), vec3(10.0));
            gl_FragColor = vec4(outCol, clamp(core * clamp(vIntensity, 0.0, 1.0), 0.0, 1.0));
          }
        `,
      });
      const rwPoints = new THREE.Points(lGeo, runwayLightsMat);
      rwPoints.frustumCulled = false;
      rwPoints.renderOrder = 7;
      rwPoints.userData.noPick = true;
      g.add(rwPoints);
    }

    tagGroupMeshes(g, 'aeroport', 'Aéroport International FHB', 46, pickableMeshes);
    landmarksGroup.add(g);
    eraRecords.push({ obj: g, minEra: 1960, maxEra: 9999 });
  }

  // ---------- 1K. NOUVEAU — PHARE DE PORT-BOUËT (Tour rayée rouge/blanc + faisceau volumétrique rotatif!) ----------
  let lighthousePivot = null;
  let lighthouseBeamMat = null;
  {
    const g = new THREE.Group();
    g.name = 'landmark-phare';
    const P = LL(5.25036, -4.00187);
    const M = new Mesher();

    // Maison du gardien & socle côtier
    M.prism(rectRing(P, 0.15, -5.5, 0, 12, 9), 0, Y(5.2), COL('#f3efe6'), 0.3, 2);
    M.prism(ngonRing(P, 0, 0, 0, 4.8, 4.8, 12), 0, Y(3.5), COL('#d9d2c5'), 0.2, 2);
    g.add(M.mesh(bmat));

    // Tour du phare rayée blanc et rouge (32m)
    const towerMat = new THREE.MeshLambertMaterial({ map: lighthouseTex });
    addStaticMesh(
      g,
      new THREE.CylinderGeometry(0.22, 0.36, Y(28), 16).translate(0, Y(14), 0),
      towerMat,
      new THREE.Vector3(P.x, Y(3.2), P.z)
    );
    // Galerie & coupole de la lanterne
    addStaticMesh(g, new THREE.CylinderGeometry(0.36, 0.34, Y(1.2), 16), matDarkSteel, new THREE.Vector3(P.x, Y(31.4), P.z));
    addStaticMesh(g, new THREE.SphereGeometry(0.26, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0xc83228 }), new THREE.Vector3(P.x, Y(34.6), P.z));

    // Optique de Fresnel lumineuse
    const lanternCore = new THREE.Mesh(new THREE.SphereGeometry(0.34, 12, 10), emissiveMat(0xfff6d4, 0xffe484, 9.5, 0.8));
    lanternCore.position.set(P.x, Y(33.2), P.z);
    g.add(lanternCore);

    // Faisceau volumétrique rotatif balayant le littoral atlantique
    lighthouseBeamMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: {
        uNight: SH.uNight,
        uRain: SH.uRain,
      },
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vNormal;
        varying vec3 vViewPos;
        void main() {
          vUv = uv;
          vec3 n = normalMatrix * normal;
          vNormal = length(n) > 1e-4 ? normalize(n) : vec3(0.0, 1.0, 0.0);
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vViewPos = -mv.xyz;
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform float uNight, uRain;
        varying vec2 vUv;
        varying vec3 vNormal;
        varying vec3 vViewPos;
        void main() {
          float uvY = clamp(vUv.y, 0.0, 1.0);
          float axial = pow(max(uvY, 1e-4), 1.75) * smoothstep(0.0, 0.14, 1.0 - uvY);
          vec3 nDir = length(vNormal) > 1e-4 ? normalize(vNormal) : vec3(0.0, 1.0, 0.0);
          vec3 vDir = length(vViewPos) > 1e-4 ? normalize(vViewPos) : vec3(0.0, 0.0, 1.0);
          float ndv = max(abs(dot(nDir, vDir)), 1e-4);
          float edge = pow(ndv, 1.35);
          float vis = smoothstep(0.06, 0.72, max(uNight, uRain * 0.65));
          vec3 col = clamp(mix(vec3(1.0, 0.86, 0.45), vec3(1.0, 0.98, 0.86), uvY) * 1.45, vec3(0.0), vec3(8.0));
          gl_FragColor = vec4(col, clamp(axial * edge * vis * 0.48, 0.0, 0.95));
        }
      `,
    });

    lighthousePivot = new THREE.Group();
    lighthousePivot.position.set(P.x, Y(33.2), P.z);
    // Double faisceau opposé (primaire long 460 m, secondaire 320 m)
    const cone1Geo = new THREE.ConeGeometry(4.4, 46, 20, 1, true);
    cone1Geo.translate(0, -23, 0);
    cone1Geo.rotateZ(Math.PI / 2);
    const beam1 = new THREE.Mesh(cone1Geo, lighthouseBeamMat);
    beam1.rotation.z = -0.055; // légère plongée vers l'océan
    beam1.renderOrder = 7;
    beam1.userData.noPick = true;

    const cone2Geo = new THREE.ConeGeometry(3.2, 32, 16, 1, true);
    cone2Geo.translate(0, -16, 0);
    cone2Geo.rotateZ(-Math.PI / 2);
    const beam2 = new THREE.Mesh(cone2Geo, lighthouseBeamMat);
    beam2.rotation.z = 0.055;
    beam2.renderOrder = 7;
    beam2.userData.noPick = true;

    lighthousePivot.add(beam1, beam2);
    g.add(lighthousePivot);

    tagGroupMeshes(g, 'phare-portbouet', 'Phare de Port-Bouët', 35, pickableMeshes);
    landmarksGroup.add(g);
    eraRecords.push({ obj: g, minEra: 1960, maxEra: 9999 });
  }

  // ---------- 1L. PORT AUTONOME D'ABIDJAN & TERMINAL TC2 (Portiques animés + Conteneurs + Cuves) ----------
  {
    const portBaseGroup = new THREE.Group();
    portBaseGroup.name = 'landmark-port-base';
    const portTc2Group = new THREE.Group();
    portTc2Group.name = 'landmark-port-tc2-cranes';

    const steel = COL('#e25224');
    const whiteCrane = COL('#f0ede6');
    const dark = COL('#333d48');
    const Mc = new Mesher();

    // Portiques réels OSM + compléments le long du quai TC2
    const cranes = (G.cranes || []).slice();
    for (let k = 0; k < 6; k++) cranes.push([14047, 7700 + k * 95, 0, 1]);
    const seen = [];
    const trolleyGeo = new THREE.BoxGeometry(0.65, 0.34, 0.45);
    const containerCarryGeo = new THREE.BoxGeometry(1.15, 0.32, 0.36);
    const carryColors = [0xd44b2c, 0x266bb3, 0xe8a528, 0x2e8f57];

    cranes.forEach((c, idx) => {
      if (seen.some(s => Math.hypot(s[0] - c[0], s[1] - c[1]) < 45)) return;
      seen.push(c);
      const P = new THREE.Vector3(mx(c[0]), 0, mz(c[1]));
      const a = c[0] > 13500 && c[1] < 9000 ? 0 : (c[2] || 0);
      const isModern = c[1] < 9000;
      const bodyCol = isModern ? steel : whiteCrane;

      for (const [lx, lz] of [[-9, -11], [9, -11], [-9, 11], [9, 11]]) {
        Mc.prism(rectRing(P, a, lx, lz, 1.7, 1.7), 0, Y(43), bodyCol, 0.5, 2);
      }
      Mc.prism(rectRing(P, a, 0, 0, 22, 26), Y(42), Y(46), bodyCol, 0.5, 2);
      Mc.prism(rectRing(P, a, -22, 0, 96, 3.6), Y(46), Y(49.2), bodyCol, 0.5, 2);
      Mc.prism(rectRing(P, a, 0, 0, 3.2, 3.2), Y(49), Y(69), bodyCol, 0.5, 2, rectRing(P, a, 0, 0, 1.1, 1.1));
      Mc.prism(rectRing(P, a, -6, 0, 7.5, 5.2), Y(49), Y(54.5), dark, 0.5, 2);

      // Haubans de flèche + projecteur de quai + feu rouge obstacle
      const topA = loc(P, a, 0, 0);
      const tip1 = loc(P, a, -66, 0);
      const tip2 = loc(P, a, 22, 0);
      makeLineSegments([
        topA[0], Y(68), topA[1], tip1[0], Y(49), tip1[1],
        topA[0], Y(68), topA[1], tip2[0], Y(49), tip2[1],
      ], 0x222830, 0.85, portTc2Group);

      addStaticMesh(portTc2Group, new THREE.SphereGeometry(0.14, 6, 5), matRedBlink, new THREE.Vector3(topA[0], Y(70), topA[1]), 0, null, false);
      const floodPos = loc(P, a, -12, 0);
      addStaticMesh(portTc2Group, new THREE.SphereGeometry(0.18, 6, 5), matWarmFlood, new THREE.Vector3(floodPos[0], Y(45.5), floodPos[1]), 0, null, false);

      // Chariot mobile animé sous la flèche du portique !
      const trolley = new THREE.Group();
      const box = new THREE.Mesh(trolleyGeo, matDarkSteel);
      const spreader = new THREE.Mesh(
        containerCarryGeo,
        new THREE.MeshLambertMaterial({ color: carryColors[idx % carryColors.length] })
      );
      spreader.position.y = -Y(14);
      trolley.add(box, spreader);
      trolley.rotation.y = a;
      portTc2Group.add(trolley);
      animatedCranes.push({
        trolley,
        spreader,
        P,
        a,
        speed: 0.28 + hash(idx, 17) * 0.24,
        phase: hash(idx, 23) * Math.PI * 2,
      });
    });

    if (Mc.p.length) portTc2Group.add(Mc.mesh(bmat));

    // Piles de conteneurs réalistes (terres sèches vérifiées)
    const Mcont = new Mesher();
    const cc = ['#c8472e', '#2466ab', '#e5a12e', '#2f8a52', '#7d8590', '#b23445', '#1d4b76', '#d86e2a'].map(COL);
    for (let i = 0; i < 560; i++) {
      const r1 = hash(i, 91), r2 = hash(i, 92), r3 = hash(i, 93);
      const cxm = 14110 + ((r1 * 9) | 0) * 22;
      const cym = 7690 + ((r2 * 30) | 0) * 16.5;
      if (
        checkWater(cxm, cym) || checkWater(cxm + 14, cym) || checkWater(cxm - 14, cym) ||
        checkWater(cxm, cym + 14) || checkWater(cxm, cym - 14)
      ) continue;
      const P = new THREE.Vector3(mx(cxm), 0, mz(cym));
      const lv = 1 + ((r3 * 4) | 0);
      Mcont.prism(rectRing(P, 0, 0, 0, 12.2, 2.5 * 4.4), 0, Y(2.6 * lv), cc[(hash(i, 94) * cc.length) | 0], 0.5, 2);
    }
    if (Mcont.p.length) portBaseGroup.add(Mcont.mesh(bmat));

    // Cuves industrielles (Vridi / SIR) en InstancedMesh
    if (G.tanks && G.tanks.length) {
      const tm = new THREE.MeshLambertMaterial({ color: 0xeae6de });
      const tg = new THREE.CylinderGeometry(1, 1, 1, 18).translate(0, 0.5, 0);
      const tk = new THREE.InstancedMesh(tg, tm, G.tanks.length);
      const o = new THREE.Object3D();
      G.tanks.forEach((t, i) => {
        o.position.set(mx(t[0]), 0, mz(t[1]));
        o.scale.set(t[2] / U, Y(t[3] ? 28 : Math.min(18, 6 + t[2] * 0.5)), t[2] / U);
        o.rotation.set(0, 0, 0);
        o.updateMatrix();
        tk.setMatrixAt(i, o.matrix);
      });
      tk.castShadow = tk.receiveShadow = true;
      tk.matrixAutoUpdate = false;
      tk.computeBoundingSphere();
      portBaseGroup.add(tk);
    }

    // Mâts projecteurs industriels le long du parc à conteneurs
    for (let k = 0; k < 6; k++) {
      const lp = new THREE.Vector3(mx(14180), 0, mz(7740 + k * 90));
      addStaticMesh(portBaseGroup, new THREE.CylinderGeometry(0.08, 0.14, Y(32), 6).translate(0, Y(16), 0), matDarkSteel, lp);
      addStaticMesh(portBaseGroup, new THREE.SphereGeometry(0.24, 6, 5), matWarmFlood, new THREE.Vector3(lp.x, Y(32.5), lp.z), 0, null, false);
    }

    tagGroupMeshes(portBaseGroup, 'port', "Port Autonome d'Abidjan", 40, pickableMeshes);
    tagGroupMeshes(portTc2Group, 'terminal', 'Terminaux à conteneurs TC2', 70, pickableMeshes);
    landmarksGroup.add(portBaseGroup, portTc2Group);
    eraRecords.push({ obj: portBaseGroup, minEra: 1960, maxEra: 9999 });
    eraRecords.push({ obj: portTc2Group, minEra: 2026, maxEra: 9999 });
  }

  // ============================================================
  // 1M. STRUCTURES VISION ABIDJAN 2030 (visibles uniquement en Ère 2030, animation d'apparition douce!)
  // ============================================================
  const vision2030Root = new THREE.Group();
  vision2030Root.name = 'abidjan-vision-2030';
  landmarksGroup.add(vision2030Root);

  // --- 2030 A : Marina & Promenade de la Baie de Cocody ---
  {
    const g = new THREE.Group();
    g.name = 'vision2030-marina-cocody';
    const P = LL(5.3272, -4.0098);
    const M = new Mesher();

    // Digue-promenade courbe lumineuse avançant dans la Baie de Cocody (jusqu'à 5.3258, -4.0108)
    const arcPts = [];
    const arcN = 18;
    for (let i = 0; i <= arcN; i++) {
      const t = i / arcN;
      const ang = lerp(-1.35, 1.45, t);
      const rx = 155, rz = 190;
      arcPts.push([P.x + (-110 + Math.cos(ang) * rx) / U, P.z + (Math.sin(ang) * rz) / U]);
    }
    for (let i = 0; i < arcPts.length - 1; i++) {
      const a = arcPts[i], b = arcPts[i + 1];
      const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
      const nx = (-dz / l) * 0.9, nz = (dx / l) * 0.9;
      M.prism([
        [a[0] - nx, a[1] - nz], [a[0] + nx, a[1] + nz],
        [b[0] + nx, b[1] + nz], [b[0] - nx, b[1] - nz],
      ], 0, Y(2.8), COL('#ede5d6'), 0.2, 2);
      M.prism([
        [a[0] - nx * 1.05, a[1] - nz * 1.05], [a[0] - nx * 0.85, a[1] - nz * 0.85],
        [b[0] - nx * 0.85, b[1] - nz * 0.85], [b[0] - nx * 1.05, b[1] - nz * 1.05],
      ], Y(2.8), Y(3.5), COL('#39e8d2'), 0.3, 3);
    }

    // 3 pavillons contemporains à voiles blanches sur la promenade
    for (let k = 0; k < 3; k++) {
      const pt = arcPts[4 + k * 5];
      const pavP = new THREE.Vector3(pt[0], 0, pt[1]);
      M.prism(ngonRing(pavP, k * 0.4, 0, 0, 14, 10, 8), Y(2.8), Y(9.5), COL('#eaf4f6'), 0.5, 1);
      M.prism(ngonRing(pavP, k * 0.4, 0, 0, 18, 13, 8), Y(9.5), Y(11.6), COL('#fbfaf6'), 0.3, 2, ngonRing(pavP, k * 0.4, 0, 0, 10, 7, 8));
      addStaticMesh(g, new THREE.SphereGeometry(0.22, 8, 6), matCyanGlow, new THREE.Vector3(pt[0], Y(12.2), pt[1]), 0, null, false);
    }

    // 4 pontons flottants de la marina vers le centre de la baie
    for (let k = 0; k < 4; k++) {
      const oz = -85 + k * 56;
      M.prism(rectRing(P, 0, -145, oz, 86, 4.5), 0, Y(1.4), COL('#d5c09e'), 0.2, 2);
      // 4 voiliers / yachts amarrés par ponton
      for (let b = 0; b < 4; b++) {
        const bx = -112 - b * 20;
        const bz = oz + (b % 2 === 0 ? 7.5 : -7.5);
        const bp = loc(P, 0, bx, bz);
        const boat = new THREE.Group();
        boat.position.set(bp[0], 0.08, bp[1]);
        const hull = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 1.35), matWhiteStone);
        const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.035, Y(14), 5).translate(0, Y(7), 0), matWhiteStone);
        const mastLight = new THREE.Mesh(new THREE.SphereGeometry(0.075, 5, 4), matWarmUplight);
        mastLight.position.y = Y(14.3);
        boat.add(hull, mast, mastLight);
        boat.rotation.y = (b % 2 === 0 ? 0.05 : Math.PI - 0.05);
        g.add(boat);
        floatingBoatMasts.push({ boat, phase: k * 2.1 + b * 1.3 });
      }
    }

    g.add(M.mesh(bmat));
    tagGroupMeshes(g, 'vision-marina-cocody', 'Marina & Promenade de la Baie de Cocody', 18, pickableMeshes);
    vision2030Root.add(g);
  }

  // --- 2030 B : Tour de la Baie (rive nord Baie de Cocody) & Cité Financière · Pôle Akwaba ---
  {
    const g = new THREE.Group();
    g.name = 'vision2030-cite-financiere';
    const P = LL(5.3338, -4.0112);
    const M = new Mesher();

    // Podium paysager futuriste surplombant la Baie de Cocody
    M.prism(ngonRing(P, 0.25, 0, 0, 56, 36, 10), 0, Y(8), COL('#e7e4dc'), 0.2, 2);

    // Tour de la Baie (245 m, verre émeraude torsadé + sky-gardens)
    const twistSegs = 12;
    for (let s = 0; s < twistSegs; s++) {
      const t0 = s / twistSegs, t1 = (s + 1) / twistSegs;
      const h0 = 8 + 216 * t0, h1 = 8 + 216 * t1;
      const r0 = 16.5 * (1 - 0.36 * t0), r1 = 16.5 * (1 - 0.36 * t1);
      const a0 = 0.25 + t0 * 0.65, a1 = 0.25 + t1 * 0.65;
      M.prism(
        ngonRing(P, a0, -20, 0, r0, r0 * 0.72, 8),
        Y(h0), Y(h1),
        COL('#6fc7be'),
        0.55 + s * 0.03,
        1,
        ngonRing(P, a1, -20, 0, r1, r1 * 0.72, 8),
        s === twistSegs - 1,
        Y(245)
      );
      if (s === 4 || s === 8) {
        // Terrasse végétalisée & anneau lumineux émeraude
        M.prism(ngonRing(P, a1, -20, 0, r1 * 1.08, r1 * 0.8, 8), Y(h1 - 2.2), Y(h1), COL('#27e0b8'), 0.5, 3);
      }
    }
    // Flèche lumineuse Tour de la Baie
    M.prism(ngonRing(P, 0.9, -20, 0, 4.5, 3.5, 8), Y(224), Y(246), COL('#9af5e6'), 0.3, 3, ngonRing(P, 0.9, -20, 0, 0.5, 0.5, 8));

    // Tours jumelles de la Baie (168m & 138m) reliées par une passerelle vitrée aérienne
    M.prism(rectRing(P, 0.25, 22, -10, 22, 18), Y(8), Y(168), COL('#7ec3d9'), 0.65, 1, rectRing(P, 0.25, 22, -10, 16, 14), true, Y(168));
    M.prism(rectRing(P, 0.25, 26, 20, 20, 16), Y(8), Y(138), COL('#88c9c2'), 0.72, 1, rectRing(P, 0.25, 26, 20, 15, 13), true, Y(138));
    // Skybridge lumineux à 86 m
    M.prism(rectRing(P, 0.25, 24, 5, 10, 20), Y(84), Y(91), COL('#72f2ff'), 0.5, 3);
    // Couronnes LED
    M.prism(rectRing(P, 0.25, 22, -10, 16.5, 14.5), Y(166), Y(170), COL('#ffd470'), 0.5, 3);
    M.prism(rectRing(P, 0.25, 26, 20, 15.5, 13.5), Y(136), Y(140), COL('#27e0b8'), 0.5, 3);

    // Pôle Cité Financière d'Akwaba (5.2682, -3.9378 — pôle tertiaire futuriste près de l'aéroport)
    const PA = LL(5.2682, -3.9378);
    M.prism(ngonRing(PA, 0.15, 0, 0, 62, 46, 10), 0, Y(6), COL('#e7e3d8'), 0.2, 2);
    M.prism(ngonRing(PA, 0.2, -16, -6, 17, 13, 8), Y(6), Y(152), COL('#6ec8be'), 0.61, 1, ngonRing(PA, 0.55, -16, -6, 11, 9, 8), true, Y(156));
    M.prism(ngonRing(PA, 0.55, -16, -6, 11.4, 9.4, 8), Y(150), Y(154), COL('#27e0b8'), 0.4, 3);
    M.prism(rectRing(PA, 0.15, 20, 6, 22, 18), Y(6), Y(118), COL('#84c4db'), 0.68, 1, rectRing(PA, 0.15, 20, 6, 16, 14), true, Y(120));
    M.prism(rectRing(PA, 0.15, 20, 6, 16.5, 14.5), Y(116), Y(119.5), COL('#ffc857'), 0.4, 3);
    M.prism(rectRing(PA, 0.15, 4, 2, 18, 8), Y(58), Y(64), COL('#56ccf2'), 0.5, 3);

    g.add(M.mesh(bmat));
    const bPos = loc(P, 0.25, -20, 0);
    addStaticMesh(g, new THREE.SphereGeometry(0.24, 8, 6), matEmeraldGlow, new THREE.Vector3(bPos[0], Y(248), bPos[1]), 0, null, false);
    const aPos = loc(PA, 0.2, -16, -6);
    addStaticMesh(g, new THREE.SphereGeometry(0.22, 8, 6), matEmeraldGlow, new THREE.Vector3(aPos[0], Y(156), aPos[1]), 0, null, false);

    tagGroupMeshes(g, 'vision-cite-financiere', 'Tour de la Baie & Cité Financière', 246, pickableMeshes);
    vision2030Root.add(g);
  }

  // --- 2030 C : Parc des Expositions d'Abidjan (Port-Bouët, près de l'aéroport) ---
  {
    const g = new THREE.Group();
    g.name = 'vision2030-parc-expo';
    const P = LL(5.26583, -3.94583);
    const rot = 0.22;
    const M = new Mesher();

    // Esplanade monumentale + miroirs d'eau
    M.prism(rectRing(P, rot, 0, 0, 210, 128), 0, Y(2.2), COL('#e8e2d6'), 0.2, 2);
    // Grande halle d'exposition vitrée
    M.prism(rectRing(P, rot, 0, -6, 158, 72), Y(2.2), Y(22), COL('#a8c9d8'), 0.5, 1);
    // Toiture monumentale en porte-à-faux avec auvent sculptural
    M.prism(rectRing(P, rot, 0, -6, 192, 92), Y(22), Y(26), COL('#f7f5ef'), 0.3, 2, rectRing(P, rot, 0, -6, 174, 80), true, Y(28));
    // Grandes nervures architecturales rythmées sur la toiture
    for (let k = -6; k <= 6; k++) {
      M.prism(rectRing(P, rot, k * 14, -6, 2.2, 96), Y(25.5), Y(30.5), COL('#ffffff'), 0.2, 2);
    }
    // Bandeau LED cyan/ambre soulignant l'auvent monumental
    M.prism(rectRing(P, rot, 0, 39, 188, 3.0), Y(22.5), Y(24.0), COL('#ffb84d'), 0.4, 3);
    M.prism(rectRing(P, rot, 0, -51, 188, 3.0), Y(22.5), Y(24.0), COL('#29e0c0'), 0.4, 3);
    g.add(M.mesh(bmat));

    // 2 bassins miroirs sur le parvis d'accueil
    for (const sx of [-42, 42]) {
      const mp = loc(P, rot, sx, 46);
      const basin = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.14, 1.8), matPoolWater);
      basin.position.set(mp[0], Y(2.35), mp[1]);
      basin.rotation.y = rot;
      basin.updateMatrix();
      basin.matrixAutoUpdate = false;
      g.add(basin);
    }

    tagGroupMeshes(g, 'parc-expositions', "Parc des Expositions d'Abidjan", 32, pickableMeshes);
    vision2030Root.add(g);
  }

  eraRecords.push({ obj: vision2030Root, minEra: 2030, maxEra: 9999, isVision2030: true });

  // ============================================================
  // 2. MÉTRO D'ABIDJAN — LIGNE 1 (Spline OSM réelle + 18 Stations + 4 Rames articulées!)
  // ============================================================
  const metroTrains = [];
  let metroRibbonMat = null;
  let metroStationCount = 0;
  let metroSplinePoints = [];
  let metroCumLen = [];
  let metroTotalLen = 1;

  // 2A. Reconstruire la spline continue Nord → Sud depuis world.metroPolyline ou les 17 tronçons réels GEO.rail (c === 2)
  function buildMetroPolyline() {
    const trackY = Y(6.2);
    const vecs = [];

    if (Array.isArray(world.metroPolyline) && world.metroPolyline.length >= 2) {
      for (let i = 0; i < world.metroPolyline.length; i++) {
        const src = world.metroPolyline[i];
        const p = new THREE.Vector3(src.x, trackY, src.z);
        if (vecs.length) {
          const prev = vecs[vecs.length - 1];
          const d = prev.distanceTo(p);
          if (d < 0.05) continue;
          if (d > 14) {
            const sub = Math.ceil(d / 12);
            for (let j = 1; j < sub; j++) vecs.push(prev.clone().lerp(p, j / sub));
          }
        }
        vecs.push(p);
      }
    } else {
      const rawSegs = (G.rail || [])
        .filter(r => r.c === 2)
        .map((r, i) => {
          const flat = dec(r.p);
          const pts = [];
          for (let k = 0; k < flat.length; k += 2) pts.push([flat[k], flat[k + 1]]);
          if (pts.length >= 2 && pts[0][1] < pts[pts.length - 1][1]) pts.reverse();
          return { i, pts, y0: pts[0][1] };
        })
        .filter(s => s.pts.length >= 2);

      const chainMap = [];
      if (rawSegs.length) {
        rawSegs.sort((a, b) => b.y0 - a.y0);
        const used = new Set();
        let cur = rawSegs[0];
        used.add(cur.i);
        chainMap.push(...cur.pts);
        while (used.size < rawSegs.length) {
          const tail = chainMap[chainMap.length - 1];
          let best = null, bestD = Infinity, rev = false;
          for (const s of rawSegs) {
            if (used.has(s.i)) continue;
            const d0 = Math.hypot(s.pts[0][0] - tail[0], s.pts[0][1] - tail[1]);
            const d1 = Math.hypot(s.pts[s.pts.length - 1][0] - tail[0], s.pts[s.pts.length - 1][1] - tail[1]);
            if (d0 < bestD) { bestD = d0; best = s; rev = false; }
            if (d1 < bestD) { bestD = d1; best = s; rev = true; }
          }
          if (!best) break;
          used.add(best.i);
          const pts = rev ? best.pts.slice().reverse() : best.pts;
          if (bestD < 15) pts.shift();
          chainMap.push(...pts);
        }
      } else {
        const st = data.METRO_STATIONS || FALLBACK_METRO_STATIONS;
        for (const s of st) chainMap.push([lonX(s.lon), latY(s.lat)]);
      }

      for (let i = 0; i < chainMap.length; i++) {
        const p = new THREE.Vector3(mx(chainMap[i][0]), trackY, mz(chainMap[i][1]));
        if (vecs.length) {
          const prev = vecs[vecs.length - 1];
          const d = prev.distanceTo(p);
          if (d < 0.05) continue;
          if (d > 14) {
            const sub = Math.ceil(d / 12);
            for (let j = 1; j < sub; j++) vecs.push(prev.clone().lerp(p, j / sub));
          }
        }
        vecs.push(p);
      }
    }

    const cum = [0];
    for (let i = 1; i < vecs.length; i++) {
      cum.push(cum[i - 1] + vecs[i - 1].distanceTo(vecs[i]));
    }
    return { pts: vecs, cum, len: cum[cum.length - 1] || 1 };
  }

  function sampleMetroAt(dist, outPos, outDir) {
    const s = clamp(dist, 0, metroTotalLen);
    // Recherche binaire rapide O(log N)
    let lo = 0, hi = metroCumLen.length - 2;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (metroCumLen[mid + 1] < s) lo = mid + 1;
      else hi = mid;
    }
    const segLen = Math.max(1e-5, metroCumLen[lo + 1] - metroCumLen[lo]);
    const t = clamp((s - metroCumLen[lo]) / segLen, 0, 1);
    const a = metroSplinePoints[lo], b = metroSplinePoints[lo + 1];
    outPos.lerpVectors(a, b, t);
    outDir.subVectors(b, a);
    if (outDir.lengthSq() > 1e-10) outDir.normalize();
    else outDir.set(1, 0, 0);
  }

  function nearestMetroTangent(px, pz) {
    let bestD = Infinity, bestI = 0;
    for (let i = 0; i < metroSplinePoints.length; i++) {
      const dx = metroSplinePoints[i].x - px;
      const dz = metroSplinePoints[i].z - pz;
      const d = dx * dx + dz * dz;
      if (d < bestD) { bestD = d; bestI = i; }
    }
    const i0 = Math.max(0, bestI - 1);
    const i1 = Math.min(metroSplinePoints.length - 1, bestI + 1);
    const dx = metroSplinePoints[i1].x - metroSplinePoints[i0].x;
    const dz = metroSplinePoints[i1].z - metroSplinePoints[i0].z;
    return {
      angle: Math.atan2(-dz, dx),
      s: metroCumLen[bestI] || 0,
      snapPt: metroSplinePoints[bestI],
      distSq: bestD,
    };
  }

  {
    const poly = buildMetroPolyline();
    metroSplinePoints = poly.pts;
    metroCumLen = poly.cum;
    metroTotalLen = poly.len;

    // 2B. Ruban lumineux de voie surélevée (viaduc + rail pulsé cyan/émeraude)
    const rPos = [], rProg = [];
    for (let i = 0; i < metroSplinePoints.length - 1; i++) {
      const a = metroSplinePoints[i], b = metroSplinePoints[i + 1];
      const dx = b.x - a.x, dz = b.z - a.z;
      const d = Math.hypot(dx, dz) || 1e-5;
      const nx = (-dz / d) * 0.48, nz = (dx / d) * 0.48;
      const y = a.y - 0.12;
      rPos.push(
        a.x + nx, y, a.z + nz, a.x - nx, y, a.z - nz, b.x + nx, y, b.z + nz,
        a.x - nx, y, a.z - nz, b.x - nx, y, b.z - nz, b.x + nx, y, b.z + nz
      );
      rProg.push(
        metroCumLen[i], metroCumLen[i], metroCumLen[i + 1],
        metroCumLen[i], metroCumLen[i + 1], metroCumLen[i + 1]
      );
    }
    const rGeo = new THREE.BufferGeometry();
    rGeo.setAttribute('position', new THREE.Float32BufferAttribute(rPos, 3));
    rGeo.setAttribute('aS', new THREE.Float32BufferAttribute(rProg, 1));

    metroRibbonMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        uTime: SH.uTime,
        uNight: SH.uNight,
        uServiceMode: { value: 0.0 }, // 0 = chantier/démo 2026 (pulsé), 1 = service complet 2030 (continu fluide)
      },
      vertexShader: `
        attribute float aS;
        varying float vS;
        void main() {
          vS = aS;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime, uNight, uServiceMode;
        varying float vS;
        void main() {
          float dash = mix(step(0.42, fract(vS / 5.5 - uTime * 0.7)), 0.88 + 0.12 * sin(vS * 0.4 - uTime * 3.0), uServiceMode);
          float pulse = pow(max(0.5 + 0.5 * sin(vS * 0.028 - uTime * 2.4), 1e-4), 5.0);
          vec3 demoCol = mix(vec3(0.14, 0.82, 0.96), vec3(1.0, 0.65, 0.22), pulse * 0.45);
          vec3 liveCol = mix(vec3(0.12, 0.85, 0.78), vec3(0.55, 0.98, 1.0), pulse * 0.65);
          vec3 col = clamp(mix(demoCol, liveCol, uServiceMode) * (1.05 + uNight * 1.35 + pulse * 1.2), vec3(0.0), vec3(10.0));
          gl_FragColor = vec4(col, clamp(dash * 0.88, 0.0, 1.0));
        }
      `,
    });
    const ribbon = new THREE.Mesh(rGeo, metroRibbonMat);
    ribbon.frustumCulled = false;
    ribbon.renderOrder = 5;
    ribbon.userData.noPick = true;
    metroGroup.add(ribbon);

    // Piliers de viaduc espacés (InstancedMesh léger)
    const pierPts = [];
    for (let s = 12; s < metroTotalLen - 12; s += 26) {
      const p = new THREE.Vector3(), d = new THREE.Vector3();
      sampleMetroAt(s, p, d);
      pierPts.push({ p, ang: Math.atan2(-d.z, d.x) });
    }
    if (pierPts.length) {
      const pierGeo = new THREE.BoxGeometry(0.28, Y(5.8), 0.72).translate(0, Y(2.9), 0);
      const pierInst = new THREE.InstancedMesh(pierGeo, matCreamStone, pierPts.length);
      const o = new THREE.Object3D();
      pierPts.forEach((pt, i) => {
        o.position.set(pt.p.x, 0, pt.p.z);
        o.rotation.set(0, pt.ang, 0);
        o.scale.set(1, 1, 1);
        o.updateMatrix();
        pierInst.setMatrixAt(i, o.matrix);
      });
      pierInst.matrixAutoUpdate = false;
      pierInst.computeBoundingSphere();
      metroGroup.add(pierInst);
    }

    // 2C. 18 Stations architecturales 3D du Métro Ligne 1 (InstancedMesh ultra-rapide)
    const stationsSrc = (Array.isArray(data.METRO_STATIONS) && data.METRO_STATIONS.length)
      ? data.METRO_STATIONS
      : FALLBACK_METRO_STATIONS;
    metroStationCount = stationsSrc.length;

    const stationSList = [];
    const platGeo = new THREE.BoxGeometry(7.2, Y(2.4), 2.3).translate(0, Y(4.6), 0);
    const canopyGeo = new THREE.CylinderGeometry(1.45, 1.55, 7.8, 12, 1, false, -Math.PI * 0.45, Math.PI * 0.9)
      .rotateZ(Math.PI / 2);
    const ledBarGeo = new THREE.BoxGeometry(7.6, 0.14, 0.24);
    const pylonGeo = new THREE.CylinderGeometry(0.14, 0.22, Y(16), 8).translate(0, Y(8), 0);
    const beaconTipGeo = new THREE.OctahedronGeometry(0.42, 0);

    const instPlat = new THREE.InstancedMesh(platGeo, matCreamStone, metroStationCount);
    const instCanopy = new THREE.InstancedMesh(canopyGeo, matWhiteStone, metroStationCount);
    const instLed = new THREE.InstancedMesh(ledBarGeo, matCyanGlow, metroStationCount * 2);
    const instPylon = new THREE.InstancedMesh(pylonGeo, matDarkSteel, metroStationCount);
    const instTip = new THREE.InstancedMesh(beaconTipGeo, matCyanGlow, metroStationCount);

    const obj = new THREE.Object3D();
    stationsSrc.forEach((st, i) => {
      const pRaw = LL(st.lat, st.lon);
      const near = nearestMetroTangent(pRaw.x, pRaw.z);
      // Si la station est à moins de 350 m du tracé OSM, on l'aimante doucement sur l'axe du rail
      const px = near.distSq < 35 * 35 ? near.snapPt.x : pRaw.x;
      const pz = near.distSq < 35 * 35 ? near.snapPt.z : pRaw.z;
      const ang = near.angle;
      stationSList.push(near.s);

      obj.position.set(px, 0, pz);
      obj.rotation.set(0, ang, 0);
      obj.scale.set(1, 1, 1);
      obj.updateMatrix();
      instPlat.setMatrixAt(i, obj.matrix);

      obj.position.set(px, Y(9.6), pz);
      obj.scale.set(1, 0.58, 1);
      obj.updateMatrix();
      instCanopy.setMatrixAt(i, obj.matrix);

      // Deux rubans cyan brillants sous les rives de la marquise
      for (const [sideIdx, sideOff] of [[0, 1.32], [1, -1.32]]) {
        const nx = Math.sin(ang) * sideOff;
        const nz = Math.cos(ang) * sideOff;
        obj.position.set(px + nx, Y(10.0), pz + nz);
        obj.scale.set(1, 1, 1);
        obj.updateMatrix();
        instLed.setMatrixAt(i * 2 + sideIdx, obj.matrix);
      }

      // Pylône totem lumineux de station
      const pnx = Math.sin(ang) * 1.9;
      const pnz = Math.cos(ang) * 1.9;
      obj.position.set(px + pnx, 0, pz + pnz);
      obj.rotation.set(0, ang, 0);
      obj.scale.set(1, 1, 1);
      obj.updateMatrix();
      instPylon.setMatrixAt(i, obj.matrix);

      obj.position.set(px + pnx, Y(16.8), pz + pnz);
      obj.rotation.set(0, ang, 0);
      obj.scale.set(1, 1, 1);
      obj.updateMatrix();
      instTip.setMatrixAt(i, obj.matrix);
    });

    for (const im of [instPlat, instCanopy, instLed, instPylon, instTip]) {
      im.castShadow = im === instPlat || im === instCanopy;
      im.receiveShadow = true;
      im.matrixAutoUpdate = false;
      im.computeBoundingSphere();
      im.userData.isLandmark = true;
      im.userData.placeId = 'metro';
      im.userData.landmarkName = "Métro d'Abidjan · Ligne 1";
      im.userData.heightM = 17;
      metroGroup.add(im);
      pickableMeshes.push(im);
    }

    // 2D. 4 Rames articulées modernes (4 voitures chacune) sur la Ligne 1
    const carBodyGeo = new THREE.BoxGeometry(2.15, 0.56, 0.58);
    const carRoofGeo = new THREE.BoxGeometry(2.05, 0.1, 0.48);
    const carStripeGeo = new THREE.BoxGeometry(2.18, 0.11, 0.61);
    const carWinGeo = new THREE.BoxGeometry(1.75, 0.22, 0.615);
    const noseGeo = new THREE.BoxGeometry(0.32, 0.46, 0.54);
    const headLightGeo = new THREE.SphereGeometry(0.09, 6, 5);

    const matTrainWhite = new THREE.MeshLambertMaterial({ color: 0xf7f8fa });
    const matTrainOrange = new THREE.MeshLambertMaterial({ color: 0xff7b14 });
    const matTrainGreen = new THREE.MeshLambertMaterial({ color: 0x16a872 });
    const matTrainWindow = emissiveMat(0x162638, 0xffd584, 3.8, 0.15);
    const matHeadLight = emissiveMat(0xffffff, 0xfff8e0, 10, 1.4);
    const matTailLight = emissiveMat(0xff2b22, 0xff2218, 8, 0.8);

    function createMetroTrain(trainIndex, dir, initialFrac, label) {
      const root = new THREE.Group();
      root.name = `metro-train-${trainIndex + 1}`;
      const cars = [];
      for (let c = 0; c < 4; c++) {
        const car = new THREE.Group();
        const body = new THREE.Mesh(carBodyGeo, matTrainWhite);
        body.position.y = 0.34;
        const roof = new THREE.Mesh(carRoofGeo, matDarkSteel);
        roof.position.y = 0.66;
        const stripe = new THREE.Mesh(carStripeGeo, matTrainOrange);
        stripe.position.y = 0.22;
        const win = new THREE.Mesh(carWinGeo, matTrainWindow);
        win.position.y = 0.44;
        car.add(body, roof, stripe, win);

        if (c === 0) {
          const nose = new THREE.Mesh(noseGeo, matTrainGreen);
          nose.position.set(1.12, 0.31, 0);
          car.add(nose);
          for (const sz of [-0.16, 0.16]) {
            const hl = new THREE.Mesh(headLightGeo, matHeadLight);
            hl.position.set(1.28, 0.25, sz);
            car.add(hl);
          }
        }
        if (c === 3) {
          const tail = new THREE.Mesh(noseGeo, matTrainGreen);
          tail.position.set(-1.12, 0.31, 0);
          car.add(tail);
          for (const sz of [-0.16, 0.16]) {
            const tl = new THREE.Mesh(headLightGeo, matTailLight);
            tl.position.set(-1.28, 0.25, sz);
            car.add(tl);
          }
        }
        root.add(car);
        cars.push(car);
      }
      metroGroup.add(root);

      const posVec = new THREE.Vector3();
      const dirVec = new THREE.Vector3(1, 0, 0);
      return {
        id: `metro-${trainIndex + 1}`,
        name: label,
        root,
        cars,
        dir, // +1 Nord→Sud, -1 Sud→Nord
        s: initialFrac * metroTotalLen,
        baseSpeed: 11.5 + trainIndex * 0.6, // ~115 km/h max visuelle fluide (1 unité = 10 m)
        carSpacing: 2.38,
        trackOffset: dir > 0 ? 0.34 : -0.34,
        posVec,
        dirVec,
        stationSList,
        demoActive: trainIndex === 0,
      };
    }

    metroTrains.push(
      createMetroTrain(0, 1, 0.42, 'Métro L1 · Rame Plateau–Treichville'),
      createMetroTrain(1, -1, 0.68, 'Métro L1 · Rame Aéroport–Abobo'),
      createMetroTrain(2, 1, 0.14, 'Métro L1 · Rame Anyama–Plateau'),
      createMetroTrain(3, -1, 0.86, 'Métro L1 · Rame Port-Bouët–Adjamé')
    );

    // Positionnement initial immédiat des rames
    const tmpP = new THREE.Vector3(), tmpD = new THREE.Vector3();
    for (const tr of metroTrains) {
      for (let c = 0; c < tr.cars.length; c++) {
        const cs = clamp(tr.s - tr.dir * c * tr.carSpacing, 0, metroTotalLen);
        sampleMetroAt(cs, tmpP, tmpD);
        const nx = -tmpD.z * tr.trackOffset, nz = tmpD.x * tr.trackOffset;
        tr.cars[c].position.set(tmpP.x + nx, tmpP.y, tmpP.z + nz);
        const hdx = tmpD.x * tr.dir, hdz = tmpD.z * tr.dir;
        tr.cars[c].rotation.y = Math.atan2(-hdz, hdx);
        if (c === 0) {
          tr.posVec.copy(tr.cars[0].position);
          tr.dirVec.set(hdx, 0, hdz).normalize();
        }
      }
    }
  }

  // ============================================================
  // 3. FLORE TROPICALE LUXURIANTE (Parc National du Banco + Parcs + Cocotiers Côtiers)
  // ============================================================
  let placedTrees = 0;
  let placedPalms = 0;
  {
    const S = 1024;
    const c = document.createElement('canvas');
    c.width = c.height = S;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.fillStyle = '#000';
    x.fillRect(0, 0, S, S);
    // Canal R = densité végétation (Banco > Forêt > Parc > Zone humide)
    // Canal G = 255 exclusivement dans le Parc du Banco et forêts primaires (arbres géants émergents!)
    if (G.land) {
      x.fillStyle = 'rgb(140,0,0)'; fillPolysCanvas(x, G.land.wet, S);
      x.fillStyle = 'rgb(175,0,0)'; fillPolysCanvas(x, G.land.park, S);
      x.fillStyle = 'rgb(240,180,0)'; fillPolysCanvas(x, G.land.forest, S);
      x.fillStyle = 'rgb(255,255,0)'; fillPolysCanvas(x, G.land.banco, S);
    }
    // Exclure l'eau
    x.fillStyle = '#000';
    drawOceanCanvas(x, G, S);
    fillPolysCanvas(x, G.water, S);
    const vegData = x.getImageData(0, 0, S, S).data;

    // Fallback masque eau si world.isWater absent
    if (typeof world.isWater !== 'function') {
      const wc = document.createElement('canvas');
      wc.width = wc.height = S;
      const wx = wc.getContext('2d', { willReadFrequently: true });
      wx.fillStyle = '#000'; wx.fillRect(0, 0, S, S);
      wx.fillStyle = '#f00';
      drawOceanCanvas(wx, G, S);
      fillPolysCanvas(wx, G.water, S);
      fallbackWaterData = wx.getImageData(0, 0, S, S).data;
    }

    const GC = 5;
    const canopyCells = Array.from({ length: GC * GC }, () => []);
    const emergentCells = Array.from({ length: GC * GC }, () => []);
    let seed = 1337;
    const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
    const TARGET_CANOPY = 108000;
    const TARGET_EMERGENT = 16000;
    let cCount = 0, eCount = 0;

    for (let k = 0; k < 2200000 && (cCount < TARGET_CANOPY || eCount < TARGET_EMERGENT); k++) {
      const u = rnd(), v = rnd();
      const idx = (((v * S) | 0) * S + ((u * S) | 0)) * 4;
      const dens = vegData[idx];
      if (dens < 60 || rnd() * 255 > dens) continue;
      const bank = vegData[idx + 1];
      const cellIdx = Math.min(GC - 1, ((1 - v) * GC) | 0) * GC + Math.min(GC - 1, (u * GC) | 0);
      const sx = mx(u * MW), sz = mz((1 - v) * MH);
      if (bank > 140 && eCount < TARGET_EMERGENT && rnd() < 0.16) {
        emergentCells[cellIdx].push([sx, sz, rnd(), rnd()]);
        eCount++;
      } else if (cCount < TARGET_CANOPY) {
        canopyCells[cellIdx].push([sx, sz, rnd(), rnd()]);
        cCount++;
      }
    }
    placedTrees = cCount + eCount;

    // Couche 1 : Canopée dense tropicale (émeraude, jade, vert forêt)
    const canopyGeo = new THREE.IcosahedronGeometry(1, 0);
    const canopyMat = new THREE.MeshLambertMaterial({ flatShading: true });
    const tropicalGreens = ['#1f5e32', '#2b7339', '#358240', '#23693a', '#448f3f', '#1a5230', '#3d7d34'].map(COL);
    const o = new THREE.Object3D();

    for (const cell of canopyCells) {
      if (!cell.length) continue;
      const m = new THREE.InstancedMesh(canopyGeo, canopyMat, cell.length);
      cell.forEach((t, i) => {
        const r = 0.62 + t[2] * 0.68;
        const h = r * (1.15 + t[3] * 0.75);
        o.position.set(t[0], h * 0.72, t[1]);
        o.scale.set(r, h, r);
        o.rotation.set(0, t[2] * 6.28, 0);
        o.updateMatrix();
        m.setMatrixAt(i, o.matrix);
        const col = tropicalGreens[(t[3] * tropicalGreens.length) | 0];
        m.setColorAt(i, col.clone().multiplyScalar(0.82 + t[2] * 0.42));
      });
      m.castShadow = true;
      m.receiveShadow = true;
      m.matrixAutoUpdate = false;
      m.computeBoundingSphere();
      treesGroup.add(m);
    }

    // Couche 2 : Géants émergents de la forêt primaire du Banco (fromagers / couronnes ombrelles)
    const emergentGeo = new THREE.DodecahedronGeometry(1, 0);
    emergentGeo.scale(1.25, 0.62, 1.25);
    const emergentGreens = ['#2f8644', '#4b9c43', '#24753d', '#5aa648', '#338849'].map(COL);

    for (const cell of emergentCells) {
      if (!cell.length) continue;
      const m = new THREE.InstancedMesh(emergentGeo, canopyMat, cell.length);
      cell.forEach((t, i) => {
        const r = 1.05 + t[2] * 0.85;
        const h = 1.4 + t[3] * 1.15;
        o.position.set(t[0], 1.55 + t[3] * 1.35, t[1]);
        o.scale.set(r, h, r);
        o.rotation.set(0, t[2] * 6.28, 0);
        o.updateMatrix();
        m.setMatrixAt(i, o.matrix);
        const col = emergentGreens[(t[3] * emergentGreens.length) | 0];
        m.setColorAt(i, col.clone().multiplyScalar(0.9 + t[2] * 0.35));
      });
      m.castShadow = true;
      m.receiveShadow = true;
      m.matrixAutoUpdate = false;
      m.computeBoundingSphere();
      treesGroup.add(m);
    }

    // Couche 3 : Cocotiers côtiers (Port-Bouët, Vridi, Baie de Cocody, Hôtel Ivoire & Île Boulay!)
    const palmSpots = [];
    const tryAddPalm = (xm, ym, s1, s2) => {
      if (xm < 80 || xm > MW - 80 || ym < 80 || ym > MH - 80) return;
      if (checkWater(xm, ym)) return;
      palmSpots.push([mx(xm), mz(ym), s1, s2]);
    };

    // A) Littoral atlantique : Plage de Port-Bouët & Vridi (échantillonné sur GEO.coast vers l'intérieur des terres)
    if (G.coast && G.coast.length) {
      for (const cLine of G.coast) {
        const pts = dec(cLine);
        for (let i = 0; i < pts.length - 2; i += 2) {
          const x0 = pts[i], y0 = pts[i + 1], x1 = pts[i + 2], y1 = pts[i + 3];
          const dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy);
          if (len < 5) continue;
          const steps = Math.max(1, Math.floor(len / 28));
          const inX = -dy / len, inY = dx / len; // normale nord (terre)
          for (let j = 0; j < steps; j++) {
            const t = (j + rnd()) / steps;
            // 2 rangées de cocotiers en retrait de la barre atlantique
            for (let row = 0; row < 2; row++) {
              const offset = 28 + row * 34 + rnd() * 28;
              const pxm = lerp(x0, x1, t) + inX * offset;
              const pym = lerp(y0, y1, t) + inY * offset;
              if (rnd() < 0.78) tryAddPalm(pxm, pym, rnd(), rnd());
            }
          }
        }
      }
    }

    // B) Baie de Cocody, Hôtel Ivoire, Palais de la Culture & Île Boulay
    const palmGroves = [
      // Baie de Cocody promenade est & Hôtel Ivoire
      { lat: 5.3272, lon: -4.0068, rLat: 0.0022, rLon: 0.0020, count: 65 },
      { lat: 5.3302, lon: -4.0092, rLat: 0.0025, rLon: 0.0018, count: 55 },
      // Promenade Treichville / Palais de la Culture
      { lat: 5.3125, lon: -4.0115, rLat: 0.0012, rLon: 0.0028, count: 40 },
      // Palais Présidentiel jardins lagunaires
      { lat: 5.3175, lon: -4.0215, rLat: 0.0015, rLon: 0.0018, count: 32 },
      // Île Boulay plages lagunaires (sud et est)
      { lat: 5.2740, lon: -4.0720, rLat: 0.0065, rLon: 0.0160, count: 220 },
      { lat: 5.2830, lon: -4.0580, rLat: 0.0055, rLon: 0.0110, count: 140 },
      // Plage de Vridi & Port-Bouët lagon
      { lat: 5.2525, lon: -3.9920, rLat: 0.0025, rLon: 0.0140, count: 150 },
    ];
    for (const grove of palmGroves) {
      for (let k = 0; k < grove.count; k++) {
        const la = grove.lat + (rnd() - 0.5) * 2 * grove.rLat;
        const lo = grove.lon + (rnd() - 0.5) * 2 * grove.rLon;
        tryAddPalm(lonX(lo), latY(la), rnd(), rnd());
      }
    }

    placedPalms = palmSpots.length;
    if (palmSpots.length) {
      const trunkGeo = createPalmTrunkGeometry();
      const frondsGeo = createPalmCanopyGeometry();
      const trunkMat = new THREE.MeshLambertMaterial({ color: 0x7c6148 });
      const frondsMat = new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide, flatShading: true });
      const palmGreens = ['#3a9445', '#2d823b', '#4fa649', '#3f993e', '#59ad4a'].map(COL);

      const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, palmSpots.length);
      const frondsInst = new THREE.InstancedMesh(frondsGeo, frondsMat, palmSpots.length);

      palmSpots.forEach((p, i) => {
        const hScale = 1.45 + p[2] * 0.95; // ~10-16m de haut
        const yaw = p[3] * Math.PI * 2;
        const tilt = 0.05 + p[2] * 0.1;

        o.position.set(p[0], 0, p[1]);
        o.rotation.set(tilt, yaw, 0);
        o.scale.set(hScale * 0.72, hScale, hScale * 0.72);
        o.updateMatrix();
        trunkInst.setMatrixAt(i, o.matrix);

        // Sommet exact du tronc courbé
        const tipLocal = new THREE.Vector3(0.18 * hScale * 0.72, hScale, 0);
        tipLocal.applyEuler(new THREE.Euler(tilt, yaw, 0));
        o.position.set(p[0] + tipLocal.x, tipLocal.y, p[1] + tipLocal.z);
        o.rotation.set(tilt * 0.5, yaw + 0.4, 0);
        const cScale = 0.95 + p[2] * 0.55;
        o.scale.set(cScale, cScale, cScale);
        o.updateMatrix();
        frondsInst.setMatrixAt(i, o.matrix);
        frondsInst.setColorAt(i, palmGreens[(p[3] * palmGreens.length) | 0].clone().multiplyScalar(0.88 + p[2] * 0.3));
      });

      trunkInst.castShadow = frondsInst.castShadow = true;
      trunkInst.receiveShadow = frondsInst.receiveShadow = true;
      trunkInst.matrixAutoUpdate = frondsInst.matrixAutoUpdate = false;
      trunkInst.computeBoundingSphere();
      frondsInst.computeBoundingSphere();
      treesGroup.add(trunkInst, frondsInst);
    }
  }

  // ============================================================
  // 4. BALISE DE SÉLECTION HOLOGRAPHIQUE 3D (Multi-anneaux + Faisceau + Repères d'altitude)
  // ============================================================
  const beacon = new THREE.Group();
  beacon.name = 'abidjan-selection-beacon';
  beacon.visible = false;

  const beaconState = {
    active: false,
    targetScale: 10,
    currentScale: 0.1,
    targetBeamH: 30,
    currentBeamH: 1,
    baseHeightM: 30,
    ticks: [],
  };

  {
    // Anneau extérieur radar ambre/or segmenté
    const outerRing = new THREE.Mesh(
      new THREE.RingGeometry(0.82, 1.0, 72).rotateX(-Math.PI / 2),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        depthTest: false,
        side: THREE.DoubleSide,
        uniforms: { uTime: SH.uTime },
        vertexShader: `varying vec2 vP; void main(){ vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: `
          uniform float uTime; varying vec2 vP;
          void main() {
            float a = length(vP) > 1e-4 ? atan(vP.y, vP.x) : 0.0;
            float seg = 0.45 + 0.55 * sin(a * 4.0 - uTime * 2.6);
            float ticks = smoothstep(0.86, 0.98, abs(sin(a * 16.0)));
            vec3 col = clamp(mix(vec3(1.0, 0.58, 0.14), vec3(1.0, 0.88, 0.52), ticks) * 2.2, vec3(0.0), vec3(10.0));
            gl_FragColor = vec4(col, clamp(seg * 0.88 + ticks * 0.3, 0.0, 1.0));
          }
        `,
      })
    );
    outerRing.name = 'outerRing';
    outerRing.renderOrder = 8;

    // Anneau intérieur cyan-émeraude contre-rotatif
    const innerRing = new THREE.Mesh(
      new THREE.RingGeometry(0.54, 0.65, 64).rotateX(-Math.PI / 2),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        depthTest: false,
        side: THREE.DoubleSide,
        uniforms: { uTime: SH.uTime },
        vertexShader: `varying vec2 vP; void main(){ vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: `
          uniform float uTime; varying vec2 vP;
          void main() {
            float a = length(vP) > 1e-4 ? atan(vP.y, vP.x) : 0.0;
            float s = 0.5 + 0.5 * sin(a * 3.0 + uTime * 3.2);
            vec3 col = clamp(mix(vec3(0.12, 0.80, 0.68), vec3(0.35, 0.88, 1.0), s) * 2.1, vec3(0.0), vec3(10.0));
            gl_FragColor = vec4(col, clamp(0.72 * s + 0.22, 0.0, 1.0));
          }
        `,
      })
    );
    innerRing.name = 'innerRing';
    innerRing.position.y = 0.04;
    innerRing.renderOrder = 8;

    // Onde d'impulsion circulaire rayonnante
    const rippleRing = new THREE.Mesh(
      new THREE.RingGeometry(0.92, 1.02, 64).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        color: 0x56ccf2,
        transparent: true,
        opacity: 0.45,
        depthWrite: false,
        depthTest: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      })
    );
    rippleRing.name = 'rippleRing';
    rippleRing.renderOrder = 8;

    // Faisceau vertical holographique ambre-cyan (protégé anti-NaN sur pow)
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.44, 1, 24, 1, true).translate(0, 0.5, 0),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: { uTime: SH.uTime },
        vertexShader: `varying float vY; void main(){ vY = position.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: `
          uniform float uTime; varying float vY;
          void main() {
            float yClamped = clamp(vY, 0.0, 1.0);
            float fade = pow(max(1.0 - yClamped, 1e-4), 1.9) * smoothstep(1.0, 0.96, yClamped);
            float scan = 0.55 + 0.45 * sin(yClamped * 28.0 - uTime * 5.2);
            vec3 col = clamp(mix(vec3(1.0, 0.64, 0.22), vec3(0.32, 0.88, 1.0), yClamped * 0.65) * 1.45, vec3(0.0), vec3(10.0));
            gl_FragColor = vec4(col, clamp(fade * scan * 0.72, 0.0, 0.95));
          }
        `,
      })
    );
    beam.name = 'beam';
    beam.renderOrder = 8;

    beacon.add(outerRing, innerRing, rippleRing, beam);

    // 3 anneaux d'élévation flottants ascendants le long du faisceau
    const tickGeo = new THREE.TorusGeometry(0.28, 0.035, 6, 28).rotateX(Math.PI / 2);
    for (let k = 0; k < 3; k++) {
      const tickMat = new THREE.MeshBasicMaterial({
        color: k === 1 ? 0x56ccf2 : 0xffaa44,
        transparent: true,
        opacity: 0.75,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const tick = new THREE.Mesh(tickGeo, tickMat);
      tick.renderOrder = 8;
      beacon.add(tick);
      beaconState.ticks.push({ mesh: tick, phase: k / 3 });
    }

    group.add(beacon);
  }

  // ============================================================
  // 5. CONTRÔLEUR : ÈRES, ÉCHELLE VERTICALE, VISIBILITÉ, BOUCLE D'ANIMATION
  // ============================================================
  function applyEraImmediate(year) {
    currentEra = Number(year) || 2026;
    for (const rec of eraRecords) {
      if (rec.isVision2030) continue; // géré en douceur par visionProgress
      rec.obj.visible = currentEra >= rec.minEra && currentEra <= rec.maxEra;
    }
    if (tourF2026Group) tourF2026Group.visible = currentEra === 2026;
    if (tourF2030Group) tourF2030Group.visible = currentEra >= 2030;
    if (tourFCrownMat) tourFCrownMat.uniforms.uBoost.value = currentEra >= 2030 ? 1.55 : 0.85;
    if (pyramide2030Group) pyramide2030Group.visible = currentEra >= 2030;

    // Métro L1 : caché en 1960/1990 ; 1 rame démo en 2026 ; 4 rames plein régime en 2030
    const eraHasMetro = currentEra >= 2026;
    metroGroup.visible = metroVisible && eraHasMetro;
    if (world.metro) world.metro.visible = metroVisible && eraHasMetro;
    if (metroRibbonMat) metroRibbonMat.uniforms.uServiceMode.value = currentEra >= 2030 ? 1.0 : 0.0;
    for (const tr of metroTrains) {
      tr.root.visible = currentEra >= 2030 ? true : (currentEra >= 2026 && tr.demoActive);
    }
  }

  function setEra(year) {
    applyEraImmediate(year);
  }

  function setVerticalScale(factor) {
    currentVeScale = clamp(Number(factor) || 1.0, 0.3, 3.0);
    landmarksGroup.scale.y = currentVeScale;
    landmarksGroup.updateMatrixWorld(true);
    treesGroup.scale.y = lerp(1.0, currentVeScale, 0.55);
    treesGroup.updateMatrixWorld(true);
    if (beaconState.active) {
      beaconState.targetBeamH = Math.max(beaconState.targetScale * 1.5, Y(beaconState.baseHeightM) * currentVeScale * 1.18);
    }
  }

  function setMetroVisible(v) {
    metroVisible = !!v;
    const show = metroVisible && currentEra >= 2026;
    metroGroup.visible = show;
    if (world.metro) world.metro.visible = show;
  }

  function setTreesVisible(v) {
    treesVisible = !!v;
    treesGroup.visible = treesVisible;
  }

  function placeBeacon(place, small = false) {
    if (!place || !Number.isFinite(place.lat) || !Number.isFinite(place.lon)) {
      beaconState.active = false;
      beacon.visible = false;
      return;
    }
    const pos = LL(place.lat, place.lon);
    if (!Number.isFinite(pos.x) || !Number.isFinite(pos.z)) {
      beaconState.active = false;
      beacon.visible = false;
      return;
    }
    beacon.position.set(pos.x, 0.32, pos.z);
    const distM = (place.v && Number.isFinite(place.v[0])) ? place.v[0] : 1500;
    const s = clamp((distM / U) * (small ? 0.042 : 0.058), 2.4, 56);
    const rawH = place.heightM || place.h || 32;
    const hM = Number.isFinite(rawH) ? Math.max(4, rawH) : 32;
    beaconState.baseHeightM = hM;
    beaconState.targetScale = s;
    beaconState.targetBeamH = Math.max(s * 1.55, Y(hM) * currentVeScale * 1.18, 2.0);
    if (!beaconState.active) {
      beaconState.currentScale = Math.max(0.2, s * 0.25);
      beaconState.currentBeamH = Math.max(0.5, beaconState.targetBeamH * 0.2);
    }
    beaconState.active = true;
    beacon.visible = true;
  }

  function getTrainTargets() {
    const active = metroTrains.filter(tr => tr.root.visible);
    const list = active.length ? active : metroTrains.slice(0, 1);
    return list.map(tr => ({
      id: tr.id,
      name: tr.name,
      type: 'metro',
      icon: '🚇',
      getPos: () => tr.posVec.clone(),
      getDir: () => tr.dirVec.clone(),
    }));
  }

  function isEffectivelyVisible(obj) {
    let cur = obj;
    while (cur) {
      if (!cur.visible) return false;
      cur = cur.parent;
    }
    return true;
  }

  function getLandmarkMeshes() {
    return pickableMeshes.filter(isEffectivelyVisible);
  }

  // Synchronisation automatique avec les overlays thématiques et visibilité métro de world.js
  bus.on('overlay:change', ev => {
    if (!ev) return;
    if (ev.id === 'metro') {
      metroGroup.visible = true;
    } else {
      metroGroup.visible = metroVisible && currentEra >= 2026;
    }
  });
  bus.on('metro:visibility', ev => {
    if (!ev) return;
    metroVisible = !!ev.visible;
    metroGroup.visible = metroVisible && currentEra >= 2026;
  });

  // Vecteurs temporaires zéro-allocation pour update()
  const _tPos = new THREE.Vector3();
  const _tDir = new THREE.Vector3();

  function update(dt = 0.016, time = 0) {
    const safeDt = Math.min(Math.max(dt || 0, 0), 0.08);
    const night = SH.uNight.value;

    // 1. Balises aéronautiques clignotantes (Tour F, Pont ADO)
    for (let i = 0; i < blinkingMeshes.length; i++) {
      const m = blinkingMeshes[i];
      const on = Math.sin(time * 3.8 + (m.userData.phase || 0)) > 0.15 ? 1 : 0.12;
      if (m.material && m.material.emissiveIntensity !== undefined) {
        m.material.emissiveIntensity = lerp(1.2, 10.5, night) * on;
      }
    }

    // 2. Grue de finition Tour F (2026) & faisceau couronne (2030)
    if (tourFCraneArm && tourF2026Group && tourF2026Group.visible) {
      tourFCraneArm.rotation.y = Math.sin(time * 0.16) * 0.55;
    }
    if (tourF2030Group && tourF2030Group.visible) {
      for (const ch of tourF2030Group.children) {
        if (ch.userData.isNightBeam) {
          ch.material.opacity = sstep(0.15, 0.85, night) * (0.24 + 0.08 * Math.sin(time * 1.8));
        }
      }
    }

    // 3. Antenne radar de la tour ATC (Aéroport FHB)
    if (atcRadarDish) {
      atcRadarDish.rotation.y = time * 1.45;
    }

    // 4. Phare de Port-Bouët : rotation fluide du faisceau volumétrique
    if (lighthousePivot) {
      lighthousePivot.rotation.y = time * 0.58;
    }

    // 5. Chariots mobiles sur les portiques à conteneurs TC2
    for (let i = 0; i < animatedCranes.length; i++) {
      const cr = animatedCranes[i];
      const w = Math.sin(time * cr.speed + cr.phase);
      const lx = lerp(-56, 12, w * 0.5 + 0.5);
      const q = loc(cr.P, cr.a, lx, 0);
      cr.trolley.position.set(q[0], Y(45.2), q[1]);
      // Léger mouvement de levage du spreader
      const lift = Math.sin(time * cr.speed * 1.7 + cr.phase) * 0.5 + 0.5;
      cr.spreader.position.y = -Y(lerp(8, 22, lift));
    }

    // 6. Transition douce des structures Vision 2030 (apparition verticale progressive!)
    const visionTarget = currentEra >= 2030 ? 1 : 0;
    if (Math.abs(visionProgress - visionTarget) > 0.001) {
      const dir = visionTarget > visionProgress ? 1 : -1;
      visionProgress = clamp(visionProgress + dir * safeDt * 1.55, 0, 1);
    }
    const easedVis = visionProgress * visionProgress * (3 - 2 * visionProgress);
    vision2030Root.visible = easedVis > 0.005;
    if (vision2030Root.visible) {
      vision2030Root.scale.set(1, Math.max(0.001, easedVis), 1);
      // Doux roulis des voiliers amarrés dans la Marina de la Baie de Cocody
      for (let i = 0; i < floatingBoatMasts.length; i++) {
        const fb = floatingBoatMasts[i];
        fb.boat.rotation.z = Math.sin(time * 1.4 + fb.phase) * 0.045;
      }
    }

    // 7. Animation des 4 rames articulées du Métro d'Abidjan Ligne 1
    if (metroGroup.visible && metroSplinePoints.length >= 2) {
      const speedMult = currentEra >= 2030 ? 1.0 : 0.42; // 2026 : allure démonstration / essais
      for (let i = 0; i < metroTrains.length; i++) {
        const tr = metroTrains[i];
        if (!tr.root.visible) continue;

        // Ralentissement réaliste à l'approche des stations en 2030
        let localMult = speedMult;
        if (currentEra >= 2030) {
          for (let j = 0; j < tr.stationSList.length; j++) {
            const dSt = Math.abs(tr.s - tr.stationSList[j]);
            if (dSt < 12) {
              localMult *= lerp(0.32, 1.0, dSt / 12);
              break;
            }
          }
        }

        tr.s += tr.dir * tr.baseSpeed * localMult * safeDt;
        const margin = tr.carSpacing * 4 + 2;
        if (tr.s > metroTotalLen - margin) {
          tr.s = metroTotalLen - margin;
          tr.dir = -1;
          tr.trackOffset = -0.34;
        } else if (tr.s < margin) {
          tr.s = margin;
          tr.dir = 1;
          tr.trackOffset = 0.34;
        }

        for (let c = 0; c < tr.cars.length; c++) {
          const cs = clamp(tr.s - tr.dir * c * tr.carSpacing, 0, metroTotalLen);
          sampleMetroAt(cs, _tPos, _tDir);
          const nx = -_tDir.z * tr.trackOffset;
          const nz = _tDir.x * tr.trackOffset;
          tr.cars[c].position.set(_tPos.x + nx, _tPos.y, _tPos.z + nz);
          const hdx = _tDir.x * tr.dir;
          const hdz = _tDir.z * tr.dir;
          tr.cars[c].rotation.y = Math.atan2(-hdz, hdx);
          if (c === 0) {
            tr.posVec.copy(tr.cars[0].position);
            tr.dirVec.set(hdx, 0, hdz).normalize();
          }
        }
      }
    }

    // 8. Balise holographique de sélection
    if (beacon.visible && beaconState.active) {
      const k = 1 - Math.exp(-safeDt * 9.5);
      beaconState.currentScale = Math.max(0.1, lerp(beaconState.currentScale, beaconState.targetScale, k));
      beaconState.currentBeamH = Math.max(0.2, lerp(beaconState.currentBeamH, beaconState.targetBeamH, k));

      beacon.scale.set(beaconState.currentScale, 1, beaconState.currentScale);
      const outer = beacon.getObjectByName('outerRing');
      const inner = beacon.getObjectByName('innerRing');
      const ripple = beacon.getObjectByName('rippleRing');
      const beam = beacon.getObjectByName('beam');

      if (outer) outer.rotation.y = time * 0.45;
      if (inner) inner.rotation.y = -time * 0.72;
      if (ripple) {
        const rp = (time * 0.65) % 1;
        const rScale = Math.max(0.1, 0.75 + rp * 0.9);
        ripple.scale.set(rScale, 1, rScale);
        ripple.material.opacity = clamp((1 - rp) * 0.52, 0, 1);
      }
      if (beam) {
        beam.scale.set(0.22, beaconState.currentBeamH, 0.22);
      }
      for (let i = 0; i < beaconState.ticks.length; i++) {
        const tk = beaconState.ticks[i];
        const p = (time * 0.34 + tk.phase) % 1;
        tk.mesh.position.y = p * beaconState.currentBeamH * 0.88 + 0.2;
        const sc = Math.max(0.05, lerp(0.85, 0.45, p));
        tk.mesh.scale.set(sc, sc, sc);
        tk.mesh.material.opacity = clamp(Math.sin(p * Math.PI) * 0.78, 0, 1);
      }
    }
  }

  // Initialisation état de départ
  applyEraImmediate(currentEra);
  setVerticalScale(currentVeScale);
  if (scene) scene.add(group);

  const controller = {
    group,
    landmarksGroup,
    metroGroup,
    treesGroup,
    beacon,
    setEra,
    setVerticalScale,
    setMetroVisible,
    setTreesVisible,
    update,
    getTrainTargets,
    getLandmarkMeshes,
    placeBeacon,
    stats: {
      landmarkCount: 16,
      treeCount: placedTrees,
      palmCount: placedPalms,
      stationCount: metroStationCount,
      trainCount: metroTrains.length,
    },
  };

  APP.landmarks = controller;
  return controller;
}
