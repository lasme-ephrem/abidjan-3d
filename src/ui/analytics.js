// Abidjan 3D — Édition Ultime : Observatoire Urbain, Télémétrie Live & Comparateur des 13 Communes
import { bus, APP, clamp, LL } from '../core/config.js';

const STYLE_ID = 'abj-analytics-styles';

function ensureStyles() {
  if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return;
  const st = document.createElement('style');
  st.id = STYLE_ID;
  st.textContent = `
    .abj-an {
      display: flex;
      flex-direction: column;
      gap: 14px;
      color: var(--txt, #f7f2e8);
      font-family: var(--font-ui, 'Sora', system-ui, sans-serif);
      padding-bottom: 12px;
    }
    .abj-an-sec {
      display: flex;
      flex-direction: column;
      gap: 9px;
      padding: 12px;
      border-radius: var(--radius-md, 13px);
      background: rgba(255, 255, 255, 0.032);
      border: 1px solid var(--border, rgba(255, 255, 255, 0.09));
    }
    .abj-an-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    .abj-an-title {
      font-size: 10.5px;
      font-weight: 700;
      letter-spacing: 0.11em;
      text-transform: uppercase;
      color: var(--txt-dim, rgba(247, 242, 232, 0.72));
    }
    .abj-an-live {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      font-family: var(--font-mono, 'JetBrains Mono', monospace);
      font-size: 9.5px;
      color: var(--teal, #1fc8a9);
    }
    .abj-an-live i {
      width: 6px;
      height: 6px;
      border-radius: 50%;
      background: currentColor;
      box-shadow: 0 0 7px currentColor;
      display: inline-block;
    }
    .abj-an-kpis {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 7px;
    }
    .abj-an-kpi {
      display: flex;
      flex-direction: column;
      gap: 3px;
      padding: 8px 9px;
      border-radius: 10px;
      background: rgba(7, 12, 22, 0.56);
      border: 1px solid rgba(255, 255, 255, 0.07);
    }
    .abj-an-kpi.wide {
      grid-column: span 2;
      flex-direction: row;
      align-items: center;
      justify-content: space-between;
    }
    .abj-an-klbl {
      font-size: 9.5px;
      color: var(--mut, rgba(247, 242, 232, 0.52));
      text-transform: uppercase;
      letter-spacing: 0.06em;
    }
    .abj-an-kval {
      font-family: var(--font-mono, 'JetBrains Mono', monospace);
      font-size: 14px;
      font-weight: 700;
      color: var(--txt, #f7f2e8);
      font-variant-numeric: tabular-nums;
    }
    .abj-an-ksub {
      font-size: 10px;
      color: var(--txt-dim, rgba(247, 242, 232, 0.66));
      display: flex;
      align-items: center;
      gap: 5px;
    }
    .abj-an-dot {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      display: inline-block;
      flex-shrink: 0;
    }
    .abj-an-ov-grid {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 6px;
    }
    .abj-an-ov-btn {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 3px;
      padding: 7px 5px;
      border-radius: 10px;
      border: 1px solid rgba(255, 255, 255, 0.09);
      background: rgba(255, 255, 255, 0.03);
      color: var(--txt-dim, rgba(247, 242, 232, 0.8));
      font-size: 10.5px;
      font-weight: 500;
      cursor: pointer;
      transition: all 0.2s cubic-bezier(0.22, 1, 0.36, 1);
    }
    .abj-an-ov-btn:hover {
      background: rgba(255, 255, 255, 0.08);
      border-color: rgba(255, 255, 255, 0.2);
      color: var(--txt, #f7f2e8);
    }
    .abj-an-ov-btn.on {
      background: linear-gradient(135deg, rgba(255, 138, 31, 0.22), rgba(31, 200, 169, 0.14));
      border-color: rgba(255, 152, 56, 0.62);
      color: #fff;
      box-shadow: 0 0 0 1px rgba(255, 138, 31, 0.2);
    }
    .abj-an-ov-ic { font-size: 13px; line-height: 1; }
    .abj-an-legend {
      display: flex;
      flex-direction: column;
      gap: 5px;
      padding: 8px 9px;
      border-radius: 9px;
      background: rgba(5, 9, 18, 0.55);
      border: 1px solid rgba(255, 255, 255, 0.06);
    }
    .abj-an-leg-bar {
      height: 7px;
      border-radius: 99px;
      width: 100%;
    }
    .abj-an-leg-lbls {
      display: flex;
      justify-content: space-between;
      font-family: var(--font-mono, monospace);
      font-size: 9px;
      color: var(--mut, rgba(247, 242, 232, 0.6));
    }
    .abj-an-leg-desc {
      font-size: 10.5px;
      color: var(--txt-dim, rgba(247, 242, 232, 0.78));
      line-height: 1.35;
    }
    .abj-an-pairs {
      display: flex;
      flex-wrap: wrap;
      gap: 5px;
    }
    .abj-an-pair-chip {
      padding: 4px 8px;
      border-radius: 999px;
      border: 1px solid rgba(255, 255, 255, 0.1);
      background: rgba(255, 255, 255, 0.04);
      color: var(--txt-dim, rgba(247, 242, 232, 0.78));
      font-size: 10px;
      cursor: pointer;
      transition: all 0.16s ease;
    }
    .abj-an-pair-chip:hover {
      border-color: rgba(255, 138, 31, 0.5);
      color: #fff;
      background: rgba(255, 138, 31, 0.14);
    }
    .abj-an-pickers {
      display: grid;
      grid-template-columns: 1fr 22px 1fr;
      align-items: center;
      gap: 6px;
    }
    .abj-an-sel {
      width: 100%;
      padding: 7px 8px;
      border-radius: 9px;
      background: rgba(7, 12, 22, 0.85);
      border: 1px solid rgba(255, 255, 255, 0.14);
      color: var(--txt, #f7f2e8);
      font-family: var(--font-ui, sans-serif);
      font-size: 11.5px;
      font-weight: 600;
      outline: none;
      cursor: pointer;
    }
    .abj-an-sel.a { border-color: rgba(255, 138, 31, 0.52); }
    .abj-an-sel.b { border-color: rgba(31, 200, 169, 0.52); }
    .abj-an-sel option { background: #0c1424; color: #f7f2e8; }
    .abj-an-vs {
      text-align: center;
      font-family: var(--font-mono, monospace);
      font-size: 9.5px;
      font-weight: 700;
      color: var(--mut, rgba(247, 242, 232, 0.48));
    }
    .abj-an-ccards {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 7px;
    }
    .abj-an-ccard {
      display: flex;
      flex-direction: column;
      gap: 2px;
      padding: 8px 9px;
      border-radius: 10px;
      text-align: left;
      cursor: pointer;
      background: rgba(7, 12, 22, 0.55);
      border: 1px solid rgba(255, 255, 255, 0.08);
      color: var(--txt, #f7f2e8);
      transition: transform 0.18s ease, border-color 0.18s ease, background 0.18s ease;
    }
    .abj-an-ccard.a { border-top: 2px solid var(--amber, #ff8a1f); }
    .abj-an-ccard.b { border-top: 2px solid var(--teal, #1fc8a9); }
    .abj-an-ccard:hover {
      transform: translateY(-1px);
      background: rgba(255, 255, 255, 0.07);
    }
    .abj-an-cname {
      font-family: var(--font-display, 'Fraunces', serif);
      font-size: 13px;
      font-weight: 600;
      line-height: 1.2;
    }
    .abj-an-cnick {
      font-size: 9.5px;
      color: var(--txt-dim, rgba(247, 242, 232, 0.65));
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .abj-an-cfly {
      margin-top: 3px;
      font-size: 9px;
      font-weight: 600;
      color: var(--amber-hi, #ffb84d);
    }
    .abj-an-ccard.b .abj-an-cfly { color: var(--teal, #1fc8a9); }
    .abj-an-bars {
      display: flex;
      flex-direction: column;
      gap: 9px;
    }
    .abj-an-mrow {
      display: flex;
      flex-direction: column;
      gap: 3px;
    }
    .abj-an-mtop {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: 6px;
      font-size: 10.5px;
    }
    .abj-an-mval {
      font-family: var(--font-mono, monospace);
      font-size: 10.5px;
      font-weight: 600;
      font-variant-numeric: tabular-nums;
    }
    .abj-an-mval.a { color: var(--amber-hi, #ffb84d); }
    .abj-an-mval.b { color: var(--teal, #1fc8a9); }
    .abj-an-mlbl {
      font-size: 9.5px;
      color: var(--mut, rgba(247, 242, 232, 0.56));
      text-align: center;
      flex: 1;
    }
    .abj-an-svg {
      display: block;
      width: 100%;
      height: 14px;
      overflow: visible;
    }
    .abj-an-svg rect.fill-bar {
      transition: width 0.45s cubic-bezier(0.22, 1, 0.36, 1);
    }
    .abj-an-sky {
      display: flex;
      flex-direction: column;
      gap: 5px;
    }
    .abj-an-srow {
      display: grid;
      grid-template-columns: 1fr auto;
      gap: 4px 8px;
      align-items: center;
      padding: 6px 8px;
      border-radius: 9px;
      border: 1px solid rgba(255, 255, 255, 0.05);
      background: rgba(7, 12, 22, 0.44);
      color: var(--txt, #f7f2e8);
      text-align: left;
      cursor: pointer;
      transition: background 0.18s ease, border-color 0.18s ease, transform 0.18s ease;
    }
    .abj-an-srow:hover {
      background: rgba(255, 138, 31, 0.12);
      border-color: rgba(255, 138, 31, 0.42);
      transform: translateX(2px);
    }
    .abj-an-sname {
      font-size: 11px;
      font-weight: 600;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .abj-an-sh {
      font-family: var(--font-mono, monospace);
      font-size: 10.5px;
      font-weight: 700;
      color: var(--amber-hi, #ffb84d);
    }
    .abj-an-strack {
      grid-column: span 2;
      height: 5px;
      border-radius: 99px;
      background: rgba(255, 255, 255, 0.07);
      overflow: hidden;
    }
    .abj-an-sbar {
      height: 100%;
      border-radius: 99px;
      background: linear-gradient(90deg, var(--amber, #ff8a1f), var(--amber-hi, #ffb84d));
      transition: width 0.5s cubic-bezier(0.22, 1, 0.36, 1);
    }
    .abj-an-srow.peak .abj-an-sbar {
      background: linear-gradient(90deg, #ff6a1a, #ffd166, #56ccf2);
    }
  `;
  document.head.appendChild(st);
}

