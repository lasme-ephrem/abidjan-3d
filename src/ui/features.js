// Abidjan 3D — Édition Ultime : Outils Phares (Itinéraire 3D, Palette Ctrl+K, Photo Studio, Mesure 3D, Défi Babi Quiz, Raccourcis & Toasts)
import { bus, APP, LL, clamp, geoDistanceM, vecToLatLon } from '../core/config.js';

const STYLE_ID = 'abj-features-styles';

function ensureStyles() {
  if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return;
  const st = document.createElement('style');
  st.id = STYLE_ID;
  st.textContent = `
    /* ===== Shared Feature Primitives ===== */
    .abj-f-stack { display: flex; flex-direction: column; gap: 11px; color: var(--txt, #f7f2e8); font-family: var(--font-ui, 'Sora', system-ui, sans-serif); padding-bottom: 12px; }
    .abj-f-card { padding: 11px 12px; border-radius: var(--radius-md, 13px); background: rgba(255, 255, 255, 0.032); border: 1px solid var(--border, rgba(255, 255, 255, 0.09)); display: flex; flex-direction: column; gap: 9px; }
    .abj-f-lbl { font-size: 10px; font-weight: 700; letter-spacing: 0.1em; text-transform: uppercase; color: var(--txt-dim, rgba(247, 242, 232, 0.68)); }
    .abj-f-row { display: flex; align-items: center; gap: 6px; }
    .abj-f-btn {
      display: inline-flex; align-items: center; justify-content: center; gap: 6px;
      padding: 8px 12px; border-radius: 10px; border: 1px solid rgba(255, 255, 255, 0.12);
      background: rgba(255, 255, 255, 0.05); color: var(--txt, #f7f2e8);
      font-family: inherit; font-size: 11.5px; font-weight: 600; cursor: pointer;
      transition: all 0.18s cubic-bezier(0.22, 1, 0.36, 1);
    }
    .abj-f-btn:hover { background: rgba(255, 255, 255, 0.11); border-color: rgba(255, 255, 255, 0.24); }
    .abj-f-btn.primary {
      background: linear-gradient(135deg, #ff8a1f, #e56b12);
      border-color: rgba(255, 198, 125, 0.45); color: #fff;
      box-shadow: 0 6px 18px rgba(255, 138, 31, 0.28);
    }
    .abj-f-btn.primary:hover { filter: brightness(1.08); transform: translateY(-1px); }
    .abj-f-btn.teal {
      background: linear-gradient(135deg, rgba(31, 200, 169, 0.24), rgba(86, 204, 242, 0.18));
      border-color: rgba(31, 200, 169, 0.52); color: #d8fff6;
    }
    .abj-f-btn.teal:hover { background: rgba(31, 200, 169, 0.32); }
    .abj-f-btn.active {
      background: rgba(255, 138, 31, 0.2); border-color: #ff8a1f; color: #ffb84d;
    }
    .abj-f-btn.sm { padding: 5px 9px; font-size: 10.5px; border-radius: 8px; }
    .abj-f-btn:disabled { opacity: 0.42; cursor: not-allowed; transform: none; }

    /* ===== Route Planner (#mod-route) ===== */
    .abj-rt-field { position: relative; display: flex; flex-direction: column; gap: 4px; }
    .abj-rt-input-wrap { display: flex; align-items: center; gap: 6px; }
    .abj-rt-dot { width: 9px; height: 9px; border-radius: 50%; flex-shrink: 0; }
    .abj-rt-dot.a { background: #1fc8a9; box-shadow: 0 0 8px #1fc8a9; }
    .abj-rt-dot.b { background: #ff8a1f; box-shadow: 0 0 8px #ff8a1f; }
    .abj-rt-inp {
      flex: 1; min-width: 0; padding: 8px 10px; border-radius: 9px;
      background: rgba(7, 12, 22, 0.85); border: 1px solid rgba(255, 255, 255, 0.14);
      color: var(--txt, #f7f2e8); font-family: inherit; font-size: 12px; outline: none;
      transition: border-color 0.18s;
    }
    .abj-rt-inp:focus { border-color: rgba(255, 138, 31, 0.65); }
    .abj-rt-dd {
      position: absolute; top: calc(100% + 4px); left: 15px; right: 0; z-index: 40;
      max-height: 210px; overflow-y: auto; border-radius: 10px;
      background: rgba(9, 14, 26, 0.96); border: 1px solid rgba(255, 255, 255, 0.16);
      box-shadow: 0 14px 32px rgba(0, 0, 0, 0.6); padding: 4px;
    }
    .abj-rt-dd[hidden] { display: none; }
    .abj-rt-opt {
      width: 100%; display: flex; align-items: center; justify-content: space-between; gap: 8px;
      padding: 6px 8px; border-radius: 7px; border: none; background: transparent;
      color: var(--txt, #f7f2e8); font-family: inherit; font-size: 11.5px; text-align: left; cursor: pointer;
    }
    .abj-rt-opt:hover { background: rgba(255, 138, 31, 0.16); }
    .abj-rt-opt small { font-size: 9.5px; color: var(--mut, rgba(247, 242, 232, 0.55)); flex-shrink: 0; }
    .abj-rt-presets { display: flex; flex-wrap: wrap; gap: 5px; }
    .abj-rt-chip {
      padding: 4px 8px; border-radius: 999px; border: 1px solid rgba(255, 255, 255, 0.1);
      background: rgba(255, 255, 255, 0.04); color: var(--txt-dim, rgba(247, 242, 232, 0.8));
      font-size: 10px; cursor: pointer; transition: all 0.16s;
    }
    .abj-rt-chip:hover { border-color: rgba(255, 138, 31, 0.5); color: #fff; background: rgba(255, 138, 31, 0.14); }
    .abj-rt-pick-banner {
      padding: 8px 10px; border-radius: 9px; font-size: 11px;
      background: rgba(255, 138, 31, 0.16); border: 1px solid rgba(255, 138, 31, 0.52);
      color: #ffd6a5; display: flex; align-items: center; justify-content: space-between; gap: 8px;
    }
    .abj-rt-pick-banner[hidden] { display: none; }
    .abj-rt-summary {
      display: flex; align-items: center; justify-content: space-between; gap: 8px;
      padding: 8px 10px; border-radius: 9px; background: rgba(7, 12, 22, 0.62);
      border: 1px solid rgba(255, 255, 255, 0.08);
    }
    .abj-rt-dist { font-family: var(--font-mono, monospace); font-size: 16px; font-weight: 700; color: #fff; }
    .abj-rt-meta { font-size: 10px; color: var(--txt-dim, rgba(247, 242, 232, 0.72)); text-align: right; }
    .abj-rt-etas { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; }
    .abj-rt-eta {
      display: flex; flex-direction: column; gap: 3px; padding: 8px 7px; border-radius: 10px;
      background: rgba(7, 12, 22, 0.68); border: 1px solid rgba(255, 255, 255, 0.09); text-align: center;
    }
    .abj-rt-eta.best { border-color: rgba(31, 200, 169, 0.58); background: rgba(31, 200, 169, 0.11); }
    .abj-rt-eta.dim { opacity: 0.5; }
    .abj-rt-eta-ic { font-size: 15px; }
    .abj-rt-eta-m { font-family: var(--font-mono, monospace); font-size: 13px; font-weight: 700; color: #fff; }
    .abj-rt-eta-l { font-size: 9.5px; color: var(--txt-dim, rgba(247, 242, 232, 0.7)); }

    /* ===== Command Palette (#cmd-palette) ===== */
    .abj-pal-wrap {
      position: fixed; inset: 0; z-index: 120; display: flex; align-items: flex-start; justify-content: center;
      padding: 10vh 16px 24px; background: rgba(4, 7, 14, 0.62); backdrop-filter: blur(8px);
    }
    .abj-pal-box {
      width: 100%; max-width: 580px; border-radius: 18px; overflow: hidden;
      background: rgba(10, 15, 28, 0.94); backdrop-filter: blur(26px) saturate(1.5);
      border: 1px solid rgba(255, 255, 255, 0.16);
      box-shadow: 0 28px 70px rgba(0, 0, 0, 0.68), inset 0 1px 0 rgba(255, 255, 255, 0.12);
      color: var(--txt, #f7f2e8); font-family: var(--font-ui, 'Sora', system-ui, sans-serif);
      animation: abjPopIn 0.18s cubic-bezier(0.22, 1, 0.36, 1);
    }
    @keyframes abjPopIn { from { opacity: 0; transform: translateY(-10px) scale(0.98); } to { opacity: 1; transform: none; } }
    .abj-pal-top {
      display: flex; align-items: center; gap: 10px; padding: 13px 16px;
      border-bottom: 1px solid rgba(255, 255, 255, 0.1);
    }
    .abj-pal-inp {
      flex: 1; background: transparent; border: none; outline: none;
      color: #fff; font-family: inherit; font-size: 14.5px;
    }
    .abj-pal-inp::placeholder { color: rgba(247, 242, 232, 0.45); }
    .abj-pal-kbd {
      padding: 2px 6px; border-radius: 5px; border: 1px solid rgba(255, 255, 255, 0.16);
      background: rgba(255, 255, 255, 0.06); font-family: var(--font-mono, monospace);
      font-size: 10px; color: rgba(247, 242, 232, 0.7);
    }
    .abj-pal-list { max-height: 56vh; overflow-y: auto; padding: 6px; }
    .abj-pal-grp {
      padding: 7px 10px 4px; font-size: 9.5px; font-weight: 700; letter-spacing: 0.12em;
      text-transform: uppercase; color: var(--amber-hi, #ffb84d);
    }
    .abj-pal-item {
      width: 100%; display: flex; align-items: center; gap: 10px; padding: 9px 11px;
      border-radius: 10px; border: 1px solid transparent; background: transparent;
      color: var(--txt, #f7f2e8); font-family: inherit; text-align: left; cursor: pointer;
    }
    .abj-pal-item:hover, .abj-pal-item.act {
      background: rgba(255, 138, 31, 0.16); border-color: rgba(255, 138, 31, 0.36);
    }
    .abj-pal-ic { width: 26px; height: 26px; border-radius: 7px; display: inline-flex; align-items: center; justify-content: center; background: rgba(255, 255, 255, 0.06); font-size: 13px; flex-shrink: 0; }
    .abj-pal-txt { flex: 1; min-width: 0; }
    .abj-pal-nm { font-size: 12.5px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .abj-pal-sub { font-size: 10.5px; color: var(--txt-dim, rgba(247, 242, 232, 0.58)); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .abj-pal-tag {
      font-family: var(--font-mono, monospace); font-size: 9.5px; padding: 2px 6px; border-radius: 6px;
      background: rgba(255, 255, 255, 0.07); color: rgba(247, 242, 232, 0.72); flex-shrink: 0;
    }
    .abj-pal-foot {
      display: flex; align-items: center; justify-content: space-between; padding: 8px 14px;
      border-top: 1px solid rgba(255, 255, 255, 0.08); background: rgba(5, 9, 18, 0.55);
      font-size: 10px; color: rgba(247, 242, 232, 0.55);
    }

    /* ===== Photo Studio (#photo-studio) ===== */
    .abj-ph-guides { position: fixed; inset: 0; z-index: 45; pointer-events: none; }
    .abj-ph-guides svg { width: 100%; height: 100%; display: block; }
    .abj-ph-frame {
      position: fixed; left: 28px; right: 28px; bottom: 26px; z-index: 46; pointer-events: none;
      display: flex; align-items: flex-end; justify-content: space-between; gap: 16px;
      padding: 14px 20px; border-radius: 14px;
      background: linear-gradient(180deg, rgba(7, 12, 22, 0.72), rgba(7, 12, 22, 0.92));
      border: 1px solid rgba(255, 255, 255, 0.16);
      border-top: 3px solid transparent;
      box-shadow: 0 18px 46px rgba(0, 0, 0, 0.55);
    }
    .abj-ph-frame::before {
      content: ''; position: absolute; top: -3px; left: 16px; right: 16px; height: 3px; border-radius: 99px;
      background: linear-gradient(90deg, #ff8a1f 0%, #ff8a1f 33%, #f7f2e8 33%, #f7f2e8 66%, #1fc8a9 66%, #1fc8a9 100%);
    }
    .abj-ph-frame[hidden] { display: none; }
    .abj-ph-ftitle { font-family: var(--font-display, 'Fraunces', serif); font-size: 22px; font-weight: 600; color: #f7f2e8; line-height: 1.1; }
    .abj-ph-fsub { font-family: var(--font-mono, monospace); font-size: 11px; color: rgba(247, 242, 232, 0.74); margin-top: 4px; }
    .abj-ph-fbrand { text-align: right; font-family: var(--font-mono, monospace); font-size: 10px; letter-spacing: 0.14em; text-transform: uppercase; color: #ffb84d; }
    .abj-ph-panel {
      position: fixed; top: 72px; right: 18px; z-index: 65; width: 304px; max-height: calc(100vh - 150px);
      overflow-y: auto; border-radius: 16px; padding: 13px;
      background: rgba(9, 13, 24, 0.88); backdrop-filter: blur(24px) saturate(1.5);
      border: 1px solid rgba(255, 255, 255, 0.15); box-shadow: 0 22px 54px rgba(0, 0, 0, 0.62);
      color: var(--txt, #f7f2e8); font-family: var(--font-ui, 'Sora', system-ui, sans-serif);
      display: flex; flex-direction: column; gap: 11px; pointer-events: auto;
    }
    .abj-ph-head { display: flex; align-items: center; justify-content: space-between; }
    .abj-ph-title { font-family: var(--font-display, 'Fraunces', serif); font-size: 15px; font-weight: 600; }
    .abj-ph-sl { display: flex; flex-direction: column; gap: 4px; }
    .abj-ph-sltop { display: flex; justify-content: space-between; font-size: 11px; color: var(--txt-dim, rgba(247, 242, 232, 0.78)); }
    .abj-ph-sltop b { font-family: var(--font-mono, monospace); color: #ffb84d; }
    .abj-ph-range { width: 100%; accent-color: #ff8a1f; cursor: pointer; }
    .abj-ph-bms { display: flex; flex-direction: column; gap: 5px; max-height: 120px; overflow-y: auto; }
    .abj-ph-bm {
      display: flex; align-items: center; justify-content: space-between; gap: 6px;
      padding: 5px 8px; border-radius: 8px; background: rgba(255, 255, 255, 0.04); border: 1px solid rgba(255, 255, 255, 0.08);
      font-size: 11px;
    }
    .abj-ph-bm-go { background: none; border: none; color: #f7f2e8; font-family: inherit; font-size: 11px; font-weight: 500; cursor: pointer; text-align: left; flex: 1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .abj-ph-bm-go:hover { color: #ffb84d; }
    .abj-ph-bm-del { background: none; border: none; color: rgba(247, 242, 232, 0.5); cursor: pointer; font-size: 12px; padding: 0 3px; }
    .abj-ph-bm-del:hover { color: #ff5e57; }

    /* ===== Measure Bar (#measure-bar) ===== */
    .abj-ms-pill {
      position: fixed; top: 68px; left: 50%; transform: translateX(-50%); z-index: 62;
      display: flex; align-items: center; gap: 12px; flex-wrap: wrap; justify-content: center;
      padding: 9px 14px; border-radius: 999px;
      background: rgba(9, 14, 26, 0.88); backdrop-filter: blur(22px) saturate(1.4);
      border: 1px solid rgba(31, 200, 169, 0.45);
      box-shadow: 0 16px 40px rgba(0, 0, 0, 0.52);
      color: var(--txt, #f7f2e8); font-family: var(--font-ui, 'Sora', system-ui, sans-serif);
      pointer-events: auto;
    }
    .abj-ms-stat { display: flex; align-items: baseline; gap: 5px; font-size: 11px; color: var(--txt-dim, rgba(247, 242, 232, 0.72)); }
    .abj-ms-stat b { font-family: var(--font-mono, monospace); font-size: 13px; color: #1fc8a9; }
    .abj-ms-sep { width: 1px; height: 18px; background: rgba(255, 255, 255, 0.14); }

    /* ===== Spatial Quiz (#mod-quiz) ===== */
    .abj-qz-banner {
      padding: 13px; border-radius: 13px;
      background: linear-gradient(135deg, rgba(255, 138, 31, 0.2), rgba(31, 200, 169, 0.14));
      border: 1px solid rgba(255, 184, 77, 0.35);
    }
    .abj-qz-h { font-family: var(--font-display, 'Fraunces', serif); font-size: 17px; font-weight: 600; margin-bottom: 4px; }
    .abj-qz-p { font-size: 11.5px; color: var(--txt-dim, rgba(247, 242, 232, 0.8)); line-height: 1.45; }
    .abj-qz-hud { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; }
    .abj-qz-box { padding: 7px 8px; border-radius: 9px; background: rgba(7, 12, 22, 0.62); border: 1px solid rgba(255, 255, 255, 0.08); text-align: center; }
    .abj-qz-box b { display: block; font-family: var(--font-mono, monospace); font-size: 14px; color: #ffb84d; }
    .abj-qz-box span { font-size: 9.5px; color: var(--mut, rgba(247, 242, 232, 0.56)); text-transform: uppercase; }
    .abj-qz-prog { height: 5px; border-radius: 99px; background: rgba(255, 255, 255, 0.08); overflow: hidden; }
    .abj-qz-prog > i { display: block; height: 100%; background: linear-gradient(90deg, #ff8a1f, #1fc8a9); transition: width 0.35s ease; }
    .abj-qz-q { font-size: 12.5px; line-height: 1.48; font-weight: 500; color: #fff; }
    .abj-qz-opts { display: flex; flex-direction: column; gap: 6px; }
    .abj-qz-opt {
      width: 100%; padding: 9px 11px; border-radius: 10px; text-align: left;
      border: 1px solid rgba(255, 255, 255, 0.12); background: rgba(7, 12, 22, 0.62);
      color: var(--txt, #f7f2e8); font-family: inherit; font-size: 12px; font-weight: 500; cursor: pointer;
      transition: all 0.16s ease;
    }
    .abj-qz-opt:hover:not(:disabled) { border-color: rgba(255, 138, 31, 0.55); background: rgba(255, 138, 31, 0.14); }
    .abj-qz-opt.ok { border-color: #1fc8a9; background: rgba(31, 200, 169, 0.24); color: #d8fff6; }
    .abj-qz-opt.ko { border-color: #ff5e57; background: rgba(255, 94, 87, 0.22); color: #ffd4d2; }
    .abj-qz-fb {
      padding: 9px 10px; border-radius: 10px; font-size: 11.5px; line-height: 1.45;
      background: rgba(31, 200, 169, 0.12); border: 1px solid rgba(31, 200, 169, 0.36); color: #dffef7;
    }
    .abj-qz-fb.ko { background: rgba(255, 94, 87, 0.12); border-color: rgba(255, 94, 87, 0.4); color: #ffe0de; }
    .abj-qz-rank {
      text-align: center; padding: 14px 12px; border-radius: 13px;
      background: linear-gradient(135deg, rgba(255, 138, 31, 0.2), rgba(86, 204, 242, 0.14));
      border: 1px solid rgba(255, 184, 77, 0.45);
    }
    .abj-qz-badge { font-size: 30px; line-height: 1.1; }
    .abj-qz-rname { font-family: var(--font-display, 'Fraunces', serif); font-size: 19px; font-weight: 600; color: #ffb84d; margin: 4px 0; }

    /* ===== Shortcuts Modal (#shortcuts-modal) ===== */
    .abj-sc-wrap {
      position: fixed; inset: 0; z-index: 125; display: flex; align-items: center; justify-content: center;
      padding: 20px; background: rgba(4, 7, 14, 0.68); backdrop-filter: blur(8px);
    }
    .abj-sc-box {
      width: 100%; max-width: 600px; border-radius: 18px; padding: 18px 20px;
      background: rgba(10, 15, 28, 0.95); border: 1px solid rgba(255, 255, 255, 0.16);
      box-shadow: 0 28px 70px rgba(0, 0, 0, 0.72); color: var(--txt, #f7f2e8);
      font-family: var(--font-ui, 'Sora', system-ui, sans-serif);
    }
    .abj-sc-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; margin-top: 14px; }
    @media (max-width: 580px) { .abj-sc-grid { grid-template-columns: 1fr; } }
    .abj-sc-col { display: flex; flex-direction: column; gap: 7px; }
    .abj-sc-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 11.5px; color: var(--txt-dim, rgba(247, 242, 232, 0.82)); }
    .abj-sc-row kbd {
      padding: 2px 7px; border-radius: 6px; border: 1px solid rgba(255, 255, 255, 0.2);
      background: rgba(255, 255, 255, 0.08); font-family: var(--font-mono, monospace);
      font-size: 10px; font-weight: 600; color: #ffb84d; white-space: nowrap;
    }

    /* ===== Toasts (#toast-root) ===== */
    .abj-toast-stack {
      position: fixed; bottom: 136px; left: 50%; transform: translateX(-50%); z-index: 140;
      display: flex; flex-direction: column; align-items: center; gap: 7px; pointer-events: none;
    }
    .abj-toast {
      display: flex; align-items: center; gap: 8px; padding: 9px 14px; border-radius: 999px;
      background: rgba(9, 14, 26, 0.92); backdrop-filter: blur(18px);
      border: 1px solid rgba(255, 255, 255, 0.14); border-left: 3px solid #56ccf2;
      box-shadow: 0 12px 32px rgba(0, 0, 0, 0.55); color: #f7f2e8;
      font-family: var(--font-ui, 'Sora', system-ui, sans-serif); font-size: 12px; font-weight: 500;
      animation: abjToastIn 0.22s cubic-bezier(0.22, 1, 0.36, 1);
    }
    .abj-toast.success { border-left-color: #1fc8a9; }
    .abj-toast.warn { border-left-color: #ff8a1f; }
    .abj-toast.error { border-left-color: #ff5e57; }
    .abj-toast.out { opacity: 0; transform: translateY(6px); transition: all 0.22s ease; }
    @keyframes abjToastIn { from { opacity: 0; transform: translateY(10px) scale(0.96); } to { opacity: 1; transform: none; } }
  `;
  document.head.appendChild(st);
}

