// Abidjan 3D — Édition Ultime · Moteur de Simulation, Mobilité, Itinéraire A* 3D & Mesure
import * as THREE from 'three';
import {
  U, MW, MH, SX, SZ,
  getGEO, mx, mz, invX, invZ, lonX, latY, xLon, yLat, Y, LL, vecToLatLon, geoDistanceM,
  clamp, lerp, hash, dec, COL,
  SH, emissiveMat, bus, APP,
} from '../core/config.js';

// ============================================================ Utilitaires internes
const _tmpV1 = new THREE.Vector3();
const _tmpV2 = new THREE.Vector3();
const _tmpV3 = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);

// Corridors de référence pour le calcul multimodal (Métro Ligne 1 : Anyama → Aéroport FHB)
const DEFAULT_METRO_CORRIDOR = [
  [5.4945, -4.0518], [5.4680, -4.0435], [5.4420, -4.0360], [5.4245, -4.0280],
  [5.4050, -4.0275], [5.3820, -4.0285], [5.3575, -4.0245], [5.3365, -4.0225],
  [5.3210, -4.0195], [5.3075, -4.0145], [5.3010, -4.0010], [5.2970, -3.9840],
  [5.2940, -3.9630], [5.2760, -3.9520], [5.2610, -3.9380], [5.2585, -3.9300],
];

// Gares lagunaires principales (STL / SOTRA)
const FERRY_TERMINALS = [
  { name: 'Gare Plateau', lat: 5.3145, lon: -4.0165 },
  { name: 'Gare Treichville', lat: 5.3118, lon: -4.0125 },
  { name: 'Gare Abobo-Doumé', lat: 5.3140, lon: -4.0385 },
  { name: 'Gare Blockhauss / Cocody', lat: 5.3260, lon: -4.0080 },
  { name: 'Gare Riviera / Marcory', lat: 5.3155, lon: -3.9720 },
  { name: 'Embarcadère Île Boulay', lat: 5.2910, lon: -4.0610 },
];

function normalizeLatLon(input) {
  if (!input) return null;
  if (Array.isArray(input) && input.length >= 2) {
    return { lat: Number(input[0]), lon: Number(input[1]), name: '' };
  }
  if (typeof input === 'object') {
    if (Number.isFinite(input.lat) && Number.isFinite(input.lon)) {
      return { lat: input.lat, lon: input.lon, name: input.n || input.name || '' };
    }
    if (Number.isFinite(input.x) && Number.isFinite(input.z)) {
      const ll = vecToLatLon(input);
      return { lat: ll.lat, lon: ll.lon, name: '' };
    }
  }
  return null;
}

// ============================================================ Modèle de trafic heures de pointe Abidjan
function computeRushHourMetrics(hour = 16.9, weather = 'sun') {
  const h = ((Number(hour) % 24) + 24) % 24;
  // Pic matinal Abidjan (7h00 – 9h30, pic 8h10)
  const morning = Math.exp(-Math.pow((h - 8.15) / 1.15, 2));
  // Pic du soir (16h50 – 19h50, pic 18h15) — le plus dense (Ponts HKB / ADO / 4e Pont / VGE)
  const evening = Math.exp(-Math.pow((h - 18.2) / 1.35, 2));
  // Activité soutenue en journée (10h – 16h30)
  const midday = Math.exp(-Math.pow((h - 13.0) / 3.6, 2)) * 0.56;
  // Flux nocturne léger
  const nightBase = 0.16;

  const isStorm = weather === 'storm';
  let congestion = clamp(
    nightBase + morning * 0.72 + evening * 0.78 + midday * 0.55 + (isStorm ? 0.12 : 0),
    0.10,
    0.98
  );

  // Facteur de densité de véhicules visibles (0.34 nuit → 1.0 pointe)
  const densityFactor = clamp(0.32 + Math.max(morning * 0.68, evening * 0.68, midday * 0.52), 0.32, 1.0);
  // Facteur de vitesse : lent en heure de pointe, fluide et rapide la nuit
  const speedFactor = clamp(1.34 - congestion * 0.92, 0.34, 1.35) * (isStorm ? 0.76 : 1.0);

  let trafficLevel = 'fluide';
  let trafficLabel = 'Trafic fluide';
  if (congestion >= 0.78) {
    trafficLevel = 'sature';
    trafficLabel = 'Heure de pointe dense';
  } else if (congestion >= 0.56) {
    trafficLevel = 'dense';
    trafficLabel = 'Circulation soutenue';
  } else if (congestion >= 0.34) {
    trafficLevel = 'modere';
    trafficLabel = 'Trafic modéré';
  }

  const avgSpeedKmh = Math.round(clamp(54 * speedFactor, 13, 62));

  return {
    hour: h,
    congestion,
    congestionPct: Math.round(congestion * 100),
    densityFactor,
    speedFactor,
    trafficLevel,
    trafficLabel,
    avgSpeedKmh,
  };
}

// ============================================================ Min-Heap léger pour A* (< 4 ms)
class MinHeap {
  constructor() { this.a = []; }
  get size() { return this.a.length; }
  push(node, f) {
    const a = this.a;
    let i = a.length;
    a.push({ node, f });
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (a[p].f <= f) break;
      a[i] = a[p];
      i = p;
    }
    a[i] = { node, f };
  }
  pop() {
    const a = this.a;
    const top = a[0];
    const last = a.pop();
    if (a.length > 0) {
      let i = 0;
      const n = a.length;
      while (true) {
        let l = (i << 1) + 1;
        let r = l + 1;
        let s = i;
        if (l < n && a[l].f < a[s].f) s = l;
        if (r < n && a[r].f < a[s].f) s = r;
        if (s === i) break;
        a[i] = a[s];
        i = s;
      }
      a[i] = last;
    }
    return top;
  }
}

