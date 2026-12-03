// ============================================================
// SNAP-DONNEES.JS - Mémoire rapide des données (démarrage instantané)
// ------------------------------------------------------------
// À chaque chargement des données, une copie est gardée sur CET appareil (IndexedDB).
// Au prochain démarrage, l'app s'ouvre tout de suite avec cette copie, puis se met à jour
// toute seule en arrière-plan avec les vraies données du serveur : rien n'est perdu et
// tu es toujours à jour. La copie est effacée à la déconnexion et ne sert qu'à CE compte.
// Ne touche jamais à la base de données : lecture/écriture locales seulement.
// Si IndexedDB est indisponible (navigation privée...), tout continue comme avant.
// ============================================================
(function(){
'use strict';
var BASE = 'henzo-donnees', MAG = 'snap', VERSION = 1;
var CHAMPS = ['txs', 'coffres', 'clients', 'shoots', 'reminders', 'savedIdeas', 'inspirations', 'notes', 'goalReminders'];

function ouvrir(){
  return new Promise(function(ok, ko){
    try {
      if(!window.indexedDB){ ko(new Error('pas d\'IndexedDB')); return; }
      var r = indexedDB.open(BASE, 1);
      r.onupgradeneeded = function(){ try { r.result.createObjectStore(MAG); } catch(e){} };
      r.onsuccess = function(){ ok(r.result); };
      r.onerror = function(){ ko(r.error || new Error('ouverture impossible')); };
      r.onblocked = function(){ ko(new Error('bloqué')); };
    } catch(e){ ko(e); }
  });
}
function tx(mode, fn){
  return ouvrir().then(function(db){
    return new Promise(function(ok, ko){
      var t = db.transaction(MAG, mode), res;
      try { res = fn(t.objectStore(MAG)); } catch(e){ try { db.close(); } catch(x){} ko(e); return; }
      t.oncomplete = function(){ try { db.close(); } catch(e){} ok(res && 'result' in res ? res.result : undefined); };
      t.onerror = t.onabort = function(){ try { db.close(); } catch(e){} ko(t.error || new Error('transaction')); };
    });
  });
}
function cle(uid){ return 'u:' + String(uid); }

// Lit la copie de ce compte ; renvoie null s'il n'y en a pas (ou si elle est illisible)
window.hzSnapLire = function(uid){
  if(!uid) return Promise.resolve(null);
  return tx('readonly', function(s){ return s.get(cle(uid)); }).then(function(v){
    if(!v || v.version !== VERSION || v.uid !== uid || !v.donnees || typeof v.donnees !== 'object') return null;
    return v;
  }).catch(function(){ return null; });
};

// Écrit la copie (sans jamais faire échouer l'app)
window.hzSnapEcrire = function(uid, donnees){
  if(!uid || !donnees) return Promise.resolve(false);
  var d = {};
  CHAMPS.forEach(function(c){ d[c] = Array.isArray(donnees[c]) ? donnees[c] : []; });
  return tx('readwrite', function(s){ return s.put({ version: VERSION, uid: uid, quand: Date.now(), donnees: d }, cle(uid)); })
    .then(function(){ return true; }).catch(function(){ return false; });
};

// Efface TOUTES les copies (déconnexion, changement de compte)
window.hzSnapEffacer = function(){
  return tx('readwrite', function(s){ return s.clear(); }).then(function(){ return true; }).catch(function(){ return false; });
};
window.HZ_SNAP_CHAMPS = CHAMPS;
})();
