# Mockz · Refonte UI/UX · Étape 2

**Proposition d'architecture, de parcours, de wireframes et de trois directions visuelles.**
Statut : en attente de choix. Aucun code applicatif modifié à cette étape.

Prototype interactif : [`directions.html`](./directions.html) (onglets `Wireframes`, `A · Atelier`, `B · Signal`, `C · Terrain`).

---

## 0. Ce que l'audit impose

L'étape 1 a montré que la mécanique est courte (2 clics pour habiller, 2 pour ajouter un élément, 2 pour publier) mais que la **découverte** et la **cohérence produit** ne suivent pas :

- cinq onglets et des piles d'accordéons, avec 25 des 31 contrôles Espace sous 44 px et une majorité de textes à 10 ou 11 px ;
- une bibliothèque d'éléments en boutons texte, sans vignettes ni recherche ;
- des actions de présentation éparpillées entre l'en-tête, l'onglet Visite et la modale Partager ;
- une vue client mobile où Commenter et Valider ne sont que des icônes de 36 px ;
- un studio Print qui ressemble à un autre produit, avec un en-tête qui déborde à 1024 px et une vue client mobile cassée ;
- deux actions destructives sans confirmation, « Démo » et « Réinitialiser ».

La refonte corrige ces points sans changer les données, les routes, les liens clients ni les règles Firestore.

---

## 1. Principes directeurs

1. **Quatre temps visibles et libres** : Espace, Habiller, Aménager, Présenter. On peut revenir en arrière à tout moment ; rien n'est bloquant. Une seule action recommandée s'affiche dans la scène quand elle est vide.
2. **La 3D d'abord** : la scène occupe 65 à 70 % de l'écran sur ordinateur. L'inspecteur est un panneau de 340 à 380 px, jamais une colonne d'onglets.
3. **L'interface suit la sélection** : un panneau, un mur, un objet, un visuel. Un seul objet à la fois, ses réglages essentiels d'abord, les options avancées repliées.
4. **Pas de piles d'accordéons** : chaque section a une raison d'être visible. Les réglages avancés vivent derrière un seul bouton « Options avancées ».
5. **L'essentiel visible, l'avancé replié** : largeur, hauteur, visuel, matière, actions. Les ajustements, bordures et options de publication passent derrière un clic.
6. **Un seul bouton principal par écran** : Partager dans le studio, Nouveau projet dans Mes projets, Envoyer le lien dans Présenter, Valider le BAT côté client.
7. **Or avec parcimonie** : action principale, sélection active, état publié. Les autres actions sont neutres, lisibles par le texte.
8. **Mouvement utile** : le panneau qui se sélectionne, le visuel qui s'applique, le lien qui se publie, rien de décoratif. `prefers-reduced-motion` respecté.
9. **Un langage unique** : mêmes verbes partout (Partager, Envoyer un lien, Mettre à jour, Commenter, Valider le BAT, Ajouter un élément). On supprime « Démo », « Retours » contre « Commentaires », « Parcours » contre « visite », et les libellés en anglais.
10. **Un seul composant par rôle** : bouton, champ, sélecteur segmenté, volet, modale, toast, état vide. Print et Espace consomment les mêmes.

---

## 2. Nouvelle architecture

### 2.1 Entrée : un seul écran « Mes projets »

- Route racine : une page unique avec les projets **Espace et Print**, filtre `Tous`, `Espace`, `Print`, recherche, et **un seul bouton Nouveau projet**. Ce bouton demande le type en premier.
- Cartes : aperçu réel (plan SVG pour Espace, couverture pour Print), nom, client, type, dernière modification, et **statut réel** : Brouillon, Partagé, Commenté, BAT validé.
  - Les statuts Commenté et BAT validé se lisent dans `spaceShares/<shareId>` pour Espace et dans les données de partage Print, **en lecture seule**. Aucun changement de schéma ni de règle Firestore.
