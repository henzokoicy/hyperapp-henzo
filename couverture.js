// ============================================================
// COUVERTURE.JS - « Déroulé » d'une séance (pour moi seul) : moments, personnes, poses, partie client, notes en vrac rangées
// ------------------------------------------------------------
// - Une feuille par séance : Moments (déroulement + photos à faire),
//   Personnes à ne pas rater, Poses et idées, Notes pour moi.
// - Modèle de départ selon le type (Mariage, Dot, Studio, Extérieur, Autre).
// - Mode « Jour J » : une photo à la fois, gros boutons.
// - Privé : rien n'est envoyé au client.
// - Gardé sur l'appareil (localStorage hz_couv) et dans le compte
//   (user_preferences.couvertures), sans nouvelle table.
// ============================================================
(function(){
'use strict';
const CLE = 'hz_couv';
let DATA = {}, MODELES = {};           // { [shootId]: { type, moments, personnes, poses, notes, m } }
let ONG = 'moments', EDIT = false, ID = null, SKIP = [];
let LIEN = null; // ligne couverture_partage de la séance ouverte (null = pas de lien)
const E = s => (typeof agEsc === 'function' ? agEsc(String(s == null ? '' : s)) : String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
const ic = (n, s) => (typeof agIcon === 'function' ? agIcon(n, s || 16) : '');
const uid = () => Math.random().toString(36).slice(2, 8);
const it = (t, tag) => ({ id: uid(), t, tag: tag || '', done: false });
const mo = (nom, heure, items) => ({ id: uid(), nom, heure: heure || '', lieu: '', items: items.map(x => Array.isArray(x) ? it(x[0], x[1]) : it(x)) });
const pe = (n, lien) => ({ id: uid(), n, lien: lien || '', quand: '', done: false });

// ---------- Modèles ----------
function copieModele(m){
  const nid = () => uid();
  return { moments: (m.moments || []).map(x => ({ id: nid(), nom: x.nom, heure: x.heure || '', lieu: x.lieu || '', items: (x.items || []).map(y => ({ id: nid(), t: y.t, tag: y.tag || '', done: false })) })),
    personnes: (m.personnes || []).map(x => ({ id: nid(), n: x.n, lien: x.lien || '', quand: x.quand || '', done: false })),
    poses: (m.poses || []).map(x => ({ id: nid(), t: x.t, tag: x.tag || '', done: false })) };
}
function modele(type){
  const t = String(type || '').toLowerCase();
  const perso = Object.keys(MODELES).find(k => k.toLowerCase() === t && t);
  if(perso) return copieModele(MODELES[perso]);
  if(t.indexOf('mariage') >= 0) return {
    moments: [
      mo('Préparatifs', '', [['Robe sur cintre', 'détail'], ['Bagues, bouquet, chaussures', 'détail'], ['Maquillage et coiffure', ''], ['Portrait de la mariée', ''], ['Portrait du marié', '']]),
      mo('Cérémonie', '', [['Entrée du marié', 'large'], ['Entrée de la mariée', 'vidéo'], ['Échange des bagues', 'détail'], ['Baiser', ''], ['Signature', '']]),
      mo('Sortie', '', [['Sortie des mariés', 'large'], ['Confettis ou pétales', 'vidéo']]),
      mo('Photos de groupe', '', [['Famille de la mariée', ''], ['Famille du marié', ''], ['Les amis', ''], ['Les témoins', '']]),
      mo('Couple', '', [['Portraits des mariés', ''], ['Marche à deux', 'mouvement'], ['Contre-jour', '']]),
      mo('Réception', '', [['Décor et table', 'détail'], ['Gâteau', ''], ['Discours', ''], ['Première danse', 'vidéo']])
    ],
    personnes: [pe('La mariée', 'Mariée'), pe('Le marié', 'Marié'), pe('Parents de la mariée', 'Famille'), pe('Parents du marié', 'Famille'), pe('Témoins', 'Témoins'), pe('Grands-parents', 'Famille')],
    poses: [it('Mains avec les bagues'), it('Front contre front'), it('Rire en se regardant'), it('Marche, tête tournée')]
  };
  if(t.indexOf('dot') >= 0) return {
    moments: [
      mo('Arrivée des familles', '', [['Arrivée de chaque famille', 'large'], ['Accueil et salutations', '']]),
      mo('Présentation', '', [['Présentation des deux familles', 'large'], ['Prise de parole des chefs de famille', '']]),
      mo('Remise de la dot', '', [['Les articles de la dot', 'détail'], ['La remise', ''], ['Réactions des familles', '']]),
      mo('Photos de famille', '', [['Famille de la future mariée', ''], ['Famille du futur marié', ''], ['Les deux familles ensemble', '']]),
      mo('Couple en tenue traditionnelle', '', [['Portraits du couple', ''], ['Détails des tissus et bijoux', 'détail']]),
      mo('Repas et danse', '', [['Ambiance', ''], ['Danse', 'vidéo']])
    ],
    personnes: [pe('Le futur marié', 'Marié'), pe('La future mariée', 'Mariée'), pe('Chefs de famille', 'Famille'), pe('Oncles et tantes', 'Famille'), pe('Grands-parents', 'Famille')],
    poses: []
  };
  if(t.indexOf('studio') >= 0) return {
    moments: [
      mo('Mise en place', '', [['Lumière et fond', ''], ['Test de lumière', '']]),
      mo('Portraits', '', [['Plan serré', ''], ['Plan taille', ''], ['Plan large', ''], ['Regard caméra, regard ailleurs', '']]),
      mo('Poses variées', '', [['Assis', ''], ['Debout', ''], ['Mouvement', ''], ['Rire naturel', '']]),
      mo('Détails', '', [['Mains, accessoires', 'détail'], ['Tenue', 'détail']])
    ],
    personnes: [], poses: []
  };
  if(t.indexOf('ext') >= 0) return {
    moments: [
      mo('Arrivée et repérage', '', [['Repérer le lieu et la lumière', ''], ['Choisir 3 endroits', '']]),
      mo('Lumière douce', '', [['Portraits à la lumière douce', ''], ['Contre-jour', '']]),
      mo('Mouvement', '', [['Marche', 'mouvement'], ['Rire naturel', ''], ['Interaction à deux ou en groupe', '']]),
      mo('Plan B', '', [['Si la météo change : où aller', '']])
    ],
    personnes: [], poses: []
  };
  if(/bapt|anniv|f[eê]te|[eé]v[eé]nement|soir[eé]e|conf[eé]rence|bapt[eê]me|communion|fian/.test(t)) return {
    moments: [
      mo('Arrivée des invités', '', [['Entrée et accueil', 'large'], ['Décor et table', 'détail']]),
      mo('Temps fort', '', [['Le moment principal', ''], ['Réactions des invités', '']]),
      mo('Photos de groupe', '', [['Famille', ''], ['Amis', '']]),
      mo('Gâteau et discours', '', [['Gâteau', 'détail'], ['Discours', ''], ['Bougies', 'vidéo']]),
      mo('Ambiance', '', [['Danse', 'vidéo'], ['Rires et moments sur le vif', '']])
    ], personnes: [pe('La personne fêtée', 'Invité d\'honneur'), pe('Famille proche', 'Famille')], poses: [] };
  if(/shoot|portrait|couple|grossesse|b[eé]b[eé]|naissance|mode|famille|mannequin|marque|produit/.test(t)) return modele('shooting studio');
  return { moments: [mo('Moment 1', '', [])], personnes: [], poses: [] };
}

// ---------- Mémoire ----------
let _t = null;
function lire(){ try { DATA = JSON.parse(localStorage.getItem(CLE) || '{}') || {}; } catch(e){ DATA = {}; } try { MODELES = JSON.parse(localStorage.getItem('hz_couv_modeles') || '{}') || {}; } catch(e){ MODELES = {}; } }
function ecrireModeles(){ try { localStorage.setItem('hz_couv_modeles', JSON.stringify(MODELES)); } catch(e){} clearTimeout(_t); _t = setTimeout(distant, 1500); }
function ecrire(){
  try { localStorage.setItem(CLE, JSON.stringify(DATA)); } catch(e){}
  clearTimeout(_t); _t = setTimeout(distant, 1500);
}
async function distant(){
  try {
    if(typeof sb === 'undefined') return;
    const { data: u } = await sb.auth.getUser(); const id = u && u.user && u.user.id; if(!id) return;
    const { data } = await sb.from('user_settings').select('id,user_preferences').eq('user_id', id).maybeSingle();
    const prefs = Object.assign({}, (data && data.user_preferences) || {}, { couvertures: DATA, couv_modeles: MODELES });
    if(data) await sb.from('user_settings').update({ user_preferences: prefs }).eq('id', data.id);
    else await sb.from('user_settings').upsert({ user_id: id, user_preferences: prefs }, { onConflict: 'user_id' });
  } catch(e){ console.warn('couverture', e); }
}
let _chg = false;
async function chargerDistant(){
  if(_chg || typeof sb === 'undefined') return; _chg = true;
  try {
    const { data: u } = await sb.auth.getUser(); const id = u && u.user && u.user.id; if(!id){ _chg = false; return; }
    const { data } = await sb.from('user_settings').select('user_preferences').eq('user_id', id).maybeSingle();
    const rm = data && data.user_preferences && data.user_preferences.couv_modeles;
    if(rm && typeof rm === 'object'){ Object.keys(rm).forEach(k => { if(!MODELES[k]) MODELES[k] = rm[k]; }); try { localStorage.setItem('hz_couv_modeles', JSON.stringify(MODELES)); } catch(e){} }
    const r = data && data.user_preferences && data.user_preferences.couvertures;
    if(r && typeof r === 'object'){
      Object.keys(r).forEach(k => { if(!DATA[k] || (r[k].m || 0) > (DATA[k].m || 0)) DATA[k] = r[k]; });
      try { localStorage.setItem(CLE, JSON.stringify(DATA)); } catch(e){}
    }
  } catch(e){ _chg = false; }
}

// ---------- Données d'une séance ----------
const seance = id => (typeof shoots !== 'undefined' ? shoots : []).find(s => String(s.id) === String(id));
function feuille(id, creer){
  let f = DATA[id];
  if(!f && creer){ const s = seance(id); f = DATA[id] = Object.assign({ type: (s && s.type) || '', notes: '', m: Date.now() }, modele(s && s.type)); ecrire(); }
  return f;
}
const TICK = '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
function bilan(f){
  if(!f) return { fait: 0, total: 0 };
  let fait = 0, total = 0;
  (f.moments || []).forEach(m => (m.items || []).forEach(x => { total++; if(x.done) fait++; }));
  return { fait, total };
}
function touche(f){ f.m = Date.now(); ecrire(); }

// ---------- Affichage ----------
const CSS = '<style id="cvCss">'
  + '.cv-bar{height:6px;background:var(--border);border-radius:3px;margin:8px 0 12px}.cv-bar i{display:block;height:100%;background:var(--accent);border-radius:3px}'
  + '.cv-tabs{display:flex;background:var(--card2,var(--card));border-radius:12px;padding:4px;margin-bottom:12px}'
  + '.cv-tabs button{flex:1;width:auto;min-height:40px;border:0;border-radius:9px;background:transparent;color:var(--muted);font-weight:700;font-size:13px}'
  + '.cv-tabs button.on{background:var(--accent);color:var(--on-accent,#000)}'
  + '@property --p{syntax:"<number>";inherits:false;initial-value:0}'
  + '.dr-hero{position:relative;display:flex;align-items:center;gap:16px;padding:16px;margin:12px 0 8px;border-radius:22px;background:linear-gradient(135deg,var(--card2),var(--card));border:1px solid var(--border);overflow:hidden;--rc:#ff6b5a;transition:border-color .5s,box-shadow .5s}'
  + '.dr-hero.moitie{--rc:#f5a524}.dr-hero.presque{--rc:var(--accent)}.dr-hero.pret{--rc:#34c759;border-color:color-mix(in srgb,#34c759 55%,var(--border));box-shadow:0 0 0 1px color-mix(in srgb,#34c759 25%,transparent),0 10px 30px -12px #34c759}'
  + '.dr-ring{--p:0;position:relative;flex:none;width:88px;height:88px;border-radius:50%;display:grid;place-items:center;background:conic-gradient(var(--rc,var(--accent)) calc(var(--p)*1%),color-mix(in srgb,var(--muted) 25%,transparent) 0);transition:--p .8s cubic-bezier(.2,.8,.2,1)}'
  + '.dr-ring::before{content:"";position:absolute;inset:9px;border-radius:50%;background:var(--card2)}.dr-ring b{position:relative;font-size:20px;color:var(--text)}'
  + '.dr-ht{flex:1;min-width:0}.dr-ht b{display:block;font-size:18px;color:var(--text)}.dr-ht span{display:block;color:var(--muted);font-size:13.5px;margin-top:2px}'
  + '.dr-hero.boom{animation:drBoom .9s ease}@keyframes drBoom{0%{transform:scale(1)}30%{transform:scale(1.035)}60%{transform:scale(.99)}100%{transform:scale(1)}}'
  + '.dr-burst{position:absolute;left:58px;top:50%;width:0;height:0;pointer-events:none}.dr-burst i{position:absolute;left:0;top:0;width:9px;height:9px;margin:-4px;border-radius:50%;background:var(--c);animation:drDot .95s ease-out forwards}'
  + '@keyframes drDot{0%{transform:translate(0,0) scale(1);opacity:1}100%{transform:translate(var(--dx),var(--dy)) scale(.3);opacity:0}}'
  + '.cv-mom{background:none;border:0;padding:0;margin:20px 0 6px}'
  + '.cv-mh{display:flex;justify-content:space-between;align-items:center;gap:8px;margin:0 2px 6px;font-weight:700}'
  + '.cv-mh>div{font-size:15px;color:var(--text)}.cv-mh>input.cv-mn{font-size:15px;text-transform:none}'
  + '.cv-mh span{font-size:12px;color:var(--muted);font-weight:500}'
  + '.cv-gc{font-size:12px;font-weight:700;padding:2px 10px;border-radius:99px;background:var(--card2);border:1px solid var(--border);color:var(--text);transition:background .3s,color .3s}.cv-mom.ok .cv-gc{background:#34c759;border-color:#34c759;color:#06210d}'
  + '.cv-it,.cv-pers{position:relative;display:flex;align-items:center;gap:14px;min-height:62px;margin:8px 0;padding:10px 14px;border-radius:18px;background:var(--card2);border:1px solid var(--border);font-size:16.5px;font-weight:600;cursor:pointer;overflow:hidden;transition:background .35s,border-color .35s;-webkit-tap-highlight-color:transparent}'
  + '.cv-ck{width:34px;height:34px;border-radius:50%;border:2.5px solid color-mix(in srgb,var(--text) 35%,transparent);flex:none;position:relative;display:grid;place-items:center;transition:background .25s,border-color .25s,transform .25s}'
  + '.cv-ck svg{width:20px;height:20px;fill:none;stroke:#0d0f0c;stroke-width:3.2;stroke-linecap:round;stroke-linejoin:round;stroke-dasharray:26;stroke-dashoffset:26;transition:stroke-dashoffset .35s .08s ease}'
  + '.cv-ck.on{background:#34c759;border-color:#34c759}.cv-ck.on svg{stroke-dashoffset:0}'
  + '.cv-t{flex:0 1 auto;min-width:0;line-height:1.3;word-break:break-word;background:linear-gradient(currentColor,currentColor) no-repeat 0 58%/0 2px;transition:background-size .4s ease,color .3s}'
  + '.cv-it.d,.cv-pers.d{background:color-mix(in srgb,#34c759 14%,var(--card2));border-color:color-mix(in srgb,#34c759 45%,var(--border))}'
  + '.cv-it.d .cv-t{background-size:100% 2px;color:var(--muted);text-decoration:none}'
  + '.cv-it.pop .cv-ck,.cv-pers.pop .cv-ck{animation:drPop .5s cubic-bezier(.3,1.6,.5,1)}@keyframes drPop{0%{transform:scale(.7)}55%{transform:scale(1.28)}100%{transform:scale(1)}}'
  + '.cv-it.pop::before,.cv-pers.pop::before{content:"";position:absolute;left:31px;top:50%;width:14px;height:14px;margin:-7px;border-radius:50%;background:#34c759;opacity:.55;pointer-events:none;animation:drRip .65s ease-out forwards}@keyframes drRip{0%{transform:scale(0)}100%{transform:scale(34);opacity:0}}'
  + '.cv-tag{margin-left:auto;font-size:11px;color:var(--accent);border:1px solid var(--border);padding:2px 8px;border-radius:10px}'
  + '.cv-del{margin-left:auto;width:44px;min-height:44px;border:0;background:transparent;color:var(--red,#e0645c);font-size:20px;padding:0}'
  + '.cv-add{display:flex;gap:8px;margin-top:8px}.cv-add input{flex:1;min-width:0}.cv-add button{width:auto;min-height:44px;padding:0 14px;border-radius:10px;border:1px solid var(--border);background:transparent;color:inherit;font-weight:700}'
  + '.cv-nav{display:flex;gap:8px;margin-top:12px}.cv-nav button{flex:1;width:auto;min-height:48px;border-radius:12px;border:1px solid var(--border);background:transparent;color:inherit;font-weight:700;font-size:14px}'
  + '.cv-nav button.p{background:var(--accent);color:var(--on-accent,#000);border:0}'
  + '.cv-big{background:var(--card);border:1px solid var(--accent);border-radius:18px;padding:20px;margin:6px 0 12px;text-align:center}'
  + '.cv-big .k{font-size:12px;color:var(--muted);text-transform:uppercase;letter-spacing:.08em}.cv-big .n{font-size:24px;font-weight:800;margin:8px 0}'
  + '.cv-pp{display:flex;gap:8px;flex-wrap:wrap;margin:8px 0 12px}.cv-pp button{width:auto;min-height:40px;padding:0 12px;border-radius:20px;border:1px solid var(--border);background:var(--card2,var(--card));color:inherit;font-size:13px;font-weight:600}'
  + '.cv-pers b{font-size:14px;display:block}.cv-pers small{font-size:12px;color:var(--muted)}'
  + '#agCouv .iac-fill{display:none !important}#agCouv input[type=checkbox]{accent-color:var(--accent)}'
  + '</style>';

function entete(f, s){
  const c = s && typeof clients !== 'undefined' ? clients.find(x => String(x.id) === String(s.client_id)) : null;
  const d = s && s.date ? new Date(s.date).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }) : '';
  const b = bilan(f), p = b.total ? Math.round(100 * b.fait / b.total) : 0;
  return '<div style="font-size:12px;color:var(--accent);letter-spacing:.1em;text-transform:uppercase;font-weight:700;margin-bottom:4px">' + E((f.type || (s && s.type) || 'Séance')) + ' · Pour moi seul</div>'
    + '<h3 style="margin:0 0 2px">' + E(c ? c.name : 'Déroulé') + '</h3>'
    + '<div style="font-size:13px;color:var(--muted)">' + E(d) + (s && s.location ? ' · ' + E(s.location) : '') + '</div>'
    + '<div class="dr-hero ' + niveau(p) + '" id="drHero"><div class="dr-ring" style="--p:' + p + '"><b>' + p + ' %</b></div><div class="dr-ht"><b>' + b.fait + ' sur ' + b.total + ' faites</b><span>' + E(phrase(p, b)) + '</span></div></div>'
    + '<div class="cv-bar" style="display:none"><i style="width:' + p + '%"></i></div>';
}
function gTxt(m){ const t = (m.items || []).length, d = (m.items || []).filter(x => x.done).length; return d + '/' + t; }
function gOk(m){ const t = (m.items || []).length; return t && (m.items || []).every(x => x.done) ? ' ok' : ''; }
function niveau(p){ return p >= 100 ? 'pret' : p >= 70 ? 'presque' : p >= 35 ? 'moitie' : ''; }
function phrase(p, b){ return !b.total ? 'Ajoute des photos à faire' : p >= 100 ? 'Tout est fait. Bravo.' : p >= 70 ? 'Presque fini' : p >= 35 ? 'Tu avances bien' : b.fait ? 'C\'est parti' : 'Touche une ligne pour la cocher'; }
function ajoutLigne(cls, ph){
  return '<div class="cv-add"><input class="' + cls + '" placeholder="' + E(ph) + '"><button class="' + cls + '-ok">Ajouter</button></div>';
}
function blocModeles(){
  const k = Object.keys(MODELES);
  return '<div class="cv-mom"><div class="cv-mh"><div>Mes modèles</div><span>à réutiliser</span></div>'
    + '<div style="font-size:13px;color:var(--muted);margin-bottom:8px">Enregistre cette feuille pour la réutiliser. Si le nom du modèle est le même que le type de séance, il se met tout seul sur les nouvelles séances.</div>'
    + (k.length ? k.map(n => '<div class="cv-it" data-mod="' + E(n) + '" style="cursor:default"><span class="cv-t">' + E(n) + '</span><button class="cv-mod-use" style="margin-left:auto;width:auto;min-height:40px;padding:0 12px;border-radius:10px;border:1px solid var(--border);background:transparent;color:inherit;font-weight:700">Ajouter</button><button class="cv-del" data-act="delmod" aria-label="Supprimer ce modèle">×</button></div>').join('') : '')
    + '<div class="cv-add"><input class="cv-modn" placeholder="Nom du modèle (ex : Shooting humain extérieur)"><button class="cv-mod-save">Enregistrer</button></div></div>';
}
function vueMoments(f){
  const ms = f.moments || [];
  return '<button class="cv-vrac" style="width:100%;min-height:50px;border-radius:12px;border:1px dashed var(--accent);background:transparent;color:var(--accent);font-weight:700;font-size:14px;margin-bottom:10px">Tout vider en vrac : l\'app range pour moi</button><button class="cv-mat" style="width:100%;min-height:50px;border-radius:12px;border:1px solid var(--border);background:transparent;color:inherit;font-weight:700;font-size:14px;margin-bottom:10px">Matériel à emporter pour ce déroulé</button>' + ms.map(m => '<div class="cv-mom' + gOk(m) + '" data-m="' + m.id + '"><div class="cv-mh">'
      + (EDIT ? '<input class="cv-mn" value="' + E(m.nom) + '" style="flex:1;min-width:0"><input class="cv-mt" type="time" value="' + E(m.heure) + '" style="width:110px;flex:none"><button class="cv-del" data-act="delm" aria-label="Retirer ce moment">×</button>'
        : '<div>' + E(m.nom) + '</div><span>' + E([m.heure, m.lieu].filter(Boolean).join(' · ')) + '</span>' + (m.items && m.items.length ? '<em class="cv-gc" style="font-style:normal">' + gTxt(m) + '</em>' : ''))
      + '</div>'
      + (m.items || []).map(x => '<div class="cv-it ' + (x.done ? 'd' : '') + '" data-i="' + x.id + '"><div class="cv-ck ' + (x.done ? 'on' : '') + '">' + TICK + '</div><span class="cv-t">' + E(x.t) + '</span>'
        + (EDIT ? '<button class="cv-del" data-act="deli" aria-label="Retirer">×</button>' : (x.tag ? '<span class="cv-tag">' + E(x.tag) + '</span>' : '')) + '</div>').join('')
      + (EDIT ? ajoutLigne('cv-ni', 'Ajouter une photo à faire') : '') + '</div>').join('')
    + (EDIT ? '<div class="cv-add"><input class="cv-nm" placeholder="Nouveau moment (ex : Cocktail)"><button class="cv-nm-ok">Ajouter</button></div>' + blocModeles() : '');
}
function vuePersonnes(f){
  const ps = f.personnes || [];
  return (ps.length ? ps.map(p => '<div class="cv-pers" data-p="' + p.id + '"><div style="flex:1;min-width:0"><b>' + E(p.n) + '</b><small>' + E(p.lien) + '</small></div>'
      + (EDIT ? '<button class="cv-del" data-act="delp" aria-label="Retirer">×</button>' : '<div class="cv-ck ' + (p.done ? 'on' : '') + '">' + TICK + '</div>') + '</div>').join('')
    : '<div style="color:var(--muted);font-size:13px;margin-bottom:10px">Personne pour l\'instant. Ajoute ceux que tu ne dois pas oublier.</div>')
    + '<div class="cv-add" style="flex-wrap:wrap"><input class="cv-pn" placeholder="Nom (ex : Maman d\'Awa)"><input class="cv-pl" placeholder="Qui est-ce ? (ex : maman, témoin)" style="flex:1 1 100%"><button class="cv-pn-ok" style="flex:1 1 100%">Ajouter la personne</button></div>';
}
// Moodboard relié à la séance : ses images s'affichent dans l'onglet Poses
function tableauDe(s){
  const bs = (typeof MB !== 'undefined' && MB.boards) || []; if(!s) return null;
  return bs.find(x => x.title !== '__best__' && String(x.shoot_id) === String(s.id)) || bs.find(x => x.title !== '__best__' && x.client_id && String(x.client_id) === String(s.client_id)) || null;
}
function blocMood(f, s){
  if(typeof MB === 'undefined' || typeof mbLoad !== 'function') return '';
  if(!MB.loaded){ if(!MOODCH){ MOODCH = true; mbLoad().then(() => { MOODCH = false; if(document.getElementById('cvCorps') && ONG === 'poses') rendre(); }); } return '<div class="cv-moodb" style="color:var(--muted);font-size:13px;margin:6px 0 12px">Chargement du moodboard...</div>'; }
  const b = tableauDe(s);
  if(!b) return '<div class="cv-moodb" style="margin:6px 0 14px"><div style="font-size:13px;color:var(--muted);margin-bottom:8px">Aucun moodboard relié à cette séance.</div><button class="cv-mood-new" style="width:100%;min-height:48px;border-radius:12px;border:1px dashed var(--accent);background:transparent;color:var(--accent);font-weight:700;font-size:14px">Créer le moodboard de cette séance</button></div>';
  const im = MB.imgs.filter(x => x.board_id === b.id && !x.hidden), notes = im.filter(x => x.client_note);
  return '<div class="cv-moodb" style="margin:6px 0 14px"><div class="cv-mh"><div>Moodboard : ' + E(b.title || 'Sans titre') + '</div><span>' + im.length + ' image' + (im.length > 1 ? 's' : '') + '</span></div>'
    + (im.length ? '<div class="cv-mgrid" style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px">' + im.slice(0, 9).map(x => '<button class="cv-mimg" data-u="' + E(x.url) + '" style="padding:0;border:0;background:var(--card2);border-radius:12px;overflow:hidden;aspect-ratio:1;min-height:0"><img src="' + E(x.url) + '" alt="" loading="lazy" style="width:100%;height:100%;object-fit:cover;display:block"></button>').join('') + '</div>'
      : '<div style="font-size:13px;color:var(--muted);margin-bottom:6px">Le tableau est vide pour l\'instant.</div>')
    + '<div class="cv-nav"><button class="cv-mood-open" data-b="' + E(b.id) + '">Ouvrir le moodboard</button>' + (notes.length ? '<button class="cv-mood-notes">Notes en poses (' + notes.length + ')</button>' : '') + '</div></div>';
}
let MOODCH = false;
function vuePoses(f){
  const ps = f.poses || [];
  return blocMood(f, seance(ID)) + (ps.length ? ps.map(x => '<div class="cv-it ' + (x.done ? 'd' : '') + '" data-o="' + x.id + '"><div class="cv-ck ' + (x.done ? 'on' : '') + '">' + TICK + '</div><span class="cv-t">' + E(x.t) + '</span>' + (EDIT ? '<button class="cv-del" data-act="delo" aria-label="Retirer">×</button>' : '') + '</div>').join('')
    : '<div style="color:var(--muted);font-size:13px;margin-bottom:10px">Aucune idée pour l\'instant.</div>')
    + ajoutLigne('cv-no', 'Ajouter une pose ou une idée de shoot')
    + '<label style="display:block;margin:16px 0 6px;font-size:13px;color:var(--muted)">Notes pour moi (jamais envoyées)</label><textarea class="cv-notes" rows="4" placeholder="Ce que je dois me rappeler, mes inquiétudes, mes idées">' + E(f.notes || '') + '</textarea>';
}
// ---------- Formulaire en ligne (table couverture_partage, page couverture.html) ----------
function urlLien(row){ const base = typeof CLIENT_URL !== 'undefined' ? CLIENT_URL : location.origin; return base + '/couverture.html?t=' + encodeURIComponent(row.token); }
function infosPubliques(f, s){
  const o = clf(f), type = String(f.type || (s && s.type) || '').toLowerCase();
  const nom = type.indexOf('mariage') >= 0 ? 'Votre mariage' : type.indexOf('dot') >= 0 ? 'Votre dot' : 'Votre séance';
  const d = s && s.date ? new Date(s.date) : null;
  const h = d && !isNaN(d) && (d.getHours() || d.getMinutes()) ? ' à ' + d.getHours() + 'h' + (d.getMinutes() ? String(d.getMinutes()).padStart(2, '0') : '') : '';
  return { titre: nom, date: o.date && d && !isNaN(d) ? d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }) + h : '', lieu: o.lieu && s && s.location ? s.location : '',
    arrivee: o.arrivee || '', tenue: o.tenue || '', autres: o.autres || '', demNoms: !!o.demNoms, demGroupes: !!o.demGroupes, demIdees: !!o.demIdees, demImages: o.demImages !== false };
}
async function userId(){ try { const { data } = await sb.auth.getUser(); return data && data.user && data.user.id; } catch(e){ return null; } }
async function chargerLien(id){
  try {
    if(typeof sb === 'undefined') return;
    const { data } = await sb.from('couverture_partage').select('*').eq('shoot_id', String(id)).maybeSingle();
    if(String(ID) !== String(id)) return;
    LIEN = data || null; if(document.getElementById('cvCorps')) rendre();
  } catch(e){ console.warn('couverture lien', e); }
}
async function creerLien(){
  const f = feuille(ID), s = seance(ID); if(!f) return;
  try {
    const u = await userId(); if(!u){ if(typeof agToast === 'function') agToast('Connecte-toi pour créer le lien'); return; }
    const infos = infosPubliques(f, s);
    if(LIEN){ await sb.from('couverture_partage').update({ actif: true, infos, updated_at: new Date().toISOString() }).eq('id', LIEN.id); LIEN = Object.assign({}, LIEN, { actif: true, infos }); }
    else {
      const token = Array.from(crypto.getRandomValues(new Uint8Array(14))).map(x => x.toString(36).padStart(2, '0')).join('').slice(0, 24);
      const { data, error } = await sb.from('couverture_partage').insert({ user_id: u, shoot_id: String(ID), token, actif: true, infos }).select().maybeSingle();
      if(error || !data) throw (error || new Error('vide'));
      LIEN = data;
    }
    rendre();
  } catch(e){ console.warn('couverture creer', e); if(typeof agToast === 'function') agToast('Impossible de créer le lien. Réessaie.'); }
}
let _ti = null;
function majInfosLigne(){
  if(!LIEN) return; const f = feuille(ID), s = seance(ID), row = LIEN; if(!f) return;
  clearTimeout(_ti); _ti = setTimeout(async () => { try { const infos = infosPubliques(f, s); row.infos = infos; await sb.from('couverture_partage').update({ infos, updated_at: new Date().toISOString() }).eq('id', row.id); } catch(e){} }, 1200);
}
async function majLien(patch){
  if(!LIEN) return;
  try { await sb.from('couverture_partage').update(Object.assign({ updated_at: new Date().toISOString() }, patch)).eq('id', LIEN.id); LIEN = Object.assign({}, LIEN, patch); } catch(e){ if(typeof agToast === 'function') agToast('Échec. Réessaie.'); }
  rendre();
}
function ajouterPersonnes(f, l){
  let n = 0; l.forEach(x => { if(x.n && !f.personnes.some(p => p.n.toLowerCase() === x.n.toLowerCase())){ f.personnes.push(pe(x.n, x.lien || '')); n++; } });
  if(n) touche(f); return n;
}
function urlImage(path){
  try { if(typeof sb !== 'undefined') return sb.storage.from('moodboard').getPublicUrl(path).data.publicUrl; } catch(e){}
  return '';
}
async function versMood(f, s){
  const r = LIEN && LIEN.reponse, imgs = (r && r.images) || []; if(!imgs.length) return;
  try {
    const u = await userId(); if(!u) return;
    const boards = (typeof MB !== 'undefined' && MB.boards) || [];
    let b = boards.find(x => s && String(x.shoot_id) === String(s.id)) || boards.find(x => s && x.client_id && String(x.client_id) === String(s.client_id));
    if(!b && s){ const q = await sb.from('mood_boards').select('*').eq('shoot_id', s.id); b = ((q && q.data) || [])[0] || null; }
    if(!b){
      const c = clientDe(s), types = (typeof MB_TYPES !== 'undefined' ? MB_TYPES : []);
      const ins = { user_id: u, title: 'Idées de ' + (c ? c.name : 'mon client'), shoot_type: types.indexOf(s && s.type) >= 0 ? s.type : null, shoot_id: s && s.id, client_id: s && s.client_id };
      const { data, error } = await sb.from('mood_boards').insert(ins).select().maybeSingle();
      if(error || !data) throw (error || new Error('tableau'));
      b = data; if(typeof MB !== 'undefined' && MB.boards) MB.boards.unshift(b);
    }
    const dej = await sb.from('mood_images').select('path').eq('board_id', b.id);
    const deja = ((dej && dej.data) || []).map(x => x.path);
    const rows = imgs.filter(x => deja.indexOf(x.path) < 0).map((x, i) => ({ user_id: u, board_id: b.id, url: urlImage(x.path), path: x.path, from_client: true, client_note: x.note || null, client_name: r.nom || null, position: deja.length + i }));
    if(rows.length){ const { error } = await sb.from('mood_images').insert(rows); if(error) throw error; }
    if(typeof MB !== 'undefined' && MB.loaded && typeof mbLoad === 'function') mbLoad();
    if(typeof agToast === 'function') agToast(rows.length ? rows.length + ' photo' + (rows.length > 1 ? 's' : '') + ' dans le moodboard' : 'Déjà dans le moodboard');
  } catch(e){ console.warn('couverture mood', e); if(typeof agToast === 'function') agToast('Impossible pour le moment. Réessaie.'); }
}
function blocLien(f){
  const r = LIEN && LIEN.reponse;
  if(!LIEN) return '<div class="cv-mom"><div class="cv-mh"><div>Formulaire en ligne</div></div><div style="font-size:13px;color:var(--muted);margin:4px 0 10px">Un lien que ton client ouvre sur son téléphone : il y voit les infos ci-dessous et remplit ses noms, ses groupes et ses idées lui-même. Sa réponse arrive ici.</div><button class="cv-lien-new" style="width:100%;min-height:48px;border-radius:12px;border:0;background:var(--accent);color:var(--on-accent,#000);font-weight:700">Créer le lien du formulaire</button></div>';
  let h = '<div class="cv-mom"><div class="cv-mh"><div>Formulaire en ligne</div><span>' + (LIEN.actif ? 'Lien actif' : 'Lien coupé') + '</span></div>'
    + '<input class="cv-lien" readonly value="' + E(urlLien(LIEN)) + '" onclick="this.select()">'
    + '<div class="cv-nav" style="margin-top:8px">' + (LIEN.actif ? '<button class="cv-lien-copy">Copier le lien</button><button class="cv-lien-off">Couper le lien</button>' : '<button class="p cv-lien-on">Réactiver le lien</button>') + '</div></div>';
  if(r){
    const ps = r.personnes || [];
    h += '<div class="cv-mom' + (LIEN.lu === false ? '" style="border-color:var(--accent)' : '') + '"><div class="cv-mh"><div>Réponse de ' + E(r.nom || 'ton client') + '</div><span>' + (LIEN.lu === false ? 'Nouvelle' : 'Vue') + '</span></div>'
      + (ps.length ? ps.map(x => '<div class="cv-it" style="cursor:default"><span class="cv-t">' + E(x.n) + '</span><span class="cv-tag">' + E(x.lien) + '</span></div>').join('') : '<div style="font-size:13px;color:var(--muted)">Aucun nom donné.</div>')
      + (r.groupes ? '<div style="margin-top:8px;font-size:13px"><b>Groupes voulus</b><div style="white-space:pre-wrap;color:var(--muted)">' + E(r.groupes) + '</div></div>' : '')
      + ((r.images || []).length ? '<div style="margin-top:10px;font-size:13px"><b>Photos à reproduire</b></div>' + r.images.map(x => '<div style="display:flex;gap:10px;margin-top:8px;align-items:flex-start"><a href="' + E(urlImage(x.path)) + '" target="_blank" rel="noopener"><img src="' + E(urlImage(x.path)) + '" alt="" style="width:84px;height:84px;object-fit:cover;border-radius:10px;display:block"></a><div style="font-size:13px;color:var(--muted);white-space:pre-wrap">' + E(x.note || 'Sans commentaire') + '</div></div>').join('') : '')
      + (r.idees ? '<div style="margin-top:8px;font-size:13px"><b>Ses idées</b><div style="white-space:pre-wrap;color:var(--muted)">' + E(r.idees) + '</div></div>' : '')
      + '<div class="cv-nav" style="flex-wrap:wrap">' + (ps.length ? '<button class="p cv-rf-pers" style="flex:1 1 100%">Ajouter les personnes à ma liste</button>' : '')
      + ((r.images || []).length ? '<button class="cv-rf-mood" style="flex:1 1 100%">Mettre les photos dans le moodboard</button>' : '')
      + ((r.groupes || r.idees) ? '<button class="cv-rf-notes" style="flex:1 1 100%">Mettre groupes et idées dans mes notes</button>' : '')
      + (LIEN.lu === false ? '<button class="cv-rf-vu" style="flex:1 1 100%">Marquer comme vue</button>' : '') + '</div></div>';
  }
  return h;
}

