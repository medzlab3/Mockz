# Mockz : montée en gamme, liste de suivi

Fichier de reprise. À relire en premier si la session s'arrête.

## Point de retour

- Branche de départ : `feat/plan-2d-maggi`, commit `d3b05d0` (export MP4 H.264).
- Tag local de retour : `retour/avant-montee-en-gamme` → `d3b05d0`.
- Revenir en arrière : `git checkout feat/plan-2d-maggi` (rien n'y est modifié) ou `git reset --hard retour/avant-montee-en-gamme` sur la branche de travail.
- Branche de travail : `refonte/montee-en-gamme` (poussée sur `origin`).

## État de référence (avant toute modification)

- `npx tsc --noEmit` : 0 erreur.
- `npx vitest run` : 18 fichiers, 168 tests, tous verts.
- `npm run build` : OK (avertissement de taille de chunks > 500 kB).

## Avancement

- [x] 1. Audit complet → `AUDIT.md`, captures dans `captures/avant/`
- [x] 2. Plan (ci-dessous)
- [ ] 3. Lot A : bugs et débordements
- [ ] 4. Lot B : parcours et regroupements
- [ ] 5. Lot C : système visuel
- [ ] 6. Lot D : animations
- [ ] 7. Lot E : 3D et exports
- [ ] 8. Lot F : vue client
- [ ] 9. Deuxième passe (nouvel utilisateur, client sur téléphone)
- [ ] 10. Recette (inventaire complet, ancien projet, ancien lien client)
- [ ] 11. `PROJECT_OVERVIEW.md` à jour, rapport final

## Garde-fous (demander avant)

- Supprimer une fonctionnalité.
- Modifier le modèle de données ou les règles Firestore.
- Introduire un service payant.
- Publier en production (hosting ou règles).

## Plan et suivi

Répartition : Espace, tableau de bord et exports par l'agent principal ; Print (studio, modales, vue client) par un sous-agent qui ne commite pas, revu puis commité par l'agent principal. Outil partagé : `src/utils/useModalFocus.ts`.

### Lot A : bugs et débordements

- [ ] A1 Avertissements `emissive undefined` supprimés (0 message console)
- [ ] E2 Contour de sélection, épingles et numéros masqués dans tous les exports
- [ ] A2 Print : livre visible après remontage (StrictMode) (sous-agent)
- [ ] A3 Modales Print accessibles (dialog, Échap, focus) (sous-agent) ; sélecteur de visuels Espace
- [ ] A4 Focus dans toutes les modales Espace, Échap sur le tiroir de commentaires client
- [ ] A5 Champs à 16 px sur écran tactile (pas de zoom iOS)
- [ ] A6 Toast sans chevauchement de la barre de vues
- [ ] A7 Aide caméra compacte, sans chevauchement à 1024 px
- [ ] A8 En-tête Print : nom du projet lisible (sous-agent)
- [ ] A9 Sélection de texte rendue possible hors scène 3D
- [ ] A10 Compteurs de la bibliothèque cohérents
- [ ] A11 Méta des cartes du tableau de bord sur une ligne propre
- [ ] E7 Panneaux par défaut distincts des murs
- [ ] E8 Démo : vue d'ensemble cadrée, sans suivi automatique du panneau 1

### Lot B : parcours et regroupements

- [ ] P1 Un seul contrôle par action et par écran
- [ ] P2 Modale vidéo : défauts courts, sans jargon, ordre au glisser-déposer
- [ ] P3 Nouveau projet Print vierge (exemple toujours disponible) (sous-agent)
- [ ] P4 Raccourcis : dupliquer, pivoter, étapes, aide `?`
- [ ] P5 Tableau de bord : miniatures 3D réelles, projets d'abord sur mobile, filtres masqués à zéro projet
- [ ] P6 Plan 2D : portes et panneaux muraux dessinés
- [ ] P7 « Commentaires » partout (sous-agent) pour Print

### Lot C : système visuel

- [ ] V1 Textes : sans tiret long, sur-titres allégés, phrases courtes
- [ ] V2 Aucun texte sous 10 px
- [ ] V3 Modales Print restylées (tokens Atelier) (sous-agent)
- [ ] V4 Titre d'onglet français par écran, favicon M

### Lot D : animations

- [ ] D1 Transitions de caméra en arc, sans traverser les murs, durée selon la distance
- [ ] D2 Pose des objets ajoutés (apparition courte)
- [ ] D3 Ouverture des panneaux et modales, retour au clic
- [ ] D4 `prefers-reduced-motion` respecté aussi dans la 3D

### Lot E : 3D et exports

- [ ] E1 Export image HD : formats prêts à envoyer, définition jusqu'à 4K, rendu suréchantillonné
- [ ] E3 Export vidéo image par image (WebCodecs + MP4), régulier, fondus entre plans, repli MediaRecorder
- [ ] E4 Plans vidéo sans traversée de mur
- [ ] E5 Rendu plus beau par défaut (lumières, ombres de contact, matériaux)
- [ ] E6 Rendu à la demande (0 image au repos), qualité adaptée à l'appareil

### Lot F : vue client

- [ ] C1 Vues libellées, cibles 44 px
- [ ] C2 Cadrage adapté au portrait
- [ ] C3 Nom du client, aide adaptée souris ou tactile
- [ ] C4 Client Print : nom du projet (sous-agent)
- [ ] C5 Accueil de première visite
