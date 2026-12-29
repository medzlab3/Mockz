# Mockz : audit complet (29 décembre 2026)

État audité : branche `feat/plan-2d-maggi`, commit `d3b05d0`, serveur Vite local, navigateur Chromium neuf (aucune donnée), puis projets créés comme un nouvel utilisateur. Ancien lien client testé : `?app=space&view=client&s=4d62SWiXqCnMzKEm` (version 2, un commentaire résolu, BAT v1).

Captures : `captures/avant/`. Mesures faites dans le DOM (tailles de cibles, débordements, focus) et sur les fichiers exportés (`sips`, `ffprobe`, `ffmpeg`).

## Skills utilisés

| Skill | Usage |
|---|---|
| `threejs-space-configurator` | Règles du projet (piliers, murs, panneaux, exports, coque 4 temps), pièges QA |
| `dogfood` (+ `ui-ux-audit`) | Méthode d'audit, mesures, captures sans saturer le contexte |
| `mavapic-design-canon` | Double regard visiteur / designer, tics à proscrire (sur-titres, tirets longs) |
| `ui-ux-pro-max` | Priorités accessibilité, tactile 44 px, animation, formulaires |

## Ce qui fonctionne bien

- Coque quatre temps claire, scène 3D dominante, inspecteur contextuel, accordéons exclusifs.
- Création de projet en 3 clics, sauvegarde locale fiable, undo/redo, démo protégée par confirmation.
- Ancien lien client : s'ouvre, commentaires et réponses du studio visibles, BAT demandé à nouveau pour la v2.
- Aucun débordement horizontal mesuré à 1440, 1024, 390 et 360 px sur les écrans Espace.
- Tests 168/168, TypeScript propre, build OK.

## Constats

Classement : **B** bloquant (livrable ou fonction cassée), **I** important (friction réelle, qualité perçue), **F** finition.

### Exports et rendu

| # | Niv. | Constat | Preuve |
|---|---|---|---|
| E1 | B | L'export image sort à la taille du canvas affiché : **950 × 828 px** sur un écran 1440. Aucun format ni cadrage prêt à envoyer. | `export-png-avant-950x828.jpg` |
| E2 | B | Le contour or de la sélection apparaît dans le PNG livré au client (et dans la vidéo : seul le numéro de panneau est masqué). | `export-png-avant-950x828.jpg` |
| E3 | B | Vidéo enregistrée en temps réel (MediaRecorder) : sur 6,7 s en 1080p, **14 trous > 50 ms et 34 images dupliquées** mesurés sur un M1 Pro (saccades, pire sur un portable modeste). MP4 fragmenté sans nombre d'images. L'onglet doit rester visible. | `ffprobe` + `mpdecimate` |
| E4 | I | Transitions entre plans vidéo et entre vues : interpolation en ligne droite, la caméra peut traverser un mur (Perspective vers Entrée). | lecture du code `exportVideo`, tween des vues |
| E5 | I | Rendu par défaut plat : murs uniformes, peu d'ombre lisible, aucune ombre de contact, fond brun imposé dans les exports. | `08-studio-demo-perspective-1440.jpg`, `export-video-avant-image.jpg` |
| E6 | I | Boucle de rendu permanente : **60 images/s au repos** (studio et vue client). Chauffe et batterie sur portable et téléphone. | compteur `renderer.info.render.frame` |
| E7 | I | Panneaux créés par « Habiller les murs » de la même couleur que les murs : on ne voit que les piliers et les numéros. | `05-studio-habiller-panneaux-1440.jpg` |
| E8 | I | Après « Charger la démo », la caméra suit le panneau 1 sélectionné d'office et cadre l'entrée de travers. | `07-studio-demo-1440.jpg` |

### Bugs, console, accessibilité

| # | Niv. | Constat | Preuve |
|---|---|---|---|
| A1 | B | Console : 18 avertissements `THREE.Material: parameter 'emissive' has value of undefined` à chaque reconstruction (studio et vue client). | `SceneBuilder.ts:1035` |
| A2 | B | Print en développement : la vue client Print reste vide (le livre est construit dans la scène du premier montage StrictMode, jamais dans la scène affichée). | `26b-print-client-390.jpg`, inspection des scènes |
| A3 | I | Modales Print (Papiers et finitions, Partager, BAT, commentaires) et sélecteur de visuels Espace : ni `role="dialog"`, ni Échap, focus laissé derrière. | sondes clavier |
| A4 | I | Modales Espace (Partager, Vidéo, Plan 2D, Bibliothèque, BAT client) : le focus n'entre pas dans le dialogue. Tiroir des commentaires client : Échap sans effet. | sondes clavier |
| A5 | I | Champs de la vue client en 11 à 12 px : Safari iOS zoome à chaque saisie (commentaire, BAT). | `19-lien-client-bat-390.jpg` |
| A6 | I | Le toast « Rendu PNG exporté » recouvre la barre de vues. | `14-apres-export-image-1440.jpg` |
| A7 | I | Barre d'aide caméra sur deux lignes et serrée à 1024 px ; toujours affichée. | `20-studio-1024.jpg` |
| A8 | I | En-tête Print : nom du projet coupé (« Livret R… ») à 1440 px. | `22d-print-apres-bringtofront.jpg` |
| A9 | I | `select-none` sur tout le `body` : impossible de sélectionner un commentaire ou un texte. | `index.html` |
| A10 | F | Bibliothèque : « Visuels 4 » dans l'en-tête, « Bibliothèque 5 » dans le corps. | `31-bibliotheque-visuels-1440.jpg` |
| A11 | F | Carte Espace du tableau de bord : méta sur deux lignes avec un « · » orphelin. | `29-dashboard-2-projets-1440.jpg` |

