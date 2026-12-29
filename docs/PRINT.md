# Mockz Print : livret 3D, pages et exports

Documentation du studio Print (livret 3D). L'architecture générale est dans `PROJECT_OVERVIEW.md`, la feuille de route dans `docs/IDEES.md` et l'historique des lots dans `docs/montee-en-gamme/SUIVI.md`.

## 1. Modèle de données (`src/types/index.ts`, `src/print/`)

- `BookSettings` : format (`a5 | a4 | square | landscape`), `pageCount` (multiple de 2, 4 à 64), `currentSpread`, `openAngle`, papiers couverture / intérieur, ambiance, rotation auto.
- `PageSlot` : `index` (1 à N), `label`, `sublabel`, `side` (`cover-front | inside-left | inside-right | cover-back | page-left | page-right`), `imageUrl`, `title?` (titre affiché au sommaire), `template?` (`PageTemplateRef` : `layoutId`, `values`, `customName?`), `images?` (`PageImage[]`).
- `PageImage` : `url`, `fit` (`cover | contain`), `zoom` (1–3), `offsetX/offsetY` (±0,5), `rotation` (±180°), `brightness` / `contrast` (0,5–1,5), `saturation` (0–2).
- `BATApproval` : identité du signataire, spécifications, `batReference`, `revision?`, `pagesHash?` ; `ProjectData.batHistory?` : validations successives (la plus récente en tête).
- Formats réels : `src/print/printFormat.ts` (`PRINT_SIZES` en mm, `sheetSizeMm` = 2 pages côte à côte, `mmToPt`, `pxForMm`).

## 2. Pages et modèles (`pageTemplates.ts`, `pageImages.ts`, `pageRenderer.ts`)

