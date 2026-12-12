// Abidjan 3D — moteur de la scène (three.js)
import * as THREE from 'three';
import { MapControls } from 'three/addons/controls/MapControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

window.__abjStarted = true;
const GEO = window.ABJ_GEO, BLD = window.ABJ_BLD, PLACES = window.ABJ_PLACES, CATS = window.ABJ_CATS;
const $ = s => document.querySelector(s);
const U = 10;            // 1 unité de scène = 10 m
const VE = 1.5;          // exagération verticale
const MW = GEO.W, MH = GEO.H, SX = MW / U, SZ = MH / U;
const mx = x => (x - MW / 2) / U, mz = y => -(y - MH / 2) / U;
const Y = m => m / U * VE;
const lonX = lon => (lon - GEO.Wl) * GEO.KX, latY = lat => (lat - GEO.S) * GEO.KY;
const LL = (lat, lon, hm = 0) => new THREE.Vector3(mx(lonX(lon)), Y(hm), mz(latY(lat)));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const hash = (a, b = 0) => { let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const dec = e => { const n = e.length >> 1, a = new Float32Array(n * 2); let x = 0, y = 0; for (let i = 0; i < n; i++) { x += e[2 * i]; y += e[2 * i + 1]; a[2 * i] = x; a[2 * i + 1] = y; } return a; };
const nextFrame = () => new Promise(r => { let d = false; const f = () => { if (!d) { d = true; r(); } }; requestAnimationFrame(f); setTimeout(f, 80); }); // ne reste pas bloqué si l'onglet est en arrière-plan
const progress = async (p, t) => { $('#ldbar').style.width = (p * 100).toFixed(0) + '%'; $('#ldtxt').textContent = t; await nextFrame(); await nextFrame(); };

// ============================================================ Rendu de base
const canvas = $('#gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6));
renderer.setSize(Math.max(1, innerWidth), Math.max(1, innerHeight));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0xcfe0ee, 0.00021);
const camera = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, 2, 42000);
camera.position.set(0, 2600, 3000);

const controls = new MapControls(camera, canvas);
controls.enableDamping = true; controls.dampingFactor = 0.085;
controls.minDistance = 14; controls.maxDistance = 5200;
controls.maxPolarAngle = THREE.MathUtils.degToRad(84);
controls.zoomToCursor = true; controls.screenSpacePanning = false;
controls.zoomSpeed = 1.1; controls.rotateSpeed = 0.55;

const rt = new THREE.WebGLRenderTarget(Math.max(1, innerWidth), Math.max(1, innerHeight), { type: THREE.HalfFloatType, samples: 4 });
const composer = new EffectComposer(renderer, rt);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(Math.max(1, innerWidth) / 2, Math.max(1, innerHeight) / 2), 0.35, 0.7, 0.92);
composer.addPass(bloom);
composer.addPass(new OutputPass());

// Uniformes partagés (heure, soleil, ciel)
const SH = {
  uTime: { value: 0 }, uNight: { value: 0 }, uDay: { value: 1 },
  uSunDir: { value: new THREE.Vector3(0.3, 0.8, 0.2).normalize() }, uSunCol: { value: new THREE.Color(1, 1, 1) },
  uZen: { value: new THREE.Color(0x3d8be6) }, uHor: { value: new THREE.Color(0xcfe6f7) }, uSunVis: { value: 1 },
};

const hemi = new THREE.HemisphereLight(0xbfd9ff, 0x6b5a45, 1);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffffff, 3);
sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.6;
scene.add(sun, sun.target);

// ============================================================ Ciel
const GLSL_NOISE = `
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1.,0.)),f.x), mix(h21(i+vec2(0.,1.)),h21(i+vec2(1.,1.)),f.x), f.y); }
float fbm(vec2 p){ float a=.5, s=0.; for(int i=0;i<4;i++){ s+=a*vn(p); p=p*2.03+17.; a*=.5; } return s; }
`;
const sky = new THREE.Mesh(new THREE.SphereGeometry(9000, 48, 24), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
  uniforms: { uSunDir: SH.uSunDir, uSunCol: SH.uSunCol, uZen: SH.uZen, uHor: SH.uHor, uNight: SH.uNight, uTime: SH.uTime, uSunVis: SH.uSunVis },
  vertexShader: `varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
  fragmentShader: `
    uniform vec3 uSunDir, uSunCol, uZen, uHor; uniform float uNight, uTime, uSunVis; varying vec3 vD;
    ${GLSL_NOISE}
    void main(){
      vec3 d = normalize(vD); float h = max(d.y, 0.);
      vec3 col = mix(uHor, uZen, pow(h, .42));
      float s = max(dot(d, uSunDir), 0.);
      // halo et disque (soleil le jour, lune la nuit)
      col += uSunCol * (pow(s, 6.) * .22 + pow(s, 48.) * .5) * mix(1., .25, uNight);
      col += uSunCol * smoothstep(.99965, .99985, s) * mix(14., 3., uNight);
      // nuages hauts stylisés
      vec2 cp = d.xz / (d.y + .18) * 1.6 + vec2(uTime * .004, 0.);
      float cl = smoothstep(.52, .86, fbm(cp * 1.3)) * smoothstep(.02, .3, d.y);
      col = mix(col, mix(uHor, vec3(1.), .55) * mix(1., .16, uNight) + uSunCol * .12 * pow(s, 4.), cl * .55);
      // étoiles
      vec2 sp = d.xz / (abs(d.y) + .35) * 190.; vec2 si = floor(sp); float st = h21(si);
      float star = step(.9965, st) * smoothstep(.5, .0, length(fract(sp) - .5)) * (.6 + .4 * sin(uTime * 2. + st * 90.));
      col += vec3(.9, .95, 1.) * star * uNight * smoothstep(0., .25, d.y) * (1. - cl) * 2.2;
      if (d.y < 0.) col = uHor;
      gl_FragColor = vec4(col * 1.22, 1.);
    }`
}));
sky.renderOrder = -10; sky.frustumCulled = false; scene.add(sky);

// ============================================================ Textures du sol (dessinées depuis les données OSM)
const CS = 4096;
const mkCanvas = s => { const c = document.createElement('canvas'); c.width = c.height = s; return c; };
function trace(ctx, e, S, close) { const kx = S / MW, ky = S / MH; let x = 0, y = 0; for (let i = 0; i < e.length; i += 2) { x += e[i]; y += e[i + 1]; if (i) ctx.lineTo(x * kx, S - y * ky); else ctx.moveTo(x * kx, S - y * ky); } if (close) ctx.closePath(); }
function fillPolys(ctx, polys, S) { for (const rings of polys) { ctx.beginPath(); for (const r of rings) trace(ctx, r, S, true); ctx.fill('evenodd'); } }
function strokeLines(ctx, lines, S) { ctx.beginPath(); for (const l of lines) trace(ctx, l, S, false); ctx.stroke(); }
function drawOcean(ctx, S) {
  const kx = S / MW;
  for (const c of GEO.coast) { const p = dec(c); ctx.beginPath(); trace(ctx, c, S, false); ctx.lineTo(p[p.length - 2] * kx, S + 400); ctx.lineTo(p[0] * kx, S + 400); ctx.closePath(); ctx.fill(); }
}
function drawWater(ctx, S) { drawOcean(ctx, S); fillPolys(ctx, GEO.water, S); }

function buildMaskTexture() {
  const out = mkCanvas(CS), o = out.getContext('2d');
  o.fillStyle = '#000'; o.fillRect(0, 0, CS, CS);
  const sharp = mkCanvas(CS), s = sharp.getContext('2d'); s.fillStyle = '#f00'; drawWater(s, CS);
  const wide = mkCanvas(1024), w = wide.getContext('2d', { willReadFrequently: true }); w.fillStyle = '#0f0'; drawWater(w, 1024);
  WATER = w.getImageData(0, 0, 1024, 1024).data;
  const oc = mkCanvas(1024), c = oc.getContext('2d'); c.fillStyle = '#00f'; drawOcean(c, 1024);
  o.globalCompositeOperation = 'lighter';
  o.filter = 'blur(1.4px)'; o.drawImage(sharp, 0, 0);
  // bords étendus pour éviter le fondu vers le noir en limite de carte
  const pad = (src, blur) => { const t = mkCanvas(1024 + 128), x = t.getContext('2d'); x.drawImage(src, 64, 64); x.drawImage(src, 0, 0, 1024, 1, 64, 0, 1024, 64); x.drawImage(src, 0, 1023, 1024, 1, 64, 1088, 1024, 64); x.drawImage(t, 64, 0, 1, 1152, 0, 0, 64, 1152); x.drawImage(t, 1087, 0, 1, 1152, 1088, 0, 64, 1152);
    const b = mkCanvas(1152), y = b.getContext('2d'); y.filter = `blur(${blur}px)`; y.drawImage(t, 0, 0); return b; };
  o.filter = 'none';
  o.drawImage(pad(wide, 7), 64, 64, 1024, 1024, 0, 0, CS, CS);
  o.drawImage(pad(oc, 9), 64, 64, 1024, 1024, 0, 0, CS, CS);
  const t = new THREE.CanvasTexture(out); t.colorSpace = THREE.NoColorSpace; t.anisotropy = 8; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return { tex: t, sharp };
}

function buildingStamp(S, color, size) { // empreinte de la ville depuis les bâtiments réels
  const c = mkCanvas(S), x = c.getContext('2d'); x.fillStyle = color;
  const dv = BLDV, k = S / 65535;
  for (let i = 0; i < BLD.n; i++) x.fillRect(dv.getUint16(i * 8, true) * k - size / 2, S - dv.getUint16(i * 8 + 2, true) * k - size / 2, size, size);
  return c;
}

function buildAlbedoTexture() {
  const c = mkCanvas(CS), x = c.getContext('2d'), L = GEO.land;
  x.fillStyle = '#9aa871'; x.fillRect(0, 0, CS, CS);
  const fill = (k, col) => { x.fillStyle = col; fillPolys(x, L[k], CS); };
  fill('farm', '#a6b377'); fill('grass', '#93ac68'); fill('resid', '#c9b996'); fill('comm', '#cdbfa3'); fill('indus', '#b9b0a2');
  // ville réelle : halo beige là où il y a des bâtiments
  x.save(); x.filter = 'blur(5px)'; x.globalAlpha = 0.9; x.drawImage(buildingStamp(2048, 'rgba(205,188,154,0.55)', 3.2), 0, 0, CS, CS); x.restore();
  fill('wet', '#5d8a66'); fill('park', '#74a45a'); fill('forest', '#3f7440'); fill('banco', '#2f6638'); fill('cem', '#9db088'); fill('sand', '#ead9aa');
  // plage le long de l'océan
  x.lineJoin = x.lineCap = 'round'; x.strokeStyle = '#efdfb3'; x.lineWidth = 22; x.filter = 'blur(3px)'; strokeLines(x, GEO.coast, CS); x.filter = 'none';
  fill('pitch', '#6aa457'); fill('apron', '#a8a7a3');
  x.strokeStyle = '#8f8e8b'; x.lineWidth = 3; strokeLines(x, L.taxi, CS);
  for (const r of L.runway) { x.strokeStyle = '#4d4f55'; x.lineWidth = Math.max(5, r.w / MW * CS * 1.1); x.lineCap = 'butt'; strokeLines(x, [r.p], CS); x.strokeStyle = 'rgba(255,255,255,.75)'; x.lineWidth = 0.8; x.setLineDash([10, 9]); strokeLines(x, [r.p], CS); x.setLineDash([]); }
  x.lineCap = 'round';
  x.strokeStyle = 'rgba(236,224,200,.55)'; x.lineWidth = 1.05; strokeLines(x, GEO.minor, CS);
  x.strokeStyle = 'rgba(120,112,102,.9)'; x.lineWidth = 2.2; strokeLines(x, L.pier, CS);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return t;
}

function buildLightsTexture() {
  const S = 2048, c = mkCanvas(S), x = c.getContext('2d');
  x.fillStyle = '#000'; x.fillRect(0, 0, S, S);
  x.globalCompositeOperation = 'lighter'; x.lineCap = 'round';
  x.filter = 'blur(1.5px)'; x.drawImage(buildingStamp(S, 'rgba(255,150,70,0.5)', 1.6), 0, 0);
  x.filter = 'blur(0.6px)';
  x.strokeStyle = 'rgba(255,170,90,.5)'; x.lineWidth = 0.9; strokeLines(x, GEO.minor, S);
  const maj = GEO.roads;
  x.strokeStyle = 'rgba(255,186,110,.95)'; x.lineWidth = 1.6; strokeLines(x, maj.filter(r => r.c > 1).map(r => r.p), S);
  x.strokeStyle = 'rgba(255,214,150,1)'; x.lineWidth = 2.3; strokeLines(x, maj.filter(r => r.c <= 1).map(r => r.p), S);
  x.filter = 'none'; x.globalCompositeOperation = 'source-over';
  x.fillStyle = '#000'; drawWater(x, S);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

let WATER = null; // masque eau 1024² pour les tests terre/eau
const isWater = (xm, ym) => { const u = xm / MW * 1024 | 0, v = 1024 - ym / MH * 1024 | 0; if (u < 0 || v < 0 || u > 1023 || v > 1023) return ym < 0; return WATER[(v * 1024 + u) * 4 + 1] > 128; };

// ============================================================ Sol + eau animée
function buildGround(tAlb, tMask, tLights) {
  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { tAlb: { value: tAlb }, tMask: { value: tMask }, tLights: { value: tLights }, uTime: SH.uTime, uNight: SH.uNight, uDay: SH.uDay, uSunDir: SH.uSunDir, uSunCol: SH.uSunCol, uZen: SH.uZen, uHor: SH.uHor });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWp = (modelMatrix * vec4(transformed, 1.)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      uniform sampler2D tAlb, tMask, tLights; uniform float uTime, uNight, uDay; uniform vec3 uSunDir, uSunCol, uZen, uHor; varying vec3 vWp;
      ${GLSL_NOISE}
      float wavesH(vec2 p, float t, float oc){
        float h = sin(dot(p, vec2(.9,.44))*.55 + t*1.1)*.5 + sin(dot(p, vec2(-.5,.86))*.9 - t*1.4)*.3 + sin(dot(p, vec2(.2,-.98))*1.7 + t*1.9)*.16;
        h += (vn(p*1.3 + vec2(t*.35, t*.2)) - .5) * 1.1 + (vn(p*3.1 - vec2(t*.5, -t*.3)) - .5) * .45;
        h += oc * sin(p.y*.11 + t*.9 + vn(p*.02)*6.) * 1.7;
        return h;
      }`)
      .replace('#include <map_fragment>', `
      vec2 guv = vec2(vWp.x / ${SX.toFixed(1)} + .5, -vWp.z / ${SZ.toFixed(1)} + .5);
      vec2 cuv = clamp(guv, .0008, .9992);
      vec4 mk = texture2D(tMask, cuv);
      float outside = max(max(-guv.x, guv.x - 1.), max(-guv.y, guv.y - 1.));
      float water = smoothstep(.44, .56, mk.r);
      float ocean = mk.b;
      if (guv.y < 0.) { water = 1.; ocean = 1.; }
      float camD = length(cameraPosition - vWp);
      // --- terre
      vec3 land = texture2D(tAlb, cuv).rgb;
      land *= .84 + .3 * fbm(vWp.xz * .55) ;
      land *= .93 + .14 * vn(vWp.xz * 6.) * smoothstep(900., 150., camD);
      land = mix(land, vec3(.30, .37, .17), smoothstep(0., .012, outside));
      land *= mix(1., .55, uNight);
      // sable humide au contact de l'eau
      land = mix(land, land * vec3(.82,.8,.74), smoothstep(.2, .44, mk.r));
      // --- eau
      vec3 V = normalize(cameraPosition - vWp);
      vec2 p = vWp.xz * .5; float t = uTime;
      float e = .5;
      float h0 = wavesH(p, t, ocean), hx = wavesH(p + vec2(e, 0.), t, ocean), hz = wavesH(p + vec2(0., e), t, ocean);
      float str = mix(.16, .30, ocean) / (1. + camD * .0022);
      vec3 N = normalize(vec3((h0 - hx) * str, 1., (h0 - hz) * str));
      float fres = .03 + .97 * pow(1. - max(dot(V, N), 0.), 5.);
      vec3 R = reflect(-V, N); R.y = abs(R.y);
      vec3 skyRef = mix(uHor, uZen, pow(clamp(R.y, 0., 1.), .55));
      float sd = max(dot(R, uSunDir), 0.);
      float spec = pow(sd, 260.) * 3.2 + pow(sd, 28.) * .12;
      float shore = clamp((mk.g - .5) * 2., 0., 1.);            // 0 au rivage → 1 au large
      vec3 lagS = vec3(.05,.24,.23), lagD = vec3(.012,.10,.13), ocS = vec3(.05,.30,.36), ocD = vec3(.006,.07,.17);
      vec3 body = mix(mix(lagS, lagD, smoothstep(0., .45, shore)), mix(ocS, ocD, smoothstep(0., .9, shore)), ocean) * mix(.07, 1., uDay);
      vec3 wcol = mix(body, skyRef, fres * .8) + uSunCol * spec * mix(1., .35, uNight);
      // écume : la barre sur l'océan, liseré sur la lagune
      float fo = ocean * (1. - shore) * smoothstep(.55, .95, sin(shore * 26. + t * 1.3 + vn(vWp.xz * .05) * 5.) * .5 + .5 + (vn(vWp.xz * .9 + t * .2) - .5) * .7);
      fo += smoothstep(.07, .0, shore) * (.4 + .4 * vn(vWp.xz * 1.6 + t * .3)) * mix(.3, 1., ocean);
      wcol = mix(wcol, vec3(.95, .97, 1.) * mix(.12, 1., uDay), clamp(fo, 0., 1.) * .8);
      diffuseColor.rgb = land * (1. - water);
      vec3 li = texture2D(tLights, cuv).rgb * (1. - smoothstep(0., .02, outside));
      totalEmissiveRadiance += wcol * water + (1. - water) * li * uNight * 1.7 * (.65 + .7 * vn(vWp.xz * 1.7));
      `);
  };
  const g = new THREE.Mesh(new THREE.PlaneGeometry(90000, 90000).rotateX(-Math.PI / 2), mat);
  g.receiveShadow = true; g.matrixAutoUpdate = false; scene.add(g);
  return g;
}