// Fallback officiel RGPH 2021 (13 communes du District Autonome d'Abidjan) si COMMUNES_DATA n'est pas encore injecté
const FALLBACK_COMMUNES = [
  { id: 'plateau', name: 'Le Plateau', pop: 7186, areaKm2: 4.1, density: 1753, tallestM: 421, greenPct: 16, nickname: 'Manhattan des Tropiques', lat: 5.3238, lon: -4.0200, osmBuildings: 1850 },
  { id: 'cocody', name: 'Cocody', pop: 692583, areaKm2: 77.4, density: 8948, tallestM: 84, greenPct: 34, nickname: 'Riviera & Universités', lat: 5.3560, lon: -3.9840, osmBuildings: 68400 },
  { id: 'yopougon', name: 'Yopougon', pop: 1571065, areaKm2: 112.5, density: 13965, tallestM: 42, greenPct: 22, nickname: 'Yop City · Géant de l’Ouest', lat: 5.3400, lon: -4.0800, osmBuildings: 96200 },
  { id: 'abobo', name: 'Abobo', pop: 1340083, areaKm2: 78.0, density: 17181, tallestM: 32, greenPct: 18, nickname: 'Carrefour Populaire du Nord', lat: 5.4250, lon: -4.0200, osmBuildings: 79500 },
  { id: 'treichville', name: 'Treichville', pop: 106552, areaKm2: 9.0, density: 11839, tallestM: 45, greenPct: 11, nickname: 'Cœur Culturel & Portuaire', lat: 5.3010, lon: -4.0075, osmBuildings: 7900 },
  { id: 'marcory', name: 'Marcory', pop: 214061, areaKm2: 12.6, density: 16989, tallestM: 52, greenPct: 14, nickname: 'Zone 4 · Île de Petit-Bassam', lat: 5.3030, lon: -3.9830, osmBuildings: 16800 },
  { id: 'koumassi', name: 'Koumassi', pop: 412282, areaKm2: 11.4, density: 36165, tallestM: 34, greenPct: 10, nickname: 'Cité Industrielle & Lagune', lat: 5.2975, lon: -3.9520, osmBuildings: 19200 },
  { id: 'portbouet', name: 'Port-Bouët', pop: 618795, areaKm2: 73.5, density: 8419, tallestM: 38, greenPct: 26, nickname: 'Cordon Littoral & Aéroport', lat: 5.2565, lon: -3.9620, osmBuildings: 28100 },
  { id: 'adjame', name: 'Adjamé', pop: 340892, areaKm2: 12.1, density: 28173, tallestM: 46, greenPct: 12, nickname: 'Grand Marché & Gares', lat: 5.3560, lon: -4.0240, osmBuildings: 14400 },
  { id: 'attecoube', name: 'Attécoubé', pop: 313135, areaKm2: 43.2, density: 7248, tallestM: 35, greenPct: 58, nickname: 'Gardienne du Banco', lat: 5.3390, lon: -4.0420, osmBuildings: 13600 },
  { id: 'bingerville', name: 'Bingerville', pop: 204656, areaKm2: 72.0, density: 2842, tallestM: 30, greenPct: 48, nickname: 'Ancienne Capitale & Botanique', lat: 5.3570, lon: -3.8880, osmBuildings: 11900 },
  { id: 'anyama', name: 'Anyama', pop: 389592, areaKm2: 88.5, density: 4402, tallestM: 48, greenPct: 44, nickname: 'Ébimpé & Terminus Métro L1', lat: 5.4900, lon: -4.0520, osmBuildings: 4200 },
  { id: 'songon', name: 'Songon', pop: 89778, areaKm2: 118.0, density: 761, tallestM: 22, greenPct: 68, nickname: 'Façade Ouest & Agro-Lagune', lat: 5.3180, lon: -4.1320, osmBuildings: 1441 },
];