const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

function fmtGPS(lat, lon) {
  return `${Math.abs(lat).toFixed(4)}° ${lat >= 0 ? 'N' : 'S'}, ${Math.abs(lon).toFixed(4)}° ${lon >= 0 ? 'E' : 'W'}`;
}

function fmtHour(h) {
  const hh = Math.floor(((h % 24) + 24) % 24);
  const mm = Math.floor(((((h % 24) + 24) % 24) - hh) * 60);
  return `${String(hh).padStart(2, '0')}h${String(mm).padStart(2, '0')}`;
}

let _toastRootEl = null;

export function showToast(msg, type = 'info', duration = 2800) {
  if (typeof document === 'undefined') return;
  ensureStyles();
  if (!_toastRootEl || !document.body.contains(_toastRootEl)) {
    _toastRootEl = document.getElementById('toast-root');
    if (!_toastRootEl) {
      _toastRootEl = document.createElement('div');
      _toastRootEl.id = 'toast-root';
      document.body.appendChild(_toastRootEl);
    }
    _toastRootEl.classList.add('abj-toast-stack');
  }
  const icons = { info: '✦', success: '✓', warn: '⚠', error: '✕' };
  const el = document.createElement('div');
  el.className = `abj-toast ${type}`;
  el.innerHTML = `<span>${icons[type] || '✦'}</span><span>${msg}</span>`;
  _toastRootEl.appendChild(el);
  while (_toastRootEl.children.length > 4) _toastRootEl.firstChild.remove();
  setTimeout(() => {
    el.classList.add('out');
    setTimeout(() => el.remove(), 240);
  }, duration);
}

const FALLBACK_QUIZ = [
  { placeId: 'tour-f', q: "Dessinée par Pierre Fakhoury, cette tour de 421 m et 75 niveaux devient la plus haute d'Afrique. Laquelle ?", options: ['Tour F', 'Tour Postel 2001', 'Immeuble CCIA', 'Tour BCEAO'], answer: 'Tour F', fact: "La Tour F est la 6e tour de la Cité administrative au Plateau." },
  { placeId: 'pont-ado', q: "Inauguré le 12 août 2023, ce pont à haubans relie Cocody au Plateau par-dessus la baie de Cocody :", options: ['Pont Alassane-Ouattara', 'Pont Henri-Konan-Bédié', 'Pont Général-de-Gaulle', '4e Pont'], answer: 'Pont Alassane-Ouattara', fact: "Son pylône culmine à 112 m et s'illumine la nuit." },
  { placeId: 'cathedrale', q: "Œuvre d'Aldo Spirito consacrée en 1985, sa tour-croix retient une grande nef triangulaire par 7 câbles :", options: ['Cathédrale Saint-Paul', 'Mosquée du Plateau', 'La Pyramide', 'Palais de la Culture'], answer: 'Cathédrale Saint-Paul', fact: "Elle surplombe la baie de Cocody au cœur du Plateau." },
  { placeId: 'ebimpe', q: "Ce stade olympique de 60 000 places à Anyama a accueilli la finale victorieuse des Éléphants à la CAN 2023 :", options: ["Stade olympique d'Ébimpé", 'Stade Félix-Houphouët-Boigny', 'Palais des Sports', 'Parc des Expositions'], answer: "Stade olympique d'Ébimpé", fact: "Inauguré en 2020 au nord du District Autonome d'Abidjan." },
  { placeId: 'banco', q: "Près de 3 500 hectares de forêt tropicale primaire en pleine ville, réserve d'eau potable d'Abidjan :", options: ['Parc national du Banco', 'Île Boulay', 'Jardin Botanique de Bingerville', 'Baie de Cocody'], answer: 'Parc national du Banco', fact: "Classé parc national en 1953, c'est le poumon vert d'Abidjan." },
  { placeId: 'pyramide', q: "Achevé en 1973 par Rinaldo Olivieri, cet immeuble en gradins est une icône du modernisme africain :", options: ['La Pyramide', 'Hôtel Ivoire', 'Cité administrative', 'Palais présidentiel'], answer: 'La Pyramide', fact: "Culminant à 62 m, La Pyramide est un emblème architectural du Plateau." },
  { placeId: 'vridi', q: "Percé en 1950 sur 2,7 km à travers le cordon littoral, il a fait d'Abidjan un port en eau profonde :", options: ['Canal de Vridi', 'Baie du Banco', 'Lagune Ébrié', 'Baie de Cocody'], answer: 'Canal de Vridi', fact: "Élargi en 2019, il relie directement la lagune Ébrié à l'Atlantique." },
  { placeId: 'ivoire', q: "Palace mythique de Cocody ouvert en 1963 dont la tour de 84 m domine la lagune face au Plateau :", options: ['Hôtel Ivoire', 'Immeuble CCIA', 'Tour F', 'Palais de la Culture'], answer: 'Hôtel Ivoire', fact: "Exploité par Sofitel, son palais des congrès borde la baie." },
];

