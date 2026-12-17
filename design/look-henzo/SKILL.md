---
name: look-henzo
description: Le look visuel de la Super App Henzo (thème « Graphite » : gris anthracite, vert citron, sombre, très arrondi, lisible sur téléphone). À utiliser dès qu'on demande de créer ou refaire un écran, une page, une application ou une maquette « dans mon style », « comme la Super App » ou « avec mon look ».
---

# Le look Henzo (thème Graphite)

**Mission : reproduire à l'identique le look de la Super App de Henzo, sans qu'il ait à le réexpliquer.**
Utilise `tokens.css` (copie-le tel quel dans le projet) et regarde `exemple.html` : c'est l'étalon. Si une règle ci-dessous contredit ton instinct, la règle gagne.

## L'esprit en une phrase
Un écran de téléphone sombre et calme : des cartes gris anthracite très arrondies, de grands chiffres blancs, **une seule couleur vive : le vert citron `#b6f23a`**, des traits presque invisibles, beaucoup d'air, des boutons larges faciles à toucher.

## Couleurs (jamais d'autres)
| Rôle | Valeur |
|---|---|
| Fond de page | `#141414` (avec un très léger halo citron en haut à droite et en bas à gauche) |
| Feuille / fond 2 | `#1a1a1a` |
| Cartes | `#202020`, au survol / champs `#262626`, tuiles d'icône `#2e2e2e` |
| Texte | blanc `#fff` ; secondaire `#dcdcdc` ; **discret `#8e8e8e`** |
| Accent | vert citron `#b6f23a` (clair `#c9f76a`, foncé `#7fae1c`). Texte posé dessus : `#0d0f0c` |
| Rouge (dépense, danger) | `#ff7b7b` — jaune (attention) `#f5c542` |
| Traits | blanc à 7 % (`rgba(255,255,255,.07)`) ou 11 % ; **jamais de gris plein, jamais de noir pur ni de blanc pur en fond** |

Règle d'or : **une seule couleur forte par écran** (le citron). Les montants qui sortent sont rouges, ceux qui entrent sont citron, tout le reste est blanc ou gris.

## Forme
- Police **Inter** partout (400, 500, 600, 700, 800). Titres en 700-800, serrés (`letter-spacing:-.3px`). Petits libellés de carte : MAJUSCULES, espacés (`.1em`), 13 px, discrets.
- Chiffres d'argent : énormes (42-44 px, 800) avec l'unité en petit et pâle à côté (« 0 FCFA »).
- **Arrondis généreux** : feuille du bas 28 px, grande carte 24 px, cartes et boutons 18 px, champs 12 px, pastilles 999 px.
- Pas d'ombres lourdes. Seulement : une lueur citron sous le bouton principal, et une lueur rouge très douce sous « Supprimer ».
- Icônes : traits fins (épaisseur 1,75), bouts et angles arrondis, taille 20-30 px, couleur du texte. Jamais d'emoji dans l'interface.
- Mobile d'abord : cibles tactiles ≥ 48 px de haut, écran à une colonne, marges 16-20 px.

## Les briques (voir tokens.css)
1. **Feuille du bas** (`.sheet`) : monte du bas, coins hauts 28 px, croix « × » en haut à droite, en haut une **pastille d'aide** (`.pill`, contour fin, icône « i »).
2. **Grande carte héros** (`.hero`) : dégradé gris `#2c2c2c → #171717`, **halo vert citron flou en haut à droite**, petit libellé en majuscules, chiffre géant, puis 2-3 infos en colonnes (nom discret au-dessus, valeur en gras en dessous). Petit bouton « œil » carré arrondi teinté citron dans le coin.
3. **Bandeau d'info** (`.tip`) : tirets fins citron, fond citron à 8 %, texte centré en gras.
4. **Trois actions rondes** (`.actions3`) : pastilles larges (64 px, rayon 28), la principale en **dégradé citron** avec « + », les autres grises à contour fin ; le libellé en gris sous chaque pastille.
5. **Boutons en grille** (`.grid2`) : 2 colonnes, contour fin, texte 18 px ; le bouton dangereux : texte et contour rouges, lueur rouge douce.
6. **Liste** (`.item`) : carte arrondie, tuile d'icône carrée à gauche, titre en gras + détail discret, montant à droite en 800 (rouge si dépense, citron si entrée).
7. **Titres de section** : 26 px, 800, avec de l'air au-dessus.
8. **Étiquettes d'état** (`.badge`) : pastille, fond de la couleur à 22 %, texte de la couleur.

## À éviter absolument
Fonds blancs ou bleus, dégradés violets, ombres noires épaisses, bordures grises pleines, coins carrés, plusieurs couleurs vives, textes gris sur fond gris trop faible (le texte discret doit rester lisible : `#8e8e8e` sur `#202020` minimum), emojis, polices fantaisie.

## Quand on te demande un écran
1. Reprends `tokens.css` sans le modifier.
2. Assemble l'écran uniquement avec les briques ci-dessus.
3. Vérifie à la fin : une seule couleur vive, arrondis partout, texte lisible, boutons ≥ 48 px, rendu à 390 px de large.
4. Dis à Henzo ce que tu as repris du look ; il pourra ensuite ajuster à sa guise.

## Variante claire ou autre ambiance
Seulement si Henzo le demande explicitement. Par défaut : toujours ce thème sombre Graphite.
