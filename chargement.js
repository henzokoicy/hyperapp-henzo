// ============================================================
// CHARGEMENT.JS - Écran de chargement : de 0 à 100 %, aux couleurs de l'app
// Le pourcentage est la moyenne de DEUX vrais chantiers qui avancent en même temps :
//   1. les fichiers de l'app (comptés au fur et à mesure qu'ils arrivent)           = 50 %
//   2. la session et les données (connexion, profil, 9 tables, mise en place)        = 50 %
// Il ne ferme l'écran que quand les deux sont terminés : on ne voit jamais l'app à moitié montée.
// Les autres fichiers appellent hzChargement.etape(pourcentage, texte) puis hzChargement.fin().
// Sécurité : si quelque chose bloque, l'écran se ferme tout seul (8 s après les données, 20 s au maximum).
// ============================================================
(function(){
  var el = document.getElementById('loadingScreen');
  if(!el) return;
  var fill = el.querySelector('.ld-fill'), nb = el.querySelector('.ld-pct b'), txt = el.querySelector('.ld-txt');
  var cible = 0, affiche = 0, sorti = false;
  var ATTENDU = 85;                         // nombre de fichiers environ
  var total = 0, fait = 0, dernier = performance.now();
  var dp = 0, etapeTxt = '', donneesFinies = false, tFin = 0;

  // 1. Les fichiers de l'app : on compte ceux qui arrivent et ceux qui ont fini
  function suivre(s){
    if(!s || s.tagName !== 'SCRIPT' || !s.src || s.getAttribute('data-ld')) return;
    s.setAttribute('data-ld', '1');
    total++; dernier = performance.now();
    var f = function(){ fait++; dernier = performance.now(); };
    s.addEventListener('load', f); s.addEventListener('error', f);
  }
  try {
    new MutationObserver(function(ms){
      ms.forEach(function(m){ Array.prototype.forEach.call(m.addedNodes, suivre); });
    }).observe(document.documentElement, { childList: true, subtree: true });
  } catch(e){}
  function fichiers(){            // 0 à 1 ; vaut 1 seulement quand plus rien n'arrive depuis un moment
    if(document.readyState === 'complete' && fait >= total && performance.now() - dernier > 120) return 1;
    return Math.min(0.97, fait / Math.max(total, ATTENDU));
  }

  function texteAffiche(sp){
    if(donneesFinies && sp < 1) return 'Mise en place de ton espace...';
    if(dp > 0 && sp >= dp - 0.25) return etapeTxt || 'Chargement...';
    return 'Chargement de l\'application...';
  }
  function dessiner(){
    if(sorti) return;
    var sp = fichiers();
    var p = Math.round(100 * (0.5 * sp + 0.5 * dp));
    if(p > cible) cible = Math.min(100, p);                       // ne redescend jamais
    var ecart = cible - affiche;
    if(ecart > 0.05) affiche += donneesFinies ? Math.max(8, ecart * 0.7) : Math.max(1.5, ecart * 0.3); else affiche = cible;   // tout est prêt : on finit vite
    var v = Math.round(affiche);
    if(nb && nb.textContent !== String(v)) nb.textContent = v;
    if(fill) fill.style.width = affiche.toFixed(1) + '%';
    el.setAttribute('aria-valuenow', String(v));
    var t = texteAffiche(sp);
    if(txt && txt.textContent !== t && !(donneesFinies && sp >= 1)) txt.textContent = t;
    if(donneesFinies && sp >= 1){
      cible = 100;
      if(txt) txt.textContent = 'C\'est prêt';
      return sortir(false);   // tout est prêt : on ferme tout de suite, sans attendre que la barre arrive au bout
    }
    requestAnimationFrame(dessiner);
  }
  function sortir(vite){
    if(sorti) return;
    sorti = true;
    if(!vite){ if(nb) nb.textContent = '100'; if(fill) fill.style.width = '100%'; }   // écran de connexion : on ne montre pas 100 % pour rien
    el.classList.add('sortie');
    setTimeout(function(){ el.classList.add('hidden'); el.classList.remove('sortie'); }, 180);
  }

  window.hzChargement = {
    // p : l'ancien repère de 45 à 100 ; on le convertit en avancement des données (0 à 1)
    etape: function(p, t){
      var v = Math.max(0, Math.min(1, (p - 45) / 55));
      if(v > dp){ dp = v; if(t) etapeTxt = t; }
    },
    // fin(true) : on ferme tout de suite (écran de connexion) ; sinon on attend que tout soit prêt
    fin: function(vite){
      if(vite){ sortir(true); return; }
      dp = 1; donneesFinies = true; tFin = performance.now();
      setTimeout(function(){ if(!sorti) sortir(false); }, 3000);   // ne bloque jamais (fichiers lents, onglet en arrière-plan...)
    }
  };
  setTimeout(function(){ if(!sorti) sortir(true); }, 10000);        // sécurité absolue
  etapeTxt = 'Démarrage...'; if(txt) txt.textContent = 'Démarrage...';
  requestAnimationFrame(dessiner);
})();