// ============================================================ Matériau des bâtiments (fenêtres procédurales, éclairage de nuit)
function buildingMaterial() {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { uNight: SH.uNight, uZen: SH.uZen });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
      attribute vec4 aWall; attribute vec2 aSeed; varying vec4 vWall; varying vec2 vSeed;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
        vec3 isc = vec3(length(instanceMatrix[0].xyz), instanceMatrix[1].y, length(instanceMatrix[2].xyz));
        vWall = vec4(abs(normal.x) > .5 ? position.z * isc.z : position.x * isc.x, position.y * isc.y, isc.y, normal.y);
        vSeed = vec2(aSeed.x, 0.);
      #else
        vWall = aWall; vSeed = aSeed;
      #endif`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      uniform float uNight; uniform vec3 uZen; varying vec4 vWall; varying vec2 vSeed;
      float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      {
        float bH = vWall.z, roof = step(.5, vWall.w), sd = vSeed.x, style = vSeed.y;
        vec3 wallC = diffuseColor.rgb;
        vec2 cell = vec2(vWall.x / .36, vWall.y / .5);
        vec2 cf = fract(cell), ci = floor(cell);
        float tall = smoothstep(.75, 1.2, bH);
        float glassy = max(step(.5, style) * step(style, 1.5), step(8., bH) * step(.4, fract(sd * 7.31)) * step(style, .5));
        vec2 lo = mix(vec2(.2, .3), vec2(.05, .1), glassy), hi = mix(vec2(.8, .78), vec2(.95, .9), glassy);
        float win = step(lo.x, cf.x) * step(cf.x, hi.x) * step(lo.y, cf.y) * step(cf.y, hi.y);
        float lod = 1. - smoothstep(.22, .6, max(fwidth(cell.x), fwidth(cell.y)));
        float hasWin = tall * (1. - roof) * step(style, 1.5);
        vec3 glassC = mix(vec3(.07, .12, .17), uZen * .5 + .03, .5);
        glassC = mix(glassC, vec3(.12, .21, .29) + uZen * .25, glassy * .6);
        vec3 c = mix(wallC, glassC, win * hasWin * lod * .85);
        c = mix(c, mix(wallC, glassC, mix(.16, .7, glassy)), (1. - lod) * hasWin);
        vec3 roofC = bH < .8 ? mix(vec3(.46, .48, .52), vec3(.50, .27, .19), step(.5, fract(sd * 3.7))) * (.75 + .5 * fract(sd * 11.)) : wallC * vec3(.74, .75, .78);
        roofC = mix(roofC, wallC, step(1.5, style));
        c = mix(c, roofC, roof);
        c *= mix(1., mix(.62, 1., smoothstep(0., .5, vWall.y)), 1. - roof);
        diffuseColor.rgb = c;
        float rnd = h21(ci + sd * 57.);
        float lit = step(1. - .5 * uNight, rnd);
        vec3 lc = mix(vec3(1., .72, .4), vec3(.72, .86, 1.), step(.82, fract(rnd * 13.)));
        totalEmissiveRadiance += win * hasWin * lod * lit * uNight * lc * 2.4;
        totalEmissiveRadiance += (1. - lod) * hasWin * uNight * vec3(1., .72, .42) * .2;
        totalEmissiveRadiance += (1. - roof) * (1. - tall) * uNight * vec3(1., .6, .28) * .16 * step(.35, fract(sd * 5.3));
      }`);
  };
  return mat;
}
const BMAT = buildingMaterial();

// ============================================================ Maillage de prismes (bâtiments à emprise réelle, monuments)
class Mesher {
  constructor() { this.p = []; this.n = []; this.c = []; this.w = []; this.s = []; }
  v(x, y, z, nx, ny, nz, col, u, vv, H, roof, seed, style) { this.p.push(x, y, z); this.n.push(nx, ny, nz); this.c.push(col.r, col.g, col.b); this.w.push(u, vv, H, roof); this.s.push(seed, style); }
  // ring : [[X,Z],…] en coordonnées de scène ; top : anneau du haut (même nombre de sommets) pour les formes effilées
  prism(ring, y0, y1, col, seed = 0.5, style = 0, top = null, cap = true, H = null, roofCol = null) {
    let A = 0; const n = ring.length;
    for (let i = 0; i < n; i++) { const a = ring[i], b = ring[(i + 1) % n]; A += a[0] * b[1] - b[0] * a[1]; }
    if (A > 0) { ring = ring.slice().reverse(); if (top) top = top.slice().reverse(); }
    top = top || ring; H = H ?? (y1 - y0); let u = 0;
    for (let i = 0; i < n; i++) {
      const a = ring[i], b = ring[(i + 1) % n], ta = top[i], tb = top[(i + 1) % n];
      const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz) || 1e-6, nx = -dz / L, nz = dx / L, u2 = u + L;
      this.v(a[0], y0, a[1], nx, 0, nz, col, u, y0, H, 0, seed, style); this.v(b[0], y0, b[1], nx, 0, nz, col, u2, y0, H, 0, seed, style); this.v(tb[0], y1, tb[1], nx, 0, nz, col, u2, y1, H, 0, seed, style);
      this.v(a[0], y0, a[1], nx, 0, nz, col, u, y0, H, 0, seed, style); this.v(tb[0], y1, tb[1], nx, 0, nz, col, u2, y1, H, 0, seed, style); this.v(ta[0], y1, ta[1], nx, 0, nz, col, u, y1, H, 0, seed, style);
      u = u2;
    }
    if (cap) {
      const rc = roofCol || col;
      const tris = n === 3 ? [[0, 1, 2]] : n === 4 ? [[0, 1, 2], [0, 2, 3]] : THREE.ShapeUtils.triangulateShape(top.map(q => new THREE.Vector2(q[0], q[1])), []);
      for (const f of tris) {
        let a = top[f[0]], b = top[f[1]], c = top[f[2]];
        if ((b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1]) < 0) { const t = b; b = c; c = t; }
        for (const q of [a, b, c]) this.v(q[0], y1, q[1], 0, 1, 0, rc, 0, y1, H, 1, seed, roofCol ? 2 : style);
      }
    }
  }
  mesh(mat = BMAT) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('aWall', new THREE.Float32BufferAttribute(this.w, 4)); g.setAttribute('aSeed', new THREE.Float32BufferAttribute(this.s, 2));
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false;
    this.p = this.n = this.c = this.w = this.s = null;
    return m;
  }
}
// anneaux utilitaires dans un repère local (mètres) autour d'un point P, tourné de a (rad, sens trigo vu du dessus carte)
const loc = (P, a, lx, lz) => [P.x + (lx * Math.cos(a) + lz * Math.sin(a)) / U, P.z + (-lx * Math.sin(a) + lz * Math.cos(a)) / U];
const rectRing = (P, a, cx, cz, w, d) => [loc(P, a, cx - w / 2, cz - d / 2), loc(P, a, cx + w / 2, cz - d / 2), loc(P, a, cx + w / 2, cz + d / 2), loc(P, a, cx - w / 2, cz + d / 2)];
const ngonRing = (P, a, cx, cz, rx, rz, n, ph = 0) => Array.from({ length: n }, (_, i) => { const t = ph + i / n * Math.PI * 2; return loc(P, a, cx + Math.cos(t) * rx, cz + Math.sin(t) * rz); });
const COL = h => new THREE.Color(h);

// ============================================================ Bâtiments OSM
let BLDV;
const WALLS = ['#efe7d8', '#e6d7bd', '#dcc8a9', '#f3efe7', '#d8ba9c', '#cfd4d8', '#ead3b9', '#cbbba6', '#e2ddd0', '#d6c2a0'].map(COL);
const TOWERS = ['#dfe5ea', '#cfd8de', '#e9e4da', '#bfcad3', '#d9d2c4', '#aebdc9'].map(COL);
// zones dégagées pour les monuments modélisés à la main : [lat, lon, rayon m]
const CLEAR = [[5.33559, -4.02222, 34], [5.33290, -4.02008, 58], [5.32232, -4.01643, 40], [5.32828, -4.01837, 150], [5.48081, -4.07439, 190], [5.32680, -4.00573, 30]]
  .map(([la, lo, r]) => [lonX(lo), latY(la), r * r]);
const cleared = (x, y) => { for (const c of CLEAR) { const dx = x - c[0], dy = y - c[1]; if (dx * dx + dy * dy < c[2]) return true; } return false; };
// corrections de hauteur (emprise d'un complexe entier taguée avec la hauteur de sa tour, etc.) : [lat, lon, rayon m, hauteur m]
const HFIX = [[5.32657, -4.00463, 60, 14], [5.31944, -4.01574, 30, 13], [5.32724, -4.00504, 40, 14]].map(([la, lo, r, h]) => [lonX(lo), latY(la), r * r, h]);

const lodChunks = [];
function buildSmallBuildings() {
  const dv = BLDV, n = BLD.n, GC = 14, cells = Array.from({ length: GC * GC }, () => []);
  for (let i = 0; i < n; i++) {
    const x = dv.getUint16(i * 8, true) / 65535 * MW, y = dv.getUint16(i * 8 + 2, true) / 65535 * MH;
    if (cleared(x, y)) continue;
    cells[Math.min(GC - 1, y / MH * GC | 0) * GC + Math.min(GC - 1, x / MW * GC | 0)].push(i);
  }
  const box = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  // retire la face du dessous (indices 18..23 du groupe -Y)
  const idx = Array.from(box.index.array); idx.splice(18, 6); box.setIndex(idx);
  box.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(box.attributes.position.count * 3).fill(1), 3));
  const group = new THREE.Group();
  for (const cell of cells) {
    if (!cell.length) continue;
    // tri par emprise décroissante : permet d'alléger le rendu des tuiles lointaines
    cell.sort((a, b) => dv.getUint8(b * 8 + 4) * dv.getUint8(b * 8 + 5) - dv.getUint8(a * 8 + 4) * dv.getUint8(a * 8 + 5));
    const m = new THREE.InstancedMesh(box, BMAT, cell.length);
    const im = m.instanceMatrix.array, col = new Float32Array(cell.length * 3), seed = new Float32Array(cell.length * 2);
    let cx = 0, cz = 0;
    cell.forEach((i, k) => {
      const x = dv.getUint16(i * 8, true) / 65535 * MW, y = dv.getUint16(i * 8 + 2, true) / 65535 * MH;
      const w = dv.getUint8(i * 8 + 4) * 0.4 / U, d = dv.getUint8(i * 8 + 5) * 0.4 / U, a = dv.getUint8(i * 8 + 6) / 256 * Math.PI, h = Y(dv.getUint8(i * 8 + 7) * 0.25);
      const c = Math.cos(a), s = Math.sin(a), X = mx(x), Z = mz(y), o = k * 16;
      im[o] = c * w; im[o + 1] = 0; im[o + 2] = -s * w; im[o + 3] = 0; im[o + 4] = 0; im[o + 5] = h; im[o + 6] = 0; im[o + 7] = 0;
      im[o + 8] = s * d; im[o + 9] = 0; im[o + 10] = c * d; im[o + 11] = 0; im[o + 12] = X; im[o + 13] = 0; im[o + 14] = Z; im[o + 15] = 1;
      const r = hash(i, 7), wc = WALLS[(r * WALLS.length) | 0], j = 0.9 + hash(i, 3) * 0.2;
      col[k * 3] = wc.r * j; col[k * 3 + 1] = wc.g * j; col[k * 3 + 2] = wc.b * j; seed[k * 2] = hash(i, 11);
      cx += X; cz += Z;
    });
    m.instanceColor = new THREE.InstancedBufferAttribute(col, 3);
    m.geometry = box.clone(); m.geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 2));
    m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; m.computeBoundingSphere();
    group.add(m); lodChunks.push({ m, n: cell.length, x: cx / cell.length, z: cz / cell.length });
  }
  scene.add(group);
}

function buildBigBuildings() {
  const GC = 6, ms = Array.from({ length: GC * GC }, () => null); let count = 0;
  BLD.big.forEach((b, bi) => {
    let h = b[0]; const pts = []; let x = 0, y = 0, sx = 0, sy = 0;
    for (let i = 1; i < b.length; i += 2) { x += b[i]; y += b[i + 1]; pts.push([x / 2, y / 2]); sx += x / 2; sy += y / 2; }
    const cx = sx / pts.length, cy = sy / pts.length;
    if (cleared(cx, cy)) return;
    for (const f of HFIX) { const dx = cx - f[0], dy = cy - f[1]; if (dx * dx + dy * dy < f[2]) h = f[3]; }
    const ci = Math.min(GC - 1, cy / MH * GC | 0) * GC + Math.min(GC - 1, cx / MW * GC | 0);
    const M = ms[ci] || (ms[ci] = new Mesher());
    const r = hash(bi, 21), tall = h > 30;
    const base = tall ? TOWERS[(r * TOWERS.length) | 0] : WALLS[(r * WALLS.length) | 0];
    const j = 0.9 + hash(bi, 5) * 0.2, col = new THREE.Color(base.r * j, base.g * j, base.b * j);
    const ring = pts.map(([px, py]) => [mx(px), mz(py)]);
    // Cité administrative : verre bronze sombre
    const style = (h > 60 && cx > lonX(-4.0245) && cx < lonX(-4.0218) && cy > latY(5.3315) && cy < latY(5.3355)) ? 1 : 0;
    if (style) col.set('#8a7462');
    M.prism(ring, 0, Y(h), col, hash(bi, 13), style);
    // édicule technique sur les tours
    if (h > 45 && pts.length < 40) { const k = 0.45, rr = ring.map(q => [mx(cx) + (q[0] - mx(cx)) * k, mz(cy) + (q[1] - mz(cy)) * k]); M.prism(rr, Y(h), Y(h + 5), col.clone().multiplyScalar(0.8), 0.3, 2, null, true, Y(h + 5)); }
    count++;
  });
  for (const M of ms) if (M && M.p.length) scene.add(M.mesh());
  return count;
}

// ============================================================ Routes, ponts, rail
const paths = []; // pour la circulation
function buildRoads() {
  const WIDTH = [24, 19, 15, 11, 8.5];
  const key = (x, y) => Math.round(x) + '|' + Math.round(y);
  const ends = new Map();
  const roads = GEO.roads.map(r => ({ ...r, pts: dec(r.p) }));
  for (const r of roads) if (r.b) { const p = r.pts, n = p.length; for (const k of [key(p[0], p[1]), key(p[n - 2], p[n - 1])]) ends.set(k, (ends.get(k) || 0) + 1); }
  const groups = [0, 1, 2, 3, 4].map(() => ({ p: [], i: [] }));
  const deck = { p: [], i: [] }, piers = [];
  for (const r of roads) {
    let P = []; const src = r.pts;
    for (let i = 0; i < src.length; i += 2) P.push([src[i], src[i + 1]]);
    let w = WIDTH[r.c] * (r.o ? 0.62 : 1) * (r.l ? 0.6 : 1);
    let hs = null, L = 0;
    if (r.b) { // rééchantillonnage + profil en long du pont
      const Q = [P[0]];
      for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i], d = Math.hypot(b[0] - a[0], b[1] - a[1]), k = Math.max(1, Math.ceil(d / 14)); for (let j = 1; j <= k; j++) Q.push([lerp(a[0], b[0], j / k), lerp(a[1], b[1], j / k)]); }
      P = Q; const cum = [0]; for (let i = 1; i < P.length; i++) cum.push(cum[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
      L = cum[cum.length - 1];
      const c0 = ends.get(key(P[0][0], P[0][1])) > 1, c1 = ends.get(key(P[P.length - 1][0], P[P.length - 1][1])) > 1;
      let Hb = 5 + 5.5 * Math.min(3, r.b); if (!c0 && !c1) Hb = Math.min(Hb, 2 + L * 0.09);
      const ramp = Math.min(110, L * 0.45);
      hs = cum.map(s => Hb * (c0 ? 1 : sstep(0, ramp, s)) * (c1 ? 1 : sstep(0, ramp, L - s)));
    }
    const G = groups[r.c], base = G.p.length / 3, yb = 0.05 + (4 - r.c) * 0.012;
    const fl = new Float32Array(P.length * 3);
    for (let i = 0; i < P.length; i++) {
      const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)];
      let tx = b[0] - a[0], ty = b[1] - a[1]; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
      const X = mx(P[i][0]), Z = mz(P[i][1]), nx = -ty * w / 2 / U, nz = -tx * w / 2 / U, yy = yb + (hs ? Y(hs[i]) : 0);
      G.p.push(X + nx, yy, Z + nz, X - nx, yy, Z - nz);
      fl[i * 3] = X; fl[i * 3 + 1] = yy; fl[i * 3 + 2] = Z;
      if (i) { const q = base + i * 2; G.i.push(q - 2, q - 1, q, q - 1, q + 1, q); }
      if (hs && hs[i] > 1.2) { // tablier (flancs) + piles
        const db = deck.p.length / 3, t = Y(1.8);
        deck.p.push(X + nx * 1.06, yy + 0.02, Z + nz * 1.06, X + nx * 1.06, yy - t, Z + nz * 1.06, X - nx * 1.06, yy + 0.02, Z - nz * 1.06, X - nx * 1.06, yy - t, Z - nz * 1.06);
        if (i && hs[i - 1] > 1.2) deck.i.push(db - 4, db - 3, db, db - 3, db + 1, db, db - 2, db, db + 2, db - 2, db + 2, db - 1, db - 1, db + 2, db + 3, db - 3, db - 1, db + 3, db - 3, db + 3, db + 1);
        if (i % 4 === 2 && hs[i] > 3) piers.push([X, Z, yy - t, Math.atan2(-ty, tx), w * 0.55 / U]);
      }
    }
    if (r.c <= 3 && !r.l) { const cum = new Float32Array(P.length); for (let i = 1; i < P.length; i++) cum[i] = cum[i - 1] + Math.hypot(fl[i * 3] - fl[i * 3 - 3], fl[i * 3 + 2] - fl[i * 3 - 1]); if (cum[P.length - 1] > 8) paths.push({ fl, cum, len: cum[P.length - 1], c: r.c, o: r.o, w: w / U }); }
  }
  const roadMats = [];
  groups.forEach((G, c) => {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(G.p, 3)); g.setIndex(G.i);
    const nn = new Float32Array(G.p.length); for (let i = 1; i < nn.length; i += 3) nn[i] = 1; g.setAttribute('normal', new THREE.BufferAttribute(nn, 3));
    const m = new THREE.MeshLambertMaterial({ color: c < 2 ? 0x4b4e57 : c < 4 ? 0x5d5f66 : 0x6f6f72, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 - (4 - c), polygonOffsetUnits: -2 - (4 - c) * 2, emissive: 0xff9a3c, emissiveIntensity: 0 });
    m.userData.glow = c < 2 ? 1 : c < 4 ? 0.55 : 0.3; roadMats.push(m);
    const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; mesh.renderOrder = 2; scene.add(mesh);
  });
  { // tabliers et piles
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(deck.p, 3)); g.setIndex(deck.i); g.computeVertexNormals();
    const conc = new THREE.MeshLambertMaterial({ color: 0xcfc8ba, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(g, conc); mesh.castShadow = true; mesh.matrixAutoUpdate = false; scene.add(mesh);
    const pm = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, -0.5, 0), conc, piers.length), o = new THREE.Object3D();
    piers.forEach((p, i) => { o.position.set(p[0], p[2], p[1]); o.rotation.set(0, p[3], 0); o.scale.set(0.22, p[2] + 0.6, p[4]); o.updateMatrix(); pm.setMatrixAt(i, o.matrix); });
    pm.castShadow = true; scene.add(pm);
  }
  // rues secondaires : lignes fines visibles de près
  const lp = []; for (const e of GEO.minor) { const p = dec(e); for (let i = 2; i < p.length; i += 2) lp.push(mx(p[i - 2]), 0.035, mz(p[i - 1]), mx(p[i]), 0.035, mz(p[i + 1])); }
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3));
  const minor = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0x6f6a61, transparent: true, opacity: 0.5, depthWrite: false }));
  minor.matrixAutoUpdate = false; scene.add(minor);
  return { roadMats, minor };
}

function buildRail() {
  const rail = [], metro = [];
  for (const r of GEO.rail) { const p = dec(r.p), arr = r.c === 2 ? metro : r.c === 0 ? rail : null; if (!arr) continue; for (let i = 2; i < p.length; i += 2) arr.push(mx(p[i - 2]), 0, mz(p[i - 1]), mx(p[i]), 0, mz(p[i + 1])); }
  const mk = (arr, y, mat) => { const g = new THREE.BufferGeometry(); for (let i = 1; i < arr.length; i += 3) arr[i] = y; g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3)); const l = new THREE.LineSegments(g, mat); l.matrixAutoUpdate = false; scene.add(l); return l; };
  mk(rail, 0.09, new THREE.LineBasicMaterial({ color: 0x2f2a28, transparent: true, opacity: 0.75 }));
  // métro : ruban lumineux pulsé
  const g = new THREE.BufferGeometry(); const n = metro.length / 6; const pos = [], prog = []; let s = 0;
  for (let i = 0; i < n; i++) { const a = [metro[i * 6], metro[i * 6 + 2]], b = [metro[i * 6 + 3], metro[i * 6 + 5]], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-6, nx = -(b[1] - a[1]) / d * 0.45, nz = (b[0] - a[0]) / d * 0.45, y = 0.6;
    pos.push(a[0] + nx, y, a[1] + nz, a[0] - nx, y, a[1] - nz, b[0] + nx, y, b[1] + nz, a[0] - nx, y, a[1] - nz, b[0] - nx, y, b[1] - nz, b[0] + nx, y, b[1] + nz); prog.push(s, s, s + d, s, s + d, s + d); s += d; }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aS', new THREE.Float32BufferAttribute(prog, 1));
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uTime: SH.uTime, uNight: SH.uNight },
    vertexShader: `attribute float aS; varying float vS; void main(){ vS = aS; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: `uniform float uTime, uNight; varying float vS; void main(){ float dash = step(.5, fract(vS / 5. - uTime * .6)); float pulse = pow(.5 + .5 * sin(vS * .02 - uTime * 2.), 6.); vec3 c = mix(vec3(.15, .78, .92), vec3(.8, 1., 1.), pulse * .6) * (1. + uNight * 1.4 + pulse * 1.6); gl_FragColor = vec4(c, dash * .9); }` }));
  m.frustumCulled = false; m.renderOrder = 5; scene.add(m);
  return m;
}

