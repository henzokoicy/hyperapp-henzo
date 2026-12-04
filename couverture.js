// ============================================================
// COUVERTURE.JS - Feuille « Couverture » d'une séance (pour moi seul)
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
let DATA = {};           // { [shootId]: { type, moments, personnes, poses, notes, m } }
let ONG = 'moments', EDIT = false, ID = null, SKIP = [];
const E = s => (typeof agEsc === 'function' ? agEsc(String(s == null ? '' : s)) : String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
const ic = (n, s) => (typeof agIcon === 'function' ? agIcon(n, s || 16) : '');
const uid = () => Math.random().toString(36).slice(2, 8);
const it = (t, tag) => ({ id: uid(), t, tag: tag || '', done: false });
const mo = (nom, heure, items) => ({ id: uid(), nom, heure: heure || '', lieu: '', items: items.map(x => Array.isArray(x) ? it(x[0], x[1]) : it(x)) });
const pe = (n, lien) => ({ id: uid(), n, lien: lien || '', quand: '', done: false });

// ---------- Modèles ----------
function modele(type){
  const t = String(type || '').toLowerCase();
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
  return { moments: [mo('Moment 1', '', [])], personnes: [], poses: [] };
}

// ---------- Mémoire ----------
let _t = null;
function lire(){ try { DATA = JSON.parse(localStorage.getItem(CLE) || '{}') || {}; } catch(e){ DATA = {}; } }
function ecrire(){
  try { localStorage.setItem(CLE, JSON.stringify(DATA)); } catch(e){}
  clearTimeout(_t); _t = setTimeout(distant, 1500);
}
async function distant(){
  try {
    if(typeof sb === 'undefined') return;
    const { data: u } = await sb.auth.getUser(); const id = u && u.user && u.user.id; if(!id) return;
    const { data } = await sb.from('user_settings').select('id,user_preferences').eq('user_id', id).maybeSingle();
    const prefs = Object.assign({}, (data && data.user_preferences) || {}, { couvertures: DATA });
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
  + '.cv-mom{background:var(--card);border:1px solid var(--border);border-radius:14px;padding:12px;margin-bottom:10px}'
  + '.cv-mh{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:4px;font-weight:700;font-size:15px}'
  + '.cv-mh span{font-size:12px;color:var(--muted);font-weight:500}'
  + '.cv-it{display:flex;align-items:center;gap:10px;min-height:44px;font-size:14px;border-top:1px solid var(--border);cursor:pointer}'
  + '.cv-ck{width:24px;height:24px;border-radius:7px;border:2px solid var(--muted);flex:none;position:relative}'
  + '.cv-ck.on{background:var(--accent);border-color:var(--accent)}.cv-ck.on:after{content:"";position:absolute;left:7px;top:2px;width:6px;height:12px;border:solid var(--on-accent,#000);border-width:0 3px 3px 0;transform:rotate(45deg)}'
  + '.cv-it.d .cv-t{color:var(--muted);text-decoration:line-through}'
  + '.cv-tag{margin-left:auto;font-size:11px;color:var(--accent);border:1px solid var(--border);padding:2px 8px;border-radius:10px}'
  + '.cv-del{margin-left:auto;width:44px;min-height:44px;border:0;background:transparent;color:var(--red,#e0645c);font-size:20px;padding:0}'
  + '.cv-add{display:flex;gap:8px;margin-top:8px}.cv-add input{flex:1;min-width:0}.cv-add button{width:auto;min-height:44px;padding:0 14px;border-radius:10px;border:1px solid var(--border);background:transparent;color:inherit;font-weight:700}'
  + '.cv-nav{display:flex;gap:8px;margin-top:12px}.cv-nav button{flex:1;width:auto;min-height:48px;border-radius:12px;border:1px solid var(--border);background:transparent;color:inherit;font-weight:700;font-size:14px}'
  + '.cv-nav button.p{background:var(--accent);color:var(--on-accent,#000);border:0}'
  + '.cv-big{background:var(--card);border:1px solid var(--accent);border-radius:18px;padding:20px;margin:6px 0 12px;text-align:center}'
  + '.cv-big .k{font-size:12px;color:var(--muted);text-transform:uppercase;letter-spacing:.08em}.cv-big .n{font-size:24px;font-weight:800;margin:8px 0}'
  + '.cv-pp{display:flex;gap:8px;flex-wrap:wrap;margin:8px 0 12px}.cv-pp button{width:auto;min-height:40px;padding:0 12px;border-radius:20px;border:1px solid var(--border);background:var(--card2,var(--card));color:inherit;font-size:13px;font-weight:600}'
  + '.cv-pers{display:flex;align-items:center;gap:10px;background:var(--card);border:1px solid var(--border);border-radius:12px;padding:10px 12px;margin-bottom:8px;min-height:56px;cursor:pointer}'
  + '.cv-pers b{font-size:14px;display:block}.cv-pers small{font-size:12px;color:var(--muted)}'
  + '</style>';

function entete(f, s){
  const c = s && typeof clients !== 'undefined' ? clients.find(x => String(x.id) === String(s.client_id)) : null;
  const d = s && s.date ? new Date(s.date).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }) : '';
  const b = bilan(f), p = b.total ? Math.round(100 * b.fait / b.total) : 0;
  return '<div style="font-size:12px;color:var(--accent);letter-spacing:.1em;text-transform:uppercase;font-weight:700;margin-bottom:4px">' + E((f.type || (s && s.type) || 'Séance')) + ' · Pour moi seul</div>'
    + '<h3 style="margin:0 0 2px">' + E(c ? c.name : 'Couverture') + '</h3>'
    + '<div style="font-size:13px;color:var(--muted)">' + E(d) + (s && s.location ? ' · ' + E(s.location) : '') + '</div>'
    + '<div style="font-size:13px;display:flex;justify-content:space-between;margin-top:10px"><span>' + b.fait + ' sur ' + b.total + ' faites</span><span style="color:var(--accent)">' + p + ' %</span></div>'
    + '<div class="cv-bar"><i style="width:' + p + '%"></i></div>';
}
function ajoutLigne(cls, ph){
  return '<div class="cv-add"><input class="' + cls + '" placeholder="' + E(ph) + '"><button class="' + cls + '-ok">Ajouter</button></div>';
}
function vueMoments(f){
  const ms = f.moments || [];
  return ms.map(m => '<div class="cv-mom" data-m="' + m.id + '"><div class="cv-mh">'
      + (EDIT ? '<input class="cv-mn" value="' + E(m.nom) + '" style="flex:1;min-width:0"><input class="cv-mt" type="time" value="' + E(m.heure) + '" style="width:110px;flex:none"><button class="cv-del" data-act="delm" aria-label="Retirer ce moment">×</button>'
        : '<div>' + E(m.nom) + '</div><span>' + E([m.heure, m.lieu].filter(Boolean).join(' · ')) + '</span>')
      + '</div>'
      + (m.items || []).map(x => '<div class="cv-it ' + (x.done ? 'd' : '') + '" data-i="' + x.id + '"><div class="cv-ck ' + (x.done ? 'on' : '') + '"></div><span class="cv-t">' + E(x.t) + '</span>'
        + (EDIT ? '<button class="cv-del" data-act="deli" aria-label="Retirer">×</button>' : (x.tag ? '<span class="cv-tag">' + E(x.tag) + '</span>' : '')) + '</div>').join('')
      + (EDIT ? ajoutLigne('cv-ni', 'Ajouter une photo à faire') : '') + '</div>').join('')
    + (EDIT ? '<div class="cv-add"><input class="cv-nm" placeholder="Nouveau moment (ex : Cocktail)"><button class="cv-nm-ok">Ajouter</button></div>' : '');
}
function vuePersonnes(f){
  const ps = f.personnes || [];
  return (ps.length ? ps.map(p => '<div class="cv-pers" data-p="' + p.id + '"><div style="flex:1;min-width:0"><b>' + E(p.n) + '</b><small>' + E(p.lien) + '</small></div>'
      + (EDIT ? '<button class="cv-del" data-act="delp" aria-label="Retirer">×</button>' : '<div class="cv-ck ' + (p.done ? 'on' : '') + '"></div>') + '</div>').join('')
    : '<div style="color:var(--muted);font-size:13px;margin-bottom:10px">Personne pour l\'instant. Ajoute ceux que tu ne dois pas oublier.</div>')
    + '<div class="cv-add" style="flex-wrap:wrap"><input class="cv-pn" placeholder="Nom (ex : Maman d\'Awa)"><input class="cv-pl" placeholder="Lien ou moment (ex : famille, cérémonie)" style="flex:1 1 100%"><button class="cv-pn-ok" style="flex:1 1 100%">Ajouter la personne</button></div>';
}
function vuePoses(f){
  const ps = f.poses || [];
  return (ps.length ? ps.map(x => '<div class="cv-it ' + (x.done ? 'd' : '') + '" data-o="' + x.id + '"><div class="cv-ck ' + (x.done ? 'on' : '') + '"></div><span class="cv-t">' + E(x.t) + '</span>' + (EDIT ? '<button class="cv-del" data-act="delo" aria-label="Retirer">×</button>' : '') + '</div>').join('')
    : '<div style="color:var(--muted);font-size:13px;margin-bottom:10px">Aucune idée pour l\'instant.</div>')
    + ajoutLigne('cv-no', 'Ajouter une pose ou une idée de shoot')
    + '<label style="display:block;margin:16px 0 6px;font-size:13px;color:var(--muted)">Notes pour moi (jamais envoyées)</label><textarea class="cv-notes" rows="4" placeholder="Ce que je dois me rappeler, mes inquiétudes, mes idées">' + E(f.notes || '') + '</textarea>';
}
function rendre(){
  const f = feuille(ID); if(!f) return;
  const s = seance(ID), el = document.getElementById('cvCorps'); if(!el) return;
  const corps = ONG === 'personnes' ? vuePersonnes(f) : ONG === 'poses' ? vuePoses(f) : vueMoments(f);
  el.innerHTML = entete(f, s)
    + '<div class="cv-tabs">' + [['moments', 'Moments'], ['personnes', 'Personnes'], ['poses', 'Poses']].map(a => '<button data-o="' + a[0] + '" class="' + (ONG === a[0] ? 'on' : '') + '">' + a[1] + '</button>').join('') + '</div>'
    + corps
    + '<div class="cv-nav"><button class="cv-edit">' + (EDIT ? 'Terminé' : 'Modifier') + '</button><button class="p cv-jour">Mode Jour J</button></div>';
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

// ---------- Actions ----------
function cible(ev){ return ev.target.closest('button,.cv-it,.cv-pers,input,textarea'); }
function actions(ev){
  const f = feuille(ID); if(!f) return;
  const t = ev.target;
  const bt = t.closest('button'); const cl = bt ? bt.classList : null;
  if(bt && bt.dataset.o && bt.parentNode.classList.contains('cv-tabs')){ ONG = bt.dataset.o; return rendre(); }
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
    if(li.dataset.i){ const m = f.moments.find(x => x.id === li.closest('.cv-mom').dataset.m), x = m && m.items.find(y => y.id === li.dataset.i); if(x){ x.done = !x.done; touche(f); rendre(); } }
    else if(li.dataset.o){ const x = f.poses.find(y => y.id === li.dataset.o); if(x){ x.done = !x.done; touche(f); rendre(); } }
    return;
  }
  const lp = t.closest('.cv-pers');
  if(lp && !EDIT){ const p = f.personnes.find(x => x.id === lp.dataset.p); if(p){ p.done = !p.done; touche(f); rendre(); } }
}
function saisies(ev){
  const f = feuille(ID); if(!f) return; const t = ev.target;
  if(t.classList.contains('cv-notes')){ f.notes = t.value; touche(f); }
  if(t.classList.contains('cv-mn') || t.classList.contains('cv-mt')){
    const m = f.moments.find(x => x.id === t.closest('.cv-mom').dataset.m); if(!m) return;
    if(t.classList.contains('cv-mn')) m.nom = t.value; else m.heure = t.value; touche(f);
  }
}

function ouvrir(id){
  if(typeof agSheet !== 'function') return;
  chargerDistant();
  ID = id; ONG = 'moments'; EDIT = false; SKIP = [];
  const f = feuille(id, true); if(!f) return;
  const bg = agSheet('agCouv', CSS + '<div id="cvCorps"></div>');
  bg.addEventListener('click', actions);
  bg.addEventListener('input', saisies);
  bg.addEventListener('change', saisies);
  rendre();
}
function bouton(s){
  if(!s) return '';
  const f = DATA[s.id], b = bilan(f);
  return '<button class="ex-ck-btn" onclick="event.stopPropagation();agCouverture.ouvrir(' + s.id + ')">' + ic('camera', 14) + ' Couverture' + (f && b.total ? ' ' + b.fait + '/' + b.total : '') + '</button>';
}

lire();
window.agCouverture = { ouvrir, bouton, modele, feuille: id => DATA[id], bilan, suivantes: id => suivantes(feuille(id)) };
})();
