# Plan Maggi Ramadan 2027 : faisabilité et construction dans Mockz

Source : plan 2D fourni par le client (PDF Illustrator, une planche, sans cotes chiffrées). Le plan est une intention de zonage, pas un plan d’exécution coté. Les dimensions se règlent donc dans Mockz Espace.

## 1. Lecture du plan

- **Zone principale** : 25 tables rondes disposées en grille 5 × 5, deux buffets longs verticaux à gauche et à droite.
- **Haut du plan** : deux grands bandeaux rouges inclinés en chevron, « Que contient mon bouillon » à gauche, « Ma boutique MAGGI » à droite.
- **Haut droite** : espace de prière circulaire, symbole de trois arches.
- **Entrée basse** : long tapis rouge, arche d’entrée noire, lettrage « MAGGI » lumineux au-dessus, deux barrières jaunes avec visuels de part et d’autre.
- **Le long du tapis** : mur accordéon jaune « BIENVENUE » sur le côté droit, puis zone photo call avec étoile géante lumineuse.

## 2. Ce que Mockz savoir faire maintenant

| Élément du plan | Élément Mockz | Comment le poser |
|---|---|---|
| 25 tables rondes 5 × 5 | `Table ronde (sans chaises)` dans le générateur de grille | Aménager > **Plan 2D** > **5 × 5 tables rondes** > Créer la grille (écarts 1,8 m par défaut) |
| Buffets gauche et droit | **Buffet** (nouveau, nappe rouge, liseré or) | Bibliothèque ou grille 1 × 1, largeur et hauteur réglables |
| Barrières avec visuels | **Barrière avec visuels** (nouveau, double face imprimée) | Poser, choisir le visuel dans Options & marquage |
| Arche d’entrée + MAGGI | **Arche d’entrée** (nouveau, colonnes, arche brisée, lettrage lumineux réglable) | Texte « MAGGI » dans Options & marquage |
| Lettrage lumineux seul | **Lettrage lumineux** (nouveau, lettres sur mâts) | Texte, taille, couleur du lettrage |
| Tapis rouge | **Tapis** (rectangulaire ou **rond**, nouvelle forme) | Allonger, orienter, poser devant l’entrée |
| Mur accordéon BIENVENUE | **Panneau libre** avec profil `Plié` ou `Zigzag` | Habiller d’un visuel « BIENVENUE » |
| Photo call et fond visuel | **Panneau libre** avec visuel | Importer le visuel photo call dans la bibliothèque |
| Étoile géante lumineuse | **Logo lumineux** (nouveau : import SVG extrudé en volume lumineux, ou PNG/JPG sur plaque lumineuse) | Poser devant ou sur le photo call puis importer le visuel de marque dans Options & marquage |
| Espace de prière circulaire | **Espace de travail** : espace Rond de 20 m², cloisons basses 0,60 m, placé à droite de la pièce principale | Espace > Espace de travail > Ajouter un espace ; les sections Espace, Entrées et Finitions (identiques à la pièce principale) règlent l’espace actif |
| Deux bandeaux inclinés du haut | Deux **Panneaux libres** longs avec **élévation** (par exemple 2,20 m) et visuels importés | Régler Élévation, pivoter aux angles voulus avec l’aimant de parallèle |

Les bandeaux du haut et le mur accordéon sont des panneaux libres. Le champ **Élévation** de Taille & position les soulève du sol (0 à 8 m) : pose-les à 2 à 4 m pour figurer des bandeaux suspendus, ou laisse 0 pour un panneau posé au sol.

L’espace prière est un volume séparé avec son propre sol et ses murs à hauteur réglable : 0,60 m pour une cloison basse comme sur le plan, jusqu’à 12 m pour une pièce fermée. Dans **Espace de travail**, sélectionne « Pièce principale » ou une annexe : les trois sections **Espace, Entrées et Finitions** sont exactement les mêmes et règlent l’espace choisi (nom et position X / Z de l’annexe dans le bloc Espace de travail). Tu peux ajouter jusqu’à 6 espaces secondaires (prière, réserve, atelier, seconde zone) et utiliser les mêmes entrées complètes que la pièce principale (Cadre, Portique, Arche, Tours, SVG, enseigne texte/logo, couleurs, dimensions, position, plan des entrées, jusqu’à 8 entrées). Un clic sur une annexe dans la scène 3D la sélectionne ; dans le Plan 2D, elle se déplace à la souris ou aux flèches.

## 3. Plan 2D : la main sur la géométrie

Bouton **Plan 2D** dans l’en-tête du panneau Éléments (étape Aménager).