function buildCommunes() {
  const pos = []; const colors = [];
  const pal = ['#ffb14a', '#7be0c3', '#ff8f7a', '#9bd0ff', '#ffe27a', '#c9a6ff', '#8ef0a0', '#ffa3d1'];
  GEO.admin.forEach((a, ai) => { const c = new THREE.Color(pal[ai % pal.length]); for (const r of a.r) { const p = dec(r); for (let i = 2; i < p.length; i += 2) { const out = q => q < 5; if (out(p[i - 2]) || out(p[i]) || out(MW - p[i - 2]) || out(MW - p[i]) || out(p[i - 1]) || out(p[i + 1]) || out(MH - p[i - 1]) || out(MH - p[i + 1])) continue; pos.push(mx(p[i - 2]), 0.45, mz(p[i - 1]), mx(p[i]), 0.45, mz(p[i + 1])); colors.push(c.r, c.g, c.b, c.r, c.g, c.b); } } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  g.setAttribute('aD', new THREE.Float32BufferAttribute(pos.map((_, i) => i), 1));
  const l = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.55, depthWrite: false, depthTest: false }));
  l.matrixAutoUpdate = false; l.renderOrder = 4; scene.add(l); return l;
}

// ============================================================ Arbres (forêt du Banco, bois, parcs)
function buildTrees(sharpMask) {
  const S = 1024, c = mkCanvas(S), x = c.getContext('2d', { willReadFrequently: true });
  x.fillStyle = '#000'; x.fillRect(0, 0, S, S);
  x.fillStyle = '#f00'; fillPolys(x, GEO.land.forest, S); fillPolys(x, GEO.land.banco, S);
  x.fillStyle = '#700'; fillPolys(x, GEO.land.park, S); x.fillStyle = '#500'; fillPolys(x, GEO.land.wet, S);
  x.fillStyle = '#000'; drawWater(x, S);
  const d = x.getImageData(0, 0, S, S).data;
  const GC = 5, cells = Array.from({ length: GC * GC }, () => []);
  let seed = 1; const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
  const TARGET = 135000; let placed = 0;
  for (let k = 0; k < 2600000 && placed < TARGET; k++) {
    const u = rnd(), v = rnd(), w = d[((v * S | 0) * S + (u * S | 0)) * 4];
    if (w < 60 || rnd() * 255 > w) continue;
    cells[Math.min(GC - 1, (1 - v) * GC | 0) * GC + Math.min(GC - 1, u * GC | 0)].push([mx(u * MW), mz((1 - v) * MH), rnd(), rnd()]); placed++;
  }
  const geo = new THREE.IcosahedronGeometry(1, 0);
  const mat = new THREE.MeshLambertMaterial({ flatShading: true });
  const greens = ['#2f6b34', '#3a7a3b', '#27602f', '#4a8a40', '#356f2d', '#1f5a33'].map(COL), o = new THREE.Object3D();
  for (const cell of cells) {
    if (!cell.length) continue;
    const m = new THREE.InstancedMesh(geo, mat, cell.length);
    cell.forEach((t, i) => { const r = (0.6 + t[2] * 0.6), h = r * (1.1 + t[3] * 0.8); o.position.set(t[0], h * 0.75, t[1]); o.scale.set(r, h, r); o.rotation.set(0, t[2] * 6.28, 0); o.updateMatrix(); m.setMatrixAt(i, o.matrix); const g = greens[(t[3] * greens.length) | 0]; m.setColorAt(i, g.clone().multiplyScalar(0.8 + t[2] * 0.45)); });
    m.castShadow = true; m.receiveShadow = true; m.matrixAutoUpdate = false; m.computeBoundingSphere(); scene.add(m);
  }
  return placed;
}