- Actions de carte : Ouvrir, Renommer, Dupliquer, Exporter, Supprimer. Les actions secondaires sont dans un menu discret pour ne pas concurrencer Ouvrir.
- La clé d'espace cloud quitte la modale « Sauvegarde cloud » pour un bouton unique **Sauvegarde cloud** avec trois phrases :
  1. « Vos projets sont déjà enregistrés sur cet appareil. »
  2. « Une clé relie vos appareils, sans compte ni mot de passe. »
  3. « Conservez la clé : elle sert à retrouver vos projets ailleurs. »
- Les routes `?app=space`, `?app=space&p=…`, `?app=print`, `?app=print&p=…` et tous les liens clients existants restent valides.

### 2.2 Coque du studio (Espace)

```
┌──────────────────────────────────────────────────────────────────────┐
│  Mockz Espace · Stand Salon · Client Test      ↶ ↷  ● Enregistré  Partager │
├──────────┬────────────────────────────────────────────┬──────────────┤
│ 01 Espace│                                            │  Inspecteur  │
│ 02 Habiller│            SCÈNE 3D                    │  contextuel  │
│ 03 Aménager│     65 à 70 % de l'écran              │  de la       │
│ 04 Présenter│     vues · sélection · plan           │  sélection   │
│          │                                            │  (340-380 px)│
│          │  [Perspective] [Face] [Plan] · Murs visibles │              │
└──────────┴────────────────────────────────────────────┴──────────────┘
```

- **Barre supérieure** : identité du projet et client, Annuler et Rétablir toujours visibles avec leur raccourci, état cloud, Partager. Rien d'autre.
- **Temps** : Espace, Habiller, Aménager, Présenter. Navigation libre, active clairement marquée, transition sobre.
- **Scène** : 3D majoritaire, barre de vues discrète, légende de surface, aide de caméra. Un clic sur un panneau ou un objet change l'inspecteur et l'action recommandée s'il n'y a pas de sélection.
- **Inspecteur** : un seul objet à la fois. En-tête (objet, contexte, dimensions), actions directes sur l'objet, réglages essentiels, un seul bouton Options avancées. Quand rien n'est sélectionné dans Aménager, il montre la bibliothèque visuelle.
- **Action recommandée** : dans un espace vide, la scène affiche un bouton « Habiller les murs » ou « Ajouter un premier élément » selon le temps. C'est ce qui fait tenir l'objectif 5 minutes sans imposer de tunnel.
- **Modales** : composant unique avec `role="dialog"`, `aria-modal`, focus piégé, Échap, retour du focus. Cela corrige Print et Espace d'un coup.
- **Responsive** : à 1024 px l'inspecteur passe à 318 à 334 px, la scène reste majoritaire. À 390 px, la scène reste en haut (au moins 45 à 50 % de la hauteur), l'inspecteur devient une feuille sous la scène. Le studio Print utilise exactement la même coque.

### 2.3 Contenu des quatre temps

| Temps | Ce que l'on voit | Sélection par défaut | Actions directes | Anciennes fonctions déplacées |
|---|---|---|---|---|
| **01 Espace** | Forme, surface, dimensions, entrée, finitions, murs visibles | Aucune ; l'inspecteur montre l'espace | Choisir une forme, modifier l'entrée, basculer les finitions | SetupWizard ; entrées designer, enseignes, SVG ; sol, murs, ambiance ; hauteur de murs (avancé) ; Reset dans le menu projet avec confirmation |
| **02 Habiller** | Panneaux du mur actif, bibliothèque de visuels, mur et piliers | Panneau sélectionné ; sinon mur | Dupliquer, Avant, Après, Supprimer, Changer, Retirer | Panneaux, tailles, matériaux, bordures, formes, numérotation, visuels double-face, modes Impression et Découpe, sélection des panneaux |
| **03 Aménager** | Bibliothèque **visuelle** : catégories, recherche, vignettes ; objets déjà posés | Objet sélectionné ; sinon la bibliothèque | Ajouter, Dupliquer, Faire tourner, Supprimer, Taille et position, Couleurs | Les 18 éléments, panneau libre, variantes de paillote, kakémonos et logos, marquages cube et pilier, tapis, barrière, placement libre intérieur et extérieur |
| **04 Présenter** | Hub orienté résultat, voir 2.4 | Aucune | Envoyer un lien, Exporter une image, Exporter une vidéo, Gérer les vues, Modifier le parcours | Visite, vues enregistrées, presets, parcours POV, export PNG, export vidéo, publication, republication, commentaires, BAT |

