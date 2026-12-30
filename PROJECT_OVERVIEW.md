# Mockz — Vue d’ensemble du projet (état au 23 décembre 2026)

> Document vivant : ce que fait Mockz aujourd’hui, comment c’est construit, comment le tester et ce qui reste à faire.
> **Un seul dépôt, deux studios 3D** : **Mockz Print** (mockups d’imprimés) et **Mockz Espace** (configurateur d’espaces), réunis derrière un tableau de bord unique « Mes projets ».

---

## 1. Lancer, tester, compiler

```bash
npm install                 # dépendances
npm run dev                 # serveur Vite sur http://localhost:5173
npx tsc --noEmit            # vérification TypeScript
npx vitest run              # tests unitaires purs (409 tests / 63 fichiers)
# e2e
npx playwright test         # 4 scénarios + captures (npm run test:e2e)
npm run build               # build production (dist/)
```

Routes utiles :

| URL | Usage |
|---|---|
| `http://localhost:5173/` | **Mes projets** unifié (Espace + Print), filtre Tous |
| `?app=space` | **Mes projets** unifié, filtre Espace |
| `?app=space&p=<projectId>` | Studio Mockz Espace (brouillon local) |
| `?app=space&view=client&preview=<projectId>` | Aperçu client local d’un brouillon |
| `?app=space&view=client&s=<shareId>` | Lien client publié (Firestore, lecture seule + commentaires/BAT) |
| `?app=print` | **Mes projets** unifié, filtre Print |
| `?app=print&p=<projectId>` | Éditeur Mockz Print |
| `?app=print&view=client&p=<projectId>` | Vue client Print (lecture cloud, commentaires et BAT) |

Persistance : brouillon dans `localStorage` (`mockz_space_<projectId>`), index multi-projets (`mockz_space_projects_index_v1`), images pleine résolution dans **IndexedDB** (`mockz-space`), publication dans **Firestore** (`spaceShares/<shareId>` + `spaceAssets/<hash>`), comptes légers / synchro multi-appareils dans `spaceWorkspaces/<clé>` + `spaceProjects/<clé>_<projectId>`. Aucun stockage payant. Détail complet : [`docs/SPACE.md`](./docs/SPACE.md).

---

## 2. Mockz Print (studio historique)

- Mockup 3D de livrets, brochures et faire-part : base 4 volets (couverture, intérieur G/D, dos), formats A5/A4/carré/paysage, pagination étendue (4 → 32 pages).
- Import PDF multi-pages côté client (`pdfjs-dist`) et images par page, formats visibles en 3D.
- Simulateur papier & finitions : grammages 120/250/350 g, couchés mat/brillant, kraft, texturé, dorure, vernis.
- Vues caméra, rotation auto, export PNG, partage client avec BAT.
- **Mes projets** : le tableau de bord unifié (`/`, `?app=space` ou `?app=print` selon le filtre) gère aussi les projets Print (nom + client, format, pages, BAT, retours), création, renommage, duplication, suppression confirmée, export/import `.json` avec pages et visuels ; nom/client visibles dans l’en-tête de l’éditeur et enregistrés dans le document cloud `projects/<id>`.
- **Espace de travail cloud partagé** avec Mockz Espace (même clé) : la synchro récupère/envoie aussi les projets Print entre appareils.
- Code : `src/App.tsx` (aiguilleur) + `src/print/PrintStudio.tsx`, `src/print/state/printProjects.ts`, `src/print/state/printFiles.ts`, `src/print/components/PrintProjectsDashboard.tsx`, `src/utils/cloudSync.ts`.

---

## 3. Mockz Espace — ce qui est fait

### 3.1 Espace & entrées (onglet **Espace**)
- Formes : **rectangle**, **carré**, **cercle**, **polygone régulier** (3 → 12 côtés) et **polygone personnalisé** (éditeur de sommets : déplacer, ajouter, retirer, revenir au régulier ; côtés inégaux pour reproduire une parcelle réelle) — surface au sol 4 → 12 000 m², ratio, dimensions, hauteur de murs 0,5 → 12 m. **Forme rapide** pour les polygones : modèles paramétrables **En L**, **En U** et **En T** (dimensions au clavier, ex. L client 20 m entrée / 40 m dos / 50 m long / retour 20 m en un clic, retour à droite ou à gauche, surface et emprise calculées, entrée par défaut sur le côté 1). `polygonTemplate` est conservé sur `VenueSpec` et `AnnexSpace` pour rééditer les dimensions ; glisser un sommet ou « Personnaliser les sommets » détache le modèle en tracé libre. Chaque côté de polygone est un mur (`edge-N`) : porte, panneaux, piliers, caméra et aperçu plan s’y adaptent, y compris pour les polygones non convexes (L, U, T).
- Jusqu’à 8 **entrées designer** : Cadre, Portique, Arche, Tours, SVG vectoriel importé ; mur, position (plan ou curseur), largeur 0,3 m → mur, hauteur 0,5 m → murs ; couleur de marque, enseigne texte **ou** logo/image, couleur du texte.
- Finitions : sol (béton ciré, etc.), murs, ambiance ; **masquage global des murs** en un clic (jamais de redimensionnement automatique des panneaux).
- Les murs restent opaques ; la caméra entre dans la pièce par zoom/orbite.