// ============================================================ Monuments modélisés à la main
const glow = []; // matériaux émissifs pilotés par la nuit
function emissiveMat(color, emissive, kNight, kDay = 0) { const m = new THREE.MeshLambertMaterial({ color, emissive, emissiveIntensity: kDay }); m.userData = { kNight, kDay }; glow.push(m); return m; }
function lineMesh(pts, color, opacity = 0.9) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); const l = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color, transparent: true, opacity })); l.matrixAutoUpdate = false; scene.add(l); return l; }
function addMesh(geo, mat, pos, rotY = 0, scale = null) { const m = new THREE.Mesh(geo, mat); m.position.copy(pos); m.rotation.y = rotY; if (scale) m.scale.copy(scale); m.castShadow = m.receiveShadow = true; m.updateMatrix(); m.matrixAutoUpdate = false; scene.add(m); return m; }

function stadium(M, P, rot, a, b, hm, opts = {}) { // a,b : demi-axes extérieurs (m)
  const N = 56, white = COL(opts.shell || '#f1efe9'), seat = COL(opts.seat || '#e8842c'), roofC = COL(opts.roof || '#fbfaf6');
  const ring = (ka, kb) => ngonRing(P, rot, 0, 0, a * ka, b * kb, N);
  const steps = 5;
  for (let s = 0; s < steps; s++) { // gradins en terrasses, creux au centre
    const k0 = 0.52 + (1 - 0.52) * s / steps, k1 = 0.52 + (1 - 0.52) * (s + 1) / steps, y1 = Y(hm * (0.18 + 0.82 * (s + 1) / steps));
    const outer = ring(k1, k1), inner = ring(k0, k0);
    for (let i = 0; i < N; i++) { const j = (i + 1) % N; const col = (s % 2 ? seat : seat.clone().multiplyScalar(0.82)); if (s === steps - 1) { } M.prism([inner[i], inner[j], outer[j], outer[i]], 0, y1, s === steps - 1 ? white : col, 0.5, 2, null, true, y1, s === steps - 1 ? white : col); }
  }
  // auvent
  const o1 = ring(1.06, 1.06), o0 = ring(0.7, 0.7);
  for (let i = 0; i < N; i++) { const j = (i + 1) % N; M.prism([o0[i], o0[j], o1[j], o1[i]], Y(hm * 1.12), Y(hm * 1.2), roofC, 0.5, 2); }
  // pelouse
  const pitch = new THREE.Mesh(new THREE.PlaneGeometry(105 / U, 68 / U).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x3f9a45, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8 }));
  pitch.position.set(P.x, 0.12, P.z); pitch.rotation.y = rot + Math.PI / 2; pitch.receiveShadow = true; scene.add(pitch);
  if (opts.lights) for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { const q = loc(P, rot, sx * a * 0.8, sz * b * 0.8); addMesh(new THREE.SphereGeometry(0.45, 8, 6), emissiveMat(0xffffff, 0xfff4d6, 6), new THREE.Vector3(q[0], Y(hm * 1.5), q[1])); }
}