const SKYLINE_ICONS = [
  { id: 'tour-f', name: 'Tour F · Cité Adm.', commune: 'Le Plateau', h: 421, peak: true },
  { id: 'cite-adm', name: 'Tour D · Cité Adm.', commune: 'Le Plateau', h: 113 },
  { id: 'pont-ado', name: 'Pont ADO (Pylône)', commune: 'Baie de Cocody', h: 112 },
  { id: 'postel', name: 'Tour Postel 2001', commune: 'Le Plateau', h: 106 },
  { id: 'postel', name: 'Immeuble Caistab', commune: 'Le Plateau', h: 104 },
  { id: 'ccia', name: 'Immeuble CCIA', commune: 'Le Plateau', h: 94 },
  { id: 'ivoire', name: 'Sofitel Hôtel Ivoire', commune: 'Cocody', h: 84 },
  { id: 'cathedrale', name: 'Cathédrale Saint-Paul', commune: 'Le Plateau', h: 70 },
  { id: 'pyramide', name: 'La Pyramide', commune: 'Le Plateau', h: 62 },
];

const OVERLAY_ITEMS = [
  {
    id: 'standard', label: 'Standard', icon: '🗺️',
    gradient: 'linear-gradient(90deg, #1b4d3e, #c9b996, #3d8be6)',
    stops: ['Banco', 'Tissu urbain', 'Lagune'],
    desc: stats => {
      const n = stats?.totalBuildings ? fmtInt(stats.totalBuildings) : '363 000+';
      return `Rendu photoréaliste naturel de la lagune, de la forêt du Banco et des ${n} bâtiments OSM.`;
    },
  },
  {
    id: 'density', label: 'Densité', icon: '🔥',
    gradient: 'linear-gradient(90deg, #10203a, #1fc8a9, #ffb84d, #ff4757)',
    stops: ['Faible', 'Moyenne', 'Dense', 'Hyper-centre'],
    desc: stats => {
      const n = stats?.smallBuildings ? fmtInt(stats.smallBuildings) : '355 000+';
      return `Carte thermique d’empreinte urbaine calculée sur la répartition réelle des ${n} bâtis.`;
    },
  },
  {
    id: 'height', label: 'Hauteur', icon: '🏙️',
    gradient: 'linear-gradient(90deg, #2d3e56, #56ccf2, #ff8a1f, #ff2e63)',
    stops: ['< 15 m', '40 m', '100 m', '421 m'],
    desc: 'Coloration altimétrique 3D mettant en relief les tours du Plateau et les ouvrages majeurs.',
  },
  {
    id: 'green', label: 'Poumon Vert', icon: '🌿',
    gradient: 'linear-gradient(90deg, #1e2430, #198754, #1fc8a9, #72efdd)',
    stops: ['Minéral', 'Parcs', 'Banco', 'Lagune'],
    desc: 'Met en exergue les 3 474 ha du Parc du Banco, les corridors végétaux et le réseau lagunaire.',
  },
  {
    id: 'metro', label: 'Métro 2030', icon: '🚇',
    gradient: 'linear-gradient(90deg, #0b1526, #1a4b6e, #56ccf2, #b8f2ff)',
    stops: ['Contexte', 'Bassin 800m', 'Ligne 1 (37 km)'],
    desc: 'Mode blueprint sombre illuminant la future Ligne 1 (Anyama ↔ Aéroport FHB, 18 stations).',
  },
  {
    id: 'night', label: 'Lueurs Nuit', icon: '✨',
    gradient: 'linear-gradient(90deg, #080d1e, #6b3b8c, #ff8a1f, #ffe08a)',
    stops: ['Ombre', 'Axes', 'Cœur actif', 'Tours'],
    desc: 'Intensifie les axes lumineux, boulevards nocturnes et reflets scintillants de la lagune.',
  },
];

