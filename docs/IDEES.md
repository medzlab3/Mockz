# Mockz : feuille de route et réserve d'idées

Plan ordonné des évolutions, tous niveaux. Les cases cochées sont livrées et vérifiées.
Les idées trouvées en cours de route sont notées en section 9. Rien ici n'est une promesse.

Dernière mise à jour : phase 12 terminée (⌘S enregistre une version, ⌘⇧V colle la sélection, V compare à la dernière version avec carte d’écart ; sauvegarde automatique créée avant chaque restauration ou import ; section Réglages avec espace occupé et purges — versions orphelines, presse-papiers orphelin, modèles inutilisés ; notes d’usage affichées une seule fois à l’ouverture de Calques, Charte, Réutiliser et Versions ; aide clavier mise à jour).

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
- [x] 2.1 **Cotes et mesures** : cotes des murs dessinées autour du plan (bascule « Cotes »), longueurs dans le volet, surface totale, surface libre, taux d'occupation, capacité debout (1,5 m²/pers.), effectif, surface par personne, passage le plus étroit (≥ 0,45 m), recul au mur, dégagement devant chaque entrée (`src/space/geometry/planMetrics.ts`, 9 tests).
- [x] 2.2 **Zones nommées** : six modèles (Accueil, Bar, Scène, Réserve, Boutique, Atelier), nom éditable, 8 couleurs, largeur/profondeur, surface affichée sur le plan et dans la liste, déplacement au glissé dans le plan (grille 0,25 m), flèches et Suppr ; bascule « Zones » (`src/space/planData.ts`, 6 tests).
- [x] 2.3 **Flux de visite** : étapes du parcours POV numérotées et fléchées sur le plan (bascule « Flux »), longueur du parcours et liste des étapes ; **sécurité** : repères Extincteur / Poste de secours / Issue de secours à glisser sur le plan et 6 contrôles indicatifs (effectif, issues et largeur requise, dégagement des entrées, passage le plus étroit, extincteurs conseillés 1 / 200 m², poste de secours) avec pastilles OK / à vérifier / alerte (`src/space/planSafety.ts`, 6 tests).
- [x] 2.4 **Répétition de la sélection** : en ligne (pas X et Z), en cercle (centre de l'espace ou de la sélection, rayon, départ, orientation conservée ou vers le centre), miroir gauche/droite et avant/arrière par rapport au centre de l'espace ; angle saisi au degré dans le champ Angle et pas de 15° conservé (`src/space/repeat.ts`, 6 tests).
- [x] 2.5 **Fond de plan** : import d'une image (réduite à 1600 px pour le stockage), placement centré dans l'espace, largeur/X/Z/rotation/opacité, recentrage, et **calage par deux points** (cliquer A et B sur le plan, saisir la distance réelle, l'image est mise à l'échelle en gardant A fixe ; Échap annule) (`src/space/planBackground.ts`, 5 tests).
- [x] 2.6 **Export du plan** : PDF A4 paysage (cartouche projet/client/surface/capacité/effectif/échelle/date, cotes, zones, légende, échelle graphique, note sécurité, rendu 300 dpi via un écrivain PDF 1.4 minimal), SVG vectoriel A3 paysage, DXF R12 en millimètres réels avec calques (murs, portes, zones, panneaux, mobilier, sécurité, flux, cotes, titres) (`src/space/planExport.ts`, `src/space/pdfWriter.ts`, 8 tests).
- [x] 2.7 **Alignement et répartition en 2D** : mêmes règles que la 3D (Gauche / Centre / Droite, Avant / Milieu / Arrière, En largeur X / En profondeur Z dès 3 éléments) dans le volet du plan, avec icônes ; calcul partagé `src/space/align.ts`.

### Phase 3 : modèles, marque et réutilisation
- [x] 3.1 **Modèles d'aménagement réutilisables** : extraction de la sélection (meubles, panneaux libres, zones) en coordonnées relatives au centre avec encombrement, enregistrement local (40 max, nom éditable), insertion au centre de la pièce courante bornée à l'enceinte, suppression (`src/space/templates.ts`, 5 tests).
- [x] 3.2 **Charte de marque** : palette à quatre rôles (Principale, Secondaire, Fond, Accent), application à la sélection ou à tout l'espace (couleur + accent des meubles), option « teinter automatiquement les nouveaux éléments » branchée sur la bibliothèque, la palette ⌘K, le dépôt 3D et la grille du Plan 2D, compteur d'éléments aux couleurs de la charte (`src/space/brand.ts`, 3 tests).
- [x] 3.3 **Édition des visuels** : contenir / couvrir / remplir, fond perdu (couvrir + 12 %), zoom 50–300 %, cadrage horizontal et vertical ±50 %, rotation ±180°, transparence Impression / Découpe, « Réinitialiser » ; composant `VisualAdjust` partagé par les panneaux muraux et les panneaux libres (faces intérieure et extérieure), textures 3D recadrées et rotatées (`src/space/visualTransform.ts`, 4 tests).
- [x] 3.4 **Historique de versions nommées** : nom, aperçu miniature 3D en JPEG (320 px, repli sans aperçu si quota), date lisible, 12 versions par projet, restauration avec confirmation qui conserve l'identifiant et le lien de partage, renommage, suppression (`src/space/versions.ts`, `versionPreview.ts`, 5 tests).
- [x] 3.5 **Duplication entre projets** : copier la sélection multi-types avec ses métadonnées d'assets, coller dans un autre projet (centré dans l'espace, borné, assets fusionnés sans doublon, 200 éléments max), vider le presse-papiers (`src/space/clipboard.ts`, 4 tests) ; scène entière et collage à l'emplacement du clic en phase 11.
- [x] 3.6 **Calques** (Mobilier, Scène, Déco, Sol, Stand) : visibilité et verrouillage par calque, compteurs, fusion avec les drapeaux des éléments ; synchronisés avec le Plan 2D (rendu, marquee, mesures, export PDF / SVG / DXF) et la 3D (glissé, flèches, Suppr) (`src/space/layers.ts`, 7 tests).

