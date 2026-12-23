# Mockz — Vue d’ensemble du projet (état au 23 décembre 2026)

> Document vivant : ce que fait Mockz aujourd’hui, comment c’est construit, comment le tester et ce qui reste à faire.
> **Un seul dépôt, deux studios 3D** : **Mockz Print** (mockups d’imprimés, route par défaut) et **Mockz Espace** (configurateur d’espaces, route `?app=space`).

---

## 1. Lancer, tester, compiler

```bash
npm install                 # dépendances
npm run dev                 # serveur Vite sur http://localhost:5173
npx tsc --noEmit            # vérification TypeScript
npx vitest run              # tests unitaires purs (91 tests / 6 fichiers)
npm run build               # build production (dist/)
```

Routes utiles :

| URL | Usage |
|---|---|
| `http://localhost:5173/` | Mockz Print (studio historique) |
| `?app=space&p=<projectId>` | Studio Mockz Espace (brouillon local) |
| `?app=space&view=client&preview=<projectId>` | Aperçu client local d’un brouillon |
| `?app=space&view=client&s=<shareId>` | Lien client publié (Firestore, lecture seule + commentaires/BAT) |

Persistance : brouillon dans `localStorage` (`mockz_space_<projectId>`), images pleine résolution dans **IndexedDB**, publication dans **Firestore** (`spaceShares/<shareId>` + `spaceAssets/<hash>`). Aucun stockage payant.

---

## 2. Mockz Print (studio historique)

- Mockup 3D de livrets, brochures et faire-part : base 4 volets (couverture, intérieur G/D, dos), formats A5/A4/carré/paysage, pagination étendue (4 → 32 pages).
- Import PDF multi-pages côté client (`pdfjs-dist`) et images par page, formats visibles en 3D.
- Simulateur papier & finitions : grammages 120/250/350 g, couchés mat/brillant, kraft, texturé, dorure, vernis.
- Vues caméra, rotation auto, export PNG, partage client avec BAT.
- Code : `src/App.tsx` (aiguilleur) + composants Print existants, `src/utils/cloudSync.ts`.

---

## 3. Mockz Espace — ce qui est fait

### 3.1 Espace & entrées (onglet **Espace**)
- Formes : **rectangle**, **carré**, **cercle** (surface au sol 4 → 12 000 m², ratio, dimensions, hauteur de murs 0,5 → 5 m).
- Jusqu’à 8 **entrées designer** : Cadre, Portique, Arche, Tours, SVG vectoriel importé ; mur, position (plan ou curseur), largeur 0,3 m → mur, hauteur 0,5 m → murs ; couleur de marque, enseigne texte **ou** logo/image, couleur du texte.
- Finitions : sol (béton ciré, etc.), murs, ambiance ; **masquage global des murs** en un clic (jamais de redimensionnement automatique des panneaux).
- Les murs restent opaques ; la caméra entre dans la pièce par zoom/orbite.

### 3.2 Panneaux (onglet **Panneaux**)
- Pose automatique (« Habiller les murs ») ou manuelle par mur ; **piliers centrés sur les jointures réelles** (`getPillarPlacements`), largeur réglable, ON par défaut, switch global « Piliers sur tous les murs ».
- Sans pilier, les panneaux sont strictement jointifs. Largeur/hauteur par panneau (0,05 m → 30 m / 15 m), matériaux (PVC, Forex, Bois, Acrylique, Rétroéclairé) et bordures (aucune, alu, bois).
- Visuels **double-face indépendants** (intérieur/extérieur) : PNG alpha, JPG, WebP, SVG, PDF multi-pages ; modes **Impression** (l’alpha laisse voir le support) et **Découpe** (silhouette réelle, transparence), ajustement Contenir / Couvrir / Remplir.
- **Formes de panneaux** par panneau (mural et libre) : Droit, **Zigzag accordéon**, **Courbe**, **Vague**, **Plié** — largeur, points d’accroche et piliers inchangés ; visuels continus sur les plis.
- Numérotation des panneaux sur les deux faces en édition (masquée au client et à l’export PNG), sélection par clic 3D ou bande de vignettes, déplacement avant/après, suppression.