function buildLandmarks() {
  const M = new Mesher();
  // ---------- Tour F (421 m) : fût effilé, vitrage clair, flèche
  { const P = LL(5.33559, -4.02222), col = COL('#b9d2e2'), H = 421, segs = 12, prof = t => 15.5 * (0.86 + 0.34 * Math.sin(Math.PI * Math.min(1, t * 1.08) ** 0.8) * (1 - t * 0.35)) * (1 - 0.5 * t ** 3);
    for (let s = 0; s < segs; s++) { const t0 = s / segs, t1 = (s + 1) / segs, h0 = 372 * t0, h1 = 372 * t1;
      M.prism(ngonRing(P, 0.3, 0, 0, prof(t0), prof(t0) * 0.92, 16, s * 0.0), Y(h0), Y(h1), col, 0.77, 1, ngonRing(P, 0.3, 0, 0, prof(t1), prof(t1) * 0.92, 16), s === segs - 1, Y(H)); }
    M.prism(ngonRing(P, 0.3, 0, 0, 5, 5, 8), Y(372), Y(396), COL('#e8eef2'), 0.3, 2, ngonRing(P, 0.3, 0, 0, 2.2, 2.2, 8));
    M.prism(ngonRing(P, 0.3, 0, 0, 1.3, 1.3, 6), Y(396), Y(421), COL('#f4f6f8'), 0.3, 2, ngonRing(P, 0.3, 0, 0, 0.3, 0.3, 6));
    addMesh(new THREE.SphereGeometry(0.22, 10, 8), emissiveMat(0xff3b30, 0xff2a1e, 8, 1.5), new THREE.Vector3(P.x, Y(423), P.z)).userData.blink = true;
  }
  // ---------- Cathédrale Saint-Paul : tour-croix au sud-est, nef triangulaire, sept haubans
  { const A = LL(5.33256, -4.01976), B1 = LL(5.33334, -4.01998), B2 = LL(5.33287, -4.02050), white = COL('#f6f3ec');
    const mid = new THREE.Vector3().addVectors(B1, B2).multiplyScalar(0.5), ax = new THREE.Vector3().subVectors(mid, A), Ln = ax.length(); ax.normalize();
    const px = new THREE.Vector3(-ax.z, 0, ax.x);
    // nef : toit incliné, haut côté tour, bas au fond
    const hA = Y(34), hB = Y(9), g = new THREE.BufferGeometry();
    const a0 = A.clone().addScaledVector(ax, 1.6).addScaledVector(px, -1.2), a1 = A.clone().addScaledVector(ax, 1.6).addScaledVector(px, 1.2);
    const V = [[a0.x, hA, a0.z], [a1.x, hA, a1.z], [B1.x, hB, B1.z], [B2.x, hB, B2.z], [a0.x, 0, a0.z], [a1.x, 0, a1.z], [B1.x, 0, B1.z], [B2.x, 0, B2.z]];
    const F = [[0, 1, 2], [0, 2, 3], [4, 0, 3], [4, 3, 7], [1, 5, 6], [1, 6, 2], [3, 2, 6], [3, 6, 7], [4, 5, 1], [4, 1, 0]];
    const pos = []; for (const f of F) for (const i of f) pos.push(...V[i]);
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
    const nave = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: 0xf4f0e8, side: THREE.DoubleSide })); nave.castShadow = nave.receiveShadow = true; scene.add(nave);
    // vitraux latéraux
    const vg = new THREE.BufferGeometry(), vp = [];
    for (const [s, e, hs, he] of [[a0, B2, hA, hB], [a1, B1, hA, hB]]) for (let k = 0; k < 9; k++) { const t0 = 0.08 + k * 0.1, t1 = t0 + 0.07; const p0 = s.clone().lerp(e, t0), p1 = s.clone().lerp(e, t1), y0 = lerp(hs, he, t0) * 0.82, y1 = lerp(hs, he, t1) * 0.82; const off = px.clone().multiplyScalar(s === a0 ? -0.03 : 0.03); p0.add(off); p1.add(off); vp.push(p0.x, 0.15, p0.z, p1.x, 0.15, p1.z, p1.x, y1, p1.z, p0.x, 0.15, p0.z, p1.x, y1, p1.z, p0.x, y0, p0.z); }
    vg.setAttribute('position', new THREE.Float32BufferAttribute(vp, 3)); vg.computeVertexNormals();
    const vit = new THREE.Mesh(vg, emissiveMat(0x2a5fa8, 0xff9a3c, 2.6, 0.05)); vit.material.side = THREE.DoubleSide; scene.add(vit);
    // tour-croix : fût blanc effilé, légèrement en avant de la nef
    const T = A.clone().addScaledVector(ax, -1.0), rot = Math.atan2(-ax.z, ax.x);
    M.prism(rectRing(T, rot, 0, 0, 11, 8), 0, Y(52), white, 0.5, 2, rectRing(T, rot, 0, 0, 5, 4.5), true, Y(70));
    M.prism(rectRing(T, rot, 0, 0, 5, 4.5), Y(52), Y(70), white, 0.5, 2, rectRing(T, rot, 0, 0, 2.6, 2.6), true, Y(70));
    M.prism(rectRing(T, rot, 0, 0, 3, 24), Y(54), Y(58), white, 0.5, 2);             // bras de la croix
    // sept haubans de la tour vers le toit
    const cab = [], top = new THREE.Vector3(T.x, Y(60), T.z);
    for (let k = 0; k < 7; k++) { const t = (k + 0.5) / 7, e = B2.clone().lerp(B1, t).lerp(A, 0.22); cab.push(top.x, top.y, top.z, e.x, lerp(hB, hA, 0.22) + 0.05, e.z); }
    lineMesh(cab, 0xffffff, 0.95);
  }
  // ---------- La Pyramide : emprise réelle, gradins qui se resserrent
  { const b = [[5.32267, -4.01637], [5.32212, -4.01614], [5.32204, -4.01618], [5.32203, -4.01647], [5.32207, -4.01668], [5.32221, -4.01671], [5.32240, -4.01658], [5.32266, -4.01641]].map(([la, lo]) => { const p = LL(la, lo); return [p.x, p.z]; });
    const cx = b.reduce((s, p) => s + p[0], 0) / b.length, cz = b.reduce((s, p) => s + p[1], 0) / b.length, col = COL('#d8cdb8'), dark = COL('#6c5f52');
    const L = 15; for (let i = 0; i < L; i++) { const k = 1 - 0.8 * (i / L) ** 1.1, r = b.map(q => [cx + (q[0] - cx) * k, cz + (q[1] - cz) * k]); M.prism(r, Y(62 * i / L), Y(62 * (i + 1) / L - 0.9), i % 2 ? col : col.clone().multiplyScalar(0.93), 0.4, 0, null, true, Y(62)); const r2 = b.map(q => [cx + (q[0] - cx) * k * 0.96, cz + (q[1] - cz) * k * 0.96]); M.prism(r2, Y(62 * (i + 1) / L - 0.9), Y(62 * (i + 1) / L), dark, 0.4, 2, null, false); }
  }
  // ---------- Stades
  stadium(M, LL(5.32828, -4.01837), 0.0, 122, 138, 26, { seat: '#f08a2a', lights: true });
  stadium(M, LL(5.48081, -4.07439), 0.25, 150, 172, 46, { seat: '#f08a2a', shell: '#f6f4ee', lights: true });
  // ---------- Hôtel Ivoire : la tour
  { const P = LL(5.32680, -4.00573), col = COL('#f1ede4');
    M.prism(ngonRing(P, 0.2, 0, 0, 24, 13, 6), 0, Y(84), col, 0.62, 0, null, true, Y(84));
    M.prism(ngonRing(P, 0.2, 0, 0, 12, 7, 6), Y(84), Y(92), COL('#d9d4c8'), 0.3, 2);
  }
  // ---------- Mosquée du Plateau : coupole bleue + minaret
  { const P = LL(5.31944, -4.01574);
    addMesh(new THREE.SphereGeometry(1.5, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x2f7fd0 }), new THREE.Vector3(P.x, Y(13), P.z), 0, new THREE.Vector3(1, 1.25, 1));
    M.prism(ngonRing(P, 0, 26, -14, 2.4, 2.4, 8), 0, Y(46), COL('#f4f1ea'), 0.5, 2, ngonRing(P, 0, 26, -14, 1.6, 1.6, 8));
    M.prism(ngonRing(P, 0, 26, -14, 2.2, 2.2, 8), Y(46), Y(54), COL('#2f7fd0'), 0.5, 2, ngonRing(P, 0, 26, -14, 0.2, 0.2, 8));
  }
  // ---------- Pont Alassane-Ouattara : pylône et haubans (tablier réel est-ouest)
  { const P = LL(5.33490, -4.01600), white = COL('#f4f2ec'), dy = Y(16.5);
    for (const s of [-1, 1]) M.prism(rectRing(P, 0, 0, s * 12, 6, 4.5), 0, Y(74), white, 0.5, 2, rectRing(P, 0, 0, s * 2.2, 4.5, 3.5), true, Y(110));
    M.prism(rectRing(P, 0, 0, 0, 5, 7.5), Y(74), Y(112), white, 0.5, 2, rectRing(P, 0, 0, 0, 3, 4), true, Y(112));
    M.prism(rectRing(P, 0, 0, 0, 5, 28), Y(15), Y(18.5), white, 0.5, 2);
    const cab = [];
    for (const dir of [-1, 1]) for (let k = 1; k <= 11; k++) for (const s of [-1, 1]) { const top = Y(74 + (112 - 76) * (k / 11)); const e = loc(P, 0, dir * (28 + k * 20), s * 9); cab.push(P.x, top, P.z + s * 0.12, e[0], dy + 0.05, e[1]); }
    lineMesh(cab, 0xf8f8f8, 0.9);
    addMesh(new THREE.SphereGeometry(0.16, 8, 6), emissiveMat(0xff3b30, 0xff2a1e, 8, 1), new THREE.Vector3(P.x, Y(113.5), P.z)).userData.blink = true;
  }
  // ---------- Phare de Port-Bouët
  { const P = LL(5.25036, -4.00187); M.prism(ngonRing(P, 0, 0, 0, 3.2, 3.2, 10), 0, Y(26), COL('#f5f2ea'), 0.5, 2, ngonRing(P, 0, 0, 0, 2, 2, 10)); addMesh(new THREE.SphereGeometry(0.42, 10, 8), emissiveMat(0xfff3c4, 0xfff0b0, 14, 0.6), new THREE.Vector3(P.x, Y(29), P.z)); }
  // ---------- Port : portiques (positions OSM), conteneurs, cuves
  { const steel = COL('#e2572b'), dark = COL('#39424e');
    const cranes = GEO.cranes.slice();
    for (let k = 0; k < 6; k++) cranes.push([14047, 7700 + k * 95, 0, 1]);  // compléments le long du même quai
    const seen = [];
    for (const c of cranes) { if (seen.some(s => Math.hypot(s[0] - c[0], s[1] - c[1]) < 45)) continue; seen.push(c);
      const P = new THREE.Vector3(mx(c[0]), 0, mz(c[1])), a = c[0] > 13500 && c[1] < 9000 ? 0 : c[2];
      for (const [lx, lz] of [[-9, -11], [9, -11], [-9, 11], [9, 11]]) M.prism(rectRing(P, a, lx, lz, 1.6, 1.6), 0, Y(42), steel, 0.5, 2);
      M.prism(rectRing(P, a, 0, 0, 22, 26), Y(42), Y(46), steel, 0.5, 2);
      M.prism(rectRing(P, a, -22, 0, 96, 3.4), Y(46), Y(49), steel, 0.5, 2);        // flèche vers le bassin
      M.prism(rectRing(P, a, 0, 0, 3, 3), Y(49), Y(68), steel, 0.5, 2, rectRing(P, a, 0, 0, 1, 1));
      M.prism(rectRing(P, a, -6, 0, 7, 5), Y(49), Y(54), dark, 0.5, 2);
    }
    const cc = ['#c8472e', '#2f6fb0', '#e2a13a', '#3c8f5a', '#8a8f98', '#b23a48', '#1f4f7a'].map(COL);
    for (let i = 0; i < 520; i++) { const r1 = hash(i, 91), r2 = hash(i, 92), r3 = hash(i, 93); const cxm = 14110 + (r1 * 9 | 0) * 22, cym = 7690 + (r2 * 30 | 0) * 16.5; if (isWater(cxm, cym) || isWater(cxm + 14, cym) || isWater(cxm - 14, cym) || isWater(cxm, cym + 14) || isWater(cxm, cym - 14)) continue; const P = new THREE.Vector3(mx(cxm), 0, mz(cym)); const lv = 1 + (r3 * 4 | 0); M.prism(rectRing(P, 0, 0, 0, 12.2, 2.5 * 4.4), 0, Y(2.6 * lv), cc[(hash(i, 94) * cc.length) | 0], 0.5, 2); }
    const tm = new THREE.MeshLambertMaterial({ color: 0xe9e6de }), tg = new THREE.CylinderGeometry(1, 1, 1, 18).translate(0, 0.5, 0);
    const tk = new THREE.InstancedMesh(tg, tm, GEO.tanks.length), o = new THREE.Object3D();
    GEO.tanks.forEach((t, i) => { o.position.set(mx(t[0]), 0, mz(t[1])); o.scale.set(t[2] / U, Y(t[3] ? 28 : Math.min(18, 6 + t[2] * 0.5)), t[2] / U); o.updateMatrix(); tk.setMatrixAt(i, o.matrix); });
    tk.castShadow = tk.receiveShadow = true; scene.add(tk);
  }
  scene.add(M.mesh());
}