### Phase 4 : Print (livret 3D)
- [x] 4.1 **Gabarits et modèles de pages réutilisables** : 7 modèles intégrés aux dimensions réelles des formats (couverture, ouverture de section, texte courant, citation, galerie 1 à 4 images, contact, sommaire automatique), accent, fonds clair / sombre / kraft, aperçu en direct et modèles personnalisés enregistrés localement (24 max) dans la modale « Modèles de pages » (`src/print/pageTemplates.ts`, 7 tests).
- [x] 4.2 **Pagination automatique, sommaire et réorganisation** : titre de page éditable et sommaire automatique régénéré à chaque titre, ordre ou format (`updateSummaryPages` stable), réorganisation au glisser et à la montée / descente, ±4 pages et suppression par lots qui conservent titre, modèle et visuels (`renumberPageSlots`), badges « n img. » et « Modèle ».
- [x] 4.3 **Visuels multiples par page, recadrage intelligent, retouches** : 1 à 4 images par page réparties en grille automatique, remplir / ajuster, zoom 1–3, cadrage ±50 %, rotation ±180°, luminosité / contraste / saturation, point focal par énergie de luminance et recentrage, composition canvas utilisée par la 3D et les exports (`src/print/pageImages.ts`, `pageRenderer.ts`, `PageDesignModal.tsx`, 8 tests).
- [x] 4.4 **Export PDF prêt à imprimer** : une page par volet à 150 dpi, fond perdu 0 / 3 / 5 mm (œuvre étendue), traits de coupe aux quatre angles, mention de marge « P. x · RVB (non CMJN) · fond perdu n mm », écrivain PDF 1.4 multi-pages avec xref exacte (`src/print/printExporters.ts`, `pdfPages.ts`, 4 tests) et avertissement CMJN explicite dans la modale.
- [x] 4.5 **Plan de montage automatique** : imposition piqûre à cheval (recto / verso par feuille, chaque page exactement une fois), planche A4 portrait par feuille avec aperçus des pages imposées, pli central, repères de coupe, consignes de retournement et de façonnage (pliage, agrafage 2 points, rognage 2 mm) (`src/print/imposition.ts`, 5 tests).
- [x] 4.6 **Vues 3D du livret en PNG** : vue actuelle, couverture, double page ouverte et détail capturées depuis la modale Exporter (caméra et ouverture placées automatiquement puis restaurées, `zoomBy` sur ThreeCanvas), aperçu et téléchargement individuel.
- [x] 4.7 **Correcteur orthographique et suggestions de textes** : fautes courantes (dictionnaire d’environ 80 mots, accents), répétitions, espaces multiples, ponctuation française, majuscules, correction en un clic ou « Tout corriger » (passes en chaîne) et phrases types pour commentaires et remarques BAT (`src/print/spellcheck.ts`, `ProofreadBar.tsx`, 5 tests).
- [x] 4.8 **Historique des BAT** : chaque validation enregistre une version (révision), sa date, son signataire et l’empreinte de la maquette validée ; liste dans la modale, alerte « BAT dépassé » quand les pages changent, re-validation en un clic ; stockage local, cloud, bundles et suppression (`src/print/batHistory.ts`, 5 tests).

### Phase 5 : contenu (catalogue) — par lots
- [x] 5.1 **Mobilier et accueil** : 21 éléments — fauteuil, canapé, pouf, tabouret, table haute, table basse, table d'appoint, comptoir d'angle, porte-brochures, portant à vêtements, mannequin, caisse & TPE, frigo, vitrine réfrigérée, machine à café, fontaine à eau, corbeille, extincteur, escabeau, cloison ajourée, cimaise. Chacun a ses volumes procéduraux (`src/space/scene/catalog.ts`), ses dimensions par défaut et ses bornes (`src/space/catalogSpecs.ts`), son icône, ses synonymes de recherche et son libellé court de plan.
- [x] 5.2 **Restauration et bar** : comptoir bar, tireuse à bière, chafing dish, bac à glace, présentoir à gâteaux sur pied, ardoise menu sur chevalet, chariot barbe à papa.
- [x] 5.3 **Scène et spectacle** : praticable modulaire, escalier trois marches, truss avec lyres suspendues, micro sur pied, table de mixage, rideau à plis, fond de scène à cadre, boule à facettes, machine à fumée, projecteur de logo, écran de projection sur trépied, tonnelle et chapiteau.
- [x] 5.4 **Extérieur et circulation** : barrière Vauban, potelet à bande réfléchissante, lampadaire urbain, haie taillée, buisson, jardinière suspendue, platelage à lames, gravier, dalles décalées, bordure, fontaine à bassin et panneau de signalisation. Platelage, gravier, dalles et bordure sont traités comme revêtements au sol (hors surface occupée et hors contrôle des passages).
- [x] 5.5 **Végétal** : bananier, bambou, olivier, ficus, cactus avec fleur, graminées en bac, mur végétal et plantes retombantes sur présentoir.
- [x] 5.6 **Figurants** : 12 nouveaux rôles — fille, garçon, personne âgée à la canne, fauteuil roulant, serveur au plateau, barman au shaker, agent de sécurité en gilet, hôtesse à la tablette, photographe, poussette, couple et groupe de trois ; grille de 16 silhouettes dans les options, tailles réelles conservées, effectif du plan pondéré (couple 2 personnes, groupe 3, poussette 0).
- [x] 5.7 **Déco murale et signalétique** : cadres sur tablette, néon en lettres lumineux avec texte éditable, horloge sur pied, miroir en arche, stickers muraux, chevalet et urne sur piédestal.
- [x] 5.8 **Jeux et animation** : cornhole, Jenga géant, photobooth à rideaux et ring light, borne d'arcade, table de ping-pong et roue de la chance.
- [x] 5.9 **Variantes des existants** : estrade ronde (`stageShape`), comptoir courbe (`counterShape`), gazon avec bordure contrastée (`grassBorder`), kakémono double face lisible (texture du verso retournée, `kakemonoDouble`), tapis imprimable (visuel à plat dans la bordure), néon texte éditable, arche romane renommée « Romane (arche ronde) », panneau libre courbe déjà couvert par les formes de panneaux.
- [x] Vérifié : `src/tests/catalogPhase5.test.ts` (8 tests : ordre, specs, mots-clés, libellés courts, limites et défauts dans les bornes, options initiales, rôles, comptage des personnes, recherche par synonymes) ; 44 fichiers / 311 tests verts ; navigateur : les 74 nouveaux éléments ajoutés un par un sans erreur console, options et rôles enregistrés, recherche (« barbe a papa » → 1, « serveur » → 1, « arche ronde » → 2, « tapis imprimable » → 1), Plan 2D avec les nouveaux libellés, audit 390 px du volet Options : 0 débordement.

