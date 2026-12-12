// Abidjan 3D — Édition Ultime : Minimap Radar Tactique 2D interactive (données OSM réelles)
import * as THREE from 'three';
import {
  getGEO, MW, MH, U, mx, mz, invX, invZ, lonX, latY, xLon, yLat,
  LL, vecToLatLon, dec, clamp, bus, APP,
} from '../core/config.js';

const STYLE_ID = 'abj-minimap-styles';

function ensureStyles() {
  if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return;
  const st = document.createElement('style');
  st.id = STYLE_ID;
  st.textContent = `
    .abj-mm {
      position: relative;
      display: flex;
      flex-direction: column;
      width: 218px;
      border-radius: var(--radius-lg, 16px);
      background: var(--glass-strong, rgba(9, 13, 24, 0.82));
      backdrop-filter: blur(22px) saturate(1.45);
      -webkit-backdrop-filter: blur(22px) saturate(1.45);
      border: 1px solid var(--border-strong, rgba(255, 255, 255, 0.13));
      box-shadow: 0 18px 44px rgba(0, 0, 0, 0.48), inset 0 1px 0 rgba(255, 255, 255, 0.09);
      color: var(--txt, #f7f2e8);
      font-family: var(--font-ui, 'Sora', system-ui, sans-serif);
      overflow: hidden;
      transition: width 0.28s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.25s ease;
      user-select: none;
      pointer-events: auto;
    }
    .abj-mm.expanded { width: 332px; }
    .abj-mm.collapsed { width: auto; min-width: 146px; }
    .abj-mm-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      padding: 7px 9px;
      border-bottom: 1px solid rgba(255, 255, 255, 0.08);
      background: linear-gradient(180deg, rgba(255, 255, 255, 0.045), rgba(255, 255, 255, 0));
    }
    .abj-mm.collapsed .abj-mm-head { border-bottom: none; padding: 6px 10px; }
    .abj-mm-title {
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: 10px;
      font-weight: 600;
      letter-spacing: 0.12em;
      text-transform: uppercase;
      color: var(--txt-dim, rgba(247, 242, 232, 0.78));
      white-space: nowrap;
    }
    .abj-mm-dot {
      width: 6px;
      height: 6px;
      border-radius: 50%;
      background: var(--teal, #1fc8a9);
      box-shadow: 0 0 8px var(--teal, #1fc8a9);
      animation: abjMmPulse 2.4s ease-in-out infinite;
    }
    @keyframes abjMmPulse {
      0%, 100% { opacity: 0.65; transform: scale(0.95); }
      50% { opacity: 1; transform: scale(1.22); }
    }
    .abj-mm-btns {
      display: flex;
      align-items: center;
      gap: 4px;
    }
    .abj-mm-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      height: 22px;
      min-width: 22px;
      padding: 0 5px;
      border-radius: 6px;
      border: 1px solid rgba(255, 255, 255, 0.09);
      background: rgba(255, 255, 255, 0.04);
      color: var(--txt-dim, rgba(247, 242, 232, 0.78));
      font-family: var(--font-mono, 'JetBrains Mono', monospace);
      font-size: 9.5px;
      font-weight: 600;
      cursor: pointer;
      transition: background 0.18s, color 0.18s, border-color 0.18s;
    }
    .abj-mm-btn:hover {
      background: rgba(255, 255, 255, 0.12);
      color: var(--txt, #f7f2e8);
    }
    .abj-mm-btn.on {
      background: rgba(86, 204, 242, 0.18);
      border-color: rgba(86, 204, 242, 0.55);
      color: var(--cyan, #56ccf2);
    }
    .abj-mm-stage {
      position: relative;
      width: 100%;
      aspect-ratio: 1 / 1;
      background: #071320;
      cursor: crosshair;
      overflow: hidden;
    }
    .abj-mm.collapsed .abj-mm-stage,
    .abj-mm.collapsed .abj-mm-foot { display: none; }
    .abj-mm-canvas {
      display: block;
      width: 100%;
      height: 100%;
      touch-action: none;
    }
    .abj-mm-north {
      position: absolute;
      top: 7px;
      right: 8px;
      padding: 1px 5px;
      border-radius: 4px;
      background: rgba(7, 13, 24, 0.72);
      border: 1px solid rgba(255, 255, 255, 0.12);
      font-family: var(--font-mono, monospace);
      font-size: 9px;
      font-weight: 700;
      letter-spacing: 0.08em;
      color: var(--amber-hi, #ffb84d);
      pointer-events: none;
    }
    .abj-mm-hint {
      position: absolute;
      bottom: 6px;
      left: 7px;
      padding: 2px 6px;
      border-radius: 5px;
      background: rgba(7, 13, 24, 0.68);
      font-size: 9px;
      color: rgba(247, 242, 232, 0.72);
      pointer-events: none;
      opacity: 0;
      transition: opacity 0.2s;
    }
    .abj-mm-stage:hover .abj-mm-hint { opacity: 1; }
    .abj-mm-foot {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      padding: 6px 9px;
      border-top: 1px solid rgba(255, 255, 255, 0.08);
      background: rgba(5, 9, 18, 0.55);
      font-family: var(--font-mono, 'JetBrains Mono', monospace);
      font-size: 9.5px;
      color: var(--txt-dim, rgba(247, 242, 232, 0.8));
    }
    .abj-mm-gps {
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      letter-spacing: -0.02em;
    }
    .abj-mm-src {
      font-size: 8.5px;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      padding: 1px 5px;
      border-radius: 4px;
      background: rgba(255, 138, 31, 0.14);
      color: var(--amber-hi, #ffb84d);
      flex-shrink: 0;
    }
    .abj-mm-src.cursor {
      background: rgba(31, 200, 169, 0.16);
      color: var(--teal, #1fc8a9);
    }
  `;
  document.head.appendChild(st);
}

