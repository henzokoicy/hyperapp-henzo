// ============================================================
// COMM.JS - Communication : mon ton de marque + le kit anti-crise
// ------------------------------------------------------------
// - Mon ton de marque : 5 questions (tu/vous, ton, phrase de fin, ce que je ne dis jamais,
//   mes valeurs). Gardé sur l'appareil et dans le compte (user_preferences.ton_marque).
//   Les autres fonctions lisent window.TON_HENZO().
// - Kit anti-crise : 9 situations (retard, annulation, livraison en retard, fichiers perdus,
//   mauvais avis, client en colère, rumeur, imprévu, hausse de prix). Pour chacune : quoi faire
//   dans l'ordre, quoi dire, quoi éviter, et un message prêt à copier ou envoyer sur WhatsApp,
//   écrit dans mon ton. Option : le reformuler avec l'IA.
// - Mes communiqués : historique des messages enregistrés (user_preferences.communiques).
// - Fin de mois : bilan du mois, message de merci prêt, visuel (atelier Créations), carte sur l'Accueil les 3 derniers jours.
// - Calendrier de communication : prochaines dates (fêtes, saisons, anniversaire du studio) avec idée de visuel et message.
// Aucune table créée. Entrée : window.agComm.ouvrir(), agComm.kit(id), agComm.finDeMois(), agComm.calendrier().
// ============================================================
(function(){
'use strict';
const CLE_TON = 'hz_ton', CLE_COM = 'hz_communiques';
const E = s => (typeof agEsc === 'function' ? agEsc(String(s == null ? '' : s)) : String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
const ic = (n, s) => (typeof agIcon === 'function' ? agIcon(n, s || 16) : '');
const TONS = [['chaleureux', 'Chaleureux'], ['elegant', 'Élégant'], ['simple', 'Simple et direct'], ['pro', 'Professionnel'], ['joyeux', 'Joyeux']];
const DEF_TON = { adresse: 'vous', tons: ['chaleureux', 'elegant'], fin: '', jamais: '', valeurs: '', fait: false, anniv: '', perso: [] };

// ---------- Mon ton ----------
let TON = null, COM = null, timer = null;
function lireTon(){
  if(TON) return TON;
  let l = null; try { l = JSON.parse(localStorage.getItem(CLE_TON) || 'null'); } catch(e){}
  TON = Object.assign({}, DEF_TON, l && typeof l === 'object' ? l : {});
  return TON;
}
function lireCom(){
  if(COM) return COM;
  let l = null; try { l = JSON.parse(localStorage.getItem(CLE_COM) || 'null'); } catch(e){}
  COM = Array.isArray(l) ? l : [];
  return COM;
}
async function envoyerPrefs(patch){
  try {
    if(typeof sb === 'undefined') return false;
    const { data: u } = await sb.auth.getUser(); if(!u || !u.user) return false;
    const { data, error: e1 } = await sb.from('user_settings').select('id,user_preferences').eq('user_id', u.user.id).maybeSingle(); if(e1) return false;
    const prefs = Object.assign({}, (data && data.user_preferences) || {}, patch);
    const { error } = data ? await sb.from('user_settings').update({ user_preferences: prefs }).eq('id', data.id) : await sb.from('user_settings').upsert({ user_id: u.user.id, user_preferences: prefs }, { onConflict: 'user_id' });
    return !error;
  } catch(e){ return false; }   // silencieux : la copie locale reste, pas de fenêtre d'erreur pour une sauvegarde automatique
}
function garder(){
  try { localStorage.setItem(CLE_TON, JSON.stringify(TON)); localStorage.setItem(CLE_COM, JSON.stringify(COM || [])); } catch(e){}
  clearTimeout(timer);
  timer = setTimeout(() => { envoyerPrefs({ ton_marque: lireTon(), communiques: lireCom() }); }, 1000);
}
async function chargerCompte(){
  try {
    if(localStorage.getItem(CLE_TON) || typeof sb === 'undefined') return;
    const { data: u } = await sb.auth.getUser(); if(!u || !u.user) return;
    const { data } = await sb.from('user_settings').select('user_preferences').eq('user_id', u.user.id).maybeSingle();
    const p = data && data.user_preferences || {};
    if(p.ton_marque && typeof p.ton_marque === 'object') TON = Object.assign({}, DEF_TON, p.ton_marque);
    if(Array.isArray(p.communiques)) COM = p.communiques;
    if(p.ton_marque || p.communiques) garder();
  } catch(e){}
}
const tu = () => lireTon().adresse === 'tu';
const T = (a, b) => tu() ? a : b;                    // tutoiement ou vouvoiement
const fin = () => (lireTon().fin || '').trim() || 'Henzo Studio';
function blocTon(){
  const t = lireTon(), noms = t.tons.map(k => (TONS.find(x => x[0] === k) || [k, k])[1].toLowerCase());
  return 'Ton de Henzo : ' + (t.adresse === 'tu' ? 'tutoiement' : 'vouvoiement') + (noms.length ? ', ton ' + noms.join(' et ') : '')
    + (t.valeurs ? '. Valeurs : ' + t.valeurs : '') + (t.jamais ? '. Ne jamais dire : ' + t.jamais : '') + '. Termine par : ' + fin() + '.';
}
window.TON_HENZO = () => Object.assign({}, lireTon(), { bloc: blocTon() });

// ---------- Kit anti-crise ----------
const nom = v => (v || '').trim();
const KIT = [
  { id: 'retard', titre: 'Je suis en retard à la séance', peur: 'Retard ou photos perdues', pour: 'Un client',
    champs: [['client', 'Prénom du client', 'Awa'], ['minutes', 'Retard (minutes)', '20'], ['raison', 'Raison (courte, vraie)', 'un problème de transport']],
    etapes: ['Préviens tout de suite, avant l\'heure du rendez-vous.', 'Donne une heure d\'arrivée précise, pas "bientôt".', 'Propose de décaler ou de raccourcir si besoin.', 'À la fin de la séance, remercie pour la patience.'],
    dire: ['Ce qui se passe, en une phrase.', 'L\'heure exacte où tu arrives.', 'Un remerciement pour la patience.'], eviter: ['Les longues excuses et les détails personnels.', 'Promettre une heure que tu ne peux pas tenir.'],
    msg: f => `Bonjour ${nom(f.client)},\n\nJe suis désolé de ${T('te', 'vous')} prévenir tard : j'ai environ ${nom(f.minutes) || '15'} minutes de retard à cause de ${nom(f.raison) || 'un imprévu'}. Je serai là à l'heure que je ${T('te', 'vous')} confirme dans quelques minutes.\n\n${T('Merci pour ta patience, je mets tout en oeuvre pour que la séance soit belle.', 'Merci pour votre patience, je mets tout en oeuvre pour que la séance soit belle.')}\n\n${fin()}` },
  { id: 'annulation', titre: 'J\'annule ou je déplace une séance', peur: 'Imprévu personnel', pour: 'Un client',
    champs: [['client', 'Prénom du client', 'Awa'], ['date', 'Séance prévue', 'samedi 14'], ['raison', 'Raison (courte)', 'un imprévu de santé'], ['nouvelle', 'Nouvelles dates proposées', 'mardi 17 ou jeudi 19']],
    etapes: ['Préviens dès que tu sais, par téléphone puis par écrit.', 'Propose 2 nouvelles dates tout de suite.', 'Rappelle que l\'acompte est gardé pour la nouvelle date.', 'Note la nouvelle date dans l\'app.'],
    dire: ['Que tu déplaces, pas que tu abandonnes.', 'Deux dates précises.', 'Que l\'acompte reste valable.'], eviter: ['Annuler par un simple "je ne peux pas".', 'Parler de remboursement avant d\'avoir proposé une date.'],
    msg: f => `Bonjour ${nom(f.client)},\n\nJe dois malheureusement déplacer ${T('ta', 'votre')} séance prévue ${nom(f.date) || 'à la date convenue'} à cause de ${nom(f.raison) || 'un imprévu'}. Je suis vraiment désolé.\n\nJe ${T('te', 'vous')} propose : ${nom(f.nouvelle) || '2 nouvelles dates'}. ${T('Ton', 'Votre')} acompte est bien gardé pour la nouvelle date.\n\n${T('Dis-moi', 'Dites-moi')} ce qui ${T('t\'arrange', 'vous arrange')}. Merci ${T('de ta compréhension', 'de votre compréhension')}.\n\n${fin()}` },
  { id: 'livraison', titre: 'Je livre les photos en retard', peur: 'Retard ou photos perdues', pour: 'Un client',
    champs: [['client', 'Prénom du client', 'Awa'], ['promis', 'Date promise', 'vendredi'], ['nouvelle', 'Nouvelle date de livraison', 'lundi'], ['raison', 'Raison (courte)', 'le tri et la retouche demandent plus de temps']],
    etapes: ['Préviens avant la date promise, jamais après.', 'Donne une nouvelle date sûre, avec une marge.', 'Envoie 2 ou 3 photos en avant-première pour rassurer.', 'Livre avant la nouvelle date si possible.'],
    dire: ['La nouvelle date, précise.', 'Que la qualité est la raison.', 'Un petit aperçu envoyé maintenant.'], eviter: ['Plusieurs reports de suite.', 'Une date que tu n\'es pas sûr de tenir.'],
    msg: f => `Bonjour ${nom(f.client)},\n\nJe ${T('te', 'vous')} préviens avant la date prévue (${nom(f.promis) || 'la date promise'}) : ${nom(f.raison) || 'la retouche demande plus de temps'}. Je préfère ${T('te', 'vous')} livrer un travail soigné plutôt qu'un travail pressé.\n\n${T('Tes', 'Vos')} photos seront livrées ${nom(f.nouvelle) || 'à la nouvelle date'} au plus tard. En attendant, je ${T('t\'envoie', 'vous envoie')} quelques aperçus.\n\nMerci ${T('pour ta confiance et ta patience', 'pour votre confiance et votre patience')}.\n\n${fin()}` },
  { id: 'perdu', titre: 'Des photos ou fichiers sont perdus', peur: 'Retard ou photos perdues', pour: 'Un client',
    champs: [['client', 'Prénom du client', 'Awa'], ['quoi', 'Ce qui est perdu', 'une partie des photos de la séance'], ['solution', 'Solution que tu proposes', 'une nouvelle séance courte, offerte']],
    etapes: ['Arrête d\'écrire sur la carte ou le disque, ne touche plus à rien.', 'Essaie la récupération (logiciel, 2e carte, sauvegardes de l\'app).', 'Dis la vérité au client vite, avant qu\'il demande.', 'Propose une solution concrète, pas seulement des excuses.', 'Après : double sauvegarde à chaque séance.'],
    dire: ['Ce qui est perdu et ce qui est sauvé.', 'Que tu es responsable.', 'Une solution précise.'], eviter: ['Cacher le problème ou attendre.', 'Accuser le matériel ou quelqu\'un d\'autre.', 'Baisser tes prix : propose une solution, pas un rabais.'],
    msg: f => `Bonjour ${nom(f.client)},\n\nJe ${T('te', 'vous')} dois une information importante, et je préfère ${T('te', 'vous')} la dire franchement : à cause d'un problème technique, j'ai perdu ${nom(f.quoi) || 'une partie des fichiers'}. Je prends toute la responsabilité.\n\nCe que je ${T('te', 'vous')} propose : ${nom(f.solution) || 'une solution pour refaire ce qui manque'}. Les photos sauvées ${T('te', 'vous')} sont livrées normalement.\n\nJe suis sincèrement désolé et je ${T('te', 'vous')} remercie ${T('de ta confiance', 'de votre confiance')}.\n\n${fin()}` },
  { id: 'avis', titre: 'Réponse à un mauvais avis public', peur: 'Client mécontent ou mauvais avis', pour: 'Le public',
    champs: [['client', 'Prénom (ou "Madame / Monsieur")', 'Madame'], ['probleme', 'Le problème évoqué', 'le délai de livraison'], ['solution', 'Ce que tu fais', 'je vous contacte en privé pour trouver une solution']],
    etapes: ['Attends 1 heure avant de répondre. Jamais à chaud.', 'Relis l\'avis : y a-t-il une part de vérité ?', 'Réponds en public, court et calme, puis passe en privé.', 'Ne réponds qu\'une fois. Pas de dispute.', 'Demande ensuite un avis aux clients satisfaits.'],
    dire: ['Merci d\'avoir pris le temps d\'écrire.', 'Ce que tu as compris du problème.', 'Une porte ouverte en privé.'], eviter: ['Se justifier longuement en public.', 'Contredire le client avec ironie.', 'Supprimer l\'avis ou l\'insulter.'],
    msg: f => `${nom(f.client) || 'Bonjour'},\n\nMerci d'avoir pris le temps de partager votre expérience. Je suis désolé que ${nom(f.probleme) || 'la séance'} ne vous ait pas satisfait : ce n'est pas le niveau que je veux offrir.\n\n${nom(f.solution) ? nom(f.solution).charAt(0).toUpperCase() + nom(f.solution).slice(1) : 'Je vous contacte en privé pour trouver une solution'}. Votre retour m'aide à progresser.\n\n${fin()}` },
  { id: 'colere', titre: 'Un client en colère (message privé)', peur: 'Client mécontent ou mauvais avis', pour: 'Un client',
    champs: [['client', 'Prénom du client', 'Awa'], ['probleme', 'Ce qui le fâche', 'les photos ne ressemblent pas à ce qu\'elle attendait'], ['solution', 'Ce que tu proposes', 'je retouche à nouveau 5 photos de son choix']],
    etapes: ['Lis tout son message sans répondre tout de suite.', 'Appelle si tu peux : la voix calme plus que l\'écrit.', 'Reformule son problème pour lui montrer que tu as compris.', 'Propose une solution dans ce que le contrat permet.', 'Garde une trace écrite de l\'accord final.'],
    dire: ['Je comprends que ce soit décevant.', 'Ce que tu peux faire, précisément.', 'Une date pour la suite.'], eviter: ['"Ce n\'est pas ma faute".', 'Répondre à chaud, la nuit, en colère.', 'Baisser tes prix pour acheter la paix.'],
    msg: f => `Bonjour ${nom(f.client)},\n\nJ'ai bien lu ${T('ton', 'votre')} message et je comprends ${T('ta', 'votre')} déception : ${nom(f.probleme) || 'le résultat n\'est pas à la hauteur de ' + T('ton', 'votre') + ' attente'}. ${T('Ton', 'Votre')} avis compte vraiment pour moi.\n\nVoici ce que je ${T('te', 'vous')} propose : ${nom(f.solution) || 'une solution claire'}. Je ${T('te', 'vous')} le fais pour la date que ${T('tu veux', 'vous voulez')}.\n\n${T('On peut', 'Nous pouvons')} aussi ${T('en parler', 'en parler')} par téléphone si c'est plus simple.\n\n${fin()}` },
  { id: 'rumeur', titre: 'Une rumeur ou une polémique sur moi', peur: 'Rumeur ou polémique', pour: 'Le public',
    champs: [['sujet', 'De quoi on parle', 'une fausse information sur mes tarifs'], ['verite', 'Ce qui est vrai (les faits)', 'mes tarifs sont ceux publiés sur mes supports officiels'], ['contact', 'Comment me joindre', 'en message privé ou sur WhatsApp']],
    etapes: ['Ne réponds pas dans l\'heure. Respire, écris les faits.', 'Vérifie : qui dit quoi, où, depuis quand.', 'Si c\'est faux : un seul communiqué, court, factuel.', 'Si c\'est en partie vrai : reconnais cette partie.', 'Préviens tes clients proches avant qu\'ils l\'apprennent ailleurs.', 'Puis reviens à ton contenu normal.'],
    dire: ['Les faits, en 3 ou 4 lignes.', 'Un contact pour poser des questions.', 'Un ton calme et sûr.'], eviter: ['Attaquer la personne qui a lancé la rumeur.', 'Répondre à chaque commentaire.', 'Publier plusieurs fois sur le sujet.'],
    msg: f => `Information importante\n\nJ'ai vu circuler ${nom(f.sujet) || 'une information'} me concernant. Voici les faits : ${nom(f.verite) || 'voici ce qui est vrai'}.\n\nPour toute question, ${nom(f.contact) || 'écrivez-moi directement'}. Merci à tous ceux qui me font confiance et qui me soutiennent.\n\n${fin()}` },
  { id: 'imprevu', titre: 'Imprévu : maladie, deuil, panne de matériel', peur: 'Imprévu personnel', pour: 'Plusieurs clients',
    champs: [['quoi', 'Ce qui arrive (court)', 'un deuil dans ma famille'], ['duree', 'Pendant combien de temps', 'jusqu\'au 20'], ['contact', 'Qui contacter pour une urgence', 'mon assistant ou un confrère']],
    etapes: ['Liste les séances touchées dans l\'app (7 prochains jours).', 'Préviens d\'abord ceux dont la séance est la plus proche.', 'Propose une nouvelle date ou un confrère de confiance.', 'Un message public court seulement si ça dure.', 'Pas besoin de détails privés.'],
    dire: ['Ce qui se passe, sans détail intime.', 'Jusqu\'à quand.', 'Comment les séances sont gérées.'], eviter: ['Disparaître sans rien dire.', 'Promettre une date de retour incertaine.', 'Donner des détails de santé ou de famille.'],
    msg: f => `Bonjour,\n\nJe dois ${T('te', 'vous')} informer que, à cause de ${nom(f.quoi) || 'un imprévu'}, je suis moins disponible ${nom(f.duree) || 'pour quelque temps'}. Toutes les séances prévues sont reportées, ${T('je te contacte', 'je vous contacte')} personnellement pour fixer une nouvelle date. ${T('Ton', 'Votre')} acompte est gardé.\n\nPour une urgence : ${nom(f.contact) || 'écrivez-moi'}. Merci ${T('de ta compréhension', 'de votre compréhension')}.\n\n${fin()}` },
  { id: 'prix', titre: 'J\'annonce une hausse de prix', peur: 'Client mécontent ou mauvais avis', pour: 'Plusieurs clients',
    champs: [['date', 'À partir de quand', 'le 1er février'], ['raison', 'Pourquoi (valeur ajoutée)', 'nouveau matériel, retouches plus soignées, albums de meilleure qualité'], ['avantage', 'Geste pour les anciens clients', 'les séances déjà réservées gardent l\'ancien tarif']],
    etapes: ['Annonce au moins 30 jours à l\'avance.', 'Parle de la valeur que tu ajoutes, pas de tes charges.', 'Garde l\'ancien tarif pour les séances déjà payées.', 'Préviens d\'abord tes clients fidèles, en privé.', 'Ne baisse jamais ensuite : c\'est ta règle.'],
    dire: ['La date exacte.', 'Ce que le client gagne.', 'Que les réservations en cours sont protégées.'], eviter: ['T\'excuser d\'augmenter.', 'Justifier par "tout est cher".', 'Revenir sur ton prix après une plainte.'],
    msg: f => `Bonjour,\n\nUne information importante : à partir de ${nom(f.date) || 'une date précise'}, mes tarifs évoluent. Pourquoi : ${nom(f.raison) || 'je continue d\'améliorer la qualité de mon travail'}.\n\nPour ${T('toi', 'vous')} : ${nom(f.avantage) || 'les séances déjà réservées gardent l\'ancien tarif'}.\n\nMerci ${T('de ta confiance', 'de votre confiance')}, elle m'encourage à faire encore mieux.\n\n${fin()}` }
];
const PEURS = ['Tous', 'Client mécontent ou mauvais avis', 'Retard ou photos perdues', 'Rumeur ou polémique', 'Imprévu personnel'];


// ---------- Fin de mois et calendrier ----------
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const pad = n => String(n).padStart(2, '0');
function bilanMois(d){
  d = d || new Date(); const a = d.getFullYear(), m = d.getMonth(), fin = new Date();
  const L = (typeof shoots !== 'undefined' ? shoots : []).filter(s => { if(!s || !s.date || /annul/i.test(s.status || '')) return false; const x = new Date(s.date); return x.getFullYear() === a && x.getMonth() === m && x <= new Date(fin.getTime() + 36e5 * 24); });
  const cl = new Set(L.map(s => s.client_id).filter(Boolean));
  return { mois: MOIS[m], annee: a, seances: L.length, clients: cl.size };
}
function msgFinMois(b){
  const n = b.seances;
  const chiffre = n > 1 ? `Ce mois de ${b.mois}, j'ai eu la joie de réaliser ${n} séances` + (b.clients > 1 ? ` avec ${b.clients} clients` : '') + '.' : n === 1 ? `Ce mois de ${b.mois}, j'ai eu la joie de réaliser une séance.` : `Ce mois de ${b.mois} se termine.`;
  return `Merci.\n\n${chiffre} Merci à ${T('toi', 'vous')} qui ${T('me fais', 'me faites')} confiance, à ${T('ceux', 'celles et ceux')} qui ${T('partages', 'partagent')} mon travail et à ${T('ceux', 'celles et ceux')} qui m'encouragent.\n\nChaque photo est un souvenir que je suis fier de ${T('te', 'vous')} offrir. Le mois prochain, je continue avec encore plus d'envie.\n\n${fin()}`;
}
function visuel(cfg, titre){
  if(typeof window.crOuvrir !== 'function'){ if(typeof agToast === 'function') agToast('Les créations ne sont pas disponibles', 'err'); return; }
  try { agCloseSheet('agComm'); } catch(e){}
  window.crOuvrir({ modele: 'citation', titre: titre || '', cfg });
}
function visuelFinMois(b){
  const n = b.seances;
  visuel({ eyebrow: 'Bilan de ' + b.mois, citation: n > 1 ? `${n} séances, autant de souvenirs. Merci.` : 'Merci de votre confiance.', auteur: (lireTon().fin || '').trim() ? 'Henzo Studio' : 'Henzo Studio' }, 'Merci ' + b.mois);
}
// Dates à venir (fixes pour la Côte d'Ivoire + fêtes mobiles)
function dernierDimanche(a, m){ const d = new Date(a, m + 1, 0); d.setDate(d.getDate() - d.getDay()); return d; }
function nieDimanche(a, m, n){ const d = new Date(a, m, 1); d.setDate(1 + ((7 - d.getDay()) % 7) + 7 * (n - 1)); return d; }
function paques(a){
  const x = a % 19, b = Math.floor(a / 100), cc = a % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * x + b - d - g + 15) % 30, i = Math.floor(cc / 4), k = cc % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((x + 11 * h + 22 * l) / 451);
  const mois = Math.floor((h + l - 7 * m + 114) / 31), jour = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(a, mois - 1, jour);
}
function evenements(a){
  const D = (m, j) => new Date(a, m - 1, j);
  const L = [
    { id: 'nouvelan', nom: 'Nouvel An', date: D(1, 1), promo: true, idee: 'Visuel de voeux avec ta plus belle photo de l\'année.', msg: () => `Bonne année ${a}.\n\nMerci ${T('de ta confiance', 'de votre confiance')} cette année. Que ${a} ${T('t\'apporte', 'vous apporte')} de beaux souvenirs, et je serai heureux de les photographier avec ${T('toi', 'vous')}.\n\n${fin()}` },
    { id: 'valentin', nom: 'Saint-Valentin', date: D(2, 14), promo: true, idee: 'Photo de couple, texte court sur l\'amour.', msg: () => `Pour la Saint-Valentin, offrez-vous un souvenir à deux. Les séances couple se réservent dès maintenant.\n\n${fin()}` },
    { id: 'femmes', nom: 'Journée de la femme', date: D(3, 8), promo: false, idee: 'Portrait de femme forte, mot de respect, sans offre.', msg: () => `Aujourd'hui, j'ai une pensée pour toutes les femmes qui ${T('m\'ont fait', 'm\'ont fait')} confiance devant mon objectif. Merci pour votre force et votre beauté.\n\n${fin()}` },
    { id: 'travail', nom: 'Fête du travail', date: D(5, 1), promo: false, idee: 'Coulisses : le matériel, le travail derrière une séance.', msg: () => `Derrière chaque photo, des heures de préparation, de retouche et de passion. Bonne fête à tous ceux qui travaillent avec coeur.\n\n${fin()}` },
    { id: 'mamans', nom: 'Fête des mères', date: dernierDimanche(a, 4), promo: true, idee: 'Photo mère et enfant, message tendre.', msg: () => `Bonne fête à toutes les mamans. Offrez-lui un souvenir qui reste : une séance mère et enfant, ou un cadre de sa photo préférée.\n\n${fin()}` },
    { id: 'peres', nom: 'Fête des pères', date: nieDimanche(a, 5, 3), promo: false, idee: 'Photo père et enfant, mot sincère.', msg: () => `Bonne fête à tous les papas. Merci d'être des modèles pour vos enfants.\n\n${fin()}` },
    { id: 'saison', nom: 'Début de la saison des mariages', date: D(11, 1), promo: false, idee: 'Série de photos de mariage, appel aux futurs mariés.', msg: () => `La saison des mariages approche. Si ${T('tu prépares', 'vous préparez')} le grand jour, parlons-en tôt pour réserver ${T('ta', 'votre')} date.\n\n${fin()}` },
    { id: 'independance', nom: 'Fête de l\'indépendance', date: D(8, 7), promo: true, idee: 'Photo aux couleurs du pays, texte de fierté.', msg: () => `Bonne fête de l'indépendance à toute la Côte d'Ivoire. Fier de photographier notre pays, nos familles et nos histoires.\n\n${fin()}` },
    { id: 'rentree', nom: 'Rentrée des classes', date: D(9, 1), promo: true, idee: 'Portraits d\'enfants en uniforme.', msg: () => `C'est la rentrée. Un portrait de ${T('ton', 'votre')} enfant en début d'année, c'est un souvenir qui grandit avec lui.\n\n${fin()}` },
    { id: 'toussaint', nom: 'Toussaint', date: D(11, 1), promo: false, idee: 'Message de mémoire, photos de famille sobres.', msg: () => `Pensée pour ceux qui ne sont plus là. Les photos de famille gardent leur souvenir vivant.\n\n${fin()}` },
    { id: 'noel', nom: 'Noël', date: D(12, 25), promo: true, idee: 'Photo de famille chaleureuse, idée cadeau (cadre, album).', msg: () => `Joyeux Noël. Un cadre, un album ou une séance en cadeau : offrez un souvenir. Merci ${T('de ta confiance', 'de votre confiance')} cette année.\n\n${fin()}` },
    { id: 'bilan', nom: 'Bilan de l\'année', date: D(12, 31), promo: false, idee: 'Mosaïque des plus belles photos de l\'année.', msg: () => `Merci pour cette année ${a}. Voici quelques-uns de mes plus beaux moments, grâce à ${T('toi', 'vous')}. Rendez-vous en ${a + 1}.\n\n${fin()}` }
  ];
  // Pâques (calcul), fêtes religieuses mobiles (dates approximatives : la lune décide), Assomption, Journée de la paix
  const pq = paques(a); L.push({ id: 'paques', nom: 'Pâques', date: pq, promo: false, idee: 'Photo de famille ou d\'enfants, message de joie.', msg: () => `Joyeuses Pâques à tous ceux qui la célèbrent. Une belle fête en famille.\n\n${fin()}` });
  L.push({ id: 'assomption', nom: 'Assomption', date: D(8, 15), promo: false, idee: 'Photo de famille réunie, message simple.', msg: () => `Belle fête de l'Assomption à tous ceux qui la célèbrent.\n\n${fin()}` });
  L.push({ id: 'paix', nom: 'Journée nationale de la paix', date: D(11, 15), promo: false, idee: 'Photo de rassemblement ou de sourires, message de paix.', msg: () => `Aujourd'hui, une pensée pour la paix et pour l'unité de notre pays.\n\n${fin()}` });
  const LUNE = { 2026: { ramadan: [2, 18], korite: [3, 20], tabaski: [5, 27] }, 2027: { ramadan: [2, 8], korite: [3, 9], tabaski: [5, 16] }, 2028: { ramadan: [1, 28], korite: [2, 26], tabaski: [5, 5] }, 2029: { ramadan: [1, 16], korite: [2, 14], tabaski: [4, 24] }, 2030: { ramadan: [1, 5], korite: [2, 4], tabaski: [4, 13] } }[a];
  if(LUNE){
    L.push({ id: 'ramadan', nom: 'Début du Ramadan (date approximative)', date: D(LUNE.ramadan[0], LUNE.ramadan[1]), promo: false, approx: true, idee: 'Message de respect et de partage, sans offre.', msg: () => `Bon début de Ramadan à tous ceux qui le vivent. Un mois de paix et de partage.\n\n${fin()}` });
    L.push({ id: 'korite', nom: 'Korité (date approximative)', date: D(LUNE.korite[0], LUNE.korite[1]), promo: true, approx: true, idee: 'Photos de famille en tenues de fête.', msg: () => `Joyeuse Korité à tous ceux qui la célèbrent. Une belle fête en famille : un portrait de famille reste pour longtemps.\n\n${fin()}` });
    L.push({ id: 'tabaski', nom: 'Tabaski (date approximative)', date: D(LUNE.tabaski[0], LUNE.tabaski[1]), promo: true, approx: true, idee: 'Photos de famille en tenues de fête.', msg: () => `Bonne fête de Tabaski à tous ceux qui la célèbrent. Pensez à immortaliser ce jour en famille.\n\n${fin()}` });
  }
  (lireTon().perso || []).forEach((p, i) => { const mm = /^\d{4}-(\d{2})-(\d{2})$/.exec(p.date || ''); if(mm) L.push({ id: 'perso' + i, nom: p.nom, date: D(+mm[1], +mm[2]), promo: false, idee: 'Ta date : ' + (p.idee || 'prépare un visuel et un message.'), msg: () => `${p.nom}\n\nMerci ${T('à toi', 'à vous')} qui ${T('me soutiens', 'me soutenez')}.\n\n${fin()}` }); });
  const an = lireTon().anniv;
  if(/^\d{4}-\d{2}-\d{2}$/.test(an)){
    const [y, mm, jj] = an.split('-').map(Number);
    L.push({ id: 'anniv', nom: 'Anniversaire du studio (' + (a - y) + ' an' + (a - y > 1 ? 's' : '') + ')', date: D(mm, jj), promo: false, idee: 'Photo de toi au travail, histoire du studio, merci.', msg: () => `Henzo Studio a ${a - y} an${a - y > 1 ? 's' : ''} aujourd'hui. Merci à ${T('toi', 'vous')} qui ${T('as fait', 'avez fait')} grandir cette aventure.\n\n${fin()}` });
  }
  return L;
}
function prochains(jours){
  const now = new Date(); now.setHours(0, 0, 0, 0); const out = [];
  [now.getFullYear(), now.getFullYear() + 1].forEach(a => evenements(a).forEach(e => { const j = Math.round((e.date - now) / 864e5); if(j >= 0 && j <= jours) out.push(Object.assign({ j }, e)); }));
  return out.sort((x, y) => x.j - y.j);
}
const quand = j => j === 0 ? 'aujourd\'hui' : j === 1 ? 'demain' : 'dans ' + j + ' jours';
function vueFinMois(){
  const b = bilanMois(), msg = msgFinMois(b);
  return `${retour('accueil')}<h3>Fin de ${b.mois}</h3><div class="cm-sub">Un merci à ceux qui te soutiennent, aux couleurs de ta marque.</div>
  <div class="cm-card"><b>${b.seances} séance${b.seances > 1 ? 's' : ''}</b>${b.clients ? ' avec ' + b.clients + ' client' + (b.clients > 1 ? 's' : '') : ''} ce mois</div>
  <label class="cm-lab">Mon message de merci</label><textarea class="cm-in" id="cmFm">${E(msg)}</textarea>
  <button class="cm-btn" data-act="fm-visuel">Faire le visuel avec ma charte</button>
  <div class="cm-sub">Tu choisis une photo, l'atelier Créations met ta marque et le texte.</div>
  <button class="cm-btn2" data-act="fm-copier">Copier le message</button>
  <button class="cm-btn2" data-act="fm-wa">Envoyer sur WhatsApp</button>
  <button class="cm-btn2" data-act="fm-garder">Enregistrer dans mes communiqués</button>`;
}
function vueCal(){
  const L = prochains(120), an = lireTon().anniv || '';
  return `${retour('accueil')}<h3>Calendrier de communication</h3><div class="cm-sub">Les prochains moments pour parler à ton public. Prépare-les à l'avance.</div>
  ${L.map(e => `<div class="cm-card"><span class="cm-pill">${quand(e.j)}</span><b>${E(e.nom)}</b><div class="cm-sub">${e.date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}. ${E(e.idee)}${e.approx ? ' Date à vérifier (la lune décide).' : ''}${e.promo ? ' Promo possible : grand événement populaire, limitée dans le temps, jamais en baissant tes tarifs.' : ' Pas de promo ici.'}</div>
    <button class="cm-btn2" data-ev="${e.id}|${e.date.getFullYear()}|v">Faire le visuel</button><button class="cm-btn2" data-ev="${e.id}|${e.date.getFullYear()}|c">Copier le message</button></div>`).join('') || '<div class="cm-sub">Rien dans les 4 prochains mois.</div>'}
  <div class="cm-h">Mes dates à moi</div>
  ${(lireTon().perso || []).map((p, i) => `<div class="cm-card" style="display:flex;align-items:center;gap:10px"><div style="flex:1"><b>${E(p.nom)}</b><div class="cm-sub" style="margin:0">${E(p.date)}</div></div><button class="cm-btn2" style="width:auto;margin:0;padding:0 14px" data-pdel="${i}">Retirer</button></div>`).join('')}
  <input class="cm-in" id="cmPn" placeholder="Nom (ex : Anniversaire de mon premier mariage)" autocomplete="off"><input class="cm-in" type="date" id="cmPd"><button class="cm-btn2" data-act="padd">Ajouter ma date</button>
  <label class="cm-lab">Date de naissance de mon studio (pour son anniversaire)</label>
  <input class="cm-in" type="date" id="cmAnniv" value="${E(an)}"><button class="cm-btn2" data-act="anniv">Enregistrer cette date</button>`;
}
function carteAccueil(){
  try {
    const el = document.getElementById('agDashMini'); if(!el) return;
    const old = document.getElementById('cmFinMoisDash'); if(old) old.remove();
    const now = new Date(), reste = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate() - now.getDate();
    const cle = 'hz_fm_' + now.getFullYear() + '-' + pad(now.getMonth() + 1);
    let carte = null;
    if(reste <= 2 && !localStorage.getItem(cle)) carte = { titre: 'Fin de ' + MOIS[now.getMonth()] + ' : dis merci', sous: 'Ton visuel et ton message sont presque prêts.', go: () => { try { localStorage.setItem(cle, '1'); } catch(e){} finDeMois(); } };
    else { const p = prochains(14).find(e => e.j <= 14 && !localStorage.getItem('hz_ev_' + e.id + e.date.getFullYear())); if(p) carte = { titre: p.nom + ' ' + quand(p.j), sous: 'Prépare ton visuel et ton message.', go: () => { try { localStorage.setItem('hz_ev_' + p.id + p.date.getFullYear(), '1'); } catch(e){} calendrier(); } }; }
    if(!carte) return;
    const d = document.createElement('div'); d.id = 'cmFinMoisDash'; d.className = 'crm-fete'; d.onclick = carte.go;
    d.innerHTML = `<div class="ic">${ic('chat', 18)}</div><div class="d"><b>${E(carte.titre)}</b><span>${E(carte.sous)}</span></div>`;
    const hello = el.querySelector('.ag-hello'); if(hello && hello.nextSibling) el.insertBefore(d, hello.nextSibling); else el.appendChild(d);
  } catch(e){}
}
function finDeMois(){ ouvrir(); VUE = 'fin'; dessiner(); }
function calendrier(){ ouvrir(); VUE = 'cal'; dessiner(); }

// ---------- Affichage ----------
const CSS = '<style>'
  + '.cm-card{background:var(--card);border:1px solid var(--border);border-radius:14px;padding:14px;margin-bottom:10px}'
  + '.cm-row{display:flex;align-items:center;gap:12px;width:100%;min-height:60px;text-align:left;padding:10px 12px;border:1px solid var(--border);border-radius:14px;background:var(--card);color:inherit;margin-bottom:8px}'
  + '.cm-row .n{flex:1;min-width:0}.cm-row b{display:block;font-size:15px}.cm-row small{font-size:12px;color:var(--muted)}'
  + '.cm-sub{font-size:13px;color:var(--muted);margin:2px 0 10px}'
  + '.cm-chips{display:flex;flex-wrap:wrap;gap:8px;margin:6px 0 12px}'
  + '.cm-chip{width:auto;flex:none;min-height:40px;padding:0 14px;border-radius:20px;border:1px solid var(--border);background:transparent;color:inherit;font-size:14px;font-weight:600}'
  + '.cm-chip.on{background:var(--accent);color:var(--on-accent,#000);border-color:var(--accent)}'
  + '.cm-in{width:100%;box-sizing:border-box;min-height:46px;padding:10px 12px;border-radius:12px;border:1px solid var(--border);background:var(--card2,var(--card));color:inherit;font-size:15px;margin:4px 0 10px}'
  + 'textarea.cm-in{min-height:140px;resize:vertical;line-height:1.45}'
  + '.cm-lab{font-size:13px;font-weight:700;display:block;margin-top:4px}'
  + '.cm-btn{width:100%;min-height:48px;border-radius:12px;border:0;background:var(--accent);color:var(--on-accent,#000);font-weight:700;font-size:15px;margin-top:6px}'
  + '.cm-btn2{width:100%;min-height:46px;border-radius:12px;border:1px solid var(--border);background:transparent;color:inherit;font-weight:700;margin-top:8px}'
  + '.cm-back{width:auto;min-height:40px;padding:0 12px;border:1px solid var(--border);border-radius:10px;background:transparent;color:inherit;font-weight:600;margin-bottom:10px}'
  + '.cm-pill{display:inline-block;font-size:11px;font-weight:700;padding:2px 8px;border-radius:10px;background:color-mix(in srgb,var(--accent) 18%,transparent);margin-right:6px}'
  + '.cm-ul{margin:4px 0 10px;padding-left:20px;font-size:14px;line-height:1.5}'
  + '.cm-ul.non li::marker{color:#d66}.cm-ul.oui li::marker{color:#4a4}'
  + '.cm-h{font-size:14px;font-weight:800;margin:12px 0 2px}'
  + '#agComm .iac-fill{display:none !important}'
  + '</style>';
let VUE = 'accueil', FILTRE = 'Tous', CUR = null, FORM = {}, MSG = '';
function racine(){ return document.getElementById('cmCorps'); }
function dessiner(){
  const r = racine(); if(!r) return;
  r.innerHTML = CSS + ({ accueil: vueAccueil, kit: vueKit, crise: vueCrise, ton: vueTon, histo: vueHisto, fin: vueFinMois, cal: vueCal }[VUE] || vueAccueil)();
  r.scrollTop = 0;
}
const retour = (v, txt) => `<button class="cm-back" data-go="${v}">${txt || 'Retour'}</button>`;
function vueAccueil(){
  const t = lireTon(), n = lireCom().length;
  return `<h3>Communication</h3><div class="cm-sub">Parler au bon moment, dans ton ton, même quand ça se passe mal.</div>
  <button class="cm-row" data-go="fin"><span>${ic('heart', 22)}</span><span class="n"><b>Visuel de fin de mois</b><small>Un merci à ceux qui te soutiennent, à ta charte</small></span>${ic('chev', 16)}</button>
  <button class="cm-row" data-go="cal"><span>${ic('target', 22)}</span><span class="n"><b>Calendrier de communication</b><small>Fêtes et moments à ne pas manquer, idées prêtes</small></span>${ic('chev', 16)}</button>
  <button class="cm-row" data-act="sante-tem"><span>${ic('star', 22)}</span><span class="n"><b>Mur des témoignages</b><small>Les avis de tes clients, en visuel</small></span>${ic('chev', 16)}</button>
  <button class="cm-row" data-go="kit"><span>${ic('shield', 22)}</span><span class="n"><b>Kit anti-crise</b><small>9 situations, quoi faire, quoi dire, message prêt</small></span>${ic('chev', 16)}</button>
  <button class="cm-row" data-go="ton"><span>${ic('chat', 22)}</span><span class="n"><b>Mon ton de marque</b><small>${t.fait ? (t.adresse === 'tu' ? 'Tutoiement' : 'Vouvoiement') + ' · ' + t.tons.map(k => (TONS.find(x => x[0] === k) || [k, k])[1]).join(', ') : '5 questions, 1 minute. Tous mes messages sortent à ma façon.'}</small></span>${ic('chev', 16)}</button>
  <button class="cm-row" data-go="histo"><span>${ic('note', 22)}</span><span class="n"><b>Mes communiqués</b><small>${n ? n + ' enregistré' + (n > 1 ? 's' : '') : 'Aucun pour l\'instant'}</small></span>${ic('chev', 16)}</button>`;
}
function vueKit(){
  const l = KIT.filter(k => FILTRE === 'Tous' || k.peur === FILTRE);
  return `${retour('accueil')}<h3>Kit anti-crise</h3><div class="cm-sub">Choisis ce qui te fait peur, ou la situation du moment.</div>
  <div class="cm-chips">${PEURS.map(p => `<button class="cm-chip${p === FILTRE ? ' on' : ''}" data-peur="${E(p)}">${E(p)}</button>`).join('')}</div>
  ${l.map(k => `<button class="cm-row" data-crise="${k.id}"><span class="n"><b>${E(k.titre)}</b><small>Pour : ${E(k.pour)}</small></span>${ic('chev', 16)}</button>`).join('')}`;
}
function vueCrise(){
  const k = CUR; if(!k) return vueKit();
  const lis = a => a.map(x => `<li>${E(x)}</li>`).join('');
  const champs = k.champs.map(([c, lab, ph]) => `<label class="cm-lab">${E(lab)}</label><input class="cm-in" data-champ="${c}" value="${E(FORM[c] || '')}" placeholder="${E(ph)}" autocomplete="off">`).join('');
  return `${retour('kit', 'Kit anti-crise')}<h3>${E(k.titre)}</h3><span class="cm-pill">${E(k.pour)}</span>
  <div class="cm-card"><div class="cm-h">À faire, dans l'ordre</div><ol class="cm-ul">${lis(k.etapes)}</ol>
  <div class="cm-h">À dire</div><ul class="cm-ul oui">${lis(k.dire)}</ul>
  <div class="cm-h">À éviter</div><ul class="cm-ul non">${lis(k.eviter)}</ul></div>
  <div class="cm-h">Mon message</div><div class="cm-sub">Remplis les cases, le message se met à jour.</div>
  ${champs}
  <label class="cm-lab">Message prêt</label><textarea class="cm-in" id="cmMsg">${E(MSG)}</textarea>
  <button class="cm-btn" data-act="copier">Copier le message</button>
  <button class="cm-btn2" data-act="wa">Envoyer sur WhatsApp</button>
  <button class="cm-btn2" data-act="ia">Reformuler avec l'IA</button>
  <button class="cm-btn2" data-act="garder">Enregistrer dans mes communiqués</button>`;
}
function depuisContexte(){
  // Reprend ce que Henzo a déjà répondu dans « Mon contexte » (Ma marque), une seule fois, tant que le ton n'est pas enregistré
  const t = lireTon(); if(t.fait || t._repris) return false;
  const m = window.ST_MARQUE, r = m && m.contexte && m.contexte.r; if(!r) return false;
  let fait = false; const p = k => (r[k] && Array.isArray(r[k].p)) ? r[k].p : [], tx = k => (r[k] && r[k].t) ? String(r[k].t).trim() : '';
  if(p('adresse').some(x => /tutoie/i.test(x) && !/vouvoie/i.test(x))){ t.adresse = 'tu'; fait = true; } else if(p('adresse').some(x => /vouvoie/i.test(x))){ t.adresse = 'vous'; fait = true; }
  const map = [[/simple/i, 'simple'], [/chaleur/i, 'chaleureux'], [/élégant|elegant/i, 'elegant'], [/drôle|joyeu/i, 'joyeux'], [/pro/i, 'pro']];
  const tons = []; p('registre').forEach(x => map.forEach(([re, k]) => { if(re.test(x) && !tons.includes(k)) tons.push(k); }));
  if(tons.length){ t.tons = tons; fait = true; }
  if(tx('mots_refuses') && !t.jamais){ t.jamais = tx('mots_refuses'); fait = true; }
  t._repris = true; if(fait) garder();
  return fait;
}
function vueTon(){
  const repris = depuisContexte(), t = lireTon();
  return `${retour('accueil')}<h3>Mon ton de marque</h3><div class="cm-sub">5 questions. Tous les textes de l'app (IA, messages, communiqués) sortent ensuite à ma façon.${repris ? ' J\'ai repris ce que tu avais déjà dit dans « Mon contexte » : vérifie.' : ''}</div>
  <label class="cm-lab">1. Je parle à mes clients en</label>
  <div class="cm-chips"><button class="cm-chip${t.adresse === 'vous' ? ' on' : ''}" data-adr="vous">Vouvoiement</button><button class="cm-chip${t.adresse === 'tu' ? ' on' : ''}" data-adr="tu">Tutoiement</button></div>
  <label class="cm-lab">2. Mon ton (plusieurs possibles)</label>
  <div class="cm-chips">${TONS.map(([k, n]) => `<button class="cm-chip${t.tons.includes(k) ? ' on' : ''}" data-ton="${k}">${n}</button>`).join('')}</div>
  <label class="cm-lab">3. Ma phrase de fin (ma signature)</label>
  <input class="cm-in" id="cmFin" value="${E(t.fin)}" placeholder="Avec plaisir, Henzo Studio" autocomplete="off">
  <label class="cm-lab">4. Ce que je ne dirais jamais</label>
  <input class="cm-in" id="cmJamais" value="${E(t.jamais)}" placeholder="promo, bon plan, pas cher" autocomplete="off">
  <label class="cm-lab">5. Mes 3 valeurs</label>
  <input class="cm-in" id="cmVal" value="${E(t.valeurs)}" placeholder="élégance, émotion, rigueur" autocomplete="off">
  <button class="cm-btn" data-act="ton-ok">Enregistrer mon ton</button>`;
}
function vueHisto(){
  const l = lireCom();
  return `${retour('accueil')}<h3>Mes communiqués</h3>` + (l.length ? l.map((c, i) => `<div class="cm-card"><b>${E(c.titre)}</b><div class="cm-sub">${E(new Date(c.date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }))}</div><div style="white-space:pre-wrap;font-size:14px">${E(c.texte)}</div>
    <button class="cm-btn2" data-copier="${i}">Copier</button><button class="cm-btn2" data-suppr="${i}">Supprimer</button></div>`).join('') : '<div class="cm-sub">Rien d\'enregistré. Dans une situation du kit, touche « Enregistrer dans mes communiqués ».</div>');
}

function majMsg(){ if(!CUR) return; MSG = CUR.msg(FORM); const a = document.getElementById('cmMsg'); if(a) a.value = MSG; }
function copier(txt){
  try { navigator.clipboard.writeText(txt).then(() => agToast('Message copié', 'ok'), () => agToast('Copie impossible', 'err')); }
  catch(e){ agToast('Copie impossible', 'err'); }
}
async function ameliorerIA(){
  const txt = (document.getElementById('cmMsg') || {}).value || '';
  if(!txt.trim()) return;
  if(typeof window.iaRelais !== 'function'){ agToast('L\'IA n\'est pas disponible', 'err'); return; }
  agToast('Je reformule...', 'info');
  try {
    let v = ''; try { const V = window.VISION_HENZO ? window.VISION_HENZO() : null; if(V && V.regles) v = '\nRègles absolues de Henzo : ' + String(V.regles).replace(/\n/g, ' ; '); } catch(e){}
    const r = await window.iaRelais({ system: 'Tu écris pour Henzo, photographe et vidéaste à Bouaké. Reformule ce message de communication pour qu\'il soit clair, calme et humain, sans l\'allonger. Garde tous les faits, dates et noms. Pas d\'émojis, pas de tiret long. ' + blocTon() + v + '\nRéponds seulement par le message final.', messages: [{ role: 'user', text: txt }], images: [], recherche: false, maxTokens: 1500, tache: 'texte' });
    const out = String(r.text || '').replace(/[—–]/g, '-').trim();
    if(out){ MSG = out; const a = document.getElementById('cmMsg'); if(a) a.value = out; agToast('Message reformulé', 'ok'); }
  } catch(e){ agToast('Reformulation impossible, ton message reste inchangé', 'err'); }
}
function brancher(){
  const r = racine(); if(!r || r._ok) return; r._ok = true;
  r.addEventListener('click', e => {
    const b = e.target.closest('[data-go],[data-peur],[data-crise],[data-adr],[data-ton],[data-act],[data-copier],[data-suppr],[data-ev],[data-pdel]'); if(!b) return;
    const d = b.dataset;
    if(d.go){ VUE = d.go; dessiner(); }
    else if(d.peur){ FILTRE = d.peur; dessiner(); }
    else if(d.crise){ CUR = KIT.find(k => k.id === d.crise); FORM = {}; VUE = 'crise'; MSG = CUR.msg(FORM); dessiner(); }
    else if(d.adr){ lireTon().adresse = d.adr; dessiner(); }
    else if(d.ton){ const t = lireTon(), i = t.tons.indexOf(d.ton); if(i >= 0){ if(t.tons.length > 1) t.tons.splice(i, 1); } else t.tons.push(d.ton); dessiner(); }
    else if(d.copier){ copier(lireCom()[+d.copier].texte); }
    else if(d.suppr){ lireCom().splice(+d.suppr, 1); garder(); dessiner(); }
    else if(d.ev){ const [id, an, k] = d.ev.split('|'), e = evenements(+an).find(x => x.id === id); if(!e) return;
      if(k === 'c') copier(e.msg()); else visuel({ eyebrow: e.nom, citation: e.msg().split('\n')[0].slice(0, 90), auteur: 'Henzo Studio' }, e.nom); }
    else if(d.act === 'sante-tem'){ if(window.agSante){ agCloseSheet('agComm'); window.agSante.temoignages(); } }
    else if(d.act === 'padd'){ const n = document.getElementById('cmPn').value.trim(), dt = document.getElementById('cmPd').value; if(!n || !dt){ agToast('Écris un nom et choisis une date', 'err'); return; } const t = lireTon(); (t.perso = t.perso || []).push({ nom: n, date: dt }); garder(); dessiner(); }
    else if(d.pdel){ const t = lireTon(); (t.perso || []).splice(+d.pdel, 1); garder(); dessiner(); }
    else if(d.act === 'anniv'){ const v = document.getElementById('cmAnniv').value; lireTon().anniv = v; garder(); agToast('Date enregistrée', 'ok'); dessiner(); }
    else if(d.act === 'fm-visuel'){ visuelFinMois(bilanMois()); }
    else if(d.act === 'fm-copier'){ copier((document.getElementById('cmFm') || {}).value || ''); }
    else if(d.act === 'fm-wa'){ window.open('https://wa.me/?text=' + encodeURIComponent((document.getElementById('cmFm') || {}).value || ''), '_blank'); }
    else if(d.act === 'fm-garder'){ const txt = ((document.getElementById('cmFm') || {}).value || '').trim(); if(!txt) return; const l = lireCom(); l.unshift({ titre: 'Fin de ' + bilanMois().mois, texte: txt, date: new Date().toISOString() }); if(l.length > 30) l.length = 30; garder(); agToast('Enregistré dans mes communiqués', 'ok'); }
    else if(d.act === 'ton-ok'){
      const t = lireTon();
      t.fin = document.getElementById('cmFin').value.trim(); t.jamais = document.getElementById('cmJamais').value.trim(); t.valeurs = document.getElementById('cmVal').value.trim(); t.fait = true;
      garder(); agToast('Ton enregistré', 'ok'); VUE = 'accueil'; dessiner();
    }
    else if(d.act === 'copier'){ copier((document.getElementById('cmMsg') || {}).value || ''); }
    else if(d.act === 'wa'){ window.open('https://wa.me/?text=' + encodeURIComponent((document.getElementById('cmMsg') || {}).value || ''), '_blank'); }
    else if(d.act === 'ia'){ ameliorerIA(); }
    else if(d.act === 'garder'){
      const txt = ((document.getElementById('cmMsg') || {}).value || '').trim(); if(!txt) return;
      const l = lireCom(); l.unshift({ titre: CUR.titre, texte: txt, date: new Date().toISOString() }); if(l.length > 30) l.length = 30;
      garder(); agToast('Enregistré dans mes communiqués', 'ok');
    }
  });
  r.addEventListener('input', e => {
    const c = e.target && e.target.dataset && e.target.dataset.champ;
    if(c){ FORM[c] = e.target.value; MSG = CUR.msg(FORM); const a = document.getElementById('cmMsg'); if(a) a.value = MSG; }
    else if(e.target && e.target.id === 'cmMsg'){ MSG = e.target.value; }
  });
}
function ouvrir(){
  if(typeof agSheet !== 'function') return;
  VUE = 'accueil'; FILTRE = 'Tous'; CUR = null; FORM = {};
  agSheet('agComm', '<div id="cmCorps"></div>');
  brancher(); dessiner();
}
function kit(id){
  ouvrir(); const k = KIT.find(x => x.id === id); if(!k) return;
  CUR = k; FORM = {}; VUE = 'crise'; MSG = k.msg(FORM); dessiner();
}
window.agComm = { ouvrir, kit, finDeMois, calendrier, bilanMois, msgFinMois, prochains, evenements, carteAccueil, ton: lireTon, liste: () => KIT.map(k => ({ id: k.id, titre: k.titre, peur: k.peur })), message: (id, f) => { const k = KIT.find(x => x.id === id); return k ? k.msg(f || {}) : ''; } };
setTimeout(chargerCompte, 2500);
try { if(new URLSearchParams(location.search).get('go') === 'fin-mois') setTimeout(() => { if(typeof agSheet === 'function') finDeMois(); }, 3500); } catch(e){}
if(typeof agRenderDashMini === 'function'){
  const dashCm = agRenderDashMini;
  agRenderDashMini = function(){ const r = dashCm.apply(this, arguments); carteAccueil(); return r; };
  try { carteAccueil(); } catch(e){}
}
})();
