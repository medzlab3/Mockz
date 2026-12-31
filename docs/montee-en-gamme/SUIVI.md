# Mockz : montée en gamme, liste de suivi

Fichier de reprise. À relire en premier si la session s'arrête.

## Point de retour

- Branche de départ : branche de plan 2D, commit `d3b05d0`.
- Tag local : `retour/avant-montee-en-gamme` → `d3b05d0`.
- Branche de travail : `refonte/montee-en-gamme` (poussée sur `origin`). Dernier état : voir `git log` sur la branche.

## État vérifié

- `npx tsc --noEmit` : 0 erreur.
- `npx vitest run` : 68 fichiers, 447 tests, tous verts.
- `npm run test:e2e` : 4 scénarios Playwright verts, captures de régression comparées.
- Testé dans le navigateur : modale Papiers et finitions (dialogue, focus, Échap), projet Print vierge, nom du projet dans l'en-tête Print et la vue client, barre mobile Print qui défile, export image 2560 × 1440 sans aide d'édition, export vidéo MP4 30 i/s (140 images, 0 trou, 4,67 s), transition vidéo par-dessus les murs, ancien projet Print conservant ses exemples, miniatures réelles du tableau de bord (scène 3D Espace, livret fermé Print), affichage depuis le cache, régénération après modification, purge à la suppression, mobile 390 px, bibliothèque de visuels cohérente (en-tête, section, badge légendé), pose des objets ajoutés (images du canvas modifiées pendant ~380 ms puis repos, aucune animation en mouvement réduit), aide clavier à 1440 et en hauteur réduite (520 px), redimensionnement en direct du studio Print (1024 → 390), noms de projet très longs, palette de commandes ⌘K (56 commandes, 5 groupes, filtre, Entrée, Échap, vue Haut, ambiance Nuit), alignement et répartition de 3 bancs (Centre → x -0,8, Avant → z 0, Répartir en X → -0,8 / 0,4 / 1,6), phase 1 terminée (aimant 0,5 / 0,75 ; dépôt bibliothèque ; favoris, familles, récents ; verrou refusant flèche et Suppr ; masquage retirant l'élément de la scène ; rectangle 370 × 120 sélectionnant 2 éléments ; groupe déplacé ensemble), phase 2 terminée (cotes 6,00 m / 4,00 m sur les 4 murs ; zone Accueil glissée à −0,75 / 0,50 ; 3 repères EX/PS/IS ; répétition 5 → 9 → 13 → 14 ; fond 800 × 600 calé 2,00 m → 5,00 m ; PDF 335 Ko, SVG 18,8 Ko, DXF 8,2 Ko), catalogue étendu : 12 nouveaux éléments ajoutés un par un et rendus en 3D, 4 silhouettes de figurant comparées côte à côte (enfant 0,42 × 1,15 m, ado 0,5 × 1,55 m, femme 0,55 × 1,72 m, homme 0,6 × 1,78 m), 4 types de kakémono basculés, aucun débordement ni erreur console, phase 3 terminée (calques : Déco masqué → plante absente de la 3D, du plan 2D et du SVG exporté ; Mobilier verrouillé → glissé, flèche et suppression sans effet avec notice ; charte #1e3a8a / #f5a623 → nouveau banc teinté et option « nouveaux éléments » mémorisée ; visuel 640 × 320 importé, zoom 180 %, rotation 45°, cadrage +25 %, fond perdu 1,12, réinitialiser ; panneau mural zoom 150 % visible en 3D ; modèle « Banc seul » enregistré puis inséré dans un autre projet (6 → 7), presse-papiers « Espace Phase 3 » collé dans « Espace Récepteur » (5 → 6) ; version « Avant essai » avec aperçu JPEG 4,7 Ko, restaurée (8 → 7 meubles), supprimée ; audits 1440 / 390 : 0 débordement, phase 4 terminée (modale Modèles : 7 gabarits, aperçu SVG, modèle « Chapitre maison » enregistré, couverture page 1, sommaire automatique page 2 régénéré après changement de titre et réorganisation ; Design page 4 : 2 images composées en grille, zoom 140 %, luminosité 120 %, contraste 110 %, recadrage intelligent (point focal 56 % / 56 %, cadrages −19 % / −9 %), aperçu composite et 3D double page P. 4 · 5 montrant les deux images ; +4 / −4 pages conservant titres, modèles et images ; Export : 4 vues PNG (dont couverture recadrée), livret PDF 8 pages 170 × 232 mm fond perdu 5 mm + traits de coupe + mention RVB, plan de montage 2 feuilles recto/verso avec aperçus, pli, repères et consignes ; commentaires et BAT : correcteur « Tout corriger » (« Bonjour, accueil le salon. Titre : édition 2027 »), phrases types, BAT version 1 puis version 2 après modification (empreinte 9029de89 → a4d3c56d, alerte « BAT dépassé ») ; audits modales 1440 / 390 : cadres dans l'écran, 0 débordement, phase 5 terminée (catalogue porté à 109 éléments : 74 nouveaux éléments ajoutés un par un dans la bibliothèque et rendus en 3D sans erreur console, 21 mobilier et accueil, 7 restauration et bar, 13 scène dont tonnelle et chapiteau, 14 extérieur et circulation, 8 végétal, 7 déco murale, 6 jeux ; 12 rôles de figurants dans une grille de 16 silhouettes (serveur 0,62 × 1,76 m, fauteuil roulant 0,74 × 1,08 m, couple 1,16 m, groupe 1,9 m, poussette 0,64 × 0,98 m) ; options enregistrées : estrade ronde, comptoir courbe, gazon bordé, kakémono double face lisible, arche romane, néon « OUVERT », tapis avec sélecteur de visuel ; recherche « barbe a papa » → 1, « serveur » → 1, « arche ronde » → 2, « tapis imprimable » → 1, « cloture » → état vide ; Plan 2D avec les nouveaux libellés ; audit 390 px du volet Options : 0 débordement, phase 6 terminée (Options du lien : filigrane « CONFIDENTIEL P6 » enregistré, rôle Invité ; deux variantes A et B créées, journal « Variante créée », « Options du lien enregistrées » ; aperçu local : filigrane répété sur 28 cellules, barre de variantes « Publiée / A · Variante A / B · Variante B » en bas de vue, bascule B → toast « Variante B affichée » ; récapitulatif PDF des retours généré par `exportFeedbackReportPdf` : `retours-phase-6-2026-12-29.pdf`, 1 page, 93 546 oct, avec capture et réponse ; 0 erreur console).

- Phase 7 vérifiée : 57 fichiers / 364 tests Vitest verts ; 4 scénarios Playwright verts et captures de régression stables (tableau de bord sombre et clair, modale Partager) ; thème clair contrôlé sur le studio et l’aperçu client ; portail client `lang=en` vérifié (`html lang=en`, libellés EN) ; hors-ligne et resynchronisation couverts par tests ; 7.6b (traduction du studio) restant noté.

- Phase 8 vérifiée : 60 fichiers / 372 tests Vitest, 4 scénarios Playwright verts ; code pack activé en navigateur (`MZ-FOOD-VKDT`, « Pack débloqué sur cet appareil »), badge « Pack » visible sur les tuiles verrouillées, modale Offre et packs contrôlée par capture ; build ✓ 4,03 s.

- Phase 9 vérifiée : `tsc` 0 erreur, 61 fichiers / 386 tests Vitest verts, 4 scénarios Playwright verts (dont absence de verrou payant et palette contextuelle), build à relancer avant commit ; 9.3b et 9.5b notés restants.

- Phase 10 vérifiée : `tsc` 0 erreur, 62 fichiers / 396 tests Vitest verts, 4 scénarios Playwright verts, Plan 2D contrôlé dans le navigateur (ratio, capacité, fiche sécurité, ajout d’étape, PNG, unité, ajout rapide, répétition en grille) ; restants 10.2, 10.4b, 10.5b, 10.7b, 10.8b notés dans IDEES.

- Phase 10 complétée sauf 10.2b et 10.4b : 62 fichiers / 398 tests Vitest verts, build à vérifier avant commit ; phase 11 à lancer.

- Phase 10 entièrement terminée ; phase 11 : socle logique et 11 tests livrés, câblage d'interface restant à faire.

- Phase 11 câblée en interface (voir lot AR) ; restants 11.2b, 11.5b, 11.6b notés dans IDEES.

- Phase 12 terminée (lot AS) : raccourcis, sauvegardes automatiques, purges et notes d'usage.

- Phase 14 terminée (lot AT) : catalogue enrichi (bibliothèque, tailles, couleurs par partie, assises, figurants, éclairage, visuels, sols, cache 3D).

- Phase 15 terminée (lot AU) : retours multi-projets, relances, consentement signé, CSV, filigrane par rôle, étape mise en avant, hors-ligne client, messages personnalisables, historique des votes.

- Restants 11.2b / 11.5b / 11.6b livrés et multi-vues 3D (lot AV).

- Multi-vues : ergonomie corrigée (bouton dans la barre des vues, une seule ligne) et vérification complète (lot AW). 10.2b / 10.4b confirmés.

- 7.6b traduction anglaise du studio livrée (lot AX) ; bibliothèque revenue aux icônes SVG.

- Audit et finitions de la traduction anglaise du studio (lot AY).

- Audit mobile complet (390 / 360 / 320 px) et desktop, correctifs Print header et barre supérieure 320 px (lot AZ).

- Plan 2D mobile (zoom 34 px) et refonte complète du thème clair (lot BA).

- Ambiance Ciel de jour : ciel HDRI procédural, éclairage et sol extérieur clairs (lot BB).

- Ciels HDRI procéduraux réalistes : jour atmosphérique, nuit étoilée avec voie lactée et éclairage lunaire (lot BC).

## Lots livrés

### Lot A : bugs et débordements
- [x] A1 avertissements `emissive undefined` supprimés
- [x] E2 contours, numéros, épingles masqués dans tous les exports
- [x] A2 Print : livre reconstruit à chaque remontage (StrictMode)
- [x] A3 modales Print et sélecteur de visuels Espace accessibles (rôle, aria, Échap, focus)
- [x] A4 focus dans toutes les modales Espace, Échap sur le tiroir de commentaires
- [x] A5 champs à 16 px sur écran tactile
- [x] A6 toast hors de la barre de vues
- [x] A7 aide caméra sans retour à la ligne (1024 px)
- [x] A8 en-tête Print : nom du projet lisible, actions secondaires en icônes sous 1600 px
- [x] A9 sélection de texte autorisée dans les paragraphes
- [x] A10 compteurs de la bibliothèque cohérents (une seule source, badge d’utilisation légendé)
- [x] A11 méta des cartes du tableau de bord sur une ligne
- [x] E7 panneaux par défaut distincts des murs
- [x] E8 démo cadrée d'ensemble

### Lot B : parcours et regroupements
- [x] P1a démo unique (en-tête masqué à vide, confirmation partout)
- [x] P1b sauvegarde cloud, aperçu local, bibliothèque : doublons restants
- [x] P2 modale vidéo plus simple (3 vues simples par défaut, MP4/WebM sans jargon, textes courts)
- [x] P2b ordre des vues au glisser-déposer
- [x] P3 nouveau projet Print vierge, exemple toujours disponible
- [x] P4 raccourcis dupliquer, pivoter, étapes, aide `?`
- [x] P5 filtres masqués à zéro projet, écran mobile resserré, miniatures 3D réelles (scène Espace, livret Print) avec aperçu simplifié en repli
- [x] P6 Plan 2D : portes dessinées ; panneaux muraux restants
- [x] P7 « Commentaires » partout (Print)

### Lot C : système visuel
- [x] V1a tirets longs retirés des textes d'interface (Espace et Print)
- [x] V1b sur-titres empilés allégés
- [x] V2a polices sous 10 px remontées dans Print
- [x] V2b polices sous 10 px restantes côté Espace
- [x] V3 modales Print : titres serif Atelier, textes raccourcis
- [x] V4 titre d'onglet français, favicon M or

### Lot D : animations
- [x] D1 transitions de caméra en arc qui surplombent les murs (vidéo et vues à l'écran)
- [x] D2 pose des objets ajoutés (mobilier et panneaux libres posés en douceur, décalés en série, sans animation si mouvement réduit)
- [x] D3 ouverture des panneaux et modales
- [x] D4 `prefers-reduced-motion` dans la 3D

### Lot E : 3D et exports
- [x] E1 export image HD : 16:9, 1:1, 4:5, 9:16 ; Full HD, 2K, 4K ; suréchantillonné 2× jusqu'à 2K
- [x] E3 export vidéo MP4 image par image (WebCodecs + `mp4-muxer`), repli MediaRecorder
- [x] E4 plans vidéo sans traversée de mur
- [x] E5 rendu plus beau par défaut (lumières, ombres de contact, matériaux)
- [x] E6 rendu à la demande (0 image au repos)

### Lot F : vue client
- [x] C1 vues libellées, cibles 44 px
- [x] C2 cadrage adapté au portrait
- [x] C3 nom du client, aide adaptée souris ou tactile
- [x] C4 client Print : nom du projet et du client
- [x] C5 accueil de première visite

### Lot G : débordements et boutons (troisième passe)
- [x] G1 aide clavier Espace : marges intérieures, titre loin de la croix, contenu qui défile au lieu d'être coupé
- [x] G2 aide caméra : plus de texte coupé (largeur réelle, retour à la ligne propre), masquée entre 1024 et 1279 px
- [x] G3 Print : redimensionnement en direct (rotation, fenêtre) sans décalage du livre ni débordement (`min-w-0` sur la scène)
- [x] G4 Print : l'indicateur « synchronisation… » ne reste plus bloqué hors ligne (`try/finally`)
- [x] G5 vue client : plein écran à 44 px sur mobile
- [x] G6 balayage automatisé 1440 / 1024 / 390 / 360 px : tableau de bord, 4 étapes Espace, modales (aide, bibliothèque, partage, vidéo, image, plan 2D), studio Print et ses modales, espace cloud, aperçu client — 0 débordement de page, 0 texte hors bouton, 0 conteneur coupé, noms très longs tronqués proprement, aucun groupe de boutons hétérogène
- [x] G7 parcours POV : le contrôle « Regard » (Auto / Panneau / Point) occupe toute la largeur et les champs s'empilent — plus de chevauchement ni de bouton coupé (vérifié 1440, 1024, 390)
- [x] G8 Plan 2D mobile : la note sous le plan ne passe plus sous le panneau latéral (lignes de grille en `max-content`, défilement du corps)
- [x] G9 nommage neutre : marque par défaut « MARQUE » (lettrage, arche, logo lumineux), démo « Votre événement », placeholders et exemples sans nom de client, exemple d'invitation Print neutre, `signageFurniture.test.ts`, document client retiré et références nettoyées
- [x] G10 audit profond des états sélectionnés : sections Espace dépliées, panneau sélectionné et ses volets, 8 types d'éléments et leurs options, point de parcours et ses 3 cibles, Plan 2D à 1440 et 390 — aucun débordement

### Lot H : catalogue enrichi (végétal, sol, scène, figurants, kakémonos)
- [x] H1 figurant enfant refait avec ses propres proportions (jambes courtes, short, tee-shirt, tête plus grande, couette) — plus une femme compressée ; nouveau figurant ado (jean, tee-shirt, casquette) ; tailles réelles appliquées au changement de silhouette (enfant 0,42 × 1,15 m ; ado 0,5 × 1,55 m ; femme 0,55 × 1,72 m ; homme 0,6 × 1,78 m)
- [x] H2 quatre types de kakémono : sur pied (pieds croisés), roll-up (base enrouleur + cassette), en X (croix arrière + œillets), mural (toile fine + fixations)
- [x] H3 végétal : Grande plante, Bouquet de fleurs, Arbre, Palmier, Parasol
- [x] H4 mobilier & scène : Banc, Estrade (marche et nez de marche), Écran LED (dalle émissive recto/verso), Enceinte sono (caisson + satellite)
- [x] H5 sol : Route (rives et axe pointillé), Pavés (grille de blocs en deux teintes, géométrie partagée), Gazon (bandes de tonte alternées) — libellés Largeur / Longueur / Épaisseur
- [x] H6 catalogue : 35 éléments + panneau libre (36 tuiles), familles réorganisées, icônes et libellés de couleurs propres à chaque type, `furnitureCatalog.test.ts` (6 tests)
- [x] H7 vérification navigateur : 12 nouveautés ajoutées une par une (rendu 3D contrôlé, panneau sans débordement), silhouettes et kakémonos comparés côte à côte, options vérifiées (4 boutons 75 px / 72 px, aucun texte coupé)

### Lot I : recherche dans la bibliothèque d'éléments
- [x] I1 barre de recherche dans « Ajouter un élément » : filtre instantané des 36 tuiles (35 éléments + panneau libre), insensible aux accents et à la casse, multi-mots, pluriel toléré, synonymes (podium → estrade, pelouse → gazon, tv → écran, roll-up → kakémono, cloison → panneau libre…)
- [x] I2 états : compteur de résultats dans le volet replié, note « n élément(s) sur 36 », état vide avec suggestions, bouton d'effacement, retour aux familles au clic sur une tuile filtrée
- [x] I3 tests `furnitureSearch.test.ts` (6 tests) ; vérifié dans le navigateur en 1440 et 390 (kakemono → 1, plante → 2, podium → Estrade, panneau → Panneau libre, zzz → état vide, effacer → 36 tuiles), audit 0 débordement ; idées d'amélioration consignées dans `docs/IDEES.md`

### Lot J : palette de commandes, alignement et répartition, feuille de route
- [x] J1 palette de commandes (⌘/Ctrl + K) : étapes, 7 vues, vues enregistrées, ambiances, actions (annuler/rétablir, dupliquer/pivoter si sélection, enregistrer la vue, export image/vidéo, partager, bibliothèque, aide) et ajout direct des 36 éléments (libellé + description + synonymes) ; flèches, Entrée, Échap, focus automatique, groupe par famille, liste défilante, sélection par survol
- [x] J2 pose partagée : `freeSpot` déplacé dans `src/space/geometry/placement.ts`, utilisé par la bibliothèque et par la palette (tapis toujours posé au seuil de l'entrée)
- [x] J3 alignement et répartition de la sélection (dès 2 éléments) : Gauche / Centre / Droite (X), Avant / Milieu / Arrière (Z), Répartir en largeur (X) et en profondeur (Z) dès 3 éléments — calcul pur dans `src/space/align.ts`, 5 tests `align.test.ts`
- [x] J4 aide clavier (?) complétée avec ⌘K ; vérifié navigateur : Ctrl+K ouvre (56 commandes, 5 groupes), « plante » → 2 résultats puis Entrée ajoute (Pot de fleurs), « vue haut » et « ambiance nuit » exécutés, Échap ferme, 3 bancs ajoutés par la palette, Maj + clic sélectionne 3 bancs, Centre → x -0,8, Avant → z 0, Répartir en X → -0,8 / 0,4 / 1,6 ; audits 1440 et 390 : 0 débordement (palette 560 × 640, 350 × 600)
- [x] J5 feuille de route ordonnée dans `docs/IDEES.md` (phases 1 à 8, cases à cocher, notes de mise en œuvre) + idées notées en cours de route (palette contextuelle, alignement sur référence, intervalles d'air, alignement 2D, aimant visuel, derniers ajouts)

### Lot K : fin de la phase 1 (confort d'édition)
- [x] K1 aimantation 3D : grille 25 cm, murs (bord à moins de 14 cm), centre de l'espace, bord intérieur d'un cercle ; bouton aimant dans la barre d'historique (état mémorisé), appliqué aux glissés et aux dépôts ; `src/space/snap.ts`, 5 tests
- [x] K2 glisser-déposer depuis la bibliothèque vers la scène 3D : dépôt sous le pointeur (aimanté si actif), toast, sélection automatique ; `getFloorPoint` exposé par `SpaceCanvas`, MIME `application/x-mockz-kind`
- [x] K3 recherche enrichie : puces de familles (Tout, Mobilier, Scène, Déco, Sol, Stand, ★ Favoris) combinées à la recherche, étoile de favori par tuile, rangée « Récents » (6 max) et bouton « ↺ Ajouter <dernier> » ; `src/space/libraryPrefs.ts`
- [x] K4 verrouiller / masquer par ligne (œil et cadenas), masqués exclus de la scène 3D, verrouillés exclus du glissé, des flèches et de Suppr (toast « Sélection verrouillée »), lignes masquées grisées
- [x] K5 grouper / dégrouper : boutons dans le bloc d'alignement, un clic sur un membre sélectionne tout le groupe, glisser un membre déplace tout le groupe (même delta), dégroupage en un clic
- [x] K6 sélection par rectangle : Maj/Ctrl + glisser dans la scène 3D, rectangle doré, union avec la sélection, Maj + clic simple conservé ; aide clavier mise à jour
- [x] K7 vérifié navigateur : favoris (Déco 12 tuiles, Favoris 1, état vide), récents, dépôt banc à la position du pointeur, aimant ON → 0,5 / 0,75 (OFF → 1,39 / 1,16), verrou (flèche et Suppr neutralisés), masquage (élément retiré de la scène), rectangle (2 éléments), groupe (sélection complète, glissé groupé +0,6 pour les deux), dégroupage ; audits 1440 et 390 : 0 débordement

### Lot L : Plan 2D — cotes, mesures et alignement (2.1, 2.7)
- [x] L1 `src/space/geometry/planMetrics.ts` : polygones orientés (rect, cercle, pièce), distance point/segment, distance entre polygones, distance au bord de la pièce ; emprise au sol (tables rondes, tapis), effectif (figurants + chaises + places assises), capacité debout 1,5 m²/pers., passage le plus étroit (≥ 0,45 m), recul au mur, dégagement devant chaque entrée, surfaces des zones ; revêtements de sol exclus — 9 tests
- [x] L2 cotes des murs dessinées autour du plan (traits, traits d'about, libellé à la longueur, rotation lisible) avec marge de plan portée à 50 px ; bascule « Cotes » dans la barre
- [x] L3 volet « Mesures et capacité » : 6 chiffres clés, passage le plus étroit, dégagement des entrées, recul au mur, surface des zones, pastilles des longueurs de murs
- [x] L4 alignement et répartition en 2D : mêmes boutons et mêmes règles que la 3D (Gauche / Centre / Droite, Avant / Milieu / Arrière, répartition dès 3 éléments), calcul partagé avec `align.ts`
- [x] L5 vérifié navigateur : 4 cotes affichées (6,00 m ×2, 4,00 m ×2), mesures cohérentes, Centre → x identiques sur 2 tables, bascule Cotes on/off ; audits 1440 / 1024 / 390 / 360 : 0 débordement

### Lot M : répétition, cercle, miroir, rotation (2.4)
- [x] M1 `src/space/repeat.ts` : copies en ligne (pas X/Z), en cercle (rayon, départ, centre espace ou sélection, orientation conservée ou vers le centre), miroir gauche/droite et avant/arrière (angle reflété), centre de sélection — 6 tests
- [x] M2 volet « Répéter la sélection » : copies 1 à 24, pas, cercle, miroir ; garde-fou 400 éléments ; copies sans `groupId`
- [x] M3 vérifié navigateur : ligne 5 → 9 (4 copies), cercle → 13 (positions 0 / ±1,5 m), miroir → 14 (1 reflet), notices et angle au degré conservé

### Lot N : zones nommées, flux de visite et sécurité (2.2, 2.3)
- [x] N1 types `SpaceZone`, `SafetyMarker`, `PlanBackground` (projet + sanitisation `planData.ts` : bornes, couleurs, kinds, data URL d'image) — 6 tests
- [x] N2 zones : 6 modèles + 8 couleurs, rendu (couleur, nom, dimensions et surface), éditeur (nom, largeur, profondeur, couleur, suppression), glissé dans le plan avec grille et clamp à la pièce, flèches et Suppr, bascule « Zones », liste cliquable
- [x] N3 flux de visite : étapes du parcours POV numérotées, liaisons pointillées fléchées, pastille de pause, longueur du parcours et liste des étapes ; bascule « Flux »
- [x] N4 sécurité : repères EX / PS / IS posés au clic et déplaçables (grille 0,25 m), 6 contrôles indicatifs (`planSafety.ts`, 6 tests) et synthèse « x alertes · y à vérifier · z OK »
- [x] N5 vérifié navigateur : zone Accueil ajoutée (2,40 × 1,60 m), glissée à (−0,75 ; 0,50), renommée « Accueil & billetterie », recolorée #6aa9ff ; 3 repères posés, contrôles passant de 4 OK / 1 alerte / 1 à vérifier à 3 OK / 2 alertes / 1 à vérifier selon l'implantation ; repère déplacé au glissé ; bascule Flux on/off

### Lot O : fond de plan, export PDF / SVG / DXF (2.5, 2.6)
- [x] O1 `src/space/planBackground.ts` : ajustement dans l'espace (ratio conservé), calage par deux points (A fixe, échelle bornée), création depuis un fichier — 5 tests ; import image réduite à 1600 px max
- [x] O2 rendu du fond (image, opacité, rotation), champs largeur/X/Z/rotation/opacité, afficher/masquer, recentrer, changer, retirer ; mode calage : réticule, points A/B dessinés, distance mesurée, saisie distance réelle, appliquer, Échap annule
- [x] O3 `src/space/planExport.ts` : planche A3 paysage en mm, échelle normalisée (1:2 à 1:500), murs, annexes, zones, portes avec battement, panneaux muraux et libres, mobilier et chaises, sécurité, flux, cotes, cartouche, légende, échelle graphique, notes ; `sheetToSvg` (clip du cadre de plan) et `buildPlanDxf` (R12, millimètres réels, 13 calques, cartouche technique) — 4 tests
- [x] O4 `src/space/pdfWriter.ts` : PDF 1.4 d'une page, image JPEG DCTDecode plein cadre, métadonnées latin1 échappées, table xref exacte — 4 tests ; `planExportActions.ts` : téléchargements, rasterisation SVG → JPEG 3508 × 2480, PDF A4 paysage
- [x] O5 vérifié navigateur : import PNG 800 × 600 → fond 5,01 × 3,76 m centré ; calage : A (−1 ; 0) et B (1 ; 0) → 2,00 m mesurés, 5,00 m réels → ×2,50, largeur 12,52 m, A fixe ; fichiers réellement téléchargés et contrôlés : PDF 335 225 o (%PDF-1.4, 842 × 595 pt), SVG 18 827 o (1 <svg>, zone, cotes, EX/PS/IS, aucun NaN), DXF 8 164 o (3 sections, ENTITIES, EOF, cartouche TITLE) ; SVG rouvert dans le navigateur : planche complète lisible, légende et cartouche corrects
- [x] O6 vérifié persistance : fermeture puis réouverture du plan → zone, 3 repères et fond toujours là

### Lot P : calques (3.6)
- [x] P1 `src/space/layers.ts` : 5 calques (Mobilier, Scène, Déco, Sol, Stand) déduits de la famille du catalogue, drapeaux `visible` / `locked` par calque fusionnés avec ceux des éléments (`withLayerFlags`, `withPanelLayerFlags`, `layerCounts`, `toggleLayerFlag`, `sanitizeLayers`) — 7 tests `layers.test.ts`
- [x] P2 section « Calques » dans le volet Aménager : compteur d'éléments par calque, œil et cadenas par calque, résumé replié (« x masqué(s) · y verrouillé(s) »), mémoire dans `project.layers` (assaini par `normalizeSpaceProject` avec `brand`)
- [x] P3 scène 3D : `SpaceStudio` transmet les listes fusionnées au canevas ; flèches et suppression respectent les calques verrouillés
- [x] P4 Plan 2D : calques masqués exclus du rendu, de la sélection par rectangle, des mesures, de l'export PDF / SVG / DXF ; calques verrouillés : déplacement, flèches, rotation, réglages, alignement et suppression bloqués avec notice
- [x] P5 vérifié navigateur : Déco masqué → plante absente du plan 2D et du SVG exporté ; Mobilier verrouillé → glissé et flèche sans effet (notice « Élément verrouillé (calque ou cadenas) ») ; audits 1440 / 390 : 0 débordement

### Lot Q : charte de marque (3.2)
- [x] Q1 `src/space/brand.ts` : 4 rôles (Principale, Secondaire, Fond, Accent), défauts `#ffc300 / #1b1814 / #f4efe4 / #8a6a3a`, `sanitizeBrand`, `applyBrandToItem` (couleur + accent), `applyBrandToList`, `brandNewFurniture`, `countBranded`, validation `HEX_RE` — 3 tests `brand.test.ts`
- [x] Q2 section « Charte de marque » : quatre sélecteurs de couleur, case « Teinter automatiquement les nouveaux éléments », « Appliquer à la sélection » (meubles), « Appliquer à tout l'espace », compteur de meubles aux couleurs de la charte
- [x] Q3 nouveaux éléments teintés si l'option est active : bibliothèque (Aménager), palette ⌘K, dépôt 3D, grille du Plan 2D
- [x] Q4 vérifié navigateur : #1e3a8a / #f5a623 → banc ajouté `color #1e3a8a`, `accent #f5a623` ; case persistée ; aucun débordement

### Lot R : édition des visuels (3.3)
- [x] R1 `src/space/visualTransform.ts` : `computeVisualDraw` (contenir / couvrir / remplir + zoom 0,5–3 + décalages ±50 %), rotation ±180°, fond perdu (couvrir + 12 %), `sanitizeVisualFrame`, `hasVisualEdits`, `visualFrameKey` — 4 tests `visualTransform.test.ts`
- [x] R2 `VisualAdjust.tsx` : modes, fond perdu, quatre curseurs (cadrage horizontal / vertical, zoom, rotation) avec valeurs, « Réinitialiser », transparence Impression / Découpe et mention alpha ; partagé par `PanelsPanel` (panneaux muraux) et `ElementsPanel` (panneaux libres, face intérieure / extérieure)
- [x] R3 `textures.ts` : dessin recadré et rotaté via `computeVisualDraw`, clé de cache complète (`visualFrameKey`) ; `SceneBuilder.ts` transmet `scale / offsetX / offsetY / rotation`
- [x] R4 vérifié navigateur : import PNG 640 × 320 dans le sélecteur → visuel appliqué au panneau libre, zoom 180 %, rotation 45°, cadrage +25 % enregistrés, « Fond perdu » → couvrir 1,12, « Réinitialiser » → contenir 1 / 0 / 0 ; panneau mural : zoom 150 % sur le curseur et visible en 3D ; ouvrir / fermer sans erreur

### Lot S : modèles, presse-papiers et versions (3.1, 3.4, 3.5)
- [x] S1 `src/space/templates.ts` : extraction d'une sélection (meubles, panneaux libres, zones) en coordonnées relatives au centre, encombrement, insertion bornée à la pièce, 40 modèles max, stockage local — 5 tests `templates.test.ts`
- [x] S2 `src/space/clipboard.ts` : copie multi-types avec métadonnées d'assets, collage décalé, borné, assets fusionnés sans doublon, 200 éléments max — 4 tests `clipboard.test.ts`
- [x] S3 `src/space/versions.ts` + `versionPreview.ts` : 12 versions par projet, nom par défaut, aperçu miniature 3D → JPEG 320 px, repli sans aperçus si quota, restauration conservant identifiant et lien de partage, renommage, suppression — 5 tests `versions.test.ts`
- [x] S4 section « Réutiliser » : copier la sélection, coller (centré), vider le presse-papiers, nommer et enregistrer un modèle, insérer / supprimer un modèle ; section « Versions » : nom, enregistrer (aperçu), liste (vignette, nom, date), restaurer avec confirmation, supprimer
- [x] S5 vérifié navigateur : modèle « Banc seul » enregistré (1 élément) et inséré (6 → 7 meubles), retrouvé dans « Espace Récepteur » et réinséré (6 → 7) ; presse-papiers « Espace Phase 3 » (banc) collé dans « Espace Récepteur » (5 → 6) ; version « Avant essai » avec aperçu JPEG (4,7 Ko), restaurée après ajout d'un banc (8 → 7 meubles) avec notice ⌘Z, supprimée ; audits 1440 / 390 : 0 débordement

### Lot T : feuille de route, suite du plan
- [x] T1 `docs/IDEES.md` : phase 3 cochée avec détails, idées notées en cours de route versées dans les phases 9 à 12 planifiées à la suite des phases 4 à 8 (palette et bibliothèque, Plan 2D et sécurité, suite modèles / marque / visuels, robustesse), nouvelles idées phase 3 consignées (aperçu des modèles, cadrage à la souris, comparaison de versions, export `.mockz`, calques libres, etc.)

### Lot U : modèles de pages et sommaire automatique (4.1, 4.2)
- [x] U1 `src/print/pageTemplates.ts` : 7 modèles SVG aux dimensions réelles des formats (couverture, ouverture de section, texte courant, citation, galerie 1 à 4 images, contact, sommaire), valeurs assainies, accent et trois fonds (clair, sombre, kraft), découpe de texte et échappement XML — 7 tests `pageTemplates.test.ts`
- [x] U2 modèles personnalisés enregistrés localement (`mockz-print-templates-v1`, 24 max, renommage par nom, suppression) ; `PrintTemplatesModal.tsx` : galerie, aperçu en direct, champs, couleur d’accent, fond, page de destination, appliquer / enregistrer
- [x] U3 sommaire automatique : `buildSummaryEntries` + `updateSummaryPages` régénèrent l’image du sommaire dès qu’un titre, un ordre ou le format change (stable, sans boucle de rendu) ; titre de page éditable (badge dans la carte, « Titre de la page »)
- [x] U4 `renumberPageSlots` : réorganisation au glisser, montée / descente, +4 / −4 pages et suppression par lots conservent index, libellés, côtés, titre, modèle et visuels ; badges « n img. » et « Modèle » sur les cartes
- [x] U5 vérifié navigateur : couverture « Édition 2027 » appliquée page 1, section « Les coulisses » page 3, sommaire page 2 contenant les titres et numéros ; modèle « Chapitre maison » enregistré puis listé ; réorganisation et +4 / −4 conservant tout le contenu ; rendu 3D de la couverture vérifié

### Lot V : visuels multiples, cadrage intelligent, retouches (4.3)
- [x] V1 `src/print/pageImages.ts` : modèle `PageImage` (remplir / ajuster, zoom 1–3, cadrage ±50 %, rotation ±180°, luminosité / contraste / saturation), 4 visuels max, cadres automatiques (1 plein, 2 côte à côte, 3 une grande + deux, 4 grille 2 × 2), `computeImageDraw`, point focal par énergie de luminance, décalages de recentrage — 8 tests `pageImages.test.ts`
- [x] V2 `src/print/pageRenderer.ts` : composition canvas de la page (fond du modèle ou papier, images découpées dans leurs cadres avec rotation et filtre `brightness/contrast/saturate`), aperçus JPEG, rasterisation SVG ; `textureGenerator.ts` + `Book3D.ts` utilisent la texture composée pour les pages à modèle ou visuels multiples
- [x] V3 `PageDesignModal.tsx` : titre, ajout multiple d’images, liste (monter / descendre / retirer), réglages du visuel sélectionné, « Recadrage intelligent », « Réinitialiser », aperçu composite en direct
- [x] V4 vérifié navigateur : 2 images ajoutées page 4 et visibles en grille dans l’aperçu et dans la 3D ouverte P. 4 · 5 ; zoom 140 %, luminosité 120 %, contraste 110 %, recadrage intelligent (point focal 56 % / 56 %) enregistrés ; export PDF page 4 montrant les deux images

### Lot W : exports (4.4, 4.5, 4.6)
- [x] W1 `src/print/pdfPages.ts` : écrivain PDF 1.4 multi-pages (une image JPEG par page, table xref exacte, métadonnées échappées) — 4 tests `printPdf.test.ts`
- [x] W2 `src/print/printExporters.ts` : page imprimable (œuvre étendue dans le fond perdu, traits de coupe aux quatre angles, mention « P. x · RVB (non CMJN) · fond perdu n mm »), export du livret 150 dpi ; aperçu du plan de montage et export PDF
- [x] W3 `src/print/imposition.ts` : imposition piqûre à cheval (recto [N − 2(k−1), 2k − 1], verso [2k, N − 2k + 1]), façonnage, planche A4 portrait par feuille (cartouche, recto / verso avec aperçus clippés, pli, repères de coupe, consignes de retournement) — 5 tests `imposition.test.ts` (dont présence de chaque page une seule fois)
- [x] W4 `PrintExportModal.tsx` : vues 3D en PNG (vue actuelle, couverture, double page ouverte, détail) avec cadrage temporaire puis retour à la vue d’origine (`zoomBy` ajouté à ThreeCanvas), livret PDF (fond perdu 0/3/5 mm, traits de coupe, avertissement CMJN), plan de montage avec progression ; le bouton Exporter de l’en-tête ouvre cette modale
- [x] W5 vérifié navigateur : 4 vues capturées (couverture recadrée et lisible), livret PDF 218 Ko (8 pages, MediaBox 481,89 × 657,64 pt = 170 × 232 mm, 8 images, xref valide), plan de montage 278 Ko (2 planches, /Count 2), pages converties en PNG et inspectées visuellement (couverture + traits de coupe, page composée, planches recto/verso sans chevauchement)

### Lot X : correcteur orthographique, historique BAT et feuille de route (4.7, 4.8)
- [x] X1 `src/print/spellcheck.ts` : dictionnaire de fautes courantes (~80 mots, accents inclus), répétitions, espaces multiples, espaces avant ; : ! ?, après , ; : et fin de phrase, majuscule en début de phrase, `applySpellIssue`, `applyAllSpellIssues`, `autocorrect` en plusieurs passes, phrases types commentaires / remarques BAT — 5 tests `spellcheck.test.ts`
- [x] X2 `ProofreadBar.tsx` intégré sous la zone de commentaire (`ClientCommentsModal`) et les remarques BAT (`BATApprovalModal`) : alertes, correction unitaire, « Tout corriger », phrases types insérables
- [x] X3 `src/print/batHistory.ts` : `hashPages` (empreinte FNV des pages, titres, visuels, réglages et modèles), `recordBatApproval` (révision croissante, empreinte figée, 30 entrées max), `isBatOutdated`, stockage local par projet — 5 tests `batHistory.test.ts` ; historique ajouté aux données cloud (`cloudSync.ts`), aux bundles et à la suppression / duplication des projets Print
- [x] X4 `BATApprovalModal` : version dans le certificat, liste « Historique des BAT » (version, date, signataire, pages, format, référence, empreinte, badge Actuelle), alerte « Maquette modifiée depuis cette validation » avec empreintes comparées, bouton « Valider la version actuelle » / « Valider une nouvelle version » (formulaire pré-rempli, nouvelle référence et nouvelle date)
- [x] X5 vérifié navigateur : BAT ancien → revalidation version 1 (empreinte 9029de89) ; titre de la page 5 modifié → alerte et bouton « Valider la version actuelle » ; version 2 (empreinte a4d3c56d) listée au-dessus de la version 1 ; commentaire corrigé « Merci de changer le visuel accueil, merci » et formule type insérée
- [x] X6 feuille de route : phase 4 cochée dans `docs/IDEES.md`, idées notées en phase 4 versées dans la nouvelle phase 13 (« Print, suite ») après les phases 9 à 12 ; `docs/PRINT.md` créé ; audits modales 1440 / 390 : cadres dans l'écran, 0 débordement

### Lot Y : mobilier, accueil et restauration (5.1, 5.2)
- [x] Y1 `src/space/catalogSpecs.ts` : 74 spécifications (libellé, description, famille, dimensions et couleurs par défaut), ordre d'affichage, bornes de taille par élément
- [x] Y2 `src/space/scene/catalog.ts` : constructeurs procéduraux par famille (assises, tables, comptoirs et caisses, appareils et buffet, mobilier de bar et de vente)
- [x] Y3 21 éléments de mobilier et accueil et 7 éléments de restauration et bar ajoutés au catalogue (109 éléments au total avec les 35 historiques et le panneau libre), icônes lucide, libellés courts de plan, synonymes de recherche, bornes
- [x] Y4 vérifié : les 28 éléments ajoutés un par un dans la bibliothèque et rendus en 3D, 0 erreur console

### Lot Z : scène, spectacle, extérieur et circulation (5.3, 5.4)
- [x] Z1 13 éléments de scène (praticable, escalier, truss et lyres, micro, table de mixage, rideau, fond de scène, boule à facettes, machine à fumée, projecteur de logo, écran de projection, tonnelle, chapiteau) et 12 éléments d'extérieur et circulation (Vauban, potelet, lampadaire, haie, buisson, jardinière suspendue, platelage, gravier, dalles, bordure, fontaine, panneau)
- [x] Z2 platelage, gravier, dalles et bordure ajoutés aux revêtements au sol (`FLOOR_COVERINGS`) : hors surface occupée et hors contrôle des passages
- [x] Z3 vérifié : les 25 éléments rendus en 3D, aucun débordement du plan 2D

### Lot AA : végétal, déco murale, jeux et figurants (5.5 à 5.8)
- [x] AA1 8 végétaux (bananier, bambou, olivier, ficus, cactus, graminées, mur végétal, plantes retombantes), 7 éléments de déco murale et signalétique (cadres, néon en lettres, horloge, miroir, stickers muraux, chevalet, urne) et 6 jeux (cornhole, Jenga géant, photobooth, borne d'arcade, table de ping-pong, roue de la chance)
- [x] AA2 12 rôles de figurants : fille, garçon, personne âgée, fauteuil roulant, serveur, barman, agent de sécurité, hôtesse, photographe, poussette, couple, groupe de trois ; `FIGURE_VARIANTS` à 16 entrées, grille de boutons dans les options, `figureHeadcount` (couple 2, groupe 3, poussette 0) utilisé par les mesures du plan
- [x] AA3 néon en lettres : texte éditable (champ « Texte du néon », valeur par défaut « OUVERT »), lettres extrudées lumineuses sur socle et mâts
- [x] AA4 vérifié : rôles Serveur, Fauteuil roulant, Couple, Groupe (3), Poussette enregistrés avec leurs dimensions réelles ; 0 erreur console ; audit 390 px : 0 débordement

### Lot AB : variantes des existants, tests et feuille de route (5.9)
- [x] AB1 estrade ronde (`stageShape: 'round'`), comptoir courbe (`counterShape: 'curve'`), gazon avec bordure (`grassBorder`), kakémono double face lisible (`kakemonoDouble`, texture du verso retournée horizontalement), tapis imprimable (visuel à plat dans la bordure, sélecteur partagé), arche romane renommée « Romane (arche ronde) »
- [x] AB2 `src/tests/catalogPhase5.test.ts` : 8 tests (couverture des 74 éléments, familles, création, limites et défauts dans les bornes, options initiales, rôles, comptage des personnes, recherche par synonymes) ; `furnitureCatalog.test.ts` porté à 109 éléments
- [x] AB3 vérifié navigateur : options enregistrées (estrade ronde, comptoir courbe, gazon bordé, kakémono double face, arche romane, tapis avec sélecteur), recherche par synonymes, Plan 2D avec les nouveaux libellés
- [x] AB4 feuille de route : phase 5 cochée dans `docs/IDEES.md`, idées notées en phase 5 versées dans la phase 14 (« catalogue, suite ») ; `PROJECT_OVERVIEW.md` et `docs/SPACE.md` à jour

### Lot AC : lien client enrichi, rôles et notifications (6.1, 6.6, 6.7)
- [x] AC1 `src/space/shareLink.ts` : rôles (`guest` / `reader` / `editor`), `sanitizeShareOptions`, `hashSharePassword` (FNV-1a salée `mz1:`), `verifySharePassword`, `isShareExpired`, `shareGate`, `roleCan`, `defaultWatermark`, `CLIENT_STEPS`, `upsertValidation`, `validationSummary` — 6 tests `shareLink.test.ts`
- [x] AC2 portail client : écran lien expiré, écran mot de passe avec déblocage de session, filigrane répété (et automatique pour le rôle lecteur), boutons masqués selon le rôle, « Copie éditable » (bundle `.json`) pour l’éditeur
- [x] AC3 `src/space/notify.ts` : validation d’URL et d’e-mail, payload webhook, lien mailto, envoi POST JSON non bloquant (4 s max) — 4 tests `notify.test.ts` ; `updateShareVotes`, `updateShareValidations`, `options` et `variants` ajoutés au document de partage (masque de republication, lecture, types)
- [x] AC4 vérifié navigateur : options enregistrées (`watermark`, rôle), journal alimenté, aperçu local avec filigrane, 0 erreur

### Lot AD : commentaires capturés et variantes A/B/C (6.2, 6.3)
- [x] AD1 capture automatique JPEG 480 px à chaque commentaire épinglé (`captureView` via `SpaceCanvasHandle.exportImage`), vignette dans le panneau client et dans les retours studio ; `capture` et `variantId` ajoutés à `SpaceComment`
- [x] AD2 `src/space/variants.ts` : `addVariant` (3 max, A/B/C), `renameVariant`, `removeVariant`, `restoreVariant`, `voteFor` (un vote par auteur), `tallyVotes`, `projectFromSnapshot` — 5 tests `variants.test.ts`
- [x] AD3 vue client : barre flottante « Publiée / A / B / C », bascule en direct de la scène, bouton « Voter pour X (n) », commentaires par variante ; studio : section Variantes (créer, appliquer, retirer) et section Votes dans les retours
- [x] AD4 vérifié navigateur : création de « Variante A » et « Variante B », bascule en aperçu local → toast « Variante B affichée », 0 erreur

### Lot AE : validation par étape, PDF, QR, journal et feuille de route (6.4, 6.5, 6.8)
- [x] AE1 modale client « Validation par étape » (4 étapes, nom et date) ; affichage des étapes validées et des votes dans les retours studio
- [x] AE2 `src/space/feedbackReport.ts` : modèle pur (résumé, BAT, étapes, votes, commentaires localisés sur leur panneau, captures, réponses), découpage des textes, nom de fichier, rendu canvas A4 multipage avec l’écrivain PDF existant — 4 tests `feedbackReport.test.ts`
- [x] AE3 `src/space/shareQr.ts` : QR local (paquet `qrcode`) et nom de fichier — 2 tests `shareQr.test.ts` ; bloc QR dans la modale avec téléchargement PNG
- [x] AE4 `src/space/activity.ts` : journal local, événements déduits des retours client, fusion dédupliquée plafonnée à 200 — 3 tests `activity.test.ts` ; section Journal dans la modale Partager
- [x] AE5 vérifié navigateur : `exportFeedbackReportPdf` → `retours-phase-6-2026-12-29.pdf` (1 page, 93 546 oct, capture incluse), 0 erreur ; feuille de route : phase 6 cochée, idées versées dans la phase 15

### Lot AF : corrections demandées (parcours POV et couleurs)
- [x] AF1 parcours POV : sortie et départ à l’extérieur (`getTourExteriorMargin`, `clampWaypointPosition` borné à la pièce + marge, plan TourPanel élargi) — 5 tests `tourExterior.test.ts`, test historique `tour.test.ts` mis à jour
- [x] AF2 couleurs : `ColorField` compact en trois cercles sans libellés texte ; section Couleurs sur une ligne avec bouton d’échange principale / secondaire ; échange dans la Charte de marque

### Lot AG : phase 7 (début)
- [x] AG1 7.1 instancing : `src/space/scene/instancing.ts`, pavés et graviers en `InstancedMesh` — 3 tests `instancing.test.ts`
- [ ] 7.1b LOD des figurants, 7.2 PWA hors-ligne, 7.3 compression / purge guidée des visuels, 7.4 mode économie, 7.5 accessibilité complète et thème clair, 7.6 i18n FR/EN, 7.7 Playwright, 7.8 mesure produit — à poursuivre

### Lot AH : performances et accessibilité (7.1b, 7.4, 7.5)
- [x] AH1 `src/space/scene/lod.ts` + `SceneBuilder` : LOD des figurants (complet, silhouette 4 maillages, masqué) ; testé
- [x] AH2 `src/space/performance.ts` + bascule « Mode économie » du studio + application au moteur (pixel ratio, ombres)
- [x] AH3 scène 3D accessible au clavier (flèches, + / −, focus visible), rôle application, résumé et annonces `aria-live`
- [x] AH4 thème clair : `src/utils/theme.ts`, `ThemeToggle` (tableau de bord, studio, en-tête Print), `light-theme.css` généré (98 règles + jetons `--mz-*`), captures Playwright sombre / clair
- [ ] 7.6b traduction complète du studio (Espace et Print) — reste noté

### Lot AI : hors-ligne, entretien des visuels, mesure produit (7.2, 7.3, 7.8)
- [x] AI1 `public/sw.js`, `public/manifest.webmanifest`, `public/icon.svg`, enregistrement du service worker en production, `src/utils/offline.ts` (bandeau hors-ligne, resynchronisation à la reconnexion) — 3 tests
- [x] AI2 `src/space/assetsMaintenance.ts` : usage réel toutes références, inutilisés, doublons par contenu / métadonnées, fusion des références, poids — 4 tests ; section « Entretien de la bibliothèque » dans `AssetsPanel` (purge confirmée, fusion)
- [x] AI3 `src/utils/productMetrics.ts` : compteurs locaux, lot anonyme, collecteur auto-hébergé facultatif — 4 tests ; `UsageStatsModal` dans le tableau de bord ; comptage des ouvertures et des publications

### Lot AJ : i18n, Playwright et feuille de route (7.6, 7.7)
- [x] AJ1 `src/i18n.ts` : détection (URL, préférence, navigateur), `tr()` avec variables, dictionnaire EN — 4 tests ; portail client bilingue (en-tête, vues, accueil, écrans de garde, variantes, étapes, compositeur, tiroir de commentaires, BAT), bouton EN / FR
- [x] AJ2 Playwright : `playwright.config.ts` (Chrome, serveur dédié 5174), `e2e/mockz.spec.ts` (3 scénarios), captures `e2e/__screenshots__/`, scripts `test:e2e` et `test:e2e:update` ; `vite.config.ts` limité les tests Vitest à `src/tests`
- [x] AJ3 feuille de route : phase 7 cochée (7.6b restant noté), suivi et compteurs à jour

### Lot AK : offre gratuite, déblocages et packs (8.1, 8.2)
- [x] AK1 `src/utils/plan.ts` (codes PRO et packs vérifiés localement, droits mémorisés, limites 3 projets / 1920 px / filigrane) + `src/utils/watermark.ts` + `scripts/unlock-code.mjs` (`npm run code:unlock`) — 3 tests
- [x] AK2 `src/space/contentPacks.ts` : six packs (53 éléments), mobilier et accueil gratuits, verrouillage par kind — 2 tests
- [x] AK3 `PlanModal` (quota, limites, packs, activation), garde-fou de création dans le tableau de bord, verrouillage des tuiles (badge Pack + avis) et des dépôts/palette, qualités 2K/4K et 1440p désactivées en gratuit, filigrane sur l’export image

### Lot AL : suivi des liens clients et correction LOD (8.3, 8.4)
- [x] AL1 `src/space/shareStats.ts` (visites, durée, plafond 100, résumé, formats) + `updateShareVisits` + suivi dans `ClientSpaceApp` (ouverture, durée toutes les 15 s, fermeture) + résumé dans les retours de `SpaceShareModal` — 3 tests
- [x] AL2 `ClientLinksModal` + bouton « Liens clients » du tableau de bord (visites, dernière ouverture, temps total / moyen, commentaires, BAT)
- [x] AL3 LOD : silhouette allégée remise à l’échelle (`h * 0.36` / `h * 0.42`) et hauteur 1,72 m bornée par test
- [x] AL4 Playwright : 4 scénarios (+ offre : code pack, verrouillage, quota), captures mises à jour

### Lot AM : mise en vente en pause et finitions de la palette / alignement (9.1, 9.2, 9.3, 9.6, 9.7)
- [x] AM1 `BILLING_ENABLED = false` dans `src/utils/plan.ts` + `effectiveEntitlements()` : tout est ouvert (Pro), filigrane et quotas désactivés, bouton « Offre et packs » masqué ; un seul booléen à repasser à `true` pour réactiver la vente — test dédié
- [x] AM2 Palette : `src/space/palette.ts` (récents, compteur, surlignage, ordre), Maj + Entrée sans fermer, commandes contextuelles (désélectionner, retirer, cadrer, étape suivante / précédente) — 2 tests
- [x] AM3 Alignement : référence sur le dernier sélectionné, répartition à air égal entre bords, confirmation en `role=status` — 2 tests
- [x] AM4 Aimant aux objets + repère au sol projeté pendant le glissé 3D : `snapToNeighbors`, `snapPlacementWithGuide`, `.mz-snap-guide` — 2 tests
- [x] AM5 Sélection par rectangle : Alt pour soustraire, coins de l’emprise pris en compte (`src/space/marquee.ts`) — 2 tests
- [x] AM6 Glisser-déposer : fantôme sous le curseur dans la bibliothèque, `clampToVenue` pour les dépôts hors enceinte — 2 tests

### Lot AN : bibliothèque, groupes, vérifications (9.4, 9.5)
- [x] AN1 Bibliothèque : « Ajouter un autre », récents purgeables (Effacer + croix), suggestions cliquables, favoris ordonnés et réordonnables (↑ ↓) — `src/space/libraryOrder.ts`, `libraryPrefs` — 2 tests
- [x] AN2 Groupes : nom, verrouillage (retrait et déplacement bloqués), dissolution en gardant les éléments — `src/space/groups.ts`, panneau `ElementsPanel`, filtre dans `deleteSelectedElements` — 2 tests
- [x] AN3 Playwright : scénario 4 remplacé par « tout est ouvert : aucun verrou payant, palette contextuelle » ; captures mises à jour ; 61 fichiers / 386 tests, 4 scénarios e2e verts
- [ ] Restants notés : 9.3b aimant partagé dans le Plan 2D, 9.5b déplacement groupé en 2D

### Lot AO : finitions Plan 2D et phase 10 (9.3b, 9.5b, 10.1, 10.3, 10.4, 10.5, 10.6, 10.7, 10.8, 10.9, 10.10)
- [x] AO1 Plan 2D : aimant aux objets partagé (`snapToNeighbors`), déplacement d’un groupe d’un bloc et refus si verrouillé
- [x] AO2 `src/space/planDimensions.ts` (cotes entre 2 éléments, unités m/cm/ft) + sélecteur d’unité dans la barre et cote affichée dans le panneau — 2 tests
- [x] AO3 Sécurité : ratio debout 0,5–2 m²/personne dans `computePlanMetrics` (capacité recalculée), capacité debout / assises, fiche sécurité CSV — 2 tests
- [x] AO4 Flux : `src/space/planFlow.ts` (ajout / retrait d’étapes, alerte de traversée de mobilier) — 2 tests
- [x] AO5 Répétition : grille N × M depuis la sélection, bornage à l’enceinte, préférences mémorisées — 2 tests
- [x] AO6 Fond de plan : `src/space/planPdf.ts` (import PDF via pdfjs-dist, rotation A→B helper) — 1 test ; Export : PNG (`svgToPngBlob`) et note d’échelle exacte
- [x] AO7 Mobile : menu « Affichage » sous 640 px ; perf : `nearbyObstacles` (rayon 3 m) dans le snap 2D — 1 test
- [x] AO8 Vérification navigateur : Plan 2D ouvert, sections Ajout rapide / Répéter la sélection en grille / Ratio debout / Capacité estimée / Fiche sécurité / Ajout d’étape / PNG / Unité présentes et visibles dans le DOM ; 4 scénarios Playwright verts
- [ ] Restants notés : 10.2 (zones 3D), 10.4b (enseigne Sortie 3D), 10.5b (glisser des étapes), 10.7b (calage auto + fond hors brouillon + export), 10.8b (couleurs réelles + logo cartouche)

### Lot AP : fin de la phase 10 (10.2, 10.4, 10.5b, 10.7, 10.8)
- [x] AP1 Zones : rotation (champ `rotation`, bouton ↻, rendu plan 2D et planche), aimant de bord `snapZoneToRoom` — 1 test
- [x] AP2 Flux : glisser une étape sur le plan (poignée, bornage à l’enceinte) — `beginWaypointDrag`
- [x] AP3 Fond de plan : calage auto A→B (`calibrateBackgroundAligned`), image stockée hors brouillon (`planBgStore`, hydratation au chargement, brouillon sans dataUrl), inclusion optionnelle dans l’export — 1 test
- [x] AP4 Export : couleurs réelles des éléments (`planColor`), logo client au cartouche (`brand.logoDataUrl`, image dans le SVG/PNG/PDF) — testé dans phase10.test.ts (calage/zones)
- [ ] Restants notés : 10.2b marquage des zones en 3D, 10.4b enseigne « Sortie » 3D

### Lot AQ : fin phase 10 (10.2b, 10.4b) et socle phase 11
- [x] AQ1 `SceneBuilder` : marquage coloré des zones au sol (rotation comprise) et enseignes « SORTIE » 3D au-dessus des issues (`makeExitSignTexture`), passées par `SpaceCanvas` / `SpaceStudio`
- [x] AQ2 Socle phase 11 : `templates` (méta, JSON, vignette), `brand` (contraste, polices, logo, palette par vue, application), `visualTransform` + `autoCutout`, `versions` (verrou, diff, restauration avec assets) + `projectFile` (.mockz), `layers` (tout afficher/verrouiller, méta, règle export), `sceneClipboard` (copie scène, aperçu) — 11 tests
- [ ] Reste à câbler en interface : vignettes et export/import de modèles, contraste/polices de la charte, poignées de recadrage, verrou/comparaison/export .mockz, boutons calques + calque libre, commandes palette copier/coller la scène avec aperçu

### Lot AR : câblage interface phase 11
- [x] AR1 `VisualAdjust` : aperçu recadrable (glisser, poignée de zoom, molette), fond perdu libre 0–15 %, reprise du cadrage de l'autre face, détourage alpha automatique ; branché dans `ElementsPanel` (panneaux libres) et `PanelsPanel` (panneaux muraux)
- [x] AR2 `ElementsPanel` : modèles (vignette, renommage, export/import JSON, méta à l'insertion), charte (logo, polices, contrôles de contraste), versions (verrou, comparer, .mockz export/import), calques (tout afficher/verrouiller, renommer, réordonner, figurants masqués à l'export), scène entière copiable
- [x] AR3 `SpaceStudio` : commandes palette Copier / Coller la scène avec barre d'aperçu et confirmation ; export image sans les figurants si l'option est cochée
- [x] AR4 Vérification navigateur : sections Calques, Charte, Réutiliser, Versions et commande palette présentes et visibles (DOM) ; 63 fichiers / 409 tests, 4 scénarios Playwright, build ✓ 4,22 s
- [ ] Restants notés : 11.2b teinte des panneaux libres, 11.5b calque libre et figurants en vidéo, 11.6b collage à l'emplacement du clic

### Lot AS : phase 12 (raccourcis, sauvegardes, purge, notes d'usage)
- [x] AS1 `SpaceStudio` : ⌘S version rapide + événement de rafraîchissement, ⌘⇧V collage de la sélection, V comparaison avec la dernière version (carte d'écart), aide clavier complétée
- [x] AS2 `versions.ts` : `saveBackupVersion` (marquée auto, évince la plus ancienne sauvegarde auto au quota), appelée avant restauration (ElementsPanel) et avant import .mockz
- [x] AS3 Purge : `purgeOrphanVersions`, `purgeOrphanClipboard` (7 jours), `unusedTemplateIds` + `touchTemplateUsage` ; section « Réglages » avec espace occupé (`estimateMockzStorage`, `formatStorageSize`)
- [x] AS4 `usageNotes.ts` : notes uniques Calques / Charte / Réutiliser / Versions affichées à la première ouverture et mémorisées
- [x] AS5 Vérification navigateur : ⌘S → toast « Version 1 enregistrée » et version stockée ; V → carte de comparaison (+0/−0/~0) ; ⌘⇧V vide → toast « Presse-papiers vide » ; note Calques affichée et mémorisée ; section Réglages présente avec purges ; aide clavier à jour ; 64 fichiers / 416 tests, 4 scénarios Playwright, build ✓ 4,12 s

### Lot AT : phase 14 (catalogue, suite)
- [x] AT1 `catalogFamilies.ts` : sous-familles, compteurs, tri taille/date, vignettes isométriques ; UI bibliothèque (chips sous-famille, compteurs par famille, sélecteur de tri, tuiles en vignette 3D)
- [x] AT2 `dimensionPresets.ts` : tailles prédéfinies + alerte hors norme, câblées dans Taille & position
- [x] AT3 `partColors.ts` : pot/feuillage, plateau/piètement, toile/armature ; appliqué aux matériaux principaux et d'accent (mobilier, plantes, tonnelle, chapiteau) + UI Couleurs
- [x] AT4 `seating.ts` : chaises/tabourets autour table et comptoir ; boutons +4/+6/+8 dans Options
- [x] AT5 figurants : groupes 4/5/6, fauteuil + accompagnant (composites dans `scene/furniture.ts`), pose assise, orientation `lookAt` (3D + LOD)
- [x] AT6 `lightingOptions.ts` : intensité 0–2, halo au sol, lumière ponctuelle et matériaux émissifs ; UI dans Options ; visuels imprimés sur arcade, photobooth, écran, cadres, fond de scène
- [x] AT7 sols : sens du platelage, décalage des dalles, densité du gravier, bordure arrondie (catalog.ts + UI Options)
- [x] AT8 `scene/geoCache.ts` : cache géométries répétées (galets, Jenga, feuilles du mur végétal)
- [x] AT9 Vérification navigateur : bibliothèque (chips comptées, tri, 109 vignettes), table (tailles prédéfinies, +4 assises → 5 éléments placés, Couleurs par partie), platelage (sens des lames), néon (intensité 0–2 + halo), figurant (pose, orientation, groupes 4/5/6, fauteuil accompagné), console vide ; 65 fichiers / 428 tests, 4 scénarios Playwright, build ✓ 4,39 s
- [~] Phase 13 (Print, suite) sautée : décision produit, le Print présente un document déjà designé pour validation client.

### Lot AU : phase 15 (partage et retours, suite)
- [x] AU1 `feedbackCenter.ts` + `FeedbackCenterModal.tsx` + bouton d'en-tête : agrégation multi-projets, filtres Tous / À traiter / Terminés, relance copiable, exports CSV commentaires / votes / validations
- [x] AU2 `reminders.ts` : expiration < 3 jours, expiré, commentaires sans réponse > 2 jours, texte de relance prêt à copier
- [x] AU3 `consent.ts` + `SignaturePad.tsx` + portail client : consentement horodaté, signature manuscrite PNG, repris dans les validations, le récapitulatif et le CSV ; `updateShareConsent`
- [x] AU4 `voteHistory.ts` + portail : journal des votes/changements/retraits (`updateShareVoteLog`), tendances par variante
- [x] AU5 filigrane par rôle (`watermarkTextForRole` dans le portail) et logo en trame dans `addDiscreetWatermark` ; étape mise en avant + messages d'accueil FR/EN dans les options du lien et le portail
- [x] AU6 `shareCache.ts` : cache hors-ligne du dernier lien ouvert, repli automatique + bandeau hors-ligne
- [x] AU7 Vérification navigateur : bouton Retours clients, modale complète (filtres, CSV, état vide), fermeture, console vide ; 66 fichiers / 437 tests, 4 scénarios Playwright, build ✓ 4,63 s

### Lot AV : restants phase 11 et multi-vues 3D
- [x] AV1 11.2b : charte appliquée aux panneaux libres (`surfaceColor` / `frameColor`, `applyBrandToFreePanel`, `SceneBuilder.buildPanel`)
- [x] AV2 11.5b : calques libres (`createCustomLayerMeta`, `customLayerIds`, `orderedLayerIds`, sanitize/withLayerFlags/layerCounts étendus, panneaux libres concernés) ; bouton « + Calque libre », sélecteur « Calque de l'élément » dans Options ; figurants masqués à l'export vidéo
- [x] AV3 11.6b : collage de scène au clic dans la scène 3D (capture de pointeur + `getFloorPoint`) et dans le Plan 2D (bouton « Coller la scène » + clic plan)
- [x] AV4 Multi-vues : `multiView.ts` (dispositions 2/4/6, poses, zoom, normalisation, persistance par projet), `MultiViewStage.tsx` (fenêtres 3D indépendantes, sélecteur de vue/zoom/cadrage figé, composition d'image), intégration `SpaceStudio` (bascule Multi-vues / Vue unique, export image assemblé, vidéo sur fenêtre active, refs actives)
- [x] AV5 Vérification navigateur : 4 fenêtres puis 6 fenêtres rendues (6 canvas), zoom fenêtre 1 → vue libre (pose), export image multi-vues 2560 × 1440 → toast « Image 2560 × 1440 px exportée », Vue unique → 1 canvas, calque libre « Zone VIP » créé et affiché ; 67 fichiers / 444 tests, 4 scénarios Playwright, build ✓ 4,47 s

### Lot AW : ergonomie et vérification multi-vues
- [x] AW1 `ViewsBar` : bouton Multi-vues intégré dans la barre des vues (`onToggleMulti`), même ligne unique que Haut / Face / … ; en mode multi, barre compacte 2 vues / 4 vues / 6 vues + Vue unique sur la même ligne ; suppression de l'ancien bouton séparé
- [x] AW2 `MultiViewStage` : suppression du nettoyage qui écrasait le handle de la vue unique au retour (`onActiveHandle(null)`) ; `handleActivePaneHandle` stable côté `SpaceStudio` ; les contrôles de vue unique fonctionnent après retour
- [x] AW3 Vérifications navigateur : barre `.mz-views` hauteur 40 px, bouton dans la barre, vue enregistrée proposée dans les fenêtres, « Figer la vue » → Vue libre (pose), disposition 2 vues → 2 canvas, disposition 4 vues → export « Image 2560 × 1440 px exportée », rechargement → 4 fenêtres restaurées, modale vidéo ouverte en multi, mobile 390 px : hauteur 40 px, 0 débordement horizontal ; 67 fichiers / 444 tests, 4 scénarios Playwright, build ✓
- [x] AW4 10.2b / 10.4b vérifiés (zones 3D et enseigne SORTIE déjà portées par `SceneBuilder`, transmises en multi-vues) ; reste noté 7.6b (traduction complète des panneaux d'édition du studio)

### Lot AX : traduction anglaise du studio + icônes bibliothèque
- [x] AX1 `i18nStudio.ts` : dictionnaire studio (~2 530 entrées) et gabarits avec variables (513), générés depuis les libellés français du code puis relus pour les termes clés (catalogue, tableau de bord, Espace, Print)
- [x] AX2 `i18nDom.ts` : couche de traduction réversible (nœuds texte + attributs title / aria-label / placeholder / alt), observation des mutations React, motifs ponctuels et règle dédiée à la phrase d’état de la scène 3D, bascule FR/EN sans rechargement
- [x] AX3 `LanguageToggle.tsx` ajouté dans le tableau de bord, l’en-tête Print et le studio Espace ; mémorisation `mockz_lang` et réapplication au démarrage (`App.tsx`)
- [x] AX4 Bibliothèque : retour aux icônes SVG d’origine (`KIND_ICONS`) sur les tuiles, suppression des vignettes isométriques devenues illisibles (110 icônes SVG, 0 image de vignette)
- [x] AX5 Vérifications navigateur : bascule EN → tableau de bord « My projects » / « New project », studio « Share / Space / Dress / Arrange / To present », « Add an item », « Search: plant, kakemono, road… », statut « 3D scene: 0 wall panels, 0 furniture items. », libellés catalogue et Calques / Réglages / Versions en anglais, ARIA et placeholders traduits, retour FR complet ; 68 fichiers / 447 tests, 4 scénarios Playwright, build ✓ 9,23 s

### Lot AY : audit et finitions de la traduction anglaise
- [x] AY1 Extraction étendue aux paragraphes JSX multi-lignes (normalisation des espaces) : ~130 paragraphes et notes d’usage traduits (Calques, Charte, Réutiliser, Versions, Réglages, pages Print)
- [x] AY2 Fragments dynamiques : sélection (« 1 item sélectionné »), compteur bibliothèque, palettes de finitions, libellés catalogue, singulier/pluriel et ponctuations séparées
- [x] AY3 Règles dynamiques Plan 2D : capacité debout, issue de secours, extincteurs (« 0 person for 13 standing places… », « 1 exit · 0,90 m passage… ») + tests unitaires
- [x] AY4 Audit navigateur EN : tableau de bord et modale de création sans reste français, étapes Espace/Habiller/Aménager/Présenter, sections Options & branding / Size & position / Colors / Layers / Brand guidelines / Reuse / Versions / Settings, modale Partager et Plan 2D ; console vide ; 68 fichiers / 447 tests, 4 scénarios Playwright, build ✓

### Lot AZ : audit mobile (partout) et desktop
- [x] AZ1 Audit automatisé 390 px : tableau de bord, modales Nouveau projet / Statistiques / Liens clients / Retours clients, studio Espace étapes 1 à 4, modales Plan 2D / Partager / Export image / Export vidéo, aperçu client, studio Print (panneau Pages & Designs inclus) — 0 débordement horizontal, 0 erreur console
- [x] AZ2 Audit 320 px et 360 px : tableau de bord, studio, Print ; corrigé le débordement de `.mz-top-actions` à 320 px (lien « Mes projets » masqué sous 360 px, espacements et padding resserrés → actions dans l’écran à 320 et 360 px)
- [x] AZ3 Correctifs tactiles / Print mobile : `.ph-icon` stylé (boutons langue et thème Print passés de 14–15 px à 32 px, 34 px desktop), `.mzv-check` 28 px et `.mz-lib-chip` 11 px / padding 6 px sur mobile
- [x] AZ4 Audit desktop 1440 px : studio sans débordement ; 68 fichiers / 447 tests, 4 scénarios Playwright, build ✓

### Lot BA : Plan 2D mobile et refonte du thème clair
- [x] BA1 Plan 2D mobile 390 px : modale plein écran, panneau latéral défilant (tous les champs et boutons atteignables), menu Affichage dans l’écran, exports PDF/PNG accessibles en bas, boutons de zoom portés à 34 px
- [x] BA2 Thème clair : variables `--mz-text` / `--mz-ok`, cartes de projet et pastilles d’état claires, `mz-eyebrow` lisible, rail et étapes du studio, panneau Calques ouvert, overlays de scène (cotes, aide, barre de vues, caméra, fiche de vol, toast)
- [x] BA3 Plan 2D clair : panneau latéral et champs clairs, fiche de plan sombre conservée avec jetons sombres locaux, notices et pastilles actives lisibles, accents or foncés sur fond clair
- [x] BA4 Print et portail client clairs : en-tête Print clair, accents `ph-accent` / `ph-opt`, états émeraude / rouge / ambre / bleu lisibles, fond radial clair, accueil client clair
- [x] BA5 Audit de contraste automatisé (ratio < 3) : 0 reste sur tableau de bord, studio + Calques, Plan 2D, Partager, modales Statistiques / Liens / Retours, Print et aperçu client ; 68 fichiers / 447 tests, 4 Playwright, build ✓

### Lot BB : ambiance Ciel de jour (HDRI procédural)
- [x] BB1 `src/space/scene/daySky.ts` : ciel équirectangulaire 1024 × 512 peint sur canevas (zénith bleu, horizon lumineux, sol brumeux, soleil doux, nuages hauts et bas repliés sur les bords, cirrus), texture CanvasTexture SRGB `EquirectangularReflectionMapping` mise en cache
- [x] BB2 Ambiance `day` dans `Ambience` / `AMBIENCE` (exposition 1,08, hémi 0,62, clé 2,3, fill 0,46, env 0,72) ; PMREM généré depuis le ciel pour les réflexions et l’éclairage ; rendu immédiat au changement d’ambiance
- [x] BB3 Sol extérieur éclairci en mode jour (`setDayGround` : 0xa8a294 au lieu de 0x17120c) pour un horizon infini cohérent ; teinte sombre restaurée pour studio / galerie / nuit
- [x] BB4 Interface : 4 ambiances dans Finitions (grille 2 colonnes, icône CloudSun, libellé « Ciel de jour »), commande palette « Ambiance Ciel de jour », validation du projet persisté, traductions EN (bouton, ambiance et 8 combinaisons de finitions)
- [x] BB5 Vérifications : 69 fichiers / 448 tests (dont `daySky.test.ts`), 4 scénarios Playwright, build ✓ ; captures navigateur Face et Perspective : ciel nuageux lumineux et sol clair, persistance après rechargement, aucune erreur console

### Lot BC : ciels HDRI réalistes (jour atmosphérique, nuit étoilée)
- [x] BC1 `src/space/scene/skies.ts` (remplace daySky.ts) : générateur de ciels équirectangulaires 1024 × 512 ; bruit fractal périodique en x pour une couture 360° invisible ; jour : dégradé atmosphérique bleu, nuages volumétriques multi-octaves (couverture variable, éclairage par décalage vers le soleil, ombres bleu-gris, cirrus), disque + halo solaire, brume d'horizon, sol clair
- [x] BC2 Nuit : dégradé bleu profond, voie lactée ondulée périodique avec veines sombres et cœur chaud, ~3200 étoiles de poussière galactique + 1900 étoiles de champ + 10 étoiles brillantes (magnitudes, halos et teintes variées), halo lunaire diffus, brume bleutée, sol nocturne
- [x] BC3 Ambiances : `AmbienceConfig` accepte les couleurs de lumières (`hemiSky`, `hemiGround`, `keyColor`, `fillColor`) ; nuit éclairée en bleu lunaire (clé 0xbcd2ff, fill 0x5f80b3, hémi bleu), exposition 1.0 ; jour avec lumière chaude et fill ciel ; `RoomModel.setAmbienceGround(ambience)` (studio sombre, jour clair, nuit bleutée) ; bascule jour/nuit avec PMREM dédié et libération des textures précédentes
- [x] BC4 Vérifications navigateur : vue Face jour (ciel bleu nuageux, sol clair) et nuit (ciel étoilé, lune, murs bleutés lisibles), bascules répétées sans erreur ; 69 fichiers / 449 tests, 4 scénarios Playwright, build ✓

## Commits

- `34ff8b5` modales Print accessibles, StrictMode Print, emissive, registre des aides d'édition
- `20d6f73` Print : nom du projet en vue client, en-tête, modales Atelier, tiroir inerte, projets vierges, textes
- `12749b1` Espace : focus des modales, masquage des aides dans les exports, toast, aide, champs 16 px
- `ff20af8` export image HD (formats et définitions)
- `d67109b` export vidéo MP4 image par image + transitions en arc (package `mp4-muxer` ajouté)
- `acf97ed` démo unique, modale vidéo simplifiée
- `9eaa9e3` titre d'onglet, favicon, tirets longs
- `e636ab1` PROJECT_OVERVIEW mis à jour

## Recette

- Ancien lien client Espace `s=4d62SWiXqCnMzKEm` rouvert à 390 px après la montée en gamme : version 2, commentaire, BAT, vues libellées à 44 px, accueil de première visite, dock complet, aucune erreur console.
- Ancien projet Print d'exemple : pages d'exemple conservées, livre rendu, en-tête avec nom complet.
- Deuxième passe nouvel utilisateur (stockage et IndexedDB vidés, 1440 et 390 px) : tableau de bord vide sans filtres, création Espace puis Print, « Habiller les murs » (15 panneaux), démo, ajout d'élément, Plan 2D (portes et panneaux), hub Présenter, modales image / lien / vidéo / Papiers / Partager / Commentaires (rôle, focus, Échap), export HD, renommage, recherche, duplication, suppression, aperçu client local avec accueil de première visite une seule fois, miniatures réelles ; aucune erreur console.
- Plein écran de la vue client : cible tactile portée à 44 px sur mobile (dernière cible sous 44 px mesurée).
