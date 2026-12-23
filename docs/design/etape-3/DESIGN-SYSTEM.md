# Mockz Espace · Design system de l'étape 3

Direction retenue : **A · Atelier**, avec les **courbes de C · Terrain**.
Périmètre de cette étape : design system et studio Espace. Le tableau de bord, le hub Présenter/Partager complet, la vue client et Print restent les lots de l'étape 4.

## 1. Intention

- On garde la mise en page et la voix éditoriale d'Atelier : rail des temps à gauche, grande scène, inspecteur à droite, titres serif de caractère, or rare.
- On emprunte à Terrain ses courbes : cartes à grand rayon, boutons et filtres en pilule, champs arrondis, inspecteur en carte flottante, ombres douces.
- La hiérarchie vient de l'espace, de l'échelle et du contraste. Les bordures sont des filets discrets, l'or marque l'action principale et la sélection active.

## 2. Tokens

Fichier : `src/styles/space-shell.css`.

| Rôle | Valeur |
|---|---|
| Fond général | `#0f0b09` + halo chaud `#1d140f` |
| Panneau inspecteur | `#14100d` |
| Texte principal | `#f3eadc` |
| Texte secondaire | `#ad9d8a` |
| Texte discret | `#857665` |
| Or signature | `#ffc300` |
| Encre sur or | `#1c150e` |
| Filet | `rgba(244, 234, 218, .10)` |
| Filet fort | `rgba(244, 234, 218, .20)` |
| État cloud | `#9bb58f` |
| Titres | `"Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif` |
| Interface | système sans |
| Valeurs | `ui-monospace, "SF Mono", Menlo, monospace` |
| Rayons | 12 · 18 · 26 · pilule 999 |

## 3. Composants uniques

| Composant | Fichier | Rôle |
|---|---|---|
| Barre supérieure | `SpaceStudio.tsx` + `.mz-topbar` | Logo M, wordmark serif, projet et client, Mes projets, Annuler / Rétablir, état cloud, bibliothèque, aperçu, Partager |
| Rail des temps | `.mz-rail`, `.mz-step` | 01 Espace, 02 Habiller, 03 Aménager, 04 Présenter. Libre, sans tunnel |
| Scène | `.mz-stage` + `ViewsBar` | 3D majoritaire, cotes en pilule, vues en pilule, aide caméra |
| Inspecteur | `.mz-inspector` | Carte flottante courbe (28 px), défilement interne, contenu contextuel |
| En-tête de panneau | `SidebarHeader.tsx` | Eyebrow or, titre serif 28 px, description |
| Volet repliable | `Collapsible.tsx` | Carte courbe 20 px, chevron en pastille, état ouvert or doux |
| Actions d'objet | panneaux et éléments existants | Actions directes conservées ; les zones tactiles suivent les rayons courbes |
| Bibliothèque visuelle | `ElementsPanel.tsx` + `.mz-lib-grid` | Vignettes 3 colonnes, icônes agrandies, catégories et recherche visuelle |
| Présenter | `PresentPanel.tsx` | Trois issues : Envoyer un lien, Exporter une image, Exporter une vidéo, puis Vues & parcours |
| Confirmation | `ConfirmDialog.tsx` | Dialogue courbe, focus sur confirmer, Échap, retour visuel |
| Modale bibliothèque | `SpaceStudio.tsx` + `.mz-modal-*` | Bibliothèque de visuels accessible depuis la barre et depuis Présenter |
| Toast | `.mz-toast` | Pilule ivoire, texte encre, point or |
| Vues | `ViewsBar.tsx` + `.mz-views` | Pilule unique, boutons ronds, état actif or doux |

## 4. Ce qui a changé dans le studio Espace

- Ancienne barre latérale à cinq onglets (Espace, Panneaux, Éléments, Visuels, Visite) remplacée par la coque à quatre temps et un inspecteur contextuel.
- `Espace` : `SetupWizard` conservé, restylé, avec confirmation avant réinitialisation.
- `Habiller` : `PanelsPanel` conservé, restylé en carte courbe ; le sélecteur de visuels reste contextuel (`AssetPickerModal`) ; la bibliothèque de visuels s'ouvre en modale depuis la barre et Présenter.
- `Aménager` : `ElementsPanel` conservé ; la bibliothèque passe de boutons texte à des tuiles visuelles en trois colonnes.
- `Présenter` : nouveau `PresentPanel` qui regroupe les trois résultats, l'aperçu local, la bibliothèque et `TourPanel` intégré sans en-tête redondant.
- Annuler / Rétablir restent visibles dans la barre, avec raccourcis.
- La sélection dans la scène continue de piloter le studio : un panneau ouvre Habiller, un meuble ou un panneau libre ouvre Aménager.
- Actions destructives : « Démo » et « Réinitialiser » demandent maintenant confirmation.
- Aucune fonctionnalité supprimée : les parcours, vues, export PNG, export vidéo, partage, commentaires, BAT, cloud, import et bibliothèque restent accessibles.

## 5. Responsive

- 1440 px : rail 92 px, inspecteur 398 px (carte 384 px), scène 950 px.
- 1024 px : rail 80 px, inspecteur 352 px, scène 592 px, barre compactée.
- 390 px : scène en haut (42 vh), rail horizontal de pilules, inspecteur en feuille sous la scène, barre sans débordement.
- `document.documentElement.scrollWidth === innerWidth` vérifié à 1440, 1024 et 390 px.
- `prefers-reduced-motion` respecté.

## 6. Vérifications effectuées

- `npx tsc --noEmit` : 0 erreur.
- `npx vitest run` : 9 fichiers, 115 tests.
- `npm run build` : OK.
- QA navigateur Chromium : 1440, 1024, 390 px ; étapes, inspection, bibliothèque, modale, Échap, confirmations, partage ouvert depuis Présenter.
- Aucune erreur console.
- Non vérifié dans cette étape : lecteur d'écran réel, Safari, Firefox, appareil physique ; lots tableau de bord, vue client et Print.

## 7. Reste pour l'étape 4

1. Tableau de bord unifié Espace + Print et clé d'espace simplifiée.
2. Hub Présenter & partager complet : modales courbes, republication, retours client.
3. Vue client mobile : libellés visibles, BAT, aperçu local.
4. Print aligné sur la même coque et corrigé en responsive.