### 3.2 Panneaux (onglet **Panneaux**)
- Pose automatique (« Habiller les murs ») ou manuelle par mur ; **piliers centrés sur les jointures réelles** (`getPillarPlacements`), largeur réglable, ON par défaut, switch global « Piliers sur tous les murs ».
- Sans pilier, les panneaux sont strictement jointifs. Largeur/hauteur par panneau (0,05 m → 30 m / 15 m), matériaux (PVC, Forex, Bois, Acrylique, Rétroéclairé) et bordures (aucune, alu, bois).
- Visuels **double-face indépendants** (intérieur/extérieur) : PNG alpha, JPG, WebP, SVG, PDF multi-pages ; modes **Impression** (l’alpha laisse voir le support) et **Découpe** (silhouette réelle, transparence), ajustement Contenir / Couvrir / Remplir.
- **Formes de panneaux** par panneau (mural et libre) : Droit, **Zigzag accordéon**, **Courbe**, **Vague**, **Plié** — nombre d’ondulations / plis (1 à 16) et **Force** du relief (0 à 5, multiplicateur d’amplitude) réglables au clavier ; largeur, points d’accroche et piliers inchangés ; visuels continus sur les plis.
- Numérotation des panneaux sur les deux faces en édition (masquée au client et à l’export PNG), sélection par clic 3D ou bande de vignettes, déplacement avant/après, suppression.

### 3.3 Éléments & mobilier (onglet **Éléments**)
- Bibliothèque procédurale (zéro asset externe) : Table & chaises (plateau rectangulaire/ronde/ovale, 0–12 chaises), Étagère (2–6 niveaux), Comptoir, Vitrine, **Cube**, **Pilier cube**, **Buffet**, **Banc**, **Paillote** (circulaire, carrée ou rectangulaire), **Arche d’entrée**, **Estrade**, **Écran LED**, **Enceinte sono**, Vélo, Babyfoot, **Balançoire 2 places**, **Figurant** (femme / homme / enfant / ado, tailles réelles), **Pot de fleurs** (rond / carré / jardinière), **Grande plante**, **Bouquet de fleurs**, **Arbre**, **Palmier**, **Parasol**, **Lumière** (lampadaire / projecteur sur pied), **Guirlande** (lumineuse / fanions / végétale), **Kakémono** (sur pied / roll-up / en X / mural), **Logo suspendu** (bannière tendue), **Lettrage lumineux**, **Logo lumineux**, **Tapis**, **Route**, **Pavés**, **Gazon**, **Barrière à cordes**, **Barrière avec visuels**.
- **Paillote** : toiture conique facettée (circulaire), pyramide 4 pans (carrée), toit en croupe étiré + poteaux intermédiaires (rectangulaire) ; dimensions réelles, socle, ceinture et comptoir adaptés.
- **Déco & suspension** : kakémonos et logos suspendus reçoivent un visuel ou logo (picker d’assets, recto/verso lisible, ajusté sans déformation) ; guirlandes avec portée / flèche / hauteur d’accroche réglables ; lumières avec ampoule émissive + éclairage ponctuel.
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
- **Parcours POV** : plan SVG cliquable (ajout/déplacement des points) qui affiche désormais les **éléments de la scène** : empreintes et points colorés du mobilier (couleur par groupe), panneaux libres, stands, panneaux muraux, entrées et contours des annexes, avec légende ; pauses, libellés, cible du regard (auto/panneau/stand/point), **hauteur d’œil, vitesse, champ de vision (45–95°, 62° par défaut) et regard devant (0,4–4 m)** avec réinitialisation ; lecture POV (Catmull-Rom centripète, FOV réglé, clavier Espace/←/→/Échap), HUD dédié.
- **Vues enregistrées** + presets (Haut, Face, Entrée, Dos, Perspective, **Drone**, **Immersion**), restauration caméra.
- **Réglages des vols** (`FlightSettings.tsx`) : panneau « Réglages des vols » dans Présenter et bouton flottant « Réglages du vol » pendant les vues Drone/Immersion (panneau `.mz-flight-float` appliqué en direct, le plan est régénéré au même instant du parcours). Stockés dans `SpaceProject.droneSettings` (`altitudeOffset` défaut 0,8 m, `distanceFactor` 0,55–1,8, `duration` 10–120 s) et `SpaceProject.immersionSettings` (`height`, `clearance`, `lookAhead`, `duration`, `reverse`), copiés dans le snapshot publié.
- **Vue drone cinématique** (`geometry/drone.ts`, `spaceFocus.ts`) : centrée **exactement sur l'espace sélectionné** (annexe ou pièce principale, jamais l'union des espaces), altitude et rayon rapprochés (élévation par défaut +0,8 m pour voir l'intérieur, altitude minimale calculée pour garder la ligne de vue au-dessus du mur d'entrée). Toujours en boucle continue de 30,5 s : orbite 360°, travelling entrée → fond, travelling latéral en retrait du côté droit, vue d'ensemble. **Vue Immersion** (`geometry/immersion.ts`, kind `immersion`) : vol bas par défaut à ≈ 1,9 m (0,9 m minimum pour murs très bas) à l'intérieur de l'espace sélectionné, boucle fermée calculée par A* sur grille autour des empreintes des éléments hauts (> 1,5 m) et panneaux libres, lissée en Catmull-Rom, 18 s ; passe réellement entre les éléments. Les deux vues sont dans `ViewsBar` et exportables en vidéo (`VideoPlan { drone } / { immersion }` avec `durationSec` réglé). Le **Parcours POV** est aussi exportable en vidéo (`VideoPlan { tour }`, durée = timeline du parcours, FOV et regard du parcours appliqués).
- **Export vidéo multi-vues MP4 ou WebM** : format **MP4 H.264** par défaut (lisible partout ; repli automatique WebM VP9 si le navigateur ne l’accepte pas), **cadrage Paysage 16:9 ou Portrait 9:16**, **résolution HD 720p, Full HD 1080p ou 2K 1440p** (1280×720, 1920×1080, 2560×1440 en paysage ; inversées en portrait), 30 i/s. Le rendu WebGL est refait à la résolution et à l’aspect de sortie (les presets sont recadrés pour le format choisi, le champ vertical des vols et du parcours est adapté en portrait), puis encodé par MediaRecorder dans un canvas 2D intermédiaire. Le plan **Vue drone** enchaîne le vol complet (durée réglée, 30,5 s par défaut), la **Vue immersion** 18 s par défaut, le **Parcours POV** le trajet complet avec pauses, regards et champ de vision ; les autres vues gardent la durée par vue ; l’onglet doit rester visible pendant l’export.
- Export PNG de la vue courante.

