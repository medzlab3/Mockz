# Mockz Espace — référence technique

Configurateur 3D d'espaces, panneaux, stands et parcours client. Unité : **1 unité Three.js = 1 mètre**. Zéro backend payant : `localStorage` + IndexedDB + Firestore Spark (REST).

---

## 1. Routes

| URL | Rôle |
|---|---|
| `/` | Accueil : choix Mockz Print / Mockz Espace |
| `?app=space` | **Mes projets** Mockz Espace (tableau de bord, local + cloud) |
| `?app=space&p=<projectId>` | Éditeur Mockz Espace |
| `?app=space&view=client&preview=<projectId>` | Aperçu client d'un brouillon local (lecture seule) |
| `?app=space&view=client&s=<shareId>` | Lien client publié (Firestore, commentaires + BAT) |
| `?app=print` | **Mes projets Print** (tableau de bord, local + cloud) |
| `?app=print&p=<projectId>` | Éditeur Mockz Print (les specs `format/pages/…` ouvrent toujours l'éditeur) |

La racine `?app=space` sans `p` affiche le tableau de bord ; l'ancien comportement « dernier projet actif » est remplacé par une liste explicite (le projet actif reste mémorisé dans `mockz_space_active_project_id`).

---

## 2. Persistance locale & multi-projets

### Clés `localStorage`

| Clé | Contenu |
|---|---|
| `mockz_space_<projectId>` | Brouillon complet `SpaceProject` (JSON, quelques Ko) |
| `mockz_space_projects_index_v1` | Index `SpaceProjectSummary[]` (nom, client, aire, nb panneaux/éléments, dates) |
| `mockz_space_active_project_id` | Dernier projet ouvert |
| `mockz_space_workspace_v1` | Profil cloud : `{ key, name, email?, createdAt, lastSyncAt? }` |
| `mockz_space_uploaded_assets_v1` | Cache des ids d'assets déjà envoyés dans `spaceAssets` |
| `mockz_space_deleted_ids_v1` | Tombstones de projets supprimés à propager au cloud |
| `mockz-space-templates-v1` | Modèles d'aménagement enregistrés (40 max, coordonnées relatives au centre) |
| `mockz-space-clipboard-v1` | Presse-papiers entre projets (sélection + métadonnées d'assets, 200 éléments max) |
| `mockz-space-versions-<projectId>` | Versions nommées du projet (12 max, aperçu JPEG 320 px, sans aperçu si quota atteint) |
| `mockz_print_meta_<printId>` | Méta d'un projet Print : `{ id, name, clientName?, createdAt, updatedAt }` |
| `mockz_print_projects_index_v1` | Index multi-projets Print (nom, client, format, pages, BAT, retours) |
| `mockz_settings_<printId>` / `_pages_` / `_comments_` / `_bat_` | Données historiques d'un projet Print (inchangées) |

- **IndexedDB `mockz-space` / store `assets`** : images pleine résolution `{ id, meta, dataUrl }` (id = hash SHA-256 tronqué du contenu normalisé, max 2048 px).
- Sauvegarde différée (250 ms) + flush sur `pagehide`, `beforeunload` et `visibilitychange: hidden` : la dernière modification ne se perd pas en changeant de projet/page.
- L'index est reconstruit automatiquement à partir des brouillons présents (`listSpaceProjects`) : un ancien brouillon sans entrée d'index apparaît dans « Mes projets ».

### Opérations (dashboard)

- **Créer** : nom + client optionnels → `?p=<id>`.
- **Ouvrir**, **Renommer / client**, **Dupliquer** (copie sans `share`), **Supprimer** (retire le brouillon local, met un tombstone, retire l'entrée de l'index cloud ; les liens publiés `spaceShares` et assets cloud ne sont pas supprimés).
- **Exporter / Importer** une sauvegarde `.json` autonome :

```json
{
  "format": "mockz-space-bundle",
  "version": 1,
  "exportedAt": "…",
  "project": { "schemaVersion": 1, "venue": { … }, "runs": [], "furniture": [], … },
  "assets": [{ "id": "…", "meta": { "name": "logo.png", "width": 512, "height": 512, "hasAlpha": true }, "dataUrl": "data:image/…" }]
}
```

- L'export inclut les visuels **référencés** (`referencedAssetIds`) : visuels de panneaux (2 faces), panneaux libres, enseignes, portails SVG, marquages cube/pilier, visuels de kakémonos/logo suspendu. L'import valide le format, génère un nouvel id, restaure les visuels dans IndexedDB et enregistre le projet. `projectFiles.ts` porte cette logique (`buildProjectBundle`, `importProjectBundle`, `previewImportedProject`).
- **Mockz Print** a son propre tableau de bord (`?app=print` → `PrintProjectsDashboard`) et son store local (`print/state/printProjects.ts`) : mêmes actions (créer, ouvrir, renommer/client, dupliquer, supprimer, exporter/importer). Le bundle Print (`mockz-print-bundle`, `printFiles.ts`) embarque le projet complet, pages et images dataURL incluses. Le nom et le client sont aussi écrits dans le document cloud `projects/<printId>` existant (`name`, `clientName`, `createdAt`).

---

## 3. Espace de travail cloud (compte léger gratuit)

**Pas de compte requis pour travailler sur un appareil** : les projets sont déjà enregistrés localement et listés dans « Mes projets ». Pour la sauvegarde en ligne / multi-appareils, un **espace de travail** est identifié par une **clé secrète de 20 caractères** (base36, ≈ 103 bits, générée par `crypto.getRandomValues`), affichée par groupes de 4 (`ABCD-EFGH-IJKL-MNOP-QRST`).

- Créer : `POST spaceWorkspaces/<key>` + première synchro de tous les projets locaux.
- Rejoindre : saisie de la clé → synchro bidirectionnelle → les projets et leurs visuels sont copiés localement.
- Se déconnecter : efface seulement le profil local ; les données restent sur l'appareil et dans le cloud.
- La clé est un **bearer secret** : toute personne qui la détient peut ouvrir l'espace. Aucune récupération par email n'existe (pas de mot de passe, pas de coût d'envoi d'emails).

### Collections Firestore

| Collection | Document | Contenu |
|---|---|---|
| `spaceWorkspaces` | `<workspaceKey>` | `{ name, email?, createdAt, updatedAt, projects: SpaceProjectSummary[], printProjects: PrintProjectSummary[] }` |
| `spaceProjects` | `<workspaceKey>_<projectId>` | `{ workspaceKey, projectId, updatedAt, payload: SpaceProject }` |
| `spaceShares` | `<shareId>` | Snapshot client immuable + commentaires + BAT (inchangé) |
| `spaceAssets` | `<assetId>` | `{ dataUrl (WebP alpha-safe ≤ 620 Ko), uploadedAt }` immuable, 409 = déjà présent |
| `projects` | `<printId>` | Projets Mockz Print (collection historique) : `ProjectData` + `name`, `clientName`, `createdAt` |

**Le même espace de travail (même clé) couvre Mockz Espace et Mockz Print.** Les fiches Print sont référencées dans `spaceWorkspaces.printProjects` ; le contenu complet d'un projet Print reste dans `projects/<printId>` (déjà écrit en continu par l'éditeur Print), ce qui évite tout doublon de stockage. La publication client et la synchro cloud partagent `spaceAssets/<id>` : les ids étant des hash de contenu, un même visuel n'est stocké qu'une fois.

### Algorithme de synchronisation (`cloud/workspace.ts`)

`syncAllWorkspace()` :

1. Lit `spaceWorkspaces/<key>`.
2. Pour chaque projet distant non supprimé localement (tombstone) : lit `spaceProjects/<key>_<id>`, compare `updatedAt`. Si absent localement ou plus récent → normalise, télécharge les assets référencés manquants (`spaceAssets/<id>` → IndexedDB), `saveDraft`.
3. Pour chaque projet local absent du cloud ou plus récent : envoie les assets référencés non encore envoyés (cache `uploaded_assets`), crée/met à jour `spaceProjects`, prépare l'index.
4. Réécrit l'index `projects` de `spaceWorkspaces/<key>`, purge les tombstones propagés, met à jour `lastSyncAt`.

**Étape Print** : pour chaque fiche `printProjects` distante, lit `projects/<printId>` ; si distant plus récent ou absent localement, réécrit `mockz_settings_/pages_/comments_/bat_` + méta locale ; sinon envoie les projets Print locaux plus récents (métadonnées dans `printProjects`, contenu via `saveProjectToCloud`). Dans l'éditeur Print, chaque sauvegarde cloud pousse aussi la fiche résumée dans l'index de l'espace (`pushPrintProjectSummaryToCloud`).

Dans l'éditeur Espace, `useWorkspaceCloudSync(project)` envoie automatiquement le projet 2,6 s après la dernière modification quand un espace est connecté ; l'indicateur de la barre du haut affiche « Cloud à jour / Synchro cloud… / Cloud en attente » (clic = relancer). Les suppressions sont protégées par tombstones contre toute résurrection au prochain sync.

### Règles Firestore (`firestore.rules`)

- `spaceShares`, `spaceAssets`, `spaceWorkspaces`, `spaceProjects` : `get` autorisé (identifiants imprévisibles), **`list` interdit** (pas d'énumération), création/mise à jour avec validation de champs/types, `delete` interdit côté client.
- Projets Print (`projects/{id}`) : règles existantes inchangées.
- Déployées avec `firebase deploy --only firestore:rules --project mockz-studio`.

---

## 4. Modèle de données (`types.ts`)

- `VenueSpec` : `shape: 'rect' | 'square' | 'circle' | 'polygon'`, `area` (source de vérité), `aspect`, `wallHeight`, `doors: DoorSpec[]` (jusqu'à 8), `floor`, `walls`, `hiddenWalls: WallId[]`, `polygonSides?` (3–12), `polygonPoints?` (sommets personnalisés en mètres, centrés).
- `WallId = 'n' | 'e' | 's' | 'w' | 'circle' | 'edge-<n>'` (`edge-0` = façade sud d'un polygone, puis sens horaire).
- `PanelRun` par mur : `margin`, `height`, `depth`, `pillar`, `pillarWidth`, `gap`, `panels: Panel[]`.
- `Panel` : `width`, `height`, `material` (pvc/forex/wood/acrylic/backlit), `trim`, `shape?` (`flat|zigzag|curve|wave|fold`), `shapeCount?` (nombre de zigzags / courbes / vagues / plis, 1 à 16), `shapeStrength?` (force du relief, 0 à 5, défaut 1), `visual` (intérieur) et `outerVisual` (extérieur) indépendants (`fit`, `offsetX/Y`, `scale`, `rotation`, `alphaMode: substrate|cutout`).
- `Stand`, `FurnitureItem` (catalogue dans `furniture.ts`), `FreePanelItem` avec `elevation` (0 à 8 m), `AnnexSpace` (`shape`, `area`, `aspect`, `wallHeight`, `x/z`, `floor`, `walls`, `polygonSides`, `polygonPoints`, `doors?: DoorSpec[]` — mêmes entrées complètes que `VenueSpec`) et `SpaceProject.annexes`. Dans l’étape Espace, le bloc **Espace de travail** sélectionne la pièce principale ou une annexe (nom et position X / Z de l’annexe dans ce bloc) ; les sections **Espace, Entrées et Finitions** sont strictement identiques pour la pièce principale et les annexes, avec les mêmes contrôles et les mêmes réglages de portes (designs `DoorSpec`, enseigne, logo, SVG, couleurs, dimensions, position, `DoorPlanPicker`). `resolveAnnex` réutilise `resolveVenue` et `getAnnexDoors` normalise les entrées (migration des anciennes portes simplifiées, entrée par défaut). Un clic sur une annexe en 3D l’active. Le **Plan 2D** (`Plan2DModal.tsx`) édite `furniture`, `freePanels` et la position des annexes depuis une vue de dessus, avec sélection multiple (Maj/Ctrl + clic et cadre de sélection au clic-glissé), réglages groupés des tables, générateur de grille ciblé sur la pièce principale ou une annexe (forme des tables et chaises réglées avant génération) ; les espaces secondaires s’y déplacent à la souris et aux flèches. Les côtés de polygone se règlent au clavier dans `geometry/polygonSides.ts`.
- `SpaceProject.brand?: BrandPalette` (`colors: [principale, secondaire, fond, accent]`, `applyToNew`) et `SpaceProject.layers?: LayerStates` (`Record<LayerId, { visible, locked }>`, `LayerId = mobilier | scene | decor | circulation | stand`) ; assainis par `sanitizeBrand` / `sanitizeLayers` dans `normalizeSpaceProject`. `SpaceZone`, `SafetyMarker`, `PlanBackground` complètent les données du plan.
- `PanelVisual` : `fit` (`contain | cover | fill`), `offsetX/Y` (fraction ±0,5), `scale` (0,5 → 3), `rotation` (radians ±π), `alphaMode` (`substrate | cutout`) ; `sanitizeVisualFrame` borne et `computeVisualDraw` calcule le rectangle dessiné.
- `FurnitureItem` : `kind`, `x/z/rotation/width/depth/height`, `color`, `accent`, et options selon le type : `tableShape`, `chairs`, `levels`, `variant`, `pailloteShape: round|square|rect`, `decorStyle`, `decorAssetId`, `brandMode/brandText/brandAssetId`, `faceBrands[4]`, `posts`.

---

## 5. Géométrie

- **Rectangle / carré** : `width = sqrt(area × aspect)`, `depth = sqrt(area / aspect)` (carré : `aspect = 1`).
- **Cercle** : `r = sqrt(area / π)`, `perimeter = 2πr`.
- **Polygone régulier** : côtés `n` bornés 3–12 ; sommets sur un cercle de rayon `R = sqrt(2·aire / (n·sin(2π/n)))` ; aire recalculée exactement par shoelace. Murs `edge-0…edge-(n-1)`, porte par défaut sur `edge-0`.
- **Polygones non convexes et modèles de formes** (`geometry/polygonTemplates.ts`) : `PolygonTemplateSpec` (`kind: l|u|t`, `entryWidth`, `backWidth`, `length`, `backDepth`, `flip`) est stocké dans `VenueSpec.polygonTemplate` / `AnnexSpace.polygonTemplate` (conservé par `sanitizeVenue`, copié dans les snapshots) et génère `polygonPoints` + `polygonSides` + `area`. Défaut L = 20 / 40 / 50 / 20 m (aire 1400 m², périmètre 180 m, `edge-0` = entrée de 20 m au bas de la jambe) ; U = 8 / 24 / 40 / 12 ; T = 12 / 40 / 45 / 14. `sanitizePolygonTemplate` borne les dimensions incohérentes sans casser la forme. Côté géométrie : `polygonInteriorPoint` (barycentre s'il est intérieur, sinon échantillonnage de la boîte englobante pour trouver le point intérieur le plus dégagé) sert au recentrage de `normalizePolygonPoints` et de `getRoomCenter` (utilisé par `resolveFocusSpace`, donc drone/immersion/cadrage) ; `isInsideRoom` et `getRoomBounds.inradius` utilisent la distance aux segments (`distanceToPolygonEdges`) et `clampToRoom` retombe sur une recherche grid du point intérieur le plus proche, fiable dans le creux d'un L ou d'un U.
- **Polygone personnalisé** : sommets normalisés (ordre horaire, aire signée positive, centrés sur le point intérieur, bornés ±120 m, 3–12 sommets), aire = shoelace, périmètre = somme des côtés. `isInsideRoom` teste l'appartenance ; `clampToRoom` projette sur le côté le plus proche puis, si la projection tombe dehors (concave), choisit le point intérieur le plus proche. Changer de forme nettoie ou remappe les murs : `normalizeRunsForVenue` réaffecte les runs de panneaux sur les côtés disponibles, les murs disparus sont retirés.
- **Murs / portes** : `getWallFrame(rv, wall)` donne `origin`, `tangent`, `inward`, `length`, `center` ; `getFreeSpans` soustrait les portes (et marges) ; `getDoorPlacement` / `getDoorOffsetRange` gèrent les encodages cercle (fraction angulaire) et polygone (`edge-0`).
- **Panneaux** : `layoutRun` répartit les panneaux sur chaque span libre (largeur exacte, gaps, piliers) ; `getPillarPlacements(rv, run)` place les piliers **au centre des jointures réelles** ; sans pilier les panneaux sont jointifs. Les formes `panelShapes.ts` (`panelProfile`, `panelProfileExtent`, `panelSurfaceAt`) restent dans le plan du mur (extrémités `z=0`) et acceptent `shapeCount` (1–16) et `shapeStrength` (0–5) : nombre de zigzags / courbes / vagues / plis et force du relief.
- **Placement éléments** : `clampPlacement` autorise l'intérieur et jusqu'à 12 m hors enceinte (borné sur l'emprise) ; `entranceCarpetPlacement` pose le tapis au seuil, dans l'axe de la porte.
- **Vues** : `getViewPreset(rv, kind, aspect)` pour `top`, `face`, `entrance`, `back`, `perspective` ; pour un polygone, « dos » est le côté le plus éloigné du mur d'entrée, « haut » et « entrée » utilisent le rayon/emprise réel.
- **Vue drone** (`geometry/drone.ts`) : centrée exactement sur l'espace sélectionné (annexe ou pièce principale, jamais l'union), vol continu de 30,5 s par défaut (`orbit` 360°, `entrance` entrée → fond, `transition1`, `side` travelling latéral en retrait du côté droit, `transition2`, `hero` vue d'ensemble, `loop`), toujours au-dessus des murs ; `droneFlightSettings(project.droneSettings)` normalise `altitudeOffset` (défaut 0,8 m), `distanceFactor` (0,55–1,8) et `duration` (10–120 s, phases mises à l'échelle) ; `getDronePoseAt(plan, t)` est une fonction pure utilisée à l'identique par l'aperçu et l'export vidéo.
- **Vue immersion** (`geometry/immersion.ts`) : vol bas à ≈ 1,9 m (`min(1.9, wallHeight − 0.25)`, plancher 0,9 m) ou hauteur réglée (0,5–4 m) dans l'espace sélectionné, 18 s en boucle fermée ; A* sur grille autour des empreintes des éléments hauts et panneaux libres avec marge réglable (`clearance`, défaut 0,28 m), puis lissage Catmull-Rom et table de longueur d'arc ; `immersionFlightSettings(project.immersionSettings)` normalise `height`, `clearance`, `lookAhead` (défaut 1,45 m), `duration` (6–120 s) et `reverse` (sens de parcours) ; `getImmersionPoseAt(plan, t)` partagé aperçu et export vidéo.
- **Réglages des vols** : `project.droneSettings` / `project.immersionSettings` (optionnels) sont copiés dans le snapshot publié (`buildSnapshot`) et passés à `SpaceCanvas` (éditeur et client). UI `FlightSettings` dans le volet repliable « Réglages des vols » de Présenter, et panneau flottant `.mz-flight-float` via le bouton « Réglages du vol » des `.mz-camtools` pendant les vues Drone/Immersion ; modifier un réglage en vol régénère le plan et reprend au même instant du parcours.
- **Parcours POV** (`TourPanel.tsx`, `geometry/tourMath.ts`, `scene/TourController.ts`) : le plan SVG superpose les éléments de la scène (empreintes + points colorés par groupe `FURNITURE_SPECS.group` pour le mobilier, panneaux libres, stands, contours des annexes, panneaux muraux et entrées, avec légende) pour poser les points de passage en connaissance de cause. `Tour.fov` (45–95°, défaut 62) et `Tour.lookAhead` (0,4–4 m, défaut 1,4) sont optionnels et normalisés par `normalizeTourFov` / `normalizeTourLookAhead` ; `prepareTourPlayerData` les transmet dans `TourPlayerData` et `resolveLookPoints` les applique (auto = tangente × lookAhead) ; `TourController` applique `data.fov` à la caméra et restaure l'ancien FOV à la sortie. UI : « Champ de vision » et « Regard devant » + bouton Réinitialiser dans « Réglages du parcours ». `evaluateTourPoseAt(data, t)` renvoie la pose caméra pure (position, cible, fov) au même titre que `getDronePoseAt`/`getImmersionPoseAt` ; `TourController.apply` et l'export vidéo l'utilisent tous les deux. L'export vidéo propose le plan « Parcours POV » dès qu'il existe des points de passage : durée = timeline du parcours (minimum 2 s), pauses, déplacements, regards interpolés et FOV du parcours appliqués frame par frame, sélectionnable et ordonnable comme les autres vues.

---

## 6. Scène 3D (`scene/SceneBuilder.ts`, `scene/furniture.ts`)

- Construit murs (masqués ou non), porte designer (cadre/portique/arche/tours/SVG extrudé) avec enseigne texte ou logo, dalle (rectangle ou polygone extrudé), sol, éclairages et ambiance.
- **SVG extrudé ajouré** : `scene/svgOpenwork.ts` (`getSvgExtrusion`) extrait les formes d'un SVG importé. Les SVG simples gardent le découpage vectoriel par couleur avec leurs trous. Les SVG complexes (motif/moucharabieh Illustrator, `<pattern>`, `<mask>`, `<clipPath>`, `<image>`, texte, traits seuls, tracé dense ou composé de plus de 30 sous-chemins) sont rendus en canvas (900 px max), puis leur canal alpha est vectorisé en contours (marching squares + simplification RDP) et reconstruit en `THREE.Shape` avec `holes` : les zones transparentes deviennent de vrais vides et l'extrusion laisse voir à travers le motif depuis les deux faces. Un fond opaque sombre uniforme (export avec fond) est retiré automatiquement. Le rendu raster est asynchrone, mis en cache par hash et signale `mockz:svg-extrusion-ready` à `SpaceCanvas` qui reconstruit la scène. Utilisé pour les portes design SVG, les arches SVG et les logos/étoiles lumineux.
- **Ambiances** : `studio`, `gallery`, `night` (configuration lumières/fond appliquée dans `SpaceCanvas`).
- **Panneaux** : boîtes/profils extrudés, matériaux + bordures, textures de visuels bakées côté client (mode Impression opaque sur la couleur du support, mode Découpe avec alpha réel), numérotation édition masquée au client/export.
- **Éléments procéduraux (35)** : `table`, `shelf`, `counter`, `vitrine`, `cube`, `pillar`, `buffet`, `bench`, `paillote`, `arche`, `stage`, `screen`, `speaker`, `bike`, `foosball`, `swing`, `figure`, `flowerpot`, `plant`, `bouquet`, `tree`, `palm`, `parasol`, `lamp`, `garland`, `kakemono`, `banner`, `sign`, `star`, `carpet`, `road`, `pavement`, `grass`, `stanchion`, `barrier` + **panneau libre**.
  - **Paillote** : toiture conique facettée (circulaire), pyramide 4 pans (carrée) ou toit en croupe étiré + poteaux intermédiaires (rectangulaire) ; poteaux, ceinture, socle et comptoir suivent les dimensions réelles.
  - **Déco** : pot de fleurs (rond / carré / jardinière), grande plante en pot haut, bouquet de fleurs en vase, arbre, palmier, parasol, lumière (lampadaire / projecteur sur pied, ampoule émissive + `PointLight`), guirlande (lumineuse / fanions / végétale — portée `width`, flèche `depth`, hauteur d'accroche `height`), kakémono (sur pied / roll-up / en X / mural) et logo suspendu (visuel recto/verso via `getPanelFrontTexture`, cordons et câble tendu).
  - **Scène & mobilier** : paillote, arche d'entrée, estrade (plateau, marche et nez de marche), écran LED (cadre + dalles émissives recto/verso sur pieds), enceinte sono (caisson + satellite, boomers), banc à lattes avec dossier incliné, buffet, barrière avec visuels, lettrage et logo lumineux.
  - **Figurants** : femme (pagne, foulard), homme (boubou), ado (jean, tee-shirt, casquette), enfant (short, tee-shirt, tête plus grande, couette) — chaque silhouette a son modèle canonique et sa hauteur réelle (`FIGURE_VARIANTS`, appliquée au changement de silhouette).
  - **Sol** : tapis (rectangulaire / rond), route (chaussée, rives continues, axe pointillé), pavés (grille de blocs en deux teintes, joints, géométrie partagée), gazon (dalle + bandes de tonte alternées) — libellés de dimensions Largeur / Longueur / Épaisseur.
  - **Cube / pilier** : marquage lettre/logo texture canvas ; cube = 6 faces, pilier = 4 faces latérales indépendantes.
- **Textures** : `getPanelFrontTexture` (visuels panneaux/kakémonos/logos), `getCubeBrandTexture` (lettres/logos), caches avec éviction.
- **Texte 3D extrudé** (`scene/extrudedText.ts`) : `getExtrudedTextAssets(text, {width, height, color, luminous})` génère un `TextGeometry` (police vectorielle `optimer_bold` embarquée, accents repliés si le glyphe manque), l'ajuste dans la largeur/hauteur, règle l'épaisseur du volume (26 à 90 mm) et met en cache géométrie et matériau. Lettrage lumineux, Arche, enseignes texte des portes : deux solides distincts recto/verso, `RoomModel.updateTextPairVisibility(camera)` n'affiche que la face tournée vers la caméra pour les paires recto/verso ; en Recto seul, aucune paire n'est enregistrée et le volume extrudé reste visible de dos (jamais masqué), appelé avant chaque rendu (boucle rAF, export PNG, export vidéo). Options `support` (Lettrage lumineux : sans mâts ni socle, lettres posées au sol ; Logo lumineux : sans socle ni mât), `verso`, `archeStyle` (`orientale|romane|gothique|portique|svg`), `archeTop` (`none|text|logo`), `archeSvgAssetId` (référencé dans `referencedAssetIds`). Les logos image restent sur deux plans texturés.

---

## 7. Limites (bornes clés)

| Élément | Bornes |
|---|---|
| Aire | 4 → 12 000 m² |
| Hauteur de murs | 0,5 → 12 m |
| Portes | 1 → 8 ; largeur 0,3 m → (longueur du mur) ; hauteur 0,3 → 12 m indépendante de `wallHeight` |
| Polygone | 3 → 12 côtés ; sommets ±120 m |
| Panneau | largeur 0,05 → 30 m, hauteur 0,05 → 15 m |
| Paillote | 0,8 → 12 m / 0,8 → 12 m / 1,2 → 6 m |
| Barrière à cordes | largeur 0,8 → 8 m, hauteur **0,3 → 1,4 m**, 2 → 8 piliers |
| Tapis | 0,4 → 8 m × 0,3 → 20 m |
| Guirlande | portée 0,8 → 16 m, flèche 0,05 → 1,5 m, accroche 0,4 → 10 m |
| Kakémono / logo suspendu | 0,3 → 4,5 m / 0,4 → 10 m de large ; élévation bannière ≤ 6 m |
| Brouillons / export | undo 60 pas, assets 2048 px, artboard WebM 960 px |
| Cadrage des visuels | zoom 0,5 → 3, décalages ±50 %, rotation ±180°, fond perdu +12 % |
| Modèles / presse-papiers / versions | 40 modèles, 200 éléments copiés, 12 versions par projet, 5 calques |

---

## 8. Tests & vérifications

```bash
npx tsc --noEmit        # 0 erreur
npx vitest run          # 31 fichiers, 241 tests
npm run build           # build production Vite
```

- `tests/room.test.ts`, `panels.test.ts`, `views.test.ts`, `tour.test.ts` : géométrie historique, panneaux (multi-spans, piliers, cercle), vues, parcours.
- `tests/panelShapes.test.ts` : profils de panneaux, placement, tapis, paillote, nouveaux éléments déco.
- `tests/polygonTemplates.test.ts` : modèles L (20/40/50/20, aire 1400 m², emprise 40 × 50, entrée `edge-0` de 20 m au bas), L inversé, U (8 côtés, creux dehors, centre intérieur), T (8 côtés), bornes des dimensions incohérentes.
- `tests/polygon.test.ts` : polygones réguliers (3–12), sommets personnalisés, murs `edge-N`, portes, panneaux, clamp, vues, nettoyage au changement de forme.
- `tests/publish.test.ts` : snapshot, références d'assets (visuels, logos faces de pilier, visuels de kakémonos/logos suspendus), BAT.
- `tests/projects.test.ts` : multi-projets Espace (CRUD, copie, découverte d'anciens brouillons), bundles `.json` export/import, clés d'espace.
- `tests/printProjects.test.ts` : multi-projets Print (CRUD, copie sans BAT/retours, découverte d'anciens projets), bundles Print export/import, validation des fichiers.
- `tests/polygonSides.test.ts` : conversion côté / surface des polygones réguliers, reconstruction fermée convexe d’un quadrilatère, triangles.
- `tests/signageFurniture.test.ts` : libellés des éléments scénographiques (`Buffet`, `Barrière avec visuels`, `Lettrage lumineux`, `Arche d’entrée`, `Logo lumineux`) et marque par défaut (`MARQUE`).
- `tests/annexes.test.ts` : résolution des espaces secondaires, portes d’annexe et instantané client.
- `tests/furnitureCatalog.test.ts` : catalogue étendu (12 nouveaux éléments historiques puis 109 éléments après la phase 5, familles, bornes, kakémonos, silhouettes de figurant).
- `tests/catalogPhase5.test.ts` : couverture des 74 éléments de la phase 5 (ordre, specs, mots-clés, libellés courts, limites et valeurs par défaut dans les bornes), options (estrade ronde, comptoir courbe, gazon bordé, kakémono double face, néon texte, tapis imprimable), 12 rôles de figurants et comptage des personnes (couple 2, groupe 3, poussette 0).
- `tests/instancing.test.ts`, `tourExterior.test.ts`, `performance.test.ts` (LOD, mode économie, thème), `assetsMaintenance.test.ts`, `offline.test.ts`, `productMetrics.test.ts`, `i18n.test.ts` : performances, parcours extérieur, thème clair, entretien des visuels, hors-ligne, mesure produit, bilingue client.
- `tests/shareLink.test.ts`, `variants.test.ts`, `activity.test.ts`, `notify.test.ts`, `shareQr.test.ts`, `feedbackReport.test.ts` : partage enrichi (rôles, mot de passe, expiration, filigrane, validations par étape), variantes A/B/C et votes, journal d’activité, webhook et mailto, QR code, récapitulatif PDF des retours.
- `tests/furnitureSearch.test.ts` : recherche du catalogue (accents, casse, pluriel, synonymes, multi-mots, panneau libre).
- `tests/align.test.ts` : alignement X/Z (bord, centre, bord opposé), répartition régulière, arrondi au centimètre.
- `tests/snap.test.ts` : aimantation 3D (grille 25 cm, centre, murs, cercle, désactivation).
- `tests/planMetrics.test.ts` : mesures du plan 2D (murs, surface, emprise, passage le plus étroit, effectif, zones, dégagement des entrées, distances entre polygones).
- `tests/planSafety.test.ts` : contrôles de sécurité indicatifs (capacité, issues requises, dégagement, passage, extincteurs, poste de secours).
- `tests/planData.test.ts` : modèles de zones, couleurs, repères de sécurité, assainissement des données relues.
- `tests/repeat.test.ts` : répétition en ligne et en cercle, orientation vers le centre, miroir X/Z, centre de sélection.
- `tests/planBackground.test.ts` : ajustement du fond de plan dans l'espace, calage par deux points (A fixe).
- `tests/planExport.test.ts` : planche A3 (échelle normalisée, cartouche, légende, cotes), SVG autonome, DXF R12 en millimètres réels.
- `tests/pdfWriter.test.ts` : structure PDF 1.4 (image DCTDecode, métadonnées latin1, table xref pointant chaque objet).
- `tests/layers.test.ts` : calques du catalogue (famille → calque), fusion des drapeaux visible / verrouillé, panneaux libres, bascule, compteurs, assainissement.
- `tests/brand.test.ts` : charte de marque (nettoyage de palette, application à un meuble ou une liste, teinte des nouveaux éléments).
- `tests/visualTransform.test.ts` : cadrage des visuels (contenir / couvrir / remplir, zoom, décalages, rotation, bornes, fond perdu, retouches).
- `tests/templates.test.ts` : modèles d'aménagement (extraction relative au centre, encombrement, instanciation bornée, stockage, plafond).
- `tests/clipboard.test.ts` : presse-papiers entre projets (copie multi-types, stockage, collage décalé / borné, fusion des assets).
- `tests/versions.test.ts` : versions nommées (aperçu, copie profonde, plafond 12, renommage, suppression, restauration, repli quota).

QA navigateur effectuée pour la phase 3 : calques (Déco masqué → plante absente de la 3D, du plan 2D et du SVG exporté ; Mobilier verrouillé → glissé, flèche et suppression neutralisés avec notice), charte de marque (#1e3a8a / #f5a623 → banc ajouté teinté, option « nouveaux éléments » mémorisée), édition des visuels (import PNG 640 × 320, zoom 180 %, rotation 45°, cadrage +25 %, fond perdu 1,12, réinitialiser ; panneau mural zoom 150 % visible en 3D), modèles et presse-papiers entre deux projets (modèle « Banc seul » enregistré puis inséré, presse-papiers « Espace Phase 3 » collé dans « Espace Récepteur »), versions (« Avant essai » avec aperçu JPEG 4,7 Ko, restaurée après ajout d'un banc, supprimée), audits 1440 / 390 : 0 débordement.

QA navigateur effectuée : tableaux de bord Espace et Print (vide, cartes, recherche, création, renommage, duplication, suppression, import, export), éditeurs (polygone + déco + paillote, header projet, statut cloud ; Print avec nom/client), aperçu client, et scénarios « autre appareil » (localStorage + IndexedDB vidés → connexion par clé → projets Espace **et** Print + visuels restaurés depuis Firestore).

---

- **Export vidéo MP4 / WebM, format et résolution** (`video/exportSettings.ts`) : `VideoExportOptions { format: mp4|webm, orientation: landscape|portrait, resolution: 720|1080|1440 }` ; `videoDimensions` renvoie 1280×720, 1920×1080, 2560×1440 en paysage et les dimensions inversées en portrait ; `videoAspect`, `videoBitrate` (MP4 8/12/22 Mb/s selon résolution, WebM 6/8/12), `pickVideoMime` (MP4 avc1 High avec repli baseline/WebM VP9), `adaptFovForAspect` (élargit le champ vertical en portrait pour conserver le cadrage horizontal, plafonné à 82°). Modale : MP4 sélectionné par défaut si `MediaRecorder.isTypeSupported` l'accepte, sinon WebM ; boutons Format, Cadrage, Résolution ; total et nom de fichier mis à jour (`mockz-espace-1920x1080-….mp4`). `SpaceStudio.handleExportVideo` passe l'aspect cible à `getViewPose` pour recadrer les presets (`fit: true`) ; `SpaceCanvas.exportVideo` redimensionne le renderer WebGL à la résolution choisie (`setPixelRatio(1)`, `setSize(outW,outH,false)`, `camera.aspect` cible), rend réellement à cette résolution, encode en MP4 (`captureStream(30)`, pas de requestFrame pour MP4) ou WebM (requestFrame), puis restaure renderer, aspect et FOV. Vérifié : MP4 720×1280 portrait 2,04 s et MP4 1920×1080 paysage 2,03 s (H.264 High, 30 i/s), WebM 1280×720 VP9.

## 9. Limites connues / suite

- La clé d'espace n'a pas de récupération (pas d'email/mot de passe) : c'est le prix du zéro coût et de l'absence de backend d'authentification. L'export `.json` par projet (Espace ou Print) sert de sauvegarde de secours.
- `spaceProjects` et les contenus Print supprimés ne sont pas supprimés côté client (règles `delete` interdites) : une suppression retire la fiche de l'index de l'espace et pose un tombstone local ; les documents restent orphelins dans Firestore.
- L'auto-save cloud Print continue d'écrire dans `projects/<printId>` même sans espace de travail (comportement historique de partage client) ; l'espace de travail n'ajoute que l'index multi-projets et la synchro inter-appareils.
- Export vidéo Espace : MediaRecorder + canvas 2D, l'onglet doit rester visible. MP4 H.264 disponible dans Chromium/Chrome/Edge récents et bascule automatique en WebM VP9 si le codec MP4 n'est pas accepté par le navigateur.