// ---------- Partie pour le client (message à envoyer, jamais de prix ni de notes) ----------
const CL0 = { date: true, lieu: true, arrivee: '', tenue: '', autres: '', demNoms: true, demGroupes: true, demIdees: false, demImages: true };
function clf(f){ f.cl = Object.assign({}, CL0, f.cl || {}); return f.cl; }
function clientDe(s){ return s && typeof clients !== 'undefined' ? clients.find(x => String(x.id) === String(s.client_id)) : null; }
function prenom(c){ try { if(typeof window.hzPrenom === 'function' && c && c.name) return window.hzPrenom(c); } catch(e){} return c && c.name ? String(c.name).split(' ')[0] : ''; }
function message(f, s){
  const o = clf(f), c = clientDe(s), type = String(f.type || (s && s.type) || '').toLowerCase();
  const nom = type.indexOf('mariage') >= 0 ? 'votre mariage' : type.indexOf('dot') >= 0 ? 'votre dot' : 'votre séance';
  const l = ['Bonjour' + (c ? ' ' + prenom(c) : '') + ", c'est Henzo Studio.", 'Voici l\'essentiel pour ' + nom + ' :'];
  const d = s && s.date ? new Date(s.date) : null;
  if(o.date && d && !isNaN(d)){ const h = d.getHours() || d.getMinutes() ? ' à ' + d.getHours() + 'h' + (d.getMinutes() ? String(d.getMinutes()).padStart(2, '0') : '') : ''; l.push('- Date : ' + d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }) + h); }
  if(o.lieu && s && s.location) l.push('- Lieu : ' + s.location);
  if(o.arrivee) l.push('- Heure d\'arrivée : ' + o.arrivee);
  if(o.tenue) l.push('- Tenue et consignes : ' + o.tenue);
  if(o.autres) l.push(o.autres);
  const q = [];
  if(LIEN && LIEN.actif){ l.push('', 'Pour bien préparer la couverture, merci de remplir ce petit formulaire (2 minutes) : ' + urlLien(LIEN)); l.push('', 'Merci !'); return l.join('\n'); }
  if(o.demNoms) q.push('Les noms des personnes importantes à photographier, et qui ils sont pour vous (par exemple : maman, témoin, grand-père).');
  if(o.demGroupes) q.push('Les photos de groupe que vous voulez (famille, amis, collègues...).');
  if(o.demIdees) q.push('Vos idées.');
  if(o.demImages !== false) q.push('Des photos de poses ou de style que vous aimeriez reproduire.');
  if(q.length){ l.push('', 'Pour bien préparer la couverture, pouvez-vous m\'envoyer :'); q.forEach((x, i) => l.push((i + 1) + '. ' + x)); }
  l.push('', 'Merci !');
  return l.join('\n');
}
function vueClient(f, s){
  const o = clf(f), c = clientDe(s);
  const ck = (k, t) => '<label style="display:flex;align-items:center;gap:10px;min-height:44px;font-size:14px"><input type="checkbox" class="cv-cf" data-k="' + k + '"' + (o[k] ? ' checked' : '') + ' style="width:22px;height:22px;flex:none;margin:0">' + t + '</label>';
  const tx = (k, t, ph) => '<label style="display:block;font-size:13px;color:var(--muted);margin:10px 0 4px">' + t + '</label><input class="cv-cf" data-k="' + k + '" value="' + E(o[k]) + '" placeholder="' + E(ph) + '">';
  return blocLien(f) + '<div style="font-size:13px;color:var(--muted);margin:14px 0 8px">Ce que tu envoies' + (c ? ' à ' + E(c.name) : '') + '. Rien de ta partie privée n\'est dedans : ni prix, ni notes.</div>'
    + ck('date', 'Date et heure') + ck('lieu', 'Lieu')
    + tx('arrivee', 'Heure d\'arrivée (facultatif)', 'Ex : 8h30') + tx('tenue', 'Tenue et consignes (facultatif)', 'Ex : tenue claire, être prêts à 9h') + tx('autres', 'Autre ligne (facultatif)', 'Ex : prévoir 15 minutes de photos de couple')
    + '<div style="font-size:13px;color:var(--muted);margin:12px 0 2px">Ce que je lui demande</div>'
    + ck('demNoms', 'Les noms des personnes importantes') + ck('demGroupes', 'Les photos de groupe voulues') + ck('demIdees', 'Ses idées écrites') + ck('demImages', 'Des photos de poses ou de style à reproduire')
    + '<label style="display:block;font-size:13px;color:var(--muted);margin:12px 0 4px">Message (tu peux le modifier avant d\'envoyer)</label><textarea class="cv-msg" rows="9">' + E(message(f, s)) + '</textarea>'
    + '<div class="cv-nav"><button class="cv-copy">Copier</button><button class="p cv-wa">Envoyer sur WhatsApp</button></div>'
    + '<label style="display:block;font-size:13px;color:var(--muted);margin:18px 0 4px">Sa réponse : colle ici sa liste de noms (une personne par ligne)</label><textarea class="cv-rep" rows="4" placeholder="Ex :\nMaman d\'Awa - famille\nYao - témoin"></textarea>'
    + '<button class="cv-rep-ok" style="width:100%;min-height:48px;margin-top:8px;border-radius:12px;border:1px solid var(--border);background:transparent;color:inherit;font-weight:700">Ajouter ces personnes à ma liste</button>';
}
function lirePersonnes(txt){
  return String(txt || '').split(/\r?\n/).map(l => l.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, '').trim()).filter(Boolean).map(l => {
    const m = l.match(/^(.+?)\s*(?:\s-\s|\s–\s|,|:|\()\s*(.*?)\)?$/); return m ? { n: m[1].trim(), lien: m[2].trim() } : { n: l, lien: '' };
  }).filter(x => x.n);
}
function numWa(t){ const c = String(t || '').replace(/\D/g, ''); if(!c) return ''; return (c.startsWith('225') || c.length >= 11) ? c : '225' + c; }

