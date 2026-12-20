# Préférences de Henzo (look, rangement, façon de travailler)

À LIRE AVANT de toucher à l'interface. Valable pour toute IA. Règle d'or : quand Henzo corrige quelque chose et que le résultat est accepté, ajoute ici la règle générale (une ligne).

## Façon de parler et de travailler
- Français simple, phrases courtes, sans emojis.
- Dire honnêtement ce qui n'est pas vérifié (le bac à sable ne joint pas Render ni galerie-client.henzostudio.com).
- Tout tester avant de dire que c'est fait.
- SQL / base de données : demander la permission à Henzo avant.
- Fusion dans `main` : seulement après un « fusionne » explicite, à chaque fois. Après fusion : vérifier HEAD = origin/main, statut Vercel, et comparer les fichiers en ligne.
- Ne jamais supprimer automatiquement : corbeille + confirmation.
- Ne jamais donner le mot de passe admin de la galerie aux membres d'équipe.
- Tout doit finir dans `main` avec `REPRISE.md` à jour (Henzo change souvent d'IA ou de compte).

## Look
- Style sombre « Vert profond » (accent lime #b6d86a, fond #141c16). Réutiliser les composants existants : cartes `.ag-coffre` / `.item-card`, pastilles `.ag-pills`, tuiles d'actions `.ag-actions` + `.ag-act` (icône ronde + petit nom dessous).
- Pas de logo IA / étincelles ajouté par nous.

## Rangement des boutons (important)
- Boutons d'action d'un écran : en tuiles d'icônes alignées (`.ag-actions`, 4 par ligne), JAMAIS une pile ou une grille de gros boutons texte.
- Les boutons importants en HAUT de l'écran, pas au fond d'une longue liste.
- Suppression : rouge, séparée, derrière « Plus d'options » ou confirmation.
- Boutons bien espacés, zone de toucher d'au moins 44 px. La croix × des fenêtres doit réagir au premier toucher (rien ne doit la recouvrir).

## Menus et filtres
- Un menu pour changer de vue + une liste déroulante « Filtre » par vue. Pas de longues sections à dérouler.
- Noms : « Galeries clients » et « Dépôt de fichiers lourds ».

## Galeries et fichiers
- Sélection comme une vraie galerie : rond à cocher, un toucher bascule la sélection dès qu'il y en a une, barre fixe en bas (nombre, Télécharger, Supprimer, ×), Tout sélectionner.
- Vraies miniatures de photos (RAW : JPEG intégré). Défilement infini sans perdre la position. Visionneuse : glisser, zoom, supprimer, télécharger.
- Actualisation en direct et barres de progression en temps réel.
- Aperçus rapides.

## Déploiement
- App : Vercel déploie depuis `main` automatiquement. Serveur galerie : Render, déploiement manuel par Henzo uniquement.