### 3.6 Publication, client & BAT
- Bouton **Partager** : publication d’un snapshot immuable (Firestore) + assets référencés uniquement (visuels panneaux, enseignes, portails SVG, logos de cubes, logos **par face de pilier**, visuels de **kakémonos / logos suspendus**, panneaux libres et mobilier).
- Lien client `?app=space&view=client&s=<shareId>` : lecture seule, vues, parcours, **commentaires épinglés** (avec réponses studio) et **BAT**.
- Republish conserve commentaires et BAT ; règles Firestore dans `firestore.rules`. L’aperçu client local (`preview=`) charge aussi les visuels du mobilier et des panneaux libres depuis le brouillon complet.

### 3.7 Mes projets & compte cloud léger

- **Tableau de bord unifié « Mes projets »** (`UnifiedDashboard.tsx`, route `/`) : projets Espace et Print dans une seule grille (miniature 3D réelle — scène du projet ou livret fermé — rendue hors écran puis mise en cache dans IndexedDB, aperçu plan SVG ou couverture livret en repli, type, client, dimensions/format, date), filtres Tous / Espace / Print avec compteurs, recherche, statuts réels (Brouillon, Partagé, Commenté, BAT validé — retours et BAT Espace lus depuis `spaceShares/<shareId>`), création avec choix du type, renommage/client, duplication, suppression confirmée, export / import `.json`, bandeau de sauvegarde cloud expliqué simplement. Les routes `?app=space` et `?app=print` ouvrent le même écran sur le filtre correspondant.
- **Modales courbes** : `SpaceShareModal` et `VideoExportModal` adoptent le design system (la modale Vidéo est refaite : sélection des vues, ordre, durée par vue, options techniques repliées, progression, téléchargement).
- **Sauvegarde locale automatique** par projet + flush sur fermeture de page : on peut quitter un client, ouvrir un autre projet et revenir sans perte. Aucun compte n’est nécessaire pour cet usage.
- **Espace de travail cloud gratuit** (optionnel) : clé secrète de 20 caractères (formatée `ABCD-EFGH-…`) créée ou saisie pour retrouver les projets sur un autre appareil ; sync bidirectionnelle (projets + assets référencés) **pour Mockz Espace et Mockz Print avec la même clé** ; envoi automatique différé dans l’éditeur Espace (« Cloud à jour / Synchro cloud… / Cloud en attente »), fiche Print poussée après chaque auto-save ; tombstones pour propager les suppressions, déconnexion sans perte. Pas de mot de passe ni d’email transactionnel : zéro coût, zéro backend d’auth.

### 3.8 UI / UX — coque quatre temps et design system (étape 3)

- **Direction visuelle retenue** : A · Atelier avec les courbes de C · Terrain. Brun noir chaud, or `#ffc300` parcimonieux, titres serif de caractère, interface sans, valeurs en monospace, cartes et boutons courbes. Tokens et composants dans `src/styles/space-shell.css` ; détail dans `docs/design/etape-3/DESIGN-SYSTEM.md`.
- **Coque du studio** (`SpaceStudio.tsx`) : barre supérieure (logo M serif, projet + client, Mes projets, Annuler / Rétablir, état cloud, bibliothèque de visuels, aperçu local, Partager) ; rail vertical des temps à gauche ; scène 3D majoritaire avec cotes, vues en pilule et aide caméra ; inspecteur en carte flottante courbe à droite (28 px, défilement interne).
- **Quatre temps libres** : `01 Espace`, `02 Habiller`, `03 Aménager`, `04 Présenter`. L'ancienne barre latérale à cinq onglets n'est plus montée (`SpaceSidebar.tsx` conservé pour référence, remplacé par `SetupWizard`, `PanelsPanel`, `ElementsPanel` et le nouveau `PresentPanel`).
  - **Espace** : `SetupWizard` complet (forme, dimensions, murs, entrées designer, finitions, ambiance), restylé ; réinitialisation avec confirmation.
  - **Habiller** : `PanelsPanel` complet, restylé ; sélection d'un panneau ou d'un mur, pose automatique, piliers, tailles, matériaux, formes, visuels double-face, import et dépôt direct. Le sélecteur de visuels reste contextuel (`AssetPickerModal`) ; la bibliothèque complète s'ouvre en modale depuis la barre ou depuis Présenter.
  - **Aménager** : `ElementsPanel` complet ; la bibliothèque est maintenant une grille de **tuiles visuelles** en trois colonnes (icône agrandie, libellé, catégories), en plus des contrôles existants (éléments placés, options, marquage, taille et position, couleurs).
  - **Présenter** : `PresentPanel` regroupe `Envoyer un lien`, `Exporter une image`, `Exporter une vidéo`, `Aperçu local`, `Bibliothèque de visuels`, puis les vues et le parcours POV (`TourPanel` intégré sans en-tête redondant). Les modales de partage et d'export vidéo existantes sont ouvertes depuis ce hub.