// ============================================================ Meshes véhicules maritimes & aériens
function createWakeMesh(lengthU, widthU, intensity = 1.0) {
  const geo = new THREE.PlaneGeometry(lengthU, widthU, 1, 1);
  geo.rotateX(-Math.PI / 2);
  // Orienté le long de -X (derrière la poupe du navire qui regarde vers +X)
  geo.translate(-lengthU * 0.5, 0.04, 0);

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: SH.uTime,
      uDay: SH.uDay,
      uNight: SH.uNight,
      uInt: { value: intensity },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime, uDay, uNight, uInt;
      varying vec2 vUv;
      void main() {
        // u=1 à la poupe, u=0 à l'arrière du sillage
        float along = 1.0 - vUv.x; // 0 poupe -> 1 fin
        float lat = abs(vUv.y - 0.5) * 2.0; // 0 axe -> 1 bord

        // Ouverture en V (sillage de Kelvin)
        float spread = mix(0.08, 0.94, pow(along, 0.72));
        float armDist = abs(lat - spread);
        float armWidth = mix(0.09, 0.22, along);
        float vArms = smoothstep(armWidth, 0.0, armDist);

        // Remous central derrière l'hélice
        float centerWash = smoothstep(spread * 0.65, 0.0, lat) * (1.0 - along * 0.75) * 0.48;

        // Ondulations animées qui reculent le long du sillage
        float ripples = 0.65 + 0.35 * sin(along * 26.0 - uTime * 7.5 + lat * 6.0);
        float fade = smoothstep(0.0, 0.07, along) * pow(1.0 - along, 1.35);

        float foam = (vArms * 0.92 + centerWash) * ripples * fade * uInt;
        if (foam < 0.015) discard;

        vec3 dayCol = vec3(0.92, 0.97, 1.0);
        vec3 nightCol = vec3(0.42, 0.64, 0.74);
        vec3 col = mix(nightCol, dayCol, clamp(uDay, 0.15, 1.0));
        gl_FragColor = vec4(col, clamp(foam * 0.78, 0.0, 0.85));
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = 3;
  return mesh;
}

function buildBateauBusMesh(len, wid, accentHex, hullHex = 0xf4f4f2) {
  const g = new THREE.Group();
  const L = len / U;
  const Wd = wid / U;

  // Coque profilée
  const sh = new THREE.Shape();
  sh.moveTo(-L * 0.5, -Wd * 0.48);
  sh.lineTo(L * 0.28, -Wd * 0.48);
  sh.lineTo(L * 0.52, 0);
  sh.lineTo(L * 0.28, Wd * 0.48);
  sh.lineTo(-L * 0.5, Wd * 0.48);
  sh.closePath();

  const hullH = Y(len * 0.055);
  const hullGeo = new THREE.ExtrudeGeometry(sh, { depth: hullH, bevelEnabled: false }).rotateX(-Math.PI / 2);
  const hull = new THREE.Mesh(hullGeo, new THREE.MeshLambertMaterial({ color: hullHex }));
  hull.castShadow = true;
  g.add(hull);

  // Bande de livrée STL / SOTRA
  const stripeH = Y(len * 0.032);
  const stripe = new THREE.Mesh(
    new THREE.BoxGeometry(L * 0.76, stripeH, Wd * 0.92),
    new THREE.MeshLambertMaterial({ color: accentHex })
  );
  stripe.position.set(-L * 0.06, hullH + stripeH * 0.48, 0);
  g.add(stripe);

  // Cabine vitrée lumineuse la nuit
  const cabH = Y(len * 0.055);
  const cab = new THREE.Mesh(
    new THREE.BoxGeometry(L * 0.62, cabH, Wd * 0.78),
    emissiveMat(0x203547, 0xffd28e, 2.2, 0.05)
  );
  cab.position.set(-L * 0.08, hullH + stripeH + cabH * 0.45, 0);
  cab.castShadow = true;
  g.add(cab);

  // Toit blanc de la cabine
  const roof = new THREE.Mesh(
    new THREE.BoxGeometry(L * 0.66, Y(len * 0.016), Wd * 0.84),
    new THREE.MeshLambertMaterial({ color: 0xfbfaf7 })
  );
  roof.position.set(-L * 0.08, hullH + stripeH + cabH + Y(len * 0.008), 0);
  g.add(roof);

  // Feux de navigation (blanc mât + vert tribord + rouge bâbord)
  const mastLamp = new THREE.Mesh(
    new THREE.SphereGeometry(0.11, 6, 5),
    emissiveMat(0xffffff, 0xfff3cc, 7, 0.6)
  );
  mastLamp.position.set(L * 0.14, hullH + stripeH + cabH + Y(len * 0.06), 0);
  g.add(mastLamp);

  const bowLamp = new THREE.Mesh(
    new THREE.SphereGeometry(0.08, 5, 4),
    emissiveMat(0xffffff, 0xffe8b0, 6, 0.4)
  );
  bowLamp.position.set(L * 0.46, hullH + 0.06, 0);
  g.add(bowLamp);

  // Sillage en V animé
  const wake = createWakeMesh(L * 2.8, Wd * 3.4, 0.95);
  wake.position.set(-L * 0.46, 0, 0);
  g.add(wake);

  return g;
}

function buildContainerShipMesh(len, wid, hullHex, docked = false) {
  const g = new THREE.Group();
  const L = len / U;
  const Wd = wid / U;

  const sh = new THREE.Shape();
  sh.moveTo(-L * 0.5, -Wd * 0.5);
  sh.lineTo(L * 0.34, -Wd * 0.5);
  sh.lineTo(L * 0.5, 0);
  sh.lineTo(L * 0.34, Wd * 0.5);
  sh.lineTo(-L * 0.5, Wd * 0.5);
  sh.closePath();

  const hullH = Y(len * 0.052);
  const hull = new THREE.Mesh(
    new THREE.ExtrudeGeometry(sh, { depth: hullH, bevelEnabled: false }).rotateX(-Math.PI / 2),
    new THREE.MeshLambertMaterial({ color: hullHex })
  );
  hull.castShadow = true;
  g.add(hull);

  // Ligne de flottaison rouge brique
  const boot = new THREE.Mesh(
    new THREE.BoxGeometry(L * 0.82, Y(len * 0.014), Wd * 1.01),
    new THREE.MeshLambertMaterial({ color: 0x8f2d22 })
  );
  boot.position.set(-L * 0.06, Y(len * 0.008), 0);
  g.add(boot);

  // Château arrière (passerelle)
  const brH = Y(len * 0.085);
  const bridge = new THREE.Mesh(
    new THREE.BoxGeometry(L * 0.12, brH, Wd * 0.82),
    new THREE.MeshLambertMaterial({ color: 0xf4f3ef })
  );
  bridge.position.set(-L * 0.37, hullH + brH * 0.5, 0);
  bridge.castShadow = true;
  g.add(bridge);

  // Fenêtres passerelle éclairées la nuit
  const brWin = new THREE.Mesh(
    new THREE.BoxGeometry(L * 0.02, Y(len * 0.018), Wd * 0.72),
    emissiveMat(0x1f364d, 0xffe49c, 4.5, 0.1)
  );
  brWin.position.set(-L * 0.305, hullH + brH * 0.8, 0);
  g.add(brWin);

  // Piles de conteneurs multicolores
  const cc = [0xc8472e, 0x2f6fb0, 0xe2a13a, 0x3c8f5a, 0x9b3949, 0x23557a];
  for (let i = 0; i < 9; i++) {
    const hBay = Y(len * (0.024 + 0.028 * hash(i, Math.round(len))));
    const bay = new THREE.Mesh(
      new THREE.BoxGeometry(L * 0.066, hBay, Wd * 0.84),
      new THREE.MeshLambertMaterial({ color: cc[i % cc.length] })
    );
    bay.position.set(-L * 0.25 + i * L * 0.072, hullH + hBay * 0.5, 0);
    bay.castShadow = true;
    g.add(bay);
  }

  // Feu de mât
  const lamp = new THREE.Mesh(
    new THREE.SphereGeometry(0.16 + L * 0.01, 6, 5),
    emissiveMat(0xffffff, 0xfff0c4, 8, 0.5)
  );
  lamp.position.set(-L * 0.37, hullH + brH + Y(len * 0.03), 0);
  g.add(lamp);

  if (!docked) {
    const wake = createWakeMesh(L * 2.1, Wd * 2.6, 1.05);
    wake.position.set(-L * 0.48, 0, 0);
    g.add(wake);
  }

  return g;
}

function buildPirogueMesh(len = 13, wid = 2.6, accentHex = 0xe87b24) {
  const g = new THREE.Group();
  const L = len / U;
  const Wd = wid / U;

  const sh = new THREE.Shape();
  sh.moveTo(-L * 0.5, 0);
  sh.lineTo(-L * 0.28, -Wd * 0.5);
  sh.lineTo(L * 0.28, -Wd * 0.5);
  sh.lineTo(L * 0.5, 0);
  sh.lineTo(L * 0.28, Wd * 0.5);
  sh.lineTo(-L * 0.28, Wd * 0.5);
  sh.closePath();

  const hullH = Y(1.2);
  const hull = new THREE.Mesh(
    new THREE.ExtrudeGeometry(sh, { depth: hullH, bevelEnabled: false }).rotateX(-Math.PI / 2),
    new THREE.MeshLambertMaterial({ color: 0x6b4328 })
  );
  g.add(hull);

  const trim = new THREE.Mesh(
    new THREE.BoxGeometry(L * 0.62, Y(0.5), Wd * 0.85),
    new THREE.MeshLambertMaterial({ color: accentHex })
  );
  trim.position.set(0, hullH + Y(0.22), 0);
  g.add(trim);

  // Petite lanterne à la proue
  const lantern = new THREE.Mesh(
    new THREE.SphereGeometry(0.07, 5, 4),
    emissiveMat(0xffd27d, 0xffaa33, 6.5, 0.2)
  );
  lantern.position.set(L * 0.42, hullH + 0.08, 0);
  g.add(lantern);

  const wake = createWakeMesh(L * 2.5, Wd * 3.0, 0.55);
  wake.position.set(-L * 0.45, 0, 0);
  g.add(wake);

  return g;
}

function buildAirlinerMesh(tailColor = 0xff7e00, accentColor = 0x168b57) {
  const g = new THREE.Group();
  const whiteMat = new THREE.MeshLambertMaterial({ color: 0xf7f7f5 });
  const greyMat = new THREE.MeshLambertMaterial({ color: 0xcbd2da });
  const tailMat = new THREE.MeshLambertMaterial({ color: tailColor });
  const accentMat = new THREE.MeshLambertMaterial({ color: accentColor });

  // Fuselage
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.45, 5.8, 5, 12).rotateZ(Math.PI / 2), whiteMat);
  g.add(body);

  // Bande de fuselage colorée
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.14, 0.92), accentMat);
  stripe.position.set(-0.1, -0.05, 0);
  g.add(stripe);

  // Ailes principales légèrement en flèche
  const wingL = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.09, 3.6), greyMat);
  wingL.position.set(0.05, -0.05, 1.9);
  wingL.rotation.y = -0.28;
  g.add(wingL);

  const wingR = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.09, 3.6), greyMat);
  wingR.position.set(0.05, -0.05, -1.9);
  wingR.rotation.y = 0.28;
  g.add(wingR);

  // Winglets colorés
  const wlL = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.55, 0.07), tailMat);
  wlL.position.set(-0.42, 0.22, 3.6);
  const wlR = wlL.clone();
  wlR.position.z = -3.6;
  g.add(wlL, wlR);

  // Deux réacteurs sous les ailes
  const engGeo = new THREE.CylinderGeometry(0.2, 0.18, 1.05, 8).rotateZ(Math.PI / 2);
  const engL = new THREE.Mesh(engGeo, whiteMat);
  engL.position.set(0.35, -0.32, 1.35);
  const engR = engL.clone();
  engR.position.z = -1.35;
  g.add(engL, engR);

  // Empennage horizontal & dérive verticale
  const hStab = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.07, 2.5), greyMat);
  hStab.position.set(-2.95, 0.05, 0);
  g.add(hStab);

  const fin = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.45, 0.09), tailMat);
  fin.position.set(-2.9, 0.72, 0);
  fin.rotation.z = 0.18;
  g.add(fin);

  // Phares d'atterrissage & feux de position / stroboscope
  const landingLight = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 6, 5),
    emissiveMat(0xffffff, 0xfff8dc, 12, 3.5)
  );
  landingLight.position.set(3.25, -0.18, 0);
  landingLight.name = 'landingLight';
  g.add(landingLight);

  const strobe = new THREE.Mesh(
    new THREE.SphereGeometry(0.15, 6, 5),
    emissiveMat(0xff3830, 0xff2a20, 10, 2.5)
  );
  strobe.position.set(-0.3, -0.5, 0);
  strobe.name = 'strobe';
  g.add(strobe);

  const navPort = new THREE.Mesh(new THREE.SphereGeometry(0.1, 5, 4), emissiveMat(0xff2a2a, 0xff2a2a, 8, 1.5));
  navPort.position.set(-0.4, 0.12, -3.6);
  const navStbd = new THREE.Mesh(new THREE.SphereGeometry(0.1, 5, 4), emissiveMat(0x2aff6a, 0x2aff6a, 8, 1.5));
  navStbd.position.set(-0.4, 0.12, 3.6);
  g.add(navPort, navStbd);

  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return g;
}

function buildHelicopterMesh() {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshLambertMaterial({ color: 0xf7f3ea });
  const amberMat = new THREE.MeshLambertMaterial({ color: 0xff8a1f });
  const darkMat = new THREE.MeshLambertMaterial({ color: 0x1e2836 });

  // Cabine profilée
  const cabin = new THREE.Mesh(new THREE.SphereGeometry(0.75, 10, 8), bodyMat);
  cabin.scale.set(1.9, 0.92, 0.9);
  g.add(cabin);

  // Verrière panoramique
  const glass = new THREE.Mesh(
    new THREE.SphereGeometry(0.72, 10, 8),
    emissiveMat(0x1f4b66, 0x56ccf2, 1.6, 0.12)
  );
  glass.scale.set(1.25, 0.72, 0.86);
  glass.position.set(0.55, 0.12, 0);
  g.add(glass);

  // Bande ambre
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.18, 1.38), amberMat);
  stripe.position.set(-0.05, -0.05, 0);
  g.add(stripe);

  // Poutre de queue & dérive
  const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.22, 2.7, 7).rotateZ(Math.PI / 2), bodyMat);
  boom.position.set(-2.2, 0.15, 0);
  g.add(boom);

  const tailFin = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.85, 0.08), amberMat);
  tailFin.position.set(-3.45, 0.35, 0);
  g.add(tailFin);

  // Patins d'atterrissage
  for (const sz of [-0.55, 0.55]) {
    const skid = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.08, 0.09), darkMat);
    skid.position.set(0.1, -0.82, sz);
    g.add(skid);
  }

  // Rotor principal (4 pales tournantes)
  const mainRotor = new THREE.Group();
  mainRotor.position.set(0.05, 0.88, 0);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.35, 6), darkMat);
  mast.position.y = -0.14;
  mainRotor.add(mast);
  const blade1 = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.04, 0.16), darkMat);
  const blade2 = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.04, 4.4), darkMat);
  mainRotor.add(blade1, blade2);
  // Disque de flou subtil du rotor
  const blurDisk = new THREE.Mesh(
    new THREE.RingGeometry(0.4, 2.18, 24).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0xe8eef5, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false })
  );
  mainRotor.add(blurDisk);
  g.add(mainRotor);

  // Rotor anti-couple de queue
  const tailRotor = new THREE.Group();
  tailRotor.position.set(-3.45, 0.38, 0.14);
  const tb1 = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.07, 0.04), darkMat);
  const tb2 = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.82, 0.04), darkMat);
  tailRotor.add(tb1, tb2);
  g.add(tailRotor);

  // Feu stroboscopique
  const strobe = new THREE.Mesh(
    new THREE.SphereGeometry(0.13, 6, 5),
    emissiveMat(0xffffff, 0xffaa33, 9, 2.5)
  );
  strobe.position.set(-3.45, 0.82, 0);
  g.add(strobe);

  g.traverse(o => { if (o.isMesh && o !== blurDisk) o.castShadow = true; });
  return { group: g, mainRotor, tailRotor, strobe };
}

