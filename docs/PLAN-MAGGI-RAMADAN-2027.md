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
| Étoile géante lumineuse | **Étoile lumineuse** (nouveau, émissive, au sol ou sur mât) | Poser devant ou sur le photo call |
| Espace de prière circulaire | **Tapis rond** (nouveau) + arches et/ou kakémono | Zone circulaire au sol, puis une ou trois arches réduites ou un kakémono avec visuel |
| Deux bandeaux inclinés du haut | Deux **Panneaux libres** longs avec visuels importés | Pivoter aux angles voulus avec l’aimant de parallèle |

Les bandeaux du haut et le mur accordéon sont des panneaux libres posés au sol dans Mockz. Si le client les veut réellement suspendus en hauteur, il faudra ajouter une élévation aux panneaux libres dans un prochain lot.

## 3. Plan 2D : la main sur la géométrie

Bouton **Plan 2D** dans l’en-tête du panneau Éléments (étape Aménager).

- **Glisser au sol** : déplacer un meuble ou un panneau libre à la souris ou au doigt, avec le même résultat dans la scène 3D au relâchement.
- **Aimant** : aligne automatiquement sur le centre de l’espace, les murs intérieurs, les centres des autres éléments et les angles parallèles (0°, 90°, 180°, 270° ou angle d’un autre élément).
- **Grille** : pas réglable 10 cm, 25 cm, 50 cm, 1 m ou libre ; masquable.
- **Poignée de rotation** : cercle or au-dessus de l’élément sélectionné, avec aimant de parallèle ; boutons − 15° / + 15° et champ Angle exact.
- **Champs X, Z, Angle** : réglage au centimètre et au degré près, utilisable au clavier.
- **Répéter en grille** : type d’élément, colonnes, rangées, écarts X et Z, angle, centrage dans l’espace ou départ du coin gauche. Refuse la grille si elle dépasse le local, avec message clair.
- **10 préréglages de type** dont Table ronde (sans chaises), Table & chaises, Buffet, Barrière avec visuels, Arche d’entrée, Lettrage lumineux, Étoile lumineuse, Tapis, Comptoir, Kakémono.
- **Bornes** : 12 × 12 au maximum, 120 éléments par grille ; chaque élément reste mobile ensuite.
- **Repères** : lignes or pendant le déplacement quand l’aimant trouve un alignement.

## 4. Mode opératoire conseillé pour le plan Maggi

1. Créer un projet Espace, puis dans **Espace** choisir un local rectangulaire suffisamment grand pour les 25 tables et leurs circulations. Le plan ne donnant pas de cotes, commencer par un rectangle d’environ 24 × 24 m (570 m²) et ajuster.
2. **Aménager > Plan 2D > 5 × 5 tables rondes > Créer la grille** : la grille se centre dans l’espace.
3. Ajouter les deux **Buffet** (ou les créer avec la grille 1 × 1), les placer à gauche et à droite, puis les faire pivoter à 90° si besoin.
4. Poser le **Tapis** en rectangle long depuis l’entrée, puis un **Tapis rond** pour l’espace prière.
5. Poser l’**Arche d’entrée** au débouché du tapis avec le texte MAGGI, puis les deux **Barrières avec visuels** de part et d’autre.
6. Ajouter **Lettrage lumineux** et **Étoile lumineuse** ; importer les visuels dans la bibliothèque pour les panneaux libres (mur accordéon, photo call, bandeaux inclinés).
7. Pour les deux bandeaux du haut : créer deux panneaux libres longs, les incliner avec la poignée de rotation (aimant parallèle), puis déposer les visuels.
8. Passer en **Présenter** pour l’aperçu local, l’export et le lien client.

## 5. Limites actuelles

- Pas de cotes sur le PDF : les dimensions exactes du local, des tables et des allées restent à valider avec le client.
- Les visuels des panneaux, barrières et kakémonos sont des images importées (PNG, JPG, WebP, SVG ou PDF), pas du texte 3D libre, sauf pour **Lettrage lumineux** et **Arche d’entrée** qui prennent un texte.
- Pas encore d’élévation pour les panneaux libres ni de duplication en miroir ; les grilles et l’aimant couvrent la disposition au sol.
- Le plan 2D ne déplace que les meubles et panneaux libres ; les panneaux muraux restent gérés par Habiller et l’aimant de rotation ne concerne pas les murs.
- Performances : une grille de 25 à 120 éléments reste fluide sur desktop ; à vérifier sur appareil réel pour les très grandes grilles.