- **Sélection contextuelle conservée** : cliquer un panneau dans la scène ouvre Habiller ; cliquer un meuble ou un panneau libre ouvre Aménager. Les accordéons exclusifs restent utilisés à l'intérieur des panneaux ; ils sont restylés en cartes courbes 20 px, chevron en pastille, état ouvert or doux.
- **Actions destructives protégées** : « Démo » et « Réinitialiser » ouvrent une confirmation courbe (`ConfirmDialog.tsx`, rôle dialogue, focus sur confirmer, Échap) et rappellent que ⌘Z reste disponible.
- **ColorField unique** conservé : **Noir**, **Blanc**, puis **pipette qui ouvre directement le sélecteur natif** (nuancier + pipette + champ HEX intégré), sans panneau intermédiaire.
- **Responsive vérifié** à 1440, 1024, 390 et 360 px : à 1024 px, rail 80 px, inspecteur 352 px, scène 592 px, barre compactée ; à 390 px, scène en haut (42 vh), rail horizontal de pilules, inspecteur en feuille, barre sans débordement. `documentElement.scrollWidth === innerWidth`, `inspector.scrollWidth === clientWidth`. `prefers-reduced-motion` respecté.

### 3.9 Étape 4 & contrôle final (étape 5)

- **Vue client Espace mobile** : en-tête flottant courbe avec eyebrow (`Aperçu local` ou `Version N`), retour à l’éditeur, barre de vues en pilule, dock mobile à libellés visibles (`Commenter`, `Valider le bon à tirer` / `BAT validé`, `Parcours`), aide de navigation au-dessus du dock. La modale BAT (`SpaceBatModal`) est refaite en carte courbe accessible (résumé, nom, notes, case de confirmation avec libellé, reçu de validation).
- **Print aligné** : en-tête éditeur (`Header.tsx`) avec logo M, projet/client, format et vues en pilules, actions libellées et `Exporter HD` en or ; en-tête client (`ClientHeader.tsx`) flottant avec spécifications et barre d’actions mobile scrollable où `Valider le BAT` est prioritaire ; sidebar et capsule de contrôles harmonisées, FAB commentaires remonté pour ne plus masquer les contrôles ; capsule de contrôles sans recadrage à 390 et 360 px.
- **Contrastes** : tokens vérifiés ; `--mz-faint` ajusté à `#8f7e6a` pour dépasser 4,5:1 sur fond et panneau (4,83:1 et 5,00:1). Focus clavier visible (contour or 2 px) sur boutons, liens et rôles interactifs ; champs avec bordure or au focus. Détail du contrôle final : `docs/design/etape-5/CONTROLE-FINAL.md`.

### 3.10 Plan 2D et éléments scénographiques