function rendre(){
  const f = feuille(ID); if(!f) return;
  const s = seance(ID), el = document.getElementById('cvCorps'); if(!el) return;
  const corps = ONG === 'personnes' ? vuePersonnes(f) : ONG === 'poses' ? vuePoses(f) : ONG === 'client' ? vueClient(f, s) : vueMoments(f);
  el.innerHTML = entete(f, s)
    + '<div class="cv-tabs">' + [['moments', 'Moments'], ['personnes', 'Personnes'], ['poses', 'Poses'], ['client', 'Client']].map(a => '<button data-o="' + a[0] + '" class="' + (ONG === a[0] ? 'on' : '') + '">' + a[1] + (a[0] === 'client' && LIEN && LIEN.lu === false ? ' <i style="display:inline-block;width:8px;height:8px;border-radius:50%;background:var(--accent);vertical-align:middle"></i>' : '') + '</button>').join('') + '</div>'
    + corps
    + (ONG === 'client' ? '' : '<div class="cv-nav"><button class="cv-edit">' + (EDIT ? 'Terminé' : 'Modifier') + '</button><button class="p cv-jour">Mode Jour J</button></div><button class="cv-exp" style="width:100%;min-height:50px;margin-top:8px;border-radius:12px;border:1px solid var(--accent);background:transparent;color:var(--accent);font-weight:700;font-size:14px">Envoyer ou enregistrer (image, PDF)</button>');
}

