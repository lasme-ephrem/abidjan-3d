// Abidjan 3D — Édition Ultime · Orchestrateur principal (chargement progressif, boucle 60 FPS & câblage modulaire)
import * as THREE from 'three';
import {
  APP, bus, SH, LL, U, BASE_VE,
  setVE, getVE, vecToLatLon, geoDistanceM, clamp, nextFrame,
} from './core/config.js';
import {
  CATS, PLACES, COMMUNES_DATA, METRO_STATIONS, FERRY_LINES,
  TOURS, ERAS, QUIZ_QUESTIONS, CITY_STATS,
} from './data/places.js';
import { createWorld, WEATHER_PRESETS } from './engine/world.js';
import { buildLandmarksSystem } from './engine/landmarks.js';
import { createSimulation } from './engine/simulation.js';
import { createCameraController } from './engine/camera.js';
import { createAudioSystem } from './engine/audio.js';
import { createUI } from './ui/ui.js';
import { initMinimap } from './ui/minimap.js';
import { initAnalytics } from './ui/analytics.js';
import { initFeatures } from './ui/features.js';

window.__abjStarted = true;

const $ = sel => document.querySelector(sel);

const PICK_MESSAGES = {
  'route-origin': 'Cliquez sur Abidjan 3D pour définir le point de Départ (A)',
  'route-dest': "Cliquez sur Abidjan 3D pour définir le point d'Arrivée (B)",
  'route-from': 'Cliquez sur Abidjan 3D pour définir le point de Départ (A)',
  'route-to': "Cliquez sur Abidjan 3D pour définir le point d'Arrivée (B)",
  quiz: 'Défi Babi : cliquez sur le lieu mystère directement sur la carte 3D !',
};

async function setProgress(fraction, label) {
  const pct = Math.round(clamp(fraction, 0, 1) * 100);
  const bar = $('#ldbar');
  const txt = $('#ldtxt');
  const pctEl = $('#ldpct');
  if (bar) bar.style.width = `${pct}%`;
  if (pctEl) pctEl.textContent = `${pct}%`;
  if (txt && label) txt.textContent = label;
  await nextFrame();
}

function resolvePlaceByIdOrObj(placeOrId) {
  if (!placeOrId) return null;
  if (typeof placeOrId === 'object' && placeOrId.id) return placeOrId;
  const id = String(placeOrId);
  return PLACES.find(p => p.id === id) || null;
}