Règles de l'inspecteur :

- **Sélectionner un panneau** ouvre directement ses réglages : Visuel, Dimensions, Matière. La suppression et la duplication sont sur l'objet.
- **Sélectionner un élément** ouvre Options, Taille et position, Couleurs ; les actions sont au-dessus.
- **Clic sur le vide** désélectionne et laisse l'inspecteur sur le contexte du temps (Espace, bibliothèque d'Aménagement, hub Présenter).
- **Options avancées** : un seul volet, fermé par défaut.
- **Les vignettes** de la bibliothèque sont des aperçus visuels, pas des icônes génériques. La recherche et les catégories sont toujours visibles.

### 2.4 Présenter, un seul endroit

Le temps Présenter remplace l'éparpillement actuel. On n'y présente pas des fonctions, on propose des résultats :

| Résultat | Ce que ça fait | Où vont les réglages |
|---|---|---|
| **Envoyer un lien** | Publie une version figée et copie le lien | Nom du projet, options de publication derrière « Options de publication » |
| **Exporter une image** | PNG de la vue courante | Choix de la vue dans un sélecteur discret |
| **Exporter une vidéo** | Film multi-vues WebM | Vues incluses, ordre et durée derrière « Options », pas 26 contrôles au premier niveau |
| **Vues et parcours** | Gère les vues enregistrées et le parcours POV | Ligne secondaire du hub |
| **Retours client** | Commentaires et BAT | Ligne secondaire, avec compteur et statut |

Une fois publié : « Lien prêt · version 1 », bouton **Copier le lien**, bouton **Mettre à jour** si le brouillon a changé, et un état clair si aucun retour n'existe encore. Le bouton Partager de la barre supérieure ouvre ce hub et met le focus sur « Envoyer un lien ».

### 2.5 Mockz Print aligné sur le même produit

- Même coque, mêmes composants, mêmes états, mêmes modales, même hub Présenter.
- Trois temps : **Pages**, **Finitions**, **Présenter**. Le temps Pages contient format, import PDF, pages et aperçu 3D ; Finitions réunit papiers, grammages, couchés, dorure, vernis, sans modale sans rôle de dialogue ; Présenter est le hub commun (lien, retours, BAT, exports).
- Un nouveau projet Print demande **Vierge** ou **Charger un exemple**. On ne démarre plus sur quatre pages « L’Invitation » sans l'avoir choisi.
- L'en-tête tient sur une seule ligne à 1440, 1024 et 390 px. Le titre du projet est visible. Les contrôles ne passent plus sous 32 px de hauteur sur ordinateur et 44 px sur mobile.
- Le canvas se redimensionne avec la fenêtre (observateur de taille), ce qui corrige la rotation d'écran et le redimensionnement.
- Le moteur Print, les clés `localStorage`, les bundles `.json`, les documents cloud `projects/<id>` et les liens clients existants ne changent pas.

### 2.6 Côté client

- **Espace, mobile d'abord** : la scène occupe presque tout l'écran. En haut, le nom du projet, la version et la date, et deux actions visibles : **Commenter** et **Valider le BAT**. En bas, un bouton **Lancer la visite** si un parcours existe, sinon des vues nommées (Perspective, Face, Entrée, Dos, Haut). Quand la visite n'existe pas, le bouton est remplacé par les vues, jamais par un bouton grisé sans explication.
- **Print, mobile d'abord** : même en-tête, même vocabulaire, même bouton Valider le BAT, mêmes commentaires par page. La vue client mobile doit afficher le livre, pas un canvas vide ni un bouton coupé.
- **Vocabulaire** : aucun mot de studio. Commenter, Valider le BAT, Voir les vues, Lancer la visite.
- **BAT** : conservation du reçu et du statut. Le texte « le studio en est informé » devient « votre validation a été enregistrée » ; le studio voit le statut à l'ouverture de ses retours et dans Mes projets.
- **Aperçu local** : pour tester réellement Commenter et Valider sans publier, l'aperçu local propose les mêmes écrans avec un bandeau « Aperçu local, rien n'est envoyé ».