- Sept modèles intégrés : `cover`, `section`, `text`, `quote`, `grid`, `contact`, `summary`. Rendu SVG aux dimensions réelles (`width="148mm"` + `viewBox 0 0 1000 H`), trois fonds (clair, sombre, kraft), couleur d'accent, champs titre / sous-titre / texte / pied de page.
- `svgToDataUrl` stocke le rendu dans `page.imageUrl`. Les zones d'images (`templateImageSlots`) dépendent du modèle : couverture = moitié haute, galerie = zone de contenu, autres = pleine page.
- Sommaire automatique : `buildSummaryEntries(pages)` liste les pages titrées (hors sommaire) ; `updateSummaryPages(pages, format)` régénère l'image des pages `summary` et renvoie le même tableau si rien ne change (pas de boucle dans `PrintStudio`).
- Modèles personnalisés : `mockz-print-templates-v1`, 24 maximum (`loadSavedPageTemplates`, `savePageTemplate`, `deletePageTemplate`).
- Visuels : `normalizePageImages` renvoie `images` si présent, sinon `imageUrl` (sauf page à modèle, dont l'`imageUrl` est le fond). `withPageImages` garde `imageUrl` = visuel du modèle ou première image. Cadres : 1 plein, 2 côte à côte, 3 une grande à gauche + deux à droite, 4 grille 2 × 2 (gouttière 2 %).
- Recadrage intelligent : luminance sur grille 24 × 24, énergie de gradient avec biais central → `focusFromLuminance`, `focusOffsets` recentre le point focal.
- Composition : `composePageCanvas(page, format, { widthPx, finish })` dessine le fond (modèle ou papier), puis chaque visuel clippé dans son cadre avec rotation et `ctx.filter`. `Book3D` utilise `createComposedPageTexture` dès qu'une page a un modèle ou des visuels multiples ; sinon chemin direct `loadUserTexture`.

## 3. Interface

- `Sidebar.tsx` : bouton « Modèles de pages » (en-tête), « Gabarit » et « Design » sur chaque carte, titre de page, badges « n img. » et « Modèle ».
- `PrintTemplatesModal.tsx` : galerie 7 modèles + « Mes modèles », édition des champs, accent, fond, aperçu en direct, page de destination, appliquer / enregistrer / supprimer.
- `PageDesignModal.tsx` : aperçu composite, titre, ajout multiple d'images, liste (monter / descendre / retirer), réglages du visuel sélectionné, « Recadrage intelligent », « Réinitialiser ».
- `PrintExportModal.tsx` (bouton Exporter de l'en-tête) : vues 3D PNG (vue actuelle, couverture, double page ouverte, détail), livret PDF (fond perdu 0 / 3 / 5 mm, traits de coupe, avertissement CMJN), plan de montage.
- `ProofreadBar.tsx` : alertes du correcteur, correction unitaire, « Tout corriger », phrases types ; intégré aux commentaires (`ClientCommentsModal`) et aux remarques BAT (`BATApprovalModal`).
- `BATApprovalModal.tsx` : certificat avec version, historique des BAT, alerte « BAT dépassé », bouton « Valider la version actuelle / une nouvelle version ».

## 4. Exports (`printExporters.ts`, `imposition.ts`, `pdfPages.ts`)

- **PDF du livret** : une page par volet, 150 dpi ; MediaBox = format + 2 × (fond perdu + marge de traits de 6 mm) ; l'œuvre couvre la zone fond perdu (recadrage des bords) ; traits de coupe aux quatre angles ; mention en marge « P. x · RVB (non CMJN) · fond perdu n mm » ; sujet du document « Livret n pages · fond perdu n mm · RVB (non CMJN) ». Aucune conversion CMJN : l'avertissement est explicite dans la modale.
- **Plan de montage** : `impositionSheets(N)` (N multiple de 4) : feuille k recto `[N − 2(k−1), 2k − 1]`, verso `[2k, N − 2k + 1]`. `buildMontagePageSvg` dessine une planche A4 portrait par feuille : cartouche (projet, client, format, feuille dépliée, feuille k / n), bloc Recto et bloc Verso avec aperçus clippés et badges de pages, pli central pointillé (libellé PLI sous la feuille), repères de coupe, consignes (retournement bords longs, pliage, agrafage 2 points, rognage 2 mm) ; rasterisée en 1240 px puis PDF.
- **Vues 3D** : `PrintStudio.handleCaptureView` place `currentSpread` / `openAngle`, attend la reconstruction des textures, cadence la caméra (`resetCamera`, `zoomBy`), capture `exportImage('png')`, puis restaure la vue.
- **Écrivain PDF** (`pdfPages.ts`) : objets 1 catalogue, 2 pages, 3 info, puis par page page / contenu / image (4 + 3i, 5 + 3i, 6 + 3i), JPEG `DCTDecode`, table xref exacte.

## 5. Correcteur (`spellcheck.ts`)

- `proofread(text)` : dictionnaire de fautes courantes (~80 entrées, accents compris, casse conservée), mots répétés, espaces multiples, espace manquante avant `; : ! ?` (heures et URL exclues), espace en trop avant `, .`, espace manquante après `, ; :` (avant lettre) et fin de phrase, majuscule en début de phrase. Alertes triées et sans chevauchement (24 max).
- `applySpellIssue`, `applyAllSpellIssues`, `autocorrect` (5 passes max pour les corrections en chaîne).
- `TEXT_SNIPPETS` : phrases types pour commentaires et remarques BAT.

## 6. Historique des BAT (`batHistory.ts`)

- `hashPages(pages)` : empreinte FNV-1a 8 caractères des pages (index, titre, `imageUrl`, visuels et réglages, modèle et valeurs).
- `recordBatApproval(history, approval, pages)` : révision suivante, empreinte figée, 30 entrées max.
- `isBatOutdated(approval, pages)` : vrai si l'empreinte validée diffère de la maquette actuelle.
- Stockage : `mockz_bat_history_<projectId>` (localStorage), `ProjectData.batHistory` (cloud Firestore, bundles, lecture / écriture / suppression dans `printProjects.ts`).

## 7. Persistance et limites

| Clé / champ | Contenu |
|---|---|
| `mockz_settings_<id>`, `mockz_pages_<id>`, `mockz_comments_<id>`, `mockz_bat_<id>` | données historiques du projet Print |
| `mockz_bat_history_<id>` | validations BAT (version, empreinte, date, signataire) |
| `mockz_print_meta_<id>`, `mockz_print_projects_index_v1` | méta et index multi-projets |
| `mockz-print-templates-v1` | modèles de pages personnalisés (24 max, partagés entre projets) |

| Élément | Bornes |
|---|---|
| Pages | 4 à 64, multiples de 2 (±4) ; plan de montage : multiple de 4 |
| Visuels par page | 1 à 4 ; zoom 1–3 ; cadrage ±50 % ; rotation ±180° ; luminosité / contraste 0,5–1,5 ; saturation 0–2 |
| Export PDF | 150 dpi ; fond perdu 0 / 3 / 5 mm ; marge de traits 6 mm |
| BAT | 30 entrées d'historique par projet |

## 8. Tests

- `tests/pageTemplates.test.ts` (7) : modèles, SVG par format, cadres d'images, sommaire automatique, modèles personnalisés, renumérotation.
- `tests/pageImages.test.ts` (8) : assainissement, ajout / retrait / déplacement, cadres, rectangle de dessin, point focal, filtres.
- `tests/imposition.test.ts` (5) : imposition, unicité des pages, façonnage, planche SVG, dimensions et conversions.
- `tests/printPdf.test.ts` (4) : PDF multi-pages, xref, accents, document vide.
- `tests/spellcheck.test.ts` (5) : fautes, ponctuation, heures / URL, correction complète, phrases types.
- `tests/batHistory.test.ts` (5) : empreinte, révisions, BAT dépassé, stockage, libellés.

QA navigateur de la phase 4 (voir SUIVI, lots U à X) : modèles et sommaire, design de page et 3D composée, +4 / −4 pages, exports PNG / PDF / plan de montage vérifiés fichiers et visuellement, correcteur et historique BAT, audits modales 1440 / 390 sans débordement.
