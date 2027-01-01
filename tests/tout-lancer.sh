#!/bin/bash
# Lance tous les tests automatiques de la Super App (navigateur simulé, fausse base de données).
# À lancer depuis n'importe où :  bash tests/tout-lancer.sh
# Il faut : node + playwright (déjà installés dans l'environnement de travail), et python3 + Pillow pour les mesures de contraste.
cd "$(dirname "$0")" || exit 1
echo "=== Syntaxe de tous les fichiers JS ==="
( cd .. && for f in $(git ls-files '*.js' | grep -v min.js); do node --check "$f" || echo "ERREUR $f"; done; echo "terminé" )
echo
echo "=== Tests (chacun doit finir par : N OK, 0 ECHEC) ==="
for t in test_demarrage_rapide test_sw test_tarifs_etapes test_membre test_admin test_genre_eq test_wa_galerie test_identite test_identite_app test_identite_creations test_identite_apprentissage test_emplacements test_champs_courts test_conseiller test_corbeille test_cap test_journal_argent test_couverture test_couverture_page test_notif_couverture test_stockage test_comm test_comm_mois test_vrac test_sante test_deroule_look test_facture_seance test_publication test_depots test_depots_choix test_remise_niveau test_sauvegarde_auto test_contrat_client test_mood_tenues test_equipe_charge test_charges_pack test_tenues_client test_visages test_galerie_envoi test_galerie_apercu test_galerie_tri test_galerie_photos test_galerie_videos test_studio_local test_studio_logique test_tarifs_variantes test_prix_variantes; do
  printf "%-26s " "$t"; node "$t.js" 2>&1 | tail -1
done
