// ============================================================
// PORTAIL MEMBRE : inscription, connexion, attente de confirmation
// Cette page ne charge RIEN de la Super App. La protection est dans la base (RLS).
// Adresse d'invitation : membre.html?a=IDENTIFIANT_DE_L_ADMIN
// ============================================================
(function(){
  var SUPABASE_URL = 'https://lzxvktkryxizclkdetaa.supabase.co';
  var SUPABASE_KEY = 'sb_publishable_L4Udla2VCbZsNjdm9IRuJw_ExshPrPc';
  var sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
  var app = document.getElementById('app');
  var qui = document.getElementById('qui');
  var UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  var CLE_ADMIN = 'portail_admin';
  var sondage = null;
  var courant = null;   // { user, membre }

  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return { '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]; }); }
  function lire(k){ try { return localStorage.getItem(k); } catch(e){ return null; } }
  function ecrire(k, v){ try { if(v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch(e){} }

  // L'admin qui a invité : lu dans l'adresse, puis gardé (le lien de confirmation e-mail peut le perdre)
  function adminId(){
    try {
      var a = new URLSearchParams(location.search).get('a');
      if(a && UUID.test(a)){ ecrire(CLE_ADMIN, a.toLowerCase()); return a.toLowerCase(); }
    } catch(e){}
    var s = lire(CLE_ADMIN);
    return s && UUID.test(s) ? s : null;
  }

  function erreurFr(e){
    var m = String((e && e.message) || e || '').toLowerCase();
    if(m.indexOf('invalid login') >= 0) return 'E-mail ou mot de passe incorrect.';
    if(m.indexOf('not confirmed') >= 0) return 'Confirme d\'abord ton e-mail : ouvre le message que tu as reçu.';
    if(m.indexOf('already registered') >= 0 || m.indexOf('already been registered') >= 0) return 'Un compte existe déjà avec cet e-mail. Utilise « Se connecter ».';
    if(m.indexOf('password') >= 0 && (m.indexOf('least') >= 0 || m.indexOf('weak') >= 0 || m.indexOf('short') >= 0)) return 'Mot de passe trop faible : au moins 8 caractères.';
    if(m.indexOf('rate limit') >= 0 || m.indexOf('too many') >= 0) return 'Trop d\'essais. Attends une minute puis réessaie.';
    if(m.indexOf('valid email') >= 0 || m.indexOf('invalid email') >= 0) return 'Cette adresse e-mail n\'est pas valide.';
    if(m.indexOf('failed to fetch') >= 0 || m.indexOf('network') >= 0) return 'Pas de connexion. Vérifie internet puis réessaie.';
    return 'Une erreur est survenue. Réessaie dans un instant.';
  }

  function vue(html){ app.innerHTML = html; }
  function msg(id, texte, type){ var el = document.getElementById(id); if(el) el.innerHTML = texte ? '<div class="msg ' + (type || '') + '">' + esc(texte) + '</div>' : ''; }
  function arreterSondage(){ if(sondage){ clearInterval(sondage); sondage = null; } }

  // ---------- Connexion / inscription ----------
  function vueAuth(mode, info){
    arreterSondage(); courant = null; qui.textContent = '';
    var ins = mode === 'inscription';
    var lien = adminId();
    vue('<div class="card"><h1>' + (ins ? 'Créer mon compte' : 'Se connecter') + '</h1>' +
      '<p>' + (ins ? 'Ton compte restera sans accès jusqu\'à la confirmation de Henzo.' : 'Entre ton e-mail et ton mot de passe.') + '</p>' +
      '<div class="tabs"><button class="tab' + (ins ? '' : ' on') + '" data-m="connexion">Se connecter</button><button class="tab' + (ins ? ' on' : '') + '" data-m="inscription">Créer un compte</button></div>' +
      '<form id="f" novalidate>' +
      (ins ? '<label for="nom">Ton prénom et nom</label><input id="nom" autocomplete="name" maxlength="80">' : '') +
      '<label for="em">E-mail</label><input id="em" type="email" autocomplete="email" inputmode="email">' +
      '<label for="pw">Mot de passe' + (ins ? ' (8 caractères minimum)' : '') + '</label><input id="pw" type="password" autocomplete="' + (ins ? 'new-password' : 'current-password') + '">' +
      '<button class="btn" id="go" type="submit">' + (ins ? 'Créer mon compte' : 'Entrer') + '</button></form>' +
      '<div id="m"></div></div>' +
      (!lien ? '<div class="card"><p>Pour rejoindre l\'équipe, utilise le lien que Henzo t\'a envoyé. Sans ce lien, ta demande ne peut pas arriver jusqu\'à lui.</p></div>' : ''));
    if(info) msg('m', info.texte, info.type);
    Array.prototype.forEach.call(app.querySelectorAll('.tab'), function(b){ b.onclick = function(){ vueAuth(b.getAttribute('data-m')); }; });
    document.getElementById('f').onsubmit = function(ev){ ev.preventDefault(); envoyer(ins); };
  }

  async function envoyer(ins){
    var em = (document.getElementById('em').value || '').trim();
    var pw = document.getElementById('pw').value || '';
    var nom = ins ? (document.getElementById('nom').value || '').trim() : '';
    var go = document.getElementById('go');
    if(!em || !pw){ msg('m', 'Remplis ton e-mail et ton mot de passe.', 'bad'); return; }
    if(ins && !nom){ msg('m', 'Écris ton prénom et nom.', 'bad'); return; }
    if(ins && pw.length < 8){ msg('m', 'Le mot de passe doit avoir au moins 8 caractères.', 'bad'); return; }
    go.disabled = true; msg('m', '');
    try {
      if(ins){
        var r = await sb.auth.signUp({ email: em, password: pw, options: { data: { nom: nom }, emailRedirectTo: location.origin + location.pathname } });
        if(r.error) throw r.error;
        if(!r.data.session){
          vue('<div class="card"><span class="etat">E-mail à confirmer</span><h1>Vérifie ta boîte mail</h1><p>Nous avons envoyé un message à <b>' + esc(em) + '</b>. Ouvre-le et touche le lien pour confirmer ton adresse.</p><p>Ensuite, ta demande sera envoyée à Henzo.</p><button class="btn sec" id="retour">Retour</button></div>');
          document.getElementById('retour').onclick = function(){ vueAuth('connexion'); };
          return;
        }
        return demarrer(r.data.session.user);
      }
      var s = await sb.auth.signInWithPassword({ email: em, password: pw });
      if(s.error) throw s.error;
      demarrer(s.data.user);
    } catch(e){ msg('m', erreurFr(e), 'bad'); go.disabled = false; }
  }

  // ---------- Après connexion : retrouver ou créer la demande ----------
  async function demarrer(user){
    vue('<div class="card"><p>Chargement...</p></div>');
    try {
      var adm = adminId();
      var r = await sb.from('portail_membres').select('*').eq('membre_id', user.id);
      if(r.error) throw r.error;
      var liste = r.data || [];
      var m = null;
      for(var i = 0; i < liste.length; i++){ if(!adm || liste[i].admin_id === adm){ m = liste[i]; break; } }
      if(!m && !adm && liste.length) m = liste[0];
      if(!m){
        if(!adm) return vueSansLien(user);
        if(adm === user.id) return vueMessage(user, 'Compte principal', 'Ce compte est celui de Henzo. Le portail est réservé aux membres de l\'équipe : utilise l\'application habituelle.');
        var meta = user.user_metadata || {};
        var ins = await sb.from('portail_membres').insert({ admin_id: adm, membre_id: user.id, nom: meta.nom || '', email: user.email }).select().single();
        if(ins.error) throw ins.error;
        m = ins.data;
      }
      courant = { user: user, membre: m };
      qui.textContent = m.nom || user.email || '';
      afficher();
      arreterSondage();
      sondage = setInterval(rafraichir, 20000);
    } catch(e){
      vue('<div class="card"><h1>Oups</h1><p>' + esc(erreurFr(e)) + '</p><button class="btn" id="re">Réessayer</button><button class="lien" id="so">Se déconnecter</button></div>');
      document.getElementById('re').onclick = function(){ demarrer(user); };
      document.getElementById('so').onclick = sortir;
    }
  }

  // Retrait ou refus pris en compte vite : on relit son état régulièrement et au retour sur la page
  async function rafraichir(){
    if(!courant) return;
    try {
      var r = await sb.from('portail_membres').select('*').eq('id', courant.membre.id).maybeSingle();
      if(r.error) return;
      if(!r.data){ if(courant.affiche !== 'retire'){ courant.membre = { id: courant.membre.id, statut: 'retire', nom: courant.membre.nom }; afficher(); } return; }
      var change = r.data.statut !== courant.affiche;   // ce qui est réellement à l'écran
      courant.membre = r.data;
      if(change || r.data.statut === 'accepte') afficher();
    } catch(e){}
  }
  document.addEventListener('visibilitychange', function(){ if(!document.hidden) rafraichir(); });

  function vueSansLien(user){
    qui.textContent = user.email || '';
    vue('<div class="card"><span class="etat">Lien manquant</span><h1>Il manque ton lien d\'invitation</h1><p>Ton compte existe, mais on ne sait pas à quelle équipe il doit se rattacher.</p><p>Demande à Henzo de t\'envoyer son lien d\'invitation, ouvre-le, puis reconnecte-toi.</p><button class="btn sec" id="so">Se déconnecter</button></div>');
    document.getElementById('so').onclick = sortir;
  }
  function vueMessage(user, etat, texte){
    qui.textContent = user.email || '';
    vue('<div class="card"><span class="etat">' + esc(etat) + '</span><h1>' + esc(etat) + '</h1><p>' + esc(texte) + '</p><button class="btn sec" id="so">Se déconnecter</button></div>');
    document.getElementById('so').onclick = sortir;
  }

  // ---------- Écrans selon l'état ----------
  function afficher(){
    var m = courant && courant.membre; if(!m) return;
    courant.affiche = m.statut;
    var bout = '<button class="btn sec" id="maj">Vérifier maintenant</button><button class="lien" id="so">Se déconnecter</button>';
    if(m.statut === 'en_attente'){
      vue('<div class="card"><span class="etat">En attente</span><h1>Demande envoyée</h1><p>Ton compte est créé. <b>Henzo doit maintenant le confirmer.</b></p><p>Tant que ce n\'est pas fait, tu n\'as accès à rien. Cette page se met à jour toute seule dès qu\'il a répondu.</p>' + bout + '</div>');
    } else if(m.statut === 'refuse'){
      vue('<div class="card"><span class="etat bad">Refusée</span><h1>Demande refusée</h1><p>Henzo n\'a pas accepté cette demande. Contacte-le directement si tu penses que c\'est une erreur.</p><button class="lien" id="so">Se déconnecter</button></div>');
    } else if(m.statut === 'retire'){
      vue('<div class="card"><span class="etat bad">Accès retiré</span><h1>Ton accès a été retiré</h1><p>Tu ne peux plus voir les éléments de l\'équipe. Contacte Henzo pour plus d\'informations.</p><button class="lien" id="so">Se déconnecter</button></div>');
    } else if(m.statut === 'accepte'){
      espace();
      return;
    }
    var maj = document.getElementById('maj'); if(maj) maj.onclick = function(){ maj.disabled = true; rafraichir().then(function(){ maj.disabled = false; }); };
    var so = document.getElementById('so'); if(so) so.onclick = sortir;
  }

  // Mon espace : l'écran complet (checklist à cocher) arrive à l'étape 5
  async function espace(){
    var r = await sb.rpc('portail_mes_seances');
    var l = (r && r.data) || [];
    var h = '<div class="card"><span class="etat ok">Accès confirmé</span><h1>Mon espace</h1>';
    if(!l.length) h += '<p>Henzo ne t\'a encore partagé aucune séance. Elles apparaîtront ici.</p>';
    else {
      h += '<p>Séances partagées avec toi :</p>';
      l.forEach(function(s){
        h += '<div class="seance"><b>' + esc(s.titre || 'Séance') + '</b><span>' + esc([s.date_evt, s.heure, s.lieu].filter(Boolean).join(' - ')) + '</span></div>';
      });
    }
    h += '<button class="lien" id="so">Se déconnecter</button></div>';
    if(!courant || courant.membre.statut !== 'accepte') return;
    vue(h);
    document.getElementById('so').onclick = sortir;
  }

  async function sortir(){
    arreterSondage();
    try { await sb.auth.signOut(); } catch(e){}
    vueAuth('connexion');
  }

  // ---------- Démarrage ----------
  (async function(){
    adminId();
    try {
      var s = await sb.auth.getSession();
      if(s && s.data && s.data.session) return demarrer(s.data.session.user);
    } catch(e){}
    vueAuth(adminId() ? 'inscription' : 'connexion');
  })();
})();
