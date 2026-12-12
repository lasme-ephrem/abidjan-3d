// Abidjan 3D — Édition Ultime · Contrôleur de Caméra (Orbite, Drone FPV, Rue, Suivi, Visites, Signets & Partage)
import * as THREE from 'three';
import {
  U, SX, SZ,
  LL, Y, getVE, vecToLatLon,
  clamp, lerp,
  bus, APP,
} from '../core/config.js';

const BOOKMARKS_KEY = 'abidjan3d_ultimate_bookmarks_v1';

const FALLBACK_TOURS = [
  {
    id: 'grand-tour',
    name: "Grand Tour d'Abidjan",
    subtitle: 'Du Plateau à Ébimpé par la lagune',
    icon: '✨',
    durationMin: 3,
    stops: ['plateau', 'tour-f', 'cathedrale', 'pont-ado', 'stade-fhb', 'pyramide', 'ivoire', 'pont-hkb', 'port', 'vridi', 'aeroport', 'pont-4', 'banco', 'ebimpe'],
    timeHour: 16.9,
    weather: 'sun',
    era: 2026,
  },
  {
    id: 'skyline',
    name: 'Skyline & Modernisme',
    subtitle: 'Tours emblématiques du Plateau & Cocody',
    icon: '🏙️',
    durationMin: 2,
    stops: ['tour-f', 'cite-adm', 'cathedrale', 'pyramide', 'postel', 'ccia', 'ivoire'],
    timeHour: 17.8,
    weather: 'golden',
    era: 2026,
  },
  {
    id: 'lagune-ponts',
    name: 'Perle des Lagunes & 5 Ponts',
    subtitle: 'Traversées spectaculaires sur la lagune Ébrié',
    icon: '🌉',
    durationMin: 2,
    stops: ['pont-ado', 'pont-fhb', 'pont-dg', 'pont-hkb', 'pont-4', 'baie-cocody', 'lagune', 'boulay'],
    timeHour: 16.4,
    weather: 'sun',
    era: 2026,
  },
  {
    id: 'abidjan-nuit',
    name: 'Abidjan By Night',
    subtitle: 'Illuminations nocturnes & reflets lagunaires',
    icon: '🌙',
    durationMin: 2,
    stops: ['pont-ado', 'tour-f', 'stade-fhb', 'ivoire', 'port', 'ebimpe'],
    timeHour: 21.2,
    weather: 'clear_night',
    era: 2026,
  },
  {
    id: 'vision-2030',
    name: 'Grand Abidjan 2030',
    subtitle: 'Métro Ligne 1, Tour F achevée & Baie de Cocody',
    icon: '🚀',
    durationMin: 2,
    stops: ['tour-f', 'metro', 'baie-cocody', 'pont-ado', 'aeroport', 'ebimpe'],
    timeHour: 18.2,
    weather: 'golden',
    era: 2030,
  },
];

const _sph = new THREE.Spherical();
const _tmpV1 = new THREE.Vector3();
const _tmpV2 = new THREE.Vector3();
const _tmpV3 = new THREE.Vector3();
const _tmpFwd = new THREE.Vector3();
const _tmpRight = new THREE.Vector3();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');

function isTypingTarget(el) {
  if (!el) return false;
  const tag = (el.tagName || '').toUpperCase();
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || Boolean(el.isContentEditable);
}