---

## 3. Parcours cibles

### 3.1 Une personne qui n'a jamais ouvert Mockz crée un espace, l'habille et envoie un lien

| Étape | Action | Clics | Champs |
|---|---|---|---|
| 1 | Mes projets, bouton **Nouveau projet**, choisir **Espace** | 2 | 0 |
| 2 | Nom du projet et client, **Créer** | 1 | 2 |
| 3 | Dans la scène vide, **Habiller les murs** (action recommandée) | 1 | 0 |
| 4 | Toucher un panneau, puis **Choisir un visuel**, prendre un visuel de la bibliothèque | 3 | 0 |
| 5 | **Partager**, puis **Envoyer un lien** | 2 | 0 |
| 6 | **Copier le lien** | 1 | 0 |
| **Total** | | **10 clics** | **2 champs** |

Aucun détour par un onglet, aucune modale intermédiaire, aucun réglage technique. La publication prend quelques secondes, avec une progression lisible. Le parcours précédent demandait 3 clics pour créer, 2 pour habiller, 5 pour poser un visuel et 2 pour partager, mais seulement si l'on connaissait les cinq onglets et les accordéons.

### 3.2 Revenir sur un autre client

Mes projets → filtre Espace ou Print → carte → Ouvrir. La sauvegarde locale est automatique. La clé d'espace reste optionnelle et s'explique en trois phrases. L'export `.json` devient **Sauvegarder une copie** dans le menu de la carte.

### 3.3 Client mobile

1. Le client ouvre le lien, la 3D est déjà grande et lisible.
2. Il touche **Lancer la visite** ou une vue nommée.
3. Il touche **Commenter** : le mode « Épingler sur un panneau » est explicite dans le panneau de commentaires, ou un commentaire général se saisit directement.
4. Il touche **Valider le BAT**, saisit son nom, coche la case, valide. Trois clics plus le nom, et le reçu s'affiche.

### 3.4 Print

Nouveau projet → Print → **Vierge** ou **Exemple** → Pages (importer un PDF ou rester vide) → Finitions → **Présenter** → **Envoyer un lien**. Mêmes boutons et mêmes états que Espace.

---

## 4. Wireframes

Les wireframes sont visibles dans l'onglet `Wireframes` du prototype. Ils couvrent :

1. **Mes projets** : un seul écran, un seul bouton principal, filtre, recherche, statuts réels.
2. **Studio desktop 1440** : quatre temps, scène majoritaire, inspecteur contextuel, options avancées repliées, Annuler et Rétablir visibles.
3. **Présenter** : trois issues nommées, vues et retours en second plan.
4. **Client mobile 390** : grande maquette, Lancer la visite, Commenter, Valider le BAT.
5. **Print** : trois temps, même coque, mêmes composants, démarrage vierge ou exemple.

Le prototype interactif montre le même écran du studio dans les trois directions. Il permet de :

- changer de direction avec les onglets en haut ;
- changer de temps (Espace, Habiller, Aménager, Présenter) ;
- sélectionner un panneau dans la scène ou dans la bande ;
- ouvrir **Changer**, choisir un visuel dans la bibliothèque, changer de face, régler largeur et hauteur, changer de matière, ouvrir **Options avancées** ;
- masquer les murs, cliquer une vue, lancer un export ou une publication.

---

## 5. Trois directions visuelles

Même contenu, même état, même scène 3D, même projet : seul le parti pris change.

