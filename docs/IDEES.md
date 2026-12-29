# Mockz : feuille de route et réserve d'idées

Plan ordonné des évolutions, tous niveaux. Les cases cochées sont livrées et vérifiées.
Les idées trouvées en cours de route sont notées en section 9. Rien ici n'est une promesse.

Dernière mise à jour : lot K (fin de la phase 1 : aimantation 3D, glisser-déposer, recherche enrichie, verrouiller/masquer/grouper, sélection par rectangle).

---

## Plan d'exécution (ordre retenu)

### Phase 1 : confort d'édition
- [x] 1.1 **Palette de commandes ⌘/Ctrl + K** : étapes, vues, vues enregistrées, ambiances, actions (annuler, rétablir, dupliquer, pivoter, enregistrer la vue, exporter image/vidéo, partager, bibliothèque, aide) et ajout direct des 36 éléments par nom ou synonyme.
- [x] 1.2 **Raccourcis clavier** : ⌘Z / ⇧⌘Z / ⌘Y, ⌘D, R, F, flèches (10 cm, Maj 50 cm), 1 à 4, ?, Échap, ⌘K ; aide clavier mise à jour.
- [x] 1.3 **Aligner et répartir la sélection** (2 éléments et plus) : Gauche / Centre / Droite en X, Avant / Milieu / Arrière en Z, répartition régulière en largeur (X) et profondeur (Z) dès 3 éléments.
- [x] 1.4 **Aimantation 3D** : grille de 25 cm, murs de l'enceinte (bord à moins de 14 cm), centre de l'espace, bord intérieur d'un cercle ; bouton aimant dans la barre (état mémorisé), appliqué au glissé et au dépôt depuis la bibliothèque (`src/space/snap.ts`, 5 tests).
- [x] 1.5 **Glisser-déposer depuis la bibliothèque vers la scène 3D** (élément posé sous le pointeur, aimanté si l'aimant est actif) ; le Plan 2D étant modal, son ajout direct est noté en idée (section 9).
- [x] 1.6 **Recherche enrichie** : puces de familles (Tout / Mobilier / Scène / Déco / Sol / Stand / ★ Favoris) combinables avec la recherche, étoile de favori sur chaque tuile (mémorisée), rangée « Récents » et bouton « ↺ Ajouter <dernier> » (`src/space/libraryPrefs.ts`).
- [x] 1.7 **Verrouiller / masquer, grouper / dégrouper** : boutons œil et cadenas par ligne dans « Éléments placés » (les éléments masqués sortent de la scène 3D, les verrouillés ne se déplacent plus et résistent à Suppr), groupes qui se sélectionnent et se déplacent ensemble (glisser un membre entraîne tout le groupe).
- [x] 1.8 **Sélection par rectangle en 3D** (Maj/Ctrl + glisser, rectangle dessiné, union avec la sélection ; un simple Maj + clic reste additif). « Sélectionner tout le même type » reste noté en idée.

### Phase 2 : Plan 2D et implantation
- [ ] 2.1 **Cotes et mesures** : longueurs de murs, distances de passage, largeur des allées, surface libre, densité (m² par personne, capacité).
- [ ] 2.2 **Zones nommées** (accueil, bar, scène, réserve) avec couleurs et surfaces.
- [ ] 2.3 **Flux de visite** fléché et **règles de sécurité** (issues, extincteurs, capacité).
- [ ] 2.4 **Répétition** en ligne ou en cercle, symétrie / miroir, rotation précise au degré.
- [ ] 2.5 **Import d'un plan existant en fond** (image calée par deux points).
- [ ] 2.6 **Export PDF du plan** (cartouche, échelle, légende) et SVG / DXF.
- [ ] 2.7 Alignement et répartition en 2D avec les mêmes boutons qu'en 3D.

### Phase 3 : modèles, marque et réutilisation
- [ ] 3.1 **Groupes et modèles d'aménagement** réutilisables d'un projet à l'autre.
- [ ] 3.2 **Charte de marque** : palette de couleurs appliquée d'un clic aux nouveaux éléments.
- [ ] 3.3 **Édition des visuels** : recadrage, rotation, fond transparent, contenir / couvrir, fond perdu.
- [ ] 3.4 **Historique de versions** nommées avec aperçu et restauration.
- [ ] 3.5 **Duplication entre projets** (objet, sélection ou scène entière).
- [ ] 3.6 **Calques** (mobilier, déco, sol, structure) avec visibilité et verrouillage, synchronisés avec le Plan 2D.

### Phase 4 : Print (livret 3D)
- [ ] 4.1 **Gabarits et modèles de pages** réutilisables.
- [ ] 4.2 **Pagination automatique**, sommaire, réorganisation au glisser-déposer.
- [ ] 4.3 **Images multiples par page**, recadrage intelligent, ajustements colorimétriques.
- [ ] 4.4 **Export PDF avec fond perdu et traits de coupe**, avertissement CMJN.
- [ ] 4.5 **Plan de montage** (imposition, pliage, façonnage) généré automatiquement.
- [ ] 4.6 **Vues 3D du livret en PNG** (couverture, double page ouverte, détail).
- [ ] 4.7 **Correcteur orthographique** et suggestions de textes.
- [ ] 4.8 **Historique des BAT** (qui a validé, quand, quelle version).

### Phase 5 : contenu (catalogue) — par lots
- [ ] 5.1 Mobilier et accueil : fauteuil, canapé, pouf, tabouret, table haute, table basse, comptoir d'angle, porte-brochures, portant, mannequin, caisse/TPE, frigo, vitrine réfrigérée, machine à café, fontaine à eau, corbeille, extincteur, escabeau, cloisons ajourées, cimaises.
- [ ] 5.2 Restauration et bar : comptoir bar, tireuse, chafing dish, bac à glace, présentoir à gâteaux, ardoise/menu, barbe à papa.
- [ ] 5.3 Scène et spectacle : praticable, escalier, truss + lyres, micro sur pied, table de mixage, rideau, fond de scène, boule à facettes, machine à fumée, projecteur de logo, écran de projection.
- [ ] 5.4 Extérieur et circulation : tonnelle, chapiteau, barrière Vauban, potelet, lampadaire urbain, haie, buisson, jardinière suspendue, platelage, gravier, dalles, bordure, fontaine, panneau de signalisation.
- [ ] 5.5 Végétal : bananier, bambou, olivier, ficus, cactus, graminées, mur végétal, plantes retombantes.
- [ ] 5.6 Figurants : fille/garçon, personne âgée, fauteuil roulant, couple, groupe, serveur, barman, agent de sécurité, animateur, photographe, hôtesse, poussette.
- [ ] 5.7 Déco murale et signalétique : cadres, néon en lettres, horloge, miroir, stickers muraux, chevalet, urne.
- [ ] 5.8 Jeux et animation : cornhole, Jenga géant, photobooth, borne d'arcade, table de ping-pong, roue de la chance.
- [ ] 5.9 Variantes des existants : arche ronde, panneau libre courbe, tapis imprimable, estrade ronde, gazon avec bordure, kakémono double face, comptoir courbe, table d'appoint.

### Phase 6 : partage, client et collaboration
- [ ] 6.1 **Lien client enrichi** : mot de passe, expiration, filigrane.
- [ ] 6.2 **Commentaires épinglés dans la 3D** avec capture automatique.
- [ ] 6.3 **Variantes A/B** avec vote et commentaires du client.
- [ ] 6.4 **Validation par étape** et récapitulatif PDF des retours.
- [ ] 6.5 **QR code** du lien client.
- [ ] 6.6 **Rôles** éditeur / lecteur / invité.
- [ ] 6.7 **Notifications** (webhook ou e-mail).
- [ ] 6.8 **Journal d'activité** du projet.

### Phase 7 : performance, technique, accessibilité
- [ ] 7.1 **Instancing / LOD** pour les foules (50 à 100 figurants, 300+ pavés).
- [ ] 7.2 **PWA hors-ligne** (service worker, synchro à la reconnexion).
- [ ] 7.3 **Compression et déduplication des assets**, purge guidée des visuels inutilisés.
- [ ] 7.4 **Mode économie** (ombres douces, résolution adaptée).
- [ ] 7.5 **Accessibilité complète** : navigation clavier de la scène, ARIA sur les objets, thème clair.
- [ ] 7.6 **Internationalisation** FR / EN.
- [ ] 7.7 **Tests de bout en bout** (Playwright) et captures de régression visuelle.
- [ ] 7.8 **Mesure produit sans coût** (auto-hébergée).

### Phase 8 : produit et modèle économique (sans coût fixe)
- [ ] 8.1 **Version gratuite finement limitée** (projets, export HD, filigrane discret).
- [ ] 8.2 **Packs de contenus premium** achetés à l'acte.
- [ ] 8.3 **Tableau de bord des liens clients** (visites, dernière ouverture, temps passé).

---

## 9. Idées notées en cours de route (lot J)

- **Palette** : commandes contextuelles « Tout désélectionner », « Étape suivante / précédente », « Retirer la sélection » (Suppr), « Cadrer la sélection » (F).
- **Palette** : garder la palette ouverte avec un modificateur (Maj + Entrée) pour enchaîner plusieurs ajouts ; récents en tête de liste ; compteur de résultats dans le champ.
- **Palette** : surligner la partie du libellé qui correspond à la recherche.
- **Alignement** : option « Aligner sur le dernier sélectionné » (objet de référence) ; répartition avec intervalles d'air égaux (bords) en plus des centres ; toast de confirmation (« 3 éléments alignés à gauche »).
- **Alignement** : proposer les mêmes boutons dans le Plan 2D (multi-sélection) et une barre compacte sur mobile.
- **Aimant 3D** : repère visuel discret quand l'accrochage est actif.
- **Bibliothèque** : « Derniers ajouts » en tête ; bouton « ajouter un autre du même type » sur la carte de sélection.
- **Recherche** : bouton « effacer » dans l'état vide et suggestion cliquable.
- **Aimant** : repère visuel au sol quand l'accrochage agit, accrochage aux bords des autres objets (aligner deux meubles), aimant partagé avec le Plan 2D.
- **Plan 2D** : mini-palette d'ajout dans la modale (le glisser depuis la bibliothèque n'est pas possible tant que le plan est ouvert en plein écran).
- **Récents / favoris** : réordonner les favoris, purger un récent, favoris par famille.
- **Verrou / masquer** : cadenas et œil visibles sur l'élément en 3D, verrouiller tout un type ou une famille, masquer aussi dans le Plan 2D (option).
- **Groupes** : nommer un groupe, le déplacer en 2D, le supprimer en gardant ses éléments.
- **Rectangle** : soustraire avec Alt, prendre en compte les éléments dont le centre est hors rectangle mais la surface dedans.
- **Glisser-déposer** : aperçu fantôme sous le curseur pendant le glissé ; dépôt hors enceinte borné proprement (déjà borné au clamp).

---

## Notes de mise en œuvre (pour référence)

- La palette (`src/space/components/CommandPalette.tsx`) reçoit une liste de commandes construite dans `SpaceStudio` ; elle filtre avec `normalizeSearch` (accents, casse, pluriel) sur libellé, groupe, description et mots-clés.
- `freeSpot` vit dans `src/space/geometry/placement.ts` et sert désormais à la bibliothèque **et** à la palette (même logique de pose, même positionnement du tapis à l'entrée).
- L'alignement est purement calculé dans `src/space/align.ts` (aucune dépendance à React), testé dans `tests/align.test.ts`.
- L'aide clavier (?) liste ⌘K ; les raccourcis existants sont inchangés.
- Contrôles navigateur du lot J : 56 commandes sur 5 groupes, filtre « plante » → 2 résultats, Entrée ajoute, « vue haut », « ambiance nuit » (enregistrée), Échap, 3 bancs ajoutés par la palette, sélection 3 éléments au Maj + clic, Centre → x = -0,8, Avant → z = 0, Répartir en X → -0,8 / 0,4 / 1,6 ; audits 1440 et 390 : 0 débordement (palette 560 × 640 et 350 × 600).