export function createCameraController(camera, controls, world, sim, toursData = null) {
  const domEl = controls?.domElement || world?.renderer?.domElement || APP.renderer?.domElement || null;

  const HOME = {
    target: LL(5.318, -4.006),
    r: 1950 / U * 10, // 1950 unités scène = vue d'ensemble historique parfaite
    theta: THREE.MathUtils.degToRad(14),
    phi: THREE.MathUtils.degToRad(57),
  };

  let mode = 'orbit'; // 'orbit' | 'drone' | 'street' | 'follow'
  let flight = null;

  // État Visite Guidée
  let tourState = {
    active: false,
    paused: false,
    tour: null,
    stopIndex: 0,
    dwell: 0,
    dwellMax: 7.5,
  };

  // État Vol Libre (Drone FPV) & Niveau Rue
  const fp = {
    pos: new THREE.Vector3(),
    vel: new THREE.Vector3(),
    yaw: 0,
    pitch: -0.22,
    roll: 0,
    targetRoll: 0,
    streetAltY: Y(16),
    transition: null, // transition fluide d'entrée en mode Rue ou Drone
  };

  // État Suivi Live (Entité mobile ou Trajet A* 3D)
  const follow = {
    active: false,
    kind: null, // 'entity' | 'route'
    entityId: null,
    entityName: '',
    entityType: '',
    entityIcon: '',
    azOffset: 0,
    pitchOffset: 0,
    distScale: 1.0,
    curve: null,
    routeT: 0,
    routeDur: 22,
    routePauseAtEnd: 0,
    smoothPos: new THREE.Vector3(),
    smoothLook: new THREE.Vector3(),
    initialized: false,
  };

  // Clavier & Souris
  const keys = new Set();
  const pointer = {
    down: false,
    lastX: 0,
    lastY: 0,
    movedPx: 0,
  };

  function getPlacesList() {
    return APP.data?.PLACES || (typeof window !== 'undefined' ? window.ABJ_PLACES : null) || [];
  }

  function getToursList() {
    if (Array.isArray(toursData) && toursData.length) return toursData;
    if (Array.isArray(APP.data?.TOURS) && APP.data.TOURS.length) return APP.data.TOURS;
    return FALLBACK_TOURS;
  }

  function resolvePlace(placeOrId) {
    if (!placeOrId) return null;
    if (typeof placeOrId === 'object' && Number.isFinite(placeOrId.lat) && Number.isFinite(placeOrId.lon)) {
      return placeOrId;
    }
    const id = String(placeOrId);
    return getPlacesList().find(p => p.id === id) || null;
  }

  function viewOf(p) {
    const place = resolvePlace(p);
    if (!place) return { ...HOME, target: HOME.target.clone() };
    const [dist, az, pol] = place.v || [1500, 0, 58];
    const h = place.h || place.heightM || 0;
    return {
      target: LL(place.lat, place.lon, h * 0.25),
      r: clamp((dist || 1500) / U, 16, 4800),
      theta: THREE.MathUtils.degToRad(az ?? 0),
      phi: THREE.MathUtils.degToRad(clamp(pol ?? 58, 12, 84)),
    };
  }

  function normalizeView(view) {
    if (!view) return { ...HOME, target: HOME.target.clone() };
    if (view.target instanceof THREE.Vector3) {
      return {
        target: view.target.clone(),
        r: clamp(Number(view.r) || 200, 12, 5200),
        theta: Number.isFinite(view.theta) ? view.theta : 0,
        phi: clamp(Number.isFinite(view.phi) ? view.phi : THREE.MathUtils.degToRad(57), 0.14, THREE.MathUtils.degToRad(84.5)),
      };
    }
    if (Number.isFinite(view.lat) && Number.isFinite(view.lon)) {
      return {
        target: LL(view.lat, view.lon, (view.h || 0) * 0.25),
        r: clamp(Number(view.r ?? (view.dist ? view.dist / U : 220)), 12, 5200),
        theta: Number.isFinite(view.theta) ? view.theta : THREE.MathUtils.degToRad(view.az ?? 14),
        phi: clamp(
          Number.isFinite(view.phi) ? view.phi : THREE.MathUtils.degToRad(view.pol ?? 57),
          0.14,
          THREE.MathUtils.degToRad(84.5)
        ),
      };
    }
    return { ...HOME, target: HOME.target.clone() };
  }

  function syncControlsFromCamera() {
    // Recalculer un controls.target raisonnable devant la caméra lors du passage depuis Drone/Rue → Orbite
    camera.getWorldDirection(_tmpFwd);
    if (camera.position.y < 10 && _tmpFwd.y >= -0.05) {
      _tmpFwd.y = 0;
      if (_tmpFwd.lengthSq() < 1e-4) _tmpFwd.set(0, 0, -1);
      else _tmpFwd.normalize();
      controls.target.copy(camera.position).addScaledVector(_tmpFwd, 50);
      controls.target.y = 0;
    } else {
      let dist = 160;
      if (_tmpFwd.y < -0.05) {
        dist = clamp(-camera.position.y / _tmpFwd.y, 25, 1600);
      }
      controls.target.copy(camera.position).addScaledVector(_tmpFwd, dist);
      controls.target.y = clamp(controls.target.y, 0, 80);
    }
    controls.target.x = clamp(controls.target.x, -SX * 0.56, SX * 0.56);
    controls.target.z = clamp(controls.target.z, -SZ * 0.56, SZ * 0.6);
  }

  function initFpFromCamera() {
    fp.pos.copy(camera.position);
    fp.vel.set(0, 0, 0);
    fp.roll = 0;
    fp.targetRoll = 0;
    camera.getWorldDirection(_tmpFwd);
    // Yaw : 0 regarde vers -Z (Nord), +PI/2 vers -X (Ouest) selon convention Three.js YXZ
    fp.yaw = Math.atan2(-_tmpFwd.x, -_tmpFwd.z);
    fp.pitch = clamp(Math.asin(clamp(_tmpFwd.y, -0.98, 0.98)), -1.35, 1.35);
    fp.transition = null;
  }

  function jumpTo(rawView) {
    const v = normalizeView(rawView);
    flight = null;
    if (mode !== 'orbit') setMode('orbit');
    controls.enabled = true;
    controls.target.copy(v.target);
    _sph.set(v.r, v.phi, v.theta);
    camera.position.setFromSpherical(_sph).add(controls.target);
    camera.up.set(0, 1, 0);
    camera.lookAt(controls.target);
  }

  // ------------------------------------------------------------------
  // 1. VOLS CINÉMATIQUES FLUIDES (flyTo, flyToPlace, goHome)
  // ------------------------------------------------------------------
  function flyTo(rawView, dur = 2.4, onArrive = null) {
    const view = normalizeView(rawView);
    if (mode !== 'orbit') {
      // Quitter proprement drone/street/follow pour exécuter le vol orbital
      const prevMode = mode;
      follow.active = false;
      follow.kind = null;
      fp.transition = null;
      mode = 'orbit';
      APP.state.mode = 'orbit';
      if (prevMode !== 'orbit') {
        syncControlsFromCamera();
        bus.emit('camera:mode', { mode: 'orbit' });
        bus.emit('follow:update', { active: false });
      }
    }

    _sph.setFromVector3(_tmpV1.copy(camera.position).sub(controls.target));
    const r0 = Math.max(2, _sph.radius);
    const r1 = Math.max(2, view.r);
    let dth = view.theta - _sph.theta;
    dth = ((dth + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
    const d = controls.target.distanceTo(view.target);
    const computedDur = Math.max(0.35, dur * clamp(0.7 + d / 2500, 0.8, 1.7));

    flight = {
      t: 0,
      dur: computedDur,
      t0: controls.target.clone(),
      t1: view.target.clone(),
      r0,
      r1,
      th0: _sph.theta,
      dth,
      ph0: clamp(_sph.phi, 0.1, Math.PI * 0.49),
      ph1: view.phi,
      bump: Math.max(0, d * 0.52 - Math.abs(r0 - r1) * 0.3),
      onArrive,
    };
    controls.enabled = false;
  }

  function flyToPlace(placeOrId, dur = 2.4) {
    const p = resolvePlace(placeOrId);
    if (!p) return false;
    flyTo(viewOf(p), dur);
    return true;
  }

  function goHome(dur = 2.4) {
    stopTour();
    stopFollow(false);
    if (mode !== 'orbit') setMode('orbit');
    flyTo(HOME, dur);
  }

  function resetNorth(dur = 1.0) {
    if (mode === 'drone' || mode === 'street') {
      fp.yaw = 0;
      return;
    }
    if (mode === 'follow') {
      follow.azOffset = 0;
      return;
    }
    _sph.setFromVector3(_tmpV1.copy(camera.position).sub(controls.target));
    flyTo({ target: controls.target.clone(), r: _sph.radius, theta: 0, phi: _sph.phi }, dur);
  }

  // ------------------------------------------------------------------
  // 2. 4 MODES CAMÉRA ('orbit', 'drone', 'street', 'follow')
  // ------------------------------------------------------------------
  function setMode(nextMode) {
    const allowed = ['orbit', 'drone', 'street', 'follow'];
    if (!allowed.includes(nextMode)) return mode;
    if (nextMode === mode && nextMode !== 'street') return mode;

    const prevMode = mode;
    flight = null;
    if (nextMode !== 'orbit') stopTour();
    if (nextMode !== 'follow') {
      follow.active = false;
      follow.kind = null;
      follow.initialized = false;
      bus.emit('follow:update', { active: false });
    }

    mode = nextMode;
    APP.state.mode = mode;

    if (mode === 'orbit') {
      fp.transition = null;
      camera.up.set(0, 1, 0);
      if (prevMode === 'street') {
        // Remonter en douceur depuis le niveau rue vers une vue aérienne confortable
        syncControlsFromCamera();
        const curT = controls.target.clone();
        const az = Math.atan2(camera.position.x - curT.x, camera.position.z - curT.z);
        controls.enabled = true;
        flyTo({ target: curT, r: 145, theta: az, phi: THREE.MathUtils.degToRad(58) }, 1.15);
      } else {
        if (prevMode === 'drone' || prevMode === 'follow') syncControlsFromCamera();
        controls.enabled = true;
      }
    } else if (mode === 'drone') {
      controls.enabled = false;
      initFpFromCamera();
      // Si la caméra est très haute (> 700 m), descendre doucement à une altitude drone agréable (~180 m)
      if (fp.pos.y > 45) {
        const dest = controls.target.clone();
        camera.getWorldDirection(_tmpFwd);
        _tmpFwd.y = 0;
        if (_tmpFwd.lengthSq() < 1e-4) _tmpFwd.set(0, 0, -1);
        else _tmpFwd.normalize();
        const startPos = fp.pos.clone();
        const endPos = dest.clone().addScaledVector(_tmpFwd, -65);
        endPos.y = Y(160);
        const endYaw = Math.atan2(-(dest.x - endPos.x), -(dest.z - endPos.z));
        fp.transition = {
          t: 0,
          dur: 1.25,
          p0: startPos,
          p1: endPos,
          y0: fp.yaw,
          y1: endYaw,
          pi0: fp.pitch,
          pi1: -0.22,
        };
      }
    } else if (mode === 'street') {
      controls.enabled = false;
      initFpFromCamera();
      fp.streetAltY = Y(16); // ~16 m de hauteur immersion piéton / balcon
      const anchor = controls.target.clone();
      camera.getWorldDirection(_tmpFwd);
      _tmpFwd.y = 0;
      if (_tmpFwd.lengthSq() < 1e-4) _tmpFwd.set(0, 0, -1);
      else _tmpFwd.normalize();

      // Se placer à ~480 m en retrait devant la cible pour admirer les tours vers le haut
      const endPos = anchor.clone().addScaledVector(_tmpFwd, -46);
      endPos.y = fp.streetAltY;
      endPos.x = clamp(endPos.x, -SX * 0.56, SX * 0.56);
      endPos.z = clamp(endPos.z, -SZ * 0.56, SZ * 0.6);
      const endYaw = Math.atan2(-(anchor.x - endPos.x), -(anchor.z - endPos.z));

      fp.transition = {
        t: 0,
        dur: 1.35,
        p0: fp.pos.clone(),
        p1: endPos,
        y0: fp.yaw,
        y1: endYaw,
        pi0: fp.pitch,
        pi1: 0.14, // Regard légèrement levé vers la skyline (Tour F, Cathédrale, Pont ADO)
      };
    } else if (mode === 'follow') {
      controls.enabled = false;
      follow.initialized = false;
    }

    bus.emit('camera:mode', { mode });
    return mode;
  }

  function getMode() {
    return mode;
  }

  // ------------------------------------------------------------------
  // 3. VISITES GUIDÉES THÉMATIQUES (5 Tours Curatés)
  // ------------------------------------------------------------------
  function emitTourUpdate() {
    const tour = tourState.tour;
    const totalStops = tour?.stops?.length || 0;
    const stopId = tour && totalStops ? tour.stops[tourState.stopIndex % totalStops] : null;
    const stopPlace = stopId ? resolvePlace(stopId) : null;
    bus.emit('tour:update', {
      active: tourState.active,
      paused: tourState.paused,
      tour,
      stopIndex: tourState.stopIndex,
      totalStops,
      stopPlace,
      progress: tourState.active ? clamp(tourState.dwell / tourState.dwellMax, 0, 1) : 0,
    });
  }

  function goToCurrentTourStop() {
    const tour = tourState.tour;
    if (!tour || !tour.stops?.length) return;
    const stopId = tour.stops[tourState.stopIndex % tour.stops.length];
    const place = resolvePlace(stopId);
    tourState.dwell = 0;
    if (place) {
      flyTo(viewOf(place), 2.5);
      bus.emit('tour:stop', {
        place,
        stopIndex: tourState.stopIndex,
        totalStops: tour.stops.length,
        tour,
      });
    }
    emitTourUpdate();
  }

  function startTour(tourId) {
    const list = getToursList();
    if (!list.length) return false;
    const tour = tourId ? (list.find(t => t.id === tourId) || list[0]) : list[0];
    if (!tour || !tour.stops?.length) return false;

    stopFollow(false);
    if (mode !== 'orbit') setMode('orbit');

    tourState = {
      active: true,
      paused: false,
      tour,
      stopIndex: 0,
      dwell: 0,
      dwellMax: 7.5,
    };

    // Recommandations d'atmosphère du circuit (heure / météo / époque)
    if (tour.timeHour !== undefined || tour.weather || tour.era) {
      bus.emit('tour:env', {
        hour: tour.timeHour,
        weather: tour.weather,
        era: tour.era,
      });
    }

    goToCurrentTourStop();
    return true;
  }

  function stopTour() {
    if (!tourState.active) return;
    tourState.active = false;
    tourState.paused = false;
    emitTourUpdate();
  }

  function nextTourStop() {
    if (!tourState.active || !tourState.tour?.stops?.length) return;
    tourState.stopIndex = (tourState.stopIndex + 1) % tourState.tour.stops.length;
    goToCurrentTourStop();
  }

  function prevTourStop() {
    if (!tourState.active || !tourState.tour?.stops?.length) return;
    const n = tourState.tour.stops.length;
    tourState.stopIndex = (tourState.stopIndex - 1 + n) % n;
    goToCurrentTourStop();
  }

  function pauseTour(forcePaused) {
    if (!tourState.active) return false;
    tourState.paused = typeof forcePaused === 'boolean' ? forcePaused : !tourState.paused;
    emitTourUpdate();
    return tourState.paused;
  }

  function isTouring() {
    return tourState.active;
  }

  function getTourState() {
    return { ...tourState };
  }

  // ------------------------------------------------------------------
  // 4. SUIVI EN DIRECT (Entités Mobiles & Survol d'Itinéraire 3D)
  // ------------------------------------------------------------------
  function followEntity(entityId) {
    const entities = sim?.getFollowableEntities?.() || [];
    const target = entityId ? entities.find(e => e.id === entityId) : entities[0];
    if (!target) return false;

    stopTour();
    follow.active = true;
    follow.kind = 'entity';
    follow.entityId = target.id;
    follow.entityName = target.name;
    follow.entityType = target.type;
    follow.entityIcon = target.icon || '📍';
    follow.azOffset = 0.42; // Angle 3/4 cinématique par défaut
    follow.pitchOffset = 0;
    follow.distScale = 1.0;
    follow.curve = null;
    follow.initialized = false;

    setMode('follow');
    bus.emit('follow:update', {
      active: true,
      kind: 'entity',
      entityId: target.id,
      entityName: target.name,
      entityType: target.type,
      icon: follow.entityIcon,
    });
    return true;
  }

  function followRoute(curve) {
    const activeCurve = curve || sim?.getActiveRoute?.()?.curve;
    if (!activeCurve || typeof activeCurve.getPointAt !== 'function') return false;
    const len = activeCurve.getLength();
    if (!Number.isFinite(len) || len < 0.5) return false;

    stopTour();
    follow.active = true;
    follow.kind = 'route';
    follow.entityId = 'active-route';
    follow.entityName = 'Survol de l\'itinéraire 3D';
    follow.entityType = 'route';
    follow.entityIcon = '🧭';
    follow.curve = activeCurve;
    follow.routeT = 0;
    follow.routeDur = clamp(len / 24, 14, 34);
    follow.routePauseAtEnd = 0;
    follow.initialized = false;

    setMode('follow');
    bus.emit('follow:update', {
      active: true,
      kind: 'route',
      entityName: follow.entityName,
      progress: 0,
    });
    return true;
  }

  function stopFollow(switchToOrbit = true) {
    if (!follow.active && mode !== 'follow') return;
    follow.active = false;
    follow.kind = null;
    follow.entityId = null;
    follow.curve = null;
    follow.initialized = false;
    bus.emit('follow:update', { active: false });
    if (switchToOrbit && mode === 'follow') {
      setMode('orbit');
    }
  }

  function getFollowState() {
    return {
      active: follow.active,
      kind: follow.kind,
      entityId: follow.entityId,
      entityName: follow.entityName,
      entityType: follow.entityType,
      icon: follow.entityIcon,
      progress: follow.kind === 'route' ? follow.routeT : 0,
    };
  }

  // ------------------------------------------------------------------
  // 5. SIGNETS CAMÉRA (localStorage) & URL DE PARTAGE (#lat,lon,r,az,pol,h,w,e)
  // ------------------------------------------------------------------
  function getCurrentSphericalView() {
    if (mode === 'drone' || mode === 'street') {
      syncControlsFromCamera();
    }
    _sph.setFromVector3(_tmpV1.copy(camera.position).sub(controls.target));
    const ll = vecToLatLon(controls.target);
    return {
      lat: Number(ll.lat.toFixed(5)),
      lon: Number(ll.lon.toFixed(5)),
      r: Math.round(_sph.radius),
      az: Math.round(THREE.MathUtils.radToDeg(_sph.theta)),
      pol: Math.round(THREE.MathUtils.radToDeg(_sph.phi)),
    };
  }

  function getBookmarks() {
    if (typeof window === 'undefined' || !window.localStorage) return [];
    try {
      const raw = window.localStorage.getItem(BOOKMARKS_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function persistBookmarks(list) {
    if (typeof window === 'undefined' || !window.localStorage) return;
    try {
      window.localStorage.setItem(BOOKMARKS_KEY, JSON.stringify(list));
    } catch { /* ignore quota/private mode */ }
  }

  function saveBookmark(name) {
    const v = getCurrentSphericalView();
    const list = getBookmarks();
    const bm = {
      id: `bm_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      name: (name && String(name).trim()) || `Vue ${list.length + 1} · ${v.lat.toFixed(3)}°N`,
      ...v,
      hour: Number((APP.state?.hour ?? 16.9).toFixed(2)),
      weather: APP.state?.weather || 'sun',
      era: APP.state?.era || 2026,
      createdAt: Date.now(),
    };
    list.unshift(bm);
    persistBookmarks(list.slice(0, 24));
    bus.emit('bookmarks:change', getBookmarks());
    return bm;
  }

  function deleteBookmark(id) {
    const next = getBookmarks().filter(b => b.id !== id);
    persistBookmarks(next);
    bus.emit('bookmarks:change', next);
    return next;
  }

  function applyBookmark(bmOrId) {
    const bm = typeof bmOrId === 'string' ? getBookmarks().find(b => b.id === bmOrId) : bmOrId;
    if (!bm) return false;
    stopTour();
    stopFollow(false);
    flyTo({
      lat: bm.lat,
      lon: bm.lon,
      r: bm.r,
      az: bm.az,
      pol: bm.pol,
    }, 2.0);
    if (bm.hour !== undefined || bm.weather || bm.era) {
      bus.emit('tour:env', { hour: bm.hour, weather: bm.weather, era: bm.era });
    }
    return true;
  }

  function getShareURL() {
    const v = getCurrentSphericalView();
    const h = Number((APP.state?.hour ?? 16.9).toFixed(1));
    const w = APP.state?.weather || 'sun';
    const e = APP.state?.era || 2026;
    const hashStr = `#${v.lat},${v.lon},${v.r},${v.az},${v.pol},${h},${w},${e}`;
    if (typeof window === 'undefined') return hashStr;
    const base = `${window.location.origin}${window.location.pathname}${window.location.search}`;
    return `${base}${hashStr}`;
  }

  function applyHashState() {
    if (typeof window === 'undefined' || !window.location.hash) return { applied: false };
    const raw = window.location.hash.replace(/^#/, '').trim();
    if (!raw) return { applied: false };
    const parts = raw.split(',');
    if (parts.length < 5) return { applied: false };

    const lat = Number(parts[0]);
    const lon = Number(parts[1]);
    const r = Number(parts[2]);
    const az = Number(parts[3]);
    const pol = Number(parts[4]);
    if (![lat, lon, r, az, pol].every(Number.isFinite)) return { applied: false };
    if (lat < 4.5 || lat > 6.5 || lon < -5.5 || lon > -2.5) return { applied: false };

    const hour = parts[5] !== undefined && Number.isFinite(Number(parts[5])) ? clamp(Number(parts[5]), 0, 24) : undefined;
    const validWeathers = new Set(['sun', 'golden', 'harmattan', 'storm', 'clear_night']);
    const weather = parts[6] && validWeathers.has(parts[6]) ? parts[6] : undefined;
    const validEras = new Set([1960, 1990, 2026, 2030]);
    const eraNum = parts[7] !== undefined ? Number(parts[7]) : NaN;
    const era = validEras.has(eraNum) ? eraNum : undefined;

    jumpTo({
      target: LL(lat, lon),
      r: clamp(r, 14, 5000),
      theta: THREE.MathUtils.degToRad(az),
      phi: THREE.MathUtils.degToRad(clamp(pol, 12, 84)),
    });

    const payload = { applied: true, lat, lon, r, az, pol, hour, weather, era };
    if (hour !== undefined || weather || era !== undefined) {
      bus.emit('tour:env', { hour, weather, era });
    }
    return payload;
  }

  // ------------------------------------------------------------------
  // 6. TÉLÉMÉTRIE HUD EN DIRECT (Drone FPV / Rue / Suivi / Orbite)
  // ------------------------------------------------------------------
  function getHudTelemetry() {
    const ll = vecToLatLon(camera.position);
    camera.getWorldDirection(_tmpFwd);

    // Cap boussole : 0° = Nord (-Z), 90° = Est (+X), 180° = Sud (+Z), 270° = Ouest (-X)
    const headingDeg = Math.round(((Math.atan2(_tmpFwd.x, -_tmpFwd.z) * 180) / Math.PI + 360) % 360);
    const pitchDeg = Math.round(THREE.MathUtils.radToDeg(Math.asin(clamp(_tmpFwd.y, -1, 1))));
    const rollDeg = Math.round(THREE.MathUtils.radToDeg(fp.roll));

    // Vitesse en km/h (Drone/Rue : vitesse réelle ; Suivi : estimée)
    let speedKmh = 0;
    if (mode === 'drone' || mode === 'street') {
      speedKmh = Math.round(fp.vel.length() * U * 3.6);
    } else if (mode === 'follow') {
      speedKmh = (follow.entityType === 'air' || follow.entityType === 'heli')
        ? 245
        : follow.entityType === 'metro'
          ? 68
          : follow.entityType === 'route'
            ? 85
            : 26;
    }

    return {
      mode,
      altM: Math.max(0, Math.round((camera.position.y * U) / getVE())),
      speedKmh,
      headingDeg,
      pitchDeg,
      rollDeg,
      lat: ll.lat,
      lon: ll.lon,
      entityName: follow.active ? follow.entityName : '',
      entityIcon: follow.active ? follow.entityIcon : '',
      routeProgress: follow.active && follow.kind === 'route' ? follow.routeT : 0,
    };
  }

  // ------------------------------------------------------------------
  // 7. GESTION CLAVIER & POINTEUR
  // ------------------------------------------------------------------
  function onKeyDown(e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (isTypingTarget(e.target)) return;
    keys.add(e.code);

    // Interrompre un vol ou une visite si l'utilisateur pilote activement
    const moveCodes = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'KeyR', 'KeyF', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
    if (moveCodes.includes(e.code)) {
      if (flight) {
        flight = null;
        if (mode === 'orbit') controls.enabled = true;
      }
      if (tourState.active) stopTour();
      if (mode === 'drone' || mode === 'street') {
        if (e.code === 'Space') e.preventDefault();
      }
    }
  }

  function onKeyUp(e) {
    keys.delete(e.code);
  }

  function onBlur() {
    keys.clear();
    pointer.down = false;
  }

  function onPointerDown(e) {
    pointer.down = true;
    pointer.lastX = e.clientX;
    pointer.lastY = e.clientY;
    pointer.movedPx = 0;
  }

  function onPointerMove(e) {
    if (!pointer.down) return;
    const dx = e.clientX - pointer.lastX;
    const dy = e.clientY - pointer.lastY;
    pointer.lastX = e.clientX;
    pointer.lastY = e.clientY;
    pointer.movedPx += Math.hypot(dx, dy);

    if (mode === 'orbit') {
      if (pointer.movedPx > 6) {
        if (flight) {
          flight = null;
          controls.enabled = true;
        }
        if (tourState.active) stopTour();
      }
    } else if (mode === 'drone' || mode === 'street') {
      fp.transition = null;
      const sens = mode === 'street' ? 0.0036 : 0.0032;
      fp.yaw -= dx * sens;
      fp.pitch = clamp(fp.pitch - dy * sens, mode === 'street' ? -0.45 : -1.35, mode === 'street' ? 1.25 : 1.15);
      if (mode === 'drone') {
        fp.targetRoll = clamp(-dx * 0.012, -0.32, 0.32);
      }
    } else if (mode === 'follow') {
      follow.azOffset -= dx * 0.0055;
      follow.pitchOffset = clamp(follow.pitchOffset + dy * 0.004, -0.35, 0.72);
    }
  }

  function onPointerUp() {
    pointer.down = false;
  }

  function onWheel(e) {
    if (mode === 'orbit') {
      if (flight) {
        flight = null;
        controls.enabled = true;
      }
      if (tourState.active) stopTour();
    } else if (mode === 'street') {
      fp.transition = null;
      fp.streetAltY = clamp(fp.streetAltY + (e.deltaY > 0 ? 0.35 : -0.35), Y(10), Y(65));
    } else if (mode === 'drone') {
      fp.transition = null;
      // Impulsion longitudinale douce à la molette
      camera.getWorldDirection(_tmpFwd);
      fp.vel.addScaledVector(_tmpFwd, e.deltaY < 0 ? 1.8 : -1.8);
    } else if (mode === 'follow') {
      follow.distScale = clamp(follow.distScale * (e.deltaY > 0 ? 1.12 : 0.89), 0.45, 2.8);
    }
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointermove', onPointerMove);
  }
  if (domEl) {
    domEl.addEventListener('pointerdown', onPointerDown);
    domEl.addEventListener('wheel', onWheel, { passive: true });
  }

  // ------------------------------------------------------------------
  // 8. BOUCLE DE MISE À JOUR PAR IMAGE (update(dt, time))
  // ------------------------------------------------------------------
  function stepFlight(dt) {
    if (!flight) return;
    const f = flight;
    f.t = Math.min(1, f.t + dt / f.dur);
    const e = f.t < 0.5 ? 4 * f.t ** 3 : 1 - Math.pow(-2 * f.t + 2, 3) / 2;

    controls.target.lerpVectors(f.t0, f.t1, e);
    const r = Math.exp(lerp(Math.log(f.r0), Math.log(f.r1), e)) + f.bump * Math.sin(Math.PI * e);
    _sph.set(r, lerp(f.ph0, f.ph1, e), f.th0 + f.dth * e);
    camera.position.setFromSpherical(_sph).add(controls.target);
    camera.up.set(0, 1, 0);
    camera.lookAt(controls.target);

    if (f.t >= 1) {
      const cb = f.onArrive;
      flight = null;
      if (mode === 'orbit') controls.enabled = true;
      if (typeof cb === 'function') cb();
    }
  }

  function stepOrbitKeyboard(dt) {
    if (flight || keys.size === 0) return;

    const fwd = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
    const str = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
    const orb = (keys.has('KeyE') ? 1 : 0) - (keys.has('KeyQ') ? 1 : 0);
    const zm = (keys.has('KeyF') ? 1 : 0) - (keys.has('KeyR') ? 1 : 0);
    if (!fwd && !str && !orb && !zm) return;

    const boost = (keys.has('ShiftLeft') || keys.has('ShiftRight')) ? 2.4 : 1.0;
    const dist = camera.position.distanceTo(controls.target);

    if (fwd || str) {
      camera.getWorldDirection(_tmpFwd);
      _tmpFwd.y = 0;
      if (_tmpFwd.lengthSq() < 1e-6) _tmpFwd.set(0, 0, -1);
      else _tmpFwd.normalize();
      _tmpRight.set(-_tmpFwd.z, 0, _tmpFwd.x);

      const panSpeed = clamp(dist * 0.65, 22, 950) * boost * dt;
      _tmpV1.set(0, 0, 0)
        .addScaledVector(_tmpFwd, fwd * panSpeed)
        .addScaledVector(_tmpRight, str * panSpeed);
      controls.target.add(_tmpV1);
      camera.position.add(_tmpV1);
    }

    if (orb || zm) {
      _sph.setFromVector3(_tmpV1.copy(camera.position).sub(controls.target));
      if (orb) _sph.theta += orb * 1.15 * boost * dt;
      if (zm) _sph.radius = clamp(_sph.radius * Math.exp(zm * 1.1 * boost * dt), controls.minDistance || 14, controls.maxDistance || 5200);
      camera.position.setFromSpherical(_sph).add(controls.target);
      camera.lookAt(controls.target);
    }
  }

  function stepDroneOrStreet(dt) {
    // Synchroniser si la minimap (ou un script externe) a téléporté camera.position
    if (Math.abs(camera.position.x - fp.pos.x) > 0.5 || Math.abs(camera.position.z - fp.pos.z) > 0.5) {
      fp.pos.x = camera.position.x;
      fp.pos.z = camera.position.z;
      fp.vel.set(0, 0, 0);
      fp.transition = null;
    }

    // Transition d'entrée douce
    if (fp.transition) {
      const tr = fp.transition;
      tr.t = Math.min(1, tr.t + dt / tr.dur);
      const e = 1 - Math.pow(1 - tr.t, 3);
      fp.pos.lerpVectors(tr.p0, tr.p1, e);
      let dy = tr.y1 - tr.y0;
      dy = ((dy + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
      fp.yaw = tr.y0 + dy * e;
      fp.pitch = lerp(tr.pi0, tr.pi1, e);
      fp.roll = lerp(fp.roll, 0, e);
      if (tr.t >= 1) fp.transition = null;
    } else {
      const isStreet = mode === 'street';
      const boost = (keys.has('ShiftLeft') || keys.has('ShiftRight')) ? 2.5 : 1.0;

      const fwdIn = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
      const strIn = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
      const yawIn = (keys.has('KeyQ') ? 1 : 0) - (keys.has('KeyE') ? 1 : 0);
      const altIn = (keys.has('Space') || keys.has('KeyR') ? 1 : 0) - (keys.has('KeyC') || keys.has('KeyF') ? 1 : 0);

      if (yawIn) fp.yaw += yawIn * 1.25 * dt;

      // Vecteurs directionnels depuis yaw / pitch
      _euler.set(isStreet ? 0 : fp.pitch, fp.yaw, 0, 'YXZ');
      _tmpFwd.set(0, 0, -1).applyEuler(_euler).normalize();
      _tmpRight.set(1, 0, 0).applyEuler(new THREE.Euler(0, fp.yaw, 0, 'YXZ')).normalize();

      const maxSpeed = (isStreet ? 14 : 36) * boost; // ~50 km/h rue (125 sprint), ~130 km/h drone (320 turbo)
      const desiredVel = _tmpV1.set(0, 0, 0);
      if (fwdIn) desiredVel.addScaledVector(_tmpFwd, fwdIn * maxSpeed);
      if (strIn) desiredVel.addScaledVector(_tmpRight, strIn * maxSpeed * 0.85);
      if (!isStreet && altIn) desiredVel.y += altIn * maxSpeed * 0.55;

      const damp = 1 - Math.exp(-(isStreet ? 8.5 : 4.2) * dt);
      fp.vel.lerp(desiredVel, damp);
      fp.pos.addScaledVector(fp.vel, dt);

      if (isStreet) {
        if (altIn) fp.streetAltY = clamp(fp.streetAltY + altIn * 12 * dt, Y(10), Y(65));
        fp.pos.y = lerp(fp.pos.y, fp.streetAltY, 1 - Math.exp(-8 * dt));
        fp.roll = lerp(fp.roll, 0, 1 - Math.exp(-10 * dt));
      } else {
        fp.pos.y = clamp(fp.pos.y, 1.6, 2400);
        // Roulis cinématique doux dans les virages et déplacements latéraux
        const lateralBank = clamp(-strIn * 0.16 + yawIn * 0.18 + fp.targetRoll, -0.34, 0.34);
        fp.roll = lerp(fp.roll, lateralBank, 1 - Math.exp(-5.5 * dt));
        fp.targetRoll = lerp(fp.targetRoll, 0, 1 - Math.exp(-8 * dt));
      }

      fp.pos.x = clamp(fp.pos.x, -SX * 0.62, SX * 0.62);
      fp.pos.z = clamp(fp.pos.z, -SZ * 0.62, SZ * 0.66);
    }

    camera.position.copy(fp.pos);
    _euler.set(fp.pitch, fp.yaw, fp.roll, 'YXZ');
    camera.quaternion.setFromEuler(_euler);

    // Maintenir controls.target devant la caméra pour les ombres, le LOD et la minimap
    camera.getWorldDirection(_tmpV2);
    controls.target.copy(camera.position).addScaledVector(_tmpV2, 90);
    controls.target.y = clamp(controls.target.y, 0, 80);
  }

  function stepFollow(dt) {
    if (!follow.active) return;

    if (follow.kind === 'entity') {
      const entities = sim?.getFollowableEntities?.() || [];
      const ent = entities.find(e => e.id === follow.entityId);
      if (!ent) {
        stopFollow(true);
        return;
      }

      const pos = ent.getPos();
      const dir = ent.getDir();
      dir.y = 0;
      if (dir.lengthSq() < 1e-6) dir.set(1, 0, 0);
      else dir.normalize();

      // Distances adaptées par type de véhicule
      let baseDist = 34;
      let baseHeight = 12;
      if (ent.type === 'air' || ent.type === 'heli') { baseDist = ent.type === 'heli' ? 32 : 44; baseHeight = 14; }
      else if (ent.type === 'sea' || ent.type === 'ship') { baseDist = 72; baseHeight = 24; }
      else if (ent.type === 'ferry') { baseDist = 26; baseHeight = 9; }
      else if (ent.type === 'metro') { baseDist = 32; baseHeight = 12; }

      const dist = baseDist * follow.distScale;
      const heading = Math.atan2(dir.x, dir.z) + Math.PI + follow.azOffset;
      const elev = clamp(0.32 + follow.pitchOffset, 0.08, 1.15);

      const targetCamPos = _tmpV1.set(
        pos.x + Math.sin(heading) * Math.cos(elev) * dist,
        Math.max(1.8, pos.y + Math.sin(elev) * dist + baseHeight * 0.25),
        pos.z + Math.cos(heading) * Math.cos(elev) * dist
      );
      const targetLook = _tmpV2.copy(pos).addScaledVector(dir, dist * 0.22);
      targetLook.y += 1.2;

      // Si l'entité a bouclé son cycle (ex: avion qui repart en début de piste), recaler instantanément
      if (!follow.initialized || follow.smoothLook.distanceToSquared(targetLook) > 14400) {
        follow.smoothPos.copy(targetCamPos);
        follow.smoothLook.copy(targetLook);
        follow.initialized = true;
      } else {
        const k = 1 - Math.exp(-5.5 * dt);
        follow.smoothPos.lerp(targetCamPos, k);
        follow.smoothLook.lerp(targetLook, k);
      }

      camera.position.copy(follow.smoothPos);
      camera.up.set(0, 1, 0);
      camera.lookAt(follow.smoothLook);
      controls.target.copy(pos);
    } else if (follow.kind === 'route' && follow.curve) {
      if (follow.routeT < 1) {
        follow.routeT = Math.min(1, follow.routeT + dt / follow.routeDur);
      } else {
        follow.routePauseAtEnd += dt;
        if (follow.routePauseAtEnd > 1.8) {
          bus.emit('follow:complete', { kind: 'route' });
          stopFollow(true);
          return;
        }
      }

      const t = follow.routeT;
      const pt = follow.curve.getPointAt(t);
      const aheadPt = follow.curve.getPointAt(Math.min(1, t + 0.045));
      const tg = follow.curve.getTangentAt(t);
      tg.y = 0;
      if (tg.lengthSq() < 1e-6) tg.set(0, 0, -1);
      else tg.normalize();

      const camHeight = 24 * follow.distScale;
      const backDist = 38 * follow.distScale;
      const desiredCam = _tmpV1.copy(pt).addScaledVector(tg, -backDist);
      desiredCam.y = Math.max(pt.y + camHeight, 12);

      const desiredLook = _tmpV2.copy(aheadPt);
      desiredLook.y += 2.0;

      if (!follow.initialized) {
        follow.smoothPos.copy(desiredCam);
        follow.smoothLook.copy(desiredLook);
        follow.initialized = true;
      } else {
        const k = 1 - Math.exp(-4.2 * dt);
        follow.smoothPos.lerp(desiredCam, k);
        follow.smoothLook.lerp(desiredLook, k);
      }

      camera.position.copy(follow.smoothPos);
      camera.up.set(0, 1, 0);
      camera.lookAt(follow.smoothLook);
      controls.target.copy(pt);
    }
  }

  function update(dt, time = 0) {
    const safeDt = clamp(dt || 0, 0, 0.06);

    if (mode === 'orbit') {
      stepFlight(safeDt);
      if (!flight) {
        stepOrbitKeyboard(safeDt);
        controls.update();
        const t = controls.target;
        t.x = clamp(t.x, -SX * 0.56, SX * 0.56);
        t.z = clamp(t.z, -SZ * 0.56, SZ * 0.6);
        t.y = clamp(t.y, 0, 95);

        // Orbite douce pendant l'arrêt d'une visite guidée
        if (tourState.active && !tourState.paused) {
          tourState.dwell += safeDt;
          _sph.setFromVector3(_tmpV1.copy(camera.position).sub(controls.target));
          _sph.theta += safeDt * 0.065;
          camera.position.setFromSpherical(_sph).add(controls.target);
          camera.lookAt(controls.target);
          if (tourState.dwell >= tourState.dwellMax) {
            nextTourStop();
          }
        }
      }
    } else if (mode === 'drone' || mode === 'street') {
      stepDroneOrStreet(safeDt);
    } else if (mode === 'follow') {
      stepFollow(safeDt);
    }
  }

  return {
    flyTo,
    flyToPlace,
    goHome,
    setMode,
    getMode,
    startTour,
    stopTour,
    nextTourStop,
    prevTourStop,
    pauseTour,
    followEntity,
    followRoute,
    stopFollow,
    saveBookmark,
    getBookmarks,
    deleteBookmark,
    applyHashState,
    getShareURL,
    getHudTelemetry,
    update,
    // Helpers additionnels pratiques
    viewOf,
    HOME,
    jumpTo,
    isTouring,
    getTourState,
    getFollowState,
    applyBookmark,
    resetNorth,
  };
}
