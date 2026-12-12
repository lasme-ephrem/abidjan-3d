// Abidjan 3D — Édition Ultime · Noyau UI, étiquettes 3D, tiroir, fiches éditoriales & HUD
import * as THREE from 'three';
import {
  U, BASE_VE, LL, getVE, clamp,
  bus,
} from '../core/config.js';

const FAVS_KEY = 'abidjan3d_ultimate_favorites_v1';

const TIME_NAMES = [
  [0, 'Nuit profonde'],
  [5.2, 'Avant l\'aube'],
  [6.1, 'Lever du soleil'],
  [7.6, 'Matinée lumineuse'],
  [11.3, 'Zénith tropical'],
  [14.5, 'Après-midi'],
  [16.7, 'Fin d\'après-midi'],
  [17.8, 'Heure dorée'],
  [18.5, 'Crépuscule lagunaire'],
  [19.5, 'Soirée à Babi'],
  [21.2, 'Nuit d\'Abidjan'],
];

const DRAWER_META = {
  explore: { title: 'Explorer Abidjan', badge: '' },
  tours: { title: 'Visites guidées', badge: '5 circuits' },
  route: { title: 'Itinéraire 3D', badge: 'A* live' },
  analytics: { title: 'Observatoire urbain', badge: '13 communes' },
  live: { title: 'Suivi en direct', badge: 'Temps réel' },
  quiz: { title: 'Défi Babi', badge: 'Quiz 3D' },
};

const HEIGHT_BENCHMARKS = [
  { id: 'pyramide', name: 'La Pyramide', m: 62 },
  { id: 'ivoire', name: 'Hôtel Ivoire', m: 84 },
  { id: 'eiffel', name: 'Tour Eiffel (réf.)', m: 330 },
  { id: 'tour-f', name: 'Tour F (Abidjan)', m: 421 },
];

const CARDINAL_PTS = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'];

const $ = sel => document.querySelector(sel);
const $$ = sel => Array.from(document.querySelectorAll(sel));