### Phase 6 : partage, client et collaboration
- [x] 6.1 **Lien client enrichi** : options du lien stockées avec le projet et publiées dans le document de partage — rôle, mot de passe (empreinte salée `mz1:` jamais en clair), date d’expiration, filigrane texte répété en diagonale sur la vue client ; portail client : écran « Ce lien a expiré », écran « Espace protégé » avec vérification et session débloquée ; `src/space/shareLink.ts` (6 tests).
- [x] 6.2 **Commentaires épinglés avec capture automatique** : chaque commentaire épinglé sur un panneau joint une capture JPEG 480 px de la vue 3D (`exportImage`), affichée dans le panneau de commentaires côté client et dans les retours côté studio ; le commentaire mémorise la variante affichée.
- [x] 6.3 **Variantes A/B/C avec vote** : jusqu’à 3 variantes enregistrées depuis le brouillon (A, B, C), appliquées au brouillon ou retirées, publiées avec le lien ; le client bascule entre version publiée et variantes, vote pour une variante (un vote par auteur, remplaçable) et commente chaque variante ; comptage des votes côté studio (`src/space/variants.ts`, 5 tests).
- [x] 6.4 **Validation par étape et récapitulatif PDF** : 4 étapes (Espace et entrées, Habillage des murs, Aménagement, Présentation) validables avec nom et horodatage ; PDF A4 multipage des retours dessiné sur canvas (résumé, BAT, étapes, votes, commentaires numérotés avec réponses, captures, variantes) téléchargé en `retours-<projet>-<date>.pdf` (`src/space/feedbackReport.ts`, 4 tests).
- [x] 6.5 **QR code du lien** : QR généré localement (paquet `qrcode`), affiché dans la modale Partager et téléchargeable en PNG (`src/space/shareQr.ts`, 2 tests).
- [x] 6.6 **Rôles éditeur / lecteur / invité** : permissions par rôle (lecteur : consultation seule et filigrane automatique au nom du projet ; invité : commentaires, votes, validations et BAT ; éditeur : comme l’invité plus « Copie éditable » téléchargée en bundle `.json` importable dans le studio) ; boutons de la vue client masqués selon le rôle.
- [x] 6.7 **Notifications** : webhook POST JSON envoyé sans bloquer la vue client (commentaire, vote, validation, BAT ; délai 4 s max, échec silencieux) et lien e-mail pré-rempli « Prévenir par e-mail » dans les retours ; URL et e-mail validés (`src/space/notify.ts`, 4 tests).
- [x] 6.8 **Journal d’activité** : événements locaux (publication, options du lien, variantes, QR, récapitulatif) fusionnés avec les événements déduits des retours (commentaires, réponses, votes, validations, BAT), dédupliqués et plafonnés à 200, affichés dans la modale Partager (`src/space/activity.ts`, 3 tests).
- [x] Vérifié : 50 fichiers / 335 tests verts ; navigateur : options enregistrées dans le projet (`watermark`, rôle), deux variantes créées et listées, journal alimenté, aperçu local avec filigrane « CONFIDENTIEL P6 » et barre de variantes (bascule « B · Variante B » → toast « Variante B affichée »), récapitulatif PDF généré `retours-phase-6-2026-12-29.pdf` (1 page, 93 546 oct), 0 erreur console.

### Phase 7 : performance, technique, accessibilité
- [x] 7.1 **Instancing** : pavés (un lot instancié par teinte) et graviers (un lot par matière) regroupés en `InstancedMesh` via `src/space/scene/instancing.ts` — 3 tests `instancing.test.ts`.
- [x] 7.1b **LOD des foules** : chaque figurant est enveloppé dans un `THREE.LOD` à trois niveaux — complet de près (0 m), silhouette allégée de quatre maillages à 9 m, masqué au-delà de 42 m (`src/space/scene/lod.ts`, intégré à `SceneBuilder.buildFurnitureItems`) — 3 tests dans `performance.test.ts`.
- [x] 7.2 **PWA hors-ligne** : service worker `public/sw.js` (pré-cache de l’app, navigation réseau puis repli cache, ressources locales en cache d’abord, API jamais mises en cache), manifeste, icône, enregistrement en production ; bandeau hors-ligne et resynchronisation automatique au retour de la connexion (`src/utils/offline.ts`) — 3 tests `offline.test.ts`.
- [x] 7.3 **Entretien des visuels** : compression et déduplication déjà appliquées à l’import (normalisation et hachage du contenu) ; comptage réel de toutes les références (panneaux, portes, annexes, stands, panneaux libres, meubles, piliers), visuels inutilisés et poids, détection des doublons par contenu ou métadonnées, purge guidée avec confirmation et fusion des doublons qui réoriente toutes les références (`src/space/assetsMaintenance.ts`, `AssetsPanel`) — 4 tests `assetsMaintenance.test.ts`.
- [x] 7.4 **Mode économie** : bascule dans la barre du studio (mémorisée), pixel ratio plafonné à 1 et ombres basiques au lieu de PCF douces (`src/space/performance.ts`, `SpaceCanvas`) — 2 tests dans `performance.test.ts`.
- [x] 7.5 **Accessibilité** : scène 3D focusable au clavier (flèches pour orbiter, + et − pour zoomer, anneau de focus), rôle `application`, résumé vocal de la scène et annonce de sélection en `aria-live`, libellés ARIA ; **thème clair** complet (bascule dans le tableau de bord, le studio Espace et l’en-tête Print, variables `--mz-*` et 98 règles de surcharge dans `src/styles/light-theme.css`, préférence mémorisée) — 1 test dans `performance.test.ts`.
- [x] 7.6 **Internationalisation FR / EN (portail client)** : sélecteur de langue dans la vue client (mémoire, paramètre `lang=en`), dictionnaire FR → EN et helper `tr()` avec variables (`src/i18n.ts`) — 4 tests `i18n.test.ts` ; en-tête, écrans lien expiré / mot de passe, barre de vues, accueil de première visite, variantes, validation par étape, compositeur, commentaires et BAT traduits.
- [ ] 7.6b **Traduction complète du studio** (Espace et Print) : mêmes mécanismes à étendre aux panneaux d’édition, modales d’export et tableaux de bord.
- [x] 7.7 **Tests de bout en bout et régression visuelle** : Playwright (Chrome installé, serveur de dev dédié) — 3 scénarios `e2e/mockz.spec.ts` (tableau de bord thème sombre / clair / statistiques, ajout d’un fauteuil + échange des couleurs + mode économie, modale Partager avec options, variantes et journal) et captures de référence (`e2e/__screenshots__/`) ; scripts `npm run test:e2e` et `test:e2e:update`.
- [x] 7.8 **Mesure produit sans coût** : compteurs anonymes locaux par événement (ouvertures Espace / Print, liens publiés…), réglages d’activation, collecteur auto-hébergé facultatif en POST JSON groupé et modale « Statistiques d’usage » dans le tableau de bord (`src/utils/productMetrics.ts`) — 4 tests `productMetrics.test.ts`.
- [x] 7.9 **Parcours POV à l’extérieur** : points hors de la pièce et départ dehors (marge 2,5 à 8 m, plan élargi) — 5 tests `tourExterior.test.ts`.
- [x] 7.10 **Couleurs compactes et échange** : trois cercles sans texte, principale et secondaire sur une ligne avec bouton d’échange.

