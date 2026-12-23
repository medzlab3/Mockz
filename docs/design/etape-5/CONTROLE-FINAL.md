# Contrôle final · refonte UI/UX Mockz

Date : 23 décembre 2026. Branche : `design/refonte-ui-ux`.

## 1. Périmètre contrôlé

Les deux studios et leurs vues client, après les cinq étapes de la refonte :

- tableau de bord unifié « Mes projets » (`/`, `?app=space`, `?app=print`) ;
- studio Mockz Espace à quatre temps (`?app=space&p=…`) ;
- aperçu client local et lien publié Espace (`?app=space&view=client&…`) ;
- éditeur Mockz Print (`?app=print&p=…`) et vue client Print (`?app=print&view=client&p=…`).

## 2. Vérifications automatiques

| Vérification | Résultat |
|---|---|
| `npx tsc --noEmit` | 0 erreur |
| `npx vitest run` | 9 fichiers, 115 tests passés |
| `npm run build` | OK (`✓ built in 3.40s`), avertissement attendu sur les gros chunks Three.js |
| Erreurs console Chromium | aucune sur les parcours testés |

## 3. Responsive 1440 / 1024 / 390 / 360

Toutes les mesures vérifient `document.documentElement.scrollWidth === innerWidth`.

| Écran | 1440 | 1024 | 390 | 360 |
|---|---|---|---|---|
| Tableau de bord | sw 1440, grille 3 colonnes | sw 1024, grille 2 colonnes (467,5 px) | sw 390, 1 colonne, cartes empilées | sw 360, en-tête et filtres sans débordement |
| Studio Espace | barre 72, scène confortable | barre 72, scène 696, inspecteur 342, `scrollWidth = clientWidth = 329` | barre 60, scène 354, inspecteur feuille 390, actions à 380 | barre 60, scène 328, inspecteur 360, actions à 350 |
| Vue client Espace | actions courte en-tête + libellés | idem | en-tête flottant 370, dock libellé visible | en-tête 340 (x 10 à 350), dock « Retour à l’éditeur » ou « Valider le bon à tirer » |
| Éditeur Print | barre 68, actions jusqu’à 1422, format + vues visibles | sw 1024, centre visible, actions compactes | en-tête 390, actions jusqu’à 380, livre + contrôles visibles | capsule de contrôles 332,6 px sans recadrage |
| Vue client Print | specs + actions libellées | barre d’actions compacte | `Valider le BAT` en premier dans la barre mobile | en-tête 344 (x 8 à 352), capsule de contrôles sans débordement |

À 390 et 360 px, les contrôles de page Print (`page`, ouverture, préréglages) restent entièrement visibles ; `Recentrer` et `360°` sont masqués dans la capsule mobile mais restent disponibles sur desktop et dans l’en-tête client Print.

## 4. Clavier et focus

- Contour global visible sur boutons, liens et rôles interactifs : `outline: 2px solid rgba(255, 195, 0, 0.7)`, `outline-offset: 2px`.
- Ordre de tabulation vérifié dans le studio Espace : après deux pressions de Tab, le focus passe sur une action de panneau puis sur « Retirer le panneau 1 », avec contour or visible dans les deux cas.
- Champs de formulaire : bordure or au focus, pas de suppression du repère visuel.
- Échap ferme la bibliothèque de visuels et les dialogues de confirmation ; le dialogue de confirmation place le focus sur le bouton principal.

## 5. Contrastes

Ratios calculés sur les tokens du design system :

| Paire | Ratio |
|---|---|
| `--mz-ink` sur fond | 16,43:1 |
| `--mz-ink` sur panneau | 15,87:1 |
| `--mz-muted` sur fond / panneau | 7,43:1 / 7,18:1 |
| `--mz-faint` ajusté `#8f7e6a` sur fond / panneau | 4,83:1 / 5,00:1 |
| Or `#ffc300` sur fond | 12,18:1 |
| Encre `#1c150e` sur or | 11,23:1 |
| Eyebrow `#c8a96e` sur panneau | 8,43:1 |
| Vert sauge `#9bb58f` sur panneau | 8,47:1 |
| Statut partagé / commenté | 9,52:1 / 8,44:1 |
| Texte d’erreur doux `#f0b6a4` sur panneau | 10,75:1 |

Le seul token sous 4,5:1 était `--mz-faint` (`#857665`, 4,46:1 sur fond et 4,30:1 sur panneau) ; il est passé à `#8f7e6a` (4,83:1 et 5,00:1).

## 6. Scène 3D et mouvements

- Scènes 3D Espace et Print rendues sans erreur console ; orbite, zoom, sélection de panneau, dépôt de visuel et navigation de pages testés dans Chromium.
- Le compteur `requestAnimationFrame` n’est pas exploitable dans Chromium headless (onglet considéré comme non visible, `rAF` suspendu, 0 image en 2 s). Aucun test de fréquence sur appareil réel n’a été fait.
- `prefers-reduced-motion` respecté ; les transitions d’état actif des étapes ne masquent pas le contenu.
- Point observé en QA headless : au tout premier affichage de la vue client Print, le canvas peut rester noir quelques instants ; après délai ou clic sur `Actualiser`, le livre apparaît correctement. À revérifier sur appareil réel.

## 7. Hygiène des données de test

Les documents Firestore créés pendant la QA ont été supprimés et vérifiés en 404 via l’API REST :

- `spaceShares/msJVLigRquL6wXRy` ;
- `projects/prj-my0abdwk-8p61` ;
- `projects/prj-my0ad3xj-nc7h` ;
- `projects/prj-my0ad4xj-nc7h`.

## 8. Limites restantes

- Les modales internes de Print (BAT, partage, finitions, commentaires) et le tiroir de commentaires Espace gardent leur style sombre antérieur ; ils fonctionnent mais ne sont pas passés sur toutes les courbes.
- Lecteur d’écran réel, Safari, Firefox et appareil physique non testés.
- Export vidéo toujours en WebM temps réel avec onglet visible.
- Récupération de clé d’espace et purge automatique des documents serveur orphelins : hors périmètre, documentées dans `PROJECT_OVERVIEW.md`.

## 9. Commits de la refonte

- `e9a1bf5` étape 3 : design system Atelier + courbes, studio Espace à quatre temps.
- `dd7feeb` tableau de bord unifié Mes projets.
- `2fcf7ec` modales Partager et Vidéo courbes.
- `f96241f` vue client Espace mobile, dock libellé, BAT courbe accessible.
- `3f86381` Print aligné et responsive.
- Commit final : documentation et ajustement de contraste `--mz-faint`.