// ============================================================ Bateaux, avion, circulation
const movers = [];
function shipMesh(len, wid, hullC, deckC, cargo) {
  const g = new THREE.Group(), L = len / U, Wd = wid / U;
  const sh = new THREE.Shape(); sh.moveTo(-L / 2, -Wd / 2); sh.lineTo(L * 0.32, -Wd / 2); sh.lineTo(L / 2, 0); sh.lineTo(L * 0.32, Wd / 2); sh.lineTo(-L / 2, Wd / 2); sh.closePath();
  const hull = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: Y(len * 0.05), bevelEnabled: false }).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: hullC })); hull.castShadow = true; g.add(hull);
  const top = Y(len * 0.05);
  const br = new THREE.Mesh(new THREE.BoxGeometry(L * 0.12, Y(len * 0.07), Wd * 0.8), new THREE.MeshLambertMaterial({ color: deckC })); br.position.set(-L * 0.38, top + Y(len * 0.035), 0); br.castShadow = true; g.add(br);
  if (cargo) { const cc = [0xc8472e, 0x2f6fb0, 0xe2a13a, 0x3c8f5a]; for (let i = 0; i < 9; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(L * 0.065, Y(len * (0.02 + 0.02 * hash(i, len))), Wd * 0.82), new THREE.MeshLambertMaterial({ color: cc[i % 4] })); b.position.set(-L * 0.27 + i * L * 0.07, top + Y(len * 0.012), 0); g.add(b); } }
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.12 + L * 0.01, 6, 5), emissiveMat(0xffffff, 0xfff1c9, 8)); lamp.position.set(-L * 0.38, top + Y(len * 0.085), 0); g.add(lamp);
  return g;
}
function buildMovers(maskCanvas) {
  const inWater = (lat, lon) => isWater(lonX(lon), latY(lat)) && isWater(lonX(lon) + 25, latY(lat)) && isWater(lonX(lon) - 25, latY(lat));
  const route = (pts, speed, mesh, loop = true) => {
        const good = pts.filter(p => inWater(p[0], p[1])); if (good.length < 2) return;
    const curve = new THREE.CatmullRomCurve3(good.map(p => LL(p[0], p[1])), loop, 'centripetal', 0.5);
    scene.add(mesh); movers.push({ mesh, curve, speed: speed / curve.getLength(), t: hash(pts.length, speed * 10), loop, y: 0.02 });
  };
  // bateaux-bus (gares lagunaires relevées dans OSM)
  route([[5.31405, -4.01730], [5.31300, -4.02400], [5.31120, -4.03300], [5.31250, -4.02600]], 3.2, shipMesh(26, 6.5, 0xf2f2f2, 0xff8a1f));
  route([[5.31430, -4.01650], [5.31440, -4.01300], [5.31400, -4.01060], [5.31480, -4.01350]], 2.4, shipMesh(24, 6, 0xf2f2f2, 0x22a06b));
  route([[5.31600, -3.95300], [5.31900, -3.96600], [5.31500, -3.97800], [5.31300, -3.98100], [5.31700, -3.96800]], 3.0, shipMesh(24, 6, 0xf5f5f5, 0x2f6fb0));
  // porte-conteneurs : du large vers le port par le canal de Vridi
  route([[5.2150, -4.0040], [5.2400, -4.0044], [5.2520, -4.0050], [5.2640, -4.0095], [5.2760, -4.0160], [5.2900, -4.0210], [5.2760, -4.0170], [5.2640, -4.0100], [5.2520, -4.0052], [5.2400, -4.0046]], 2.2, shipMesh(240, 34, 0x1e3a5f, 0xf2f2f2, true));
  // navires à quai
  for (const [la, lo, rot, c] of [[5.27480, -4.01420, Math.PI / 2, 0x7a2e2e], [5.26980, -4.01420, Math.PI / 2, 0x234a3a], [5.29500, -4.02080, 1.2, 0x2a2f3a]]) { if (!inWater(la, lo)) continue; const s = shipMesh(210, 30, c, 0xf0f0f0, true); s.position.copy(LL(la, lo)); s.rotation.y = rot; scene.add(s); }

  // avion : décollage sur la piste réelle
  const rw = GEO.land.runway.map(r => dec(r.p)).sort((a, b) => b.length - a.length)[0];
  if (rw) {
    const a = new THREE.Vector3(mx(rw[0]), 0, mz(rw[1])), b = new THREE.Vector3(mx(rw[rw.length - 2]), 0, mz(rw[rw.length - 1])), dir = b.clone().sub(a).normalize();
    const pl = new THREE.Group(), wm = new THREE.MeshLambertMaterial({ color: 0xf7f7f7 });
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 5.6, 4, 10).rotateZ(Math.PI / 2), wm); pl.add(body);
    const wing = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.08, 6.6), wm); wing.position.x = 0.1; pl.add(wing);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.07, 2.4), wm); tail.position.x = -2.9; pl.add(tail);
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.2, 0.08), new THREE.MeshLambertMaterial({ color: 0xff8200 })); fin.position.set(-2.9, 0.6, 0); pl.add(fin);
    const bl = new THREE.Mesh(new THREE.SphereGeometry(0.16, 6, 5), emissiveMat(0xffffff, 0xffffff, 10, 3)); bl.position.y = -0.5; bl.userData.blink = true; pl.add(bl);
    pl.traverse(o => { if (o.isMesh) o.castShadow = true; });
    scene.add(pl); movers.push({ plane: pl, a, b, dir, t: 0.35 });
  }
}

let traffic = null;
function buildTraffic() {
  const N = 2600, tot = paths.reduce((s, p) => s + p.len * (p.c < 2 ? 2.2 : 1), 0), cars = [];
  for (let i = 0; i < N; i++) { let r = hash(i, 51) * tot, pi = 0; for (; pi < paths.length - 1; pi++) { r -= paths[pi].len * (paths[pi].c < 2 ? 2.2 : 1); if (r <= 0) break; } const p = paths[pi]; const dir = p.o ? 1 : (hash(i, 52) > 0.5 ? 1 : -1); cars.push({ p, s: hash(i, 53) * p.len, v: (p.c < 2 ? 2.6 : 1.5) * (0.7 + hash(i, 54) * 0.6) * dir, k: 0 }); }
  const g = new THREE.BufferGeometry(), pos = new Float32Array(N * 3), col = new Float32Array(N * 3);
  cars.forEach((c, i) => { const head = c.v > 0; col[i * 3] = head ? 1 : 1; col[i * 3 + 1] = head ? 0.93 : 0.18; col[i * 3 + 2] = head ? 0.78 : 0.12; });
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const m = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uNight: SH.uNight, uPx: { value: renderer.getPixelRatio() } },
    vertexShader: `attribute vec3 color; varying vec3 vC; uniform float uNight, uPx; void main(){ vC = color; vec4 mv = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * mv; gl_PointSize = clamp(uPx * mix(150., 330., uNight) / -mv.z, 1.4, 9.); }`,
    fragmentShader: `varying vec3 vC; uniform float uNight; void main(){ float d = length(gl_PointCoord - .5); float a = smoothstep(.5, .1, d); vec3 c = mix(vec3(.96) * mix(vec3(1.), vC, .35), vC * 3.2, uNight); gl_FragColor = vec4(c, a * mix(.85, 1., uNight)); }` }));
  m.frustumCulled = false; m.renderOrder = 6; scene.add(m);
  traffic = { cars, pos, m };
}
function updateTraffic(dt) {
  if (!traffic || !traffic.m.visible) return; const { cars, pos } = traffic;
  for (let i = 0; i < cars.length; i++) {
    const c = cars[i], p = c.p; c.s += c.v * dt; if (c.s > p.len) c.s -= p.len; else if (c.s < 0) c.s += p.len;
    const cum = p.cum; let k = c.k; if (k >= cum.length - 1) k = 0; while (k < cum.length - 2 && cum[k + 1] < c.s) k++; while (k > 0 && cum[k] > c.s) k--; c.k = k;
    const t = (c.s - cum[k]) / ((cum[k + 1] - cum[k]) || 1), fl = p.fl, a = k * 3, b = a + 3;
    const dx = fl[b] - fl[a], dz = fl[b + 2] - fl[a + 2], l = Math.hypot(dx, dz) || 1, side = (c.v > 0 ? 1 : -1) * p.w * 0.22;
    pos[i * 3] = fl[a] + dx * t + (-dz / l) * side; pos[i * 3 + 1] = fl[a + 1] + (fl[b + 1] - fl[a + 1]) * t + 0.14; pos[i * 3 + 2] = fl[a + 2] + dz * t + (dx / l) * side;
  }
  traffic.m.geometry.attributes.position.needsUpdate = true;
}
function updateMovers(dt, time) {
  for (const m of movers) {
    if (m.plane) { // cycle : roulage, décollage, montée, disparition
      m.t = (m.t + dt / 46) % 1; const t = m.t, L = m.a.distanceTo(m.b);
      const run = Math.min(1, t / 0.42), d = L * (run * run) * 0.92 + Math.max(0, t - 0.42) * L * 3.4, alt = t < 0.36 ? 0 : Math.pow((t - 0.36) / 0.64, 1.5) * 260;
      m.plane.position.copy(m.a).addScaledVector(m.dir, d); m.plane.position.y = 0.55 + alt;
      m.plane.rotation.set(0, Math.atan2(-m.dir.z, m.dir.x), t > 0.34 ? Math.min(0.22, (t - 0.34) * 2.2) : 0);
      m.plane.visible = t < 0.97; continue;
    }
    m.t = (m.t + m.speed * dt) % 1; const p = m.curve.getPointAt(m.t), tg = m.curve.getTangentAt(m.t);
    m.mesh.position.set(p.x, m.y + Math.sin(time * 1.3 + m.t * 40) * 0.015, p.z); m.mesh.rotation.y = Math.atan2(-tg.z, tg.x);
  }
}