### Phase 8 : produit et modèle économique
- [x] 8.1 **Version gratuite finement limitée** : 3 projets (Espace + Print) en gratuit, création bloquée au-delà avec invite vers Offre et packs ; exports image limités au Full HD (1920 px) avec filigrane discret « Mockz » apposé sur le rendu ; vidéo limitée au 1080p. Pro : projets illimités, images jusqu’en 4K sans filigrane, vidéo 2K. Code de déblocage vérifié localement, sans serveur ni abonnement (`src/utils/plan.ts`, `src/utils/watermark.ts`, modale `PlanModal`, garde-fous dans le tableau de bord et les modales d’export ; codes générés par `npm run code:unlock -- PRO` ou `-- FOOD`, etc.) — 3 tests `plan.test.ts`.
- [x] 8.2 **Packs de contenus premium achetés à l’acte** : six familles de spécialité (Restauration & bar 7, Scène & spectacle 11, Extérieur & circulation 14, Végétal 8, Déco murale 7, Jeux & animation 6 = 53 éléments) ; le mobilier, l’accueil et les panneaux restent gratuits. Les éléments verrouillés restent visibles dans la bibliothèque avec un badge « Pack » et une explication au clic ; ajout par palette et dépôt 3D également protégés ; un code de pack débloque sa famille, Pro débloque tout (`src/space/contentPacks.ts`) — 2 tests `contentPacks.test.ts`.
- [x] 8.3 **Tableau de bord des liens clients** : chaque ouverture d’un lien publié crée une visite (date, appareil, durée cumulée tenue à jour toutes les 15 s et à la fermeture) enregistrée dans le partage ; résumé des visites dans les retours de la modale Partager ; modale « Liens clients » du tableau de bord listant les liens publiés avec visites, dernière ouverture, temps total et moyen, commentaires et état du BAT (`src/space/shareStats.ts`, `ClientLinksModal`, `updateShareVisits`) — 3 tests `shareStats.test.ts`.
- [x] 8.4 **Correction LOD** : la silhouette allégée des figurants mesurait 36 à 42 fois la taille humaine (cylindres `h * 36` au lieu de `h * 0.36`) ; échelle rétablie et hauteur bornée par test.

### Phase 9 : finitions de la palette, de la bibliothèque et de l'alignement
- [x] 9.1 **Palette** : commandes contextuelles « Tout désélectionner », « Retirer la sélection » (Suppr), « Cadrer la sélection » (F), « Étape suivante / précédente » ; Maj + Entrée exécute sans fermer la palette ; commandes récentes en tête (six mémorisées) ; compteur de résultats dans le champ ; surlignage des termes trouvés, insensible à la casse et aux accents (`src/space/palette.ts`, `CommandPalette`, commandes de `SpaceStudio`) — 2 tests.
- [x] 9.2 **Alignement** : bouton de référence « Ensemble / Dernier sélectionné » ; répartition au choix « Centres / Air égal (bords) » ; message de confirmation en `role=status` ; barre compacte conservée en grille (`src/space/align.ts`, `ElementsPanel`) — 2 tests.
- [x] 9.3 **Aimant** : accrochage aux centres, bords et contacts des autres objets (`snapToNeighbors`), combinaison avec la grille / les murs, et repère visuel fin au sol pendant le glissé (traits projetés à l’écran, `.mz-snap-guide`) — 2 tests.
- [x] 9.3b **Aimant dans le Plan 2D** : le Plan 2D utilise `snapToNeighbors` (centres, bords, contacts des autres éléments) en complément des repères murs / centres, avec les mêmes guides.
- [x] 9.4 **Bibliothèque** : « Ajouter un autre {élément} » sur la sélection ; récents en tête avec bouton « Effacer » et croix par récent ; suggestions cliquables dans l’état vide ; famille Favoris triée selon l’ordre des favoris, avec flèches ↑ ↓ pour les réordonner (`src/space/libraryOrder.ts`) — 2 tests.
- [x] 9.5 **Groupes** : nom de groupe éditable (stocké dans `project.groupMeta`), verrouillage (déplacement et retrait bloqués), dissolution qui conserve les éléments en place ; nom et verrou testés (`src/space/groups.ts`) — 2 tests.
- [x] 9.5b **Déplacement d’un groupe en 2D** : cliquer un élément groupé sélectionne tout le groupe et le déplace d’un bloc ; un groupe verrouillé refuse le déplacement.
- [x] 9.6 **Sélection par rectangle** : soustraction avec Alt, et prise en compte des éléments dont un coin de l’emprise entre dans le rectangle même si le centre reste dehors (`src/space/marquee.ts`, `SpaceCanvas`, `SpaceStudio`) — 2 tests.
- [x] 9.7 **Glisser-déposer** : fantôme sous le curseur pendant le glissé depuis la bibliothèque ; dépôt hors enceinte ramené proprement à l’intérieur (`clampToVenue`), cercle compris — 2 tests.

