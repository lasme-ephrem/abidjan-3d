<div align="center">

<img src="assets/emblem.png" alt="Abidjan 3D" width="84" />

# Abidjan 3D — La Perle des Lagunes

**Jumeau numérique 3D interactif et observatoire urbain du District Autonome d'Abidjan**  
*363 000+ bâtiments OpenStreetMap réels · 13 communes · Métro Ligne 1 · Météo tropicale · Itinéraires A\* 3D · Drone FPV*

[![Three.js](https://img.shields.io/badge/Three.js-0.170-ff8a1f?style=flat-square&logo=threedotjs&logoColor=white)](https://threejs.org/)
[![ES Modules](https://img.shields.io/badge/ES_Modules-Z%C3%A9ro_Build-1fc8a9?style=flat-square)](#d%C3%A9marrage-rapide)
[![OpenStreetMap](https://img.shields.io/badge/Donn%C3%A9es-OpenStreetMap_ODbL-56ccf2?style=flat-square&logo=openstreetmap&logoColor=white)](https://www.openstreetmap.org/copyright)
[![License: MIT](https://img.shields.io/badge/Licence-MIT-f7f2e8?style=flat-square)](LICENSE)

<img src="assets/hero-abidjan.jpg" alt="Panorama d'Abidjan 3D — Le Plateau, Tour F et Pont Alassane-Ouattara" width="100%" />

</div>

---

## Aperçu en direct

| Vue panoramique & Explorateur | Fiche monument & Tour F (421 m) |
| :---: | :---: |
| ![Vue panoramique fin d'après-midi](docs/screenshots/overview-golden.jpg) | ![Tour F et fiche éditoriale](docs/screenshots/tour-f-card.jpg) |

| Pont Alassane-Ouattara de nuit (Bloom Ultra) | Orage tropical, Ère 2030 & Observatoire urbain |
| :---: | :---: |
| ![Pont Alassane-Ouattara la nuit](docs/screenshots/night-pont-ado.jpg) | ![Orage 2030 et Observatoire urbain](docs/screenshots/analytics-storm-2030.jpg) |

---

## Fonctionnalités clés

### Monde 3D, Atmosphère & Ères temporelles
- **363 472 bâtiments OpenStreetMap réels** (355 323 emprises instanciées + 8 158 grands immeubles et tours extrudés), lagune Ébrié et océan Atlantique animés avec reflets nocturnes et écume littorale.
- **5 météos tropicales en temps réel** : *Soleil tropical*, *Heure dorée cinéma*, *Brume d'Harmattan*, *Orage tropical* (pluie 3D GPU, éclairs dynamiques, routes mouillées) et *Nuit étoilée*.
- **4 ères urbaines** (`1960 · Indépendance`, `1990 · Métropole`, `2026 · Aujourd'hui`, `2030 · Grand Abidjan`) faisant évoluer la silhouette de la ville, les ponts, la Tour F, le Métro Ligne 1 et la Marina de la baie de Cocody.
- **6 calques d'analyse 3D en shader** : *Standard*, *Densité bâtie*, *Hauteur / Skyline*, *Poumon vert & Eau*, *Métro 2030* et *Nocturne*.
- **Monuments architecturaux sculptés** : Tour F (421 m), Pont Alassane-Ouattara (illumination nocturne tricolore animée), Cathédrale Saint-Paul, La Pyramide, Stades FHB & d'Ébimpé, Sofitel Hôtel Ivoire, Mosquées du Plateau & de la Riviera Golf, Palais Présidentiel, Palais de la Culture, Phare de Port-Bouët à faisceau rotatif, Aéroport FHB (terminal, tour radar et approche lumineuse), Port Autonome à portiques animés, 18 stations & 4 rames animées du Métro Ligne 1, forêt du Banco (~124 000 arbres) et palmiers côtiers.

### Mobilité, Navigation & Outils géospatiaux
- **Encyclopédie de 75 lieux** répartis sur 8 catégories (les 13 communes dont Songon, ponts, monuments, infrastructures, culture, nature, éducation, projets 2030) avec fiches illustrées et comparateur vertical des hauteurs.
- **Calculateur d'itinéraires A\* 3D** sur le vrai graphe routier OSM avec temps de trajet comparés (*Voiture live*, *Bateau-bus STL/SOTRA*, *Métro Ligne 1*) et survol 3D du tracé.
- **Simulation vivante** : trafic routier modulé selon les heures de pointe, bateaux-bus lagunaires avec sillages d'eau, porte-conteneurs du canal de Vridi, pirogues, avions au décollage/atterrissage et hélicoptère panoramique.
- **4 modes de caméra** : *Orbite* (+ clavier `ZQSD/WASD`), **Drone FPV** avec HUD télémétrique (altitude, vitesse, cap, GPS), *Niveau Rue* et **Suivi en direct** des véhicules/avions/rames.
- **5 visites guidées thématiques**, **audio-guide vocal français** et **paysage sonore procédural Web Audio** (brise, lagune, vagues atlantiques, orage, forêt du Banco, rumeur urbaine).
- **Observatoire urbain & Comparateur des 13 communes**, **Minimap radar 2D OSM** cliquable, **Palette Spotlight** (`Ctrl+K`), **Outil de mesure 3D** (distance & surface), **Studio Photo** (export carte postale PNG HD, réglages FOV/exposition/bloom, signets & liens partageables) et **Défi Babi** (quiz spatial interactif).

---

## Démarrage rapide

Aucune étape de compilation ni installation `npm` requise — le projet fonctionne en modules ES natifs directement via un serveur HTTP local.

### Windows (1 clic)
Double-cliquez sur [`lancer.bat`](lancer.bat) : le script lance un serveur Python local sur le port `8052` et ouvre automatiquement l'application dans votre navigateur.

### En ligne de commande (Windows / macOS / Linux)
```bash
git clone https://github.com/lasme-ephrem/abidjan-3d.git
cd abidjan-3d
python -m http.server 8052 --bind 127.0.0.1
```
Puis ouvrez **http://localhost:8052/** dans un navigateur récent compatible WebGL2 (Chrome, Edge, Firefox, Safari).

---

## Raccourcis clavier

| Touche | Action |
| :--- | :--- |
| `Ctrl+K` ou `/` | Ouvrir la Palette Spotlight (recherche lieux, communes, outils, calques) |
| `ZQSD` / `WASD` | Se déplacer (mode Orbite, Drone FPV et Niveau Rue) |
| `Espace` / `C` | Monter / descendre en mode Drone FPV (`Shift` pour accélérer) |
| `M` | Activer / désactiver l'outil de mesure 3D (distance & surface) |
| `P` | Ouvrir / fermer le Studio Photo & export PNG HD |
| `H` | Basculer en mode Cinéma (masque toute l'interface) |
| `?` | Afficher l'aide complète des raccourcis |
| `Échap` | Fermer le panneau/outil actif ou revenir au mode Orbite |

---

## Architecture du projet

```text
abidjan-3d/
├── index.html              # Shell HTML5 sémantique & importmap Three.js 0.170
├── style.css               # Design system verre obsidienne & responsive desktop/mobile
├── lancer.bat              # Lanceur local Windows (serveur Python sur :8052)
├── assets/                 # 14 illustrations éditoriales optimisées & emblème
├── data/
│   ├── geo.js              # Données vectorielles OSM (lagune, routes, rail, 13 communes)
│   └── buildings.js        # 363 472 bâtiments OSM compressés (instanciés + emprises réelles)
├── docs/screenshots/       # Captures de présentation
└── src/
    ├── main.js             # Orchestrateur principal, boot progressif & boucle 60 FPS
    ├── core/
    │   └── config.js       # Projections géo, uniformes shaders, Mesher, bus & état APP
    ├── data/
    │   └── places.js       # 75 lieux, 13 communes, 18 stations Métro L1, visites, quiz
    ├── engine/
    │   ├── world.js        # Scène Three.js, ciel, 5 météos, eau, 6 calques, 363k bâtiments
    │   ├── landmarks.js    # Monuments 3D détaillés, Métro L1 (stations + rames), flore
    │   ├── simulation.js   # Trafic, flotte lagunaire, aérien, routeur A* 3D & mesure
    │   ├── camera.js       # Orbite, Drone FPV, Niveau Rue, Suivi, visites & liens #hash
    │   └── audio.js        # Paysage sonore Web Audio procédural & audio-guide vocal FR
    └── ui/
        ├── ui.js           # Rail, explorateur, fiches monuments, dock & étiquettes 3D
        ├── minimap.js      # Minimap radar 2D OSM interactive
        ├── analytics.js    # Observatoire urbain & comparateur des 13 communes
        └── features.js     # Itinéraire 3D, Spotlight, Studio Photo, Mesure & Défi Babi
```

---

## Crédits & Licence

- **Code source** : distribué sous licence [MIT](LICENSE) — © 2026 Lasme ESSOH.
- **Données cartographiques** : emprises bâties, voirie, hydrographie et limites communales dérivées d'© contributeurs [OpenStreetMap](https://www.openstreetmap.org/copyright) (ODbL 1.0).
- **Moteur 3D** : [Three.js](https://threejs.org/) (`0.170.0`).