### Parcours et regroupements

| # | Niv. | Constat |
|---|---|---|
| P1 | I | Doublons visibles en même temps : « Démo » (en-tête et état vide d'Habiller), « Sauvegarde cloud » (barre et bandeau), Aperçu, Bibliothèque et Partager (barre et hub Présenter), « Actualiser » (icône et bouton, client Print). |
| P2 | I | Modale vidéo : les 7 vues sont cochées par défaut (≈ 67 s), jargon « H.264 / VP9 », flèches d'ordre de 22 × 17 px, trois paragraphes d'explication. |
| P3 | I | Nouveau projet Print pré-rempli avec l'exemple « L'Élégance, soirée de gala » au lieu de pages vierges. |
| P4 | I | Raccourcis absents : dupliquer, pivoter, aide des raccourcis, changer d'étape. |
| P5 | I | Tableau de bord : aperçus peu parlants (plan abstrait, faux livret) ; sur mobile les projets commencent sous la ligne de flottaison ; filtres et recherche affichés à zéro projet. |
| P6 | I | Plan 2D : ni portes ni panneaux muraux dessinés, alors que le plan du parcours les montre. |
| P7 | F | Vocabulaire : « Retours » (Print) et « Commentaires » pour la même chose. |

### Système visuel et textes

| # | Niv. | Constat |
|---|---|---|
| V1 | I | ≈ 30 tirets longs dans les textes d'interface ; sur-titres en capitales empilés (« MES PROJETS », « VOS PROJETS », puis « Mes projets »). |
| V2 | I | Micro-textes sous 10 px : 32 × `text-[9px]`, 2 × `text-[8px]`, 8,5 et 9 px dans le CSS. |
| V3 | I | Modales Print au style antérieur (titres sans serif, casse « Titre De Livre », numérotation « 1. GRAMMAGE »). |
| V4 | F | Titre d'onglet anglais avec tiret long, favicon livre hérité de Print. |

### Vue client (téléphone d'abord)

| # | Niv. | Constat |
|---|---|---|
| C1 | I | Vues en icônes de 30 px sans libellé, cibles < 44 px. |
| C2 | I | La scène occupe le tiers de l'écran en portrait : cadrage non adapté. |
| C3 | I | En-tête sans le nom du client ; un projet non renommé s'affiche « Nouveau projet ». Aide « Pincez pour zoomer » affichée aussi sur ordinateur. |
| C4 | I | Client Print : « Mockz Print » à la place du nom du projet. |
| C5 | F | Aucun accueil à la première visite pour expliquer explorer, commenter, valider. |

## Mesures clés

| Écran | Cibles < 44 px | Cibles < 32 px | Polices visibles |
|---|---|---|---|
| Studio Espace 1440 | 23 / 34 | 13 | 9 à 28 px |
| Studio Espace 390 | 25 / 32 | 17 | |
| Lien client 390 | 11 / 12 | 7 | 8,5 à 19 px |
| Studio Print 1440 | 65 / 66 | 56 | 9 à 23 px |
| Tableau de bord 390 | 21 / 24 | 4 | 8 à 36 px |

Clics mesurés : créer un projet 3, habiller les murs 2, ajouter un meuble 2, exporter une image 2, ouvrir l'export vidéo 2, partager 2.

## Écarts documentation / code

- `PROJECT_OVERVIEW.md` §1 annonce « 115 tests / 9 fichiers » (réalité : 168 / 18) ; `docs/SPACE.md` §8 « 12 fichiers, 130 tests » et « artboard WebM 960 px » (réalité : MP4 jusqu'à 1440p).
- L'overview affirme un focus clavier conforme : vrai pour l'anneau, faux pour l'entrée dans les dialogues.

## Non testé à ce stade

Safari et Firefox réels, lecteur d'écran, appareil iOS physique, publication d'un nouveau lien (évitée pour ne pas créer de données de test en production).