### Phase 10 : Plan 2D, cotes et sécurité (suite)
- [x] 10.1 **Mini-palette d’ajout dans le Plan 2D** : section « Ajout rapide » (liste des éléments + « Ajouter au centre ») sans quitter le Plan 2D.
- [x] 10.2 **Zones (partiel)** : rotation des zones (bouton ↻ et rendu SVG/planche), aimant de bord sur les murs et le centre (`snapZoneToRoom`), zones déjà importables d’un modèle (extractTemplate / instantiateTemplate).
- [ ] 10.2b **Zones en 3D** : marquage au sol coloré des zones dans la scène 3D.
- [x] 10.3 **Cotes** : cote entre deux éléments sélectionnés (écart, entraxe, diagonale) et unité m / cm / ft mémorisée (`src/space/planDimensions.ts`) — 2 tests.
- [x] 10.4 **Sécurité (partiel)** : ratio m²/personne réglable de 0,5 à 2 (recalcul de la capacité partout via `computePlanMetrics`), capacité debout / assises affichée, export de la fiche sécurité en CSV (`safetySheetCsv`) — 2 tests.
- [ ] 10.4b **Enseigne « Sortie » 3D** au-dessus des issues repérées.
- [x] 10.5 **Flux (partiel)** : ajout d’une étape au centre et retrait d’une étape dans le Plan 2D, alerte quand un segment traverse un meuble ou un panneau libre (`src/space/planFlow.ts`) — 2 tests.
- [x] 10.5b **Glisser les étapes** directement sur le plan (poignée d’étape déplaçable, position bornée à l’enceinte, `Étape déplacée`).
- [x] 10.6 **Répétition** : grille N × M depuis la sélection (bords bornés à l’enceinte, copies hors enceinte écartées), derniers réglages mémorisés (`repeatGrid`, `repeatWithinBounds`, préférences) — 2 tests.
- [x] 10.7 **Fond de plan** : import PDF (première page rendue via pdfjs-dist), calage avec rotation automatique A→B à l’horizontale (`calibrateBackgroundAligned`), image stockée hors brouillon (clé locale par projet, le brouillon et la synchro ne portent plus l’image), inclusion optionnelle du fond dans l’export (case à cocher, image dans le SVG/PNG/PDF) — 2 tests.
- [x] 10.8 **Export du plan** : export PNG (`svgToPngBlob`), note « échelle exacte à 100 % » (A3 paysage 420 × 297 mm), couleurs réelles des éléments sur la planche (`planColor`) et logo client au cartouche (image chargée dans l’export, stockée dans `brand.logoDataUrl`).
- [x] 10.9 **Plan 2D mobile** : Cotes / Flux / Zones regroupés dans un menu « Affichage » sous 640 px (CSS dédié).
- [x] 10.10 **Performances** : seuls les obstacles proches (rayon 3 m) sont pris en compte pendant les glissés (`nearbyObstacles`) — 1 test.