// ---------- Mode Jour J ----------
function suivantes(f){
  const l = [];
  (f.moments || []).forEach(m => (m.items || []).forEach(x => { if(!x.done) l.push({ m, x }); }));
  const a = l.filter(e => SKIP.indexOf(e.x.id) < 0), b = l.filter(e => SKIP.indexOf(e.x.id) >= 0);
  return a.concat(b);
}
function rendreJour(){
  const f = feuille(ID); if(!f) return;
  const s = seance(ID), el = document.getElementById('cvCorps'); if(!el) return;
  const l = suivantes(f), b = bilan(f), p = b.total ? Math.round(100 * b.fait / b.total) : 0;
  const cur = l[0];
  const pers = (f.personnes || []).filter(x => !x.done);
  let h = '<div style="font-size:12px;color:var(--accent);letter-spacing:.1em;text-transform:uppercase;font-weight:700;margin-bottom:4px">Jour J · ' + E(f.type || (s && s.type) || 'Séance') + '</div>';
  if(!cur){
    h += '<h3 style="margin:0 0 6px">Tout est fait</h3><div style="color:var(--muted);font-size:14px;margin-bottom:12px">Toutes les photos prévues sont cochées. Vérifie la liste des personnes avant de partir.</div>';
  } else {
    h += '<h3 style="margin:0 0 2px">' + E(cur.m.nom) + '</h3><div style="font-size:13px;color:var(--muted)">' + E([cur.m.heure, cur.m.lieu].filter(Boolean).join(' · ')) + ' ' + (b.fait + 1) + ' sur ' + b.total + '</div>'
      + '<div class="cv-bar"><i style="width:' + p + '%"></i></div>'
      + '<div class="cv-big"><div class="k">À faire maintenant</div><div class="n">' + E(cur.x.t) + '</div>' + (cur.x.tag ? '<div style="color:var(--accent);font-size:14px">' + E(cur.x.tag) + '</div>' : '') + '</div>';
  }
  if(pers.length) h += '<div style="font-size:12px;color:var(--muted)">Personnes à ne pas rater (touche pour cocher)</div><div class="cv-pp">' + pers.slice(0, 10).map(x => '<button data-p="' + x.id + '">' + E(x.n) + '</button>').join('') + '</div>';
  if(l.length > 1) h += '<div style="font-size:12px;color:var(--muted);margin-bottom:6px">Ensuite</div>' + l.slice(1, 3).map(e => '<div class="cv-mom" style="padding:10px 12px;margin-bottom:6px">' + E(e.x.t) + '</div>').join('');
  h += '<div class="cv-nav">' + (cur ? '<button class="cv-skip">Passer</button><button class="p cv-fait">Fait, suivante</button>' : '') + '<button class="cv-tout' + (cur ? '' : ' p') + '">Voir toute la journée</button></div>';
  el.innerHTML = h;
}