// ============================================================ Graphe routier spatial pour A* 3D
function buildRoadGraph(paths) {
  const GEO = getGEO();
  const CELL = 45; // 45 m — ~7 700 nœuds, construction < 10 ms, 97.5 % connecté
  const nodeMap = new Map();
  const nodes = []; // { x, y, elevY, adj: [{ to, d, w, bridge, cls }] }

  const getNode = (xm, ym, elevY = 0.08) => {
    const gx = Math.round(xm / CELL);
    const gy = Math.round(ym / CELL);
    const key = gx * 100000 + gy;
    let id = nodeMap.get(key);
    if (id === undefined) {
      id = nodes.length;
      nodeMap.set(key, id);
      nodes.push({ x: xm, y: ym, elevY, adj: [] });
    } else if (elevY > nodes[id].elevY) {
      nodes[id].elevY = elevY;
    }
    return id;
  };

  const addEdge = (a, b, d, cls, isBridge, isOneway) => {
    if (a === b || d < 1) return;
    const speedWeight = [0.74, 0.84, 1.0, 1.15, 1.35][cls] || 1.15;
    const wFwd = d * speedWeight;
    const wRev = d * speedWeight * (isOneway ? 1.45 : 1.0);
    nodes[a].adj.push({ to: b, d, w: wFwd, bridge: isBridge, cls });
    nodes[b].adj.push({ to: a, d, w: wRev, bridge: isBridge, cls });
  };

  // 1) Ingest world.paths en priorité : ils portent l'élévation 3D exacte des tabliers de ponts
  if (Array.isArray(paths) && paths.length) {
    for (let pi = 0; pi < paths.length; pi++) {
      const p = paths[pi];
      const fl = p.fl;
      if (!fl || fl.length < 6) continue;
      let prevId = -1, px = 0, py = 0;
      for (let i = 0; i < fl.length; i += 3) {
        const xm = invX(fl[i]);
        const ym = invZ(fl[i + 2]);
        const elevY = fl[i + 1];
        const id = getNode(xm, ym, elevY);
        if (prevId !== -1 && id !== prevId) {
          const d = Math.hypot(xm - px, ym - py);
          addEdge(prevId, id, d, p.c ?? 2, elevY > 0.35, !!p.o);
        }
        prevId = id;
        px = xm;
        py = ym;
      }
    }
  }

  // 2) Compléter avec toutes les voies de GEO.roads (bretelles r.l et tertiaires c=4) pour raccorder 100 % des échangeurs
  if (GEO && Array.isArray(GEO.roads)) {
    for (let ri = 0; ri < GEO.roads.length; ri++) {
      const r = GEO.roads[ri];
      if (!r || !r.p) continue;
      // Si world.paths existe déjà, on n'a besoin que des liens/bretelles ou classe 4 (sinon on ingère tout)
      if (paths && paths.length && r.c <= 3 && !r.l) continue;
      const pts = dec(r.p);
      const isBridge = !!r.b;
      const estElev = isBridge ? 0.08 + Y(Math.min(18, 5 + 4.5 * r.b)) : 0.08;
      let prevId = -1, px = 0, py = 0;
      for (let i = 0; i < pts.length; i += 2) {
        const xm = pts[i];
        const ym = pts[i + 1];
        const edgeFade = (i === 0 || i >= pts.length - 2) ? 0.08 : estElev;
        const id = getNode(xm, ym, edgeFade);
        if (prevId !== -1 && id !== prevId) {
          const d = Math.hypot(xm - px, ym - py);
          addEdge(prevId, id, d, r.c ?? 3, isBridge, !!r.o);
        }
        prevId = id;
        px = xm;
        py = ym;
      }
    }
  }

  // 3) Identifier la composante connexe principale (Plateau → toute l'agglomération)
  const comp = new Int32Array(nodes.length).fill(-1);
  let mainComp = 0;
  let mainSize = 0;
  let cid = 0;
  const queue = [];
  for (let i = 0; i < nodes.length; i++) {
    if (comp[i] !== -1) continue;
    comp[i] = cid;
    queue.length = 0;
    queue.push(i);
    for (let qi = 0; qi < queue.length; qi++) {
      const u = queue[qi];
      const adj = nodes[u].adj;
      for (let j = 0; j < adj.length; j++) {
        const v = adj[j].to;
        if (comp[v] === -1) {
          comp[v] = cid;
          queue.push(v);
        }
      }
    }
    if (queue.length > mainSize) {
      mainSize = queue.length;
      mainComp = cid;
    }
    cid++;
  }

  function findNearestNode(xm, ym, requireMainComp = true) {
    let best = -1;
    let bestD2 = Infinity;
    for (let i = 0; i < nodes.length; i++) {
      if (requireMainComp && comp[i] !== mainComp) continue;
      const dx = nodes[i].x - xm;
      const dy = nodes[i].y - ym;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) {
        bestD2 = d2;
        best = i;
      }
    }
    return { id: best, distM: Math.sqrt(bestD2) };
  }

  function shortestPath(startId, goalId) {
    const N = nodes.length;
    if (startId < 0 || goalId < 0 || startId >= N || goalId >= N) return null;
    if (startId === goalId) return [startId];

    const gScore = new Float64Array(N);
    gScore.fill(Infinity);
    const parent = new Int32Array(N).fill(-1);
    const closed = new Uint8Array(N);

    const gx = nodes[goalId].x;
    const gy = nodes[goalId].y;
    const h = id => Math.hypot(nodes[id].x - gx, nodes[id].y - gy) * 0.72;

    gScore[startId] = 0;
    const heap = new MinHeap();
    heap.push(startId, h(startId));

    let expansions = 0;
    while (heap.size > 0 && expansions < 60000) {
      const cur = heap.pop().node;
      if (cur === goalId) {
        const path = [];
        let p = cur;
        while (p !== -1) {
          path.push(p);
          p = parent[p];
        }
        path.reverse();
        return path;
      }
      if (closed[cur]) continue;
      closed[cur] = 1;
      expansions++;

      const baseG = gScore[cur];
      const adj = nodes[cur].adj;
      for (let i = 0; i < adj.length; i++) {
        const e = adj[i];
        if (closed[e.to]) continue;
        const tent = baseG + e.w;
        if (tent < gScore[e.to]) {
          gScore[e.to] = tent;
          parent[e.to] = cur;
          heap.push(e.to, tent + h(e.to));
        }
      }
    }
    return null;
  }

  return { nodes, comp, mainComp, findNearestNode, shortestPath };
}