const WEATHER_CMDS = [
  { id: 'sun', name: 'Météo · Soleil Tropical', sub: 'Ciel bleu vif & lagune émeraude', icon: '☀️' },
  { id: 'golden', name: 'Météo · Heure Dorée Cinéma', sub: 'Lumière ambrée chaude & bloom', icon: '✨' },
  { id: 'harmattan', name: "Météo · Brume d'Harmattan", sub: 'Brume ocre saharienne authentique', icon: '🌫️' },
  { id: 'storm', name: 'Météo · Orage Tropical', sub: 'Pluie 3D, éclairs & reflets humides', icon: '⛈️' },
  { id: 'clear_night', name: 'Météo · Nuit Étoilée', sub: 'Ciel clair, étoiles & lueurs lagune', icon: '🌙' },
];

const OVERLAY_CMDS = [
  { id: 'standard', name: 'Couche · Standard Photoréaliste', sub: 'Rendu naturel d’Abidjan', icon: '🗺️' },
  { id: 'density', name: 'Couche · Densité Urbaine', sub: 'Heatmap des 363 000+ bâtiments OSM', icon: '🔥' },
  { id: 'height', name: 'Couche · Hauteur des Bâtiments', sub: 'Code couleur altimétrique 3D', icon: '🏙️' },
  { id: 'green', name: 'Couche · Poumon Vert & Eau', sub: 'Parc du Banco, parcs & lagune', icon: '🌿' },
  { id: 'metro', name: 'Couche · Métro Ligne 1 (2030)', sub: 'Corridor 37 km & 18 stations', icon: '🚇' },
  { id: 'night', name: 'Couche · Lueurs Nocturnes', sub: 'Axes illuminés & skyline', icon: '✨' },
];

const BM_STORAGE_KEY = 'abj3d_bookmarks_v2';

function resolveEl(ref, fallbackSel) {
  if (ref && typeof ref === 'object' && ref.nodeType === 1) return ref;
  if (typeof ref === 'string') return document.querySelector(ref);
  return fallbackSel ? document.querySelector(fallbackSel) : null;
}