function normStr(s) {
  return String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function isTyping(el) {
  if (!el) return false;
  const tag = (el.tagName || '').toUpperCase();
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || Boolean(el.isContentEditable);
}

function fmtGPS(lat, lon) {
  const ns = lat >= 0 ? 'N' : 'S';
  const ew = lon >= 0 ? 'E' : 'W';
  return `${Math.abs(lat).toFixed(4)}° ${ns} · ${Math.abs(lon).toFixed(4)}° ${ew}`;
}

function parseHeightM(place) {
  if (!place) return 0;
  if (Number.isFinite(place.heightM) && place.heightM > 0) return Math.round(place.heightM);
  if (Array.isArray(place.f)) {
    for (const [k, v] of place.f) {
      const kl = normStr(k);
      if (kl.includes('hauteur') || kl.includes('tour') || kl.includes('pylone')) {
        const m = String(v).match(/(\d+(?:[.,]\d+)?)\s*m\b/i);
        if (m) return Math.round(parseFloat(m[1].replace(',', '.')));
      }
    }
  }
  return 0;
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function createUI(app) {
  const PLACES = app.data?.PLACES || [];
  const CATS = app.data?.CATS || {};
  const TOURS = app.data?.TOURS || [];
  const METRO_STATIONS = app.data?.METRO_STATIONS || [];

  // État UI local
  let activeTab = 'explore';
  let drawerOpen = typeof window !== 'undefined' ? window.innerWidth >= 980 : true;
  let catFilter = 'all';
  let favOnly = false;
  let sortMode = 'featured';
  let selectedPlace = null;
  let inspectedPoint = null;
  let hoveredPlace = null;
  let timePlaying = false;
  let tourAutoAudio = false;
  let labelsVisible = true;
  let cinemaMode = false;
  let layersOpen = false;
  let lastHudTick = 0;

  // Favoris persistés
  let favorites = new Set();
  try {
    const raw = localStorage.getItem(FAVS_KEY);
    if (raw) {
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) favorites = new Set(arr);
    }
  } catch { /* ignore storage errors */ }

  function saveFavorites() {
    try {
      localStorage.setItem(FAVS_KEY, JSON.stringify([...favorites]));
    } catch { /* ignore */ }
  }

  // Toast unifié (délègue à features.toast si monté, sinon fallback natif)
  function toast(message, type = 'info', durationMs = 2800) {
    if (app.features && typeof app.features.toast === 'function') {
      app.features.toast(message, type, durationMs);
      return;
    }
    const root = $('#toast-root');
    if (!root) return;
    const el = document.createElement('div');
    el.className = `abj-toast ${type === 'success' ? 'success' : type === 'warn' ? 'warn' : ''}`;
    el.textContent = message;
    root.appendChild(el);
    setTimeout(() => {
      el.style.transition = 'opacity 0.25s ease, transform 0.25s ease';
      el.style.opacity = '0';
      el.style.transform = 'translateY(8px)';
      setTimeout(() => el.remove(), 260);
    }, durationMs);
  }

  // =========================================================================
  // 1. TIROIR & RAIL VERTICAL
  // =========================================================================
  const drawerEl = $('#drawer');
  const railBtns = $$('#rail .rail-btn');

  function syncDrawerDOM() {
    if (!drawerEl) return;
    drawerEl.classList.toggle('collapsed', !drawerOpen);
    railBtns.forEach(btn => {
      btn.classList.toggle('on', drawerOpen && btn.dataset.tab === activeTab);
    });
    $$('#drawer .drawer-pane').forEach(p => {
      const match = p.id === `pane-${activeTab}`;
      p.hidden = !match;
      p.classList.toggle('active', match);
    });
    const meta = DRAWER_META[activeTab] || { title: 'Abidjan 3D', badge: '' };
    const titleEl = $('#drawerTitle');
    const countEl = $('#drawerCount');
    if (titleEl) titleEl.textContent = meta.title;
    if (countEl) {
      if (activeTab === 'explore') {
        countEl.textContent = `${PLACES.length}`;
      } else {
        countEl.textContent = meta.badge;
      }
    }
    if (activeTab === 'live') renderLiveList();
    if (activeTab === 'analytics') app.analytics?.refresh?.();
  }

  function openDrawer(tab = null) {
    if (tab === null) {
      drawerOpen = false;
      app.state.activeDrawerTab = null;
      syncDrawerDOM();
      return;
    }
    if (!DRAWER_META[tab]) return;
    activeTab = tab;
    drawerOpen = true;
    app.state.activeDrawerTab = tab;
    syncDrawerDOM();
  }

  function toggleRailTab(tab) {
    app.audio?.playClick?.('soft');
    if (drawerOpen && activeTab === tab) {
      drawerOpen = false;
      app.state.activeDrawerTab = null;
    } else {
      activeTab = tab;
      drawerOpen = true;
      app.state.activeDrawerTab = tab;
    }
    syncDrawerDOM();
  }

  railBtns.forEach(btn => {
    btn.addEventListener('click', () => toggleRailTab(btn.dataset.tab));
  });
  $('#btnDrawerClose')?.addEventListener('click', () => {
    drawerOpen = false;
    app.state.activeDrawerTab = null;
    syncDrawerDOM();
  });

  // =========================================================================
  // 2. EXPLORATEUR DES 70+ LIEUX (8 catégories, recherche, tri, favoris)
  // =========================================================================
  function buildCategoryTabs() {
    const tabsEl = $('#tabs');
    if (!tabsEl) return;
    const entries = Object.entries(CATS);
    tabsEl.innerHTML =
      `<button data-t="all" class="on" type="button">Tout (${PLACES.length})</button>` +
      entries
        .map(([k, c]) => {
          const cnt = PLACES.filter(p => p.c === k).length;
          return `<button data-t="${escapeHtml(k)}" type="button">${escapeHtml(c.i || '')} ${escapeHtml(c.n)} <span style="opacity:.65">${cnt}</span></button>`;
        })
        .join('');

    tabsEl.addEventListener('click', e => {
      const b = e.target.closest('button[data-t]');
      if (!b) return;
      catFilter = b.dataset.t;
      $$('#tabs button').forEach(x => x.classList.toggle('on', x === b));
      app.audio?.playClick?.('soft');
      renderPlaceList();
    });
  }

  function getFilteredPlaces() {
    const q = normStr($('#search')?.value?.trim() || '');
    let items = PLACES.filter(p => {
      if (catFilter !== 'all' && p.c !== catFilter) return false;
      if (favOnly && !favorites.has(p.id)) return false;
      if (!q) return true;
      const hay = normStr(
        `${p.n} ${p.d || ''} ${p.commune || ''} ${(p.tags || []).join(' ')} ${CATS[p.c]?.n || ''}`
      );
      return hay.includes(q);
    });

    if (sortMode === 'name') {
      items = items.slice().sort((a, b) => a.n.localeCompare(b.n, 'fr'));
    } else if (sortMode === 'height') {
      items = items.slice().sort((a, b) => parseHeightM(b) - parseHeightM(a) || a.n.localeCompare(b.n, 'fr'));
    } else if (sortMode === 'era') {
      items = items.slice().sort((a, b) => (a.year || a.era || 2026) - (b.year || b.era || 2026));
    }
    return items;
  }

  function renderPlaceList() {
    const listEl = $('#list');
    if (!listEl) return;
    const items = getFilteredPlaces();
    if (activeTab === 'explore' && $('#drawerCount')) {
      $('#drawerCount').textContent = `${items.length}`;
    }

    if (!items.length) {
      listEl.innerHTML = `<li class="empty">${
        favOnly ? 'Aucun favori enregistré. Cliquez sur ★ pour en ajouter.' : 'Aucun lieu ne correspond à votre filtre.'
      }</li>`;
      return;
    }

    listEl.innerHTML = items
      .map(p => {
        const cat = CATS[p.c] || { i: '📍', n: p.c };
        const isSel = selectedPlace && selectedPlace.id === p.id;
        const isFav = favorites.has(p.id);
        const hm = parseHeightM(p);
        const rightTag = p.wip
          ? `<span class="badge badge-cyan">${escapeHtml(p.wip)}</span>`
          : p.era === 2030
            ? `<span class="badge badge-teal mono">2030</span>`
            : hm >= 40
              ? `<span class="badge mono">${hm} m</span>`
              : '';
        const sub = p.commune && p.c !== 'commune' ? `${cat.n} · ${p.commune}` : cat.n;
        return `<li data-id="${escapeHtml(p.id)}" class="${isSel ? 'sel' : ''}" tabindex="0">
          <div class="dot">${escapeHtml(cat.i || '📍')}</div>
          <div class="p-main">
            <div class="nm">${escapeHtml(p.n)}</div>
            <div class="ct">${escapeHtml(sub)}</div>
          </div>
          <div class="p-right">
            ${rightTag}
            <button class="fav-mini ${isFav ? 'on' : ''}" data-fav="${escapeHtml(p.id)}" type="button" title="Favori" aria-label="Favori">${isFav ? '★' : '☆'}</button>
          </div>
        </li>`;
      })
      .join('');
  }

  function toggleFavorite(placeId) {
    if (!placeId) return;
    if (favorites.has(placeId)) {
      favorites.delete(placeId);
      toast('Retiré des favoris', 'info', 1800);
    } else {
      favorites.add(placeId);
      toast('Ajouté aux favoris ★', 'success', 1800);
    }
    saveFavorites();
    renderPlaceList();
    syncCardFavorite();
  }

  $('#search')?.addEventListener('input', renderPlaceList);
  $('#btnFavOnly')?.addEventListener('click', () => {
    favOnly = !favOnly;
    $('#btnFavOnly')?.classList.toggle('on', favOnly);
    renderPlaceList();
  });
  $('#sortPlaces')?.addEventListener('change', e => {
    sortMode = e.target.value;
    renderPlaceList();
  });

  const listEl = $('#list');
  if (listEl) {
    listEl.addEventListener('click', e => {
      const favBtn = e.target.closest('button[data-fav]');
      if (favBtn) {
        e.stopPropagation();
        toggleFavorite(favBtn.dataset.fav);
        return;
      }
      const li = e.target.closest('li[data-id]');
      if (!li) return;
      const p = PLACES.find(x => x.id === li.dataset.id);
      if (p) {
        app.camCtrl?.stopTour?.();
        app.actions.selectPlace(p, true);
        if (window.innerWidth < 860) {
          drawerOpen = false;
          syncDrawerDOM();
        }
      }
    });
    listEl.addEventListener('keydown', e => {
      if (e.key !== 'Enter') return;
      const li = e.target.closest('li[data-id]');
      if (!li) return;
      const p = PLACES.find(x => x.id === li.dataset.id);
      if (p) {
        app.camCtrl?.stopTour?.();
        app.actions.selectPlace(p, true);
      }
    });
    listEl.addEventListener('pointerover', e => {
      const li = e.target.closest('li[data-id]');
      const p = li ? PLACES.find(x => x.id === li.dataset.id) : null;
      hoverPlace(p);
    });
    listEl.addEventListener('pointerleave', () => hoverPlace(null));
  }

  // =========================================================================
  // 3. VISITES GUIDÉES THÉMATIQUES (5 circuits)
  // =========================================================================
  function renderToursList() {
    const root = $('#toursList');
    if (!root) return;
    const activeTourId = app.camCtrl?.getTourState?.()?.active ? app.camCtrl.getTourState().tour?.id : null;
    root.innerHTML = TOURS.map(t => {
      const isActive = activeTourId === t.id;
      const stopsCount = (t.stops || []).length;
      const eraTag = t.era ? `<span class="badge mono">${t.era}</span>` : '';
      return `<div class="tour-card ${isActive ? 'active' : ''}" data-tour="${escapeHtml(t.id)}">
        <div class="tour-card-top">
          <div class="tour-card-ico">${escapeHtml(t.icon || '✨')}</div>
          <div>
            <div class="tour-card-title">${escapeHtml(t.name)}</div>
            <div class="tour-card-sub">${escapeHtml(t.subtitle || '')}</div>
          </div>
        </div>
        <div class="tour-card-foot">
          <div class="tour-pills">
            <span class="badge mono">${stopsCount} étapes</span>
            <span class="badge mono">~${t.durationMin || 2} min</span>
            ${eraTag}
          </div>
          <button class="${isActive ? 'btn-ghost' : 'btn-primary'} btn-xs" data-launch-tour="${escapeHtml(t.id)}" type="button">
            ${isActive ? '■ Arrêter' : '▶ Lancer'}
          </button>
        </div>
      </div>`;
    }).join('');
  }

  $('#toursList')?.addEventListener('click', e => {
    const btn = e.target.closest('[data-launch-tour]');
    if (!btn) return;
    const id = btn.dataset.launchTour;
    const st = app.camCtrl?.getTourState?.();
    if (st?.active && st.tour?.id === id) {
      app.actions.stopTour();
    } else {
      app.actions.startTour(id);
      if (window.innerWidth < 860) {
        drawerOpen = false;
        syncDrawerDOM();
      }
    }
  });

  // =========================================================================
  // 4. SUIVI EN DIRECT (Avions, Hélicoptère, Cargo, Bateaux-Bus, Métro L1)
  // =========================================================================
  function renderLiveList() {
    const root = $('#liveList');
    if (!root) return;
    const entities = app.sim?.getFollowableEntities?.() || [];
    const activeId = app.camCtrl?.getFollowState?.()?.active ? app.camCtrl.getFollowState().entityId : null;

    const typeLabels = {
      air: 'Trafic aérien · ABJ',
      heli: 'Survol panoramique',
      ship: 'Maritime · Canal de Vridi',
      ferry: 'Transport lagunaire STL/SOTRA',
      metro: 'Métro d\'Abidjan · Ligne 1',
      boat: 'Navigation lagunaire',
    };

    if (!entities.length) {
      root.innerHTML = `<div class="mod-card" style="color:var(--mut)">Aucun véhicule suivi disponible.</div>`;
      return;
    }

    root.innerHTML = entities
      .map(ent => {
        const isActive = activeId === ent.id;
        return `<div class="live-item ${isActive ? 'active' : ''}">
          <div class="live-ico">${escapeHtml(ent.icon || '🛰️')}</div>
          <div class="live-meta">
            <div class="live-name">${escapeHtml(ent.name)}</div>
            <div class="live-type">${escapeHtml(typeLabels[ent.type] || 'Mobile en direct')}</div>
          </div>
          <button class="${isActive ? 'btn-ghost' : 'btn-teal'} btn-xs" data-follow-id="${escapeHtml(ent.id)}" type="button">
            ${isActive ? 'Quitter' : 'Suivre'}
          </button>
        </div>`;
      })
      .join('');
  }

  $('#liveList')?.addEventListener('click', e => {
    const btn = e.target.closest('[data-follow-id]');
    if (!btn) return;
    const id = btn.dataset.followId;
    const st = app.camCtrl?.getFollowState?.();
    if (st?.active && st.entityId === id) {
      app.camCtrl?.stopFollow?.();
    } else {
      app.camCtrl?.followEntity?.(id);
      if (window.innerWidth < 860) {
        drawerOpen = false;
        syncDrawerDOM();
      }
    }
    renderLiveList();
  });

  // =========================================================================
  // 5. FICHE ÉDITORIALE MONUMENT / INSPECTION DE POINT 3D
  // =========================================================================
  function syncCardFavorite() {
    const btn = $('#cardFav');
    if (!btn) return;
    if (!selectedPlace) {
      btn.hidden = true;
      return;
    }
    btn.hidden = false;
    const on = favorites.has(selectedPlace.id);
    btn.classList.toggle('on', on);
    btn.textContent = on ? '★' : '☆';
    btn.title = on ? 'Retirer des favoris' : 'Ajouter aux favoris';
  }

  function renderHeightComparator(targetName, heightM, placeId = null) {
    const box = $('#cardHeightBox');
    const barsEl = $('#cardHeightBars');
    const valEl = $('#cardHeightLabel');
    if (!box || !barsEl) return;

    if (!heightM || heightM < 12) {
      box.hidden = true;
      return;
    }
    box.hidden = false;
    if (valEl) valEl.textContent = `${heightM} m`;

    const rows = HEIGHT_BENCHMARKS.filter(b => b.id !== placeId).map(b => ({ ...b, isTarget: false }));
    rows.push({ id: placeId || '_target', name: targetName, m: heightM, isTarget: true });
    rows.sort((a, b) => a.m - b.m);
    const maxM = Math.max(421, ...rows.map(r => r.m));

    barsEl.innerHTML = rows
      .map(r => {
        const pct = clamp((r.m / maxM) * 100, 3, 100).toFixed(1);
        return `<div class="hb-row ${r.isTarget ? 'is-target' : ''}">
          <span class="hb-name" title="${escapeHtml(r.name)}">${escapeHtml(r.name)}</span>
          <div class="hb-track"><div class="hb-fill" style="width:${pct}%"></div></div>
          <span class="hb-m mono">${r.m} m</span>
        </div>`;
      })
      .join('');
  }

  function setCardMedia(imgPath, categoryClass, altText) {
    const media = $('#cardMedia');
    const img = $('#cardImg');
    if (!media || !img) return;
    media.className = `card-media media-cat-${categoryClass || 'monument'}`;

    if (imgPath) {
      img.hidden = false;
      img.alt = altText || '';
      // Relancer proprement l'animation Ken-Burns
      img.style.animation = 'none';
      img.onerror = () => { img.hidden = true; };
      img.src = imgPath;
      void img.offsetWidth;
      img.style.animation = '';
    } else {
      img.hidden = true;
      img.removeAttribute('src');
    }
  }

  function showPlaceCard(place) {
    const card = $('#card');
    selectedPlace = place || null;
    inspectedPoint = null;
    app.state.selected = selectedPlace;

    // Synchroniser liste & étiquettes 3D
    $$('#list li').forEach(li => li.classList.toggle('sel', Boolean(place && li.dataset.id === place.id)));
    for (const l of labels) l.el.classList.toggle('sel', l.place === place);

    if (!place) {
      if (card) card.hidden = true;
      app.landmarks?.placeBeacon?.(null);
      app.audio?.stopSpeech?.();
      syncAudioGuideBtn();
      return;
    }

    const cat = CATS[place.c] || { n: place.c || 'Repère', i: '📍' };
    setCardMedia(place.img || '', place.c, place.n);

    $('#cardCat').textContent = `${cat.i || ''} ${cat.n}`.trim();
    const eraEl = $('#cardEra');
    if (eraEl) {
      if (place.wip) {
        eraEl.hidden = false;
        eraEl.textContent = place.wip;
      } else if (place.era === 2030) {
        eraEl.hidden = false;
        eraEl.textContent = 'Vision 2030';
      } else if (place.year) {
        eraEl.hidden = false;
        eraEl.textContent = String(place.year);
      } else {
        eraEl.hidden = true;
      }
    }

    $('#cardName').textContent = place.n;
    $('#cardDesc').textContent = place.d || '';

    const facts = Array.isArray(place.f) ? place.f.slice() : [];
    if (place.commune && place.c !== 'commune' && !facts.some(([k]) => normStr(k) === 'commune')) {
      facts.push(['Commune', place.commune]);
    }
    $('#cardFacts').innerHTML = facts
      .map(([k, v]) => `<span><b>${escapeHtml(k)}</b>${escapeHtml(v)}</span>`)
      .join('');

    const hm = parseHeightM(place);
    renderHeightComparator(place.n, hm, place.id);

    const footEl = $('#cardFoot');
    if (footEl) {
      footEl.textContent = `${place.note || 'Données OpenStreetMap · Abidjan 3D'} · ${fmtGPS(place.lat, place.lon)}`;
      footEl.classList.toggle('now', Boolean(place.wip || place.era === 2030));
    }

    $('#btnCardAudio').hidden = false;
    syncCardFavorite();
    syncAudioGuideBtn();

    if (card) {
      card.hidden = true;
      void card.offsetWidth;
      card.hidden = false;
    }

    // Mettre en évidence la commune correspondante le cas échéant
    if (place.c === 'commune') {
      app.world?.highlightCommune?.(place.n);
    } else if (place.commune) {
      app.world?.highlightCommune?.(place.commune);
    }

    app.landmarks?.placeBeacon?.(place, false);
    bus.emit('place:select', place);
  }

  function showPointCard(pick) {
    if (!pick || !Number.isFinite(pick.lat) || !Number.isFinite(pick.lon)) return;
    const card = $('#card');
    selectedPlace = null;
    inspectedPoint = pick;
    app.state.selected = null;

    $$('#list li').forEach(li => li.classList.remove('sel'));
    for (const l of labels) l.el.classList.remove('sel');

    const isWater = pick.hitType === 'water' || app.world?.isWaterLatLon?.(pick.lat, pick.lon);
    const hasBuilding = pick.hitType === 'building' || pick.hitType === 'landmark' || (pick.buildingHeightM && pick.buildingHeightM > 2);
    const hM = hasBuilding ? Math.max(4, Math.round(pick.buildingHeightM || 10)) : 0;
    const floors = hM ? Math.max(1, Math.round(hM / 3.3)) : 0;
    const commune = pick.communeName || (isWater ? 'Lagune Ébrié / Littoral' : 'District d\'Abidjan');

    setCardMedia('', 'point', commune);
    $('#cardCat').textContent = hasBuilding ? '🏢 Bâtiment OSM' : isWater ? '🌊 Plan d\'eau' : '📍 Inspection du point';
    const eraEl = $('#cardEra');
    if (eraEl) {
      eraEl.hidden = !hM;
      eraEl.textContent = hM ? `≈ ${hM} m` : '';
    }

    $('#cardName').textContent = hasBuilding ? `Bâtiment · ${commune}` : isWater ? 'Lagune Ébrié & Eaux' : commune;
    $('#cardDesc').textContent = hasBuilding
      ? `Structure 3D extraite d'OpenStreetMap dans la commune de ${commune}. Hauteur estimée d'environ ${hM} mètres (${floors} ${floors > 1 ? 'niveaux' : 'niveau'}).`
      : isWater
        ? `Surface aquatique d'Abidjan aux coordonnées ${fmtGPS(pick.lat, pick.lon)}. Cliquez sur un navire dans « Direct » pour naviguer sur la lagune.`
        : `Point géographique situé dans la commune de ${commune}. Vous pouvez tracer un itinéraire 3D vers ce point ou le mesurer.`;

    const facts = [
      ['Commune', commune],
      ['Latitude', `${pick.lat.toFixed(5)}° N`],
      ['Longitude', `${Math.abs(pick.lon).toFixed(5)}° W`],
    ];
    if (hM) facts.push(['Hauteur est.', `≈ ${hM} m (~R+${Math.max(0, floors - 1)})`]);

    $('#cardFacts').innerHTML = facts
      .map(([k, v]) => `<span><b>${escapeHtml(k)}</b>${escapeHtml(v)}</span>`)
      .join('');

    renderHeightComparator(hasBuilding ? 'Ce bâtiment' : commune, hM >= 12 ? hM : 0, '_picked');
    $('#btnCardAudio').hidden = true;
    syncCardFavorite();

    const footEl = $('#cardFoot');
    if (footEl) {
      footEl.textContent = 'Inspection interactive sur maillage 3D OpenStreetMap.';
      footEl.classList.remove('now');
    }

    if (card) {
      card.hidden = true;
      void card.offsetWidth;
      card.hidden = false;
    }

    if (pick.communeName) app.world?.highlightCommune?.(pick.communeName);
    app.landmarks?.placeBeacon?.({ lat: pick.lat, lon: pick.lon, h: hM || 15, v: [500] }, true);
  }

  function syncAudioGuideBtn() {
    const btn = $('#btnCardAudio');
    if (!btn) return;
    const speaking = Boolean(app.audio?.isSpeaking?.());
    btn.classList.toggle('speaking', speaking);
    btn.innerHTML = speaking ? '<span>⏹</span> Arrêter' : '<span>🔊</span> Audio-guide';
  }

  $('#cardClose')?.addEventListener('click', () => {
    app.camCtrl?.stopTour?.();
    showPlaceCard(null);
  });
  $('#cardFav')?.addEventListener('click', () => {
    if (selectedPlace) toggleFavorite(selectedPlace.id);
  });
  $('#btnCardAudio')?.addEventListener('click', () => {
    if (!selectedPlace || !app.audio) return;
    if (app.audio.isSpeaking?.()) {
      app.audio.stopSpeech?.();
    } else {
      app.audio.speakPlace?.(selectedPlace);
    }
    setTimeout(syncAudioGuideBtn, 80);
  });
  $('#btnCardRoute')?.addEventListener('click', () => {
    const target = selectedPlace || (inspectedPoint
      ? {
          id: '_custom_point',
          n: inspectedPoint.communeName ? `Point · ${inspectedPoint.communeName}` : 'Point sélectionné',
          lat: inspectedPoint.lat,
          lon: inspectedPoint.lon,
        }
      : null);
    if (target) app.actions.routeToPlace(target);
  });
  $('#btnCardCloseView')?.addEventListener('click', () => {
    const t = selectedPlace || inspectedPoint;
    if (!t) return;
    const baseDist = selectedPlace?.v?.[0] ? Math.max(240, selectedPlace.v[0] * 0.42) : 340;
    const az = selectedPlace?.v?.[1] ?? 32;
    const hm = selectedPlace ? (parseHeightM(selectedPlace) || selectedPlace.h || 20) : (inspectedPoint?.buildingHeightM || 20);
    app.camCtrl?.flyTo?.({
      target: LL(t.lat, t.lon, hm * 0.35),
      r: baseDist / U,
      theta: THREE.MathUtils.degToRad(az),
      phi: THREE.MathUtils.degToRad(72),
    }, 1.9);
  });
  $('#btnCardShare')?.addEventListener('click', async () => {
    const url = app.camCtrl?.getShareURL?.() || window.location.href;
    try {
      await navigator.clipboard.writeText(url);
      toast('Lien direct de la vue 3D copié !', 'success');
    } catch {
      window.location.hash = url.split('#')[1] || '';
      toast('URL mise à jour dans la barre d\'adresse', 'info');
    }
  });

  // =========================================================================
  // 6. BARRE D'ACTIONS HAUT-DROITE & POPOVER CALQUES
  // =========================================================================
  function syncModeButtons(mode) {
    $$('#modeSwitch .seg-btn').forEach(b => b.classList.toggle('on', b.dataset.mode === mode));
    const isDrone = mode === 'drone';
    document.body.classList.toggle('drone-mode', isDrone);
    const hud = $('#drone-hud');
    if (hud) hud.hidden = !isDrone;
  }

  $('#modeSwitch')?.addEventListener('click', e => {
    const b = e.target.closest('button[data-mode]');
    if (!b) return;
    app.audio?.playClick?.('soft');
    app.actions.setMode(b.dataset.mode);
  });

  $('#droneExit')?.addEventListener('click', () => app.actions.setMode('orbit'));

  function setLayersOpen(open) {
    layersOpen = Boolean(open);
    const pop = $('#layersPopover');
    const btn = $('#btnLayers');
    if (pop) pop.hidden = !layersOpen;
    if (btn) {
      btn.classList.toggle('on', layersOpen);
      btn.setAttribute('aria-expanded', String(layersOpen));
    }
  }

  $('#btnLayers')?.addEventListener('click', e => {
    e.stopPropagation();
    app.audio?.playClick?.('soft');
    setLayersOpen(!layersOpen);
  });

  document.addEventListener('click', e => {
    if (!layersOpen) return;
    if (!e.target.closest('#layersPopover') && !e.target.closest('#btnLayers')) {
      setLayersOpen(false);
    }
  });

  $('#btnMeasure')?.addEventListener('click', () => {
    app.audio?.playClick?.('soft');
    const active = app.actions.toggleMeasure();
    if (typeof active === 'boolean') {
      $('#btnMeasure')?.classList.toggle('on', active);
    }
  });

  $('#btnAudio')?.addEventListener('click', () => {
    const on = app.audio?.toggleAmbient?.();
    $('#btnAudio')?.classList.toggle('on', Boolean(on));
    toast(on ? 'Ambiance sonore d\'Abidjan activée' : 'Ambiance sonore coupée', on ? 'success' : 'info', 2000);
  });

  $('#btnPhoto')?.addEventListener('click', () => {
    app.audio?.playClick?.('soft');
    setLayersOpen(false);
    const open = app.actions.togglePhotoStudio();
    if (typeof open === 'boolean') {
      $('#btnPhoto')?.classList.toggle('on', open);
    }
  });

  function setCinemaMode(on) {
    cinemaMode = typeof on === 'boolean' ? on : !cinemaMode;
    app.state.cinema = cinemaMode;
    document.body.classList.toggle('cinema-mode', cinemaMode);
    const restore = $('#cinemaRestore');
    if (restore) restore.hidden = !cinemaMode;
    $('#btnCinema')?.classList.toggle('on', cinemaMode);
    if (cinemaMode) setLayersOpen(false);
  }

  $('#btnCinema')?.addEventListener('click', () => setCinemaMode());
  $('#cinemaRestore')?.addEventListener('click', () => setCinemaMode(false));

  $('#btnHome')?.addEventListener('click', () => {
    app.audio?.playClick?.('soft');
    showPlaceCard(null);
    app.camCtrl?.goHome?.();
  });
  $('#btnBrandHome')?.addEventListener('click', () => {
    showPlaceCard(null);
    app.camCtrl?.goHome?.();
  });

  $('#btnShortcuts')?.addEventListener('click', () => app.actions.toggleShortcuts());
  $('#btnCmdPalette')?.addEventListener('click', () => app.actions.openCommandPalette());

  $('#compass')?.addEventListener('click', () => {
    app.audio?.playClick?.('soft');
    app.camCtrl?.resetNorth?.();
  });

  // Popover Calques : toggles, overlays, VE, qualité
  $('#tgLabels')?.addEventListener('change', e => {
    labelsVisible = e.target.checked;
    app.state.labelsVisible = labelsVisible;
  });
  $('#tgCommunes')?.addEventListener('change', e => {
    app.world?.setCommunesVisible?.(e.target.checked);
    if (app.world?.communes) app.world.communes.visible = e.target.checked;
  });
  $('#tgTraffic')?.addEventListener('change', e => app.sim?.setTrafficVisible?.(e.target.checked));
  $('#tgMetro')?.addEventListener('change', e => {
    app.world?.setMetroVisible?.(e.target.checked);
    app.landmarks?.setMetroVisible?.(e.target.checked);
  });
  $('#tgTrees')?.addEventListener('change', e => {
    app.landmarks?.setTreesVisible?.(e.target.checked);
    app.world?.setTreesVisible?.(e.target.checked);
  });
  $('#tgFleet')?.addEventListener('change', e => app.sim?.setFleetVisible?.(e.target.checked));

  $('#overlayGrid')?.addEventListener('click', e => {
    const b = e.target.closest('button[data-overlay]');
    if (!b) return;
    app.audio?.playClick?.('soft');
    app.actions.setOverlay(b.dataset.overlay);
  });

  $('#veSlider')?.addEventListener('input', e => {
    const val = parseFloat(e.target.value);
    app.actions.setVE(val);
    if ($('#veValue')) $('#veValue').textContent = `×${val.toFixed(1)}`;
    if ($('#attribVe')) $('#attribVe').textContent = `×${val.toFixed(1).replace('.', ',')}`;
  });

  $('#qualitySwitch')?.addEventListener('click', e => {
    const b = e.target.closest('button[data-quality]');
    if (!b) return;
    app.audio?.playClick?.('soft');
    app.actions.setQuality(b.dataset.quality);
  });

  // =========================================================================
  // 7. DOCK BAS : HEURE SOLAIRE, 5 MÉTÉOS & 4 ÉPOQUES
  // =========================================================================
  function syncPlayIcon() {
    const btn = $('#timePlay');
    if (!btn) return;
    btn.innerHTML = timePlaying
      ? '<svg viewBox="0 0 24 24"><path d="M7 5h4v14H7zM13 5h4v14h-4z"/></svg>'
      : '<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>';
  }

  function updateTimeReadout(h) {
    const hh = Math.floor(((h % 24) + 24) % 24);
    const mm = Math.floor((((h % 1) + 1) % 1) * 60);
    const lbl = $('#timeLabel');
    if (lbl) lbl.textContent = `${hh} h ${String(mm).padStart(2, '0')}`;
    let nm = TIME_NAMES[0][1];
    for (const [threshold, label] of TIME_NAMES) {
      if (h >= threshold) nm = label;
    }
    const nmEl = $('#timeName');
    if (nmEl) nmEl.textContent = nm;
    const slider = $('#time');
    if (slider && (document.activeElement !== slider || timePlaying)) {
      slider.value = String(((h % 24) + 24) % 24);
    }
  }

  $('#time')?.addEventListener('input', e => {
    timePlaying = false;
    syncPlayIcon();
    app.actions.setHour(parseFloat(e.target.value), true);
  });

  $('#timePlay')?.addEventListener('click', () => {
    timePlaying = !timePlaying;
    syncPlayIcon();
  });

  $$('.time-presets button').forEach(btn => {
    btn.addEventListener('click', () => {
      timePlaying = false;
      syncPlayIcon();
      app.audio?.playClick?.('soft');
      app.actions.setHour(parseFloat(btn.dataset.h), false);
    });
  });

  $('#weatherChips')?.addEventListener('click', e => {
    const b = e.target.closest('button[data-weather]');
    if (!b) return;
    app.audio?.playClick?.('soft');
    app.actions.setWeather(b.dataset.weather);
  });

  $('#eraPills')?.addEventListener('click', e => {
    const b = e.target.closest('button[data-era]');
    if (!b) return;
    app.audio?.playClick?.('soft');
    app.actions.setEra(Number(b.dataset.era));
  });

  const ERA_CYCLE = [1960, 1990, 2026, 2030];
  $('#eraBadge')?.addEventListener('click', () => {
    const cur = app.state.era || 2026;
    const next = ERA_CYCLE[(ERA_CYCLE.indexOf(cur) + 1) % ERA_CYCLE.length];
    app.actions.setEra(next);
  });

  function syncWeatherUI(id) {
    $$('#weatherChips button').forEach(b => b.classList.toggle('on', b.dataset.weather === id));
  }

  function syncEraUI(year) {
    $$('#eraPills button').forEach(b => b.classList.toggle('on', Number(b.dataset.era) === year));
    const badge = $('#eraBadge');
    if (badge) {
      badge.textContent = String(year);
      badge.classList.toggle('era-2030', year === 2030);
    }
  }

  function syncOverlayUI(mode) {
    $$('#overlayGrid button').forEach(b => b.classList.toggle('on', b.dataset.overlay === mode));
  }

  function syncQualityUI(q) {
    $$('#qualitySwitch button').forEach(b => b.classList.toggle('on', b.dataset.quality === q));
  }

  // =========================================================================
  // 8. PILULES VISITE GUIDÉE & SUIVI EN DIRECT & PICK BANNER
  // =========================================================================
  $('#tourPrev')?.addEventListener('click', () => app.camCtrl?.prevTourStop?.());
  $('#tourNext')?.addEventListener('click', () => app.camCtrl?.nextTourStop?.());
  $('#tourPause')?.addEventListener('click', () => app.camCtrl?.pauseTour?.());
  $('#tourStop')?.addEventListener('click', () => app.actions.stopTour());
  $('#tourAudio')?.addEventListener('click', () => {
    tourAutoAudio = !tourAutoAudio;
    $('#tourAudio')?.classList.toggle('on', tourAutoAudio);
    if (!tourAutoAudio) app.audio?.stopSpeech?.();
    else if (selectedPlace) app.audio?.speakPlace?.(selectedPlace);
    toast(tourAutoAudio ? 'Audio-guide automatique activé' : 'Audio-guide automatique désactivé', 'info', 1800);
  });

  $('#btnStopFollow')?.addEventListener('click', () => app.camCtrl?.stopFollow?.());
  $('#mapPickCancel')?.addEventListener('click', () => app.actions.setMapPickMode(null));

  // Abonnements bus temps réel
  bus.on('tour:update', info => {
    const bar = $('#tour-bar');
    if (!bar) return;
    bar.hidden = !info?.active;
    if (info?.active) {
      $('#tourTitle').textContent = info.tour?.name || 'Visite guidée';
      $('#tourProgress').textContent = `${(info.stopIndex || 0) + 1} / ${info.totalStops || 1}`;
      $('#tourStopName').textContent = info.stopPlace?.n || 'Abidjan';
      const pauseBtn = $('#tourPause');
      if (pauseBtn) {
        pauseBtn.innerHTML = info.paused
          ? '<svg viewBox="0 0 24 24"><polygon points="6 4 20 12 6 20 6 4"/></svg>'
          : '<svg viewBox="0 0 24 24"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>';
      }
    }
    renderToursList();
  });

  bus.on('tour:stop', info => {
    if (info?.place) {
      showPlaceCard(info.place);
      if (tourAutoAudio) app.audio?.speakPlace?.(info.place);
    }
  });

  bus.on('follow:update', info => {
    const bar = $('#follow-bar');
    if (bar) {
      bar.hidden = !info?.active;
      if (info?.active) {
        $('#followIcon').textContent = info.icon || (info.kind === 'route' ? '🧭' : '🛰️');
        $('#followName').textContent = info.entityName || 'Suivi en direct';
      }
    }
    if (activeTab === 'live') renderLiveList();
  });

  bus.on('camera:mode', info => {
    if (info?.mode) syncModeButtons(info.mode);
  });

  bus.on('weather:change', w => {
    const id = typeof w === 'string' ? w : (w?.id ?? w?.weather);
    if (id) syncWeatherUI(id);
  });
  bus.on('era:change', e => {
    const yr = typeof e === 'number' ? e : (e?.year ?? e?.era);
    if (yr) syncEraUI(yr);
  });
  bus.on('overlay:change', o => {
    const id = typeof o === 'string' ? o : (o?.id ?? (typeof o?.mode === 'string' ? o.mode : null));
    if (id) syncOverlayUI(id);
  });
  bus.on('quality:change', q => {
    const id = typeof q === 'string' ? q : (q?.id ?? q?.quality);
    if (id) syncQualityUI(id);
  });
  bus.on('measure:toggle', on => {
    $('#btnMeasure')?.classList.toggle('on', Boolean(on));
  });
  bus.on('photo:toggle', on => {
    $('#btnPhoto')?.classList.toggle('on', Boolean(on));
  });

  // =========================================================================
  // 9. ÉTIQUETTES 3D INTELLIGENTES (anti-collision + stations Métro L1)
  // =========================================================================
  const labels = [];
  const _projV = new THREE.Vector3();
  const _posV = new THREE.Vector3();

  function buildLabels() {
    const root = $('#labels');
    if (!root) return;
    root.innerHTML = '';
    labels.length = 0;

    for (const p of PLACES) {
      const el = document.createElement('div');
      const kind = p.c === 'commune' ? 'commune' : p.eau ? 'eau' : 'poi';
      const extraCls = [
        p.c === 'pont' ? 'lb-pont' : '',
        p.c === 'culture' ? 'lb-culture' : '',
        p.c === 'nature' && !p.eau ? 'lb-nature' : '',
        p.wip ? 'lb-wip' : '',
        p.era === 2030 ? 'lb-2030' : '',
      ].filter(Boolean).join(' ');

      el.className = `lb lb-${kind}${extraCls ? ' ' + extraCls : ''}`;
      el.innerHTML = kind === 'poi' ? `<span>${escapeHtml(p.n)}</span>` : escapeHtml(p.n);
      el.addEventListener('click', e => {
        e.stopPropagation();
        app.camCtrl?.stopTour?.();
        app.actions.selectPlace(p, true);
      });
      el.addEventListener('pointerenter', () => hoverPlace(p));
      el.addEventListener('pointerleave', () => hoverPlace(null));
      root.appendChild(el);

      const basePos = LL(p.lat, p.lon, p.h || 0);
      labels.push({
        place: p,
        el,
        kind,
        isMetroStation: false,
        x: basePos.x,
        baseY: basePos.y,
        z: basePos.z,
        w: 0,
        hgt: 0,
        on: false,
        pr: p.c === 'commune' ? 0 : (p.lv || 2),
      });
    }

    // 18 stations réelles du Métro d'Abidjan Ligne 1
    for (const st of METRO_STATIONS) {
      const el = document.createElement('div');
      el.className = 'lb lb-poi lb-metro';
      el.innerHTML = `<span>M1 · ${escapeHtml(st.n)}</span>`;
      el.addEventListener('click', e => {
        e.stopPropagation();
        app.camCtrl?.flyTo?.({
          target: LL(st.lat, st.lon, 18),
          r: 68,
          theta: THREE.MathUtils.degToRad(24),
          phi: THREE.MathUtils.degToRad(60),
        }, 1.8);
        showPointCard({
          lat: st.lat,
          lon: st.lon,
          communeName: st.commune || 'Corridor Métro L1',
          buildingHeightM: st.elevated ? 16 : 8,
          hitType: 'landmark',
        });
        $('#cardCat').textContent = '🚇 Station Métro Ligne 1';
        $('#cardName').textContent = `Station ${st.n}`;
        $('#cardDesc').textContent = `Station ${st.elevated ? 'en viaduc aérien' : 'au sol / tranchée'} de la Ligne 1 du Métro d'Abidjan (PK ${st.km ?? '—'} km, commune : ${st.commune || 'Abidjan'}).`;
      });
      root.appendChild(el);

      const basePos = LL(st.lat, st.lon, 26);
      labels.push({
        place: null,
        station: st,
        el,
        kind: 'poi',
        isMetroStation: true,
        x: basePos.x,
        baseY: basePos.y,
        z: basePos.z,
        w: 0,
        hgt: 0,
        on: false,
        pr: 4,
      });
    }

    labels.sort((a, b) => a.pr - b.pr);
  }

  function hoverPlace(p) {
    hoveredPlace = p;
    for (const l of labels) l.el.classList.toggle('hot', Boolean(p && l.place === p));
    if (!selectedPlace && !inspectedPoint) {
      app.landmarks?.placeBeacon?.(p, true);
    }
  }

  function invalidateLabelSizes() {
    for (const l of labels) l.w = 0;
  }

  function updateLabels() {
    const camera = app.camera;
    const controls = app.controls;
    if (!camera || !controls) return;

    const showAll = labelsVisible && !cinemaMode;
    const W = window.innerWidth;
    const H = window.innerHeight;
    const camD = camera.position.distanceTo(controls.target);
    const veRatio = getVE() / BASE_VE;
    const curEra = app.state.era || 2026;
    const metroFocus = app.state.overlay === 'metro' || curEra === 2030;
    const metroChecked = $('#tgMetro') ? $('#tgMetro').checked : true;
    const boxes = [];

    for (let i = 0; i < labels.length; i++) {
      const l = labels[i];
      let on = showAll;

      if (on && l.place && l.place.era && l.place.era > curEra && l.place !== selectedPlace) {
        // Masquer les repères futurs (ex. Tour F en 1960/1990 ou projets 2030 en 2026)
        if (l.place.era === 2030 || curEra < l.place.era) on = false;
      }

      if (on && l.isMetroStation) {
        if (!metroChecked) on = false;
        else if (!metroFocus && camD > 680) on = false;
      }

      if (on) {
        _posV.set(l.x, l.baseY * veRatio, l.z);
        _projV.copy(_posV).project(camera);
        const d = camera.position.distanceTo(_posV);

        if (_projV.z > 1 || Math.abs(_projV.x) > 1.04 || Math.abs(_projV.y) > 1.04) {
          on = false;
        } else if (l.isMetroStation) {
          on = d < (metroFocus ? 2100 : 750);
        } else if (l.kind === 'commune') {
          on = d < 5200 && camD > 160;
        } else if (l.kind === 'eau') {
          on = d < (l.place.lv === 1 ? 4200 : 1550) && camD > 95;
        } else {
          on = d < (l.pr === 1 ? 2450 : l.pr === 2 ? 1050 : 540);
        }

        if (l.place && l.place === selectedPlace) {
          on = showAll && _projV.z < 1 && Math.abs(_projV.x) <= 1.04 && Math.abs(_projV.y) <= 1.04;
        }

        if (on) {
          if (!l.w) {
            l.w = l.el.offsetWidth || 80;
            l.hgt = l.el.offsetHeight || 24;
          }
          const x = (_projV.x * 0.5 + 0.5) * W;
          const y = (-_projV.y * 0.5 + 0.5) * H;
          const bx = x - l.w / 2;
          const by = l.kind === 'poi' ? y - l.hgt : y - l.hgt / 2;

          if (!(l.place && l.place === selectedPlace)) {
            for (let j = 0; j < boxes.length; j++) {
              const b = boxes[j];
              if (bx < b[2] + 6 && bx + l.w + 6 > b[0] && by < b[3] + 4 && by + l.hgt + 4 > b[1]) {
                on = false;
                break;
              }
            }
          }
          if (on) {
            boxes.push([bx, by, bx + l.w, by + l.hgt]);
            l.el.style.transform = `translate3d(${bx.toFixed(1)}px,${by.toFixed(1)}px,0)`;
          }
        }
      }

      if (on !== l.on) {
        l.on = on;
        l.el.classList.toggle('on', on);
      }
    }
  }

  // =========================================================================
  // 10. MISE À JOUR FRAME PAR FRAME (Boussole, Drone HUD, FPS, Étiquettes)
  // =========================================================================
  function updateFrame(dt, time, telemetry) {
    // Boussole Nord
    const compassSvg = $('#compass svg');
    if (compassSvg && app.camera && app.controls) {
      let azRad = 0;
      if (app.state.mode === 'drone' || app.state.mode === 'street') {
        const t = app.camCtrl?.getHudTelemetry?.();
        azRad = -THREE.MathUtils.degToRad(t?.headingDeg || 0);
      } else {
        azRad = Math.atan2(
          app.camera.position.x - app.controls.target.x,
          app.camera.position.z - app.controls.target.z
        );
      }
      compassSvg.style.transform = `rotate(${(azRad * 180 / Math.PI).toFixed(1)}deg)`;
    }

    // Drone FPV HUD & FPS (throttled ~12 Hz pour DOM fluide)
    if (time - lastHudTick > 0.08) {
      lastHudTick = time;
      if ($('#fpsReadout') && telemetry?.fps) {
        $('#fpsReadout').textContent = `${Math.round(telemetry.fps)} FPS`;
      }
      if (app.state.mode === 'drone') {
        const hud = app.camCtrl?.getHudTelemetry?.();
        if (hud) {
          const deg = ((hud.headingDeg % 360) + 360) % 360;
          const cardIdx = Math.round(deg / 45) % 8;
          const prevIdx = (cardIdx + 7) % 8;
          const nextIdx = (cardIdx + 1) % 8;
          $('#droneHeadingTape').textContent = `${CARDINAL_PTS[prevIdx]}  ·  ${CARDINAL_PTS[cardIdx]}  ·  ${CARDINAL_PTS[nextIdx]}`;
          $('#droneHdg').textContent = `${String(deg).padStart(3, '0')}°`;
          $('#droneAlt').textContent = `${hud.altM} m`;
          $('#droneSpd').textContent = `${hud.speedKmh} km/h`;
          $('#dronePitch').textContent = `${hud.pitchDeg > 0 ? '+' : ''}${hud.pitchDeg}°`;
          $('#droneGps').textContent = fmtGPS(hud.lat, hud.lon);
        }
      }
    }

    updateLabels();
  }

  // =========================================================================
  // 11. RACCOURCIS CLAVIER GLOBAUX (sans doublons avec features.js qui gère Ctrl+K, /, ?, P, M, Esc overlays)
  // =========================================================================
  function hasActiveFeatureOverlay() {
    const cmdOpen = $('#cmd-palette') && !$('#cmd-palette').hidden;
    const scOpen = $('#shortcuts-modal') && !$('#shortcuts-modal').hidden;
    const phOpen = $('#photo-studio') && !$('#photo-studio').hidden;
    const pickRoute = Boolean(app.features?.isPickingRoute?.());
    const measuring = Boolean(app.features?.isMeasuring?.());
    return cmdOpen || scOpen || phOpen || pickRoute || measuring;
  }

  window.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      // Laisser features.js fermer ses propres modales/outils en priorité
      if (hasActiveFeatureOverlay()) return;
      if (app.state.mapPickMode) {
        app.actions.setMapPickMode(null);
        return;
      }
      if (layersOpen) {
        setLayersOpen(false);
        return;
      }
      if (cinemaMode) {
        setCinemaMode(false);
        return;
      }
      if (app.state.mode === 'drone' || app.state.mode === 'street') {
        app.actions.setMode('orbit');
        return;
      }
      if (app.camCtrl?.getFollowState?.()?.active) {
        app.camCtrl.stopFollow();
        return;
      }
      if (app.camCtrl?.isTouring?.()) {
        app.actions.stopTour();
        return;
      }
      if (selectedPlace || inspectedPoint) {
        showPlaceCard(null);
      }
      return;
    }

    if (isTyping(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;

    const key = e.key.toLowerCase();
    if (key === 'h') {
      setCinemaMode();
    } else if (key === 'l') {
      setLayersOpen(!layersOpen);
    } else if (key === 'n') {
      app.camCtrl?.resetNorth?.();
    } else if (key === '0') {
      showPlaceCard(null);
      app.camCtrl?.goHome?.();
    } else if (e.key === '1') {
      app.actions.setMode('orbit');
    } else if (e.key === '2') {
      app.actions.setMode('drone');
    } else if (e.key === '3') {
      app.actions.setMode('street');
    }
  });

  // =========================================================================
  // 12. INITIALISATION
  // =========================================================================
  buildCategoryTabs();
  renderPlaceList();
  renderToursList();
  buildLabels();
  syncDrawerDOM();
  syncPlayIcon();
  updateTimeReadout(app.state.hour ?? 16.9);
  syncWeatherUI(app.state.weather || 'sun');
  syncEraUI(app.state.era || 2026);
  syncOverlayUI(app.state.overlay || 'standard');
  syncQualityUI(app.state.quality || 'ultra');

  // Masquer l'indice au premier geste sur le canvas
  const hideHint = () => $('#hint')?.classList.add('off');
  $('#gl')?.addEventListener('pointerdown', hideHint, { once: true });
  $('#gl')?.addEventListener('wheel', hideHint, { once: true, passive: true });
  setTimeout(hideHint, 15000);

  return {
    openDrawer,
    toggleRailTab,
    showPlaceCard,
    showPointCard,
    setCinemaMode,
    setLabelsVisible(v) {
      labelsVisible = Boolean(v);
      app.state.labelsVisible = labelsVisible;
      const tg = $('#tgLabels');
      if (tg) tg.checked = labelsVisible;
    },
    setMapPickBanner(text) {
      const el = $('#map-pick-banner');
      if (!el) return;
      if (!text) {
        el.hidden = true;
      } else {
        $('#mapPickText').textContent = text;
        el.hidden = false;
      }
    },
    isTimePlaying: () => timePlaying,
    setTimePlaying(v) {
      timePlaying = Boolean(v);
      syncPlayIcon();
    },
    updateTimeReadout,
    syncWeatherUI,
    syncEraUI,
    syncOverlayUI,
    syncQualityUI,
    syncModeButtons,
    renderPlaceList,
    renderToursList,
    renderLiveList,
    invalidateLabelSizes,
    updateFrame,
    toast,
    getSelectedPlace: () => selectedPlace,
  };
}