// ============================================================ Heure du jour
const KEYS = [
  { h: 0, zen: '#060b20', hor: '#16223f', sun: '#aebfff', si: 0.22, amb: 0.2, night: 1, fog: 0.00009, bloom: 0.62 },
  { h: 5.3, zen: '#08102a', hor: '#1d2a4c', sun: '#aebfff', si: 0.22, amb: 0.2, night: 1, fog: 0.00009, bloom: 0.62 },
  { h: 6.25, zen: '#4f74bd', hor: '#ffc9a0', sun: '#ffb37e', si: 1.7, amb: 0.7, night: 0.3, fog: 0.00014, bloom: 0.5 },
  { h: 7.6, zen: '#5a9be0', hor: '#ffeeda', sun: '#ffe6c4', si: 2.7, amb: 1.0, night: 0, fog: 0.00012, bloom: 0.3 },
  { h: 12.5, zen: '#4b98ea', hor: '#e2f0fa', sun: '#fffaf0', si: 3.3, amb: 1.2, night: 0, fog: 0.00009, bloom: 0.22 },
  { h: 16.2, zen: '#5598e2', hor: '#fff0dc', sun: '#ffe8c6', si: 3.1, amb: 1.1, night: 0, fog: 0.00010, bloom: 0.28 },
  { h: 17.7, zen: '#5a78c4', hor: '#ffcfa2', sun: '#ffb47c', si: 2.5, amb: 0.85, night: 0.18, fog: 0.00013, bloom: 0.45 },
  { h: 18.6, zen: '#2c3a80', hor: '#f08a5c', sun: '#ff8a55', si: 1.0, amb: 0.55, night: 0.75, fog: 0.00014, bloom: 0.55 },
  { h: 19.6, zen: '#070d26', hor: '#18244a', sun: '#aebfff', si: 0.22, amb: 0.2, night: 1, fog: 0.00009, bloom: 0.62 },
  { h: 24, zen: '#060b20', hor: '#16223f', sun: '#aebfff', si: 0.22, amb: 0.2, night: 1, fog: 0.00009, bloom: 0.62 },
].map(k => ({ ...k, zen: COL(k.zen), hor: COL(k.hor), sun: COL(k.sun) }));
const NAMES = [[0, 'Nuit'], [5.2, 'Aube'], [7.2, 'Matin'], [11, 'Milieu de journée'], [14.5, 'Après-midi'], [16.6, "Fin d'après-midi"], [17.9, 'Coucher du soleil'], [18.9, 'Crépuscule'], [19.8, 'Nuit']];
let hour = 16.9, shownHour = 16.9, world = {};
function applyTime(h) {
  let i = 0; while (i < KEYS.length - 2 && KEYS[i + 1].h <= h) i++;
  const a = KEYS[i], b = KEYS[i + 1], t = clamp((h - a.h) / (b.h - a.h), 0, 1), L = k => lerp(a[k], b[k], t);
  SH.uZen.value.copy(a.zen).lerp(b.zen, t); SH.uHor.value.copy(a.hor).lerp(b.hor, t); SH.uSunCol.value.copy(a.sun).lerp(b.sun, t);
  const night = L('night'); SH.uNight.value = night; SH.uDay.value = clamp(L('amb') * 1.05 - 0.12, 0.05, 1);
  // soleil : lever à l'est (+x), coucher à l'ouest ; la nuit, la lune prend le relais
  const ang = (h - 6.1) / 12.2 * Math.PI, el = Math.sin(ang);
  const d = SH.uSunDir.value;
  if (el > -0.06) d.set(Math.cos(ang), Math.max(el, 0.045), 0.32).normalize(); else d.set(-0.45, 0.62, 0.5).normalize();
  sun.color.copy(SH.uSunCol.value); sun.intensity = L('si');
  hemi.color.copy(SH.uZen.value).lerp(new THREE.Color(1, 1, 1), 0.45); hemi.groundColor.set(0x6b5a45).lerp(SH.uHor.value, 0.3); hemi.intensity = L('amb') * 1.25;
  scene.fog.color.copy(SH.uHor.value).multiplyScalar(1.22); scene.fog.density = L('fog');
  bloom.strength = L('bloom');
  renderer.toneMappingExposure = lerp(1.0, 1.18, night);
  for (const m of glow) m.emissiveIntensity = lerp(m.userData.kDay, m.userData.kNight, night);
  if (world.roadMats) for (const m of world.roadMats) m.emissiveIntensity = sstep(0.25, 1, night) * m.userData.glow * 0.2;
  const hh = Math.floor(h) % 24, mm = Math.floor((h % 1) * 60);
  $('#timeLabel').textContent = `${hh} h ${String(mm).padStart(2, '0')}`;
  let nm = NAMES[0][1]; for (const [x, n] of NAMES) if (h >= x) nm = n; $('#timeName').textContent = nm;
}

// ============================================================ Caméra : vols
let flight = null; const sph = new THREE.Spherical(), tmpV = new THREE.Vector3();
function viewOf(p) { const [dist, az, pol] = p.v || [1500, 0, 58]; return { target: LL(p.lat, p.lon, (p.h || 0) * 0.25), r: dist / U, theta: THREE.MathUtils.degToRad(az), phi: THREE.MathUtils.degToRad(pol) }; }
function flyTo(view, dur = 2.6) {
  sph.setFromVector3(tmpV.copy(camera.position).sub(controls.target));
  let dth = view.theta - sph.theta; dth = ((dth + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
  const d = controls.target.distanceTo(view.target);
  flight = { t: 0, dur: dur * clamp(0.7 + d / 2500, 0.8, 1.7), t0: controls.target.clone(), t1: view.target.clone(), r0: sph.radius, r1: view.r, th0: sph.theta, dth, ph0: sph.phi, ph1: view.phi, bump: Math.max(0, d * 0.55 - Math.abs(sph.radius - view.r) * 0.3) };
  controls.enabled = false;
}
function stepFlight(dt) {
  if (!flight) return; const f = flight; f.t = Math.min(1, f.t + dt / f.dur);
  const e = f.t < 0.5 ? 4 * f.t ** 3 : 1 - Math.pow(-2 * f.t + 2, 3) / 2;
  controls.target.lerpVectors(f.t0, f.t1, e);
  const r = Math.exp(lerp(Math.log(f.r0), Math.log(f.r1), e)) + f.bump * Math.sin(Math.PI * e);
  sph.set(r, lerp(f.ph0, f.ph1, e), f.th0 + f.dth * e);
  camera.position.setFromSpherical(sph).add(controls.target); camera.lookAt(controls.target);
  if (f.t >= 1) { flight = null; controls.enabled = true; }
}
const HOME = { target: LL(5.318, -4.006), r: 1950, theta: THREE.MathUtils.degToRad(14), phi: THREE.MathUtils.degToRad(57) };

// ============================================================ Étiquettes HTML
const labels = [];
function buildLabels() {
  const root = $('#labels');
  for (const p of PLACES) {
    const el = document.createElement('div'); const kind = p.c === 'commune' ? 'commune' : p.eau ? 'eau' : 'poi';
    el.className = `lb lb-${kind}` + (p.c === 'pont' ? ' lb-pont' : '') + (p.wip ? ' lb-wip' : '');
    el.innerHTML = kind === 'poi' ? `<span>${p.n}</span>` : p.n;
    el.addEventListener('click', () => selectPlace(p, true)); el.addEventListener('pointerenter', () => hoverPlace(p)); el.addEventListener('pointerleave', () => hoverPlace(null));
    root.appendChild(el);
    labels.push({ p, el, kind, pos: LL(p.lat, p.lon, p.h || 0), w: 0, hgt: 0, on: false, pr: (p.c === 'commune' ? 0 : p.lv || 2) });
  }
  labels.sort((a, b) => a.pr - b.pr);
}
const pv = new THREE.Vector3();
function updateLabels() {
  const show = $('#tgLabels').checked, W = innerWidth, H = innerHeight, camD = camera.position.distanceTo(controls.target), boxes = [];
  for (const l of labels) {
    let on = show;
    if (on) {
      pv.copy(l.pos).project(camera); const d = camera.position.distanceTo(l.pos);
      if (pv.z > 1 || Math.abs(pv.x) > 1.05 || Math.abs(pv.y) > 1.05) on = false;
      else if (l.kind === 'commune') on = d < 5200 && camD > 150;
      else if (l.kind === 'eau') on = d < (l.p.lv === 1 ? 4200 : 1500) && camD > 90;
      else on = d < (l.pr === 1 ? 2300 : l.pr === 2 ? 1050 : 520);
      if (l.p === selected) on = pv.z < 1;
      if (on) {
        if (!l.w) { l.w = l.el.offsetWidth; l.hgt = l.el.offsetHeight; }
        const x = (pv.x * 0.5 + 0.5) * W, y = (-pv.y * 0.5 + 0.5) * H, bx = x - l.w / 2, by = l.kind === 'poi' ? y - l.hgt : y - l.hgt / 2;
        if (l.p !== selected) for (const b of boxes) if (bx < b[2] + 6 && bx + l.w + 6 > b[0] && by < b[3] + 3 && by + l.hgt + 3 > b[1]) { on = false; break; }
        if (on) { boxes.push([bx, by, bx + l.w, by + l.hgt]); l.el.style.transform = `translate3d(${bx.toFixed(1)}px,${by.toFixed(1)}px,0)`; }
      }
    }
    if (on !== l.on) { l.on = on; l.el.classList.toggle('on', on); }
  }
}

// ============================================================ Balise de sélection
const beacon = new THREE.Group();
{
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.82, 1, 64).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide, uniforms: { uTime: SH.uTime },
    vertexShader: `varying vec2 vP; void main(){ vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: `uniform float uTime; varying vec2 vP; void main(){ float a = atan(vP.y, vP.x); float s = .55 + .45 * sin(a * 3. - uTime * 3.); gl_FragColor = vec4(vec3(1., .62, .18) * 2.4, s); }` }));
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.5, 1, 20, 1, true).translate(0, 0.5, 0), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uTime: SH.uTime },
    vertexShader: `varying float vY; void main(){ vY = position.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: `uniform float uTime; varying float vY; void main(){ float a = pow(clamp(1. - vY, 0., 1.), 2.2) * (.5 + .2 * sin(vY * 30. - uTime * 5.)); gl_FragColor = vec4(vec3(1., .66, .25) * 1.2, a * .7); }` }));
  beam.name = 'beam'; ring.name = 'ring'; ring.renderOrder = 8; beam.renderOrder = 8; beacon.add(ring, beam); beacon.visible = false; scene.add(beacon);
}
function placeBeacon(p, small) { if (!p) { beacon.visible = false; return; } const pos = LL(p.lat, p.lon); beacon.position.set(pos.x, 0.3, pos.z); const s = clamp((p.v ? p.v[0] : 1500) / U * (small ? 0.045 : 0.06), 2.5, 60); beacon.scale.set(s, 1, s); beacon.getObjectByName('beam').scale.set(0.2, Math.max(s * 1.6, Y((p.h || 30)) * 1.15), 0.2); beacon.visible = true; }

