// ============================================================
// FORMATION.JS - Mini-formation « Facturer sans paniquer » + prospection
//   + carte « Booster » sur l'accueil (analyse locale, messages prêts).
// Les leçons s'ajoutent à CO_LECONS (École de la vente, coach2.js).
// ============================================================
(function(){
'use strict';
if(typeof CO_LECONS === 'undefined' || !Array.isArray(CO_LECONS)) return;

// ---------- 1. Leçons ----------
const L = (id, titre, theme, tags, technique, exemple, retenir, exo) => ({ id, titre, theme, tags, technique, exemple, retenir, exo });
const NEW = [
L('f01', 'Devis, pro forma, facture : la différence', 'Facturer sans paniquer', ['facture', 'relance'],
`Un DEVIS ou une PRO FORMA, c'est un prix écrit AVANT : le client regarde, valide ou refuse. Ce n'est pas une demande de paiement.
Une FACTURE, c'est APRÈS : le client a dit oui, et tu demandes de l'argent. Une facture dit "tu me dois".
Un REÇU prouve que le client a payé. Un AVOIR corrige ou rembourse une facture.
Si tu les mélanges, le client est perdu. Si tu les utilises dans le bon ordre, tu as l'air sérieux.`,
[['c', 'Bonjour, pouvez-vous m\'envoyer une facture pour que je valide chez moi ?'], ['h', 'Bonjour ! Avant la prestation, je vous envoie une pro forma : c\'est le prix détaillé pour validation. La facture arrive après votre accord et le paiement de l\'acompte.']],
['Avant le oui : pro forma. Après le oui : facture.', 'Le reçu = preuve de paiement.', 'L\'avoir = on corrige.'],
{ client: 'Une entreprise te demande une "facture" avant d\'avoir confirmé la date.', consigne: 'Explique poliment que tu envoies d\'abord une pro forma, puis la facture après accord.', premier: 'Bonjour, envoyez-moi la facture pour la couverture de notre événement.' }),
L('f02', 'Quand et comment demander l\'acompte', 'Facturer sans paniquer', ['acompte', 'paiement', 'conclure'],
`Le client a dit oui ? C'est LE moment de demander l'acompte, pas après la séance. L'acompte bloque ta date et prouve que le client est sérieux.
Reste simple et calme : "Pour réserver votre date, je demande 50 % d'acompte. Le reste se règle après la prestation."
Envoie la facture d'acompte avec le moyen de paiement. Ne bloque jamais une date sans acompte.`,
[['c', 'D\'accord pour samedi, on se voit là-bas.'], ['h', 'Parfait ! Pour bloquer samedi pour vous, je demande 50 % d\'acompte, soit 75 000 F. Je vous envoie la facture d\'acompte, vous pouvez payer par Wave ou Orange Money. Le reste après la prestation.']],
['Acompte dès le oui.', 'Pas d\'acompte = pas de date bloquée.', 'Dis le montant et le moyen de payer.'],
{ client: 'Un client a dit oui pour un mariage dans 3 semaines, mais n\'a rien payé.', consigne: 'Demande l\'acompte avec douceur, en donnant le montant et la suite.', premier: 'Ok c\'est bon pour le 20, on se retrouve ce jour-là.' }),
L('f03', 'Un client demande une « facture normalisée »', 'Facturer sans paniquer', ['facture', 'posture'],
`Certaines entreprises demandent une facture "normalisée" (avec NCC, RCCM, etc.). Reste calme : tu n'as pas à paniquer ni à promettre ce que tu ne sais pas faire.
Réponds avec honnêteté : "Je vous envoie une facture détaillée avec mes informations. Si votre comptabilité exige un format précis, dites-moi lequel."
Si tu ne sais pas, demande à ton comptable ou au service des impôts ce que ta situation permet. Ne dis jamais "oui bien sûr" sans être sûr.`,
[['c', 'Il me faut une facture normalisée pour ma compta.'], ['h', 'Bien sûr, je vous envoie une facture détaillée avec mes informations. Dites-moi s\'il vous manque une mention précise, je regarde ce que je peux ajouter.']],
['Sois honnête sur ce que tu sais faire.', 'Demande ce qui manque exactement au client.', 'En cas de doute : comptable ou impôts.'],
{ client: 'Une société t\'exige une facture normalisée avant de payer.', consigne: 'Reste professionnel, ne promets pas ce que tu ne maîtrises pas, demande leur besoin précis.', premier: 'Nous ne payons que sur facture normalisée.' }),
L('f04', 'La facture finale et le solde', 'Facturer sans paniquer', ['facture', 'paiement'],
`Après la prestation, tu envoies la facture finale. Elle montre le total, ce que le client a déjà payé (l'acompte) et le RESTE À PAYER.
Envoie-la le jour même, tant que le client est content. Mets une date limite simple : "à régler sous 3 jours".
Quand il paie, envoie un reçu : le client est rassuré, toi aussi.`,
[['h', 'Merci pour la belle journée ! Voici la facture finale : total 150 000 F, acompte déjà payé 75 000 F, il reste 75 000 F à régler sous 3 jours. Merci encore !']],
['Facture finale le jour même.', 'Montre bien l\'acompte déjà payé.', 'Donne une date limite.'],
{ client: 'Tu viens de finir une séance, le client est heureux.', consigne: 'Envoie le message de la facture finale avec le reste à payer.', premier: 'Merci beaucoup, les photos sont magnifiques !' }),
L('f05', 'Relancer un impayé sans fâcher', 'Facturer sans paniquer', ['relance', 'paiement'],
`Un client qui ne paie pas n'est presque jamais méchant : il a oublié. Relance vite, avec politesse et une action simple.
Étape 1 (jour J+2) : rappel doux avec le montant et le moyen de payer. Étape 2 (J+7) : rappel un peu plus ferme avec une nouvelle date. Étape 3 : appel téléphonique.
Ne t'excuse pas de demander ton argent. Tu as livré, c'est normal d'être payé.`,
[['h', 'Bonjour ! Petit rappel : il reste 75 000 F pour la prestation du 12. Vous pouvez régler par Wave au 07 00 00 00 00. Dites-moi si vous avez un souci, je suis là. Merci !']],
['Relance vite, poliment.', 'Donne le montant ET comment payer.', 'Pas d\'excuse pour demander ton dû.'],
{ client: 'Un client n\'a pas payé le reste depuis 6 jours.', consigne: 'Écris une relance polie, claire, avec le montant.', premier: '(Pas de réponse depuis 6 jours.)' }),
L('f06', 'Erreur ou remboursement : l\'avoir', 'Facturer sans paniquer', ['facture', 'paiement'],
`Tu as fait une erreur sur une facture ? Ne la supprime pas. Fais un AVOIR : un document qui retire ou rembourse une partie (ou tout) de la facture.
La facture reste dans ton historique, l'avoir la corrige : tout est propre et clair.
Explique simplement au client : "Voici un avoir de 10 000 F qui se déduit de votre facture."`,
[['h', 'Pardon pour l\'erreur sur le prix des tirages. Je vous envoie un avoir de 10 000 F : il se déduit de votre facture, il reste donc 65 000 F à régler.']],
['Ne supprime pas : fais un avoir.', 'L\'avoir se déduit de la facture.', 'Explique en une phrase.'],
{ client: 'Tu as facturé 2 tirages de trop.', consigne: 'Annonce l\'avoir au client, calmement.', premier: 'Il y a une erreur sur ma facture, je n\'ai pas commandé 2 tirages.' }),
L('f07', 'Réveiller un ancien client', 'Prospection', ['fideliser', 'prospection'],
`Un ancien client content est ton client le plus facile : il te connaît déjà. Beaucoup n'ont simplement pas pensé à toi.
Écris-lui un message court et personnel : un souvenir de la séance, une occasion qui arrive (anniversaire, fêtes, rentrée), et UNE question simple.
Pas de promo forcée, pas de baisse de prix : juste un rappel sympathique.`,
[['h', 'Bonjour Awa ! J\'ai revu vos photos de la séance de l\'an dernier, elles étaient superbes. Vous avez un événement en vue cette année ? Je vous réserve une date si vous voulez.']],
['Message court et personnel.', 'Une seule question.', 'Jamais de baisse de prix.'],
{ client: 'Une ancienne cliente que tu n\'as pas contactée depuis 5 mois.', consigne: 'Réveille-la avec un message chaleureux et une question.', premier: '(Message à écrire en premier.)' }),
L('f08', 'Chercher de nouveaux clients chaque semaine', 'Prospection', ['prospection', 'statut', 'storytelling'],
`Quand les réservations baissent, ne panique pas : fais 3 petites choses par semaine. 1) Poste un résultat client (avec son accord). 2) Écris à 3 anciens clients. 3) Parle à 1 partenaire (salle, wedding planner, coiffeuse, église).
Un partenaire peut t'envoyer 5 clients : un message bien fait vaut plus que 20 publications.
Régularité > gros efforts rares.`,
[['h', 'Bonjour, je suis photographe. Je couvre des événements dans la zone. Si vous avez des clients qui cherchent un photographe, je vous laisse ma carte. Je peux faire une séance test pour vous.']],
['3 actions par semaine.', 'Un partenaire vaut 5 clients.', 'Régularité avant gros efforts.'],
{ client: 'Une gérante de salle de fêtes.', consigne: 'Propose un partenariat simple, sans te vendre à bas prix.', premier: 'Bonjour, vous voulez quoi ?' })
];
const ids = new Set(CO_LECONS.map(l => l.id));
NEW.forEach(l => { if(!ids.has(l.id)) CO_LECONS.push(l); });

// ---------- 2. Booster : analyse locale ----------
const J = 864e5;
const esc = s => (typeof agEsc === 'function' ? agEsc(String(s == null ? '' : s)) : String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
const F = n => (typeof agF === 'function' ? agF(n) : Math.round(n).toLocaleString('fr-FR') + ' F');
const num = v => Number(v) || 0;
const jDe = s => Math.floor((Date.now() - new Date(String(s).slice(0, 10) + 'T12:00:00').getTime()) / J); // >0 = passé
const prenom = n => window.hzPrenomDeNom ? hzPrenomDeNom(n) : (String(n || '').replace(/^(mr|mme|mlle|m\.)\s+/i, '').trim().split(/\s+/)[0] || '');
const bj = n => 'Bonjour' + (prenom(n) ? ' ' + prenom(n) : '') + ',';
const SIGNE = '\nHenzo Studio';
let ouvert = false, msgs = {};

function analyser(){
  const sh = (typeof shoots !== 'undefined' ? shoots : []) || [], cl = (typeof clients !== 'undefined' ? clients : []) || [];
  const docs = (window.PF && PF.list) || [];
  const out = [];
  const now = new Date(), mois = now.toISOString().slice(0, 7);
  const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1); const moisP = prev.toISOString().slice(0, 7);
  const rev = m => sh.filter(s => String(s.date || '').slice(0, 7) === m).reduce((t, s) => t + num(s.montant_recu), 0);
  const rNow = rev(mois), rPrev = rev(moisP);
  if(rPrev > 0 && now.getDate() >= 12 && rNow < rPrev * 0.6){
    out.push({ p: 3, ic: 'chart', titre: 'Ton chiffre d\'affaires baisse', detail: `Ce mois : ${F(rNow)}, le mois dernier : ${F(rPrev)}. Contacte quelques anciens clients cette semaine.` });
  }
  // Séances à venir (14 jours)
  const aVenir = sh.filter(s => s.date && jDe(s.date) <= 0 && jDe(s.date) >= -14);
  if(aVenir.length < 2){
    out.push({ p: 2, ic: 'calendar', titre: aVenir.length ? 'Peu de séances prévues' : 'Aucune séance dans les 14 prochains jours', detail: 'Bon moment pour écrire à tes anciens clients et à un partenaire (salle, wedding planner).' });
  }
  // Factures impayées
  docs.filter(d => ['finale', 'acompte', 'simple'].includes(d.type) && ['emise', 'partielle'].includes(d.statut)).forEach(d => {
    const reste = Math.max(0, num(d.total_ttc) - num(d.deja_paye) - num(d.montant_paye));
    if(reste <= 0) return;
    const age = jDe(d.date_emission || d.created_at);
    if(age < 2) return;
    const c = d.client || {};
    const cle = 'imp' + d.id;
    msgs[cle] = { tel: c.tel, txt: `${bj(c.nom)} petit rappel : il reste ${F(reste)} à régler pour la facture ${d.numero}. Vous pouvez payer dès que possible, et dites-moi si vous avez un souci. Merci !${SIGNE}` };
    out.push({ p: 4, ic: 'wallet', titre: `Facture à relancer : ${c.nom || d.numero}`, detail: `${d.numero} : ${F(reste)} à encaisser depuis ${age} jours.`, cle, bouton: 'Relancer' });
  });
  // Pro forma sans réponse
  docs.filter(d => d.type === 'proforma' && d.statut === 'envoyee').forEach(d => {
    const age = jDe(d.date_emission || d.created_at);
    if(age < 3) return;
    const c = d.client || {};
    const cle = 'pf' + d.id;
    msgs[cle] = { tel: c.tel, txt: `${bj(c.nom)} je reviens vers vous pour la pro forma ${d.numero}. Avez-vous eu le temps de la regarder ? Je peux ajuster la prestation si besoin. Merci !${SIGNE}` };
    out.push({ p: 1, ic: 'file', titre: `Pro forma sans réponse : ${c.nom || d.numero}`, detail: `Envoyée il y a ${age} jours. Une relance douce aide souvent à décider.`, cle, bouton: 'Relancer' });
  });
  // Clients endormis (dernière séance > 90 jours)
  const dernier = {};
  sh.forEach(s => { if(s.client_id && s.date && jDe(s.date) >= 0){ if(dernier[s.client_id] == null || jDe(s.date) < dernier[s.client_id]) dernier[s.client_id] = jDe(s.date); } });
  const aVenirIds = new Set(sh.filter(s => s.client_id && s.date && jDe(s.date) < 0).map(s => s.client_id));
  Object.keys(dernier).filter(id => dernier[id] > 90 && !aVenirIds.has(Number(id)) && !aVenirIds.has(id)).sort((a, b) => dernier[b] - dernier[a]).slice(0, 3).forEach(id => {
    const c = cl.find(x => String(x.id) === String(id)); if(!c) return;
    const cle = 'dor' + id;
    msgs[cle] = { tel: c.phone, txt: `${bj(c.name)} j'espère que vous allez bien ! Je repensais à votre séance, elle était vraiment belle. Avez-vous un événement ou un projet photo en vue ? Je peux vous réserver une date.${SIGNE}` };
    out.push({ p: 0, ic: 'user', titre: `Réveille ${c.name}`, detail: `Dernière séance il y a ${Math.round(dernier[id] / 30)} mois.`, cle, bouton: 'Écrire' });
  });
  out.sort((a, b) => b.p - a.p);
  return out;
}

window.fmBoosterAgir = function(cle){
  const m = msgs[cle]; if(!m) return;
  let tel = String(m.tel || '').replace(/[^\d+]/g, '').replace(/^\+/, '');
  if(tel.length === 10 && tel[0] === '0') tel = '225' + tel; else if(tel.length === 8) tel = '225' + tel;
  if(!tel){ try { navigator.clipboard.writeText(m.txt); } catch(e){} if(typeof agToast === 'function') agToast('Pas de numéro : message copié'); return; }
  window.open('https://wa.me/' + tel + '?text=' + encodeURIComponent(m.txt), '_blank');
};
window.fmBoosterToggle = function(){ ouvert = !ouvert; poser(); };
window.fmBoosterFactures = function(){ if(window.pfOuvrir) window.pfOuvrir(); };

// ---------- 3. Carte sur l'accueil ----------
function leconDuJour(){
  try {
    const docs = (window.PF && PF.list) || [];
    let id = null, why = '';
    if(docs.some(d => ['emise', 'partielle'].includes(d.statut) && d.type !== 'proforma' && jDe(d.date_emission || d.created_at) >= 3)){ id = 'f05'; why = 'Tu as des factures à encaisser.'; }
    else if(docs.some(d => d.type === 'proforma' && d.statut === 'acceptee')){ id = 'f02'; why = 'Une pro forma est acceptée : pense à l\'acompte.'; }
    if(id && typeof coLecon === 'function' && coLecon(id)) return { l: coLecon(id), why };
    if(typeof coLeconDuJour === 'function'){ const l = coLeconDuJour(); if(l) return { l, why: l.pourquoi || '' }; }
  } catch(e){}
  return null;
}
function html(){
  const items = analyser();
  const ld = leconDuJour();
  if(!items.length && !ld) return '';
  const ic = n => (typeof agIcon === 'function' ? agIcon(n, 18) : '');
  const liste = items.slice(0, ouvert ? 8 : 2).map(o => `<div class="fm-it"><div class="fm-i">${ic(o.ic)}</div><div class="fm-d"><b>${esc(o.titre)}</b><span>${esc(o.detail)}</span></div>${o.cle ? `<button class="btn-primary" onclick="fmBoosterAgir('${o.cle}')">${esc(o.bouton)}</button>` : ''}</div>`).join('');
  const plus = items.length > 2 ? `<button class="btn-ghost fm-plus" onclick="fmBoosterToggle()">${ouvert ? 'Voir moins' : 'Voir les ' + (items.length - 2) + ' autres'}</button>` : '';
  const lec = ld ? `<div class="fm-lec" onclick="coOpen&&coOpen('ecole','${ld.l.id}')"><span>Leçon du jour</span><b>${esc(ld.l.titre)}</b>${ld.why ? `<em>${esc(ld.why)}</em>` : ''}</div>` : '';
  return `<div class="fm-card"><div class="fm-h"><b>Booster</b><span>${items.length ? 'Voici qui contacter pour relancer ton activité' : 'Tout est calme : continue comme ça'}</span></div>${liste}${plus}${lec}</div>`;
}
function css(){
  if(document.getElementById('fmCss')) return;
  const s = document.createElement('style'); s.id = 'fmCss';
  s.textContent = `.fm-card{margin:12px 0;padding:14px;border-radius:16px;background:var(--card,#1b2030);border:1px solid var(--border,rgba(255,255,255,.1))}
.fm-h{display:flex;flex-direction:column;gap:2px;margin-bottom:8px}.fm-h b{font-size:16px}.fm-h span{font-size:12.5px;opacity:.7}
.fm-it{display:flex;align-items:center;gap:10px;padding:10px 0;border-top:1px solid var(--border,rgba(255,255,255,.08))}
.fm-i{flex:0 0 auto;width:34px;height:34px;border-radius:10px;display:flex;align-items:center;justify-content:center;background:rgba(120,140,255,.14)}
.fm-d{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}.fm-d b{font-size:14px}.fm-d span{font-size:12.5px;opacity:.7}
.fm-it button{flex:0 0 auto;padding:8px 12px;font-size:13px}.fm-plus{width:100%;margin-top:6px;padding:8px}
.fm-lec{margin-top:10px;padding:10px 12px;border-radius:12px;background:rgba(120,140,255,.1);cursor:pointer;display:flex;flex-direction:column;gap:2px}
.fm-lec span{font-size:11px;text-transform:uppercase;letter-spacing:.06em;opacity:.65}.fm-lec em{font-size:12.5px;opacity:.75;font-style:normal}`;
  document.head.appendChild(s);
}
function poser(){
  css();
  const el = document.getElementById('agDashMini'); if(!el) return;
  el.querySelector('#fmBooster')?.remove();
  const h = html(); if(!h) return;
  const d = document.createElement('div'); d.id = 'fmBooster'; d.innerHTML = h;
  el.insertBefore(d, el.firstChild && el.firstChild.nextSibling ? el.firstChild.nextSibling : el.firstChild);
}
async function init(){
  if(typeof agRenderDashMini === 'function' && !agRenderDashMini.__fm){
    const ap = agRenderDashMini;
    agRenderDashMini = function(){ const r = ap.apply(this, arguments); try { poser(); } catch(e){ console.warn('booster', e); } return r; };
    agRenderDashMini.__fm = true;
  }
  // charger les factures pour l'analyse
  try { if(window.pfCharger && window.PF && !PF.loaded) await window.pfCharger(); } catch(e){}
  try { poser(); } catch(e){}
}
let essais = 0;
const t = setInterval(() => { if(typeof agRenderDashMini === 'function' && typeof shoots !== 'undefined' && window.pfCharger){ clearInterval(t); init(); } else if(++essais > 60) clearInterval(t); }, 500);
window.fmBooster = { analyser, poser, leconDuJour };
})();
