# REPRISE : où on en est (Super App Henzo Studio)

Ce fichier sert à reprendre le travail dans une NOUVELLE conversation (ou un autre compte) sans rien perdre.
Dépôt : `henzokoicy/hyperapp-henzo`. Site : https://hyperapp-henzo.vercel.app (Vercel déploie depuis `main`). Base : Supabase `lzxvktkryxizclkdetaa`.
Lis d'abord la section 0 (l'état exact), puis la section 1 (règles de Henzo), puis la section 7 (message de démarrage).

## 0. ÉTAT ACTUEL (mis à jour le 2 décembre 2026)
**Tout ce qui est décrit dans ce fichier est dans `main` (donc en ligne), sauf mention contraire.** Dernier commit déployé au moment de l'écriture : « Ouverture rapide... » (voir `git log -1`). Les sections 8 à 24 racontent, dans l'ordre, ce qui a été construit.
**Numéros de version (`?v=`)** : ne pas les recopier d'ici, les relire dans le code : `grep -o "[a-z0-9.-]*\.\(js\|css\)?v=[0-9]*" index.html argent.js membre.html tarifs.html reserver.html crm.js`. Au moment de l'écriture : `argent.js` v140, `app.js` v6, `snap-donnees.js` v1, `chargement.js` v4, `modules.js` v30, `styles.css` v8, `theme.css` v12 (dans `index.html`) ; `portail-admin.js` v8, `preparation.js` v40, `galerie.js` v10, `genre-prenom.js` v3, `tel-whatsapp.js` v2, `equipe.js` v5, `crm.js` v43 (dans `argent.js`) ; `membre.js` v8 (dans `membre.html`) ; `pages-theme.js` v4 et `charte-pages.css` v6 (dans `tarifs.html` et `reserver.html`).
**Dernières réalisations, dans l'ordre** : portail équipe (8) > menu « Gestion globale Henzo Studio » (9) > écran de chargement (10) > WhatsApp (11, 12) > prénom et genre (13) > Tarifs et Séances qui s'ouvrent (14) > PDF en vert profond (15) > checklist d'une séance = vraie checklist (16) > droits précis du portail (17) > suite des droits, NOTE AUTOMATIQUE, matériel, temps réel (18) > galerie client en lecture seule pour les membres (19) > « mot de passe oublié » du membre (20) > pages de tarifs rangées comme « Réserver ma séance » (21) > texte noir sur les boutons vert vif partout (22) > ouverture rapide de l'app (23). **Faits depuis : identité visuelle (24 à 27), devis (28), emplacements et compléments (29), emplacement temporaire (30), déplacements entre objets (31). L'identité visuelle est TERMINÉE et dans `main` : ne pas la refaire.**
**SQL déjà appliqué sur Supabase** (gardé dans `supabase/`) : `portail-equipe.sql`, `portail-equipe-2.sql`, `portail-droits.sql`, `portail-droits-2.sql`, `genre-prenom.sql`, plus les anciens (`checklist.sql`, `coffre*.sql`, `lien-paiement.sql`, `preuves-paiement.sql`, `proformas.sql`). Toujours : changements additifs, testés d'abord dans une transaction annulée, appliqués avec l'outil de migration SEULEMENT après l'accord de Henzo.
**Tests** : dossier `tests/` (voir `tests/LISEZ-MOI.md`). `bash tests/tout-lancer.sh` lance 7 suites (140 contrôles) ; elles doivent toutes finir par « 0 ECHEC ». Ce dossier n'est pas publié (`.vercelignore`).
**Ce que je ne peux pas vérifier depuis le serveur de travail** (à tester par Henzo sur son téléphone, APRÈS rechargement forcé) : WhatsApp sur Android, le rendu réel sur téléphone, l'impression des PDF/contrats depuis Android, `client.henzostudio.com`, un vrai membre du portail équipe avec des droits différents, l'envoi réel de l'e-mail « mot de passe oublié » (Henzo a enregistré l'adresse de `membre.html` dans Supabase > Authentication > URL Configuration), **les notifications push après le changement du service worker (section 23)**, la vitesse d'ouverture sur son vrai réseau (attendue : 3 ouvertures pour voir le gain), l'aspect des pages de tarifs avec ses vraies collections.
**Réglages Supabase** : adresse de `membre.html` autorisée dans les redirections (fait par Henzo). La protection « mots de passe piratés » est réservée à l'offre Pro : Henzo est en offre gratuite, donc à laisser de côté.
**Idées pas faites / à proposer** : déposer des photos dans la galerie client (il faut modifier le serveur galerie, autre dépôt, seulement avec l'accord de Henzo) ; regarder en image les PDF « liste clients » et « bilan » (passés en vert profond mais non rendus) ; PDF « idées IA » et « analyse IA » non touchés ; changer les poids de la note automatique (section 18) ; prénom/genre dans la galerie ; la nouvelle partie IDENTITÉ VISUELLE (section 24).
**Par où reprendre** : tout ce qui est décrit dans les sections 8 à 31 est FAIT et dans `main`. Avant de proposer quoi que ce soit, relire les sections « PAS ENCORE FAIT » (25, 26, 27, 29) et vérifier dans le code que ce n'est pas déjà fait. Henzo veut qu'on fusionne toujours dans `main` après les tests (voir section 1). Idées restantes : photo/emplacement propres à un complément ; glisser-déposer d'un objet DANS un autre (on a mis des boutons et « Choisir plusieurs » à la place) ; galerie client (autre dépôt, accord de Henzo) ; PDF « idées IA » et « analyse IA » ; poids de la note automatique ; les 4 modèles du kit d'identité comme modèles dans Créations.
**Quirk de l'outil** : un contrôle de sécurité de l'outil Bash peut refuser une commande (même sans suppression) quand elle contient un long script ou certains mots (« remove »). Remède : écrire le script dans un fichier avec l'outil d'écriture, puis le lancer par une commande courte.

## 1. Règles de travail avec Henzo (à respecter)
- Parler en **français simple**, phrases courtes, pas de jargon.
- **Toujours tester** (Playwright, navigateur simulé) avant de dire que c'est fini.
- **RÈGLE MISE À JOUR (3 décembre 2026) : Henzo veut qu'on fusionne dans `main` TOUJOURS, à chaque livraison, sans lui redemander** (son appli installée ne voit que `main`, et on corrige après si besoin). Condition : les tests passent (`bash tests/tout-lancer.sh`, 0 ECHEC) ; sinon ne pas fusionner et le dire. Travailler sur la branche de la session, puis fusionner dans **`main`** (fast-forward). Avant : toujours donner le lien d'essai Vercel de la branche. Ensuite vérifier `HEAD = origin/main` et l'état du déploiement (`gh api repos/henzokoicy/hyperapp-henzo/commits/<sha>/status`).
- Le site en ligne est parfois inaccessible depuis le serveur de travail (réseau limité) : si on ne peut pas le vérifier, le dire honnêtement ; sinon comparer les fichiers en ligne avec ceux du dépôt. Dire à Henzo de recharger en forçant.
- Henzo veut qu'on **lui demande** toute autorisation (SQL Supabase, migrations, réseau) : ne jamais supposer. Pas d'emojis, français simple.
- **Aucun emoji à l'écran** : icônes à traits fins (`agIcon('nom', taille)`), couleur du thème. `sans-emoji.js` remplace ceux qui restent.
- Design : épuré, doux, boutons grands (44 px), pas de boutons qui se chevauchent, titres en gras.
- Quand Henzo hésite : **proposer 3 maquettes (images)** et attendre son choix avant de coder.
- Ne pas mélanger la **Super App** (`hyperapp-henzo`) et **Henzo Cloud** (`Henzo-Cloud`) : deux dépôts séparés. Ne toucher à Henzo Cloud que si demandé.
- Après chaque changement de fichier JS : monter le numéro de version (`?v=N`) : `argent.js?v=` dans `index.html`, `preparation.js?v=` etc. dans `argent.js` (chargeurs), sinon le téléphone garde l'ancien.
- Base de données : Supabase, projet **HyperApp Henzo** (`lzxvktkryxizclkdetaa`). Changements **additifs** seulement (`add column if not exists`), appliqués avec l'outil de migration, puis **notés dans `supabase/*.sql`**.

## 2. Ce qui est fait (résumé)
- **Factures** (`factures.js`) : pro forma, acompte, finale, simple, reçu, avoir, en chaîne, PDF, WhatsApp. Table `proformas`.
- **Formation + Booster** (`formation.js`) : leçons « Facturer sans paniquer », carte Booster et leçon du jour sur l'Accueil.
- **Checklist** (`preparation.js`, ~2000 lignes, tout dans une fonction anonyme ; les fonctions utiles sont exposées par `window.pr...`) :
  - Création : choix « vide » ou « éléments proposés » (modèle ou IA).
  - Kits : liste simple + un écran par objet + un écran par élément dedans ; éléments dedans ; sous-kits (copies) ; détails, quantités, photos (prendre/choisir + recadrer + voir en grand) ; sac de rangement par chose ; sacs dans des grands sacs, couleur et photo par sac ; cadenas anti-suppression (`kits.protege`) ; boutons Majuscules / Première lettre / Chaque mot.
  - Dans la checklist : cases, « pas besoin », « posé à », photos, dupliquer, monter/descendre, glisser pour déplacer (`glisser.js`), vues par catégorie / rangement / grand sac.
  - Jour J : heure de fin, « Événement terminé », rappels progressifs, vérification du retour (`preparations.suivi`).
  - Lien kit ↔ checklist : bouton « Modifier le kit » et « mettre à jour » (repères `kref`, `suivi.kits_vus`).
- **Mes liens**, **Coffre-fort**, **Légende des boutons**, **Centre d'aide** : liens/outils dans la barre de gauche (PC) et le tiroir (téléphone).
- **Brouillons automatiques** (`brouillon-auto.js`) : ce qu'on écrit dans les fenêtres est gardé et remis.
- **Navigation** (`argent.js`) : retour sur la même page et rouverture de l'outil ouvert.
- **Glisser** (`glisser.js`) : maintenir puis glisser, partout où il y a monter/descendre.

## 3. Où tout se trouve
- `index.html` : charge `sans-emoji.js`, `brouillon-auto.js`, `glisser.js`, `argent.js` ; `argent.js` charge ensuite les autres modules.
- Données de l'utilisateur dans `user_settings.user_preferences` (JSON) : `checklist_modeles`, `checklist_lieux`, `checklist_lieux_photos`, `checklist_lieux_couleurs`, `mes_liens`, `proforma_profil`…
- Aides communes : `agSheet(id, html)`, `agCloseSheet`, `agToast`, `agConfirm`, `agPrompt`, `agIcon`, `agEsc`, `dbInsert/dbUpdate/dbDelete`.

## 4. Tests à faire AU DÉBUT de la nouvelle conversation (pour vérifier qu'on part du bon état)
```bash
cd hyperapp-henzo && git fetch origin && git status -sb && git rev-parse HEAD origin/main
for f in $(git ls-files '*.js' | grep -v min.js); do node --check $f || echo "ERREUR $f"; done
grep -o "argent.js?v=[0-9]*" index.html
grep -o "preparation.js?v=[0-9]*" argent.js
```
Attendu : `HEAD` identique à `origin/main`, aucune « ERREUR », versions présentes (voir section 0 pour les numéros).

Vérifications à la main (chez Henzo, après rechargement forcé) :
1. Checklist > Nouvelle checklist : on doit choisir « Checklist vide » ou « Éléments proposés ».
2. Mes kits > un kit : liste d'objets, toucher ouvre l'écran de l'objet, « Retour » revient. Maintenir une ligne et glisser la déplace.
3. Un kit protégé : « Supprimer » est gris tant que le cadenas est fermé.
4. Une checklist avec un kit : bouton « Modifier le kit » ; après modification, bouton orange « Kit modifié : mettre à jour ».
5. Aucun emoji visible ; les icônes suivent le thème.

## 5. Ce qui existe DÉJÀ côté équipe (à regarder avant de construire)
- **`equipe.js` + `equipe.html`** : « Espace équipe » par **lien personnel secret** (`equipe.html?t=TOKEN`), **sans compte** : tâches, défis, bonus, évaluations. Tables : `equipe_taches`, `equipe_defis`, `equipe_defis_suivi`, `equipe_bonus`, `equipe_evals`.
- Tables **`studio_roles`** (nom, `perms[]`, `projects`, `builtin`), **`studio_members`** (`user_id`, `name`, `role`, `projects`, `active`, `email`), **`studio_audit`** : un système de membres/rôles/permissions déjà présent en base (3 membres, 4 rôles, 19 lignes d'audit). Ils ne semblent pas utilisés dans le code de la Super App : à vérifier (peut-être utilisés par Henzo Cloud). **Ne pas les casser.**
- La sécurité repose sur la RLS de Supabase (toutes les tables ont RLS activée).

## 6. (HISTORIQUE, FAIT) L'idée du portail pour l'équipe et les questions posées
Ce que Henzo veut (ses mots, résumés) :
- Un **portail** pour d'autres personnes, ou plutôt pour les **membres de son équipe** (maquilleuses, assistants…).
- Chaque membre **crée son compte**. Henzo, l'**admin**, **confirme**. Tant qu'il n'a pas confirmé : **aucun accès**.
- Une fois confirmé, Henzo donne des **droits** : **ce que chaque membre peut voir et gérer**. Il peut **retirer** des droits quand il veut.
- Les membres **n'ont accès à rien d'autre** de la Super App.
- Exemple : pour une séance, un assistant voit la **checklist** (les accessoires) et **vérifie** qu'on a tout pris.
- Henzo est admin : il gère tout et **limite les vues** selon les tâches.

**La nouvelle conversation doit POSER DES QUESTIONS avant tout** (par petits groupes, avec des choix simples). Questions à poser, par exemple :
1. Portail = une **autre page** (adresse séparée) ou la **même app** avec des écrans limités ? Les membres l'ouvrent sur téléphone ?
2. Connexion : e-mail + mot de passe, ou lien magique ? Reprendre l'**Espace équipe par lien secret** existant, ou le remplacer par de vrais comptes ?
3. Comment Henzo **valide** : une liste « en attente » avec Accepter / Refuser ? Notification ?
4. **Quels éléments** peuvent être partagés (checklists, séances, kits, clients, tâches, planning, galerie…) ? Par **séance** / par **checklist** / par **personne** ?
5. Niveaux de droits par élément : **voir seulement**, **cocher/valider**, **modifier**, **ajouter** ?
6. Les membres peuvent-ils **cocher** une checklist (l'assistant vérifie) et laisser une **note/photo** (« il manque… ») ? Henzo voit-il ça en direct ?
7. **Rôles** types (Assistant, Maquilleuse, Vidéaste…) avec droits par défaut, puis ajustement par personne ?
8. Ce que les membres ne doivent **jamais** voir : argent, clients, coffre-fort, prix, factures… (confirmer la liste).
9. **Journal** des actions (qui a coché quoi, quand) ? Retirer l'accès = immédiat ?
10. Réutiliser `studio_members` / `studio_roles` / `studio_audit` (déjà en base) ou repartir proprement ?

Ensuite seulement : proposer **3 façons de faire** (maquettes), faire choisir Henzo, puis coder par petites étapes testées, avec **sécurité côté base (RLS)** et pas seulement cachée à l'écran.

## 7. Message à coller au début de la nouvelle conversation
« Lis `REPRISE.md` à la racine du dépôt `hyperapp-henzo` (sections 0, 1 puis 7). Tout est dans `main`. Fais les tests de la section 4 (et `bash tests/tout-lancer.sh`), dis-moi l'état en français simple, puis demande-moi ce que je veux faire (la suite prévue est l'identité visuelle, section 24). Respecte mes règles (section 1) : tester avant de dire fini, ne fusionner dans `main` que si je dis « fusionne », me demander les autorisations (SQL, etc.), dire ce que tu ne peux pas vérifier en ligne. »

## 8. PORTAIL ÉQUIPE : ÉTAT (les questions de la section 6 ont été posées et traitées ; c'est CODÉ)
Choix de Henzo : même site, page à part pour les membres (`membre.html`), e-mail + mot de passe, validation par liste « en attente », rôles types + ajustement par personne, accès **par séance**, retrait **immédiat**, journal complet, repartir de nouvelles tables (`portail_*`, on ne touche PAS à `studio_*`).
- **Base** (déjà appliquée sur Supabase, SQL dans `supabase/portail-equipe.sql` et `portail-equipe-2.sql`) : `portail_roles`, `portail_membres`, `portail_acces` (par séance), `portail_coches`, `portail_journal`, `portail_kits`, `portail_taches`. RLS partout. Un membre ne lit JAMAIS directement `preparations`, `kits`, factures, clients : il passe par des fonctions qui ne renvoient que des champs choisis (`portail_mes_seances`, `portail_ma_seance`, `portail_mes_kits`, `portail_tache_maj`).
- **Membre** : `membre.html` + `membre.js` (inscription, attente, onglets Séances / Tâches / Kits, checklist à cocher, « Il manque » avec note + photo réduite).
- **Admin** : `portail-admin.js` (bouton « Portail équipe » dans le menu ; lien d'invitation ; en attente ; rôles ; fiche membre ; kits partagés ; tâches ; bouton « Partager avec l'équipe » et « Vérifications de l'équipe » dans chaque checklist ; journal).
- **Tests** : simulés avec Playwright (stub de la base) + contrôles RLS réels dans une transaction annulée. Aucun vrai compte membre créé.
- **Reste à faire par Henzo** : fusionner dans `main` ; activer la protection mots de passe piratés (Supabase, Authentication) ; autoriser l'adresse de `membre.html` dans les redirections e-mail (Authentication, URL Configuration) ; tester avec un vrai membre sur téléphone.
- **Pas fait / idées** : suivi en vrai temps réel (actuellement toutes les 15 s) ; sort de l'ancien Espace équipe par lien secret (`equipe.html`, gardé tel quel) ; réinitialisation du mot de passe d'un membre.
- **Règle de sécurité** : ne jamais ouvrir aux membres argent, factures, clients, numéros de téléphone, coffre-fort, « Mes données ». Toute nouvelle partie du portail passe par une fonction à champs choisis + un test RLS.

## 9. MENU RANGÉ : « Gestion globale Henzo Studio » (rien à voir avec le portail équipe)
Henzo voulait ranger la Super App : un seul groupe repliable qui rassemble tout ce qui gère son studio, dans la barre de gauche (PC) ET le tiroir du téléphone. Les titres de groupes sont en **grand et gras** (en MAJUSCULES : 15 px, 18 px pour le groupe principal), les rubriques en petites majuscules vertes.
- **Où c'est codé** : `argent.js`, tableau `AG_STUDIO` + `agStudioHtml(mode)` (une seule description pour les 2 menus). Pour déplacer un outil, modifier ce tableau.
- **Rubriques** : Séances et clients (Séances, Clients, Tarifs et devis) ; Factures et contrats (Factures, Contrats) ; Préparation (Checklists, Mes kits, Matériel) ; Image et création (Galerie, Moodboard, Créations, Marketing) ; Fichiers et liens (Fichiers, Mes liens, Lecteur d images, Coffre-fort : groupe à part, hors Gestion globale) ; Équipe (Espace équipe, Portail équipe).
- **Restent à leur place** : Argent (Comptes, Coffres, Objectifs, Historique), Idées (Notes, Business, Inspiration, Motivation), IA, Réglages et aide.
- **Changements liés** : Matériel sort du groupe Argent ; la page Checklist (`preparation.js`) est dans Studio (plus dans Idées) ; `portail-admin.js` n'ajoute plus son propre bouton (il est dans le groupe) ; nouvelles clés `agSideDo` : `kits` (prKits), `contrats` (ctListe), `equipe` (Clients > vue équipe), `portail`.
- **Tests** : page réelle `index.html` chargée avec une base simulée : 16 contrôles (groupes, 18 lignes, ordre, boutons, tiroir, titres, zéro erreur JS) + comparaison avec la version d'avant.
- **Pas vérifié** : aspect sur le vrai site et le vrai téléphone (je ne peux pas ouvrir le site en ligne) ; Matériel et Mes kits ont la même icône (sac).

## 10. ÉCRAN DE CHARGEMENT (chargement.js)
Écran sombre aux couleurs de l app : logo, pourcentage de 0 à 100 %, barre verte, phrase qui change. Le pourcentage = moyenne de 2 vrais chantiers : fichiers de l app (comptés) + connexion, profil, 9 tables de données. Ne ferme qu a 100 % des deux ; ferme tout de suite sans 100 % sur l écran de connexion ; sécurité : 8 s après les données, 20 s au maximum. Hooks : hzChargement.etape(p, texte) dans startApp (app.js) et bootstrap (modules.js). Testé sur la vraie page (13 contrôles). Pas vu sur le vrai téléphone.

## 11. WHATSAPP (personnaliser.js)
Tous les boutons WhatsApp passent par window.open (redéfini dans personnaliser.js pour appliquer la signature stylée). Les liens wa.me sont maintenant ouverts comme un VRAI lien cliqué (<a target=_blank rel=noopener>, hzOuvrirWhatsApp) : sur Android, Chrome ouvre alors directement l app WhatsApp ; avant, window.open ouvrait un onglet vide qui redirigeait puis se refermait sans envoyer. Si le geste du doigt est périmé (userActivation inactive), ouverture dans la page. NON vérifié sur un vrai téléphone Android.

## 12. NUMÉRO WHATSAPP DE PRÉFÉRENCE (tel-whatsapp.js + reserver.html)
Réservation client : champ « Votre numéro WhatsApp (de préférence) » + bouton « Je n'ai pas WhatsApp » (numéro normal). La demande transmet « Numéro sans WhatsApp : appeler ou envoyer un SMS. » dans son message. Super App : les formulaires de numéro (clientPhone, shootNewClientPhone, lienNewClientPhone, lienClientPhone, crmEPhone, eqEPhone) ont le libellé et la case « Ce numéro n'a pas WhatsApp ». Les numéros cochés sont dans user_preferences.tel_sans_wa : AUCUN changement de base. Avant d'ouvrir WhatsApp vers un de ces numéros : fenêtre Appeler, SMS ou Ouvrir quand même (garde dans hzOuvrirWhatsApp, personnaliser.js). Les réservations « sans WhatsApp » sont reconnues toutes seules (ces mots dans les notes de la séance). Pas fait : galerie.js (galTel, geTel), pay.html, colonne dédiée dans la table clients (à faire si Henzo autorise l'inspection de la base : il a refusé une lecture de la base dans cette session).

## 13. PRÉNOM ET GENRE DES CLIENTS (genre-prenom.js, chargé en dernier)
Règle de Henzo : les messages disent « Bonjour Jessica » (jamais « Bonjour Effi Jessica »), et l'app écrit « cliente » ou « client » selon le genre. Le genre et le prénom sont dans clients.crm (crm.genre = 'f' ou 'm', crm.appel = prénom utilisé dans les messages, qui existait déjà) : PAS de changement de la table clients. Le module devine d'après la civilité (Mme, M.), un dictionnaire de prénoms français et ivoiriens et des noms de famille connus (« Effi Jessica », « Marlène Kouassi » et « Brouh Aimée » donnent le bon prénom) ; genre inconnu = « client ». Il remplace crmFirst (utilisée par coFirst, msFirst, exFirst, ptPrenom...) et patche les messages qui prenaient tout le nom (modules.js, coach.js, galerie.js, contrats.js, outils.js, mood.js, formation.js, prochain-pas.js, marketing.js...). Formulaires : fiche client (crm.js : champ Genre + phrase « Prénom utilisé dans les messages »), formulaire client d'index.html, nouveau client d'une séance, nouveau client d'un lien de paiement (genre-prenom.js, enregistré via dbInsert/dbUpdate). Base (appliquée, SQL dans supabase/genre-prenom.sql) : reservations.prenom et reservations.genre + fonction creer_reservation3 (creer_reservation2 intacte). La page de réservation demande prénom, nom (facultatif), « Vous êtes : une femme / un homme » (facultatif) et retombe sur creer_reservation2 si creer_reservation3 manque. Une réservation acceptée (outils.js otAcceptResa) crée le client avec son prénom et son genre. Pas fait : tous les textes « client » de l'app ne sont pas passés au féminin (seulement les cartes de séances, le titre de la fiche, l'alerte WhatsApp) ; le prénom/genre ne sont pas dans les formulaires de l'équipe ni de la galerie.

## 14. TARIFS ET SÉANCES QUI S'OUVRENT, ÉLÉMENT OUVERT AU PREMIER PLAN (prix.js, seances-liste.js)
Règle de Henzo : tout ce qui est une liste d'éléments riches s'organise « comme les séances » : une ligne fermée propre, un toucher l'ouvre, le détail sort, des BOUTONS LARGES AVEC LEUR NOM (plus d'icônes seules), un seul ouvert à la fois. L'élément ouvert RESSORT : fond dégradé teinté de l'accent, double bord + halo, translateY(-1px), les autres s'estompent (opacité .62). Flèche : rond de 42 px, icône 22 px, trait 2.8, tournée vers le bas puis vers le haut à l'ouverture (« flèche douce »). Page Tarifs (prix.js) : chaque collection de la grille s'ouvre sur place (ses packs avec prix + boutons Ouvrir la collection / Aperçu client / Copier le lien) ; sur la page d'une collection chaque pack s'ouvre (éléments du pack via pxDetLines, marge, puis Modifier le pack, Mettre en vedette, Masquer, Dupliquer, Monter, Descendre : mêmes fonctions pxForm, pxSetVedette, pxTogglePack, pxDupPack, pxMovePack qu'avant). État : PX.openCollection / PX.openPack. Même style réutilisable : classes px-acc, px-sum, px-body, px-b (voir pxAccCss à la fin de prix.js). La page de réservation du client a le même principe pour les choix (halo, coche, animation). Tests : t9/test_tarifs.js (25 contrôles). Pas vu sur le vrai téléphone.

## 15. PDF et documents en style sombre « Vert profond » (décembre 2026)
Henzo trouvait les PDF « fondus dans le blanc ». Choix validé : style 2, vert profond (pas de noir pur).
Palette : fond `#141c16` (légère lueur olive en haut à droite), cartes `#1b261e`, lignes `#2f3f33`, texte `#eef1e8`, titres `#f4f7ee`, secondaire `#b9c3b0`, accent `#b6d86a`, bordure accent `#8a9a5b`. Tous les textes testés à 7:1 minimum (sauf mentions décoratives).
- **`pdf-charte.js`** : `hzPdf.sombre(doc)` (jsPDF). À appeler juste après `new jsPDF`. Traduit automatiquement toutes les couleurs claires du code existant (setTextColor / setFillColor / setDrawColor), peint le fond de chaque page (addPage enveloppé) et utilise le logo clair (`hzPdf.logo`). Branché dans `factures.js` (`pdfDoc`, `pdfRecu` : pro forma, acompte, facture, avoir, reçu) et `modules.js` (`genererRecuPDFClient`, reçu client).
- **`tarifs.html`** : bloc CSS « Vert profond » du PDF, logos clairs, `@page margin:0`, page A4 pleine (12 mm de marge intérieure, fond sombre).
- **Contrats** : `CT_CSS` (contrat-commun.js), `contrat.html`, `ctImprimer` (contrats.js) en sombre ; signatures posées sur une pastille claire pour rester visibles ; `@page{background}` pour les marges à l'impression.
- **Non changés (volontairement)** : PDF de rapports personnels (historique, idées/analyse IA, épargne, liste clients, bilan).
- Versions : argent.js v135, modules.js v28, pdf-charte.js v5, factures/contrats/contrat-commun v4.
- Tests : rendus réels via Playwright + jsPDF (npm) + `pdftoppm`. Non vérifiable ici : rendu sur le vrai téléphone / impression Android, anciens Chrome qui ignorent `@page{background}` (marges blanches, texte toujours lisible).

## 16. Checklist d'une séance = la vraie checklist (décembre 2026)
Avant : le bouton « Checklist » d'une séance ouvrait une petite liste à part (extras.js, `shoots.checklist`), sans kits et avec un autre look.
Maintenant : `prDepuisSeance(shootId)` (preparation.js) crée une vraie checklist (table `preparations`, `shoot_id` = la séance) avec les infos de la séance (nom client + type, date, heure, lieu, modèle « Séance photo »). Si l'ancienne petite checklist avait servi, ses éléments et ses coches sont repris. Rien à changer en base (la colonne `shoot_id` existait déjà).
- Bouton dans la carte séance (`exChecklistBtn`, extras.js) : « Créer la checklist » puis « Checklist 3/11 » ; il ouvre exactement la même fenêtre que la page Checklists (kits, rappels, IA, partage équipe...). Elle apparaît aussi dans la page Checklists.
- `prMajAccueil` rafraîchit aussi la liste des séances ; coach2.js regarde la vraie checklist quand elle existe.
- Test : scratchpad `t9/test_ck.js` (11 contrôles OK). Versions : argent v135, preparation v39, extras v7, coach2 v7.
- L'ancienne petite checklist (exCkOpen) reste dans le code comme secours si preparation.js n'est pas chargé.

## 17. DROITS PRÉCIS DU PORTAIL ÉQUIPE (décembre 2026)
Henzo trouvait les droits trop limités (4 lignes). Maintenant : une liste d'actions à cocher, vérifiées par la base.
- **Constat important** : avant, seuls les niveaux de checklist PAR SÉANCE (`portail_acces.droits.checklist`) étaient vérifiés par la base ; les « droits de base » étaient indicatifs.
- **Base** (SQL appliqué sur Supabase, testé avant dans une transaction annulée : 13 contrôles OK ; fichier `supabase/portail-droits.sql`) : table `portail_actions` (RLS : l'admin lit/nettoie, le membre lit les siennes, personne n'écrit en direct), colonne `portail_taches.photo_url`, fonctions `portail_agir(prep, type, item, note, photo)` (vérifie membre accepté + séance partagée + droit coché, sinon erreur 42501), `portail_mes_droits(prep)`, `portail_tache_creer`, `portail_tache_photo`, journal automatique (`action_<type>`).
- **Droits par séance** (booleans dans `portail_acces.droits`) : item_ajouter, item_retirer, valider_tout, retour, presence, arrive, termine, rapport, photo_joindre. **Droits globaux** (dans `portail_membres.droits`) : tache_creer, tache_joindre. Les actions du membre sont des PROPOSITIONS (lignes dans `portail_actions`) : elles ne modifient jamais la checklist de Henzo.
- **Admin** (`portail-admin.js`) : fiche membre et rôles = cases à cocher (ACT_SEANCE, ACT_GLOBAL) ; « Partager » une séance = niveau + cases par personne (premier partage : cases de base cochées d'office) ; « Vérifications de l'équipe » affiche les actions (arrivé, terminé, rapport, photos, propositions) ; journal avec les nouveaux libellés ; photo jointe à une tâche visible.
- **Membre** (`membre.js`, `membre.html`) : bloc « Ce que tu peux faire » dans une séance (seulement les boutons autorisés), bouton « Retirer ? » par élément, « Nouvelle tâche » et « Joindre une photo » dans l'onglet Tâches.
- **Tests** (scratchpad `t17/test_membre.js` 21 contrôles, `t17/test_admin.js` 17 contrôles) avec fausse base ; le test a trouvé et fait corriger un défaut (cases de base non cochées au premier partage).
- **Pas fait** : voir le nom du client et les notes de séance, matériel et galerie (structure des tables non lue : demander l'autorisation à Henzo avant de la lire en lecture seule). Non vérifié : vrai téléphone, vrai membre, vraie base avec un vrai compte membre (les tests de la base étaient sur de faux comptes annulés).

## 18. SUITE DES DROITS : client/notes, matériel, NOTE AUTOMATIQUE, temps réel, mot de passe (décembre 2026)
- **Base** (SQL appliqué, testé avant dans une transaction annulée : 22 contrôles OK ; fichier `supabase/portail-droits-2.sql`) : `portail_seance_infos(prep)` (nom du client SEULEMENT + notes de la séance, si droits `voir_client` / `voir_notes` cochés pour cette séance ; jamais le téléphone), `portail_mon_materiel()` (nom, catégorie, état : jamais prix/date d'achat/valeur/notes ; droit global `materiel_voir` ou `materiel_signaler`), table `portail_signalements` + `portail_materiel_signaler(id, type, note, photo)` (propositions : casse, perdu, a_reparer, etat ; ne modifient JAMAIS `materiel`), note automatique `portail_calcul_note` (interne) + `portail_notes(jours)` (admin) + `portail_ma_note(jours)` (le membre voit la sienne), temps réel activé sur `portail_coches` et `portail_actions`.
- **Note automatique** (0 à 100, 90 derniers jours) : tâches 40 pts (moitié faites, moitié à temps), assiduité 30 (séances partagées passées où la personne a agi), ponctualité 15 (arrivée avant l'heure + 10 min), fiabilité 15 (séances clôturées : terminée, checklist validée, rapport, retour matériel). Une partie sans donnée est ignorée ; aucune donnée = pas de note. Niveaux : >= 85 Excellent, >= 70 Très bien, >= 50 Correct, sinon À accompagner. Les poids sont dans la fonction SQL (à changer par une nouvelle migration).
- **Admin** (`portail-admin.js`) : pastille de note dans la liste des membres, bloc « Note automatique » dans la fiche, écran « Notes et classement de l'équipe », écran « Signalements de matériel » (Traité / Rouvrir), droits client/notes/matériel à cocher, bouton « Envoyer un lien pour changer son mot de passe » (e-mail Supabase, retour sur `membre.html`), suivi d'une séance EN DIRECT (canal temps réel + relecture de secours toutes les 30 s).
- **Membre** (`membre.js`) : infos de séance (client, notes), onglet Matériel (liste + « Signaler »), carte « Ma note » avec conseil sur le point faible (ton encourageant), écran « Nouveau mot de passe » (événement PASSWORD_RECOVERY ou `#type=recovery`).
- **Autres** : icône « trépied » pour Matériel (`argent.js`), PDF en vert profond pour historique, discussion IA, épargne IA (`modules.js`), liste clients (`modules.js`) et bilan (`extras.js`) ; genre dans le formulaire d'une personne de l'équipe (`genre-prenom.js`) ; case « sans WhatsApp » dans les formulaires de la galerie (`tel-whatsapp.js`, `galerie.js`).
- **Tests** : scratchpad `t17/` (membre 37, admin 29, genre équipe 8, WhatsApp galerie 7 contrôles) + rendu réel de 3 PDF en images. Non rendus : PDF liste clients et bilan (données trop complexes à simuler) ; ils utilisent le même outil `hzPdf.sombre`.
- **Pas fait** : la GALERIE pour les membres (aucune table de galerie : les photos sont dans les réglages ; décision de conception à prendre avec Henzo) ; `pay.html` n'a aucun champ de numéro (rien à changer). **À faire par Henzo dans Supabase** : protection mots de passe piratés ; adresse de `membre.html` dans les redirections e-mail (nécessaire aussi pour le lien « nouveau mot de passe »). Les PDF « idées IA » et « analyse IA » (modules.js) n'ont pas été touchés.

## 19. GALERIE CLIENT POUR LES MEMBRES : VOIR SEULEMENT (décembre 2026)
La galerie client est un SERVEUR À PART (`galerie-client.henzostudio.com`, autre dépôt) que `galerie.js` pilote avec le mot de passe admin ; les photos n'y sont pas dans la base de la Super App. On ne donne JAMAIS ce mot de passe aux membres et on ne touche pas à ce serveur sans accord de Henzo.
- **Choix de Henzo : « seulement voir », séance par séance.** Dans « Partager cette séance » (`portail-admin.js`), chaque membre a une liste « Galerie client à voir » (galeries lues avec `galList` / `galApi` de `galerie.js`, seulement si la Galerie est déjà connectée dans la Super App). Le lien complet (`galClientLink(code)`) et le nom sont rangés dans `portail_acces.droits` (`galerie_lien`, `galerie_nom`) : AUCUN changement de base.
- **Membre** (`membre.js`) : bouton « Voir la galerie photos » dans la séance, ouvert dans un nouvel onglet (`noopener`). Le lien n'est affiché que s'il commence par `https://` (un lien `javascript:` est refusé).
- **Limite à dire à Henzo** : le membre voit la galerie comme un client. Retirer le choix la cache dans le portail, mais un lien déjà copié marche tant que la galerie existe (pour le couper : changer le code de la galerie). Le comportement réel de la galerie côté client (sélection, favoris) n'est PAS vérifié (autre serveur). « Déposer des photos » n'est pas fait : il faudrait modifier le serveur galerie.
- Tests : `t17/test_admin.js` 33 contrôles, `t17/test_membre.js` 41 contrôles. Versions : portail-admin v8, membre v7, argent v139.

## 20. « MOT DE PASSE OUBLIÉ » POUR LE MEMBRE (décembre 2026)
Henzo ne peut pas toujours être devant l'ordinateur : le membre demande lui-même son lien. Écran de connexion de `membre.html` : bouton « Mot de passe oublié ? » (pas sur « Créer un compte ») > il écrit son e-mail (repris s'il l'avait déjà tapé) > e-mail Supabase (`resetPasswordForEmail`, retour sur `membre.html`) > le lien ouvre l'écran « Nouveau mot de passe » (section 18). Le message ne révèle pas si le compte existe. Le bouton de la fiche membre côté Henzo reste. Tests : `t17/test_membre.js` (49 contrôles). NÉCESSITE que Henzo autorise l'adresse de `membre.html` dans Supabase (Authentication > URL Configuration > Redirect URLs) ; sinon le lien renvoie vers la racine du site. Non vérifié : l'envoi réel de l'e-mail (dépend de Supabase).

## 21. PAGES DE TARIFS RANGÉES COMME « RÉSERVER MA SÉANCE » (décembre 2026)
Demande de Henzo : le fonctionnement et le rangement de `reserver.html` pour les autres pages de tarifs (`tarifs.html`, tout ce qui s'ouvre depuis cette page, y compris « Aperçu client » de l'app).
- **Rangement** : page avec plusieurs collections = « 1. Votre séance » (cartes 2 par ligne avec « À partir de X F », coche, + carte « Tout voir ») > « 2. Votre pack » > « 3. Vos options (facultatif) » > total en bas. Page d'UNE collection (`?c=slug`) = « 1. Votre pack » > « 2. Vos options ». Page « Tout voir » = titres sans numéro (toutes les collections empilées). Le rappel du choix (pastille avec coche) est à côté de chaque titre d'étape ; « 1 choisie » pour les options.
- **Effet de choix** (même style que `reserver.html`, bloc `<style id="choix">` dans `tarifs.html`) : le choix ressort (accent, halo, coche animée), les autres s'estompent, option colorée avec « Ajouté : X F », petite vibration, la page ne saute pas (position conservée). Changer de collection efface le pack choisi dans l'autre (comme Réserver), sauf sur « Tout voir ».
- **Code** : `tarifs.html` seulement (JS inline : `J`, `chip`, `buzz`, `prixMin`, `colHtml(c, withTitle, k)`, `tab`, `pick`, `qty`). PDF, offres, avis, créneaux, rdv non touchés.
- **Tests** : `t17/test_tarifs_etapes.js` (30 contrôles, vraie page avec fausse base, captures). Non vérifié : sur le vrai téléphone et avec les vraies données de Henzo (collections, bonus, offres, paiement de l'acompte), ni la génération du PDF.

## 22. TEXTE NOIR SUR LES BOUTONS VERTS, PARTOUT (décembre 2026)
Demande de Henzo : du texte BLANC sur un fond VERT VIF (thème graphite, accent `#b6f23a`) était illisible (ex. « Choisir Pack Solo Éclat » sur `tarifs.html`). Règle : sur un vert vif le texte est NOIR ; sur un vert foncé il reste clair.
- **Cause** : (1) des `color:#fff` écrits en dur sur des fonds accent/vert ; (2) la variable `--on-accent` (couleur du texte sur l'accent) n'existait pas pour le thème graphite ni pour les pages publiques (elles retombaient sur du blanc).
- **Correction** : 32 règles `color:#fff` remplacées par `var(--on-accent,#fff)` (ou `var(--on-green,#0d0f0c)` sur le vert « succès ») dans `styles.css`, `theme.css`, `tarifs.html`, `reserver.html`, `pay.html`, `partage.html`, `outils.js`, `equipe.js`, `modules.js`, `index.html` ; `--on-accent` ajouté au thème graphite (`theme.css`) ; `--on-green` ajouté à tous les thèmes (`theme.css`, `charte-pages.css`, thèmes calculés dans `argent.js`) ; thèmes calculés : `on-accent` choisi selon la clarté de l'accent ; pages publiques : `pages-theme.js` calcule `--on-accent` à partir de l'accent du thème de l'app. 22 dégradés accent > vert foncé passés en vert UNI (le noir n'était pas lisible sur le bout foncé du dégradé). Coches blanches (`stroke="#fff"`) : `currentColor` dans tarifs/reserver ; coche noire sur le vert « pris » de la checklist (`preparation.js`). Cartes « choisies » de tarifs/réservation : texte plein (`--txt`) au lieu de vert pâle.
- **Règle pour la suite** : ne JAMAIS écrire `color:#fff` sur un fond accent/vert : utiliser `var(--on-accent,#fff)`. Pour vérifier : scripts du scratchpad `t17/audit_blanc_sur_vert.py`, `audit_inline.py` (cherchent les blancs écrits en dur) et `contraste.js` + `analyse_contraste.py` (mesurent le contraste réel dans un navigateur, fond dégradé compris).
- **Mesures** (contraste texte/fond, seuil 4,5 pour le texte normal, 3 pour le gros) : tarifs avant 6 textes illisibles > après 0 ; réservation avant 1 > après 0 ; boutons de l'app thème graphite avant 8 (blanc sur vert à 1,3:1) > après 0, thèmes henzo et henzo-clair après 0. Non vérifié : les écrans de l'app autres que l'échantillon de boutons (onglets, boutons principaux, avatars, bulles de chat), les pages `pay.html`, `equipe.html`, `mood.html`, `partage.html` en vrai navigateur, les thèmes personnalisés créés par Henzo.

## 23. OUVERTURE RAPIDE DE L'APP (décembre 2026)
Problème de Henzo : l'écran de chargement est parfois trop long. Constat : l'app charge ~100 fichiers (~6 Mo) et 9 tables à CHAQUE ouverture ; un service worker existait déjà (dans `OneSignalSDKWorker.js`) mais en « réseau d'abord » (attend le serveur jusqu'à 6 s, copie seulement en secours) : il n'accélérait rien. (Correction : je l'avais d'abord pris à tort pour absent.)
- **Service worker** (`OneSignalSDKWorker.js`, la ligne `importScripts(OneSignal)` tout en bas est INTACTE) : fichiers (code, images, polices, bibliothèques CDN) = copie d'abord + mise à jour derrière (une seule version gardée par fichier) ; page d'accueil = réseau d'abord, copie après 2 s (était 6 s) ; `/api/`, base de données, IA, paiements, POST : jamais gardés ; cache `henzo-shell-v2` ; `clients.claim()` ajouté.
- **Données** (`snap-donnees.js` + `app.js`) : après chaque chargement réussi des 9 tables, une copie est gardée dans IndexedDB (base `henzo-donnees`, une entrée par compte). À l'ouverture suivante `startApp` utilise cette copie tout de suite (`init()` sans attendre le réseau), puis `hzActualiserEnFond()` recharge le vrai contenu et rafraîchit l'écran (pas si Henzo écrit dans un champ ou si une fenêtre est ouverte). `loadAllData` ne vide plus rien si une réponse est en erreur et n'écrit la copie que si les 9 réponses sont sans erreur. La copie est effacée à la déconnexion (`handleLogout`), jamais utilisée pour un autre compte, ignorée si d'une autre version. Si IndexedDB manque : chargement normal.
- **Écran de chargement** (`chargement.js` v4) : attend 250 ms de calme (au lieu de 600) et finit sa montée plus vite quand tout est prêt.
- **Mesure** (réseau simulé : 120 ms/fichier, 700 ms/demande base ; vraie `index.html`) : avant 5,2 s à chaque ouverture ; après 5,6 s (1re), 4,7 s (2e, la mémoire se remplit), 1,5 s dès la 3e. Scripts : scratchpad `t17/mesure_demarrage.js`, `t17/test_sw.js` (14 contrôles), `t17/test_demarrage_rapide.js` (21 contrôles).
- **Non vérifié** : le vrai téléphone et le vrai réseau mobile ; les notifications push (OneSignal : je n'ai pas pu les tester, seule la partie « fichiers » du service worker a changé) ; le comportement quand une mise à jour est mise en ligne (1 ouverture en retard possible si un numéro `?v=` n'a pas été monté : la mise à jour se fait derrière, la suivante est à jour).
- **Règle** : toujours monter `?v=N` d'un fichier modifié (comme avant) ; le service worker sert la copie d'abord, donc sans ça la nouvelle version n'arrive qu'à l'ouverture d'après.
- **Confidentialité** : la copie contient les données de l'app (clients, séances, argent) sur l'appareil de Henzo, comme le fait déjà le stockage local ; effacée à la déconnexion.

## 24. IDENTITÉ VISUELLE ET GUIDE D'ÉDITION : CAHIER DES CHARGES DE HENZO (première version CODÉE : voir la section 25)
Henzo veut une partie de la Super App qui est sa MÉMOIRE DE MARQUE : pour que tout ce qu'il crée (retouches, visuels, publications, tenues même) garde sa « patte » et qu'on le reconnaisse sans qu'il ait à se nommer.
- **Contenu voulu** : roue des couleurs de SA marque (codes et nuances) à côté d'une roue de couleurs générale (pour choisir précisément pendant une retouche, ex. changer le fond d'un studio) ; ses polices (nom, QUAND les utiliser, fichiers à télécharger) ; ses logos en taille réelle à télécharger ; guides et suggestions de l'IA sur la retouche et les couleurs ; cours/guides structurés ; pouvoir aussi s'en écarter pour tester d'autres idées en gardant sa ligne.
- **Connexion** (choix : « partout ») : l'IA, les idées de publication, les descriptions et les visuels s'appuient sur l'identité visuelle (apprentissage à partir de ses données et de sa marque).
- **Source** : un ZIP d'identité visuelle que Henzo enverra DANS LA CONVERSATION (il explique polices, usages, couleurs). Henzo veut aussi qu'on lui pose des questions à choix (pastilles) pour structurer ses idées : à faire en début de session avant de coder, puis 3 maquettes (règle section 1).
- **Ordre décidé** : chargement rapide d'abord (fait, section 23), puis identité visuelle.
- **Aussi demandé ce jour** : démarches d'entreprise en Côte d'Ivoire (réponse donnée dans le chat : CEPICI guichet unique, RCCM + DFE, « entreprenant » ou entreprise individuelle ; coûts à confirmer au CEPICI ; rien à coder).

## 25. IDENTITÉ VISUELLE : PREMIÈRE VERSION (décembre 2026)
Henzo a envoyé son kit « Henzo Studio Kit Complet » (ZIP : 16 logos, 4 modèles réseaux sociaux, 3 polices, 2 guides PDF). Choix de Henzo : maquettes A + B + C ensemble ; UNE roue pour sa marque et UNE roue de toutes les couleurs ; l'IA commence par les suggestions de couleurs pour la retouche ; fichiers du kit ajoutés au dépôt.
- **Contenu du kit** : couleurs officielles = vert olive `#8a9a5b` (signature, le symbole est toujours en vert olive), noir profond `#0d0f0c`, blanc cassé `#f4f2ec`. Polices : Outfit (logo uniquement), Libre Franklin (titres et accroches), Inter (texte courant). Règles du logo : espace autour, jamais déformé, jamais d'autre couleur pour le symbole, minimum 120 px (logo) / 24 px (symbole), version claire sur fond sombre et inversement, filigrane blanc sur photo sombre / noir sur photo claire. Les `logos/` et `polices/` de l'app étaient DÉJÀ identiques au kit.
- **Fichiers ajoutés** : `identite/` (4 modèles dans `identite/modeles/`, `Henzo-Studio-Guide-Logo.pdf`, `identite/polices/*.ttf`, `Henzo-Studio-Kit-Complet.zip`, 4,3 Mo au total).
- **Code** : `identite.js` (chargé par `argent.js`, v1). Entrée de menu « Identité visuelle » en tête du groupe « Image et création » (`AG_STUDIO`, clé `identite` dans `agSideDo` et `AG_TOOLS`), ouvre la fenêtre `#idvSheet` (`window.identiteOuvrir(vue)`). Vues : accueil (A), couleurs / polices / logos / guide (B, en onglets), atelier (C).
- **Couleurs** : roue de la marque = 3 couleurs x 5 nuances CALCULÉES (seules les 3 couleurs officielles viennent du kit ; c'est dit à l'écran) ; roue de toutes les couleurs (teinte au doigt + curseurs intensité/clarté). `accord(hex)` = 100 - 2,2 x écart de couleur (CIE Lab) avec la nuance la plus proche de la marque (>= 85 « Dans ma patte », >= 60 « Proche », >= 35 « S'éloigne », sinon « Hors de ma patte »). Suggestions = règles de couleur (mélange vers la marque, plus doux/profond/lumineux, complémentaire, voisines, triade) classées par accord ; conseils selon l'usage (fond, tenue, décor, accessoire, visuel) ; rappel : ne jamais changer la couleur naturelle de la peau.
- **IA** : bouton « Demander à l'IA » (si `iaHasKey()`), 3 couleurs avec code exact, via `callAI`. **IA partout** : `identite.js` enveloppe `window.ctxPrompt()` (utilisé par l'agent marketing, le studio de publication et `texte-local.js`) pour y ajouter `idvPrompt()` (couleurs, polices, style, règle de la peau).
- **Mes choix** : « Enregistrer ce choix » garde la couleur dans `user_preferences.idv_choix` (via `crmSavePrefs`) et dans `localStorage` ; reprendre / supprimer.
- **Tests** : `tests/test_identite.js` (72 contrôles, 3 thèmes, lisibilité mesurée) et `tests/test_identite_app.js` (la vraie `index.html` : bouton dans le menu, ouvre la page, polices chargées).
- **PAS ENCORE FAIT (à proposer à Henzo)** : (1) brancher l'identité sur les autres créations (Créations, Studio de publication : couleurs et polices proposées automatiquement, les 4 modèles utilisables dans l'app) ; (2) « apprentissage » : l'app apprend ses choix de couleurs enregistrés et les réutilise ; (3) guide de retouche plus riche (cours structurés, exemples avant/après avec ses photos) ; (4) texte « Ma patte en une phrase » modifiable ; (5) couleurs secondaires si Henzo en ajoute ; (6) idées de couleurs pour les tenues au quotidien ; (7) les suggestions de l'IA ne sont testées qu'avec une fausse IA : à essayer avec la vraie.
- **Non vérifié** : le rendu sur le vrai téléphone ; l'IA réelle ; la téléchargement réel du ZIP et des PDF sur Android.

## 26. IDENTITÉ BRANCHÉE SUR LES AUTRES CRÉATIONS (décembre 2026)
Demande de Henzo : « brancher l'identité sur les autres créations ». Fait dans `identite.js` (v2), `creations.js` (v10), `studio.js` (v12), `argent.js` (v142).
- **Constat** : « Créations » et « Studio de publication » utilisaient déjà une « Ma marque » (police = charte Libre Franklin + Inter, déjà la seule proposée) mais les COULEURS PAR DÉFAUT suivaient le thème de l'app (`stCouleurs` lisait `--deep` et `--accent` : en thème vert vif, les créations sortaient vert vif !) et le logo n'existait que si Henzo en ajoutait un.
- **Couleurs par défaut = ma marque** : `stCouleurs` (studio.js) est enveloppée par `identite.js` : sans choix de Henzo, fond `#0d0f0c`, texte `#f4f2ec`, accent `#8a9a5b` (`window.idvMarque`). Un choix fait à la main est gardé. `stMarqueDefaut().couleurs.texte` est maintenant vide (donc ma marque). Les anciennes couleurs enregistrées restent : la vérification les signale et « Appliquer mon identité » les remplace.
- **Logo par défaut** : `stLogoImg` est enveloppée : sans logo ajouté à la main, le logo de la marque (`logos/`) est utilisé, VERSION SELON LE FOND (fond sombre : logo clair ; fond clair : logo sombre, règle du kit). `crSignature` (Créations) prend le logo sombre sur fond clair (`clair`). Non traité : les autres endroits de `creations.js` qui dessinent le logo directement (en-tête de la couverture magazine, coin du cadre) gardent le logo clair.
- **Palette et vérification** (`window.idvPalHtml(id, reg)`, `idvPalApplique`, `idvPalCible`, `idvPalTout`, `idvPalVerif`) : dans l'éditeur de Créations (« Police et couleurs », id `crea`, 5 champs) et la fiche « Ma marque » du Studio (« Couleurs et logo », id `studio`, 3 champs) : 8 couleurs de marque à toucher (elles vont dans le champ choisi), liste ✓ / ! par champ avec l'accord (>= 60 % = « dans ma patte ») et un bouton « Prendre #xxxxxx » (une nuance du vert olive pour l'accent), lignes police et logo, bouton « Appliquer mon identité » (couleurs, fond clair, bordure, logo affiché). Dans le Studio, « Couleurs de l'app » est devenu « Remettre les couleurs de ma marque » et le logo de la marque est montré à la place de « Pas de logo ».
- **Tests** : `tests/test_identite_creations.js` (la vraie app, 24 contrôles) ; `tests/test_identite.js` (75) mesure aussi la palette dans les 3 thèmes. Aperçu : `tests/identite_creations.png` (non versionné).
- **PAS ENCORE FAIT** : les 4 modèles du kit comme modèles utilisables dans Créations ; les créations animées (`animations.js` : `anVueEdit`) n'ont pas la palette ; le Moodboard et la Galerie ne sont pas branchés ; l'« apprentissage » (réutiliser les choix de couleurs enregistrés dans l'atelier pour proposer des couleurs dans les créations) ; vérifier la police des textes libres de l'IA ; l'aspect réel sur un vrai visuel exporté n'a pas été regardé (seulement les réglages et l'éditeur).

## 27. APPRENTISSAGE DES CHOIX DE COULEURS (décembre 2026)
Demande de Henzo : « brancher l'apprentissage sur mes choix de couleurs ». Réponses de Henzo aux questions : apprendre de TOUT ce qu'il fait ; utiliser ce qui est appris dans les suggestions de l'atelier, la palette de Créations et Studio, et les textes/idées de l'IA ; voir et contrôler (bouton « Tout oublier »). Code : `identite.js` (v3), `argent.js` (v143).
- **Ce qui est appris** (poids) : couleur enregistrée dans l'atelier = 3 ; couleur gardée dans une création EXPORTÉE (`crImages` enveloppée) ou dans « Ma marque » ENREGISTRÉE (`stMarqueSave` enveloppée) = 2, seulement si elle n'est pas restée à la valeur par défaut de la marque, et une seule fois par combinaison de couleurs ; couleur prise dans la palette ou choisie dans une suggestion / par l'IA = 1 ; un choix effacé désapprend son poids. Les suggestions MONTRÉES et celles CHOISIES sont comptées par type (`sugg`). Rien d'autre : seulement des codes de couleur, jamais de photo.
- **Modèle** (`appris`, gardé dans `localStorage.idv_appris` et dans `user_preferences.idv_appris`, écriture silencieuse après 2 s via `prefsSilencieux`, SANS le message d'erreur de `crmSavePrefs`) : couleurs préférées (fusion des couleurs à moins de 7 d'écart Lab, 24 au plus, les anciens poids décroissent de 1,5 % à chaque choix), usages, intensité et clarté moyennes, `actif` (pause). Au démarrage (1,5 s après) on récupère la version des réglages si elle est plus récente (autre appareil). Données abîmées ou d'une autre version : ignorées (`validerAppris`).
- **Utilisation** : `suggestionsPerso` = 0,5 x accord avec la marque + 0,4 x goût (proximité avec mes préférées) + 10 x note du type de suggestion, seulement à partir de 3 choix ; mention « Dans tes goûts » ; conseils appris (« plus vive que d'habitude ») ; bloc « Tes couleurs préférées » dans l'atelier ; ligne « Mes préférées » dans la palette de Créations et du Studio ; `idvPrompt()` ajoute mes couleurs préférées et mes tons habituels (donc l'IA de l'app et la demande de couleurs de l'atelier).
- **Contrôle** : carte « Ce que j'ai appris de toi » sur l'accueil de l'identité visuelle (choix retenus, couleurs préférées à copier, tons et usages habituels, « Mettre en pause » / « Reprendre », « Tout oublier » avec confirmation ; les choix enregistrés dans l'atelier restent).
- **Tests** : `tests/test_identite_apprentissage.js` (45) ; `tests/test_identite_creations.js` (30, dont l'export et l'enregistrement de Ma marque).
- **PAS ENCORE FAIT / à noter** : le Studio n'apprend qu'à l'enregistrement de « Ma marque » (pas à chaque image publiée) ; les créations animées, le Moodboard et la Galerie n'apprennent pas ; les poids (0,5 / 0,4 / 10, 3 / 2 / 1) sont des réglages de départ à ajuster avec l'usage réel de Henzo ; non vérifié sur le vrai téléphone ni avec ses vraies données.

## 28. DEVIS (décembre 2026)
Le « devis » existe : c'est la **Facture pro forma** (Factures > Nouveau document > « Il me demande un devis »). PDF vert profond, numéro PF, validité 30 jours, acompte, envoi WhatsApp. Son titre sur le PDF est « DEVIS - PRO FORMA » (fichier `Devis-Pro-forma-PF-...pdf`). Devis et pro forma = un seul document.
- Dans Tarifs et devis > Devis (calculateur) : bouton **« Devis en PDF (document officiel) »** (`pxDevisPdf`, prix.js) : ouvre le formulaire pro forma déjà rempli (client, packs, options, remise en %, acompte de la collection). `pfForm(null, null, { type: 'proforma', pre })` accepte `pre` (client, lignes, remise_pct, acompte_pct, notes).
- Sur le formulaire d'un devis : bouton « Je n'ai pas encore le nom » qui écrit « Client (nom à préciser) » (le nom est obligatoire). On corrige ensuite via l'historique > Modifier.
- Test : fait en navigateur simulé (8 contrôles : bouton, lignes reprises, remise, acompte, PDF, nom à préciser), pas rangé dans tests/. Fichiers touchés : prix.js, factures.js, crm.js, argent.js (versions).
- Copier un devis : bouton visible **« Copier pour modifier »** sur chaque document de l'historique (Factures) : crée un NOUVEAU document (nouveau numéro, date du jour, statut de départ) avec le client et les lignes ; l'original n'est jamais touché. Fonction `pfDupliquer` (factures.js). Versions : argent v145, factures v7.
- Remise en francs (devis/factures) : à l'étape « Ce que tu proposes », deux champs : « Remise en francs (F) » et « ou remise en pourcentage (%) ». Henzo écrit par exemple 5000 : l'app calcule le pourcentage exact (`remDeF`, factures.js, `f._remF`, jamais enregistré en base ; on garde `remise_pct` en valeur exacte) et le recalcule si un prix change. À la réouverture d'un document, la remise s'affiche en francs. Le PDF écrit « Remise (10 %) » si le pourcentage est rond, sinon seulement « Remise ». Piège rencontré : le champ « % » avec 5000 = 5000 % = total 0. Versions : argent v146, factures v8.

## 29. EMPLACEMENTS ET COMPLÉMENTS DES KITS (décembre 2026, preparation.js v42)
- **Vocabulaire** : « sac » devient **« emplacement »** (sac, carton, boîte, valise, tout pareil, pas de types). Un emplacement peut être dans un autre, sans limite (`PR.lieuxDans`, déjà existant). Aucun changement Supabase (tout reste dans les kits et `user_preferences`).
- **Déplacer vers…** (fiche d'un objet ou d'un élément dedans) : liste des emplacements **en arbre** (`prArbre`), décalée selon le niveau, avec compteur et bouton œil. Un emplacement ne peut pas être mis dans lui-même ni dans ce qu'il contient.
- **Contenu de l'emplacement** (`prEmp`) : chemin cliquable, compteur d'objets (avec les petits emplacements), éléments rangés dedans tous kits mélangés (groupés par kit), petits emplacements à ouvrir. **Mes emplacements** (`prEmpListe`) : arbre complet avec compteurs, bouton dans « Mes kits ». Les quantités comptent (4 clés USB = 4 objets).
- **Compléments** : `comp: [{nom, qte, detail?, photo?}]` sur un objet ou un élément dedans. Section « Complément » dans l'éditeur de kit : ajouter un nouveau, ou « Choisir un élément existant (en copie) » (jamais partagé). Dans la checklist, la ligne du complément (`comp_de` = id de la ligne de l'élément) est collée sous l'élément (`prRegroupe`) ; l'élément ne se coche pas tant que son complément n'est pas pris (« Prends d'abord : … »). Décocher le complément décoche l'élément. « Pas besoin », « Remettre », « Retirer », « Dupliquer » et la mise à jour depuis le kit suivent. « As-tu pris ? » pose le complément avant l'élément.
- **Checklist** : les vues deviennent « Par kit / Par emplacement / Par grand emplacement ».
- Test : `tests/test_emplacements.js` (44 contrôles, ajouté à `tout-lancer.sh`).
- **À tester par Henzo** (rendu réel sur téléphone) : l'arbre dans « Déplacer vers… », l'écran Contenu, les compléments dans une vraie checklist de séance, l'ordre/monter-descendre avec compléments, la mise à jour « Kit modifié » avec compléments.
- Idées pas faites : glisser-déposer entre objets, déplacer plusieurs éléments à la fois (« Choisir plusieurs »), compléments avec leur propre photo/emplacement, mettre le contenu d'un emplacement dans la préparation par emplacement avec les petits emplacements groupés.

## 30. EMPLACEMENT DE BASE ET EMPLACEMENT TEMPORAIRE (décembre 2026, preparation.js v43)
- Une ligne de checklist a son emplacement (`lieu`, venu du kit). « **Ranger ailleurs pour cet événement** » (options ⋯ d'une ligne, ou **Ranger ailleurs (plusieurs)** en lot) : l'ancien emplacement est gardé dans `base_lieu`, la ligne prend un **badge « Temporaire »** et « Vient de … ». Un objet emmène ses éléments dedans et ses compléments (ceux restés au même endroit). Le kit n'est jamais modifié et ne déclenche pas « Kit modifié : mettre à jour ».
- **Ligne ajoutée à la main** (sans kit) : l'emplacement choisi devient son emplacement et est retenu pour la prochaine fois (`PR.bases`, `checklist_bases` dans `user_preferences`, comme les lieux).
- **Après l'événement** (« terminé », statut finie, ou date passée) : bandeau dans la checklist, **carte sur l'accueil** (`prDashRem`), et la fenêtre **« À remettre dans leur emplacement d'origine »** (`prRemise`) : groupée par emplacement temporaire, bouton « Remis » par ligne ou « Tout ce qui est dans X est remis ». La ligne retrouve son emplacement d'origine et perd son badge.
- **Notifications téléphone** : table `reminders` existante (type « Préparation »), le lendemain de l'événement à 9 h puis J+2, J+4, J+7, J+10 (et 3 h après « Événement terminé »), supprimées dès que tout est remis (`prPlanRemise`, `rap_remise` dans `suivi`). Ce n'est pas infini : 5 rappels au maximum. Pas de SQL.
- Test : `tests/test_emplacements.js` (65 contrôles).
- **À tester par Henzo** : le rendu sur téléphone, la vraie notification push (non vérifiable depuis le serveur de travail), la liste à remettre avec ses vrais emplacements et photos.

## 31. DÉPLACER ENTRE OBJETS, CHOISIR PLUSIEURS, RAPPELS QUI CONTINUENT (décembre 2026, preparation.js v45, glisser.js v3)
- **Mettre dans un autre objet** : sur l'écran d'un élément (« Déplacer dans un autre objet ») ou d'un objet sans éléments dedans (« Mettre dans un autre objet »). Fenêtre `prKMv` : « Sortir : en faire des objets du kit » (pour un élément dedans) ou un autre objet. Un seul niveau d'imbrication : un objet qui contient déjà des éléments ne peut pas devenir un élément (message clair). **L'emplacement physique est gardé** (si l'élément héritait de l'emplacement de son ancien objet, on l'écrit sur lui pour qu'il ne change pas).
- **Choisir plusieurs** (`PR.ksm`, `prKMulti`, `prKSel`, `prKBar`, `prKLot`) : dans l'écran d'un objet (éléments dedans) et dans la liste des objets du kit. Barre d'actions : « Mettre dans un autre objet » et « Changer l'emplacement » (en lot, via `PR.kl.lot`).
- **Glisser-déposer PROTÉGÉ (glisser.js v3, preparation.js v45)** : maintenir 0,4 s = la ligne se soulève (réordonner, comme avant). Si on ne bouge PAS pendant 1,5 s au total (une barre se remplit sous la ligne, double vibration à la fin), le mode « mettre dedans » s'active : objets de la liste = on lâche sur un autre objet (surligné) ; éléments dedans = panneau en bas (« Sortir du kit » + les autres objets). Au lâcher : question de confirmation (`prKDepose` dans preparation.js, qui réutilise `prKMoveGo`). Lâcher dans le vide ou Échap = rien ne change. Un objet qui contient déjà des éléments est refusé. Délai réglable : constante `TRANSFERT` (1500 ms) en haut de glisser.js. Henzo avait demandé 5 s, j'ai mis 1,5 s + confirmation (à ajuster selon son avis). Correction au passage : `naturel()` utilise les positions de départ (le réordonnancement pouvait dépasser pendant l'animation).
- **Rappels de remise** : 8 rappels à la création (J+1, 2, 4, 6, 8, 10, 12, 14, à 9 h), puis `prRemiseEntretien` (à chaque ouverture de l'app et à l'ouverture de la liste « À remettre ») en reprogramme 3 à 6 quand il en reste moins de 3, tous les 2 jours, tant que quelque chose n'est pas remis. Limite : sans ouvrir l'app, les rappels déjà programmés s'épuisent. Pas de SQL.
- Test : `tests/test_emplacements.js` (94 contrôles, dont le vrai glisser à la souris dans la checklist et le glisser protégé).
- **À tester par Henzo** : le rendu des cases de sélection et de la barre d'actions sur téléphone ; les déplacements avec ses vrais kits.

## 32. BLOCS VISIBLES ET ZONES DU BAS DE LA CHECKLIST (décembre 2026, preparation.js v46)
- Demande de Henzo : on se perdait entre l'objet et ses éléments, et entre « ajouter un élément / un kit / valider ». Il a choisi la « grande carte ».
- `prBlocMarque()` (appelée après `prVueMaj` et `prRowMaj`) pose `bl-t` (objet), `bl-m` (éléments dedans et compléments), `bl-f` (dernier) : CSS = une seule grande carte à contour accent, fond légèrement teinté, 22 px d'écart avant et après. Un objet sans élément dedans ne forme pas de bloc.
- Bas de la checklist en 3 boîtes titrées : « Ajouter un élément », « Ajouter un kit complet », « Autres actions » (`.ck-zone`, `.ck-zt`). « Modifier le kit » devient discret (`ghost`) ; l'action forte reste « As-tu pris ? » et « Ajouter ».
- Pas touché : l'écran de modification d'un kit (`prKObj`) et la liste « Mes kits » (à regarder si Henzo le demande). Test : 96 contrôles dans `tests/test_emplacements.js`.

## 33. MOINS D'IA ET DE MICROS, FORMULAIRE DE KIT EN ZONES (décembre 2026, preparation.js v47, voix.js v4, ia-champs.js v3)
- Demande de Henzo : trop de boutons IA et de micros à côté de chaque champ (ils cassaient aussi la mise en page : dans « Nouveau kit », la case du nom était écrasée, il a tapé dans « Détail » et « Ajouter » semblait ne rien faire).
- Règle choisie par lui : micro (voix.js, `champOk`) et bouton IA (ia-champs.js, `equiper`) seulement sur les grandes zones de texte (`<textarea>`). Champs courts (`<input>`) : rien. Pour garder le micro sur un champ court précis : `data-vx="on"` ; pour y garder le bouton IA : `data-iac-on`. Le grand bouton « Remplir avec l'IA » en haut d'un formulaire n'apparaît que s'il y a au moins une grande zone (`textarea`).
- Formulaire de kit : 3 zones titrées (« Le kit », « Combien de temps ? », « Ce qu'il contient »), description devenue grande zone, case « Nom de l'élément » pleine largeur. Ajouter sans nom : message « Écris d'abord le nom de l'élément » + secousse du champ (`prKitAjout`).
- Tests : `tests/test_champs_courts.js` (7 contrôles, dans `tout-lancer.sh`) et `test_emplacements.js` (99). À revoir avec Henzo : d'autres formulaires de l'app ont des champs courts qui pourraient mériter un micro (il dira lesquels).

## 34. COMPLÉMENTS BIEN VISIBLES (décembre 2026, preparation.js v48)
- Bug signalé par Henzo : « + compl. » n'apparaissait que sur les objets du kit, jamais sur les éléments DEDANS (l'Écran Eizo avait bien son Câble HDMI mais la ligne ne montrait rien), et le badge était trop discret.
- Correction : `prCompVu` écrit en vert sous la ligne « + Avec : Câble HDMI ×2 » (objets du kit ET éléments dedans, `prKitRows` et la liste « Dedans ») ; `prCompBadge` (« + 1 complément ») reste sur les objets du kit seulement (sur les éléments dedans il écrasait le texte). Test : 102 contrôles dans `test_emplacements.js`.

## 35. PHOTOS QUI NE SE PERDENT PLUS + EMPLACEMENTS CRÉÉS À L'AVANCE (décembre 2026, preparation.js v49)
- Bug signalé par Henzo : une photo d'emplacement ajoutée « disparaît » ensuite (le nom reste). Causes probables corrigées (je n'ai pas pu le reproduire sur son téléphone) : (1) au chargement, la copie du compte REMPLAÇAIT les photos locales (`PR.lieuxPhotos = lp`) : une photo récente non encore envoyée (envoi trop gros ou échoué, silencieux) disparaissait. Maintenant local d'abord : `Object.assign({}, cloud, local)` (idem emplacements `lieuxDans`) ; (2) échec d'écriture (mémoire pleine / envoi refusé) maintenant signalé par un message (`prAvertir`) ; (3) recherche de photo insensible aux majuscules (`prLPh`) ; (4) copie de sécurité de toutes les photos d'emplacement dans IndexedDB (`prBibMiroir` / `prBibRestaure`, base `hz_prep_photos`).
- « Mes photos » (photothèque, `prBibOuvrir`) : bouton dans la fenêtre photo. Toute photo prise est gardée (IndexedDB, doublons évités par `prSig`), plus les photos déjà présentes dans l'app (emplacements, kits, checklists) ; on touche une photo pour la remettre. Sur le téléphone seulement (pas envoyé sur le compte).
- « Nouvel emplacement » (`prLxNouv`, bouton dans « Mes emplacements ») : nom + photo + « rangé dans… » ; stocké dans `PR.lieuxListe` (localStorage `pr_lieux_liste`, compte `checklist_lieux_liste`), proposé partout comme les autres emplacements (`prEmpNoms`, sélecteurs).
- Non fait : renommer / supprimer un emplacement ; envoi des photos sur le compte via stockage de fichiers (aurait demandé un accord pour Supabase). Test : 108 contrôles dans `test_emplacements.js`.

## 36. CHOISIR L'EMPLACEMENT DU KIT PARMI CEUX QUI EXISTENT (décembre 2026, preparation.js v50)
- Dans « Nouveau kit / Modifier le kit », le champ texte « Emplacement » est remplacé par un bouton (`prKLieuBtn`, affiche l'emplacement choisi avec sa photo) qui ouvre `prKitLieuKit` : arbre des emplacements existants (avec compteur) + « Pas d'emplacement » + « Un nouvel emplacement » (créé et gardé dans `PR.lieuxListe`). Le champ `#prKLieu` existe toujours mais en `type="hidden"` (tout le code qui le lit marche encore). Test : 112 contrôles.

## 37. GÉRER LES EMPLACEMENTS : RENOMMER, SUPPRIMER, CHOISIR PLUSIEURS (décembre 2026, preparation.js v51)
- Demande de Henzo (depuis la liste « Déplacer vers… » avec les boutons œil / appareil photo / crayon) : modifier le nom, supprimer, supprimer plusieurs, voir les objets dedans.
- `prLxRenom` / `prLxRenomGo` : le nom change PARTOUT (`lieuxDans` clés et valeurs, photos, couleurs, `lieuxListe`, `bases`, et via `prLxParcours` tous les kits : kit, objets, éléments, compléments, et toutes les checklists : `lieu` et `base_lieu`) puis enregistré (`prLxEnregistre` : kits + préparations + préférences). Refuse un nom déjà pris.
- `prLxSupprimer(noms[])` : question avec le nombre d'objets touchés ; les petits emplacements dedans passent dans celui du dessus ; les objets perdent seulement leur emplacement (jamais supprimés). Kit : `lieu` mis à null.
- Boutons : fiche d'un emplacement (`prEmp`, avec les objets dedans), écran crayon (`prLieuDans`), et « Mes emplacements » → « Choisir plusieurs (pour supprimer) » (`PR.empSel`, `prEmpCoche`, barre `#prEmpBar`).
- Test : 119 contrôles dans `test_emplacements.js`. Voir le contenu d'un emplacement (œil) existait déjà (section 29).

## 38. PHOTO D'UN GRAND KIT (décembre 2026, preparation.js v52)
- Demande de Henzo : mettre une image sur le kit lui-même (pas seulement sur son emplacement). Il veut la voir dans la liste des kits, dans la checklist (à côté du titre du kit) et dans l'écran de modification (cadre photo sous le nom).
- Stockage SANS toucher à la table `kits` (pas de SQL) : `PR.kitPhotos` {id du kit: photo}, localStorage `pr_kits_ph` + préférences du compte `checklist_kits_photos` (même mécanique et même règle « local d'abord » que les photos d'emplacements). Nouveau kit : photo gardée dans `PR.kf.photo` puis rattachée à l'id à l'enregistrement. `prPhKit(id)`, `prKitPhoto()`. Test : 123 contrôles.
- FAIT (voir section 41) : des éléments dans des éléments sans limite (Mini PC > Sacoche > Disque dur > Câble), et pouvoir déplacer un objet qui contient déjà des éléments (il emmène son contenu). Aujourd'hui : `sous` sur un seul niveau, adressage `(k, m)`. C'est un gros chantier : voir plan dans la conversation (adressage par chemin, `prItemsDuKit` récursif avec `niv`, `prSousDe` = enfants directs, synchro des « chef » du plus profond au plus haut, indentation par niveau, blocs visibles sur tous les niveaux).

## 39. RAPPELS « CHECKLIST À VÉRIFIER » APRÈS L'ÉVÉNEMENT (décembre 2026, preparation.js v53)
- Demande de Henzo : après l'événement, l'app doit aussi lui rappeler qu'il a des checklists à vérifier. Avant : rappels seulement sur 3 jours (`prPlanJour`, `prPlanRetour`).
- `prVerifEntretien` (comme `prRemiseEntretien`) : pour chaque checklist « à vérifier » (`prRetoursAttente` : événement passé, soit « terminé » sans retour vérifié, soit pas encore marqué terminé), garde au moins 3 rappels téléphone à venir, un par jour à 9 h (`suivi.rap_verif`), renouvelés à chaque ouverture de l'app et après « Événement terminé ». Ils s'arrêtent dès que le retour est terminé (`prRetourFin`) ou la checklist finie.
- Carte d'accueil : s'il y a PLUSIEURS checklists à vérifier, elle dit « N checklists à vérifier » et ouvre une liste (`prRetoursListe`).
- Aucun SQL : on réutilise la table `reminders`. Test : 127 contrôles. Non vérifiable d'ici : l'arrivée réelle des notifications sur le téléphone.


## 40. Look des notifications (serveur Supabase)
- Les notifications sont envoyees par 4 fonctions Supabase (pas dans ce depot) : `check-reminders` (rappels de checklist, coach, marketing...), `journee-notifs`, `notifier`, `send-notifications`. Chacune a sa propre fonction `push()` qui parle a OneSignal.
- Ajoute le 4 dec 2026 (accord de Henzo) : logo `icon-192.png`, petite icone `notif-badge.png`, grande image `notif-banniere.png` (fichiers a la racine du site), et un bouton (ex. « Ouvrir la checklist »). `push(email, titre, texte, url, bouton)`.
- Rappels de checklist (table `reminders`, type « Préparation ») : le titre de l'evenement devient le titre de la notification (texte coupe sur le premier « : »).
- Versions avant changement : check-reminders v10, journee-notifs v4, notifier v9, send-notifications v5. Retour en arriere = remettre l'ancien `push()` (titre + texte + url + priority seulement, sans chrome_web_icon / chrome_web_badge / chrome_web_image / web_buttons).
- Impossible a changer : la ligne « Chrome • site • Désabonner » (dessinee par Android). Pas de bouton « Plus tard » (un bouton OneSignal ouvre toujours un lien). Vibration non reglable via OneSignal.
- Non verifie : le rendu reel sur le telephone.

## 41. ÉLÉMENTS DANS DES ÉLÉMENTS, SANS LIMITE (décembre 2026, preparation.js v55, glisser.js v4)
- Demande de Henzo : Mini PC > Sacoche > Disque dur > Câble. Un élément peut en contenir d'autres, à l'infini ; un objet qui contient déjà des éléments peut être déplacé dans un autre (son contenu le suit). Aucune table ni SQL touchées : le champ `sous` d'un élément de kit peut contenir lui-même des `sous` (même forme qu'avant, les anciens kits ne changent pas).
- Kit (éditeur) : adressage `(k, m)` où `m` = -1 (l'objet), un nombre (dedans, 1er niveau) ou un CHEMIN `'0.2.1'` (dedans de dedans). Aides : `prCh`, `prEstSous`, `prCle`, `prQm` (pour les onclick), `prNoeud(k,m)`, `prPere(k,m)` (`{par, arr, i}`), `prKArbre()` (tout l'arbre), `prTousNoeuds(items)`. `prLieuEff` hérite de l'objet du dessus, puis de plus haut, puis du kit. L'écran d'un élément (`prKSubRender`) montre « Dedans » + ajout (`prSousAjoutN`), navigation `prKSubGo` / `prKSubUp`.
- Déplacer : `prKMoveOpen` propose tout l'arbre (sauf la chose, son contenu et son parent actuel) ; destination `-1` (sortir), un nombre (objet du kit) ou `'k:chemin'` (`prKDest`). On ne peut pas mettre une chose dans ce qu'elle contient. Glisser protégé : `prKDestListe` / `prKDepose` pareil ; `glisser.js` garde la clé en texte quand ce n'est pas un nombre.
- Checklist : une ligne a `chef` (son propre groupe, si elle contient des choses) et `sur_id` (le groupe du dessus ; pour un objet de 1er niveau `sur_id === chef`, comme avant). `prSousDe` (enfants directs), `prDesc` (tout dessous), `prHaut` (parent), `prNiv` (profondeur), `prSyncHaut` (met à jour tous les parents). Cocher un parent coche tout dessous ; cocher le dernier enfant coche les parents ; décocher décoche les parents. `data-niv` + CSS pour le retrait ; un seul bloc visuel pour tout l'arbre (`prBlocMarque` : seul un objet de 1er niveau ouvre un bloc). Monter/descendre, dupliquer, « garder comme kit » (`noeudK`), mise à jour depuis le kit (`prKitSync`) gèrent tous les niveaux. La quantité se multiplie en descendant.
- Tests : `tests/test_emplacements.js` (155 contrôles, bloc « ÉLÉMENTS DANS DES ÉLÉMENTS »). Anciens tests « un objet qui contient des éléments est refusé » remplacés (c'est maintenant permis).
- Non vérifié : le rendu sur le vrai téléphone ; le glisser-déposer dans les listes imbriquées (l'écran d'un élément n'a que les boutons ‹ ›, pas de glisser).

## 42. RÈGLE POUR L'APK ANDROID (à respecter si on le fabrique)
- Demande de Henzo : l'APK doit toujours être signé avec LA MÊME CLÉ, pour que chaque nouvelle version s'installe par-dessus l'ancienne sans problème (Android refuse une mise à jour signée avec une autre clé : il faudrait désinstaller, donc perdre les données de l'app).
- Une seule clé (keystore), créée une fois, sauvegardée en 2 endroits sûrs, JAMAIS dans le dépôt GitHub ni dans une conversation. Même nom de paquet à chaque version, et un numéro de version qui monte.
- Rien n'est fabriqué pour l'instant : à faire seulement après accord de Henzo.

## 43. APK Android (TWA)
- Projet dans `android/` (package `com.henzostudio.superapp`, enveloppe l'app web). Aucun fichier de l'app web n'est touche.
- Cle de signature : creee une seule fois, HORS du depot (`henzo.jks`, mot de passe a part). Empreinte SHA-256 dans `.well-known/assetlinks.json`.
- Build : `HENZO_KEYSTORE=... HENZO_KS_PASS=... gradle assembleRelease` (ANDROID_HOME avec platform 34 + build-tools 34). Maven peut repondre 429 : reessayer.
- Mise a jour : meme cle, meme package, `versionCode` plus grand dans `android/app/build.gradle`.

## 44. Bannieres de notification au look de l'app
- 16 images `notif-<theme>-<type>.jpg` : theme = `graphite` ou `henzo` (les autres themes prennent `henzo`), type = seance, preparation, note, coach, argent, journee, marketing, clients. Style : carte sombre aux couleurs de l'app, police Libre Franklin / Outfit, logo.
- Le theme est lu dans `user_settings.user_preferences.theme`. Le type est deduit du texte du bouton (`themeDe`, defaut : note).
- Fonctions Supabase : check-reminders v13, journee-notifs v7, notifier v13, send-notifications v9.
- Retour en arriere : remettre `notif-banniere.png` dans `chrome_web_image`.

## 45. Notifications : vue repliee et popup (APK 1.2)
- Grande icone coloree par type et theme : `icon-<theme>-<type>.png` (visible sans deplier la notification). Fonctions : check-reminders v14, journee-notifs v8, notifier v14, send-notifications v10.
- APK 1.2 (versionCode 3) : `HenzoDelegationService` range les notifications dans un canal "Henzo Studio alertes" d'importance haute (popup, son, vibration). Nouveau nom de canal, donc pas besoin de desinstaller l'ancien.
- La grande banniere ne s'affiche que depliee : limite d'Android, on ne peut pas la forcer.
- Le popup depend aussi des reglages du telephone (ne pas deranger, economie de batterie).

## 46. APK 1.3 : bandeau habille aux couleurs de l'app
- `HenzoDelegationService` refait chaque notification avec un modele maison (`res/layout/notif_compact.xml` et `notif_grande.xml`) : carte sombre, icone coloree arrondie, titre, texte, barre de couleur. La banniere s'affiche en grand une fois deplie.
- Les donnees viennent de la notification d'origine (titre, texte, grande icone, image). Tout est dans un try/catch : en cas d'erreur, la notification d'origine part telle quelle.
- Non teste sur un telephone au moment de l'ecriture (pas d'emulateur dans le conteneur).

## 47. APK 1.6 : carte neon dessinee en image
- `HenzoDelegationService.dessinerCarte` dessine toute la carte (fond noir, lueurs de couleur, capsule au bord degrade, icone, titre, texte) dans un bitmap 720x192, affiche par un simple ImageView (`notif_compact.xml`, `notif_grande.xml`).
- Dans un RemoteViews, seules les classes autorisees marchent (LinearLayout, FrameLayout, ImageView, TextView...). `View` est INTERDIT : la notification disparait sans erreur (cause de la panne 1.3 et 1.4).
- La couleur du type est lue dans le pixel (4,4) de la grande icone (`icon-<theme>-<type>.png`).

## 48. CONSEILLER : bouton « Conseils » dans chaque partie (décembre 2026, conseiller.js v1)
- Demande de Henzo : ne plus se perdre dans sa super app. Choix : un bouton dans chaque partie, règles simples (pas d'IA), on propose et il confirme (rien supprimé sans son accord).
- `conseiller.js` (chargé par `index.html` après `argent.js`) : pose un bouton « Conseils » avec pastille en haut des pages Accueil, Historique, Objectifs, Photo (séances + clients), Notes, Inspiration, Business. Il lit les variables déjà chargées (`notes`, `clients`, `shoots`, `txs`, `reminders`, `coffres`, `inspirations`).
- Règles : notes vides / test / doublons / rappel passé / anciennes (30 jours, ni épinglées ni avec rappel) ; rappels jamais envoyés ; clients test, sans contact, même numéro ou même nom (rôle client seulement) ; séances test, sans client, sans prix, impayées depuis 3 jours ; argent : test, montant 0, doublons, sans catégorie ; idées de fonctions pas utilisées (coffres, inspirations, rappel sur une note, paiements de séances).
- Boutons : « Corriger » (archiver / retirer le rappel / ouvrir la fiche / supprimer avec la confirmation habituelle `delClient`, `delShoot`, `delTx`), « Voir », « Ignorer » (gardé dans `localStorage.ag_conseils_ignores`, lien « Revoir les conseils ignorés »).
- Test : `tests/test_conseiller.js` (31 contrôles), ajouté à `tout-lancer.sh` (14 suites).
- Pas encore fait : demander à Henzo ce qu'il entend par « autres choses » ; conseil du jour sur l'Accueil (expliqué, il n'a pas confirmé) ; synchroniser les conseils ignorés entre appareils (jugé peu utile).

## 49. CONSEILLER 2 + CORBEILLE + RÉSUMÉ DU DIMANCHE (décembre 2026, conseiller.js v2, corbeille.js v1)
- **Conseiller** : nouvelles parties « Kits et checklists » (kit vide, kit sans emplacement, checklist passée pas terminée, séance à venir sans checklist) et « Factures » (pro forma sans réponse 7 jours, acceptée pas facturée, facture pas payée, **facture validée sans séance : bouton « Créer la séance »**). Le lien facture-séance est fait par le numéro écrit dans `shoots.notes` (« Créée depuis la facture FAC-...») et `proformas.shoot_id` (essayé, ignoré si erreur).
- Après création de la séance : écran « Noter le paiement / Préparer la checklist / Terminer ».
- **Relance WhatsApp** (`ouvrirWa`) sur séance impayée et facture impayée ou pro forma sans réponse (numéro : `225` ajouté si absent).
- **Tout corriger** : liste à cocher (tout coché), seulement pour les actions sûres (archiver notes, retirer rappels, supprimer mouvements doublons ou à zéro). Les clients et séances ne sont jamais supprimés en lot.
- **Corbeille** (`corbeille.js`, table `corbeille`, `supabase/corbeille.sql`, appliquée) : `window.dbDelete` est enveloppée ; avant chaque suppression de notes / clients / séances / mouvements / rappels, une copie est gardée 30 jours. Écran : Mes données > Corbeille, ou lien en bas de « Conseils ». Récupérer = réinsère la ligne avec son id. Les factures (supprimées via `sb` direct) et la remise à zéro ne passent pas par la corbeille.
- **Résumé du dimanche** : fonction Supabase `resume-semaine` (v1, sans JWT), cron `resume-semaine-cron` `0 18 * * 0` (UTC = Côte d'Ivoire). Contenu : séances des 7 jours, à encaisser (séances + factures), rappels en retard ; une fois par semaine (`notif_etat`). Test sans envoi : POST `{"dry":true}`. Désactiver : `user_preferences.resume_semaine = false`.
- Sauvegarde : déjà existante (Mes données, sauvegarde en ligne chaque jour). Rien refait.
- Tests : `test_conseiller.js` (51), `test_corbeille.js` (8) ; `tout-lancer.sh` = 15 suites.
- Conseil du jour (conseiller.js v3) : une carte en haut de l'Accueil avec le conseil le plus important (ordre dans PRIORITE : séance impayée, facture impayée, rappel passé, facture acceptée, facture sans séance...), boutons action + « Plus tard » (caché pour la journée, localStorage ag_conseil_jour_ferme). Test : test_conseiller.js (55).

## 50. APK 1.7, notes lisibles, suppression depuis les conseils (décembre 2026)
- **APK 1.7** (versionCode 8) : ouvre aussi les liens `hyperapp-henzo.vercel.app` dans l'application (second domaine dans l'intent-filter autoVerify et dans `asset_statements`). Le fichier `/.well-known/assetlinks.json` est servi par le même projet Vercel, donc valable sur les deux domaines. Même clé (même SHA-256). À installer par-dessus l'ancienne.
- Notes : boutons « Terminer / Modifier / Supprimer » alignés (icône + texte sur une ligne, 44 px, `styles.css` v9, `modules.js` v31). Le bouton poubelle a maintenant le mot « Supprimer ».
- Conseils de notes : bouton « Supprimer » en plus d'« Archiver » (passe par `delNote`, qui demande confirmation, et par la corbeille). Boutons côte à côte (conseiller.js v4). Bug corrigé : `insertBefore` de la carte du jour (test_identite_creations).
- Les fonctions Supabase (notifier, check-reminders, etc.) utilisent peut-être encore `hyperapp-henzo.vercel.app` pour les liens des notifications : l'APK 1.7 les ouvre dans l'app. À migrer vers `superapp.henzostudio.com` si Henzo le demande.

## 51. MA ROUTE 2027 : motivation, idées, solutions (décembre 2026, cap.js v1)
- Demande de Henzo (après une vidéo sur l'avenir du métier de photographe) : que la super app le motive et lui donne idées et solutions pour vivre de la photo et de la vidéo en 2026 et après. Ses réponses : niche = mariage et dot, portrait et couple, extérieur, marques (bientôt), vidéo et Reels ; blocages = pas assez de clients, prix tirés vers le bas, pas régulier, trop de travail pour peu de gain, revenu à augmenter ; il veut mission du jour, objectif de revenu, victoires, bilan hebdo ; idées : offres à plus de valeur, contenus, IA, trouver des clients.
- `cap.js` : carte « Ma route 2027 » sur l'Accueil (après la carte Croissance) + fenêtre avec 4 onglets : **Aujourd'hui** (mission du jour par thème de jour : lundi clients, mardi contenu, mercredi valeur et offres, jeudi relances, vendredi gestion, samedi terrain, dimanche bilan ; « C'est fait », « Une autre mission », série de jours ; objectif de revenu du mois avec barre, reste, nombre de séances à faire au prix moyen ; les 5 points de la vidéo), **Victoires** (automatiques : séances payées, nouveaux clients, objectif atteint, série ; plus celles qu'il ajoute), **Bilan** (7 jours : séances, argent reçu, nouveaux clients, missions, à encaisser ; « pas de la semaine prochaine »), **Idées** (Offres, Contenus avec filtre par niche, IA, Clients : partenaires et messages prêts + WhatsApp ; boutons Copier et Garder en note).
- Données : `localStorage.hz_cap` + `user_preferences.cap` (aucune table). Règles de la Vision : jamais de baisse de prix, une seule relance polie. Tout est calculé sur l'appareil, sans IA.
- Test : `tests/test_cap.js` (29), dans `tout-lancer.sh` (16 suites).
- Pas fait : version avec IA (idées sur mesure), missions liées aux vraies séances à venir, rappel de la mission du jour en notification.

## 52. SUIVI DE LA SAISIE D'ARGENT (décembre 2026, journal-argent.js v1, conseiller.js v5)
- Demande de Henzo : l'app doit voir quand il ne note pas ses entrées et dépenses du jour, l'encourager (il n'arrive pas à garder le cap), rendre la saisie plus facile, et un peu automatique + manuel.
- `journal-argent.js` : carte « Mon argent noté » sur l'Accueil (après « Ma route 2027 ») : 7 pastilles (plein = noté, pointillé = jour vide, gris = « rien à noter »), série de jours, message d'encouragement selon les jours manqués (jamais de morale), boutons Dépense rapide (`aqRapide`), Une entrée (`agNewTx('revenu')`), **Coller un SMS**, **Rien à noter**, Faire ma caisse (si 2 jours vides ou plus, `aqCaisse`). Toucher une pastille : « Rien à noter ce jour-là ».
- Un jour est « noté » s'il a au moins une entrée ou une dépense non annulée, ou si Henzo a dit « rien à noter » (`localStorage.hz_rien` et `user_preferences.argent_rien`, pour un rappel serveur futur). Le suivi commence à sa première saisie.
- **Dépenses habituelles en 1 touche** : 3 fois ou plus dans 90 jours (même libellé et même montant) : bouton « + Taxi 1 000 F » ; compte le plus utilisé ; lien « Annuler » 9 secondes.
- **Coller un SMS** (`lireSms`, sans IA) : sépare les messages par ligne vide ; montant avant « frais » et « nouveau solde » ; sens (reçu = entrée, envoyé/paiement/retrait = dépense, sinon « pas sûr ») ; opérateur Wave / Orange / MTN / Moov = compte du même nom ; nom, date ; détection de doublon (décoché). Henzo corrige puis valide. Pour une entrée : bouton « Cet argent paie une séance » (`choisirSeancePourEntree` + `openPaiementSeance`). **Les formats réels de SMS n'ont pas été vérifiés** : à ajuster avec un vrai SMS (sans données personnelles).
- Conseiller : règle « N jours sans rien noter » (`argent-oubli-`), avec Dépense rapide, « Rien à noter ces jours-là », Faire ma caisse ; classée 3e dans le conseil du jour.
- Tests : `tests/test_journal_argent.js` (25), `tout-lancer.sh` = 17 suites.
- Pas fait : rappel du soir en notification (serveur : fonction + cron, à demander à Henzo) ; lecture automatique des SMS impossible dans une application web (le téléphone ne la permet pas).
- **Rappel du soir** (ajouté, accord de Henzo) : fonction Supabase `rappel-argent` (v1, sans JWT), cron `rappel-argent-cron` `0 20 * * *` (UTC = Côte d'Ivoire). Envoie « As-tu noté ton argent aujourd'hui ? » seulement si rien n'est noté aujourd'hui (ni entrée ni dépense non annulée), s'il n'a pas dit « rien à noter » (`user_preferences.argent_rien`), s'il a déjà commencé à noter, et si `user_preferences.rappel_argent` n'est pas `false`. Le texte change selon les jours vides des 7 derniers jours. Une fois par jour (`notif_etat`, clé `rappel_argent@date`). Icône et bannière du thème « argent ». Test sans envoi : POST `{"dry":true}` (essai du 4 décembre : « 6 jours sans rien noter »). Pas de réglage dans l'app pour le couper (à ajouter si demandé).

## 53. Croix et boutons des fenêtres (styles.css v11, argent-clair.js v3)
- Titre jamais sous la croix (padding-right 44px), croix alignée sur le titre, zone de toucher 32px + 44px invisible.
- Fenêtre Note : titre + Enregistrer sur la 1re ligne, "Remplir avec l'IA" pleine largeur dessous.
- Vérifié au navigateur (430px) : Note et Objectif. Pas vérifié : rendu réel sur le téléphone.

## 54. Icônes dans les fenêtres (styles.css v14)
- Cause : `.ag-i{display:block}` mettait l'icône au-dessus du texte (titres, étiquettes, boutons, Acompte, Répartition).
- Règle ajoutée en fin de styles.css : icône sur la même ligne que le texte dans `.modal-bg`.
- Vérifié : 17 fenêtres ouvertes en 390px, captures regardées. Pas vérifié : téléphone réel.

## 55. Interrupteur du rappel du soir (journal-argent.js v2)
- Interrupteur en bas de la carte « Mon argent noté » (Accueil). Gardé sur l'appareil (`hz_rappel_argent`) et dans `user_preferences.rappel_argent` ; la fonction `rappel-argent` (20h) s'arrête si c'est `false` (déjà en place côté Supabase).
- Testé : bascule, mémoire locale. Non vérifié : écriture réelle dans Supabase, arrêt réel de la notification.

## 56. Couverture d'une séance (couverture.js v1, extras.js v9)
- Bouton « Couverture » sur chaque séance à venir (à côté de « Checklist »). Feuille privée : onglets Moments / Personnes / Poses (+ notes), bouton Modifier, mode « Jour J » (une photo à la fois : Passer / Fait, suivante, personnes à cocher, retour à toute la journée).
- Modèles par type : Mariage, Dot, Shooting Studio, Shoot Extérieur, Autre (feuille vide).
- Stockage sans nouvelle table : localStorage `hz_couv` + `user_preferences.couvertures` (le plus récent gagne).
- Pas encore fait : partie « Pour le client » (infos + demande des noms), lien avec les images du moodboard, modèles personnalisés, types de séance ajoutés par Henzo (retombent sur « Autre »).
- Test : tests/test_couverture.js (26).

## 57. Couverture : partie « Pour le client » (couverture.js v2)
- 4e onglet « Client » : cases (date/heure, lieu, ce qu'on demande), lignes facultatives (arrivée, tenue, autre), message WhatsApp prêt (modifiable), boutons Copier / Envoyer sur WhatsApp (numéro du client + 225), et « Coller sa réponse » : une personne par ligne (« Nom - lien ») ajoutée à Personnes sans doublon.
- Pas de page web ni de table : le message ne contient jamais prix ni notes (construit seulement avec les champs de l'onglet).
- Pas fait : formulaire en ligne où le client répond lui-même (demande une table Supabase + page publique, à valider avec Henzo).

## 58. Formulaire en ligne de la couverture (couverture.js v3, couverture.html, supabase/couverture-partage.sql)
- Table `couverture_partage` (appliquée sur Supabase, RLS propriétaire, fermée au public) + fonctions `couv_public(token)` et `couv_repondre(...)` (anon, exigent le bon jeton ≥16 car., tailles limitées).
- Page client `couverture.html?t=JETON` : infos choisies (date, lieu, arrivée, tenue), noms + lien, groupes, idées, envoi, modification possible.
- Onglet Client de l'app : créer / copier / couper / réactiver le lien ; réponse affichée avec pastille « nouvelle » ; boutons : ajouter les personnes à ma liste, mettre groupes et idées dans les notes, marquer comme vue. Le message WhatsApp contient le lien quand il est actif.
- Testé : tests/test_couverture.js (50), tests/test_couverture_page.js (14), fonctions SQL essayées avec une ligne temporaire (supprimée).
- Pas fait : notification sur le téléphone quand le client répond (demande de modifier la fonction `notifier`, à valider avec Henzo).

## 59. Couverture : « Qui est-ce ? » et photos à reproduire (couverture.js v4, couverture.html)
- Le champ « Lien » (confusion avec un lien internet) devient « Qui est-ce ? » (page client, app, message WhatsApp). La donnée garde le nom `lien` en base.
- Le client envoie jusqu'à 12 photos de poses / style avec un commentaire chacune : réduites à 1600 px en JPEG, envoyées dans `moodboard/couv/<jeton>/` (politique `couverture_client_insert`, seulement avec un lien actif), chemins gardés dans `reponse.images`.
- App (onglet Client) : miniatures + commentaire, bouton « Mettre les photos dans le moodboard » (crée « Idées de X » lié à la séance si besoin, images marquées `from_client`, sans doublon).
- SQL : supabase/couverture-partage.sql (partie photos) appliquée. `couv_repondre` a maintenant 6 paramètres (p_images).
- Pas fait : suppression des fichiers que le client retire de sa liste (ils restent dans le stockage), notification téléphone.

## 60. Notification quand le client répond à la couverture (couverture.html, fonction `notifier` v15)
- La page client appelle `notifier` {type:'couv_reponse', token} après l'envoi réussi. La fonction vérifie le lien (actif + réponse déjà enregistrée), évite les doublons pendant 2 minutes, respecte `notifs.couverture.on === false` (pas encore de bouton dans Réglages), envoie « [Client] a répondu pour la couverture : N personnes et N photos ».
- Fonction déployée depuis cette session (le code n'est pas dans le dépôt). Essayée avec un mauvais jeton (refusé, 403) et le type moodboard (inchangé). Non essayée : un vrai envoi de notification.

## 61. Interrupteur « Couverture : réponse du client » (outils.js v47)
- Réglages > Notifications : nouvel interrupteur (clé `notifs.couverture.on`, lue par la fonction `notifier`). Test : tests/test_notif_couverture.js.

## 62. Couverture : mes modèles et modèles par mots-clés (couverture.js v5)
- Mode Modifier > « Mes modèles » : enregistrer la feuille (sans coches), « Ajouter » (complète sans rien effacer, sans doublon), supprimer. Un modèle dont le nom = le type de séance se met tout seul sur les nouvelles séances. Gardé dans localStorage `hz_couv_modeles` + `user_preferences.couv_modeles`.
- Mots-clés : fête/anniversaire/baptême/événement... = modèle « fête » ; shooting/portrait/couple/grossesse/famille/mode... = modèle studio ; sinon feuille vide.
- Reste (non fait, décidé avec Henzo si besoin) : supprimer du stockage les photos retirées par le client ; liens de notification serveur vers superapp.henzostudio.com (ils s'ouvrent déjà dans l'app avec l'APK 1.7) ; lien Couverture <-> checklist matériel.

## 63. Réglages > Stockage (stockage.js v2, supabase/stockage.sql, argent.js v156, outils.js v48)
- Entrée « Stockage » dans Réglages (menu latéral et tiroir) + bouton en haut de « Mes données ».
- Résumé (fichiers en ligne, données, repères du forfait gratuit 1 Go / 500 Mo : à vérifier avec Henzo), analyse (anciennes sauvegardes au-delà des 5 récentes, photos que plus rien n'utilise, corbeille, cache du téléphone), détails (moodboard, marketing, preuves, sauvegardes, données par catégorie, téléphone), sélection + confirmation + libération.
- Protégés (jamais proposés) : preuves de paiement, logo de marque, 5 sauvegardes récentes, photos utilisées. Suppression des fichiers moodboard => lignes mood_images liées supprimées ; marketing => mk_media.
- Serveur : fonction `stockage_resume()` (lecture seule, compte connecté) + politique de suppression des fichiers client/couv de ses propres liens (`moodboard_delete_clientfiles`). Appliqué sur Supabase.
- Test : tests/test_stockage.js (25, faux serveur). Non essayé : une vraie suppression sur le compte de Henzo.
- Pas fait : calcul exact de la place des index de la base (on affiche la taille des données), forfait réel.

## 64. Communication : ton de marque + kit anti-crise (comm.js v2, argent.js v157)
- Menu « Image et création » > « Communication » (sheet). Aucune table, rien changé dans Supabase : données dans `user_preferences.ton_marque` et `communiques` (via crmSavePrefs) + copie locale (`hz_ton`, `hz_communiques`).
- Mon ton de marque : tu/vous, tons (pastilles), phrase de fin, « ne jamais dire », 3 valeurs. `window.TON_HENZO()` (avec `.bloc` pour les IA).
- Kit anti-crise : 9 situations filtrables par peur (mécontent/avis, retard/perdu, rumeur, imprévu). Étapes, à dire, à éviter, message prêt qui suit les cases et le ton. Copier, WhatsApp, reformuler avec l'IA (iaRelais + ton + règles de la Vision), enregistrer dans « Mes communiqués ».
- Test : tests/test_comm.js (19). Non vérifié : rendu réel sur téléphone, vraie IA.
- Étapes suivantes demandées par Henzo : visuel de fin de mois + calendrier de communication ; radar des risques, témoignages, note de santé.

## 65. « Couverture » devient « Déroulé » + notes en vrac rangées (couverture.js v6, outils.js v49)
- Nom visible changé en « Déroulé » (bouton de la séance, titre, interrupteur de notification). Le code garde le nom agCouverture.
- Onglet Moments : bouton « Tout vider en vrac ». On écrit tout dans le désordre ; l'IA (iaRelais) classe par moment et par heure, repère personnes et poses, et propose des corrections d'orthographe à cocher. Sans IA (ou si elle échoue) : rangement simple (heures, lignes, « Pose : », « Personnes : ») et petit dictionnaire de fautes courantes.
- « Ajouter au déroulé » fusionne sans doublon (comparaison sans accent ni majuscule) et garde les moments triés par heure.
- Test : tests/test_vrac.js (18). Non vérifié : vraie IA, vrai téléphone.

## 66. Communication : visuel de fin de mois et calendrier (comm.js v3, creations.js v11, argent.js v158)
- « Visuel de fin de mois » : bilan du mois (séances non annulées jusqu'à aujourd'hui, clients), message de merci dans mon ton (modifiable, copier, WhatsApp, enregistrer), bouton qui ouvre l'atelier Créations en modèle Citation avec le texte (crOuvrir accepte maintenant `cfg`). Il faut ensuite choisir une photo. Carte « Fin de <mois> : dis merci » sur l'Accueil les 3 derniers jours (une seule fois par mois).
- « Calendrier de communication » : 12 dates (Nouvel An, Saint-Valentin, Journée de la femme, Fête du travail, Fête des mères, des pères, saison des mariages, Indépendance, Rentrée, Toussaint, Noël, bilan de l'année) + anniversaire du studio (date saisie). Idée de visuel, rappel « promo possible ou pas » selon la Vision, copier le message, faire le visuel. Carte Accueil 14 jours avant.
- Test : tests/test_comm_mois.js (22). Non vérifié : téléphone réel, dates de fêtes locales exactes (Pâques, fêtes religieuses non incluses).

## 67. Santé de l'entreprise : radar, note sur 100, témoignages (sante.js v1, comm.js v5, argent.js v159)
- Menu « Business et inspiration » > « Santé de l'entreprise » (et « Mur des témoignages » dans Communication). Aucune table ni changement Supabase : lit shoots, clients, contrats, app_backups (dernière), reservations, devis ; garde `temoignages`, `avis_demandes`, `radar_ok`, `sante_hist` dans user_preferences + copie locale `hz_sante`.
- Radar : séance à moins de 14 jours sans contrat signé / sans acompte (urgent si ≤ 3 jours), impayé de plus de 7 jours, 3 séances le même jour, double sauvegarde des photos (5 derniers jours, bouton « C'est fait »), sauvegarde de l'app > 14 jours, demande de réservation sans réponse (≥ 2 jours, urgent ≥ 4). Carte « Radar » sur l'Accueil s'il y a une alerte urgente.
- Note /100 : Ventes, Clients, Image, Organisation (25 chacun), une action pour monter par partie, historique mensuel.
- Témoignages : avis gardés (visuel Citation via crOuvrir, copier), « Avis à demander » (séances des 45 derniers jours, message WhatsApp dans le ton, numéro préfixé 225), jamais redemandé.
- Sauvegardes automatiques dans les préférences : silencieuses (fonction envoyerPrefs, pas de fenêtre d'erreur hors ligne), comm.js aussi.
- Tests : tests/test_sante.js (29). Non vérifié : téléphone réel, vraies données de Henzo (la note dépend de ses chiffres réels).

## 68. Ton partout, plus de dates, matériel du déroulé (comm.js v6, vision.js v2, couverture.js v7)
- Ton partout : `visionPourIA()` (préfixe de chaque demande IA, ia.js) ajoute le bloc « Ton de Henzo » dès que « Mon ton de marque » est enregistré (sinon l'ancienne ligne de ton). L'écran du ton reprend d'abord ce qui existe dans « Mon contexte » (tu/vous, registre, mots refusés), une seule fois, et le dit.
- Calendrier : + Pâques (calculé), Assomption, Journée nationale de la paix, Ramadan, Korité, Tabaski (dates approximatives 2026-2030 dans le code, marquées « à vérifier »), et « Mes dates à moi » (nom + date, chaque année). 18 dates au total.
- Déroulé : bouton « Matériel à emporter pour ce déroulé » (onglet Moments) : propose selon les mots des moments (soir/salle = flash, église = téléobjectif, poses = réflecteur/portrait, vidéo, groupes = grand angle/escabeau, détails, drone, journée longue = batteries et disque). Ajoute à la checklist de la séance (preparation.js) sans doublon ; propose de la créer si elle n'existe pas.
- Tests : test_comm (20), test_comm_mois (30), test_vrac (24). Non vérifié : téléphone réel, dates lunaires exactes.
- Pas fait : alertes sur le téléphone (demande de modifier la fonction `notifier`, à valider avec Henzo).

## 69. Alertes sur le téléphone : radar et fin de mois (Supabase : fonction `alerte-radar`, cron job 8, outils.js v50)
- Nouvelle fonction Edge `alerte-radar` (v2, verify_jwt false, source : supabase/alerte-radar.ts). La fonction `notifier` n'a PAS été modifiée. Cron « alerte-radar-cron » (jobid 8) tous les jours à 7 h (heure de Côte d'Ivoire = UTC).
- Radar : une seule notification par jour s'il y a des alertes urgentes (séance dans 3 jours ou moins sans contrat signé / sans acompte ; photos d'une séance d'il y a 2 à 5 jours non pointées « double sauvegarde » ; demande de réservation sans réponse depuis 4 jours ou plus). Fin de mois : l'avant-dernier jour, une fois par mois. Anti-doublon par notif_etat (`radar@date`, `fin_mois@mois`).
- Réglages > Notifications : « Radar : alertes urgentes » et « Fin de mois : dire merci » (notifs.radar.on, notifs.fin_mois.on). La notification ouvre l'app sur `/?go=radar` ou `/?go=fin-mois` (sante.js, comm.js).
- Testé : fonction en mode « dry » (POST {"dry":true}) sur les vraies données : 3 alertes urgentes trouvées, rien envoyé. Tests : test_notif_couverture (8), test_sante (32), test_comm_mois (31).
- Pas vérifié : une vraie notification reçue sur le téléphone (premier envoi réel demain à 7 h), l'ouverture depuis la notification sur le vrai téléphone.

## 70. Déroulé : look checklist, moodboard relié, export image et PDF (couverture.js v8)
- Même look que la checklist de préparation : anneau de progression (`.dr-hero`, couleurs selon l'avancement), lignes arrondies, coche ronde avec tick SVG dessiné, trait barré animé, pastille « 2/5 » par moment, fête (confettis + vibration) à 100 %. Les coches se font EN PLACE (`bascule`, `majHero`, `celebrer`), plus de redessin complet. Les classes `.cv-*` n'ont pas changé (tests existants OK). Titres de moments non mis en majuscules (les tests lisent le texte affiché).
- Onglet Poses : bloc moodboard (`blocMood`, `tableauDe`) : trouve le tableau de la séance (shoot_id, sinon client_id), affiche jusqu'à 9 images (touche = agrandir), « Ouvrir le moodboard » (agGoTab('mood') puis mbOpen), « Notes en poses » (les notes client des images deviennent des poses, sans doublon), ou « Créer le moodboard de cette séance » (mbNewBoard).
- Bouton « Envoyer ou enregistrer (image, PDF) » : feuille `agDerExp`, options heures/étiquettes/personnes/poses. `docPublic` ne contient JAMAIS les notes privées ni les coches. Image PNG 2160 px de large (`dessiner`, canvas), PDF A4 texte (`creerPdf`, jsPDF). « Envoyer » = menu de partage du téléphone (navigator.share avec fichier), « Enregistrer » = téléchargement.
- Tests : tests/test_deroule_look.js (33). Le PDF est testé si jsPDF est trouvé (npm i jspdf@2.5.1 dans le scratchpad ou node_modules), sinon message « PDF non vérifié ».
- Pas vérifié : rendu sur le vrai téléphone, vrai menu de partage (WhatsApp), accents dans le PDF réel (Helvetica, caractères hors Latin-1 retirés).

## 71. Facture : « Créer la séance » sur une pro forma acceptée (factures.js v9)
- Sur la carte d'une pro forma acceptée : bouton « Créer la séance » (ou « Voir la séance » si elle existe). Il ferme la liste, ouvre le vrai formulaire séance et le préremplit : client (existant reconnu par nom sans accents ou téléphone, sinon « nouveau client » prérempli), date et heure lues dans l'objet (« vendredi 18 décembre 2026, de 18h à 22h »), lieu (« au Palm Garden »), type (Mariage, Dot, Studio, Extérieur, sinon Autre/Événement), prix = total TTC, notes = objet + « Pro forma PF-… ». Rien n'est créé tant que Henzo n'enregistre pas.
- Lien pro forma > séance : gardé dans user_preferences.pf_seances (et localStorage), SANS changement de base (proformas.shoot_id est de type uuid, les séances ont un id numérique). Une séance créée autrement (carte « Créer la séance » du Conseiller) est retrouvée par le numéro de la pro forma dans ses notes. La carte du Conseiller disparaît aussi (même règle : numéro dans les notes).
- factures.js enveloppe `saveShoot`, `closeShootModal`, `openShootModal` (modules.js) pour savoir quand la séance préparée est enregistrée ou abandonnée.
- Test : tests/test_facture_seance.js (18). Pas vérifié : sur le vrai téléphone, lecture de dates écrites autrement (ex : « 18/12 »), lieux sans majuscule.

## 72. Écran de chargement plus court (chargement.js v5, styles.css v15)
- Demande de Henzo : le chargement du début est trop long. Changements : l'écran se ferme dès que fichiers + données sont prêts (plus d'attente que la barre arrive à 100), barre plus rapide, fondu 0,18 s, sécurités 3 s / 10 s (avant 8 s / 20 s), calme des fichiers 120 ms (avant 250).
- Mesure (tests/mesure_demarrage.js <dossier> <nom>, réseau simulé lent) : 1re ouverture 5,9 s > 4,3 s ; 2e 4,8 > 4,1 s ; 3e 1,3 > 1,2 s. Le gros du temps = les ~85 fichiers de l'app (re-téléchargés à chaque nouvelle version). Pas vérifié : sur le vrai téléphone.
- Piste si encore trop long : regrouper les fichiers JS en moins de paquets (gros chantier), ou retirer l'écran.

## 73. Moodboard : fonds du studio, tenues du client, accord (mood-tenues.js v1, mood.html, argent.js v160)
- Base (migration `mood_fonds_tenues`, autorisée par Henzo, ajouts seulement) : mood_boards + `fonds` jsonb [{id,nom,couleur,url,path}], `tenues` jsonb [{id,nom,fond,photo_path,photo_url,poses[],etat client|valide|autre,fond_propose,msg,reponse accepte|discuter,reponse_msg}], `tenues_max` int (0 = libre, plafond 12), `accord_at`. Fonctions : `mood_public` (mêmes champs + fonds, tenues, tenues_max, accord), `mood_tenues_envoyer(token, nom, tenues)` (limite respectée côté serveur, le fond doit être un fond du studio, la photo doit être sous client/<token>/, la décision du photographe est gardée si le client ne change pas le fond), `mood_tenue_repondre(token, id, accepte|discuter, msg)`. Testé en base dans une transaction annulée.
- Photographe (mood-tenues.js, chargé après mood.js par argent.js) : section « Fonds et tenues » sous le bouton de partage d'un tableau : ajouter/modifier/supprimer un fond (photo + couleur détectée au centre de l'image, corrigeable, nom), nombre de tenues maximum, liste des tenues du client avec « Valider ce fond » ou « Proposer un autre fond » + message. Accord daté (accord_at) quand toutes les tenues sont validées.
- Client (mood.html) : si le tableau a des fonds ou une limite, une étape « Tenues » (3) avant « Envoyer » (4) : fonds du studio, tenues (nom, photo, fond, poses), texte « validé par Henzo, pas de changement le jour J, pas obligé d'utiliser toutes les tenues », réponses « J'accepte / Je veux en discuter ». Sans fonds ni limite : 3 étapes comme avant.
- Test : tests/test_mood_tenues.js (29). Pas fait : notification téléphone quand le client envoie ses tenues (la fonction `notifier` n'a pas été modifiée) ; la fiche reste visible dans la liste des retours du client (mood_feedback). Pas vérifié : téléphone réel, vrai envoi de photo de tenue (stockage), détection de couleur sur de vraies photos de fond.

## 74. Notification téléphone pour les tenues du moodboard (fonction `notifier-mood`)
- Nouvelle fonction Edge `notifier-mood` (v1, verify_jwt false, source : supabase/notifier-mood.ts), autorisée par Henzo. `notifier` n'a PAS été modifiée. Types : `mood_tenues` (le client a enregistré ses tenues : « Awa a choisi ses tenues et ses fonds : 2 tenues, 1 à valider ») et `mood_rep` (le client accepte / veut discuter / accord conclu). Le texte vient de la base, jamais du client ; le lien (share_token + share_on) est vérifié ; une seule notification toutes les 2 minutes par tableau ; respecte Réglages > Notifications > Moodboard (notifs.mood.on). Ouvre `/?tab=mood&mb=<id>`.
- mood.html appelle `notifMood()` après l'enregistrement des tenues et après chaque réponse du client (pas après l'envoi final, qui a déjà sa notification `mood_send`).
- Testé : lien bidon > 403 « Lien inactif », type inconnu > 400 (via net.http_post). Test navigateur : tests/test_mood_tenues.js (31). PAS vérifié : une vraie notification reçue sur le téléphone (je n'ai pas voulu t'envoyer de notification de test).

## 75. Équipe : une charge propose la bonne personne de l'équipe (equipe.js v6)
- Constat : l'équipe est déjà reliée aux séances (champ `equipe` de la séance + charges avec `personne_id`) ; la fiche d'une personne liste ses séances, son rôle, ce qu'on lui a payé et ce que le client a payé (eqWorked, eqPaidOn, eqStats). Trou : une charge « Makeup » seule, sans personne choisie, ne se reliait pas (la proposition n'existait que si la personne était déjà sur la séance).
- Correction : dans le formulaire de séance, une charge pas reliée (type Makeup / Assistant / Location lieu, ou « Autre » dont le nom contient maquill / makeup / coiff / assistant : `eqRolesDeCharge`) propose « Qui a fait … ? » avec jusqu'à 3 personnes ACTIVES de l'équipe ayant ce rôle ; un appui sur son prénom l'ajoute à la séance avec son rôle ET relie la charge (`eqAjouterEtRelier`). L'ancienne proposition « Relier » (personne déjà sur la séance) reste.
- Test : tests/test_equipe_charge.js (12). Pas vérifié : sur le vrai formulaire de séance du téléphone. Pas fait : total payé par personne et par mois.

## 76. Séance : choisir le photographe et les autres personnes (equipe.js v7)
- Demande de Henzo : pendant la création d'une séance, choisir qui est le photographe, l'assistant et les autres ; rien d'obligatoire ; pouvoir ajouter une personne qui n'existe pas encore.
- Le bloc « Équipe sur cette séance » devient « Qui travaille sur cette séance ? » : ligne Photographe (liste : « Moi, je fais la séance » par défaut = rien d'enregistré, les photographes de l'équipe actifs, « + Ajouter un autre photographe » qui ouvre la fiche nouvelle personne avec le rôle photographe) ; un seul photographe à la fois ; puces « + Assistant, + Maquilleuse, + Vidéaste, + Autre personne » qui ouvrent la liste de l'équipe avec les gens du bon rôle en premier et « + Nouvelle personne : <rôle> ». Rôle voulu forcé à l'ajout (une maquilleuse peut être ajoutée comme assistante). Nouveau rôle d'équipe `photographe` (Photographes dans les listes). Enregistré dans `equipe` de la séance comme avant (aucun changement de base).
- Test : tests/test_equipe_charge.js (24). Pas vérifié : sur le vrai formulaire de séance du téléphone (style réel du bloc).

## 77. Charges d'un pack (prix.js v11)
- Dans « Tes chiffres » d'un pack : liste de charges (personne de l'équipe avec son tarif_habituel, ou autre charge), total, puis « Tu gagnes vraiment X (Y %) » avec détail et gain par heure.
- Le total reste dans `tarifs.cost` (utilisé par marges, devis, coach). Le détail des lignes est PRIVÉ : `user_preferences.pack_charges[id_pack]` (+ copie localStorage `px_charges`), jamais dans `details` (lu par les pages publiques).
- Attention : `tarifs.cost` lui-même est lisible par les pages publiques (select *). À traiter avec une vue ou une colonne privée (demande SQL).
- Test : tests/test_charges_pack.js (18). Options (pxOCost) pas encore concernées.

## 78. Photos de tenues sur les options + partage
- Option (prix.js v14) : jusqu'à 20 photos (réduites à 640 px, envoyées dans le bucket public `moodboard` sous `<uid>/tenues/`), adresses dans `tarifs.details.galerie` [{u,p}]. Bouton « Ajouter un autre prix (ex : Couple) » = nouvelle option dans les mêmes collections.
- Pages publiques (tenues-client.js, chargé en tête de tarifs.html et reserver.html) : miniatures toujours visibles, grisées tant que l'option n'est pas prise (+), puis « Choisissez votre tenue » (autant de choix que la quantité), loupe + grand format. Le choix voyage : `&t=idOption:0-2` dans le lien tarifs→réservation, et lignes `Tenue choisie (option) : n°3 [img:url]` dans p_message (aucun SQL). L'app les montre en miniatures dans la fiche réservation (outils.js `otTenuesDe`).
- Partage depuis l'option : grille JPEG, PDF, photos une par une (numéros d'origine), via navigator.share (WhatsApp...) ou enregistrement.
- Tests : tests/test_charges_pack.js (45), tests/test_tenues_client.js (21).

## 79. Visages dans les galeries clients (3 dépôts)
- Super App : `galerie-visages.js` (chargé par galerie.js v11) + dossier `visages/` (face-api, MIT, modèles). Après l'envoi de photos d'une galerie, l'analyse se lance seule ; bouton « Visages » dans une galerie : Analyser / Actualiser, Donner des noms, Supprimer. Tout se calcule sur le téléphone ; résultat envoyé au serveur galerie-clients (fichier `__analyse.json` dans le dossier de la galerie). Noms gardés à l'actualisation.
- galerie-clients (branche `visages-filtres`, PAS encore fusionnée dans main) : server.js : routes admin `/api/admin/galeries/:code/analyse` (GET/PUT/DELETE) + `/image/:fichier` ; le login renvoie `analyse` (sans les empreintes). Page client : `public/visages.js` (rangée de visages, filtres plan / personnes / format / couleur, « Photos comme celle-ci » dans la photo ouverte, « Ajouter à ma sélection »), aide et visite guidée mises à jour. Test : tests/test_visages_client.js (21).
- Test Super App : tests/test_visages.js (17, vraies photos d'exemple dans tests/fixtures_visages).
- Pas vérifié : qualité sur les vraies photos de Henzo, vitesse sur son téléphone, stockage réel du fichier d'analyse (R2/Supabase), affichage sur téléphone. À faire plus tard : télécharger la sélection / WhatsApp / diaporama plein écran / rappels d'avis discrets.

## 80. Visages : détecteur plus précis, noms génériques, affichage direct
- galerie-visages.js v2 : détecteur SSD (plus précis que Tiny, modèle ajouté dans visages/model), photos réduites à 1024 px, 2e essai moins strict si rien trouvé ; TOUS les visages sont listés (même vus sur une seule photo, max 60) ; « seul / couple / groupe » ne compte que les visages principaux (pas les passants au fond). Plus de questions de noms après l'analyse : le client voit « Personne 1, Personne 2... » (noms facultatifs via le bouton « Donner des noms »).
- Page client (galerie-clients visages.js v2) : les visages s'affichent directement ; les filtres par type sont sous une flèche « Filtrer par type de photo ».
- Il faut refaire « Actualiser les visages » sur les galeries déjà analysées.

## 81. Envoi fiable des photos de galerie (galerie-envoi.js v1)
- Demande de Henzo : la barre de progression doit rester après actualisation, l'envoi doit reprendre là où il s'est arrêté après une coupure, et on doit pouvoir toucher une photo pendant l'envoi pour la vérifier.
- Fait : une photo à la fois (3 essais, attend le retour d'internet), liste d'attente gardée dans IndexedDB (`henzo-galerie-envoi`) avec les fichiers ; barre flottante visible partout (Pause / Reprendre / Annuler, touche = liste des photos avec aperçu plein écran et croix) ; reprise automatique au rechargement dès que le mot de passe galerie est connu ; une photo « en route » au moment de la coupure est vérifiée sur le serveur avant renvoi (pas de doublon). galUpload (galerie.js v13) appelle guAjouter.
- Test : tests/test_galerie_envoi.js (15). Pas vérifié : vrai téléphone (quota IndexedDB sur de très gros lots : si plein, les photos non gardées sont à rechoisir via le bouton « Rechoisir les photos manquantes »), vrai serveur Render.
- Pas encore fait (demandé, à planifier) : meilleures photos par IA (pose/sourire/émotion, netteté, doublons), regroupement par lieu, ordre d'affichage (étoiles + glisser), couverture libre sur toutes les photos, aperçu pendant la création, nouveaux styles premium (épuré, cinéma, mur justifié, créatif, type Wix/Squarespace), croix de fermeture douce dans la photo ouverte côté client.

## 82. Détection de doublons à l'envoi (galerie-envoi.js v2)
- Avant d'envoyer, chaque photo est comparée aux photos déjà dans la galerie et entre elles : empreinte exacte (SHA-256) = « Identique (certain) » ; même nom d'origine + même image = « Même nom, même image » ; image quasi identique (empreinte visuelle 64 bits, écart ≤ 4) = « Très ressemblante : à vérifier ».
- Les suspectes ne sont PAS envoyées : elles attendent. À la fin de l'envoi, la fenêtre « Doublons à vérifier » montre la photo nouvelle à côté de celle de la galerie ; Henzo coche (une par une, tout, ou seulement les identiques) puis « Retirer » (doublons confirmés) ou « Garder » (pas des doublons, envoi). Les non cochées restent en attente (bouton « Vérifier » de la barre). Tout survit à une actualisation.
- Empreintes mémorisées côté serveur galerie-clients (`__empreintes.json`, routes GET/PUT `/api/admin/galeries/:code/empreintes`, réponse d'envoi avec `fichiers`, miniature admin `?v=thumb`). Les anciennes photos sans empreinte sont lues une seule fois (miniature). Si le serveur n'est pas à jour, la comparaison marche quand même pendant la visite (mais sans mémoire entre deux visites).
- Tests : tests/test_galerie_envoi.js (33), galerie-clients tests/test_empreintes_serveur.js (5). Pas vérifié : vrai serveur Render, vrai téléphone, vraies photos (seuil de ressemblance 4/64 choisi prudent : mieux vaut demander que supprimer à tort ; rien n'est jamais supprimé sans le clic de Henzo).

## 83. Aperçu en direct, couverture libre, croix de fermeture
- galerie-apercu.js v1 (chargé par galerie.js v15) : un petit téléphone « Aperçu en direct » en haut des réglages d'apparence, à la création ET à la modification d'une galerie : couleurs, titre, couverture, boutons, affichage (mosaïque / grille / grand / histoire). Pendant la création : tuiles d'exemple (les vraies photos n'existent pas encore) ; à la modification : les vraies photos.
- Couverture libre : le choix montre TOUTES les photos (avant : 60 max, en une ligne) ; dans l'onglet Photos, chaque photo a un bouton « Couverture » ; le badge suit la vraie couverture (avant : toujours la 1re).
- Page client (galerie-clients, extras.js v2) : croix de fermeture ronde en haut à droite de la photo ouverte (avant : cachée au bout de la barre du bas), elle s'estompe à 40 % après 2,5 s mais ne disparaît jamais, et revient au toucher.
- Tests : tests/test_galerie_apercu.js (17), tests/test_visages_client.js (38, galerie-clients).
- Pas vérifié : rendu sur téléphone. À faire : nouveaux styles de galerie premium (épuré, cinéma, mur justifié, créatif, type Wix/Squarespace), meilleures photos (IA : netteté, visages, pose/sourire, regroupement par lieu), ordre d'affichage (étoiles + glisser).

## 84. Styles de galerie premium (galerie-clients styles-galerie.css v1 + choix dans galerie.js)
- 6 nouveaux affichages : Magazine (grandes photos, air, numéros), Mur justifié (lignes de même hauteur sans trous), Cinéma (une photo par écran, défilement accroché), Polaroïd (cartes blanches penchées), Album (pages doubles avec pli), Mur à la une (grandes photos mêlées aux petites). 6 nouvelles ambiances : Noir pur, Ardoise, Bleu nuit, Bordeaux, Lin, Blanc pur. Nouveaux réglages : style des lettres (moderne / classique / fine) et espace entre les photos (serré / normal / aéré). Total : 10 affichages, 12 ambiances.
- Serveur galerie-clients : listes autorisées étendues (OPT_THEMES, OPT_AFFICHAGES, police, espace). L'aperçu en direct (galerie-apercu.js v2) montre tous les styles.
- Tests : galerie-clients tests/test_styles_client.js (29), tests/test_galerie_apercu.js (28).
- Pas vérifié : rendu sur téléphone, avec de vraies photos de Henzo. Pas fait : style façon « Wix » avec animations d'apparition, carrousel avec bandeau de miniatures.

## 85. Trier les photos : meilleures, rafales, lieux (galerie-tri.js v1)
- Bouton « Trier » dans une galerie. Analyse sur le téléphone (aucune photo envoyée à un service externe) : note 0-100 par photo = netteté (blocs les plus nets), lumière (sur le visage principal s'il y en a un), visages (yeux ouverts, sourire/émotion via le réseau d'expressions, visage de face, visage pas coupé), cadrage. Rafales = photos presque identiques voisines (empreinte visuelle + couleurs) : la meilleure est gardée. Lieux = même décor (couleurs) dans l'ordre de la galerie, jusqu'à 40, noms modifiables.
- Écran de choix : photos classées de la mieux notée à la moins bien notée, étoiles proposées (25 %, jamais une perdante de rafale), Henzo ajoute/retire, onglet « Par lieu », puis « Mettre mes étoilées en haut » (ordre de la galerie) ou « Ranger par lieu ». L'ordre reste modifiable à la main ensuite.
- Serveur : fichier `__tri.json` (routes GET/PUT/DELETE `/api/admin/galeries/:code/tri`, nettoyage nettoyerTri) ; le login envoie `tri` public (lieux seulement, pas les notes). Page client : filtre « Lieu » dans le panneau visages (visages.js v3).
- Limites honnêtes : c'est une aide automatique (netteté, lumière, yeux, sourire), pas un vrai juge de la beauté ou de la pose ; un jugement « artistique » demanderait une IA externe (payante, photos envoyées) : à décider avec Henzo. Seuils (netteté, lieux) choisis à l'œil : à ajuster après essai sur ses vraies galeries.
- Tests : tests/test_galerie_tri.js (24), galerie-clients tests/test_empreintes_serveur.js (11), tests/test_visages_client.js (42).

## 86. Carrousel, apparition des photos, fusion de personnes
- Nouveau style « Carrousel » (galerie.js `GAL_AFF`, aperçu `.gap-car`) : photos qui glissent + bande de miniatures (client : `extras.js` `miniatures()`, CSS `styles-galerie.css`).
- Nouvelle option « Apparition des photos » (aucune / douce / zoom) : `animation` dans les réglages, whitelist `OPT_ANIMS` côté serveur, `data-anim` sur la page client, révélation par IntersectionObserver (`extras.js` `revelations()`), désactivée si mouvement réduit.
- « Qui est qui ? » : menu « Même personne que… » par ligne, fusion des identifiants dans `ph.f` et recalcul de `n` (`galerie-visages.js` v3).
- Versions : galerie-apercu v3, galerie-visages v3, galerie.js v18, argent.js v176. Client : styles-galerie.css v2, extras.js v3.
- Non vérifié : rendu réel sur téléphone, Render en ligne.

## 87. Tri : pose, cadrage, apprentissage des goûts (gratuit)
- `galerie-tri.js` v2 : tête penchée et bouche ouverte sans sourire pénalisées (`penche`, `bouche`, `pose`), note de groupe = 60% moyenne + 40% le moins bon visage, placement des visages (tiers/centre, `gtPlace`), 8 mesures par photo (`gtMesures`).
- Apprentissage : à chaque validation d'étoiles (bouton Enregistrer ou Mettre en haut), `gtApprendre` compare étoilées / autres (min 3 de chaque), profil dans localStorage `gt_profil`, bonus max ±15 points (`gtAjust`, `gtReajuster`). `s0` = note de base (sauvée), `s` = note ajustée. Bouton « Oublier mes goûts » dans le menu.
- Serveur galerie-clients : `nettoyerTri` garde `x` (8 valeurs 0-100) par photo.
- Versions : galerie-tri v2, galerie.js v19, argent.js v177.
- Non vérifié : qualité réelle du tri sur de grosses galeries, profil appris seulement sur l'appareil utilisé.

## 88. Barre d'analyse au premier plan + reprise après actualisation
- Visages et tri n'ouvrent plus une fenêtre : une barre fixe en haut (`#gvtBarre`, `gvtBarre()` dans galerie-visages.js, z-index 100000) reste visible tout le temps.
- Le travail fait est gardé dans IndexedDB `henzo-galerie-analyse` (`gvtSave/gvtGet/gvtDel`, toutes les 8 photos, valable 24 h). Au rechargement, `gvtInterrompues()` affiche « Analyse interrompue — Reprendre / Abandonner »; la reprise ne relit que les photos manquantes.
- Arrêter = abandon (tâche effacée). Erreur = tâche gardée. `beforeunload` demande confirmation pendant une analyse.
- Versions : galerie-visages v4, galerie-tri v3, galerie.js v20, argent.js v178.

## 89. Mémoire des analyses (jamais refaire une photo déjà analysée)
- IndexedDB `henzo-galerie-analyse` v2 : magasin `taches` (analyse en cours, pour la barre « interrompue ») + magasin `photos` (une entrée par photo analysée : `gv:code:fichier` / `gt:code:fichier`, avec version `GV_VER`/`GT_VER`). `gvmCharger/gvmSauver/gvmNettoyer/gvmEffacer`.
- `gvLancer` et `gtLancer` ne traitent que les photos absentes de la mémoire (sauvegarde par paquets de 8, aussi sur arrêt ou erreur) ; le regroupement final est refait sur l'ensemble. Photos illisibles : réessayées. Option `{zero:1}` = « Tout recommencer à zéro » (menus Visages et Trier).
- Mémoire locale à l'appareil : sur un autre appareil, tout est refait une fois. Si la méthode change (version), les photos sont refaites.
- Client galerie : plusieurs visages choisis = « l'une de ces personnes » par défaut, choix « Toutes ensemble » ; message vide avec bouton « Tout afficher » (visages.js v4, app.js v10).
- Versions : galerie-visages v5, galerie-tri v4, galerie.js v21, argent.js v179.

## 90. Miniatures plus nettes
- Serveur galerie-clients : miniature 1000 px q85 (avant 600 px q80). Les anciennes miniatures (<900 px) sont refaites toutes seules à la première vue, ou en lot avec le bouton « Miniatures nettes » (Super App, `gvRegen` → POST `/regenerer?offset&limite=4`, barre `#gvtBarre`).
- Client : `&q=4` → `&q=5` dans app.js/extras.js pour ne pas garder les anciennes miniatures en cache navigateur (app.js v11, extras.js v4).
- Versions : galerie-visages v6, galerie.js v22, argent.js v180.
- Non vérifié : rendu réel sur téléphone, poids de chargement des galeries en 4G, durée de régénération sur Render.

## 91. Fusion de personnes durable + choix de plusieurs visages (client)
- `gvNomsSave` : l'empreinte `c` de la personne gardée devient la moyenne pondérée des personnes fusionnées ; `gvGrouper` refusionne deux groupes proches (<0.375) de l'empreinte d'une même personne connue, donc la fusion survit à « Actualiser » et à l'analyse automatique après envoi.
- Client (galerie-clients, visages.js v5, app.js v12) : un visage à la fois par défaut, bouton « Choisir plusieurs visages », message « Vous avez sélectionné N visages : … », choix « L'une de ces personnes » / « Toutes ensemble », message vide explicite.
- Versions : galerie-visages v7, galerie.js v23, argent.js v181.

## 92. Photos d'une galerie : grille tactile, lien de partage, corbeille, copie, analyses en file
- **Analyses** : plusieurs barres empilées (`#gvtBarre` = pile, `gvtBarre(o, retirer)`), file d'attente (`gvtDansLaFile`, `GVQ`) : visages et tri se font l'un après l'autre ; on peut tout demander d'un coup. Miniatures nettes : en parallèle (par galerie).
- **galerie-photos.js** (nouveau, v1, remplace `galRenderPhotos`) : toucher = ouvrir en grand (glisser/flèches/clavier, couverture, envoyer, corbeille) ; maintenir + glisser = changer l'ordre (sauvé tout seul, 500 ms) ; maintenir sans bouger = sélection ; barre d'actions (Envoyer, En haut, Copier vers, Supprimer) ; plus de corbeille collée à chaque photo.
- **Serveur galerie-clients** : `partage.js` (jetons AES-GCM qui cachent le dossier, nettoyage, corbeille 30 j, noms de copie) ; routes admin `/partages` (GET/POST/DELETE), `/corbeille` (GET/DELETE, `/deplacer`, `/restaurer`), `/copier` ; public `POST /api/partage/ouvrir` ; `/photo` et `/download` acceptent un dossier `p~<jeton>` (seulement les photos du lien, téléchargement seulement si permis). Corbeille = dossier `<dossier>__corbeille` + `__corbeille.json` ; liens = `__partages.json`. Le jeton dépend de `PARTAGE_SECRET` (sinon `ADMIN_PASSWORD`) : si ce secret change, les anciens liens cessent de marcher.
- **Page client** : `?partage=<jeton>` ouvre la mini-galerie (app.js v13) ; pas de « tout télécharger », pas de likes/statistiques.
- Tests : `test_partage_serveur.js` (vrai serveur + faux stockage, nécessite `npm install` dans galerie-clients), `test_partage_client.js`, `tests/test_galerie_photos.js` (Super App).
- Versions : galerie.js v24, argent.js v182, client app.js v13.
- Non vérifié : le glisser au doigt sur un vrai téléphone (testé à la souris), Render/Supabase/R2 en vrai.

## 93. Analyse des photos du studio sans IA (gratuit, sans limite)
- **Constat** : l'analyse des photos du studio passait par Gemini (seul à bien voir les photos), souvent « à la limite ». Henzo veut du gratuit, sans paiement.
- **Fait** : `studio-local.js` (v1, chargé par argent.js après studio.js) remplace `stAnalyser` : même moteur que le tri des galeries (`gtMesurer`, `gtMesures`, `gtNoter` de galerie-tri.js) → fiche par photo (netteté, lumière, sourire, cadrage, note /10), 1re photo conseillée, ordre, statut WhatsApp (2 meilleures), photos écartées (yeux fermés, floue, sombre, doublon) en gardant au moins la moitié. Si le moteur local échoue (modèles introuvables), repli sur l'ancienne analyse par IA (`stAnalyserIA`). L'IA ne sert plus qu'aux textes (relais Gemini/Groq/Mistral/DeepSeek déjà en place, ia.js).
- **Serveur galerie** (galerie-clients bd05216) : `/photo/...?v=thumb|medium` renvoie l'image directement (pas de redirection) si la demande vient de la Super App (CORS) : la redirection vers le stockage faisait échouer « Les photos n'ont pas pu être lues ».
- Test : `tests/test_studio_local.js` (17). `?v=` : studio.js 13, argent.js 183.
- À proposer ensuite : clés gratuites Groq + Mistral dans Réglages IA (le relais existe déjà).

## 94. Logique de publication du studio (objectif : réserver + se faire connaître)
- **Demande de Henzo** : pas seulement décrire une image, mais une vraie logique de publication (comment publier, hashtags, descriptions) pour convertir. Objectif = réservations ET notoriété ; rythme et suite varient (parfois coulisses, parfois photos Facebook + TikTok avec un son) ; **pas de saisie manuelle** des résultats.
- **Fait** : `studio-logique.js` (v1, chargé par argent.js après studio-local.js). 4 logiques au choix (`stChoisirLogique`) : Le résultat, Facebook + TikTok avec son, Résultat + coulisses, Teaser puis résultat. `stScenarioReco()` en conseille une avec la raison (déjà publié aujourd'hui → teaser ; TikTok amène ≥2 clients → duo ; pas de TikTok cette semaine → duo ; sinon base Facebook/WhatsApp). `stPlanEtapes` s'adapte (l'étape `page` reste toujours : elle enregistre la publication). Carte « Logique de publication » avant l'écriture des textes (étape Textes) et au-dessus du plan de diffusion. `stTextesPrompt` ajoute l'objectif (un seul appel vers WhatsApp, accroche, hashtags 2 marque / 3 locaux / 3 type de séance, pas de hashtags géants) et demande des conseils selon la logique.
- **Apprentissage sans saisie** : `stSourcesClients(60)` lit le champ « Comment il t'a connu » (CRM_SOURCES) des nouveaux clients des 60 derniers jours (déjà dans les fiches). Limite : dépend de ce champ rempli ; ce n'est pas une mesure exacte par publication.
- Test : `tests/test_studio_logique.js` (26). `?v=` : argent.js 184.
- À faire ensuite (si Henzo le veut) : relier chaque réservation à la publication qui l'a amenée ; description de la photo principale par IA (1 seule photo).

## 95. Variantes d'un pack (Au studio / Hors studio...)
- **Demande de Henzo** : un même service peut avoir plusieurs tarifs (studio, hors studio, autres), sans tout refaire à chaque fois. Le client choisit sur la page des tarifs. Choix de Henzo : « Les deux » (interrupteur par collection ET boutons sur chaque pack), variante créée avec « tout copié du pack ».
- **Modèle (aucun SQL)** : chaque variante est un VRAI pack (sa ligne `tarifs`, son prix, son contenu, ses charges) : réservation (`&f=id`), devis, factures, séances marchent comme avant. `details.variante = { g: id du pack d'origine, nom }`. L'original porte aussi un nom (ex : Au studio) ; la copie a pour nom de ligne `Base - Nom` (ex : `Pack Éclat - Hors studio`).
- **App (prix.js v15, crm.js v50)** : bouton « Ajouter une variante » sur chaque pack (et dans la fiche) → 2 questions la 1re fois (nom du pack actuel, nom de la nouvelle), puis copie complète (contenu, durée, charges privées) et ouverture de la fiche pour mettre le prix. Champ « Nom de cette variante » dans la fiche, pastille du nom dans la liste. « Dupliquer » ne crée pas de fausse variante. Enregistrer un pack garde sa variante.
- **Page client (tarifs.html)** : `packsOf(c)` ne montre qu'une variante par groupe ; `packsAll(c)` = toutes. Interrupteur de collection `.vc` (noms de variantes de la collection, visible si ≥ 2) = `vCol` ; pastilles `.vr` sur chaque pack (nom + prix) = `vPick` (prioritaires sur l'interrupteur). Changer de variante garde le pack choisi (le total et le lien `f=` suivent). « À partir de » = plus petit prix de toutes les variantes. PDF : toutes les variantes (noms complets via `nomPack`). Message WhatsApp : nom complet. Collection sans choix : rien ne change.
- **Non fait / à savoir** : l'interrupteur compare les NOMS de variantes (« Au studio » écrit pareil partout) ; les pages `reserver.html` affichent le nom de ligne du pack (donc « Pack Éclat - Hors studio ») ; copier une collection garde les variantes mais leur groupe pointe l'ancien pack d'origine (le regroupement marche quand même).
- Tests : `tests/test_tarifs_variantes.js` (29, vraie page + fausse base + capture), `tests/test_prix_variantes.js` (25, éditeur). Non vérifié : sur le vrai téléphone, avec les vraies données.

## 96. Autorisation de publication (avec visages / sans visages / aucune)
- **Niveaux** : `tout`, `sans_visages`, `aucune`. Rien de choisi = « non défini » (NULL), traité comme « aucune ». Constantes et fonctions communes (`PUB_NIVEAUX`, `pubNiveau`, `pubLabel`, `pubEffectif`) dans `contrat-commun.js`.
- **Texte de l'article** : écrit UNE SEULE FOIS dans `contrat-commun.js` (`PUB_ARTICLE_DEFAUT`, `{N}` = numéro, `{A}{B}{C}` = case cochée). Modifiable dans l'app : Mes contrats > « Texte de l'article publication » (gardé dans `user_preferences.pub_article`, lu via `window.CT_PUB_MODELE`). Il remplace les anciens articles « Droits sur les photos » et « Utilisation par le Studio (droit à l'image) » (sauf modèle collaboration).
- **Contrat** (`contrats.js`) : 3 cases (une seule), choix enregistré dans `contrats.donnees` (`pub_niveau`, `pub_date`, `pub_ajust`, `prix_base`, `pub_regle`). Obligatoire pour signer (studio ou client), envoyer, imprimer (`ctPubOk`). Anciens contrats non signés : l'article est ajouté à l'ouverture ; signés : intacts. `contrat.html` refuse la signature s'il n'y a pas de choix. **Lien à distance** : le client coche lui-même son choix sur `contrat.html`. À chaque enregistrement le Studio met dans `donnees.pub_options` le prix et le texte du prix des 3 niveaux (`ctPubOptions`). La fonction SQL `contrat_choisir_pub` applique UN de ces 3 choix (cases du contrat, prix, `pub_par: 'client'`) ; `contrat_signer` refuse sans choix (sauf collaboration). Le Studio reporte le choix sur la séance à l'ouverture de la liste, à « Vérifier maintenant » et à l'ouverture d'un contrat envoyé. Un ancien lien envoyé sans options affiche « Un choix manque » : renvoyer le contrat depuis l'app. SQL : `supabase/publication.sql` partie 2 (testée en transaction annulée puis appliquée). Test : `tests/test_contrat_client.js`.
- **Grille** (`publication.js`) : Studio > Tarifs > Ma grille > « Autorisation de publication et prix » (remise/supplément, % ou F, aperçu). Réglage dans `user_preferences.pub_grille`, par défaut tout à 0. Le même réglage vaut pour toutes les collections.
- **Séance** : colonnes `shoots.pub_niveau`, `pub_date`, `pub_ajust` (ajustement déjà dans le prix de la séance), `pub_historique` (JSON). Badge vert / orange / rouge / gris sur la ligne fermée + fiche (changer le niveau, note, historique). Le choix du contrat est recopié sur la séance (`pubSyncContrat`) ; le prix de la séance suit seulement si séance et contrat étaient d'accord sur le prix de base. À la main : case « mettre le prix à jour ».
- **Avertissements** (`pubGarde`) : « aucune » et « non défini » demandent confirmation avant `mkPreparerSeance`, `mkSharePost`, `mkPublished`, `stOuvrir`, `stCoverTelecharger`. « sans visages » : simple rappel. Pas de garde sur la galerie privée du client (livraison, pas publication).
- **Factures** (`factures.js`) : `proformas.pub_niveau` ; bouton « Facture avec publication » sur la séance (`pubPreFacture`) ; ligne `{pub:true}` (peut être négative : `calc` l'accepte) ; mention « Autorisation de publication : … » dans le PDF. Les factures qui en dérivent (acompte, finale) reprennent ligne et niveau.
- **SQL** : `supabase/publication.sql`, testé en transaction annulée puis appliqué (additif ; les 14 séances existantes sont passées à « non défini »).
- **Test** : `tests/test_publication.js` (dans `tout-lancer.sh`). Versions : `contrat-commun.js` v5, `contrats.js` v5, `publication.js` v1, `factures.js` v10.

## 97. Portail de dépôt de fichiers (recevoir de gros fichiers)
- **Demande de Henzo** : un lien pour que son équipe / un proche / un tiers dépose des fichiers (rushs de plusieurs Go, RAW, photos, documents), rapide, fiable, qui reprend après coupure. Choix : lien secret + code ; fichiers gardés jusqu'à suppression.
- **Où** : le serveur est dans le dépôt **galerie-clients** (branche `claude/portail-depot`, PAS fusionnée dans main). `depot.js` (API) + `public/depot.html` (page de dépôt) ; branché dans `server.js`. Côté Super App : `depots.js` v1 (bouton « Dépôt de fichiers » en haut de l'onglet Galerie + entrée du guide).
- **Principe** : le navigateur envoie les fichiers directement à Cloudflare R2 par morceaux de 16 Mo (3 en parallèle), via des adresses signées ; le serveur ne touche jamais les octets. Reprise : R2 (`ListParts`) dit quels morceaux sont déjà reçus ; la page garde l'envoi en cours dans `localStorage` (clé nom|taille|date) : il faut re-choisir le même fichier après fermeture. Pas de base de données : réglages du portail dans `depots/_config/<id>.json` du bucket, fichiers dans `depots/<id>/`.
- **À faire par Henzo (une fois)** : 1) vérifier que Render a les variables `R2_*` (sinon le portail répond « R2 non configuré ») ; 2) dans Cloudflare R2 > bucket > Paramètres > CORS : autoriser `PUT` (et `GET`, `HEAD`) depuis `https://galerie-client.henzostudio.com`, en-têtes `*`, exposer `ETag` ; 3) optionnel : `DEPOT_ORIGINE`, `DEPOT_SECRET`, `DEPOT_MAX_GO` (200 par défaut). Code à 6 chiffres, 20 essais ratés = portail bloqué 15 min.
- **Limites** : pas de téléchargement groupé en ZIP ; pas de copie directe vers une galerie ; les fichiers coûtent du stockage R2 (10 Go gratuits).
- **Tests** : `tests/test_depots.js` (16) ici ; dans galerie-clients `tests/test_depot_serveur.js` (45, faux R2) et `tests/test_depot_page.js` (9, vrai navigateur avec coupure réseau et fermeture/réouverture). Un test a trouvé et fait corriger un bug (compteur d'essais de code jamais cumulé).
- **Ajouts (session suivante)** : `depots.js` v6 : miniatures des photos reçues + bouton Ouvrir (œil), boutons espacés (corbeille rouge séparée, confirmation déjà présente), onglet Galerie en deux sections (« Galeries pour mes clients » / « Réception de fichiers » avec la liste des portails), et **progression en direct** (interrogation toutes les 3 s : barre, %, Mo reçus/total, toast « Reçu en entier »). La progression exige le serveur à jour : branche `claude/depot-progression` de galerie-clients (route `/fichiers` renvoie `recu`, `parties`, `taille` pour chaque envoi en cours ; `taille` perdue si Render redémarre ; test serveur 46). Sans la mise à jour serveur, l'écran affiche seulement le nom de l'envoi en cours. La barre avance par morceaux de 16 Mo (R2 ne compte que les morceaux finis).
- **Ajouts (suite)** : `depots.js` v7 : fichiers reçus en **grille** (3 colonnes, groupés par jour, 30 puis « Voir plus »), sélection (pastille ronde), « Tout sélectionner », « Télécharger (N) » / « Tout télécharger » (un par un, pas de ZIP : le navigateur peut demander d'autoriser plusieurs téléchargements), « Supprimer (N) » avec confirmation ; mise à jour **en direct** (toutes les 3 s dans un portail, toutes les 8 s dans la liste, sans perdre la sélection) ; portails **avec ou sans code** (choix à la création, « Ajouter un code » / « Retirer le code »). Serveur (branche `claude/depot-progression` de galerie-clients) : `sansCode`, code vide = le lien suffit, ouverture avec code vide ne compte pas comme essai raté ; page de dépôt : bouton « Réessayer ce fichier », relance au retour d'internet, fichiers interrompus nommés. Limite honnête : un navigateur ne peut pas envoyer en arrière-plan une fois la page fermée ; il faut rouvrir le lien et rechoisir les mêmes fichiers (reprise sans renvoi). Test `test_depot_page.js` : 1 échec déjà présent avant (« morceau 1 non renvoyé »), non lié.
- **Alertes de réception** (`depots.js` v8) : bouton « Me prévenir quand on m'envoie des fichiers » sous la liste des portails (clé `depNotif` dans localStorage). Toutes les 10 s, vérifie les portails ouverts et envoie : « Envoi en cours » (début), « Réception : a.mp4 : 48 % » (une seule notification mise à jour, silencieuse), « Fichier reçu » / « Tout est reçu ». **Limite** : ne marche que si l'application est ouverte ou en arrière-plan (le téléphone peut la geler) ; une vraie notification application fermée demande des notifications push (VAPID + abonnement + envoi depuis le serveur Render), non faite.
- **Non vérifié** : le vrai R2 et la vraie règle CORS Cloudflare, le rendu sur le téléphone.

## 98. Soldes justes : pointer ses comptes, bilan du dimanche, alerte, saisie en un geste
- **Demande de Henzo** : certains jours il ne note pas ses mouvements, les soldes de l'app s'éloignent de la réalité. Corriger l'existant sans tout réinitialiser, puis rester rigoureux sans être envahi par des pop-ups.
- **Fait** (`remise-niveau.js` v1, chargé par argent.js, aucun SQL) :
  - **Pointer mes comptes** (`rnOuvrir`) : il tape le vrai solde de chaque compte, l'écart s'affiche en direct, à la validation une ligne « Ajustement » datée (note « Remise à niveau du … : compte ») est créée par compte en écart (même forme que « Ajuster le solde » d'`argent.js`). Rien n'est effacé ni remis à zéro. Comptes laissés vides = ignorés. Bilan final + bouton « Coller mes SMS » si l'écart est gros.
  - **Alerte d'écart** : gros écart = max(5 000 F, 5 % des soldes) ; pointage en retard (≥ 8 jours) ; compte sans mouvement depuis 7 jours alors que les autres bougent. Carte « Soldes justes ? » sous « Mon argent noté » (`#rnCarte`).
  - **Saisie en un geste** (`rnRapide`, `parseSaisie`) : « taxi 1000 wave », « reçu 25 000 orange », « repas 2k cash » ; micro (dictée du navigateur) si disponible ; aperçu avant d'enregistrer.
  - **Rappel sobre** (`doitPopup`) : une seule fenêtre par jour au maximum ; dimanche à partir de 17 h (bilan), ou ≥ 8 jours sans pointage (à partir de 10 h), ou ≥ 3 jours sans rien noter (à partir de 12 h) ; boutons « Plus tard (demain) » et « Pas cette semaine » ; jamais si une feuille est ouverte ou si un champ est en cours de saisie.
  - État dans `localStorage hz_rn` + `user_preferences.argent_pointage` (via `crmSavePrefs`).
- **Non fait** : notification poussée du matin (il faudrait modifier la fonction Supabase `rappel-argent`, déjà active à 20 h) ; saisie par WhatsApp (il faudrait un serveur).
- **Test** : `tests/test_remise_niveau.js` (37). Non vérifié : sur le vrai téléphone, avec les vraies données, et la dictée vocale (dépend du navigateur).

## 99. Autorisation de publication dans la réservation en ligne
- **Demande de Henzo** : pour les séances studio (souvent sans contrat), le client choisit dès la réservation.
- **Page `reserver.html`** : bloc « Vos photos sur nos réseaux » avec 3 cases (une seule), **choix obligatoire** (message sinon). Envoi par `creer_reservation4` (nouvelle fonction, enveloppe `creer_reservation3`) ; si elle n'existe pas encore, repli sur 3 puis 2 en ajoutant le choix dans le message. Pas d'effet sur le prix affiché au client (la grille de prix est dans les préférences privées).
- **SQL** : `supabase/publication-reservation.sql` (colonne `reservations.pub_niveau` + `creer_reservation4`), testé en transaction annulée puis appliqué. Additif.
- **App (`outils.js`)** : le détail d'une demande montre « Publication » ; à l'acceptation (`otAcceptResa`), la séance créée reprend `pub_niveau`, `pub_date` et une ligne d'historique (source « réservation en ligne »). Le badge de la séance est donc rempli d'office ; le contrat peut le confirmer ou le changer. Le prix n'est pas ajusté tout seul (bouton « Changer le niveau » > mettre à jour le prix).
- **Test** : `tests/test_tenues_client.js` (25, dont blocage sans choix, 3 cases, une seule cochée, envoi `p_pub`). Non testé automatiquement : l'acceptation d'une demande dans l'app (relue seulement).

## 100. Notification du matin pour pointer ses comptes
- **Fonction Supabase `pointage-matin`** (source : `supabase/pointage-matin.ts`), déployée (sans JWT, comme `rappel-argent`), cron `pointage-matin-cron` à **8 h 07 tous les jours** (heure de Côte d'Ivoire = UTC). Le rappel du soir (`rappel-argent`, 20 h) n'est pas modifié.
- **Sobre** : une notification seulement (1) le **dimanche** (« Bilan du dimanche »), sauf si les comptes ont déjà été pointés ce jour ; (2) si le dernier pointage date de **8 jours ou plus** (ou jamais), au plus **une fois tous les 3 jours**. Rien si rien n'est encore noté. Même interrupteur que le rappel du soir (`user_preferences.rappel_argent`, bouton « Rappel du soir » de la carte « Mon argent noté » : le couper coupe les deux).
- **Dernier pointage** lu dans `user_preferences.argent_pointage.dernier` (écrit par `remise-niveau.js`) et dans la dernière ligne « Ajustement » nommée « Remise à niveau… ».
- **Test** : logique de décision testée à part (9 cas) ; test à blanc réel via `net.http_post` avec `{"dry":true,"now":"..."}` (dimanche → bilan, mardi sans pointage → retard). Aucun envoi réel testé (OneSignal) : première vraie notification attendue le prochain matin concerné.
- **Limite** : « Pas cette semaine » (bouton de la fenêtre dans l'app) reste local à l'appareil et ne coupe pas la notification du matin.

## 101. Look Graphite par défaut + kit de style pour les IA
- **Thème par défaut = Graphite** (celui que Henzo a choisi : gris anthracite + vert citron `#b6f23a`). Avant : « Henzo Studio » olive. Changé dans `argent.js` (`agGetTheme`, `agApplyTheme`), `theme-perso.js` (retour au thème par défaut), `index.html` (`data-theme`, `theme-color`). Les personnes qui ont déjà choisi un thème gardent le leur (`ag_theme`). Le thème olive « Henzo Studio » reste disponible dans Thèmes.
- **Dossier `design/look-henzo/`** : `SKILL.md` (le look décrit pour une IA, format skill Claude), `tokens.css`, `exemple.html` (reproduit l'écran du coffre), `PROMPT-A-COLLER.md`, et `design/LISEZ-MOI.md`. À tenir à jour si le look change.
- **Non touché** : les pages publiques clientes (tarifs, réservation, contrat) gardent leur propre thème (réglage « pages »).

## 102. Sauvegarde automatique des comptes
- **Existait déjà** (`outils.js`, `otAutoBackup`) : une sauvegarde en ligne par jour à l'ouverture de l'app (table `app_backups`), qui contient tous les comptes (`tables.accounts`) et mouvements. Vérifié en base : 60 sauvegardes depuis le 19/10, la dernière contient les 5 comptes et les 88 mouvements.
- **Ajouté** (`remise-niveau.js`) : sauvegarde « Avant remise à niveau » juste avant de valider un pointage (si elle échoue, le pointage continue) ; ligne « Comptes sauvegardés automatiquement : aujourd'hui à 18:03 » sur la carte « Soldes justes ? ». Correctif : l'assistant se ferme après validation (il restait ouvert sous le bilan).
- **Test** : `tests/test_remise_niveau.js` (40).
- **À savoir** : environ 1,4 Mo par sauvegarde, 21 Mo au total ; le nettoyage des anciennes se fait à la main (Stockage). Restauration : Mes données.

## 103. Sauvegarde automatique plus fréquente
- **`outils.js`** (`otAutoBackup`) : au moins une sauvegarde par jour (« Automatique du jour »), PLUS une « Automatique (fréquente) » toutes les 6 h environ **si quelque chose a changé** (empreinte `otBackupSig` : mouvements, montants, comptes, séances, clients, coffres, notes, gardée dans `localStorage hz_bk_sig`). Vérification à l'ouverture (20 s), toutes les 30 min app ouverte, et au retour sur l'app.
- **Nettoyage** (`otBackupPrune`) : seules les sauvegardes « fréquentes » de plus de 2 jours sont supprimées, en gardant la dernière de chaque jour. Les « du jour », « Avant remise à niveau », « Automatique avant restauration/réinitialisation » et les manuelles ne sont jamais supprimées automatiquement.
- Coût : ~1,4 Mo par sauvegarde ; au plus ~4 par jour pendant 2 jours puis 1 par jour.
- **Test** : `tests/test_sauvegarde_auto.js` (13, fonctions pures). Non testé de bout en bout : le cycle réel avec la base en ligne.