const fmtInt = n => Math.round(Number(n) || 0).toLocaleString('fr-FR');
const normKey = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');

function computeAbidjanTrafficIndex(hour) {
  const h = ((Number(hour) || 12) % 24 + 24) % 24;
  // Pics authentiques d'Abidjan : 7h-9h30 (traversée des ponts vers Plateau) et 17h-19h45 (retour)
  const mPeak = Math.exp(-Math.pow((h - 8.2) / 1.45, 2));
  const ePeak = Math.exp(-Math.pow((h - 18.2) / 1.65, 2));
  const mid = Math.exp(-Math.pow((h - 13.2) / 2.2, 2)) * 0.42;
  const idx = clamp(Math.round(14 + 78 * Math.max(mPeak * 0.94, ePeak, mid)), 10, 98);
  let label = 'Fluide';
  let color = '#1fc8a9';
  if (idx >= 76) { label = 'Heure de pointe'; color = '#ff5e57'; }
  else if (idx >= 52) { label = 'Trafic dense'; color = '#ff8a1f'; }
  else if (idx >= 30) { label = 'Modéré'; color = '#ffb84d'; }
  return { index: idx, label, color };
}

function computeAbidjanSun(hour) {
  const h = ((Number(hour) || 12) % 24 + 24) % 24;
  if (h < 6.0 || h > 18.4) {
    return { elevDeg: -12, azDeg: 285, isNight: true };
  }
  const frac = (h - 6.0) / 12.4;
  const elevDeg = Math.round(Math.sin(frac * Math.PI) * 82);
  const azDeg = Math.round(88 + frac * 184);
  return { elevDeg, azDeg, isNight: false };
}

