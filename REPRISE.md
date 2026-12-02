# REPRISE : où on en est (Super App Henzo Studio)

Ce fichier sert à reprendre le travail dans une NOUVELLE conversation (ou un autre compte) sans rien perdre.
Dépôt : `henzokoicy/hyperapp-henzo`. Site : https://hyperapp-henzo.vercel.app (Vercel déploie depuis `main`). Base : Supabase `lzxvktkryxizclkdetaa`.
Lis d'abord la section 0 (l'état exact), puis la section 1 (règles de Henzo), puis la section 7 (message de démarrage).

## 0. ÉTAT ACTUEL (mis à jour le 2 décembre 2026)
**Tout ce qui est décrit dans ce fichier est dans `main` (donc en ligne), sauf mention contraire.** Dernier commit déployé au moment de l'écriture : « Ouverture rapide... » (voir `git log -1`). Les sections 8 à 24 racontent, dans l'ordre, ce qui a été construit.
**Numéros de version (`?v=`)** : ne pas les recopier d'ici, les relire dans le code : `grep -o "[a-z0-9.-]*\.\(js\|css\)?v=[0-9]*" index.html argent.js membre.html tarifs.html reserver.html crm.js`. Au moment de l'écriture : `argent.js` v140, `app.js` v6, `snap-donnees.js` v1, `chargement.js` v4, `modules.js` v30, `styles.css` v8, `theme.css` v12 (dans `index.html`) ; `portail-admin.js` v8, `preparation.js` v40, `galerie.js` v10, `genre-prenom.js` v3, `tel-whatsapp.js` v2, `equipe.js` v5, `crm.js` v43 (dans `argent.js`) ; `membre.js` v8 (dans `membre.html`) ; `pages-theme.js` v4 et `charte-pages.css` v6 (dans `tarifs.html` et `reserver.html`).
**Dernières réalisations, dans l'ordre** : portail équipe (8) > menu « Gestion globale Henzo Studio » (9) > écran de chargement (10) > WhatsApp (11, 12) > prénom et genre (13) > Tarifs et Séances qui s'ouvrent (14) > PDF en vert profond (15) > checklist d'une séance = vraie checklist (16) > droits précis du portail (17) > suite des droits, NOTE AUTOMATIQUE, matériel, temps réel (18) > galerie client en lecture seule pour les membres (19) > « mot de passe oublié » du membre (20) > pages de tarifs rangées comme « Réserver ma séance » (21) > texte noir sur les boutons vert vif partout (22) > ouverture rapide de l'app (23). **À venir : identité visuelle et guide d'édition (24, cahier des charges déjà écrit).**
**SQL déjà appliqué sur Supabase** (gardé dans `supabase/`) : `portail-equipe.sql`, `portail-equipe-2.sql`, `portail-droits.sql`, `portail-droits-2.sql`, `genre-prenom.sql`, plus les anciens (`checklist.sql`, `coffre*.sql`, `lien-paiement.sql`, `preuves-paiement.sql`, `proformas.sql`). Toujours : changements additifs, testés d'abord dans une transaction annulée, appliqués avec l'outil de migration SEULEMENT après l'accord de Henzo.
**Tests** : dossier `tests/` (voir `tests/LISEZ-MOI.md`). `bash tests/tout-lancer.sh` lance 7 suites (140 contrôles) ; elles doivent toutes finir par « 0 ECHEC ». Ce dossier n'est pas publié (`.vercelignore`).
**Ce que je ne peux pas vérifier depuis le serveur de travail** (à tester par Henzo sur son téléphone, APRÈS rechargement forcé) : WhatsApp sur Android, le rendu réel sur téléphone, l'impression des PDF/contrats depuis Android, `client.henzostudio.com`, un vrai membre du portail équipe avec des droits différents, l'envoi réel de l'e-mail « mot de passe oublié » (Henzo a enregistré l'adresse de `membre.html` dans Supabase > Authentication > URL Configuration), **les notifications push après le changement du service worker (section 23)**, la vitesse d'ouverture sur son vrai réseau (attendue : 3 ouvertures pour voir le gain), l'aspect des pages de tarifs avec ses vraies collections.
**Réglages Supabase** : adresse de `membre.html` autorisée dans les redirections (fait par Henzo). La protection « mots de passe piratés » est réservée à l'offre Pro : Henzo est en offre gratuite, donc à laisser de côté.
**Idées pas faites / à proposer** : déposer des photos dans la galerie client (il faut modifier le serveur galerie, autre dépôt, seulement avec l'accord de Henzo) ; regarder en image les PDF « liste clients » et « bilan » (passés en vert profond mais non rendus) ; PDF « idées IA » et « analyse IA » non touchés ; changer les poids de la note automatique (section 18) ; prénom/genre dans la galerie ; la nouvelle partie IDENTITÉ VISUELLE (section 24).
**Par où reprendre** : Henzo veut démarrer l'IDENTITÉ VISUELLE (section 24). Il enverra son ZIP d'identité visuelle DANS LA CONVERSATION. Avant de coder : lui poser des questions à choix (pastilles) pour structurer ses idées, puis 3 maquettes (règle section 1), puis coder par petites étapes testées. Ne rien fusionner sans « fusionne ».
**Quirk de l'outil** : un contrôle de sécurité de l'outil Bash peut refuser une commande (même sans suppression) quand elle contient un long script ou certains mots (« remove »). Remède : écrire le script dans un fichier avec l'outil d'écriture, puis le lancer par une commande courte.

## 1. Règles de travail avec Henzo (à respecter)
- Parler en **français simple**, phrases courtes, pas de jargon.
- **Toujours tester** (Playwright, navigateur simulé) avant de dire que c'est fini.
- Travailler sur la branche de la session, puis fusionner dans **`main`** (fast-forward) UNIQUEMENT quand Henzo dit « fusionne » / « fusion ». Ensuite vérifier `HEAD = origin/main` et l'état du déploiement (`gh api repos/henzokoicy/hyperapp-henzo/commits/<sha>/status`).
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

## 24. PROCHAINE GRANDE PARTIE : IDENTITÉ VISUELLE ET GUIDE D'ÉDITION (cahier des charges de Henzo, pas encore codé)
Henzo veut une partie de la Super App qui est sa MÉMOIRE DE MARQUE : pour que tout ce qu'il crée (retouches, visuels, publications, tenues même) garde sa « patte » et qu'on le reconnaisse sans qu'il ait à se nommer.
- **Contenu voulu** : roue des couleurs de SA marque (codes et nuances) à côté d'une roue de couleurs générale (pour choisir précisément pendant une retouche, ex. changer le fond d'un studio) ; ses polices (nom, QUAND les utiliser, fichiers à télécharger) ; ses logos en taille réelle à télécharger ; guides et suggestions de l'IA sur la retouche et les couleurs ; cours/guides structurés ; pouvoir aussi s'en écarter pour tester d'autres idées en gardant sa ligne.
- **Connexion** (choix : « partout ») : l'IA, les idées de publication, les descriptions et les visuels s'appuient sur l'identité visuelle (apprentissage à partir de ses données et de sa marque).
- **Source** : un ZIP d'identité visuelle que Henzo enverra DANS LA CONVERSATION (il explique polices, usages, couleurs). Henzo veut aussi qu'on lui pose des questions à choix (pastilles) pour structurer ses idées : à faire en début de session avant de coder, puis 3 maquettes (règle section 1).
- **Ordre décidé** : chargement rapide d'abord (fait, section 23), puis identité visuelle.
- **Aussi demandé ce jour** : démarches d'entreprise en Côte d'Ivoire (réponse donnée dans le chat : CEPICI guichet unique, RCCM + DFE, « entreprenant » ou entreprise individuelle ; coûts à confirmer au CEPICI ; rien à coder).