- **Glisser au sol** : déplacer un meuble ou un panneau libre à la souris ou au doigt, avec le même résultat dans la scène 3D au relâchement.
- **Aimant** : aligne automatiquement sur le centre de l’espace, les murs intérieurs, les centres des autres éléments et les angles parallèles (0°, 90°, 180°, 270° ou angle d’un autre élément).
- **Grille** : pas réglable 10 cm, 25 cm, 50 cm, 1 m ou libre ; masquable.
- **Poignée de rotation** : cercle or au-dessus de l’élément sélectionné, avec aimant de parallèle ; boutons − 15° / + 15° et champ Angle exact.
- **Champs X, Z, Angle** : réglage au centimètre et au degré près, utilisable au clavier.
- **Répéter en grille** : **espace cible** (pièce principale ou annexe), type d’élément, **forme des tables et nombre de chaises par table réglés avant la génération**, colonnes, rangées, écarts X et Z, angle, centrage dans l’espace cible ou départ du coin gauche. Refuse la grille si elle dépasse l’espace choisi, avec message clair.
- **10 préréglages de type** dont Table ronde (sans chaises), Table & chaises, Buffet, Barrière avec visuels, Arche d’entrée, Lettrage lumineux, Logo lumineux, Tapis, Comptoir, Kakémono.
- **Bornes** : 12 × 12 au maximum, 120 éléments par grille ; chaque élément reste mobile ensuite.
- **Repères** : lignes or pendant le déplacement quand l’aimant trouve un alignement. Les espaces secondaires apparaissent en contour pointillé dans le plan ; ils se sélectionnent au clic et se déplacent à la souris ou aux flèches (0,10 m, Maj + flèche 0,50 m). Choisir un espace comme cible de la grille y centre directement les éléments générés.
- **Sélection multiple et clavier** : Maj + clic ou Ctrl + clic (Cmd + clic sur Mac) ajoute ou retire un élément de la sélection ; un clic-glissé dans le vide du plan trace un cadre de sélection (marquee) et sélectionne les éléments touchés. Glisser un élément sélectionné déplace tout le groupe sans le déformer. Flèches : déplacer de 0,10 m par appui, Maj + flèche : 0,50 m. Suppr ou Retour arrière retire tous les éléments sélectionnés sans passer par le bouton Retirer. Les raccourcis sont ignorés pendant la saisie dans un champ. Pour plusieurs tables sélectionnées, les réglages **Type de table** et **Chaises par table** s’appliquent à toutes les tables du groupe. En 3D, Maj/Ctrl + clic sélectionne plusieurs éléments et l’inspecteur applique les réglages communs aux éléments du même type (message explicatif si les types diffèrent) ; « Orbite sélection » et F cadrent la sélection.
- **Côtés d'un polygone** : dans Espace > Espace > Polygone, le bloc **Dimensions des côtés** donne un champ par côté, en mètres, pour la pièce principale comme pour une annexe sélectionnée. En polygone régulier, changer une longueur ajuste la surface et tous les côtés. En polygone personnalisé, chaque côté garde sa longueur exacte et le polygone est recalculé fermé et convexe ; les sommets restent déplaçables à la main et les champs se mettent à jour en direct. Une longueur impossible est refusée avec un message clair.

## 4. Mode opératoire conseillé pour le plan Maggi

1. Créer un projet Espace, puis dans **Espace** choisir un local rectangulaire suffisamment grand pour les 25 tables et leurs circulations. Le plan ne donnant pas de cotes, commencer par un rectangle d’environ 24 × 24 m (570 m²) et ajuster. Si le local est polygonal, régler le nombre de côtés puis leurs longueurs dans **Dimensions des côtés**.
2. **Aménager > Plan 2D** : choisir l’espace cible « Pièce principale », régler **Forme des tables** (Ronde) et **Chaises par table** (0), puis **5 × 5 tables rondes > Créer la grille** : la grille se centre dans la pièce principale.
3. Dans **Espace > Espace de travail > Ajouter un espace**, créer l’espace prière : forme Rond, diamètre 5,05 m (20 m²), cloisons 0,60 m, position X à droite de la pièce principale et Z à 0 ; ajouter une porte dans la section Entrées si besoin. Ajuster X / Z pour l’écarter selon le plan (ou le déplacer dans le Plan 2D), puis vérifier que l’espace cible de la grille peut être cette annexe.
4. Ajouter les deux **Buffet** (ou les créer avec la grille 1 × 1), les placer à gauche et à droite, puis les faire pivoter à 90° si besoin.
5. Poser le **Tapis** en rectangle long depuis l’entrée, puis un **Tapis rond** au centre de l’espace prière.
6. Poser l’**Arche d’entrée** au débouché du tapis avec le texte MAGGI, puis les deux **Barrières avec visuels** de part et d’autre.
7. Ajouter **Lettrage lumineux** et **Logo lumineux** ; importer le SVG ou le PNG/JPG de l’étoile de marque dans Options & marquage, et les visuels dans la bibliothèque pour les panneaux libres (mur accordéon, photo call, bandeaux inclinés).
8. Pour les deux bandeaux du haut : créer deux panneaux libres longs, régler leur **Élévation** (2,20 m par exemple), les incliner avec la poignée de rotation (aimant parallèle), puis déposer les visuels.
9. Passer en **Présenter** pour l’aperçu local, l’export et le lien client.

## 5. Limites actuelles

- Pas de cotes sur le PDF : les dimensions exactes du local, des tables et des allées restent à valider avec le client.
- Les visuels des panneaux, barrières et kakémonos sont des images importées (PNG, JPG, WebP, SVG ou PDF), pas du texte 3D libre, sauf pour **Lettrage lumineux** et **Arche d’entrée** qui prennent un texte.
- **Élévation des panneaux libres** : de 0 à 8 m. Les meubles et panneaux libres ne peuvent pas encore être inclinés sur deux axes (tangage / roulis) : seule la rotation au sol et l’élévation sont réglables.
- **Espaces secondaires** : 6 au maximum ; ils utilisent exactement les mêmes réglages et rendus que la pièce principale (formes, dimensions, polygones, finitions, entrées `DoorSpec` complètes avec insertion dans les murs 3D) ; leurs murs n’accueillent pas encore de panneaux muraux (Habiller reste sur la pièce principale). Les meubles, tapis, arches et panneaux libres s’y placent librement, et le Plan 2D peut y générer une grille.
- **Polygones par côtés** : en mode personnalisé, les longueurs données produisent un polygone convexe fermé unique ; un tracé concave ou en L se fait encore en déplaçant les sommets à la main.
- Le plan 2D déplace les meubles et panneaux libres ; les panneaux muraux restent gérés par Habiller. Les ancres de l’aimant restent le centre et les murs de la pièce principale, plus les centres des espaces secondaires et des autres éléments.
- Performances : une grille de 25 à 120 éléments reste fluide sur desktop ; à vérifier sur appareil réel pour les très grandes grilles.
