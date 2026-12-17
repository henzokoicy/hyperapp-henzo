// Sauvegarde automatique : quand sauvegarder (jour / fréquente), quoi nettoyer, et rien d'autre ne disparaît
const fs = require('fs'); let ok = 0, ko = 0; const t = (n, c) => { if(c) ok++; else { ko++; console.log('ECHEC ' + n); } };
const src = fs.readFileSync(__dirname + '/../outils.js', 'utf8');
const bloc = src.slice(src.indexOf("const OT_BK_FREQ"), src.indexOf("let _otBkOccupe"));
const F = new Function(bloc + '; return { otBackupDecision, otBackupPrune, otBackupSig, OT_BK_FREQ };')();
const H = 3600 * 1000, D = 24 * H;
t('jamais sauvegardé : sauvegarde du jour', F.otBackupDecision(null, false) === 'jour');
t('plus de 24 h : sauvegarde du jour (même sans changement)', F.otBackupDecision(25 * H, false) === 'jour');
t('3 h plus tôt, du nouveau : rien (trop tôt)', F.otBackupDecision(3 * H, true) === null);
t('7 h plus tôt, rien de nouveau : rien', F.otBackupDecision(7 * H, false) === null);
t('7 h plus tôt, du nouveau : sauvegarde fréquente', F.otBackupDecision(7 * H, true) === 'frequente');
t('pile 6 h, du nouveau : sauvegarde fréquente', F.otBackupDecision(6 * H, true) === 'frequente');
const now = Date.parse('2026-12-20T12:00:00Z'), e = (iso, label, id) => ({ id, label: label || F.OT_BK_FREQ, created_at: iso });
const L = [e('2026-12-20T11:00:00Z', null, 1), e('2026-12-19T10:00:00Z', null, 2),
  e('2026-12-17T20:00:00Z', null, 10), e('2026-12-17T14:00:00Z', null, 11), e('2026-12-17T03:00:00Z', null, 12),
  e('2026-12-16T18:00:00Z', null, 13), e('2026-12-16T07:00:00Z', null, 14),
  e('2026-12-17T08:00:00Z', 'Automatique du jour', 20), e('2026-12-15T08:00:00Z', 'Automatique du jour', 21), e('2026-12-14T08:00:00Z', 'Avant remise à niveau', 22), e('2026-12-13T08:00:00Z', 'Ma sauvegarde', 23)];
const del = F.otBackupPrune(L, now).sort((a, b) => a - b);
t('récentes (moins de 2 jours) : jamais supprimées', !del.includes(1) && !del.includes(2));
t('17 déc. avec 3 fréquentes : on garde la plus récente (10), on supprime 11 et 12', del.includes(11) && del.includes(12) && !del.includes(10));
t('16 déc. avec 2 fréquentes : on garde 13, on supprime 14', del.includes(14) && !del.includes(13));
t('les sauvegardes du jour, « avant remise à niveau » et manuelles ne sont JAMAIS supprimées', ![20, 21, 22, 23].some(x => del.includes(x)));
t('exactement 3 suppressions', del.length === 3);
t('liste vide : rien à supprimer', F.otBackupPrune([], now).length === 0);
const a = F.otBackupSig(); t('empreinte calculable sans l\'app (pas d\'erreur)', typeof a === 'string' && a.split('|').length === 7);
console.log(ok + ' OK, ' + ko + ' ECHEC'); process.exit(ko ? 1 : 0);
