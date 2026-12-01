// ============================================================
// LIENS-RAPIDES.JS - « Mes liens » : tous tes liens importants au même endroit
//
// - Quand tu copies un lien (sur le téléphone ou le PC), la Super App te propose
//   de l'enregistrer dès que tu reviens dessus (si ton navigateur l'autorise).
// - Sur Android (app installée) : « Partager » un lien depuis n'importe quelle
//   appli > « Henzo Studio » l'enregistre aussi, sans rien copier.
// - Chaque lien peut être caché / réaffiché, modifié, copié, supprimé, ouvert.
// - Les liens sont gardés dans user_settings.user_preferences.mes_liens (Supabase),
//   donc les mêmes sur tous tes appareils. Aucune nouvelle table.
// ============================================================
(function(){
if(typeof sb === 'undefined' || typeof agSheet !== 'function') return;

const KEY = 'mes_liens';
const LS_LIST = 'lk_cache', LS_LAST = 'lk_last_clip', LS_OFF = 'lk_detect_off';
const E = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const toast = m => { try { if(typeof agToast === 'function') agToast(m); } catch(e){} };
const lsGet = k => { try { return localStorage.getItem(k); } catch(e){ return null; } };
const lsSet = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch(e){} };
const newId = () => 'l' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const ICON = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>';

const LK = { list: [], q: '', cat: 'all', loaded: false };

// ---------- URL ----------
function extractUrl(text){
  const t = String(text || '').trim();
  if(!t || t.length > 2000) return '';
  const m = t.match(/https?:\/\/[^\s<>"']+/i);
  if(!m) return '';
  // Un texte long avec un lien au milieu n'est pas « un lien copié » : on garde les textes courts.
  if(t.length > 400 && m[0].length < t.length * 0.5) return '';
  try { return new URL(m[0].replace(/[).,;]+$/, '')).href; } catch(e){ return ''; }
}
// Tous les liens d'un texte (pour le bloc-notes).
function allUrls(text){
  const out = [], seen = new Set();
  for(const m of String(text || '').match(/https?:\/\/[^\s<>"']+/gi) || []){
    try { const u = new URL(m.replace(/[).,;:!?]+$/, '')).href; const k = norm(u); if(!seen.has(k)){ seen.add(k); out.push(u); } } catch(e){}
  }
  return out;
}
const norm = u => { try { const x = new URL(u); return (x.host.replace(/^www\./, '') + x.pathname.replace(/\/+$/, '') + x.search).toLowerCase(); } catch(e){ return String(u).toLowerCase(); } };
const host = u => { try { return new URL(u).host.replace(/^www\./, ''); } catch(e){ return u; } };
function autoTitle(u){
  try {
    const x = new URL(u), seg = decodeURIComponent(x.pathname.split('/').filter(Boolean).pop() || '').replace(/[-_]+/g, ' ').replace(/\.\w{2,5}$/, '').trim();
    return host(u) + (seg && seg.length < 60 ? ' · ' + seg : '');
  } catch(e){ return u; }
}

// ---------- Données (Supabase + copie locale) ----------
async function userId(){
  try { const { data } = await sb.auth.getSession(); return data && data.session && data.session.user ? data.session.user.id : null; } catch(e){ return null; }
}
async function loadCloud(){
  const id = await userId(); if(!id) return null;
  const { data, error } = await sb.from('user_settings').select('user_preferences').eq('user_id', id).maybeSingle();
  if(error) throw error;
  const v = data && data.user_preferences && data.user_preferences[KEY];
  return Array.isArray(v) ? v : [];
}
async function saveCloud(list){
  const id = await userId(); if(!id) return false;
  const { data, error: e1 } = await sb.from('user_settings').select('id,user_preferences').eq('user_id', id).maybeSingle();
  if(e1) throw e1;
  const prefs = Object.assign({}, (data && data.user_preferences) || {}, { [KEY]: list });
  const { error } = data
    ? await sb.from('user_settings').update({ user_preferences: prefs }).eq('id', data.id)
    : await sb.from('user_settings').upsert({ user_id: id, user_preferences: prefs }, { onConflict: 'user_id' });
  if(error) throw error;
  return true;
}
async function refresh(){
  try { const c = await loadCloud(); if(c){ LK.list = c; lsSet(LS_LIST, JSON.stringify(c)); } }
  catch(e){ try { LK.list = JSON.parse(lsGet(LS_LIST) || '[]'); } catch(_){ LK.list = []; } }
  LK.loaded = true;
  return LK.list;
}
// Toujours repartir de la version en ligne la plus récente avant de modifier (deux appareils ne s'écrasent pas).
// La liste change tout de suite à l'écran (et sur l'appareil) ; l'envoi en ligne se fait derrière, sans te faire attendre.
// Les enregistrements partent l'un après l'autre pour ne pas s'écraser.
let saveChain = Promise.resolve();
async function mutate(fn){
  const list = LK.list.slice();
  const out = fn(list);
  LK.list = list;
  lsSet(LS_LIST, JSON.stringify(list));
  saveChain = saveChain.then(async () => {
    try {
      // On refusionne avec la version en ligne la plus récente (un autre appareil a pu ajouter un lien).
      const cloud = await loadCloud();
      const merged = cloud ? mergeLists(cloud, LK.list) : LK.list;
      LK.list = merged; lsSet(LS_LIST, JSON.stringify(merged));
      await saveCloud(merged);
    } catch(e){ toast('Lien gardé sur cet appareil, mais pas encore envoyé en ligne (pas de connexion ?).'); }
  });
  return out;
}
// Fusion : un lien présent d'un seul côté est gardé (sauf supprimé ici : voir « gone »), le plus récemment modifié l'emporte.
const gone = new Set();
function mergeLists(cloud, local){
  const byId = new Map();
  for(const l of cloud) if(!gone.has(l.id)) byId.set(l.id, l);
  for(const l of local){ const c = byId.get(l.id); if(!c || (l.updatedAt || 0) >= (c.updatedAt || 0)) byId.set(l.id, l); }
  return [...byId.values()].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
}
async function addLink(url, extra){
  return mutate(list => {
    const n = norm(url), ex = list.find(l => norm(l.url) === n);
    if(ex) return { dup: true, link: ex };
    const now = Date.now();
    const link = Object.assign({ id: newId(), url, title: autoTitle(url), note: '', hidden: false, createdAt: now, updatedAt: now }, extra || {});
    list.unshift(link);
    return { dup: false, link };
  });
}

// ---------- Fenêtre « Mes liens » (même disposition que « Fichiers » : menu à gauche, cartes, recherche) ----------
const BURGER = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>';
const IBP = {
  open: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  eyeoff: '<path d="M3 3l18 18M10.6 6.1A9.8 9.8 0 0 1 12 6c6.5 0 10 6 10 6a17 17 0 0 1-3.2 3.9M6.6 6.7A17 17 0 0 0 2 12s3.5 6 10 6a9.7 9.7 0 0 0 4-.9"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
};
const ib = (name, title, cls, js) => `<button class="ibtn ${cls || ''}" type="button" title="${E(title)}" onclick="${js}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${IBP[name]}</svg></button>`;

const SOCIAL_RE = /(instagram|facebook|fb\.com|tiktok|twitter|(^|\.)x\.com|linkedin|pinterest|snapchat|threads\.net|whatsapp|wa\.me|t\.me|telegram|behance|dribbble)/i;
const MEDIA_RE = /(youtube|youtu\.be|vimeo|spotify|soundcloud|deezer|dailymotion|twitch)/i;
const kindOf = u => { const h = host(u); return SOCIAL_RE.test(h) ? 'social' : MEDIA_RE.test(h) ? 'media' : 'other'; };
const CATS = [['all', 'Tous'], ['social', 'Réseaux sociaux'], ['media', 'Vidéos et musique'], ['note', 'Notes'], ['insp', 'Inspirations'], ['coffre', 'Du coffre-fort'], ['clients', 'Liens clients'], ['sites', 'Sites Henzo'], ['other', 'Autres sites'], ['hidden', 'Cachés']];
const CAT_DESC = {
  all: 'Tous tes liens importants, les mêmes sur ton téléphone et ton PC. Touche une carte pour ouvrir le lien.',
  social: 'Instagram, Facebook, TikTok, LinkedIn...',
  media: 'YouTube, Vimeo, Spotify...',
  note: 'Les liens venus de ton bloc-notes.',
  insp: 'Les liens de tes inspirations et les références de tes moodboards. Ils se mettent à jour tout seuls.',
  clients: 'Ce que tu envoies à tes clients : page de tarifs, collections, réservation, promos, moodboards, contrats, paiements, galeries et espaces équipe. Ils se mettent à jour tout seuls.',
  sites: 'Les sites et liens de Henzo Studio : Henzo Cloud, galerie, WhatsApp, Wave, Super App.',
  coffre: 'Les adresses que tu as choisi de rendre visibles depuis ton coffre-fort (jamais les mots de passe).',
  other: 'Les autres sites.',
  hidden: 'Les liens que tu as cachés : ils ne s\'affichent pas dans les autres catégories.',
  import: 'Des liens trouvés dans tes notes, pas encore dans Mes liens.',
};
function inCat(l, k){
  if(k === 'hidden') return !!l.hidden;
  if(l.hidden) return false;
  if(k === 'all') return true;
  if(k === 'note') return l.source === 'note';
  if(k === 'insp') return l.source === 'inspiration' || l.source === 'moodref';
  if(k === 'coffre') return l.source === 'coffre';
  if(k === 'clients') return CLIENT_SRC.includes(l.source);
  if(k === 'sites') return l.source === 'outils';
  if(k === 'other') return !l.source && kindOf(l.url) === 'other'; // les liens venus d'une autre partie de la Super App ont leur propre catégorie
  return kindOf(l.url) === k;
}
const catLabel = k => k === 'import' ? 'À importer' : (CATS.find(c => c[0] === k) || CATS[0])[1];
function bucket(t){
  const day = d => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diff = Math.round((day(new Date()) - day(new Date(t || Date.now()))) / 86400000);
  if(diff <= 0) return ["Aujourd'hui", 0]; if(diff === 1) return ['Hier', 1]; if(diff <= 7) return ['7 derniers jours', 2]; if(diff <= 30) return ['30 derniers jours', 3];
  return ['Plus ancien', 4];
}
const fmtDay = t => { try { return new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }); } catch(e){ return ''; } };

let cssDone = false;
function style(){
  if(cssDone) return true;
  if(!window.HCUI || !HCUI.style) return false;
  HCUI.style(); // le même habillage que « Fichiers »
  const css = ['hcStyle', 'hcStyleX'].map(id => { const e = document.getElementById(id); return e ? e.textContent : ''; }).join('\n').replace(/#hcSheet/g, '#lkSheet').replace(/#hcCats/g, '#lkCats');
  const s = document.createElement('style'); s.id = 'lkStyle';
  s.textContent = `
  #lkSheet .hcx .lk-add{display:flex;gap:8px;align-items:center;margin-top:12px}
  #lkSheet .hcx .lk-add input{margin:0;flex:1;min-width:0}
  #lkSheet .hcx .lk-add button{flex:0 0 auto;white-space:nowrap}
  #lkSheet .hcx .lk-th{font-size:1.9rem;cursor:pointer;text-transform:none}
  #lkSheet .hcx .lk-th small{max-width:92%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-transform:none;font-size:.62rem}
  #lkSheet .hcx .f.off{opacity:.6}
  #lkSheet .hcx .fm-grid{grid-template-columns:repeat(auto-fill,minmax(190px,1fr))}
  #lkSheet .hcx .fm-grid .a{flex-wrap:nowrap;gap:4px}
  #lkSheet .hcx .fm-grid .ibtn{width:30px;height:30px;padding:6px}
  #lkSheet .hcx .lk-add input{width:auto}
  @media (max-width:820px){#lkSheet .hcx .fm-grid{grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px}#lkSheet .hcx .fm-grid .ibtn{width:26px;height:26px;padding:5px;border-radius:8px}#lkSheet .hcx .fm-grid .a{gap:2px}#lkSheet .hcx .lk-add{flex-wrap:wrap}#lkSheet .hcx .lk-add input{flex:1 1 100%}}
  #lkSheet .hcx .f .a .chip{padding:6px 12px;font-size:.8rem}
  #lkBanner{position:fixed;left:12px;right:12px;bottom:16px;z-index:100000;max-width:460px;margin:0 auto;background:var(--card,#161814);color:var(--text,#fff);border:1px solid var(--accent,#c5f82a);border-radius:16px;padding:14px;box-shadow:0 10px 40px rgba(0,0,0,.5)}
  #lkBanner b{display:block;margin-bottom:2px}
  #lkBanner small{display:block;color:var(--muted,#8a8f86);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;margin-bottom:10px}` + '\n' + css;
  document.head.appendChild(s); cssDone = true; return true;
}
// Le bandeau « Lien copié » a besoin de son style même si la fenêtre n'a jamais été ouverte.
(function bannerStyle(){
  const s = document.createElement('style');
  s.textContent = `#lkBanner{position:fixed;left:12px;right:12px;bottom:16px;z-index:100000;max-width:460px;margin:0 auto;background:var(--card,#161814);color:var(--text,#fff);border:1px solid var(--accent,#c5f82a);border-radius:16px;padding:14px;box-shadow:0 10px 40px rgba(0,0,0,.5)}#lkBanner b{display:block;margin-bottom:2px}#lkBanner small{display:block;color:var(--muted,#8a8f86);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;margin-bottom:10px}`;
  document.head.appendChild(s);
})();

function cardHtml(l){
  const k = kindOf(l.url), ic = lkI((SRC[l.source] || [])[0] || (k === 'social' ? 'phone' : k === 'media' ? 'play' : 'link'), 24);
  const meta = [E(fmtDay(l.createdAt)), SRC[l.source] ? lkI(SRC[l.source][0], 13) + ' ' + E(SRC[l.source][1]) : '', E(l.note || '')].filter(Boolean).join(' · ');
  return `<div class="f${l.hidden ? ' off' : ''}" data-lid="${l.id}">
    <div class="th lk-th ${k === 'media' ? 'k-video' : ''}" onclick="lkOpenLink('${l.id}')" title="Ouvrir le lien">${ic}<small>${E(host(l.url))}</small></div>
    <div class="in" onclick="lkOpenLink('${l.id}')"><div class="n">${E(l.title || host(l.url))}</div><div class="d">${meta}</div></div>
    <div class="a">
      ${ib('open', 'Ouvrir le lien', '', `lkOpenLink('${l.id}')`)}
      ${ib('copy', 'Copier le lien', '', `lkCopy('${l.id}')`)}
      ${ib(l.hidden ? 'eye' : 'eyeoff', l.hidden ? 'Afficher ce lien' : 'Cacher ce lien', '', `lkToggle('${l.id}')`)}
      ${ib('edit', 'Modifier', '', `lkEdit('${l.id}')`)}
      ${ib('trash', 'Supprimer', 'del', `lkDel('${l.id}')`)}
    </div></div>`;
}
const lkI = (n, z) => (typeof agIcon === 'function' ? agIcon(n, z || 18) : '');
const SRC = { note: ['note', 'Note'], inspiration: ['sparkles', 'Inspiration'], coffre: ['lock', 'Coffre-fort'], tarifs: ['cash', 'Tarifs'], promos: ['star', 'Promo'], moodref: ['image', 'Référence moodboard'], mood: ['image', 'Moodboard'], contrat: ['file', 'Contrat'], equipe: ['users', 'Équipe'], paiement: ['card', 'Paiement'], galerie: ['camera', 'Galerie'], outils: ['link', 'Site Henzo'] };
const CLIENT_SRC = ['tarifs', 'promos', 'mood', 'contrat', 'equipe', 'paiement', 'galerie'];
function pendCardHtml(x, i){
  return `<div class="f">
    <div class="th lk-th" onclick="window.open('${E(x.url)}','_blank','noopener,noreferrer')" title="Ouvrir le lien">${lkI((SRC[x.source] || SRC.note)[0], 24)}<small>${E(host(x.url))}</small></div>
    <div class="in"><div class="n">${E(x.title || autoTitle(x.url))}</div><div class="d">${lkI((SRC[x.source] || SRC.note)[0], 13)} ${E((SRC[x.source] || SRC.note)[1])} « ${E(x.from)} »</div></div>
    <div class="a"><button class="chip" type="button" onclick="lkNotesOne(${i})">+ Enregistrer</button></div></div>`;
}
function renderNav(){
  const box = document.getElementById('lkCats'); if(!box) return;
  box.innerHTML = CATS.map(([k, l]) => {
    const n = LK.list.filter(x => inCat(x, k)).length;
    if(!n && !['all', 'hidden'].includes(k) && LK.cat !== k) return '';
    return `<button class="fm-item${LK.cat === k ? ' on' : ''}" type="button" onclick="lkCat('${k}')"><span>${E(l)}</span><small>${n}</small></button>`;
  }).join('');
  const np = pendingAll().length, imp = document.getElementById('lkImp');
  if(imp){ imp.innerHTML = np || LK.cat === 'import' ? `<button class="fm-item${LK.cat === 'import' ? ' on' : ''}" type="button" onclick="lkCat('import')"><span>À importer</span><small>${np}</small></button>` : ''; }
  const nw = document.getElementById('lkNavNow'); if(nw) nw.textContent = catLabel(LK.cat);
}
function renderList(){
  const box = document.getElementById('lkList'); if(!box) return;
  renderNav();
  const q = LK.q.trim().toLowerCase(), imp = LK.cat === 'import';
  const set = (id, fn) => { const e = document.getElementById(id); if(e) fn(e); };
  set('lkTitle', e => { e.textContent = q ? 'Recherche' : catLabel(LK.cat); });
  set('lkDesc', e => { e.textContent = q ? '' : CAT_DESC[LK.cat] || ''; });
  set('lkImportAll', e => e.classList.toggle('hidden', !imp || !pendingAll().length));
  if(imp){
    const p = pendingAll().filter(x => !q || (x.title + ' ' + x.url + ' ' + x.from).toLowerCase().includes(q));
    set('lkCount', e => { e.textContent = `${p.length} lien${p.length > 1 ? 's' : ''}`; });
    const all = pendingAll();
    box.innerHTML = p.length ? `<div class="fm-grid">${p.map(x => pendCardHtml(x, all.indexOf(x))).join('')}</div>` : '<p class="hint">Rien à importer : tous les liens de tes notes sont déjà dans Mes liens.</p>';
    return;
  }
  const rows = LK.list.filter(l => (q ? !l.hidden || LK.cat === 'hidden' : inCat(l, LK.cat)) && (!q || (l.title + ' ' + l.url + ' ' + l.note).toLowerCase().includes(q)))
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  set('lkCount', e => { e.textContent = `${rows.length} lien${rows.length > 1 ? 's' : ''}`; });
  if(!rows.length){ box.innerHTML = `<p class="hint">${q ? 'Aucun lien ne correspond.' : LK.list.length ? 'Aucun lien ici.' : 'Aucun lien pour le moment. Colle un lien ci-dessus, ou copie-en un puis reviens dans la Super App.'}</p>`; return; }
  let html = '', last = -1, open = false;
  for(const l of rows){
    if(!q){
      const [lab, rank] = bucket(l.createdAt);
      if(rank !== last){ last = rank; if(open){ html += '</div>'; open = false; } html += `<h3 class="fm-h">${E(lab)}</h3>`; }
    }
    if(!open){ html += '<div class="fm-grid">'; open = true; }
    html += cardHtml(l);
  }
  if(open) html += '</div>';
  box.innerHTML = html;
}
async function detectState(){
  if(!navigator.clipboard || !navigator.clipboard.readText) return 'unsupported';
  if(!navigator.permissions) return 'manual';
  try { const st = await navigator.permissions.query({ name: 'clipboard-read' }); return st.state; } catch(e){ return 'manual'; }
}
async function renderDetect(){
  const b = document.getElementById('lkDetect'); if(!b) return;
  const st = await detectState(), off = lsGet(LS_OFF) === '1';
  let label, js = '', tip = '', ico = 'link';
  if(st === 'unsupported' || st === 'manual'){ ico = 'copy'; label = 'Détection auto indisponible ici'; tip = 'Ce navigateur demande une confirmation à chaque lecture du presse-papiers : utilise « Coller ».'; }
  else if(st === 'denied'){ ico = 'ban'; label = 'Détection bloquée'; tip = 'Autorise « Presse-papiers » pour ce site dans les réglages du navigateur.'; }
  else if(st === 'prompt'){ ico = 'sparkles'; label = 'Activer la détection des liens copiés'; js = 'lkEnableDetect()'; tip = "Ton navigateur te demandera l'autorisation une seule fois."; }
  else { ico = off ? 'pause' : 'sparkles'; label = off ? 'Détection des liens copiés : coupée' : 'Détection des liens copiés : activée'; js = `lkSetDetect(${off})`; tip = 'Quand tu copies un lien, la Super App te propose de l\'enregistrer.'; }
  b.innerHTML = `<span>${lkI(ico, 15)} ${E(label)}</span>`; b.title = tip;
  if(js) b.setAttribute('onclick', js); else b.removeAttribute('onclick');
}
async function open(){
  if(!style()){ toast('Chargement en cours... réessaie dans un instant.'); return; }
  if(!LK.cat) LK.cat = 'all';
  if(!LK.loaded){ try { LK.list = JSON.parse(lsGet(LS_LIST) || '[]'); } catch(e){ LK.list = []; } }
  agSheet('lkSheet', `<div class="hcx"><aside class="nav" id="lkNav" aria-label="Menu">
      <div class="nav-top">
        <button class="menu-btn" type="button" aria-label="Ouvrir le menu" onclick="lkNavToggle()">${BURGER}<span class="now"><b>Mes liens</b><small id="lkNavNow">Tous</small></span><span class="chev">▾</span></button>
        <button class="chip" type="button" onclick="lkAddFocus()">+ Ajouter</button>
        <button class="ibtn" type="button" aria-label="Fermer" onclick="agCloseSheet('lkSheet')">${lkI('x', 16)}</button>
      </div>
      <div class="nav-brand"><h1>Mes liens</h1><span class="hint who">Les mêmes sur tous tes appareils</span></div>
      <div class="nav-body">
        <button class="fm-item" type="button" onclick="lkAddFocus()"><span>+ Ajouter un lien</span></button>
        <div class="fm-grp">Mes liens</div><div id="lkCats"></div><div id="lkImp"></div>
        <div class="fm-grp">Réglages</div>
        <button class="fm-item" type="button" onclick="lkRestoreOff()" title="Remet les liens automatiques que tu avais supprimés"><span>${lkI('refresh', 15)} Réafficher les liens retirés</span></button>
        <button class="fm-item" id="lkDetect" type="button"><span>...</span></button>
        <button class="fm-item" type="button" onclick="agCloseSheet('lkSheet')"><span>${lkI('x', 15)} Fermer</span></button>
      </div></aside>
    <main class="stage"><section class="card fm"><div class="fm-main">
      <div class="fm-bar"><strong id="lkTitle">Tous</strong><span id="lkCount" class="hint"></span>
        <button id="lkImportAll" class="chip hidden" type="button" onclick="lkNotesAll()">Tout enregistrer</button>
        <button class="chip" type="button" onclick="lkAddFocus()">+ Ajouter</button></div>
      <p class="fm-desc" id="lkDesc"></p>
      <div class="lk-add"><input id="lkNew" type="url" placeholder="Colle un lien ici..." onkeydown="if(event.key==='Enter')lkAddFromInput()"><button class="chip" type="button" onclick="lkPasteBtn()">${lkI('copy', 15)} Coller</button><button type="button" onclick="lkAddFromInput()">Enregistrer</button></div>
      <input class="hc-search" id="lkSearch" type="search" placeholder="Rechercher un lien..." value="${E(LK.q)}" oninput="lkSearch(this.value)">
      <div id="lkList"></div>
    </div></section>
    <p class="hint" style="text-align:center"><button class="chip" type="button" onclick="lkRefreshBtn()">↻ Rafraîchir</button></p></main></div>`);
  const sh = document.getElementById('lkSheet'); if(sh){ sh.classList.add('hc-full'); sh.setAttribute('data-iac-off', ''); }
  renderDetect(); renderList();
  refreshQuiet().then(() => autoSync(true));
}
// Mise à jour en ligne en arrière-plan (sans écraser une modification en cours d'envoi).
async function refreshQuiet(){
  try {
    await saveChain;
    const c = await loadCloud(); if(!c) return;
    LK.list = c.filter(l => !gone.has(l.id)); LK.loaded = true; // la version en ligne fait foi
    lsSet(LS_LIST, JSON.stringify(LK.list));
    renderList(); try { decorateNotes(); decorateInsp(); } catch(e){}
  } catch(e){ LK.loaded = true; }
}

// ---------- Actions ----------
window.lkNavToggle = () => { const n = document.getElementById('lkNav'); if(n) n.classList.toggle('open'); };
window.lkCat = k => { LK.cat = k; LK.q = ''; const s = document.getElementById('lkSearch'); if(s) s.value = ''; const n = document.getElementById('lkNav'); if(n) n.classList.remove('open'); renderList(); };
window.lkSearch = v => { LK.q = v; renderList(); };
window.lkAddFocus = () => { const n = document.getElementById('lkNav'); if(n) n.classList.remove('open'); const i = document.getElementById('lkNew'); if(i){ i.scrollIntoView({ block: 'center', behavior: 'smooth' }); i.focus(); } };
window.lkRefreshBtn = async () => { await refreshQuiet(); toast('Liste à jour'); };
window.lkOpenLink = id => { const l = LK.list.find(x => x.id === id); if(l) window.open(l.url, '_blank', 'noopener,noreferrer'); };
window.lkToggle = async id => { await mutate(list => { const l = list.find(x => x.id === id); if(l){ l.hidden = !l.hidden; l.updatedAt = Date.now(); } }); renderList(); };
window.lkCopy = async id => {
  const l = LK.list.find(x => x.id === id); if(!l) return;
  try { await navigator.clipboard.writeText(l.url); lsSet(LS_LAST, l.url); toast('Lien copié'); } catch(e){ toast('Copie impossible : ouvre le lien et copie son adresse.'); }
};
window.lkDel = async id => {
  const l = LK.list.find(x => x.id === id); if(!l) return;
  const ok = typeof agConfirm === 'function' ? await agConfirm(`Supprimer « ${l.title || host(l.url)} » ?`) : window.confirm('Supprimer ce lien ?');
  if(!ok) return;
  gone.add(id);
  if(l.auto && l.refId) offAdd(l.refId); // retiré par toi : la synchronisation automatique ne le remet pas
  await mutate(list => { const i = list.findIndex(x => x.id === id); if(i >= 0) list.splice(i, 1); });
  renderList();
};
window.lkEdit = id => {
  const l = LK.list.find(x => x.id === id); if(!l) return;
  agSheet('lkEdit', `<div class="lk"><h3>Modifier le lien</h3>
    <label>Titre</label><input id="lkEt" type="text" maxlength="120" value="${E(l.title)}">
    <label>Adresse</label><input id="lkEu" type="url" value="${E(l.url)}">
    <label>Note (facultatif)</label><textarea id="lkEn" rows="2" maxlength="300">${E(l.note)}</textarea>
    <p style="margin-top:12px;display:flex;gap:8px"><button onclick="lkEditSave('${l.id}')">Enregistrer</button><button class="btn-ghost" onclick="agCloseSheet('lkEdit')">Annuler</button></p></div>`);
  const sh = document.getElementById('lkEdit'); if(sh){ sh.style.zIndex = 100001; sh.setAttribute('data-iac-off', ''); }
};
window.lkEditSave = async id => {
  const t = document.getElementById('lkEt').value.trim(), u = extractUrl(document.getElementById('lkEu').value), n = document.getElementById('lkEn').value.trim();
  if(!u){ toast('Adresse invalide : elle doit commencer par http:// ou https://'); return; }
  await mutate(list => { const l = list.find(x => x.id === id); if(l){ l.title = t || autoTitle(u); l.url = u; l.note = n; l.updatedAt = Date.now(); } });
  agCloseSheet('lkEdit'); renderList();
};
async function saveUrl(url){
  const r = await addLink(url);
  toast(r.dup ? 'Ce lien est déjà dans Mes liens' : 'Lien enregistré dans Mes liens');
  renderList(); try { decorateNotes(); decorateInsp(); } catch(e){}
  return r;
}
window.lkAddFromInput = async () => {
  const i = document.getElementById('lkNew'), u = extractUrl(i.value);
  if(!u){ toast('Colle une adresse qui commence par http:// ou https://'); return; }
  await saveUrl(u); i.value = '';
};
window.lkPasteBtn = async () => {
  const i = document.getElementById('lkNew');
  try {
    const t = await navigator.clipboard.readText(), u = extractUrl(t);
    if(!u){ toast("Aucun lien dans ce que tu as copié."); return; }
    lsSet(LS_LAST, t); await saveUrl(u); if(i) i.value = '';
  } catch(e){ if(i){ i.focus(); } toast('Ton navigateur refuse : colle le lien dans la zone (appui long ou Ctrl+V).'); }
};
window.lkSetDetect = on => { lsSet(LS_OFF, on ? null : '1'); renderDetect(); };
window.lkEnableDetect = async () => {
  try { const t = await navigator.clipboard.readText(); lsSet(LS_OFF, null); if(t) lsSet(LS_LAST, t); toast('Détection activée'); }
  catch(e){ toast("Autorisation refusée. Tu peux l'accorder dans les réglages du site."); }
  renderDetect();
};

// ---------- Détection du lien copié ----------
function banner(url, many, kind, meta){
  const old = document.getElementById('lkBanner'); if(old) old.remove();
  const b = document.createElement('div'); b.id = 'lkBanner';
  b.innerHTML = many
    ? `<b>${ICON} ${many.length} liens dans ta note</b><small>${E(many.map(host).join(', '))}</small>
    <div class="row" style="display:flex;gap:8px"><button id="lkBy">Tout enregistrer dans Mes liens</button><button id="lkBn" class="btn-ghost">Ignorer</button></div>`
    : `<b>${ICON} ${kind === 'note' ? 'Lien dans ta note' : kind === 'insp' ? 'Lien de ton inspiration' : 'Lien copié'}</b><small>${E(meta && meta.title ? meta.title + ' · ' : '')}${E(url)}</small>
    <div class="row" style="display:flex;gap:8px"><button id="lkBy">Enregistrer dans Mes liens</button><button id="lkBn" class="btn-ghost">Ignorer</button></div>`;
  document.body.appendChild(b);
  const close = () => { clearTimeout(tm); b.remove(); };
  const tm = setTimeout(close, 20000);
  b.querySelector('#lkBy').onclick = async () => { close(); if(many){ const n = await saveFromNotes(many.map(u => ({ url: u }))); toast(`${n} lien${n > 1 ? 's' : ''} enregistré${n > 1 ? 's' : ''}`); renderList(); decorateNotes(); } else { const r = await addLink(url, meta); toast(r.dup ? 'Ce lien est déjà dans Mes liens' : 'Lien enregistré dans Mes liens'); renderList(); try { decorateNotes(); } catch(e){} } };
  b.querySelector('#lkBn').onclick = close;
}
let checking = false;
async function checkClipboard(){
  if(checking || document.hidden || lsGet(LS_OFF) === '1') return;
  if(!navigator.clipboard || !navigator.clipboard.readText || !navigator.permissions) return;
  checking = true;
  try {
    if(!await userId()) return;
    if(await detectState() !== 'granted') return; // sans autorisation, jamais de demande surprise
    const t = await navigator.clipboard.readText();
    if(!t || t === lsGet(LS_LAST)) return;
    lsSet(LS_LAST, t); // on ne repropose pas le même contenu
    const u = extractUrl(t); if(!u) return;
    if(!LK.loaded) await refresh();
    if(LK.list.some(l => norm(l.url) === norm(u))) return;
    banner(u);
  } catch(e){ /* page pas au premier plan, etc. */ }
  finally { checking = false; }
}
window.addEventListener('focus', () => setTimeout(checkClipboard, 300));
document.addEventListener('visibilitychange', () => { if(!document.hidden) setTimeout(checkClipboard, 300); });
setTimeout(checkClipboard, 4000);

// ---------- Bloc-notes : les liens écrits dans tes notes ----------
const noteList = () => { try { return typeof notes !== 'undefined' && Array.isArray(notes) ? notes : []; } catch(e){ return []; } };
const noteTitle = n => (n.title || (n.content || '').slice(0, 40) || 'Note').trim();
// Liens des notes (non archivées) qui ne sont pas encore dans Mes liens.
function pendingFromNotes(){
  const have = new Set(LK.list.map(l => norm(l.url))), out = [], seen = new Set();
  for(const n of noteList()){
    if(n.archived) continue;
    for(const u of allUrls((n.title || '') + ' ' + (n.content || ''))){
      const k = norm(u); if(have.has(k) || seen.has(k)) continue;
      seen.add(k); out.push({ url: u, noteId: n.id, from: noteTitle(n), source: 'note' });
    }
  }
  return out;
}
// Inspirations : le lien de leur page (Instagram, site...) peut aussi aller dans Mes liens, avec le nom de l'inspiration.
const inspList = () => { try { return typeof inspirations !== 'undefined' && Array.isArray(inspirations) ? inspirations : []; } catch(e){ return []; } };
function inspUrl(i){ return i && i.link ? extractUrl(i.link) : ''; }
function pendingFromInsp(){
  const have = new Set(LK.list.map(l => norm(l.url))), out = [], seen = new Set();
  for(const i of inspList()){
    const u = inspUrl(i); if(!u) continue;
    const k = norm(u); if(have.has(k) || seen.has(k)) continue;
    seen.add(k); out.push({ url: u, title: i.name || autoTitle(u), note: [i.category, i.platform].filter(Boolean).join(' · '), refId: i.id, from: i.name || 'Inspiration', source: 'inspiration' });
  }
  return out;
}
// Tarifs : les liens publics que tu donnes à tes clients (page de tarifs, collections, réservation, portfolio).
function tarifLinks(){
  const out = [];
  try {
    if(typeof PX === 'undefined' || !PX || !PX.page || !PX.page.slug || typeof pxLink !== 'function') return out;
    const add = (key, url, title, from) => { const u = extractUrl(url); if(u) out.push({ url: u, title, from, refId: 'tarifs:' + key, source: 'tarifs' }); };
    add('page', pxLink(), 'Mes tarifs (catalogue complet)', 'Page de tarifs');
    if(typeof otResaLink === 'function') add('resa', otResaLink(''), 'Réserver en ligne', 'Réservation');
    (Array.isArray(PX.cols) ? PX.cols : []).forEach(c => { if(c && c.public !== false && c.actif !== false && typeof pxColLink === 'function') add('col:' + (c.id || c.slug), pxColLink(c), 'Tarifs : ' + (c.nom || c.slug), 'Collection'); });
    let v = PX.page.vente; if(typeof v === 'string'){ try { v = JSON.parse(v); } catch(e){ v = null; } }
    if(v && v.portfolio){ const pu = extractUrl(/^https?:\/\//i.test(v.portfolio) ? v.portfolio : 'https://' + String(v.portfolio).replace(/^@/, 'instagram.com/')); add('portfolio', pu, 'Mon portfolio', 'Portfolio'); }
  } catch(e){}
  return out;
}
function pendingFromTarifs(){
  const have = new Set(LK.list.map(l => norm(l.url))), seen = new Set();
  return tarifLinks().filter(x => { const k = norm(x.url); if(have.has(k) || seen.has(k)) return false; seen.add(k); return true; });
}
const pendingAll = () => pendingFromNotes(); // les autres sources (dont les inspirations) se synchronisent toutes seules (voir autoSync)
function renderNotesSection(){
  const box = document.getElementById('lkNotes'); if(!box) return;
  const p = pendingAll();
  box.innerHTML = p.length ? `<div class="item" style="flex-direction:column;align-items:stretch">
    <div class="row" style="justify-content:space-between"><b>${lkI('link', 16)} ${p.length} lien${p.length > 1 ? 's' : ''} trouvé${p.length > 1 ? 's' : ''} dans tes notes</b><button onclick="lkNotesAll()">Tout enregistrer</button></div>
    ${p.slice(0, 8).map((x, i) => `<div class="row" style="margin-top:8px"><div class="txt" style="flex:1;min-width:0"><a href="${E(x.url)}" target="_blank" rel="noopener noreferrer">${E(x.title || autoTitle(x.url))}</a><small>${x.source === 'inspiration' ? lkI('sparkles', 13) + ' inspiration' : lkI('note', 13) + ' note'} « ${E(x.from)} »</small></div><button class="btn-ghost" style="padding:6px 10px;font-size:12px" onclick="lkNotesOne(${i})">Enregistrer</button></div>`).join('')}
    ${p.length > 8 ? `<small class="ag-hint">Et ${p.length - 8} autre(s)... touche « Tout enregistrer ».</small>` : ''}</div>` : '';
}
async function saveFromNotes(items){
  let added = 0;
  await mutate(list => {
    const have = new Set(list.map(l => norm(l.url)));
    for(const x of items){
      if(have.has(norm(x.url))) continue;
      const now = Date.now();
      list.unshift({ id: newId(), url: x.url, title: x.title || autoTitle(x.url), note: x.note || '', hidden: false, source: x.source || 'note', refId: x.refId || x.noteId || null, createdAt: now, updatedAt: now });
      have.add(norm(x.url)); added++;
    }
  });
  return added;
}
window.lkNotesAll = async () => { const n = await saveFromNotes(pendingAll()); toast(n ? `${n} lien${n > 1 ? 's' : ''} enregistré${n > 1 ? 's' : ''}` : 'Rien de nouveau'); renderList(); decorateNotes(); };
window.lkNotesOne = async i => { const x = pendingAll()[i]; if(!x) return; await saveFromNotes([x]); toast('Lien enregistré'); renderList(); decorateNotes(); };
// Bouton « Mes liens » sur chaque note qui contient un lien, et liens cliquables dans le texte.
window.lkNoteBtn = async id => {
  const n = noteList().find(x => x.id === id); if(!n) return;
  if(!LK.loaded) await refresh();
  const c = await saveFromNotes(allUrls((n.title || '') + ' ' + (n.content || '')).map(u => ({ url: u, noteId: id })));
  toast(c ? `${c} lien${c > 1 ? 's' : ''} enregistré${c > 1 ? 's' : ''} dans Mes liens` : 'Déjà dans Mes liens');
  decorateNotes();
};
function linkify(root){
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), nodes = [];
  while(w.nextNode()) nodes.push(w.currentNode);
  for(const t of nodes){
    if(t.parentElement && t.parentElement.closest('a')) continue;
    const txt = t.nodeValue; if(!/https?:\/\//i.test(txt)) continue;
    const frag = document.createDocumentFragment(); let last = 0;
    txt.replace(/https?:\/\/[^\s<>"']+/gi, (m, off) => {
      const clean = m.replace(/[).,;:!?]+$/, '');
      frag.append(txt.slice(last, off));
      const a = document.createElement('a'); a.href = clean; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.textContent = clean; a.style.cssText = 'color:var(--accent,#c5f82a);word-break:break-all';
      a.onclick = e => e.stopPropagation();
      frag.append(a); last = off + clean.length;
      return m;
    });
    frag.append(txt.slice(last)); t.replaceWith(frag);
  }
}
function decorateNotes(){
  const have = new Set(LK.list.map(l => norm(l.url)));
  document.querySelectorAll('#notesList .note-card[data-note]').forEach(card => {
    const n = noteList().find(x => String(x.id) === card.dataset.note); if(!n) return;
    const c = card.querySelector('.note-content'); if(c && !c.dataset.lk){ c.dataset.lk = '1'; linkify(c); }
    const urls = allUrls((n.title || '') + ' ' + (n.content || '')); if(!urls.length) return;
    const acts = card.querySelector('.note-actions'); if(!acts) return;
    let b = acts.querySelector('.lk-note-btn');
    if(!b){ b = document.createElement('button'); b.className = 'lk-note-btn note-btn-edit'; acts.insertBefore(b, acts.firstChild); }
    const todo = urls.filter(u => !have.has(norm(u))).length;
    b.innerHTML = lkI('link', 15) + ' ' + (todo ? `Mes liens (${todo})` : 'Dans Mes liens');
    b.title = todo ? 'Enregistrer les liens de cette note dans Mes liens' : 'Tous les liens de cette note sont dans Mes liens';
    b.onclick = () => window.lkNoteBtn(n.id);
  });
}
function decorateInsp(){
  const have = new Set(LK.list.map(l => norm(l.url)));
  document.querySelectorAll('#inspirationsList .insp-card').forEach(card => {
    const edit = card.querySelector('button[onclick^="openInspirationModal"]'); if(!edit) return;
    const m = /openInspirationModal\((\d+)\)/.exec(edit.getAttribute('onclick') || ''); if(!m) return;
    const i = inspList().find(x => String(x.id) === m[1]), u = inspUrl(i); if(!u) return;
    const acts = card.querySelector('.insp-actions'); if(!acts) return;
    let b = acts.querySelector('.lk-insp-btn');
    if(!b){ b = document.createElement('button'); b.className = 'lk-insp-btn insp-btn-edit'; acts.insertBefore(b, acts.firstChild); }
    const done = have.has(norm(u));
    b.innerHTML = lkI('link', 15) + ' ' + (done ? 'Dans Mes liens' : 'Mes liens');
    b.title = done ? 'Le lien de cette inspiration est dans Mes liens' : 'Enregistrer le lien de cette inspiration dans Mes liens';
    b.onclick = async () => {
      if(!LK.loaded) await refresh();
      const r = await addLink(u, { title: i.name || autoTitle(u), note: [i.category, i.platform].filter(Boolean).join(' · '), source: 'inspiration', refId: i.id });
      toast(r.dup ? 'Déjà dans Mes liens' : 'Lien enregistré dans Mes liens'); renderList(); decorateInsp();
    };
  });
}
// Tarifs > Partager : un bouton pour mettre tous les liens publics (tarifs, collections, réservation, portfolio) dans Mes liens.
window.lkTarifsAdd = async () => { await autoSync(true); toast('Mes liens est à jour'); decorateTarifs(); };
function decorateTarifs(root){
  const anchor = (root || document).querySelector('button[onclick*="crmCopyGrille"]'); if(!anchor) return;
  let b = document.getElementById('lkTarBtn');
  if(!b){
    b = document.createElement('button'); b.id = 'lkTarBtn'; b.type = 'button'; b.className = 'btn-secondary'; b.style.cssText = 'margin:0 0 6px;width:100%';
    b.onclick = () => window.lkTarifsAdd(); anchor.insertAdjacentElement('afterend', b);
  }
  const have = new Set(LK.list.map(l => norm(l.url))), n = tarifLinks().filter(x => !have.has(norm(x.url))).length;
  b.innerHTML = lkI('link', 15) + ' ' + (n ? `Mettre à jour Mes liens (${n} nouveau${n > 1 ? 'x' : ''})` : 'Dans Mes liens (automatique)');
  b.title = 'Page de tarifs, collections, réservation en ligne et portfolio';
  if(!LK.loaded) refresh().then(() => decorateTarifs(root)).catch(() => {});
}
// Galerie : un bouton sous les actions pour mettre à jour Mes liens tout de suite
function decorateGalerie(){
  const q = document.getElementById('galQ'); if(!q) return;
  let b = document.getElementById('lkGalBtn');
  if(!b){
    b = document.createElement('button'); b.id = 'lkGalBtn'; b.type = 'button'; b.className = 'btn-secondary'; b.style.cssText = 'margin:0 0 10px;width:100%';
    b.onclick = async () => { await autoSync(true); toast('Mes liens est à jour'); decorateGalerie(); };
    q.insertAdjacentElement('beforebegin', b);
  }
  const have = new Set(LK.list.map(l => norm(l.url))), n = galerieLinks().filter(x => !have.has(norm(x.url))).length;
  b.innerHTML = lkI('link', 15) + ' ' + (n ? `Mettre à jour Mes liens (${n} nouvelle${n > 1 ? 's' : ''} galerie${n > 1 ? 's' : ''})` : 'Liens des galeries dans Mes liens (automatique)');
  b.title = 'Les liens que tu envoies à tes clients pour leurs photos';
  if(!LK.loaded) refresh().then(() => decorateGalerie()).catch(() => {});
}
(function hookGalerie(){
  let tries = 0;
  const t = setInterval(() => {
    const f = window.galRenderList;
    if(typeof f === 'function' && !f.__lk){
      window.galRenderList = function(){ const out = f.apply(this, arguments); try { decorateGalerie(); setTimeout(() => autoSync(true), 1500); } catch(e){} return out; };
      window.galRenderList.__lk = true; clearInterval(t);
    } else if(++tries > 90) clearInterval(t);
  }, 1000);
})();
(function hookTarifs(){
  let tries = 0;
  const t = setInterval(() => {
    const f = window.pxRenderPartage;
    if(typeof f === 'function' && !f.__lk){
      window.pxRenderPartage = function(el){ const out = f.apply(this, arguments); try { decorateTarifs(el); } catch(e){} return out; };
      window.pxRenderPartage.__lk = true; clearInterval(t);
    } else if(++tries > 90) clearInterval(t); // le fichier des tarifs se charge un peu après les autres
  }, 1000);
})();
// On se branche sur l'affichage des notes et leur enregistrement, sans toucher à leur code.
(function hookNotes(){
  const r = window.renderNotes;
  if(typeof r === 'function' && !r.__lk){
    window.renderNotes = function(){ const out = r.apply(this, arguments); try { decorateNotes(); } catch(e){} return out; };
    window.renderNotes.__lk = true;
  }
  const ri = window.renderInspirations;
  if(typeof ri === 'function' && !ri.__lk){
    window.renderInspirations = function(){ const out = ri.apply(this, arguments); try { decorateInsp(); } catch(e){} return out; };
    window.renderInspirations.__lk = true;
  }
  const si = window.saveInspiration;
  if(typeof si === 'function' && !si.__lk){
    window.saveInspiration = async function(){
      const val = id => { const e = document.getElementById(id); return e ? e.value.trim() : ''; };
      const link = val('inspLink'), name = val('inspName'), cat = val('inspCategory'), plat = val('inspPlatform');
      const out = await si.apply(this, arguments);
      // Après l'enregistrement : on propose le lien de l'inspiration s'il n'est pas déjà dans Mes liens.
      try {
        const u = link ? extractUrl(/^https?:\/\//i.test(link) ? link : 'https://' + link) : '';
        if(u && name && lsGet(LS_OFF) !== '1' && await userId()){
          if(!LK.loaded) await refresh();
          if(!LK.list.some(l => norm(l.url) === norm(u))) banner(u, null, 'insp', { title: name, note: [cat, plat].filter(Boolean).join(' · '), source: 'inspiration' });
        }
      } catch(e){}
      return out;
    };
    window.saveInspiration.__lk = true;
  }
  const sv = window.saveNote;
  if(typeof sv === 'function' && !sv.__lk){
    window.saveNote = async function(){
      const el = document.getElementById('noteContent'), before = el ? el.value : '';
      const out = await sv.apply(this, arguments);
      // Après l'enregistrement de la note : on propose les liens qu'elle contient et qui ne sont pas encore enregistrés.
      try {
        if(before && lsGet(LS_OFF) !== '1' && await userId()){
          if(!LK.loaded) await refresh();
          const have = new Set(LK.list.map(l => norm(l.url))), fresh = allUrls(before).filter(u => !have.has(norm(u)));
          if(fresh.length){ banner(fresh[0], fresh.length > 1 ? fresh : null, 'note'); }
        }
      } catch(e){}
      return out;
    };
    window.saveNote.__lk = true;
  }
})();


// ---------- Les liens des autres parties de la Super App arrivent ici tout seuls ----------
// Tarifs, promos, moodboards, contrats, paiements en attente, galeries, espaces équipe et sites Henzo.
// Ce qui change (nouveau, modifié, terminé) est mis à jour ; ce que tu retires toi-même ne revient pas.
const LS_OFFR = 'lk_off_refs', LS_PAYC = 'lk_pay_codes';
const offLocal = () => { try { return JSON.parse(lsGet(LS_OFFR) || '[]'); } catch(e){ return []; } };
async function savePref(key, val){
  const id = await userId(); if(!id) return;
  const { data } = await sb.from('user_settings').select('id,user_preferences').eq('user_id', id).maybeSingle();
  const prefs = Object.assign({}, (data && data.user_preferences) || {}, { [key]: val });
  if(data) await sb.from('user_settings').update({ user_preferences: prefs }).eq('id', data.id);
  else await sb.from('user_settings').upsert({ user_id: id, user_preferences: prefs }, { onConflict: 'user_id' });
}
async function offLoad(){
  let a = offLocal();
  try {
    const id = await userId();
    if(id){ const { data } = await sb.from('user_settings').select('user_preferences').eq('user_id', id).maybeSingle(); const c = data && data.user_preferences && data.user_preferences.mes_liens_off; if(Array.isArray(c)) a = [...new Set(a.concat(c))]; }
  } catch(e){}
  lsSet(LS_OFFR, JSON.stringify(a)); return a;
}
async function offAdd(ref){ const a = new Set(await offLoad()); a.add(ref); const arr = [...a]; lsSet(LS_OFFR, JSON.stringify(arr)); try { await savePref('mes_liens_off', arr); } catch(e){} }
window.lkRestoreOff = async () => { lsSet(LS_OFFR, '[]'); try { await savePref('mes_liens_off', []); } catch(e){} await autoSync(true); toast('Liens réaffichés'); renderList(); };

// Galeries clients : un lien par galerie encore active (le code est déjà dans le lien, le client n'a rien à taper)
function galerieLinks(){
  const out = [];
  try {
    (Array.isArray(galList) ? galList : []).forEach(g => {
      if(!g || !g.code) return;
      const d = typeof galDaysLeft === 'function' ? galDaysLeft(g) : null;
      if(d !== null && d <= 0) return; // expirée : plus de lien à garder
      out.push({ code: g.code, url: galClientLink(g.code), title: 'Galerie : ' + (typeof galTitre === 'function' ? galTitre(g) : (g.nomClient || g.code)) });
    });
  } catch(e){}
  return out;
}
// Charge la liste des galeries sans ouvrir l'onglet Galerie (si son mot de passe est déjà enregistré). Une seule tentative toutes les 5 minutes.
let galTry = 0;
async function loadGalerieBg(){
  let prev = '';
  try {
    if(typeof galLoaded === 'undefined' || typeof galApi !== 'function' || galLoaded) return false;
    if(Date.now() - galTry < 300000) return false; galTry = Date.now();
    prev = typeof galPwd !== 'undefined' ? galPwd : '';
    let pwd = prev || lsGet('galerie_admin_pwd') || '';
    if(!pwd){
      const id = await userId();
      if(id){ const { data } = await sb.from('user_settings').select('galerie_admin_pwd').eq('user_id', id).maybeSingle(); pwd = (data && data.galerie_admin_pwd) || ''; }
    }
    if(!pwd) return false; // la galerie n'est pas encore connectée : rien à faire
    galPwd = pwd;
    const L = await galApi('/api/admin/galeries');
    if(Array.isArray(L)){ galList = L; galLoaded = true; return true; }
  } catch(e){ try { galPwd = prev; } catch(_){} }
  return false;
}
async function ensureLoaded(){
  const t = [];
  try {
    if(typeof PX !== 'undefined' && !PX.loaded && typeof pxLoad === 'function') t.push(pxLoad().catch(() => {}));
    else if(typeof CRM !== 'undefined' && !CRM.loaded && typeof crmLoad === 'function') t.push(crmLoad().catch(() => {}));
    if(typeof MB !== 'undefined' && !MB.loaded && typeof mbLoad === 'function') t.push(mbLoad().catch(() => {}));
    if(typeof CT !== 'undefined' && !CT.charge && typeof ctCharger === 'function') t.push(ctCharger().catch(() => {}));
  } catch(e){}
  await Promise.all(t);
}
// Renvoie { wanted: [{ref,url,title,src}], ok: Set(sources dont les données sont bien chargées) }
async function collectAuto(){
  const wanted = [], ok = new Set();
  const add = (src, key, url, title, note) => { const u = extractUrl(url); if(u) wanted.push({ ref: src + ':' + key, src, url: u, title: String(title || '').trim() || autoTitle(u), note: note || '' }); };
  try { // Tarifs : page, collections, réservation, portfolio
    if(typeof PX !== 'undefined' && PX.loaded){
      ok.add('tarifs'); tarifLinks().forEach(x => add('tarifs', x.refId.replace(/^tarifs:/, ''), x.url, x.title));
      const ig = PX.page && String(PX.page.instagram || '').trim().replace(/^@/, '');
      if(ig) add('tarifs', 'instagram', /^https?:/i.test(ig) ? ig : 'https://www.instagram.com/' + encodeURIComponent(ig) + '/', 'Mon Instagram');
    }
  } catch(e){}
  try { // Promos actives : lien de réservation avec le code
    if(typeof CRM !== 'undefined' && CRM.loaded && Array.isArray(CRM.promos) && typeof otResaLink === 'function'){
      ok.add('promos');
      CRM.promos.forEach(p => { const off = p.status === 'arrete' || (p.valid_until && new Date(p.valid_until + 'T23:59:59') < new Date()); if(!off && p.code){ const u = otResaLink(p.code); if(u) add('promos', p.id, u, 'Promo ' + p.code); } });
    }
  } catch(e){}
  try { // Moodboards partagés
    if(typeof MB !== 'undefined' && MB.loaded && typeof mbShareLink === 'function'){
      ok.add('mood');
      (MB.boards || []).forEach(b => { if(b.share_on && b.share_token) add('mood', b.id, mbShareLink(b), 'Moodboard : ' + (b.title || 'Sans titre')); });
    }
  } catch(e){}
  try { // Contrats envoyés, en attente de signature
    if(typeof CT !== 'undefined' && CT.charge && typeof ctLien === 'function'){
      ok.add('contrat');
      (CT.liste || []).forEach(c => { if(c.token && c.statut === 'envoye') add('contrat', c.id, ctLien(c), 'Contrat : ' + (c.titre || (c.donnees || {}).client || '')); });
    }
  } catch(e){}
  try { // Espaces équipe actifs
    if(typeof clients !== 'undefined' && Array.isArray(clients) && typeof eqPortOn === 'function' && typeof eqPortUrl === 'function'){
      ok.add('equipe');
      clients.forEach(c => { if(eqPortOn(c)) add('equipe', c.id, eqPortUrl(c), 'Espace équipe : ' + (c.name || '')); });
    }
  } catch(e){}
  try { // Galeries clients (chargées en arrière-plan si le mot de passe de la galerie est déjà enregistré)
    if(typeof galLoaded !== 'undefined' && galLoaded && Array.isArray(galList) && typeof galClientLink === 'function'){
      ok.add('galerie');
      galerieLinks().forEach(x => add('galerie', x.code, x.url, x.title));
    }
  } catch(e){}
  try { // Paiements en attente (liens courts) : les 15 plus récents
    if(typeof paymentLinks !== 'undefined' && Array.isArray(paymentLinks) && typeof codeLienCourt === 'function' && typeof CLIENT_URL !== 'undefined'){
      ok.add('paiement');
      let codes = {}; try { codes = JSON.parse(lsGet(LS_PAYC) || '{}'); } catch(e){}
      const existing = new Map(LK.list.filter(l => l.source === 'paiement').map(l => [l.refId, l]));
      for(const l of paymentLinks.filter(x => x.status === 'pending' && (typeof moyenEnLigne !== 'function' || moyenEnLigne(x.payment_method))).slice(0, 15)){
        const ref = 'paiement:' + l.id, num = 'PL-' + String(l.id).padStart(4, '0');
        let c = codes[l.id];
        if(!c){ try { c = await codeLienCourt(l.id); } catch(e){ c = ''; } if(c){ codes[l.id] = c; lsSet(LS_PAYC, JSON.stringify(codes)); } }
        const title = `Paiement ${num} : ${l.client_name || 'client'}${l.amount ? ' · ' + Number(l.amount).toLocaleString('fr-FR') + ' F' : ''}`;
        if(c) add('paiement', l.id, `${CLIENT_URL}/p/${num}-${c}`, title);
        else if(existing.has(ref)) wanted.push({ ref, src: 'paiement', url: existing.get(ref).url, title }); // code pas lu cette fois : on garde le lien
      }
    }
  } catch(e){}
  try { // Inspirations : le lien de leur page
    if(typeof inspirations !== 'undefined' && Array.isArray(inspirations)){
      ok.add('inspiration');
      inspirations.forEach(i => { const u = inspUrl(i); if(u) add('inspiration', i.id, u, i.name, [i.category, i.platform].filter(Boolean).join(' · ')); });
    }
  } catch(e){}
  try { // Moodboards : les liens d'où viennent les images de référence (les 40 plus récentes)
    if(typeof MB !== 'undefined' && MB.loaded && Array.isArray(MB.imgs)){
      ok.add('moodref');
      const titre = id => ((MB.boards || []).find(b => b.id === id) || {}).title || 'Moodboard';
      MB.imgs.filter(x => x.source_url && extractUrl(x.source_url)).slice(0, 40).forEach(x => add('moodref', x.id, x.source_url, 'Référence : ' + titre(x.board_id)));
    }
  } catch(e){}
  try { // Sites Henzo
    ok.add('outils');
    if(typeof HENZO_CLOUD_URL !== 'undefined') add('outils', 'cloud', HENZO_CLOUD_URL, 'Henzo Cloud');
    if(typeof GALERIE_URL !== 'undefined') add('outils', 'galerie', GALERIE_URL, 'Galerie clients (administration)');
    if(typeof GALERIE_ORIGIN !== 'undefined') add('outils', 'galerie-clients', GALERIE_ORIGIN, 'Galerie clients (accès pour tes clients)');
    if(/^https:/.test(location.origin)) add('outils', 'superapp', location.origin, 'Super App Henzo Studio');
    if(typeof BRAND !== 'undefined'){
      if(BRAND.whatsapp) add('outils', 'whatsapp', 'https://wa.me/' + String(BRAND.whatsapp).replace(/\D/g, ''), 'Mon WhatsApp');
      if(BRAND.waveId) add('outils', 'wave', 'https://pay.wave.com/m/' + encodeURIComponent(BRAND.waveId) + '/c/ci/', 'Mon lien Wave (recevoir un paiement)');
    }
  } catch(e){}
  return { wanted, ok };
}
// Applique les changements sur une liste ; rend true s'il y en avait.
function applyAuto(list, wanted, ok, off){
  let changed = false;
  const want = new Map(wanted.map(w => [w.ref, w]));
  for(let i = list.length - 1; i >= 0; i--){
    const l = list[i];
    if(l.auto && l.refId && ok.has(l.source) && !want.has(l.refId)){ gone.add(l.id); list.splice(i, 1); changed = true; }
  }
  const byRef = new Map(list.filter(l => l.refId).map(l => [l.refId, l]));
  const have = new Set(list.map(l => norm(l.url)));
  const now = Date.now();
  for(const w of wanted){
    if(off.has(w.ref)) continue;
    const ex = byRef.get(w.ref);
    if(ex){
      if(ex.url !== w.url){ ex.url = w.url; ex.updatedAt = now; changed = true; }
      if(ex.autoTitle && ex.title === ex.autoTitle && ex.title !== w.title){ ex.title = ex.autoTitle = w.title; ex.updatedAt = now; changed = true; }
      continue;
    }
    if(have.has(norm(w.url))) continue; // déjà là (ajouté à la main) : on ne le double pas
    list.unshift({ id: newId(), url: w.url, title: w.title, autoTitle: w.title, note: w.note || '', hidden: false, source: w.src, refId: w.ref, auto: true, createdAt: now, updatedAt: now });
    have.add(norm(w.url)); changed = true;
  }
  return changed;
}
let syncing = false, lastSync = 0;
async function autoSync(force){
  if(syncing || (!force && Date.now() - lastSync < 45000)) return;
  syncing = true;
  try {
    if(!await userId()) return;
    loadGalerieBg().then(ok => { if(ok) autoSync(true); }); // sans attendre : le serveur de la galerie peut mettre du temps à se réveiller
    await ensureLoaded();
    if(!LK.loaded){ try { LK.list = JSON.parse(lsGet(LS_LIST) || '[]'); } catch(e){ LK.list = []; } await refresh(); }
    const { wanted, ok } = await collectAuto(), off = new Set(await offLoad());
    if(!applyAuto(LK.list.map(x => Object.assign({}, x)), wanted, ok, off)) return; // rien de nouveau
    await mutate(list => { applyAuto(list, wanted, ok, off); });
    try { renderList(); decorateTarifs(); } catch(e){}
  } catch(e){ console.warn('Mes liens : synchronisation', e); }
  finally { syncing = false; lastSync = Date.now(); }
}
window.addEventListener('focus', () => setTimeout(() => autoSync(false), 1500));
document.addEventListener('visibilitychange', () => { if(!document.hidden) setTimeout(() => autoSync(false), 1500); });
setTimeout(() => autoSync(true), 12000); // un peu après le démarrage, pour ne pas ralentir l'ouverture

// ---------- « Partager » depuis une autre appli (Android, app installée) ----------
(function share(){
  const p = new URLSearchParams(location.search);
  if(!p.has('lk')) return;
  const u = extractUrl(p.get('url') || '') || extractUrl(p.get('text') || '') || extractUrl(p.get('title') || '');
  history.replaceState(null, '', location.pathname);
  if(!u) return;
  const title = (p.get('title') || '').trim();
  let tries = 0;
  const t = setInterval(async () => {
    if(await userId()){
      clearInterval(t);
      const r = await addLink(u, title && !/^https?:/i.test(title) ? { title: title.slice(0, 120) } : null);
      toast(r.dup ? 'Ce lien est déjà dans Mes liens' : 'Lien enregistré dans Mes liens');
    } else if(++tries > 40) clearInterval(t);
  }, 1500);
})();

// ---------- Boutons dans les menus ----------
function buttons(){
  const th = document.querySelector('.drawer-nav.ag-theme-btn');
  if(th && !document.querySelector('.drawer-nav.lk-drawer')){
    const b = document.createElement('button'); b.className = 'drawer-nav lk-drawer';
    b.innerHTML = `<span class="nav-icon">${ICON}</span><span>Mes liens</span>`;
    b.onclick = () => { if(typeof closeDrawer === 'function') closeDrawer(); open(); };
    th.parentElement.insertBefore(b, th);
  }
  const side = document.getElementById('agSide');
  if(side && !side.querySelector('.lk-side')){
    const b = document.createElement('button'); b.className = 'ag-side-it lk-side';
    b.innerHTML = `<span class="si">${ICON.replace('width="16" height="16"', 'width="18" height="18"')}</span><span class="sl">Mes liens</span>`;
    b.onclick = () => open();
    const ref = side.querySelector('.hc-side') || side.querySelector('.ag-side-it[data-tab="dash"]');
    if(ref) ref.insertAdjacentElement('afterend', b); else side.insertBefore(b, side.firstChild);
  }
  const um = document.querySelector('.user-menu-items');
  if(um && !um.querySelector('.lk-um')){
    const b = document.createElement('button'); b.className = 'lk-um';
    b.innerHTML = `<span class="icon">${ICON}</span><span>Mes liens</span>`;
    b.onclick = () => { if(typeof closeUserMenu === 'function') closeUserMenu(); open(); };
    um.insertBefore(b, um.firstChild);
  }
}
const timer = setInterval(() => { buttons(); if(document.querySelector('.lk-drawer') && document.querySelector('.lk-um') && (!document.getElementById('agSide') || document.querySelector('.lk-side'))) clearInterval(timer); }, 1000);

// Utilisé par le coffre-fort : les adresses qu'on choisit d'y rendre visibles (jamais un mot de passe).
async function syncRefs(prefix, wanted){
  if(!LK.loaded){ try { LK.list = JSON.parse(lsGet(LS_LIST) || '[]'); } catch(e){ LK.list = []; } await refresh(); }
  await mutate(list => {
    const want = new Map(wanted.map(w => [w.ref, w]));
    for(let i = list.length - 1; i >= 0; i--){
      const l = list[i];
      if(l.source === 'coffre' && String(l.refId || '').startsWith(prefix) && !want.has(l.refId)){ gone.add(l.id); list.splice(i, 1); }
    }
    const have = new Set(list.map(l => norm(l.url)));
    for(const w of wanted){
      const ex = list.find(l => l.source === 'coffre' && l.refId === w.ref);
      const now = Date.now();
      if(ex){ if(ex.url !== w.url || ex.title !== (w.title || ex.title)){ ex.url = w.url; ex.title = w.title || ex.title; ex.updatedAt = now; } continue; }
      if(have.has(norm(w.url))) continue; // déjà dans Mes liens (ajouté à la main) : on ne le double pas
      list.unshift({ id: newId(), url: w.url, title: w.title || autoTitle(w.url), note: '', hidden: false, source: 'coffre', refId: w.ref, createdAt: now, updatedAt: now });
    }
  });
  try { renderList(); } catch(e){}
}
window.MesLiens = { open, add: saveUrl, syncRefs };
// Quand les liens sont connus, on met à jour les boutons des notes déjà affichées.
setTimeout(async () => { try { if(await userId()){ await refresh(); decorateNotes(); decorateInsp(); } } catch(e){} }, 5000);
})();