### 3.3 Éléments & mobilier (onglet **Éléments**)
- Bibliothèque procédurale (zéro asset externe) : Table & chaises (plateau rectangulaire/ronde/ovale, 0–12 chaises), Étagère (2–6 niveaux), Comptoir, Vitrine, **Cube**, **Pilier cube**, Paillote, Vélo, Babyfoot, **Balançoire 2 places**, Figurant (femme/homme/enfant), **Tapis**, **Barrière à cordes**.
- **Panneau libre** double-face (formes Droit/Zigzag/Courbe/Vague/Plié) pour construire des stands.
- **Marquage cube / pilier** :
  - **Cube** : un seul marquage (Aucun / Lettre ≤ 6 caractères / Logo de la bibliothèque ou importé) dupliqué sur **les 6 faces**, dessus/dessous compris.
  - **Pilier** : marquage **indépendant sur les 4 faces latérales** (onglets Avant / Droite / Arrière / Gauche, chacun Aucun/Lettre/Logo) ; le **dessus et le dessous gardent la couleur principale** (pas de bandeau accent). Les anciens piliers à marquage global sont migrés vers 4 faces identiques.
- **Barrière à cordes** : 2–8 piliers (stepper), corde rouge tombante calculée automatiquement entre chaque paire, largeur = écartement, hauteur **0,3 → 1,4 m**.
- **Tapis** : ajouté automatiquement au seuil de l’entrée, dans l’axe de la porte, longueur réglable (0,3 → 20 m), « Recentrer à l’entrée » ; déplaçable partout.
- **Placement libre intérieur + extérieur** : glisser-déposer en 3D (raycast sol infini), autorisé jusqu’à 12 m au-delà de l’enceinte ; un glisser = une seule entrée d’undo.
- Toute la géométrie est procédurale et sans coût : `src/space/furniture.ts` (specs/bornes) et `src/space/scene/furniture.ts` (constructeurs Three.js).

### 3.4 Visuels (onglet **Visuels**)
- Bibliothèque d’assets locale (PNG/JPG/WebP/SVG/PDF), badge d’utilisation, « Appliquer » au panneau sélectionné (un PDF remplit les panneaux suivants), suppression en deux temps ; glisser un fichier sur un panneau en 3D l’applique directement.

### 3.5 Visite (onglet **Visite**)
- **Parcours POV** : plan SVG cliquable (ajout/déplacement des points), pauses, libellés, cible du regard (auto/panneau/stand/point), hauteur d’œil, vitesse ; lecture POV (Catmull-Rom centripète, clavier Espace/←/→/Échap), HUD dédié.
- **Vues enregistrées** + presets (Haut, Face, Entrée, Dos, Perspective), restauration caméra.
- **Export vidéo multi-vues WebM** (960 px de large) pour montrer le projet au client sans qu’il manipule la 3D ; l’onglet doit rester visible pendant l’export.
- Export PNG de la vue courante.

### 3.6 Publication, client & BAT
- Bouton **Partager** : publication d’un snapshot immuable (Firestore) + assets référencés uniquement (visuels panneaux, enseignes, portails SVG, logos de cubes, logos **par face de pilier**).
- Lien client `?app=space&view=client&s=<shareId>` : lecture seule, vues, parcours, **commentaires épinglés** (avec réponses studio) et **BAT**.
- Republish conserve commentaires et BAT ; règles Firestore dans `firestore.rules`.

### 3.7 UI / UX — règles appliquées
- Dark chaud, or `#ffc300`, icônes Lucide, aucun emoji, textes français, micro-labels ≥ 10 px, focus visibles.
- **Onglets latéraux (5)** : Espace · Panneaux · Éléments · Visuels · Visite (grille 5 colonnes sans badges, compteurs dans les en-têtes).
- **Accordéons exclusifs partout où le contenu est long** : un seul volet ouvert à la fois ; ouverts = carte bordée or + en-tête or + barre latérale + chevron retourné ; fermés = titre + résumé d’une ligne. Sections :
  - **Espace** : Espace / Entrées / Finitions.
  - **Panneaux** : Taille des panneaux / Options du mur / Panneau N · Taille & forme / Matériau & bords / Visuel (sélectionner un panneau ouvre directement « Taille & forme » ; barre d’actions du panneau toujours visible au-dessus).
  - **Éléments** : Ajouter un élément / Éléments placés / Options & marquage / Taille & position / Couleurs (sélectionner un élément ouvre directement options ou taille ; barre d’actions de l’élément au-dessus ; panneau libre : Taille & position / Forme, matière & visuels).
  - **Visuels** : Bibliothèque repliable.
  - **Visite** : Réglages du parcours / Vues enregistrées (exclusifs).