export function initFeatures(containers = {}, app = APP) {
  ensureStyles();

  const elRoute = resolveEl(containers.route, '#mod-route');
  const elQuiz = resolveEl(containers.quiz, '#mod-quiz');
  const elPalette = resolveEl(containers.cmdPalette || containers.palette, '#cmd-palette');
  const elPhoto = resolveEl(containers.photoStudio || containers.photo, '#photo-studio');
  const elMeasure = resolveEl(containers.measureBar || containers.measure, '#measure-bar');
  const elShortcuts = resolveEl(containers.shortcutsModal || containers.shortcuts, '#shortcuts-modal');
  _toastRootEl = resolveEl(containers.toastRoot, '#toast-root') || _toastRootEl;

  const getPlaces = () => app?.data?.PLACES || [];
  const getCats = () => app?.data?.CATS || {};
  const getCommunes = () => app?.data?.COMMUNES_DATA || [];
  const getMetroStations = () => app?.data?.METRO_STATIONS || [];
  const getTours = () => app?.data?.TOURS || [];
  const getEras = () => app?.data?.ERAS || [
    { year: 1960, label: '1960 · Indépendance', desc: 'Abidjan naissante et premier pont FHB' },
    { year: 1990, label: '1990 · Métropole', desc: 'Plateau moderne, Cathédrale Saint-Paul & Pyramide' },
    { year: 2026, label: "2026 · Aujourd'hui", desc: 'Pont ADO, 4e Pont, Stade Ébimpé & Tour F' },
    { year: 2030, label: '2030 · Grand Abidjan', desc: 'Métro Ligne 1, Marina Cocody & Cité Financière' },
  ];

  // =========================================================================
  // 1. 3D MULTIMODAL ROUTE PLANNER (#mod-route)
  // =========================================================================
  const routeState = {
    origin: null,       // { label, lat, lon, placeId? }
    destination: null,
    pickMode: null,     // 'origin' | 'destination' | null
    activeRoute: null,
  };

  function placeToEndpoint(p) {
    if (!p) return null;
    if (typeof p === 'string') {
      const found = getPlaces().find(x => x.id === p);
      if (found) return { label: found.n, lat: found.lat, lon: found.lon, placeId: found.id };
      return null;
    }
    if (typeof p.lat === 'number' && typeof p.lon === 'number') {
      return {
        label: p.n || p.name || p.label || fmtGPS(p.lat, p.lon),
        lat: p.lat,
        lon: p.lon,
        placeId: p.id || null,
      };
    }
    return null;
  }

  let routeUI = null;
  if (elRoute) {
    elRoute.innerHTML = `
      <div class="abj-f-stack">
        <div class="abj-f-card">
          <div class="abj-f-row" style="justify-content:space-between">
            <span class="abj-f-lbl">Itinéraire Multimodal 3D</span>
            <button type="button" class="abj-f-btn sm" data-rt="swap" title="Inverser départ et arrivée">⇅ Inverser</button>
          </div>

          <div class="abj-rt-field">
            <div class="abj-rt-input-wrap">
              <span class="abj-rt-dot a"></span>
              <input type="text" class="abj-rt-inp" data-rt="origInp" placeholder="Départ (ex. Aéroport FHB, Yopougon…)" autocomplete="off" />
              <button type="button" class="abj-f-btn sm" data-rt="pickOrig" title="Choisir le départ sur la carte 3D">📍</button>
            </div>
            <div class="abj-rt-dd" data-rt="origDd" hidden></div>
          </div>

          <div class="abj-rt-field">
            <div class="abj-rt-input-wrap">
              <span class="abj-rt-dot b"></span>
              <input type="text" class="abj-rt-inp" data-rt="destInp" placeholder="Arrivée (ex. Le Plateau, Stade d'Ébimpé…)" autocomplete="off" />
              <button type="button" class="abj-f-btn sm" data-rt="pickDest" title="Choisir l'arrivée sur la carte 3D">📍</button>
            </div>
            <div class="abj-rt-dd" data-rt="destDd" hidden></div>
          </div>

          <div class="abj-rt-pick-banner" data-rt="pickBanner" hidden>
            <span data-rt="pickMsg">Cliquez sur la carte 3D…</span>
            <button type="button" class="abj-f-btn sm" data-rt="pickCancel">Annuler</button>
          </div>

          <div class="abj-f-row">
            <button type="button" class="abj-f-btn primary" style="flex:1" data-rt="go">🧭 Calculer le trajet 3D</button>
            <button type="button" class="abj-f-btn" data-rt="clear" title="Effacer l'itinéraire">✕</button>
          </div>
        </div>

        <div class="abj-f-card">
          <span class="abj-f-lbl">Trajets populaires</span>
          <div class="abj-rt-presets" data-rt="presets">
            <button type="button" class="abj-rt-chip" data-from="aeroport" data-to="plateau">✈️ Aéroport FHB → Plateau</button>
            <button type="button" class="abj-rt-chip" data-from="yopougon" data-to="cocody">🌉 Yopougon → Cocody</button>
            <button type="button" class="abj-rt-chip" data-from="treichville" data-to="ebimpe">🏟️ Treichville → Ébimpé</button>
            <button type="button" class="abj-rt-chip" data-from="anyama" data-to="portbouet">🚇 Anyama → Port-Bouët</button>
          </div>
        </div>

        <div class="abj-f-card" data-rt="resultCard" hidden>
          <span class="abj-f-lbl">Comparatif Multimodal en direct</span>
          <div class="abj-rt-summary">
            <div>
              <div class="abj-rt-dist" data-rt="dist">— km</div>
              <div style="font-size:10px;color:var(--mut,rgba(247,242,232,0.58))" data-rt="bridges">Réseau OSM réel A*</div>
            </div>
            <div class="abj-rt-meta" data-rt="trafficMeta">Trafic live</div>
          </div>
          <div class="abj-rt-etas" data-rt="etas"></div>
          <div class="abj-f-row">
            <button type="button" class="abj-f-btn teal" style="flex:1" data-rt="fly">🚁 Survoler le trajet 3D</button>
            <button type="button" class="abj-f-btn sm" data-rt="frame" title="Vue d'ensemble du trajet">⌖</button>
          </div>
        </div>
      </div>
    `;

    const origInp = elRoute.querySelector('[data-rt="origInp"]');
    const destInp = elRoute.querySelector('[data-rt="destInp"]');
    const origDd = elRoute.querySelector('[data-rt="origDd"]');
    const destDd = elRoute.querySelector('[data-rt="destDd"]');
    const pickOrig = elRoute.querySelector('[data-rt="pickOrig"]');
    const pickDest = elRoute.querySelector('[data-rt="pickDest"]');
    const pickBanner = elRoute.querySelector('[data-rt="pickBanner"]');
    const pickMsg = elRoute.querySelector('[data-rt="pickMsg"]');
    const resultCard = elRoute.querySelector('[data-rt="resultCard"]');
    const distEl = elRoute.querySelector('[data-rt="dist"]');
    const bridgesEl = elRoute.querySelector('[data-rt="bridges"]');
    const trafficMetaEl = elRoute.querySelector('[data-rt="trafficMeta"]');
    const etasEl = elRoute.querySelector('[data-rt="etas"]');

    function populateDropdown(dd, query, which) {
      const q = norm(query);
      const cats = getCats();
      const matches = getPlaces()
        .filter(p => !q || norm(p.n).includes(q) || norm(p.commune || '').includes(q) || norm(p.c).includes(q))
        .slice(0, 14);
      if (!matches.length) {
        dd.innerHTML = `<div style="padding:8px;font-size:11px;opacity:.6">Aucun lieu trouvé — utilisez 📍 pour choisir sur la carte.</div>`;
      } else {
        dd.innerHTML = matches.map(p => `
          <button type="button" class="abj-rt-opt" data-pid="${p.id}" data-which="${which}">
            <span>${cats[p.c]?.i || '📍'} ${p.n}</span>
            <small>${p.commune || cats[p.c]?.n || ''}</small>
          </button>
        `).join('');
      }
      dd.hidden = false;
    }

    function wireCombo(inp, dd, which) {
      inp.addEventListener('focus', () => populateDropdown(dd, inp.value, which));
      inp.addEventListener('input', () => populateDropdown(dd, inp.value, which));
      inp.addEventListener('blur', () => setTimeout(() => { dd.hidden = true; }, 160));
      dd.addEventListener('pointerdown', e => {
        const opt = e.target.closest('[data-pid]');
        if (!opt) return;
        e.preventDefault();
        const ep = placeToEndpoint(opt.dataset.pid);
        if (which === 'origin') setRouteOrigin(ep, false);
        else setRouteDestination(ep, false);
        dd.hidden = true;
      });
    }
    wireCombo(origInp, origDd, 'origin');
    wireCombo(destInp, destDd, 'destination');

    function setPickMode(which) {
      routeState.pickMode = which;
      pickOrig.classList.toggle('active', which === 'origin');
      pickDest.classList.toggle('active', which === 'destination');
      pickBanner.hidden = !which;
      if (which) {
        pickMsg.textContent = which === 'origin'
          ? 'Cliquez sur la ville 3D pour placer le Départ (A)'
          : "Cliquez sur la ville 3D pour placer l'Arrivée (B)";
        app?.actions?.setMapPickMode?.(`route-${which}`, pickInfo => handleRoutePick(pickInfo));
        showToast(pickMsg.textContent, 'info', 2600);
      } else {
        app?.actions?.setMapPickMode?.(null, null);
      }
    }

    function handleRoutePick(pickInfo) {
      if (!routeState.pickMode || !pickInfo) return false;
      const lat = pickInfo.lat ?? vecToLatLon(pickInfo.point).lat;
      const lon = pickInfo.lon ?? vecToLatLon(pickInfo.point).lon;
      const lbl = pickInfo.communeName
        ? `${pickInfo.communeName} (${lat.toFixed(3)}°, ${lon.toFixed(3)}°)`
        : fmtGPS(lat, lon);
      const ep = { label: lbl, lat, lon };
      const which = routeState.pickMode;
      setPickMode(null);
      if (which === 'origin') setRouteOrigin(ep, !!routeState.destination);
      else setRouteDestination(ep, !!routeState.origin);
      return true;
    }

    function computeAndRender() {
      if (!routeState.origin || !routeState.destination) {
        showToast('Choisissez un départ et une arrivée pour calculer le trajet.', 'warn');
        return null;
      }
      const sim = app?.sim || APP.sim;
      if (!sim?.computeRoute) {
        showToast('Module itinéraire en cours de chargement…', 'warn');
        return null;
      }
      const rt = sim.computeRoute(routeState.origin, routeState.destination);
      if (!rt) {
        showToast("Impossible de calculer l'itinéraire entre ces deux points.", 'error');
        return null;
      }
      routeState.activeRoute = rt;
      resultCard.hidden = false;
      distEl.textContent = `${Number(rt.distanceKm || 0).toFixed(1)} km`;
      bridgesEl.textContent = rt.bridgeCount > 0
        ? `${rt.bridgeCount} pont${rt.bridgeCount > 1 ? 's' : ''} · A* OSM réel`
        : (rt.crossesLagoon ? 'Traversée lagunaire · A* OSM' : 'Tracé routier OSM réel');
      trafficMetaEl.innerHTML = `<strong>${rt.trafficLabel || 'Trafic live'}</strong><br/>Congestion ${rt.congestionPct ?? 45}%`;

      const times = [rt.carMin, rt.ferryMin, rt.metroMin].filter(v => typeof v === 'number' && v > 0);
      const bestMin = times.length ? Math.min(...times) : rt.carMin;

      etasEl.innerHTML = `
        <div class="abj-rt-eta${rt.carMin === bestMin ? ' best' : ''}">
          <span class="abj-rt-eta-ic">🚗</span>
          <span class="abj-rt-eta-m">${rt.carMin} min</span>
          <span class="abj-rt-eta-l">Voiture (live)</span>
        </div>
        <div class="abj-rt-eta${rt.ferryMin ? (rt.ferryMin === bestMin ? ' best' : '') : ' dim'}">
          <span class="abj-rt-eta-ic">⛴️</span>
          <span class="abj-rt-eta-m">${rt.ferryMin ? `${rt.ferryMin} min` : '—'}</span>
          <span class="abj-rt-eta-l">${rt.ferryMin ? 'Bateau-bus' : 'Hors lagune'}</span>
        </div>
        <div class="abj-rt-eta${rt.metroMin ? (rt.metroMin === bestMin ? ' best' : '') : ' dim'}">
          <span class="abj-rt-eta-ic">🚇</span>
          <span class="abj-rt-eta-m">${rt.metroMin ? `${rt.metroMin} min` : '—'}</span>
          <span class="abj-rt-eta-l">${rt.metroMin ? 'Métro L1' : 'Hors axe L1'}</span>
        </div>
      `;

      frameActiveRoute(rt);
      showToast(`Itinéraire 3D calculé : ${rt.distanceKm} km (${rt.carMin} min en voiture)`, 'success');
      return rt;
    }

    function frameActiveRoute(rt) {
      const camCtrl = app?.camCtrl || APP.camCtrl;
      if (!rt || !camCtrl?.flyTo) return;
      const midLat = (rt.from.lat + rt.to.lat) * 0.5;
      const midLon = (rt.from.lon + rt.to.lon) * 0.5;
      const spanM = geoDistanceM(rt.from.lat, rt.from.lon, rt.to.lat, rt.to.lon);
      const r = clamp((spanM * 0.145) + 180, 260, 2200);
      camCtrl.flyTo({ target: LL(midLat, midLon, 0), r, theta: 0.32, phi: 0.96 }, 1.9);
    }

    pickOrig.addEventListener('click', () => setPickMode(routeState.pickMode === 'origin' ? null : 'origin'));
    pickDest.addEventListener('click', () => setPickMode(routeState.pickMode === 'destination' ? null : 'destination'));
    elRoute.querySelector('[data-rt="pickCancel"]').addEventListener('click', () => setPickMode(null));
    elRoute.querySelector('[data-rt="swap"]').addEventListener('click', () => {
      const tmp = routeState.origin;
      routeState.origin = routeState.destination;
      routeState.destination = tmp;
      origInp.value = routeState.origin?.label || '';
      destInp.value = routeState.destination?.label || '';
      if (routeState.origin && routeState.destination) computeAndRender();
    });
    elRoute.querySelector('[data-rt="go"]').addEventListener('click', computeAndRender);
    elRoute.querySelector('[data-rt="clear"]').addEventListener('click', () => {
      setPickMode(null);
      routeState.activeRoute = null;
      resultCard.hidden = true;
      (app?.sim || APP.sim)?.clearRoute?.();
      (app?.camCtrl || APP.camCtrl)?.stopFollow?.();
      showToast('Itinéraire effacé.', 'info');
    });
    elRoute.querySelector('[data-rt="fly"]').addEventListener('click', () => {
      if (!routeState.activeRoute?.curve) return;
      const camCtrl = app?.camCtrl || APP.camCtrl;
      if (camCtrl?.followRoute) {
        camCtrl.followRoute(routeState.activeRoute.curve);
        showToast('Survol 3D du trajet lancé ! Appuyez sur Échap pour quitter.', 'success', 3200);
      }
    });
    elRoute.querySelector('[data-rt="frame"]').addEventListener('click', () => frameActiveRoute(routeState.activeRoute));
    elRoute.querySelector('[data-rt="presets"]').addEventListener('click', e => {
      const chip = e.target.closest('[data-from]');
      if (!chip) return;
      const fromEp = placeToEndpoint(chip.dataset.from);
      const toEp = placeToEndpoint(chip.dataset.to);
      if (fromEp && toEp) {
        setRouteOrigin(fromEp, false);
        setRouteDestination(toEp, true);
      }
    });

    routeUI = { origInp, destInp, computeAndRender, handleRoutePick, setPickMode };
  }

  function setRouteOrigin(placeOrPoint, autoCompute = false) {
    const ep = placeToEndpoint(placeOrPoint);
    if (!ep) return;
    routeState.origin = ep;
    if (routeUI) routeUI.origInp.value = ep.label;
    if (autoCompute && routeState.destination) routeUI?.computeAndRender();
  }

  function setRouteDestination(placeOrPoint, autoCompute = true) {
    const ep = placeToEndpoint(placeOrPoint);
    if (!ep) return;
    routeState.destination = ep;
    if (routeUI) routeUI.destInp.value = ep.label;
    if (!routeState.origin) {
      // Départ par défaut pertinent (Le Plateau, ou Aéroport si destination = Plateau)
      const defId = ep.placeId === 'plateau' ? 'aeroport' : 'plateau';
      const defEp = placeToEndpoint(defId);
      if (defEp) {
        routeState.origin = defEp;
        if (routeUI) routeUI.origInp.value = defEp.label;
      }
    }
    if (autoCompute && routeState.origin) routeUI?.computeAndRender();
  }

  // =========================================================================
  // 2. SPOTLIGHT COMMAND PALETTE (#cmd-palette, Ctrl+K / /)
  // =========================================================================
  const palState = { open: false, activeIdx: 0, items: [] };
  let palInp = null;
  let palList = null;

  function buildPaletteIndex() {
    const all = [];
    const cats = getCats();

    // Lieux (70+)
    for (const p of getPlaces()) {
      const cat = cats[p.c] || { n: p.c, i: '📍' };
      all.push({
        group: 'Lieux & Monuments',
        icon: cat.i || '📍',
        name: p.n,
        sub: [p.commune, cat.n, p.heightM ? `${p.heightM} m` : ''].filter(Boolean).join(' · '),
        tag: cat.n,
        search: norm(`${p.n} ${p.commune || ''} ${cat.n} ${(p.tags || []).join(' ')} ${p.d || ''}`),
        run: () => app?.actions?.selectPlace?.(p, true),
      });
    }

    // 13 Communes
    for (const c of getCommunes()) {
      all.push({
        group: 'Communes (13)',
        icon: '🏘️',
        name: c.name,
        sub: `${c.nickname || 'Commune'} · ${Math.round(c.pop || 0).toLocaleString('fr-FR')} hab.`,
        tag: 'Commune',
        search: norm(`${c.name} ${c.nickname || ''} commune`),
        run: () => {
          (app?.world || APP.world)?.highlightCommune?.(c.name);
          app?.actions?.selectPlace?.(c.id, true);
        },
      });
    }

    // 18 Stations Métro L1
    for (const st of getMetroStations()) {
      all.push({
        group: 'Métro Ligne 1 (18 stations)',
        icon: '🚇',
        name: `Station ${st.n || st.name}`,
        sub: `${st.commune || 'Abidjan'} · PK ${st.km ?? '—'} km${st.elevated ? ' · Viaduc' : ''}`,
        tag: 'Métro L1',
        search: norm(`metro station ${st.n || st.name} ${st.commune || ''} ligne 1`),
        run: () => {
          (app?.landmarks || APP.landmarks)?.setMetroVisible?.(true);
          (app?.camCtrl || APP.camCtrl)?.flyTo?.({ target: LL(st.lat, st.lon, 15), r: 160, theta: 0.4, phi: 1.02 }, 1.8);
          showToast(`Station Métro L1 : ${st.n || st.name}`, 'info');
        },
      });
    }

    // 5 Visites guidées
    for (const t of getTours()) {
      all.push({
        group: 'Visites Guidées',
        icon: t.icon || '🎬',
        name: t.name,
        sub: `${t.subtitle || 'Parcours thématique'} · ${t.stops?.length || 0} étapes`,
        tag: 'Visite',
        search: norm(`visite tour ${t.name} ${t.subtitle || ''}`),
        run: () => app?.actions?.startTour?.(t.id),
      });
    }

    // Météo (5)
    for (const w of WEATHER_CMDS) {
      all.push({
        group: 'Météo & Atmosphère',
        icon: w.icon,
        name: w.name,
        sub: w.sub,
        tag: 'Météo',
        search: norm(`meteo climat ${w.name} ${w.sub} ${w.id}`),
        run: () => app?.actions?.setWeather?.(w.id),
      });
    }

    // Époques (4)
    for (const era of getEras()) {
      all.push({
        group: 'Voyage dans le temps',
        icon: '⏳',
        name: era.label,
        sub: era.desc || `Abidjan en ${era.year}`,
        tag: String(era.year),
        search: norm(`epoque annee ${era.year} ${era.label} ${era.desc || ''}`),
        run: () => app?.actions?.setEra?.(era.year),
      });
    }

    // Couches thématiques (6)
    const liveTotal = (app?.world?.stats || APP.world?.stats)?.totalBuildings;
    for (const ov of OVERLAY_CMDS) {
      const sub = ov.id === 'density' && liveTotal
        ? `Heatmap des ${Math.round(liveTotal).toLocaleString('fr-FR')} bâtiments OSM`
        : ov.sub;
      all.push({
        group: 'Couches Thématiques',
        icon: ov.icon,
        name: ov.name,
        sub,
        tag: 'Calque',
        search: norm(`couche calque overlay ${ov.name} ${sub}`),
        run: () => app?.actions?.setOverlay?.(ov.id),
      });
    }

    // Modes Caméra & Outils
    const tools = [
      { icon: '🌐', name: 'Caméra · Mode Orbite', sub: 'Navigation carte 3D classique', tag: 'Caméra', run: () => app?.actions?.setMode?.('orbit') },
      { icon: '🛸', name: 'Caméra · Mode Drone FPV', sub: 'Vol libre WASD / ZQSD au-dessus de la ville', tag: 'Caméra', run: () => app?.actions?.setMode?.('drone') },
      { icon: '🚶', name: 'Caméra · Niveau Rue', sub: 'Immersion piéton au pied des tours', tag: 'Caméra', run: () => app?.actions?.setMode?.('street') },
      { icon: '📸', name: 'Ouvrir Photo Studio', sub: 'Grilles de composition, FOV, export Carte Postale PNG', tag: 'Outil', run: () => togglePhotoStudio(true) },
      { icon: '📏', name: 'Mesurer Distance & Surface 3D', sub: 'Tracez des points pour calculer m, km et hectares', tag: 'Outil', run: () => toggleMeasure(true) },
      { icon: '🧭', name: 'Planificateur d’Itinéraire 3D', sub: 'Voiture, Bateau-bus & Métro L1 en direct', tag: 'Outil', run: () => app?.actions?.openDrawer?.('route') },
      { icon: '📊', name: 'Observatoire & Comparateur 13 Communes', sub: 'Statistiques OSM, trafic & palmarès skyline', tag: 'Outil', run: () => app?.actions?.openDrawer?.('analytics') },
      { icon: '🎯', name: 'Lancer Défi Babi (Quiz 3D)', sub: 'Testez votre connaissance d’Abidjan en 3D', tag: 'Jeu', run: () => app?.actions?.openDrawer?.('quiz') },
      { icon: '⌨️', name: 'Raccourcis clavier', sub: 'Afficher le guide des touches (?)', tag: 'Aide', run: () => toggleShortcuts(true) },
      { icon: '🏠', name: 'Vue Accueil · Panorama Abidjan', sub: 'Revenir à la vue panoramique initiale', tag: 'Vue', run: () => (app?.camCtrl || APP.camCtrl)?.goHome?.() },
    ];
    for (const tl of tools) {
      all.push({ group: 'Modes & Outils', ...tl, search: norm(`${tl.name} ${tl.sub} ${tl.tag}`) });
    }
    return all;
  }

  function renderPaletteResults(query) {
    if (!palList) return;
    const all = buildPaletteIndex();
    const q = norm(query).trim();
    let matched;
    if (!q) {
      const picks = ['Tour F', 'Pont Alassane-Ouattara', 'Parc national du Banco', 'Météo · Orage Tropical', '2030 · Grand Abidjan', 'Caméra · Mode Drone FPV', 'Ouvrir Photo Studio', 'Lancer Défi Babi (Quiz 3D)'];
      matched = [];
      for (const name of picks) {
        const found = all.find(x => x.name === name);
        if (found) matched.push(found);
      }
      if (matched.length < 8) matched = all.slice(0, 12);
    } else {
      const tokens = q.split(/\s+/).filter(Boolean);
      const scored = [];
      for (const item of all) {
        let ok = true;
        let score = 0;
        const nName = norm(item.name);
        for (const tok of tokens) {
          if (!item.search.includes(tok)) { ok = false; break; }
          if (nName.startsWith(tok)) score += 30;
          else if (nName.includes(tok)) score += 15;
          else score += 5;
        }
        if (ok) scored.push({ item, score });
      }
      scored.sort((a, b) => b.score - a.score);
      matched = scored.slice(0, 24).map(s => s.item);
    }

    palState.items = matched;
    palState.activeIdx = 0;

    if (!matched.length) {
      palList.innerHTML = `<div style="padding:26px;text-align:center;font-size:12.5px;color:rgba(247,242,232,0.55)">Aucun résultat pour « ${query} »</div>`;
      return;
    }

    let html = '';
    let lastGroup = '';
    matched.forEach((it, idx) => {
      if (it.group !== lastGroup) {
        lastGroup = it.group;
        html += `<div class="abj-pal-grp">${it.group}</div>`;
      }
      html += `
        <button type="button" class="abj-pal-item${idx === 0 ? ' act' : ''}" data-pidx="${idx}">
          <span class="abj-pal-ic">${it.icon}</span>
          <div class="abj-pal-txt">
            <div class="abj-pal-nm">${it.name}</div>
            <div class="abj-pal-sub">${it.sub}</div>
          </div>
          <span class="abj-pal-tag">${it.tag}</span>
        </button>
      `;
    });
    palList.innerHTML = html;
  }

  function updatePaletteHighlight() {
    if (!palList) return;
    palList.querySelectorAll('.abj-pal-item').forEach(el => {
      const active = Number(el.dataset.pidx) === palState.activeIdx;
      el.classList.toggle('act', active);
      if (active) el.scrollIntoView({ block: 'nearest' });
    });
  }

  function executePaletteItem(idx) {
    const it = palState.items[idx];
    if (!it) return;
    closeCmdPalette();
    try { it.run(); } catch (err) { console.error('[palette]', err); }
  }

  if (elPalette) {
    elPalette.hidden = true;
    elPalette.innerHTML = `
      <div class="abj-pal-wrap" data-pal="bg">
        <div class="abj-pal-box" role="dialog" aria-modal="true" aria-label="Palette de commandes Abidjan 3D">
          <div class="abj-pal-top">
            <span style="font-size:15px;opacity:.75">⌘</span>
            <input type="text" class="abj-pal-inp" data-pal="inp" placeholder="Rechercher un lieu, une commune, une station Métro, météo, époque ou outil…" autocomplete="off" />
            <span class="abj-pal-kbd">ESC</span>
          </div>
          <div class="abj-pal-list" data-pal="list"></div>
          <div class="abj-pal-foot">
            <span>↑ ↓ naviguer · ↵ ouvrir · Échap fermer</span>
            <span>Abidjan 3D Spotlight</span>
          </div>
        </div>
      </div>
    `;
    palInp = elPalette.querySelector('[data-pal="inp"]');
    palList = elPalette.querySelector('[data-pal="list"]');

    elPalette.querySelector('[data-pal="bg"]').addEventListener('click', e => {
      if (e.target.dataset.pal === 'bg') closeCmdPalette();
    });
    palInp.addEventListener('input', () => renderPaletteResults(palInp.value));
    palInp.addEventListener('keydown', e => {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (palState.items.length) {
          palState.activeIdx = (palState.activeIdx + 1) % palState.items.length;
          updatePaletteHighlight();
        }
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (palState.items.length) {
          palState.activeIdx = (palState.activeIdx - 1 + palState.items.length) % palState.items.length;
          updatePaletteHighlight();
        }
      } else if (e.key === 'Enter') {
        e.preventDefault();
        executePaletteItem(palState.activeIdx);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        closeCmdPalette();
      }
    });
    palList.addEventListener('click', e => {
      const btn = e.target.closest('[data-pidx]');
      if (btn) executePaletteItem(Number(btn.dataset.pidx));
    });
  }

  function openCmdPalette() {
    if (!elPalette) return;
    palState.open = true;
    elPalette.hidden = false;
    if (palInp) {
      palInp.value = '';
      renderPaletteResults('');
      setTimeout(() => palInp.focus(), 20);
    }
  }

  function closeCmdPalette() {
    if (!elPalette) return;
    palState.open = false;
    elPalette.hidden = true;
  }

  // =========================================================================
  // 3. PHOTO STUDIO & POSTCARD EXPORTER (#photo-studio)
  // =========================================================================
  const photoState = {
    open: false,
    grid: 'thirds', // 'thirds' | 'golden' | 'none'
    postcard: true,
    fov: 42,
    exposure: 1.05,
    bloom: 0.35,
    savedFov: 42,
    savedExp: 1.0,
    savedBloom: 0.35,
  };

  let photoEls = null;

  function loadLocalBookmarks() {
    const camCtrl = app?.camCtrl || APP.camCtrl;
    if (camCtrl?.getBookmarks) return camCtrl.getBookmarks() || [];
    try { return JSON.parse(localStorage.getItem(BM_STORAGE_KEY) || '[]'); } catch { return []; }
  }

  function saveLocalBookmark(name) {
    const camCtrl = app?.camCtrl || APP.camCtrl;
    if (camCtrl?.saveBookmark) return camCtrl.saveBookmark(name);
    const list = loadLocalBookmarks();
    const controls = app?.controls || APP.controls;
    const ll = controls ? vecToLatLon(controls.target) : { lat: 5.3238, lon: -4.02 };
    list.push({ id: `bm_${Date.now()}`, name, lat: ll.lat, lon: ll.lon });
    try { localStorage.setItem(BM_STORAGE_KEY, JSON.stringify(list)); } catch { /* ignore */ }
    return list;
  }

  function deleteLocalBookmark(id) {
    const camCtrl = app?.camCtrl || APP.camCtrl;
    if (camCtrl?.deleteBookmark) return camCtrl.deleteBookmark(id);
    const list = loadLocalBookmarks().filter(b => b.id !== id);
    try { localStorage.setItem(BM_STORAGE_KEY, JSON.stringify(list)); } catch { /* ignore */ }
    return list;
  }

  function renderPhotoGuidesSVG(mode) {
    if (mode === 'none') return '';
    if (mode === 'golden') {
      return `
        <svg viewBox="0 0 1600 900" preserveAspectRatio="none">
          <g stroke="rgba(255, 214, 152, 0.36)" stroke-width="1.2" fill="none">
            <line x1="611" y1="0" x2="611" y2="900"/>
            <line x1="989" y1="0" x2="989" y2="900"/>
            <line x1="0" y1="344" x2="1600" y2="344"/>
            <line x1="0" y1="556" x2="1600" y2="556"/>
            <path d="M 0 900 A 900 900 0 0 1 900 0 A 556 556 0 0 1 1456 556 A 344 344 0 0 1 1112 900 A 212 212 0 0 1 900 688 A 131 131 0 0 1 1031 557" stroke="rgba(255, 184, 77, 0.55)" stroke-width="1.6"/>
          </g>
        </svg>
      `;
    }
    return `
      <svg viewBox="0 0 100 100" preserveAspectRatio="none">
        <g stroke="rgba(255, 255, 255, 0.28)" stroke-width="0.18" fill="none">
          <line x1="33.33" y1="0" x2="33.33" y2="100"/>
          <line x1="66.66" y1="0" x2="66.66" y2="100"/>
          <line x1="0" y1="33.33" x2="100" y2="33.33"/>
          <line x1="0" y1="66.66" x2="100" y2="66.66"/>
        </g>
        <g stroke="rgba(255, 184, 77, 0.72)" stroke-width="0.28">
          <line x1="32.2" y1="33.33" x2="34.46" y2="33.33"/><line x1="33.33" y1="32.2" x2="33.33" y2="34.46"/>
          <line x1="65.53" y1="33.33" x2="67.8" y2="33.33"/><line x1="66.66" y1="32.2" x2="66.66" y2="34.46"/>
          <line x1="32.2" y1="66.66" x2="34.46" y2="66.66"/><line x1="33.33" y1="65.53" x2="33.33" y2="67.8"/>
          <line x1="65.53" y1="66.66" x2="67.8" y2="66.66"/><line x1="66.66" y1="65.53" x2="66.66" y2="67.8"/>
        </g>
      </svg>
    `;
  }

  function syncPostcardMeta() {
    if (!photoEls) return;
    const sel = app?.state?.selected || APP.state.selected;
    const controls = app?.controls || APP.controls;
    const ll = sel ? { lat: sel.lat, lon: sel.lon } : (controls ? vecToLatLon(controls.target) : { lat: 5.3238, lon: -4.02 });
    const h = app?.state?.hour ?? APP.state.hour ?? 16.9;
    const era = app?.state?.era ?? APP.state.era ?? 2026;
    const title = sel?.n || 'Abidjan · Perle des Lagunes';
    photoEls.fTitle.textContent = title;
    photoEls.fSub.textContent = `${fmtGPS(ll.lat, ll.lon)}  ·  ${fmtHour(h)}  ·  Époque ${era}`;
  }

  function applyPhotoOptics() {
    const camera = app?.camera || APP.camera;
    const world = app?.world || APP.world;
    const renderer = app?.renderer || APP.renderer;
    const bloom = app?.bloom || APP.bloom;
    if (camera) {
      camera.fov = photoState.fov;
      camera.updateProjectionMatrix();
    }
    if (world?.setExposure) world.setExposure(photoState.exposure);
    else if (renderer) renderer.toneMappingExposure = photoState.exposure;
    if (world?.setBloomStrength) world.setBloomStrength(photoState.bloom);
    else if (bloom) bloom.strength = photoState.bloom;
  }

  function renderBookmarksList() {
    if (!photoEls) return;
    const bms = loadLocalBookmarks();
    if (!bms.length) {
      photoEls.bms.innerHTML = `<div style="font-size:10.5px;color:rgba(247,242,232,0.48);padding:4px 2px">Aucune vue enregistrée pour le moment.</div>`;
      return;
    }
    photoEls.bms.innerHTML = bms.map(b => `
      <div class="abj-ph-bm">
        <button type="button" class="abj-ph-bm-go" data-bmgo="${b.id}">📍 ${b.name}</button>
        <button type="button" class="abj-ph-bm-del" data-bmdel="${b.id}" title="Supprimer">✕</button>
      </div>
    `).join('');
  }

  async function exportPostcardPNG() {
    const world = app?.world || APP.world;
    const composer = app?.composer || APP.composer;
    const renderer = app?.renderer || APP.renderer;

    let srcDataUrl = null;
    try {
      applyPhotoOptics();
      if (world?.captureCanvasDataURL) {
        srcDataUrl = world.captureCanvasDataURL('image/png');
      } else {
        composer?.render?.();
        srcDataUrl = renderer?.domElement?.toDataURL('image/png');
      }
    } catch (err) {
      console.error('[photo export]', err);
      showToast('Erreur lors de la capture WebGL.', 'error');
      return;
    }
    if (!srcDataUrl) {
      showToast('Canvas 3D indisponible pour export.', 'error');
      return;
    }

    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = img.width;
      c.height = img.height;
      const ctx = c.getContext('2d');
      ctx.drawImage(img, 0, 0);

      if (photoState.postcard) {
        const W = c.width;
        const H = c.height;
        const barH = Math.max(84, Math.round(H * 0.115));
        const pad = Math.round(W * 0.025);
        const y0 = H - barH - Math.round(pad * 0.6);
        const x0 = pad;
        const bw = W - pad * 2;

        // Fond carte postale obsidienne
        ctx.save();
        ctx.fillStyle = 'rgba(7, 12, 22, 0.88)';
        ctx.beginPath();
        ctx.roundRect ? ctx.roundRect(x0, y0, bw, barH, 14) : ctx.rect(x0, y0, bw, barH);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
        ctx.lineWidth = Math.max(1, W * 0.001);
        ctx.stroke();

        // Liseré tricolore ivoirien (Orange · Blanc · Vert)
        const stripeY = y0;
        const third = (bw - 32) / 3;
        const sy = Math.max(3, Math.round(barH * 0.042));
        ctx.fillStyle = '#ff8a1f'; ctx.fillRect(x0 + 16, stripeY, third, sy);
        ctx.fillStyle = '#f7f2e8'; ctx.fillRect(x0 + 16 + third, stripeY, third, sy);
        ctx.fillStyle = '#1fc8a9'; ctx.fillRect(x0 + 16 + third * 2, stripeY, third, sy);

        const sel = app?.state?.selected || APP.state.selected;
        const controls = app?.controls || APP.controls;
        const ll = sel ? { lat: sel.lat, lon: sel.lon } : (controls ? vecToLatLon(controls.target) : { lat: 5.3238, lon: -4.02 });
        const h = app?.state?.hour ?? APP.state.hour ?? 16.9;
        const era = app?.state?.era ?? APP.state.era ?? 2026;
        const title = sel?.n || 'Abidjan · Perle des Lagunes';
        const sub = `${fmtGPS(ll.lat, ll.lon)}  ·  ${fmtHour(h)}  ·  Époque ${era}`;

        const titlePx = Math.max(20, Math.round(barH * 0.34));
        const subPx = Math.max(11, Math.round(barH * 0.16));
        ctx.fillStyle = '#f7f2e8';
        ctx.font = `600 ${titlePx}px "Fraunces", Georgia, serif`;
        ctx.textBaseline = 'middle';
        ctx.fillText(title, x0 + 24, y0 + barH * 0.42);

        ctx.fillStyle = 'rgba(247, 242, 232, 0.78)';
        ctx.font = `500 ${subPx}px "JetBrains Mono", monospace`;
        ctx.fillText(sub, x0 + 24, y0 + barH * 0.74);

        ctx.textAlign = 'right';
        ctx.fillStyle = '#ffb84d';
        ctx.font = `700 ${Math.max(11, Math.round(barH * 0.165))}px "JetBrains Mono", monospace`;
        ctx.fillText('ABIDJAN 3D · ÉDITION ULTIME', x0 + bw - 24, y0 + barH * 0.46);
        ctx.fillStyle = 'rgba(247, 242, 232, 0.58)';
        ctx.font = `400 ${Math.max(10, Math.round(barH * 0.14))}px "Sora", sans-serif`;
        ctx.fillText("Côte d'Ivoire · OpenStreetMap 3D", x0 + bw - 24, y0 + barH * 0.74);
        ctx.restore();
      }

      const link = document.createElement('a');
      link.download = 'abidjan-3d-capture.png';
      link.href = c.toDataURL('image/png');
      link.click();
      showToast('Carte postale HD téléchargée (abidjan-3d-capture.png)', 'success');
    };
    img.src = srcDataUrl;
  }

  async function copyShareLink() {
    const camCtrl = app?.camCtrl || APP.camCtrl;
    const url = camCtrl?.getShareURL?.() || window.location.href;
    try {
      await navigator.clipboard.writeText(url);
      showToast('Lien de la vue 3D copié dans le presse-papiers !', 'success');
    } catch {
      const ta = document.createElement('textarea');
      ta.value = url;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      showToast('Lien de la vue copié !', 'success');
    }
  }

  if (elPhoto) {
    elPhoto.hidden = true;
    elPhoto.innerHTML = `
      <div class="abj-ph-guides" data-ph="guides"></div>
      <div class="abj-ph-frame" data-ph="frame">
        <div>
          <div class="abj-ph-ftitle" data-ph="fTitle">Abidjan · Perle des Lagunes</div>
          <div class="abj-ph-fsub" data-ph="fSub">5.3238° N, 4.0200° W · 16h54</div>
        </div>
        <div class="abj-ph-fbrand">
          <div>ABIDJAN 3D · ÉDITION ULTIME</div>
          <div style="opacity:.65;letter-spacing:.06em;margin-top:2px">Côte d'Ivoire</div>
        </div>
      </div>
      <div class="abj-ph-panel" role="dialog" aria-label="Photo Studio Abidjan 3D">
        <div class="abj-ph-head">
          <span class="abj-ph-title">📸 Photo Studio</span>
          <button type="button" class="abj-f-btn sm" data-ph="close">Fermer ✕</button>
        </div>

        <div style="display:flex;flex-direction:column;gap:5px">
          <span class="abj-f-lbl">Grille de composition</span>
          <div class="abj-f-row" data-ph="gridBtns">
            <button type="button" class="abj-f-btn sm active" style="flex:1" data-grid="thirds">Tiers</button>
            <button type="button" class="abj-f-btn sm" style="flex:1" data-grid="golden">Spirale d'or</button>
            <button type="button" class="abj-f-btn sm" style="flex:1" data-grid="none">Libre</button>
          </div>
        </div>

        <div class="abj-ph-sl">
          <div class="abj-ph-sltop"><span>Focale / FOV</span><b data-ph="fovVal">42°</b></div>
          <input type="range" class="abj-ph-range" data-ph="fov" min="25" max="70" step="1" value="42" />
        </div>
        <div class="abj-ph-sl">
          <div class="abj-ph-sltop"><span>Exposition</span><b data-ph="expVal">1.05</b></div>
          <input type="range" class="abj-ph-range" data-ph="exp" min="0.6" max="1.6" step="0.02" value="1.05" />
        </div>
        <div class="abj-ph-sl">
          <div class="abj-ph-sltop"><span>Halo Bloom</span><b data-ph="blmVal">0.35</b></div>
          <input type="range" class="abj-ph-range" data-ph="blm" min="0" max="1.2" step="0.02" value="0.35" />
        </div>

        <label class="abj-f-row" style="font-size:11.5px;cursor:pointer;justify-content:space-between;padding:4px 0">
          <span>Cadre « Carte Postale Abidjan 3D »</span>
          <input type="checkbox" data-ph="postcard" checked style="accent-color:#ff8a1f;width:15px;height:15px" />
        </label>

        <div class="abj-f-row">
          <button type="button" class="abj-f-btn primary" style="flex:1" data-ph="download">⬇ Télécharger PNG HD</button>
        </div>
        <div class="abj-f-row">
          <button type="button" class="abj-f-btn teal" style="flex:1" data-ph="share">🔗 Copier le lien de vue</button>
          <button type="button" class="abj-f-btn sm" data-ph="reset" title="Réinitialiser les réglages optiques">↺</button>
        </div>

        <div style="border-top:1px solid rgba(255,255,255,0.09);padding-top:9px;display:flex;flex-direction:column;gap:6px">
          <span class="abj-f-lbl">Vues favorites (Favoris caméra)</span>
          <div class="abj-f-row">
            <input type="text" class="abj-rt-inp" style="padding:6px 8px;font-size:11.5px" data-ph="bmName" placeholder="Ex. Coucher sur Tour F…" />
            <button type="button" class="abj-f-btn sm" data-ph="bmSave">+ Sauver</button>
          </div>
          <div class="abj-ph-bms" data-ph="bms"></div>
        </div>
      </div>
    `;

    photoEls = {
      guides: elPhoto.querySelector('[data-ph="guides"]'),
      frame: elPhoto.querySelector('[data-ph="frame"]'),
      fTitle: elPhoto.querySelector('[data-ph="fTitle"]'),
      fSub: elPhoto.querySelector('[data-ph="fSub"]'),
      fov: elPhoto.querySelector('[data-ph="fov"]'),
      exp: elPhoto.querySelector('[data-ph="exp"]'),
      blm: elPhoto.querySelector('[data-ph="blm"]'),
      fovVal: elPhoto.querySelector('[data-ph="fovVal"]'),
      expVal: elPhoto.querySelector('[data-ph="expVal"]'),
      blmVal: elPhoto.querySelector('[data-ph="blmVal"]'),
      postcard: elPhoto.querySelector('[data-ph="postcard"]'),
      gridBtns: elPhoto.querySelector('[data-ph="gridBtns"]'),
      bmName: elPhoto.querySelector('[data-ph="bmName"]'),
      bms: elPhoto.querySelector('[data-ph="bms"]'),
    };

    photoEls.guides.innerHTML = renderPhotoGuidesSVG(photoState.grid);

    photoEls.gridBtns.addEventListener('click', e => {
      const btn = e.target.closest('[data-grid]');
      if (!btn) return;
      photoState.grid = btn.dataset.grid;
      photoEls.gridBtns.querySelectorAll('[data-grid]').forEach(b => b.classList.toggle('active', b === btn));
      photoEls.guides.innerHTML = renderPhotoGuidesSVG(photoState.grid);
    });

    photoEls.fov.addEventListener('input', () => {
      photoState.fov = Number(photoEls.fov.value);
      photoEls.fovVal.textContent = `${photoState.fov}°`;
      applyPhotoOptics();
    });
    photoEls.exp.addEventListener('input', () => {
      photoState.exposure = Number(photoEls.exp.value);
      photoEls.expVal.textContent = photoState.exposure.toFixed(2);
      applyPhotoOptics();
    });
    photoEls.blm.addEventListener('input', () => {
      photoState.bloom = Number(photoEls.blm.value);
      photoEls.blmVal.textContent = photoState.bloom.toFixed(2);
      applyPhotoOptics();
    });
    photoEls.postcard.addEventListener('change', () => {
      photoState.postcard = photoEls.postcard.checked;
      photoEls.frame.hidden = !photoState.postcard;
    });
    elPhoto.querySelector('[data-ph="download"]').addEventListener('click', exportPostcardPNG);
    elPhoto.querySelector('[data-ph="share"]').addEventListener('click', copyShareLink);
    elPhoto.querySelector('[data-ph="close"]').addEventListener('click', () => togglePhotoStudio(false));
    elPhoto.querySelector('[data-ph="reset"]').addEventListener('click', () => {
      const world = app?.world || APP.world;
      const renderer = app?.renderer || APP.renderer;
      const bloom = app?.bloom || APP.bloom;
      const camera = app?.camera || APP.camera;
      photoState.fov = 42;
      if (camera) { camera.fov = 42; camera.updateProjectionMatrix(); }
      if (world?.setExposure) world.setExposure(null);
      else if (renderer) renderer.toneMappingExposure = photoState.savedExp || 1.05;
      if (world?.setBloomStrength) world.setBloomStrength(null);
      else if (bloom) bloom.strength = photoState.savedBloom || 0.35;
      photoState.exposure = Number(clamp(renderer?.toneMappingExposure ?? photoState.savedExp ?? 1.05, 0.6, 1.6).toFixed(2));
      photoState.bloom = Number(clamp(bloom?.strength ?? photoState.savedBloom ?? 0.35, 0, 1.2).toFixed(2));
      photoEls.fov.value = photoState.fov; photoEls.fovVal.textContent = `${photoState.fov}°`;
      photoEls.exp.value = photoState.exposure; photoEls.expVal.textContent = photoState.exposure.toFixed(2);
      photoEls.blm.value = photoState.bloom; photoEls.blmVal.textContent = photoState.bloom.toFixed(2);
      showToast('Réglages optiques réinitialisés.', 'info');
    });

    elPhoto.querySelector('[data-ph="bmSave"]').addEventListener('click', () => {
      const nm = photoEls.bmName.value.trim() || `Vue Abidjan ${loadLocalBookmarks().length + 1}`;
      saveLocalBookmark(nm);
      photoEls.bmName.value = '';
      renderBookmarksList();
      showToast(`Vue « ${nm} » enregistrée !`, 'success');
    });

    photoEls.bms.addEventListener('click', e => {
      const goBtn = e.target.closest('[data-bmgo]');
      if (goBtn) {
        const bms = loadLocalBookmarks();
        const bm = bms.find(x => String(x.id) === goBtn.dataset.bmgo);
        if (bm) {
          const camCtrl = app?.camCtrl || APP.camCtrl;
          if (camCtrl?.applyBookmark) camCtrl.applyBookmark(bm);
          else if (bm.view && camCtrl?.flyTo) camCtrl.flyTo(bm.view, 1.8);
          else if (typeof bm.lat === 'number' && typeof bm.lon === 'number' && camCtrl?.flyTo) {
            camCtrl.flyTo({
              target: LL(bm.lat, bm.lon, 0),
              r: bm.r || 420,
              theta: bm.theta ?? 0.3,
              phi: bm.phi ?? 1.0,
            }, 1.8);
          }
          showToast(`Vol vers « ${bm.name} »`, 'info');
        }
        return;
      }
      const delBtn = e.target.closest('[data-bmdel]');
      if (delBtn) {
        deleteLocalBookmark(delBtn.dataset.bmdel);
        renderBookmarksList();
      }
    });
  }

  function togglePhotoStudio(forceOpen) {
    if (!elPhoto) return false;
    const next = typeof forceOpen === 'boolean' ? forceOpen : !photoState.open;
    if (next === photoState.open) return next;
    photoState.open = next;
    elPhoto.hidden = !next;

    const camera = app?.camera || APP.camera;
    const world = app?.world || APP.world;
    const renderer = app?.renderer || APP.renderer;
    const bloom = app?.bloom || APP.bloom;

    if (next) {
      photoState.savedFov = camera?.fov || 42;
      photoState.savedExp = renderer?.toneMappingExposure || 1.05;
      photoState.savedBloom = bloom?.strength ?? 0.35;
      photoState.fov = Math.round(photoState.savedFov);
      photoState.exposure = Number(clamp(photoState.savedExp, 0.6, 1.6).toFixed(2));
      photoState.bloom = Number(clamp(photoState.savedBloom, 0, 1.2).toFixed(2));
      if (photoEls) {
        photoEls.fov.value = photoState.fov; photoEls.fovVal.textContent = `${photoState.fov}°`;
        photoEls.exp.value = photoState.exposure; photoEls.expVal.textContent = photoState.exposure.toFixed(2);
        photoEls.blm.value = photoState.bloom; photoEls.blmVal.textContent = photoState.bloom.toFixed(2);
        photoEls.frame.hidden = !photoState.postcard;
      }
      syncPostcardMeta();
      renderBookmarksList();
    } else {
      if (camera) { camera.fov = photoState.savedFov; camera.updateProjectionMatrix(); }
      if (world?.setExposure) world.setExposure(null);
      else if (renderer) renderer.toneMappingExposure = photoState.savedExp;
      if (world?.setBloomStrength) world.setBloomStrength(null);
      else if (bloom) bloom.strength = photoState.savedBloom;
    }
    bus.emit('photo:toggle', next);
    return next;
  }

  // =========================================================================
  // 4. 3D DISTANCE & SURFACE MEASUREMENT BAR (#measure-bar)
  // =========================================================================
  const measureState = { active: false };
  let msEls = null;

  function updateMeasureUI() {
    if (!msEls) return;
    const st = (app?.sim || APP.sim)?.getMeasureState?.() || { count: 0, totalDistanceM: 0, areaHa: 0, areaKm2: 0 };
    msEls.pts.textContent = String(st.count || 0);
    const dm = st.totalDistanceM || 0;
    msEls.dist.textContent = dm >= 1000 ? `${(dm / 1000).toFixed(2)} km` : `${Math.round(dm)} m`;
    if ((st.count || 0) >= 3) {
      msEls.area.textContent = st.areaKm2 >= 1
        ? `${Number(st.areaKm2).toFixed(2)} km²`
        : `${Number(st.areaHa || 0).toFixed(2)} ha`;
    } else {
      msEls.area.textContent = '—';
    }
    msEls.undo.disabled = (st.count || 0) === 0;
    msEls.clear.disabled = (st.count || 0) === 0;
  }

  if (elMeasure) {
    elMeasure.hidden = true;
    elMeasure.innerHTML = `
      <div class="abj-ms-pill" role="region" aria-label="Outil de mesure 3D">
        <span style="font-size:12px;font-weight:700;color:#1fc8a9">📏 Mesure 3D</span>
        <span class="abj-ms-sep"></span>
        <span class="abj-ms-stat">Points <b data-ms="pts">0</b></span>
        <span class="abj-ms-stat">Distance <b data-ms="dist">0 m</b></span>
        <span class="abj-ms-stat">Surface <b data-ms="area">—</b></span>
        <span class="abj-ms-sep"></span>
        <button type="button" class="abj-f-btn sm" data-ms="undo">↩ Annuler</button>
        <button type="button" class="abj-f-btn sm" data-ms="clear">Effacer</button>
        <button type="button" class="abj-f-btn sm primary" data-ms="done">Terminer</button>
      </div>
    `;
    msEls = {
      pts: elMeasure.querySelector('[data-ms="pts"]'),
      dist: elMeasure.querySelector('[data-ms="dist"]'),
      area: elMeasure.querySelector('[data-ms="area"]'),
      undo: elMeasure.querySelector('[data-ms="undo"]'),
      clear: elMeasure.querySelector('[data-ms="clear"]'),
    };
    msEls.undo.addEventListener('click', () => {
      (app?.sim || APP.sim)?.undoMeasurePoint?.();
      updateMeasureUI();
    });
    msEls.clear.addEventListener('click', () => {
      (app?.sim || APP.sim)?.clearMeasure?.();
      updateMeasureUI();
    });
    elMeasure.querySelector('[data-ms="done"]').addEventListener('click', () => toggleMeasure(false));
  }

  function toggleMeasure(forceOn) {
    const next = typeof forceOn === 'boolean' ? forceOn : !measureState.active;
    measureState.active = next;
    if (elMeasure) elMeasure.hidden = !next;
    if (next) {
      updateMeasureUI();
      app?.actions?.setMapPickMode?.('measure', pickInfo => handleMeasurePick(pickInfo));
      showToast('Mode Mesure 3D actif : cliquez sur la carte pour placer des points.', 'info', 3000);
    } else {
      app?.actions?.setMapPickMode?.(null, null);
    }
    bus.emit('measure:toggle', next);
    return next;
  }

  const unsubMeasureUpd = bus.on('measure:update', () => {
    if (measureState.active) updateMeasureUI();
  });

  function handleMeasurePick(pickInfo) {
    if (!measureState.active || !pickInfo) return false;
    const sim = app?.sim || APP.sim;
    const vec = pickInfo.point || (typeof pickInfo.lat === 'number' ? LL(pickInfo.lat, pickInfo.lon, 0) : null);
    if (vec && sim?.addMeasurePoint) {
      sim.addMeasurePoint(vec);
      updateMeasureUI();
      return true;
    }
    return false;
  }

  // =========================================================================
  // 5. INTERACTIVE SPATIAL QUIZ — "DÉFI BABI · CONNAIS-TU ABIDJAN ?" (#mod-quiz)
  // =========================================================================
  const quizState = {
    active: false,
    mode: 'qcm',       // 'qcm' | 'map'
    questions: [],
    idx: 0,
    score: 0,
    correctCount: 0,
    streak: 0,
    bestStreak: 0,
    answered: false,
    awaitingMapClick: false,
    labelsWereVisible: true,
  };

  function buildQuizPool(mode) {
    const raw = (app?.data?.QUIZ_QUESTIONS && app.data.QUIZ_QUESTIONS.length >= 6)
      ? app.data.QUIZ_QUESTIONS
      : FALLBACK_QUIZ;
    const places = getPlaces();
    const normalized = raw.map(item => {
      const pid = item.placeId || item.id;
      const place = places.find(p => p.id === pid);
      const idxKey = typeof item.answerIndex === 'number' ? item.answerIndex : item.correct;
      const ans = item.answer || (Array.isArray(item.options) && typeof idxKey === 'number' ? item.options[idxKey] : null) || place?.n || '';
      const opts = Array.isArray(item.options) && item.options.length >= 2
        ? item.options.slice()
        : buildRandomOptions(place, places);
      return {
        placeId: pid,
        place,
        q: item.q || item.question || `Quel lieu emblématique d'Abidjan observez-vous ?`,
        clue: item.clue || item.hint || item.q || item.question || place?.d || '',
        options: opts,
        answer: ans,
        fact: item.fact || item.explanation || place?.d || "Repère emblématique d'Abidjan.",
      };
    }).filter(x => x.place || x.placeId);

    // Mélange Fisher-Yates et sélection de 8 manches
    const copy = normalized.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy.slice(0, Math.min(8, copy.length));
  }

  function buildRandomOptions(target, places) {
    const out = [target?.n || 'Tour F'];
    const pool = places.filter(p => p.id !== target?.id && p.c === target?.c);
    while (out.length < 4 && pool.length) {
      const k = Math.floor(Math.random() * pool.length);
      const p = pool.splice(k, 1)[0];
      if (!out.includes(p.n)) out.push(p.n);
    }
    return out.sort(() => Math.random() - 0.5);
  }

  function getExplorerRank(pct) {
    if (pct >= 85) return { icon: '👑', title: 'Maître de Babi', msg: "Abidjan n'a plus aucun secret pour vous ! Du Plateau à Ébimpé, votre sens spatial est impérial." };
    if (pct >= 60) return { icon: '🌉', title: 'Architecte de la Lagune', msg: "Très solide maîtrise des ponts, communes et tours d'Abidjan !" };
    if (pct >= 30) return { icon: '🏙️', title: 'Abidjanais', msg: "Vous connaissez déjà les grands repères. Encore une partie pour devenir Maître de Babi !" };
    return { icon: '🌱', title: 'Visiteur', msg: "Bienvenue dans la Perle des Lagunes ! Explorez la 3D et revenez battre votre record." };
  }

  function restoreQuizLabels() {
    quizState.awaitingMapClick = false;
    app?.actions?.setMapPickMode?.(null, null);
    app?.actions?.setLabelsVisible?.(true);
  }

  function renderQuizHome() {
    if (!elQuiz) return;
    elQuiz.innerHTML = `
      <div class="abj-f-stack">
        <div class="abj-qz-banner">
          <div class="abj-qz-h">🎯 Défi Babi · Connais-tu Abidjan ?</div>
          <p class="abj-qz-p">
            La caméra survole la ville en 3D et masque temporairement les noms : reconnaissez les monuments, ponts et quartiers emblématiques d’Abidjan !
          </p>
        </div>

        <div class="abj-f-card">
          <span class="abj-f-lbl">Choisissez votre mode de jeu</span>
          <button type="button" class="abj-f-btn primary" data-qz="start-qcm">
            🏛️ Quiz Culture &amp; Repères (QCM 3D · 8 manches)
          </button>
          <button type="button" class="abj-f-btn teal" data-qz="start-map">
            🗺️ Mode Carte 3D (Cliquez l'emplacement exact !)
          </button>
        </div>

        <div class="abj-f-card">
          <span class="abj-f-lbl">Rangs d'Explorateur</span>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;font-size:11px;color:var(--txt-dim,rgba(247,242,232,0.75))">
            <div>🌱 Visiteur <small style="opacity:.55">&lt; 30%</small></div>
            <div>🏙️ Abidjanais <small style="opacity:.55">30–59%</small></div>
            <div>🌉 Architecte <small style="opacity:.55">60–84%</small></div>
            <div>👑 Maître de Babi <small style="opacity:.55">85%+</small></div>
          </div>
        </div>
      </div>
    `;
  }

  function launchQuiz(mode) {
    quizState.active = true;
    quizState.mode = mode;
    quizState.questions = buildQuizPool(mode);
    quizState.idx = 0;
    quizState.score = 0;
    quizState.correctCount = 0;
    quizState.streak = 0;
    quizState.bestStreak = 0;
    quizState.answered = false;
    app?.actions?.setLabelsVisible?.(false);
    presentQuizQuestion();
  }

  function presentQuizQuestion() {
    if (!elQuiz) return;
    if (quizState.idx >= quizState.questions.length) {
      renderQuizSummary();
      return;
    }
    const q = quizState.questions[quizState.idx];
    quizState.answered = false;
    const total = quizState.questions.length;
    const pct = ((quizState.idx) / total) * 100;

    const camCtrl = app?.camCtrl || APP.camCtrl;
    const places = getPlaces();
    const targetPlace = q.place || places.find(p => p.id === q.placeId);

    if (quizState.mode === 'qcm') {
      quizState.awaitingMapClick = false;
      app?.actions?.setMapPickMode?.(null, null);
      app?.actions?.setLabelsVisible?.(false);
      if (targetPlace && camCtrl?.flyToPlace) {
        camCtrl.flyToPlace(targetPlace, 1.8);
      } else if (targetPlace && camCtrl?.flyTo) {
        camCtrl.flyTo({ target: LL(targetPlace.lat, targetPlace.lon, (targetPlace.h || 20) * 0.25), r: 190, theta: 0.65, phi: 1.05 }, 1.8);
      }
      (app?.landmarks || APP.landmarks)?.placeBeacon?.(targetPlace, false);
    } else {
      quizState.awaitingMapClick = true;
      app?.actions?.setLabelsVisible?.(false);
      (app?.landmarks || APP.landmarks)?.placeBeacon?.(null);
      if (camCtrl?.flyTo) {
        camCtrl.flyTo({ target: LL(5.335, -4.012, 0), r: 1950, theta: 0.15, phi: 0.84 }, 1.5);
      }
      app?.actions?.setMapPickMode?.('quiz-map', pickInfo => handleQuizMapPick(pickInfo));
    }

    elQuiz.innerHTML = `
      <div class="abj-f-stack">
        <div class="abj-qz-hud">
          <div class="abj-qz-box"><b>${quizState.score}</b><span>Score</span></div>
          <div class="abj-qz-box"><b>🔥 ${quizState.streak}</b><span>Série</span></div>
          <div class="abj-qz-box"><b>${quizState.idx + 1}/${total}</b><span>Manche</span></div>
        </div>
        <div class="abj-qz-prog"><i style="width:${pct.toFixed(1)}%"></i></div>

        <div class="abj-f-card">
          <span class="abj-f-lbl">${quizState.mode === 'qcm' ? 'Observation 3D · Quel est ce lieu ?' : 'Chasse sur la carte 3D'}</span>
          <div class="abj-qz-q">
            ${quizState.mode === 'qcm'
              ? q.q
              : `Cliquez sur la ville 3D pour localiser : <strong style="color:#ffb84d">${targetPlace?.n || q.answer}</strong><div style="margin-top:6px;font-size:11px;font-weight:400;opacity:.78">${q.clue}</div>`}
          </div>
          ${quizState.mode === 'qcm'
            ? `<div class="abj-qz-opts" data-qz="opts">${q.options.map((o, i) => `<button type="button" class="abj-qz-opt" data-opt="${i}">${String.fromCharCode(65 + i)}. ${o}</button>`).join('')}</div>`
            : `<div class="abj-rt-pick-banner" data-qz="mapHint"><span>🎯 Cliquez directement sur l'emplacement dans la scène 3D !</span></div>`}
          <div data-qz="feedback"></div>
          <div class="abj-f-row" style="justify-content:space-between;margin-top:2px">
            <button type="button" class="abj-f-btn sm" data-qz="quit">Quitter</button>
            <button type="button" class="abj-f-btn primary sm" data-qz="next" hidden>Suivant →</button>
          </div>
        </div>
      </div>
    `;
  }

  function resolveQuizQCM(optIdx) {
    if (quizState.answered) return;
    quizState.answered = true;
    const q = quizState.questions[quizState.idx];
    const chosen = q.options[optIdx];
    const isOk = norm(chosen) === norm(q.answer);

    if (isOk) {
      quizState.streak++;
      quizState.bestStreak = Math.max(quizState.bestStreak, quizState.streak);
      quizState.correctCount++;
      quizState.score += 100 + Math.min(quizState.streak - 1, 5) * 25;
    } else {
      quizState.streak = 0;
    }

    elQuiz.querySelectorAll('[data-opt]').forEach(btn => {
      btn.disabled = true;
      const val = q.options[Number(btn.dataset.opt)];
      if (norm(val) === norm(q.answer)) btn.classList.add('ok');
      else if (Number(btn.dataset.opt) === optIdx && !isOk) btn.classList.add('ko');
    });

    const fb = elQuiz.querySelector('[data-qz="feedback"]');
    fb.innerHTML = `<div class="abj-qz-fb${isOk ? '' : ' ko'}"><strong>${isOk ? '✓ Exact !' : `✕ C’était : ${q.answer}`}</strong><br/>${q.fact}</div>`;
    elQuiz.querySelector('[data-qz="next"]').hidden = false;
  }

  function handleQuizMapPick(pickInfo) {
    if (!quizState.active || !quizState.awaitingMapClick || quizState.answered || !pickInfo) return false;
    const q = quizState.questions[quizState.idx];
    const target = q.place || getPlaces().find(p => p.id === q.placeId);
    if (!target) return false;

    quizState.answered = true;
    quizState.awaitingMapClick = false;
    app?.actions?.setMapPickMode?.(null, null);

    const lat = pickInfo.lat ?? vecToLatLon(pickInfo.point).lat;
    const lon = pickInfo.lon ?? vecToLatLon(pickInfo.point).lon;
    const distM = Math.round(geoDistanceM(lat, lon, target.lat, target.lon));
    const distStr = distM >= 1000 ? `${(distM / 1000).toFixed(2)} km` : `${distM} m`;

    let pts = 0;
    let verdict = `📍 Trop loin (${distStr})`;
    let ok = false;
    if (distM <= 550) { pts = 150; verdict = `🎯 Précision chirurgicale (${distStr}) · +150 pts !`; ok = true; }
    else if (distM <= 1600) { pts = 100; verdict = `👏 Très proche (${distStr}) · +100 pts !`; ok = true; }
    else if (distM <= 3500) { pts = 60; verdict = `👍 Pas mal (${distStr}) · +60 pts !`; ok = true; }

    if (ok) {
      quizState.streak++;
      quizState.bestStreak = Math.max(quizState.bestStreak, quizState.streak);
      quizState.correctCount++;
      quizState.score += pts;
    } else {
      quizState.streak = 0;
    }

    // Vol vers le vrai emplacement pour révéler la réponse
    app?.actions?.setLabelsVisible?.(true);
    (app?.landmarks || APP.landmarks)?.placeBeacon?.(target, false);
    (app?.camCtrl || APP.camCtrl)?.flyToPlace?.(target, 1.5);

    const hint = elQuiz.querySelector('[data-qz="mapHint"]');
    if (hint) hint.hidden = true;
    const fb = elQuiz.querySelector('[data-qz="feedback"]');
    if (fb) fb.innerHTML = `<div class="abj-qz-fb${ok ? '' : ' ko'}"><strong>${verdict}</strong><br/>${q.fact}</div>`;
    const nextBtn = elQuiz.querySelector('[data-qz="next"]');
    if (nextBtn) nextBtn.hidden = false;
    return true;
  }

  function renderQuizSummary() {
    restoreQuizLabels();
    quizState.active = false;
    const total = Math.max(1, quizState.questions.length);
    const pct = Math.round((quizState.correctCount / total) * 100);
    const rank = getExplorerRank(pct);

    elQuiz.innerHTML = `
      <div class="abj-f-stack">
        <div class="abj-qz-rank">
          <div class="abj-qz-badge">${rank.icon}</div>
          <div class="abj-qz-rname">${rank.title}</div>
          <p class="abj-qz-p">${rank.msg}</p>
        </div>

        <div class="abj-qz-hud">
          <div class="abj-qz-box"><b>${quizState.score}</b><span>Points</span></div>
          <div class="abj-qz-box"><b>${quizState.correctCount}/${total}</b><span>Réussis</span></div>
          <div class="abj-qz-box"><b>🔥 ${quizState.bestStreak}</b><span>Max série</span></div>
        </div>

        <div class="abj-f-card">
          <button type="button" class="abj-f-btn primary" data-qz="start-${quizState.mode}">↺ Rejouer</button>
          <button type="button" class="abj-f-btn teal" data-qz="start-${quizState.mode === 'qcm' ? 'map' : 'qcm'}">
            ${quizState.mode === 'qcm' ? '🗺️ Essayer le mode Carte 3D' : '🏛️ Essayer le mode QCM 3D'}
          </button>
          <button type="button" class="abj-f-btn sm" data-qz="home">Retour au menu Défi Babi</button>
        </div>
      </div>
    `;
  }

  if (elQuiz) {
    renderQuizHome();
    elQuiz.addEventListener('click', e => {
      const btn = e.target.closest('button');
      if (!btn) return;
      if (btn.dataset.opt !== undefined) {
        resolveQuizQCM(Number(btn.dataset.opt));
        return;
      }
      const act = btn.dataset.qz;
      if (act === 'start-qcm') launchQuiz('qcm');
      else if (act === 'start-map') launchQuiz('map');
      else if (act === 'next') { quizState.idx++; presentQuizQuestion(); }
      else if (act === 'quit' || act === 'home') {
        quizState.active = false;
        restoreQuizLabels();
        renderQuizHome();
      }
    });
  }

  // =========================================================================
  // 6. KEYBOARD SHORTCUTS MODAL (#shortcuts-modal, triggered by '?')
  // =========================================================================
  const shortcutsState = { open: false };

  if (elShortcuts) {
    elShortcuts.hidden = true;
    elShortcuts.innerHTML = `
      <div class="abj-sc-wrap" data-sc="bg">
        <div class="abj-sc-box" role="dialog" aria-modal="true" aria-label="Raccourcis clavier Abidjan 3D">
          <div style="display:flex;align-items:center;justify-content:space-between">
            <div>
              <div style="font-family:var(--font-display,'Fraunces',serif);font-size:18px;font-weight:600">⌨️ Raccourcis Clavier</div>
              <div style="font-size:11px;color:var(--txt-dim,rgba(247,242,232,0.62))">Naviguez dans Abidjan 3D à la vitesse de l'éclair</div>
            </div>
            <button type="button" class="abj-f-btn sm" data-sc="close">Fermer ✕</button>
          </div>
          <div class="abj-sc-grid">
            <div class="abj-sc-col">
              <span class="abj-f-lbl">Navigation 3D</span>
              <div class="abj-sc-row"><span>Déplacer / Voler</span><kbd>W A S D / Z Q S D</kbd></div>
              <div class="abj-sc-row"><span>Pivoter la caméra</span><kbd>Q / E</kbd></div>
              <div class="abj-sc-row"><span>Zoomer / Altitude</span><kbd>R / F</kbd></div>
              <div class="abj-sc-row"><span>Vitesse rapide (Boost)</span><kbd>Shift</kbd></div>
              <div class="abj-sc-row"><span>Recentrer Nord</span><kbd>N</kbd></div>
            </div>
            <div class="abj-sc-col">
              <span class="abj-f-lbl">Outils &amp; Modes</span>
              <div class="abj-sc-row"><span>Palette Spotlight</span><kbd>Ctrl+K / /</kbd></div>
              <div class="abj-sc-row"><span>Orbite / Drone / Rue</span><kbd>1 / 2 / 3</kbd></div>
              <div class="abj-sc-row"><span>Mesure 3D</span><kbd>M</kbd></div>
              <div class="abj-sc-row"><span>Photo Studio HD</span><kbd>P</kbd></div>
              <div class="abj-sc-row"><span>Mode Cinéma (HUD)</span><kbd>H</kbd></div>
              <div class="abj-sc-row"><span>Aide raccourcis</span><kbd>?</kbd></div>
              <div class="abj-sc-row"><span>Fermer / Quitter</span><kbd>Échap</kbd></div>
            </div>
          </div>
        </div>
      </div>
    `;
    elShortcuts.querySelector('[data-sc="bg"]').addEventListener('click', e => {
      if (e.target.dataset.sc === 'bg') toggleShortcuts(false);
    });
    elShortcuts.querySelector('[data-sc="close"]').addEventListener('click', () => toggleShortcuts(false));
  }

  function toggleShortcuts(forceOpen) {
    if (!elShortcuts) return false;
    const next = typeof forceOpen === 'boolean' ? forceOpen : !shortcutsState.open;
    shortcutsState.open = next;
    elShortcuts.hidden = !next;
    return next;
  }

  // =========================================================================
  // GLOBAL KEYBOARD BINDINGS & MAP CLICK DISPATCHER
  // =========================================================================
  function isTypingInField(target) {
    if (!target) return false;
    const tag = (target.tagName || '').toUpperCase();
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
  }

  function onGlobalKeyDown(e) {
    // Ctrl+K / Cmd+K fonctionne toujours
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (palState.open) closeCmdPalette();
      else openCmdPalette();
      return;
    }

    if (e.key === 'Escape') {
      if (palState.open) { e.preventDefault(); e.stopImmediatePropagation(); closeCmdPalette(); return; }
      if (shortcutsState.open) { e.preventDefault(); e.stopImmediatePropagation(); toggleShortcuts(false); return; }
      if (photoState.open) { e.preventDefault(); e.stopImmediatePropagation(); togglePhotoStudio(false); return; }
      if (routeState.pickMode) { e.preventDefault(); e.stopImmediatePropagation(); routeUI?.setPickMode?.(null); return; }
      if (measureState.active) { e.preventDefault(); e.stopImmediatePropagation(); toggleMeasure(false); return; }
      return;
    }

    if (isTypingInField(e.target)) return;

    if (e.key === '/') {
      e.preventDefault();
      openCmdPalette();
    } else if (e.key === '?') {
      e.preventDefault();
      toggleShortcuts();
    } else if (e.key.toLowerCase() === 'p' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      togglePhotoStudio();
    } else if (e.key.toLowerCase() === 'm' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      toggleMeasure();
    }
  }

  window.addEventListener('keydown', onGlobalKeyDown, true);

  function onMapClick(pickInfo) {
    if (routeState.pickMode && routeUI) {
      return routeUI.handleRoutePick(pickInfo);
    }
    if (measureState.active) {
      return handleMeasurePick(pickInfo);
    }
    if (quizState.active && quizState.awaitingMapClick) {
      return handleQuizMapPick(pickInfo);
    }
    return false;
  }

  function update() {
    if (photoState.open) {
      syncPostcardMeta();
    }
  }

  return {
    openCmdPalette,
    closeCmdPalette,
    toggleCmdPalette: () => (palState.open ? closeCmdPalette() : openCmdPalette()),
    togglePhotoStudio,
    toggleMeasure,
    toggleShortcuts,
    setRouteDestination,
    setRouteOrigin,
    onMapClick,
    toast: showToast,
    update,
    updateMeasureUI,
    isPickingRoute: () => Boolean(routeState.pickMode),
    isMeasuring: () => measureState.active,
    isQuizMapMode: () => Boolean(quizState.active && quizState.awaitingMapClick),
    dispose() {
      unsubMeasureUpd();
      window.removeEventListener('keydown', onGlobalKeyDown, true);
      if (quizState.active) restoreQuizLabels();
    },
  };
}
