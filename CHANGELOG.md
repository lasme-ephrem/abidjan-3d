# Changelog

Toutes les évolutions notables d'**Abidjan 3D** sont documentées dans ce fichier.

## [2.0.0] — Édition Ultime

### Architecture & Design
- Refonte complète en modules ES natifs (`src/core`, `src/data`, `src/engine`, `src/ui`, `src/main.js`) sans bundler ni étape de build.
- Nouvelle direction artistique *Atlas Spatial Moderniste Ivoirien* (verre obsidienne, ambre ivoirien, émeraude lagune Ébrié, typographies *Fraunces*, *Sora* et *JetBrains Mono*, responsive desktop & mobile).
- 14 illustrations éditoriales optimisées dans `assets/` (écran d'accueil panoramique, emblème, favicon et 11 cartes architecturales).

### Moteur 3D, Climat & Monuments
- 5 ambiances météo tropicales (*Soleil*, *Heure dorée*, *Brume d'Harmattan*, *Orage & pluie 3D GPU + éclairs*, *Nuit étoilée*).
- 6 calques analytiques 3D fondues en shader (*Standard*, *Densité*, *Hauteur / Skyline*, *Poumon vert*, *Métro 2030*, *Nocturne*).
- 4 ères temporelles dynamiques (`1960`, `1990`, `2026`, `2030`), exagération verticale ajustable (`×1,0` → `×2,5`) et 3 préréglages graphiques (*Ultra* + Bloom, *Équilibré*, *Éco*).
- Monuments détaillés : Tour F (421 m), Pont Alassane-Ouattara (éclairage nocturne tricolore animé), Cathédrale Saint-Paul, La Pyramide, Stades FHB & Ébimpé, Hôtel Ivoire, Mosquées du Plateau & Riviera Golf, Palais Présidentiel, Palais de la Culture, Phare de Port-Bouët à faisceau rotatif, Aéroport FHB + piste lumineuse, Port Autonome à portiques animés, projets 2030 (Marina de Cocody, Tour de la Baie, Parc des Expositions).
- Métro d'Abidjan Ligne 1 complet : 18 stations 3D et 4 rames articulées animées sur le tracé OSM.
- Forêt du Banco enrichie (~124 000 arbres) et ~1 578 palmiers côtiers.

### Simulation, Mobilité & Modules interactifs
- Trafic modulé par heures de pointe (3 800 véhicules), flotte lagunaire STL/SOTRA avec sillages, cargos du canal de Vridi, pirogues, avions et hélicoptère panoramique.
- Calculateur d'itinéraires **A* 3D** sur le graphe routier OSM avec comparaison multimodale (*Voiture*, *Bateau-bus*, *Métro L1*) et survol 3D.
- 4 modes caméra (*Orbite + ZQSD/WASD*, *Drone FPV* avec HUD télémétrique, *Niveau Rue*, *Suivi temps réel*), 5 visites guidées, signets et liens partageables `#hash`.
- Paysage sonore procédural Web Audio API + audio-guide vocal français.
- Minimap radar 2D OSM interactive, Observatoire urbain & comparateur des 13 communes, Palette Spotlight (`Ctrl+K`), outil de mesure 3D (distance/surface), Studio Photo (export carte postale PNG HD) et quiz spatial **Défi Babi**.

## [1.0.0] — Version initiale
- Première maquette 3D interactive d'Abidjan sur données OpenStreetMap (bâtiments, lagune Ébrié, 35 lieux, cycle jour/nuit, visite guidée simple).