- **ColorField unique partout** (Éléments Couleur principale/Accent, Espace Couleur de marque/texte) : **Noir**, **Blanc**, puis **pipette qui ouvre directement le sélecteur natif** (sur macOS/Chrome : nuancier + pipette + champ **HEX** intégré). Aucun panneau intermédiaire, aucun champ hex inline qui se coupe, aucune palette supplémentaire par appel.
- Responsive audité à 1440 / 1024 / 390 / 360 px : `aside.scrollWidth === clientWidth`, `tablist.scrollWidth === clientWidth`, `documentElement.scrollWidth === innerWidth`.

---

## 4. Architecture du code (`src/space/`)

```
SpaceStudio.tsx / ClientSpaceApp.tsx     orchestration studio & client
types.ts                                 modèle de données complet (venue, runs, panels, éléments, tour, partage)
furniture.ts                             catalogue, specs, bornes, helpers marquage pilier (pillarFaceBrands)
geometry/
  room.ts                                dimensions/espace, murs, portes, spans libres, résolution venue
  panels.ts                              auto-remplissage, répartition multi-spans, piliers, formes, visuels, layout
  panelShapes.ts                         profils de panneaux (flat/zigzag/curve/wave/fold) + surfaceAt
  placement.ts                           clampPlacement (intérieur + extérieur), entranceCarpetPlacement
  stands.ts, views.ts, tourMath.ts       stands, caméras, parcours
scene/
  SceneBuilder.ts                        construit la scène depuis le projet (murs, portes, panneaux, éléments, vues)
  furniture.ts                           géométrie procédurale des 13 types d’éléments + marquage cube/pilier
  textures.ts                            bake canvas des visuels panneaux, enseignes, logos cubes/piliers, badges
  materials.ts, TourController.ts        matériaux, lecture parcours POV
components/
  SpaceSidebar.tsx, SetupWizard.tsx, PanelsPanel.tsx, ElementsPanel.tsx,
  AssetsPanel.tsx, TourPanel.tsx, SpaceCanvas.tsx, ColorField.tsx, Collapsible.tsx,
  NumberField.tsx, SidebarHeader.tsx, AssetPickerModal.tsx, VideoExportModal.tsx,
  SpaceShareModal.tsx, SpaceCommentsDrawer.tsx, SpaceBatModal.tsx, ViewsBar.tsx, TourHud.tsx
cloud/
  snapshot.ts                            buildSnapshot, referencedAssetIds (assets réellement utilisés)
  publish.ts, share.ts, firestoreRest.ts publication, lecture lien client, commentaires/BAT
state/projectStore.ts                    état, undo/redo par transactions, brouillon local
state/assetsStore.ts                     IndexedDB images
tests/ (Vitest)                          panneaux, piliers, formes, placement, snapshot/publication, géométrie
```

Points techniques à ne pas régresser :
- Piliers : toujours `getPillarPlacements(rv, run)` (géométrie des jointures), jamais un calcul sur l’arc du mur.
- Masquer les murs ne redimensionne jamais les panneaux ; un seul toggle global.
- Formes de panneaux : les extrémités restent dans le plan (z = 0) pour préserver joints et piliers.
- Marquage cube : 6 faces identiques ; pilier : 4 faces latérales indépendantes, dessus/dessous couleur unie.
- Snapshot : `referencedAssetIds` doit inclure les logos de **toutes** les faces de pilier + `brandAssetId` des cubes.
- Export vidéo : canvas 2D intermédiaire + MediaRecorder WebM, onglet visible obligatoire ; MP4 navigateur abandonné (sortie invalide).
- `Collapsible` contrôlé par le parent (`open`/`onToggle`) pour garantir l’exclusivité ; ne pas mélanger ouvertures indépendantes dans un même onglet.

---

## 5. Ce qui reste à faire / pistes validées à venir

Idées demandées à cadrer puis valider avant implémentation (voir récap de conception) :
- **Formes de paillote** : circulaire (actuelle), carrée, rectangulaire (variantes de toiture/auvents).
- **Espace polygonal / personnalisé** : triangle, polygone régulier (3–12 côtés), puis côtés inégaux / tracé libre pour reproduire une parcelle réelle ; murs, portes, panneaux et caméra à adapter.
- **Décoration & vie de l’espace** : pots de fleurs, lumières, guirlandes tendues, kakémonos, banderoles, logos/images suspendus ou accrochés.

---

*Document tenu à jour à chaque lot livré. Dernier lot : sélecteur de couleur natif direct, refonte des accordéons exclusifs avec état ouvert visible, mise à jour de cette vue d’ensemble (91 tests).*
