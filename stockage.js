// ============================================================
// STOCKAGE.JS - Réglages > Stockage : tout l'espace utilisé par l'app au même endroit
// ------------------------------------------------------------
// - Résumé : fichiers en ligne, données (base), ce téléphone.
// - Détails : photos du moodboard, photos du marketing, preuves de paiement,
//   sauvegardes, données par catégorie.
// - Analyse : ce qui est probablement inutile (vieilles sauvegardes, photos que
//   plus rien n'utilise, corbeille, cache), avec la raison.
// - Libérer : on coche, on voit l'espace libéré, on confirme.
// Serveur : fonction stockage_resume (supabase/stockage.sql). Lecture seule.
// ============================================================
(function(){
'use strict';
const E = s => (typeof agEsc === 'function' ? agEsc(String(s == null ? '' : s)) : String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
const ic = (n, s) => (typeof agIcon === 'function' ? agIcon(n, s || 16) : '');
const GARDER_SAUVEGARDES = 5;           // les plus récentes ne sont jamais proposées
const REPERE_FICHIERS = 1024 * 1024 * 1024, REPERE_BASE = 500 * 1024 * 1024; // repère : forfait gratuit
const BUCKETS = { moodboard: 'Photos du moodboard', marketing: 'Photos du marketing', 'preuves-paiement': 'Preuves de paiement', brouillons: 'Brouillons' };
const GROUPES = [
  ['Argent', ['transactions', 'accounts', 'goals', 'goal_reminders', 'coffre', 'budgets', 'charges_fixes', 'charges_paiements', 'manquants', 'payment_links', 'proformas', 'rappels_envoyes']],
  ['Clients', ['clients', 'client_messages', 'client_suivi', 'reservations', 'negociations', 'equipe_evals', 'contrats', 'studio_members']],
  ['Séances et préparation', ['shoots', 'preparations', 'kits']],
  ['Notes et idées', ['notes', 'reminders', 'inspirations', 'saved_ideas', 'ecole_progres']],
  ['Marketing, moodboards et créations', ['mk_messages', 'mk_memory', 'mk_posts', 'mk_media', 'creations', 'brouillons', 'mood_boards', 'mood_images', 'mood_events', 'mood_feedback', 'tarifs', 'tarif_collections', 'tarif_page']],
  ['Réglages et notifications', ['user_settings', 'notif_etat', 'push_subscriptions', 'studio_audit']],
  ['Sauvegardes automatiques', ['app_backups']]
];
let D = null;                  // données analysées
let SEL = new Set();           // éléments cochés : "fichier|bucket|nom", "sauv|id", "corb|id", "cache"
let VUE = 'resume';            // resume | moodboard | marketing | preuves | sauvegardes | donnees | telephone

function taille(o){
  o = Number(o) || 0;
  if(o < 1024) return o + ' o';
  if(o < 1024 * 1024) return (o / 1024).toFixed(o < 10240 ? 1 : 0).replace('.', ',') + ' Ko';
  if(o < 1024 * 1024 * 1024) return (o / 1048576).toFixed(o < 10485760 ? 1 : 0).replace('.', ',') + ' Mo';
  return (o / 1073741824).toFixed(2).replace('.', ',') + ' Go';
}
const jour = d => d ? new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
const pct = (a, b) => Math.max(a > 0 ? 2 : 0, Math.min(100, Math.round(100 * a / b)));

// ---------- Lecture ----------
async function analyser(){
  const r = { fichiers: [], tables: [], sauv: [], corb: [], refs: { mood: {}, mk: new Set(), couv: new Set() }, boards: {}, tel: {} };
  const rpc = await sb.rpc('stockage_resume');
  if(rpc.error || !rpc.data) throw (rpc.error || new Error('vide'));
  r.fichiers = rpc.data.fichiers || []; r.tables = rpc.data.tables || [];
  const [mi, mk, mb, bk, cb, cv] = await Promise.all([
    sb.from('mood_images').select('id,path,board_id,from_client'),
    sb.from('mk_media').select('id,path'),
    sb.from('mood_boards').select('id,title'),
    sb.from('app_backups').select('id,label,size,created_at').order('created_at', { ascending: false }),
    sb.from('corbeille').select('id,table_name,label,deleted_at'),
    sb.from('couverture_partage').select('reponse')
  ]);
  ((mi && mi.data) || []).forEach(x => { if(x.path) r.refs.mood[x.path] = x; });
  ((mk && mk.data) || []).forEach(x => { if(x.path) r.refs.mk.add(x.path); });
  ((mb && mb.data) || []).forEach(x => { r.boards[x.id] = x.title || 'Moodboard'; });
  r.sauv = (bk && bk.data) || [];
  r.corb = (cb && cb.data) || [];
  ((cv && cv.data) || []).forEach(x => { const im = x.reponse && x.reponse.images; (im || []).forEach(i => { if(i.path) r.refs.couv.add(i.path); }); });
  // ce téléphone
  try { if(navigator.storage && navigator.storage.estimate){ const e = await navigator.storage.estimate(); r.tel.usage = e.usage || 0; r.tel.quota = e.quota || 0; } } catch(e){}
  try { let n = 0; for(let i = 0; i < localStorage.length; i++){ const k = localStorage.key(i); n += (k.length + (localStorage.getItem(k) || '').length) * 2; } r.tel.local = n; } catch(e){}
  try { r.tel.caches = window.caches ? (await caches.keys()).length : 0; } catch(e){ r.tel.caches = 0; }
  return r;
}
function etatFichier(f){
  if(f.b === 'preuves-paiement') return { util: true, garde: true, raison: 'Preuve de paiement : à garder' };
  if(f.b === 'moodboard'){
    if(D.refs.mood[f.nom]) return { util: true, garde: false, raison: 'Utilisée dans « ' + E(D.boards[D.refs.mood[f.nom].board_id] || 'un moodboard') + ' »' };
    if(D.refs.couv.has(f.nom)) return { util: true, garde: false, raison: 'Dans la réponse d\'un client (formulaire)' };
    return { util: false, garde: false, raison: 'Plus utilisée par aucun moodboard' };
  }
  if(f.b === 'marketing'){
    const court = f.nom.split('/').pop();
    if(/^marque-/.test(court)) return { util: true, garde: true, raison: 'Logo de ta marque : à garder' };
    if(D.refs.mk.has(f.nom)) return { util: true, garde: false, raison: 'Dans ta bibliothèque marketing' };
    return { util: false, garde: false, raison: 'Plus dans ta bibliothèque marketing' };
  }
  return { util: true, garde: false, raison: '' };
}
function sauvegardesInutiles(){ return D.sauv.slice(GARDER_SAUVEGARDES); }
function fichiersInutiles(){ return D.fichiers.filter(f => !etatFichier(f).util); }
const cleF = f => 'fichier|' + f.b + '|' + f.nom;

// ---------- Totaux ----------
function totaux(){
  const fich = D.fichiers.reduce((s, f) => s + f.octets, 0);
  const base = D.tables.reduce((s, t) => s + t.octets, 0);
  const cat = {};
  D.fichiers.forEach(f => { const k = BUCKETS[f.b] || f.b; cat[k] = (cat[k] || 0) + f.octets; });
  return { fich, base, cat, tel: D.tel.usage || 0 };
}
function octetsGroupe(noms){ return D.tables.filter(t => noms.indexOf(t.t) >= 0).reduce((s, t) => s + t.octets, 0); }
function octetsSelection(){
  let n = 0;
  SEL.forEach(k => {
    const p = k.split('|');
    if(p[0] === 'fichier'){ const f = D.fichiers.find(x => x.b === p[1] && x.nom === p.slice(2).join('|')); if(f) n += f.octets; }
    else if(p[0] === 'sauv'){ const s = D.sauv.find(x => String(x.id) === p[1]); if(s) n += Number(s.size) || 0; }
    else if(p[0] === 'cache'){ n += D.tel.usage || 0; }
  });
  return n;
}

// ---------- Affichage ----------
const CSS = '<style>'
  + '.st-bar{height:10px;background:var(--border);border-radius:5px;overflow:hidden;display:flex;margin:8px 0 6px}.st-bar i{display:block;height:100%}'
  + '.st-card{background:var(--card);border:1px solid var(--border);border-radius:14px;padding:14px;margin-bottom:10px}'
  + '.st-big{font-size:28px;font-weight:800;letter-spacing:-.5px}.st-sub{font-size:13px;color:var(--muted)}'
  + '.st-row{display:flex;align-items:center;gap:10px;min-height:52px;border-top:1px solid var(--border);cursor:pointer}.st-row:first-of-type{border-top:0}'
  + '.st-row .n{flex:1;min-width:0}.st-row b{display:block;font-size:14px}.st-row small{font-size:12px;color:var(--muted)}'
  + '.st-row .s{font-weight:700;font-size:14px;flex:none}'
  + '.st-ck{width:22px;height:22px;flex:none;margin:0;accent-color:var(--accent)}'
  + '.st-th{width:46px;height:46px;border-radius:8px;object-fit:cover;flex:none;background:var(--card2,var(--border))}'
  + '.st-foot{position:sticky;bottom:0;background:var(--bg,#111);padding:10px 0 4px}'
  + '.st-foot button{width:100%;min-height:50px;border-radius:12px;border:0;background:var(--accent);color:var(--on-accent,#000);font-weight:700;font-size:15px}'
  + '.st-back{width:auto;min-height:40px;padding:0 12px;border:1px solid var(--border);border-radius:10px;background:transparent;color:inherit;font-weight:600;margin-bottom:10px}'
  + '.st-sug{background:color-mix(in srgb,var(--accent) 10%,var(--card));border:1px solid var(--accent);border-radius:14px;padding:14px;margin-bottom:10px}'
  + '.st-btn2{width:100%;min-height:46px;border-radius:12px;border:1px solid var(--border);background:transparent;color:inherit;font-weight:700;margin-top:8px}'
  + '</style>';
const COUL = ['var(--accent)', '#7aa6d6', '#d6a27a', '#b07ad6', '#7ad6b0'];

function entetePied(){
  if(!SEL.size) return '';
  const n = octetsSelection();
  return '<div class="st-foot"><button class="st-liberer">Libérer ' + (n ? taille(n) : 'l\'espace') + ' (' + SEL.size + ' élément' + (SEL.size > 1 ? 's' : '') + ')</button></div>';
}
function ligneFichier(f){
  const e = etatFichier(f), k = cleF(f);
  const th = f.b === 'moodboard' ? '<img class="st-th" loading="lazy" src="' + E(sb.storage.from('moodboard').getPublicUrl(f.nom).data.publicUrl) + '" alt="">' : '';
  return '<div class="st-row" data-k="' + E(k) + '">' + th + '<div class="n"><b>' + E(f.nom.split('/').pop().slice(0, 28)) + '</b><small>' + E(e.raison) + ' · ' + E(jour(f.cree)) + '</small></div><span class="s">' + taille(f.octets) + '</span>'
    + (e.garde ? '' : '<input type="checkbox" class="st-ck" ' + (SEL.has(k) ? 'checked' : '') + ' aria-label="Choisir">') + '</div>';
}
function vueResume(){
  const T = totaux();
  const cats = Object.keys(T.cat).sort((a, b) => T.cat[b] - T.cat[a]);
  const inutF = fichiersInutiles(), inutS = sauvegardesInutiles();
  const octInutF = inutF.reduce((s, f) => s + f.octets, 0), octInutS = inutS.reduce((s, x) => s + (Number(x.size) || 0), 0);
  const sug = [];
  if(inutS.length) sug.push({ k: 'sauv', t: inutS.length + ' ancienne' + (inutS.length > 1 ? 's' : '') + ' sauvegarde' + (inutS.length > 1 ? 's' : ''), r: 'Tu gardes les ' + GARDER_SAUVEGARDES + ' plus récentes. Les autres prennent le plus de place.', o: octInutS });
  if(inutF.length) sug.push({ k: 'fich', t: inutF.length + ' photo' + (inutF.length > 1 ? 's' : '') + ' que plus rien n\'utilise', r: 'Elles ne sont dans aucun moodboard ni dans ta bibliothèque marketing.', o: octInutF });
  if(D.corb.length) sug.push({ k: 'corb', t: D.corb.length + ' élément' + (D.corb.length > 1 ? 's' : '') + ' dans la corbeille', r: 'Supprimés depuis plus ou moins longtemps. Après 30 jours ils partent seuls.', o: 0 });
  if(D.tel.caches) sug.push({ k: 'cache', t: 'Cache de l\'app sur ce téléphone', r: 'Des copies pour aller plus vite. Elles se refont toutes seules.', o: D.tel.usage || 0 });
  const dispo = '<div class="st-sub" style="margin-top:8px">Repères du forfait gratuit : 1 Go de fichiers et 500 Mo de données. Dis-moi si ton forfait est différent.</div>';
  return '<div class="st-card"><div class="st-sub">Espace utilisé dans ton compte</div><div class="st-big">' + taille(T.fich + T.base) + '</div>'
    + '<div class="st-sub" style="margin-top:10px">Fichiers en ligne : <b>' + taille(T.fich) + '</b> sur 1 Go</div><div class="st-bar"><i style="width:' + pct(T.fich, REPERE_FICHIERS) + '%;background:var(--accent)"></i></div>'
    + '<div class="st-sub" style="margin-top:6px">Données (notes, clients, argent, sauvegardes) : <b>environ ' + taille(T.base) + '</b> sur 500 Mo</div><div class="st-bar"><i style="width:' + pct(T.base, REPERE_BASE) + '%;background:#7aa6d6"></i></div>' + dispo + '</div>'
    + (sug.length ? '<div class="st-sug"><b>Ce que l\'app te propose de libérer</b>' + sug.map(s => '<div class="st-row" data-sug="' + s.k + '" style="cursor:pointer"><input type="checkbox" class="st-ck" tabindex="-1" ' + (suggestionCochee(s.k) ? 'checked' : '') + ' style="pointer-events:none" aria-label="Choisi"><div class="n"><b>' + E(s.t) + '</b><small>' + E(s.r) + '</small></div><span class="s">' + (s.o ? taille(s.o) : '') + '</span></div>').join('') + '<div class="st-sub" style="margin-top:6px">Touche une ligne pour la cocher (ou la décocher). Pour choisir un par un, ouvre les détails plus bas.</div></div>' : '<div class="st-sug"><b>Rien d\'inutile repéré</b><div class="st-sub">Ton espace est propre.</div></div>')
    + '<div class="st-card"><b>Où est l\'espace</b>'
    + [['moodboard', 'Photos du moodboard', T.cat['Photos du moodboard'] || 0, D.fichiers.filter(f => f.b === 'moodboard').length + ' fichiers'],
       ['marketing', 'Photos du marketing', T.cat['Photos du marketing'] || 0, D.fichiers.filter(f => f.b === 'marketing').length + ' fichiers'],
       ['preuves', 'Preuves de paiement', T.cat['Preuves de paiement'] || 0, D.fichiers.filter(f => f.b === 'preuves-paiement').length + ' fichier(s)'],
       ['sauvegardes', 'Sauvegardes', D.sauv.reduce((s, x) => s + (Number(x.size) || 0), 0), D.sauv.length + ' sauvegardes'],
       ['donnees', 'Données par catégorie', T.base - D.sauv.reduce((s, x) => s + (Number(x.size) || 0), 0), 'notes, clients, argent...'],
       ['telephone', 'Sur ce téléphone', D.tel.usage || 0, 'cache et réglages locaux']
      ].map(a => '<div class="st-row" data-vue="' + a[0] + '"><div class="n"><b>' + a[1] + '</b><small>' + a[3] + '</small></div><span class="s">' + taille(a[2]) + '</span>' + ic('chev', 14) + '</div>').join('') + '</div>'
    + '<button class="st-btn2 st-maj">Actualiser l\'analyse</button>';
}
function vueFichiers(bucket, titre, note){
  const l = D.fichiers.filter(f => f.b === bucket).sort((a, b) => (etatFichier(a).util - etatFichier(b).util) || (b.octets - a.octets));
  return '<button class="st-back">Retour</button><h4 style="margin:0 0 4px">' + titre + '</h4><div class="st-sub" style="margin-bottom:8px">' + note + '</div>'
    + (l.length ? '<div class="st-card" style="padding:4px 14px">' + l.map(ligneFichier).join('') + '</div>' : '<div class="st-sub">Aucun fichier.</div>');
}
function vueSauvegardes(){
  return '<button class="st-back">Retour</button><h4 style="margin:0 0 4px">Sauvegardes en ligne</h4><div class="st-sub" style="margin-bottom:8px">Les ' + GARDER_SAUVEGARDES + ' plus récentes sont gardées : tu ne peux pas les cocher.</div>'
    + '<div class="st-card" style="padding:4px 14px">' + D.sauv.map((s, i) => { const k = 'sauv|' + s.id; return '<div class="st-row" data-k="' + k + '"><div class="n"><b>' + E(s.label || 'Sauvegarde') + '</b><small>' + E(jour(s.created_at)) + (i < GARDER_SAUVEGARDES ? ' · gardée' : '') + '</small></div><span class="s">' + taille(Number(s.size) || 0) + '</span>' + (i < GARDER_SAUVEGARDES ? '' : '<input type="checkbox" class="st-ck" ' + (SEL.has(k) ? 'checked' : '') + ' aria-label="Choisir">') + '</div>'; }).join('') + '</div>';
}
function vueDonnees(){
  const vus = new Set();
  const g = GROUPES.filter(x => x[0] !== 'Sauvegardes automatiques').map(x => { x[1].forEach(t => vus.add(t)); return [x[0], D.tables.filter(t => x[1].indexOf(t.t) >= 0)]; });
  const autres = D.tables.filter(t => !vus.has(t.t) && t.t !== 'app_backups');
  if(autres.length) g.push(['Autres', autres]);
  return '<button class="st-back">Retour</button><h4 style="margin:0 0 4px">Données par catégorie</h4><div class="st-sub" style="margin-bottom:8px">Pour retirer une note, un client ou une séance, supprime-le depuis son écran : la corbeille le garde 30 jours.</div>'
    + g.filter(x => x[1].length).map(x => { const tot = x[1].reduce((s, t) => s + t.octets, 0); return '<div class="st-card"><div class="st-row" style="border:0;cursor:default"><div class="n"><b>' + x[0] + '</b></div><span class="s">' + taille(tot) + '</span></div>'
      + x[1].sort((a, b) => b.octets - a.octets).map(t => '<div class="st-row" style="cursor:default;min-height:40px"><div class="n"><small>' + E(t.t.replace(/_/g, ' ')) + ' · ' + t.n + ' ligne' + (t.n > 1 ? 's' : '') + '</small></div><span class="st-sub">' + taille(t.octets) + '</span></div>').join('') + '</div>'; }).join('');
}
function vueTelephone(){
  const k = 'cache';
  return '<button class="st-back">Retour</button><h4 style="margin:0 0 4px">Sur ce téléphone</h4><div class="st-sub" style="margin-bottom:8px">Ce que l\'app garde sur cet appareil. Vider le cache est sans danger : tes données sont dans ton compte.</div>'
    + '<div class="st-card"><div class="st-row" style="cursor:default"><div class="n"><b>Cache et données de l\'app</b><small>Copies pour aller plus vite, photos déjà vues</small></div><span class="s">' + taille(D.tel.usage || 0) + '</span></div>'
    + '<div class="st-row" style="cursor:default"><div class="n"><b>Réglages et brouillons locaux</b><small>Gardés sur ce téléphone (non touchés)</small></div><span class="s">' + taille(D.tel.local || 0) + '</span></div>'
    + (D.tel.caches ? '<div class="st-row" data-k="cache"><div class="n"><b>Vider le cache de l\'app</b><small>Ne touche ni tes données ni tes réglages</small></div><input type="checkbox" class="st-ck" ' + (SEL.has(k) ? 'checked' : '') + ' aria-label="Choisir"></div>' : '') + '</div>';
}
function rendre(){
  const el = document.getElementById('stCorps'); if(!el) return;
  let h = '';
  if(!D) h = '<div class="ag-empty">Analyse en cours...</div>';
  else if(VUE === 'moodboard') h = vueFichiers('moodboard', 'Photos du moodboard', 'Les images de tes moodboards et celles envoyées par tes clients. Les photos inutilisées sont en haut.');
  else if(VUE === 'marketing') h = vueFichiers('marketing', 'Photos du marketing', 'Les photos de ta bibliothèque marketing et de ta marque.');
  else if(VUE === 'preuves') h = vueFichiers('preuves-paiement', 'Preuves de paiement', 'Envoyées par tes clients. Elles sont gardées : ce sont des preuves.');
  else if(VUE === 'sauvegardes') h = vueSauvegardes();
  else if(VUE === 'donnees') h = vueDonnees();
  else if(VUE === 'telephone') h = vueTelephone();
  else h = vueResume();
  const sc = el.closest('.modal'), top = sc ? sc.scrollTop : 0;
  el.innerHTML = CSS + '<h3 style="margin:0 0 10px">Stockage</h3>' + h + entetePied();
  if(sc) sc.scrollTop = top;
}

// ---------- Libérer ----------
async function liberer(){
  if(!SEL.size) return;
  const octets = octetsSelection();
  const ok = typeof agConfirm === 'function' ? await agConfirm('Supprimer ' + SEL.size + ' élément' + (SEL.size > 1 ? 's' : '') + (octets ? ' et libérer ' + taille(octets) : '') + ' ? Cette action ne peut pas être annulée.') : window.confirm('Supprimer la sélection ?');
  if(!ok) return;
  const fich = {}, sauv = [], corb = []; let cache = false;
  SEL.forEach(k => { const p = k.split('|'); if(p[0] === 'fichier') (fich[p[1]] = fich[p[1]] || []).push(p.slice(2).join('|')); else if(p[0] === 'sauv') sauv.push(Number(p[1])); else if(p[0] === 'corb') corb.push(Number(p[1])); else if(p[0] === 'cache') cache = true; });
  let echecs = 0, fait = 0;
  try {
    for(const b of Object.keys(fich)){
      if(b === 'preuves-paiement') continue;
      const noms = fich[b], r = await sb.storage.from(b).remove(noms);
      if(r.error){ echecs += noms.length; continue; }
      fait += (r.data || []).length;
      if(b === 'moodboard') await sb.from('mood_images').delete().in('path', noms);
      if(b === 'marketing') await sb.from('mk_media').delete().in('path', noms);
    }
    if(sauv.length){ const r = await sb.from('app_backups').delete().in('id', sauv); if(r.error) echecs += sauv.length; else fait += sauv.length; }
    if(corb.length){ const r = await sb.from('corbeille').delete().in('id', corb); if(r.error) echecs += corb.length; else fait += corb.length; }
    if(cache){ try { const ks = await caches.keys(); await Promise.all(ks.map(k => caches.delete(k))); fait++; } catch(e){ echecs++; } }
  } catch(e){ console.warn('stockage', e); echecs++; }
  SEL = new Set();
  if(typeof agToast === 'function') agToast(echecs ? fait + ' supprimé' + (fait > 1 ? 's' : '') + ', ' + echecs + ' impossible' + (echecs > 1 ? 's' : '') : 'Espace libéré : ' + taille(octets));
  await recharger();
}
async function recharger(){
  try { D = await analyser(); } catch(e){ console.warn('stockage', e); const el = document.getElementById('stCorps'); if(el) el.innerHTML = '<div class="ag-empty">Impossible de lire ton stockage pour le moment. Réessaie.</div>'; return; }
  rendre();
}
function clesSuggestion(k){
  if(k === 'sauv') return sauvegardesInutiles().map(s => 'sauv|' + s.id);
  if(k === 'fich') return fichiersInutiles().map(cleF);
  if(k === 'corb') return D.corb.map(c => 'corb|' + c.id);
  if(k === 'cache') return ['cache'];
  return [];
}
const suggestionCochee = k => { const l = clesSuggestion(k); return l.length > 0 && l.every(x => SEL.has(x)); };
function suggestion(k){
  const l = clesSuggestion(k), tout = suggestionCochee(k);
  l.forEach(x => tout ? SEL.delete(x) : SEL.add(x));
}
function clic(ev){
  const t = ev.target;
  if(t.closest('.st-liberer')) return liberer();
  if(t.closest('.st-maj')){ D = null; rendre(); return recharger(); }
  if(t.closest('.st-back')){ VUE = 'resume'; return rendre(); }
  const sg = t.closest('[data-sug]'); if(sg){ const k = sg.dataset.sug; suggestion(k); return rendre(); }
  const v = t.closest('[data-vue]'); if(v){ VUE = v.dataset.vue; return rendre(); }
  const row = t.closest('[data-k]');
  if(row){ const k = row.dataset.k; const ck = row.querySelector('.st-ck'); if(!ck) return; if(t !== ck) ck.checked = !ck.checked; if(ck.checked) SEL.add(k); else SEL.delete(k); return rendre(); }
}
function ouvrir(){
  if(typeof agSheet !== 'function' || typeof sb === 'undefined') return;
  D = null; SEL = new Set(); VUE = 'resume';
  const bg = agSheet('agStock', '<div id="stCorps"></div>');
  bg.addEventListener('click', clic);
  rendre(); recharger();
}
window.agStockage = { ouvrir, taille, analyse: () => D, selection: () => SEL, _octets: octetsSelection };
})();