| | **A · Atelier** | **B · Signal** | **C · Terrain** |
|---|---|---|---|
| **Thèse** | Studio éditorial, calme, musée | Poste de pilotage précis, atelier d'ingénieur | Outil chaleureux, ample, contemporain |
| **Palette** | Brun noir `#0f0b09`, panneau `#13100d`, ivoire `#f3eadc`, or `#ffc300` | Graphite `#0c0c0b`, panneau `#11110f`, blanc chaud `#efe9de`, or `#ffc300` | Brun terre `#1a100a`, carte `#24170f`, crème `#fff3e1`, or `#ffc300`, halo ambré |
| **Typographie** | Serif de caractère pour les titres et les valeurs fortes, sans lisible pour l'interface | Sans neutre, monospace pour les libellés, valeurs et statuts | Sans arrondi en gras, titres larges et serrés |
| **Formes** | Angles vifs, filets d'un pixel, peu de cartes | Angles nets, grille, graduations, densité assumée | Grandes courbes, pastilles, cartes flottantes, ombres douces |
| **Placement des temps** | Rail vertical à gauche, numéros en italique | Rail vertical étroit avec icônes et numéros | Dock horizontal flottant en bas |
| **Inspecteur** | Colonne à droite, titres serif, actions textuelles | Colonne dense à droite, valeurs mono, grille technique | Carte flottante à droite, arrondis, actions en pastilles |
| **Barre de vues** | Texte discret en haut de la scène | Barre de statut en bas, avec relevé de coordonnées | Pastilles flottantes en bas à gauche |
| **Or** | Action principale, onglet actif, sélection | Action principale, onglet actif, cotes et sélection | Action principale, pilule active, tag de sélection |
| **Mouvement** | Fondu court, filet qui se dessine | Transition nette, pas de flou | Rebond très léger, ombres qui s'élèvent |
| **Force** | Donne envie de montrer le résultat au client ; intemporel | Rassure les utilisateurs avancés ; lit les valeurs | Rend l'outil accessible et vivant, sans être enfantin |
| **Limite** | Le serif ne doit rester que pour les grands titres | Risque de retomber dans la densité actuelle si on l'étend | Les arrondis demandent de la discipline pour ne pas devenir générique |

### A · Atelier, détail

- Titres et noms de panneaux en Iowan Old Style ou Palatino ; interface en système sans. Le contraste vient de l'échelle et de l'espace, pas des bordures.
- Interactions textuelles : Dupliquer, Avant, Après, Supprimer se lisent au lieu d'être quatre icônes de 28 px. La suppression est isolée à droite.
- La scène respire : dégradé brun chaud, pas de grille, pas de bordure autour du canvas.
- La bibliothèque d'éléments devient une liste éditoriale : une ligne par élément, vignette, nom, détail. Simple à parcourir et plus rapide que les grilles serrées.
- **Pour qui** : l'agence et le directeur artistique qui présenteront le résultat ; le client qui reçoit un lien doit sentir un studio, pas un tableau de bord.

### B · Signal, détail

- La grille et les cotes sont visibles dans la scène ; les libellés et valeurs sont en monospace ; le rail d'étapes est un rail d'icônes.
- La barre de statut en bas affiche `X 3,20 · Z 1,80 · 24 m² · 5 panneaux`, comme un logiciel de CAO.
- L'inspecteur montre tout au premier niveau, avec des champs plus petits et une numérotation d'options.
- **Pour qui** : l'utilisateur quotidien qui enchaîne les plans, aime les chiffres exacts et n'a pas besoin d'espace vide.

### C · Terrain, détail

- La scène occupe tout l'écran, les commandes flottent au-dessus : identité en haut à gauche, actions en haut à droite, dock des temps en bas au centre, inspecteur en carte flottante à droite.
- Les blocs sont arrondis, les cibles plus grandes, les contrastes plus chauds. L'élévation et les ombres donnent la sensation d'objets que l'on pose.
- **Pour qui** : un usage plus tactile, y compris sur tablette, et une communication moins intimidante.