// ============================================================ Ruban 3D d'itinéraire animé & balises
function buildRouteRibbon(points3D) {
  const group = new THREE.Group();
  if (!points3D || points3D.length < 2) return { group, mat: null, pins: [] };

  // Rééchantillonnage doux pour des virages nets et une densité uniforme de chevrons
  const curve = new THREE.CatmullRomCurve3(points3D, false, 'centripetal', 0.35);
  const approxLen = curve.getLength();
  const steps = clamp(Math.ceil(approxLen / 2.8), 28, 700);
  const pts = curve.getPoints(steps);

  const halfW = 1.65; // ~16.5 m de ruban lumineux lisible en vue aérienne
  const pos = [];
  const uvs = [];
  const idx = [];
  let accum = 0;

  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    if (i > 0) accum += p.distanceTo(pts[i - 1]);
    const prev = pts[Math.max(0, i - 1)];
    const next = pts[Math.min(pts.length - 1, i + 1)];
    const tx = next.x - prev.x;
    const tz = next.z - prev.z;
    const tl = Math.hypot(tx, tz) || 1;
    const nx = (-tz / tl) * halfW;
    const nz = (tx / tl) * halfW;

    const y = p.y;
    pos.push(p.x + nx, y, p.z + nz, p.x - nx, y, p.z - nz);
    uvs.push(accum, 0, accum, 1);

    if (i > 0) {
      const b = i * 2;
      idx.push(b - 2, b - 1, b, b - 1, b + 1, b);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(idx);

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: SH.uTime,
      uNight: SH.uNight,
      uTotalLen: { value: Math.max(1, accum) },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime, uNight, uTotalLen;
      varying vec2 vUv;
      void main() {
        float s = vUv.x;
        float v = vUv.y;
        float progress = clamp(s / uTotalLen, 0.0, 1.0);
        float edgeDist = abs(v - 0.5) * 2.0; // 0 centre -> 1 bord

        // Dégradé émeraude (départ) -> cyan -> ambre (arrivée)
        vec3 cStart = vec3(0.12, 0.85, 0.68);
        vec3 cMid   = vec3(0.32, 0.80, 0.98);
        vec3 cEnd   = vec3(1.00, 0.58, 0.14);
        vec3 baseCol = progress < 0.5
          ? mix(cStart, cMid, progress * 2.0)
          : mix(cMid, cEnd, (progress - 0.5) * 2.0);

        // Chevrons animés qui avancent vers la destination
        float chevCoord = s * 0.16 - uTime * 2.8 - edgeDist * 0.65;
        float chev = smoothstep(0.55, 0.92, sin(chevCoord * 6.28318) * 0.5 + 0.5);

        // Impulsion lumineuse qui parcourt tout l'itinéraire
        float wave = pow(0.5 + 0.5 * sin(progress * 10.0 - uTime * 2.2), 6.0);

        // Liserés brillants sur les bords du ruban
        float rim = smoothstep(0.65, 0.96, edgeDist);
        float bodyMask = 1.0 - smoothstep(0.86, 1.0, edgeDist);

        vec3 col = baseCol * (1.15 + uNight * 1.15) + vec3(1.0, 0.96, 0.88) * (chev * 0.72 + wave * 0.55 + rim * 0.45);
        float alpha = bodyMask * (0.62 + chev * 0.34 + rim * 0.25);

        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.96));
      }
    `,
  });

  const ribbon = new THREE.Mesh(geo, mat);
  ribbon.renderOrder = 7;
  ribbon.frustumCulled = false;
  group.add(ribbon);

  // Ligne de crête centrale surélevée pour visibilité à très haute altitude
  const corePts = pts.map(p => new THREE.Vector3(p.x, p.y + 0.35, p.z));
  const coreGeo = new THREE.BufferGeometry().setFromPoints(corePts);
  const coreLine = new THREE.Line(
    coreGeo,
    new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.78, depthWrite: false })
  );
  coreLine.renderOrder = 8;
  group.add(coreLine);

  // Épingles 3D Départ (émeraude) et Arrivée (ambre)
  const makePin = (pos3, colorHex) => {
    const pin = new THREE.Group();
    pin.position.set(pos3.x, pos3.y, pos3.z);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(2.2, 3.3, 32).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false })
    );
    ring.position.y = 0.25;
    ring.name = 'pulseRing';
    pin.add(ring);

    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.14, 9.5, 10),
      new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.85 })
    );
    stem.position.y = 4.75;
    pin.add(stem);

    const orb = new THREE.Mesh(
      new THREE.SphereGeometry(1.75, 16, 12),
      new THREE.MeshBasicMaterial({ color: colorHex })
    );
    orb.position.y = 10.2;
    orb.name = 'orb';
    pin.add(orb);

    const halo = new THREE.Mesh(
      new THREE.SphereGeometry(2.45, 14, 10),
      new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.28, depthWrite: false })
    );
    halo.position.y = 10.2;
    pin.add(halo);

    pin.renderOrder = 9;
    return pin;
  };

  const startPin = makePin(pts[0], 0x1fc8a9);
  const endPin = makePin(pts[pts.length - 1], 0xff8a1f);
  group.add(startPin, endPin);

  return { group, mat, curve, pins: [startPin, endPin] };
}

// ============================================================ Création du contrôleur de simulation
export function createSimulation(world, placesData = null) {
  const scene = world?.scene || APP.scene;
  const renderer = world?.renderer || APP.renderer;
  const paths = Array.isArray(world?.paths) ? world.paths : [];
  const isWaterFn = typeof world?.isWater === 'function' ? world.isWater : () => false;

  const metroStations = Array.isArray(placesData?.METRO_STATIONS) ? placesData.METRO_STATIONS : null;
  const metroSpine = metroStations && metroStations.length >= 2
    ? metroStations.map(s => [s.lat, s.lon])
    : DEFAULT_METRO_CORRIDOR;

  let currentHour = APP.state?.hour ?? 16.9;
  let currentWeather = APP.state?.weather ?? 'sun';
  let trafficDensityMult = 1.0;

  // ------------------------------------------------------------------
  // 1. SMART RUSH-HOUR ROAD TRAFFIC (3 800 véhicules)
  // ------------------------------------------------------------------
  const MAX_CARS = 3800;
  let traffic = null;

  function buildTraffic() {
    if (!paths.length || !scene) return;

    const weights = paths.map(p => p.len * (p.c < 2 ? 2.4 : p.c === 2 ? 1.5 : 1.0));
    const totalWeight = weights.reduce((s, w) => s + w, 0) || 1;

    const cars = [];
    const pos = new Float32Array(MAX_CARS * 3);
    const dayCol = new Float32Array(MAX_CARS * 3);
    const nightCol = new Float32Array(MAX_CARS * 3);
    const sizes = new Float32Array(MAX_CARS);

    // Palette réaliste d'Abidjan : taxis orange woro-woro/compteurs, bus SOTRA, véhicules urbains
    const taxiOrange = COL('#ff7a14');
    const busSotra = COL('#1b9968');
    const busBlue = COL('#2a76bd');
    const carWhites = [COL('#f4f2ec'), COL('#d5dae0'), COL('#98a2ad'), COL('#46505c'), COL('#e6d4b3')];

    for (let i = 0; i < MAX_CARS; i++) {
      let r = hash(i, 51) * totalWeight;
      let pi = 0;
      for (; pi < paths.length - 1; pi++) {
        r -= weights[pi];
        if (r <= 0) break;
      }
      const p = paths[pi];
      const dir = p.o ? 1 : (hash(i, 52) > 0.5 ? 1 : -1);
      const baseSpeed = (p.c < 2 ? 2.9 : p.c === 2 ? 2.1 : 1.45) * (0.72 + hash(i, 54) * 0.58);
      cars.push({
        p,
        s: hash(i, 53) * p.len,
        baseV: baseSpeed * dir,
        dir,
        k: 0,
      });

      // Couleur de jour
      const kindR = hash(i, 61);
      let cDay;
      let sz = 1.0;
      if (kindR < 0.27) {
        cDay = taxiOrange; // Taxis compteurs / woro-woro orange d'Abidjan
        sz = 1.05;
      } else if (kindR < 0.36) {
        cDay = kindR < 0.315 ? busSotra : busBlue; // Bus SOTRA
        sz = 1.42;
      } else {
        cDay = carWhites[Math.floor(hash(i, 62) * carWhites.length) % carWhites.length];
        sz = 0.92 + hash(i, 63) * 0.2;
      }
      dayCol[i * 3] = cDay.r;
      dayCol[i * 3 + 1] = cDay.g;
      dayCol[i * 3 + 2] = cDay.b;

      // Couleur de nuit (phares blanc-chaud vs feux arrière rubis)
      const head = dir > 0;
      nightCol[i * 3] = 1.0;
      nightCol[i * 3 + 1] = head ? 0.93 : 0.16;
      nightCol[i * 3 + 2] = head ? 0.76 : 0.10;
      sizes[i] = sz;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(dayCol, 3));
    geo.setAttribute('aNightCol', new THREE.BufferAttribute(nightCol, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));

    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uNight: SH.uNight,
        uDay: SH.uDay,
        uPx: { value: renderer ? renderer.getPixelRatio() : 1.5 },
      },
      vertexShader: `
        attribute vec3 color;
        attribute vec3 aNightCol;
        attribute float aSize;
        varying vec3 vDayC;
        varying vec3 vNightC;
        uniform float uNight, uPx;
        void main() {
          vDayC = color;
          vNightC = aNightCol;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          float basePt = mix(170.0, 350.0, uNight) * aSize;
          gl_PointSize = clamp(uPx * basePt / max(1.0, -mv.z), 1.6, 10.5);
        }
      `,
      fragmentShader: `
        varying vec3 vDayC;
        varying vec3 vNightC;
        uniform float uNight, uDay;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          float a = smoothstep(0.5, 0.12, d);
          if (a < 0.02) discard;
          vec3 dayTone = vDayC * mix(0.65, 1.08, uDay);
          vec3 nightTone = vNightC * 3.35;
          vec3 col = mix(dayTone, nightTone, smoothstep(0.08, 0.85, uNight));
          gl_FragColor = vec4(col, a * mix(0.92, 1.0, uNight));
        }
      `,
    });

    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    points.renderOrder = 6;
    scene.add(points);

    traffic = { cars, pos, geo, mat, mesh: points, activeCount: MAX_CARS };
  }

  // ------------------------------------------------------------------
  // 2. FLOTTE MARITIME LAGUNAIRE (6+ Bateaux-Bus + Cargo + Pirogues)
  // ------------------------------------------------------------------
  const fleetGroup = new THREE.Group();
  fleetGroup.name = 'AbidjanFleet';
  if (scene) scene.add(fleetGroup);

  const vessels = []; // { id, name, type, icon, mesh, curve, speed, t, y, pos, dir }

  const isOpenWater = (lat, lon, margin = 20) => {
    const xm = lonX(lon);
    const ym = latY(lat);
    return (
      isWaterFn(xm, ym) &&
      isWaterFn(xm + margin, ym) &&
      isWaterFn(xm - margin, ym) &&
      isWaterFn(xm, ym + margin) &&
      isWaterFn(xm, ym - margin)
    );
  };

  function addVesselRoute(cfg) {
    const { id, name, type, icon, pts, speed, mesh, loop = true, startT = null, margin = 20 } = cfg;
    const good = pts.filter(p => isOpenWater(p[0], p[1], margin));
    // Repli souple (centre seul) si la marge 20 m était trop stricte sur un bras étroit
    const finalPts = good.length >= 2 ? good : pts.filter(p => isWaterFn(lonX(p[1]), latY(p[0])));
    if (finalPts.length < 2) return null;

    const curvePts = finalPts.map(p => LL(p[0], p[1]));
    const curve = new THREE.CatmullRomCurve3(curvePts, loop, 'centripetal', 0.5);
    const len = Math.max(1, curve.getLength());
    const t0 = startT !== null ? startT : hash(finalPts.length + vessels.length * 13, Math.round(speed * 10));

    fleetGroup.add(mesh);
    const v = {
      id,
      name,
      type,
      icon,
      mesh,
      curve,
      speed: speed / len,
      t: t0 % 1,
      loop,
      y: 0.03,
      pos: curve.getPointAt(t0 % 1).clone(),
      dir: curve.getTangentAt(t0 % 1).clone().normalize(),
    };
    vessels.push(v);
    return v;
  }

  // Convertit une ligne ouverte (gare → gare) en boucle aller/retour légèrement décalée (~offsetM)
  // pour que le bateau fasse demi-tour en douceur au lieu de pivoter sur place.
  function shuttleLoop(waypoints, offsetM = 28) {
    const n = waypoints.length;
    if (n < 2) return waypoints.slice();
    const KX = getGEO().KX || 110835;
    const KY = getGEO().KY || 110574;
    const side = sign => waypoints.map((p, i) => {
      const a = waypoints[Math.max(0, i - 1)];
      const b = waypoints[Math.min(n - 1, i + 1)];
      const dx = (b[1] - a[1]) * KX;
      const dy = (b[0] - a[0]) * KY;
      const l = Math.hypot(dx, dy) || 1;
      // normale (−dy, dx) en mètres, reconvertie en degrés
      return [p[0] + (sign * dx / l) * offsetM / KY, p[1] + (sign * -dy / l) * offsetM / KX];
    });
    const out = side(1);
    const back = side(-1).reverse();
    const loop = out.concat(back);
    const allWet = loop.every(p => isWaterFn(lonX(p[1]), latY(p[0])));
    return allWet ? loop : waypoints.concat(waypoints.slice(1, -1).reverse());
  }

  function buildFleet() {
    // --- Lignes officielles STL / SOTRA de places.js (points validés dans l'eau par le chercheur) ---
    const FERRY_MAP = {
      'stl-abobodoume': { id: 'ferry-stl-yop', len: 28, wid: 7.0, speed: 3.2 },
      'sotra-treichville': { id: 'ferry-treich', len: 24, wid: 6.0, speed: 1.6 },
      'sotra-blockhauss': { id: 'ferry-cocody', len: 26, wid: 6.5, speed: 3.0 },
      'stl-riviera': { id: 'ferry-riviera', len: 26, wid: 6.4, speed: 3.6 },
    };
    const usedIds = new Set();
    const lines = Array.isArray(placesData?.FERRY_LINES) ? placesData.FERRY_LINES : [];
    lines.forEach((line, idx) => {
      if (!line || !Array.isArray(line.waypoints) || line.waypoints.length < 2) return;
      const spec = FERRY_MAP[line.id] || { id: `ferry-${line.id || idx}`, len: 25, wid: 6.2, speed: 3.0 };
      const accent = line.color ? new THREE.Color(line.color).getHex() : 0xff8a1f;
      const v = addVesselRoute({
        id: spec.id,
        name: `Bateau-Bus ${line.operator || 'STL'} · ${line.name || 'Lagune Ébrié'}`,
        type: 'ferry',
        icon: '⛴️',
        pts: shuttleLoop(line.waypoints),
        speed: spec.speed,
        mesh: buildBateauBusMesh(spec.len, spec.wid, accent),
        startT: (idx * 0.27 + 0.1) % 1,
        margin: 8,
      });
      if (v) usedIds.add(spec.id);
    });

    // --- Bateaux-Bus STL / SOTRA de repli + lignes complémentaires sur la Lagune Ébrié ---
    if (!usedIds.has('ferry-stl-yop')) addVesselRoute({
      id: 'ferry-stl-yop',
      name: 'Bateau-Bus STL · Plateau ↔ Abobo-Doumé',
      type: 'ferry',
      icon: '⛴️',
      pts: [
        [5.31300, -4.02400], [5.31120, -4.03300], [5.32350, -4.03450],
        [5.32600, -4.03450], [5.31850, -4.03250], [5.31250, -4.02600],
      ],
      speed: 3.4,
      mesh: buildBateauBusMesh(28, 7.0, 0xff8a1f),
      startT: 0.12,
    });

    if (!usedIds.has('ferry-treich')) addVesselRoute({
      id: 'ferry-treich',
      name: 'Bateau-Bus SOTRA · Plateau ↔ Treichville',
      type: 'ferry',
      icon: '⛴️',
      pts: [
        [5.31430, -4.01650], [5.31440, -4.01300], [5.31400, -4.01060], [5.31480, -4.01350],
      ],
      speed: 2.6,
      mesh: buildBateauBusMesh(25, 6.2, 0x1fa86e),
      startT: 0.35,
    });

    if (!usedIds.has('ferry-cocody')) addVesselRoute({
      id: 'ferry-cocody',
      name: 'Bateau-Bus · Plateau ↔ Blockhauss / Cocody',
      type: 'ferry',
      icon: '⛴️',
      pts: [
        [5.31550, -4.00950], [5.32350, -4.01180], [5.32780, -4.01240],
        [5.33250, -4.01450], [5.32950, -4.01350], [5.31700, -4.01020],
      ],
      speed: 3.1,
      mesh: buildBateauBusMesh(26, 6.5, 0x1fc8a9),
      startT: 0.58,
    });

    if (!usedIds.has('ferry-riviera')) addVesselRoute({
      id: 'ferry-riviera',
      name: 'Bateau-Bus · Cocody Riviera ↔ Marcory',
      type: 'ferry',
      icon: '⛴️',
      pts: [
        [5.31600, -3.95300], [5.31900, -3.96600], [5.31500, -3.97800],
        [5.31300, -3.98100], [5.31800, -3.96000],
      ],
      speed: 3.3,
      mesh: buildBateauBusMesh(26, 6.4, 0x2f7ec4),
      startT: 0.22,
    });

    addVesselRoute({
      id: 'ferry-abobo-treich',
      name: 'Bateau-Bus STL · Abobo-Doumé ↔ Treichville',
      type: 'ferry',
      icon: '⛴️',
      pts: [
        [5.31120, -4.03300], [5.30900, -4.02700], [5.31300, -4.01650], [5.31150, -4.02450],
      ],
      speed: 3.0,
      mesh: buildBateauBusMesh(26, 6.5, 0xffa03b),
      startT: 0.72,
    });

    addVesselRoute({
      id: 'ferry-boulay',
      name: 'Navette Lagune · Plateau ↔ Île Boulay',
      type: 'ferry',
      icon: '⛴️',
      pts: [
        [5.31050, -4.02400], [5.30400, -4.03400], [5.29700, -4.04700],
        [5.29300, -4.06000], [5.29800, -4.05400], [5.30600, -4.03800],
      ],
      speed: 3.6,
      mesh: buildBateauBusMesh(24, 6.0, 0xe8b938),
      startT: 0.44,
    });

    addVesselRoute({
      id: 'ferry-est',
      name: 'Bateau-Bus · Riviera ↔ Lagune Est',
      type: 'ferry',
      icon: '⛴️',
      pts: [
        [5.31600, -3.95300], [5.31850, -3.93800], [5.32200, -3.92200], [5.31700, -3.94500],
      ],
      speed: 3.2,
      mesh: buildBateauBusMesh(24, 6.0, 0x26b0c9),
      startT: 0.84,
    });

    // --- Porte-Conteneurs en transit dans le Canal de Vridi & Port Autonome ---
    addVesselRoute({
      id: 'ship-vridi',
      name: 'Porte-Conteneurs · Canal de Vridi',
      type: 'ship',
      icon: '🚢',
      pts: [
        [5.2150, -4.0040], [5.2400, -4.0044], [5.2520, -4.0050],
        [5.2760, -4.0160], [5.2900, -4.0210], [5.2760, -4.0170],
        [5.2520, -4.0052], [5.2400, -4.0046],
      ],
      speed: 2.3,
      mesh: buildContainerShipMesh(240, 34, 0x1e3a5f, false),
      startT: 0.18,
    });

    addVesselRoute({
      id: 'ship-feeder',
      name: 'Cargo Feeder · Port Autonome',
      type: 'ship',
      icon: '🚢',
      pts: [
        [5.2720, -4.0165], [5.2820, -4.0200], [5.2940, -4.0255],
        [5.3010, -4.0290], [5.2920, -4.0240], [5.2800, -4.0185],
      ],
      speed: 1.7,
      mesh: buildContainerShipMesh(170, 26, 0x2a4d5c, false),
      startT: 0.61,
    });

    // --- 3 Navires cargos à quai (Port Autonome / TC1 / TC2) ---
    const dockedSpecs = [
      [5.27480, -4.01420, Math.PI / 2, 0x7a2e2e],
      [5.26980, -4.01420, Math.PI / 2, 0x234a3a],
      [5.29500, -4.02080, 1.2, 0x2a2f3a],
    ];
    for (const [la, lo, rot, colHex] of dockedSpecs) {
      if (!isOpenWater(la, lo, 15)) continue;
      const s = buildContainerShipMesh(205, 29, colHex, true);
      s.position.copy(LL(la, lo));
      s.position.y = 0.03;
      s.rotation.y = rot;
      fleetGroup.add(s);
    }

    // --- 4 Pirogues traditionnelles autour de l'Île Boulay & Baie du Banco ---
    const pirogueRoutes = [
      {
        id: 'pirogue-boulay-n',
        name: 'Pirogue · Île Boulay Nord',
        pts: [[5.2925, -4.0720], [5.2950, -4.0820], [5.2935, -4.0930], [5.2915, -4.0750]],
        col: 0xe87b24,
      },
      {
        id: 'pirogue-boulay-e',
        name: 'Pirogue · Île Boulay Est',
        pts: [[5.2710, -4.0535], [5.2765, -4.0580], [5.2735, -4.0500], [5.2695, -4.0515]],
        col: 0x28a47c,
      },
      {
        id: 'pirogue-banco',
        name: 'Pirogue · Baie du Banco',
        pts: [[5.3260, -4.0345], [5.3315, -4.0355], [5.3355, -4.0370], [5.3305, -4.0340]],
        col: 0x3b86c4,
      },
      {
        id: 'pirogue-lagune-w',
        name: 'Pirogue · Lagune Ébrié',
        pts: [[5.2970, -4.0470], [5.2940, -4.0580], [5.2995, -4.0650], [5.3025, -4.0530]],
        col: 0xd9a62e,
      },
    ];
    pirogueRoutes.forEach((pr, idx) => {
      addVesselRoute({
        id: pr.id,
        name: pr.name,
        type: 'pirogue',
        icon: '🛶',
        pts: pr.pts,
        speed: 1.45 + idx * 0.15,
        mesh: buildPirogueMesh(14, 2.8, pr.col),
        startT: idx * 0.25,
        margin: 12,
      });
    });
  }

  // ------------------------------------------------------------------
  // 3. SIMULATION AÉRIENNE (2 Avions de ligne alternés + 1 Hélicoptère Panoramique)
  // ------------------------------------------------------------------
  const airGroup = new THREE.Group();
  airGroup.name = 'AbidjanAirspace';
  if (scene) scene.add(airGroup);

  const aircraft = {
    takeoff: null,
    landing: null,
    heli: null,
  };

  function buildAirspace() {
    const GEO = getGEO();
    const runways = GEO?.land?.runway || [];
    let rwA = LL(5.24870, -3.93100);
    let rwB = LL(5.27379, -3.92070);
    if (runways.length) {
      const mainRw = runways.map(r => dec(r.p)).sort((a, b) => b.length - a.length)[0];
      if (mainRw && mainRw.length >= 4) {
        rwA = new THREE.Vector3(mx(mainRw[0]), 0, mz(mainRw[1]));
        rwB = new THREE.Vector3(mx(mainRw[mainRw.length - 2]), 0, mz(mainRw[mainRw.length - 1]));
      }
    }
    const rwDir = rwB.clone().sub(rwA).normalize();
    const rwLen = rwA.distanceTo(rwB);
    // Vecteur perpendiculaire à droite de la piste (vers l'est/océan pour virage panoramique)
    const rwRight = new THREE.Vector3(-rwDir.z, 0, rwDir.x).normalize();

    // --- Avion 1 : Décollage Port-Bouët (ABJ) + montée & virage panoramique ---
    const jetTakeoff = buildAirlinerMesh(0xff7e00, 0x168b57);
    airGroup.add(jetTakeoff);
    aircraft.takeoff = {
      id: 'plane-takeoff',
      name: 'Avion · Décollage ABJ',
      type: 'air',
      icon: '🛫',
      mesh: jetTakeoff,
      rwA,
      rwB,
      rwDir,
      rwRight,
      rwLen,
      t: 0.22,
      pos: rwA.clone(),
      dir: rwDir.clone(),
    };

    // --- Avion 2 : Approche finale & atterrissage ABJ (décalé d'un demi-cycle) ---
    const jetLanding = buildAirlinerMesh(0x137d5c, 0xff8a1f);
    airGroup.add(jetLanding);
    aircraft.landing = {
      id: 'plane-landing',
      name: 'Avion · Approche & Atterrissage ABJ',
      type: 'air',
      icon: '🛬',
      mesh: jetLanding,
      rwA,
      rwB,
      rwDir,
      rwRight,
      rwLen,
      t: 0.72,
      pos: rwB.clone(),
      dir: rwDir.clone(),
    };

    // --- Hélicoptère Panoramique : orbite au-dessus du Plateau / Baie de Cocody / Pont ADO ---
    const heliBuilt = buildHelicopterMesh();
    airGroup.add(heliBuilt.group);
    const heliCurve = new THREE.CatmullRomCurve3(
      [
        LL(5.3370, -4.0265, 250), // Nord-ouest Tour F
        LL(5.3395, -4.0175, 275), // Au-dessus de la Baie de Cocody nord
        LL(5.3345, -4.0110, 225), // Près du Pont Alassane-Ouattara
        LL(5.3260, -4.0040, 215), // Hôtel Ivoire & Cocody
        LL(5.3160, -4.0100, 200), // Lagune Ébrié / Pont de Gaulle
        LL(5.3175, -4.0220, 210), // Palais Présidentiel / Pointe Plateau
        LL(5.3270, -4.0255, 240), // Stade FHB & Ouest Plateau
      ],
      true,
      'centripetal',
      0.5
    );
    aircraft.heli = {
      id: 'heli-tour',
      name: 'Hélicoptère Panoramique · Plateau',
      type: 'heli',
      icon: '🚁',
      mesh: heliBuilt.group,
      mainRotor: heliBuilt.mainRotor,
      tailRotor: heliBuilt.tailRotor,
      strobe: heliBuilt.strobe,
      curve: heliCurve,
      t: 0.1,
      speed: 1 / 68, // Un tour complet majestueux en 68 secondes
      pos: heliCurve.getPointAt(0.1).clone(),
      dir: heliCurve.getTangentAt(0.1).clone().normalize(),
    };
  }

  // ------------------------------------------------------------------
  // 4. ITINÉRAIRE INTELLIGENT 3D (A* sur le réseau routier réel)
  // ------------------------------------------------------------------
  const roadGraph = buildRoadGraph(paths);
  const routeContainer = new THREE.Group();
  routeContainer.name = 'AbidjanActiveRoute';
  if (scene) scene.add(routeContainer);

  let activeRoute = null;
  let routeVisual = null;

  function disposeGroupChildren(grp) {
    while (grp.children.length > 0) {
      const child = grp.children[0];
      grp.remove(child);
      child.traverse(o => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) {
          if (Array.isArray(o.material)) o.material.forEach(m => m.dispose());
          else o.material.dispose();
        }
      });
    }
  }

  function clearRoute() {
    disposeGroupChildren(routeContainer);
    routeVisual = null;
    activeRoute = null;
    bus.emit('route:clear');
  }

  function minDistToPolylineM(lat, lon, polyline) {
    let best = Infinity;
    for (let i = 0; i < polyline.length; i++) {
      const d = geoDistanceM(lat, lon, polyline[i][0], polyline[i][1]);
      if (d < best) best = d;
    }
    return best;
  }

  function computeRoute(fromInput, toInput) {
    const from = normalizeLatLon(fromInput);
    const to = normalizeLatLon(toInput);
    if (!from || !to) return null;

    clearRoute();

    const fxm = lonX(from.lon);
    const fym = latY(from.lat);
    const txm = lonX(to.lon);
    const tym = latY(to.lat);

    const startSnap = roadGraph.findNearestNode(fxm, fym, true);
    const goalSnap = roadGraph.findNearestNode(txm, tym, true);

    const rawPoints3D = [];
    let bridgeCount = 0;
    let totalMeters = 0;
    let usedFallback = false;

    const startExact = LL(from.lat, from.lon);
    startExact.y = 0.72;
    const endExact = LL(to.lat, to.lon);
    endExact.y = 0.72;

    if (startSnap.id !== -1 && goalSnap.id !== -1) {
      const nodeIds = roadGraph.shortestPath(startSnap.id, goalSnap.id);
      if (nodeIds && nodeIds.length >= 1) {
        if (startSnap.distM > 65) rawPoints3D.push(startExact.clone());

        let prevBridge = false;
        for (let i = 0; i < nodeIds.length; i++) {
          const nd = roadGraph.nodes[nodeIds[i]];
          const p3 = new THREE.Vector3(mx(nd.x), Math.max(0.68, nd.elevY + 0.62), mz(nd.y));
          if (nd.elevY > 0.35 && !prevBridge) {
            bridgeCount++;
            prevBridge = true;
          } else if (nd.elevY <= 0.35) {
            prevBridge = false;
          }
          if (rawPoints3D.length === 0 || rawPoints3D[rawPoints3D.length - 1].distanceToSquared(p3) > 0.25) {
            rawPoints3D.push(p3);
          }
        }

        if (goalSnap.distM > 65) rawPoints3D.push(endExact.clone());
      } else {
        usedFallback = true;
      }
    } else {
      usedFallback = true;
    }

    // Repli élégant en arc lagunaire/aérien si un point est isolé hors réseau
    if (usedFallback || rawPoints3D.length < 2) {
      rawPoints3D.length = 0;
      const safeEnd = endExact.clone();
      if (startExact.distanceToSquared(safeEnd) < 0.04) safeEnd.x += 0.6;
      const steps = 16;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const p = new THREE.Vector3().lerpVectors(startExact, safeEnd, t);
        p.y = 0.8 + Math.sin(Math.PI * t) * 2.2;
        rawPoints3D.push(p);
      }
    }

    // Calcul de la distance totale réelle le long du tracé
    const waypoints = [];
    let crossesLagoon = false;
    for (let i = 0; i < rawPoints3D.length; i++) {
      const p = rawPoints3D[i];
      const ll = vecToLatLon(p);
      waypoints.push({ lat: ll.lat, lon: ll.lon, x: p.x, y: p.y, z: p.z });
      if (i > 0) {
        const prev = waypoints[i - 1];
        totalMeters += geoDistanceM(prev.lat, prev.lon, ll.lat, ll.lon);
      }
      if (!crossesLagoon && isWaterFn(invX(p.x), invZ(p.z))) {
        crossesLagoon = true;
      }
    }
    if (bridgeCount > 0) crossesLagoon = true;

    const distanceKm = Math.max(0.1, Number((totalMeters / 1000).toFixed(2)));
    const directKm = geoDistanceM(from.lat, from.lon, to.lat, to.lon) / 1000;

    // Temps voiture adapté à la congestion en direct d'Abidjan
    const metrics = computeRushHourMetrics(currentHour, currentWeather);
    const effectiveCarKmh = clamp(metrics.avgSpeedKmh * (distanceKm > 8 ? 1.15 : 0.92), 14, 60);
    const carMin = Math.max(2, Math.round((distanceKm / effectiveCarKmh) * 60 + 2));

    // Temps Bateau-Bus (pertinent si traversée lagunaire ou proximité des gares lagunaires)
    const dFerryA = Math.min(...FERRY_TERMINALS.map(t => geoDistanceM(from.lat, from.lon, t.lat, t.lon)));
    const dFerryB = Math.min(...FERRY_TERMINALS.map(t => geoDistanceM(to.lat, to.lon, t.lat, t.lon)));
    const ferryRelevant =
      (dFerryA < 3800 && dFerryB < 3800 && directKm > 0.8) ||
      (crossesLagoon && dFerryA < 4800 && dFerryB < 4800);
    const ferryMin = ferryRelevant
      ? Math.max(6, Math.round((directKm / 21) * 60 + (dFerryA + dFerryB) / 1000 * 3.5 + 4))
      : null;

    // Temps Métro d'Abidjan Ligne 1 (pertinent si les deux points sont proches du corridor Nord-Sud)
    const dMetroA = minDistToPolylineM(from.lat, from.lon, metroSpine);
    const dMetroB = minDistToPolylineM(to.lat, to.lon, metroSpine);
    const metroRelevant = dMetroA < 4200 && dMetroB < 4200 && directKm > 1.2;
    const metroMin = metroRelevant
      ? Math.max(4, Math.round((directKm * 1.12 / 42) * 60 + ((dMetroA + dMetroB) / 1000) * 3.2 + 3))
      : null;

    // Construction du ruban 3D animé
    const built = buildRouteRibbon(rawPoints3D);
    routeContainer.add(built.group);
    routeVisual = built;

    activeRoute = {
      from,
      to,
      distanceKm,
      distanceM: Math.round(totalMeters),
      carMin,
      ferryMin,
      metroMin,
      congestionPct: metrics.congestionPct,
      trafficLabel: metrics.trafficLabel,
      bridgeCount,
      crossesLagoon,
      curve: built.curve,
      waypoints,
      points3D: rawPoints3D,
    };

    bus.emit('route:update', activeRoute);
    return activeRoute;
  }

  function getActiveRoute() {
    return activeRoute;
  }

  // ------------------------------------------------------------------
  // 5. OUTIL DE MESURE 3D (Distance géodésique & Surface en ha / km²)
  // ------------------------------------------------------------------
  const measureGroup = new THREE.Group();
  measureGroup.name = 'AbidjanMeasure';
  if (scene) scene.add(measureGroup);

  const measurePoints = []; // { vec: THREE.Vector3, lat, lon, xm, ym }

  function computeMeasureState() {
    const count = measurePoints.length;
    const segments = [];
    let totalDistanceM = 0;

    for (let i = 1; i < count; i++) {
      const a = measurePoints[i - 1];
      const b = measurePoints[i];
      const d = geoDistanceM(a.lat, a.lon, b.lat, b.lon);
      totalDistanceM += d;
      segments.push({
        from: { lat: a.lat, lon: a.lon },
        to: { lat: b.lat, lon: b.lon },
        mid: new THREE.Vector3().addVectors(a.vec, b.vec).multiplyScalar(0.5),
        distanceM: Math.round(d),
      });
    }

    let areaM2 = 0;
    if (count >= 3) {
      let sum = 0;
      for (let i = 0; i < count; i++) {
        const a = measurePoints[i];
        const b = measurePoints[(i + 1) % count];
        sum += a.xm * b.ym - b.xm * a.ym;
      }
      areaM2 = Math.abs(sum) * 0.5;
    }

    return {
      active: count > 0,
      count,
      points: measurePoints.map(p => ({ lat: p.lat, lon: p.lon, x: p.vec.x, y: p.vec.y, z: p.vec.z })),
      segments,
      totalDistanceM: Math.round(totalDistanceM),
      totalDistanceKm: Number((totalDistanceM / 1000).toFixed(3)),
      areaM2: Math.round(areaM2),
      areaHa: Number((areaM2 / 10000).toFixed(2)),
      areaKm2: Number((areaM2 / 1e6).toFixed(4)),
    };
  }

  function rebuildMeasureMeshes() {
    disposeGroupChildren(measureGroup);
    if (!measurePoints.length) return;

    const pinMat = new THREE.MeshBasicMaterial({ color: 0x56ccf2 });
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xffb84d,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    const linePts = [];
    for (let i = 0; i < measurePoints.length; i++) {
      const p = measurePoints[i].vec;
      const y = Math.max(0.65, p.y + 0.55);
      linePts.push(new THREE.Vector3(p.x, y, p.z));

      const sphere = new THREE.Mesh(new THREE.SphereGeometry(1.15, 14, 10), pinMat);
      sphere.position.set(p.x, y + 0.6, p.z);
      sphere.renderOrder = 9;
      measureGroup.add(sphere);

      const ring = new THREE.Mesh(new THREE.RingGeometry(1.5, 2.35, 24).rotateX(-Math.PI / 2), ringMat);
      ring.position.set(p.x, y, p.z);
      ring.renderOrder = 8;
      measureGroup.add(ring);
    }

    // Segments géodésiques lumineux
    if (linePts.length >= 2) {
      const segGeo = new THREE.BufferGeometry().setFromPoints(linePts);
      const segLine = new THREE.Line(
        segGeo,
        new THREE.LineBasicMaterial({ color: 0x56ccf2, transparent: true, opacity: 0.95, depthWrite: false })
      );
      segLine.renderOrder = 9;
      measureGroup.add(segLine);

      // Ruban plat large sous la ligne pour être parfaitement visible de haut
      const rPos = [];
      const rIdx = [];
      const halfW = 0.72;
      for (let i = 0; i < linePts.length - 1; i++) {
        const a = linePts[i];
        const b = linePts[i + 1];
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const l = Math.hypot(dx, dz) || 1;
        const nx = (-dz / l) * halfW;
        const nz = (dx / l) * halfW;
        const base = rPos.length / 3;
        rPos.push(
          a.x + nx, a.y - 0.08, a.z + nz,
          a.x - nx, a.y - 0.08, a.z - nz,
          b.x + nx, b.y - 0.08, b.z + nz,
          b.x - nx, b.y - 0.08, b.z - nz
        );
        rIdx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
      }
      const rGeo = new THREE.BufferGeometry();
      rGeo.setAttribute('position', new THREE.Float32BufferAttribute(rPos, 3));
      rGeo.setIndex(rIdx);
      const ribbon = new THREE.Mesh(
        rGeo,
        new THREE.MeshBasicMaterial({ color: 0x56ccf2, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false })
      );
      ribbon.renderOrder = 7;
      measureGroup.add(ribbon);
    }

    // Surface remplie translucide + segment de fermeture dès >= 3 points
    if (linePts.length >= 3) {
      const closeGeo = new THREE.BufferGeometry().setFromPoints([linePts[linePts.length - 1], linePts[0]]);
      const closeLine = new THREE.Line(
        closeGeo,
        new THREE.LineBasicMaterial({ color: 0xffb84d, transparent: true, opacity: 0.72, depthWrite: false })
      );
      closeLine.renderOrder = 8;
      measureGroup.add(closeLine);

      const shape = new THREE.Shape();
      shape.moveTo(linePts[0].x, -linePts[0].z);
      for (let i = 1; i < linePts.length; i++) shape.lineTo(linePts[i].x, -linePts[i].z);
      shape.closePath();

      const polyGeo = new THREE.ShapeGeometry(shape);
      polyGeo.rotateX(-Math.PI / 2);
      const polyMesh = new THREE.Mesh(
        polyGeo,
        new THREE.MeshBasicMaterial({
          color: 0x1fc8a9,
          transparent: true,
          opacity: 0.22,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      polyMesh.position.y = 0.52;
      polyMesh.renderOrder = 6;
      measureGroup.add(polyMesh);
    }
  }

  function addMeasurePoint(input) {
    if (!input) return computeMeasureState();
    let vec;
    if (input instanceof THREE.Vector3) {
      vec = input.clone();
    } else if (Number.isFinite(input.x) && Number.isFinite(input.z)) {
      vec = new THREE.Vector3(input.x, input.y || 0, input.z);
    } else if (Number.isFinite(input.lat) && Number.isFinite(input.lon)) {
      vec = LL(input.lat, input.lon, 0);
    } else {
      return computeMeasureState();
    }

    const ll = vecToLatLon(vec);
    measurePoints.push({
      vec,
      lat: ll.lat,
      lon: ll.lon,
      xm: invX(vec.x),
      ym: invZ(vec.z),
    });
    rebuildMeasureMeshes();
    const state = computeMeasureState();
    bus.emit('measure:update', state);
    return state;
  }

  function undoMeasurePoint() {
    if (measurePoints.length > 0) {
      measurePoints.pop();
      rebuildMeasureMeshes();
    }
    const state = computeMeasureState();
    bus.emit('measure:update', state);
    return state;
  }

  function clearMeasure() {
    measurePoints.length = 0;
    disposeGroupChildren(measureGroup);
    const state = computeMeasureState();
    bus.emit('measure:update', state);
    return state;
  }

  function getMeasureState() {
    return computeMeasureState();
  }

  // ------------------------------------------------------------------
  // 6. BOUCLE DE MISE À JOUR
  // ------------------------------------------------------------------
  function updateTraffic(dt, metrics) {
    if (!traffic || !traffic.mesh.visible) return;
    const { cars, pos, geo } = traffic;
    const activeCount = clamp(Math.round(MAX_CARS * metrics.densityFactor * trafficDensityMult), 150, MAX_CARS);
    if (activeCount !== traffic.activeCount) {
      traffic.activeCount = activeCount;
      geo.setDrawRange(0, activeCount);
    }

    const spd = metrics.speedFactor;
    for (let i = 0; i < activeCount; i++) {
      const c = cars[i];
      const p = c.p;
      c.s += c.baseV * spd * dt;
      if (c.s > p.len) c.s -= p.len;
      else if (c.s < 0) c.s += p.len;

      const cum = p.cum;
      let k = c.k;
      if (k >= cum.length - 1) k = 0;
      while (k < cum.length - 2 && cum[k + 1] < c.s) k++;
      while (k > 0 && cum[k] > c.s) k--;
      c.k = k;

      const denom = cum[k + 1] - cum[k] || 1;
      const t = (c.s - cum[k]) / denom;
      const fl = p.fl;
      const a = k * 3;
      const b = a + 3;
      const dx = fl[b] - fl[a];
      const dz = fl[b + 2] - fl[a + 2];
      const l = Math.hypot(dx, dz) || 1;
      const side = c.dir * p.w * 0.22;

      pos[i * 3] = fl[a] + dx * t + (-dz / l) * side;
      pos[i * 3 + 1] = fl[a + 1] + (fl[b + 1] - fl[a + 1]) * t + 0.16;
      pos[i * 3 + 2] = fl[a + 2] + dz * t + (dx / l) * side;
    }
    geo.attributes.position.needsUpdate = true;
  }

  function updateFleet(dt, time) {
    if (!fleetGroup.visible) return;
    for (let i = 0; i < vessels.length; i++) {
      const v = vessels[i];
      v.t = (v.t + v.speed * dt) % 1;
      v.curve.getPointAt(v.t, _tmpV1);
      v.curve.getTangentAt(v.t, _tmpV2);
      _tmpV2.y = 0;
      if (_tmpV2.lengthSq() > 1e-6) _tmpV2.normalize();

      const bob = Math.sin(time * 1.45 + v.t * 36 + i) * 0.018;
      v.mesh.position.set(_tmpV1.x, v.y + bob, _tmpV1.z);
      v.mesh.rotation.y = Math.atan2(-_tmpV2.z, _tmpV2.x);
      v.pos.copy(v.mesh.position);
      v.dir.copy(_tmpV2);
    }
  }

  function updateAirspace(dt, time) {
    const blinkOn = Math.sin(time * 7.5) > 0.45;

    // 1) Avion au décollage : roulage sur la piste 3 km → rotation → montée → virage panoramique
    if (aircraft.takeoff) {
      const pl = aircraft.takeoff;
      pl.t = (pl.t + dt / 54) % 1;
      const t = pl.t;
      const L = pl.rwLen;

      const rollPhase = Math.min(1, t / 0.38);
      const climbPhase = Math.max(0, (t - 0.36) / 0.64);
      const forwardDist = L * (rollPhase * rollPhase) * 0.88 + Math.max(0, t - 0.38) * L * 3.8;
      const alt = t < 0.34 ? 0 : Math.pow((t - 0.34) / 0.66, 1.55) * 290;

      // Doux virage à droite après 55 % du cycle pour un beau survol côtier
      const turnPhase = clamp((t - 0.54) / 0.46, 0, 1);
      const lateralCurve = Math.pow(turnPhase, 2.2) * L * 1.4;

      const prevPos = pl.pos.clone();
      pl.pos
        .copy(pl.rwA)
        .addScaledVector(pl.rwDir, forwardDist)
        .addScaledVector(pl.rwRight, lateralCurve);
      pl.pos.y = 0.62 + alt;

      if (t > 0.02) {
        _tmpV1.copy(pl.pos).sub(prevPos);
        if (_tmpV1.lengthSq() > 1e-6) pl.dir.copy(_tmpV1).normalize();
      } else {
        pl.dir.copy(pl.rwDir);
      }

      const yaw = Math.atan2(-pl.dir.z, pl.dir.x);
      const pitch = t > 0.32 ? Math.min(0.24, climbPhase * 0.42) : 0;
      const bank = turnPhase > 0 ? Math.sin(Math.min(1, turnPhase * 2) * Math.PI * 0.5) * 0.28 : 0;

      pl.mesh.position.copy(pl.pos);
      pl.mesh.rotation.order = 'YXZ';
      pl.mesh.rotation.set(bank, yaw, pitch);
      pl.mesh.visible = t < 0.96;

      const strobe = pl.mesh.getObjectByName('strobe');
      if (strobe) strobe.visible = blinkOn;
    }

    // 2) Avion à l'atterrissage : approche finale longue avec phares → arrondi → freinage sur piste
    if (aircraft.landing) {
      const pl = aircraft.landing;
      pl.t = (pl.t + dt / 56) % 1;
      const t = pl.t;
      const L = pl.rwLen;

      let distAlong = 0;
      let alt = 0;
      let pitch = 0;

      if (t < 0.58) {
        // Approche finale en descente constante depuis le sud-ouest (au-dessus de l'océan)
        const ap = t / 0.58;
        distAlong = lerp(-L * 2.7, L * 0.14, ap);
        alt = Math.pow(1 - ap, 1.25) * 235;
        pitch = ap > 0.88 ? lerp(-0.07, 0.05, (ap - 0.88) / 0.12) : -0.07;
      } else {
        // Toucher des roues et décélération le long de la piste 3 km
        const decel = clamp((t - 0.58) / 0.36, 0, 1);
        const eased = 1 - Math.pow(1 - decel, 2.2);
        distAlong = lerp(L * 0.14, L * 0.94, eased);
        alt = 0;
        pitch = 0;
      }

      pl.pos.copy(pl.rwA).addScaledVector(pl.rwDir, distAlong);
      pl.pos.y = 0.62 + alt;
      pl.dir.copy(pl.rwDir);

      const yaw = Math.atan2(-pl.rwDir.z, pl.rwDir.x);
      pl.mesh.position.copy(pl.pos);
      pl.mesh.rotation.order = 'YXZ';
      pl.mesh.rotation.set(0, yaw, pitch);
      pl.mesh.visible = t > 0.02 && t < 0.95;

      const strobe = pl.mesh.getObjectByName('strobe');
      if (strobe) strobe.visible = !blinkOn;
    }

    // 3) Hélicoptère Panoramique : orbite fluide + pales tournantes + roulis naturel en virage
    if (aircraft.heli) {
      const h = aircraft.heli;
      h.t = (h.t + h.speed * dt) % 1;
      h.curve.getPointAt(h.t, _tmpV1);
      h.curve.getTangentAt(h.t, _tmpV2).normalize();
      h.curve.getTangentAt((h.t + 0.015) % 1, _tmpV3).normalize();

      // Courbure latérale pour incliner légèrement l'hélicoptère dans le virage
      const turnCross = _tmpV2.x * _tmpV3.z - _tmpV2.z * _tmpV3.x;
      const bank = clamp(turnCross * 6.5, -0.26, 0.26);

      h.pos.copy(_tmpV1);
      h.pos.y += Math.sin(time * 1.1) * 0.35;
      h.dir.copy(_tmpV2);

      const yaw = Math.atan2(-_tmpV2.z, _tmpV2.x);
      h.mesh.position.copy(h.pos);
      h.mesh.rotation.order = 'YXZ';
      h.mesh.rotation.set(bank, yaw, -0.07); // Léger piqué vers l'avant en croisière

      h.mainRotor.rotation.y += dt * 28;
      h.tailRotor.rotation.z += dt * 42;
      h.strobe.visible = blinkOn;
    }
  }

  function updateRouteAnim(time) {
    if (!routeVisual || !routeVisual.pins) return;
    const pulse = 1 + Math.sin(time * 4.2) * 0.24;
    const bob = Math.sin(time * 3.0) * 0.45;
    for (let i = 0; i < routeVisual.pins.length; i++) {
      const pin = routeVisual.pins[i];
      const ring = pin.getObjectByName('pulseRing');
      const orb = pin.getObjectByName('orb');
      if (ring) ring.scale.set(pulse, 1, pulse);
      if (orb) orb.position.y = 10.2 + bob;
    }
  }

  // Construction initiale
  buildTraffic();
  buildFleet();
  buildAirspace();

  // ------------------------------------------------------------------
  // 7. REGISTRE DES ENTITÉS SUIVABLES & TÉLÉMÉTRIE
  // ------------------------------------------------------------------
  function getFollowableEntities() {
    const list = [];

    if (aircraft.takeoff) {
      const pl = aircraft.takeoff;
      list.push({
        id: pl.id,
        name: pl.name,
        type: 'air',
        icon: pl.icon,
        getPos: () => pl.pos.clone(),
        getDir: () => pl.dir.clone(),
      });
    }
    if (aircraft.landing) {
      const pl = aircraft.landing;
      list.push({
        id: pl.id,
        name: pl.name,
        type: 'air',
        icon: pl.icon,
        getPos: () => pl.pos.clone(),
        getDir: () => pl.dir.clone(),
      });
    }
    if (aircraft.heli) {
      const h = aircraft.heli;
      list.push({
        id: h.id,
        name: h.name,
        type: 'heli',
        icon: h.icon,
        getPos: () => h.pos.clone(),
        getDir: () => h.dir.clone(),
      });
    }

    // Porte-conteneurs & principaux bateaux-bus
    const featuredIds = new Set(['ship-vridi', 'ferry-stl-yop', 'ferry-cocody', 'ferry-treich', 'ferry-riviera', 'ferry-boulay']);
    for (let i = 0; i < vessels.length; i++) {
      const v = vessels[i];
      if (!featuredIds.has(v.id)) continue;
      list.push({
        id: v.id,
        name: v.name,
        type: v.type,
        icon: v.icon,
        getPos: () => v.pos.clone(),
        getDir: () => v.dir.clone(),
      });
    }

    // Rames du Métro Ligne 1 exposées dynamiquement par landmarks.js
    const trainTargets = APP.landmarks?.getTrainTargets?.();
    if (Array.isArray(trainTargets)) {
      trainTargets.forEach((tr, idx) => {
        if (!tr) return;
        list.push({
          id: tr.id || `metro-train-${idx + 1}`,
          name: tr.name || `Métro Ligne 1 · Rame #${idx + 1}`,
          type: 'metro',
          icon: tr.icon || '🚇',
          getPos: () => {
            if (typeof tr.getPos === 'function') return tr.getPos();
            if (tr.position) return tr.position.clone();
            if (tr.mesh) return tr.mesh.position.clone();
            return new THREE.Vector3();
          },
          getDir: () => {
            if (typeof tr.getDir === 'function') return tr.getDir();
            if (tr.direction) return tr.direction.clone();
            if (tr.mesh) return new THREE.Vector3(1, 0, 0).applyQuaternion(tr.mesh.quaternion).normalize();
            return new THREE.Vector3(0, 0, 1);
          },
        });
      });
    }

    return list;
  }

  function getTelemetry(hour = currentHour) {
    const m = computeRushHourMetrics(hour, currentWeather);
    const activeVehicles = traffic && traffic.mesh.visible
      ? clamp(Math.round(MAX_CARS * m.densityFactor * trafficDensityMult), 0, MAX_CARS)
      : 0;

    const blips = [];
    if (aircraft.takeoff && aircraft.takeoff.mesh.visible) {
      const ll = vecToLatLon(aircraft.takeoff.pos);
      blips.push({ id: aircraft.takeoff.id, type: 'air', name: aircraft.takeoff.name, x: aircraft.takeoff.pos.x, z: aircraft.takeoff.pos.z, lat: ll.lat, lon: ll.lon });
    }
    if (aircraft.landing && aircraft.landing.mesh.visible) {
      const ll = vecToLatLon(aircraft.landing.pos);
      blips.push({ id: aircraft.landing.id, type: 'air', name: aircraft.landing.name, x: aircraft.landing.pos.x, z: aircraft.landing.pos.z, lat: ll.lat, lon: ll.lon });
    }
    if (aircraft.heli) {
      const ll = vecToLatLon(aircraft.heli.pos);
      blips.push({ id: aircraft.heli.id, type: 'heli', name: aircraft.heli.name, x: aircraft.heli.pos.x, z: aircraft.heli.pos.z, lat: ll.lat, lon: ll.lon });
    }
    if (fleetGroup.visible) {
      for (let i = 0; i < vessels.length; i++) {
        const v = vessels[i];
        if (v.type === 'pirogue') continue;
        const ll = vecToLatLon(v.pos);
        blips.push({ id: v.id, type: v.type, name: v.name, x: v.pos.x, z: v.pos.z, lat: ll.lat, lon: ll.lon });
      }
    }

    const trains = APP.landmarks?.getTrainTargets?.() || [];

    const activeVessels = fleetGroup.visible ? vessels.length : 0;
    const activeFlights = (aircraft.takeoff ? 1 : 0) + (aircraft.landing ? 1 : 0) + (aircraft.heli ? 1 : 0);

    return {
      hour: m.hour,
      congestionPct: m.congestionPct,
      trafficIndex: m.congestionPct,
      trafficLevel: m.trafficLevel,
      trafficLabel: m.trafficLabel,
      activeVehicles,
      avgSpeedKmh: m.avgSpeedKmh,
      activeVessels,
      vessels: activeVessels,
      activeFlights,
      flights: activeFlights,
      activeTrains: Array.isArray(trains) ? trains.length : 0,
      blips,
    };
  }

  function update(dt, time, hour = currentHour, weather = currentWeather) {
    currentHour = Number.isFinite(hour) ? hour : currentHour;
    currentWeather = weather || currentWeather;
    const safeDt = clamp(dt || 0, 0, 0.08);
    const metrics = computeRushHourMetrics(currentHour, currentWeather);

    updateTraffic(safeDt, metrics);
    updateFleet(safeDt, time || 0);
    updateAirspace(safeDt, time || 0);
    updateRouteAnim(time || 0);
  }

  function setTrafficVisible(v) {
    if (traffic && traffic.mesh) traffic.mesh.visible = Boolean(v);
  }

  function setFleetVisible(v) {
    fleetGroup.visible = Boolean(v);
  }

  function setTrafficDensity(mult) {
    trafficDensityMult = clamp(Number(mult) || 1.0, 0.1, 2.0);
  }

  return {
    update,
    setTrafficVisible,
    setFleetVisible,
    setTrafficDensity,
    computeRoute,
    clearRoute,
    getActiveRoute,
    addMeasurePoint,
    clearMeasure,
    undoMeasurePoint,
    getMeasureState,
    getFollowableEntities,
    getTelemetry,
  };
}