- **Plan 2D** (`Plan2DModal.tsx`, bouton dans l’en-tête Éléments de l’étape Aménager) : vue de dessus de l’enceinte, grille à pas réglable (10 cm, 25 cm, 50 cm, 1 m ou libre), **aimant** d’alignement sur le centre, les murs et les centres des autres éléments, **aimant de rotation** sur les axes et les angles parallèles, poignée de rotation, champs X / Z / Angle, retrait d’un élément, repères or pendant le glissement. **Zoom** de 80 % à 400 % à la molette (centré sous le curseur), boutons − / % (clic = recentrer) / +, panoramique au clic droit ou molette du milieu ; le glisser des éléments tient compte du zoom. Les modifications sont appliquées à la scène 3D au relâchement.
- **Sélection multiple 2D et 3D** : Maj / Ctrl / Cmd + clic ajoute ou retire de la sélection, le clic-glissé dans le vide du plan 2D trace un cadre de sélection (marquee) ; glisser un élément sélectionné déplace tout le groupe. Flèches 0,10 m par appui, Maj + flèche 0,50 m, Suppr / Retour arrière retire la sélection. En 3D, l’inspecteur regroupe les réglages des éléments du même type (par exemple plusieurs tables : forme et nombre de chaises appliqués à toute la sélection), affiche un message pour les types différents, et propose l’orbite ciblée sur la sélection (éléments **et panneaux muraux**), le cadrage (F ou bouton Cadrer), le clic molette orbite, le clic droit panoramique et le zoom vers le curseur.
- **Générateur de grille** : type d’élément (10 préréglages dont Table ronde sans chaises), **espace cible** (pièce principale ou annexe), **forme des tables et chaises par table réglées avant génération**, colonnes, rangées, écarts X / Z, angle, centrage dans l’espace cible ou départ du coin gauche, 120 éléments maximum, refus si la grille dépasse l’espace choisi.
- **Cinq nouveaux éléments** : `Buffet` (comptoir long à nappe), `Barrière avec visuels` (barrière basse imprimée double face), `Lettrage lumineux` (lettres **3D réellement extrudées**, options **Avec mâts / Sans support** pour poser uniquement les lettres au sol, **Recto-verso / Recto seul**, texte vide = aucun texte), `Arche d’entrée` (**Brise orientale, Romane, Gothique, Portique ou SVG importé** extrudé et coloré, sommet **Aucun / Texte / Logo** avec plaque, texte ou logo vide possible, Recto-verso / Recto seul), **`Logo lumineux`** (import SVG extrudé en volume lumineux ou PNG/JPG sur plaque lumineuse, **Avec socle / Sans support** posé au sol, cadre lumineux vide sans visuel). Les enseignes texte des portes (Cadre, Portique, Arche, Tours) sont également des lettres extrudées posées sur les deux faces du bandeau. Le `Tapis` accepte maintenant une forme **Rond**.
- **Correspondances et limites** : les éléments du plan 2D reprennent les mêmes repères que la scène 3D ; les panneaux libres se règlent en élévation et en rotation au sol, sans inclinaison sur deux axes.
- **Élévation des panneaux libres** : champ `Élévation` (0 à 8 m) dans Taille & position, rendu 3D sur le bord bas du panneau, conservé dans l’instantané client et les exports.
- **Espaces secondaires (Espace de travail unifié)** : `SpaceProject.annexes`, `SpaceSnapshot.annexes`, `AnnexSpace.doors: DoorSpec[]`. Dans l’étape Espace, le bloc **Espace de travail** choisit la pièce principale ou une annexe (jusqu’à 6 volumes : rond, rectangle, carré, polygone), permet d’en ajouter ou d’en retirer, et porte le nom et la position X / Z de l’annexe active. Les sections **Espace, Entrées et Finitions** sont **exactement les mêmes** pour toutes les espaces : mêmes formes, mêmes dimensions, mêmes polygones par côtés, mêmes finitions et mêmes entrées complètes `DoorSpec` (Cadre, Portique, Arche, Tours, SVG, couleur de marque, enseigne texte/logo, largeur, hauteur, position sur le mur, plan des entrées, jusqu’à 8 entrées). Un clic sur une annexe dans la scène 3D la sélectionne et l’encadre en or. Le rendu 3D utilise le même constructeur de murs et de portes pour la pièce principale et les annexes ; contour pointillé et déplacement à la souris ou aux flèches dans le Plan 2D. Un nouvel espace s’ajoute à droite de la scène avec 2 m d’écart ; l’espace prière par défaut fait 20 m², hauteur de murs 0,60 m.
- **Polygones par côtés** : bloc **Dimensions des côtés** dans l’éditeur de polygone, un champ en mètres par côté. Régulier : une longueur ajuste la surface et tous les côtés. Personnalisé : chaque côté est respecté, le polygone est reconstruit fermé et convexe par résolution cyclique (`geometry/polygonSides.ts`), les sommets restent déplaçables, une longueur impossible est refusée avec message.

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
  furniture.ts                           géométrie procédurale des éléments + marquage cube/pilier + paillote 3 formes + déco
  textures.ts                            bake canvas des visuels panneaux, kakémonos, enseignes, logos cubes/piliers, badges
  materials.ts, TourController.ts        matériaux, lecture parcours POV
components/
  ProjectsDashboard.tsx, WorkspaceModal.tsx  Mes projets (cartes/aperçus, CRUD, import/export) & compte cloud par clé
  SpaceSidebar.tsx, SetupWizard.tsx, PanelsPanel.tsx, ElementsPanel.tsx,
  AssetsPanel.tsx, TourPanel.tsx, SpaceCanvas.tsx, ColorField.tsx, Collapsible.tsx,
  NumberField.tsx, SidebarHeader.tsx, AssetPickerModal.tsx, VideoExportModal.tsx,
  SpaceShareModal.tsx, SpaceCommentsDrawer.tsx, SpaceBatModal.tsx, ViewsBar.tsx, TourHud.tsx
cloud/
  snapshot.ts                            buildSnapshot, referencedAssetIds (assets réellement utilisés)
  publish.ts, share.ts, firestoreRest.ts publication, lecture lien client, commentaires/BAT
  workspace.ts                           compte léger par clé, synchro bidirectionnelle, tombstones, cache assets envoyés