function fmtGPS(lat, lon) {
  const ns = lat >= 0 ? 'N' : 'S';
  const ew = lon >= 0 ? 'E' : 'W';
  return `${Math.abs(lat).toFixed(4)}° ${ns}, ${Math.abs(lon).toFixed(4)}° ${ew}`;
}

function traceEncoded(ctx, enc, S, close) {
  const kx = S / MW;
  const ky = S / MH;
  let x = 0;
  let y = 0;
  for (let i = 0; i < enc.length; i += 2) {
    x += enc[i];
    y += enc[i + 1];
    const px = x * kx;
    const py = S - y * ky;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  if (close) ctx.closePath();
}

function fillPolys(ctx, polys, S) {
  if (!polys || !polys.length) return;
  for (let i = 0; i < polys.length; i++) {
    const rings = polys[i];
    ctx.beginPath();
    for (let j = 0; j < rings.length; j++) {
      traceEncoded(ctx, rings[j], S, true);
    }
    ctx.fill('evenodd');
  }
}

function buildBaseAtlasCanvas(S) {
  const GEO = getGEO();
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d');

  // 1. Fond terrestre dark-atlas obsidienne
  const bgGrad = ctx.createLinearGradient(0, 0, S, S);
  bgGrad.addColorStop(0, '#131c2c');
  bgGrad.addColorStop(1, '#0e1624');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, S, S);

  const L = GEO.land || {};

  // 2. Emprise urbaine & industrielle subtile
  ctx.fillStyle = '#1b2538';
  fillPolys(ctx, L.resid, S);
  ctx.fillStyle = '#212d42';
  fillPolys(ctx, L.comm, S);
  ctx.fillStyle = '#1f2636';
  fillPolys(ctx, L.indus, S);

  // 3. Parcs, zones humides, forêts & Parc National du Banco
  ctx.fillStyle = '#103128';
  fillPolys(ctx, L.wet, S);
  ctx.fillStyle = '#123a2d';
  fillPolys(ctx, L.park, S);
  ctx.fillStyle = '#114130';
  fillPolys(ctx, L.forest, S);
  ctx.fillStyle = '#15543c';
  fillPolys(ctx, L.banco, S);

  // Contour délicat du poumon vert du Banco
  if (L.banco && L.banco.length) {
    ctx.strokeStyle = 'rgba(31, 200, 169, 0.34)';
    ctx.lineWidth = 1.2;
    for (const rings of L.banco) {
      ctx.beginPath();
      for (const r of rings) traceEncoded(ctx, r, S, true);
      ctx.stroke();
    }
  }

  // 4. Océan Atlantique (au sud de la côte) + Lagune Ébrié
  const drawOcean = () => {
    const kx = S / MW;
    for (const coast of (GEO.coast || [])) {
      const p = dec(coast);
      if (p.length < 4) continue;
      ctx.beginPath();
      traceEncoded(ctx, coast, S, false);
      ctx.lineTo(p[p.length - 2] * kx, S + 60);
      ctx.lineTo(p[0] * kx, S + 60);
      ctx.closePath();
      ctx.fill();
    }
  };

  ctx.fillStyle = '#061320';
  drawOcean();

  // Lueur côtière sur la lagune
  ctx.save();
  ctx.fillStyle = '#0a2434';
  fillPolys(ctx, GEO.water, S);
  ctx.strokeStyle = 'rgba(31, 200, 169, 0.24)';
  ctx.lineWidth = 1.1;
  for (const rings of (GEO.water || [])) {
    ctx.beginPath();
    for (const r of rings) traceEncoded(ctx, r, S, true);
    ctx.stroke();
  }
  ctx.restore();

  // Trait de côte atlantique
  if (GEO.coast && GEO.coast.length) {
    ctx.strokeStyle = 'rgba(86, 204, 242, 0.34)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    for (const coast of GEO.coast) traceEncoded(ctx, coast, S, false);
    ctx.stroke();
  }

  // 5. Piste de l'aéroport FHB
  if (L.runway && L.runway.length) {
    ctx.strokeStyle = 'rgba(247, 242, 232, 0.32)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    for (const r of L.runway) traceEncoded(ctx, r.p, S, false);
    ctx.stroke();
  }

  // 6. Limites des 13 communes (tracé discret)
  if (GEO.admin && GEO.admin.length) {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.09)';
    ctx.lineWidth = 0.85;
    ctx.setLineDash([3, 4]);
    for (const adm of GEO.admin) {
      for (const r of (adm.r || [])) {
        ctx.beginPath();
        traceEncoded(ctx, r, S, false);
        ctx.stroke();
      }
    }
    ctx.setLineDash([]);
  }

  // 7. Réseau routier hiérarchisé (OSM réel)
  const roads = GEO.roads || [];
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Routes secondaires (c >= 2)
  ctx.strokeStyle = 'rgba(156, 178, 208, 0.26)';
  ctx.lineWidth = 0.85;
  ctx.beginPath();
  for (let i = 0; i < roads.length; i++) {
    const r = roads[i];
    if (r.c >= 2) traceEncoded(ctx, r.p, S, false);
  }
  ctx.stroke();

  // Axes majeurs & autoroutes (c <= 1)
  ctx.strokeStyle = 'rgba(255, 176, 86, 0.56)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (let i = 0; i < roads.length; i++) {
    const r = roads[i];
    if (r.c <= 1) traceEncoded(ctx, r.p, S, false);
  }
  ctx.stroke();

  // Ponts (surbrillance ivoire-ambre)
  ctx.strokeStyle = 'rgba(255, 214, 152, 0.85)';
  ctx.lineWidth = 2.1;
  ctx.beginPath();
  for (let i = 0; i < roads.length; i++) {
    const r = roads[i];
    if (r.b > 0) traceEncoded(ctx, r.p, S, false);
  }
  ctx.stroke();

  // 8. Voie ferrée Abidjan-Niger (c === 0)
  const rails = GEO.rail || [];
  ctx.strokeStyle = 'rgba(200, 215, 232, 0.24)';
  ctx.lineWidth = 0.9;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  for (let i = 0; i < rails.length; i++) {
    if (rails[i].c === 0) traceEncoded(ctx, rails[i].p, S, false);
  }
  ctx.stroke();
  ctx.setLineDash([]);

  // 9. Grille géographique tactique discrète (tous les 0.05°)
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.045)';
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  for (let lat = 5.25; lat <= 5.45; lat += 0.05) {
    const py = S - (latY(lat) / MH) * S;
    ctx.moveTo(0, py);
    ctx.lineTo(S, py);
  }
  for (let lon = -4.10; lon <= -3.85; lon += 0.05) {
    const px = (lonX(lon) / MW) * S;
    ctx.moveTo(px, 0);
    ctx.lineTo(px, S);
  }
  ctx.stroke();

  // 10. Repères discrets des grandes zones
  const anchors = [
    ['PLATEAU', 5.324, -4.020],
    ['COCODY', 5.358, -3.980],
    ['YOPOUGON', 5.342, -4.082],
    ['ABOBO', 5.426, -4.020],
    ['BANCO', 5.392, -4.054],
    ['PORT-BOUËT', 5.256, -3.952],
    ['BINGERVILLE', 5.357, -3.890],
  ];
  ctx.font = '600 10px "Sora", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const [label, la, lo] of anchors) {
    const px = (lonX(lo) / MW) * S;
    const py = S - (latY(la) / MH) * S;
    ctx.fillStyle = 'rgba(6, 12, 22, 0.72)';
    ctx.fillText(label, px + 1, py + 1);
    ctx.fillStyle = 'rgba(247, 242, 232, 0.42)';
    ctx.fillText(label, px, py);
  }

  return c;
}

