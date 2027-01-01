# Préférences de Henzo (look, rangement, façon de travailler)

À LIRE AVANT de toucher à l'interface. Valable pour toute IA. Règle d'or : quand Henzo corrige quelque chose et que le résultat est accepté, ajoute ici la règle générale (une ligne).

## La méthode de Henzo (ne pas lui faire répéter)
Henzo valide une fois ; la règle vaut ensuite partout. Avant de livrer un écran, passer toute cette liste.

### Un nouvel écran se compare à la « Galerie clients » (le modèle)
- Avant de coder : ouvrir l'écran équivalent de la galerie clients (`galerie.js`) et noter tout ce qu'il a. Le nouvel écran doit avoir les mêmes actions, sans que Henzo le demande.
- Fiche d'un élément : actions en tuiles (Actualiser, Fermer/Rouvrir, Voir, Renommer, code, délai...), envoi WhatsApp et Copier.
- **Supprimer doit se voir** sur la fiche, comme dans la galerie : « Mettre à la corbeille (récupérable) » puis « Supprimer définitivement » (rouge, avec confirmation). Ne pas les cacher dans « Plus d'options ».
- Liste : filtre avec « Corbeille » ; dans la corbeille : « Restaurer » et « Supprimer définitivement ».
- Fichiers : sélection multiple, barre du bas, vraies miniatures, visionneuse, progression en direct.

### Gros transferts (téléchargement, envoi)
- On ne perd JAMAIS un transfert : erreur, coupure ou PC éteint, on relance et ça continue sur ce qui manque.
- Une seule autorisation au début (choisir le dossier d'abord), jamais une question par fichier.
- Ce qui est déjà dans le dossier n'est pas retéléchargé.
- Toujours : barre de progression, fichier N sur M, bouton Annuler qui coupe vraiment, bouton Reprendre.
- En cas d'échec, afficher la raison en français simple.

### Galerie clients : ce qui est décidé
- Photos toujours en qualité **originale** seulement : les exports Photoshop sont déjà optimisés. Ne pas proposer de « qualité moyenne ».
- La sélection du client, ce sont les **cœurs** (puis « Télécharger » dans le bandeau). Ne pas ajouter un deuxième système de cases à cocher.
- Un seul nom pour le client : « Ma sélection » (avec le cœur), et on lui explique à quoi il sert.
- Sur téléphone, aucun bouton ne doit être coupé ni recouvert : vérifier à 320, 360 et 412 px.

## Envoi et stockage : ce qui est décidé
- Avant un envoi, une fenêtre propose les traitements (doublons, visages, tri) : tous cochés de base, Henzo décoche.
- Pendant toute attente, l'écran dit ce qui se passe, seconde par seconde.
- La place restante est visible en haut de la galerie.
- Avant d'ajouter une fonction, vérifier si elle existe déjà sous un autre nom et le dire à Henzo.

### Essais et explications
- Tester sur ordinateur ET en taille téléphone. Dire ce qui n'a été testé qu'avec un faux serveur.
- Réglage à faire par Henzo (Cloudflare, Render, Supabase) : donner le bloc complet à coller, une étape à la fois, avec l'adresse réelle : `https://superapp.henzostudio.com` (app) et `https://galerie-client.henzostudio.com` (galerie).
- Henzo envoie des captures : répondre à ce qu'on voit dessus.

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
- Logo : seulement les fichiers de `logos/` (symbole « Option 2 » à double fente, toujours vert olive, filigranes à part). Ne jamais écrire HENZO en lettres à la place du logo, ni redessiner le symbole.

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

## Messages aux clients : toujours « vous »
- Tout message ou page que lit un client vouvoie, du début à la fin (jamais de mélange avec « tu »).
- Les messages à l’équipe et aux proches ne sont pas concernés.
- Galerie clients : pas de protection anti-vol (la galerie est privée, envoyée au client). Ne pas la proposer, sauf pour des photos montrées avant paiement.
- **Choix des photos à distance** (avant livraison) : le client ne reçoit jamais le RAW ni l'original. Les protections (filigrane, taille, clic droit, nom affiché, flou, code, délai) sont réglables par Henzo, portail par portail.
- Quand un client agit sur un lien (choix de photos), Henzo doit savoir QUI (nom + WhatsApp) et le voir en direct, avec statistiques et notifications.
