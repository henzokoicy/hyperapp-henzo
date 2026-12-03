// ============================================================
// TEL-WHATSAPP.JS - On demande de préférence le numéro WHATSAPP ; sinon un numéro normal
// - Les formulaires de numéro (client, séance, lien de paiement...) reçoivent le libellé « Numéro WhatsApp (de préférence) »
//   et une case « Ce numéro n'a pas WhatsApp (appel ou SMS) ».
// - Les numéros cochés « sans WhatsApp » sont gardés dans les réglages (user_preferences.tel_sans_wa), sans toucher à la base.
// - Quand un bouton veut ouvrir WhatsApp vers un de ces numéros, l'app propose d'appeler ou d'envoyer un SMS
//   (voir hzOuvrirWhatsApp dans personnaliser.js).
// - Une réservation faite par le client qui a répondu « Je n'ai pas WhatsApp » est reconnue toute seule (mot « sans WhatsApp »
//   dans la demande) et son numéro est marqué.
// ============================================================
(function(){
'use strict';
if(typeof sb === 'undefined') return;
var CLE = 'tel_sans_wa', liste = null, chargement = null;
var E = function(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };

// Le même numéro écrit de plusieurs façons (07 01 02 03 04, +225 07 01 02 03 04...) donne la même clé
function norm(p){
  var d = String(p || '').replace(/\D/g, '');
  if(d.indexOf('00') === 0) d = d.slice(2);
  if(d.length > 10 && d.indexOf('225') === 0) d = d.slice(3);
  return d;
}
window.telNorm = norm;

function charger(){
  if(liste) return Promise.resolve(liste);
  if(chargement) return chargement;
  chargement = (async function(){
    try {
      var u = (await sb.auth.getUser()).data;
      if(!u || !u.user) { chargement = null; return null; }
      var r = await sb.from('user_settings').select('user_preferences').eq('user_id', u.user.id).maybeSingle();
      var p = (r && r.data && r.data.user_preferences) || {};
      liste = Array.isArray(p[CLE]) ? p[CLE].map(String) : [];
    } catch(e){ chargement = null; return null; }
    return liste;
  })();
  return chargement;
}
window.telSansWa = function(p){ var n = norm(p); return !!(liste && n.length >= 8 && liste.indexOf(n) >= 0); };

var enAttente = null;
function enregistrer(){
  clearTimeout(enAttente);
  return new Promise(function(ok){
    enAttente = setTimeout(async function(){
      try { ok(typeof crmSavePrefs === 'function' ? await crmSavePrefs((function(){ var o = {}; o[CLE] = liste.slice(-800); return o; })()) : false); } catch(e){ ok(false); }
    }, 350);
  });
}
async function marquer(p, sans){
  var l = await charger(); if(!l) return false;
  var n = norm(p); if(n.length < 8) return false;
  var i = l.indexOf(n);
  if(sans && i < 0) l.push(n); else if(!sans && i >= 0) l.splice(i, 1); else return true;
  return enregistrer();
}
window.telMarquer = marquer;

// ---------- Les formulaires ----------
var CHAMPS = ['clientPhone', 'shootNewClientPhone', 'lienNewClientPhone', 'lienClientPhone', 'crmEPhone', 'eqEPhone', 'galTel', 'geTel'];
function libelle(input){
  var l = input.id && document.querySelector('label[for="' + input.id + '"]');
  if(!l){ var p = input.previousElementSibling; if(p && p.tagName === 'LABEL') l = p; }
  if(l && !l.getAttribute('data-tw')){ l.setAttribute('data-tw', '1'); l.innerHTML = 'Numéro WhatsApp <em class="tw-pref">(de préférence)</em>'; }
}
function ameliorer(input){
  if(!input || input.getAttribute('data-tw')) return;
  input.setAttribute('data-tw', '1');
  libelle(input);
  if(!/WhatsApp|07 00/.test(input.placeholder || '')) input.placeholder = 'Ex : 07 00 00 00 00';
  var box = document.createElement('label'); box.className = 'tw-box';
  box.innerHTML = '<input type="checkbox"><span>Ce numéro n\'a pas WhatsApp (appel ou SMS)</span>';
  var aide = document.createElement('small'); aide.className = 'tw-aide';
  aide.textContent = 'Les messages au client partent sur WhatsApp : demande-lui de préférence son numéro WhatsApp.';
  input.insertAdjacentElement('afterend', box); box.insertAdjacentElement('afterend', aide);
  var cb = box.querySelector('input'), avant = input.value;
  var maj = function(){ cb.checked = window.telSansWa(input.value); };
  charger().then(maj); maj();
  cb.addEventListener('change', function(){ marquer(input.value, cb.checked); });
  var change = function(){
    var nouveau = input.value;
    if(norm(nouveau) === norm(avant)) return;
    if(cb.checked){ marquer(avant, false); marquer(nouveau, true); } else maj();
    avant = nouveau;
  };
  input.addEventListener('change', change); input.addEventListener('blur', change);
}
function scan(){ CHAMPS.forEach(function(id){ var el = document.getElementById(id); if(el) ameliorer(el); }); }
var t = null;
new MutationObserver(function(){ clearTimeout(t); t = setTimeout(scan, 80); }).observe(document.body, { childList: true, subtree: true });
scan();

// ---------- Quand on veut écrire sur WhatsApp à un numéro « sans WhatsApp » ----------
window.telDemander = function(url, numero){
  var texte = '';
  try { texte = new URL(url).searchParams.get('text') || ''; } catch(e){}
  var tel = '+' + (String(numero).length === 10 ? '225' + numero : numero);
  var sms = 'sms:' + tel + (texte ? '?&body=' + encodeURIComponent(texte) : '');
  agSheet('telSheet', '<h3>Ce numéro n\'a pas WhatsApp</h3>' +
    '<p class="tw-p">Tu l\'as noté comme « sans WhatsApp ». Le message ne sera sans doute pas reçu sur WhatsApp. Que veux-tu faire ?</p>' +
    '<a class="tw-b" href="tel:' + E(tel) + '">Appeler</a>' +
    '<a class="tw-b" href="' + E(sms) + '">Envoyer un SMS avec le message</a>' +
    '<button type="button" class="tw-b" data-a="wa">Ouvrir WhatsApp quand même</button>' +
    '<button type="button" class="tw-b tw-sec" data-a="oui">Ce numéro a WhatsApp : ne plus me le demander</button>');
  var s = document.getElementById('telSheet');
  s.addEventListener('click', function(ev){
    var b = ev.target.closest('button[data-a]'); if(!b) return;
    var a = b.getAttribute('data-a');
    if(a === 'oui') marquer(numero, false);
    agCloseSheet('telSheet');
    window.hzOuvrirWhatsApp(url, true);
  });
  return null;
};

// ---------- Réservations : « Je n'ai pas WhatsApp » reconnu tout seul ----------
async function auto(){
  try {
    if(typeof shoots === 'undefined' || typeof clients === 'undefined') return;
    var l = await charger(); if(!l) return;
    var aMarquer = [];
    shoots.forEach(function(s){
      if(!s || !/sans whatsapp/i.test(String(s.notes || ''))) return;
      var c = clients.filter(function(x){ return x.id === s.client_id; })[0];
      var n = c && norm(c.phone);
      if(n && n.length >= 8 && l.indexOf(n) < 0 && (window.__telRefuse || []).indexOf(n) < 0) aMarquer.push(n);
    });
    if(!aMarquer.length) return;
    aMarquer.forEach(function(n){ if(l.indexOf(n) < 0) l.push(n); });
    await enregistrer();
  } catch(e){}
}
window.telAuto = auto;
if(typeof renderShoots === 'function'){
  var base = renderShoots;
  renderShoots = function(){ var r = base.apply(this, arguments); setTimeout(auto, 600); return r; };
}
setTimeout(charger, 2500); setTimeout(charger, 7000); setTimeout(auto, 5000);

// ---------- Le style ----------
var st = document.createElement('style');
st.textContent = '\n' +
'.tw-pref{font-style:normal;font-weight:600;color:var(--accent-2,var(--accent))}\n' +
'.tw-box{display:flex !important;align-items:center;gap:10px;margin:8px 0 0 !important;padding:10px 12px;border-radius:12px;background:var(--card2);border:1px solid var(--border);font-size:13.5px !important;color:var(--text) !important;cursor:pointer;min-height:44px}\n' +
'.tw-box input{width:20px !important;height:20px !important;margin:0 !important;flex:none;accent-color:var(--accent)}\n' +
'.tw-aide{display:block;margin:6px 2px 0;font-size:12px;line-height:1.4;color:var(--muted)}\n' +
'.tw-p{font-size:14px;line-height:1.5;color:var(--muted);margin:6px 0 12px}\n' +
'.tw-b{display:flex;align-items:center;justify-content:center;text-align:center;width:100%;min-height:50px;margin:8px 0 0;padding:10px 14px;border-radius:14px;border:1px solid var(--border);background:var(--card2);color:var(--text);font:600 14.5px Inter,system-ui,sans-serif;text-decoration:none;cursor:pointer}\n' +
'.tw-b:active{transform:scale(.98)}\n' +
'.tw-sec{background:transparent;color:var(--muted);font-weight:500;font-size:13px}\n';
document.head.appendChild(st);
})();