function buildMetroOverlayCanvas(S, metroStations) {
  const GEO = getGEO();
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d');
  const rails = (GEO.rail || []).filter(r => r.c === 2);

  if (rails.length) {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(86, 204, 242, 0.32)';
    ctx.lineWidth = 7;
    ctx.beginPath();
    for (const r of rails) traceEncoded(ctx, r.p, S, false);
    ctx.stroke();

    ctx.strokeStyle = '#56ccf2';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    for (const r of rails) traceEncoded(ctx, r.p, S, false);
    ctx.stroke();
    ctx.restore();
  } else if (metroStations && metroStations.length >= 2) {
    ctx.save();
    ctx.strokeStyle = '#56ccf2';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    metroStations.forEach((st, idx) => {
      const px = (lonX(st.lon) / MW) * S;
      const py = S - (latY(st.lat) / MH) * S;
      if (idx === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.stroke();
    ctx.restore();
  }

  if (metroStations && metroStations.length) {
    for (const st of metroStations) {
      const px = (lonX(st.lon) / MW) * S;
      const py = S - (latY(st.lat) / MH) * S;
      ctx.beginPath();
      ctx.arc(px, py, 3.2, 0, Math.PI * 2);
      ctx.fillStyle = '#071320';
      ctx.fill();
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = '#7de2ff';
      ctx.stroke();
    }
  }
  return c;
}

export function initMinimap(container, app = APP) {
  const host = typeof container === 'string' ? document.querySelector(container) : container;
  if (!host) {
    return { update() {}, toggle() {}, setExpanded() {}, dispose() {} };
  }
  ensureStyles();

  const state = {
    expanded: false,
    collapsed: false,
    showMetro: true,
    dragging: false,
    moved: false,
    downX: 0,
    downY: 0,
    hoverUV: null,
    lastDraw: 0,
  };

  const ATLAS_SIZE = 640;
  const baseAtlas = buildBaseAtlasCanvas(ATLAS_SIZE);
  const metroStations = app?.data?.METRO_STATIONS || [];
  const metroAtlas = buildMetroOverlayCanvas(ATLAS_SIZE, metroStations);

  host.innerHTML = `
    <div class="abj-mm" role="region" aria-label="Minimap radar d'Abidjan">
      <div class="abj-mm-head">
        <div class="abj-mm-title">
          <span class="abj-mm-dot"></span>
          <span>Radar · Babi</span>
        </div>
        <div class="abj-mm-btns">
          <button type="button" class="abj-mm-btn on" data-act="metro" title="Afficher / masquer le tracé Métro L1">M1</button>
          <button type="button" class="abj-mm-btn" data-act="expand" title="Agrandir / réduire le radar">⤢</button>
          <button type="button" class="abj-mm-btn" data-act="collapse" title="Replier la minimap">−</button>
        </div>
      </div>
      <div class="abj-mm-stage">
        <canvas class="abj-mm-canvas"></canvas>
        <span class="abj-mm-north">N</span>
        <span class="abj-mm-hint">Cliquer ou glisser pour voler</span>
      </div>
      <div class="abj-mm-foot">
        <span class="abj-mm-gps">5.3238° N, 4.0200° W</span>
        <span class="abj-mm-src">Caméra</span>
      </div>
    </div>
  `;

  const root = host.querySelector('.abj-mm');
  const stage = host.querySelector('.abj-mm-stage');
  const canvas = host.querySelector('.abj-mm-canvas');
  const ctx = canvas.getContext('2d');
  const gpsEl = host.querySelector('.abj-mm-gps');
  const srcEl = host.querySelector('.abj-mm-src');
  const btnMetro = host.querySelector('[data-act="metro"]');
  const btnExpand = host.querySelector('[data-act="expand"]');
  const btnCollapse = host.querySelector('[data-act="collapse"]');

  const tmpDir = new THREE.Vector3();
  const tmpSph = new THREE.Spherical();
  const tmpV = new THREE.Vector3();

  function syncCanvasSize() {
    const rect = stage.getBoundingClientRect();
    const w = Math.max(120, Math.round(rect.width || (state.expanded ? 332 : 218)));
    const h = Math.max(120, Math.round(rect.height || w));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    return { w, h, dpr };
  }

  function worldToMap(wx, wz, W, H) {
    const xm = invX(wx);
    const ym = invZ(wz);
    return {
      x: (xm / MW) * W,
      y: (1 - ym / MH) * H,
    };
  }

  function latLonToMap(lat, lon, W, H) {
    return {
      x: (lonX(lon) / MW) * W,
      y: (1 - latY(lat) / MH) * H,
    };
  }

  function clientToUV(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const u = clamp((clientX - rect.left) / Math.max(1, rect.width), 0, 1);
    const v = clamp((clientY - rect.top) / Math.max(1, rect.height), 0, 1);
    return { u, v };
  }

  function uvToLatLon(u, v) {
    const xm = u * MW;
    const ym = (1 - v) * MH;
    return { lat: yLat(ym), lon: xLon(xm), xm, ym };
  }

  function teleportToUV(u, v, smooth) {
    const { lat, lon } = uvToLatLon(u, v);
    const targetVec = LL(lat, lon, 0);
    const camera = app?.camera || APP.camera;
    const controls = app?.controls || APP.controls;
    const camCtrl = app?.camCtrl || APP.camCtrl;

    if (!camera || !controls) return;

    const mode = camCtrl?.getMode?.() || app?.state?.mode || 'orbit';
    if (mode === 'drone' || mode === 'street') {
      camera.position.x = targetVec.x;
      camera.position.z = targetVec.z;
      controls.target.x = targetVec.x;
      controls.target.z = targetVec.z;
      return;
    }

    if (smooth && camCtrl && typeof camCtrl.flyTo === 'function') {
      tmpSph.setFromVector3(tmpV.copy(camera.position).sub(controls.target));
      const r = clamp(tmpSph.radius, 75, 1650);
      camCtrl.flyTo({
        target: targetVec,
        r,
        theta: tmpSph.theta,
        phi: clamp(tmpSph.phi, 0.35, 1.32),
      }, 1.35);
    } else {
      camCtrl?.stopFollow?.();
      const dx = targetVec.x - controls.target.x;
      const dz = targetVec.z - controls.target.z;
      controls.target.x = targetVec.x;
      controls.target.z = targetVec.z;
      camera.position.x += dx;
      camera.position.z += dz;
      controls.update();
    }
  }

  function onPointerDown(e) {
    if (e.button !== 0) return;
    e.stopPropagation();
    state.dragging = true;
    state.moved = false;
    state.downX = e.clientX;
    state.downY = e.clientY;
    canvas.setPointerCapture?.(e.pointerId);
    const uv = clientToUV(e.clientX, e.clientY);
    state.hoverUV = uv;
  }

  function onPointerMove(e) {
    const uv = clientToUV(e.clientX, e.clientY);
    state.hoverUV = uv;
    const { lat, lon } = uvToLatLon(uv.u, uv.v);
    gpsEl.textContent = fmtGPS(lat, lon);
    srcEl.textContent = 'Curseur';
    srcEl.classList.add('cursor');

    if (state.dragging) {
      if (Math.hypot(e.clientX - state.downX, e.clientY - state.downY) > 4) {
        state.moved = true;
      }
      if (state.moved) {
        teleportToUV(uv.u, uv.v, false);
      }
    }
  }

  function onPointerUp(e) {
    if (!state.dragging) return;
    const uv = clientToUV(e.clientX, e.clientY);
    const wasDrag = state.moved;
    state.dragging = false;
    state.moved = false;
    canvas.releasePointerCapture?.(e.pointerId);
    if (!wasDrag) {
      teleportToUV(uv.u, uv.v, true);
    }
  }

  function onPointerLeave() {
    if (!state.dragging) {
      state.hoverUV = null;
      srcEl.textContent = 'Caméra';
      srcEl.classList.remove('cursor');
    }
  }

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerUp);
  canvas.addEventListener('pointerleave', onPointerLeave);

  btnMetro.addEventListener('click', () => {
    state.showMetro = !state.showMetro;
    btnMetro.classList.toggle('on', state.showMetro);
  });

  function setExpanded(exp) {
    state.expanded = !!exp;
    if (state.expanded && state.collapsed) setCollapsed(false);
    root.classList.toggle('expanded', state.expanded);
    btnExpand.textContent = state.expanded ? '⤡' : '⤢';
    btnExpand.title = state.expanded ? 'Réduire le radar' : 'Agrandir le radar';
  }

  function setCollapsed(col) {
    state.collapsed = !!col;
    root.classList.toggle('collapsed', state.collapsed);
    btnCollapse.textContent = state.collapsed ? '+' : '−';
    btnCollapse.title = state.collapsed ? 'Déplier la minimap' : 'Replier la minimap';
  }

  btnExpand.addEventListener('click', () => setExpanded(!state.expanded));
  btnCollapse.addEventListener('click', () => setCollapsed(!state.collapsed));

  function extractRoutePoints(route, W, H) {
    if (!route) return [];
    const pts = [];
    if (route.curve && typeof route.curve.getPoints === 'function') {
      const sampled = route.curve.getPoints(72);
      for (let i = 0; i < sampled.length; i++) {
        pts.push(worldToMap(sampled[i].x, sampled[i].z, W, H));
      }
      return pts;
    }
    if (Array.isArray(route.waypoints) && route.waypoints.length) {
      for (const wp of route.waypoints) {
        if (Array.isArray(wp) && wp.length >= 2) {
          pts.push(latLonToMap(wp[0], wp[1], W, H));
        } else if (wp && typeof wp.lat === 'number' && typeof wp.lon === 'number') {
          pts.push(latLonToMap(wp.lat, wp.lon, W, H));
        } else if (wp && typeof wp.x === 'number' && typeof wp.z === 'number') {
          pts.push(worldToMap(wp.x, wp.z, W, H));
        }
      }
    }
    return pts;
  }

  function drawOverlay(time) {
    const { w: W, h: H, dpr } = syncCanvasSize();
    ctx.save();
    ctx.scale(dpr, dpr);

    // 1. Fond cartographique pré-rendu (100% fidèle OSM)
    ctx.drawImage(baseAtlas, 0, 0, W, H);

    // 2. Couche Métro L1 cyan
    const overlayMode = app?.state?.overlay || APP.state.overlay;
    if (state.showMetro || overlayMode === 'metro') {
      ctx.save();
      ctx.globalAlpha = overlayMode === 'metro' ? 1 : 0.82;
      ctx.drawImage(metroAtlas, 0, 0, W, H);
      ctx.restore();
    }

    // 3. Trajet 3D A* actif
    const sim = app?.sim || APP.sim;
    const activeRoute = sim?.getActiveRoute?.();
    if (activeRoute) {
      const rPts = extractRoutePoints(activeRoute, W, H);
      if (rPts.length >= 2) {
        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        // Halo externe
        ctx.strokeStyle = 'rgba(255, 138, 31, 0.34)';
        ctx.lineWidth = 5.5;
        ctx.beginPath();
        rPts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
        ctx.stroke();

        // Tracé animé
        ctx.strokeStyle = '#ffb84d';
        ctx.lineWidth = 2.2;
        ctx.setLineDash([6, 4]);
        ctx.lineDashOffset = -(time * 18);
        ctx.beginPath();
        rPts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
        ctx.stroke();
        ctx.setLineDash([]);

        // Départ (émeraude) & Arrivée (ambre)
        const a = rPts[0];
        const b = rPts[rPts.length - 1];
        ctx.beginPath();
        ctx.arc(a.x, a.y, 4.2, 0, Math.PI * 2);
        ctx.fillStyle = '#1fc8a9';
        ctx.fill();
        ctx.strokeStyle = '#071320';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(b.x, b.y, 4.5, 0, Math.PI * 2);
        ctx.fillStyle = '#ff8a1f';
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.restore();
      }
    }

    // 4. Points de mesure 3D actifs
    const mState = sim?.getMeasureState?.();
    if (mState && Array.isArray(mState.points) && mState.points.length) {
      ctx.save();
      ctx.strokeStyle = '#1fc8a9';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      mState.points.forEach((pt, idx) => {
        const mp = worldToMap(pt.x, pt.z, W, H);
        if (idx === 0) ctx.moveTo(mp.x, mp.y);
        else ctx.lineTo(mp.x, mp.y);
      });
      if (mState.points.length >= 3) ctx.closePath();
      ctx.stroke();
      ctx.setLineDash([]);
      if (mState.points.length >= 3) {
        ctx.fillStyle = 'rgba(31, 200, 169, 0.14)';
        ctx.fill();
      }
      for (const pt of mState.points) {
        const mp = worldToMap(pt.x, pt.z, W, H);
        ctx.beginPath();
        ctx.arc(mp.x, mp.y, 2.8, 0, Math.PI * 2);
        ctx.fillStyle = '#1fc8a9';
        ctx.fill();
      }
      ctx.restore();
    }

    // 5. Blips mobiles (avions, hélico, bateaux-bus, porte-conteneurs, métros)
    const entities = sim?.getFollowableEntities?.() || [];
    for (let i = 0; i < entities.length; i++) {
      const ent = entities[i];
      const pos = typeof ent.getPos === 'function' ? ent.getPos() : ent.pos;
      if (!pos) continue;
      const mp = worldToMap(pos.x, pos.z, W, H);
      if (mp.x < -8 || mp.x > W + 8 || mp.y < -8 || mp.y > H + 8) continue;

      const t = String(ent.type || '').toLowerCase();
      ctx.save();
      ctx.translate(mp.x, mp.y);
      if (t.includes('plane') || t.includes('air') || t.includes('heli')) {
        const dir = typeof ent.getDir === 'function' ? ent.getDir() : null;
        if (dir) ctx.rotate(Math.atan2(dir.z, dir.x));
        ctx.fillStyle = t.includes('heli') ? '#ffb84d' : '#ffffff';
        ctx.shadowColor = t.includes('heli') ? '#ff8a1f' : '#56ccf2';
        ctx.shadowBlur = 6;
        ctx.beginPath();
        ctx.moveTo(4.6, 0);
        ctx.lineTo(-3.2, -3.1);
        ctx.lineTo(-1.5, 0);
        ctx.lineTo(-3.2, 3.1);
        ctx.closePath();
        ctx.fill();
      } else if (t.includes('metro') || t.includes('train')) {
        ctx.fillStyle = '#56ccf2';
        ctx.shadowColor = '#56ccf2';
        ctx.shadowBlur = 6;
        ctx.beginPath();
        ctx.arc(0, 0, 2.7, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Bateau-bus / porte-conteneurs
        const isCargo = t.includes('ship') || t.includes('cargo') || t.includes('sea');
        ctx.fillStyle = isCargo ? '#ffb84d' : '#1fc8a9';
        ctx.beginPath();
        ctx.arc(0, 0, isCargo ? 3.2 : 2.3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 6. Repère sélectionné (ping radar pulsant)
    const selected = app?.state?.selected || APP.state.selected;
    if (selected && typeof selected.lat === 'number' && typeof selected.lon === 'number') {
      const sp = latLonToMap(selected.lat, selected.lon, W, H);
      const pulse = (time * 0.9) % 1;
      ctx.save();
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, 4 + pulse * 14, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(255, 138, 31, ${(1 - pulse) * 0.85})`;
      ctx.lineWidth = 1.6;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(sp.x, sp.y, 3.6, 0, Math.PI * 2);
      ctx.fillStyle = '#ff8a1f';
      ctx.fill();
      ctx.strokeStyle = '#fff8ee';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.restore();
    }

    // 7. Caméra + cône de champ de vision (FOV) rotatif en ambre translucide
    const camera = app?.camera || APP.camera;
    const controls = app?.controls || APP.controls;
    if (camera && controls) {
      const camPt = worldToMap(camera.position.x, camera.position.z, W, H);
      const tgtPt = worldToMap(controls.target.x, controls.target.z, W, H);

      camera.getWorldDirection(tmpDir);
      let yaw = Math.atan2(tmpDir.z, tmpDir.x);
      if (Math.hypot(tmpDir.x, tmpDir.z) < 0.04) {
        yaw = Math.atan2(tgtPt.y - camPt.y, tgtPt.x - camPt.x);
      }

      const vFov = THREE.MathUtils.degToRad(camera.fov || 42);
      const hFov = 2 * Math.atan(Math.tan(vFov / 2) * (camera.aspect || 1.6));
      const halfCone = clamp(hFov * 0.5, 0.22, 0.95);
      const camDistPx = Math.hypot(tgtPt.x - camPt.x, tgtPt.y - camPt.y);
      const coneLen = clamp(camDistPx * 1.15 + 24, 34, W * 0.34);

      const cx = clamp(camPt.x, 4, W - 4);
      const cy = clamp(camPt.y, 4, H - 4);

      // Cône FOV translucide ambre
      ctx.save();
      const grad = ctx.createRadialGradient(cx, cy, 2, cx, cy, coneLen);
      grad.addColorStop(0, 'rgba(255, 145, 36, 0.44)');
      grad.addColorStop(0.65, 'rgba(255, 166, 62, 0.16)');
      grad.addColorStop(1, 'rgba(255, 184, 77, 0.0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, coneLen, yaw - halfCone, yaw + halfCone);
      ctx.closePath();
      ctx.fill();

      // Arêtes lumineuses du cône
      ctx.strokeStyle = 'rgba(255, 184, 77, 0.48)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(yaw - halfCone) * coneLen * 0.85, cy + Math.sin(yaw - halfCone) * coneLen * 0.85);
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(yaw + halfCone) * coneLen * 0.85, cy + Math.sin(yaw + halfCone) * coneLen * 0.85);
      ctx.stroke();

      // Ligne vers la cible caméra + réticule cible
      const tx = clamp(tgtPt.x, 2, W - 2);
      const ty = clamp(tgtPt.y, 2, H - 2);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
      ctx.setLineDash([2, 3]);
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(tx, ty);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.strokeStyle = '#1fc8a9';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(tx - 4, ty); ctx.lineTo(tx + 4, ty);
      ctx.moveTo(tx, ty - 4); ctx.lineTo(tx, ty + 4);
      ctx.stroke();

      // Point position caméra
      ctx.beginPath();
      ctx.arc(cx, cy, 4.2, 0, Math.PI * 2);
      ctx.fillStyle = '#ff8a1f';
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.restore();

      // Coordonnées GPS caméra si le curseur n'est pas sur la minimap
      if (!state.hoverUV) {
        const ll = vecToLatLon(controls.target);
        gpsEl.textContent = fmtGPS(ll.lat, ll.lon);
      }
    }

    // 8. Réticule curseur subtil au survol
    if (state.hoverUV) {
      const hx = state.hoverUV.u * W;
      const hy = state.hoverUV.v * H;
      ctx.save();
      ctx.strokeStyle = 'rgba(31, 200, 169, 0.42)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(hx, 0); ctx.lineTo(hx, H);
      ctx.moveTo(0, hy); ctx.lineTo(W, hy);
      ctx.stroke();
      ctx.restore();
    }

    // 9. Vignette tactique subtile
    const vig = ctx.createRadialGradient(W / 2, H / 2, W * 0.36, W / 2, H / 2, W * 0.72);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(3,7,15,0.42)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, W, H);

    ctx.restore();
  }

  function update(dt = 0.016, time = performance.now() * 0.001) {
    if (state.collapsed) return;
    if (time - state.lastDraw < 0.032) return; // ~30 fps fluides sans surcharger le CPU
    state.lastDraw = time;
    drawOverlay(time);
  }

  // Premier rendu immédiat
  drawOverlay(0);

  const unsubSel = bus.on('place:select', () => { state.lastDraw = 0; });
  const unsubRoute = bus.on('route:update', () => { state.lastDraw = 0; });

  return {
    update,
    toggle: () => setCollapsed(!state.collapsed),
    setExpanded,
    setCollapsed,
    setMetroVisible: v => {
      state.showMetro = !!v;
      btnMetro.classList.toggle('on', state.showMetro);
      state.lastDraw = 0;
    },
    dispose() {
      unsubSel();
      unsubRoute();
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerUp);
      canvas.removeEventListener('pointerleave', onPointerLeave);
    },
  };
}