async function boot() {
  try {
    if (!window.ABJ_GEO || !window.ABJ_BLD) {
      throw new Error('Les données cartographiques OpenStreetMap (data/geo.js, data/buildings.js) sont introuvables.');
    }

    // 1. Enregistrer les données encyclopédiques dans APP AVANT les moteurs qui les lisent
    APP.data = {
      CATS,
      PLACES,
      COMMUNES_DATA,
      METRO_STATIONS,
      FERRY_LINES,
      TOURS,
      ERAS,
      QUIZ_QUESTIONS,
      CITY_STATS,
    };
    APP.state = {
      ...APP.state,
      hour: 16.9,
      month: 3,
      weather: 'sun',
      era: 2026,
      overlay: 'standard',
      quality: 'ultra',
      ve: BASE_VE,
      selected: null,
      mode: 'orbit',
      cinema: false,
      labelsVisible: true,
      mapPickMode: null,
      activeDrawerTab: window.innerWidth >= 980 ? 'explore' : null,
      fps: 60,
      drawCalls: 0,
      triangles: 0,
    };

    const canvas = $('#gl');
    if (!canvas) throw new Error('Canvas WebGL #gl introuvable.');

    // 2. Construction du monde 3D (sol, lagune, 363k bâtiments OSM, routes, ponts, ciel & météo)
    await setProgress(0.05, 'Initialisation du moteur WebGL & ciel tropical…');
    const world = await createWorld(canvas, async (p, text) => {
      await setProgress(0.06 + clamp(p, 0, 1) * 0.64, text);
    });
    APP.world = world;
    APP.scene = world.scene;
    APP.camera = world.camera;
    APP.renderer = world.renderer;
    APP.composer = world.composer;
    APP.controls = world.controls;
    APP.bloom = world.bloom;

    // 3. Monuments architecturaux, Métro Ligne 1 (18 stations + 4 rames) & Flore tropicale
    await setProgress(0.75, 'Sculpture des monuments, Tour F, Métro L1 & forêt du Banco…');
    const landmarks = buildLandmarksSystem(world, APP.data);
    APP.landmarks = landmarks;

    // 4. Simulation temps réel (circulation, flotte lagunaire, aérien, routeur A*, mesure 3D)
    await setProgress(0.83, 'Mise en circulation : trafic, bateaux-bus STL, vols & routeur A*…');
    const sim = createSimulation(world, APP.data);
    APP.sim = sim;

    // 5. Contrôleur caméra (Orbite, Drone FPV, Rue, Suivi, 5 Visites) & Paysage sonore Web Audio
    await setProgress(0.89, 'Calibrage caméra cinématique & ambiance sonore…');
    const camCtrl = createCameraController(world.camera, world.controls, world, sim, TOURS);
    const audio = createAudioSystem();
    APP.camCtrl = camCtrl;
    APP.audio = audio;

    // État temps solaire lissé
    let targetHour = APP.state.hour;
    let shownHour = APP.state.hour;
    let mapPickCallback = null;

    // 6. Table centrale des actions partagées (UI Core <-> Modules <-> Console)
    const actions = {
      selectPlace(placeOrId, fly = true) {
        const place = resolvePlaceByIdOrObj(placeOrId);
        APP.state.selected = place;
        APP.ui?.showPlaceCard?.(place);
        if (place && fly) {
          camCtrl.flyToPlace(place, 2.3);
        }
        return place;
      },

      inspectPoint(pick) {
        APP.ui?.showPointCard?.(pick);
      },

      setHour(h, instant = false) {
        const next = ((Number(h) % 24) + 24) % 24;
        if (!Number.isFinite(next)) return;
        targetHour = next;
        APP.state.hour = next;
        if (instant) {
          shownHour = next;
          world.applyTime(shownHour, APP.state.month);
          APP.ui?.updateTimeReadout?.(shownHour);
        }
      },

      setWeather(id, opts = {}) {
        const preset = world.setWeather(id, Boolean(opts.instant));
        APP.state.weather = preset.id;
        APP.ui?.syncWeatherUI?.(preset.id);
        // Adapter l'heure recommandée pour Heure Dorée / Nuit Étoilée si l'utilisateur clique le chip
        if (!opts.keepHour && typeof preset.suggestedHour === 'number') {
          APP.ui?.setTimePlaying?.(false);
          actions.setHour(preset.suggestedHour, Boolean(opts.instant));
        }
        return preset;
      },

      setEra(year) {
        const yr = Number(year);
        if (![1960, 1990, 2026, 2030].includes(yr)) return;
        APP.state.era = yr;
        world.setEra(yr);
        landmarks.setEra(yr);
        APP.ui?.syncEraUI?.(yr);

        // En 2030, mettre automatiquement en valeur le Métro L1 si masqué
        if (yr === 2030) {
          world.setMetroVisible(true);
          landmarks.setMetroVisible(true);
          const tgMetro = $('#tgMetro');
          if (tgMetro) tgMetro.checked = true;
        }
        const eraInfo = ERAS.find(e => e.year === yr);
        if (eraInfo) {
          actions.toast(`${eraInfo.label} — ${eraInfo.pop || ''}`.trim(), yr === 2030 ? 'success' : 'info', 2600);
        }
      },

      setOverlay(mode) {
        world.setOverlay(mode);
        APP.state.overlay = world.getOverlay();
        APP.ui?.syncOverlayUI?.(APP.state.overlay);
        if (APP.state.overlay === 'metro') {
          world.setMetroVisible(true);
          landmarks.setMetroVisible(true);
          const tgMetro = $('#tgMetro');
          if (tgMetro) tgMetro.checked = true;
        }
      },

      setQuality(q) {
        world.setQuality(q);
        APP.state.quality = world.getQuality();
        APP.ui?.syncQualityUI?.(APP.state.quality);
      },

      setVE(v) {
        setVE(v);
        APP.state.ve = getVE();
      },

      setMode(mode) {
        const active = camCtrl.setMode(mode);
        APP.state.mode = active;
        APP.ui?.syncModeButtons?.(active);
        if (active === 'drone') {
          actions.toast('Mode Drone FPV actif — ZQSD / WASD pour voler, Échap pour quitter', 'info', 3000);
        } else if (active === 'street') {
          actions.toast('Immersion niveau rue — ZQSD / WASD pour avancer, Échap pour remonter', 'info', 2800);
        }
      },

      openDrawer(tab) {
        APP.ui?.openDrawer?.(tab);
      },

      startTour(tourId) {
        camCtrl.startTour(tourId);
      },

      stopTour() {
        camCtrl.stopTour();
      },

      setLabelsVisible(v) {
        APP.ui?.setLabelsVisible?.(Boolean(v));
      },

      setMapPickMode(mode, cb = null) {
        APP.state.mapPickMode = mode || null;
        mapPickCallback = mode ? cb : null;
        canvas.style.cursor = mode ? 'crosshair' : '';
        // Le mode 'measure' possède déjà sa propre barre flottante #measure-bar
        if (!mode || mode === 'measure') {
          APP.ui?.setMapPickBanner?.(null);
        } else {
          APP.ui?.setMapPickBanner?.(PICK_MESSAGES[mode] || 'Cliquez sur la ville 3D pour sélectionner un point');
        }
      },

      routeToPlace(place) {
        if (!place) return;
        APP.ui?.openDrawer?.('route');
        APP.features?.setRouteDestination?.(place, true);
      },

      openCommandPalette() {
        APP.features?.openCmdPalette?.();
      },

      togglePhotoStudio(force) {
        return APP.features?.togglePhotoStudio?.(typeof force === 'boolean' ? force : undefined);
      },

      toggleMeasure(force) {
        return APP.features?.toggleMeasure?.(typeof force === 'boolean' ? force : undefined);
      },

      toggleShortcuts(force) {
        return APP.features?.toggleShortcuts?.(typeof force === 'boolean' ? force : undefined);
      },

      toast(message, type = 'info', duration = 2800) {
        if (APP.features && typeof APP.features.toast === 'function') {
          APP.features.toast(message, type, duration);
        } else {
          APP.ui?.toast?.(message, type, duration);
        }
      },
    };
    APP.actions = actions;

    // 7. Initialisation UI Core & Modules Interactifs (@ui-modules)
    await setProgress(0.94, 'Assemblage de l\'interface Atlas Spatial & modules interactifs…');
    const ui = createUI(APP);
    APP.ui = ui;

    const minimap = initMinimap($('#minimap-wrap'), APP);
    const analytics = initAnalytics($('#mod-analytics'), APP);
    const features = initFeatures(
      {
        route: $('#mod-route'),
        quiz: $('#mod-quiz'),
        cmdPalette: $('#cmd-palette'),
        photoStudio: $('#photo-studio'),
        measureBar: $('#measure-bar'),
        shortcutsModal: $('#shortcuts-modal'),
        toastRoot: $('#toast-root'),
      },
      APP
    );
    APP.minimap = minimap;
    APP.analytics = analytics;
    APP.features = features;

    // Synchroniser les recommandations d'atmosphère des visites, signets et liens partagés
    bus.on('tour:env', env => {
      if (!env) return;
      if (env.era !== undefined) actions.setEra(env.era);
      if (env.weather) actions.setWeather(env.weather, { keepHour: env.hour !== undefined });
      if (env.hour !== undefined) {
        ui.setTimePlaying(false);
        actions.setHour(env.hour, false);
      }
    });

    // Synchroniser visibilité Métro sur la minimap
    bus.on('metro:visibility', info => {
      if (info && typeof info.visible === 'boolean') {
        minimap?.setMetroVisible?.(info.visible);
      }
    });

    // 8. Gestion des clics sur le canvas 3D (distinction clic franc vs glissement caméra)
    let ptrDown = null;
    canvas.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      ptrDown = { x: e.clientX, y: e.clientY, t: performance.now() };
    });

    canvas.addEventListener('pointerup', e => {
      if (!ptrDown || e.button !== 0) return;
      const distPx = Math.hypot(e.clientX - ptrDown.x, e.clientY - ptrDown.y);
      const elapsedMs = performance.now() - ptrDown.t;
      ptrDown = null;

      // Ignorer les glissements de caméra et les clics en mode Drone FPV
      if (distPx > 6 || elapsedMs > 460) return;
      if (APP.state.mode === 'drone') return;

      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const ndcX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ndcY = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      const pick = world.pickAtNDC(ndcX, ndcY, landmarks.getLandmarkMeshes?.() || []);
      if (!pick) return;

      // (a) Priorité 1 : features.onMapClick (Itinéraire / Mesure 3D / Quiz carte)
      if (features?.onMapClick?.(pick)) {
        audio.playClick('soft');
        return;
      }

      // (b) Priorité 2 : callback personnalisé éventuel hors features.js
      if (mapPickCallback) {
        const cb = mapPickCallback;
        const consumed = cb(pick);
        if (consumed !== false) {
          audio.playClick('soft');
          return;
        }
      }

      // (c) Priorité 3 : si le clic touche un monument nommé connu, ouvrir sa fiche éditoriale
      if (pick.landmarkId) {
        const matched = PLACES.find(p => p.id === pick.landmarkId);
        if (matched) {
          audio.playClick('soft');
          actions.selectPlace(matched, false);
          return;
        }
      }

      // (d) Priorité 4 : inspecter n'importe quel bâtiment OSM ou point de commune
      audio.playClick('soft');
      ui.showPointCard(pick);
    });

    // Redimensionnement réactif
    let lastVW = 0;
    let lastVH = 0;
    function fitViewport() {
      const w = Math.max(1, window.innerWidth);
      const h = Math.max(1, window.innerHeight);
      if (w === lastVW && h === lastVH) return;
      lastVW = w;
      lastVH = h;
      world.resize(w, h);
      ui.invalidateLabelSizes();
    }
    window.addEventListener('resize', fitViewport);

    // 9. Position d'ouverture : état URL #hash ou descente cinématique sur Le Plateau
    const hashRes = camCtrl.applyHashState();
    if (!hashRes?.applied) {
      camCtrl.jumpTo({
        target: LL(5.305, -4.008),
        r: 4600,
        theta: THREE.MathUtils.degToRad(-32),
        phi: THREE.MathUtils.degToRad(30),
      });
    }
    fitViewport();
    world.applyTime(shownHour, APP.state.month);
    ui.updateTimeReadout(shownHour);

    // 10. Boucle de rendu 60 FPS
    const clock = new THREE.Clock();
    let frame = 0;

    function step() {
      fitViewport();
      const dt = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.elapsedTime;
      frame++;

      // Cycle solaire continu ou transition douce vers l'heure choisie
      if (ui.isTimePlaying()) {
        targetHour = (targetHour + dt * 0.55) % 24;
        APP.state.hour = targetHour;
      }
      if (Math.abs(shownHour - targetHour) > 0.0005 || frame < 3) {
        let dh = targetHour - shownHour;
        if (dh > 12) dh -= 24;
        if (dh < -12) dh += 24;
        shownHour = ui.isTimePlaying()
          ? targetHour
          : ((shownHour + dh * Math.min(1, dt * 3.8)) + 24) % 24;
        if (Math.abs(dh) < 0.003) shownHour = targetHour;
        world.applyTime(shownHour, APP.state.month);
        ui.updateTimeReadout(shownHour);
      }

      // Mise à jour caméra, monde, monuments et simulation
      camCtrl.update(dt, elapsed);
      const telemetry = world.update(dt, elapsed, world.camera, world.controls);
      landmarks.update(dt, elapsed);
      sim.update(dt, elapsed, shownHour, APP.state.weather);

      APP.state.fps = telemetry.fps;
      APP.state.drawCalls = telemetry.drawCalls;
      APP.state.triangles = telemetry.triangles;

      // Paysage sonore spatialisé (altitude + proximité océan / forêt du Banco / Plateau)
      if (frame % 10 === 0 && audio.isAmbientOn()) {
        const camLL = vecToLatLon(world.camera.position);
        const altM = Math.max(0, (world.camera.position.y * U) / getVE());
        const distOcean = geoDistanceM(camLL.lat, camLL.lon, 5.242, -3.968);
        const distBanco = geoDistanceM(camLL.lat, camLL.lon, 5.392, -4.053);
        const distPlateau = geoDistanceM(camLL.lat, camLL.lon, 5.325, -4.020);
        audio.update(altM, APP.state.weather, distOcean, distBanco, distPlateau);
      }

      // Rendu post-traité + mises à jour UI & modules
      world.render();
      ui.updateFrame(dt, elapsed, telemetry);
      minimap?.update?.(dt, elapsed);
      analytics?.update?.(telemetry);
      features?.update?.(dt, elapsed);
    }

    function tick() {
      requestAnimationFrame(tick);
      step();
    }

    // 11. Exposer un handle propre pour le débogage et l'audit QA live (@verifier)
    window.ABJ = {
      APP,
      world,
      landmarks,
      sim,
      camCtrl,
      audio,
      ui,
      minimap,
      analytics,
      features,
      data: APP.data,
      state: APP.state,
      actions,
      bus,
      step,
      setHour: (h, instant = true) => actions.setHour(h, instant),
      setWeather: (w, instant = true) => actions.setWeather(w, { instant, keepHour: false }),
      setEra: yr => actions.setEra(yr),
      setOverlay: m => actions.setOverlay(m),
      setQuality: q => actions.setQuality(q),
      selectPlace: (p, fly = true) => actions.selectPlace(p, fly),
      flyTo: (v, d) => camCtrl.flyTo(v, d),
      goHome: () => camCtrl.goHome(),
      getStats: () => ({
        ...world.stats,
        landmarks: landmarks.stats,
        telemetry: sim.getTelemetry(shownHour),
        state: { ...APP.state },
      }),
    };

    // 12. Fin du chargement & descente cinématique
    await setProgress(1, 'Bienvenue à Abidjan · Édition Ultime');
    tick();

    setTimeout(() => {
      $('#loader')?.classList.add('done');
      if (!hashRes?.applied) {
        camCtrl.flyTo(camCtrl.HOME, 3.6);
      }
    }, 320);
  } catch (err) {
    console.error('[Abidjan 3D boot error]', err);
    const loader = $('#loader');
    if (loader) loader.classList.add('done');
    const errEl = $('#err');
    if (errEl) {
      errEl.hidden = false;
      errEl.innerHTML = `<div><strong>Erreur au démarrage d'Abidjan 3D</strong><br><span style="opacity:.75">${String(err?.message || err)}</span></div>`;
    }
  }
}

boot();