// ---------- Envoyer / enregistrer (image ou PDF, pour quelqu'un qui n'a pas de compte) ----------
const EXP = { personnes: true, poses: true, tags: true, heures: true };
function docPublic(f, s, o){
  const c = s && typeof clients !== 'undefined' ? clients.find(x => String(x.id) === String(s.client_id)) : null;
  const d = s && s.date ? new Date(s.date) : null;
  const jour = d && !isNaN(d) ? d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : '';
  const blocs = (f.moments || []).map(m => ({
    titre: m.nom || 'Moment', sous: o.heures ? [m.heure, m.lieu].filter(Boolean).join(' · ') : '',
    lignes: (m.items || []).map(x => ({ t: x.t, tag: o.tags ? (x.tag || '') : '' }))
  })).filter(b => b.lignes.length || b.sous);
  if(o.personnes && (f.personnes || []).length) blocs.push({ titre: 'Personnes à ne pas oublier', sous: '', lignes: f.personnes.map(p => ({ t: p.n, tag: p.lien || '' })) });
  if(o.poses && (f.poses || []).length) blocs.push({ titre: 'Poses et idées', sous: '', lignes: f.poses.map(x => ({ t: x.t, tag: '' })) });
  return { type: f.type || (s && s.type) || 'Séance', titre: 'Déroulé' + (c ? ' · ' + c.name : ''), date: jour + (s && s.location ? ' · ' + s.location : ''), blocs, pied: 'Déroulé préparé avec Henzo Studio' };
}
function nomFichier(dp){ return ('Deroule-' + dp.titre.replace(/^Déroulé\s*·?\s*/, '')).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'Deroule'; }
function coupe(ctx, txt, w){
  const mots = String(txt).split(/\s+/), l = []; let cur = '';
  mots.forEach(m => { const t = cur ? cur + ' ' + m : m; if(cur && ctx.measureText(t).width > w){ l.push(cur); cur = m; } else cur = t; });
  if(cur) l.push(cur); return l.length ? l : [''];
}
// Image haute qualité : 1080 de large, dessinée en x2 (2160 px). Hauteur selon le contenu.
function dessiner(dp, echelle){
  const W = 1080, P = 64, F = '-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif', OR = '#b8893a', ENC = '#16181a', GR = '#6b7075';
  const mk = h => { const cv = document.createElement('canvas'); cv.width = W * echelle; cv.height = Math.ceil(h * echelle); const x = cv.getContext('2d'); x.scale(echelle, echelle); return { cv, x }; };
  const passe = (x, dessine) => {
    let y = P;
    const T = (txt, taille, poids, coul, maj) => { x.font = poids + ' ' + taille + 'px ' + F; x.fillStyle = coul; x.textBaseline = 'alphabetic'; if(dessine) x.fillText(maj ? txt.toUpperCase() : txt, P, y); };
    x.font = '700 22px ' + F; y += 22; T(dp.type, 22, 700, OR, true);
    y += 54; x.font = '800 52px ' + F; coupe(x, dp.titre, W - 2 * P).forEach(l => { T(l, 52, 800, ENC); y += 60; });
    if(dp.date){ y += 2; x.font = '400 26px ' + F; coupe(x, dp.date, W - 2 * P).forEach(l => { T(l, 26, 400, GR); y += 34; }); }
    y += 18; if(dessine){ x.fillStyle = OR; x.fillRect(P, y, 90, 5); } y += 34;
    dp.blocs.forEach(b => {
      y += 50; x.font = '800 30px ' + F; T(b.titre, 30, 800, ENC); y += 10;
      if(b.sous){ y += 30; T(b.sous, 24, 500, OR); }
      y += 14;
      b.lignes.forEach(l => {
        x.font = '500 28px ' + F; const lg = coupe(x, l.t, W - 2 * P - 150 - (l.tag ? 220 : 0)), h = Math.max(56, lg.length * 36 + 20);
        if(dessine){ x.strokeStyle = '#c9ccd0'; x.lineWidth = 2.5; const r = 9; x.beginPath(); x.roundRect ? x.roundRect(P + 4, y + (h - 34) / 2, 34, 34, r) : x.rect(P + 4, y + (h - 34) / 2, 34, 34); x.stroke();
          x.font = '500 28px ' + F; x.fillStyle = ENC; lg.forEach((t, i) => x.fillText(t, P + 62, y + (h - lg.length * 36) / 2 + 28 + i * 36));
          if(l.tag){ x.font = '600 21px ' + F; const tw = x.measureText(l.tag).width, tx = W - P - tw - 22, ty = y + h / 2; x.fillStyle = '#f3ece0'; x.beginPath(); x.roundRect ? x.roundRect(tx, ty - 20, tw + 22, 40, 20) : x.rect(tx, ty - 20, tw + 22, 40); x.fill(); x.fillStyle = OR; x.fillText(l.tag, tx + 11, ty + 8); }
          x.strokeStyle = '#ececee'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(P, y + h); x.lineTo(W - P, y + h); x.stroke(); }
        y += h;
      });
    });
    y += 46; if(dessine){ x.font = '500 22px ' + F; x.fillStyle = GR; x.textAlign = 'center'; x.fillText(dp.pied, W / 2, y); x.textAlign = 'left'; } y += P - 10;
    return y;
  };
  const m = mk(100), H = passe(m.x, false), r = mk(H);
  r.x.fillStyle = '#ffffff'; r.x.fillRect(0, 0, W, H); passe(r.x, true);
  return r.cv;
}
function creerPdf(dp){
  const lib = window.jspdf && window.jspdf.jsPDF;
  if(!lib) throw new Error("Le module PDF n'est pas chargé. Vérifie ta connexion puis recharge l'application.");
  const T = typeof pdfTexte === 'function' ? pdfTexte : (x => String(x || '').replace(/[’]/g, "'").replace(/[–—]/g, '-').replace(/[^\n\t -~¡-ÿ]/g, ''));
  const doc = new lib({ unit: 'mm', format: 'a4' }), W = 210, H = 297, M = 18; let y = M;
  const saut = h => { if(y + h > H - 16){ doc.addPage(); y = M; } };
  doc.setTextColor(184, 137, 58); doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.text(T(dp.type).toUpperCase(), M, y + 3); y += 11;
  doc.setTextColor(22, 24, 26); doc.setFontSize(22); doc.splitTextToSize(T(dp.titre), W - 2 * M).forEach(l => { doc.text(l, M, y); y += 9; });
  if(dp.date){ doc.setFont('helvetica', 'normal'); doc.setFontSize(11); doc.setTextColor(107, 112, 117); doc.splitTextToSize(T(dp.date), W - 2 * M).forEach(l => { doc.text(l, M, y); y += 5.5; }); }
  y += 2; doc.setFillColor(184, 137, 58); doc.rect(M, y, 24, 1.2, 'F'); y += 9;
  dp.blocs.forEach(b => {
    saut(24); y += 3; doc.setFont('helvetica', 'bold'); doc.setFontSize(13); doc.setTextColor(22, 24, 26); doc.text(T(b.titre), M, y); y += 5.5;
    if(b.sous){ doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.setTextColor(184, 137, 58); doc.text(T(b.sous), M, y); y += 5; }
    y += 1;
    b.lignes.forEach(l => {
      doc.setFont('helvetica', 'normal'); doc.setFontSize(11);
      const lg = doc.splitTextToSize(T(l.t), W - 2 * M - 14 - (l.tag ? 40 : 0)), h = Math.max(8, lg.length * 5 + 3.5);
      saut(h);
      doc.setDrawColor(190, 193, 197); doc.setLineWidth(0.4); doc.roundedRect(M + 0.5, y + (h - 4.6) / 2, 4.6, 4.6, 1, 1);
      doc.setTextColor(22, 24, 26); lg.forEach((t, i) => doc.text(t, M + 9, y + (h - lg.length * 5) / 2 + 3.7 + i * 5));
      if(l.tag){ doc.setFontSize(9); doc.setTextColor(184, 137, 58); doc.text(T(l.tag), W - M, y + h / 2 + 1.2, { align: 'right' }); }
      doc.setDrawColor(236, 236, 238); doc.setLineWidth(0.2); doc.line(M, y + h, W - M, y + h); y += h;
    });
  });
  const n = doc.getNumberOfPages();
  for(let i = 1; i <= n; i++){ doc.setPage(i); doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor(140, 144, 148); doc.text(T(dp.pied) + (n > 1 ? '  -  page ' + i + '/' + n : ''), W / 2, H - 9, { align: 'center' }); }
  return doc;
}
function blobDe(cv){ return new Promise((ok, ko) => cv.toBlob(b => b ? ok(b) : ko(new Error('Image impossible')), 'image/png')); }
async function sortir(type, action){
  const f = feuille(ID), s = seance(ID); if(!f) return;
  const dp = docPublic(f, s, EXP), nom = nomFichier(dp);
  try {
    let blob, fichier, mime;
    if(type === 'pdf'){ blob = creerPdf(dp).output('blob'); fichier = nom + '.pdf'; mime = 'application/pdf'; }
    else { blob = await blobDe(dessiner(dp, 2)); fichier = nom + '.png'; mime = 'image/png'; }
    const file = new File([blob], fichier, { type: mime });
    if(action === 'partager' && navigator.canShare && navigator.canShare({ files: [file] })){ await navigator.share({ files: [file], title: dp.titre, text: dp.titre }); return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = fichier; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    if(typeof agToast === 'function') agToast(type === 'pdf' ? 'PDF enregistré' : 'Image enregistrée');
  } catch(e){ if(e && e.name === 'AbortError') return; console.warn('couverture export', e); if(typeof agToast === 'function') agToast('Impossible : ' + (e && e.message ? e.message : 'réessaie')); }
}
function exportOuvrir(){
  const f = feuille(ID); if(!f) return;
  const ck = (k, t) => '<label style="display:flex;align-items:center;gap:10px;min-height:44px;font-size:15px"><input type="checkbox" class="dr-opt" data-k="' + k + '" ' + (EXP[k] ? 'checked' : '') + ' style="width:22px;height:22px;flex:none;accent-color:var(--accent)">' + t + '</label>';
  const bt = (t, a, ty, p) => '<button class="dr-go" data-a="' + a + '" data-t="' + ty + '" style="width:100%;min-height:52px;border-radius:14px;border:' + (p ? '0' : '1px solid var(--border)') + ';background:' + (p ? 'var(--accent)' : 'transparent') + ';color:' + (p ? 'var(--on-accent,#000)' : 'inherit') + ';font-weight:700;font-size:15px;margin-top:8px">' + t + '</button>';
  const h = '<div id="agDerExp">' + CSS_EXP + '<h3 style="margin:0 0 4px">Envoyer ce déroulé</h3>'
    + '<div style="font-size:13px;color:var(--muted);margin-bottom:10px">Une feuille propre, sans coches ni notes privées. La personne n\'a pas besoin de compte.</div>'
    + ck('heures', 'Heures et lieux') + ck('tags', 'Petites étiquettes sur les lignes') + ck('personnes', 'Liste des personnes') + ck('poses', 'Poses et idées')
    + bt('Envoyer en image', 'partager', 'png', true) + bt('Envoyer en PDF', 'partager', 'pdf', true)
    + bt('Enregistrer l\'image (haute qualité)', 'enregistrer', 'png', false) + bt('Enregistrer le PDF', 'enregistrer', 'pdf', false) + '</div>';
  if(typeof agSheet === 'function') agSheet('agDerExp', h);
  const el = document.getElementById('agDerExp'); if(!el) return;
  el.addEventListener('change', ev => { const c = ev.target.closest('.dr-opt'); if(c) EXP[c.dataset.k] = c.checked; });
  el.addEventListener('click', ev => { const b = ev.target.closest('.dr-go'); if(b) sortir(b.dataset.t, b.dataset.a); });
}
const CSS_EXP = '';
// ---------- Actions ----------
function cible(ev){ return ev.target.closest('button,.cv-it,.cv-pers,input,textarea'); }
function actions(ev){
  const f = feuille(ID); if(!f) return;
  const t = ev.target;
  const bt = t.closest('button'); const cl = bt ? bt.classList : null;
  if(bt && bt.dataset.o && bt.parentNode.classList.contains('cv-tabs')){ ONG = bt.dataset.o; return rendre(); }
  if(cl && cl.contains('cv-mod-save')){
    const n = document.querySelector('#agCouv .cv-modn').value.trim(); if(!n){ if(typeof agToast === 'function') agToast('Donne un nom au modèle'); return; }
    MODELES[n] = copieModele(f); ecrireModeles(); if(typeof agToast === 'function') agToast('Modèle « ' + n + ' » enregistré'); return rendre();
  }
  if(cl && cl.contains('cv-mod-use')){
    const n = bt.closest('.cv-it').dataset.mod, m = MODELES[n]; if(!m) return;
    const c = copieModele(m); let a = 0;
    c.moments.forEach(x => { const ex = f.moments.find(y => y.nom.toLowerCase() === x.nom.toLowerCase()); if(ex){ x.items.forEach(i => { if(!ex.items.some(z => z.t.toLowerCase() === i.t.toLowerCase())){ ex.items.push(i); a++; } }); } else { f.moments.push(x); a += x.items.length || 1; } });
    c.personnes.forEach(x => { if(!f.personnes.some(y => y.n.toLowerCase() === x.n.toLowerCase())){ f.personnes.push(x); a++; } });
    c.poses.forEach(x => { if(!f.poses.some(y => y.t.toLowerCase() === x.t.toLowerCase())){ f.poses.push(x); a++; } });
    touche(f); if(typeof agToast === 'function') agToast(a ? 'Modèle ajouté (rien n\'est effacé)' : 'Déjà tout dans la feuille'); return rendre();
  }
  if(bt && bt.dataset.act === 'delmod'){ delete MODELES[bt.closest('.cv-it').dataset.mod]; ecrireModeles(); return rendre(); }
  if(cl && cl.contains('cv-lien-new')){ creerLien(); return; }
  if(cl && cl.contains('cv-lien-copy')){ try { navigator.clipboard.writeText(urlLien(LIEN)); } catch(e){} if(typeof agToast === 'function') agToast('Lien copié'); return; }
  if(cl && cl.contains('cv-lien-off')){ majLien({ actif: false }); return; }
  if(cl && cl.contains('cv-lien-on')){ majLien({ actif: true }); return; }
  if(cl && cl.contains('cv-rf-vu')){ majLien({ lu: true }); return; }
  if(cl && cl.contains('cv-rf-pers')){ const n = ajouterPersonnes(f, (LIEN.reponse.personnes || []).map(x => ({ n: x.n, lien: x.lien }))); if(typeof agToast === 'function') agToast(n ? n + ' personne' + (n > 1 ? 's' : '') + ' ajoutée' + (n > 1 ? 's' : '') : 'Déjà dans ta liste'); if(n){ ONG = 'personnes'; rendre(); } return; }
  if(cl && cl.contains('cv-rf-mood')){ versMood(f, seance(ID)); return; }
  if(cl && cl.contains('cv-rf-notes')){ const r = LIEN.reponse || {}; f.notes = (f.notes ? f.notes + '\n\n' : '') + 'Réponse de ' + (r.nom || 'mon client') + (r.groupes ? '\nGroupes : ' + r.groupes : '') + (r.idees ? '\nIdées : ' + r.idees : ''); touche(f); if(typeof agToast === 'function') agToast('Ajouté à tes notes'); return; }
  if(cl && cl.contains('cv-copy')){ const v = document.querySelector('#agCouv .cv-msg').value; try { navigator.clipboard.writeText(v); } catch(e){} if(typeof agToast === 'function') agToast('Message copié'); return; }
  if(cl && cl.contains('cv-wa')){ const v = document.querySelector('#agCouv .cv-msg').value, c = clientDe(seance(ID)), n = numWa(c && c.phone); window.open('https://wa.me/' + n + '?text=' + encodeURIComponent(v), '_blank'); if(!n && typeof agToast === 'function') agToast('Pas de numéro : choisis le contact dans WhatsApp'); return; }
  if(cl && cl.contains('cv-rep-ok')){
    const l = lirePersonnes(document.querySelector('#agCouv .cv-rep').value); let n = 0;
    l.forEach(x => { if(!f.personnes.some(p => p.n.toLowerCase() === x.n.toLowerCase())){ f.personnes.push(pe(x.n, x.lien)); n++; } });
    if(n){ touche(f); ONG = 'personnes'; rendre(); }
    if(typeof agToast === 'function') agToast(n ? n + ' personne' + (n > 1 ? 's' : '') + ' ajoutée' + (n > 1 ? 's' : '') : 'Rien de nouveau à ajouter');
    return;
  }
  if(cl && cl.contains('cv-vrac')){ return vrac(f); }
  if(cl && cl.contains('cv-mat')){ return materielOuvrir(f); }
  if(cl && cl.contains('cv-exp')){ return exportOuvrir(); }
  if(cl && cl.contains('cv-mood-open')){ const id = bt.dataset.b; agCloseSheet('agCouv'); if(typeof agGoTab === 'function') agGoTab('mood'); setTimeout(() => { if(typeof mbOpen === 'function') mbOpen(isNaN(Number(id)) ? id : (MB.boards.find(x => String(x.id) === id) || {}).id); }, 250); return; }
  if(cl && cl.contains('cv-mood-new')){ const sh = seance(ID); agCloseSheet('agCouv'); if(typeof agGoTab === 'function') agGoTab('mood'); setTimeout(() => { if(typeof mbNewBoard === 'function') mbNewBoard({ shoot_id: sh && sh.id }); }, 250); return; }
  if(cl && cl.contains('cv-mood-notes')){ const b = tableauDe(seance(ID)); let n = 0; (b ? MB.imgs.filter(x => x.board_id === b.id && !x.hidden && x.client_note) : []).forEach(x => { const t = String(x.client_note).trim(); if(t && !f.poses.some(p => p.t.toLowerCase() === t.toLowerCase())){ f.poses.push(it(t)); n++; } }); if(n) touche(f); if(typeof agToast === 'function') agToast(n ? n + ' note' + (n > 1 ? 's' : '') + ' ajoutée' + (n > 1 ? 's' : '') + ' aux poses' : 'Déjà dans les poses'); return rendre(); }
  if(cl && cl.contains('cv-mimg')){ const u = bt.dataset.u; const w = document.createElement('div'); w.style.cssText = 'position:fixed;inset:0;z-index:99999;background:rgba(0,0,0,.92);display:flex;align-items:center;justify-content:center;padding:12px'; w.innerHTML = '<img src="' + E(u) + '" alt="" style="max-width:100%;max-height:100%;border-radius:12px">'; w.onclick = () => w.remove(); document.body.appendChild(w); return; }
  if(cl && cl.contains('cv-edit')){ EDIT = !EDIT; return rendre(); }
  if(cl && cl.contains('cv-jour')){ SKIP = []; return rendreJour(); }
  if(cl && cl.contains('cv-tout')){ return rendre(); }
  if(cl && cl.contains('cv-skip')){ const c = suivantes(f)[0]; if(c) SKIP.push(c.x.id); return rendreJour(); }
  if(cl && cl.contains('cv-fait')){ const c = suivantes(f)[0]; if(c){ c.x.done = true; touche(f); } return rendreJour(); }
  if(bt && bt.dataset.p && bt.parentNode.classList.contains('cv-pp')){ const p = f.personnes.find(x => x.id === bt.dataset.p); if(p){ p.done = true; touche(f); } return rendreJour(); }
  // ajouter
  if(cl && cl.contains('cv-ni-ok')){ const m = f.moments.find(x => x.id === bt.closest('.cv-mom').dataset.m), v = bt.previousElementSibling.value.trim(); if(m && v){ m.items.push(it(v)); touche(f); rendre(); } return; }
  if(cl && cl.contains('cv-nm-ok')){ const v = bt.previousElementSibling.value.trim(); if(v){ f.moments.push(mo(v, '', [])); touche(f); rendre(); } return; }
  if(cl && cl.contains('cv-pn-ok')){ const w = bt.parentNode, n = w.querySelector('.cv-pn').value.trim(); if(n){ f.personnes.push(pe(n, w.querySelector('.cv-pl').value.trim())); touche(f); rendre(); } return; }
  if(cl && cl.contains('cv-no-ok')){ const v = bt.previousElementSibling.value.trim(); if(v){ f.poses.push(it(v)); touche(f); rendre(); } return; }
  // retirer
  if(bt && bt.dataset.act){
    const a = bt.dataset.act;
    if(a === 'delm') f.moments = f.moments.filter(x => x.id !== bt.closest('.cv-mom').dataset.m);
    if(a === 'deli'){ const m = f.moments.find(x => x.id === bt.closest('.cv-mom').dataset.m); if(m) m.items = m.items.filter(x => x.id !== bt.closest('.cv-it').dataset.i); }
    if(a === 'delp') f.personnes = f.personnes.filter(x => x.id !== bt.closest('.cv-pers').dataset.p);
    if(a === 'delo') f.poses = f.poses.filter(x => x.id !== bt.closest('.cv-it').dataset.o);
    touche(f); return rendre();
  }
  if(t.closest('input,textarea,button')) return;
  // cocher
  const li = t.closest('.cv-it');
  if(li){
    if(li.dataset.i){ const m = f.moments.find(x => x.id === li.closest('.cv-mom').dataset.m), x = m && m.items.find(y => y.id === li.dataset.i); if(x){ x.done = !x.done; touche(f); bascule(li, x.done, f); } }
    else if(li.dataset.o){ const x = f.poses.find(y => y.id === li.dataset.o); if(x){ x.done = !x.done; touche(f); bascule(li, x.done, f); } }
    return;
  }
  const lp = t.closest('.cv-pers');
  if(lp && !EDIT){ const p = f.personnes.find(x => x.id === lp.dataset.p); if(p){ p.done = !p.done; touche(f); bascule(lp, p.done, f); } }
}
// Coche en place (sans tout redessiner) : même animation que la checklist de préparation
function bascule(li, fait, f){
  li.classList.toggle('d', fait);
  const ck = li.querySelector('.cv-ck'); if(ck) ck.classList.toggle('on', fait);
  if(fait){ li.classList.remove('pop'); void li.offsetWidth; li.classList.add('pop'); setTimeout(() => li.classList.remove('pop'), 700); }
  const mom = li.closest('.cv-mom');
  if(mom && mom.dataset.m){ const m = f.moments.find(x => x.id === mom.dataset.m); if(m){ const g = mom.querySelector('.cv-gc'); if(g) g.textContent = gTxt(m); mom.classList.toggle('ok', gOk(m) !== ''); } }
  majHero(f);
}
function majHero(f){
  const h = document.getElementById('drHero'); if(!h) return;
  const b = bilan(f), p = b.total ? Math.round(100 * b.fait / b.total) : 0, avant = h.classList.contains('pret');
  h.className = 'dr-hero ' + niveau(p) + (h.classList.contains('boom') ? ' boom' : '');
  const r = h.querySelector('.dr-ring'); if(r){ r.style.setProperty('--p', p); r.firstChild.textContent = p + ' %'; }
  const t = h.querySelector('.dr-ht'); if(t){ t.firstChild.textContent = b.fait + ' sur ' + b.total + ' faites'; t.lastChild.textContent = phrase(p, b); }
  const bar = document.querySelector('#cvCorps .cv-bar i'); if(bar) bar.style.width = p + '%';
  if(p >= 100 && !avant && b.total) celebrer(h);
}
function celebrer(h){
  h.classList.remove('boom'); void h.offsetWidth; h.classList.add('boom');
  const old = h.querySelector('.dr-burst'); if(old) old.remove();
  const bu = document.createElement('div'); bu.className = 'dr-burst';
  const cols = ['#34c759', '#f5a524', '#ff6b5a', '#5ac8fa', '#ffffff'];
  for(let k = 0; k < 18; k++){ const i = document.createElement('i'), a = (k / 18) * Math.PI * 2, d = 46 + (k % 3) * 18; i.style.setProperty('--dx', Math.round(Math.cos(a) * d) + 'px'); i.style.setProperty('--dy', Math.round(Math.sin(a) * d) + 'px'); i.style.setProperty('--c', cols[k % cols.length]); bu.appendChild(i); }
  h.appendChild(bu); setTimeout(() => { bu.remove(); h.classList.remove('boom'); }, 1200);
  try { if(navigator.vibrate) navigator.vibrate([20, 40, 30]); } catch(e){}
}
function saisies(ev){
  const f = feuille(ID); if(!f) return; const t = ev.target;
  if(t.classList.contains('cv-cf')){
    const o = clf(f), k = t.dataset.k; o[k] = t.type === 'checkbox' ? t.checked : t.value; touche(f);
    const m = document.querySelector('#agCouv .cv-msg'); if(m) m.value = message(f, seance(ID)); majInfosLigne(); return;
  }
  if(t.classList.contains('cv-notes')){ f.notes = t.value; touche(f); }
  if(t.classList.contains('cv-mn') || t.classList.contains('cv-mt')){
    const m = f.moments.find(x => x.id === t.closest('.cv-mom').dataset.m); if(!m) return;
    if(t.classList.contains('cv-mn')) m.nom = t.value; else m.heure = t.value; touche(f);
  }
}

function ouvrir(id){
  if(typeof agSheet !== 'function') return;
  chargerDistant();
  ID = id; ONG = 'moments'; EDIT = false; SKIP = []; LIEN = null;
  const f = feuille(id, true); if(!f) return;
  const bg = agSheet('agCouv', CSS + '<div id="cvCorps"></div>');
  bg.addEventListener('click', actions);
  bg.addEventListener('input', saisies);
  bg.addEventListener('change', saisies);
  rendre();
  chargerLien(id);
}

// ---------- Notes en vrac : l'app range, propose des corrections ----------
const FAUTES = { 'mariee': 'mariée', 'marié e': 'mariée', 'ceremonie': 'cérémonie', 'cérémonie religieuse': 'cérémonie religieuse', 'ceremonie religieuse': 'cérémonie religieuse', 'cocktaille': 'cocktail', 'coktail': 'cocktail',
  'famile': 'famille', 'familes': 'familles', 'temoins': 'témoins', 'temoin': 'témoin', 'arrivee': 'arrivée', 'arivée': 'arrivée', 'arrivé des': 'arrivée des', 'preparatif': 'préparatifs', 'preparatifs': 'préparatifs', 'preparation': 'préparation',
  'photographie': 'photographie', 'fotos': 'photos', 'foto': 'photo', 'seance': 'séance', 'groupe de famile': 'groupe de famille', 'repas': 'repas', 'decoration': 'décoration', 'deco': 'déco', 'entree': 'entrée',
  'maquillge': 'maquillage', 'maquilage': 'maquillage', 'coiffeur': 'coiffeur', 'robbe': 'robe', 'bouquêt': 'bouquet', 'alliance': 'alliance', 'allience': 'alliance', 'beneficiaire': 'bénéficiaire', 'eglise': 'église', 'mairie': 'mairie',
  'discour': 'discours', 'discours': 'discours', 'gateau': 'gâteau', 'danse': 'danse', 'ouverture bal': 'ouverture du bal', 'remise de la dote': 'remise de la dot' };
const SANS_SENS = new Set(['photographie', 'repas', 'coiffeur', 'alliance', 'mairie', 'danse', 'discours', 'cérémonie religieuse']);
function corrigerLocal(texte){
  const trouve = {};
  (String(texte).match(/[A-Za-zÀ-ÿ]+(?:\s[A-Za-zÀ-ÿ]+)?/g) || []).forEach(w => {
    [w, w.split(/\s/)[0]].forEach(x => { const k = x.toLowerCase(); if(FAUTES[k] && FAUTES[k] !== k && !trouve[k]) trouve[k] = FAUTES[k]; });
  });
  return Object.keys(trouve).map(k => ({ avant: k, apres: trouve[k] }));
}
function heure(txt){
  const m = String(txt).match(/(?:^|\s)(\d{1,2})\s*(?:h|:)\s*(\d{2})?(?=\s|$|[^\d])/i);
  if(!m) return null; const h = +m[1], mi = m[2] ? +m[2] : 0; if(h > 23 || mi > 59) return null;
  return { h: String(h).padStart(2, '0') + ':' + String(mi).padStart(2, '0'), reste: String(txt).replace(m[0], ' ').replace(/^[\s\-:·,.]+|[\s\-:·,.]+$/g, '').replace(/\s+/g, ' ') };
}
function trierMoments(ms){
  return ms.map((m, i) => [m, i]).sort((a, b) => (a[0].heure && b[0].heure ? a[0].heure.localeCompare(b[0].heure) : a[0].heure ? -1 : b[0].heure ? 1 : a[1] - b[1])).map(x => x[0]);
}
function rangerLocal(texte){
  const moments = []; let cur = null; const personnes = [], poses = [];
  String(texte).split(/\n+/).map(l => l.replace(/^[\s\-*•·>]+/, '').trim()).filter(Boolean).forEach(l => {
    const h = heure(l);
    if(h){ cur = { nom: h.reste ? h.reste.charAt(0).toUpperCase() + h.reste.slice(1) : 'Moment ' + h.h, heure: h.h, lieu: '', items: [] }; moments.push(cur); return; }
    if(/^(pose|idée)\s*:/i.test(l)){ poses.push(l.replace(/^[^:]*:\s*/, '')); return; }
    if(/^(personnes?|qui)\s*:/i.test(l)){ l.replace(/^[^:]*:\s*/, '').split(/[,;]/).map(x => x.trim()).filter(Boolean).forEach(n => personnes.push({ n, lien: '' })); return; }
    if(!cur){ cur = { nom: 'À classer', heure: '', lieu: '', items: [] }; moments.push(cur); }
    cur.items.push(l.charAt(0).toUpperCase() + l.slice(1));
  });
  return { moments: trierMoments(moments), personnes, poses, corrections: corrigerLocal(texte), ia: false };
}
async function rangerIA(texte){
  if(typeof window.iaRelais !== 'function') throw new Error('pas d\'IA');
  const r = await window.iaRelais({ system: 'Tu ranges des notes en vrac d\'un photographe pour préparer le déroulé d\'une séance ou d\'un événement. Réponds UNIQUEMENT par un JSON valide, sans texte autour, de la forme {"moments":[{"nom":"","heure":"HH:MM ou vide","lieu":"","items":["photo ou action à faire"]}],"personnes":[{"n":"","lien":"rôle ou lien"}],"poses":["idée de pose ou de plan"],"corrections":[{"avant":"mot ou groupe fautif tel qu\'écrit","apres":"version corrigée"}]}. Règles : classe tout dans l\'ordre chronologique ; ne perds aucune information ; les heures au format 24 h ; garde les mots de l\'auteur (ne reformule pas) ; ne corrige PAS dans moments/personnes/poses : mets seulement les fautes d\'orthographe ou de grammaire dans corrections ; pas d\'émojis.', messages: [{ role: 'user', text: texte }], images: [], recherche: false, maxTokens: 3000, tache: 'texte' });
  let t = String(r.text || '').trim().replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
  const a = t.indexOf('{'), b = t.lastIndexOf('}'); if(a < 0 || b < 0) throw new Error('réponse illisible');
  const j = JSON.parse(t.slice(a, b + 1));
  const ms = (Array.isArray(j.moments) ? j.moments : []).map(m => ({ nom: String(m.nom || 'Moment'), heure: /^\d{2}:\d{2}$/.test(m.heure || '') ? m.heure : '', lieu: String(m.lieu || ''), items: (Array.isArray(m.items) ? m.items : []).map(x => String(x)).filter(Boolean) }));
  if(!ms.length) throw new Error('vide');
  return { moments: trierMoments(ms), personnes: (Array.isArray(j.personnes) ? j.personnes : []).map(p => ({ n: String(p.n || ''), lien: String(p.lien || '') })).filter(p => p.n), poses: (Array.isArray(j.poses) ? j.poses : []).map(String).filter(Boolean),
    corrections: (Array.isArray(j.corrections) ? j.corrections : []).filter(c => c && c.avant && c.apres && c.avant !== c.apres).map(c => ({ avant: String(c.avant), apres: String(c.apres) })), ia: true };
}
function appliquer(res, cochees){
  const re = cochees.map(c => [new RegExp('(?<![A-Za-zÀ-ÿ])' + c.avant.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![A-Za-zÀ-ÿ])', 'gi'), c.apres]);
  const fix = x => re.reduce((t, [r, a]) => t.replace(r, m => (m[0] === m[0].toUpperCase() && m[0] !== m[0].toLowerCase() ? a.charAt(0).toUpperCase() + a.slice(1) : a)), String(x));
  return { moments: res.moments.map(m => ({ nom: fix(m.nom), heure: m.heure, lieu: fix(m.lieu), items: m.items.map(fix) })), personnes: res.personnes.map(p => ({ n: fix(p.n), lien: fix(p.lien) })), poses: res.poses.map(fix) };
}
function fusionner(f, r){
  let nm = 0, ni = 0;
  const bas = x => String(x).trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  r.moments.forEach(m => {
    let ex = f.moments.find(x => bas(x.nom) === bas(m.nom));
    if(!ex){ ex = mo(m.nom, m.heure, []); ex.lieu = m.lieu || ''; f.moments.push(ex); nm++; }
    else { if(!ex.heure && m.heure) ex.heure = m.heure; if(!ex.lieu && m.lieu) ex.lieu = m.lieu; }
    m.items.forEach(t => { if(!ex.items.some(x => bas(x.t) === bas(t))){ ex.items.push(it(t)); ni++; } });
  });
  f.moments = trierMoments(f.moments);
  r.personnes.forEach(p => { if(!f.personnes.some(x => bas(x.n) === bas(p.n))){ f.personnes.push(pe(p.n, p.lien)); ni++; } });
  (f.poses = f.poses || []); r.poses.forEach(t => { if(!f.poses.some(x => bas(x.t) === bas(t))){ f.poses.push(it(t)); ni++; } });
  touche(f); return { nm, ni };
}
let VR = null;
function vrac(f){
  agSheet('agVrac', '<div id="vrCorps"></div>');
  const el = document.getElementById('vrCorps');
  const aff = () => {
    if(!VR || !VR.res){
      el.innerHTML = CSS + '<h3>Tout en vrac</h3><div style="font-size:13px;color:var(--muted);margin-bottom:8px">Écris ou colle tout, dans le désordre : heures, personnes, photos, idées. L\'app range par moment et par heure.</div>'
        + '<textarea id="vrTxt" style="width:100%;box-sizing:border-box;min-height:220px;padding:12px;border-radius:12px;border:1px solid var(--border);background:var(--card2,var(--card));color:inherit;font-size:15px;line-height:1.45" placeholder="14h30 sortie de l\'eglise, photo des mariés\nphoto de groupe famile\n15h cocktail\nbouquêt, alliance...">' + E(VR ? VR.txt : '') + '</textarea>'
        + '<button class="cv-vr-go" style="width:100%;min-height:50px;border-radius:12px;border:0;background:var(--accent);color:var(--on-accent,#000);font-weight:700;font-size:15px;margin-top:10px">Ranger</button>'
        + (VR && VR.err ? '<div style="font-size:13px;color:var(--muted);margin-top:8px">' + E(VR.err) + '</div>' : '');
      return;
    }
    const r = VR.res;
    el.innerHTML = CSS + '<h3>Voici le rangement</h3><div style="font-size:12px;color:var(--muted);margin-bottom:8px">' + (r.ia ? 'Rangé par l\'IA.' : 'Rangé sans l\'IA (heures et lignes). Corrections simples seulement.') + '</div>'
      + (r.corrections.length ? '<div class="cv-mom"><div class="cv-mh"><div>Corrections proposées</div><span>coche ce que tu acceptes</span></div>' + r.corrections.map((c, i) => '<label class="cv-it" style="cursor:pointer"><input type="checkbox" class="cv-vr-c" data-i="' + i + '" checked style="width:22px;height:22px;flex:none;margin:0;accent-color:var(--accent)"><span class="cv-t">' + E(c.avant) + '  →  <b>' + E(c.apres) + '</b></span></label>').join('') + '</div>' : '<div style="font-size:13px;margin-bottom:8px">Aucune faute trouvée.</div>')
      + r.moments.map(m => '<div class="cv-mom"><div class="cv-mh"><div>' + E(m.nom) + '</div><span>' + E([m.heure, m.lieu].filter(Boolean).join(' · ')) + '</span></div>' + m.items.map(x => '<div class="cv-it" style="cursor:default"><span class="cv-t">' + E(x) + '</span></div>').join('') + '</div>').join('')
      + (r.personnes.length ? '<div class="cv-mom"><div class="cv-mh"><div>Personnes</div></div>' + r.personnes.map(p => '<div class="cv-it" style="cursor:default"><span class="cv-t">' + E(p.n) + (p.lien ? ' (' + E(p.lien) + ')' : '') + '</span></div>').join('') + '</div>' : '')
      + (r.poses.length ? '<div class="cv-mom"><div class="cv-mh"><div>Poses</div></div>' + r.poses.map(x => '<div class="cv-it" style="cursor:default"><span class="cv-t">' + E(x) + '</span></div>').join('') + '</div>' : '')
      + '<div class="cv-nav"><button class="cv-vr-back">Modifier mon texte</button><button class="p cv-vr-ok">Ajouter au déroulé</button></div>';
  };
  el.onclick = async e => {
    const b = e.target.closest('button'); if(!b) return;
    if(b.classList.contains('cv-vr-go')){
      const txt = document.getElementById('vrTxt').value.trim(); if(!txt) return;
      VR = { txt, res: null, err: '' }; b.disabled = true; b.textContent = 'Je range...';
      try { VR.res = await rangerIA(txt); } catch(er){ VR.res = rangerLocal(txt); VR.err = ''; }
      if(!VR.res.moments.length && !VR.res.personnes.length && !VR.res.poses.length){ VR.res = null; VR.err = 'Je n\'ai rien trouvé à ranger.'; }
      aff();
    } else if(b.classList.contains('cv-vr-back')){ VR.res = null; aff(); }
    else if(b.classList.contains('cv-vr-ok')){
      const cochees = [...el.querySelectorAll('.cv-vr-c')].filter(c => c.checked).map(c => VR.res.corrections[+c.dataset.i]);
      const n = fusionner(f, appliquer(VR.res, cochees));
      agCloseSheet('agVrac'); VR = null; rendre(); if(typeof agToast === 'function') agToast(n.nm + ' moment' + (n.nm > 1 ? 's' : '') + ' et ' + n.ni + ' ligne' + (n.ni > 1 ? 's' : '') + ' ajoutés', 'ok');
    }
  };
  VR = null; aff();
}

// ---------- Matériel à emporter, selon le déroulé ----------
const MAT_REGLES = [
  [/nuit|soir|cocktail|bal\b|danse|salle|intérieur|interieur|réception|reception|dîner|diner/i, 'la lumière sera faible', [['Flash externe', 1], ['Piles ou batterie de flash de rechange', 1], ['Objectif lumineux (35 ou 50 mm)', 1]]],
  [/église|eglise|cérémonie|ceremonie|messe|mosquée|mosquee|mairie|culte/i, 'on ne peut pas s\'approcher', [['Téléobjectif (70-200 mm)', 1], ['Monopode ou trépied', 1]]],
  [/extérieur|exterieur|plage|jardin|couple|portrait|pose|coucher|lever du soleil|shooting/i, 'photos de poses en lumière naturelle', [['Réflecteur', 1], ['Objectif portrait (50 ou 85 mm)', 1]]],
  [/vidéo|video|film|teaser|reportage/i, 'il y a de la vidéo', [['Micro', 1], ['Stabilisateur', 1], ['Cartes mémoire rapides (vidéo)', 2]]],
  [/dot|remise|famille|groupe|présentation|presentation|invités|invites/i, 'photos de groupe', [['Objectif grand angle', 1], ['Escabeau ou marchepied', 1]]],
  [/drone/i, 'il y a un drone', [['Drone, batteries et hélices de rechange', 1]]],
  [/préparatifs|preparatifs|maquillage|coiffure|habillage|robe|détails|details|alliance/i, 'photos de détails', [['Objectif macro ou 50 mm', 1], ['Cintre pour la robe ou la tenue', 1]]]
];
function materielPour(f){
  const texte = (f.moments || []).map(m => m.nom + ' ' + (m.lieu || '') + ' ' + (m.items || []).map(x => x.t).join(' ')).join(' ') + ' ' + (f.type || '') + ' ' + (f.notes || '');
  const out = [], vus = new Set(); const nm = x => String(x).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const ajout = (n, q, pourquoi) => { if(vus.has(nm(n))) return; vus.add(nm(n)); out.push({ nom: n, qte: q, pourquoi }); };
  MAT_REGLES.forEach(([re, pq, L]) => { if(re.test(texte)) L.forEach(([n, q]) => ajout(n, q, pq)); });
  const nbMoments = (f.moments || []).length, nbPers = (f.personnes || []).length;
  if(nbMoments >= 8 || (f.moments || []).length && (f.moments || []).some(m => m.heure) && (() => { const h = (f.moments || []).map(m => m.heure).filter(Boolean).sort(); return h.length > 1 && (parseInt(h[h.length - 1]) - parseInt(h[0])) >= 6; })()){
    ajout('Batteries supplémentaires', 2, 'journée longue'); ajout('Disque pour la double sauvegarde', 1, 'journée longue');
  }
  if(nbPers >= 10) ajout('Escabeau ou marchepied', 1, 'beaucoup de personnes à photographier');
  return out;
}
async function materielOuvrir(f){
  const sid = ID, prep = typeof window.prDeLaSeance === 'function' ? window.prDeLaSeance(sid) : null;
  const L = materielPour(f), nm = x => String(x).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const deja = n => prep && (prep.items || []).some(i => nm(i.nom) === nm(n));
  agSheet('agMat', '<div id="mtCorps"></div>');
  const el = document.getElementById('mtCorps');
  el.innerHTML = CSS + '<h3>Matériel à emporter</h3><div style="font-size:13px;color:var(--muted);margin-bottom:8px">Proposé d\'après ton déroulé. Coche ce qu\'il te faut.</div>'
    + (L.length ? L.map((x, i) => '<label class="cv-it" style="cursor:pointer"><input type="checkbox" class="cv-mt-c" data-i="' + i + '" ' + (deja(x.nom) ? 'disabled' : 'checked') + ' style="width:22px;height:22px;flex:none;margin:0;accent-color:var(--accent)"><span class="cv-t">' + E(x.nom) + (x.qte > 1 ? ' x' + x.qte : '') + '<br><small style="color:var(--muted)">' + (deja(x.nom) ? 'déjà dans la checklist' : E(x.pourquoi)) + '</small></span></label>').join('')
      : '<div class="cv-mom">Ajoute des moments à ton déroulé (cérémonie, cocktail, portraits...) et je te proposerai le matériel.</div>')
    + (L.length ? (prep ? '<div class="cv-nav"><button class="p cv-mt-ok">Ajouter à la checklist</button></div>' : '<div style="font-size:13px;color:var(--muted);margin-top:10px">Cette séance n\'a pas encore de checklist.</div><div class="cv-nav"><button class="p cv-mt-new">Créer la checklist</button></div>') : '');
  el.onclick = async e => {
    const b = e.target.closest('button'); if(!b) return;
    if(b.classList.contains('cv-mt-new') && typeof window.prDepuisSeance === 'function'){ agCloseSheet('agMat'); agCloseSheet('agCouv'); window.prDepuisSeance(sid); return; }
    if(b.classList.contains('cv-mt-ok')){
      const p = window.prDeLaSeance(sid); if(!p) return;
      const pris = [...el.querySelectorAll('.cv-mt-c')].filter(c => c.checked && !c.disabled).map(c => L[+c.dataset.i]);
      pris.forEach(x => p.items.push({ id: uid(), nom: x.nom, qte: x.qte, pris: false, cat: 'Déroulé' }));
      if(typeof window.prSauverItems === 'function') window.prSauverItems(p); else if(typeof dbUpdate === 'function') dbUpdate('preparations', p.id, { items: p.items, updated_at: new Date().toISOString() });
      agCloseSheet('agMat'); if(typeof agToast === 'function') agToast(pris.length + ' élément' + (pris.length > 1 ? 's' : '') + ' ajouté' + (pris.length > 1 ? 's' : '') + ' à la checklist', 'ok');
    }
  };
}

function bouton(s){
  if(!s) return '';
  const f = DATA[s.id], b = bilan(f);
  return '<button class="ex-ck-btn" onclick="event.stopPropagation();agCouverture.ouvrir(' + s.id + ')">' + ic('camera', 14) + ' Déroulé' + (f && b.total ? ' ' + b.fait + '/' + b.total : '') + '</button>';
}

lire();
window.agCouverture = {docPublic, dessiner, creerPdf,  materielPour, ranger: rangerLocal, rangerIA, appliquer, fusionner, ouvrir, bouton, modele, modeles: () => MODELES, feuille: id => DATA[id], bilan, suivantes: id => suivantes(feuille(id)) };
})();