### Ma recommandation : **A · Atelier**

Raisons :

1. **C'est le plus éloigné du « dashboard généré par IA »** : pas de cartes empilées, pas de grille, pas de badges partout. La hiérarchie repose sur le vide, l'échelle et la typographie, ce qui correspond à la base sombre chaude et à l'or.
2. **C'est le plus adapté aux deux studios** : Espace et Print deviennent tous les deux éditoriaux. Le même titre serif, la même fiche, le même hub Présenter.
3. **Il résout l'audit par la mise en page**, pas par la couleur : actions nommées, inspecteur contextuel, bibliothèque en liste, or parcimonieux, aucun contrast trop faible.
4. **Il vieillit bien** : rien de tendance, aucune ambiguïté avec un outil de « growth ».

Garde-fous et emprunts :

- Serif **uniquement** au-dessus de 15 px et en poids 500, jamais dans les libellés de formulaire.
- Reprendre de **Signal** le monospace pour les seules valeurs numériques (largeur, hauteur, coordonnées) et pour les états cloud, sans sa densité.
- Reprendre de **Terrain** la générosité des cibles et le dock bas pour la coque mobile et le côté client, où le pouce commande.
- Corriger les défauts d'accessibilité quel que soit le choix : modales Print, focus, Échap, cibles de 44 px sur mobile.

Si tu choisis **B**, le studio deviendra un excellent outil de production ; si tu choisis **C**, le produit sera le plus accueillant pour les clients et les usages tactiles. Je peux aussi livrer **A** comme direction principale avec le dock mobile de **C**, sans mélanger les codes.

---

## 6. Désaccords et points à trancher

| Sujet | Mon avis |
|---|---|
| **Quatre temps libres** | D'accord sur la liberté de navigation, mais il faut une action recommandée visible dans la scène vide. Sans elle, « libre » redevient « on ne sait pas quoi faire ». |
| **La 3D majoritaire sur mobile** | Sur ordinateur, oui, 65 à 70 %. Sur mobile en édition, la 3D doit rester en haut mais l'inspecteur devient une feuille sombre de 40 à 50 % de l'écran, sinon on ne peut rien régler. Côté client, la 3D reste plein écran. |
| **L'interface suit la sélection** | Oui, mais il ne faut jamais laisser un inspecteur vide : sans sélection, il montre le contexte du temps (bibliothèque d'Aménagement, vue d'ensemble Espace, hub Présenter). |
| **Boutons Démo et Réinitialiser** | À déplacer et protéger. « Démo » ne doit plus remplacer le lieu et les panneaux d'un projet existant sans demande ; « Réinitialiser » ne doit plus effacer la forme et les portées sans confirmation. |
| **Nouveau projet Print** | Proposer Vide ou Exemple au lieu d'un projet prérempli. |
| **Statut des cartes** | Réaliste sans toucher aux règles : lire `spaceShares/<shareId>` au tableau de bord pour Espace. Pour Print, réutiliser le document de partage existant. |
| **Recherche de clé** | Je ne l'ajoute pas maintenant : pas de backend d'authentification, zéro coût. L'export `.json` reste la sauvegarde de secours, et l'interface le dit clairement. |

---

## 7. Suite si tu valides

**Étape 3, écran pilote** : design system (tokens, composants uniques), puis le studio Espace complet dans la direction choisie, sur cette branche, avec tests et captures avant/après.

**Étape 4, déploiement par lots** : 1) Mes projets unifié + cloud simplifié ; 2) Présenter et partager ; 3) Vue client mobile ; 4) Print aligné et responsive.

**Étape 5, contrôle final** : parcours complets, anciens projets et anciens liens clients, 1440, 1024, 390 et 360 px, clavier, contrastes, fluidité 3D, mise à jour de `PROJECT_OVERVIEW.md`.

---

*Étape 2 terminée. En attente de ton choix : A · Atelier, B · Signal, C · Terrain, ou un mélange argumenté.*
