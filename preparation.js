// ============================================================
// PREPARATION.JS - CHECKLIST : voyage, événement, fête, séance (thèmes, kits rangés, kits temporaires)
// ------------------------------------------------------------
// - Une liste par préparation : chaque chose avec sa quantité, cochée
//   quand elle est prise. Score (ce qui est pris) et conseils.
// - Modèles tout prêts (voyage, séance, événement), liste proposée par
//   l'IA, et MES KITS : un ensemble réutilisable (ex : "Mini PC" avec
//   son chargeur, sa souris, son câble HDMI...). Un kit s'ajoute en un
//   geste et peut prendre les objets de "Mon matériel".
// - Rappels sur le téléphone : 4, 3, 2 jours avant, la veille, le jour J
//   (table reminders, envoyés même app fermée).
// - "As-tu pris ?" : on passe les choses une par une.
// - Après : petit bilan (oublis, choses inutiles) pour faire mieux.
// - Carte sur l'Accueil quand une préparation arrive (4 jours).
// Tables : preparations, kits. Page : Idées > Préparer.
// ============================================================
(function(){
'use strict';
if(typeof agSheet !== 'function' || typeof AG_GROUPS === 'undefined') return;
const E = s => agEsc(String(s == null ? '' : s));
const PR = { preps: [], kits: [], charge: false, onglet: 'avenir' };
window.PR = PR;
const nd = s => String(s || '').replace(/[–—]/g, '-');
const pad = n => String(n).padStart(2, '0');
const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const auj = () => typeof todayStr === 'function' ? todayStr() : ymd(new Date());
const jours = iso => iso ? Math.round((new Date(iso + 'T12:00:00') - new Date(auj() + 'T12:00:00')) / 864e5) : null;
const dateFr = (iso, long) => iso ? new Date(iso + 'T12:00:00').toLocaleDateString('fr-FR', long ? { weekday: 'long', day: 'numeric', month: 'long' } : { day: 'numeric', month: 'short' }) : '';
const quand = j => j == null ? 'sans date' : j === 0 ? "aujourd'hui" : j === 1 ? 'demain' : j === -1 ? 'hier' : j > 0 ? `dans ${j} jours` : `il y a ${-j} jours`;
const uid = () => Math.random().toString(36).slice(2, 9);

const PR_TYPES = { voyage: 'Voyage', evenement: 'Événement', seance: 'Séance photo', autre: 'Autre' };
const PR_TYPE_IC = { voyage: 'link', evenement: 'star', seance: 'camera', autre: 'note' };
const PR_MODELES = {
  voyage: [['Pièce d\'identité', 1], ['Argent liquide', 1], ['Téléphone et chargeur', 1], ['Batterie externe', 1], ['Tenues (une par jour)', 3], ['Sous-vêtements', 3], ['Brosse à dents et dentifrice', 1], ['Savon et serviette', 1], ['Médicaments habituels', 1], ['Ticket de car ou de transport', 1]],
  seance: [['Boîtier photo', 1], ['Objectifs', 2], ['Batteries chargées', 2], ['Cartes mémoire vides', 2], ['Flash et piles', 1], ['Réflecteur', 1], ['Trépied', 1], ['Chiffon pour nettoyer', 1], ['Moodboard du client', 1]],
  evenement: [['Boîtier photo', 1], ['Objectifs', 2], ['Batteries chargées', 4], ['Cartes mémoire vides', 4], ['Flash et piles de rechange', 1], ['Programme de l\'événement', 1], ['Numéro du client', 1], ['Eau et en-cas', 1], ['Tenue correcte', 1], ['PC ou disque pour décharger', 1]],
  autre: []
};

// ---------- Chargement ----------
async function prCharger(){
  if(typeof sb === 'undefined') return;
  try {
    const [p, k] = await Promise.all([sb.from('preparations').select('*').order('date_evt', { ascending: true }), sb.from('kits').select('*').order('nom', { ascending: true })]);
    if(p && !p.error) PR.preps = (p.data || []).map(prNorm);
    if(k && !k.error) PR.kits = (k.data || []).map(x => ({ ...x, items: prArr(x.items) }));
  } catch(e){ console.warn('preparations', e); }
  await prModelesCharger();
  PR.charge = true;
  prNettoyer().then(() => { prMajAccueil(); const pg = document.getElementById('page-prep'); if(pg && pg.classList.contains('active') && document.getElementById('prBody')) prRender(); });
}
window.prCharger = prCharger;
function prArr(v){ if(Array.isArray(v)) return v; if(typeof v === 'string'){ try { const x = JSON.parse(v); return Array.isArray(x) ? x : []; } catch(e){} } return []; }
function prNorm(p){ return { ...p, items: prArr(p.items), rappels: prArr(p.rappels), bilan: p.bilan && typeof p.bilan === 'object' ? p.bilan : null, suivi: p.suivi && typeof p.suivi === 'object' ? p.suivi : {} }; }
function prGet(id){ return PR.preps.find(x => x.id === id); }
async function prMaj(p, data){
  const r = await dbUpdate('preparations', p.id, { ...data, updated_at: new Date().toISOString() });
  if(!r) return null;
  const n = prNorm(r), i = PR.preps.findIndex(x => x.id === p.id);
  if(i >= 0) PR.preps[i] = n;
  return n;
}
// Les cases cochées partent en ligne par petits paquets (pas à chaque toucher)
let prTimer = null;
function prSauverItems(p){
  clearTimeout(prTimer);
  prTimer = setTimeout(async () => {
    const cur = prGet(p.id) || p; // la version à l'écran : on ne la remplace pas, pour ne perdre aucune case cochée entre-temps
    const r = await dbUpdate('preparations', cur.id, { items: cur.items, updated_at: new Date().toISOString() });
    if(r){ prMajAccueil(); const pg = document.getElementById('page-prep'); if(pg && pg.classList.contains('active') && document.getElementById('prBody')) prRender(); }
  }, 600);
}

// ---------- Score et conseils ----------
function prScore(p){
  const L = p.items.filter(i => !i.inutile), pris = L.filter(i => i.pris).length;
  return { total: L.length, pris, reste: L.filter(i => !i.pris), pct: L.length ? Math.round(pris / L.length * 100) : 0 };
}
window.prScore = prScore;
function prConseils(p){
  const S = prScore(p), j = jours(p.date_evt), out = [];
  if(!S.total) return ['Ajoute ce que tu dois emporter : un modèle, un kit, ou la liste de l\'IA.'];
  if(S.pct === 100) return ['Tout est pris. ' + (p.type === 'voyage' ? 'Bon voyage !' : 'Bonne séance !')];
  const noms = S.reste.map(i => i.nom.toLowerCase());
  const a = re => S.reste.filter(i => re.test(i.nom.toLowerCase())).map(i => i.nom);
  const charger = a(/batter|charg|power|piles?\b/);
  const argent = a(/argent|liquide|espèce|wave|ticket/);
  const linge = a(/tenue|vêtement|\bhabits?\b|linge|chemise|robe/);
  const carte = a(/carte mémoire|carte sd|disque/);
  if(charger.length) out.push(`Mets à charger la veille : ${charger.join(', ')}.`);
  if(carte.length) out.push(`Vide et formate avant de partir : ${carte.join(', ')}.`);
  if(argent.length && j != null && j >= 1) out.push(`Prévois avant le jour J : ${argent.join(', ')}.`);
  if(linge.length && j != null && j >= 2) out.push(`Lave et repasse dès maintenant : ${linge.join(', ')}.`);
  if(j != null && j <= 1 && S.reste.length) out.push(`${j <= 0 ? 'C\'est aujourd\'hui' : 'C\'est demain'} : il reste ${S.reste.length} chose${S.reste.length > 1 ? 's' : ''} à prendre (${noms.slice(0, 5).join(', ')}${noms.length > 5 ? '...' : ''}).`);
  else if(j != null && j >= 3 && S.pct < 30) out.push('Commence tôt : prépare un peu chaque jour, et pose tout au même endroit.');
  if(!out.length) out.push(`Encore ${S.reste.length} chose${S.reste.length > 1 ? 's' : ''} à prendre.`);
  return out;
}
function prNiveau(pct){ return pct === 100 ? 'pret' : pct >= 75 ? 'presque' : pct >= 40 ? 'moitie' : 'debut'; }
const PR_NIV = { pret: 'Tout est prêt', presque: 'Presque prêt', moitie: 'À moitié prêt', debut: 'À préparer' };

// ---------- La page Studio > Checklists (dans « Gestion globale Henzo Studio ») ----------
(function prPage(){
  if(!AG_GROUPS.studio.tabs.includes('prep')) AG_GROUPS.studio.tabs.push('prep');
  AG_TAB_LABELS.prep = 'Checklist'; AG_TITLES.prep = 'Checklist'; if(typeof AG_TAB_ICONS !== 'undefined') AG_TAB_ICONS.prep = 'check';
  if(!document.getElementById('page-prep')){
    const ref = document.getElementById('page-notes'); const d = document.createElement('div');
    d.className = 'page'; d.id = 'page-prep'; d.innerHTML = '<div class="container"><div id="prBody"></div></div>';
    if(ref) ref.parentNode.insertBefore(d, ref.nextSibling); else document.body.appendChild(d);
  }
  // menus déjà construits : on les refait avec le nouvel onglet
  try { const s = document.getElementById('agSide'); if(s && typeof agBuildSide === 'function'){ s.remove(); agBuildSide(); } } catch(e){}
  try { const sec = document.querySelector('.side-drawer .drawer-section[data-ag-done]'); if(sec && typeof agFixDrawer === 'function'){ delete sec.dataset.agDone; agFixDrawer(); } } catch(e){}
})();
const showPr = showTab;
showTab = function(name){
  const r = showPr.apply(this, arguments);
  if(name === 'prep'){ try { if(typeof agSegBar === 'function') agSegBar('prep'); } catch(e){} prRender(); }
  return r;
};
window.prRender = async function(){
  const el = document.getElementById('prBody'); if(!el) return;
  if(!PR.charge){ el.innerHTML = '<div class="ag-empty">Chargement...</div>'; await prCharger(); }
  const t = auj();
  const avenir = PR.preps.filter(p => p.statut !== 'finie' && (!p.date_evt || p.date_evt >= t)).sort((a, b) => String(a.date_evt || '9').localeCompare(String(b.date_evt || '9')));
  const passees = PR.preps.filter(p => !avenir.includes(p)).sort((a, b) => String(b.date_evt || '').localeCompare(String(a.date_evt || '')));
  const L = PR.onglet === 'passees' ? passees : avenir;
  el.innerHTML = `<div class="pr-top">
      <button class="ck-big ok" style="margin:0" onclick="prNouvelle()">+ Nouvelle checklist</button>
      <button class="btn-ghost" onclick="prKits()">${agIcon('briefcase', 16)} Mes kits (${PR.kits.length})</button>
      <button class="btn-ghost" onclick="prModeles()">${agIcon('note', 16)} Mes modèles</button>
    </div>
    <div class="ag-pills"><button type="button" class="${PR.onglet !== 'passees' ? 'on' : ''}" onclick="PR.onglet='avenir';prRender()">À venir (${avenir.length})</button><button type="button" class="${PR.onglet === 'passees' ? 'on' : ''}" onclick="PR.onglet='passees';prRender()">Passées (${passees.length})</button></div>
    <div class="pr-list">${L.length ? L.map(prCarte).join('') : `<div class="ag-empty">${PR.onglet === 'passees' ? 'Aucune checklist passée.' : 'Rien à préparer pour l\'instant. Un voyage, un mariage, une séance en extérieur ? Crée ta liste.'}</div>`}</div>`;
};
function prCarte(p){
  const S = prScore(p), j = jours(p.date_evt), niv = prNiveau(S.pct);
  const th = p.notes && p.notes.length < 60 ? p.notes : (PR_TYPES[p.type] || '');
  return `<div class="pr-card ck-card" onclick="prVoir(${p.id})"><div class="ck-ring sm ${niv}" style="--p:${S.pct}"><b>${S.pct}%</b></div>
    <div class="d"><b>${E(p.titre)}</b><span>${E(th)}${p.date_evt ? ' · ' + dateFr(p.date_evt, true) + ' (' + quand(j) + ')' : ''}${p.lieu ? ' · ' + E(p.lieu) : ''}</span>
    <small>${S.pris}/${S.total} pris${S.pct === 100 && S.total ? ' · Prêt' : ''}${p.bilan ? ' · bilan fait' : ''}${prSv(p).retour_at ? ' · retour fait' : prSv(p).fin_at ? ' · retour à vérifier' : ''}</small></div>${agIcon('chev', 16)}</div>`;
}


// ---------- Thèmes : on donne un thème (baptême, anniversaire...), la liste s'adapte ----------
// [catégorie, [[chose, quantité, temporaire?]]] : « temporaire » = à acheter ou préparer juste pour cet événement (disparaît après).
const PR_THEMES = [
  { k: 'bapteme', nom: 'Baptême', type: 'evenement', re: /bapt[eê]me|communion|confirmation|pr[eé]sentation d.enfant/i, cats: [
    ['Tenues', [['Tenue du baptisé (ou du bébé)', 1], ['Ma tenue', 1], ['Chaussures', 1], ['Tenue de rechange', 1]]],
    ['Cérémonie', [['Bougie ou cierge', 1, 1], ['Livret de messe ou de cérémonie', 1], ['Offrande ou enveloppe', 1, 1], ['Cadeau pour le baptisé', 1, 1]]],
    ['Fête', [['Gâteau', 1, 1], ['Boissons', 1, 1], ['Plats et nourriture', 1, 1], ['Assiettes, verres et couverts', 1, 1], ['Décoration', 1, 1], ['Musique et enceinte', 1]]],
    ['Photo et vidéo', [['Boîtier photo', 1], ['Objectifs', 2], ['Batteries chargées', 3], ['Cartes mémoire vides', 3], ['Flash et piles', 1]]],
    ['Pratique', [['Pièce d\'identité', 1], ['Argent liquide', 1], ['Téléphone et chargeur', 1], ['Médicaments habituels', 1]]] ] },
  { k: 'anniversaire', nom: 'Anniversaire', type: 'evenement', re: /anniversaire|birthday|\banniv\b/i, cats: [
    ['Fête', [['Gâteau', 1, 1], ['Bougies et briquet', 1, 1], ['Boissons', 1, 1], ['Nourriture et snacks', 1, 1], ['Assiettes, verres et couverts', 1, 1], ['Ballons et décoration', 1, 1]]],
    ['Cadeau', [['Cadeau', 1, 1], ['Carte de vœux', 1, 1], ['Papier cadeau', 1, 1]]],
    ['Animation', [['Musique et enceinte', 1], ['Jeux ou animations', 1, 1], ['Appareil photo ou téléphone chargé', 1]]],
    ['Ma tenue', [['Tenue', 1], ['Chaussures', 1]]] ] },
  { k: 'fete', nom: 'Fête / soirée', type: 'evenement', re: /f[eê]te|soir[eé]e|r[eé]ception|party|repas|d[eé]jeuner|d[iî]ner|cocktail|retrouvailles/i, cats: [
    ['Nourriture et boissons', [['Boissons', 1, 1], ['Plats ou nourriture', 1, 1], ['Glaçons', 1, 1], ['Assiettes, verres et couverts', 1, 1], ['Serviettes et sacs poubelle', 1, 1]]],
    ['Ambiance', [['Musique et enceinte', 1], ['Décoration', 1, 1], ['Éclairage', 1], ['Rallonge électrique', 1]]],
    ['Moi', [['Tenue', 1], ['Chaussures', 1], ['Téléphone et chargeur', 1], ['Argent liquide', 1]]] ] },
  { k: 'mariage', nom: 'Mariage', type: 'evenement', re: /mariage|noces|fian[cç]ailles|dot\b/i, cats: [
    ['Tenues', [['Ma tenue', 1], ['Chaussures', 1], ['Accessoires', 1], ['Tenue de rechange', 1]]],
    ['Cérémonie', [['Enveloppe ou cadeau', 1, 1], ['Pièces d\'identité', 1], ['Programme de la journée', 1]]],
    ['Photo et vidéo', [['Boîtier photo', 1], ['Objectifs', 2], ['Batteries chargées', 4], ['Cartes mémoire vides', 4], ['Flash et piles', 1], ['Trépied', 1], ['Micro ou enregistreur', 1]]],
    ['Pratique', [['Eau et collation', 1, 1], ['Argent liquide', 1], ['Téléphone et chargeur', 1], ['Batterie externe', 1]]] ] },
  { k: 'deplacement', nom: 'Déplacement', type: 'autre', re: /d[eé]placement|trajet|sortie|journ[eé]e|rendez-vous|rdv|route/i, cats: [
    ['Papiers et argent', [['Pièce d\'identité', 1], ['Argent liquide', 1], ['Ticket de transport', 1, 1]]],
    ['Téléphone', [['Téléphone chargé', 1], ['Chargeur', 1], ['Batterie externe', 1]]],
    ['Pour la route', [['Eau', 1, 1], ['Collation', 1, 1], ['Parapluie ou chapeau', 1]]] ] },
  { k: 'voyage', nom: 'Voyage', type: 'voyage', re: /voyage|vacances|s[eé]jour|abidjan|vol\b|avion|train|retour/i, modele: 'voyage' },
  { k: 'seance', nom: 'Séance photo', type: 'seance', re: /s[eé]ance|shooting|portrait|studio|reportage|photo/i, modele: 'seance' }
];
function prThemeDe(texte){
  const t = String(texte || ''); if(!t.trim()) return null;
  return PR_THEMES.find(x => x.re.test(t)) || null;
}
// Les éléments d'un thème (avec leurs catégories) prêts à mettre dans une liste
// Le modèle d'origine d'un thème, sous forme de liste à plat
function prModeleBase(th){
  const out = [];
  if(th.cats) th.cats.forEach(([cat, L]) => L.forEach(([nom, qte, temp]) => out.push({ cat, nom, qte: qte || 1, ...(temp ? { temp: true } : {}) })));
  else if(th.modele) (PR_MODELES[th.modele] || []).forEach(([nom, qte]) => out.push({ cat: 'Essentiel', nom, qte: qte || 1 }));
  return out;
}
// Ton modèle (si tu l'as modifié) ou le modèle d'origine
PR.modeles = {};
const prModeleListe = th => Array.isArray(PR.modeles[th.k]) ? PR.modeles[th.k] : prModeleBase(th);
function prItemsTheme(th){
  return prModeleListe(th).map(x => ({ id: uid(), nom: x.nom, qte: Number(x.qte) || 1, pris: false, cat: x.cat || 'Essentiel', ...(x.temp ? { temp: true } : {}) }));
}
// L'IA propose toute une liste pour un thème inconnu
async function prGenererIA(o){
  if(typeof mkAI !== 'function') throw new Error('l\'assistant IA n\'est pas disponible');
  const sys = 'Tu aides Henzo, photographe et vidéaste à Bouaké (Côte d\'Ivoire), à préparer ses événements et déplacements. Français simple, tirets simples. Listes concrètes, adaptées au contexte local (chaleur, coupures de courant possibles, argent liquide).';
  const q = `Crée une checklist pour : "${o.theme || o.titre}" (${o.titre}).${o.date ? ' Date : ' + o.date + '.' : ''}${o.lieu ? ' Lieu : ' + o.lieu + '.' : ''}
Réponds UNIQUEMENT en JSON : {"categories":[{"nom":"","items":[{"nom":"","qte":1,"temporaire":false}]}]} avec 4 à 6 catégories et 3 à 7 choses par catégorie. "temporaire" = true pour ce qui s'achète ou se prépare juste pour cet événement (gâteau, cadeau, boissons, courses...).`;
  const r = await mkAI({ system: sys, messages: [{ role: 'user', text: q }], maxTokens: 1500 });
  const j = mkJson(r.text), out = [];
  (j.categories || []).slice(0, 8).forEach(c => (c.items || []).slice(0, 10).forEach(x => { if(x && x.nom) out.push({ id: uid(), nom: nd(x.nom), qte: Math.max(1, Math.round(Number(x.qte) || 1)), pris: false, cat: nd(c.nom || 'Proposé par l\'IA'), ...(x.temporaire ? { temp: true } : {}) }); }));
  if(!out.length) throw new Error('liste vide');
  return out;
}

// ---------- Nouvelle checklist ----------
window.prNouvelle = function(o){
  o = o || {}; PR.nMode = '';
  if(!PR.charge) prCharger();
  const sh = (typeof shoots !== 'undefined' ? shoots : []).filter(s => s.status !== 'annule' && s.date && String(s.date).slice(0, 10) >= auj()).sort((a, b) => String(a.date).localeCompare(String(b.date))).slice(0, 15);
  const nomCl = s => { const c = s.client_id && typeof clients !== 'undefined' ? clients.find(x => x.id === s.client_id) : null; return (c ? c.name : 'Séance') + (s.type ? ' · ' + s.type : ''); };
  agSheet('prNew', `<h3>Nouvelle checklist</h3>
    <label for="prNTheme">C'est pour quoi ? (le thème)</label>
    <input id="prNTheme" list="prThemes" value="${E(o.theme || '')}" placeholder="Ex : baptême, anniversaire, voyage, mariage..." oninput="prThemeMaj()" autocomplete="off">
    <datalist id="prThemes">${PR_THEMES.map(t => `<option value="${E(t.nom)}">`).join('')}</datalist>
    <div id="prNDetect" class="ck-detect"></div>
    <label for="prNTitre">Nom de la checklist</label><input id="prNTitre" class="ttl-in" value="${E(o.titre || '')}" placeholder="Ex : Baptême de mon neveu, Voyage à Abidjan" oninput="prThemeMaj()">${prCasseBtns('prNTitre')}
    <div class="pr-2"><div><label for="prNDate">Date</label><input id="prNDate" type="date" value="${E(o.date || '')}"></div><div><label for="prNHeure">Heure de départ</label><input id="prNHeure" type="time" value="${E(o.heure || '')}"></div></div>
    <label for="prNFin">Heure de fin prévue (facultatif)</label><input id="prNFin" type="time" value="${E(o.heure_fin || '')}">
    <label for="prNLieu">Lieu (facultatif)</label><input id="prNLieu" value="${E(o.lieu || '')}" placeholder="Ex : Abidjan, Cocody">
    ${sh.length ? `<label for="prNShoot">Liée à une séance (facultatif)</label><select id="prNShoot"><option value="">Aucune</option>${sh.map(s => `<option value="${s.id}" ${o.shoot_id === s.id ? 'selected' : ''}>${E(dateFr(String(s.date).slice(0, 10)))} · ${E(nomCl(s))}</option>`).join('')}</select>` : ''}
    ${PR.kits.length ? `<div class="ag-hint" style="margin:10px 0 4px">Ajouter mes kits :</div><div class="ag-pills pr-kpick" id="prNKits">${PR.kits.map(k => `<button type="button" data-id="${k.id}" onclick="this.classList.toggle('on')">${E(k.nom)}${k.lieu ? ' · ' + E(k.lieu) : ''} <small>${k.items.length}</small></button>`).join('')}</div>` : ''}
    <button class="btn-primary ck-big ok" id="prNBtn" style="margin-top:14px" onclick="prCreer()">Créer la checklist</button>`);
  prThemeMaj();
};
// Le thème tapé est reconnu : on propose le modèle ; sinon l'IA peut créer la liste
window.prThemeMaj = function(){
  const box = document.getElementById('prNDetect'); if(!box) return;
  const th = prThemeDe((document.getElementById('prNTheme') || {}).value) || prThemeDe((document.getElementById('prNTitre') || {}).value);
  const txt = ((document.getElementById('prNTheme') || {}).value || '').trim();
  const nb = th ? prItemsTheme(th).length : 0;
  const m = PR.nMode || (!th && !txt ? 'vide' : '');
  const carte = (v, titre, sub, ic) => `<label class="nm-card ${m === v ? 'on' : ''}"><input type="radio" name="prNMode" value="${v}" ${m === v ? 'checked' : ''} onchange="prNModeSet('${v}')"><span class="nm-ic">${agIcon(ic, 22)}</span><span class="nm-t"><b>${titre}</b><small>${sub}</small></span><span class="nm-ck">${agIcon('check', 18)}</span></label>`;
  box.innerHTML = `<div class="kd-sec" style="margin:14px 0 8px">Comment démarrer ?</div><div class="nm-grp">
    ${carte('vide', 'Checklist vide', 'Je n\'ai rien dedans : j\'ajoute moi-même mes éléments.', 'plus')}
    ${th ? carte('liste', `Avec les éléments proposés`, `${Array.isArray(PR.modeles[th.k]) ? 'Ton modèle' : 'Le modèle'} « ${E(th.nom)} » : ${nb} choses déjà dedans. Tu modifies tout ensuite.`, 'note')
        : txt ? carte('liste', 'Liste proposée par l\'IA', `Pas de modèle pour « ${E(txt)} » : l'IA crée une liste (il faut internet). Tu modifies tout ensuite.`, 'sparkles') : ''}
  </div>${th ? `<button type="button" class="ck-link" style="margin:6px 0 0;padding:6px" onclick="prModeleEdit('${th.k}')">Modifier ce modèle (ma liste de base)</button>` : ''}
  ${!m ? '<div class="kd-note">Choisis comment démarrer pour créer la checklist.</div>' : ''}`;
};
window.prNModeSet = function(v){ PR.nMode = v; prThemeMaj(); };
window.prCreer = async function(){
  const theme = nd(document.getElementById('prNTheme').value.trim());
  const titre = nd(document.getElementById('prNTitre').value.trim()) || (theme ? theme.charAt(0).toUpperCase() + theme.slice(1) : '');
  if(!titre){ agAlert('Donne un thème ou un nom à ta checklist.'); return; }
  const th = prThemeDe(theme) || prThemeDe(titre);
  const lieuV = nd(document.getElementById('prNLieu').value.trim()), dateV = document.getElementById('prNDate').value || '';
  const b = document.getElementById('prNBtn'); if(b){ b.disabled = true; }
  let items = [], iaMsg = '';
  const mode = PR.nMode || (!th && !theme ? 'vide' : '');
  if(!mode){ agToast('Choisis : checklist vide ou avec les éléments proposés', 'info'); if(b) b.disabled = false; const bx = document.getElementById('prNDetect'); if(bx) bx.scrollIntoView({ block: 'center', behavior: 'smooth' }); return; }
  if(th && mode === 'liste') items = prItemsTheme(th);
  if(!th && theme && mode === 'liste'){
    if(b) b.textContent = 'L\'IA prépare ta liste...';
    try { items = await prGenererIA({ theme, titre, lieu: lieuV, date: dateV }); } catch(e){ iaMsg = 'L\'IA n\'a pas pu créer la liste (' + (e.message || e) + '). Ta checklist est créée vide.'; }
  }
  const kitsChoisis = [];
  document.querySelectorAll('#prNKits button.on').forEach(bt => { const k = PR.kits.find(x => x.id === Number(bt.dataset.id)); if(k){ kitsChoisis.push(k); prItemsDuKit(k).forEach(i => items.push(i)); } });
  const data = { titre, type: th ? th.type : 'autre', notes: theme || null, date_evt: dateV || null, heure: document.getElementById('prNHeure').value || null, lieu: lieuV || null, shoot_id: Number((document.getElementById('prNShoot') || {}).value) || null, items, rappels: [], statut: 'prevue', suivi: (document.getElementById('prNFin') || {}).value ? { heure_fin: document.getElementById('prNFin').value } : {} };
  const r = await dbInsert('preparations', data);
  if(b){ b.disabled = false; b.textContent = 'Créer la checklist'; }
  if(!r) return;
  const p = prNorm(r); PR.preps.push(p);
  kitsChoisis.forEach(k => prVusNote(p, k));
  agCloseSheet('prNew');
  prRender(); prMajAccueil();
  prVoir(p.id);
  if(p.date_evt) prPlanJour(p);
  if(iaMsg) agToast(iaMsg);
  if(p.date_evt && jours(p.date_evt) >= 1) setTimeout(() => prRappels(p.id, true), 400);
};
// ---------- Checklist d'une séance : la VRAIE checklist, créée avec les infos de la séance ----------
window.prDeLaSeance = function(sid){ return PR.preps.find(p => Number(p.shoot_id) === Number(sid)); };
window.prDepuisSeance = async function(sid){
  const s = (typeof shoots !== 'undefined' ? shoots : []).find(x => x.id === sid); if(!s) return;
  if(!PR.charge) await prCharger();
  const ex = prDeLaSeance(sid); if(ex){ prVoir(ex.id); return; }
  if(PR.creation) return; PR.creation = true;
  try {
    const cl = s.client_id && typeof clients !== 'undefined' ? clients.find(x => x.id === s.client_id) : null;
    const d = s.date ? new Date(s.date) : null, okD = d && !isNaN(d);
    const heure = okD && (d.getHours() || d.getMinutes()) ? pad(d.getHours()) + ':' + pad(d.getMinutes()) : null;
    const th = PR_THEMES.find(x => x.k === 'seance');
    // Si l'ancienne petite checklist de cette séance avait déjà été utilisée, on reprend ses éléments (et ce qui était coché)
    const vieux = s.checklist && Array.isArray(s.checklist.items) ? s.checklist.items.filter(x => x && x.t) : [];
    const items = vieux.length ? vieux.map(x => ({ id: uid(), nom: nd(x.t), qte: 1, pris: !!x.done, cat: nd(x.c || 'Essentiel') })) : prItemsTheme(th);
    const titre = nd((cl ? cl.name : 'Séance') + (s.type ? ' · ' + s.type : ''));
    const data = { titre, type: 'seance', notes: s.type || 'Séance photo', date_evt: okD ? ymd(d) : null, heure, lieu: s.location ? nd(s.location) : null, shoot_id: s.id, items, rappels: [], statut: 'prevue', suivi: {} };
    const r = await dbInsert('preparations', data);
    if(!r) return;
    const p = prNorm(r); PR.preps.push(p);
    prRender(); prMajAccueil();
    prVoir(p.id);
    if(p.date_evt) prPlanJour(p);
    if(p.date_evt && jours(p.date_evt) >= 1) setTimeout(() => prRappels(p.id, true), 400);
    agToast('Checklist créée avec les infos de la séance');
  } finally { PR.creation = false; }
};
// Chaque chose d'un kit a un repère invisible : c'est ce qui permet de retrouver, dans une checklist, la même chose après une modification du kit
// Tous les éléments d'un kit, à tous les niveaux : un élément peut en contenir d'autres, sans limite (Mini PC > Sacoche > Disque dur > Câble)
const prTousNoeuds = items => { const out = []; const f = L => prArr(L).forEach(x => { if(x){ out.push(x); f(x.sous); } }); f(items); return out; };
window.prTousNoeuds = prTousNoeuds;
setTimeout(() => { Object.assign(window, { prNiv, prDesc, prNoeud, prLieuEff, prEmpTout, prItemsDuKit, prKArbre }); }, 0);
function prKitEnsureIds(k){
  let neuf = false;
  prTousNoeuds(k.items).forEach(t => { if(!t._k){ t._k = uid(); neuf = true; } prArr(t.comp).forEach(c => { if(!c._k){ c._k = uid(); neuf = true; } }); });
  if(neuf && k.id && !k._idSauve){ k._idSauve = true; try { dbUpdate('kits', k.id, { items: k.items }); } catch(e){} }
  return k;
}
function prItemsDuKit(k){
  prKitEnsureIds(k);
  const base = { pris: false, cat: k.nom, kit_id: k.id, ...(k.lieu ? { lieu: k.lieu } : {}) }, out = [];
  // Les compléments d'un élément (ex. le câble du disque dur) : une ligne collée juste dessous, à prendre avec lui
  const cmp = (src, tid, qt, lieuT) => prArr(src.comp).filter(c => c && c.nom).map(c => ({ id: uid(), nom: c.nom, qte: (Number(c.qte) || 1) * qt, ...(c.detail ? { detail: String(c.detail) } : {}), ...(c.photo ? { photo: c.photo } : {}), kref: c._k, comp_de: tid, ...base, ...((c.lieu || lieuT) ? { lieu: c.lieu || lieuT } : {}) }));
  // Un élément et, dessous, tout ce qu'il contient (sans limite de niveaux). La quantité se multiplie en descendant.
  const noeud = (x, qPar, lieuP, parentSid) => {
    const q = (Number(x.qte) || 1) * qPar, det = x.detail ? String(x.detail) : '', lx = x.lieu || lieuP, rid = uid();
    const sous = prArr(x.sous).filter(y => y && y.nom), sid = sous.length ? uid() : null;
    out.push({ id: rid, nom: x.nom, qte: q, ...(det ? { detail: det } : {}), ...(x.photo ? { photo: x.photo } : {}), kref: x._k, ...(sid ? { chef: sid } : {}), ...((parentSid || sid) ? { sur_id: parentSid || sid } : {}), ...base, ...(lx ? { lieu: lx } : {}) });
    out.push(...cmp(x, rid, q, lx));
    sous.forEach(y => noeud(y, q, lx, sid));
  };
  k.items.forEach(i => noeud(i, 1, k.lieu || '', null));
  return out;
}
// Un objet avec des éléments dedans (ex. un flash et sa batterie) : il est « pris » seulement quand tout est pris.
// Les éléments peuvent eux-mêmes en contenir d'autres, sans limite : sur_id = le groupe du dessus, chef = son propre groupe.
const prSousDe = (p, it) => p.items.filter(x => x.sur_id && x.sur_id === it.chef && x !== it && !x.inutile);
// Tout ce qu'il y a dedans, à tous les niveaux
const prDesc = (p, it) => { const out = []; const f = (c, n) => { if(n > 12) return; prSousDe(p, c).forEach(x => { out.push(x); if(x.chef) f(x, n + 1); }); }; if(it.chef) f(it, 0); return out; };
// L'objet juste au-dessus (null pour un objet de premier niveau)
const prHaut = (p, it) => (it.sur_id && it.sur_id !== it.chef) ? (p.items.find(x => x.chef === it.sur_id) || null) : null;
// Profondeur : 0 = premier niveau, 1 = dedans, 2 = dedans de dedans...
const prNiv = (p, it) => { let n = 0, c = it; while(n < 12){ const h = prHaut(p, c); if(!h) break; n++; c = h; } return n; };
// Après un changement : l'objet du dessus se met à jour, puis celui du dessus, etc. Renvoie les lignes changées (pour les redessiner).
function prSyncHaut(p, it){ const out = []; let c = it; for(let n = 0; n < 12; n++){ const h = prHaut(p, c); if(!h) break; prSyncChef(p, h.chef); out.push(h); c = h; } return out; }
// Après un « pas besoin » ou une remise : l'objet du dessus se met à jour (seuls les éléments encore utiles comptent)
function prSyncDe(p, it){ prSyncHaut(p, it).forEach(ch => prRowMaj(p, ch)); }
function prSyncChef(p, sid){
  const ch = p.items.find(x => x.chef === sid); if(!ch) return null;
  const L = prSousDe(p, ch); ch.pris = (L.length ? L.every(x => x.pris) : ch.pris) && !prCompsRest(p, ch).length; return ch;
}
// Compléments : ce qui part TOUJOURS avec un élément (ex. le câble du disque dur). L'élément ne se coche « pris » que quand son complément l'est.
const prCompsDe = (p, it) => p.items.filter(x => x.comp_de === it.id);
const prCompsRest = (p, it) => prCompsDe(p, it).filter(x => !x.inutile && !x.pris);
function prBloque(p, it){ let L = prCompsRest(p, it); if(it.chef) prDesc(p, it).forEach(x => { L = L.concat(prCompsRest(p, x)); }); return L; }
// Un complément reste toujours juste sous son élément (même après un déplacement) ; sans élément, il devient une ligne normale
function prRegroupe(p){
  const ids = new Set(p.items.map(x => x.id)), par = {};
  p.items.forEach(x => { if(x.comp_de){ if(ids.has(x.comp_de)) (par[x.comp_de] = par[x.comp_de] || []).push(x); else delete x.comp_de; } });
  if(!Object.keys(par).length) return;
  const out = []; p.items.forEach(x => { if(x.comp_de) return; out.push(x); (par[x.id] || []).forEach(c => out.push(c)); });
  p.items = out;
}

// ---------- Voir une checklist (grandes cases, animations douces) ----------
PR.vue = 'cat'; PR.open = null; PR.pret = {};
const prVibre = m => { try { if(navigator.vibrate) navigator.vibrate(m); } catch(e){} };
window.prVoir = function(id){
  const p = prGet(id); if(!p) return;
  try { if(typeof agToolNote === 'function') agToolNote({ k: 'prvue', id }); } catch(e){}
  PR.open = null; PR.depart = false; PR.pret[id] = prScore(p).pct === 100 && p.items.length > 0;
  agSheet('prVue', `<div id="prVueIn"></div>`);
  prVueMaj(id);
};
// Les choses regroupées par catégorie (ou par rangement : sac, carton...)
function prGroupes(p){
  const mode = (PR.vue === 'lieu' || PR.vue === 'grand') && p.items.some(i => i.lieu) ? PR.vue : 'cat';
  const g = [], idx = new Map();
  p.items.forEach(it => {
    const nom = mode === 'lieu' ? (it.lieu ? prChemin(it.lieu) : 'Sans emplacement') : mode === 'grand' ? (it.lieu ? prGrand(it.lieu) : 'Sans emplacement') : (it.cat || 'Essentiel');
    let x = idx.get(nom); if(!x){ x = { nom, items: [], kitId: null, mode }; idx.set(nom, x); g.push(x); }
    x.items.push(it); if(mode === 'cat' && it.kit_id) x.kitId = it.kit_id;
  });
  return g;
}
const prCompte = L => { const u = L.filter(i => !i.inutile); return { pris: u.filter(i => i.pris).length, total: u.length }; };
function prRowHtml(p, it){
  const tgt = it.comp_de ? p.items.find(x => x.id === it.comp_de) : null, nbc = prCompsDe(p, it).length;
  const id = p.id, sub = [tgt ? 'Complément de ' + E(tgt.nom) : '', it.detail ? E(it.detail) : '', it.pose ? agIcon('pin', 13) + ' Posé : ' + E(it.pose.lieu) : '', prTempMis(it) ? agIcon('refresh', 13) + ' Vient de ' + E(prChemin(it.base_lieu)) : '', it.lieu && PR.vue !== 'lieu' ? agIcon('bag', 13) + ' ' + E(PR.vue === 'grand' ? it.lieu : prChemin(it.lieu)) : '', it.temp ? 'Temporaire' : '', it.inutile ? 'Pas besoin cette fois' : ''].filter(Boolean).join(' · ');
  const sl = it.chef ? prDesc(p, it).filter(x => !x.chef) : [], badge = (it.chef && sl.length ? `<span class="ck-q ck-in" title="Éléments dedans">${sl.filter(x => x.pris).length}/${sl.length} dedans</span>` : '') + (prTempMis(it) ? `<span class="ck-q ck-tmp" title="Emplacement temporaire pour cet événement">Temporaire</span>` : '') + (nbc ? `<span class="ck-q ck-in" title="Part toujours avec lui">+ ${nbc} complément${nbc > 1 ? 's' : ''}</span>` : '');
  return `<div class="ck-it ${it.pris ? 'pris' : ''} ${it.inutile ? 'inut' : ''} ${PR.open === it.id ? 'open' : ''} ${prHaut(p, it) ? 'ck-sous' : ''} ${it.chef ? 'ck-chef' : ''} ${it.comp_de ? 'ck-comp' : ''} ${prTempMis(it) ? 'ck-tempo' : ''} ${!it.pris && !it.inutile && prBloque(p, it).length ? 'ck-attend' : ''}" data-iid="${it.id}" data-sur="${it.sur_id || ''}" data-niv="${prNiv(p, it)}"${prLSt(it.lieu)}>
    <button type="button" class="ck-main" aria-pressed="${it.pris ? 'true' : 'false'}" ${it.inutile ? 'disabled' : ''} onclick="prCoche(${id},'${it.id}')">
      <span class="ck-box"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></span>
      ${it.photo ? `<img class="ck-pic" src="${E(it.photo)}" alt="" onclick="prImgVoir(${id},'${it.id}',event)">` : ''}<span class="ck-nm"><span class="ck-t">${E(it.nom)}</span>${sub ? `<span class="ck-s">${sub}</span>` : ''}</span>
      ${badge}${Number(it.qte) > 1 ? `<span class="ck-q">×${Number(it.qte)}</span>` : ''}
    </button>
    <button type="button" class="ck-more" onclick="prPlus(${id},'${it.id}')" aria-label="Options de cette ligne" title="Options : quantité, pas besoin, retirer">⋯</button>
    <div class="ck-act">
      <input class="ck-ren" value="${E(it.nom)}" aria-label="Modifier le nom" onchange="prNom(${id},'${it.id}',this.value)">
      <div class="ck-qty"><button type="button" onclick="prQte(${id},'${it.id}',-1)" aria-label="Moins">−</button><b class="ck-qn">${Number(it.qte) || 1}</b><button type="button" onclick="prQte(${id},'${it.id}',1)" aria-label="Plus">+</button></div>
      <span class="ck-mv"><button type="button" class="ck-btn" onclick="prMonter(${id},'${it.id}',-1)">${agIcon('up', 14)} Monter</button><button type="button" class="ck-btn" onclick="prMonter(${id},'${it.id}',1)">${agIcon('down', 14)} Descendre</button></span>
      <button type="button" class="ck-btn" onclick="prDupliquer(${id},'${it.id}')">${agIcon('copy', 14)} Dupliquer</button>
      <button type="button" class="ck-btn" onclick="prImg(${id},'${it.id}')">${agIcon('camera', 14)} ${it.photo ? 'Changer la photo' : 'Ajouter une photo'}</button>
      ${it.inutile ? '' : `<button type="button" class="ck-btn" onclick="prTempChoisir(${id},'${it.id}')">${agIcon('bag', 14)} ${prTempMis(it) ? 'Changer l\'emplacement temporaire' : 'Ranger ailleurs pour cet événement'}</button>`}
      ${prTempMis(it) ? `<button type="button" class="ck-btn" onclick="prRemis(${id},'${it.id}')">${agIcon('refresh', 14)} Remis dans son emplacement d'origine</button>` : ''}
      ${it.inutile ? '' : `<button type="button" class="ck-btn" onclick="prPose(${id},'${it.id}')">${agIcon('pin', 14)} ${it.pose ? 'Changer l\'endroit' : 'Je l\'ai posé à…'}</button>`}
      ${it.inutile ? `<button type="button" class="ck-btn" onclick="prRemettre(${id},'${it.id}')">${agIcon('refresh', 14)} Remettre dans la liste</button>` : `<button type="button" class="ck-btn" onclick="prPasBesoin(${id},'${it.id}')">Pas besoin cette fois</button>`}
      <button type="button" class="ck-btn dng" onclick="prRetirer(${id},'${it.id}')">Retirer</button>
    </div></div>`;
}
function prVueMaj(id){
  const p = prGet(id), el = document.getElementById('prVueIn'); if(!p || !el) return;
  el.dataset.pid = id; prRegroupe(p);
  if(prSv(p).fin_at && !PR.depart){ el.innerHTML = prRetourHtml(p); return; }
  const S = prScore(p), j = jours(p.date_evt), niv = prNiveau(S.pct), fini = p.date_evt && j < 0;
  const G = prGroupes(p), aLieu = p.items.some(i => i.lieu), conseils = prConseils(p);
  const th = p.notes && !/^\s*$/.test(p.notes) && p.notes.length < 60 ? p.notes : (PR_TYPES[p.type] || '');
  el.innerHTML = `<h3>${E(p.titre)}</h3>
    <div class="ag-hint" style="margin-top:0">${E(th)}${p.date_evt ? ' · ' + dateFr(p.date_evt, true) + (p.heure ? ' à ' + E(p.heure) : '') + ' (' + quand(j) + ')' : ''}${p.lieu ? ' · ' + E(p.lieu) : ''}</div>
    <div class="ck-hero ${niv}" id="ckHero"><div class="ck-ring" style="--p:${S.pct}"><b>${S.pct}%</b></div>
      <div class="ck-ht"><b class="ck-hn">${PR_NIV[niv]}</b><span class="ck-hs">${S.pris} sur ${S.total} pris</span><div class="ck-bar"><i style="width:${S.pct}%"></i></div></div>
      <div class="ck-burst" aria-hidden="true"></div></div>
 ${prBandeau(p)}
    ${prSv(p).fin_at ? `<button type="button" class="ck-big" onclick="prVoirDepart(${id})">Retour à la vérification du retour</button>` : ''}
    <div class="ck-ready" id="ckReady" ${PR.pret[id] ? '' : 'hidden'}>${agIcon('check', 16)} Prêt ! Tout est pris. Bon départ.</div>
    <div class="ck-acts">
      <button class="ck-big ok" id="ckQuizBtn" onclick="prQuiz(${id})" ${S.reste.length ? '' : 'hidden'}>As-tu pris ?<small id="ckQuizN">${S.reste.length} à vérifier</small></button>
      ${p.items.length ? `<button class="ck-big" onclick="prTempLot(${id})">${agIcon('bag', 18)} Ranger ailleurs (plusieurs)</button>` : ''}
      <button class="ck-big" onclick="prRappels(${id})">${agIcon('calendar', 18)} Rappels${p.rappels.filter(r => r.due >= new Date().toISOString()).length ? ` (${p.rappels.filter(r => r.due >= new Date().toISOString()).length})` : ''}</button>
      ${fini || p.statut === 'finie' ? `<button class="ck-big" onclick="prBilan(${id})">${p.bilan ? 'Voir le bilan' : 'Faire le bilan'}</button>` : ''}
    </div>
    ${conseils.length ? `<details class="ck-tips"><summary>${agIcon('bulb', 14)} Conseils (${conseils.length})</summary>${conseils.map(c => `<div>${agIcon('bulb', 14)} ${E(c)}</div>`).join('')}</details>` : ''}
    ${aLieu ? `<div class="ag-pills ck-mode"><button type="button" class="${PR.vue !== 'lieu' && PR.vue !== 'grand' ? 'on' : ''}" onclick="prMode(${id},'cat')">Par kit</button><button type="button" class="${PR.vue === 'lieu' ? 'on' : ''}" onclick="prMode(${id},'lieu')">${agIcon('bag', 14)} Par emplacement</button>${p.items.some(i => i.lieu && prChaine(i.lieu).length > 1) ? `<button type="button" class="${PR.vue === 'grand' ? 'on' : ''}" onclick="prMode(${id},'grand')">${agIcon('bag', 14)} Par grand emplacement</button>` : ''}</div>` : ''}
    ${G.map(g => { const c = prCompte(g.items); return `<div class="ck-grp ${c.total && c.pris === c.total ? 'done' : ''}" data-g="${E(g.nom)}"${g.mode !== 'cat' && g.nom !== 'Sans emplacement' ? prLSt(g.mode === 'lieu' ? g.nom.split(' › ')[0] : g.nom) : ''}><div class="ck-gt"><b>${g.mode === 'cat' && g.kitId && prPhKit(g.kitId) ? `<img class="lx-ph kit-ph-g" src="${E(prPhKit(g.kitId))}" alt="">` : ''}${g.mode !== 'cat' && g.nom !== 'Sans emplacement' ? (g.mode === 'lieu' ? g.nom.split(' › ') : [g.nom]).map(n => `<span class="lx-hd" onclick="prLieuPhoto(${E(JSON.stringify(n))},()=>prVueMaj(${id}))" title="Photo : ${E(n)}">${prLieuImg(n, 30) || agIcon('camera', 15)}</span>`).join('') : ''}${E(g.nom)}</b><span class="ck-gc">${c.pris}/${c.total}</span></div>
        <div class="ck-gb">${g.mode !== 'cat' || c.total ? `<button type="button" class="ck-gall" data-g="${E(g.nom)}" onclick="prToutCocher(${id},this)">${g.mode !== 'cat' && g.nom !== 'Sans emplacement' ? 'Tout est dedans' : 'Tout prendre'}</button>` : ''}${g.kitId ? (() => { const kit = PR.kits.find(x => x.id === g.kitId), dif = kit ? prKitDiff(p, kit) : null; return `${kit ? `<button type="button" class="ck-gall ghost" onclick="prKitDepuisCk(${id},${g.kitId})" title="Ouvrir ce kit pour le modifier, puis revenir ici">${agIcon('edit', 14)} Modifier le kit</button>` : ''}${dif && dif.n ? `<button type="button" class="ck-gall sync" onclick="prKitSync(${id},${g.kitId})" title="Le kit a changé depuis que tu l'as ajouté">${agIcon('refresh', 14)} Kit modifié : mettre à jour (${dif.n})</button>` : ''}<button type="button" class="ck-gall ghost" onclick="prRetirerKit(${id},${g.kitId})" title="Retirer tout ce kit de cette checklist">Retirer le kit</button>`; })() : ''}</div></div>
      ${g.items.map(it => prRowHtml(p, it)).join('')}`; }).join('') || '<div class="ag-empty">Liste vide. Ajoute des choses ou un kit ci-dessous.</div>'}
    <div class="ck-zone"><div class="ck-zt">${agIcon('plus', 14)} Ajouter un élément</div>
    <div class="ck-add"><input id="prAddNom" placeholder="Ex : Chargeur du Mini PC" onkeydown="if(event.key==='Enter')prAjouter(${id})"><input id="prAddQte" type="number" inputmode="numeric" min="1" value="1" aria-label="Quantité"><button class="ck-big ok" onclick="prAjouter(${id})">Ajouter</button>
      <label class="ck-tmp"><input type="checkbox" id="prAddTemp" checked> <span>Juste pour cet événement <small>(disparaît après)</small></span></label></div></div>
    ${PR.kits.length ? `<div class="ck-zone"><div class="ck-zt">${agIcon('briefcase', 14)} Ajouter un kit complet</div><div class="ag-pills">${PR.kits.map(k => `<button type="button" onclick="prAjouterKit(${id},${k.id})">${E(k.nom)}${k.lieu ? ' · ' + E(k.lieu) : ''}</button>`).join('')}</div></div>` : ''}
    <div class="ck-zone"><div class="ck-zt">Autres actions</div>
    <div class="ck-foot">
      <button type="button" onclick="prKitTemp(${id})">+ Kit temporaire pour cet événement</button>
      <button type="button" onclick="prIA(${id})">${agIcon('sparkles', 14)} Que me manque-t-il ? (IA)</button>
      <button type="button" onclick="prVersKit(${id})">Garder comme kit</button>
      ${typeof window.portailPartager === 'function' ? `<button type="button" onclick="portailPartager(${id})">${agIcon('users', 14)} Partager avec l'équipe</button>` : ''}
      ${typeof window.portailSuivi === 'function' ? `<button type="button" onclick="portailSuivi(${id})">${agIcon('eye', 14)} Vérifications de l'équipe</button>` : ''}
      ${prSv(p).fin_at ? '' : `<button type="button" class="ck-big" onclick="prTermine(${id})">Événement terminé</button>`}
      <button type="button" onclick="prModifier(${id})">Modifier</button>
      <button type="button" class="dng" onclick="prSupprimer(${id})">Supprimer la checklist</button>
    </div></div>
    <div id="prIARep"></div>`;
  prBlocMarque();
}
window.prVueMaj = prVueMaj;
window.prMode = function(id, m){ PR.vue = m; prVueMaj(id); };
// Mises à jour « sur place » : la ligne cochée garde son animation (rien n'est redessiné)
function prMajHero(p, anim){
  const el = document.getElementById('ckHero'); if(!el) return;
  const S = prScore(p), niv = prNiveau(S.pct);
  el.className = 'ck-hero ' + niv + (el.classList.contains('boom') ? ' boom' : '');
  const ring = el.querySelector('.ck-ring'); if(ring){ ring.style.setProperty('--p', S.pct); ring.querySelector('b').textContent = S.pct + '%'; }
  el.querySelector('.ck-hn').textContent = PR_NIV[niv];
  el.querySelector('.ck-hs').textContent = `${S.pris} sur ${S.total} pris`;
  const bar = el.querySelector('.ck-bar i'); if(bar) bar.style.width = S.pct + '%';
  const was = !!PR.pret[p.id]; PR.pret[p.id] = S.pct === 100 && S.total > 0;
  const rd = document.getElementById('ckReady'); if(rd) rd.hidden = !PR.pret[p.id];
  const qb = document.getElementById('ckQuizBtn'); if(qb){ qb.hidden = !S.reste.length; const qn = document.getElementById('ckQuizN'); if(qn) qn.textContent = S.reste.length + ' à vérifier'; }
  if(anim && PR.pret[p.id] && !was) prCelebrer(el);
}
function prCelebrer(el){
  prVibre([30, 50, 70]);
  el.classList.remove('boom'); void el.offsetWidth; el.classList.add('boom');
  const box = el.querySelector('.ck-burst'); if(!box) return;
  const cols = ['#34c759', '#a3e635', '#f5a524', '#60a5fa', '#f472b6'];
  box.innerHTML = Array.from({ length: 16 }, (_, k) => { const a = (k / 16) * Math.PI * 2, d = 60 + Math.random() * 50; return `<i style="--dx:${Math.round(Math.cos(a) * d)}px;--dy:${Math.round(Math.sin(a) * d)}px;--c:${cols[k % cols.length]}"></i>`; }).join('');
  setTimeout(() => { box.innerHTML = ''; el.classList.remove('boom'); }, 1200);
}
// Un objet et ses éléments dedans forment UN bloc visible (grande carte) : on marque début / milieu / fin
function prBlocMarque(){
  const el = document.getElementById('prVueIn'); if(!el) return;
  let deb = null, dernier = null;
  const clos = () => { if(deb && dernier && dernier !== deb) dernier.classList.add('bl-f'); else if(deb) deb.classList.remove('bl-t'); deb = null; dernier = null; };
  Array.from(el.children).forEach(r => {
    if(!r.classList.contains('ck-it')){ clos(); return; }
    r.classList.remove('bl-t', 'bl-m', 'bl-f');
    if(r.classList.contains('ck-chef') && !r.classList.contains('ck-sous')){ clos(); deb = r; dernier = r; r.classList.add('bl-t'); }
    else if(deb && (r.classList.contains('ck-sous') || r.classList.contains('ck-comp'))){ r.classList.add('bl-m'); dernier = r; }
    else clos();
  });
  clos();
}
window.prBlocMarque = prBlocMarque;
function prMajGroupes(p){
  const G = prGroupes(p);
  document.querySelectorAll('#prVueIn .ck-grp').forEach(g => {
    const x = G.find(y => y.nom === g.dataset.g); if(!x) return;
    const c = prCompte(x.items);
    const gc = g.querySelector('.ck-gc'); if(gc) gc.textContent = c.pris + '/' + c.total;
    g.classList.toggle('done', c.total > 0 && c.pris === c.total);
  });
}
function prRowMaj(p, it){
  const row = document.querySelector(`#prVueIn .ck-it[data-iid="${it.id}"]`); if(!row) return;
  const t = document.createElement('div'); t.innerHTML = prRowHtml(p, it);
  row.replaceWith(t.firstElementChild); prBlocMarque();
}
function prApres(p){ prVueMaj(p.id); prSauverItems(p); }
window.prCoche = function(id, iid, on){
  const p = prGet(id), it = p && p.items.find(x => x.id === iid); if(!it || it.inutile) return;
  const veut = typeof on === 'boolean' ? on : !it.pris;
  const row0 = document.querySelector(`#prVueIn .ck-it[data-iid="${iid}"]`);
  if(veut){
    const bl = prBloque(p, it);
    if(bl.length){ // il manque son complément : on ne coche pas
      agToast(`Prends d'abord : ${bl.map(x => x.nom).join(', ')}`, 'info'); prVibre([30, 40]);
      if(row0){ row0.classList.remove('shake'); void row0.offsetWidth; row0.classList.add('shake'); setTimeout(() => row0.classList.remove('shake'), 500); }
      return;
    }
  }
  it.pris = veut;
  const autres = [];
  if(it.chef){ prDesc(p, it).forEach(x => { x.pris = it.pris; autres.push(x); }); }
  prSyncHaut(p, it).forEach(ch => autres.push(ch));
  if(it.comp_de){
    const t = p.items.find(x => x.id === it.comp_de);
    if(t){
      if(!it.pris && t.pris){ t.pris = false; prSyncHaut(p, t).forEach(ch => autres.push(ch)); }
      autres.push(t);
    }
  }
  const row = row0;
  if(row){
    row.classList.toggle('pris', it.pris);
    const m = row.querySelector('.ck-main'); if(m) m.setAttribute('aria-pressed', it.pris ? 'true' : 'false');
    if(it.pris){ row.classList.remove('pop'); void row.offsetWidth; row.classList.add('pop'); setTimeout(() => row.classList.remove('pop'), 700); }
  }
  prVibre(it.pris ? 25 : 10);
  autres.forEach(x => prRowMaj(p, x));
  if(it.chef) prRowMaj(p, it);
  prMajHero(p, true); prMajGroupes(p); prSauverItems(p);
};
// Tout prendre dans un groupe (ex. « tout est dans le sac noir »)
window.prToutCocher = function(id, btn){
  const p = prGet(id); if(!p) return;
  const g = prGroupes(p).find(x => x.nom === btn.dataset.g); if(!g) return;
  const marques = g.items.filter(i => !i.inutile && !i.pris);
  marques.forEach(it => { it.pris = true; });
  // un élément dont le complément est ailleurs (et pas pris) reste à prendre
  let bloques = 0, ch;
  do { ch = false; marques.forEach(it => { if(it.pris && prBloque(p, it).length){ it.pris = false; bloques++; ch = true; } }); } while(ch);
  const faits = marques.filter(it => it.pris);
  if(!faits.length){ agToast(marques.length ? 'Il manque des compléments : prends-les d\'abord' : 'Tout est déjà pris ici', marques.length ? 'info' : undefined); return; }
  let n = 0;
  faits.forEach(it => {
    n++;
    const row = document.querySelector(`#prVueIn .ck-it[data-iid="${it.id}"]`);
    if(row) setTimeout(() => { row.classList.add('pris', 'pop'); const m = row.querySelector('.ck-main'); if(m) m.setAttribute('aria-pressed', 'true'); setTimeout(() => row.classList.remove('pop'), 700); }, n * 70);
  });
  prVibre([20, 30, 40]);
  const cibles = [...new Set(faits.map(i => i.comp_de).filter(Boolean))];
  setTimeout(() => { const hauts = new Set(); faits.forEach(it => prSyncHaut(p, it).forEach(r => hauts.add(r))); hauts.forEach(c2 => prRowMaj(p, c2)); cibles.forEach(tid => { const t = p.items.find(x => x.id === tid); if(t) prRowMaj(p, t); }); prMajHero(p, true); prMajGroupes(p); }, n * 70 + 80);
  if(bloques) agToast(`${bloques} élément${bloques > 1 ? 's attendent' : ' attend'} leur complément`, 'info');
  prSauverItems(p);
};
window.prPlus = function(id, iid){
  PR.open = PR.open === iid ? null : iid;
  document.querySelectorAll('#prVueIn .ck-it').forEach(r => r.classList.toggle('open', r.dataset.iid === PR.open));
};
// Changer l'ordre dans la checklist : un objet avec ses éléments dedans se déplace d'un bloc ; un élément dedans bouge parmi ses voisins
function prBlocs(p){
  const blocs = [], idx = new Map(), byId = new Map(p.items.map(x => [x.id, x]));
  const byChef = new Map(p.items.filter(x => x.chef).map(x => [x.chef, x]));
  const racine = x => { let c = x; for(let n = 0; n < 12; n++){ const h = (c.sur_id && c.sur_id !== c.chef) ? byChef.get(c.sur_id) : null; if(!h) break; c = h; } return c.sur_id || ('i' + c.id); };
  const cle0 = (x, n) => { if(x.comp_de && n < 3){ const t = byId.get(x.comp_de); if(t) return cle0(t, n + 1); } return racine(x); };
  p.items.forEach(it => {
    const key = cle0(it, 0);
    let b = idx.get(key); if(!b){ b = []; idx.set(key, b); blocs.push(b); }
    b.push(it);
  });
  return blocs;
}
window.prMonter = function(id, iid, d){
  const p = prGet(id), it = p && p.items.find(x => x.id === iid); if(!it) return;
  if(it.comp_de){ agToast('Un complément reste collé à son élément', 'info'); return; }
  if(prHaut(p, it)){
    const sib = p.items.filter(x => x.sur_id === it.sur_id && x.chef !== it.sur_id && !x.comp_de), i = sib.indexOf(it), o = sib[i + d]; if(!o) return;
    const bloc = r => { const set = new Set([r]); prCompsDe(p, r).forEach(c => set.add(c)); prDesc(p, r).forEach(x => { set.add(x); prCompsDe(p, x).forEach(c => set.add(c)); }); return p.items.filter(x => set.has(x)); };
    const A = bloc(it), B = bloc(o), ia = p.items.indexOf(A[0]), ib = p.items.indexOf(B[0]), debut = Math.min(ia, ib);
    const premier = ia < ib ? A : B, second = ia < ib ? B : A;
    p.items = p.items.filter(x => !A.includes(x) && !B.includes(x)); p.items.splice(debut, 0, ...second, ...premier);
  } else {
    const blocs = prBlocs(p), cle = b => (PR.vue === 'lieu' ? (b[0].lieu || '') : PR.vue === 'grand' ? prGrand(b[0].lieu || '') : (b[0].cat || 'Essentiel'));
    const i = blocs.findIndex(b => b.includes(it)); let j = i + d;
    while(blocs[j] && cle(blocs[j]) !== cle(blocs[i])) j += d;
    if(!blocs[j]) return;
    const t = blocs[i]; blocs[i] = blocs[j]; blocs[j] = t;
    p.items = [].concat(...blocs);
  }
  PR.open = iid; prSauverItems(p); prVueMaj(id);
  const row = document.querySelector(`#prVueIn .ck-it[data-iid="${iid}"]`); if(row) row.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
};
// Dupliquer une chose (et ce qu'il y a dedans) pour modifier la copie
window.prDupliquer = function(id, iid){
  const p = prGet(id), it = p && p.items.find(x => x.id === iid); if(!it) return;
  const cp = x => { const c = { ...x, id: uid(), pris: false }; delete c.ret; delete c.ret_note; delete c.pose; delete c.inutile; return c; };
  let clones, apres; const idmap = new Map();
  if(it.chef){
    const set = new Set([it].concat(prDesc(p, it))), blk = p.items.filter(x => set.has(x)), nouv = new Map();
    blk.forEach(x => { if(x.chef) nouv.set(x.chef, uid()); });
    clones = blk.map(x => { const c = cp(x); if(x.chef) c.chef = nouv.get(x.chef); if(x.sur_id) c.sur_id = nouv.get(x.sur_id) || x.sur_id; idmap.set(x.id, c.id); return c; });
    apres = Math.max(...blk.map(x => p.items.indexOf(x)));
  } else { const c0 = cp(it); idmap.set(it.id, c0.id); clones = [c0]; apres = p.items.indexOf(it); }
  // les compléments sont copiés avec leur élément
  const cps = p.items.filter(x => x.comp_de && idmap.has(x.comp_de)).map(x => { const c = cp(x); c.comp_de = idmap.get(x.comp_de); return c; });
  clones = clones.concat(cps);
  p.items.splice(apres + 1, 0, ...clones);
  PR.open = clones[0].id; prSauverItems(p); prVueMaj(id);
  setTimeout(() => {
    const row = document.querySelector(`#prVueIn .ck-it[data-iid="${clones[0].id}"]`); if(!row) return;
    row.scrollIntoView({ block: 'center', behavior: 'smooth' });
    const inp = row.querySelector('.ck-ren'); if(inp){ inp.focus(); const n = inp.value.length; try { inp.setSelectionRange(n, n); } catch(e){} }
  }, 60);
  agToast('Copie créée : change le nom');
};
window.prNom = function(id, iid, v){
  const p = prGet(id), it = p && p.items.find(x => x.id === iid); if(!it) return;
  const n = nd(String(v).trim()); if(!n){ prRowMaj(p, it); return; }
  it.nom = n; PR.open = it.id; prRowMaj(p, it); prSauverItems(p);
};
window.prQte = function(id, iid, d){
  const p = prGet(id), it = p && p.items.find(x => x.id === iid); if(!it) return;
  it.qte = Math.max(1, (Number(it.qte) || 1) + d); prRowMaj(p, it); prSauverItems(p);
};
// Demande de confirmation : la belle fenêtre de la Super App quand elle existe.
const prAsk = msg => (typeof agConfirm === 'function' ? agConfirm(msg) : Promise.resolve(window.confirm(msg)));
// « Pas besoin cette fois » : l'élément reste dans la liste (grisé) mais n'est plus compté. Avec un avertissement avant.
window.prPasBesoin = async function(id, iid){
  const p = prGet(id), it = p && p.items.find(x => x.id === iid); if(!it) return false;
  const kit = it.kit_id ? PR.kits.find(k => k.id === it.kit_id) : null;
  const ok = await prAsk(`Attention : tu vas mettre « ${it.nom} » de côté pour cette checklist.\n\nIl ne sera plus compté dans ce qu'il reste à prendre, mais il reste dans la liste (grisé) et tu pourras le remettre quand tu veux.${kit ? `\n\nLe kit « ${kit.nom} » n'est pas modifié.` : ''}`);
  if(!ok) return false;
  it.inutile = true; it.pris = false; PR.open = null;
  prCompsDe(p, it).forEach(c => { c.inutile = true; c.pris = false; prRowMaj(p, c); });
  prRowMaj(p, it); prSyncDe(p, it); prMajHero(p, false); prMajGroupes(p); prSauverItems(p); agToast('Mis de côté : pas besoin cette fois'); return true;
};
window.prRemettre = function(id, iid){ const p = prGet(id), it = p && p.items.find(x => x.id === iid); if(!it) return; it.inutile = false; PR.open = null; prCompsDe(p, it).forEach(c => { c.inutile = false; prRowMaj(p, c); }); prRowMaj(p, it); prSyncDe(p, it); prMajHero(p, false); prMajGroupes(p); prSauverItems(p); agToast('Remis dans la liste'); };
// Retirer un élément. Un élément qui vient d'un kit ne s'enlève qu'après un avertissement (le kit lui-même ne change pas).
window.prRetirer = async function(id, iid){
  const p = prGet(id), it = p && p.items.find(x => x.id === iid); if(!it) return;
  if(it.kit_id){
    const kit = PR.kits.find(k => k.id === it.kit_id), nomKit = kit ? kit.nom : it.cat || 'ce kit';
    const ok = await prAsk(`Attention : « ${it.nom} » fait partie du kit « ${nomKit} ».\n\nLe retirer ici l'enlève seulement de cette checklist : le kit reste intact dans tes kits.\n\nSi tu n'en as juste pas besoin cette fois, utilise plutôt « Pas besoin cette fois » (il reste dans la liste, grisé).\n\nLe retirer quand même ?`);
    if(!ok) return;
  }
  p.items = p.items.filter(x => x.id !== iid && x.comp_de !== iid); PR.open = null; prSyncHaut(p, it); if(it.comp_de){ const t = p.items.find(x => x.id === it.comp_de); if(t) prSyncHaut(p, t); } prApres(p);
};
// Retirer tout un kit de la checklist (le kit reste dans « Mes kits »).
window.prRetirerKit = async function(id, kid){
  const p = prGet(id), k = PR.kits.find(x => x.id === kid); if(!p) return;
  const n = p.items.filter(i => i.kit_id === kid).length; if(!n) return;
  const ok = await prAsk(`Attention : tu vas retirer tout le kit « ${k ? k.nom : 'ce kit'} » (${n} élément${n > 1 ? 's' : ''}) de cette checklist.\n\nLe kit reste dans tes kits, tu pourras le rajouter plus tard. Si tu n'as pas besoin de certains éléments seulement, utilise « Pas besoin cette fois » sur chacun.\n\nRetirer le kit ?`);
  if(!ok) return;
  p.items = p.items.filter(i => i.kit_id !== kid); prApres(p); agToast('Kit retiré de cette checklist');
};
window.prAjouter = function(id){
  const p = prGet(id), n = document.getElementById('prAddNom'); if(!p || !n) return;
  const nom = nd(n.value.trim()); if(!nom) return;
  const temp = !!(document.getElementById('prAddTemp') || {}).checked;
  p.items.push({ id: uid(), nom, qte: Math.max(1, Math.round(Number(document.getElementById('prAddQte').value) || 1)), pris: false, cat: 'Ajouts', ...(PR.bases[nom.toLowerCase()] ? { lieu: PR.bases[nom.toLowerCase()] } : {}), ...(temp ? { temp: true } : {}) });
  prApres(p);
  setTimeout(() => { const x = document.getElementById('prAddNom'); if(x) x.focus(); }, 30);
};
function prVusNote(p, k){ try { const krefs = prItemsDuKit(k).map(x => x.kref).filter(Boolean); const vus = { ...(prSv(p).kits_vus || {}) }; vus[k.id] = krefs; prSuiviSave(p, { kits_vus: vus }); } catch(e){} }
window.prAjouterKit = function(id, kid){
  const p = prGet(id), k = PR.kits.find(x => x.id === kid); if(!p || !k) return;
  if(p.items.some(i => i.kit_id === kid)){ agToast(`Le kit "${k.nom}" est déjà dans la liste`, 'info'); return; }
  p.items.push(...prItemsDuKit(k)); prApres(p); prVusNote(p, k); agToast(`Kit "${k.nom}" ajouté (${k.items.length})`);
};
// Kit temporaire : un kit pour cet événement seulement (il disparaît après), ajouté tout de suite à la checklist
window.prKitTemp = function(id){
  const p = prGet(id); if(!p) return;
  let exp = ''; if(p.date_evt){ const d = new Date(p.date_evt + 'T12:00:00'); d.setDate(d.getDate() + 1); exp = ymd(d); }
  prKitForm(null, { temp: true, expire: exp, addTo: id, nom: 'Courses ' + p.titre });
};

window.prModifier = function(id){
  const p = prGet(id); if(!p) return;
  agSheet('prMod', `<h3>Modifier</h3>
    <label for="prMTitre">Nom</label><input id="prMTitre" class="ttl-in" value="${E(p.titre)}">${prCasseBtns('prMTitre')}
    <div class="pr-2"><div><label for="prMDate">Date</label><input id="prMDate" type="date" value="${E(p.date_evt || '')}"></div><div><label for="prMHeure">Heure</label><input id="prMHeure" type="time" value="${E(p.heure || '')}"></div></div>
    <label for="prMFin">Heure de fin prévue</label><input id="prMFin" type="time" value="${E(prSv(p).heure_fin || '')}">
    <label for="prMLieu">Lieu</label><input id="prMLieu" value="${E(p.lieu || '')}">
    <button class="btn-primary" style="margin-top:12px" onclick="prModifierGo(${id})">Enregistrer</button>`);
};
window.prModifierGo = async function(id){
  const p = prGet(id); if(!p) return;
  const titre = nd(document.getElementById('prMTitre').value.trim()) || p.titre;
  const d0 = p.date_evt;
  const r = await prMaj(p, { titre, date_evt: document.getElementById('prMDate').value || null, heure: document.getElementById('prMHeure').value || null, lieu: nd(document.getElementById('prMLieu').value.trim()) || null, suivi: { ...prSv(p), heure_fin: document.getElementById('prMFin').value || null }, items: p.items });
  if(!r) return;
  if(r.date_evt) prPlanJour(r);
  agCloseSheet('prMod'); prVueMaj(id); prRender(); prMajAccueil();
  if(r.date_evt !== d0 && r.rappels.length) agToast('La date a changé : refais les rappels', 'info');
};
window.prSupprimer = async function(id){
  const p = prGet(id); if(!p) return;
  if(!await agConfirm(`Supprimer la checklist "${p.titre}" ?`)) return;
  await prRappelsEffacer(p);
  if(!await dbDelete('preparations', p.id)) return;
  PR.preps = PR.preps.filter(x => x.id !== id);
  agCloseSheet('prVue'); prRender(); prMajAccueil(); agToast('Checklist supprimée');
};

// ---------- "As-tu pris ?" une chose après l'autre ----------
window.prQuiz = function(id, k){
  const p = prGet(id); if(!p) return;
  const R0 = prScore(p).reste, L = [];
  R0.forEach(x => { if(x.comp_de && R0.some(t => t.id === x.comp_de)) return; R0.filter(c => c.comp_de === x.id).forEach(c => L.push(c)); L.push(x); }); k = k || 0;
  if(k >= L.length || !L.length){
    const S = prScore(p), pret = S.pct === 100 && S.total > 0;
    agSheet('prQuiz', `<div class="ck-qz fin"><div class="ck-ring big ${prNiveau(S.pct)}" style="--p:${S.pct}"><b>${S.pct}%</b></div>
      <h3>${pret ? 'Prêt !' : PR_NIV[prNiveau(S.pct)]}</h3><p>${S.pris} sur ${S.total} pris.</p>
      ${pret ? `<div class="ck-ready">${agIcon('check', 16)} Tout est pris. Bon départ.</div>` : (S.reste.length ? `<div class="pr-cons">${prConseils(p).map(c => `<div>${agIcon('bulb', 14)} ${E(c)}</div>`).join('')}</div>` : '')}
      <button class="ck-big ok" onclick="agCloseSheet('prQuiz');prVoir(${id})">Voir la liste</button></div>`);
    if(pret) setTimeout(() => prVibre([30, 50, 70]), 150);
    return;
  }
  const it = L[k];
  agSheet('prQuiz', `<div class="ck-qz"><div class="ck-qbar"><i style="width:${Math.round(k / L.length * 100)}%"></i></div><small>${k + 1} / ${L.length} · ${E(p.titre)}</small>
    <div class="ck-qcard" id="ckQCard"><em>As-tu pris</em><b>${E(it.nom)}</b>${Number(it.qte) > 1 ? `<span class="ck-qq">×${Number(it.qte)}</span>` : ''}${it.lieu ? `<span class="ck-qs">${agIcon('bag', 13)} ${E(it.lieu)}</span>` : ''}</div>
    <button class="ck-big ok" onclick="prQuizRep(${id},'${it.id}','oui',${k})">${agIcon('check', 16)} Oui, c'est pris</button>
    <button class="ck-big" onclick="prQuizRep(${id},'${it.id}','non',${k})">Pas encore</button>
    <button class="ck-link" onclick="prQuizRep(${id},'${it.id}','inutile',${k})">Pas besoin cette fois</button></div>`);
};
window.prQuizRep = async function(id, iid, rep, k){
  const p = prGet(id); const it = p && p.items.find(x => x.id === iid); if(!it) return;
  if(rep === 'oui'){
    const bl = prBloque(p, it);
    if(bl.length){ agToast(`Prends d'abord : ${bl.map(x => x.nom).join(', ')}`, 'info'); prQuiz(id, k + 1); return; }
    it.pris = true; prVibre(25);
    const c = document.getElementById('ckQCard'); if(c) c.classList.add('yes');
    await new Promise(r => setTimeout(r, 340)); // le temps de voir la case se valider
  }
  if(rep === 'inutile'){
    const ok = await prAsk(`Attention : tu vas mettre « ${it.nom} » de côté pour cette checklist.\n\nIl ne sera plus compté et restera dans la liste (grisé) : tu pourras le remettre.`);
    if(!ok) return; // on reste sur la même question
    it.inutile = true;
  }
  if(rep === 'non' && it.comp_de){ const t = p.items.find(x => x.id === it.comp_de); if(t) t.pris = false; }
  prSauverItems(p); prVueMaj(id);
  prQuiz(id, rep === 'non' ? k + 1 : k);
};

// ---------- Rappels sur le téléphone ----------
const PR_RAP = [[4, '4 jours avant'], [3, '3 jours avant'], [2, '2 jours avant'], [1, 'La veille'], [0, 'Le jour J']];
window.prRappels = function(id, auto){
  const p = prGet(id); if(!p) return;
  if(!p.date_evt){ if(!auto) agAlert('Ajoute d\'abord une date (bouton Modifier).'); return; }
  const j = jours(p.date_evt);
  const choisis = p.rappels.length ? p.rappels.map(r => r.j) : [3, 1, 0];
  agSheet('prRap', `<h3>Rappels pour "${E(p.titre)}"</h3>
    <div class="ag-hint" style="margin-top:0">Le téléphone te rappelle de préparer, même app fermée. Le jour J, il te demande "As-tu pris ?".</div>
    <div class="pr-raps">${PR_RAP.map(([n, l]) => `<label class="ag-check ${n > j ? 'off' : ''}"><input type="checkbox" data-j="${n}" ${n > j ? 'disabled' : choisis.includes(n) ? 'checked' : ''}> ${l}${p.date_evt ? ` <small>(${dateFr(ymd(new Date(new Date(p.date_evt + 'T12:00:00').getTime() - n * 864e5)))})</small>` : ''}</label>`).join('')}</div>
    <label for="prRapH">À quelle heure ?</label><input id="prRapH" type="time" value="${E((p.rappels[0] || {}).h || '19:00')}">
    <div class="ag-hint">Le jour J, le rappel arrive 2 heures avant ${p.heure ? 'ton départ (' + E(p.heure) + ')' : 'l\'heure choisie si tu n\'as pas mis d\'heure de départ'}.</div>
    <button class="btn-primary" id="prRapBtn" style="margin-top:12px" onclick="prRappelsGo(${id})">${auto ? 'Programmer les rappels' : 'Enregistrer les rappels'}</button>
    ${auto ? `<button class="btn-ghost" style="width:100%;margin-top:8px" onclick="agCloseSheet('prRap')">Pas de rappel</button>` : ''}`);
};
async function prRappelsEffacer(p){
  const now = new Date().toISOString();
  for(const r of p.rappels){
    if(!r.id || r.due < now) continue;
    try { if(await dbDelete('reminders', r.id) && typeof reminders !== 'undefined'){ const i = reminders.findIndex(x => x.id === r.id); if(i >= 0) reminders.splice(i, 1); } } catch(e){}
  }
}
window.prRappelsGo = async function(id){
  const p = prGet(id); if(!p) return;
  const H = document.getElementById('prRapH').value || '19:00';
  const choix = [...document.querySelectorAll('#prRap input[data-j]:checked')].map(x => Number(x.dataset.j));
  const b = document.getElementById('prRapBtn'); if(b) b.disabled = true;
  await prRappelsEffacer(p);
  const out = [], now = Date.now();
  for(const n of choix){
    const d = new Date(new Date(p.date_evt + 'T12:00:00').getTime() - n * 864e5);
    let heure = H;
    if(n === 0 && p.heure){ const [hh, mm] = p.heure.split(':').map(Number); const t = Math.max(0, hh * 60 + mm - 120); heure = pad(Math.floor(t / 60)) + ':' + pad(t % 60); }
    const due = new Date(ymd(d) + 'T' + heure + ':00');
    if(due.getTime() <= now) continue;
    const text = n === 0 ? `${p.titre} : c'est aujourd'hui. As-tu tout pris ? Ouvre ta liste dans Checklist.` : n === 1 ? `${p.titre} : c'est demain. Prépare ce soir et coche ce qui est pris.` : `${p.titre} dans ${n} jours : commence à préparer (charger, laver, acheter ce qui manque).`;
    const r = await dbInsert('reminders', { text, time: heure, type: 'Préparation', due_date: due.toISOString(), sent: false });
    if(r){ out.push({ id: r.id, j: n, h: H, due: r.due_date || due.toISOString() }); if(typeof reminders !== 'undefined') reminders.push(r); }
  }
  const keep = p.rappels.filter(r => r.due < new Date().toISOString());
  await prMaj(p, { rappels: keep.concat(out) });
  agCloseSheet('prRap'); prVueMaj(id);
  agToast(out.length ? `${out.length} rappel${out.length > 1 ? 's' : ''} programmé${out.length > 1 ? 's' : ''}` : 'Aucun rappel');
};

// ---------- L'IA : ce qui manque ----------
window.prIA = async function(id){
  const p = prGet(id), el = document.getElementById('prIARep'); if(!p || !el) return;
  el.innerHTML = '<div class="ag-empty">L\'IA regarde ta liste...</div>';
  const kits = PR.kits.map(k => `${k.nom} : ${k.items.map(i => i.nom).join(', ')}`).join(' | ');
  const sys = 'Tu aides Henzo, photographe et vidéaste à Bouaké (Côte d\'Ivoire), à préparer ses déplacements. Français simple, tirets simples. Tu proposes seulement ce qui manque vraiment, concret et adapté (climat chaud, routes, coupures de courant possibles).';
  const q = `Checklist : ${p.titre} (${PR_TYPES[p.type]}), ${p.date_evt ? 'le ' + p.date_evt : 'sans date'}${p.lieu ? ', à ' + p.lieu : ''}.
Déjà dans la liste : ${p.items.map(i => `${i.nom} x${i.qte}`).join(', ') || 'rien'}.
Mes kits : ${kits || 'aucun'}.
Réponds UNIQUEMENT en JSON : {"manque":[{"nom":"","qte":1,"pourquoi":""}],"conseil":""} avec 3 à 8 choses qui manquent.`;
  try {
    const r = await mkAI({ system: sys, messages: [{ role: 'user', text: q }], maxTokens: 900 });
    const j = mkJson(r.text), L = (j.manque || []).filter(x => x && x.nom).slice(0, 10);
    PR.iaProp = { id, L: L.map(x => ({ nom: nd(x.nom), qte: Math.max(1, Math.round(Number(x.qte) || 1)), pourquoi: nd(x.pourquoi || '') })) };
    el.innerHTML = `<div class="pr-ia">${j.conseil ? `<p>${E(nd(j.conseil))}</p>` : ''}${PR.iaProp.L.map((x, k) => `<label class="ag-check"><input type="checkbox" data-k="${k}" checked> <span><b>${E(x.nom)}</b>${x.qte > 1 ? ' x' + x.qte : ''}${x.pourquoi ? `<small>${E(x.pourquoi)}</small>` : ''}</span></label>`).join('')}
      ${PR.iaProp.L.length ? `<button class="btn-primary" onclick="prIAAjouter(${id})">Ajouter à ma liste</button>` : '<div class="ag-hint">Rien ne manque.</div>'}</div>`;
  } catch(e){ el.innerHTML = `<div class="ag-hint warn">L'IA n'a pas pu répondre : ${E(e.message || e)}</div>`; }
};
window.prIAAjouter = function(id){
  const p = prGet(id); if(!p || !PR.iaProp || PR.iaProp.id !== id) return;
  const ks = [...document.querySelectorAll('#prIARep input[data-k]:checked')].map(x => Number(x.dataset.k));
  ks.forEach(k => { const x = PR.iaProp.L[k]; if(x) p.items.push({ id: uid(), nom: x.nom, qte: x.qte, pris: false, cat: 'Proposé par l\'IA' }); });
  PR.iaProp = null; prApres(p); agToast(`${ks.length} ajout${ks.length > 1 ? 's' : ''}`);
};

// ---------- Bilan après ----------
window.prBilan = function(id){
  const p = prGet(id); if(!p) return;
  const B = p.bilan || {};
  agSheet('prBil', `<h3>Bilan : ${E(p.titre)}</h3>
    <div class="ag-hint" style="margin-top:0">Pour mieux préparer la prochaine fois.</div>
    <label>Qu'est-ce qui n'a pas servi ?</label>
    <div class="pr-bil">${p.items.filter(i => i.pris).map(i => `<label class="ag-check"><input type="checkbox" data-id="${i.id}" ${(B.inutiles || []).includes(i.nom) ? 'checked' : ''}> ${E(i.nom)}</label>`).join('') || '<div class="ag-hint">Rien n\'était coché.</div>'}</div>
    <label for="prBOubli">Qu'as-tu oublié ou qu'est-ce qui t'a manqué ?</label>
    <input id="prBOubli" value="${E((B.oublis || []).join(', '))}" placeholder="Ex : rallonge électrique, parapluie (sépare par des virgules)">
    <label for="prBNote">Une note pour la prochaine fois</label>
    <input id="prBNote" value="${E(B.note || '')}" placeholder="Ex : partir 1 heure plus tôt">
    ${PR.kits.length ? `<label for="prBKit">Ajouter les oublis à un kit</label><select id="prBKit"><option value="">Non</option>${PR.kits.map(k => `<option value="${k.id}">${E(k.nom)}</option>`).join('')}</select>` : ''}
    <button class="btn-primary" style="margin-top:12px" onclick="prBilanGo(${id})">Enregistrer le bilan</button>
    ${B.score != null ? `<div class="pr-cons" style="margin-top:12px">${prBilanConseils(p).map(c => `<div>${agIcon('bulb', 14)} ${E(c)}</div>`).join('')}</div>` : ''}`);
};
function prBilanConseils(p){
  const B = p.bilan || {}, out = [];
  out.push(`Note de préparation : ${B.score}/100.`);
  if((B.oublis || []).length) out.push(`La prochaine fois, pense à : ${B.oublis.join(', ')}.`);
  if((B.inutiles || []).length) out.push(`Tu peux laisser : ${B.inutiles.join(', ')} (ça allège ton sac).`);
  if(!(B.oublis || []).length && !(B.inutiles || []).length) out.push('Préparation parfaite : garde cette liste comme kit pour la prochaine fois.');
  if(B.note) out.push(B.note);
  return out;
}
window.prBilanGo = async function(id){
  const p = prGet(id); if(!p) return;
  const inutIds = [...document.querySelectorAll('#prBil .pr-bil input:checked')].map(x => x.dataset.id);
  const inutiles = p.items.filter(i => inutIds.includes(i.id)).map(i => i.nom);
  const oublis = nd(document.getElementById('prBOubli').value).split(',').map(s => s.trim()).filter(Boolean);
  const S = prScore(p);
  const score = Math.max(0, Math.min(100, Math.round(100 - oublis.length * 12 - inutiles.length * 4 - (100 - S.pct) / 4)));
  const bilan = { oublis, inutiles, note: nd(document.getElementById('prBNote').value.trim()), score, date: auj() };
  const r = await prMaj(p, { bilan, statut: 'finie' });
  if(!r) return;
  if(r.items.some(i => i.temp)) await prMaj(r, { items: r.items.filter(i => !i.temp) }); // les choses temporaires disparaissent avec l'événement
  const kid = Number((document.getElementById('prBKit') || {}).value) || 0;
  if(kid && oublis.length){ const k = PR.kits.find(x => x.id === kid); if(k) await prKitSauver(k.id, k.nom, k.description, k.items.concat(oublis.filter(o => !k.items.some(i => i.nom.toLowerCase() === o.toLowerCase())).map(o => ({ nom: o, qte: 1 })))); }
  prBilan(id); prRender();
  agToast(`Bilan enregistré : ${score}/100`);
};

// ---------- Mes modèles : ta propre liste de base pour chaque thème ----------
const PR_MOD_LS = 'pr_modeles';

// ----- Titres : en gras, et des boutons pour changer les majuscules d'un coup -----
const prCasse = (mode, s) => {
  s = String(s || '').replace(/\s+/g, ' ').trim();
  if(mode === 'maj') return s.toLocaleUpperCase('fr');
  const bas = s.toLocaleLowerCase('fr');
  if(mode === 'phrase') return bas.charAt(0).toLocaleUpperCase('fr') + bas.slice(1);
  return bas.replace(/(^|[\s\-'’(\/])(\p{L})/gu, (m, a, b) => a + b.toLocaleUpperCase('fr'));
};
const prCasseBtns = id => `<div class="case-btns" role="group" aria-label="Majuscules du titre"><button type="button" onclick="prCasseGo('${id}','maj')" title="Tout en majuscules"><b>AA</b> Majuscules</button><button type="button" onclick="prCasseGo('${id}','phrase')" title="Première lettre en majuscule, le reste en minuscules"><b>Aa</b> Première lettre</button><button type="button" onclick="prCasseGo('${id}','mots')" title="Première lettre de chaque mot en majuscule"><b>Aa Bb</b> Chaque mot</button></div>`;
window.prCasseGo = function(id, mode){
  const el = document.getElementById(id); if(!el || !el.value.trim()) return;
  const v = prCasse(mode, el.value); if(v === el.value) return;
  el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true }));
  const e2 = document.getElementById(id); if(e2) e2.focus();
};
// ----- Photo d'un sac ou d'un endroit -----
// Photo d'un emplacement : on la retrouve même si les majuscules ont changé (Sac Doux / sac doux)
const prLPh = l => { if(!l) return ''; const P = PR.lieuxPhotos || {}; if(P[l]) return P[l]; const k = Object.keys(P).find(x => x.toLowerCase() === String(l).toLowerCase()); return k ? P[k] : ''; };
window.prLPh = prLPh;
const prLieuImg = (l, z) => (l && prLPh(l) ? `<img class="lx-ph" style="width:${z || 26}px;height:${z || 26}px" src="${E(prLPh(l))}" alt="">` : '');
window.prLieuRef = function(){ if(PR.kl && document.getElementById('prKLieuS')) prKitLieu(PR.kl.k, PR.kl.m); prKLieuPhMaj(); };
window.prKLieuPhMaj = function(){
  const b = document.getElementById('prKLieuPh'), l = nd(String((document.getElementById('prKLieu') || {}).value || '').trim());
  if(b) b.innerHTML = l && prLPh(l) ? `<img src="${E(prLPh(l))}" alt="">` : agIcon('camera', 22);
  prKLieuAff();
  if(document.getElementById('prKItems')) prKitItems();
};
// Le bouton « emplacement du kit » : montre l'emplacement choisi (avec sa photo) ou invite à en choisir un
function prKLieuAff(){
  const b = document.getElementById('prKLieuBtn'); if(!b) return;
  const l = nd(String((document.getElementById('prKLieu') || {}).value || '').trim());
  b.innerHTML = l ? `${prLieuImg(l, 34) || agIcon('bag', 18)}<span class="lx-n"><b>${E(l)}</b><small>${E(prChaine(l).length > 1 ? prChemin(l) : 'Touche pour changer')}</small></span>` : `${agIcon('bag', 18)}<span class="lx-n"><b>Choisir l'emplacement</b><small>Parmi ceux que tu as déjà, ou un nouveau</small></span>`;
}
// Choisir l'emplacement du kit parmi ceux qui existent (ou en créer un)
window.prKitLieuKit = function(){
  const cur = nd(String((document.getElementById('prKLieu') || {}).value || '').trim());
  const connus = prEmpNoms();
  const cpt = prCptEmp();
  agSheet('prKLieuK', `<h3>Où est rangé ce kit ?</h3>
    <div class="ag-hint" style="margin-top:0">Choisis un emplacement que tu as déjà, ou crées-en un nouveau. Les emplacements dans un autre sont décalés vers la droite.</div>
    <div class="ph-btns">
      <button type="button" class="ck-big ${cur ? '' : 'ok'}" onclick="prKitLieuKitGo('')">Pas d'emplacement pour l'instant</button>
      ${prArbre(connus).map(({ nom: l, niv }) => `<div class="lx-r" style="margin-left:${Math.min(niv, 6) * 14}px;--lc:${prLCol(l)}"><button type="button" class="ck-big lx-main lx-two ${cur === l ? 'ok' : ''}" onclick="prKitLieuKitGo(${E(JSON.stringify(l))})">${prLieuImg(l, 34) || agIcon('bag', 18)}<span class="lx-n"><b>${E(l)}</b><small>${PR.lieuxDans[l] ? 'dans ' + E(PR.lieuxDans[l]) : 'grand emplacement'} · ${prObjs(cpt[l] || 0)}</small></span></button></div>`).join('') || '<div class="kd-vide">Aucun emplacement pour l\'instant : crée le premier ci-dessous.</div>'}
    </div>
    <label for="prKLieuKN">Un nouvel emplacement</label>
    <div class="kc-add"><input id="prKLieuKN" data-iac-off placeholder="Ex : Sac noir, Carton du placard" onkeydown="if(event.key==='Enter')prKitLieuKitGo(this.value)"><button type="button" onclick="prKitLieuKitGo(document.getElementById('prKLieuKN').value)">Créer et choisir</button></div>`);
};
window.prKitLieuKitGo = function(v){
  v = nd(String(v || '').trim());
  const e = document.getElementById('prKLieu'); if(e){ e.value = v; e.dispatchEvent(new Event('change', { bubbles: true })); }
  if(v && !prEmpNoms().some(x => x.toLowerCase() === v.toLowerCase())) PR.lieuxListe.push(v);
  if(v) prLieuxSauver();
  agCloseSheet('prKLieuK'); prKLieuPhMaj();
};
window.prLieuPhoto = function(l, apres){
  l = nd(String(l || '').trim());
  if(!l){ agToast('Écris d\'abord où c\'est rangé', 'info'); return; }
  const cur = prLPh(l) || null;
  const fin = () => { prLieuxSauver(); if(apres) apres(); };
  const choisir = () => prPhotoSheet({ titre: 'Photo : ' + l, aide: 'Pour reconnaître ce sac ou cet endroit d\'un coup d\'œil.', courant: prLPh(l) || null, taille: 520,
    onPick: d => { PR.lieuxPhotos[l] = d; fin(); agToast('Photo ajoutée'); }, onRemove: () => { delete PR.lieuxPhotos[l]; fin(); } });
  if(cur) prZoom({ src: cur, titre: l, sous: prChaine(l).length > 1 ? prChemin(l) : '', actions: [{ label: 'Recadrer', fn: () => prCrop(cur, d => { PR.lieuxPhotos[l] = d; fin(); }, { taille: 520 }) }, { label: 'Changer la photo', fn: choisir }, { label: 'Retirer', danger: true, fn: () => { delete PR.lieuxPhotos[l]; fin(); } }] });
  else choisir();
};
// ----- Un sac dans un autre sac : « Pochette flash » est rangée dans « Valise noire » -----
const PR_LX_LS = 'pr_lieux';
PR.lieuxDans = PR.lieuxDans || {}; PR.lieuxPhotos = PR.lieuxPhotos || {}; PR.lieuxCouleur = PR.lieuxCouleur || {};
try { PR.lieuxDans = JSON.parse(localStorage.getItem(PR_LX_LS) || '{}') || {}; } catch(e){ PR.lieuxDans = {}; }
try { PR.lieuxPhotos = JSON.parse(localStorage.getItem('pr_lieux_ph') || '{}') || {}; } catch(e){ PR.lieuxPhotos = {}; }
try { PR.lieuxCouleur = JSON.parse(localStorage.getItem('pr_lieux_col') || '{}') || {}; } catch(e){ PR.lieuxCouleur = {}; }
try { PR.bases = JSON.parse(localStorage.getItem('pr_bases') || '{}') || {}; } catch(e){ PR.bases = {}; }
try { PR.lieuxListe = JSON.parse(localStorage.getItem('pr_lieux_liste') || '[]') || []; } catch(e){ PR.lieuxListe = []; }
try { PR.kitPhotos = JSON.parse(localStorage.getItem('pr_kits_ph') || '{}') || {}; } catch(e){ PR.kitPhotos = {}; }
const prPhKit = id => (id && PR.kitPhotos && PR.kitPhotos[id]) || '';
if(!Array.isArray(PR.lieuxListe)) PR.lieuxListe = [];
// Une couleur pour chaque sac : attribuée toute seule, jamais la même que celle d'un autre (tant qu'il en reste), modifiable
const PR_PAL = ['#b4f13c', '#ff9f43', '#4da3ff', '#ff6b9d', '#a98bff', '#2ed3b7', '#ffd23f', '#ff6b5a', '#5ee0ff', '#c49a6c', '#8be0a4', '#e08bf0'];
function prLCol(nom){
  if(!nom) return '';
  if(PR.lieuxCouleur[nom]) return PR.lieuxCouleur[nom];
  const pris = Object.values(PR.lieuxCouleur), libre = PR_PAL.find(c => !pris.includes(c));
  const c = libre || PR_PAL[Object.keys(PR.lieuxCouleur).length % PR_PAL.length];
  PR.lieuxCouleur[nom] = c; clearTimeout(prLCt); prLCt = setTimeout(prLieuxSauver, 700);
  return c;
}
let prLCt = null;
const prLSt = nom => (nom ? ` style="--lc:${prLCol(nom)}"` : '');
const prChaine = l => { const o = []; let c = l; while(c && !o.includes(c) && o.length < 5){ o.push(c); c = PR.lieuxDans[c] || ''; } return o; };
const prGrand = l => { const c = prChaine(l); return c[c.length - 1] || ''; };
const prChemin = l => prChaine(l).join(' › ');
let prAvert = 0;
const prAvertir = m => { if(Date.now() - prAvert > 60000){ prAvert = Date.now(); agToast(m, 'info'); } };
async function prLieuxSauver(){
  try { localStorage.setItem(PR_LX_LS, JSON.stringify(PR.lieuxDans)); localStorage.setItem('pr_lieux_ph', JSON.stringify(PR.lieuxPhotos)); localStorage.setItem('pr_lieux_col', JSON.stringify(PR.lieuxCouleur)); localStorage.setItem('pr_lieux_liste', JSON.stringify(PR.lieuxListe)); localStorage.setItem('pr_kits_ph', JSON.stringify(PR.kitPhotos)); } catch(e){ prAvertir('Mémoire du navigateur pleine : tes photos sont gardées dans « Mes photos »'); }
  prBibMiroir();
  try {
    const u = typeof getCurrentUser === 'function' ? await getCurrentUser() : null; if(!u) return;
    const { data } = await sb.from('user_settings').select('id,user_preferences').eq('user_id', u.id).maybeSingle();
    const prefs = Object.assign({}, (data && data.user_preferences) || {}, { checklist_lieux: PR.lieuxDans, checklist_lieux_photos: PR.lieuxPhotos, checklist_lieux_couleurs: PR.lieuxCouleur, checklist_bases: PR.bases, checklist_lieux_liste: PR.lieuxListe, checklist_kits_photos: PR.kitPhotos });
    const r = data ? await sb.from('user_settings').update({ user_preferences: prefs }).eq('id', data.id) : await sb.from('user_settings').upsert({ user_id: u.id, user_preferences: prefs }, { onConflict: 'user_id' });
    if(r && r.error){ console.warn('lieux', r.error); prAvertir('Photos gardées sur ce téléphone, pas encore envoyées sur ton compte'); }
  } catch(e){ console.warn('lieux', e); prAvertir('Photos gardées sur ce téléphone, pas encore envoyées sur ton compte'); }
}
async function prModelesCharger(){
  try { PR.modeles = JSON.parse(localStorage.getItem(PR_MOD_LS) || '{}') || {}; } catch(e){ PR.modeles = {}; }
  try {
    const u = typeof getCurrentUser === 'function' ? await getCurrentUser() : null;
    if(u){
      const { data } = await sb.from('user_settings').select('user_preferences').eq('user_id', u.id).maybeSingle();
      const lx = data && data.user_preferences && data.user_preferences.checklist_lieux;
      if(lx && typeof lx === 'object'){ PR.lieuxDans = Object.assign({}, lx, PR.lieuxDans); try { localStorage.setItem(PR_LX_LS, JSON.stringify(lx)); } catch(e){} }
      const lc = data && data.user_preferences && data.user_preferences.checklist_lieux_couleurs;
      if(lc && typeof lc === 'object'){ PR.lieuxCouleur = Object.assign({}, lc, PR.lieuxCouleur); try { localStorage.setItem('pr_lieux_col', JSON.stringify(PR.lieuxCouleur)); } catch(e){} }
      const lp = data && data.user_preferences && data.user_preferences.checklist_lieux_photos;
      if(lp && typeof lp === 'object'){ PR.lieuxPhotos = Object.assign({}, lp, PR.lieuxPhotos); try { localStorage.setItem('pr_lieux_ph', JSON.stringify(PR.lieuxPhotos)); } catch(e){} }
      const kp = data && data.user_preferences && data.user_preferences.checklist_kits_photos;
      if(kp && typeof kp === 'object'){ PR.kitPhotos = Object.assign({}, kp, PR.kitPhotos); try { localStorage.setItem('pr_kits_ph', JSON.stringify(PR.kitPhotos)); } catch(e){} }
      const ll = data && data.user_preferences && data.user_preferences.checklist_lieux_liste;
      if(Array.isArray(ll)) PR.lieuxListe = [...new Set(ll.concat(PR.lieuxListe))];
      const bs = data && data.user_preferences && data.user_preferences.checklist_bases;
      if(bs && typeof bs === 'object'){ PR.bases = Object.assign({}, bs, PR.bases); try { localStorage.setItem('pr_bases', JSON.stringify(PR.bases)); } catch(e){} }
      await prBibRestaure();
      const m = data && data.user_preferences && data.user_preferences.checklist_modeles;
      if(m && typeof m === 'object'){ PR.modeles = m; try { localStorage.setItem(PR_MOD_LS, JSON.stringify(m)); } catch(e){} }
    }
  } catch(e){}
}
async function prModelesSauver(){
  try { localStorage.setItem(PR_MOD_LS, JSON.stringify(PR.modeles)); } catch(e){}
  try {
    const u = typeof getCurrentUser === 'function' ? await getCurrentUser() : null; if(!u) return;
    const { data } = await sb.from('user_settings').select('id,user_preferences').eq('user_id', u.id).maybeSingle();
    const prefs = Object.assign({}, (data && data.user_preferences) || {}, { checklist_modeles: PR.modeles });
    if(data) await sb.from('user_settings').update({ user_preferences: prefs }).eq('id', data.id);
    else await sb.from('user_settings').upsert({ user_id: u.id, user_preferences: prefs }, { onConflict: 'user_id' });
  } catch(e){ console.warn('modèles', e); }
}
window.prModelesCharger = prModelesCharger;
window.prModeles = function(){
  agSheet('prMods', `<h3>Mes modèles</h3>
    <div class="ag-hint" style="margin-top:0">Pour chaque thème, une liste de base. Modifie-la une fois (retire ce dont tu n'as jamais besoin, ajoute tes habitudes) : elle sera utilisée à chaque nouvelle checklist de ce thème. Tu peux toujours revenir au modèle d'origine.</div>
    ${PR_THEMES.map(t => `<div class="pr-card" onclick="prModeleEdit('${t.k}')"><div class="ic">${agIcon('note', 18)}</div><div class="d"><b>${E(t.nom)}</b><span>${prModeleListe(t).length} chose${prModeleListe(t).length > 1 ? 's' : ''}${Array.isArray(PR.modeles[t.k]) ? ' · <b class="ck-tag">ta version</b>' : ' · modèle d\'origine'}</span></div>${agIcon('chev', 16)}</div>`).join('')}`);
};
window.prModeleEdit = function(k){
  const th = PR_THEMES.find(x => x.k === k); if(!th) return;
  PR.mm = { k, items: prModeleListe(th).map(x => ({ ...x })) };
  const cats = [...new Set(PR.mm.items.map(x => x.cat))];
  agSheet('prModEd', `<h3>Modèle : ${E(th.nom)}</h3>
    <div class="ag-hint" style="margin-top:0">C'est la liste de départ de tes checklists « ${E(th.nom)} ». Retire, change les quantités ou ajoute.</div>
    <div id="prMMList"></div>
    <div class="ck-add"><input id="prMMNom" placeholder="Ajouter : ex Chargeur" onkeydown="if(event.key==='Enter')prModeleAjout()"><input id="prMMCat" list="prMMCats" placeholder="Catégorie" value="${E(cats[0] || 'Essentiel')}"><datalist id="prMMCats">${cats.map(c => `<option value="${E(c)}">`).join('')}</datalist><button class="ck-big ok" onclick="prModeleAjout()">Ajouter</button></div>
    <button class="ck-big ok" style="margin-top:14px" onclick="prModeleSauver()">Enregistrer mon modèle</button>
    <button class="ck-big" onclick="prModeleOrigine()">Revenir au modèle d'origine</button>`);
  prModeleRender();
};
function prModeleRender(){
  const el = document.getElementById('prMMList'); if(!el || !PR.mm) return;
  const cats = []; PR.mm.items.forEach(x => { if(!cats.includes(x.cat)) cats.push(x.cat); });
  el.innerHTML = cats.map(c => `<div class="ck-grp"><div class="ck-gt"><b>${E(c)}</b></div></div>${PR.mm.items.map((x, i) => x.cat !== c ? '' : `<div class="ck-it"><div class="ck-main" style="cursor:default"><span class="ck-nm"><span class="ck-t" style="background:none">${E(x.nom)}</span><span class="ck-s"><label style="margin:6px 0 0;cursor:pointer;display:flex;align-items:center;gap:8px"><input type="checkbox" style="width:20px;height:20px;margin:0;flex:none;accent-color:var(--accent)" ${x.temp ? 'checked' : ''} onchange="PR.mm.items[${i}].temp=this.checked||undefined"><span>Temporaire (disparaît après l'événement)</span></label></span></span></div>
      <div class="ck-act" style="display:flex"><div class="ck-qty"><button type="button" onclick="prModeleQte(${i},-1)" aria-label="Moins">−</button><b>${Number(x.qte) || 1}</b><button type="button" onclick="prModeleQte(${i},1)" aria-label="Plus">+</button></div><button type="button" class="ck-btn dng" onclick="PR.mm.items.splice(${i},1);prModeleRender()">Retirer</button></div></div>`).join('')}`).join('') || '<div class="ag-empty">Modèle vide : ajoute des choses ci-dessous.</div>';
}
window.prModeleRender = prModeleRender;
window.prModeleQte = function(i, d){ const x = PR.mm.items[i]; if(x){ x.qte = Math.max(1, (Number(x.qte) || 1) + d); prModeleRender(); } };
window.prModeleAjout = function(){
  const n = document.getElementById('prMMNom'), c = document.getElementById('prMMCat'); if(!n || !PR.mm) return;
  const nom = nd(n.value.trim()); if(!nom) return;
  PR.mm.items.push({ cat: nd((c && c.value.trim()) || 'Essentiel'), nom, qte: 1 });
  n.value = ''; prModeleRender(); n.focus();
};
window.prModeleSauver = async function(){
  if(!PR.mm) return;
  PR.modeles[PR.mm.k] = PR.mm.items.map(x => ({ cat: x.cat, nom: x.nom, qte: Number(x.qte) || 1, ...(x.temp ? { temp: true } : {}) }));
  await prModelesSauver();
  agCloseSheet('prModEd'); if(document.getElementById('prMods')) prModeles(); prThemeMaj(); agToast('Ton modèle est enregistré');
};
window.prModeleOrigine = async function(){
  if(!PR.mm) return;
  if(!await prAsk('Revenir au modèle d\'origine ? Ta version modifiée de ce thème sera effacée (tes checklists déjà créées ne changent pas).')) return;
  delete PR.modeles[PR.mm.k]; await prModelesSauver();
  agCloseSheet('prModEd'); if(document.getElementById('prMods')) prModeles(); prThemeMaj(); agToast('Modèle d\'origine remis');
};

// ---------- Mes kits ----------
window.prKits = async function(){
  if(!PR.charge) await prCharger();
  const perm = PR.kits.filter(k => !k.temporaire), temp = PR.kits.filter(k => k.temporaire);
  const carte = k => `<div class="pr-card" onclick="prKitForm(${k.id})"><div class="ic ${prPhKit(k.id) ? 'has-ph' : ''}">${prPhKit(k.id) ? `<img src="${E(prPhKit(k.id))}" alt="">` : agIcon('briefcase', 18)}</div><div class="d"><b>${k.protege !== false ? agIcon('lock', 13) + ' ' : ''}${E(k.nom)}</b><span>${k.items.length} chose${k.items.length > 1 ? 's' : ''} : ${E(k.items.slice(0, 4).map(i => i.nom).join(', '))}${k.items.length > 4 ? '...' : ''}</span>${k.temporaire ? `<small class="ck-tag">Temporaire${k.expire_le ? ' · jusqu\'au ' + E(dateFr(k.expire_le)) : ''}</small>` : ''}</div>${agIcon('chev', 16)}</div>`;
  const lieux = [...new Set(perm.map(k => k.lieu || ''))].sort((a, b) => (a === '' ? 1 : 0) - (b === '' ? 1 : 0) || a.localeCompare(b));
  agSheet('prKits', `<h3>Mes kits</h3>
    <div class="ag-hint" style="margin-top:0">Un kit, c'est un ensemble rangé au même endroit (un sac, un carton). Ex : « Appareil photo » dans le sac noir, avec ses piles et son chargeur. Tu l'ajoutes en un geste à une checklist.</div>
    <button class="ck-big ok" onclick="prKitForm()">+ Nouveau kit</button>
    <button class="ck-big" onclick="prEmpListe()">${agIcon('bag', 16)} Mes emplacements (sacs, cartons, boîtes)</button>
    ${lieux.map(l => { const L = perm.filter(k => (k.lieu || '') === l); return `<div class="ck-grp"><div class="ck-gt"><b>${l ? agIcon('bag', 14) + ' ' + E(l) : 'Sans emplacement'}</b><span class="ck-gc">${L.length}</span></div></div>${L.map(carte).join('')}`; }).join('')}
    ${temp.length ? `<div class="ck-grp"><div class="ck-gt"><b>Temporaires (disparaissent après l'événement)</b><span class="ck-gc">${temp.length}</span></div></div>${temp.map(carte).join('')}` : ''}
    ${!PR.kits.length ? '<div class="ag-empty">Aucun kit pour l\'instant.</div>' : ''}`);
};
PR.kf = null;
window.prKitForm = function(id, o){
  o = o || {};
  const k = id ? PR.kits.find(x => x.id === id) : null;
  PR.kfOpen = new WeakSet(); PR.kq = ''; PR.kv = null; PR.kvs = null;
  PR.kf = { back: o.back || null, prot: k ? k.protege !== false : !(o && o.temp), id: k ? k.id : null, items: k ? JSON.parse(JSON.stringify(prArr(k.items))) : [], addTo: o.addTo || null };
  const temp = k ? !!k.temporaire : !!o.temp, exp = k ? k.expire_le || '' : o.expire || '';
  const lieux = [...new Set(PR.kits.map(x => x.lieu).filter(Boolean))];
  const mat = (typeof EX !== 'undefined' && Array.isArray(EX.mat) ? EX.mat : []).filter(m => m.actif !== false);
  const kitBox = agSheet('prKitF', `<h3>${k ? 'Modifier le kit' : temp ? 'Nouveau kit temporaire' : 'Nouveau kit'}</h3>
    <div class="ck-zone ck-z1"><div class="ck-zt">${agIcon('briefcase', 14)} Le kit</div>
    <label for="prKNom">Nom du kit</label><input id="prKNom" class="ttl-in" value="${E(k ? k.nom : o.nom || '')}" placeholder="Ex : Appareil photo, Mini PC, Kit mariage">${prCasseBtns('prKNom')}
    <div class="kit-phrow"><button type="button" class="ph-mini kit-ph" id="prKitPhB" onclick="prKitPhoto()" aria-label="Photo du kit">${prKitPhHtml()}</button><button type="button" class="ck-big" onclick="prKitPhoto()">Photo du kit</button></div>
    <label>Emplacement (sac, carton, boîte, valise...)</label><input id="prKLieu" type="hidden" value="${E(k ? k.lieu || '' : '')}">
    <button type="button" class="ck-big lx-two" id="prKLieuBtn" onclick="prKitLieuKit()"></button>
    <div class="ph-row" style="margin-top:8px"><div id="prKLieuPh" class="ph-mini" onclick="prLieuPhoto(document.getElementById('prKLieu').value,prKLieuPhMaj)">${k && k.lieu && prLPh(k.lieu) ? `<img src="${E(prLPh(k.lieu))}" alt="">` : agIcon('camera', 22)}</div><button type="button" class="ck-big" onclick="prLieuPhoto(document.getElementById('prKLieu').value,prKLieuPhMaj)">Photo du sac ou de l'endroit</button></div>
    <label for="prKDesc">Description (facultatif)</label><textarea id="prKDesc" rows="2">${E(k ? k.description || '' : '')}</textarea></div>
    <div class="ck-zone"><div class="ck-zt">${agIcon('calendar', 14)} Combien de temps ?</div>
    <label class="ck-tmp" style="margin:0"><input type="checkbox" id="prKTemp" ${temp ? 'checked' : ''} onchange="document.getElementById('prKExp').disabled=!this.checked"> <span>Kit temporaire <small>(pour un événement : il disparaît tout seul après)</small></span></label>
    <div class="pr-2"><div><label for="prKExp">Disparaît après le</label><input id="prKExp" type="date" value="${E(exp)}" ${temp ? '' : 'disabled'}></div><div></div></div></div>
    <div class="ck-zone"><div class="ck-zt">${agIcon('bag', 14)} Ce qu'il contient</div>
    <div id="prKItems" data-iac-off></div>
    <div class="pr-add"><input id="prKAdd" list="prKMat" aria-label="Nom de l'élément à ajouter" placeholder="Nom de l'élément. Ex : Flash AD200" onkeydown="if(event.key==='Enter')prKitAjout()"><input id="prKDet" placeholder="Détail (facultatif)" aria-label="Détail (version, taille...)"><input id="prKQte" type="number" inputmode="numeric" min="1" value="1" aria-label="Quantité"><button class="btn-primary" onclick="prKitAjout()">Ajouter</button></div>
    ${mat.length ? `<div class="ag-hint" style="margin:10px 0 4px">Depuis Mon matériel :</div><div class="ag-pills">${mat.slice(0, 40).map(m => `<button type="button" onclick="prKitAjout(${JSON.stringify(m.nom).replace(/"/g, '&quot;')})">${E(m.nom)}</button>`).join('')}</div>` : ''}
    ${PR.kits.filter(x => !k || x.id !== k.id).length ? `<div class="ag-hint" style="margin:10px 0 4px">Mettre un kit entier dedans (sous-kit) :</div><div class="ag-pills">${PR.kits.filter(x => !k || x.id !== k.id).map(x => `<button type="button" onclick="prSousKit(${x.id})">${E(x.nom)}</button>`).join('')}</div>` : ''}
    </div>
    <button class="ck-big ok" id="prKBtn" style="margin-top:14px" onclick="prKitGo()">Enregistrer le kit</button>
    <div id="prKProt"></div>`);
  if(kitBox && kitBox.setAttribute) kitBox.setAttribute('data-no-draft', '');
  prKitProtUI();
  prKitItems();
  prKitDraftOuvrir(kitBox);
  prKLieuAff();
};
const prMv = (up, down, canUp, canDown) => `<span class="kc-mv"><button type="button" onclick="${up}" aria-label="Monter" title="Monter" ${canUp ? '' : 'disabled'}>${agIcon('up', 18)}</button><button type="button" onclick="${down}" aria-label="Descendre" title="Descendre" ${canDown ? '' : 'disabled'}>${agIcon('down', 18)}</button></span>`;
const prSwapTo = (arr, de, vers) => { if(de === vers || de < 0 || vers < 0 || de >= arr.length || vers >= arr.length) return false; const x = arr.splice(de, 1)[0]; arr.splice(vers, 0, x); return true; };
const prSwap = (arr, i, j) => { if(i < 0 || j < 0 || i >= arr.length || j >= arr.length) return false; const t = arr[i]; arr[i] = arr[j]; arr[j] = t; return true; };
window.prKitMove = function(k, d){ if(prSwap(PR.kf.items, k, k + d)) prKitItems(); };
window.prSousMove = function(k, m, d){ const s = PR.kf.items[k] && PR.kf.items[k].sous; if(s && prSwap(s, m, m + d)) prKitItems(); };
const PR_SOUS_IDEES = ['Batterie', 'Chargeur', 'Piles', 'Câble', 'Carte mémoire', 'Housse'];
// Où est rangée cette chose ? Par défaut : comme le kit (ou comme l'objet du dessus). Sinon : son propre endroit.
function prLieuLabel(k, m, t){
  if(t.lieu) return 'Rangé dans : ' + E(prChemin(t.lieu));
  const kit = (document.getElementById('prKLieu') || {}).value || '';
  const parent = m >= 0 ? PR.kf.items[k].lieu : '';
  if(parent) return 'Comme l\'objet : ' + E(prChemin(parent));
  return kit ? 'Même endroit que le kit : ' + E(prChemin(kit)) : 'Choisir l\'emplacement';
}
// Arbre des emplacements : chaque emplacement avec son niveau (0 = grand emplacement). Sans doublon, sans boucle.
const prCptEmp = () => prEmpCompte(prEmpTout()).total;
function prArbre(noms, exclure){
  const set = new Set(noms.filter(Boolean)), kids = {}, roots = [];
  set.forEach(n => { const p = PR.lieuxDans[n]; if(p && set.has(p) && p !== n) (kids[p] = kids[p] || []).push(n); else roots.push(n); });
  const out = [], vus = new Set();
  const go = (n, d) => { if(vus.has(n)) return; vus.add(n); if(exclure && exclure(n)) return; out.push({ nom: n, niv: d }); (kids[n] || []).sort((a, b) => a.localeCompare(b, 'fr')).forEach(c => go(c, d + 1)); };
  roots.sort((a, b) => a.localeCompare(b, 'fr')).forEach(n => go(n, 0));
  set.forEach(n => go(n, 0));
  return out;
}
window.prKitLieu = function(k, m){
  const t = prKitCible(k, m); if(!t) return;
  PR.kl = { k, m };
  const connus = [...new Set(PR.kits.map(x => x.lieu).filter(Boolean).concat([(document.getElementById('prKLieu') || {}).value || ''], prTousNoeuds(PR.kf.items).map(i => i.lieu), Object.keys(PR.lieuxDans), Object.values(PR.lieuxDans), Object.keys(PR.lieuxPhotos), PR.lieuxListe || []).filter(Boolean))];
  agSheet('prKLieuS', `<h3>Déplacer « ${E(t.nom || 'cette chose')} » vers…</h3>
    <div class="ag-hint" style="margin-top:0">Par défaut, une chose est rangée au même emplacement que son kit. Si elle est ailleurs (un sac, un carton, une boîte, une poche), choisis l'emplacement ici. Les emplacements dans un autre sont décalés vers la droite.</div>
    <div class="ph-btns">
      <button type="button" class="ck-big ${t.lieu ? '' : 'ok'}" onclick="prKitLieuGo('')">Même emplacement que le kit</button>
      ${prArbre(connus).map(({ nom: l, niv }) => `<div class="lx-r" style="margin-left:${Math.min(niv, 6) * 14}px;${l ? '' : ''}--lc:${prLCol(l)}"><button type="button" class="ck-big lx-main lx-two ${t.lieu === l ? 'ok' : ''}" onclick="prKitLieuGo(${E(JSON.stringify(l))})">${prLieuImg(l, 34) || agIcon('bag', 18)}<span class="lx-n"><b>${E(l)}</b><small>${PR.lieuxDans[l] ? 'dans ' + E(PR.lieuxDans[l]) : 'grand emplacement'} · ${prObjs(prCptEmp()[l] || 0)}</small></span></button><button type="button" class="lx-cam" onclick="prEmp(${E(JSON.stringify(l))})" aria-label="Voir le contenu de ${E(l)}" title="Voir ce qu\'il y a dedans">${agIcon('eye', 18)}</button><button type="button" class="lx-cam" onclick="prLieuPhoto(${E(JSON.stringify(l))},prLieuRef)" aria-label="Photo de ${E(l)}" title="Photo">${agIcon('camera', 18)}</button><button type="button" class="lx-cam" onclick="prLieuDans(${E(JSON.stringify(l))})" aria-label="Cet emplacement est dans quoi ?" title="Cet emplacement est dans quoi ?">${agIcon('edit', 18)}</button></div>`).join('')}
    </div>
    <label for="prKLieuN">Un nouvel emplacement</label>
    <div class="kc-add"><input id="prKLieuN" data-iac-off placeholder="Ex : Pochette noire, Carton solide" onkeydown="if(event.key==='Enter')prKitLieuGo(this.value)"><button type="button" onclick="prKitLieuGo(document.getElementById('prKLieuN').value)">Choisir</button></div>`);
};
window.prKitLieuGo = function(v){
  const o = PR.kl || {}, t = prKitCible(o.k, o.m); if(!t) return;
  v = nd(String(v || '').trim());
  (o.lot && o.lot.length ? o.lot : [{ k: o.k, m: o.m }]).forEach(r => { const x = prKitCible(r.k, r.m); if(!x) return; if(v) x.lieu = v; else delete x.lieu; });
  if(o.lot && o.lot.length > 1){ PR.ksm = null; agToast(`${o.lot.length} choses : ${v ? 'rangées dans « ' + v + ' »' : 'même emplacement que le kit'}`); }
  agCloseSheet('prKLieuS'); prKitItems();
  if(v && !(v in PR.lieuxDans)) prLieuDans(v); // première fois : ce sac est-il dans un plus grand sac ?
};
// « Ce sac est lui-même rangé dans… » (ex. pochette flash dans la valise noire)
window.prLieuDans = function(l){
  PR.ld = l;
  const connus = [...new Set(PR.kits.map(x => x.lieu).filter(Boolean).concat(Object.keys(PR.lieuxDans), Object.values(PR.lieuxDans), PR.lieuxListe || []))].filter(x => x && x !== l && !prChaine(x).includes(l));
  const cur = PR.lieuxDans[l] || '';
  agSheet('prKLieuD', `<h3>« ${E(l)} » est dans quel emplacement ?</h3>
    <div class="ag-hint" style="margin-top:0">Si cet emplacement est lui-même dans un plus grand (une valise, un carton, un sac), dis-le : tu sauras où le trouver.</div>
    <div class="kd-sec" style="margin-top:4px">Couleur de l'emplacement</div>
    <div class="lc-pal">${PR_PAL.map(c => { const qui = Object.keys(PR.lieuxCouleur).find(n => n !== l && PR.lieuxCouleur[n] === c); return `<button type="button" class="lc-sw ${PR.lieuxCouleur[l] === c || (!PR.lieuxCouleur[l] && prLCol(l) === c) ? 'on' : ''} ${qui ? 'used' : ''}" style="--c:${c}" onclick="prLieuColGo('${c}')" title="${qui ? 'Déjà utilisée par ' + E(qui) : 'Libre'}"></button>`; }).join('')}<label class="lc-sw lc-own" title="Autre couleur"><input type="color" value="${E(prLCol(l))}" onchange="prLieuColGo(this.value)"><span>+</span></label></div>
    <div class="kd-note" style="margin:6px 0 12px">Un point sur une couleur = déjà prise par un autre emplacement. Tu peux la choisir quand même.</div>
    <div class="ph-row"><div class="ph-mini" id="prLDPh" onclick="prLieuPhoto(PR.ld,prLDPhMaj)">${prLPh(l) ? `<img src="${E(prLPh(l))}" alt="">` : agIcon('camera', 22)}</div><button type="button" class="ck-big" onclick="prLieuPhoto(PR.ld,prLDPhMaj)">Photo de « ${E(l)} »</button></div>
    <div class="ph-btns" style="margin-top:12px">
      <button type="button" class="ck-big ${cur ? '' : 'ok'}" onclick="prLieuDansGo('')">Dans rien : c'est un grand emplacement</button>
      ${connus.map(x => `<div class="lx-r"><button type="button" class="ck-big lx-main ${cur === x ? 'ok' : ''}" onclick="prLieuDansGo(${E(JSON.stringify(x))})">${prLieuImg(x, 30) || agIcon('bag', 16)} ${E(x)}</button><button type="button" class="lx-cam" onclick="prLieuPhoto(${E(JSON.stringify(x))},prLDRef)" aria-label="Photo de ${E(x)}">${agIcon('camera', 18)}</button></div>`).join('')}
    </div>
    <div class="ph-btns" style="margin-top:12px"><button type="button" class="ck-big" onclick="prLxRenom(PR.ld)">${agIcon('edit', 16)} Changer le nom de « ${E(l)} »</button><button type="button" class="ck-big dng" onclick="prLxSupprimer([PR.ld])">${agIcon('trash', 16)} Supprimer « ${E(l)} »</button></div>
    <label for="prLDN">Un autre emplacement plus grand</label>
    <div class="kc-add"><input id="prLDN" data-iac-off placeholder="Ex : Valise noire, Carton du placard" onkeydown="if(event.key==='Enter')prLieuDansGo(this.value)"><button type="button" onclick="prLieuDansGo(document.getElementById('prLDN').value)">Choisir</button></div>`);
};
window.prLDRef = function(){ if(PR.ld && document.getElementById('prKLieuD')) prLieuDans(PR.ld); prKLieuPhMaj(); };
window.prLieuColGo = function(c){ const l = PR.ld; if(!l) return; PR.lieuxCouleur[l] = c; prLieuxSauver(); prLieuDans(l); prKitItems(); };
window.prLDPhMaj = function(){ const b = document.getElementById('prLDPh'), l = PR.ld; if(b) b.innerHTML = l && prLPh(l) ? `<img src="${E(prLPh(l))}" alt="">` : agIcon('camera', 22); };
window.prLieuDansGo = function(v){
  const l = PR.ld; if(!l) return;
  v = nd(String(v || '').trim());
  if(v && (v === l || prChaine(v).includes(l))){ agToast('Un emplacement ne peut pas être dans lui-même ni dans ce qu\'il contient', 'info'); return; }
  PR.lieuxDans[l] = v; prLieuxSauver();
  agCloseSheet('prKLieuD'); prKitItems(); agToast(v ? `« ${l} » est dans « ${v} »` : `« ${l} » : grand emplacement`);
};
// Le sac de cette chose, et le grand sac qui le contient : une photo pour chacun
function prLieuEff(k, m, t){
  if(t.lieu) return t.lieu;
  const ch = prCh(m);
  if(ch.length){ let par = PR.kf.items[k]; const anc = [par]; for(const j of ch.slice(0, -1)){ par = par && prArr(par.sous)[j]; anc.push(par); } for(let a = anc.length - 1; a >= 0; a--) if(anc[a] && anc[a].lieu) return anc[a].lieu; }
  return nd(String((document.getElementById('prKLieu') || {}).value || '').trim());
}
function prLieuxPhotosHtml(l, petit){
  const ch = prChaine(l); if(!ch.length) return '';
  return `<div class="kc-lph ${petit ? 'sm' : ''}">${ch.map(n => `<button type="button" class="kc-lp ${prLPh(n) ? 'has' : ''}" onclick="prLieuPhoto(${E(JSON.stringify(n))},prKLieuPhMaj)" title="Photo : ${E(n)}">${prLieuImg(n, 34) || `<span class="kc-lpc">${agIcon('camera', 16)}</span>`}<span>${E(n)}</span></button>`).join('')}</div>`;
}
// ----- Éditeur de kit : une liste simple + un écran complet par objet (et par élément dedans) -----
PR.kfOpen = PR.kfOpen || new WeakSet();
PR.kq = '';
const prInit = s => String(s || '?').trim().charAt(0).toUpperCase() || '?';
// Adressage dans l'éditeur de kit : k = l'objet, m = -1 (l'objet lui-même), un nombre (élément dedans) ou un chemin « 0.2.1 » (dedans de dedans, sans limite)
const prCh = m => typeof m === 'string' ? (m === '-1' || m === '' ? [] : m.split('.').map(Number)) : (m == null || m < 0 ? [] : [m]);
const prEstSous = m => prCh(m).length > 0;
const prCle = ch => ch.length === 1 ? ch[0] : ch.join('.');
const prQm = m => typeof m === 'string' ? `'${m}'` : m;
function prNoeud(k, m){ let t = PR.kf && PR.kf.items[k]; for(const j of prCh(m)){ if(!t) return null; t = prArr(t.sous)[j]; } return t || null; }
// Où est cette chose : son parent (null = elle est un objet du kit), la liste où elle se trouve, et sa place
function prPere(k, m){ const ch = prCh(m); if(!ch.length) return { par: null, arr: PR.kf.items, i: k }; let par = PR.kf.items[k]; for(const j of ch.slice(0, -1)) par = prArr(par.sous)[j]; return { par, arr: par ? prArr(par.sous) : [], i: ch[ch.length - 1] }; }
const prCible2 = (k, m) => prNoeud(k, m);
// Tous les éléments du kit en arbre (pour choisir où mettre quelque chose)
function prKArbre(){ const out = []; (PR.kf ? PR.kf.items : []).forEach((o, k) => { out.push({ t: o, k, m: -1, niv: 0 }); const f = (par, ch, niv) => { if(niv > 12) return; prArr(par.sous).forEach((x, j) => { const c = ch.concat(j); out.push({ t: x, k, m: prCle(c), niv }); f(x, c, niv + 1); }); }; f(o, [], 1); }); return out; }
function prLieuTxt(k, m, t){ const l = prLieuEff(k, m, t); return l ? prChemin(l) : ''; }
// Où ? : le chemin avec une photo (ou un appareil photo) pour chaque sac
const prCheminHtml = l => { const ch = prChaine(l); if(!ch.length) return '<span class="kd-vide">Pas encore d\'emplacement choisi</span>'; return ch.map((n, i) => `${i ? '<span class="kd-ar">›</span>' : ''}<button type="button" class="kd-c ${prLPh(n) ? 'has' : ''}"${prLSt(n)} onclick="prLieuPhoto(${E(JSON.stringify(n))},prKitItems)" title="Photo : ${E(n)}">${prLieuImg(n, 30) || `<span class="kd-cc">${agIcon('camera', 15)}</span>`}<span>${E(n)}</span></button>`).join(''); };
function prKitRows(){
  const q = PR.kq.trim().toLowerCase();
  const rows = PR.kf.items.map((i, k) => ({ i, k })).filter(({ i, k }) => !q || [i.nom, i.detail, prLieuTxt(k, -1, i), ...prArr(i.sous).map(x => x.nom)].join(' ').toLowerCase().includes(q));
  if(!PR.kf.items.length) return '<div class="ag-hint">Ajoute les choses de ce kit avec le champ « Ajouter » plus bas. Tu pourras ensuite ouvrir chaque objet pour y mettre des éléments dedans.</div>';
  if(!rows.length) return '<div class="ag-hint">Aucun objet ne correspond.</div>';
  return rows.map(({ i, k }) => {
    const sous = prArr(i.sous), q2 = Number(i.qte) || 1, l = prLieuEff(k, -1, i);
    return `<button type="button" class="kl-row ${prKSelOn(-1, k) ? 'sel' : ''}"${prLSt(l ? prChaine(l)[0] : '')} onclick="${PR.ksm && PR.ksm.k === -1 ? `prKSel(-1,${k})` : `prKObjOpen(${k})`}">${PR.ksm && PR.ksm.k === -1 ? `<span class="kd-ck ${prKSelOn(-1, k) ? 'on' : ''}"></span>` : ''}${i.photo ? `<img class="kl-ph" src="${E(i.photo)}" alt="">` : `<span class="kl-ph kl-pi">${E(prInit(i.nom))}</span>`}
      <span class="kl-t"><b>${E(i.nom || 'Sans nom')}${i.detail ? ` <small>${E(i.detail)}</small>` : ''}</b><span class="kl-w">${l ? `<i class="lc-dot"></i>` + E(prChemin(l)) : 'Pas encore d\'emplacement'}</span>${prCompVu(i)}</span>
      ${i.de_kit ? `<span class="kl-b kl-sk">sous-kit</span>` : ''}${sous.length ? `<span class="kl-b">${sous.length} dedans</span>` : ''}${prCompBadge(i)}${q2 > 1 ? `<span class="kl-b">×${q2}</span>` : ''}<span class="kl-chev">${agIcon('chev', 18)}</span></button>`;
  }).join('');
}
window.prKitFiltre = function(v){ PR.kq = v || ''; const e = document.getElementById('prKList'); if(e) e.innerHTML = prKitRows(); };
function prKitItems(){
  const el = document.getElementById('prKItems'); if(!el || !PR.kf) return;
  const mat = (typeof EX !== 'undefined' && Array.isArray(EX.mat) ? EX.mat : []).filter(m => m.actif !== false);
  const n = PR.kf.items.length;
  el.innerHTML = '<datalist id="prKMat">' + mat.map(m => `<option value="${E(m.nom)}">`).join('') + '</datalist>'
    + (n > 4 ? `<div class="kl-search">${agIcon('search', 18)}<input id="prKQ" data-iac-off type="search" placeholder="Retrouver un objet…" value="${E(PR.kq)}" oninput="prKitFiltre(this.value)"><b>${n} objets</b></div>` : (n ? `<div class="kl-count">${n} objet${n > 1 ? 's' : ''} · touche pour modifier, maintiens et glisse pour déplacer</div>` : ''))
    + (n > 1 ? `<button type="button" class="kd-chg kd-multi" onclick="prKMulti(-1)">${PR.ksm && PR.ksm.k === -1 ? 'Annuler la sélection' : 'Choisir plusieurs objets'}</button>` : '')
    + (PR.ksm && PR.ksm.k === -1 ? prKBar() : '')
    + `<div id="prKList">${prKitRows()}</div>`;
  prKitDraftSave();
  prKObjRefresh();
}


// ----- Compléments : ce qui part TOUJOURS avec un élément (ex. le câble d'un disque dur externe). Chaque complément est une copie, propre à son élément. -----
// Ligne bien visible : ce qui part toujours avec la chose (ex. « + Avec : Câble HDMI »)
const prCompVu = t => { const L = prArr(t && t.comp).filter(c => c && c.nom); return L.length ? `<span class="kl-cl">+ Avec : ${L.map(c => E(c.nom) + ((Number(c.qte) || 1) > 1 ? ' ×' + Number(c.qte) : '')).join(', ')}</span>` : ''; };
const prCompBadge = t => { const n = prArr(t && t.comp).filter(c => c && c.nom).length; return n ? `<span class="kl-b kl-cp">+ ${n} complément${n > 1 ? 's' : ''}</span>` : ''; };
const prCiId = (k, m) => `prCi_${k}_${m < 0 ? 'o' : m}`;
function prKCompSec(k, m, t){
  const L = prArr(t.comp);
  return `<div class="kd-sec">Complément · ${L.length}</div><div class="kd-pan">
    <div class="kd-note" style="margin:0 0 8px">Ce qui part toujours avec « ${E(t.nom || 'cet élément')} » (ex. le câble d'un disque dur). Dans la checklist, on ne peut pas le cocher « pris » sans son complément.</div>
    ${L.map((c, j) => `<div class="kd-cp"><span class="kd-cpn"><i class="kd-plus">+</i><b>${E(c.nom)}</b>${c.detail ? ` <small>${E(c.detail)}</small>` : ''}</span><span class="kc-qty kd-cq"><button type="button" onclick="prCompQte(${k},${prQm(m)},${j},-1)" aria-label="Moins">−</button><b>${Number(c.qte) || 1}</b><button type="button" onclick="prCompQte(${k},${prQm(m)},${j},1)" aria-label="Plus">+</button></span><button type="button" class="kd-cpx" onclick="prCompSuppr(${k},${prQm(m)},${j})" aria-label="Retirer ce complément">${agIcon('trash', 16)}</button></div>`).join('') || '<div class="kd-vide">Pas de complément.</div>'}
    <div class="kc-add"><input id="${prCiId(k, m)}" data-iac-off placeholder="+ Ex : Câble USB-C" onkeydown="if(event.key==='Enter')prCompAjout(${k},${prQm(m)})"><button type="button" onclick="prCompAjout(${k},${prQm(m)})">Ajouter</button></div>
    <button type="button" class="kd-act kd-act2" onclick="prCompChoix(${k},${prQm(m)})">${agIcon('copy', 16)} Choisir un élément existant (en copie)</button></div>`;
}
window.prCompAjout = function(k, m, nom){
  const t = prCible2(k, m); if(!t) return;
  const inp = document.getElementById(prCiId(k, m)), n = nd(String(nom || (inp ? inp.value : '')).trim()); if(!n) return;
  t.comp = prArr(t.comp);
  const ex = t.comp.find(c => c.nom.toLowerCase() === n.toLowerCase() && !c.detail);
  if(ex) ex.qte = (Number(ex.qte) || 1) + 1; else t.comp.push({ nom: n, qte: 1 });
  prKitItems(); agToast(`« ${n} » part maintenant avec « ${t.nom} »`);
};
window.prCompQte = function(k, m, j, d){ const t = prCible2(k, m), c = t && prArr(t.comp)[j]; if(c){ c.qte = Math.max(1, (Number(c.qte) || 1) + d); prKitItems(); } };
window.prCompSuppr = function(k, m, j){ const t = prCible2(k, m); if(!t || !prArr(t.comp)[j]) return; t.comp.splice(j, 1); if(!t.comp.length) delete t.comp; prKitItems(); };
// Choisir un élément qui existe déjà dans un kit : il est COPIÉ comme complément (l'original ne bouge pas)
window.prCompChoix = function(k, m){
  const t = prCible2(k, m); if(!t) return;
  const vus = new Set(), L = [];
  const add = (x, kit) => { if(!x || !x.nom || x === t) return; const cle = x.nom.toLowerCase() + '|' + (x.detail || '').toLowerCase(); if(vus.has(cle)) return; vus.add(cle); L.push({ nom: x.nom, detail: x.detail || '', photo: x.photo || '', kit }); };
  const kitNom = (document.getElementById('prKNom') || {}).value || 'ce kit';
  prTousNoeuds(PR.kf.items).forEach(i => add(i, kitNom));
  PR.kits.filter(x => !PR.kf || x.id !== PR.kf.id).forEach(kt => prTousNoeuds(kt.items).forEach(i => add(i, kt.nom)));
  PR.cpCand = L;
  agSheet('prKComp', `<h3>Complément de « ${E(t.nom)} »</h3>
    <div class="ag-hint" style="margin-top:0">Touche un élément : il est copié comme complément. L'original reste où il est.</div>
    <div class="kl-search">${agIcon('search', 18)}<input id="prKCq" data-iac-off type="search" placeholder="Retrouver un élément…" oninput="prCompFiltre(this.value)"></div>
    <div id="prKCl" class="ph-btns">${L.map((x, i) => `<button type="button" class="ck-big kcl-r" data-n="${E((x.nom + ' ' + x.kit).toLowerCase())}" onclick="prCompChoisi(${k},${m},${i})"><span class="lx-n"><b>${E(x.nom)}${x.detail ? ` <small>${E(x.detail)}</small>` : ''}</b><small>${E(x.kit)}</small></span></button>`).join('') || '<div class="kd-vide">Aucun autre élément pour l\'instant.</div>'}</div>`);
};
window.prCompFiltre = function(v){ v = String(v || '').toLowerCase().trim(); document.querySelectorAll('#prKCl .kcl-r').forEach(b => { b.style.display = !v || b.dataset.n.includes(v) ? '' : 'none'; }); };
window.prCompChoisi = function(k, m, i){
  const t = prCible2(k, m), x = (PR.cpCand || [])[i]; if(!t || !x) return;
  t.comp = prArr(t.comp);
  const ex = t.comp.find(c => c.nom.toLowerCase() === x.nom.toLowerCase() && (c.detail || '') === x.detail);
  if(ex) ex.qte = (Number(ex.qte) || 1) + 1; else t.comp.push({ nom: x.nom, qte: 1, ...(x.detail ? { detail: x.detail } : {}), ...(x.photo ? { photo: x.photo } : {}) });
  agCloseSheet('prKComp'); prKitItems(); agToast(`« ${x.nom} » copié comme complément de « ${t.nom} »`);
};


// ----- Contenu d'un emplacement : tout ce qui est rangé dedans (tous kits mélangés) + les emplacements plus petits -----
// Les kits enregistrés, avec le kit en cours de modification à la place de sa version enregistrée
function prKitsPourEmp(){
  const L = PR.kits.map(k => (PR.kf && PR.kf.id === k.id) ? { ...k, nom: (document.getElementById('prKNom') || {}).value || k.nom, lieu: (document.getElementById('prKLieu') || {}).value || k.lieu, items: PR.kf.items } : k);
  if(PR.kf && !PR.kf.id && document.getElementById('prKitF')) L.push({ id: 0, nom: (document.getElementById('prKNom') || {}).value || 'Nouveau kit', lieu: (document.getElementById('prKLieu') || {}).value || '', items: PR.kf.items });
  return L;
}
function prEmpTout(){
  const out = [];
  prKitsPourEmp().forEach(k => {
    const kl = nd(String(k.lieu || '').trim()), kn = k.nom || 'Kit';
    prArr(k.items).forEach(i => {
      const li = i.lieu || kl;
      out.push({ nom: i.nom, detail: i.detail || '', qte: Number(i.qte) || 1, kit: kn, lieu: li, type: '' });
      prArr(i.comp).forEach(c => out.push({ nom: c.nom, detail: c.detail || '', qte: Number(c.qte) || 1, kit: kn, lieu: c.lieu || li, type: 'comp', de: i.nom }));
      const dedans = (par, lp, n) => { if(n > 12) return; prArr(par.sous).forEach(x => {
        const lx = x.lieu || lp;
        out.push({ nom: x.nom, detail: x.detail || '', qte: Number(x.qte) || 1, kit: kn, lieu: lx, type: 'dedans', de: par.nom });
        prArr(x.comp).forEach(c => out.push({ nom: c.nom, detail: c.detail || '', qte: Number(c.qte) || 1, kit: kn, lieu: c.lieu || lx, type: 'comp', de: x.nom }));
        dedans(x, lx, n + 1);
      }); };
      dedans(i, li, 0);
    });
  });
  return out;
}
// Tous les emplacements connus
function prEmpNoms(tout){
  return [...new Set([].concat(Object.keys(PR.lieuxDans), Object.values(PR.lieuxDans), Object.keys(PR.lieuxPhotos), PR.lieuxListe || [], (tout || prEmpTout()).map(x => x.lieu)).filter(Boolean))];
}
window.prEmpNoms = prEmpNoms;
// Compteur : objets rangés directement dans chaque emplacement, et au total (avec tout ce qui est dans ses petits emplacements)
function prEmpCompte(tout){
  const noms = prEmpNoms(tout), direct = {}, total = {};
  noms.forEach(n => { direct[n] = 0; total[n] = 0; });
  tout.forEach(x => { if(x.lieu){ direct[x.lieu] = (direct[x.lieu] || 0) + x.qte; } });
  Object.keys(direct).forEach(n => { prChaine(n).forEach(a => { total[a] = (total[a] || 0) + direct[n]; }); });
  return { noms, direct, total };
}
const prObjs = n => `${n} objet${n > 1 ? 's' : ''}`;
const prEmpLigne = (n, sous, cnt) => `<button type="button" class="kl-row emp-r ${PR.empSel && PR.empSel.has(n) ? 'sel' : ''}" data-n="${E(n)}"${prLSt(n)} onclick="${PR.empSel ? `prEmpCoche(${E(JSON.stringify(n))})` : `prEmp(${E(JSON.stringify(n))})`}">${PR.empSel ? `<span class="kd-ck ${PR.empSel.has(n) ? 'on' : ''}"></span>` : ''}${prLieuImg(n, 40) || `<span class="kl-ph kl-pi">${agIcon('bag', 18)}</span>`}<span class="kl-t"><b>${E(n)}</b><span class="kl-w">${sous}</span></span><span class="kl-b">${prObjs(cnt)}</span><span class="kl-chev">${agIcon('chev', 18)}</span></button>`;
window.prEmp = function(nom){
  const tout = prEmpTout(), C = prEmpCompte(tout), ch = prChaine(nom).slice().reverse();
  const direct = tout.filter(x => x.lieu === nom);
  const petits = C.noms.filter(n => PR.lieuxDans[n] === nom && n !== nom).sort((a, b) => a.localeCompare(b, 'fr'));
  const parKit = {}; direct.forEach(x => { (parKit[x.kit] = parKit[x.kit] || []).push(x); });
  const ligne = x => `<div class="emp-it"><b>${E(x.nom)}${x.detail ? ` <small>${E(x.detail)}</small>` : ''}</b>${x.type ? `<span class="emp-de">${x.type === 'comp' ? 'Complément de' : 'Dedans :'} ${E(x.de)}</span>` : ''}${x.qte > 1 ? `<span class="kl-b">×${x.qte}</span>` : ''}</div>`;
  agSheet('prEmp', `<h3>${E(nom)}</h3>
    <div class="emp-path">${ch.map((n, i) => i === ch.length - 1 ? `<b>${E(n)}</b>` : `<button type="button" onclick="prEmp(${E(JSON.stringify(n))})">${E(n)}</button><span class="kd-ar">›</span>`).join('')}</div>
    <div class="emp-cnt"><b>${prObjs(C.total[nom] || 0)}</b><span>${C.direct[nom] ? `dont ${C.direct[nom]} directement dedans` : 'rien directement dedans'}${petits.length ? ` · ${petits.length} petit${petits.length > 1 ? 's' : ''} emplacement${petits.length > 1 ? 's' : ''}` : ''}</span></div>
    ${petits.length ? `<div class="kd-sec">Emplacements dedans</div><div class="kd-pan">${petits.map(n => prEmpLigne(n, 'dans « ' + E(nom) + ' »', C.total[n] || 0)).join('')}</div>` : ''}
    <div class="kd-sec">Directement dedans · ${direct.length}</div>
    <div class="kd-pan">${Object.keys(parKit).map(kn => `<div class="emp-kit">${agIcon('briefcase', 14)} Kit « ${E(kn)} »</div>${parKit[kn].map(ligne).join('')}`).join('') || '<div class="kd-vide">Vide pour l\'instant : il reste de la place.</div>'}</div>
    <div class="ph-btns" style="margin-top:12px">
      <button type="button" class="ck-big" onclick="prLieuDans(${E(JSON.stringify(nom))})">${agIcon('bag', 16)} Déplacer cet emplacement ou changer sa photo</button>
      <button type="button" class="ck-big" onclick="prLxRenom(${E(JSON.stringify(nom))})">${agIcon('edit', 16)} Changer le nom</button>
      <button type="button" class="ck-big dng" onclick="prLxSupprimer([${E(JSON.stringify(nom))}])">${agIcon('trash', 16)} Supprimer cet emplacement</button>
    </div>`);
};
// ----- Mes photos : chaque photo prise est gardée dans la mémoire du téléphone (IndexedDB) pour la réutiliser, même si l'objet est supprimé -----
const PR_IDB = 'hz_prep_photos';
function prIdb(){
  if(PR.idbP) return PR.idbP;
  PR.idbP = new Promise((ok, ko) => { try { const r = indexedDB.open(PR_IDB, 1); r.onupgradeneeded = () => { r.result.createObjectStore('b', { keyPath: 'id' }); r.result.createObjectStore('m'); }; r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); } catch(e){ ko(e); } }).catch(() => null);
  return PR.idbP;
}
async function prIdbTx(store, mode, fn){
  const db = await prIdb(); if(!db) return null;
  return new Promise(ok => { try { const tx = db.transaction(store, mode), r = fn(tx.objectStore(store)); tx.oncomplete = () => ok(r && 'result' in r ? r.result : true); tx.onerror = tx.onabort = () => ok(null); } catch(e){ ok(null); } });
}
const prSig = d => d.length + ':' + d.slice(-48);
window.prBibAjout = async function(d, nom){ if(!d || typeof d !== 'string' || d.indexOf('data:image') !== 0) return; await prIdbTx('b', 'readwrite', st => st.put({ id: prSig(d), d, nom: nom || '', t: Date.now() })); };
window.prBibListe = async function(){ const r = await prIdbTx('b', 'readonly', st => st.getAll()); return (r || []).sort((a, b) => b.t - a.t); };
function prBibMiroir(){ prIdbTx('m', 'readwrite', st => st.put(JSON.stringify(PR.lieuxPhotos || {}), 'lieuxPhotos')); }
// Au démarrage : une photo d'emplacement qui manque (cache vidé, compte pas à jour) est remise depuis la mémoire du téléphone
async function prBibRestaure(){
  const r = await prIdbTx('m', 'readonly', st => st.get('lieuxPhotos')); if(!r || typeof r !== 'string') return;
  try { const o = JSON.parse(r); let n = 0; Object.keys(o).forEach(k => { if(o[k] && !prLPh(k)){ PR.lieuxPhotos[k] = o[k]; n++; } }); if(n){ try { localStorage.setItem('pr_lieux_ph', JSON.stringify(PR.lieuxPhotos)); } catch(e){} } } catch(e){}
}
// Toutes les photos déjà présentes dans l'app (emplacements, kits, checklists) sont aussi proposées
function prBibExistantes(){
  const L = [], add = (d, nom) => { if(d && typeof d === 'string' && d.indexOf('data:image') === 0) L.push({ d, nom: nom || '' }); };
  Object.keys(PR.lieuxPhotos || {}).forEach(k => add(PR.lieuxPhotos[k], k));
  const un = (t, kit) => { if(!t) return; add(t.photo, t.nom); prArr(t.comp).forEach(c => add(c.photo, c.nom)); };
  (PR.kits || []).forEach(k => prTousNoeuds(k.items).forEach(i => un(i)));
  (PR.preps || []).forEach(p => prArr(p.items).forEach(i => un(i)));
  return L;
}
window.prBibOuvrir = async function(){
  const o = PR.ph; if(!o) return;
  for(const x of prBibExistantes()) await prBibAjout(x.d, x.nom);
  const L = await prBibListe(); PR.bibL = L;
  agSheet('prBib', `<h3>Mes photos</h3>
    <div class="ag-hint" style="margin-top:0">Toutes tes photos d'objets et d'emplacements sont gardées ici, sur ce téléphone. Touche-en une pour la remettre.</div>
    <div class="bib-g">${L.map((x, i) => `<div class="bib-c"><button type="button" class="bib-i" onclick="prBibChoisi(${i})" aria-label="Utiliser cette photo"><img src="${E(x.d)}" alt=""><span>${E(String(x.nom || '').replace(/^Photo : /, ''))}</span></button><button type="button" class="bib-x" onclick="prBibRetire(${i})" aria-label="Enlever de mes photos">${agIcon('trash', 14)}</button></div>`).join('') || '<div class="kd-vide">Aucune photo gardée pour l\'instant. Prends une première photo.</div>'}</div>`);
};
window.prBibChoisi = function(i){ const x = (PR.bibL || [])[i], o = PR.ph; if(!x || !o) return; agCloseSheet('prBib'); agCloseSheet('prPhC'); if(o.onPick) o.onPick(x.d); };
window.prBibRetire = async function(i){
  const x = (PR.bibL || [])[i]; if(!x) return;
  if(!await agConfirm('Enlever cette photo de « Mes photos » ? Elle reste là où elle est déjà utilisée.')) return;
  await prIdbTx('b', 'readwrite', st => st.delete(x.id)); PR.bibL.splice(i, 1);
  const g = document.querySelector('#prBib .bib-g'); if(g){ const c = g.children[i]; if(c) c.remove(); }
};

// ----- Créer un emplacement à l'avance (nom + photo + où il est rangé), puis le réutiliser partout -----
window.prLxNouv = function(){
  const noms = prEmpNoms().sort((a, b) => a.localeCompare(b, 'fr'));
  agSheet('prLxN', `<h3>Nouvel emplacement</h3>
    <div class="ag-hint" style="margin-top:0">Un sac, un carton, une boîte, une valise. Crée-le une seule fois avec sa photo : tu le choisis ensuite pour n'importe quel objet, sans refaire de photo.</div>
    <label for="prLnNom">Nom</label><input id="prLnNom" data-iac-off placeholder="Ex : Sac doux slim, Carton du placard" autocomplete="off">
    <div class="ph-row" style="margin-top:8px"><div class="ph-mini" id="prLnPh" onclick="prLnPhoto()">${agIcon('camera', 22)}</div><button type="button" class="ck-big" onclick="prLnPhoto()">Photo de cet emplacement</button></div>
    <label for="prLnDans">Rangé dans (facultatif)</label>
    <select id="prLnDans"><option value="">Dans rien : c'est un grand emplacement</option>${noms.map(n => `<option value="${E(n)}">${E(prChemin(n))}</option>`).join('')}</select>
    <button type="button" class="ck-big ok" style="margin-top:14px" onclick="prLxNouvGo()">Créer l'emplacement</button>`);
};
window.prLnPhoto = function(){
  const n = nd(String((document.getElementById('prLnNom') || {}).value || '').trim());
  prLieuPhoto(n, () => { const b = document.getElementById('prLnPh'); if(b) b.innerHTML = prLPh(n) ? `<img src="${E(prLPh(n))}" alt="">` : agIcon('camera', 22); });
};
window.prLxNouvGo = function(){
  const n = nd(String((document.getElementById('prLnNom') || {}).value || '').trim()), par = nd(String((document.getElementById('prLnDans') || {}).value || '').trim());
  if(!n){ agToast('Écris d\'abord le nom de l\'emplacement', 'info'); return; }
  if(par && (par === n || prChaine(par).includes(n))){ agToast('Un emplacement ne peut pas être rangé dans lui-même', 'info'); return; }
  if(!prEmpNoms().some(x => x.toLowerCase() === n.toLowerCase())) PR.lieuxListe.push(n);
  if(par) PR.lieuxDans[n] = par;
  prLieuxSauver(); agCloseSheet('prLxN'); agToast(`Emplacement « ${n} » créé`);
  if(document.getElementById('prEmp')) prEmpListe();
};
// ----- Gérer un emplacement : changer son nom, le supprimer (un ou plusieurs), voir ce qu'il y a dedans -----
const prMemeNom = (a, b) => String(a || '').toLowerCase() === String(b || '').toLowerCase();
// Parcourt tout ce qui range des choses (kits et checklists) ; renvoie ce qui a changé pour l'enregistrer
function prLxParcours(fn){
  const kitsM = [], prepsM = [];
  PR.kits.forEach(k => { let ch = false; const t = o => { if(o && o.lieu && fn(o, 'lieu')) ch = true; prArr(o && o.comp).forEach(t); prArr(o && o.sous).forEach(t); }; if(k.lieu && fn(k, 'lieu')) ch = true; prArr(k.items).forEach(t); if(ch) kitsM.push(k); });
  PR.preps.forEach(p => { let ch = false; prArr(p.items).forEach(i => { if(i.lieu && fn(i, 'lieu')) ch = true; if(i.base_lieu && fn(i, 'base_lieu')) ch = true; }); if(ch) prepsM.push(p); });
  return { kitsM, prepsM };
}
async function prLxEnregistre(r){
  for(const k of r.kitsM){ try { await dbUpdate('kits', k.id, { lieu: k.lieu || null, items: k.items, updated_at: new Date().toISOString() }); } catch(e){ console.warn('lx kit', e); } }
  for(const p of r.prepsM){ try { await dbUpdate('preparations', p.id, { items: p.items, updated_at: new Date().toISOString() }); } catch(e){ console.warn('lx prep', e); } }
  prLieuxSauver();
}
window.prLxRenom = function(l){
  agSheet('prLxR', `<h3>Changer le nom</h3>
    <div class="ag-hint" style="margin-top:0">Le nouveau nom est changé partout : kits, checklists, photo et couleur restent.</div>
    <input id="prLxRN" data-iac-off value="${E(l)}" autocomplete="off" onkeydown="if(event.key==='Enter')prLxRenomGo(${E(JSON.stringify(l))})">
    <button type="button" class="ck-big ok" style="margin-top:12px" onclick="prLxRenomGo(${E(JSON.stringify(l))})">Enregistrer</button>`);
  setTimeout(() => { const i = document.getElementById('prLxRN'); if(i){ i.focus(); i.select(); } }, 80);
};
window.prLxRenomGo = async function(ancien){
  const n = nd(String((document.getElementById('prLxRN') || {}).value || '').trim());
  if(!n){ agToast('Écris un nom', 'info'); return; }
  if(n === ancien){ agCloseSheet('prLxR'); return; }
  if(prEmpNoms().some(x => prMemeNom(x, n) && !prMemeNom(x, ancien))){ agToast('Un emplacement porte déjà ce nom', 'info'); return; }
  const mv = o => { const r = {}; Object.keys(o).forEach(k => { r[prMemeNom(k, ancien) ? n : k] = o[k]; }); return r; };
  PR.lieuxDans = mv(PR.lieuxDans); Object.keys(PR.lieuxDans).forEach(k => { if(prMemeNom(PR.lieuxDans[k], ancien)) PR.lieuxDans[k] = n; });
  PR.lieuxPhotos = mv(PR.lieuxPhotos); PR.lieuxCouleur = mv(PR.lieuxCouleur);
  PR.lieuxListe = PR.lieuxListe.map(x => prMemeNom(x, ancien) ? n : x);
  Object.keys(PR.bases).forEach(k => { if(prMemeNom(PR.bases[k], ancien)) PR.bases[k] = n; }); try { prBasesSauver(); } catch(e){}
  const r = prLxParcours((o, c) => { if(prMemeNom(o[c], ancien)){ o[c] = n; return true; } return false; });
  agCloseSheet('prLxR'); agCloseSheet('prKLieuD'); await prLxEnregistre(r);
  agToast(`« ${ancien} » s'appelle maintenant « ${n} »`);
  if(document.getElementById('prEmp')) prEmpListe();
  if(document.getElementById('prKItems')) prKitItems(); if(PR.kf && document.getElementById('prKLieuBtn')) prKLieuAff();
};
window.prLxSupprimer = async function(noms){
  noms = (noms || []).filter(Boolean); if(!noms.length) return;
  const tout = prEmpTout(), C = prEmpCompte(tout);
  const dedans = noms.reduce((a, n) => a + (C.direct[n] || 0), 0);
  const msg = (noms.length === 1 ? `Supprimer l'emplacement « ${noms[0]} » ?` : `Supprimer ${noms.length} emplacements (${noms.map(n => '« ' + n + ' »').join(', ')}) ?`) + (dedans ? `\n\n${prObjs(dedans)} rangé${dedans > 1 ? 's' : ''} dedans n'${dedans > 1 ? 'auront' : 'aura'} plus d'emplacement. Les objets ne sont pas supprimés.` : '') + `\nLes emplacements qui étaient dedans passent dans celui du dessus.`;
  if(!await agConfirm(msg, { ok: 'Supprimer' })) return;
  noms.forEach(n => {
    const parent = Object.keys(PR.lieuxDans).filter(k => prMemeNom(k, n)).map(k => PR.lieuxDans[k])[0] || '';
    Object.keys(PR.lieuxDans).forEach(k => { if(prMemeNom(PR.lieuxDans[k], n)){ if(parent) PR.lieuxDans[k] = parent; else delete PR.lieuxDans[k]; } });
    Object.keys(PR.lieuxDans).forEach(k => { if(prMemeNom(k, n)) delete PR.lieuxDans[k]; });
    [PR.lieuxPhotos, PR.lieuxCouleur].forEach(o => Object.keys(o).forEach(k => { if(prMemeNom(k, n)) delete o[k]; }));
    PR.lieuxListe = PR.lieuxListe.filter(x => !prMemeNom(x, n));
    Object.keys(PR.bases).forEach(k => { if(prMemeNom(PR.bases[k], n)) delete PR.bases[k]; });
  });
  try { prBasesSauver(); } catch(e){}
  const r = prLxParcours((o, c) => { if(noms.some(n => prMemeNom(o[c], n))){ if(o.items !== undefined) o.lieu = null; else delete o[c]; return true; } return false; });
  PR.empSel = null; agCloseSheet('prKLieuD'); await prLxEnregistre(r);
  agToast(noms.length === 1 ? `Emplacement « ${noms[0]} » supprimé` : `${noms.length} emplacements supprimés`);
  if(document.getElementById('prEmp')) prEmpListe();
  if(document.getElementById('prKItems')) prKitItems(); if(PR.kf && document.getElementById('prKLieuBtn')) prKLieuAff();
};
window.prEmpMulti = function(on){ PR.empSel = on ? new Set() : null; prEmpListe(); };
window.prEmpCoche = function(n){
  if(!PR.empSel) return;
  if(PR.empSel.has(n)) PR.empSel.delete(n); else PR.empSel.add(n);
  document.querySelectorAll('#prEmp .emp-r').forEach(b => { if(b.dataset.n === n){ const on = PR.empSel.has(n); b.classList.toggle('sel', on); const c = b.querySelector('.kd-ck'); if(c) c.classList.toggle('on', on); } });
  const k = PR.empSel.size, bn = document.getElementById('prEmpBarN'), bd = document.getElementById('prEmpBarDel');
  if(bn) bn.textContent = k + ' choisi' + (k > 1 ? 's' : ''); if(bd) bd.disabled = !k;
};
// Mes emplacements : l'arbre complet avec le compteur de chacun
window.prEmpListe = function(){
  const tout = prEmpTout(), C = prEmpCompte(tout), arbre = prArbre(C.noms);
  agSheet('prEmp', `<h3>Mes emplacements</h3>
    ${PR.empSel ? `<div class="kd-bar" id="prEmpBar"><b id="prEmpBarN">${PR.empSel.size} choisi${PR.empSel.size > 1 ? 's' : ''}</b><div class="ph-btns"><button type="button" class="ck-big dng" id="prEmpBarDel" ${PR.empSel.size ? '' : 'disabled'} onclick="prLxSupprimer([...PR.empSel])">${agIcon('trash', 16)} Supprimer les emplacements choisis</button><button type="button" class="ck-big" onclick="prEmpMulti(false)">Terminer</button></div></div>` : `<button type="button" class="ck-big ok" onclick="prLxNouv()">+ Nouvel emplacement</button>
    <button type="button" class="ck-big" onclick="prEmpMulti(true)">Choisir plusieurs (pour supprimer)</button>`}
    <div class="ag-hint" style="margin-top:0">Sacs, cartons, boîtes, valises : tout ce qui range des choses. Un emplacement dans un autre est décalé vers la droite. Touche-en un pour voir ce qu'il contient.</div>
    ${arbre.map(({ nom, niv }) => `<div style="margin-left:${Math.min(niv, 6) * 14}px">${prEmpLigne(nom, PR.lieuxDans[nom] ? 'dans « ' + E(PR.lieuxDans[nom]) + ' »' : 'grand emplacement', C.total[nom] || 0)}</div>`).join('') || '<div class="ag-empty">Aucun emplacement pour l\'instant : choisis où est rangé un objet dans un kit.</div>'}`);
};


// ----- Déplacer des choses d'un objet à l'autre (un par un, ou plusieurs avec « Choisir plusieurs ») -----
// PR.ksm = { k, set } : k = -1 pour les objets du kit, sinon l'objet dont on choisit les éléments dedans
const prKSelOn = (k, m) => !!(PR.ksm && PR.ksm.k === k && PR.ksm.set.has(m));
function prKBar(){
  const n = PR.ksm ? PR.ksm.set.size : 0;
  return `<div class="kd-bar"><b>${n ? `${n} choisi${n > 1 ? 's' : ''}` : 'Touche les lignes à déplacer'}</b>
    <div><button type="button" ${n ? '' : 'disabled'} onclick="prKLot('move')">${agIcon('transfer', 16)} Mettre dans un autre objet</button><button type="button" ${n ? '' : 'disabled'} onclick="prKLot('lieu')">${agIcon('bag', 16)} Changer l'emplacement</button></div></div>`;
}
window.prKMulti = function(k){ PR.ksm = (PR.ksm && PR.ksm.k === k) ? null : { k, set: new Set() }; prKitItems(); };
window.prKSel = function(k, m){ if(!PR.ksm || PR.ksm.k !== k) return; if(PR.ksm.set.has(m)) PR.ksm.set.delete(m); else PR.ksm.set.add(m); prKitItems(); };
const prKRefs = () => PR.ksm ? [...PR.ksm.set].map(m => PR.ksm.k === -1 ? { k: m, m: -1 } : { k: PR.ksm.k, m }) : [];
window.prKLot = function(quoi){
  const refs = prKRefs(); if(!refs.length) return;
  if(quoi === 'move') prKMoveOpen(refs);
  else { prKitLieu(refs[0].k, refs[0].m); if(PR.kl) PR.kl.lot = refs; const h = document.querySelector('#prKLieuS h3'); if(h && refs.length > 1) h.textContent = `Déplacer ${refs.length} choses vers…`; }
};
// Fenêtre : dans quel objet ? (ou « sortir » pour des éléments dedans)
window.prKMoveOpen = function(refs){
  if(!PR.kf || !refs.length) return;
  PR.kmv = refs;
  const sousNiv = refs.some(r => prEstSous(r.m));
  // on ne peut pas mettre une chose dans elle-même ni dans ce qu'elle contient ; ni dans l'objet où elle est déjà
  const exclus = new Set(), parents = new Set();
  refs.forEach(r => { const t = prNoeud(r.k, r.m); if(t) prTousNoeuds([t]).forEach(x => exclus.add(x)); const o = prPere(r.k, r.m); if(o.par) parents.add(o.par); });
  const nom = refs.length === 1 ? ((prKitCible(refs[0].k, refs[0].m) || {}).nom || 'cette chose') : `${refs.length} choses`;
  const L = prKArbre().filter(({ t }) => !exclus.has(t) && !parents.has(t));
  agSheet('prKMv', `<h3>Déplacer « ${E(nom)} » dans…</h3>
    <div class="ag-hint" style="margin-top:0">L'emplacement de chaque chose ne change pas : elle reste rangée au même endroit. Seul son objet change. Ce qu'elle contient la suit.</div>
    <div class="ph-btns">
      ${sousNiv ? `<button type="button" class="ck-big ok" onclick="prKMoveGo(-1)">Sortir : en faire des objets du kit</button>` : ''}
      ${L.map(({ t, k, m, niv }) => `<button type="button" class="ck-big kcl-r" style="margin-left:${Math.min(niv, 6) * 14}px" onclick="prKMoveGo('${k}:${m}')"><span class="lx-n"><b>${E(t.nom || 'Sans nom')}${t.detail ? ` <small>${E(t.detail)}</small>` : ''}</b><small>${prArr(t.sous).length} dedans</small></span></button>`).join('') || (sousNiv ? '' : '<div class="kd-vide">Pas d\'autre objet dans ce kit.</div>')}
    </div>`);
};
// Destination : -1 = sortir (objet du kit) ; un nombre = un objet du kit ; « k:chemin » = n'importe quel élément
function prKDest(dest){
  if(dest == null || dest === -1 || dest === '-1') return { cible: null };
  if(typeof dest === 'string' && dest.includes(':')){ const [a, b] = dest.split(':'); const k = Number(a), m = b === '-1' ? -1 : b; const c = prNoeud(k, m); return c ? { cible: c, k, m } : null; }
  const k = Number(dest), c = PR.kf && PR.kf.items[k]; return c ? { cible: c, k, m: -1 } : null;
}
window.prKMoveGo = function(dest){
  const refs = (PR.kmv || []).slice(); if(!PR.kf || !refs.length) return;
  const items = PR.kf.items, D = prKDest(dest); if(!D) return;
  const cible = D.cible;
  const kitLieu = nd(String((document.getElementById('prKLieu') || {}).value || '').trim());
  const heritage = cible ? prLieuEff(D.k, D.m, cible) : kitLieu;
  // on garde les objets eux-mêmes (les numéros changent quand on retire des lignes)
  const lignes = refs.map(r => { const t = prKitCible(r.k, r.m); return t ? { r, t, o: prPere(r.k, r.m), top: items[r.k], eff: prLieuEff(r.k, r.m, t) } : null; }).filter(Boolean);
  let n = 0, saute = [];
  lignes.forEach(({ r, t, o, top, eff }) => {
    if(cible && (t === cible || prTousNoeuds([t]).includes(cible))){ saute.push(t.nom); return; } // pas dans lui-même ni dans ce qu'il contient
    if(!cible && !o.par) return; // déjà un objet du kit
    if(cible && o.par === cible) return; // déjà dedans
    const i = o.arr.indexOf(t); if(i < 0) return;
    o.arr.splice(i, 1); if(o.par && !prArr(o.par.sous).length) delete o.par.sous;
    if(eff && eff !== heritage) t.lieu = eff; else delete t.lieu;
    if(cible){ cible.sous = prArr(cible.sous); cible.sous.push(t); PR.kfOpen.add(cible); }
    else { const ip = items.indexOf(top); if(ip >= 0) items.splice(ip + 1 + n, 0, t); else items.push(t); }
    n++;
  });
  agCloseSheet('prKMv'); PR.kmv = null; PR.ksm = null;
  agCloseSheet('prKSub'); PR.kvs = null;
  if(PR.kv && !items[PR.kv.k]) prKObjFermer(); else if(PR.kv && refs.some(r => !prEstSous(r.m))) prKObjFermer();
  prKitItems();
  if(n) agToast(cible ? `${n} chose${n > 1 ? 's' : ''} déplacée${n > 1 ? 's' : ''} dans « ${cible.nom} »` : `${n} chose${n > 1 ? 's' : ''} sortie${n > 1 ? 's' : ''} : maintenant dans le kit`);
  if(saute.length) agToast(`« ${saute.join(', ')} » ne peut pas aller dans ce qu'il contient`, 'info');
};

// ----- Glisser-déposer protégé : mettre une chose dans un autre objet (le geste est géré par glisser.js, après un long maintien) -----
// Destinations possibles pour la chose k / m : « sortir » (-1) + les autres objets
window.prKDestListe = function(k, m){
  if(!PR.kf) return [];
  const L = [], t = prNoeud(k, m), exclus = new Set(t ? prTousNoeuds([t]) : []), o = prPere(k, m);
  if(prEstSous(m)) L.push({ cle: -1, nom: 'Sortir du kit', sortir: true });
  prKArbre().forEach(x => { if(exclus.has(x.t) || x.t === o.par) return; L.push({ cle: x.niv === 0 ? x.k : `${x.k}:${x.m}`, nom: (x.niv ? '› '.repeat(x.niv) : '') + (x.t.nom || 'Sans nom') }); });
  return L;
};
window.prKNomChose = (k, m) => ((PR.kf && prKitCible(k, m)) || {}).nom || 'cette chose';
window.prKDepose = async function(k, m, dest){
  if(!PR.kf) return;
  const t = prKitCible(k, m), D = prKDest(dest), cible = D && D.cible;
  if(!t || !D) return;
  if(cible && (t === cible || prTousNoeuds([t]).includes(cible))){ agToast(`« ${t.nom} » ne peut pas aller dans ce qu'il contient`, 'info'); return; }
  const msg = cible ? `Mettre « ${t.nom} » dans « ${cible.nom || 'Sans nom'} » ?` : `Sortir « ${t.nom} » de son objet ?`;
  if(!await agConfirm(msg, { ok: 'Déplacer' })) return;
  PR.kmv = [{ k, m }]; prKMoveGo(dest);
};

// ----- Photo d'un kit (le grand kit lui-même, pas son emplacement) : gardée sur le téléphone et dans les préférences du compte -----
function prKitPhHtml(){ const d = PR.kf ? (PR.kf.id ? prPhKit(PR.kf.id) : PR.kf.photo) : ''; return d ? `<img src="${E(d)}" alt="">` : agIcon('camera', 26); }
window.prKitPhoto = function(){
  if(!PR.kf) return;
  const nom = (document.getElementById('prKNom') || {}).value || 'ce kit', cur = PR.kf.id ? prPhKit(PR.kf.id) : (PR.kf.photo || '');
  const poser = d => { if(PR.kf.id){ if(d) PR.kitPhotos[PR.kf.id] = d; else delete PR.kitPhotos[PR.kf.id]; prLieuxSauver(); } else PR.kf.photo = d || ''; const b = document.getElementById('prKitPhB'); if(b) b.innerHTML = prKitPhHtml(); if(document.getElementById('prKits')) prKits(); };
  prPhotoSheet({ titre: 'Photo : ' + nom, aide: 'Pour reconnaître ce kit d\'un coup d\'œil, dans la liste et dans la checklist.', courant: cur || null, taille: 520,
    onPick: d => { poser(d); agToast('Photo du kit ajoutée'); }, onRemove: () => poser('') });
};

// ----- Écran d'un objet -----
window.prKObjOpen = function(k){
  if(!PR.kf || !PR.kf.items[k]) return;
  PR.kv = { k };
  const sh = agSheet('prKObj', '<div id="prKObjIn"></div>'); if(sh){ sh.setAttribute('data-no-draft', ''); sh.onclick = e => { if(e.target === sh) prKObjFermer(); }; }
  prKObjRender();
};
window.prKObjFermer = function(){ agCloseSheet('prKSub'); agCloseSheet('prKObj'); PR.kv = null; PR.kvs = null; if(PR.ksm && PR.ksm.k >= 0) PR.ksm = null; prKitItems(); };
const prNav = (retour, titre) => `<div class="kd-nav"><button type="button" class="kd-back" onclick="${retour}">‹ Retour</button><div class="kd-ttl">${E(titre)}</div></div>`;
function prKFiche(k, m, t){
  const sous = !prEstSous(m);
  return `<div class="kd-pan kd-id"><button type="button" class="kd-ph" onclick="prKitImg(${k},${prQm(m)})" aria-label="Photo" title="Photo">${t.photo ? `<img src="${E(t.photo)}" alt="">` : agIcon('camera', 24)}</button>
    <div class="kc-nd"><input class="kc-nom" id="prKdNom" data-iac-off value="${E(t.nom)}" aria-label="Nom" onchange="${sous ? `prKitNom(${k},this.value)` : `prSousNom(${k},${prQm(m)},this.value)`}"><input class="kc-det" data-iac-off value="${E(t.detail || '')}" placeholder="Détail : ex. Pro II, 32 Go, 50 mm 1.8" aria-label="Détail" onchange="prKitDetail(${k},${prQm(m)},this.value)"></div></div>${prCasseBtns('prKdNom')}`;
}
function prKLieuSec(k, m, t){
  const l = prLieuEff(k, m, t), herite = !t.lieu;
  return `<div class="kd-sec">Emplacement</div><div class="kd-pan"${l ? prLSt(prChaine(l)[0]) : ''}><div class="kd-path">${prCheminHtml(l)}</div>
    <button type="button" class="kd-chg" onclick="prKitLieu(${k},${prQm(m)})">${agIcon('bag', 16)} ${l ? 'Déplacer vers un autre emplacement' : 'Choisir l\'emplacement'}</button>
    ${l ? `<button type="button" class="kd-chg kd-voir" onclick="prEmp(${E(JSON.stringify(prChaine(l)[0]))})">${agIcon('eye', 16)} Voir tout ce qu\'il y a dans « ${E(prChaine(l)[0])} »</button>` : ''}
    ${herite && l ? `<div class="kd-note">${prEstSous(m) && l !== nd(String((document.getElementById('prKLieu') || {}).value || '').trim()) ? 'Comme l\'objet du dessus.' : 'Comme le kit.'}</div>` : ''}</div>`;
}
function prKObjRender(){
  const el = document.getElementById('prKObjIn'); if(!el || !PR.kv || !PR.kf) return;
  const k = PR.kv.k, i = PR.kf.items[k]; if(!i){ prKObjFermer(); return; }
  const sous = prArr(i.sous), n = PR.kf.items.length, y = el.parentNode.scrollTop;
  el.innerHTML = `${prNav('prKObjFermer()', i.nom || 'Objet')}
    <div class="kd-crumb"><span>Kit « ${E((document.getElementById('prKNom') || {}).value || 'sans nom')} » · objet <b>${k + 1} sur ${n}</b></span><span class="kd-pn"><button type="button" onclick="prKObjVa(-1)" ${k > 0 ? '' : 'disabled'} aria-label="Objet précédent">‹</button><button type="button" onclick="prKObjVa(1)" ${k < n - 1 ? '' : 'disabled'} aria-label="Objet suivant">›</button></span></div>
    ${prKFiche(k, -1, i)}
    ${prKLieuSec(k, -1, i)}
    <div class="kd-sec">Quantité et ordre</div><div class="kd-pan kd-row"><div class="kc-qty"><button type="button" onclick="prKitQte(${k},-1)" aria-label="Moins">−</button><b>${Number(i.qte) || 1}</b><button type="button" onclick="prKitQte(${k},1)" aria-label="Plus">+</button></div><span style="flex:1"></span>${prMv(`prKObjMove(-1)`, `prKObjMove(1)`, k > 0, k < n - 1)}</div>
    <div class="kd-sec">Dedans · ${sous.length} élément${sous.length > 1 ? 's' : ''}</div>
    ${sous.length > 1 ? `<button type="button" class="kd-chg kd-multi" onclick="prKMulti(${k})">${PR.ksm && PR.ksm.k === k ? 'Annuler la sélection' : 'Choisir plusieurs'}</button>` : ''}
    ${PR.ksm && PR.ksm.k === k ? prKBar() : ''}
    <div class="kd-pan">${sous.map((x, m) => `<button type="button" class="kd-sub ${prKSelOn(k, m) ? 'sel' : ''}"${prLSt(prLieuEff(k, m, x) ? prChaine(prLieuEff(k, m, x))[0] : '')} onclick="${PR.ksm && PR.ksm.k === k ? `prKSel(${k},${m})` : `prKSubOpen(${k},${m})`}">${PR.ksm && PR.ksm.k === k ? `<span class="kd-ck ${prKSelOn(k, m) ? 'on' : ''}"></span>` : ''}${x.photo ? `<img class="kl-ph sm" src="${E(x.photo)}" alt="">` : `<span class="kl-ph sm kl-pi">${E(prInit(x.nom))}</span>`}<span class="kl-t"><b>${E(x.nom)}${x.detail ? ` <small>${E(x.detail)}</small>` : ''}</b><span class="kl-w">${prLieuTxt(k, m, x) ? `<i class="lc-dot"></i>` + E(prLieuTxt(k, m, x)) : 'Pas encore d\'emplacement'}</span>${prCompVu(x)}</span>${prArr(x.sous).length ? `<span class="kl-b">${prArr(x.sous).length} dedans</span>` : ''}${(Number(x.qte) || 1) > 1 ? `<span class="kl-b">×${Number(x.qte)}</span>` : ''}<span class="kl-chev">${agIcon('chev', 18)}</span></button>`).join('') || '<div class="kd-vide">Rien dedans pour l\'instant.</div>'}
      <div class="kc-add"><input id="prS${k}" data-iac-off list="prKMat" placeholder="+ Mettre quelque chose dedans" onkeydown="if(event.key==='Enter')prSousAjout(${k})"><button type="button" onclick="prSousAjout(${k})">Ajouter</button></div>
      <div class="kc-idees">${PR_SOUS_IDEES.filter(x => !sous.some(y => y.nom.toLowerCase() === x.toLowerCase())).map(x => `<button type="button" onclick="prSousAjout(${k},'${x}')">${x}</button>`).join('')}</div></div>
    ${prKCompSec(k, -1, i)}
    <button type="button" class="kd-act" onclick="prKMoveOpen([{k:${k},m:-1}])">${agIcon('transfer', 18)} Mettre dans un autre objet${sous.length ? ' (avec ce qu\'il contient)' : ''}</button>
    <button type="button" class="kd-act" onclick="prKitDup(${k},-1)">${agIcon('copy', 18)} Dupliquer cet objet</button>
    <button type="button" class="kd-del" onclick="prKObjSuppr()">${agIcon('trash', 18)} ${i.de_kit ? 'Retirer ce sous-kit' : 'Supprimer cet objet'}</button>
    ${i.de_kit ? `<div class="kd-note" style="text-align:center">Copie du kit « ${E(i.de_kit)} » : le kit d'origine reste dans Mes kits.</div>` : ''}`;
  el.parentNode.scrollTop = y;
}
window.prKObjVa = function(d){ if(!PR.kv) return; const k = PR.kv.k + d; if(PR.kf.items[k]){ PR.kv.k = k; prKObjRender(); const s = document.getElementById('prKObj'); if(s) s.scrollTop = 0; } };
window.prKitReorder = function(de, vers){ if(!PR.kf || !prSwapTo(PR.kf.items, de, vers)) return; prKitItems(); };
window.prSousReorder = function(k, de, vers){ const s = PR.kf && PR.kf.items[k] && PR.kf.items[k].sous; if(s && prSwapTo(s, de, vers)) prKitItems(); };
window.prKObjMove = function(d){ if(!PR.kv) return; const k = PR.kv.k; if(prSwap(PR.kf.items, k, k + d)){ PR.kv.k = k + d; prKitItems(); } };
window.prKObjSuppr = async function(){
  if(!PR.kv) return; const i = PR.kf.items[PR.kv.k]; if(!i) return;
  const msg = i.de_kit
    ? `Retirer « ${i.nom} » de ce kit ?\n\nC'est une copie : le kit « ${i.de_kit} » d'origine n'est pas touché, il reste dans « Mes kits ».`
    : `Supprimer « ${i.nom} »${prArr(i.sous).length ? ' et ce qu\'il y a dedans' : ''} de ce kit ?`;
  if(!await prAsk(msg)) return;
  PR.kf.items.splice(PR.kv.k, 1); prKObjFermer();
};

// ----- Écran d'un élément dedans -----
window.prKSubOpen = function(k, m){
  if(!prCible2(k, m)) return;
  PR.kvs = { k, m };
  const sh = agSheet('prKSub', '<div id="prKSubIn"></div>'); if(sh){ sh.setAttribute('data-no-draft', ''); sh.onclick = e => { if(e.target === sh) prKSubFermer(); }; }
  prKSubRender();
};
window.prKSubFermer = function(){ agCloseSheet('prKSub'); PR.kvs = null; prKitItems(); };
// Retour : d'un niveau vers le haut, ou fermer quand on est au premier niveau
window.prKSubUp = function(){ if(!PR.kvs) return; const ch = prCh(PR.kvs.m); if(ch.length > 1){ PR.kvs.m = prCle(ch.slice(0, -1)); prKSubRender(); const s = document.getElementById('prKSub'); if(s) s.scrollTop = 0; } else prKSubFermer(); };
window.prKSubGo = function(k, m){ if(!prCible2(k, m)) return; PR.kvs = { k, m }; prKSubRender(); const s = document.getElementById('prKSub'); if(s) s.scrollTop = 0; };
function prKSubRender(){
  const el = document.getElementById('prKSubIn'); if(!el || !PR.kvs || !PR.kf) return;
  const { k, m } = PR.kvs, t = prNoeud(k, m); if(!t){ prKSubFermer(); return; }
  const o = prPere(k, m), par = o.par || {}, n = o.arr.length, idx = o.i, ch = prCh(m), y = el.parentNode.scrollTop;
  const sous = prArr(t.sous), ou = ch.length > 1 ? 'Dans « ' + E(par.nom || 'élément') + ' »' : 'Dans « ' + E(par.nom || 'objet') + ' »';
  const parent = ch.length > 1 ? prCle(ch.slice(0, -1)) : null;
  el.innerHTML = `${prNav('prKSubUp()', t.nom || 'Élément')}
    <div class="kd-crumb"><span>${ou} · élément <b>${idx + 1} sur ${n}</b>${ch.length > 1 ? ` · niveau ${ch.length}` : ''}</span><span class="kd-pn"><button type="button" onclick="prKSubVa(-1)" ${idx > 0 ? '' : 'disabled'} aria-label="Précédent">‹</button><button type="button" onclick="prKSubVa(1)" ${idx < n - 1 ? '' : 'disabled'} aria-label="Suivant">›</button></span></div>
    ${prKFiche(k, m, t)}
    ${prKLieuSec(k, m, t)}
    <div class="kd-sec">Quantité et ordre</div><div class="kd-pan kd-row"><div class="kc-qty"><button type="button" onclick="prSousQte(${k},${prQm(m)},-1)" aria-label="Moins">−</button><b>${Number(t.qte) || 1}</b><button type="button" onclick="prSousQte(${k},${prQm(m)},1)" aria-label="Plus">+</button></div><span style="flex:1"></span>${prMv(`prKSubMove(-1)`, `prKSubMove(1)`, idx > 0, idx < n - 1)}</div>
    <div class="kd-sec">Dedans · ${sous.length} élément${sous.length > 1 ? 's' : ''}</div>
    <div class="kd-pan">${sous.map((x, j) => { const c = prCle(ch.concat(j)), lx = prLieuEff(k, c, x); return `<button type="button" class="kd-sub" data-sc="${E(String(c))}"${prLSt(lx ? prChaine(lx)[0] : '')} onclick="prKSubGo(${k},${prQm(c)})"><span class="kl-ph sm kl-pi">${E(prInit(x.nom))}</span><span class="kl-t"><b>${E(x.nom)}${x.detail ? ` <small>${E(x.detail)}</small>` : ''}</b><span class="kl-w">${lx ? `<i class="lc-dot"></i>` + E(prChemin(lx)) : 'Pas encore d\'emplacement'}</span>${prCompVu(x)}</span>${prArr(x.sous).length ? `<span class="kl-b">${prArr(x.sous).length} dedans</span>` : ''}${(Number(x.qte) || 1) > 1 ? `<span class="kl-b">×${Number(x.qte)}</span>` : ''}<span class="kl-chev">${agIcon('chev', 18)}</span></button>`; }).join('') || '<div class="kd-vide">Rien dedans pour l\'instant.</div>'}
      <div class="kc-add"><input id="prSN" data-iac-off list="prKMat" placeholder="+ Mettre quelque chose dedans" onkeydown="if(event.key==='Enter')prSousAjoutN(${k},${prQm(m)})"><button type="button" onclick="prSousAjoutN(${k},${prQm(m)})">Ajouter</button></div></div>
    ${prKCompSec(k, m, t)}
    <button type="button" class="kd-act" onclick="prKMoveOpen([{k:${k},m:${prQm(m)}}])">${agIcon('transfer', 18)} Déplacer dans un autre objet${sous.length ? ' (avec ce qu\'il contient)' : ''}</button>
    <button type="button" class="kd-act" onclick="prKitDup(${k},${prQm(m)})">${agIcon('copy', 18)} Dupliquer cet élément</button>
    <button type="button" class="kd-del" onclick="prKSubSuppr()">${agIcon('trash', 18)} Supprimer cet élément</button>`;
  el.parentNode.scrollTop = y;
}
window.prKSubVa = function(d){ if(!PR.kvs) return; const ch = prCh(PR.kvs.m); const nm = prCle(ch.slice(0, -1).concat(ch[ch.length - 1] + d)); if(prCible2(PR.kvs.k, nm)){ PR.kvs.m = nm; prKSubRender(); } };
window.prKSubMove = function(d){ if(!PR.kvs) return; const { k, m } = PR.kvs, o = prPere(k, m); if(prSwap(o.arr, o.i, o.i + d)){ PR.kvs.m = prCle(prCh(m).slice(0, -1).concat(o.i + d)); prKitItems(); } };
window.prKSubSuppr = async function(){
  if(!PR.kvs) return; const { k, m } = PR.kvs, t = prCible2(k, m); if(!t) return;
  if(!await prAsk(`Supprimer « ${t.nom} »${prArr(t.sous).length ? ' et ce qu\'il y a dedans' : ''} ?`)) return;
  const o = prPere(k, m), ch = prCh(m); const i = o.arr.indexOf(t); if(i >= 0) o.arr.splice(i, 1); if(o.par && !prArr(o.par.sous).length) delete o.par.sous;
  if(ch.length > 1){ PR.kvs.m = prCle(ch.slice(0, -1)); prKitItems(); } else { agCloseSheet('prKSub'); PR.kvs = null; prKitItems(); }
};
function prKObjRefresh(){ if(document.getElementById('prKObjIn')) prKObjRender(); if(document.getElementById('prKSubIn')) prKSubRender(); }
window.prKitDup = function(k, m){
  if(!PR.kf) return;
  const o = prPere(k, m), src = o.arr, i = o.i; if(!src[i]) return;
  const c = JSON.parse(JSON.stringify(src[i])); const nu = x => { delete x._k; prArr(x.comp).forEach(nu); prArr(x.sous).forEach(nu); }; nu(c); src.splice(i + 1, 0, c);
  prKitItems();
  agToast('Copie créée : change le nom ou le détail');
  if(!prEstSous(m) && PR.kv && PR.kv.k === k){ PR.kv.k = k + 1; prKObjRender(); }
  if(prEstSous(m) && PR.kvs && PR.kvs.k === k && String(PR.kvs.m) === String(m)){ PR.kvs.m = prCle(prCh(m).slice(0, -1).concat(i + 1)); prKSubRender(); }
};
window.prSousAjout = function(k, nom){
  const it = PR.kf.items[k]; if(!it) return;
  const inp = document.getElementById('prS' + k), n = nd(String(nom || (inp ? inp.value : '')).trim()); if(!n) return;
  it.sous = prArr(it.sous);
  const ex = it.sous.find(x => x.nom.toLowerCase() === n.toLowerCase() && !x.detail);
  if(ex) ex.qte = (Number(ex.qte) || 1) + 1; else it.sous.push({ nom: n, qte: 1 });
  PR.kfOpen.add(it); prKitItems(); const nx = document.getElementById('prS' + k); if(nx && !nom) nx.focus();
};
window.prSousNom = function(k, m, v){ const x = prNoeud(k, m); const n = nd(String(v).trim()); if(x && n) x.nom = n; prKitItems(); };
window.prSousQte = function(k, m, d){ const x = prNoeud(k, m); if(x){ x.qte = Math.max(1, (Number(x.qte) || 1) + d); prKitItems(); } };
window.prSousRetirer = function(k, m){ const o = prPere(k, m); if(!o.arr[o.i]) return; o.arr.splice(o.i, 1); if(o.par && !prArr(o.par.sous).length) delete o.par.sous; prKitItems(); };
window.prKitDetail = function(k, m, v){ const t = prNoeud(k, m); if(!t) return; const d = nd(String(v).trim()); if(d) t.detail = d; else delete t.detail; };
// Mettre un kit existant comme sous-kit (ses éléments deviennent « dedans »)
// Ajouter quelque chose DANS un élément (n'importe quel niveau)
window.prSousAjoutN = function(k, m, nom){
  const t = prNoeud(k, m); if(!t) return;
  const inp = document.getElementById('prSN'), n = nd(String(nom || (inp ? inp.value : '')).trim()); if(!n) return;
  t.sous = prArr(t.sous);
  const ex = t.sous.find(x => x.nom.toLowerCase() === n.toLowerCase() && !x.detail);
  if(ex) ex.qte = (Number(ex.qte) || 1) + 1; else t.sous.push({ nom: n, qte: 1 });
  PR.kfOpen.add(t); prKitItems(); const nx = document.getElementById('prSN'); if(nx && !nom) nx.focus();
};
window.prSousKit = function(kid){
  const k = PR.kits.find(x => x.id === kid); if(!k || !PR.kf) return;
  if(PR.kf.id === kid){ agToast('Un kit ne peut pas se contenir lui-même', 'info'); return; }
  const sous = [];
  const cc = a => { const L = prArr(a && a.comp).filter(c => c && c.nom).map(c => ({ nom: c.nom, qte: Number(c.qte) || 1, ...(c.detail ? { detail: c.detail } : {}), ...(c.photo ? { photo: c.photo } : {}) })); return L.length ? { comp: L } : {}; };
  k.items.forEach(i => { sous.push({ nom: i.nom, qte: Number(i.qte) || 1, ...(i.detail ? { detail: i.detail } : {}), ...(i.photo ? { photo: i.photo } : {}), ...((i.lieu || k.lieu) ? { lieu: i.lieu || k.lieu } : {}), ...cc(i) }); prArr(i.sous).forEach(x => sous.push({ nom: i.nom + ' : ' + x.nom, qte: (Number(x.qte) || 1) * (Number(i.qte) || 1), ...(x.detail ? { detail: x.detail } : {}), ...(x.photo ? { photo: x.photo } : {}), ...((x.lieu || i.lieu || k.lieu) ? { lieu: x.lieu || i.lieu || k.lieu } : {}), ...cc(x) })); });
  PR.kf.items.push({ nom: k.nom, qte: 1, sous, de_kit: k.nom }); prKitItems(); agToast(`« ${k.nom} » ajouté comme sous-kit`);
};
window.prKitItems = prKitItems;
// ----- Brouillon du kit : nom, rangement, éléments, sous-éléments, photos... tout est gardé pendant que tu écris -----
const PR_DK = 'pr_draft_kit';
const prKitEtat = () => { const v = id => { const e = document.getElementById(id); return e ? e.value : ''; }; const c = document.getElementById('prKTemp'); return { kid: PR.kf ? PR.kf.id : null, items: PR.kf ? PR.kf.items : [], nom: v('prKNom'), lieu: v('prKLieu'), desc: v('prKDesc'), temp: c ? c.checked : false, exp: v('prKExp') }; };
let prKdTimer = null;
function prKitDraftSave(){
  clearTimeout(prKdTimer);
  prKdTimer = setTimeout(() => {
    if(!PR.kf || !document.getElementById('prKitF')) return;
    const e = prKitEtat();
    try {
      if(JSON.stringify({ ...e, kid: 0 }) === PR.kf0){ const o = JSON.parse(localStorage.getItem(PR_DK) || 'null'); if(o && o.kid === PR.kf.id) localStorage.removeItem(PR_DK); }
      else localStorage.setItem(PR_DK, JSON.stringify({ ...e, t: Date.now() }));
    } catch(x){}
  }, 350);
}
function prKitDraftClear(){ clearTimeout(prKdTimer); try { localStorage.removeItem(PR_DK); } catch(e){} }
function prKitDraftOuvrir(box){
  if(!PR.kf || !box) return;
  PR.kf0 = JSON.stringify({ ...prKitEtat(), kid: 0 });
  let d = null; try { d = JSON.parse(localStorage.getItem(PR_DK) || 'null'); } catch(e){}
  if(d && d.kid === PR.kf.id && Date.now() - d.t < 24 * 3600000 && JSON.stringify({ ...d, kid: 0, t: undefined }) !== PR.kf0){
    PR.kf.items = Array.isArray(d.items) ? d.items : PR.kf.items;
    const set = (id, v) => { const e = document.getElementById(id); if(e && v != null) e.value = v; };
    set('prKNom', d.nom); set('prKLieu', d.lieu); set('prKDesc', d.desc); set('prKExp', d.exp); prKLieuAff();
    const c = document.getElementById('prKTemp'); if(c){ c.checked = !!d.temp; const x = document.getElementById('prKExp'); if(x) x.disabled = !c.checked; }
    prKitItems();
    const host = box.querySelector('.modal-wrap') || box, b = document.createElement('div'); b.className = 'hz-draft';
    b.innerHTML = '<span>Brouillon repris : ce que tu avais écrit est remis.</span><button type="button">Repartir de zéro</button>';
    b.querySelector('button').onclick = () => { prKitDraftClear(); agCloseSheet('prKitF'); prKitForm(PR.kf.id || undefined); };
    host.insertBefore(b, host.firstChild);
  }
  const save = () => prKitDraftSave();
  box.addEventListener('input', save); box.addEventListener('change', save); box.addEventListener('change', e => { if(e.target && e.target.id === 'prKLieu') prKLieuPhMaj(); }); box.addEventListener('click', () => setTimeout(save, 0));
}

window.prKitNom = function(k, v){ const i = PR.kf.items[k]; const n = nd(String(v).trim()); if(i && n) i.nom = n; prKitItems(); };
window.prKitQte = function(k, d){ const i = PR.kf.items[k]; if(i){ i.qte = Math.max(1, (Number(i.qte) || 1) + d); prKitItems(); } };
window.prKitAjout = function(depuisMat){
  const inp = document.getElementById('prKAdd');
  const nom = nd(String(depuisMat || (inp ? inp.value : '')).trim()); if(!PR.kf) return;
  if(!nom){ agToast('Écris d\'abord le nom de l\'élément dans la case du haut', 'info'); if(inp){ inp.focus(); inp.classList.remove('shake'); void inp.offsetWidth; inp.classList.add('shake'); } return; }
  const det = depuisMat ? '' : nd(String((document.getElementById('prKDet') || {}).value || '').trim());
  const ex = PR.kf.items.find(i => i.nom.toLowerCase() === nom.toLowerCase() && (i.detail || '') === det && !prArr(i.sous).length);
  const q = depuisMat ? 1 : Math.max(1, Math.round(Number((document.getElementById('prKQte') || {}).value) || 1));
  if(ex) ex.qte = (Number(ex.qte) || 1) + q; else PR.kf.items.push({ nom, qte: q, ...(det ? { detail: det } : {}) });
  const de = document.getElementById('prKDet'); if(de) de.value = '';
  if(inp && !depuisMat){ inp.value = ''; inp.focus(); }
  const qe = document.getElementById('prKQte'); if(qe) qe.value = 1;
  prKitItems();
};
// extra : { lieu, temporaire, expire_le } (seulement ce qui est donné est modifié)
async function prKitSauver(id, nom, description, items, extra){
  const data = { nom, description: description || null, items, updated_at: new Date().toISOString(), ...(extra || {}) };
  if(!id && data.protege === undefined) data.protege = !(extra && extra.temporaire); // tout nouveau kit est protégé d'office
  const r = id ? await dbUpdate('kits', id, data) : await dbInsert('kits', data);
  if(!r) return null;
  const n = { ...r, items: prArr(r.items) }, i = PR.kits.findIndex(x => x.id === n.id);
  if(i >= 0) PR.kits[i] = n; else PR.kits.push(n);
  PR.kits.sort((a, b) => a.nom.localeCompare(b.nom));
  return n;
}
window.prKitGo = async function(){
  const nom = nd(document.getElementById('prKNom').value.trim());
  if(!nom){ agAlert('Donne un nom au kit.'); return; }
  if(!PR.kf.items.length){ agAlert('Ajoute au moins une chose dans le kit.'); return; }
  const temporaire = document.getElementById('prKTemp').checked;
  let expire = document.getElementById('prKExp').value || null;
  if(temporaire && !expire){ const d = new Date(); d.setDate(d.getDate() + 7); expire = ymd(d); agToast('Pas de date : le kit temporaire disparaîtra dans 7 jours'); }
  const extra = { lieu: nd(document.getElementById('prKLieu').value.trim()) || null, temporaire, expire_le: temporaire ? expire : null, protege: !!PR.kf.prot };
  const b = document.getElementById('prKBtn'); if(b) b.disabled = true;
  const addTo = PR.kf.addTo;
  prTousNoeuds(PR.kf.items).forEach(t => { if(!t._k) t._k = uid(); prArr(t.comp).forEach(c => { if(!c._k) c._k = uid(); }); });
  const r = await prKitSauver(PR.kf.id, nom, nd(document.getElementById('prKDesc').value.trim()), PR.kf.items, extra);
  if(b) b.disabled = false;
  if(!r) return;
  if(!PR.kf.id && PR.kf.photo){ PR.kitPhotos[r.id] = PR.kf.photo; prLieuxSauver(); }
  prKitDraftClear(); agCloseSheet('prKitF'); if(document.getElementById('prKits')) prKits();
  if(addTo && prGet(addTo)){ const p = prGet(addTo); if(!p.items.some(i => i.kit_id === r.id)){ p.items.push(...prItemsDuKit(r)); prSauverItems(p); prVusNote(p, r); } prVueMaj(addTo); }
  prRender(); agToast('Kit enregistré : ' + nom);
  const back = PR.kf && PR.kf.back; // on revient dans la checklist d'où on est parti, et on propose la mise à jour
  if(back && prGet(back)){ prVueMaj(back); setTimeout(() => prKitSync(back, r.id, true), 250); }
};
// ----- Cadenas : un kit protégé ne peut pas être supprimé (tout le reste reste modifiable) -----
function prKitProtUI(){
  const el = document.getElementById('prKProt'); if(!el || !PR.kf) return;
  const prot = PR.kf.prot, id = PR.kf.id;
  el.innerHTML = `<button type="button" class="kp-lock ${prot ? 'on' : ''}" onclick="prKitCadenas()">${agIcon(prot ? 'lock' : 'unlock', 22)}<span><b>${prot ? 'Kit protégé' : 'Kit non protégé'}</b><small>${prot ? 'Impossible à supprimer. Tu peux tout modifier. Touche pour enlever le cadenas.' : 'Il peut être supprimé. Touche pour remettre le cadenas.'}</small></span></button>
    ${id ? `<button type="button" class="kp-del ${prot ? 'off' : ''}" onclick="prKitSuppr(${id})">${agIcon(prot ? 'lock' : 'trash', 18)} ${prot ? 'Supprimer le kit (cadenas à enlever d\'abord)' : 'Supprimer le kit'}</button>` : ''}`;
}
window.prKitCadenas = async function(){
  if(!PR.kf) return;
  if(PR.kf.prot){
    if(!await agConfirm('Vous allez enlever le cadenas et rendre ce kit vulnérable : il pourra être supprimé.\n\nContinuer ?')) return;
    PR.kf.prot = false;
  } else { PR.kf.prot = true; agToast('Cadenas remis : le kit est protégé'); }
  if(PR.kf.id){ const r = await dbUpdate('kits', PR.kf.id, { protege: PR.kf.prot }); if(r){ const x = PR.kits.find(y => y.id === PR.kf.id); if(x) x.protege = PR.kf.prot; } }
  prKitProtUI();
};
window.prKitSuppr = async function(id){
  const k = PR.kits.find(x => x.id === id); if(!k) return;
  if(k.protege !== false){ agToast('Kit protégé : enlève d\'abord le cadenas', 'info'); return; }
  if(!await agConfirm(`Vous allez supprimer le kit « ${k.nom} » et tout son contenu.\n\nC'est définitif. Les checklists déjà faites gardent leur liste.`)) return;
  if(!await dbDelete('kits', id)) return;
  PR.kits = PR.kits.filter(x => x.id !== id);
  prKitDraftClear(); agCloseSheet('prKitF'); prKits(); prRender();
};
// Après l'événement : les kits temporaires périmés et les choses temporaires des checklists passées disparaissent
async function prNettoyer(){
  const t = auj();
  try {
    for(const k of PR.kits.filter(k => k.temporaire && k.protege === false && k.expire_le && k.expire_le < t)){ if(await dbDelete('kits', k.id)) PR.kits = PR.kits.filter(x => x.id !== k.id); }
    for(const p of PR.preps.slice()){ if(p.date_evt && p.date_evt < t && p.items.some(i => i.temp)) await prMaj(p, { items: p.items.filter(i => !i.temp) }); }
  } catch(e){ console.warn('nettoyage checklist', e); }
}
window.prNettoyer = prNettoyer;

window.prVersKit = async function(id){
  const p = prGet(id); if(!p || !p.items.length) return;
  const nom = await agPrompt('Garder comme kit\nNom du kit (tu pourras l\'ajouter en un geste)', p.titre, { ok: 'Créer le kit' });
  const nomF = nd(String(nom || '').trim());
  if(!nomF) return;
  const items = [];
  const ok = p.items.filter(i => !i.inutile && !i.temp);
  const compDe = (t, qt) => ok.filter(c => c.comp_de === t.id).map(c => ({ nom: c.nom, qte: Math.max(1, Math.round((Number(c.qte) || 1) / (qt || 1))), ...(c.detail ? { detail: c.detail } : {}), ...(c.photo ? { photo: c.photo } : {}) }));
  // un objet et, dedans, ce qu'il contient (sans limite de niveaux). La quantité redevient relative à l'objet du dessus.
  const noeudK = (x, qPar) => {
    const q = Math.max(1, Math.round((Number(x.qte) || 1) / (qPar || 1))), o = { nom: x.nom, qte: q, ...(x.detail ? { detail: x.detail } : {}), ...(x.photo ? { photo: x.photo } : {}), ...(x.lieu ? { lieu: x.lieu } : {}) };
    { const cc = compDe(x, Number(x.qte) || 1); if(cc.length) o.comp = cc; }
    if(x.chef){ const f = ok.filter(y => y.sur_id === x.chef && y !== x && !y.comp_de).map(y => noeudK(y, Number(x.qte) || 1)); if(f.length) o.sous = f; }
    return o;
  };
  ok.filter(i => (!i.sur_id || i.sur_id === i.chef) && !i.comp_de).forEach(i => {
    const o = noeudK(i, 1);
    if(i.chef) items.push(o);
    else if(!items.some(x => x.nom.toLowerCase() === o.nom.toLowerCase() && (x.detail || '') === (o.detail || ''))) items.push(o);
  });
  ok.filter(i => i.sur_id && i.sur_id !== i.chef && !ok.some(c => c.chef === i.sur_id)).forEach(i => items.push({ nom: i.nom, qte: Number(i.qte) || 1 }));
  const r = await prKitSauver(null, nomF, '', items);
  if(r){ agToast(`Kit "${r.nom}" créé (${items.length})`); prVueMaj(id); }
};

// ---------- Carte sur l'Accueil ----------
function prProches(){ return PR.preps.filter(p => p.statut !== 'finie' && p.date_evt && jours(p.date_evt) >= 0 && jours(p.date_evt) <= 4).sort((a, b) => a.date_evt.localeCompare(b.date_evt)); }
window.prProches = prProches;
function prMajAccueil(){ try { if(typeof agRenderDashMini === 'function' && document.getElementById('agDashMini')) agRenderDashMini(); } catch(e){} try { if(typeof renderShoots === 'function' && document.getElementById('shootsList')) renderShoots(); } catch(e){} }
if(typeof agRenderDashMini === 'function'){
  const dashPr = agRenderDashMini;
  agRenderDashMini = function(){
    const r = dashPr.apply(this, arguments);
    try {
      const el = document.getElementById('agDashMini'); if(!el) return r;
      const old = document.getElementById('prDash'); if(old) old.remove();
      const L = prProches(); if(!L.length) return r;
      const p = L[0], S = prScore(p), j = jours(p.date_evt), niv = prNiveau(S.pct);
      const d = document.createElement('div'); d.id = 'prDash'; d.className = 'crm-fete pr-dash ' + niv;
      d.onclick = () => (j <= 1 && S.reste.length ? prQuiz(p.id) : prVoir(p.id));
      d.innerHTML = `<div class="ic">${agIcon(PR_TYPE_IC[p.type] || 'check')}</div><div class="d"><b>${E(p.titre)} ${quand(j)} : ${S.pct} % prêt</b><span>${S.reste.length ? (j <= 1 ? `As-tu pris : ${E(S.reste.slice(0, 3).map(i => i.nom).join(', '))}${S.reste.length > 3 ? '...' : ''} ?` : `${S.reste.length} chose${S.reste.length > 1 ? 's' : ''} à prendre`) : 'Tout est pris'}${L.length > 1 ? ` · et ${L.length - 1} autre${L.length > 2 ? 's' : ''}` : ''}</span><div class="pr-bar ${niv}"><i style="width:${S.pct}%"></i></div></div>${agIcon('chev', 16)}`;
      const ref = el.querySelector('#ocDash') || el.querySelector('#apBudgetDash') || el.querySelector('#otResaDash') || el.querySelector('.ag-hello');
      if(ref && ref.nextSibling) el.insertBefore(d, ref.nextSibling); else el.appendChild(d);
    } catch(e){ console.warn('prep dash', e); }
    return r;
  };
}
// ============================================================
// SUIVI DU JOUR J, MATÉRIEL POSÉ, RETOUR
// - « Je l'ai posé à… » : on note où est chaque chose pendant l'événement.
// - « Événement terminé » : c'est toi qui décides (l'app demande doucement).
// - Retour : liste « À récupérer sur place » par endroit + vérification de tout.
// - Rappels sur le téléphone, même app fermée, jusqu'à ce que ce soit fait.
// ============================================================
const prSv = p => (p && p.suivi && typeof p.suivi === 'object' ? p.suivi : {});
const hmMin = h => { const m = /^(\d{1,2}):(\d{2})/.exec(h || ''); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };
const minHm = t => { t = ((t % 1440) + 1440) % 1440; return pad(Math.floor(t / 60)) + ':' + pad(t % 60); };
async function prSuiviSave(p, patch){
  const r = await prMaj(p, { suivi: { ...prSv(p), ...patch }, items: p.items });
  return r;
}
// Les choses concernées par le retour : ce qui est parti (pris ou posé), sinon tout ce qui est utile
function prElig(p){
  const u = p.items.filter(i => !i.inutile);
  const e = u.filter(i => i.pris || i.pose);
  return e.length ? e : u;
}
const prRetStats = p => { const L = prElig(p); return { total: L.length, ok: L.filter(i => i.ret === true).length, manque: L.filter(i => i.ret === 'manque').length, reste: L.filter(i => i.ret !== true && i.ret !== 'manque') }; };
const prARecup = p => p.items.filter(i => i.pose && !i.inutile && i.ret !== true && i.ret !== 'manque');

// ----- Rappels sur le téléphone -----
async function prRapSupprimer(p, cle){
  const now = new Date().toISOString(), list = prSv(p)[cle] || [];
  for(const r of list){
    if(!r.id || r.due < now) continue;
    try { if(await dbDelete('reminders', r.id) && typeof reminders !== 'undefined'){ const i = reminders.findIndex(x => x.id === r.id); if(i >= 0) reminders.splice(i, 1); } } catch(e){}
  }
}
async function prRapCreer(items){
  const out = [];
  for(const [due, text] of items){
    const d = new Date(due); if(d.getTime() <= Date.now() + 30000) continue;
    const r = await dbInsert('reminders', { text, time: pad(d.getHours()) + ':' + pad(d.getMinutes()), type: 'Préparation', due_date: d.toISOString(), sent: false });
    if(r){ out.push({ id: r.id, due: r.due_date || d.toISOString() }); if(typeof reminders !== 'undefined') reminders.push(r); }
  }
  return out;
}
const prAt = (dateStr, min) => new Date(dateStr + 'T' + minHm(min) + ':00');
// Pendant et juste après l'événement : un rappel doux toutes les 2 h, puis le soir et le lendemain
async function prPlanJour(p){
  try {
    if(!p || !p.date_evt || prSv(p).fin_at) return;
    await prRapSupprimer(p, 'rap_jour');
    const d0 = p.date_evt, debut = hmMin(p.heure) != null ? hmMin(p.heure) : 9 * 60, fin = hmMin(prSv(p).heure_fin) != null ? hmMin(prSv(p).heure_fin) : debut + 240;
    const T = [];
    // Le jour même, avant le début : un rappel toutes les heures à partir de 15 h (le plus important)
    const av = `${p.titre} : c'est pour ce soir. Ouvre ta checklist et vérifie que tu as tout pris.`;
    for(let t = 15 * 60; t < debut; t += 60) T.push([prAt(d0, t), av]);
    for(let t = debut + 120; t < fin; t += 120) T.push([prAt(d0, t), `${p.titre} : pense à noter où tu poses ton matériel (Checklist, puis « Je l'ai posé à »).`]);
    const q = `${p.titre} : ton événement est-il terminé ? Ouvre la checklist et fais la vérification du retour pour ne rien oublier.`;
    T.push([prAt(d0, fin), q], [prAt(d0, fin + 120), q]);
    if(fin + 120 < 20 * 60) T.push([prAt(d0, 20 * 60), q]);
    const lend = new Date(d0 + 'T08:00:00'); lend.setDate(lend.getDate() + 1);
    T.push([lend, `${p.titre} : tu n'as pas encore vérifié le retour. Ouvre la checklist : tout est-il bien rentré ?`]);
    const cur = prGet(p.id) || p;
    const out = await prRapCreer(T.sort((a, b) => a[0] - b[0]).slice(0, 14));
    await prSuiviSave(cur, { rap_jour: out });
  } catch(e){ console.warn('rappels jour J', e); }
}
window.prPlanJour = prPlanJour;
async function prPlanRetour(p){
  try {
    await prRapSupprimer(p, 'rap_jour'); await prRapSupprimer(p, 'rap_retour');
    const now = new Date(), T = [];
    const st = prRetStats(p), rec = prARecup(p).length;
    const txt = `${p.titre} : vérifie le retour${rec ? ` (${rec} chose${rec > 1 ? 's' : ''} à récupérer sur place)` : ` (${st.total} chose${st.total > 1 ? 's' : ''} à contrôler)`}. Ouvre la checklist.`;
    T.push([new Date(now.getTime() + 60 * 60000), txt]);
    const soir = new Date(ymd(now) + 'T20:00:00'); if(soir.getTime() > now.getTime() + 2 * 3600000) T.push([soir, txt]);
    for(const n of [1, 2]){ const m = new Date(ymd(now) + 'T08:00:00'); m.setDate(m.getDate() + n); T.push([m, `${p.titre} : le retour n'est pas encore vérifié. Une minute suffit pour ne rien perdre.`]); }
    return await prRapCreer(T);
  } catch(e){ console.warn('rappels retour', e); return []; }
}



// ----- Recadrer une photo : on la déplace et on zoome sous un cadre, puis on valide -----
window.prCrop = function(src, onDone, o){
  o = o || {};
  const im = new Image();
  im.onerror = () => agToast('Image illisible', 'info');
  im.onload = () => {
    let base = document.createElement('canvas');
    const dessiner = (img, rot) => {
      const k = Math.min(1, 1600 / Math.max(img.width, img.height)), w = Math.round(img.width * k), h = Math.round(img.height * k);
      const c = document.createElement('canvas'); c.width = rot ? h : w; c.height = rot ? w : h;
      const x = c.getContext('2d'); if(rot){ x.translate(c.width / 2, c.height / 2); x.rotate(Math.PI / 2); x.drawImage(img, -w / 2, -h / 2, w, h); } else x.drawImage(img, 0, 0, w, h);
      return c;
    };
    base = dessiner(im, false);
    const old = document.getElementById('prCropS'); if(old) old.remove();
    const d = document.createElement('div'); d.id = 'prCropS'; d.className = 'zm cr'; d.setAttribute('data-no-draft', '');
    d.innerHTML = `<div class="zm-top"><button type="button" class="kd-back" id="crNo">Annuler</button><div class="zm-t" style="text-align:center"><b>Recadrer</b></div><button type="button" class="kd-back cr-ok" id="crOk">Valider</button></div>
      <div class="cr-stage" id="crStage"><canvas id="crImg"></canvas><div class="cr-frame" id="crFrame"></div></div>
      <div class="zm-bar"><input type="range" id="crZoom" min="1" max="6" step="0.01" value="1" aria-label="Zoom"><div class="cr-row"><div class="cr-asp" id="crAsp"><button type="button" data-a="1" class="on">Carré</button><button type="button" data-a="1.3333">4:3</button><button type="button" data-a="0.75">3:4</button></div><button type="button" class="cr-rot" id="crRot" aria-label="Pivoter" title="Pivoter">${agIcon('refresh', 20)}</button></div><span class="zm-hint">Fais glisser la photo, pince ou utilise le curseur pour zoomer</span></div>`;
    document.body.appendChild(d);
    const st = d.querySelector('#crStage'), cv = d.querySelector('#crImg'), fr = d.querySelector('#crFrame'), zs = d.querySelector('#crZoom');
    let asp = Number(o.asp) || 1, fw = 0, fh = 0, s = 1, smin = 1, x = 0, y = 0;
    const clamp = () => { const mw = Math.max(0, (base.width * s - fw) / 2), mh = Math.max(0, (base.height * s - fh) / 2); x = Math.max(-mw, Math.min(mw, x)); y = Math.max(-mh, Math.min(mh, y)); };
    const apply = () => { clamp(); cv.style.width = base.width * s + 'px'; cv.style.height = base.height * s + 'px'; cv.style.transform = `translate(calc(-50% + ${x}px), calc(-50% + ${y}px))`; };
    const layout = reset => {
      const W = st.clientWidth, H = st.clientHeight, m = 22;
      fw = Math.min(W - 2 * m, (H - 2 * m) * asp); fh = fw / asp;
      if(fh > H - 2 * m){ fh = H - 2 * m; fw = fh * asp; }
      fr.style.width = fw + 'px'; fr.style.height = fh + 'px';
      smin = Math.max(fw / base.width, fh / base.height);
      if(reset){ s = smin; x = 0; y = 0; zs.value = 1; } else { s = Math.max(s, smin); }
      cv.width = base.width; cv.height = base.height; cv.getContext('2d').drawImage(base, 0, 0);
      apply();
    };
    requestAnimationFrame(() => layout(true));
    zs.oninput = () => { s = smin * Number(zs.value); apply(); };
    const P = new Map(); let d0 = 0, s0 = 1;
    const dist = () => { const a = [...P.values()]; return a.length > 1 ? Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) : 0; };
    st.addEventListener('pointerdown', e => { st.setPointerCapture(e.pointerId); P.set(e.pointerId, { x: e.clientX, y: e.clientY }); if(P.size === 2){ d0 = dist(); s0 = s; } });
    st.addEventListener('pointermove', e => { if(!P.has(e.pointerId)) return; const prev = P.get(e.pointerId); P.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if(P.size === 2 && d0){ s = Math.max(smin, Math.min(smin * 6, s0 * dist() / d0)); zs.value = s / smin; apply(); }
      else if(P.size === 1){ x += e.clientX - prev.x; y += e.clientY - prev.y; apply(); } });
    const fin = e => { P.delete(e.pointerId); if(P.size < 2) d0 = 0; };
    st.addEventListener('pointerup', fin); st.addEventListener('pointercancel', fin);
    st.addEventListener('wheel', e => { e.preventDefault(); s = Math.max(smin, Math.min(smin * 6, s * (e.deltaY < 0 ? 1.1 : 0.9))); zs.value = s / smin; apply(); }, { passive: false });
    d.querySelector('#crAsp').addEventListener('click', e => { const b = e.target.closest('button'); if(!b) return; asp = Number(b.dataset.a); d.querySelectorAll('#crAsp button').forEach(x2 => x2.classList.toggle('on', x2 === b)); layout(true); });
    d.querySelector('#crRot').onclick = () => { base = dessiner(base, true); layout(true); };
    d.querySelector('#crNo').onclick = () => d.remove();
    d.querySelector('#crOk').onclick = () => {
      const sw = fw / s, sh = fh / s, sx = base.width / 2 - (fw / 2 + x) / s, sy = base.height / 2 - (fh / 2 + y) / s;
      const T = o.taille || 640, k = Math.min(1, T / Math.max(sw, sh)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(sw * k)); c.height = Math.max(1, Math.round(sh * k));
      c.getContext('2d').drawImage(base, sx, sy, sw, sh, 0, 0, c.width, c.height);
      const out = c.toDataURL('image/jpeg', 0.72); d.remove(); if(onDone) onDone(out);
    };
  };
  im.src = src;
};
// Prendre / choisir une image, puis la recadrer avant d'enregistrer
function prPhotoCrop(file, taille, cb){
  if(!file) return;
  const rd = new FileReader();
  rd.onload = () => prCrop(rd.result, cb, { taille });
  rd.readAsDataURL(file);
}
// ----- Photos des choses (miniatures légères) -----
// ----- Voir une photo en grand : pincer pour zoomer, double-toucher, glisser -----
window.prZoom = function(o){
  const old = document.getElementById('prZoom'); if(old) old.remove();
  PR.zm = o.actions || [];
  const d = document.createElement('div'); d.id = 'prZoom'; d.className = 'zm'; d.setAttribute('data-no-draft', '');
  d.innerHTML = `<div class="zm-top"><div class="zm-t"><b>${E(o.titre || '')}</b>${o.sous ? `<span>${E(o.sous)}</span>` : ''}</div><button type="button" class="zm-x" aria-label="Fermer" onclick="prZoomFermer()">${agIcon('x', 20)}</button></div>
    <div class="zm-stage" id="zmStage"><img id="zmImg" src="${E(o.src)}" alt="${E(o.titre || 'Photo')}" draggable="false"></div>
    <div class="zm-bar"><span class="zm-hint">Pince avec 2 doigts ou touche 2 fois pour zoomer</span><div class="zm-acts">${PR.zm.map((a, i) => `<button type="button" class="${a.danger ? 'dng' : ''}" onclick="prZoomAct(${i})">${E(a.label)}</button>`).join('')}</div></div>`;
  document.body.appendChild(d);
  const st = d.querySelector('#zmStage'), im = d.querySelector('#zmImg');
  let s = 1, x = 0, y = 0; const P = new Map(); let d0 = 0, s0 = 1, last = 0, lx = 0, ly = 0;
  const apply = () => { if(s <= 1.01){ s = 1; x = 0; y = 0; } im.style.transform = `translate(${x}px,${y}px) scale(${s})`; };
  const dist = () => { const a = [...P.values()]; return a.length > 1 ? Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) : 0; };
  st.addEventListener('pointerdown', e => { st.setPointerCapture(e.pointerId); P.set(e.pointerId, { x: e.clientX, y: e.clientY }); lx = e.clientX; ly = e.clientY;
    if(P.size === 2){ d0 = dist(); s0 = s; }
    else if(P.size === 1){ const t = Date.now(); if(t - last < 300){ s = s > 1.2 ? 1 : 2.6; apply(); } last = t; } });
  st.addEventListener('pointermove', e => { if(!P.has(e.pointerId)) return; const prev = P.get(e.pointerId); P.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if(P.size === 2 && d0){ s = Math.max(1, Math.min(6, s0 * dist() / d0)); apply(); }
    else if(P.size === 1 && s > 1){ x += e.clientX - prev.x; y += e.clientY - prev.y; apply(); } });
  const fin = e => { P.delete(e.pointerId); if(P.size < 2) d0 = 0; };
  st.addEventListener('pointerup', fin); st.addEventListener('pointercancel', fin);
  st.addEventListener('wheel', e => { e.preventDefault(); s = Math.max(1, Math.min(6, s * (e.deltaY < 0 ? 1.15 : 0.87))); apply(); }, { passive: false });
  d.addEventListener('keydown', e => { if(e.key === 'Escape') prZoomFermer(); }); d.tabIndex = -1; d.focus();
};
window.prZoomFermer = function(){ const z = document.getElementById('prZoom'); if(z) z.remove(); };
window.prZoomAct = function(i){ const a = (PR.zm || [])[i]; prZoomFermer(); if(a && a.fn) a.fn(); };

function prPhotoMini(file, taille, cb){
  if(!file) return;
  const rd = new FileReader();
  rd.onload = () => { const im = new Image(); im.onload = () => {
    const k = Math.min(1, taille / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(im.width * k)); c.height = Math.max(1, Math.round(im.height * k));
    c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); cb(c.toDataURL('image/jpeg', 0.68));
  }; im.onerror = () => agToast('Image illisible', 'info'); im.src = rd.result; };
  rd.readAsDataURL(file);
}
// Fenêtre unique pour les photos : prendre une photo OU choisir dans la galerie
window.prPhotoSheet = function(o){
  PR.ph = o;
  agSheet('prPhC', `<h3>${E(o.titre)}</h3>
    ${o.aide ? `<div class="ag-hint" style="margin-top:0">${E(o.aide)}</div>` : ''}
    <div class="ph-zone ${o.courant ? 'has' : ''}" id="prPhZone">${o.courant ? `<img src="${E(o.courant)}" alt="Photo actuelle">` : `<div class="ph-vide">${agIcon('camera', 36)}<span>Pas encore de photo</span></div>`}</div>
    <div class="ph-btns">
      <button type="button" class="ck-big ok" onclick="document.getElementById('prPhCam').click()">${agIcon('camera', 18)} Prendre une photo</button>
      <button type="button" class="ck-big" onclick="document.getElementById('prPhGal').click()">${agIcon('image', 18)} Choisir dans la galerie</button>
      <button type="button" class="ck-big" onclick="prBibOuvrir()">${agIcon('copy', 18)} Mes photos déjà prises</button>
      ${o.courant ? `<button type="button" class="ck-big" onclick="prPhRecadrer()">${agIcon('edit', 18)} Recadrer cette photo</button>` : ''}
      ${o.courant && o.onRemove ? `<button type="button" class="ph-rm" onclick="prPhRetirer()">Retirer la photo</button>` : ''}
    </div>
    <input id="prPhCam" class="ph-file" type="file" accept="image/*" capture="environment">
    <input id="prPhGal" class="ph-file" type="file" accept="image/*">`);
  ['prPhCam', 'prPhGal'].forEach(id => { const inp = document.getElementById(id); if(inp) inp.addEventListener('change', () => prPhotoCrop(inp.files && inp.files[0], o.taille || 640, d => { agCloseSheet('prPhC'); prBibAjout(d, o.titre); if(PR.ph && PR.ph.onPick) PR.ph.onPick(d); })); });
};
window.prPhRecadrer = function(){ const o = PR.ph; if(!o || !o.courant) return; agCloseSheet('prPhC'); prCrop(o.courant, d => { prBibAjout(d, o.titre); if(o.onPick) o.onPick(d); }, { taille: o.taille || 640 }); };
window.prPhRetirer = function(){ const o = PR.ph; agCloseSheet('prPhC'); if(o && o.onRemove) o.onRemove(); };
window.prImg = function(id, iid){
  const p = prGet(id), it = p && p.items.find(x => x.id === iid); if(!it) return;
  prPhotoSheet({ titre: 'Photo : ' + it.nom, aide: 'Pour reconnaître la chose d\'un coup d\'œil.', courant: it.photo || null,
    onPick: d => { it.photo = d; PR.open = null; prRowMaj(p, it); prSauverItems(p); agToast('Photo ajoutée'); },
    onRemove: () => { delete it.photo; prRowMaj(p, it); prSauverItems(p); } });
};
window.prImgVoir = function(id, iid, ev){
  if(ev) ev.stopPropagation();
  const p = prGet(id), it = p && p.items.find(x => x.id === iid); if(!it || !it.photo) return;
  prZoom({ src: it.photo, titre: it.nom, sous: [it.detail, it.pose ? 'Posé : ' + it.pose.lieu : ''].filter(Boolean).join(' · '), actions: [{ label: 'Recadrer', fn: () => prCrop(it.photo, d => { it.photo = d; prRowMaj(p, it); prSauverItems(p); }) }, { label: 'Changer la photo', fn: () => prImg(id, iid) }] });
};
// Photo d'une chose dans un kit (m = -1 : l'objet, sinon un élément dedans)
const prKitCible = (k, m) => prNoeud(k, m);
window.prKitImgChoisir = function(k, m){
  const t = prKitCible(k, m); if(!t) return;
  prPhotoSheet({ titre: 'Photo : ' + (t.nom || 'cette chose'), aide: 'Elle suivra le kit quand tu l\'ajoutes à une checklist.', courant: t.photo || null,
    onPick: d => { const c = prKitCible(k, m); if(c){ c.photo = d; prKitItems(); } }, onRemove: () => prKitImgOter(k, m) });
};
// Touche la vignette : si une photo existe, on la voit en grand (avec « Changer » et « Retirer »)
window.prKitImg = function(k, m){
  const t = prKitCible(k, m); if(!t) return;
  if(!t.photo){ prKitImgChoisir(k, m); return; }
  prZoom({ src: t.photo, titre: t.nom || 'Photo', sous: t.detail || '', actions: [{ label: 'Recadrer', fn: () => prCrop(t.photo, d => { t.photo = d; prKitItems(); }) }, { label: 'Changer la photo', fn: () => prKitImgChoisir(k, m) }, { label: 'Retirer', danger: true, fn: () => prKitImgOter(k, m) }] });
};
window.prKitImgOter = function(k, m){ const t = prKitCible(k, m); if(t){ delete t.photo; prKitItems(); } };
const prKitPh = (k, m, t) => t.photo
  ? `<span class="pr-phw"><button type="button" class="pr-ph" onclick="prKitImg(${k},${m})" aria-label="Voir la photo en grand" title="Voir la photo en grand"><img src="${E(t.photo)}" alt=""></button></span>`
  : `<button type="button" class="pr-ph" onclick="prKitImg(${k},${m})" aria-label="Ajouter une photo" title="Ajouter une photo">${agIcon('camera', 16)}</button>`;

// ----- « Je l'ai posé à… » -----
const PR_ENDROITS = ['Pied 1', 'Pied 2', 'Table de régie', 'Sac photo', 'Poche', 'Voiture', 'Scène', 'Prise murale'];
window.prPose = function(id, iid){
  const p = prGet(id), it = p && p.items.find(x => x.id === iid); if(!it) return;
  PR.pp = { id, iid, photo: (it.pose || {}).photo || null };
  const vus = [...new Set(p.items.map(i => i.pose && i.pose.lieu).filter(Boolean).concat(PR_ENDROITS))];
  agSheet('prPose', `<h3>Où est « ${E(it.nom)} » ?</h3>
    <div class="ag-hint" style="margin-top:0">Note l'endroit : à la fin, l'app te dit quoi récupérer et où.</div>
    <div class="ag-pills">${vus.slice(0, 14).map(v => `<button type="button" onclick="document.getElementById('prPoseL').value=this.textContent;prPoseGo()">${E(v)}</button>`).join('')}</div>
    <label for="prPoseL">Ou écris l'endroit</label><input id="prPoseL" value="${E((it.pose || {}).lieu || '')}" placeholder="Ex : Pied 2 côté scène, branché prise du fond" autocomplete="off" onkeydown="if(event.key==='Enter')prPoseGo()">
    <label>Photo de l'installation (facultatif)</label>
    <div class="ph-row"><div id="prPosePh" class="ph-mini">${PR.pp.photo ? `<img src="${E(PR.pp.photo)}" alt="Photo de l'endroit">` : agIcon('camera', 22)}</div><button type="button" class="ck-big" onclick="prPosePhotoSheet()">${PR.pp.photo ? 'Changer la photo' : 'Ajouter une photo'}</button></div>
    <button class="ck-big ok" style="margin-top:12px" onclick="prPoseGo()">Enregistrer</button>
    ${it.pose ? `<button class="btn-ghost" style="width:100%;margin-top:8px" onclick="prPoseOter()">Effacer l'endroit</button>` : ''}`);
};
window.prPosePhotoSheet = function(){
  prPhotoSheet({ titre: 'Photo de l\'installation', aide: 'Pour retrouver l\'endroit exact au moment de récupérer.', courant: PR.pp.photo || null,
    onPick: d => { PR.pp.photo = d; const b = document.getElementById('prPosePh'); if(b) b.innerHTML = `<img src="${d}" alt="Photo de l'endroit">`; },
    onRemove: () => { PR.pp.photo = null; const b = document.getElementById('prPosePh'); if(b) b.innerHTML = agIcon('camera', 22); } });
};
window.prPoseGo = function(){
  const { id, iid } = PR.pp || {}; const p = prGet(id), it = p && p.items.find(x => x.id === iid); if(!it) return;
  const lieu = nd(document.getElementById('prPoseL').value.trim()); if(!lieu){ agToast('Écris ou choisis un endroit', 'info'); return; }
  it.pose = { lieu, at: new Date().toISOString(), ...(PR.pp.photo ? { photo: PR.pp.photo } : {}) }; it.ret = undefined;
  agCloseSheet('prPose'); PR.open = null; prRowMaj(p, it); prSauverItems(p); agToast('Noté : ' + lieu);
};
window.prPoseOter = function(){
  const { id, iid } = PR.pp || {}; const p = prGet(id), it = p && p.items.find(x => x.id === iid); if(!it) return;
  delete it.pose; agCloseSheet('prPose'); prRowMaj(p, it); prSauverItems(p);
};

// ----- Événement terminé -----
const prSnoozeLire = () => { try { return JSON.parse(localStorage.getItem('pr_snooze') || '{}'); } catch(e){ return {}; } };
function prAFini(p){ // la date (et l'heure de fin) est passée mais tu n'as pas encore dit « terminé »
  if(prSv(p).fin_at || p.statut === 'finie' || !p.date_evt) return false;
  const j = jours(p.date_evt); if(j > 0) return false;
  if(j === 0){ const f = hmMin(prSv(p).heure_fin); const n = new Date(); if(f == null || n.getHours() * 60 + n.getMinutes() < f) return false; }
  const s = prSnoozeLire()[p.id]; return !(s && s > Date.now());
}
function prBandeau(p){
  const rem = prRemBandeau(p);
  if(prAFini(p)) return rem + `<div class="ck-ask"><b>Ton événement est-il terminé ?</b><span>Dis-le-moi : je te prépare la vérification du retour (ce qui est rentré, ce qu'il reste à récupérer).</span><div><button type="button" class="ck-big ok" onclick="prTermine(${p.id})">Oui, terminé</button><button type="button" class="ck-big" onclick="prPasEncore(${p.id})">Pas encore</button></div></div>`;
  return rem;
}
window.prPasEncore = function(id){ const o = prSnoozeLire(); o[id] = Date.now() + 2 * 3600000; try { localStorage.setItem('pr_snooze', JSON.stringify(o)); } catch(e){} prVueMaj(id); prMajAccueil(); agToast('Je te redemande plus tard'); };
window.prTermine = async function(id){
  const p = prGet(id); if(!p) return;
  const rap = await prPlanRetour(p); const cur = prGet(id) || p;
  const r = await prSuiviSave(cur, { fin_at: new Date().toISOString(), retour_at: null, rap_jour: [], rap_retour: rap });
  if(!r) return;
  if(prARemettre(cur).length) await prPlanRemise(prGet(id) || cur);
  prVerifEntretien();
  PR.depart = false; PR.open = null; prVueMaj(id); prRender(); prMajAccueil(); agToast('Événement terminé : vérifie le retour');
};
window.prRouvrir = async function(id){
  const p = prGet(id); if(!p) return;
  if(!await prAsk('L\'événement n\'est pas fini ? Je remets la checklist en mode « en cours » et j\'arrête les rappels de retour.')) return;
  await prRapSupprimer(p, 'rap_retour'); const cur = prGet(id) || p;
  await prSuiviSave(cur, { fin_at: null, retour_at: null, rap_retour: [] }); prVueMaj(id); prRender(); prMajAccueil();
};
window.prVoirDepart = function(id){ PR.depart = !PR.depart; prVueMaj(id); };

// ----- Vue « Retour » -----
const prRetRow = (p, it) => {
  const sub = [it.detail ? E(it.detail) : '', it.pose ? agIcon('pin', 13) + ' ' + E(it.pose.lieu) : '', it.ret === 'manque' && it.ret_note ? 'Manque : ' + E(it.ret_note) : ''].filter(Boolean).join(' · ');
  return `<div class="ck-it ${it.ret === true ? 'pris' : ''} ${it.ret === 'manque' ? 'manque' : ''}" data-iid="${it.id}"${prLSt(it.lieu)}>
    <button type="button" class="ck-main" aria-pressed="${it.ret === true}" onclick="prRet(${p.id},'${it.id}')"><span class="ck-box"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></span>
      ${it.photo ? `<img class="ck-pic" src="${E(it.photo)}" alt="" onclick="prImgVoir(${p.id},'${it.id}',event)">` : ''}<span class="ck-nm"><span class="ck-t">${E(it.nom)}</span>${sub ? `<span class="ck-s">${sub}</span>` : ''}</span>${Number(it.qte) > 1 ? `<span class="ck-q">×${Number(it.qte)}</span>` : ''}</button>
    ${it.pose && it.pose.photo ? `<img class="ck-th" src="${E(it.pose.photo)}" alt="" onclick="prPhotoVoir(${p.id},'${it.id}')">` : ''}
    <button type="button" class="ck-more ck-mq" onclick="prRetManque(${p.id},'${it.id}')" aria-label="Marquer comme manquant" title="Manque">Manque</button></div>`;
};
window.prPhotoVoir = function(id, iid){ const p = prGet(id), it = p && p.items.find(x => x.id === iid); if(it && it.pose && it.pose.photo) prZoom({ src: it.pose.photo, titre: it.nom, sous: 'Endroit : ' + it.pose.lieu }); };
function prRetourHtml(p){
  const S = prRetStats(p), pct = S.total ? Math.round(S.ok / S.total * 100) : 0, fait = !!prSv(p).retour_at, niv = prNiveau(pct), rec = prARecup(p);
  const L = prElig(p), grp = new Map();
  rec.forEach(i => { const k = i.pose.lieu; if(!grp.has(k)) grp.set(k, []); grp.get(k).push(i); });
  const autres = L.filter(i => !(i.pose && i.ret !== true && i.ret !== 'manque'));
  const cats = new Map(); autres.forEach(i => { const k = i.cat || 'Essentiel'; if(!cats.has(k)) cats.set(k, []); cats.get(k).push(i); });
  const mq = L.filter(i => i.ret === 'manque');
  return `<h3>${E(p.titre)} : le retour</h3>
    ${prRemBandeau(p)}
    <div class="ag-hint" style="margin-top:0">${fait ? 'Retour terminé.' : 'L\'événement est terminé. Vérifie que tout est rentré.'}</div>
    <div class="ck-hero ${niv}" id="ckHero"><div class="ck-ring" style="--p:${pct}"><b>${pct}%</b></div><div class="ck-ht"><b class="ck-hn">${fait ? (S.manque ? S.manque + ' manquant' + (S.manque > 1 ? 's' : '') : 'Tout est rentré') : (S.ok === S.total && S.total ? 'Tout est rentré' : 'Retour en cours')}</b><span class="ck-hs">${S.ok} sur ${S.total} rentrés${S.manque ? ' · ' + S.manque + ' manquant' + (S.manque > 1 ? 's' : '') : ''}</span><div class="ck-bar"><i style="width:${pct}%"></i></div></div></div>
    ${rec.length ? `<div class="ck-alerte">${agIcon('pin', 16)} Il reste ${rec.length} chose${rec.length > 1 ? 's' : ''} à récupérer sur place.</div>` : ''}
    ${grp.size ? `<div class="ck-sech">À récupérer sur place</div>${[...grp].map(([lieu, a]) => `<div class="ck-grp"><div class="ck-gt"><b>${agIcon('pin', 14)} ${E(lieu)}</b><span class="ck-gc">${a.length}</span></div></div>${a.map(i => prRetRow(p, i)).join('')}`).join('')}` : ''}
    ${cats.size ? `<div class="ck-sech">${grp.size ? 'Le reste à vérifier' : 'À vérifier'}</div>${[...cats].map(([c, a]) => `<div class="ck-grp"><div class="ck-gt"><b>${E(c)}</b><span class="ck-gc">${a.filter(i => i.ret === true).length}/${a.length}</span></div></div>${a.map(i => prRetRow(p, i)).join('')}`).join('')}` : ''}
    ${fait && mq.length ? `<div class="ck-sech">Manquants à régler</div>${mq.map(i => `<div class="ag-hint">${E(i.nom)}${i.ret_note ? ' : ' + E(i.ret_note) : ''}</div>`).join('')}` : ''}
    <div class="ck-foot">
      ${fait ? '' : `<button type="button" class="ck-big ok" onclick="prRetourFin(${p.id})">Terminer le retour</button>`}
      ${(p.date_evt && jours(p.date_evt) < 0) || fait ? `<button type="button" onclick="prBilan(${p.id})">${p.bilan ? 'Voir le bilan' : 'Faire le bilan'}</button>` : ''}
      <button type="button" onclick="prVoirDepart(${p.id})">Voir la liste de départ</button>
      <button type="button" onclick="prRouvrir(${p.id})">L'événement continue</button>
    </div>`;
}
window.prRet = function(id, iid){
  const p = prGet(id), it = p && p.items.find(x => x.id === iid); if(!it) return;
  it.ret = it.ret === true ? undefined : true; delete it.ret_note;
  prVibre(it.ret ? 25 : 10);
  prSauverItems(p); prVueMaj(id);
};
window.prRetManque = async function(id, iid){
  const p = prGet(id), it = p && p.items.find(x => x.id === iid); if(!it) return;
  const note = typeof agPrompt === 'function' ? await agPrompt(`« ${it.nom} » manque ?\nNote pourquoi (prêté au client, oublié sur place, cassé...)`, it.ret_note || '', { ok: 'Marquer manquant' }) : '';
  if(note === null) return;
  it.ret = 'manque'; it.ret_note = nd(String(note || '').trim()) || undefined; if(!it.ret_note) delete it.ret_note;
  prSauverItems(p); prVueMaj(id);
};
window.prRetourFin = async function(id){
  const p = prGet(id); if(!p) return;
  const S = prRetStats(p);
  if(S.reste.length){
    if(!await prAsk(`Il reste ${S.reste.length} chose${S.reste.length > 1 ? 's' : ''} non vérifiée${S.reste.length > 1 ? 's' : ''} (${S.reste.slice(0, 4).map(i => i.nom).join(', ')}${S.reste.length > 4 ? '...' : ''}).\n\nLes marquer comme manquantes et terminer ?`)) return;
    S.reste.forEach(i => { i.ret = 'manque'; });
  }
  await prRapSupprimer(p, 'rap_retour'); await prRapSupprimer(p, 'rap_verif');
  const cur = prGet(id) || p; cur.items = p.items;
  const r = await prSuiviSave(cur, { retour_at: new Date().toISOString(), rap_retour: [], rap_verif: [] });
  if(!r) return;
  prVueMaj(id); prRender(); prMajAccueil(); agToast(S.manque + S.reste.length ? 'Retour terminé : il y a des manquants' : 'Retour terminé : tout est rentré');
};
// ----- Après l'événement : tant qu'une checklist n'est pas vérifiée, l'app te rappelle (un rappel par jour à 9 h, qui se renouvelle tout seul) -----
const prVerifTxt = p => `${p.titre} : tu as une checklist à vérifier. Ouvre-la et contrôle que tout est bien rentré.`;
async function prVerifStop(p){
  try { if((prSv(p).rap_verif || []).length){ await prRapSupprimer(p, 'rap_verif'); const cur = prGet(p.id) || p; await prSuiviSave(cur, { rap_verif: [] }); } } catch(e){}
}
async function prVerifEntretien(){
  try {
    const now = new Date().toISOString(), att = new Set(prRetoursAttente().map(p => p.id));
    for(const p of PR.preps.slice()){
      const liste = prSv(p).rap_verif || [];
      if(!att.has(p.id)){ if(liste.length && (prSv(p).retour_at || p.statut === 'finie')) await prVerifStop(p); continue; }
      const futurs = liste.filter(r => r.due > now);
      if(futurs.length >= 3) continue;
      let d = futurs.length ? new Date(futurs[futurs.length - 1].due) : new Date();
      const T = [];
      for(let i = futurs.length; i < 6; i++){ d = new Date(d); if(futurs.length || i || d.getHours() >= 9) d.setDate(d.getDate() + 1); d.setHours(9, 0, 0, 0); T.push([d, prVerifTxt(p)]); }
      const out = await prRapCreer(T), cur = prGet(p.id) || p;
      await prSuiviSave(cur, { rap_verif: futurs.concat(out) });
    }
  } catch(e){ console.warn('entretien rappels verification', e); }
}
window.prVerifEntretien = prVerifEntretien;
// Carte sur l'accueil : « terminé ? » ou « retour à vérifier »
function prRetoursAttente(){
  return PR.preps.filter(p => { const s = prSv(p); return (s.fin_at && !s.retour_at) || prAFini(p); });
}
// Plusieurs checklists à vérifier : on choisit laquelle ouvrir
window.prRetoursListe = function(){
  const L = prRetoursAttente();
  agSheet('prRetL', `<h3>Checklists à vérifier</h3>
    <div class="ag-hint" style="margin-top:0">L'événement est passé : ouvre chaque checklist et vérifie que tout est bien rentré. Je te rappelle chaque jour tant que ce n'est pas fait.</div>
    <div class="ph-btns">${L.map(p => `<button type="button" class="ck-big kcl-r" onclick="agCloseSheet('prRetL');prVoir(${p.id})"><span class="lx-n"><b>${E(p.titre)}</b><small>${prSv(p).fin_at ? 'Retour à vérifier' : 'Événement passé : est-il terminé ?'}${p.date_evt ? ' · ' + E(dateFr(p.date_evt)) : ''}</small></span></button>`).join('') || '<div class="kd-vide">Rien à vérifier : tout est à jour.</div>'}</div>`);
};
(function(){
  if(typeof agRenderDashMini !== 'function') return;
  const ap = agRenderDashMini;
  agRenderDashMini = function(){
    const r = ap.apply(this, arguments);
    try {
      const el = document.getElementById('agDashMini'); if(!el) return r;
      const old = document.getElementById('prDashRet'); if(old) old.remove();
      const L = prRetoursAttente(); if(!L.length) return r;
      const p = L[0], s = prSv(p), rec = prARecup(p).length;
      const d = document.createElement('div'); d.id = 'prDashRet'; d.className = 'crm-fete pr-dash debut'; d.onclick = () => (L.length > 1 ? prRetoursListe() : prVoir(p.id));
      d.innerHTML = L.length > 1
        ? `<div class="ic">${agIcon('pin')}</div><div class="d"><b>${L.length} checklists à vérifier</b><span>${E(L.slice(0, 3).map(x => x.titre).join(', '))}${L.length > 3 ? '...' : ''}. Touche pour les ouvrir.</span></div>${agIcon('chev', 16)}`
        : `<div class="ic">${agIcon('pin')}</div><div class="d"><b>${s.fin_at ? 'Vérifie le retour : ' + E(p.titre) : E(p.titre) + ' : est-il terminé ?'}</b><span>${s.fin_at ? (rec ? `${rec} chose${rec > 1 ? 's' : ''} à récupérer sur place.` : 'Vérifie que tout est bien rentré.') : 'Dis-le-moi pour lancer la vérification du retour.'}</span></div>${agIcon('chev', 16)}`;
      const ref = el.querySelector('.ag-hello'); if(ref && ref.nextSibling) el.insertBefore(d, ref.nextSibling); else el.insertBefore(d, el.firstChild);
    } catch(e){ console.warn('prep retour dash', e); }
    return r;
  };
})();



// ----- Emplacement de base et emplacement TEMPORAIRE (voyage, événement) -----
// Une ligne de checklist a son emplacement (lieu). Si tu la ranges ailleurs pour l'événement, l'ancien est gardé dans base_lieu : badge « Temporaire »,
// « Vient de… », puis une alerte après l'événement jusqu'à ce que tout soit remis dans son emplacement d'origine.
const prTempMis = it => typeof it.base_lieu === 'string' && it.base_lieu !== (it.lieu || '');
const prFiniRem = p => !!(prSv(p).fin_at || p.statut === 'finie' || (p.date_evt && jours(p.date_evt) < 0));
const prARemettre = p => p.items.filter(prTempMis);
function prTousARemettre(){ const out = []; PR.preps.forEach(p => { if(prFiniRem(p)) prARemettre(p).forEach(it => out.push({ p, it })); }); return out; }
function prBasesSauver(){ try { localStorage.setItem('pr_bases', JSON.stringify(PR.bases)); } catch(e){} prLieuxSauver(); }
function prRemBandeau(p){
  if(!prFiniRem(p)) return '';
  const n = prARemettre(p).length; if(!n) return '';
  return `<div class="ck-alerte">${agIcon('refresh', 16)} ${n} chose${n > 1 ? 's' : ''} à remettre dans leur emplacement d'origine. <button type="button" class="ck-gall" onclick="prRemise()">Voir la liste</button></div>`;
}
// Range une ligne (et, pour un objet, ce qu'il y a dedans et ses compléments restés au même endroit) dans un autre emplacement
function prTempApplique(p, it, lieu){
  lieu = nd(String(lieu || '').trim());
  const ancien = it.lieu || '', cibles = [it];
  prDesc(p, it).forEach(x => { if((x.lieu || '') === ancien) cibles.push(x); });
  const base = cibles.slice();
  p.items.forEach(x => { if(x.comp_de && base.some(b => b.id === x.comp_de) && (x.lieu || '') === ancien) cibles.push(x); });
  cibles.forEach(c => {
    const orig = typeof c.base_lieu === 'string' ? c.base_lieu : (c.lieu || '');
    if(!lieu || lieu === orig){ if(typeof c.base_lieu === 'string'){ if(orig) c.lieu = orig; else delete c.lieu; delete c.base_lieu; } return; }
    if(typeof c.base_lieu !== 'string' && c.lieu) c.base_lieu = c.lieu; // il avait un emplacement de base : le nouveau est temporaire
    c.lieu = lieu;
  });
  if(!it.kit_id && lieu){ PR.bases[String(it.nom || '').toLowerCase()] = lieu; prBasesSauver(); } // une ligne à la main retient son emplacement
  return cibles.length;
}
function prTempBloc(id, sel, dest, hdl, tr){
  const noms = prEmpNoms(), arbre = prArbre(noms);
  return arbre.map(({ nom, niv }) => `<button type="button" class="ck-big lx-main lx-two ${nom === dest ? 'ok' : ''}" style="margin-left:${Math.min(niv, 6) * 14}px;--lc:${prLCol(nom)}" onclick="${hdl}(${E(JSON.stringify(nom))})">${prLieuImg(nom, 34) || agIcon('bag', 18)}<span class="lx-n"><b>${E(nom)}</b><small>${PR.lieuxDans[nom] ? 'dans ' + E(PR.lieuxDans[nom]) : 'grand emplacement'}</small></span></button>`).join('');
}
window.prTempChoisir = function(id, iid){
  const p = prGet(id), it = p && p.items.find(x => x.id === iid); if(!it) return;
  PR.tp = { id, iid };
  const mis = prTempMis(it), base = mis ? it.base_lieu : (it.lieu || '');
  agSheet('prTemp', `<h3>Ranger « ${E(it.nom)} » ailleurs</h3>
    <div class="ag-hint" style="margin-top:0">${base ? `Son emplacement de base est « ${E(prChemin(base))} ». Pour cet événement, tu le ranges dans un autre emplacement : l'app te dira de le remettre à sa place après.` : 'Cette ligne n\'a pas encore d\'emplacement de base : celui que tu choisis devient son emplacement.'}</div>
    ${mis ? `<button type="button" class="ck-big ok" onclick="prTempGo('')">Revenir à son emplacement d'origine : ${E(prChemin(it.base_lieu))}</button>` : ''}
    <div class="ph-btns" style="margin-top:10px">${prTempBloc(id, null, it.lieu || '', 'prTempGo')}</div>
    <label for="prTpN">Un nouvel emplacement</label>
    <div class="kc-add"><input id="prTpN" data-iac-off placeholder="Ex : Valise rouge, Carton du voyage" onkeydown="if(event.key==='Enter')prTempGo(this.value)"><button type="button" onclick="prTempGo(document.getElementById('prTpN').value)">Choisir</button></div>`);
};
window.prTempGo = function(v){
  const o = PR.tp || {}, p = prGet(o.id), it = p && p.items.find(x => x.id === o.iid); if(!it) return;
  v = nd(String(v || '').trim());
  const avant = (it.lieu || '');
  prTempApplique(p, it, v);
  agCloseSheet('prTemp'); PR.open = null; prSauverItems(p); prVueMaj(p.id); prMajAccueil();
  if(prTempMis(it)){ agToast(`« ${it.nom} » : ${prChemin(it.lieu)} (temporaire, vient de ${prChemin(it.base_lieu)})`); prPlanRemiseSi(p); }
  else agToast(v && v !== avant ? `« ${it.nom} » est rangé dans « ${v} »` : 'Remis dans son emplacement d\'origine');
  if(!prARemettre(p).length) prPlanRemiseStop(p);
};
// Plusieurs choses d'un coup : 1) on coche, 2) on choisit l'emplacement
window.prTempLot = function(id){ if(!prGet(id)) return; PR.tl = { id, sel: new Set(), dest: '' }; prTempLotRender(); };
function prTempLotRender(){
  const o = PR.tl, p = o && prGet(o.id); if(!p) return;
  const old = document.getElementById('prTempLot'), y = old ? old.scrollTop : 0;
  const L = p.items.filter(x => !x.inutile && !x.comp_de && !prHaut(p, x));
  const sh = agSheet('prTempLot', `<h3>Ranger plusieurs choses ailleurs</h3>
    <div class="ag-hint" style="margin-top:0">Pour cet événement seulement. Un objet part avec ce qu'il y a dedans. Après l'événement, l'app te dit de tout remettre à sa place.</div>
    <div class="kd-sec">1. Les choses à déplacer</div>
    <div class="ph-btns">${L.map(x => `<button type="button" class="ck-big kcl-r ${o.sel.has(x.id) ? 'ok' : ''}" onclick="prTempLotSel('${x.id}')"><span class="lx-n"><b>${o.sel.has(x.id) ? '✓ ' : ''}${E(x.nom)}</b><small>${x.lieu ? E(prChemin(x.lieu)) : 'Pas d\'emplacement'}</small></span></button>`).join('') || '<div class="kd-vide">Rien dans cette checklist.</div>'}</div>
    <div class="kd-sec">2. Le nouvel emplacement${o.dest ? ' : ' + E(o.dest) : ''}</div>
    <div class="ph-btns">${prTempBloc(o.id, null, o.dest, 'prTempLotDest')}</div>
    <div class="kc-add"><input id="prTlN" data-iac-off placeholder="Ou un nouvel emplacement" onkeydown="if(event.key==='Enter')prTempLotDest(this.value)"><button type="button" onclick="prTempLotDest(document.getElementById('prTlN').value)">Choisir</button></div>
    <button type="button" class="ck-big ok" style="margin-top:12px" ${o.sel.size && o.dest ? '' : 'disabled'} onclick="prTempLotGo()">${o.sel.size && o.dest ? `Ranger ${o.sel.size} chose${o.sel.size > 1 ? 's' : ''} dans « ${E(o.dest)} »` : 'Choisis des choses et un emplacement'}</button>`);
  if(sh) sh.scrollTop = y;
}
window.prTempLotSel = function(iid){ const o = PR.tl; if(!o) return; if(o.sel.has(iid)) o.sel.delete(iid); else o.sel.add(iid); prTempLotRender(); };
window.prTempLotDest = function(v){ const o = PR.tl; if(!o) return; v = nd(String(v || '').trim()); if(v) o.dest = v; prTempLotRender(); };
window.prTempLotGo = function(){
  const o = PR.tl, p = o && prGet(o.id); if(!p || !o.sel.size || !o.dest) return;
  let n = 0; p.items.filter(x => o.sel.has(x.id)).forEach(x => { prTempApplique(p, x, o.dest); n++; });
  agCloseSheet('prTempLot'); prSauverItems(p); prVueMaj(p.id); prMajAccueil();
  agToast(`${n} chose${n > 1 ? 's' : ''} rangée${n > 1 ? 's' : ''} dans « ${o.dest} » pour cet événement`); PR.tl = null;
  if(prARemettre(p).length) prPlanRemiseSi(p); else prPlanRemiseStop(p);
};
// ----- Après l'événement : tout remettre dans son emplacement d'origine -----
window.prRemis = function(id, iid, silencieux){
  const p = prGet(id), it = p && p.items.find(x => x.id === iid); if(!it || !prTempMis(it)) return;
  if(it.base_lieu) it.lieu = it.base_lieu; else delete it.lieu;
  delete it.base_lieu;
  prSauverItems(p); prMajAccueil();
  if(!prARemettre(p).length) prPlanRemiseStop(p);
  if(!silencieux){ agToast(`« ${it.nom} » est remis : ${it.lieu ? prChemin(it.lieu) : 'emplacement d\'origine'}`); prVueMaj(id); if(document.getElementById('prRemise')) prRemise(); }
};
window.prRemisLieu = function(lieu){
  const L = prTousARemettre().filter(({ it }) => (it.lieu || '') === lieu);
  L.forEach(({ p, it }) => prRemis(p.id, it.id, true));
  agToast(`${L.length} chose${L.length > 1 ? 's' : ''} remise${L.length > 1 ? 's' : ''} dans leur emplacement d'origine`);
  prRemise();
};
window.prRemise = function(){
  prRemiseEntretien();
  const L = prTousARemettre(), old = document.getElementById('prRemise'), y = old ? old.scrollTop : 0;
  if(!L.length){ agCloseSheet('prRemise'); if(old) agToast('Tout est rangé dans son emplacement d\'origine'); prMajAccueil(); return; }
  const grp = new Map(); L.forEach(o => { const k = o.it.lieu || ''; if(!grp.has(k)) grp.set(k, []); grp.get(k).push(o); });
  const sh = agSheet('prRemise', `<h3>À remettre dans leur emplacement d'origine</h3>
    <div class="ag-hint" style="margin-top:0">Ces choses ont quitté leur emplacement pour un événement. Remets-les où elles vivent d'habitude, puis confirme.</div>
    ${[...grp].map(([lieu, a]) => `<div class="ck-grp"><div class="ck-gt"><b>${agIcon('bag', 14)} Dans « ${E(lieu ? prChemin(lieu) : 'sans emplacement')} » (temporaire)</b><span class="ck-gc">${a.length}</span></div>
        <div class="ck-gb"><button type="button" class="ck-gall" onclick="prRemisLieu(${E(JSON.stringify(lieu))})">Tout ce qui est dans « ${E(lieu || 'cet emplacement')} » est remis</button></div></div>
      ${a.map(({ p, it }) => `<div class="ck-it ck-tempo"${prLSt(it.base_lieu)}><div class="ck-main rem-main">${prLieuImg(it.base_lieu, 40) || `<span class="kl-ph kl-pi">${agIcon('bag', 18)}</span>`}<span class="ck-nm"><span class="ck-t">${E(it.nom)}</span><span class="ck-s">Remettre dans : ${E(prChemin(it.base_lieu))} · ${E(p.titre)}</span></span>${Number(it.qte) > 1 ? `<span class="ck-q">×${Number(it.qte)}</span>` : ''}</div><button type="button" class="ck-more ck-mq" onclick="prRemis(${p.id},'${it.id}')">Remis</button></div>`).join('')}`).join('')}`);
  if(sh) sh.scrollTop = y;
};
// Rappels sur le téléphone (table reminders existante) : le lendemain de l'événement, puis tous les 2-3 jours, jusqu'à ce que tout soit remis
async function prPlanRemise(p){
  try {
    if(!p) return;
    await prRapSupprimer(p, 'rap_remise');
    const n = prARemettre(p).length; if(!n){ const c0 = prGet(p.id) || p; await prSuiviSave(c0, { rap_remise: [] }); return; }
    const txt = `${p.titre} : remets ${n} chose${n > 1 ? 's' : ''} dans leur emplacement d'origine (ouvre la checklist, « Voir la liste »).`;
    const fin = prSv(p).fin_at ? new Date() : (p.date_evt ? new Date(p.date_evt + 'T12:00:00') : null); if(!fin) return;
    const T = [];
    if(prSv(p).fin_at) T.push([new Date(Date.now() + 3 * 3600000), txt]);
    [1, 2, 4, 6, 8, 10, 12, 14].forEach(k => { const d = new Date(fin); d.setDate(d.getDate() + k); d.setHours(9, 0, 0, 0); T.push([d, txt]); });
    const out = await prRapCreer(T);
    const cur = prGet(p.id) || p; await prSuiviSave(cur, { rap_remise: out });
  } catch(e){ console.warn('rappels remise', e); }
}
window.prPlanRemise = prPlanRemise;
function prPlanRemiseSi(p){ const now = new Date().toISOString(); if(!(prSv(p).rap_remise || []).some(r => r.due > now)) prPlanRemise(p); }
async function prPlanRemiseStop(p){
  try { if((prSv(p).rap_remise || []).length){ await prRapSupprimer(p, 'rap_remise'); const cur = prGet(p.id) || p; await prSuiviSave(cur, { rap_remise: [] }); } } catch(e){}
}

// Les rappels continuent tant que quelque chose n'est pas remis : à chaque ouverture de l'app, si moins de 3 rappels restent à venir, on en programme d'autres (un tous les 2 jours, à 9 h)
async function prRemiseEntretien(){
  try {
    const now = new Date().toISOString();
    for(const p of PR.preps.slice()){
      if(!prFiniRem(p)) continue;
      const n = prARemettre(p).length, liste = prSv(p).rap_remise || [];
      if(!n){ if(liste.length) await prPlanRemiseStop(p); continue; }
      const futurs = liste.filter(r => r.due > now);
      if(futurs.length >= 3) continue;
      let d = futurs.length ? new Date(futurs[futurs.length - 1].due) : new Date();
      const T = [], txt = `${p.titre} : remets ${n} chose${n > 1 ? 's' : ''} dans leur emplacement d'origine (ouvre la checklist, « Voir la liste »).`;
      for(let i = futurs.length; i < 6; i++){ d = new Date(d); d.setDate(d.getDate() + (futurs.length || i ? 2 : 1)); d.setHours(9, 0, 0, 0); T.push([d, txt]); }
      const out = await prRapCreer(T), cur = prGet(p.id) || p;
      await prSuiviSave(cur, { rap_remise: futurs.concat(out) });
    }
  } catch(e){ console.warn('entretien rappels remise', e); }
}
window.prRemiseEntretien = prRemiseEntretien;
// Carte sur l'accueil
(function(){
  if(typeof agRenderDashMini !== 'function') return;
  const ap = agRenderDashMini;
  agRenderDashMini = function(){
    const r = ap.apply(this, arguments);
    try {
      const el = document.getElementById('agDashMini'); if(!el) return r;
      const old = document.getElementById('prDashRem'); if(old) old.remove();
      const L = prTousARemettre(); if(!L.length) return r;
      const d = document.createElement('div'); d.id = 'prDashRem'; d.className = 'crm-fete pr-dash debut'; d.onclick = () => prRemise();
      d.innerHTML = `<div class="ic">${agIcon('refresh')}</div><div class="d"><b>${L.length} chose${L.length > 1 ? 's' : ''} à remettre dans leur emplacement d'origine</b><span>${E(L.slice(0, 3).map(({ it }) => it.nom).join(', '))}${L.length > 3 ? '...' : ''} : touche pour voir la liste.</span></div>${agIcon('chev', 16)}`;
      const ref = el.querySelector('.ag-hello'); if(ref && ref.nextSibling) el.insertBefore(d, ref.nextSibling); else el.insertBefore(d, el.firstChild);
    } catch(e){ console.warn('prep remise dash', e); }
    return r;
  };
})();

// ----- Garder une checklist à jour avec son kit -----
function prKitDiff(p, k){
  const exp = prItemsDuKit(k), cur = p.items.filter(i => i.kit_id === k.id);
  const vus = new Set(((prSv(p).kits_vus || {})[k.id]) || []);
  const parK = new Map(cur.filter(i => i.kref).map(i => [i.kref, i])), used = new Set(), pairs = [], ajout = [], change = [], idmap = new Map();
  exp.forEach(e => {
    let c = e.kref && parK.get(e.kref);
    if(!c) c = cur.find(i => !used.has(i) && !i.kref && i.nom === e.nom && (i.detail || '') === (e.detail || '')) || null;
    if(c){ used.add(c); pairs.push([e, c]); idmap.set(e.id, c.id); if(c.nom !== e.nom || (c.detail || '') !== (e.detail || '') || (c.photo || '') !== (e.photo || '') || ((typeof c.base_lieu === 'string' ? c.base_lieu : c.lieu) || '') !== (e.lieu || '') || (Number(c.qte) || 1) !== (Number(e.qte) || 1)) change.push([e, c]); }
    else if(!(e.kref && vus.has(e.kref))) ajout.push(e);
  });
  const retire = cur.filter(c => !used.has(c) && c.kref && !exp.some(e => e.kref === c.kref));
  return { exp, pairs, ajout, change, retire, idmap, n: ajout.length + change.length + retire.length };
}
window.prKitDepuisCk = function(id, kid){ prKitForm(kid, { back: id }); };
window.prKitSync = async function(id, kid, auto){
  const p = prGet(id), k = PR.kits.find(x => x.id === kid); if(!p || !k) return;
  const d = prKitDiff(p, k); if(!d.n){ if(!auto) agToast('Cette checklist est déjà à jour', 'info'); return; }
  const lignes = [d.ajout.length ? `${d.ajout.length} à ajouter (${d.ajout.slice(0, 3).map(x => x.nom).join(', ')}${d.ajout.length > 3 ? '...' : ''})` : '', d.retire.length ? `${d.retire.length} à retirer (${d.retire.slice(0, 3).map(x => x.nom).join(', ')}${d.retire.length > 3 ? '...' : ''})` : '', d.change.length ? `${d.change.length} à mettre à jour (nom, photo, rangement…)` : ''].filter(Boolean);
  if(!await prAsk(`Le kit « ${k.nom} » a changé. Mettre à jour cette checklist ?\n\n- ${lignes.join('\n- ')}\n\nTes cases cochées sont gardées.`)) return;
  // mises à jour des choses déjà présentes
  d.pairs.forEach(([e, c]) => { c.kref = e.kref; c.nom = e.nom; c.qte = e.qte; if(e.detail) c.detail = e.detail; else delete c.detail; if(e.photo) c.photo = e.photo; else delete c.photo; if(typeof c.base_lieu === 'string'){ if(e.lieu) c.base_lieu = e.lieu; } else if(e.lieu) c.lieu = e.lieu; else delete c.lieu; });
  // sacs (groupes) : un nouvel élément dedans rejoint l'objet déjà présent
  const sid = new Map(); d.pairs.forEach(([e, c]) => { if(!e.chef) return; if(c.chef) sid.set(e.chef, c.chef); else { c.chef = e.chef; if(!c.sur_id && !e.sur_id) c.sur_id = e.chef; sid.set(e.chef, e.chef); } });
  const neufs = d.ajout.map(e => { const c = { ...e }; if(c.sur_id && sid.has(c.sur_id)) c.sur_id = sid.get(c.sur_id); if(c.chef && sid.has(c.chef)) c.chef = sid.get(c.chef); if(c.comp_de && d.idmap.has(c.comp_de)) c.comp_de = d.idmap.get(c.comp_de); return c; });
  const ids = new Set(d.retire.map(x => x.id)); p.items = p.items.filter(x => !ids.has(x.id) && !(x.comp_de && ids.has(x.comp_de)));
  neufs.forEach(c => {
    const dernierGroupe = c.sur_id ? Math.max(-1, ...p.items.map((x, i) => x.sur_id === c.sur_id ? i : -1)) : -1;
    const dernierKit = Math.max(-1, ...p.items.map((x, i) => x.kit_id === kid ? i : -1));
    const pos = dernierGroupe >= 0 ? dernierGroupe : dernierKit;
    if(pos >= 0) p.items.splice(pos + 1, 0, c); else p.items.push(c);
  });
  prRegroupe(p);
  const vus = { ...(prSv(p).kits_vus || {}) }; vus[kid] = d.exp.map(x => x.kref).filter(Boolean);
  await prSuiviSave(p, { kits_vus: vus }); prVueMaj(id); prRender(); agToast('Checklist mise à jour avec le kit');
};

setTimeout(async () => { try { const s = typeof sb !== 'undefined' ? (await sb.auth.getSession()).data : null; if(s && s.session){ await prCharger(); prMajAccueil(); prRemiseEntretien(); prVerifEntretien(); if(document.getElementById('page-prep') && document.getElementById('page-prep').classList.contains('active')) prRender(); } } catch(e){} }, 1600);

(function prCss(){
  if(document.getElementById('prCss')) return;
  const st = document.createElement('style'); st.id = 'prCss';
  st.textContent = `
.pr-top{display:flex;gap:8px;margin-bottom:12px}.pr-top button{flex:1;margin:0;display:inline-flex;align-items:center;justify-content:center;gap:6px}
.pr-list{margin-top:10px}
.pr-card{display:flex;align-items:center;gap:12px;padding:12px;border-radius:14px;background:var(--card2);border:1px solid var(--border);margin:8px 0;cursor:pointer}
.pr-card .ic,.pr-dash .ic{flex-shrink:0;width:38px;height:38px;border-radius:12px;background:var(--card);display:flex;align-items:center;justify-content:center;color:var(--accent)}
.pr-card .d{flex:1;min-width:0}.pr-card b{display:block;color:var(--text);font-size:14px}.pr-card span{display:block;color:var(--muted);font-size:12.5px;margin-top:2px}.pr-card small{color:var(--muted);font-size:11.5px}
.pr-bar{height:6px;border-radius:99px;background:var(--card);margin:6px 0 4px;overflow:hidden}.pr-bar i{display:block;height:100%;border-radius:99px;background:#f5a524}
.pr-bar.pret i{background:#34c759}.pr-bar.presque i{background:var(--accent)}.pr-bar.debut i{background:#ff6b5a}
.pr-score{display:flex;align-items:center;gap:14px;margin:12px 0}.pr-score b{display:block;color:var(--text);font-size:16px}.pr-score span{color:var(--muted);font-size:13px}
.pr-ring{--p:0;flex-shrink:0;width:64px;height:64px;border-radius:50%;background:conic-gradient(var(--accent) calc(var(--p)*1%),var(--card2) 0);display:flex;align-items:center;justify-content:center;position:relative}
.pr-ring::before{content:'';position:absolute;inset:6px;border-radius:50%;background:var(--card)}.pr-ring b{position:relative;font-size:15px!important}
.pr-ring.big{width:96px;height:96px;margin:6px auto 10px}.pr-ring.big b{font-size:22px!important}
.pr-score.pret .pr-ring{background:conic-gradient(var(--green) calc(var(--p)*1%),var(--card2) 0)}
.pr-cons{display:flex;flex-direction:column;gap:6px;padding:10px 12px;border-radius:12px;background:var(--card2);font-size:13px;color:var(--text);line-height:1.45}
.pr-cons div{display:flex;gap:6px;align-items:flex-start}.pr-cons svg{flex-shrink:0;margin-top:2px;color:#f5a524}
.pr-acts{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0}.pr-acts button{flex:1;margin:0;min-width:120px;display:inline-flex;align-items:center;justify-content:center;gap:6px}
.pr-acts.small button{flex:none;min-width:0;width:auto!important;background:transparent;border:1px solid var(--border);color:var(--muted);border-radius:10px;padding:8px 10px;font-size:12.5px;cursor:pointer}
.pr-cat{margin:14px 0 4px;font-size:12px;font-weight:700;color:var(--muted);text-transform:uppercase;letter-spacing:.04em}
.pr-bloc{border-bottom:1px solid var(--border)}.pr-bloc>.pr-it{border-bottom:0}.pr-nd{flex:1;min-width:0;display:flex;flex-direction:column;gap:0}
.pr-det{background:transparent;border:0;padding:2px 0;margin:0;font-size:12px;color:var(--muted);width:100%}
.pr-sous{margin:0 0 10px 14px;padding-left:10px;border-left:2px solid var(--border)}.pr-it2{padding:4px 0}
.pr-add2{margin-top:6px}.pr-idees{margin-top:6px}.pr-idees button{font-size:12px;padding:5px 10px}
#prKitF .pr-add input#prKDet{flex:0 0 28%}
.ph-zone{margin:12px 0;aspect-ratio:4/3;border-radius:18px;border:1px dashed var(--border);background:var(--card2);display:flex;align-items:center;justify-content:center;overflow:hidden}.ph-zone.has{border-style:solid}.ph-zone img{width:100%;height:100%;object-fit:cover;display:block}
.ph-vide{display:flex;flex-direction:column;align-items:center;gap:8px;color:var(--muted);font-size:13px}
.ph-btns{display:flex;flex-direction:column;gap:10px}.ph-btns .ck-big{display:flex;align-items:center;justify-content:center;gap:8px;margin:0}.ph-rm{background:none;border:0;color:var(--muted);padding:10px;font-size:13px;text-decoration:underline;cursor:pointer}
.ph-file{display:none}
.ph-row{display:flex;align-items:center;gap:12px;margin:6px 0}.ph-row .ck-big{flex:1;margin:0}.ph-mini{flex:none;width:64px;height:64px;border-radius:14px;border:1px dashed var(--border);background:var(--card2);display:flex;align-items:center;justify-content:center;color:var(--muted);overflow:hidden}.ph-mini img{width:100%;height:100%;object-fit:cover}
.zm{position:fixed;inset:0;z-index:100000;background:#000;display:flex;flex-direction:column;outline:0}
.zm-top{display:flex;align-items:center;gap:12px;padding:calc(env(safe-area-inset-top,0px) + 14px) 16px 10px}.zm-t{flex:1;min-width:0;display:flex;flex-direction:column}.zm-t b{color:#fff;font-size:17px}.zm-t span{color:#bbb;font-size:13px;margin-top:2px}
.zm-x{flex:none;width:44px;height:44px;border-radius:50%;border:0;background:rgba(255,255,255,.14);color:#fff;display:flex;align-items:center;justify-content:center;cursor:pointer;padding:0;margin:0}
.zm-stage{flex:1;min-height:0;display:flex;align-items:center;justify-content:center;overflow:hidden;touch-action:none}.zm-stage img{max-width:100%;max-height:100%;object-fit:contain;transform-origin:center;user-select:none;-webkit-user-drag:none;border-radius:6px}
.zm-bar{padding:10px 16px calc(env(safe-area-inset-bottom,0px) + 16px);display:flex;flex-direction:column;gap:10px;align-items:center}.zm-hint{color:#999;font-size:12px}
.zm-acts{display:flex;gap:10px;width:100%}.zm-acts button{flex:1;height:48px;border-radius:14px;border:1px solid rgba(255,255,255,.2);background:rgba(255,255,255,.1);color:#fff;font-size:15px;font-weight:700;cursor:pointer;margin:0;padding:0}.zm-acts button.dng{color:#ff7b7b;border-color:rgba(229,72,77,.5)}
.lc-dot{display:inline-block;width:11px;height:11px;border-radius:50%;background:var(--lc,#888);flex:none;margin-right:6px;vertical-align:-1px}
.kl-row[style*="--lc"],.kd-sub[style*="--lc"]{border-left:6px solid var(--lc);background:linear-gradient(90deg,color-mix(in srgb,var(--lc) 11%,var(--card)),var(--card) 55%)}
.kd-pan[style*="--lc"]{border-left:6px solid var(--lc);background:linear-gradient(90deg,color-mix(in srgb,var(--lc) 10%,var(--card)),var(--card) 60%)}
.kd-c[style*="--lc"]{border-color:var(--lc);background:color-mix(in srgb,var(--lc) 18%,var(--card2))}
.lx-r[style*="--lc"] .lx-main{border-left:6px solid var(--lc)}
.ck-it[style*="--lc"]{border-left:6px solid var(--lc)}
.ck-grp[style*="--lc"] .ck-gt{display:flex!important;width:100%;align-items:center;gap:8px}.ck-grp[style*="--lc"] .ck-gt b{color:var(--text)!important;flex:1;min-width:0;white-space:normal}.ck-grp[style*="--lc"] .ck-gt .ck-gc{flex:none}
.ck-grp[style*="--lc"] .ck-gt{background:linear-gradient(90deg,color-mix(in srgb,var(--lc) 30%,var(--card2)),color-mix(in srgb,var(--lc) 8%,var(--card2)));border:1px solid color-mix(in srgb,var(--lc) 50%,var(--border));border-left:6px solid var(--lc);border-radius:14px;padding:9px 12px}
.lc-pal{display:flex;flex-wrap:wrap;gap:10px;margin:8px 0}
.lc-sw{width:44px;height:44px;border-radius:50%;background:var(--c);border:3px solid var(--card2);box-shadow:0 0 0 1px var(--border);cursor:pointer;padding:0!important;margin:0!important;position:relative;flex:none}
.lc-sw.on{box-shadow:0 0 0 3px var(--text);}.lc-sw.used::after{content:"";position:absolute;right:-2px;top:-2px;width:12px;height:12px;border-radius:50%;background:var(--text);border:2px solid var(--card2)}
.lc-own{display:flex;align-items:center;justify-content:center;background:conic-gradient(#f66,#fc6,#6f6,#6cf,#c6f,#f66);color:#111;font-weight:900;font-size:20px;overflow:hidden}.lc-own input{position:absolute;inset:0;opacity:0;width:100%;height:100%;cursor:pointer}
.cr{background:#000;z-index:100002}.cr-stage{flex:1;min-height:0;position:relative;overflow:hidden;touch-action:none;background:#0b0b0b}
.cr-stage canvas{position:absolute;left:50%;top:50%;max-width:none;user-select:none;-webkit-user-drag:none}
.cr-frame{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);border:2px solid var(--accent);border-radius:14px;box-shadow:0 0 0 9999px rgba(0,0,0,.68);pointer-events:none}
.cr-frame::before,.cr-frame::after{content:"";position:absolute;background:rgba(255,255,255,.25)}.cr-frame::before{left:33.3%;right:33.3%;top:0;bottom:0;background:none;border-left:1px solid rgba(255,255,255,.25);border-right:1px solid rgba(255,255,255,.25)}.cr-frame::after{top:33.3%;bottom:33.3%;left:0;right:0;background:none;border-top:1px solid rgba(255,255,255,.25);border-bottom:1px solid rgba(255,255,255,.25)}
.cr .zm-bar input[type=range]{width:100%;accent-color:var(--accent);margin:4px 0}
.cr-row{display:flex;align-items:center;gap:10px;width:100%}.cr-asp{display:flex;gap:8px;flex:1}.cr-asp button{flex:1;height:44px;border-radius:12px;border:1px solid rgba(255,255,255,.2);background:rgba(255,255,255,.08);color:#fff;font-weight:700;font-size:14px;cursor:pointer;margin:0;padding:0}.cr-asp button.on{background:var(--accent);color:#141414;border-color:var(--accent)}
.cr-rot{flex:none;width:44px;height:44px;border-radius:12px;border:1px solid rgba(255,255,255,.2);background:rgba(255,255,255,.08);color:#fff;display:flex;align-items:center;justify-content:center;cursor:pointer;padding:0;margin:0}
.cr .cr-ok{background:var(--accent);color:#141414;border-color:var(--accent)}
.kp-lock{display:flex;align-items:center;gap:14px;width:100%;text-align:left;padding:14px;margin:18px 0 0!important;border-radius:16px;border:1px solid var(--border);background:var(--card2);color:var(--text);cursor:pointer}
.kp-lock.on{border-color:color-mix(in srgb,var(--accent) 50%,var(--border));background:color-mix(in srgb,var(--accent) 12%,var(--card2))}.kp-lock.on .ag-i{color:var(--accent)}
.kp-lock span{display:flex;flex-direction:column;gap:3px}.kp-lock b{font-size:16px}.kp-lock small{font-size:12.5px;color:var(--muted);line-height:1.35}
.kp-del{display:flex;align-items:center;justify-content:center;gap:8px;width:100%;min-height:50px;margin:10px 0 4px!important;padding:8px 12px;border-radius:14px;border:1px solid rgba(229,72,77,.5);background:rgba(229,72,77,.1);color:#ff7b7f;font-weight:800;font-size:14.5px;cursor:pointer}
.kp-del.off{border-color:var(--border);background:transparent;color:var(--muted);font-weight:600;font-size:13px}
.nm-grp{display:flex;flex-direction:column;gap:10px}
.nm-card{display:flex;align-items:center;gap:14px;padding:14px;border-radius:16px;border:1px solid var(--border);background:var(--card2);cursor:pointer;position:relative;margin:0!important}
.nm-card input{position:absolute;opacity:0;pointer-events:none}
.nm-ic{flex:none;width:44px;height:44px;border-radius:13px;background:var(--card);display:flex;align-items:center;justify-content:center;color:var(--muted)}
.nm-t{flex:1;min-width:0;display:flex;flex-direction:column;gap:3px}.nm-t b{font-size:16px;color:var(--text)}.nm-t small{font-size:12.5px;color:var(--muted);line-height:1.35}
.nm-ck{flex:none;width:30px;height:30px;border-radius:50%;border:2px solid var(--border);display:flex;align-items:center;justify-content:center;color:transparent}
.nm-card.on{border-color:var(--accent);background:color-mix(in srgb,var(--accent) 12%,var(--card2))}.nm-card.on .nm-ck{background:var(--accent);border-color:var(--accent);color:#141414}.nm-card.on .nm-ic{color:var(--accent)}
.ck-gall.sync{background:color-mix(in srgb,#f5a524 20%,var(--card2))!important;border-color:#f5a524!important;color:var(--text)!important}
.ck-gb{flex-wrap:wrap}
.case-btns{display:flex;flex-wrap:wrap;gap:8px;margin:8px 0 4px}.case-btns button{display:inline-flex;align-items:center;gap:7px;height:38px;padding:0 12px;border-radius:11px;border:1px solid var(--border);background:var(--card2);color:var(--text);font-size:12.5px;font-weight:600;cursor:pointer;margin:0!important;width:auto!important}.case-btns button b{font-size:13px;color:var(--accent);font-weight:800}
.ttl-in{font-weight:800!important}
.ck-gt b,.pr-card b{font-weight:800}
.ck-t{font-weight:700}
.kl-search{display:flex;align-items:center;gap:10px;height:50px;padding:0 14px;border-radius:14px;border:1px solid var(--border);background:var(--card);color:var(--muted);margin:0 0 12px}.kl-search input{flex:1;min-width:0;height:100%;border:0;background:transparent;color:var(--text);font-size:15px;margin:0;padding:0}.kl-search input:focus{outline:0}.kl-search b{color:var(--accent);font-size:13px;flex:none}
.kl-count{font-size:13px;color:var(--muted);margin:0 0 10px}
.kl-row,.kd-sub{display:flex;align-items:center;gap:12px;width:100%;text-align:left;background:var(--card);border:1px solid var(--border);border-radius:16px;padding:10px 12px;margin:0 0 8px;color:var(--text);cursor:pointer}
.kl-row:active,.kd-sub:active{background:var(--card2)}
.kl-ph{width:46px;height:46px;border-radius:12px;object-fit:cover;flex:none;border:1px solid var(--border)}.kl-ph.sm{width:38px;height:38px;border-radius:10px}.kl-pi{display:flex;align-items:center;justify-content:center;background:var(--card2);color:var(--muted);font-weight:800;font-size:16px}
.kl-t{flex:1;min-width:0;display:flex;flex-direction:column;gap:3px}.kl-t b{font-size:16px;line-height:1.2;color:var(--text);overflow:hidden;text-overflow:ellipsis}.kl-t b small{font-weight:500;color:var(--muted);font-size:12.5px}
.kl-w{display:flex;align-items:center;gap:6px;font-size:12.5px;color:#b9b9b9;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}.kl-w .lx-ph{border-radius:5px}
.kl-b{flex:none;font-weight:800;font-size:13px;color:var(--accent);background:color-mix(in srgb,var(--accent) 14%,var(--card2));border-radius:99px;padding:4px 10px}
.kl-sk{background:var(--card2);color:var(--muted)}
.kl-chev{flex:none;color:var(--muted);display:flex}
.kd-act{display:flex;align-items:center;justify-content:center;gap:8px;width:100%;height:50px;margin:18px 0 0!important;border-radius:14px;border:1px solid var(--border);background:var(--card2);color:var(--text);font-weight:700;font-size:15px;cursor:pointer}
.kd-act+.kd-del{margin-top:10px!important}
#prKObj .modal-wrap>.close,#prKSub .modal-wrap>.close{display:none}
#prKObj .modal-wrap,#prKSub .modal-wrap{padding-top:6px}
.kd-nav{display:flex;align-items:center;gap:10px;margin:0 0 10px}.kd-back{height:44px;padding:0 16px;border-radius:13px;border:1px solid var(--border);background:var(--card2);color:var(--text);font-weight:800;font-size:15px;cursor:pointer;margin:0;width:auto!important}
.kd-ttl{flex:1;text-align:center;font-weight:800;font-size:17px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.kd-dup{width:44px!important;height:44px;border-radius:13px;border:1px solid var(--border);background:var(--card2);color:var(--text);display:flex;align-items:center;justify-content:center;cursor:pointer;padding:0!important;margin:0!important;flex:none}
.kd-crumb{display:flex;align-items:center;gap:10px;font-size:12.5px;color:var(--muted);margin:0 0 12px}.kd-crumb span:first-child{flex:1}.kd-crumb b{color:var(--accent)}
.kd-pn{display:flex;gap:6px}.kd-pn button{width:44px!important;height:40px;font-size:26px;font-weight:600;line-height:1;border-radius:12px;border:1px solid var(--border);background:var(--card2);color:var(--text);display:flex;align-items:center;justify-content:center;cursor:pointer;padding:0!important;margin:0!important}.kd-pn button:disabled{opacity:.3}
.kd-sec{font-size:12px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:var(--muted);margin:18px 0 8px}
.kd-pan{background:var(--card);border:1px solid var(--border);border-radius:16px;padding:12px}.kd-row{display:flex;align-items:center;gap:10px}
.kd-id{display:flex;align-items:center;gap:14px}.kd-ph{flex:none;width:68px!important;height:68px;border-radius:16px;border:1px dashed var(--border);background:var(--card2);color:var(--muted);display:flex;align-items:center;justify-content:center;overflow:hidden;padding:0!important;margin:0!important;cursor:pointer}.kd-ph img{width:100%;height:100%;object-fit:cover}
.kd-path{display:flex;flex-wrap:wrap;align-items:center;gap:8px}.kd-ar{color:var(--muted);font-weight:800}
.kd-c{display:flex;align-items:center;gap:8px;min-height:44px;padding:5px 12px 5px 5px;border-radius:13px;border:1px solid color-mix(in srgb,var(--accent) 35%,var(--border));background:color-mix(in srgb,var(--accent) 10%,var(--card2));color:var(--text);font-size:14px;font-weight:700;cursor:pointer;margin:0;width:auto!important}
.kd-cc{width:30px;height:30px;border-radius:9px;border:1px dashed var(--border);display:flex;align-items:center;justify-content:center;color:var(--muted)}.kd-c .lx-ph{border-radius:9px}
.kd-vide{color:var(--muted);font-size:14px;padding:4px 2px}
.kd-chg{display:flex;align-items:center;justify-content:center;gap:8px;width:100%;height:48px;margin:12px 0 0!important;border-radius:13px;border:1px solid var(--border);background:var(--card2);color:var(--text);font-weight:700;font-size:15px;cursor:pointer}
.kd-note{font-size:12.5px;color:var(--muted);margin-top:8px}
.kd-del{display:flex;align-items:center;justify-content:center;gap:8px;width:100%;height:52px;margin:22px 0 8px!important;border-radius:14px;border:1px solid rgba(229,72,77,.45);background:rgba(229,72,77,.1);color:#ff7b7f;font-weight:800;font-size:15px;cursor:pointer}
.kb2{background:var(--card);border:1px solid var(--border);border-radius:20px;margin:0 0 16px;overflow:hidden}
.kb2-head{display:flex;align-items:center;gap:12px;padding:14px;background:linear-gradient(180deg,color-mix(in srgb,var(--accent) 18%,var(--card2)),color-mix(in srgb,var(--accent) 7%,var(--card2)));border-bottom:1px solid color-mix(in srgb,var(--accent) 35%,var(--border))}
.kb2-head .kc-nom{font-size:18px}.kb2-head .pr-ph{width:56px!important;height:56px;border-radius:14px}
.kb2-meta{display:flex;flex-direction:column;gap:8px;padding:12px 14px 0}
.kb2-bar{display:flex;align-items:center;gap:10px;padding:12px 14px}
.kb2-tog{display:flex;align-items:center;gap:10px;width:calc(100% - 28px)!important;min-height:52px;margin:0 14px 14px!important;padding:0 14px;border-radius:14px;border:1px solid var(--border);background:var(--card2);color:var(--text);font-size:15px;text-align:left;cursor:pointer}
.kb2-tog b{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.kb2-tog em{flex:none;font-style:normal;font-size:13px;font-weight:700;color:var(--accent);display:inline-flex;align-items:center;gap:4px}
.kb2-tog.on{background:color-mix(in srgb,var(--accent) 14%,var(--card2));border-color:color-mix(in srgb,var(--accent) 45%,var(--border))}
.kb2-pills{display:flex;flex:none}.kb2-pl{width:30px;height:30px;border-radius:50%;object-fit:cover;border:2px solid var(--card2);margin-left:-9px;flex:none}.kb2-pl:first-child{margin-left:0}
.kb2-pi{display:flex;align-items:center;justify-content:center;background:var(--card);color:var(--muted);font-size:12px;font-weight:800}
.kb2-kids{border-top:1px solid var(--border);background:color-mix(in srgb,#000 22%,var(--card));padding:12px 14px 6px}
.kb2-kid{padding:12px 0;border-bottom:1px solid var(--border);display:flex;flex-direction:column;gap:10px}
.kb2-k1{display:flex;align-items:center;gap:12px}.kb2-k1 .pr-ph{width:46px!important;height:46px;border-radius:12px}.kc-nom.sm{font-size:16px}
.kb2-k2{display:flex;align-items:center;gap:10px}.kb2-k2 .kc-lieu{flex:1;min-width:0}
.kc-lieu.sm{min-height:40px;font-size:13px;padding:0 10px}
.kc-qty.sm button{width:38px;height:38px;font-size:20px}.kc-qty.sm b{min-width:22px;font-size:16px}
.kb2-more{flex:none;width:44px;height:44px;border-radius:13px;border:1px solid var(--border);background:var(--card2);color:var(--text);display:flex;align-items:center;justify-content:center;cursor:pointer;padding:0;margin:0}
.kc-lph.sm .kc-lp{min-height:36px;font-size:12px;padding:3px 10px 3px 3px}.kc-lph.sm .lx-ph{width:28px!important;height:28px!important}.kc-lph.sm .kc-lpc{width:28px;height:28px}
.kb2-kids .kc-add{margin-top:12px}
.kb2-menu{display:grid;grid-template-columns:1fr 1fr;gap:10px}.kb2-menu button{height:54px;border-radius:14px;border:1px solid var(--border);background:var(--card2);color:var(--text);font-size:15px;font-weight:700;display:flex;align-items:center;justify-content:center;gap:8px;cursor:pointer;margin:0}.kb2-menu button:disabled{opacity:.3}.kb2-menu .dng{color:#ff7b7f;border-color:rgba(229,72,77,.4);background:rgba(229,72,77,.1)}.kb2-menu .wide{grid-column:1/3}
.kb{margin:0 0 14px}
.kc{background:var(--card2);border:1px solid var(--border);border-radius:18px;padding:14px;display:flex;flex-direction:column;gap:12px}
.kc2{background:var(--card);border-radius:16px;padding:12px;margin:0 0 10px}
.kc-top{display:flex;align-items:center;gap:12px}
.kc-top .pr-ph,.kc-top .pr-phw .pr-ph{width:56px!important;height:56px;border-radius:14px}
.kc2 .kc-top .pr-ph{width:48px!important;height:48px}
.kc-nd{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}
.kc-nom{width:100%;background:transparent;border:0;border-bottom:1px solid transparent;border-radius:0;padding:6px 0;margin:0;font-size:17px;font-weight:700;color:var(--text)}
.kc-nom:focus{outline:0;border-bottom-color:var(--accent)}
.kc-det{width:100%;background:transparent;border:0;padding:4px 0;margin:0;font-size:14px;color:var(--muted)}.kc-det:focus{outline:0;color:var(--text)}
.kc2 .kc-nom{font-size:16px}
.kc-dup{flex:none;width:44px!important;height:44px;border-radius:13px;border:1px solid var(--border);background:var(--card);color:var(--text);display:flex;align-items:center;justify-content:center;cursor:pointer;padding:0!important;margin:0!important}.kc2 .kc-dup{background:var(--card2)}
.kc-new{animation:kcNew 1.4s ease}@keyframes kcNew{0%{box-shadow:0 0 0 3px var(--accent)}100%{box-shadow:0 0 0 0 transparent}}
.lx-ph{border-radius:8px;object-fit:cover;flex:none;vertical-align:middle}.lx-hd{display:inline-flex;align-items:center;justify-content:center;min-width:30px;height:30px;border-radius:8px;border:1px dashed var(--border);color:var(--muted);margin-right:8px;cursor:pointer;overflow:hidden;vertical-align:middle}.lx-hd .lx-ph{border-radius:7px}
.kc-lph{display:flex;flex-wrap:wrap;gap:8px}
.kc-lp{display:flex;align-items:center;gap:8px;min-height:44px;padding:5px 12px 5px 5px;border-radius:13px;border:1px solid var(--border);background:var(--card);color:var(--text);font-size:13px;font-weight:600;cursor:pointer;margin:0;width:auto!important}.kc2 .kc-lp{background:var(--card2)}.kc-lp .lx-ph{border-radius:9px}.kc-lpc{width:34px;height:34px;border-radius:9px;border:1px dashed var(--border);display:flex;align-items:center;justify-content:center;color:var(--muted)}
.lx-two{display:flex!important;flex-direction:row!important;align-items:center;justify-content:flex-start!important;gap:12px;text-align:left}.lx-n{display:flex;flex-direction:column;gap:2px;min-width:0}.lx-n b{font-size:16px}.lx-n small{font-size:12px;opacity:.75;font-weight:500}
.lx-r{display:flex;gap:8px;align-items:stretch}.lx-r .lx-main{flex:1;min-width:0;margin:0!important}
.lx-cam{flex:none;width:52px!important;min-height:52px;border-radius:14px;border:1px solid var(--border);background:var(--card2);color:var(--text);display:flex;align-items:center;justify-content:center;cursor:pointer;padding:0!important;margin:0!important}
.ph-btns .lx-r .ck-big{display:flex;align-items:center;justify-content:center;gap:8px}
.kc-rels{display:flex;flex-direction:column;gap:6px;margin-bottom:6px}.kc-rels button{display:flex;align-items:center;gap:10px;min-height:44px;padding:0 14px;border-radius:12px;border:1px solid var(--border);background:var(--card2);color:var(--text);cursor:pointer;text-align:left;margin:0;width:100%}.kc-rels button span{flex:1;font-weight:600}.kc-rels small{color:var(--muted);font-size:12px}
.kc-lieu{display:flex;align-items:center;gap:8px;width:100%;min-height:44px;padding:0 14px;border-radius:13px;border:1px dashed var(--border);background:transparent;color:var(--muted);font-size:14px;text-align:left;cursor:pointer;margin:0}.kc-lieu span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.kc-lieu.set{border-style:solid;color:var(--text);background:var(--card)}
.kc-bar{display:flex;align-items:center;gap:10px}
.kc-qty{display:flex;align-items:center;gap:4px;background:var(--card);border:1px solid var(--border);border-radius:14px;padding:3px}.kc2 .kc-qty{background:var(--card2)}
.kc-qty button{width:44px;height:44px;border-radius:11px;border:0;background:transparent;color:var(--text);font-size:22px;font-weight:600;cursor:pointer;padding:0;margin:0}.kc-qty button:active{background:var(--card2)}
.kc-qty b{min-width:30px;text-align:center;font-size:18px;color:var(--text)}
.kc-mv{display:flex;gap:6px;margin-left:auto}
.kc-mv button{width:44px;height:44px;border-radius:13px;border:1px solid var(--border);background:var(--card);color:var(--text);display:flex;align-items:center;justify-content:center;cursor:pointer;padding:0;margin:0}.kc2 .kc-mv button{background:var(--card2)}.kc-mv button:disabled{opacity:.25;cursor:default}.kc-mv button:not(:disabled):active{background:var(--card2)}
.kc-del{flex:none;width:44px!important;height:44px;border-radius:13px;border:1px solid color-mix(in srgb,#e5484d 40%,var(--border));background:color-mix(in srgb,#e5484d 10%,transparent);color:#e5484d;display:flex;align-items:center;justify-content:center;cursor:pointer;padding:0!important;margin:0 0 0 14px!important}
.kc-sous{margin:4px 0 0 0;padding:14px 0 0 14px;border-left:3px solid var(--border);margin-left:8px}
.kc-add{display:flex;gap:8px;margin:6px 0}.kc-add input{flex:1;min-width:0;height:48px;margin:0;border-radius:14px;padding:0 14px;font-size:15px}.kc-add button{flex:none;height:48px;padding:0 18px;border-radius:14px;border:1px solid var(--border);background:var(--card2);color:var(--text);font-weight:700;font-size:15px;cursor:pointer;width:auto!important;margin:0!important}
.kc-idees{display:flex;flex-wrap:wrap;gap:8px;margin:4px 0 6px}.kc-idees button{height:40px;padding:0 16px;border-radius:99px;border:1px solid var(--border);background:var(--card2);color:var(--text);font-size:14px;cursor:pointer;width:auto!important;margin:0!important}
#prKitF .pr-add{flex-wrap:wrap}#prKitF .pr-add input#prKAdd{flex:1 1 100%}#prKitF .pr-add input#prKDet{flex:1 1 40%!important}#prKitF .pr-add input[type=number]{flex:0 0 64px!important}#prKitF .pr-add .btn-primary{flex:1 1 90px}.ck-z1 label:first-child{margin-top:0}
#prKitF .pr-add input{height:50px;border-radius:14px;font-size:15px}#prKitF .pr-add .btn-primary{height:50px;padding:0 20px;border-radius:14px}
.pr-mv{display:flex;flex-direction:column;gap:2px;flex:none}.pr-mv button{width:26px!important;height:20px;padding:0!important;margin:0!important;border-radius:6px;border:1px solid var(--border);background:var(--card2);color:var(--muted);display:flex;align-items:center;justify-content:center;cursor:pointer}.pr-mv button:disabled{opacity:.3;cursor:default}
.ck-mv{display:flex;gap:8px;width:100%}.ck-mv .ck-btn{flex:1;display:inline-flex;align-items:center;justify-content:center;gap:4px}
.ck-pic{flex:none;width:40px;height:40px;border-radius:10px;object-fit:cover;margin-right:2px}
.pr-phw{position:relative;flex:none}.pr-ph{flex:none;width:36px!important;height:36px;padding:0!important;margin:0!important;border-radius:10px;border:1px dashed var(--border);background:var(--card2);color:var(--muted);display:inline-flex;align-items:center;justify-content:center;cursor:pointer;overflow:hidden}.pr-ph img{width:100%;height:100%;object-fit:cover;display:block}
.pr-phx{position:absolute;top:-5px;right:-5px;width:18px!important;height:18px;padding:0!important;margin:0!important;border-radius:50%;border:0;background:var(--card);color:var(--text);display:flex;align-items:center;justify-content:center;cursor:pointer}
.ck-ask{margin:10px 0;padding:14px;border-radius:16px;background:color-mix(in srgb,var(--accent) 14%,var(--card2));border:1px solid var(--accent);display:flex;flex-direction:column;gap:6px}.ck-ask span{font-size:13px;color:var(--muted)}.ck-ask div{display:flex;gap:8px;margin-top:4px}.ck-ask .ck-big{flex:1}
.ck-alerte{margin:10px 0;padding:12px 14px;border-radius:14px;background:color-mix(in srgb,#f5a524 18%,var(--card2));border:1px solid #f5a524;font-weight:700;font-size:14px}.ck-alerte .ag-i{vertical-align:-3px}
.ck-sech{margin:16px 0 4px;font-size:12px;letter-spacing:.06em;text-transform:uppercase;color:var(--muted);font-weight:800}
.ck-it.manque{border-color:#e5484d}.ck-it .ck-more.ck-mq{width:auto!important;height:auto!important;flex:none;padding:7px 11px;margin-right:8px;align-self:center;font-size:12px!important;font-weight:700;letter-spacing:0;border:1px solid var(--border);border-radius:10px;background:var(--card);color:var(--muted)}
.ck-s .ag-i,.ck-qs .ag-i,.ck-gt .ag-i,.ck-alerte .ag-i,.ck-ask .ag-i{display:inline-block!important;vertical-align:-2px}.ck-gt b{display:inline-flex;align-items:center;gap:6px}
.ck-th{flex:none;width:42px;height:42px;border-radius:10px;object-fit:cover;cursor:pointer;margin-left:8px}.ck-ph{max-width:100%;border-radius:12px;margin:8px 0}.ck-ph.big{width:100%}
.ck-it.ck-sous{margin-left:24px;position:relative}.ck-it.ck-sous::before{content:'';position:absolute;left:-12px;top:0;bottom:0;border-left:2px solid var(--border)}
.ck-in{font-size:12px;font-weight:700;opacity:.85}
.ck-it.ck-sous[data-niv="2"]{margin-left:44px}.ck-it.ck-sous[data-niv="3"]{margin-left:64px}.ck-it.ck-sous[data-niv="4"]{margin-left:84px}.ck-it.ck-sous[data-niv="5"],.ck-it.ck-sous[data-niv="6"],.ck-it.ck-sous[data-niv="7"]{margin-left:100px}
.ck-it.bl-m[data-niv="2"] .ck-main{padding-left:50px}.ck-it.bl-m[data-niv="3"] .ck-main{padding-left:70px}.ck-it.bl-m[data-niv="4"] .ck-main,.ck-it.bl-m[data-niv="5"] .ck-main,.ck-it.bl-m[data-niv="6"] .ck-main{padding-left:90px}
.kit-phrow{display:flex;align-items:center;gap:12px;margin:10px 0 4px}.kit-phrow .ck-big{flex:1;margin:0}.kit-ph{flex:none;width:72px;height:72px;border-radius:16px;overflow:hidden;padding:0!important;display:flex;align-items:center;justify-content:center}.kit-ph img{width:100%;height:100%;object-fit:cover}
.pr-card .ic.has-ph{padding:0;overflow:hidden}.pr-card .ic.has-ph img{width:100%;height:100%;object-fit:cover;border-radius:inherit}.kit-ph-g{width:34px!important;height:34px!important;border-radius:10px;margin-right:8px;vertical-align:middle;object-fit:cover}
.bib-g{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}.bib-c{position:relative}.bib-i{display:flex;flex-direction:column;gap:4px;width:100%!important;margin:0!important;padding:0!important;border:1px solid var(--border);border-radius:14px;background:var(--card2);color:var(--muted);font-size:11.5px;overflow:hidden;cursor:pointer;text-align:left}.bib-i img{width:100%;aspect-ratio:1;object-fit:cover;display:block}.bib-i span{padding:0 8px 6px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.bib-x{position:absolute;top:4px;right:4px;width:30px!important;height:30px;margin:0!important;padding:0!important;border-radius:50%;border:0;background:rgba(0,0,0,.6);color:#fff;display:flex;align-items:center;justify-content:center;cursor:pointer}
/* Bloc : un objet + ses éléments dedans = UNE grande carte, bien séparée des autres */
.ck-it.bl-t,.ck-it.bl-m,.ck-it.bl-m[data-niv]{margin-top:0;margin-bottom:0;margin-left:0;border-radius:0;border-top-color:transparent;background:color-mix(in srgb,var(--accent) 6%,var(--card2));border-right:2px solid var(--accent);border-bottom-color:var(--border)}
.ck-it.bl-t{margin-top:22px;border-radius:18px 18px 0 0;border-top:2px solid var(--accent)}
.ck-it.bl-f{border-radius:0 0 18px 18px;border-bottom:2px solid var(--accent);margin-bottom:22px}
.ck-it.bl-m .ck-main{padding-left:30px}.ck-it.bl-m::before{content:'';position:absolute;left:20px;top:0;bottom:0;border-left:2px solid color-mix(in srgb,var(--accent) 55%,transparent)}
.ck-it.bl-m.ck-comp::before{content:'+';border:0;left:18px;top:50%;bottom:auto;transform:translateY(-50%)}
.ck-it.bl-t.pris,.ck-it.bl-m.pris{background:color-mix(in srgb,#34c759 14%,var(--card2))}
/* Zones du bas : chaque action a sa propre boîte avec un titre */
.ck-zone{margin-top:22px;padding:14px;border-radius:18px;border:1px solid var(--border);background:color-mix(in srgb,var(--card) 70%,transparent)}
.ck-zt{display:flex;align-items:center;gap:6px;margin:0 0 10px;font-size:12.5px;font-weight:800;letter-spacing:.05em;text-transform:uppercase;color:var(--muted)}
.ck-zone .ck-add{margin-top:0}.ck-zone .ck-foot{margin-top:0}
.kd-multi{margin:0 0 10px!important}
.kd-ck{flex:none;width:24px;height:24px;border-radius:8px;border:2px solid var(--border);background:var(--card2);display:inline-block}.kd-ck.on{background:var(--accent);border-color:var(--accent);position:relative}.kd-ck.on::after{content:'';position:absolute;left:7px;top:2px;width:6px;height:12px;border:solid #111;border-width:0 3px 3px 0;transform:rotate(45deg)}
.kl-row.sel,.kd-sub.sel{outline:2px solid var(--accent)}
.kd-bar{position:sticky;bottom:8px;z-index:3;margin:8px 0;padding:12px;border-radius:16px;background:var(--card);border:1px solid var(--accent);box-shadow:0 6px 20px rgba(0,0,0,.35);display:flex;flex-direction:column;gap:8px}.kd-bar b{font-size:14px;color:var(--text)}.kd-bar div{display:flex;flex-wrap:wrap;gap:8px}.kd-bar button{flex:1 1 140px;height:46px;margin:0;border-radius:12px;border:1px solid var(--border);background:var(--card2);color:var(--text);font-weight:700;font-size:14px;display:inline-flex;align-items:center;justify-content:center;gap:6px;cursor:pointer}.kd-bar button[disabled]{opacity:.45}
.ck-q.ck-tmp{color:#f5a524;border:1px solid #f5a524;border-radius:99px;padding:2px 8px;font-size:11.5px;font-weight:800;background:transparent}
.ck-it.ck-tempo{box-shadow:inset 3px 0 0 #f5a524}
.rem-main{display:flex;align-items:center;gap:10px;flex:1;min-width:0;padding:10px 12px}
.emp-path{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin:2px 0 10px;color:var(--muted);font-size:14px}.emp-path b{color:var(--text)}.emp-path button{background:none;border:0;padding:6px 4px;margin:0;width:auto!important;color:var(--accent);font-size:14px;cursor:pointer;text-decoration:underline}
.emp-cnt{display:flex;flex-direction:column;gap:2px;margin:0 0 6px;padding:14px;border-radius:16px;background:var(--card2);border:1px solid var(--border)}.emp-cnt b{font-size:22px;color:var(--text)}.emp-cnt span{font-size:13px;color:var(--muted)}
.emp-r{margin:0 0 8px!important}
.emp-kit{margin:12px 0 6px;font-size:12px;font-weight:800;letter-spacing:.05em;text-transform:uppercase;color:var(--muted);display:flex;align-items:center;gap:6px}.emp-kit:first-child{margin-top:0}
.emp-it{display:flex;flex-wrap:wrap;align-items:center;gap:6px 10px;padding:10px 12px;margin:0 0 8px;border-radius:12px;background:var(--card2);border:1px solid var(--border);color:var(--text);font-size:15px}.emp-it b{flex:1 1 auto;min-width:40%}.emp-de{flex:1 0 100%;font-size:12.5px;color:var(--muted);order:3}
.kd-voir{margin-top:8px!important}
.ck-big.dng{color:var(--red,#ff6b6b);border-color:color-mix(in srgb,var(--red,#ff6b6b) 50%,var(--border))}
.ck-it.ck-comp{margin-left:24px;position:relative}.ck-it.ck-comp::before{content:'+';position:absolute;left:-16px;top:50%;transform:translateY(-50%);font-weight:800;color:var(--accent);font-size:16px}
.ck-it.ck-comp .ck-t{font-size:14px}
.ck-it.ck-attend .ck-box{opacity:.5;border-style:dashed}
.ck-it.shake,input.shake{animation:ckShake .45s}@keyframes ckShake{0%,100%{transform:translateX(0)}20%{transform:translateX(-7px)}40%{transform:translateX(7px)}60%{transform:translateX(-5px)}80%{transform:translateX(4px)}}
.kd-cp{display:flex;align-items:center;gap:8px;margin:0 0 8px}.kd-cpn{flex:1;min-width:0;display:flex;align-items:center;gap:8px;min-height:44px;padding:0 12px;border-radius:12px;background:var(--card2);border:1px solid var(--border);color:var(--text);font-size:15px}.kd-cpn b{overflow:hidden;text-overflow:ellipsis}
.kd-plus{flex:none;font-style:normal;font-weight:800;color:var(--accent)}
.kd-cq{flex:none}.kd-cpx{flex:none;width:44px!important;height:44px;margin:0!important;padding:0!important;border-radius:12px;border:1px solid var(--border);background:var(--card2);color:var(--muted);display:flex;align-items:center;justify-content:center;cursor:pointer}
.kd-act2{height:46px!important;margin-top:10px!important}
.kl-b.kl-cp{color:var(--accent);border-color:var(--accent);background:color-mix(in srgb,var(--accent) 16%,transparent)}
.kl-cl{display:block;margin-top:4px;font-size:13.5px;font-weight:700;color:var(--accent);white-space:normal;line-height:1.3}
.kcl-r{display:flex;align-items:center;justify-content:flex-start;text-align:left;margin:0!important}
.pr-it{display:flex;align-items:center;gap:8px;padding:8px 0;border-bottom:1px solid var(--border)}
.pr-it label{flex:1 1 auto;min-width:0;display:flex;align-items:center;gap:10px;margin:0;cursor:pointer;font-size:14px;color:var(--text)}
.pr-it input[type=checkbox]{width:22px;height:22px;accent-color:var(--accent);flex-shrink:0}
.pr-it.pris span{text-decoration:line-through;color:var(--muted)}.pr-it.inut{opacity:.55}.pr-it.inut label span{color:var(--muted)}
.pr-tag{font-style:normal;font-size:11px;font-weight:600;color:var(--muted);border:1px solid var(--border);border-radius:999px;padding:1px 8px;margin-left:6px;white-space:nowrap}
.pr-nb,.pr-back{background:none;border:1px solid var(--border);color:var(--muted);cursor:pointer;border-radius:8px;margin:0;width:auto!important;flex:0 0 auto;font-size:12px;font-weight:600}
.pr-nb{padding:5px 7px}.pr-back{padding:5px 10px;color:var(--text)}
.pr-cat{display:flex;align-items:center;justify-content:space-between;gap:8px}
.pr-kitx{background:none;border:1px solid var(--border);color:var(--muted);cursor:pointer;border-radius:8px;margin:0;padding:3px 9px;width:auto!important;font-size:11px;font-weight:600;text-transform:none;letter-spacing:0}
.pr-q{display:flex;align-items:center;gap:6px;flex:0 0 auto}.pr-q button{width:28px!important;flex:0 0 28px;height:28px;border-radius:8px;border:1px solid var(--border);background:var(--card2);color:var(--text);cursor:pointer;margin:0;padding:0;font-size:16px}
.pr-q b{min-width:20px;text-align:center;color:var(--text);font-size:13px}
.pr-x{background:none;border:0;color:var(--muted);cursor:pointer;padding:4px;margin:0;width:auto!important;flex:0 0 auto}
.pr-add{display:flex;gap:6px;margin-top:12px}.pr-add input{flex:1;margin:0}.pr-add input[type=number]{flex:0 0 60px}.pr-add button{margin:0;padding:0 14px;width:auto!important;flex:0 0 auto}
.pr-2{display:flex;gap:8px}.pr-2>div{flex:1}
.pr-kpick small{opacity:.6;margin-left:4px}
.pr-qz{text-align:center;padding:10px 4px}.pr-qz small{color:var(--muted)}.pr-qz>span{display:block;margin-top:16px;color:var(--muted);font-size:15px}
.pr-qz>b{display:block;font-size:24px;color:var(--text);margin:6px 0}.pr-qz em{display:block;font-style:normal;color:var(--accent);font-weight:700;margin-bottom:8px}
.pr-qz button{width:100%;margin:8px 0 0}.pr-qz p{color:var(--muted)}.pr-qz .pr-cons{text-align:left;margin:10px 0}
.pr-lien{width:auto!important;background:none;border:0;color:var(--muted);text-decoration:underline;cursor:pointer;font-size:13px}
.pr-raps .ag-check.off{opacity:.4}.pr-raps small{color:var(--muted)}
.pr-ia{margin-top:12px;padding:12px;border-radius:12px;background:var(--card2)}.pr-ia p{margin:0 0 8px;font-size:13px;color:var(--text)}
.pr-ia .ag-check span small{display:block;color:var(--muted);font-size:12px}.pr-ia button{margin-top:8px;width:100%}
.pr-dash .pr-bar{margin:6px 0 0}
/* ===== Checklist : grandes cases, animations douces ===== */
@property --p{syntax:'<number>';inherits:false;initial-value:0}
.ck-big{display:flex;align-items:center;justify-content:center;gap:8px;width:100%;min-height:54px;margin:8px 0 0;padding:0 18px;border-radius:16px;border:1px solid var(--border);background:var(--card2);color:var(--text);font:700 16px inherit;cursor:pointer;transition:transform .15s,filter .2s,background .2s}
.ck-big:active{transform:scale(.97)}.ck-big small{font-weight:500;opacity:.75;font-size:12px}.ck-big:has(small){flex-direction:column;gap:0;padding-top:8px;padding-bottom:8px}.ck-big[hidden]{display:none}
.ck-big.ok{background:var(--accent);border-color:transparent;color:var(--pri-fg,#0d0f0c)}
.ck-link{display:block;width:100%;margin:10px 0 0;padding:12px;background:none;border:0;color:var(--muted);font:600 14px inherit;cursor:pointer;text-decoration:underline;text-underline-offset:3px}
.ck-detect{margin:8px 0 2px}.ck-detect .ag-check{display:flex;gap:10px;align-items:flex-start;padding:12px;border-radius:14px;background:color-mix(in srgb,var(--accent) 12%,var(--card2));border:1px solid color-mix(in srgb,var(--accent) 40%,var(--border))}
.ck-hero{position:relative;display:flex;align-items:center;gap:16px;padding:16px;margin:12px 0 8px;border-radius:22px;background:linear-gradient(135deg,var(--card2),var(--card));border:1px solid var(--border);overflow:hidden;--rc:#ff6b5a;transition:border-color .5s,box-shadow .5s}
.ck-hero.moitie{--rc:#f5a524}.ck-hero.presque{--rc:var(--accent)}.ck-hero.pret{--rc:#34c759;border-color:color-mix(in srgb,#34c759 55%,var(--border));box-shadow:0 0 0 1px color-mix(in srgb,#34c759 25%,transparent),0 10px 30px -12px #34c759}
.ck-ring{--p:0;position:relative;flex:none;width:88px;height:88px;border-radius:50%;display:grid;place-items:center;background:conic-gradient(var(--rc,var(--accent)) calc(var(--p)*1%),color-mix(in srgb,var(--muted) 25%,transparent) 0);transition:--p .8s cubic-bezier(.2,.8,.2,1)}
.ck-ring::before{content:'';position:absolute;inset:9px;border-radius:50%;background:var(--card2)}
.ck-ring b{position:relative;font-size:20px;color:var(--text)}
.ck-ring.sm{width:48px;height:48px}.ck-ring.sm::before{inset:5px}.ck-ring.sm b{font-size:12px}
.ck-ring.big{width:140px;height:140px;margin:6px auto 12px}.ck-ring.big::before{inset:13px}.ck-ring.big b{font-size:30px}
.ck-ring.pret{--rc:#34c759}.ck-ring.presque{--rc:var(--accent)}.ck-ring.moitie{--rc:#f5a524}.ck-ring.debut{--rc:#ff6b5a}
.pr-card .ck-ring.sm{margin-right:2px}
.ck-ht{flex:1;min-width:0}.ck-ht b{display:block;font-size:18px;color:var(--text)}.ck-ht span{display:block;color:var(--muted);font-size:13.5px;margin-top:2px}
.ck-bar{height:8px;border-radius:99px;background:color-mix(in srgb,var(--muted) 25%,transparent);margin-top:10px;overflow:hidden}.ck-bar i{display:block;height:100%;width:0;border-radius:99px;background:var(--rc);transition:width .7s cubic-bezier(.2,.8,.2,1)}
.ck-hero.boom{animation:ckBoom .9s ease}
@keyframes ckBoom{0%{transform:scale(1)}30%{transform:scale(1.035)}60%{transform:scale(.99)}100%{transform:scale(1)}}
.ck-burst{position:absolute;left:58px;top:50%;width:0;height:0;pointer-events:none}
.ck-burst i{position:absolute;left:0;top:0;width:9px;height:9px;margin:-4px;border-radius:50%;background:var(--c);animation:ckDot .95s ease-out forwards}
@keyframes ckDot{0%{transform:translate(0,0) scale(1);opacity:1}100%{transform:translate(var(--dx),var(--dy)) scale(.3);opacity:0}}
.ck-ready{margin:6px 0 4px;padding:12px 14px;border-radius:14px;background:color-mix(in srgb,#34c759 18%,var(--card2));border:1px solid color-mix(in srgb,#34c759 50%,var(--border));font-weight:700;text-align:center;animation:ckIn .45s cubic-bezier(.3,1.4,.5,1)}
.ck-ready[hidden]{display:none}
@keyframes ckIn{0%{opacity:0;transform:translateY(8px) scale(.97)}100%{opacity:1;transform:none}}
.ck-acts{display:flex;gap:8px;flex-wrap:wrap}.ck-acts .ck-big{flex:1 1 140px;width:auto}
.ck-tips{margin:10px 0 2px;padding:10px 14px;border-radius:14px;background:var(--card2);border:1px solid var(--border);font-size:13.5px}.ck-tips summary{cursor:pointer;font-weight:700}.ck-tips div{margin-top:6px;color:var(--text-2,var(--muted))}
.ck-mode{margin:12px 0 0}
.ck-grp{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:20px 2px 6px;flex-wrap:wrap}
.ck-gt{display:flex;align-items:center;gap:8px;min-width:0}.ck-gt b{font-size:12.5px;letter-spacing:.05em;text-transform:uppercase;color:var(--muted)}
.ck-gc{font-size:12px;font-weight:700;padding:2px 10px;border-radius:99px;background:var(--card2);border:1px solid var(--border);color:var(--text);transition:background .3s,color .3s}
.ck-grp.done .ck-gc{background:#34c759;border-color:#34c759;color:#06210d}
.ck-gb{display:flex;gap:6px}
.ck-gall{min-height:38px;padding:0 14px;border-radius:999px;background:color-mix(in srgb,var(--accent) 20%,transparent);color:var(--text);border:1px solid var(--accent);font:700 13px inherit;cursor:pointer;margin:0;width:auto!important}
.ck-gall.ghost{background:none;border-color:var(--border);color:var(--muted)}
.ck-it{position:relative;margin:8px 0;border-radius:18px;background:var(--card2);border:1px solid var(--border);overflow:hidden;transition:background .35s,border-color .35s}
.ck-main{display:flex;align-items:center;gap:14px;width:calc(100% - 52px);min-height:62px;padding:10px 6px 10px 14px;background:none;border:0;color:var(--text);text-align:left;font:inherit;cursor:pointer;margin:0;-webkit-tap-highlight-color:transparent}
.ck-main:disabled{cursor:default}
.ck-more{position:absolute;right:4px;top:9px;width:44px;height:44px;border-radius:14px;background:none;border:0;color:var(--muted);font-size:24px;line-height:1;cursor:pointer;margin:0;padding:0;width:44px!important}
.ck-box{flex:none;width:34px;height:34px;border-radius:50%;border:2.5px solid color-mix(in srgb,var(--text) 35%,transparent);display:grid;place-items:center;transition:background .25s,border-color .25s,transform .25s}
.ck-box svg{width:20px;height:20px;fill:none;stroke:#0d0f0c;stroke-width:3.2;stroke-linecap:round;stroke-linejoin:round;stroke-dasharray:26;stroke-dashoffset:26;transition:stroke-dashoffset .35s .08s ease}
.ck-nm{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}
.ck-t{align-self:flex-start;font-size:16.5px;font-weight:600;line-height:1.3;word-break:break-word;background:linear-gradient(currentColor,currentColor) no-repeat 0 58%/0 2px;transition:background-size .4s ease,color .3s}
.ck-s{font-size:12px;color:var(--muted)}.ck-s .ag-i,.ck-qs .ag-i,.ck-gt .ag-i,.ck-ready .ag-i,.ck-mode .ag-i,.ck-tips summary .ag-i{vertical-align:-2px;margin-right:2px}
.ck-q{flex:none;font-weight:800;font-size:14px;padding:4px 10px;border-radius:99px;background:var(--card);border:1px solid var(--border);color:var(--text)}
.ck-it.pris{background:color-mix(in srgb,#34c759 14%,var(--card2));border-color:color-mix(in srgb,#34c759 45%,var(--border))}
.ck-it.pris .ck-box{background:#34c759;border-color:#34c759}.ck-it.pris .ck-box svg{stroke-dashoffset:0}
.ck-it.pris .ck-t{background-size:100% 2px;color:var(--muted)}
.ck-it.inut{opacity:.6}.ck-it.inut .ck-box{border-style:dashed}
.ck-it.pop .ck-box{animation:ckPop .5s cubic-bezier(.3,1.6,.5,1)}
@keyframes ckPop{0%{transform:scale(.7)}55%{transform:scale(1.28)}100%{transform:scale(1)}}
.ck-it.pop::before{content:'';position:absolute;left:31px;top:50%;width:14px;height:14px;margin:-7px;border-radius:50%;background:#34c759;opacity:.55;pointer-events:none;animation:ckRip .65s ease-out forwards}
@keyframes ckRip{0%{transform:scale(0)}100%{transform:scale(34);opacity:0}}
.ck-act{display:none;gap:8px;flex-wrap:wrap;align-items:center;padding:0 14px 14px}
.ck-it.open .ck-act{display:flex;animation:ckIn .25s ease}
.ck-qty{display:flex;align-items:center;gap:6px}.ck-qty b{min-width:30px;text-align:center;font-size:17px;color:var(--text)}
.ck-qty button{width:44px!important;height:44px;border-radius:14px;border:1px solid var(--border);background:var(--card);color:var(--text);font-size:22px;cursor:pointer;margin:0;padding:0}
.ck-btn{min-height:44px;padding:0 16px;border-radius:14px;border:1px solid var(--border);background:var(--card);color:var(--text);font:600 14px inherit;cursor:pointer;margin:0;width:auto!important}.ck-btn.dng{color:var(--red,#ff6b6b)}
.ck-add{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:18px}.ck-add input:first-child{flex:1 1 180px;min-width:0}.ck-add input[type=number]{width:70px;flex:none}.ck-add .ck-big{width:auto;flex:1 1 100px;margin:0}
.ck-tmp{display:flex;gap:8px;align-items:center;flex:1 1 100%;margin:2px 0 0;font-size:13.5px;color:var(--text);cursor:pointer}.ck-tmp small{color:var(--muted)}
.ck-act input.ck-ren{flex:1 1 100%;width:100%;margin:0 0 4px;padding:10px 12px;font-size:14px}
.pr-it input.pr-nom{flex:1;min-width:0;width:100%;background:transparent;border:0;border-bottom:1px dashed transparent;border-radius:0;padding:6px 0;margin:0;font-size:14px;color:var(--text)}.pr-it input.pr-nom:focus{outline:none;border-bottom-color:var(--accent)}
.ck-tmp input[type=checkbox]{width:22px!important;height:22px;min-height:0;flex:none;margin:0;padding:0;accent-color:var(--accent)}
.ck-tmp>span{flex:1;min-width:0}
.ck-foot{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:18px}.ck-foot button{min-height:46px;border-radius:14px;border:1px solid var(--border);background:var(--card2);color:var(--text);font:600 13.5px inherit;cursor:pointer;margin:0;width:auto!important;padding:0 10px}.ck-foot button.dng{color:var(--red,#ff6b6b);grid-column:1/-1}
.ck-tag{color:var(--accent-2,var(--accent))!important;font-weight:600}
.ck-qz{text-align:center}.ck-qz small{display:block;color:var(--muted);margin:8px 0}
.ck-qbar{height:8px;border-radius:99px;background:color-mix(in srgb,var(--muted) 25%,transparent);overflow:hidden}.ck-qbar i{display:block;height:100%;background:var(--accent);border-radius:99px;transition:width .5s}
.ck-qcard{margin:12px 0 14px;padding:28px 16px;border-radius:24px;background:linear-gradient(135deg,var(--card2),var(--card));border:1px solid var(--border);animation:ckIn .35s cubic-bezier(.3,1.3,.5,1);transition:background .3s,border-color .3s,transform .3s}
.ck-qcard em{display:block;font-style:normal;color:var(--muted);font-size:14px}.ck-qcard b{display:block;font-size:26px;line-height:1.25;margin:6px 0;color:var(--text);word-break:break-word}
.ck-qq{display:inline-block;font-weight:800;padding:3px 12px;border-radius:99px;background:var(--card);border:1px solid var(--border)}.ck-qs{display:block;margin-top:8px;color:var(--muted);font-size:13.5px}
.ck-qcard.yes{background:color-mix(in srgb,#34c759 20%,var(--card2));border-color:#34c759;transform:scale(1.03)}
.ck-qz.fin .ck-ready{margin:10px 0}
.pr-card.ck-card{align-items:center}
@media (prefers-reduced-motion:reduce){.ck-hero,.ck-it,.ck-box,.ck-box svg,.ck-t,.ck-ring,.ck-bar i,.ck-qcard,.ck-ready,.ck-act,.ck-burst i,.ck-it::before{animation:none!important;transition:none!important}}
`;
  document.head.appendChild(st);
})();
})();
