// ============================================================
// APP.JS - Coeur de l'app + connexion Supabase
// ============================================================

const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

// ============================================================
// VARIABLES GLOBALES
// ============================================================
let txs           = [];
let coffres       = [];
let clients       = [];
let shoots        = [];
let reminders     = [];
let savedIdeas    = [];
let inspirations  = [];
let notes         = [];
let goalReminders = [];

let currentType        = 'depense';
let editingCoffreId    = null;
let depositingCoffreId = null;
let editingShootId     = null;
let editingClientId    = null;

// ============================================================
// OUTILS
// ============================================================
const fmt      = n => new Intl.NumberFormat('fr-FR').format(Math.round(n)) + ' ' + CURRENCY;
const todayStr = () => new Date().toISOString().slice(0,10);
const monthKey = d => (d || todayStr()).slice(0,7);
// Échappe le texte saisi (noms, notes, catégories...) avant de l'afficher en HTML
function escH(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
// Liens saisis par l'utilisateur : seulement http(s), jamais javascript: ou data:
function urlSure(u){ u = String(u == null ? '' : u).trim(); if(!u) return ''; if(/^(https?:)?\/\//i.test(u)) return u; if(/^[a-z][a-z0-9+.-]*:/i.test(u)) return ''; return 'https://' + u.replace(/^\/+/, ''); }

// 🆕 Urgence d'une séance (Aujourd'hui / Demain / Dans N jours...), utilisé
// par la liste des séances et par le bandeau "Prochaines séances" du Tableau.
function urgenceSeance(dateStr){
  if(!dateStr) return '';
  const cible = new Date(dateStr);
  if(isNaN(cible.getTime())) return '';
  const now = new Date();
  const jC = new Date(cible.getFullYear(), cible.getMonth(), cible.getDate());
  const jN = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diff = Math.round((jC - jN) / (1000*60*60*24));
  if(diff === 0) return "Aujourd'hui";
  if(diff === 1) return 'Demain';
  if(diff === -1) return 'Hier';
  if(diff > 1 && diff <= 7) return `Dans ${diff} jours`;
  if(diff < -1 && diff >= -7) return `Il y a ${-diff} jours`;
  return '';
}

// ============================================================
// PROFIL UTILISATEUR
// ============================================================
function getProfileKey(email){
  return 'user_profile_' + (email || 'anon');
}

function getUserProfile(email){
  try {
    const raw = localStorage.getItem(getProfileKey(email));
    return raw ? JSON.parse(raw) : { displayName: '', bio: '', avatarEmoji: '' };
  } catch(e){
    return { displayName: '', bio: '', avatarEmoji: '' };
  }
}

function saveUserProfile(email, profile){
  localStorage.setItem(getProfileKey(email), JSON.stringify(profile));
}

function getInitials(email, displayName){
  const name = displayName || email || '?';
  if(name.includes('@')) return name.charAt(0).toUpperCase();
  const parts = name.trim().split(/\s+/);
  if(parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return name.substring(0, 2).toUpperCase();
}

async function loadProfileFromSupabase(){
  try {
    const user = await getCurrentUser();
    if(!user) return;

    const { data, error } = await sb.from('user_settings')
      .select('user_profile')
      .eq('user_id', user.id)
      .maybeSingle();

    if(error || !data || !data.user_profile) return;

    const profile = data.user_profile;
    localStorage.setItem(getProfileKey(user.email), JSON.stringify(profile));
    updateUserDisplay(user);
    console.log('Profil synchronisé depuis Supabase');
  } catch(e){
    console.warn('loadProfileFromSupabase:', e);
  }
}

// ============================================================
// AUTHENTIFICATION
// ============================================================
async function getCurrentUser(){
  const { data: { session } } = await sb.auth.getSession();
  return session?.user || null;
}

async function handleLogin(){
  const email    = document.getElementById('loginEmail').value.trim();
  const password = document.getElementById('loginPassword').value;
  const msg      = document.getElementById('loginMessage');

  msg.style.color = 'var(--red)';
  msg.textContent = '';

  if(!email || !password){
    msg.textContent = 'Remplis tous les champs.';
    return;
  }

  const { error } = await sb.auth.signInWithPassword({ email, password });
  if(error){
    msg.textContent = error.message;
    return;
  }

  await startApp();
}

async function handleSignUp(){
  const email    = document.getElementById('loginEmail').value.trim();
  const password = document.getElementById('loginPassword').value;
  const msg      = document.getElementById('loginMessage');

  msg.style.color = 'var(--red)';
  msg.textContent = '';

  if(!email || !password){
    msg.textContent = 'Remplis tous les champs.';
    return;
  }

  if(password.length < 6){
    msg.textContent = 'Mot de passe : 6 caractères minimum.';
    return;
  }

  const { data, error } = await sb.auth.signUp({ email, password });
  if(error){
    msg.textContent = error.message;
    return;
  }

  if(data.session){
    await startApp();
  } else {
    msg.style.color = 'var(--green)';
    msg.textContent = 'Compte créé ! Vérifie ton email pour confirmer.';
  }
}

async function handleLogout(){
  if(!await agConfirm('Se déconnecter ?')) return;

  try {
    const OneSignal = window.OneSignal;
    if(OneSignal) await OneSignal.logout();
  } catch(e){
    console.warn(e);
  }

  try { if(typeof hzSnapEffacer === 'function') await hzSnapEffacer(); } catch(e){}   // la copie des données de cet appareil est effacée
  await sb.auth.signOut();
  location.reload();
}
// ============================================================
// AFFICHER / MASQUER LE MOT DE PASSE
// ============================================================
function togglePasswordVisibility(){
  const input = document.getElementById('loginPassword');
  const btn = document.getElementById('togglePwdBtn');
  if(!input || !btn) return;

  if(input.type === 'password'){
    input.type = 'text';
    btn.textContent = '🙈';
  } else {
    input.type = 'password';
    btn.textContent = '👁️';
  }
}

// ============================================================
// MOT DE PASSE OUBLIÉ
// ============================================================
async function handleForgotPassword(){
  const email = document.getElementById('loginEmail').value.trim();
  const msg = document.getElementById('loginMessage');

  if(!email){
    msg.style.color = 'var(--red)';
    msg.textContent = 'Renseigne d\'abord ton email.';
    return;
  }

  try {
    const { error } = await sb.auth.resetPasswordForEmail(email, {
      redirectTo: 'https://superapp.henzostudio.com'
    });

    if(error){
      msg.style.color = 'var(--red)';
      msg.textContent = error.message;
      return;
    }

    msg.style.color = 'var(--green)';
    msg.textContent = '📧 Email envoyé ! Vérifie ta boîte (et tes spams).';
  } catch(e){
    msg.style.color = 'var(--red)';
    msg.textContent = 'Erreur : ' + e.message;
  }
}
// ============================================================
// CHARGEMENT DES DONNÉES
// ============================================================
async function loadAllData(){
  const user = await getCurrentUser();
  if(!user) return;

  const [txRes, goalRes, clientRes, shootRes, reminderRes, ideaRes, inspRes, noteRes, goalRemRes] = await Promise.all([
    sb.from('transactions').select('*').order('date', {ascending:false}),
    sb.from('goals').select('*').order('created_at', {ascending:false}),
    sb.from('clients').select('*').order('created_at', {ascending:false}),
    sb.from('shoots').select('*').order('date', {ascending:false}),
    sb.from('reminders').select('*').order('created_at', {ascending:true}),
    sb.from('saved_ideas').select('*').order('created_at', {ascending:false}),
    sb.from('inspirations').select('*').order('created_at', {ascending:false}),
    sb.from('notes').select('*').order('created_at', {ascending:false}),
    sb.from('goal_reminders').select('*').order('created_at', {ascending:false})
  ]);

  // Une réponse en erreur (réseau coupé...) ne vide JAMAIS ce qui est déjà affiché
  if(!txRes.error)      txs           = txRes.data       || [];
  if(!goalRes.error)    coffres       = goalRes.data     || [];
  if(!clientRes.error)  clients       = clientRes.data   || [];
  if(!shootRes.error)   shoots        = shootRes.data    || [];
  if(!reminderRes.error) reminders    = reminderRes.data || [];
  if(!ideaRes.error)    savedIdeas    = ideaRes.data     || [];
  if(!inspRes.error)    inspirations  = inspRes.data     || [];
  if(!noteRes.error)    notes         = noteRes.data     || [];
  if(!goalRemRes.error) goalReminders = goalRemRes.data  || [];

  // Copie sur cet appareil pour le prochain démarrage instantané (seulement si tout est arrivé sans erreur)
  const toutOk = [txRes, goalRes, clientRes, shootRes, reminderRes, ideaRes, inspRes, noteRes, goalRemRes].every(r => r && !r.error);
  if(toutOk && typeof hzSnapEcrire === 'function'){
    try { hzSnapEcrire(user.id, { txs, coffres, clients, shoots, reminders, savedIdeas, inspirations, notes, goalReminders }); } catch(e){}
  }
}

// Mise à jour en arrière-plan après un démarrage instantané : vraies données du serveur, puis l'écran se rafraîchit
async function hzActualiserEnFond(){
  try {
    await loadAllData();
    const ecrit = document.activeElement && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
    const feuille = typeof otSheetOpen === 'function' && otSheetOpen();
    if(!ecrit && !feuille && typeof refreshAll === 'function'){
      const y = window.scrollY;
      refreshAll();
      window.scrollTo(0, y);
    }
  } catch(e){ console.warn('mise à jour en arrière-plan', e); }
}

// ============================================================
// HELPERS SUPABASE
// ============================================================
async function dbInsert(table, data){
  const user = await getCurrentUser();
  if(!user) return null;

  const { data: result, error } = await sb.from(table)
    .insert({ ...data, user_id: user.id })
    .select()
    .single();

  if(error){
    console.error(error);
    alert('Erreur : ' + error.message);
    return null;
  }
  return result;
}

async function dbUpdate(table, id, data){
  const { data: result, error } = await sb.from(table)
    .update(data)
    .eq('id', id)
    .select()
    .single();

  if(error){
    console.error(error);
    alert('Erreur : ' + error.message);
    return null;
  }
  return result;
}

async function dbDelete(table, id){
  const { error } = await sb.from(table).delete().eq('id', id);
  if(error){
    console.error(error);
    alert('Erreur : ' + error.message);
    return false;
  }
  return true;
}

// ============================================================
// DÉMARRAGE
// ============================================================
async function startApp(){
  document.body.classList.remove('logged-out');

  const todayEl = document.getElementById('today');
  if(todayEl){
    todayEl.textContent = new Date().toLocaleDateString('fr-FR', {
      weekday:'long', day:'numeric', month:'long', year:'numeric'
    });
  }

  const L = window.hzChargement;           // écran de chargement (chargement.js) : 0 à 100 %
  const user = await getCurrentUser();

  // Démarrage instantané : si cet appareil garde une copie de tes données, on s'en sert tout de suite
  // et on les met à jour en arrière-plan (snap-donnees.js). Sinon (1re ouverture) : chargement normal.
  let snap = null;
  if(user && typeof hzSnapLire === 'function'){ try { snap = await hzSnapLire(user.id); } catch(e){ snap = null; } }

  if(user){
    if(snap){
      updateUserDisplay(user);
      loadProfileFromSupabase();           // le profil se met à jour sans qu'on l'attende
    } else {
      if(L) L.etape(60, 'Ouverture de ton profil...');
      await loadProfileFromSupabase();
      updateUserDisplay(user);
    }
  }

  if(snap){
    const d = snap.donnees || {};
    txs = d.txs || []; coffres = d.coffres || []; clients = d.clients || []; shoots = d.shoots || [];
    reminders = d.reminders || []; savedIdeas = d.savedIdeas || []; inspirations = d.inspirations || [];
    notes = d.notes || []; goalReminders = d.goalReminders || [];
    if(L) L.etape(92, 'Mise en place de ton espace...');
    init();
    restoreLastTab();
    hzActualiserEnFond();                  // sans attendre : les vraies données arrivent et l'écran se met à jour
    return;
  }

  if(L) L.etape(70, 'Chargement de tes données...');
  await loadAllData();
  if(L) L.etape(92, 'Mise en place de ton espace...');
  init();
  restoreLastTab();
}

function showLogin(){
  document.body.classList.add('logged-out');
}

// ============================================================
// AFFICHAGE DU PROFIL
// ============================================================
function updateUserDisplay(user){
  const email       = user?.email || '';
  const profile     = getUserProfile(email);
  const displayName = profile.displayName || email.split('@')[0] || 'Utilisateur';
  const initials    = getInitials(email, profile.displayName);
  const avatarContent = profile.avatarEmoji || initials;

  // Header
  const av = document.getElementById('userAvatar');
  const nm = document.getElementById('userNameDisplay');
  if(av) av.textContent = avatarContent;
  if(nm) nm.textContent = displayName;

  // Dropdown
  const avL = document.getElementById('userAvatarLarge');
  const nmL = document.getElementById('userNameLarge');
  const emL = document.getElementById('userEmail');
  if(avL) avL.textContent = avatarContent;
  if(nmL) nmL.textContent = displayName;
  if(emL) emL.textContent = email;

  // Drawer
  const avD = document.getElementById('drawerAvatar');
  const nmD = document.getElementById('drawerName');
  const emD = document.getElementById('drawerEmail');
  if(avD) avD.textContent = avatarContent;
  if(nmD) nmD.textContent = displayName;
  if(emD) emD.textContent = email;
}

// ============================================================
// MENU UTILISATEUR
// ============================================================
function toggleUserMenu(event){
  if(event) event.stopPropagation();
  const dd = document.getElementById('userDropdown');
  if(dd) dd.classList.toggle('show');
}

function closeUserMenu(){
  const dd = document.getElementById('userDropdown');
  if(dd) dd.classList.remove('show');
}

document.addEventListener('click', (e) => {
  const menu = document.querySelector('.user-menu');
  if(menu && !menu.contains(e.target)) closeUserMenu();
});

// ============================================================
// TIROIR LATÉRAL
// ============================================================
function openDrawer(){
  const drawer   = document.getElementById('sideDrawer');
  const backdrop = document.getElementById('drawerBackdrop');
  if(drawer) drawer.classList.add('open');
  if(backdrop) backdrop.classList.add('show');
  document.body.style.overflow = 'hidden';
  syncDrawerActive();
}

function closeDrawer(){
  const drawer   = document.getElementById('sideDrawer');
  const backdrop = document.getElementById('drawerBackdrop');
  if(drawer) drawer.classList.remove('open');
  if(backdrop) backdrop.classList.remove('show');
  document.body.style.overflow = '';
}

function syncDrawerActive(){
  const active = localStorage.getItem('active_tab') || 'dash';
  document.querySelectorAll('.drawer-nav').forEach(btn => {
    const t = btn.getAttribute('data-tab');
    if(t === active){
      btn.classList.add('active');
      const g = btn.closest('details.drawer-grp'); if(g && !g.open) g.open = true; // le groupe de la page affichée reste ouvert
    } else btn.classList.remove('active');
  });
}

function drawerNavigate(tab){
  const btn = document.querySelector(`.tabs .tab-btn[data-tab="${tab}"]`);
  if(btn){
    showTab(tab, btn);
  } else {
    const allBtns = document.querySelectorAll('.tabs button');
    for(const b of allBtns){
      const onclick = b.getAttribute('onclick') || '';
      if(onclick.includes(`'${tab}'`)){
        showTab(tab, b);
        break;
      }
    }
  }
  syncDrawerActive();
  closeDrawer();
}

function drawerAction(action){
  closeDrawer();
  setTimeout(() => {
    switch(action){
      case 'addRevenue':  openRevenueModal(); break;
      case 'addTx':       openModal(); break;
      case 'addClient':   openClientModal(); break;
      case 'addShoot':    openShootModal(); break;
      case 'addGoal':     openCoffreModal(); break;
      case 'addNote':     openNoteModal(); break;
      case 'proforma':    if(typeof pfOuvrir === 'function') pfOuvrir(); else if(typeof agToast === 'function') agToast('Chargement en cours... réessaie dans un instant'); break;
      case 'analyze':     drawerNavigate('ia'); break;
      case 'profile':     openProfileModal(); break;
      case 'preferences': openPreferencesModal(); break;
      case 'about':       openAboutModal(); break;
      case 'logout':      handleLogout(); break;
    }
  }, 250);
}

function openQuickAdd(){
  closeUserMenu();
  openModal();
}

// ============================================================
// MODAL PROFIL
// ============================================================
async function openProfileModal(){
  closeUserMenu();
  const user = await getCurrentUser();
  if(!user) return;

  const email   = user.email || '';
  const profile = getUserProfile(email);

  document.getElementById('profileName').value    = profile.displayName || '';
  document.getElementById('profileBio').value     = profile.bio || '';
  document.getElementById('profileEmail').value   = email;
  document.getElementById('profileCreated').value = user.created_at
    ? new Date(user.created_at).toLocaleDateString('fr-FR', { day:'2-digit', month:'long', year:'numeric' })
    : 'Non disponible';

  const preview = document.getElementById('profileAvatarPreview');
  preview.textContent = profile.avatarEmoji || getInitials(email, profile.displayName);

  document.getElementById('profileModalBg').classList.add('show');
}

function closeProfileModal(){
  document.getElementById('profileModalBg').classList.remove('show');
}

async function saveProfile(){
  const user = await getCurrentUser();
  if(!user) return;

  const displayName = document.getElementById('profileName').value.trim();
  const bio         = document.getElementById('profileBio').value.trim();

  const profile = getUserProfile(user.email);
  profile.displayName = displayName;
  profile.bio         = bio;

  saveUserProfile(user.email, profile);
  updateUserDisplay(user);

  try {
    await sb.from('user_settings').upsert(
      { user_id: user.id, user_profile: profile },
      { onConflict: 'user_id' }
    );
  } catch(e){
    console.warn('saveProfile sync:', e);
  }

  closeProfileModal();
  alert('Profil enregistré et synchronisé !');
}

async function changeAvatar(){
  const emojis = ['😎','📸','🔥','🚀','💪','⭐','🎯','💎','🏆','🌟','⚡','🎨','🎬','💼','🦁','🐺','🌞','🍀','🎁','👑'];
  let msg = 'Choisis un emoji (ou tape 0 pour revenir aux initiales) :\n\n';
  emojis.forEach((e, i) => msg += (i+1) + '. ' + e + '   ');
  msg += '\n\nNuméro (1-' + emojis.length + ') ou 0 :';

  const choice = await agPrompt(msg, '');
  if(choice === null) return;

  getCurrentUser().then(async (user) => {
    if(!user) return;

    const profile = getUserProfile(user.email);

    if(choice === '0'){
      profile.avatarEmoji = '';
    } else {
      const n = parseInt(choice);
      if(n >= 1 && n <= emojis.length){
        profile.avatarEmoji = emojis[n-1];
      } else {
        return;
      }
    }

    saveUserProfile(user.email, profile);
    updateUserDisplay(user);

    try {
      await sb.from('user_settings').upsert(
        { user_id: user.id, user_profile: profile },
        { onConflict: 'user_id' }
      );
    } catch(e){
      console.warn('changeAvatar sync:', e);
    }

    const preview = document.getElementById('profileAvatarPreview');
    if(preview){
      preview.textContent = profile.avatarEmoji || getInitials(user.email, profile.displayName);
    }
  });
}

// ============================================================
// MODAL PRÉFÉRENCES
// ============================================================
async function openPreferencesModal(){
  closeUserMenu();

  let prefs = {};
  try {
    const user = await getCurrentUser();
    if(user){
      const { data } = await sb.from('user_settings')
        .select('user_preferences')
        .eq('user_id', user.id)
        .maybeSingle();
      if(data && data.user_preferences) prefs = data.user_preferences;
    }
  } catch(e){
    console.warn(e);
  }

  if(!prefs.currency && !prefs.savingsTarget){
    prefs = JSON.parse(localStorage.getItem('user_preferences') || '{}');
  }

  document.getElementById('prefCurrency').value      = prefs.currency || CURRENCY || 'FCFA';
  document.getElementById('prefSavingsTarget').value = prefs.savingsTarget !== undefined ? prefs.savingsTarget : 20;

  document.getElementById('preferencesModalBg').classList.add('show');
}

function closePreferencesModal(){
  document.getElementById('preferencesModalBg').classList.remove('show');
}

async function savePreferences(){
  // On ne change que ces 2 reglages : les autres (notifications, theme, tarifs...) sont gardes
  const patch = {
    currency:      document.getElementById('prefCurrency').value,
    savingsTarget: parseFloat(document.getElementById('prefSavingsTarget').value) || 20
  };

  let local = {};
  try { local = JSON.parse(localStorage.getItem('user_preferences') || '{}') || {}; } catch(e){ local = {}; }
  delete local.morningTime; delete local.middayTime; delete local.eveningTime;
  localStorage.setItem('user_preferences', JSON.stringify(Object.assign(local, patch)));

  let ok = true;
  try {
    const user = await getCurrentUser();
    if(user){
      const { data, error: e1 } = await sb.from('user_settings')
        .select('id,user_preferences').eq('user_id', user.id).maybeSingle();
      if(e1) throw e1;
      const prefs = Object.assign({}, (data && data.user_preferences) || {}, patch);
      delete prefs.morningTime; delete prefs.middayTime; delete prefs.eveningTime;
      const { error } = data
        ? await sb.from('user_settings').update({ user_preferences: prefs }).eq('id', data.id)
        : await sb.from('user_settings').upsert({ user_id: user.id, user_preferences: prefs }, { onConflict: 'user_id' });
      if(error) throw error;
    }
  } catch(e){
    console.warn('savePreferences sync:', e);
    ok = false;
  }

  closePreferencesModal();
  const msg = ok ? 'Préférences enregistrées et synchronisées !' : "Préférences gardées sur cet appareil, mais l'envoi en ligne a échoué. Vérifie ta connexion et réessaie.";
  if(typeof agAlert === 'function') await agAlert(msg); else alert(msg);
}

// ============================================================
// MODAL À PROPOS
// ============================================================
function openAboutModal(){
  closeUserMenu();
  document.getElementById('aboutModalBg').classList.add('show');
}

function closeAboutModal(){
  document.getElementById('aboutModalBg').classList.remove('show');
}

// ============================================================
// NAVIGATION
// ============================================================
function showTab(name, btn){
  localStorage.setItem('active_tab', name);

  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.tabs button').forEach(b => b.classList.remove('active'));
  document.getElementById('page-'+name).classList.add('active');
  if(btn) btn.classList.add('active');

  const titres = {
    dash:        'Intelligence Financière',
    historique:  '📜 Historique',
    objectifs:   '🎯 Mes Objectifs',
    photo:       'Photo & Clients',
    business:    '💡 Business',
    inspiration: '💫 Inspiration',
    notes:       '📝 Notes & À faire',
    motiv:       '🔥 Motivation',
    ia:          '🤖 Analyse IA',
    galerie:     '🖼️ Galerie clients'
  };
  document.getElementById('headerTitle').textContent = titres[name] || 'Henzo Studio';

  if(name === 'motiv' && typeof newQuote === 'function') newQuote();
  if(name === 'dash' && typeof renderDashboard === 'function') renderDashboard();
  if(name === 'historique' && typeof populateHistFilters === 'function'){
    populateHistFilters();
    if(typeof renderHistory === 'function') renderHistory();
  }
  if(name === 'inspiration' && typeof renderInspirations === 'function'){
    renderInspirations();
  }
  if(name === 'notes' && typeof renderNotes === 'function'){
    renderNotes();
  }
  if(name === 'objectifs' && typeof renderCoffres === 'function'){
    renderCoffres();
  }
  if(name === 'galerie' && typeof ouvrirOngletGalerie === 'function'){
    ouvrirOngletGalerie();
  }

  syncDrawerActive();
}

function restoreLastTab(){
  const saved = localStorage.getItem('active_tab');
  if(!saved || saved === 'dash') return;

  const buttons = document.querySelectorAll('.tabs button');
  for(const btn of buttons){
    const onclick = btn.getAttribute('onclick') || '';
    if(onclick.includes(`'${saved}'`)){
      showTab(saved, btn);
      return;
    }
  }
}

// ============================================================
// GALERIE CLIENTS (connexion automatique)
// ============================================================
let galeriePwdActuel = '';

async function getGaleriePwd(){
  try {
    const user = await getCurrentUser();
    console.log('[Galerie] utilisateur Super App connecté ?', !!user);
    if(user){
      const { data, error } = await sb.from('user_settings')
        .select('galerie_admin_pwd')
        .eq('user_id', user.id)
        .maybeSingle();
      console.log('[Galerie] lecture Supabase -> data:', data, 'erreur:', error);
      if(data && data.galerie_admin_pwd) return data.galerie_admin_pwd;
    }
  } catch(e){
    console.warn('[Galerie] getGaleriePwd a échoué:', e);
  }
  const local = localStorage.getItem('galerie_admin_pwd') || '';
  console.log('[Galerie] mot de passe trouvé en local (secours) ?', !!local);
  return local;
}

async function ouvrirOngletGalerie(){
  const pwd = await getGaleriePwd();
  console.log('[Galerie] mot de passe trouvé au total ?', !!pwd);
  galeriePwdActuel = pwd;

  const box   = document.getElementById('galerieConfigBox');
  const frame = document.getElementById('galerieFrame');
  if(box) box.style.display = pwd ? 'none' : 'block';

  if(frame && !frame.getAttribute('data-charge')){
    console.log('[Galerie] premier chargement du cadre vers', GALERIE_URL);
    frame.setAttribute('data-charge', '1');
    frame.onload = onGalerieFrameLoad;
    frame.src = GALERIE_URL;
  } else if(pwd){
    envoyerMotDePasseGalerie(pwd);
  }
}

function onGalerieFrameLoad(){
  console.log('[Galerie] cadre chargé/rechargé. Mot de passe en mémoire ?', !!galeriePwdActuel);
  if(galeriePwdActuel) envoyerMotDePasseGalerie(galeriePwdActuel);
}

function envoyerMotDePasseGalerie(pwd){
  const frame = document.getElementById('galerieFrame');
  if(!frame || !frame.contentWindow) return;
  console.log('[Galerie] envoi du mot de passe au cadre, vers l\'origine', GALERIE_ORIGIN);
  // 🆕 On envoie aussi la liste des clients (nom, téléphone, dernière séance)
  // en même temps que le mot de passe : galerie-clients peut ainsi proposer
  // de choisir un client existant plutôt que de retaper son nom et son
  // numéro à la main à chaque nouvelle galerie. On ne transmet que le
  // strict nécessaire (pas l'email, la ville ou les notes du client).
  const clientsAEnvoyer = (clients || [])
    .filter(c => c && c.name)
    .map(c => {
      const seancesClient = (shoots || [])
        .filter(s => s.client_id === c.id && s.status !== 'annule')
        .sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0));
      return {
        id: c.id,
        nom: c.name,
        telephone: c.phone || '',
        derniereSeance: seancesClient[0] ? (seancesClient[0].type || '') : ''
      };
    });
  frame.contentWindow.postMessage(
    { type: 'henzo-auto-login', pwd: pwd, clients: clientsAEnvoyer },
    GALERIE_ORIGIN
  );
}

// Réponse envoyée par galerie-clients pour confirmer ce qu'il se passe
// de son côté (juste pour voir dans cette même console, sans changer d'onglet)
window.addEventListener('message', function(event){
  if(event.origin !== GALERIE_ORIGIN) return;
  if(event.data && event.data.type === 'henzo-auto-login-ack'){
    console.log('[Galerie] réponse de galerie-clients :', event.data.step);
  }
});

async function saveGaleriePwd(){
  const pwd = document.getElementById('galeriePwdInput').value.trim();
  if(!pwd){
    alert('Tape ton mot de passe admin galerie-clients.');
    return;
  }

  localStorage.setItem('galerie_admin_pwd', pwd);
  galeriePwdActuel = pwd;

  try {
    const user = await getCurrentUser();
    if(user){
      await sb.from('user_settings').upsert(
        { user_id: user.id, galerie_admin_pwd: pwd },
        { onConflict: 'user_id' }
      );
    }
  } catch(e){
    console.warn('saveGaleriePwd sync:', e);
  }

  const box = document.getElementById('galerieConfigBox');
  if(box) box.style.display = 'none';
  envoyerMotDePasseGalerie(pwd);
}

// ============================================================
// TRANSACTIONS
// ============================================================
function setType(t){
  currentType = t;
  document.getElementById('btnRevenu').classList.toggle('active', t==='revenu');
  document.getElementById('btnDepense').classList.toggle('active', t==='depense');
  document.getElementById('category').innerHTML =
    CATEGORIES[t].map(c => `<option>${c}</option>`).join('');

  const wrap = document.getElementById('txCustomCategoryWrap');
  if(wrap) wrap.style.display = 'none';

  const input = document.getElementById('txCustomCategory');
  if(input) input.value = '';
}

function onTxCategoryChange(){
  const val  = document.getElementById('category').value;
  const wrap = document.getElementById('txCustomCategoryWrap');
  if(wrap) wrap.style.display = (val === 'Autre') ? 'block' : 'none';
}

function openModal(){
  document.getElementById('modalBg').classList.add('show');
  document.getElementById('date').value   = todayStr();
  document.getElementById('amount').value = '';
  document.getElementById('note').value   = '';
  setType('depense');
  setTimeout(() => document.getElementById('amount').focus(), 200);
}

function closeModal(){
  document.getElementById('modalBg').classList.remove('show');
}

let _saveTxBusy = false;
async function saveTx(){
  if(_saveTxBusy) return;
  const amount = parseFloat(document.getElementById('amount').value);
  if(!amount || amount <= 0){
    alert("Montant invalide");
    return;
  }

  let category = document.getElementById('category').value;

  if(category === 'Autre'){
    const custom = document.getElementById('txCustomCategory').value.trim();
    if(custom){
      category = custom;
    } else {
      alert("Précise la catégorie");
      return;
    }
  }

  const btn = document.querySelector('#modalBg .btn-primary[onclick*="saveTx"]');
  _saveTxBusy = true;
  if(btn){ btn.disabled = true; btn.style.opacity = '0.5'; }
  let result = null;
  try {
    // Entrée "Shooting photo" : est-ce le paiement d'une séance ?
    if(currentType === 'revenu' && category === 'Shooting photo' && typeof choisirSeancePourEntree === 'function'){
      const choix = await choisirSeancePourEntree('');
      if(choix === null) return; // fenêtre fermée : rien ne se passe
      if(choix !== 'none'){
        const accountId = Number(document.getElementById('agTxAccount')?.value) || null;
        closeModal();
        openPaiementSeance(choix, { montant: amount, accountId });
        return;
      }
    }
    result = await dbInsert('transactions', {
      type: currentType,
      amount,
      category,
      note: document.getElementById('note').value.trim(),
      date: document.getElementById('date').value || todayStr()
    });
  } finally {
    _saveTxBusy = false;
    if(btn){ btn.disabled = false; btn.style.opacity = '1'; }
  }

  if(!result) return;

  txs.unshift(result);
  closeModal();
  refreshAll();
}

async function delTx(id){
  if(!await agConfirm("Supprimer ?")) return;

  const ok = await dbDelete('transactions', id);
  if(!ok) return;

  txs = txs.filter(t => t.id !== id);
  refreshAll();
}

// ============================================================
// MOTEUR D'ANALYSE
// ============================================================
function computeStats(){
  const ym      = monthKey();
  // 🆕 CORRECTION : les transactions annulées (ex: via "Reset des paiements")
  // étaient comptées dans les totaux du tableau de bord malgré leur statut annulé.
  const monthTx = txs.filter(t => t.date.startsWith(ym) && !t.cancelled);

  const totalIn  = monthTx.filter(t => t.type==='revenu').reduce((s,t) => s + Number(t.amount), 0);
  const totalOut = monthTx.filter(t => t.type==='depense').reduce((s,t) => s + Number(t.amount), 0);
  const bal      = totalIn - totalOut;
  const savingsRate = totalIn > 0 ? (bal / totalIn) : 0;

  const now         = new Date();
  const dayOfMonth  = now.getDate();
  const daysInMonth = new Date(now.getFullYear(), now.getMonth()+1, 0).getDate();
  const monthProgress = dayOfMonth / daysInMonth;
  const projectedOut  = monthProgress > 0 ? totalOut / monthProgress : 0;
  const projectedBal  = totalIn - projectedOut;

  const byCat = {};
  monthTx.filter(t => t.type==='depense').forEach(t => {
    byCat[t.category] = (byCat[t.category] || 0) + Number(t.amount);
  });
  const sortedCats = Object.entries(byCat).sort((a,b) => b[1] - a[1]);
  const avgPerDay  = dayOfMonth > 0 ? totalOut / dayOfMonth : 0;

  // 🆕 Détail de "Dépenses" : une partie est de l'argent réellement dépensé
  // (charges, achats business...), une autre n'est que de l'argent déplacé
  // vers des objectifs d'épargne (toujours à toi, juste rangé ailleurs).
  const totalOutEpargne = monthTx.filter(t => t.type==='depense' && t.category==='Épargne').reduce((s,t) => s + Number(t.amount), 0);
  const totalOutAutre   = totalOut - totalOutEpargne;
  // Transferts vers un coffre ce mois (l'argent reste à toi, il est juste rangé)
  const totalVersCoffres = monthTx.filter(t => t.type==='transfert' && t.category==='Vers coffre').reduce((s,t) => s + Number(t.amount), 0);

  // 🆕 Détail de l'épargne par objectif (extrait du texte de la note des
  // transactions de répartition, qui se termine toujours par "· Nom de l'objectif")
  const epargneByGoal = {};
  monthTx.filter(t => t.type==='depense' && t.category==='Épargne').forEach(t => {
    const parts = (t.note || '').split(' · ');
    const label = parts.length >= 2 ? parts[parts.length - 1] : 'Non précisé';
    epargneByGoal[label] = (epargneByGoal[label] || 0) + Number(t.amount);
  });

  const prevMonth = new Date(now.getFullYear(), now.getMonth()-1, 1).toISOString().slice(0,7);
  const prevTx    = txs.filter(t => t.date.startsWith(prevMonth) && !t.cancelled);
  const prevOut   = prevTx.filter(t => t.type==='depense').reduce((s,t) => s + Number(t.amount), 0);
  const prevIn    = prevTx.filter(t => t.type==='revenu').reduce((s,t) => s + Number(t.amount), 0);

  return {
    ym, monthTx, totalIn, totalOut, bal, savingsRate,
    projectedOut, projectedBal, sortedCats, avgPerDay,
    prevOut, prevIn, dayOfMonth, daysInMonth,
    totalOutEpargne, totalOutAutre, epargneByGoal, totalVersCoffres
  };
}

function buildInsights(){
  const s   = computeStats();
  const ins = [];

  if(s.monthTx.length === 0){
    return ['<div class="empty">Ajoute des transactions pour voir l\'analyse</div>'];
  }

  if(s.totalIn > 0){
    const pct = (s.savingsRate * 100).toFixed(0);
    if(s.savingsRate >= SAVINGS_TARGET){
      ins.push({
        cls:'good',
        t:'Taux d\'épargne sain',
        m:`Tu épargnes ${pct}% de tes revenus ce mois.`
      });
    } else if(s.savingsRate >= 0){
      const missing = (s.totalIn * SAVINGS_TARGET) - (s.totalIn * s.savingsRate);
      ins.push({
        cls:'warn',
        t:'Épargne un peu faible',
        m:`${pct}% épargné. Objectif ${(SAVINGS_TARGET*100)}%. Il te manque ${fmt(missing)}.`
      });
    } else {
      ins.push({
        cls:'bad',
        t:'Dépenses supérieures aux revenus',
        m:`Déficit de ${fmt(Math.abs(s.bal))} ce mois.`
      });
    }
  }

  if(s.dayOfMonth >= 3 && s.totalOut > 0 && s.projectedBal < 0){
    ins.push({
      cls:'bad',
      t:'Prévision négative',
      m:`Au rythme actuel, tu finiras le mois à ${fmt(s.projectedBal)}.`
    });
  }

  if(s.sortedCats[0] && s.totalOut > 0){
    const pct = (s.sortedCats[0][1] / s.totalOut * 100).toFixed(0);
    ins.push({
      cls: pct > 40 ? 'warn' : '',
      t:'Poste principal',
      m:`"${s.sortedCats[0][0]}" : ${fmt(s.sortedCats[0][1])} (${pct}%).`
    });
  }

  if(s.prevOut > 0){
    const diff = ((s.totalOut - s.prevOut) / s.prevOut) * 100;
    if(diff > 15){
      ins.push({
        cls:'warn',
        t:'Dépenses en hausse',
        m:`+${diff.toFixed(0)}% vs mois dernier.`
      });
    } else if(diff < -15){
      ins.push({
        cls:'good',
        t:'Dépenses en baisse',
        m:`${diff.toFixed(0)}% vs mois dernier.`
      });
    }
  }

  if(s.totalIn > 0){
    ins.push({
      cls:'',
      t:'Recommandation',
      m:`Mets ${fmt(s.totalIn * SAVINGS_TARGET)} (${(SAVINGS_TARGET*100)}%) dans un objectif.`
    });
  }

  coffres.forEach(c => {
    const rest = Number(c.goal) - Number(c.current);
    if(rest <= 0) return;
    if(c.target_date){
      const days = Math.ceil((new Date(c.target_date) - new Date()) / 86400000);
      if(days > 0 && days <= 90){
        ins.push({
          cls:'warn',
          t:`"${escH(c.name)}"`,
          m:`Reste ${fmt(rest)} en ${days} jours.`
        });
      }
    }
  });

  return ins.map(i => `<div class="insight ${i.cls}">
    <div class="title">${i.t}</div>
    <div>${i.m}</div>
  </div>`);
}

// ============================================================
// RENDU DASHBOARD ENRICHI
// ============================================================
function render(){
  renderDashboard();
}

function renderDashboard(){
  const s = computeStats();

  const balEl = document.getElementById('balance');
  balEl.textContent = fmt(s.bal);
  balEl.className = 'balance ' + (s.bal >= 0 ? 'pos' : 'neg');

  document.getElementById('totalIn').textContent     = fmt(s.totalIn);
  document.getElementById('totalOut').textContent    = fmt(s.totalOut);
  document.getElementById('savingsRate').textContent = (s.savingsRate * 100).toFixed(0) + '%';

  // 🆕 Petite phrase qui explique le solde : où est passé l'argent reçu ce mois
  const bd = document.getElementById('soldeBreakdown');
  if(bd){
    if(s.totalIn === 0){
      bd.innerHTML = '';
    } else {
      const bits = [`${fmt(s.totalIn)} reçus`];
      const epargne = s.totalOutEpargne + s.totalVersCoffres;
      if(epargne > 0)         bits.push(`${fmt(epargne)} mis en épargne`);
      if(s.totalOutAutre > 0) bits.push(`${fmt(s.totalOutAutre)} dépensés`);
      const libre = s.bal - s.totalVersCoffres;
      const balColor = libre >= 0 ? 'var(--green)' : 'var(--red)';
      const balLabel = libre >= 0 ? 'non affecté' : 'déficit';
      bd.innerHTML = `${bits.join(' · ')} → <strong style="color:${balColor}">${fmt(Math.abs(libre))} ${balLabel}</strong>`;
    }
  }

  // Blocs enrichis (définis dans modules.js)
  if(typeof renderDashboardAlerts === 'function')      renderDashboardAlerts();
  if(typeof renderDashboardOverview === 'function')    renderDashboardOverview();
  if(typeof renderDashboardUpcoming === 'function')    renderDashboardUpcoming();
  if(typeof renderDashboardUrgentNotes === 'function') renderDashboardUrgentNotes();
  if(typeof renderDashboardTopGoals === 'function')    renderDashboardTopGoals();

  if(typeof renderOverview === 'function')             renderOverview();
  if(typeof renderHealthScore === 'function')          renderHealthScore();
  if(typeof renderRevDepDonut === 'function')          renderRevDepDonut();
  if(typeof renderShootTypesChart === 'function')      renderShootTypesChart();
  if(typeof renderBars6m === 'function')               renderBars6m();

  document.getElementById('insights').innerHTML = buildInsights().join('');

  if(typeof renderSuggestions === 'function')          renderSuggestions();

  const cb = document.getElementById('catBreakdown');
  if(s.sortedCats.length === 0){
    cb.innerHTML = '<div class="empty">Aucune dépense ce mois</div>';
  } else {
    cb.innerHTML = s.sortedCats.map(([cat, amt]) => {
      const pct = s.totalOut > 0 ? (amt / s.totalOut * 100) : 0;
      // 🆕 Pour "Épargne", on détaille vers quel(s) objectif(s) l'argent est parti
      let sousDetail = '';
      if(cat === 'Épargne'){
        const goalEntries = Object.entries(s.epargneByGoal).sort((a,b) => b[1] - a[1]);
        sousDetail = goalEntries.map(([goal, gAmt]) => {
          const gPct = amt > 0 ? (gAmt / amt * 100) : 0;
          return `<div style="display:flex;justify-content:space-between;font-size:11px;color:var(--muted);padding:3px 0 3px 14px">
            <span>↳ ${goal}</span><span>${fmt(gAmt)} · ${gPct.toFixed(0)}%</span>
          </div>`;
        }).join('');
      }
      return `<div class="cat-row">
        <div class="top"><span>${cat}</span><span>${fmt(amt)} · ${pct.toFixed(0)}%</span></div>
        <div class="bar"><div style="width:${pct}%"></div></div>
        ${sousDetail}
      </div>`;
    }).join('');
  }

  const tl     = document.getElementById('txList');
  const sorted = [...s.monthTx].filter(t => t.type !== 'transfert').sort((a,b) => b.date.localeCompare(a.date));
  const moves  = [...s.monthTx].filter(t => t.type === 'transfert').sort((a,b) => b.date.localeCompare(a.date));
  // Transferts : affichés à part, neutres (l'argent est déplacé, pas dépensé)
  const movesHtml = moves.length ? `<div style="font-size:11px;color:var(--muted);font-weight:700;text-transform:uppercase;letter-spacing:1px;margin:14px 0 6px">Argent déplacé (transferts)</div>` + moves.map(t => {
      const d = new Date(t.date).toLocaleDateString('fr-FR', {day:'2-digit', month:'short'});
      const vers = t.to_goal_id ? (coffres.find(c => c.id === t.to_goal_id) || {}).name : '';
      return `<div class="tx">
        <div class="left">
          <div class="cat">${escH(t.category || 'Transfert')}${vers ? ' · ' + escH(vers) : ''}</div>
          <div class="note">${d}${t.note ? ' · ' + escH(t.note) : ''}</div>
        </div>
        <div class="amt" style="color:var(--muted)">${fmt(t.amount)}</div>
      </div>`;
    }).join('') : '';

  if(sorted.length === 0 && !moves.length){
    tl.innerHTML = '<div class="empty">Aucune transaction ce mois</div>';
  } else {
    tl.innerHTML = (sorted.length ? '' : '<div class="empty">Aucune entrée ni dépense ce mois</div>') + sorted.map(t => {
      const d    = new Date(t.date).toLocaleDateString('fr-FR', {day:'2-digit', month:'short'});
      const sign = t.type === 'revenu' ? '+' : '-';
      const cls  = t.type === 'revenu' ? 'pos' : 'neg';
      return `<div class="tx">
        <div class="left">
          <div class="cat">${escH(t.category)}</div>
          <div class="note">${d}${t.note ? ' · ' + escH(t.note) : ''}</div>
        </div>
        <div style="display:flex;align-items:center;gap:4px">
          <div class="amt ${cls}">${sign}${fmt(t.amount)}</div>
          <button class="del" onclick="delTx(${t.id})">×</button>
        </div>
      </div>`;
    }).join('') + movesHtml;
  }
}