export function initAnalytics(container, app = APP) {
  const host = typeof container === 'string' ? document.querySelector(container) : container;
  if (!host) {
    return { update() {}, refresh() {}, setOverlayUI() {}, selectCommunes() {} };
  }
  ensureStyles();

  const communes = (app?.data?.COMMUNES_DATA && app.data.COMMUNES_DATA.length >= 10)
    ? app.data.COMMUNES_DATA
    : FALLBACK_COMMUNES;

  const state = {
    commA: communes[0]?.id || 'plateau',
    commB: communes[1]?.id || 'cocody',
    overlay: app?.state?.overlay || APP.state.overlay || 'standard',
    lastKpiUpdate: 0,
  };

  function getCommuneOsmCount(comm) {
    const stats = app?.world?.stats || APP.world?.stats;
    const commMap = stats?.communes || stats?.byCommune;
    if (commMap) {
      const readVal = entry => (typeof entry === 'number' ? entry : (typeof entry?.buildings === 'number' ? entry.buildings : null));
      const direct = readVal(commMap[comm.name]) ?? readVal(commMap[comm.id]);
      if (direct !== null) return direct;
      const target = normKey(comm.name);
      for (const [k, v] of Object.entries(commMap)) {
        if (normKey(k) === target) {
          const val = readVal(v);
          if (val !== null) return val;
        }
      }
    }
    const fb = FALLBACK_COMMUNES.find(c => c.id === comm.id || normKey(c.name) === normKey(comm.name));
    return comm.osmBuildings || fb?.osmBuildings || Math.round((comm.pop || 50000) * 0.065);
  }

  host.innerHTML = `
    <div class="abj-an">
      <!-- 1. Télémétrie Ville Live -->
      <section class="abj-an-sec">
        <div class="abj-an-head">
          <span class="abj-an-title">Observatoire · Abidjan Live</span>
          <span class="abj-an-live"><i></i>Temps réel</span>
        </div>
        <div class="abj-an-kpis">
          <div class="abj-an-kpi">
            <span class="abj-an-klbl">Bâtiments OSM</span>
            <span class="abj-an-kval" data-kpi="bld">363 000+</span>
            <span class="abj-an-ksub" data-kpi="bldSub">Emprises 3D réelles</span>
          </div>
          <div class="abj-an-kpi">
            <span class="abj-an-klbl">Indice Trafic</span>
            <span class="abj-an-kval" data-kpi="traffic">68%</span>
            <span class="abj-an-ksub" data-kpi="trafficSub"><span class="abj-an-dot" style="background:#ff8a1f"></span>Trafic dense</span>
          </div>
          <div class="abj-an-kpi">
            <span class="abj-an-klbl">Flotte &amp; Aérien</span>
            <span class="abj-an-kval" data-kpi="fleet">12 actifs</span>
            <span class="abj-an-ksub">Lagune · ABJ · M1</span>
          </div>
          <div class="abj-an-kpi">
            <span class="abj-an-klbl">Soleil · 5.33° N</span>
            <span class="abj-an-kval" data-kpi="sun">22° · 264°</span>
            <span class="abj-an-ksub" data-kpi="sunSub">Azimut tropical</span>
          </div>
          <div class="abj-an-kpi wide">
            <div>
              <span class="abj-an-klbl">Performance WebGL</span>
              <div class="abj-an-ksub" data-kpi="draws">Rendu temps réel · ACES Bloom</div>
            </div>
            <span class="abj-an-kval" data-kpi="fps">60 FPS</span>
          </div>
        </div>
      </section>

      <!-- 2. Couches thématiques 1-clic -->
      <section class="abj-an-sec">
        <div class="abj-an-head">
          <span class="abj-an-title">Couches Thématiques 3D</span>
          <span class="abj-an-klbl">1-Clic</span>
        </div>
        <div class="abj-an-ov-grid" data-el="ovGrid"></div>
        <div class="abj-an-legend" data-el="ovLegend"></div>
      </section>

      <!-- 3. Comparateur des 13 Communes -->
      <section class="abj-an-sec">
        <div class="abj-an-head">
          <span class="abj-an-title">Comparateur · 13 Communes</span>
          <span class="abj-an-klbl">RGPH &amp; OSM</span>
        </div>
        <div class="abj-an-pairs" data-el="pairs">
          <button type="button" class="abj-an-pair-chip" data-a="plateau" data-b="cocody">Plateau / Cocody</button>
          <button type="button" class="abj-an-pair-chip" data-a="yopougon" data-b="marcory">Yopougon / Marcory</button>
          <button type="button" class="abj-an-pair-chip" data-a="abobo" data-b="bingerville">Abobo / Bingerville</button>
          <button type="button" class="abj-an-pair-chip" data-a="treichville" data-b="portbouet">Treichville / Port-Bouët</button>
        </div>
        <div class="abj-an-pickers">
          <select class="abj-an-sel a" data-el="selA" aria-label="Première commune"></select>
          <span class="abj-an-vs">VS</span>
          <select class="abj-an-sel b" data-el="selB" aria-label="Deuxième commune"></select>
        </div>
        <div class="abj-an-ccards" data-el="ccards"></div>
        <div class="abj-an-bars" data-el="cbars"></div>
      </section>

      <!-- 4. Palmarès Skyline -->
      <section class="abj-an-sec">
        <div class="abj-an-head">
          <span class="abj-an-title">Palmarès du Skyline</span>
          <span class="abj-an-klbl">Cliquer pour voler</span>
        </div>
        <div class="abj-an-sky" data-el="skyline"></div>
      </section>
    </div>
  `;

  const kpiBld = host.querySelector('[data-kpi="bld"]');
  const kpiBldSub = host.querySelector('[data-kpi="bldSub"]');
  const kpiTraffic = host.querySelector('[data-kpi="traffic"]');
  const kpiTrafficSub = host.querySelector('[data-kpi="trafficSub"]');
  const kpiFleet = host.querySelector('[data-kpi="fleet"]');
  const kpiSun = host.querySelector('[data-kpi="sun"]');
  const kpiSunSub = host.querySelector('[data-kpi="sunSub"]');
  const kpiFps = host.querySelector('[data-kpi="fps"]');
  const kpiDraws = host.querySelector('[data-kpi="draws"]');

  const ovGrid = host.querySelector('[data-el="ovGrid"]');
  const ovLegend = host.querySelector('[data-el="ovLegend"]');
  const selA = host.querySelector('[data-el="selA"]');
  const selB = host.querySelector('[data-el="selB"]');
  const ccards = host.querySelector('[data-el="ccards"]');
  const cbars = host.querySelector('[data-el="cbars"]');
  const skylineEl = host.querySelector('[data-el="skyline"]');

  // --- Populate Overlay buttons ---
  ovGrid.innerHTML = OVERLAY_ITEMS.map(item => `
    <button type="button" class="abj-an-ov-btn${item.id === state.overlay ? ' on' : ''}" data-ov="${item.id}">
      <span class="abj-an-ov-ic">${item.icon}</span>
      <span>${item.label}</span>
    </button>
  `).join('');

  function renderOverlayLegend(mode) {
    const info = OVERLAY_ITEMS.find(x => x.id === mode) || OVERLAY_ITEMS[0];
    const stats = app?.world?.stats || APP.world?.stats;
    const descText = typeof info.desc === 'function' ? info.desc(stats) : info.desc;
    ovLegend.innerHTML = `
      <div class="abj-an-leg-bar" style="background:${info.gradient}"></div>
      <div class="abj-an-leg-lbls">${info.stops.map(s => `<span>${s}</span>`).join('')}</div>
      <div class="abj-an-leg-desc">${descText}</div>
    `;
  }

  function setOverlayUI(mode) {
    state.overlay = mode || 'standard';
    ovGrid.querySelectorAll('.abj-an-ov-btn').forEach(b => {
      b.classList.toggle('on', b.dataset.ov === state.overlay);
    });
    renderOverlayLegend(state.overlay);
  }

  ovGrid.addEventListener('click', e => {
    const btn = e.target.closest('[data-ov]');
    if (!btn) return;
    const mode = btn.dataset.ov;
    setOverlayUI(mode);
    if (app?.actions?.setOverlay) app.actions.setOverlay(mode);
    else if (app?.world?.setOverlay) app.world.setOverlay(mode);
  });
  setOverlayUI(state.overlay);

  // --- Populate Commune Comparator ---
  const optionsHtml = communes.map(c => `<option value="${c.id}">${c.name}</option>`).join('');
  selA.innerHTML = optionsHtml;
  selB.innerHTML = optionsHtml;
  selA.value = state.commA;
  selB.value = state.commB;

  function flyAndHighlightCommune(comm) {
    if (!comm) return;
    const world = app?.world || APP.world;
    world?.highlightCommune?.(comm.name);
    if (app?.actions?.selectPlace) {
      const places = app?.data?.PLACES || [];
      const match = places.find(p => p.id === comm.id || normKey(p.n) === normKey(comm.name));
      if (match) {
        app.actions.selectPlace(match, true);
        return;
      }
    }
    const camCtrl = app?.camCtrl || APP.camCtrl;
    if (camCtrl?.flyTo && typeof comm.lat === 'number' && typeof comm.lon === 'number') {
      camCtrl.flyTo({ target: LL(comm.lat, comm.lon, 0), r: 520, theta: 0.2, phi: 0.92 }, 2.1);
    }
  }

  function renderComparator() {
    const cA = communes.find(c => c.id === state.commA) || communes[0];
    const cB = communes.find(c => c.id === state.commB) || communes[1] || communes[0];
    if (!cA || !cB) return;

    ccards.innerHTML = `
      <button type="button" class="abj-an-ccard a" data-cid="${cA.id}">
        <span class="abj-an-cname">${cA.name}</span>
        <span class="abj-an-cnick">${cA.nickname || cA.vibe || 'District d’Abidjan'}</span>
        <span class="abj-an-cfly">⌖ Survoler &amp; surligner</span>
      </button>
      <button type="button" class="abj-an-ccard b" data-cid="${cB.id}">
        <span class="abj-an-cname">${cB.name}</span>
        <span class="abj-an-cnick">${cB.nickname || cB.vibe || 'District d’Abidjan'}</span>
        <span class="abj-an-cfly">⌖ Survoler &amp; surligner</span>
      </button>
    `;

    const osmA = getCommuneOsmCount(cA);
    const osmB = getCommuneOsmCount(cB);
    const metrics = [
      { label: 'Population', a: cA.pop || 0, b: cB.pop || 0, fmt: v => fmtInt(v) },
      { label: 'Surface', a: cA.areaKm2 || 0, b: cB.areaKm2 || 0, fmt: v => `${Number(v).toFixed(1)} km²` },
      { label: 'Densité (hab/km²)', a: cA.density || Math.round((cA.pop || 0) / Math.max(0.5, cA.areaKm2 || 1)), b: cB.density || Math.round((cB.pop || 0) / Math.max(0.5, cB.areaKm2 || 1)), fmt: v => fmtInt(v) },
      { label: 'Plus haute tour', a: cA.tallestM || 20, b: cB.tallestM || 20, fmt: v => `${v} m` },
      { label: 'Couverture verte', a: cA.greenPct || 15, b: cB.greenPct || 15, fmt: v => `${v} %` },
      { label: 'Bâtiments OSM', a: osmA, b: osmB, fmt: v => fmtInt(v) },
    ];

    cbars.innerHTML = metrics.map(m => {
      const mxVal = Math.max(m.a, m.b, 1);
      const wA = clamp((m.a / mxVal) * 110, 4, 110);
      const wB = clamp((m.b / mxVal) * 110, 4, 110);
      return `
        <div class="abj-an-mrow">
          <div class="abj-an-mtop">
            <span class="abj-an-mval a">${m.fmt(m.a)}</span>
            <span class="abj-an-mlbl">${m.label}</span>
            <span class="abj-an-mval b">${m.fmt(m.b)}</span>
          </div>
          <svg class="abj-an-svg" viewBox="0 0 240 14" preserveAspectRatio="none" aria-hidden="true">
            <rect x="0" y="3" width="114" height="8" rx="4" fill="rgba(255,255,255,0.06)"/>
            <rect x="126" y="3" width="114" height="8" rx="4" fill="rgba(255,255,255,0.06)"/>
            <rect class="fill-bar" x="${(114 - wA).toFixed(1)}" y="3" width="${wA.toFixed(1)}" height="8" rx="4" fill="url(#abjGradA)"/>
            <rect class="fill-bar" x="126" y="3" width="${wB.toFixed(1)}" height="8" rx="4" fill="url(#abjGradB)"/>
            <rect x="119" y="1" width="2" height="12" rx="1" fill="rgba(255,255,255,0.18)"/>
          </svg>
        </div>
      `;
    }).join('') + `
      <svg width="0" height="0" style="position:absolute" aria-hidden="true">
        <defs>
          <linearGradient id="abjGradA" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stop-color="#ffb84d"/>
            <stop offset="100%" stop-color="#ff8a1f"/>
          </linearGradient>
          <linearGradient id="abjGradB" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stop-color="#1fc8a9"/>
            <stop offset="100%" stop-color="#56ccf2"/>
          </linearGradient>
        </defs>
      </svg>
    `;
  }

  selA.addEventListener('change', () => { state.commA = selA.value; renderComparator(); });
  selB.addEventListener('change', () => { state.commB = selB.value; renderComparator(); });

  host.querySelector('[data-el="pairs"]').addEventListener('click', e => {
    const chip = e.target.closest('[data-a]');
    if (!chip) return;
    selectCommunes(chip.dataset.a, chip.dataset.b);
  });

  ccards.addEventListener('click', e => {
    const card = e.target.closest('[data-cid]');
    if (!card) return;
    const comm = communes.find(c => c.id === card.dataset.cid);
    flyAndHighlightCommune(comm);
  });

  function selectCommunes(idA, idB) {
    if (communes.some(c => c.id === idA)) state.commA = idA;
    if (communes.some(c => c.id === idB)) state.commB = idB;
    selA.value = state.commA;
    selB.value = state.commB;
    renderComparator();
  }

  renderComparator();

  // --- Skyline Height Ranking Chart ---
  function renderSkyline() {
    const maxH = 421;
    skylineEl.innerHTML = SKYLINE_ICONS.map((item, idx) => {
      // Échelle hybride lisible tout en préservant la suprématie visuelle de la Tour F (421 m)
      const ratio = item.h / maxH;
      const pct = clamp((0.35 * ratio + 0.65 * Math.sqrt(ratio)) * 100, 14, 100);
      return `
        <button type="button" class="abj-an-srow${item.peak ? ' peak' : ''}" data-pid="${item.id}">
          <span class="abj-an-sname">${idx + 1}. ${item.name} <small style="opacity:.52;font-weight:400">· ${item.commune}</small></span>
          <span class="abj-an-sh">${item.h} m</span>
          <div class="abj-an-strack"><div class="abj-an-sbar" style="width:${pct.toFixed(1)}%"></div></div>
        </button>
      `;
    }).join('');
  }
  renderSkyline();

  skylineEl.addEventListener('click', e => {
    const row = e.target.closest('[data-pid]');
    if (!row) return;
    const pid = row.dataset.pid;
    if (app?.actions?.selectPlace) {
      app.actions.selectPlace(pid, true);
    } else {
      const p = (app?.data?.PLACES || []).find(x => x.id === pid);
      if (p) app?.camCtrl?.flyToPlace?.(p);
    }
  });

  // --- Live Telemetry Update ---
  function update(telemetry = null) {
    const now = performance.now();
    if (now - state.lastKpiUpdate < 350 && telemetry !== 'force') return;
    state.lastKpiUpdate = now;

    const world = app?.world || APP.world;
    const sim = app?.sim || APP.sim;
    const renderer = app?.renderer || APP.renderer;
    const hour = app?.state?.hour ?? APP.state.hour ?? 16.9;
    const month = app?.state?.month ?? APP.state.month ?? 3;

    // 1. Bâtiments OSM
    const stats = world?.stats;
    const bigBld = stats?.bigBuildings ?? stats?.bigCount ?? 8168;
    const smallBld = stats?.smallBuildings ?? stats?.smallCount ?? 355323;
    const totalBld = stats?.totalBuildings || stats?.total || (smallBld + bigBld);
    const tall50 = stats?.towersOver50m ?? stats?.tallCount;
    kpiBld.textContent = fmtInt(totalBld);
    if (stats) {
      kpiBldSub.textContent = `${fmtInt(bigBld)} grands${tall50 ? ` · ${fmtInt(tall50)} tours >50m` : ''}`;
    }

    // 2. Trafic Abidjan dynamique
    const simTel = sim?.getTelemetry?.(hour);
    const tInfo = computeAbidjanTrafficIndex(hour);
    const congestionPct = typeof simTel?.congestionPct === 'number'
      ? Math.round(simTel.congestionPct)
      : (typeof simTel?.trafficIndex === 'number' ? Math.round(simTel.trafficIndex) : tInfo.index);
    const tLabel = simTel?.trafficLabel || tInfo.label;
    const tColor = congestionPct >= 76 ? '#ff5e57' : congestionPct >= 52 ? '#ff8a1f' : congestionPct >= 30 ? '#ffb84d' : '#1fc8a9';
    kpiTraffic.textContent = `${congestionPct}%`;
    kpiTrafficSub.innerHTML = `<span class="abj-an-dot" style="background:${tColor}"></span>${tLabel}${simTel?.avgSpeedKmh ? ` · ${Math.round(simTel.avgSpeedKmh)} km/h` : ''}`;

    // 3. Flotte & Aérien
    const entities = sim?.getFollowableEntities?.() || [];
    const vessels = simTel?.activeVessels ?? simTel?.vessels ?? entities.filter(e => !String(e.type || '').match(/plane|air|heli|metro|train/i)).length;
    const flights = simTel?.activeFlights ?? simTel?.flights ?? entities.filter(e => String(e.type || '').match(/plane|air|heli/i)).length;
    const trains = simTel?.activeTrains ?? entities.filter(e => String(e.type || '').match(/metro|train/i)).length;
    const activeTotal = (vessels + flights + trains) || entities.length;
    kpiFleet.textContent = `${activeTotal} mobiles`;

    // 4. Soleil (Abidjan 5.33° N)
    const sunInfo = world?.getSunInfo?.(hour, month);
    const fbSun = computeAbidjanSun(hour);
    const elev = typeof sunInfo?.elevationDeg === 'number' ? Math.round(sunInfo.elevationDeg)
      : (typeof sunInfo?.altitudeDeg === 'number' ? Math.round(sunInfo.altitudeDeg) : fbSun.elevDeg);
    const az = typeof sunInfo?.azimuthDeg === 'number' ? Math.round(sunInfo.azimuthDeg) : fbSun.azDeg;
    if (elev <= 0) {
      kpiSun.textContent = `Nuit · Lune`;
      kpiSunSub.textContent = `Horizon ${elev}° · Étoiles actives`;
    } else {
      kpiSun.textContent = `${elev}° · Az ${az}°`;
      kpiSunSub.textContent = elev > 60 ? 'Zénith équatorial' : elev > 25 ? 'Soleil tropical' : 'Lumière rasante';
    }

    // 5. WebGL FPS & Draw Calls
    const fps = telemetry && typeof telemetry.fps === 'number' ? Math.round(telemetry.fps) : 60;
    const draws = (telemetry && typeof telemetry.drawCalls === 'number')
      ? telemetry.drawCalls
      : (renderer?.info?.render?.calls ?? 0);
    const tris = (telemetry && typeof telemetry.triangles === 'number')
      ? telemetry.triangles
      : (renderer?.info?.render?.triangles ?? 0);
    kpiFps.textContent = `${fps} FPS`;
    kpiFps.style.color = fps >= 50 ? '#1fc8a9' : fps >= 30 ? '#ffb84d' : '#ff5e57';
    const triStr = tris ? ` · ${(tris / 1e6).toFixed(2)}M tris` : '';
    kpiDraws.textContent = `${draws || '—'} draw calls${triStr}`;
  }

  const unsubOv = bus.on('overlay:change', payload => {
    const id = typeof payload === 'string' ? payload : (payload?.id || payload?.mode);
    if (typeof id === 'string' && id) setOverlayUI(id);
  });

  update('force');

  return {
    update,
    refresh() {
      renderComparator();
      update('force');
    },
    setOverlayUI,
    selectCommunes,
    dispose() { unsubOv(); },
  };
}