### Phase 11 : modèles, marque, visuels et calques (suite de la phase 3)
- [x] 11.1 **Modèles** : méta (parcours, ambiance, vues) jointe au modèle et appliquée à l'insertion, vignette SVG dans la liste, renommage, export/import JSON — 2 tests, câblé dans `ElementsPanel`.
- [x] 11.2 **Charte** : logo et polices dans la charte avec interface (choix/retrait du logo, polices titres/textes), contrôles de contraste WCAG AA/AAA affichés, application de la palette, palette par vue (`brandForView`) — 2 tests.
- [ ] 11.2b **Panneaux libres** : teinte de la structure des panneaux libres par la palette (la palette s'applique déjà aux kakémonos, bandeaux et mobilier).
- [x] 11.3 **Visuels** : aperçu recadrable dans `VisualAdjust` (glisser pour cadrer, poignée de zoom, molette), reprise du cadrage de l'autre face (panneaux libres et panneaux muraux), fond perdu libre 0–15 %, détourage alpha automatique (`trimAlphaBounds`, `boundsToVisualFrame`, `cutoutFrameFromDataUrl`) — 2 tests.
- [x] 11.4 **Versions** : verrouiller/déverrouiller, comparer au projet actuel (écart avant/après), exporter et importer un fichier `.mockz`, assets du projet courant conservés à la restauration — 3 tests, câblé dans `ElementsPanel`.
- [x] 11.5 **Calques** : boutons Tout afficher / Tout verrouiller / Tout déverrouiller, renommage (✎) et réordonnancement (↑ ↓), option « Masquer les figurants à l'export d'image » appliquée à l'export (`furnitureForExport` + rendu sans figurants) — 1 test.
- [ ] 11.5b **Calque libre** : créer un calque personnalisé et y ranger des éléments ; masquage des figurants aussi pour l'export vidéo.
- [x] 11.6 **Duplication de scène** : bouton « Copier toute la scène » dans Réutiliser, commandes palette « Copier toute la scène » et « Coller la scène … » avec barre d'aperçu (nom, nombre, encombrement) et confirmation avant collage au centre — 1 test.
- [ ] 11.6b **Collage à l'emplacement du clic** : choisir le point de dépôt dans la scène 3D ou le Plan 2D.

### Phase 12 : robustesse et finitions
- [x] 12.1 **Raccourcis** : ⌘S (ou Ctrl+S) enregistre aussitôt une version nommée automatiquement et rafraîchit la liste des versions ; ⌘⇧V colle la sélection copiée dans l’espace ; V ouvre / ferme la carte de comparaison avec la dernière version (mobilier, panneaux libres, zones, panneaux muraux : ajouts / retraits / modifications) ; aide clavier mise à jour avec ces trois raccourcis.
- [x] 12.2 **Version automatique** : une sauvegarde « Sauvegarde · avant restauration … » est créée avant chaque restauration de version, et « avant import .mockz » avant chaque import ; les sauvegardes automatiques sont marquées `auto` dans la liste et évincées en priorité quand le quota de 12 versions est atteint (`saveBackupVersion`) — 2 tests.
- [x] 12.3 **Purge** : section Réglages dans le panneau Éléments — espace occupé par les données Mockz (octets, clés) ; purge des versions orphelines des projets disparus (`purgeOrphanVersions`), du presse-papiers orphelin (vide, illisible ou plus vieux que 7 jours, `purgeOrphanClipboard`) et des modèles inutilisés (jamais utilisés depuis 7 jours ou inactifs depuis 60 jours, suivi via `touchTemplateUsage`) — 3 tests.
- [x] 12.4 **Note d’usage** : encart discret affiché une seule fois à la première ouverture de Calques, Charte, Réutiliser et Versions (mémorisé par section, refermable) — 1 test.

### Phase 13 : Print, suite (idées notées en cours de route de la phase 4)
- [ ] 13.1 **Modèles de pages** : familles typographiques (polices, graisses, couleurs de texte), aperçu avec les vrais titres du livret, duplication d’un modèle, import / export de modèles en fichier JSON, page maître (charte) appliquée aux nouveaux modèles.
- [ ] 13.2 **Gabarits de document** : presets format + nombre de pages + papiers + finitions + ambiance, appliqués en un clic.
- [ ] 13.3 **Design de page** : recadrage à la souris sur l’aperçu (poignées), formes de cadre (cercle, coins arrondis), masques, glisser-déposer une image sur la page, copier les réglages d’un visuel à l’autre, remplacer une image sans perdre ses réglages.
- [ ] 13.4 **Sommaire** : mise en page sur deux colonnes, entrées manuelles, sous-titres, numérotation romane des préliminaires, renvoi vers la page (lien cliquable dans la vue client).
- [ ] 13.5 **Export** : profils colorimétriques (ICC RVB / CMJN), aide à la conversion CMJN, fond perdu réglable par bord, export PNG / JPEG page par page, filigrane BAT, QR code de vérification sur le BAT.
- [ ] 13.6 **Plan de montage** : variante 4 pages par feuille (A4 → A6), cotes de pliage et d’agrafage, feuille de calage pour massicot, export DXF.
- [ ] 13.7 **BAT** : signature manuscrite (dessin), envoi e-mail / notification, comparaison des versions BAT (pages modifiées), verrouillage d’une version validée, export PDF du certificat.
- [ ] 13.8 **Correcteur** : dictionnaire personnalisé, langue anglaise, grammaire, soulignement au fil de la frappe, conversion d’une remarque en commentaire.
- [ ] 13.9 **Vues 3D** : séquence animée de feuilletage (MP4 / GIF), vue éclatée du pliage, capture avec fond transparent.
- [ ] 13.10 **Performance** : mise en cache des textures composées et des aperçus de pages, génération du PDF par lots avec annulation.

### Phase 14 : catalogue, suite (idées notées en cours de route de la phase 5)
- [ ] 14.1 **Bibliothèque** : filtres par sous-famille (assise, tables, bar, scène, végétal, jeux), tri par taille ou par date, compteur par famille et vignettes 3D réelles des éléments.
- [ ] 14.2 **Dimensions prédéfinies** : presets par élément (table haute 60 / 80 / 110 cm, tonnelle 3 × 3 ou 4 × 4, chapiteau 5 × 5 ou 8 × 8) et alerte hors norme.
- [ ] 14.3 **Couleurs par partie** : pot / feuillage, plateau / piètement, toile / armature, en plus des couleurs principale et accent.
- [ ] 14.4 **Assises composées** : ajouter plusieurs chaises autour d'une table ou des tabourets le long d'un comptoir en un clic.
- [ ] 14.5 **Figurants** : positions assise ou debout, groupes de 4 à 6, fauteuil roulant avec accompagnant, orientation vers un point (scène, comptoir).
- [ ] 14.6 **Éclairage** : intensité réglable du néon, du lampadaire, du projecteur de logo et de l'écran rétroéclairé, halo au sol, visibilité en ambiance Nuit.
- [ ] 14.7 **Visuels** : logo ou image sur la borne d'arcade, le photobooth, l'écran de projection, les cadres et le fond de scène.
- [ ] 14.8 **Sols** : sens des lames du platelage, décalage des dalles, densité du gravier, bordure arrondie.
- [ ] 14.9 **Performance 3D** : mettre en cache les géométries du catalogue répété (Jenga, gravier, mur végétal) et ne reconstruire que les éléments visibles.

### Phase 15 : partage et retours, suite (idées notées en cours de route de la phase 6)
- [ ] 15.1 **Retours multi-projets** : tableau de bord des commentaires, votes et validations de tous les projets publiés, filtre « à traiter ».
- [ ] 15.2 **Relances** : rappel automatique au client quand un lien approche de l’expiration ou qu’un commentaire reste sans réponse.
- [ ] 15.3 **Signature et consentement** : image de signature manuscrite dans le BAT, mention de consentement horodatée dans le récapitulatif.
- [ ] 15.4 **Export CSV** des retours et des votes pour tableur, en plus du PDF.
- [ ] 15.5 **Filigrane image** (logo en trame) en plus du texte, et filigrane par rôle.
- [ ] 15.6 **Liens par étape** : partager une étape précise (Espace, Habillage, Aménagement) avec ses propres retours.
- [ ] 15.7 **Mode hors-ligne du lien client** (service worker) pour rouvrir la maquette sans réseau.
- [ ] 15.8 **Traduction du portail client** (français / anglais) et messages automatiques personnalisables.
- [ ] 15.9 **Historique des votes** : visualiser les changements de vote et les tendances par variante.

---
## 9. Idées notées en cours de route (versées dans les phases 9 à 15)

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
- **Zones** : marquage au sol des zones dans la scène 3D, rotation des zones, aimant de zone (bord à bord avec les murs), zones importables depuis un modèle d'aménagement.
- **Cotes** : distance entre deux éléments sélectionnés, cotes déplaçables, choix de l'unité (m / cm / ft), diagonales.
- **Sécurité** : enseigne « Sortie » 3D au-dessus des issues repérées, fiche sécurité exportée à part, ratio m²/personne réglable (0,5 debout serré à 2 confortable).
- **Flux** : ajouter et glisser les étapes directement dans le Plan 2D, alerter quand le flux traverse un meuble.
- **Répétition** : borner les copies à l'enceinte, grille N × M depuis la sélection, mémoriser les derniers réglages.
- **Fond de plan** : import PDF, calage avec rotation automatique (aligner A→B à l'horizontale), stockage du fond hors projet pour ne pas gonfler le brouillon, option d'inclusion dans l'export.
- **Export** : couleurs réelles des éléments sur la planche, cartouche personnalisable (logo client), export PNG, note d'impression « échelle exacte à 100 % ».
- **Plan 2D mobile** : regrouper Cotes / Flux / Zones dans un menu « Affichage » sous 640 px (la barre passe à 3 lignes).
- **Performances** : les mesures utilisent `useDeferredValue` pendant les glissés ; à terme, calculer les distances uniquement pour les éléments proches.
- **Modèles** (phase 3) : vignette d'aperçu, renommage, export / import en fichier, inclure ambiance / parcours / vues.
- **Charte** (phase 3) : logo et typographies, application aux panneaux libres et kakémonos, contrôle de contraste, palette par vue.
- **Visuels** (phase 3) : recadrage à la souris sur l'aperçu, copier le cadrage d'une face à l'autre, fond perdu réglable, détourage alpha automatique.
- **Versions** (phase 3) : comparaison avant / après, verrouiller une version, export `.mockz`, ⌘S.
- **Calques** (phase 3) : renommer, réordonner, calque libre, tout afficher / tout verrouiller, masquer les figurants à l'export.
- **Copier / coller** (phase 3) : scène entière, collage à l'emplacement du clic, aperçu avant collage, ⌘⇧V.
- **Robustesse** (phase 3) : version automatique avant restauration, purge des versions / modèles / presse-papiers orphelins, espace occupé visible dans Réglages.
- **Modèles de pages** (phase 4) : familles typographiques, aperçu avec les vrais titres, duplication, import / export JSON, page maître de charte.
- **Gabarits de document** (phase 4) : presets format + pages + papiers + finitions.
- **Design de page** (phase 4) : recadrage à la souris, formes de cadre, masques, glisser-déposer d’image, copier les réglages entre visuels.
- **Sommaire** (phase 4) : deux colonnes, entrées manuelles, sous-titres, numérotation romane, lien vers la page.
- **Export** (phase 4) : profils ICC, aide à la conversion CMJN, fond perdu par bord, PNG / JPEG par page, filigrane BAT, QR code de vérification.
- **Plan de montage** (phase 4) : 4 pages par feuille, cotes de pliage / agrafage, feuille de calage massicot, DXF.
- **BAT** (phase 4) : signature manuscrite, e-mail / notification, comparaison de versions, verrouillage de version, PDF du certificat.
- **Correcteur** (phase 4) : dictionnaire personnalisé, anglais, grammaire, soulignement en direct, remarque convertie en commentaire.
- **Vues 3D** (phase 4) : feuilletage animé MP4 / GIF, vue éclatée du pliage, fond transparent.
- **Performance Print** (phase 4) : cache des textures composées et des aperçus, PDF par lots annulable.

- **Catalogue** (phase 5) : sous-familles et filtres, vignettes 3D réelles dans la bibliothèque, compteur par famille.
- **Dimensions** (phase 5) : presets de tailles par élément et alerte hors norme.
- **Couleurs** (phase 5) : pot / feuillage, plateau / piètement, toile / armature.
- **Assises** (phase 5) : chaises autour d'une table, tabourets le long d'un comptoir.
- **Figurants** (phase 5) : positions assise / debout, groupes de 4 à 6, orientation vers un point.
- **Éclairage** (phase 5) : intensité du néon, lampadaire, projecteur et écran, halo au sol, ambiance Nuit.
- **Visuels** (phase 5) : logo sur borne d'arcade, photobooth, écran de projection, cadres et fond de scène.
- **Sols** (phase 5) : sens des lames, décalage des dalles, densité du gravier, bordure arrondie.
- **Performance 3D** (phase 5) : cache des géométries du catalogue répété, reconstruction limitée au visible.

- **Partage** (phase 6) : tableau de bord des retours multi-projets, relances automatiques, filigrane image, liens par étape.
- **Retours** (phase 6) : export CSV, historique des votes et tendances, mentions de consentement et signature manuscrite.
- **Vue client** (phase 6) : mode hors-ligne, traduction, messages personnalisables.
---

## Notes de mise en œuvre (pour référence)

- La palette (`src/space/components/CommandPalette.tsx`) reçoit une liste de commandes construite dans `SpaceStudio` ; elle filtre avec `normalizeSearch` (accents, casse, pluriel) sur libellé, groupe, description et mots-clés.
- `freeSpot` vit dans `src/space/geometry/placement.ts` et sert désormais à la bibliothèque **et** à la palette (même logique de pose, même positionnement du tapis à l'entrée).
- L'alignement est purement calculé dans `src/space/align.ts` (aucune dépendance à React), testé dans `tests/align.test.ts`.
- L'aide clavier (?) liste ⌘K ; les raccourcis existants sont inchangés.
- Contrôles navigateur du lot J : 56 commandes sur 5 groupes, filtre « plante » → 2 résultats, Entrée ajoute, « vue haut », « ambiance nuit » (enregistrée), Échap, 3 bancs ajoutés par la palette, sélection 3 éléments au Maj + clic, Centre → x = -0,8, Avant → z = 0, Répartir en X → -0,8 / 0,4 / 1,6 ; audits 1440 et 390 : 0 débordement (palette 560 × 640 et 350 × 600).
- Plan 2D (phase 2) : les mesures sont dans `src/space/geometry/planMetrics.ts` (polygones orientés, distance entre polygones, distances au bord de la pièce) ; les revêtements de sol (tapis, route, pavés, gazon) sont exclus de l'occupation et des passages. Un « passage » n'est compté qu'au-delà de 0,45 m (en dessous, c'est un contact ou un chevauchement). La capacité debout est une estimation à 1,5 m² par personne ; tous les contrôles de sécurité sont libellés « estimation ».
- Les libellés courts des éléments sont partagés par le plan, l'export et les légendes dans `src/space/furnitureLabels.ts`.
- `Plan2DModal` garde ses propres listes (mobilier, panneaux, annexes, zones, sécurité, fond) et les réécrit au projet via `mutateProject` à chaque commit ; `normalizeSpaceProject` conserve ces champs (spread) et `planData.ts` les assainit (bornes, couleurs, data URL d'image uniquement). Le fond de plan n'entre pas dans le snapshot client.
- Export : `buildPlanSheet` produit une planche A3 paysage en millimètres (échelle normalisée 1:2 à 1:500 choisie pour tenir dans 268 × 254 mm), `sheetToSvg` la sérialise (cotes, zones, légende, cartouche, échelle graphique, clip du cadre de plan), `buildPlanDxf` sort un DXF R12 en millimètres réels avec calques. Le PDF est un raster JPEG 3508 × 2480 (A4 300 dpi) écrit par `pdfWriter.ts` (objets, image DCTDecode, xref exacte).
- Contrôles navigateur du lot O : cotes 6,00 m / 4,00 m sur les quatre murs ; mesures 24,0 m² / 19,4 m² libre / 16 places / effectif 12 ; zone Accueil ajoutée, glissée à (−0,75 ; 0,50), renommée « Accueil & billetterie », recolorée ; 3 repères posés (EX, PS, IS) et contrôles mis à jour (2 alertes, 1 à vérifier, 3 OK) ; répétition ligne 5 → 9, cercle → 13 (positions 0/±1,5 m), miroir → 14 ; fond 800 × 600 importé (5,01 × 3,76 m), calé par 2 points : 2,00 m mesurés → 5,00 m réels (×2,50, largeur 12,52 m, A fixe) ; exports téléchargés : PDF 335 Ko (%PDF-1.4, 300 dpi), SVG 18,8 Ko (aucun NaN), DXF 8,2 Ko (3 sections, EOF) ; audit 1440 / 1024 / 390 / 360 : 0 débordement, 0 texte coupé.
- Phase 3 : les modules sont purs et testés séparément (`layers.ts`, `brand.ts`, `visualTransform.ts`, `templates.ts`, `clipboard.ts`, `versions.ts`). Les calques sont fusionnés avec les drapeaux des éléments (`hidden` / `locked`) au moment d'alimenter la 3D (`SpaceStudio`) et le Plan 2D (`visibleFurniture`, `visibleFreePanels`) : le reste du code n'a pas changé de contrat. Les versions sont stockées par projet (`mockz-space-versions-<id>`, 12 max, aperçu JPEG 320 px retiré si le quota est dépassé) ; les modèles (`mockz-space-templates-v1`) et le presse-papiers (`mockz-space-clipboard-v1`) sont locaux au navigateur. `normalizeSpaceProject` assainit désormais aussi `brand`, `layers`, `zones`, `safety` et `planBackground`.
- Contrôles navigateur du lot T : calques (Déco masqué → plante absente du plan 2D et du SVG ; Mobilier verrouillé → glissé, flèche et suppression neutralisés), charte (#1e3a8a / #f5a623 → banc teinté, option « nouveaux » mémorisée), visuels (import 640 × 320, zoom 180 %, rotation 45°, cadrage +25 %, fond perdu 1,12, réinitialiser ; panneau mural zoom 150 % visible en 3D), modèles et presse-papiers entre deux projets (banc copié puis collé ; modèle réinséré), versions (aperçu JPEG 4,7 Ko, restauration 8 → 7 meubles, suppression) ; audit 1440 / 390 : 0 débordement, 0 texte coupé.
- Print (phase 4) : `pageImages.ts` porte le modèle `PageImage` (4 max par page) et `normalizePageImages` ignore `imageUrl` quand la page a un modèle (l'`imageUrl` d'une page à modèle est l'image du gabarit ; les visuels utilisateur vivent dans `images`). `pageRenderer.ts` compose les pages en canvas (modèle rasterisé + visuels clippés, rotation, `ctx.filter`) ; `Book3D` bascule sur cette texture composée dès qu'une page a un modèle ou des visuels multiples. `printExporters.ts` produit le PDF du livret (150 dpi, MediaBox = format + 2 × (fond perdu + marge de traits de 6 mm), mention RVB dans la marge) et le plan de montage (planches SVG rastérisées) via `pdfPages.ts`. `spellcheck.ts` est purement textuel ; `ProofreadBar` affiche alertes et phrases types. `batHistory.ts` stocke par projet (`mockz_bat_history_<id>`) la liste des validations (révision, `pagesHash`) ; `cloudSync`, `printProjects` et `printFiles` transportent `batHistory`.
- Contrôles navigateur de la phase 4 : modèles de pages (7 gabarits, aperçu 559 × 794, « Chapitre maison » enregistré, couverture « Édition 2027 » page 1, sommaire page 2 régénéré après titre et réorganisation), Design page 4 (2 images en grille, zoom 140 %, luminosité 120 %, contraste 110 %, recadrage intelligent 56 % / 56 %, cadrages −19 % / −9 %, 3D double page P. 4 · 5), +4 / −4 pages sans perte, exports (4 vues PNG, livret PDF 8 pages 170 × 232 mm, plan de montage 2 feuilles), correcteur et BAT (versions 1 et 2, empreintes 9029de89 → a4d3c56d, alerte BAT dépassé), audits modales 1440 / 390 : cadres dans l'écran, 0 débordement.