// ============================================================ Interface
let selected = null, hovered = null, tab = 'all', touring = false, tourI = 0, tourT = 0;
const TOUR = ['plateau', 'tour-f', 'cathedrale', 'pont-ado', 'stade-fhb', 'pyramide', 'ivoire', 'pont-hkb', 'port', 'vridi', 'aeroport', 'pont-4', 'banco', 'ebimpe', 'lagune'];
function hoverPlace(p) { hovered = p; for (const l of labels) l.el.classList.toggle('hot', l.p === p); if (!selected) placeBeacon(p, true); }
function selectPlace(p, fly) {
  selected = p; for (const l of labels) l.el.classList.toggle('sel', l.p === p);
  document.querySelectorAll('#list li').forEach(li => li.classList.toggle('sel', li.dataset.id === (p && p.id)));
  const card = $('#card');
  if (!p) { card.hidden = true; placeBeacon(null); return; }
  $('#cardCat').textContent = CATS[p.c].n; $('#cardName').textContent = p.n; $('#cardDesc').textContent = p.d;
  $('#cardFacts').innerHTML = (p.f || []).map(([k, v]) => `<span><b>${k}</b>${v}</span>`).join('');
  $('#cardFoot').textContent = p.note || 'Position et tracés issus d\'OpenStreetMap.'; $('#cardFoot').classList.toggle('now', !!p.wip);
  card.hidden = true; void card.offsetWidth; card.hidden = false;
  placeBeacon(p, false);
  if (fly) flyTo(viewOf(p));
  document.body.classList.remove('panel-open');
}
function renderList() {
  const q = $('#search').value.trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const norm = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const items = PLACES.filter(p => (tab === 'all' || p.c === tab) && (!q || norm(p.n).includes(q) || norm(p.d).includes(q)));
  $('#list').innerHTML = items.length ? items.map(p => `<li data-id="${p.id}" class="${selected === p ? 'sel' : ''}" tabindex="0"><div class="dot">${CATS[p.c].i}</div><div><div class="nm">${p.n}</div><div class="ct">${CATS[p.c].n}</div></div>${p.wip ? `<span class="badge">${p.wip}</span>` : ''}</li>`).join('') : '<li class="empty">Aucun lieu ne correspond à cette recherche.</li>';
}
function initUI() {
  $('#tabs').innerHTML = `<button data-t="all" class="on">Tout</button>` + Object.entries(CATS).map(([k, c]) => `<button data-t="${k}">${c.n}</button>`).join('');
  $('#tabs').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; tab = b.dataset.t; document.querySelectorAll('#tabs button').forEach(x => x.classList.toggle('on', x === b)); renderList(); });
  $('#search').addEventListener('input', renderList);
  const byId = id => PLACES.find(p => p.id === id);
  $('#list').addEventListener('click', e => { const li = e.target.closest('li[data-id]'); if (li) { stopTour(); selectPlace(byId(li.dataset.id), true); } });
  $('#list').addEventListener('keydown', e => { if (e.key === 'Enter') { const li = e.target.closest('li[data-id]'); if (li) { stopTour(); selectPlace(byId(li.dataset.id), true); } } });
  $('#list').addEventListener('pointerover', e => { const li = e.target.closest('li[data-id]'); hoverPlace(li ? byId(li.dataset.id) : null); });
  $('#list').addEventListener('pointerleave', () => hoverPlace(null));
  $('#cardClose').addEventListener('click', () => { stopTour(); selectPlace(null); });
  $('#btnHome').addEventListener('click', () => { stopTour(); selectPlace(null); flyTo(HOME); });
  $('#btnTour').addEventListener('click', () => touring ? stopTour() : startTour());
  $('#panelToggle').addEventListener('click', () => document.body.classList.toggle('panel-open'));
  $('#time').addEventListener('input', e => { hour = +e.target.value; playing = false; syncPlay(); });
  document.querySelectorAll('.presets button').forEach(b => b.addEventListener('click', () => { hour = +b.dataset.h; playing = false; syncPlay(); }));
  $('#timePlay').addEventListener('click', () => { playing = !playing; syncPlay(); });
  $('#tgCommunes').addEventListener('change', e => world.communes.visible = e.target.checked);
  $('#tgTraffic').addEventListener('change', e => traffic.m.visible = e.target.checked);
  $('#tgMetro').addEventListener('change', e => world.metro.visible = e.target.checked);
  $('#compass').addEventListener('click', () => { sph.setFromVector3(tmpV.copy(camera.position).sub(controls.target)); flyTo({ target: controls.target.clone(), r: sph.radius, theta: 0, phi: sph.phi }, 1.1); });
  const stopOnUser = () => { stopTour(); $('#hint').classList.add('off'); };
  canvas.addEventListener('pointerdown', stopOnUser); canvas.addEventListener('wheel', stopOnUser, { passive: true });
  addEventListener('keydown', e => { if (e.key === 'Escape') { stopTour(); selectPlace(null); } });
  renderList();
}
let playing = false;
function syncPlay() { $('#timePlay').innerHTML = playing ? '<svg viewBox="0 0 24 24"><path d="M7 5h4v14H7zM13 5h4v14h-4z"/></svg>' : '<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>'; }
function startTour() { touring = true; tourI = 0; tourT = 0; $('#btnTour').classList.add('on'); $('#btnTour span').textContent = 'Arrêter la visite'; tourGo(); }
function stopTour() { if (!touring) return; touring = false; $('#btnTour').classList.remove('on'); $('#btnTour span').textContent = 'Visite guidée'; }
function tourGo() { const p = PLACES.find(x => x.id === TOUR[tourI % TOUR.length]); selectPlace(p, true); tourT = 0; }

// ============================================================ Boucle
const clock = new THREE.Clock(); let frame = 0, lastShadowR = 0;
let vw = 0, vh = 0;
function fit() { // suit la taille réelle de la fenêtre (y compris un onglet ouvert masqué)
  const w = Math.max(1, innerWidth), h = Math.max(1, innerHeight); if (w === vw && h === vh) return; vw = w; vh = h;
  camera.aspect = w / h; camera.updateProjectionMatrix(); renderer.setSize(w, h); composer.setSize(w, h); for (const l of labels) l.w = 0;
}
function tick() { requestAnimationFrame(tick); step(); }
function step() {
  fit();
  const dt = Math.min(clock.getDelta(), 0.05), time = clock.elapsedTime; SH.uTime.value = time; frame++;
  if (playing) { hour = (hour + dt * 0.55) % 24; }
  if (Math.abs(shownHour - hour) > 0.0005 || frame < 3) { let dh = hour - shownHour; if (dh > 12) dh -= 24; if (dh < -12) dh += 24; shownHour = playing ? hour : ((shownHour + dh * Math.min(1, dt * 3.2)) + 24) % 24; if (Math.abs(dh) < 0.004) shownHour = hour; applyTime(shownHour); if (document.activeElement !== $('#time') || playing) $('#time').value = hour; }
  stepFlight(dt);
  if (!flight) { controls.update(); const t = controls.target; t.x = clamp(t.x, -SX * 0.56, SX * 0.56); t.z = clamp(t.z, -SZ * 0.56, SZ * 0.6); t.y = clamp(t.y, 0, 80); }
  if (touring && !flight) { tourT += dt; // lente rotation pendant la pause
    sph.setFromVector3(tmpV.copy(camera.position).sub(controls.target)); sph.theta += dt * 0.05; camera.position.setFromSpherical(sph).add(controls.target); camera.lookAt(controls.target);
    if (tourT > 7.5) { tourI++; tourGo(); } }
  const camD = camera.position.distanceTo(controls.target);
  sky.position.copy(camera.position);
  // ombres : la zone couverte suit la caméra
  const R = clamp(camD * 0.95, 70, 1100);
  if (Math.abs(R - lastShadowR) / R > 0.08) { lastShadowR = R; const c = sun.shadow.camera; c.left = -R; c.right = R; c.top = R; c.bottom = -R; c.near = 10; c.far = 6000; c.updateProjectionMatrix(); sun.shadow.normalBias = R * 0.0012; }
  sun.target.position.copy(controls.target); sun.position.copy(controls.target).addScaledVector(SH.uSunDir.value, 3000); sun.target.updateMatrixWorld();
  sun.castShadow = SH.uNight.value < 0.9;
  // allègement des tuiles lointaines
  if (frame % 12 === 1) for (const c of lodChunks) { const d = Math.hypot(camera.position.x - c.x, camera.position.y, camera.position.z - c.z); c.m.count = Math.max(1, Math.ceil(c.n * clamp(1.15 - (d - 700) / 5200, 0.34, 1))); }
  if (world.minor) { world.minor.material.opacity = 0.55 * sstep(1500, 500, camD); world.minor.visible = camD < 1500; }
  if (world.communes) world.communes.material.opacity = (0.16 + 0.3 * sstep(300, 2200, camD)) * (1 - 0.5 * SH.uNight.value);
  updateTraffic(dt); updateMovers(dt, time);
  beacon.getObjectByName('ring').rotation.y = time * 0.4;
  composer.render();
  updateLabels();
  // boussole
  const az = Math.atan2(camera.position.x - controls.target.x, camera.position.z - controls.target.z);
  $('#compass svg').style.transform = `rotate(${(az * 180 / Math.PI).toFixed(1)}deg)`;
}

// ============================================================ Démarrage
async function start() {
  try {
    await progress(0.06, 'Décodage des 360 000 bâtiments…');
    const bin = atob(BLD.b64), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i); BLDV = new DataView(u8.buffer); BLD.b64 = null;
    await progress(0.16, 'Tracé de la lagune Ébrié et du littoral…');
    const mask = buildMaskTexture();
    await progress(0.28, 'Peinture du sol : quartiers, forêts, plages…');
    const tAlb = buildAlbedoTexture(), tLights = buildLightsTexture();
    buildGround(tAlb, mask.tex, tLights);
    await progress(0.42, 'Construction des quartiers…');
    buildSmallBuildings();
    await progress(0.58, 'Élévation des tours du Plateau…');
    buildBigBuildings();
    await progress(0.68, 'Routes, échangeurs et ponts…');
    Object.assign(world, buildRoads()); world.metro = buildRail(); world.communes = buildCommunes();
    await progress(0.78, 'Plantation de la forêt du Banco…');
    buildTrees(mask.sharp);
    await progress(0.86, 'Monuments, port et aéroport…');
    buildLandmarks(); buildMovers(mask.sharp); buildTraffic();
    await progress(0.94, 'Mise en lumière…');
    buildLabels(); initUI(); applyTime(hour);
    // plan d'ouverture : on descend du ciel vers le Plateau
    controls.target.copy(LL(5.30, -4.0)); sph.set(5200, THREE.MathUtils.degToRad(28), THREE.MathUtils.degToRad(-35)); camera.position.setFromSpherical(sph).add(controls.target); camera.lookAt(controls.target);
    fit();
    await progress(1, 'Bienvenue à Abidjan');
    tick();
    setTimeout(() => { $('#loader').classList.add('done'); flyTo(HOME, 4.2); }, 350);
    setTimeout(() => $('#hint').classList.add('off'), 16000);
    window.__abj = { step, jump: v => { flight = null; controls.enabled = true; controls.target.copy(v.target); sph.set(v.r, v.phi, v.theta); camera.position.setFromSpherical(sph).add(controls.target); camera.lookAt(controls.target); }, HOME, scene, camera, controls, flyTo, viewOf, PLACES, LL, selectPlace, renderer, world, setHour: h => { hour = shownHour = h; applyTime(h); }, lodChunks };
  } catch (e) {
    console.error(e); const el = $('#err'); el.hidden = false; el.textContent = 'Une erreur est survenue au démarrage de la scène 3D : ' + e.message;
  }
}
start();
