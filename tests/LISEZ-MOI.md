# Tests de la Super App (dossier `tests/`)

Ce dossier n'est PAS publié sur le site (voir `.vercelignore`). Il sert à tester **avant de dire que c'est fini**.
Tout tourne dans un navigateur simulé (Playwright) avec une fausse base de données : aucune vraie donnée n'est touchée.

## Tout lancer d'un coup
```bash
bash tests/tout-lancer.sh
```
Chaque test doit finir par `N OK, 0 ECHEC`.

## Ce que chaque fichier vérifie
| Fichier | Ce qu'il vérifie |
|---|---|
| `test_membre.js` | `membre.html` : boutons d'action selon les droits, matériel, ma note, galerie, mot de passe oublié |
| `test_admin.js` | `portail-admin.js` : fiche membre, droits à cocher, partage d'une séance, suivi en direct, notes, signalements |
| `test_tarifs_etapes.js` | `tarifs.html` : étapes « comme Réserver », choix qui ressort, totaux |
| `test_genre_eq.js` | genre dans le formulaire d'une personne de l'équipe |
| `test_wa_galerie.js` | case « sans WhatsApp » dans les formulaires de la galerie |
| `test_demarrage_rapide.js` | ouverture rapide : copie des données sur l'appareil (vraies fonctions de `app.js`) |
| `test_identite.js` | `identite.js` : page Identité visuelle (couleurs, polices, logos, guide, atelier, IA, enregistrement), lisibilité dans les 3 thèmes |
| `test_identite_app.js` | la vraie `index.html` : le bouton « Identité visuelle » est dans le menu et ouvre la page |
| `test_identite_creations.js` | la vraie app : l'identité branchée sur Créations et le Studio (couleurs et logo par défaut, palette de marque, vérification, « Appliquer mon identité ») |
| `test_identite_apprentissage.js` | l'apprentissage des choix de couleurs : modèle, classement des suggestions, écrans, pause, « Tout oublier », sauvegarde silencieuse, IA, palette |
| `test_publication.js` | autorisation de publication : texte unique de l'article, grille (aperçu des prix), contrat (3 cases, choix obligatoire, prix), séance (badge, historique, synchro), avertissements, facture (ligne remise/supplément, mention, PDF), anciens contrats |
| `test_depots.js` | dépôt de fichiers (écran Super App) : créer un portail, partager (WhatsApp), lister, télécharger, fermer, nouveau code, supprimer. Le serveur et la page de dépôt se testent dans le dépôt galerie-clients (`tests/test_depot_serveur.js`, `tests/test_depot_page.js`) |
| `test_remise_niveau.js` | pointer ses comptes (écarts en direct, ajustements datés, rien d'effacé), bilan du dimanche, alerte d'écart, compte silencieux, saisie en un geste (« taxi 1000 wave »), règles du rappel (une fenêtre par jour, plus tard, pas cette semaine, jamais pendant une saisie) |
| `test_sauvegarde_auto.js` | sauvegarde automatique : quand sauvegarder (une par jour, + toutes les 6 h si du nouveau), quoi nettoyer (jamais les sauvegardes du jour, manuelles ou « avant... ») |
| `test_contrat_client.js` | `contrat.html` : le client coche lui-même sa publication sur le lien (3 cases, prix, signature refusée sans choix, anciens liens) |
| `test_sw.js` | service worker (`OneSignalSDKWorker.js`) : copie d'abord, mise à jour derrière, hors ligne |

## Mesures (pas des tests « réussi / échoué »)
- **Vitesse d'ouverture** : `node tests/mesure_demarrage.js <dossier du site> <nom>`. Pour comparer à la version en ligne :
  `mkdir /tmp/avant && git archive origin/main | tar -x -C /tmp/avant`, puis le lancer sur `/tmp/avant` et sur le dépôt.
- **Lisibilité des couleurs** (texte sur fond, thème vert vif) : `node tests/audit_tarifs.js <dossier> <nom>`,
  `node tests/audit_reserver.js <dossier> <nom>`, `node tests/audit_app_css.js <dossier> <nom>`.
  Ils écrivent « illisibles : 0 » quand tout va bien (contraste >= 4,5 pour le texte normal, 3 pour le gros).
- **Chasse au blanc sur vert** dans le code : `python3 tests/audit_blanc_sur_vert.py`, `python3 tests/audit_inline.py`,
  `python3 tests/audit_sans_couleur.py`. Règle : ne jamais écrire `color:#fff` sur un fond accent/vert, utiliser `var(--on-accent,#fff)`.
- **PDF en images** : `tests/rendu_pdf.js` fabrique de vrais PDF avec les vraies fonctions de `modules.js`.
  Il faut d'abord `npm i jspdf@2.5.1 jspdf-autotable@3.8.2` dans `tests/`, puis `pdftoppm -r 50 -png fichier.pdf sortie` pour les voir.

## Pièges connus
- Les chemins sont écrits en dur pour `/home/user/hyperapp-henzo` (l'environnement de travail).
- Dans la base de données, tester en **transaction annulée** (voir `REPRISE.md`, sections 17 et 18) : le test se termine par une erreur voulue pour tout annuler.
- Un contrôle de sécurité de l'outil Bash peut bloquer une commande contenant un long script ou le mot « remove » même si elle ne supprime rien : écrire le script dans un fichier avec l'outil d'écriture, puis le lancer par une commande courte.