state/projectStore.ts                    état, undo/redo par transactions, brouillon local, index multi-projets
state/projectFiles.ts                    bundles .json autonomes (projet + visuels) export/import
state/assetsStore.ts                     IndexedDB images
state/useWorkspaceSync.ts                envoi cloud automatique différé dans l’éditeur
print/state/printProjects.ts             méta + index multi-projets Print, lecture/écriture des clés historiques
print/state/printFiles.ts                bundles .json Mockz Print (pages + visuels)
print/pageTemplates.ts                   modèles de pages (7 gabarits SVG), sommaire automatique, modèles personnalisés
print/pageImages.ts                      visuels multiples par page (1 à 4), cadrage, recadrage intelligent, retouches
print/pageRenderer.ts                    composition des pages (canvas) : modèle + images + filtres, aperçus, rasterisation SVG
print/printExporters.ts                  exports Print : livret PDF (fond perdu, traits de coupe), plan de montage, aperçus
print/imposition.ts                      imposition piqûre à cheval (recto/verso), pliage, façonnage, planche de montage SVG
print/pdfPages.ts                        écrivain PDF 1.4 multi-pages (une image JPEG par page)
print/spellcheck.ts                      correcteur orthographique FR (fautes courantes, espaces, ponctuation) + phrases types
print/batHistory.ts                      historique des validations BAT (révision, empreinte des pages, BAT dépassé)
print/printFormat.ts                     dimensions réelles des formats (mm), feuille d'impression, conversions mm/pt/px
print/components/PrintProjectsDashboard.tsx  Mes projets Print (cartes, CRUD, import/export, compte cloud partagé)
tests/ (Vitest)                          63 fichiers / 409 tests : panneaux, piliers, formes, placement, polygones, côtés de polygone, modèles L/U/T, SVG ajouré, annexes/portes complètes, éléments scénographiques, catalogue étendu, recherche du catalogue, alignement/répartition, aimantation, mesures du plan, règles de sécurité, données du plan (zones/sécurité/fond), répétition et miroir, fond de plan, export du plan (planche/SVG/DXF), écrivain PDF, miniatures, calques, charte de marque, cadrage des visuels, modèles d'aménagement, presse-papiers, versions, catalogue complet (phase 5 : 74 éléments, rôles de figurants, variantes), LOD et instancing, PWA hors-ligne, thème clair et accessibilité clavier, i18n client FR/EN, entretien des visuels, mesure produit (des tests dédiés), lien client (rôles, mot de passe, expiration, filigrane, validations), variantes et votes, notifications, journal d’activité, récapitulatif PDF des retours, QR code, visuels multiples de page, modèles de pages, imposition/plan de montage, écrivain PDF multi-pages, correcteur orthographique, historique BAT, pose des objets, snapshot/publication, projets/bundles/clés, projets Print
```

Points techniques à ne pas régresser :
- Piliers : toujours `getPillarPlacements(rv, run)` (géométrie des jointures), jamais un calcul sur l’arc du mur.
- Masquer les murs ne redimensionne jamais les panneaux ; un seul toggle global.
- Formes de panneaux : les extrémités restent dans le plan (z = 0) pour préserver joints et piliers.
- Marquage cube : 6 faces identiques ; pilier : 4 faces latérales indépendantes, dessus/dessous couleur unie.
- Snapshot : `referencedAssetIds` doit inclure les logos de **toutes** les faces de pilier + `brandAssetId` des cubes + `decorAssetId` des kakémonos/logos suspendus + visuels des panneaux libres.
- Aperçu client local : charger les assets depuis le **brouillon complet** (`referencedAssetIds(draft)`), pas seulement depuis le snapshot partiel, sinon les visuels du mobilier/panneaux libres restent vides.
- Multi-projets : `saveDraft` met à jour l’index ; les brouillons sans index sont redécouverts au scan ; les suppressions cloud passent par des tombstones pour ne pas être ressuscitées par un sync.
- Cloud : `spaceAssets` est global et adressé par hash ; `spaceWorkspaces`/`spaceProjects` sont protégés par la clé secrète (get sans list).
- Export vidéo : canvas 2D intermédiaire + MediaRecorder, MP4 H.264 ou WebM VP9, cadrage paysage/portrait, 720p/1080p/1440p ; rendu WebGL redimensionné à la sortie puis restauré ; onglet visible obligatoire ; WebM si MP4 indisponible.
- `Collapsible` contrôlé par le parent (`open`/`onToggle`) pour garantir l’exclusivité ; ne pas mélanger ouvertures indépendantes dans un même onglet.

---

## 5. Phases & reste à faire

- **Phases 0 → 6 du plan livrées** : moteur de pièce & vues, panneaux & visuels, stands & branding, vues/plan/parcours, lien client/commentaires/BAT, finitions (ambiances, export PNG nommé, accessibilité/focus/reduced-motion, états vides/erreurs, docs `docs/SPACE.md` + ce document, tests 115, build). S’y ajoutent les lots demandés : polygones réguliers & personnalisés, paillote 3 formes, mobilier/déco (dont Buffet, Barrière avec visuels, Lettrage lumineux, Arche d’entrée et Logo lumineux), kakémonos & logos suspendus, marquages par face, barrière 0,3 m, ColorField natif, accordéons exclusifs, **Mes projets Espace + Print**, **espace de travail cloud par clé partagé entre les deux studios**, **Plan 2D avec aimant, parallèles, générateur de grille ciblé par espace et sélection multiple (marquee)**, **multi-sélection 3D avec réglages groupés par type**, **Espace de travail unifié pour la pièce principale et les annexes avec portes** et dimensions de polygone par côtés.
- **Refonte UI/UX (branche `design/refonte-ui-ux`) livrée en 5 étapes** : audit, maquette 3 directions (A · Atelier + courbes de C · Terrain), design system et studio Espace à quatre temps, puis tableau de bord unifié, modales courbes, vue client mobile et Print aligné. Le contrôle final vérifie 1440 / 1024 / 390 / 360 px, le clavier, les contrastes et la fluidité de la scène ; détail dans `docs/design/etape-5/CONTROLE-FINAL.md`.
- **Reste / pistes** :
  - Récupération de clé d’espace (email/mot de passe) si un backend d’auth gratuit est ajouté plus tard ; aujourd’hui la clé est un bearer secret et l’export `.json` sert de sauvegarde de secours.
  - Nettoyage serveur des documents supprimés (projets Espace/Print orphelins, `delete` interdit côté client).
  - Modales internes de Print (BAT, partage, finitions, commentaires) et tiroir de commentaires Espace : fonctionnels, styles sombres antérieurs à harmoniser lors d’un prochain passage.
  - Lecteur d’écran réel, Safari et Firefox non testés ; export vidéo MP4 hors temps réel (WebCodecs + mp4-muxer, 30 i/s réguliers) ; WebM encore en temps réel (onglet visible).

---

*Document tenu à jour à chaque lot livré. Dernier lot : refonte UI/UX complète en 5 étapes (design system Atelier + courbes, studio Espace à quatre temps, tableau de bord unifié, hub Présenter/Partager et modale Vidéo, vue client mobile et BAT, Print aligné), puis Plan 2D avec aimant, parallèles, générateur de grille (réglages de tables avant génération, espace cible), sélection multiple 2D (marquee, réglages groupés) et 3D (même type, orbite ciblée, cadrage), cinq nouveaux éléments scénographiques dont Logo lumineux importable, élévation des panneaux libres, Espace de travail unifié (pièce principale et annexes avec les mêmes sections Espace / Entrées / Finitions et les mêmes entrées complètes, rendu 3D uniforme), déplacement des annexes dans le Plan 2D et dimensions de polygone par côtés pour les plans d'aménagement, réglages numériques de forme des panneaux (nombre de zigzags/courbes/vagues/plis et force), orbite et cadrage des panneaux muraux, **vue drone cinématique** et **vue immersion** avec **réglages utilisateur** (élévation, distance, durée pour le drone ; hauteur, marge, regard, sens, durée pour l'immersion), **texte 3D extrudé** recto/verso avec support optionnel, arches multiples et SVG, zoom/pan du Plan 2D, orbite ciblée sur tout élément **et sur l'espace sélectionné**, **catalogue étendu de 12 éléments** (végétal, sol, scène), **4 types de kakémono** et **figurant enfant / ado** aux proportions réelles ; catalogue porté à 109 éléments en phase 5 (mobilier et accueil, restauration et bar, scène, extérieur et circulation, végétal, déco murale, jeux, 12 rôles de figurants, variantes estrade ronde, comptoir courbe, gazon bordé, kakémono double face, tapis imprimable, néon texte) ; phase 6 : partage enrichi (rôles, mot de passe, expiration, filigrane, QR), commentaires capturés, variantes A/B/C avec vote, validation par étape, récapitulatif PDF des retours, notifications webhook / e-mail, journal d’activité ; 335 tests, build vérifié.*


## Montée en gamme (branche `refonte/montee-en-gamme`)

- Audit complet : `docs/montee-en-gamme/AUDIT.md`, captures avant/après dans `docs/montee-en-gamme/captures/`, suivi dans `docs/montee-en-gamme/SUIVI.md`.
- Exports Espace : image HD hors écran (paysage 16:9, carré, portrait 4:5, story 9:16 ; Full HD, 2K, 4K) sans contours, numéros ni épingles ; vidéo MP4 image par image (WebCodecs + `mp4-muxer`), transitions de caméra en arc qui surplombent les murs, repli MediaRecorder (WebM).
- Accessibilité : outil commun `src/utils/useModalFocus.ts` (focus à l'ouverture, Tab confiné, Échap, focus rendu) utilisé par toutes les modales Espace et Print ; tiroir de commentaires inerte fermé ; champs à 16 px sur écran tactile.
- Print : noms de projet et de client dans la vue client, actions secondaires en icônes sous 1600 px, titres de modales en serif Atelier, nouveaux projets sur pages vierges (l'exemple reste chargeable), vocabulaire « Commentaires ».
- Print (phase 4) : une page n'est composée (texture canvas) que si elle a un modèle ou des visuels multiples ; les pages à visuel simple gardent le chemin direct. Le PDF du livret est en RVB (avertissement CMJN explicite dans la modale et dans le sujet du document) ; la réorganisation et les changements de nombre de pages passent par `renumberPageSlots` (aucune perte de titre, modèle ou visuel). Détail complet dans `docs/PRINT.md`.
- Console : plus aucun avertissement THREE `emissive undefined`.
- Divers : titre d'onglet français, favicon M or, toast hors de la barre de vues, textes sans tiret long ni police sous 10 px côté Print, sélection de texte possible, démo à contrôle unique.
- Tableau de bord : miniatures 3D réelles des cartes (scène Espace ou livret Print fermé, rendues hors écran, cache IndexedDB, aperçu simplifié en repli).
- Studio Espace : pose animée des objets ajoutés (mobilier et panneaux libres), compteurs de la bibliothèque unifiés et badge d'utilisation légendé.
- Débordements : aide clavier avec marges intérieures et défilement, aide caméra sans texte coupé, studio Print qui se redimensionne proprement (rotation, fenêtre), indicateur de synchronisation Print jamais bloqué hors ligne, cible plein écran client à 44 px, contrôle « Regard » du parcours POV sur toute la largeur, note du Plan 2D qui ne passe plus sous le panneau latéral sur mobile. Balayage automatisé 1440 / 1024 / 390 / 360 px sur tableau de bord, studios (sections dépliées, panneaux, chaque type d'élément, point de parcours et ses cibles), modales et vue client : aucun débordement ni groupe de boutons hétérogène.
- Nommage neutre : marque par défaut « MARQUE » pour le lettrage, l'arche et le logo lumineux, démo « Votre événement », exemples et placeholders sans nom de client, exemple d'invitation Print neutre, test `signageFurniture.test.ts` ; documents client retirés du dépôt.
- Catalogue étendu (36 tuiles) : banc, estrade, écran LED, enceinte sono, grande plante, bouquet de fleurs, arbre, palmier, parasol, route, pavés, gazon ; kakémono sur pied / roll-up / en X / mural ; figurant enfant aux proportions réelles et figurant ado, tailles réelles appliquées à chaque silhouette.
- Recherche dans la bibliothèque d'éléments : filtre instantané des 36 tuiles par libellé, description ou synonyme, sans accents ni majuscules, pluriel et multi-mots tolérés, compteur de résultats et état vide ; recherche isolée dans `src/space/furnitureSearch.ts` (6 tests) ; réserve d'idées dans `docs/IDEES.md`.
- Palette de commandes (⌘/Ctrl + K) : étapes, vues, vues enregistrées, ambiances, actions et ajout direct des 109 éléments (même pose que la bibliothèque) ; alignement et répartition de la sélection (Gauche / Centre / Droite, Avant / Milieu / Arrière, répartir en X et Z) via `src/space/align.ts` (5 tests) ; feuille de route ordonnée en 8 phases dans `docs/IDEES.md`.
- Phase 1 terminée : aimantation 3D (grille 25 cm, murs, centre, cercle ; bouton aimant mémorisé), glisser-déposer depuis la bibliothèque vers la scène, recherche enrichie (familles, favoris ★, récents, « ajouter à nouveau »), verrouiller / masquer / grouper / dégrouper (verrou = pas de glissé, pas de flèches, pas de Suppr ; groupe = sélection et déplacement ensemble), sélection par rectangle (Maj/Ctrl + glisser) ; `src/space/snap.ts` (5 tests) et `src/space/libraryPrefs.ts`.
- Phase 2 terminée (Plan 2D) : cotes des murs dessinées et bascule Cotes, mesures et capacité (surface libre, occupation, capacité debout 1,5 m²/pers., effectif, passage le plus étroit, dégagement des entrées, recul au mur ; `planMetrics.ts`), alignement et répartition 2D (mêmes règles qu'en 3D), zones nommées colorées et redimensionnables (glissées dans le plan), flux de visite fléché (étapes du parcours POV), repères de sécurité EX / PS / IS avec 6 contrôles indicatifs (`planSafety.ts`), répétition en ligne ou en cercle et miroir d'une sélection (`repeat.ts`), fond de plan importé et calé par deux points (`planBackground.ts`), export PDF A4 paysage (cartouche, légende, échelle graphique, 300 dpi ; `pdfWriter.ts`), SVG A3 vectoriel et DXF R12 millimètres réels (`planExport.ts`, `planExportActions.ts`).
- Phase 3 terminée (modèles, marque, visuels, versions, calques) : modèles d'aménagement enregistrés localement et insérés au centre de l'espace (`templates.ts`), charte de marque à quatre couleurs appliquée à la sélection, à tout l'espace ou aux nouveaux éléments (bibliothèque, palette ⌘K, dépôt 3D, grille du Plan 2D ; `brand.ts`), cadrage des visuels (contenir / couvrir / remplir, fond perdu, zoom, décalages, rotation, transparence ; `visualTransform.ts` et `VisualAdjust.tsx` partagé par les panneaux muraux et libres), versions nommées avec aperçu miniature 3D et restauration (`versions.ts`, `versionPreview.ts`), copier / coller de sélection entre projets (`clipboard.ts`), calques Mobilier / Scène / Déco / Sol / Stand visibles et verrouillables en 3D comme dans le Plan 2D, y compris mesures et exports (`layers.ts`).
- Phase 4 terminée (Print, livret 3D) : modèles de pages intégrés (couverture, ouverture de section, texte, citation, galerie 1 à 4 images, contact, sommaire automatique) et modèles personnalisés enregistrés localement (`pageTemplates.ts`, `PrintTemplatesModal.tsx`), sommaire régénéré à chaque titre ou réorganisation (`updateSummaryPages`), 1 à 4 visuels par page en grille automatique avec remplir/ajuster, zoom, cadrage, rotation, luminosité / contraste / saturation et recadrage intelligent par point focal (`pageImages.ts`, `pageRenderer.ts`, `PageDesignModal.tsx`), réorganisation et ±4 pages sans perte, export PDF A4/A5 prêt à imprimer (fond perdu 0/3/5 mm, traits de coupe, 150 dpi, avertissement CMJN, `printExporters.ts`, `pdfPages.ts`), plan de montage imposé recto/verso (piqûre à cheval, pli, agrafage, rognage ; `imposition.ts`), vues 3D en PNG (vue actuelle, couverture, double page, détail) depuis la modale Exporter, correcteur orthographique et phrases types dans les commentaires et les remarques BAT (`spellcheck.ts`, `ProofreadBar.tsx`), historique des BAT avec révision, empreinte de maquette, alerte « BAT dépassé » et re-validation (`batHistory.ts`).
