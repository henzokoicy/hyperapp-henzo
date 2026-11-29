// ============================================================
// HENZO-CLOUD.JS - Lien avec Henzo Cloud (mon coffre à fichiers)
// Étape 1 : connexion unique. Étape 2 : mes fichiers (liste, envoi,
// téléchargement, suppression, recherche, miniatures), corbeille 30 jours,
// déplacer vers le PC pour libérer la place en ligne.
// - La Super App montre sa connexion (Supabase) à Henzo Cloud, qui
//   la vérifie et donne sa propre carte d'entrée : plus de 2e code.
// - La toute première fois seulement : on relie les deux comptes en
//   tapant le nom + code secret de Henzo Cloud.
// - Bouton "Fichiers" dans le menu de gauche et le menu du compte.
// - HC.api(...) servira à l'onglet Fichiers (étape 2).
// Aucune table Supabase ajoutée : l'adresse de Henzo Cloud est dans
// config.js (HENZO_CLOUD_URL) ou gardée sur l'appareil.
// ============================================================
(function(){
if(typeof sb === 'undefined' || typeof agSheet !== 'function') return;

const HC_E = s => (typeof agEsc === 'function' ? agEsc(s) : String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
const HC_TOAST = m => { if(typeof agToast === 'function') agToast(m); };
// Demande de confirmation : la belle fenêtre de la Super App (agConfirm) quand elle existe.
// (Le confirm() habituel y est remplacé par une fenêtre qui "rejoue" le clic, ce qui ne marche pas ici.)
const hcAsk = msg => (typeof agConfirm === 'function' ? agConfirm(msg) : Promise.resolve(window.confirm(msg)));
const HC_ICON = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.5 19a4.5 4.5 0 1 0-1.4-8.8A6 6 0 0 0 4.3 12.6 3.5 3.5 0 0 0 6.5 19z"/></svg>';
const HC_SIZE = n => {
  n = Number(n) || 0;
  if(n < 1024) return n + ' o';
  const u = ['Ko', 'Mo', 'Go', 'To']; let i = -1;
  do { n /= 1024; i++; } while(n >= 1024 && i < 3);
  return n.toFixed(n < 10 ? 1 : 0).replace('.', ',') + ' ' + u[i];
};

// ---------- Réglages ----------
function hcUrl(){
  const fromConfig = typeof HENZO_CLOUD_URL !== 'undefined' ? String(HENZO_CLOUD_URL || '') : '';
  let u = fromConfig;
  if(!u){ try { u = localStorage.getItem('hc_url') || ''; } catch(e){} }
  return u.trim().replace(/\/+$/, '');
}
async function hcSupabase(){
  const { data } = await sb.auth.getSession();
  return data && data.session ? data.session : null;
}
const hcTokKey = uid => 'hc_tok_' + uid;
function hcGetTok(uid){ try { return localStorage.getItem(hcTokKey(uid)); } catch(e){ return null; } }
function hcSetTok(uid, t){ try { t ? localStorage.setItem(hcTokKey(uid), t) : localStorage.removeItem(hcTokKey(uid)); } catch(e){} }

class HcError extends Error { constructor(status, msg, extra){ super(msg); this.status = status; Object.assign(this, extra || {}); } }

async function hcFetch(path, { method = 'GET', body, headers = {}, timeout = 90000 } = {}){
  const base = hcUrl();
  if(!base) throw new HcError(-1, "L'adresse de Henzo Cloud n'est pas encore réglée.");
  let res;
  try {
    res = await fetch(base + '/api' + path, {
      method,
      headers: { 'X-Requested-With': 'henzo', ...(body ? { 'Content-Type': 'application/json' } : {}), ...headers },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout ? AbortSignal.timeout(timeout) : undefined,
    });
  } catch(e){
    throw new HcError(0, 'Henzo Cloud ne répond pas (pas d\'internet, ou le serveur se réveille : réessaie dans une minute).');
  }
  const data = await res.json().catch(() => ({}));
  if(!res.ok) throw new HcError(res.status, data.error || ('Erreur de Henzo Cloud (' + res.status + ').'), data);
  return data;
}

// Obtient (ou réutilise) la carte Henzo Cloud grâce à la connexion Super App.
// Plusieurs demandes en même temps se partagent une seule demande de carte.
let hcPending = null;
function hcConnect(force){
  if(hcPending) return hcPending;
  hcPending = hcConnectNow(force).finally(() => { hcPending = null; });
  return hcPending;
}
async function hcConnectNow(force){
  const s = await hcSupabase();
  if(!s) throw new HcError(401, 'Connecte-toi d\'abord à la Super App.');
  const uid = s.user.id;
  if(!force){
    const t = hcGetTok(uid);
    if(t) return { token: t, uid };
  }
  const r = await hcFetch('/sso/superapp', { method: 'POST', headers: { 'X-Superapp-Token': s.access_token } });
  hcSetTok(uid, r.token);
  return { token: r.token, uid };
}

// Appel à Henzo Cloud avec la carte ; si elle a expiré, on en redemande une (sans code).
async function hcApi(method, path, body){
  let c = await hcConnect(false);
  try {
    return await hcFetch(path, { method, body, headers: { Authorization: 'Bearer ' + c.token } });
  } catch(e){
    if(e.status !== 401) throw e;
    if(hcGetTok(c.uid) === c.token) hcSetTok(c.uid, null); // périmée (sauf si une autre demande l'a déjà remplacée)
    c = await hcConnect(!!hcGetTok(c.uid) ? false : true);
    return hcFetch(path, { method, body, headers: { Authorization: 'Bearer ' + c.token } });
  }
}

async function hcLink(username, password){
  const s = await hcSupabase();
  if(!s) throw new HcError(401, 'Connecte-toi d\'abord à la Super App.');
  const r = await hcFetch('/sso/superapp/link', { method: 'POST', body: { username, password }, headers: { 'X-Superapp-Token': s.access_token } });
  hcSetTok(s.user.id, r.token);
  return r;
}

async function hcUnlink(){
  await hcApi('POST', '/sso/superapp/unlink');
  const s = await hcSupabase();
  try { await hcApi('POST', '/logout'); } catch(e){}
  if(s) hcSetTok(s.user.id, null);
}

// ---------- Fenêtre "Fichiers" ----------
// La fenêtre « Fichiers » reste comme les autres : si tu actualises la page, elle se rouvre toute seule,
// au même endroit (même défilement), avec le texte que tu étais en train d'écrire.
const hcLs = {
  get(k){ try { return localStorage.getItem(k); } catch(e){ return null; } },
  set(k, v){ try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch(e){} },
};
const HC_WIN = { view: null, top: null, restore: null, timer: null };
const HC_FULL = ['files', 'send', 'trash', 'storage', 'drive', 'help'];
function hcSheet(inner, view){
  const old = document.getElementById('hcSheet');
  const m0 = old && old.querySelector('.modal');
  // Même vue qu'avant (ex. mise à jour de la liste) : on garde le défilement ; sinon, celui d'avant l'actualisation.
  HC_WIN.top = m0 && view && HC_WIN.view === view ? m0.scrollTop
    : (view && HC_WIN.restore && HC_WIN.restore.view === view ? HC_WIN.restore.top : null);
  if(view && HC_WIN.restore && HC_WIN.restore.view === view) HC_WIN.restore = null;
  const full = !!(view && HC_FULL.includes(view));
  if(full) agSheet('hcSheet', `<div class="hcx">${hcNav(view)}<main class="stage">${inner}</main></div>`);
  else agSheet('hcSheet', `<h3>${HC_ICON} Fichiers (Henzo Cloud)</h3>${inner}`);
  { const e = document.getElementById('hcSheet'); if(e) e.classList.toggle('hc-full', full); }
  HC_WIN.view = view || null;
  if(full) hcRenderCats();
  hcLs.set('hc_win', view || 'files');
  const shEl = document.getElementById('hcSheet'); if(shEl) shEl.setAttribute('data-iac-off', ''); // pas de micro / « Remplir avec l'IA » ici
  const m = document.querySelector('#hcSheet .modal');
  if(m && view) m.addEventListener('scroll', () => {
    clearTimeout(HC_WIN.timer);
    HC_WIN.timer = setTimeout(() => hcLs.set('hc_scroll_' + view, String(m.scrollTop)), 150);
  });
}
// À appeler quand le contenu de la fenêtre est entièrement rempli.
function hcApplyScroll(){
  const m = document.querySelector('#hcSheet .modal'); const top = HC_WIN.top; HC_WIN.top = null;
  if(m && top) { m.scrollTop = top; requestAnimationFrame(() => { m.scrollTop = top; }); }
}
// Fermée par toi (croix, fond, retour) : on oublie qu'elle était ouverte. Une actualisation de la page ne passe pas par ici.
new MutationObserver(() => { if(!document.getElementById('hcSheet') && hcLs.get('hc_win')) hcLs.set('hc_win', null); })
  .observe(document.body, { childList: true });
// Au démarrage : si elle était ouverte, on la rouvre dès que la Super App est prête (connectée, menus affichés).
(function hcRestore(){
  const v = hcLs.get('hc_win'); if(!v) return;
  HC_WIN.restore = { view: v === 'trash' ? 'trash' : 'files', top: Number(hcLs.get('hc_scroll_' + (v === 'trash' ? 'trash' : 'files'))) || 0 };
  let tries = 0;
  const t = setInterval(() => {
    if(++tries > 120 || document.getElementById('hcSheet')){ clearInterval(t); return; }
    if(!document.querySelector('.drawer-nav.hc-drawer')) return;        // pas encore prête (connexion en cours)
    if(document.querySelector('.ag-sheet, .modal-bg.show')) return;      // une autre fenêtre est ouverte : on attend
    clearInterval(t);
    if(v === 'trash') window.hcTrash(); else hcOpen();
  }, 500);
})();

function hcAskUrl(msg){
  hcSheet(`
    <div class="ag-hint" style="margin-top:0">Henzo Cloud, c'est ton coffre à fichiers (photos, rushes, contrats). Indique son adresse une seule fois : celle de ton site Henzo Cloud sur Render.</div>
    <label>Adresse de Henzo Cloud</label>
    <input id="hcUrlIn" type="url" inputmode="url" placeholder="https://xxx.onrender.com" value="${HC_E(hcUrl())}">
    <div id="hcMsg" class="ag-hint" style="color:var(--red)">${HC_E(msg || '')}</div>
    <button class="btn-primary" onclick="hcSaveUrl()">Continuer</button>`);
}
window.hcSaveUrl = function(){
  let u = (document.getElementById('hcUrlIn').value || '').trim().replace(/\/+$/, '');
  if(u && !/^https?:\/\//.test(u)) u = 'https://' + u;
  if(!/^https:\/\/[^\s/]+$/.test(u)){ hcAskUrl('L\'adresse doit ressembler à https://xxx.onrender.com'); return; }
  try { localStorage.setItem('hc_url', u); } catch(e){}
  hcOpen();
};

function hcAskLink(msg){
  hcSheet(`
    <div class="ag-hint" style="margin-top:0"><b>Une seule fois :</b> relie ta Super App à Henzo Cloud avec ton nom et ton code secret <b>de Henzo Cloud</b>. Ensuite, la Super App t'y connecte toute seule, sans code.</div>
    <label>Nom (Henzo Cloud)</label>
    <input id="hcUser" autocomplete="username" autocapitalize="off">
    <label>Code secret (Henzo Cloud)</label>
    <input id="hcPass" type="password" autocomplete="current-password">
    <div id="hcMsg" class="ag-hint" style="color:var(--red)">${HC_E(msg || '')}</div>
    <button class="btn-primary" id="hcLinkBtn" onclick="hcDoLink()">Relier</button>
    <div class="ag-hint">Adresse utilisée : ${HC_E(hcUrl())} ${typeof HENZO_CLOUD_URL !== 'undefined' && HENZO_CLOUD_URL ? '' : '<a href="#" onclick="hcAskUrl();return false">changer</a>'}</div>`);
}
window.hcAskUrl = hcAskUrl;
window.hcDoLink = async function(){
  const u = document.getElementById('hcUser').value.trim();
  const p = document.getElementById('hcPass').value;
  if(!u || !p){ document.getElementById('hcMsg').textContent = 'Nom et code secret nécessaires.'; return; }
  const b = document.getElementById('hcLinkBtn'); b.disabled = true; b.textContent = 'Connexion... (jusqu\'à une minute si le serveur dormait)';
  try {
    await hcLink(u, p);
    HC_TOAST('Super App reliée à Henzo Cloud');
    hcOpen();
  } catch(e){
    hcAskLink(e.message);
  }
};

window.hcDoUnlink = async function(){
  if(HC_VM) HC_VM.setPassphrase(null);
  if(!await hcAsk('Délier la Super App de Henzo Cloud ? Tes fichiers ne sont pas touchés. Pour les revoir ici, il faudra retaper ton nom et ton code secret de Henzo Cloud une fois.')) return;
  try { await hcUnlink(); HC_ST.user = null; HC_TOAST('Lien défait'); } catch(e){ alert(e.message); }
  hcOpen();
};

// Copie de la dernière liste (noms de fichiers tels que le serveur les donne, donc jamais en clair pour le coffre) :
// elle s'affiche tout de suite à l'ouverture, pendant que la version à jour arrive.
const HC_CACHE = 'hc_cache_v1';
function hcCacheSave(user, filesRaw, usage){ try { localStorage.setItem(HC_CACHE, JSON.stringify({ uid: user && user.id, user, files: filesRaw.slice(0, 600), usage })); } catch(e){} }
async function hcCacheLoad(){
  try {
    const c = JSON.parse(localStorage.getItem(HC_CACHE) || 'null'); if(!c || !c.user || !c.usage) return null;
    const s = await hcSupabase(); if(!s) return null;
    return c;
  } catch(e){ return null; }
}
// Le serveur gratuit s'endort quand on ne l'utilise pas (le premier appel peut prendre jusqu'à une minute) :
// on le réveille en douce dès l'ouverture de la Super App, pour qu'il soit prêt quand tu touches « Fichiers ».
let hcWarmAt = 0;
function hcWarm(){
  const base = hcUrl(); if(!base || Date.now() - hcWarmAt < 4 * 60000) return;
  hcWarmAt = Date.now();
  try { fetch(base + '/healthz', { mode: 'no-cors', cache: 'no-store' }).catch(() => {}); } catch(e){}
}
setTimeout(hcWarm, 2500);
window.addEventListener('focus', () => setTimeout(hcWarm, 500));
document.addEventListener('visibilitychange', () => { if(!document.hidden) setTimeout(hcWarm, 500); });

async function hcOpen(){
  if(!hcUrl()){ hcAskUrl(); return; }
  hcWarm();
  if(HC_ST.user && HC_ST.usage) hcManager(HC_ST.user, HC_ST.files, HC_ST.usage); // tout de suite, puis mise à jour
  else {
    const c = await hcCacheLoad();
    if(c){ HC_ST.user = c.user; HC_ST.usage = c.usage; HC_ST.files = c.files || []; hcManager(c.user, c.files || [], c.usage); }
    else hcSheet(`<div class="ag-empty">Connexion à Henzo Cloud... (jusqu'à une minute si le serveur dormait)</div>`);
  }
  try {
    // Les trois demandes partent en même temps (avant : l'une après l'autre).
    const [me, files, usage] = await Promise.all([hcApi('GET', '/me'), hcApi('GET', '/files'), hcApi('GET', '/usage')]);
    const raw = files.files || [];
    hcCacheSave(me.user, raw, usage);
    await hcReveal(raw);
    hcManager(me.user, raw, usage);
  } catch(e){
    if(e.needsLink || e.status === 404){ hcAskLink(); return; }
    if(e.status === -1){ hcAskUrl(); return; }
    hcSheet(`<div class="ag-hint" style="margin-top:0;color:var(--red)">${HC_E(e.message)}</div>
      <button class="btn-primary" onclick="hcOpenFiles()">Réessayer</button>
      ${typeof HENZO_CLOUD_URL !== 'undefined' && HENZO_CLOUD_URL ? '' : '<button class="btn-secondary" style="margin-top:8px" onclick="hcAskUrl()">Changer l\'adresse</button>'}`);
  }
}

// ============================================================
// ÉTAPE 2 : MES FICHIERS (liste, envoi, téléchargement, suppression)
// Les fichiers vont directement de l'appareil vers le stockage (Cloudflare ou ton PC),
// par morceaux, avec reprise : la Super App ne fait que demander les "laissez-passer".
// ============================================================
const HC_ST = { user: null, files: [], usage: null, q: '', ups: [], busy: false, sel: new Set(), trash: [], tsel: new Set(), days: 30, cat: hcLs.get('hc_cat') || 'all', cwd: [], colors: {}, opt: { important: false, encrypt: false, target: 'auto' } };
const HC_IC = (n, s) => (typeof agIcon === 'function' ? agIcon(n, s || 16) : '');
const HC_SHIELD = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l8 3v6c0 5-3.4 8-8 9-4.6-1-8-4-8-9V6z"/></svg>';
const HC_PC = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/></svg>';
const HC_DATE = d => { try { return new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }); } catch(e){ return ''; } };

// ---------- Nom de cet appareil (pour savoir d'où vient chaque fichier) ----------
function hcGuessDevice(){
  const ua = navigator.userAgent || '';
  if(/iPhone/.test(ua)) return 'iPhone';
  if(/iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'iPad';
  if(/Android/.test(ua)){ const m = /Android[^;]*; ([^;)]+?)(?: Build|\))/.exec(ua); return 'Android' + (m && m[1].trim() !== 'K' ? ' ' + m[1].trim() : ''); }
  if(/Windows/.test(ua)) return 'PC Windows';
  if(/Mac/.test(ua)) return 'Mac';
  if(/CrOS/.test(ua)) return 'Chromebook';
  if(/Linux/.test(ua)) return 'PC Linux';
  return 'Navigateur';
}
function hcDevice(){
  let v = ''; try { v = localStorage.getItem('hc_device') || ''; } catch(e){}
  return v.trim() || hcGuessDevice();
}
window.hcSetDevice = function(input){
  try { localStorage.setItem('hc_device', input.value.trim()); } catch(e){}
  input.value = hcDevice();
};
const HC_DEV_IC = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-1px"><rect x="7" y="2" width="10" height="20" rx="2.5"/><path d="M11 18h2"/></svg>';

const HC_CSS_X = `/* ===== Apparence Henzo Cloud (même design : menu à gauche, carte de stockage, dossiers et fichiers en cartes) ===== */
#hcSheet.hc-full{align-items:stretch;background:var(--bg);backdrop-filter:none;-webkit-backdrop-filter:none;z-index:1500}
#hcSheet.hc-full .modal{max-width:none;max-height:none;height:100%;width:100%;border-radius:0;border:0;box-shadow:none;padding:0;animation:none;
  background:radial-gradient(1100px 520px at 85% -10%,color-mix(in srgb,var(--accent) 18%,transparent),transparent 60%),radial-gradient(800px 420px at -10% 10%,color-mix(in srgb,var(--accent-dk) 25%,transparent),transparent 60%),var(--bg)}
#hcSheet.hc-full .close{display:none}
.hcx{--grad-a:var(--accent-2);--grad-b:var(--accent);max-width:1240px;margin:0 auto;padding:16px 16px 60px;display:grid;grid-template-columns:250px minmax(0,1fr);gap:22px;align-items:start;color:var(--text);font:15px/1.5 Inter,-apple-system,"Segoe UI",Roboto,sans-serif;-webkit-font-smoothing:antialiased}
.hcx *{box-sizing:border-box}
.hcx .hidden{display:none !important}
.hcx .stage{min-width:0}
.hcx .nav{position:sticky;top:16px;max-height:calc(100vh - 32px);overflow:auto;display:flex;flex-direction:column;gap:2px;padding:14px;border:1px solid var(--border-2);border-radius:20px;background:linear-gradient(180deg,var(--card2),var(--card))}
.hcx .nav-top{display:none}
.hcx .nav-body{display:flex;flex-direction:column;gap:2px}
.hcx .nav-brand{padding:4px 8px 12px}
.hcx .nav-brand h1{margin:0;font-size:1.25rem;font-weight:800;letter-spacing:-.02em;display:flex;align-items:center;gap:10px}
.hcx .nav-brand h1::before{content:'';width:30px;height:30px;border-radius:10px;background:linear-gradient(135deg,var(--accent-2),var(--accent-dk));flex:0 0 auto}
.hcx .nav-brand .who{display:block;margin:4px 0 0 40px}
.hcx #hcCats{display:flex;flex-direction:column;gap:2px}
.hcx .card{background:linear-gradient(180deg,var(--card2),var(--card));border:1px solid var(--border-2);border-radius:20px;padding:18px;margin-bottom:16px;box-shadow:0 8px 24px color-mix(in srgb,#000 25%,transparent)}
.hcx .card>p:first-child{margin:0 0 12px}
.hcx .card>p:first-child strong{font-size:1.05rem;font-weight:700}
.hcx label{display:block;margin-bottom:12px;color:var(--text-2);font-size:.9rem;font-weight:500}
.hcx input,.hcx select,.hcx textarea{width:100%;padding:12px 14px;margin-top:6px;border:1px solid var(--border-2);border-radius:14px;background:var(--bg-2);color:var(--text);font:inherit;outline:none;transition:border-color .2s}
.hcx textarea{margin-top:10px;resize:vertical;min-height:96px}
.hcx input:focus,.hcx select:focus,.hcx textarea:focus{border-color:var(--accent)}
.hcx input[type=file]{border-style:dashed;padding:14px;cursor:pointer;color:var(--muted)}
.hcx input[type=file]::file-selector-button{border:0;border-radius:999px;padding:9px 16px;margin-right:12px;cursor:pointer;background:var(--pri-bg);color:var(--pri-fg);font:600 .9rem Inter,sans-serif}
.hcx button{padding:12px 18px;border:0;border-radius:999px;background:var(--pri-bg);color:var(--pri-fg);font:600 .95rem Inter,sans-serif;cursor:pointer;transition:transform .15s,opacity .15s;width:auto;margin:0}
.hcx button:active{transform:scale(.97)}
.hcx button:disabled{opacity:.35;cursor:not-allowed}
.hcx .ibtn{display:inline-flex;align-items:center;justify-content:center;width:38px;height:38px;padding:0;background:none;border:1px solid var(--border-2);border-radius:12px;color:var(--text)}
.hcx .ibtn.del{color:var(--red)}
.hcx .ibtn.on{color:var(--accent-2);border-color:var(--accent)}
.hcx .ibtn svg{width:17px;height:17px}
.hcx .chip{display:inline-flex;align-items:center;gap:6px;background:var(--card);border:1px solid var(--border-2);color:var(--text);padding:8px 14px;font-size:.85rem}
.hcx .chip.del{color:var(--red)}
.hcx .hint{color:var(--muted);font-size:.85rem;margin:10px 0 0}
.hcx .error{color:var(--red)}
.hcx .hcx-actions{display:flex;gap:8px;margin:12px 0 0}
.hcx .dropzone{border:2px dashed var(--border-2);border-radius:14px;padding:18px 14px;margin:6px 0 10px;text-align:center;color:var(--muted);font-size:.9rem}
@media (hover:none){.hcx .dropzone{display:none}}
.hcx .store{border-radius:26px;padding:20px 20px 18px;margin-bottom:16px;background:linear-gradient(165deg,var(--card3),var(--card));border:1px solid var(--border-2);box-shadow:0 24px 44px -24px rgba(0,0,0,.65),inset 0 1px 0 rgba(255,255,255,.06)}
.hcx .store:empty{display:none}
.hcx .store-h{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.hcx .store-h b{font-size:1.1rem;font-weight:600}
.hcx .chip2{display:inline-flex;align-items:center;gap:6px;padding:4px 12px;border-radius:999px;font-size:.8rem;border:1px solid var(--border-2);background:color-mix(in srgb,var(--card) 70%,transparent);color:var(--text-2)}
.hcx .chip2 .dot{width:7px;height:7px;border-radius:50%;background:var(--grad-b);box-shadow:0 0 8px var(--grad-b)}
.hcx .chip2.off{color:var(--red)} .hcx .chip2.off .dot{background:var(--red);box-shadow:none}
.hcx .store-pct{font-size:3rem;font-weight:500;letter-spacing:-.04em;line-height:1;margin:14px 0 16px}
.hcx .store-pct span{color:var(--muted);font-weight:400}
.hcx .store-bar{position:relative;height:46px;border-radius:999px;background:color-mix(in srgb,var(--muted) 30%,transparent)}
.hcx .store-bar i{position:absolute;left:0;top:0;bottom:0;border-radius:999px;background:linear-gradient(90deg,var(--grad-a),var(--grad-b));box-shadow:0 0 26px color-mix(in srgb,var(--grad-b) 55%,transparent);transition:width .8s cubic-bezier(.16,1,.3,1)}
.hcx .store-bar span{position:absolute;right:18px;top:50%;transform:translateY(-50%);font-weight:600;color:var(--text-2);text-shadow:0 1px 2px rgba(0,0,0,.25)}
.hcx .pc-why{margin-top:10px;color:var(--muted);font-size:.8rem}
.hcx .pc-why summary{cursor:pointer;list-style:none}
.hcx .pc-why summary::before{content:'▸ '}
.hcx .pc-why[open] summary::before{content:'▾ '}
.hcx .store-sub{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:14px;color:var(--muted);font-size:.82rem}
.hcx .fm{display:block;padding:16px}
.hcx .fm-grp{color:var(--muted);font-size:.7rem;font-weight:700;letter-spacing:.08em;text-transform:uppercase;margin:14px 10px 4px}
.hcx .fm-item{display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%;text-align:left;background:none;border:1px solid transparent;border-radius:10px;padding:9px 10px;color:var(--text-2);font-weight:500;font-size:.92rem}
.hcx .fm-item:hover{background:color-mix(in srgb,var(--accent) 10%,transparent)}
.hcx .fm-item.on{background:color-mix(in srgb,var(--accent) 20%,var(--card2));border-color:var(--border-2);color:var(--text)}
.hcx .fm-item small{color:var(--muted);font-weight:600}
.hcx .fm-main{min-width:0}
.hcx .fm-bar{display:flex;align-items:center;gap:12px;padding-bottom:10px;border-bottom:1px solid var(--border)}
.hcx .fm-bar strong{font-size:1.05rem;font-weight:700;flex:1;min-width:0;word-break:break-word}
.hcx .fm-bar .hint{margin:0}
.hcx .fm-back{width:36px;height:36px;border-radius:50%;border:1px solid var(--border-2);background:var(--card);color:var(--text);font-size:1.4rem;line-height:1;padding:0}
.hcx .fm-desc{margin:10px 0 0;color:var(--muted);font-size:.88rem;line-height:1.45}
.hcx .fm-desc:empty{display:none}
.hcx .fm-h{color:var(--muted);font-size:.82rem;font-weight:700;margin:20px 0 10px;padding-bottom:6px;border-bottom:1px solid var(--border)}
.hcx .fm-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:14px}
.hcx .f{display:flex;align-items:center;gap:12px;padding:10px 6px;border-top:1px solid var(--border)}
.hcx .fm-grid .f{flex-direction:column;align-items:stretch;gap:8px;padding:10px;position:relative;border:1px solid var(--border);border-radius:16px;background:color-mix(in srgb,var(--card3) 45%,transparent)}
.hcx .fm-grid .f:hover{border-color:var(--border-2)}
.hcx .fm-grid .f.on{border-color:var(--accent);background:color-mix(in srgb,var(--accent) 12%,var(--card2))}
.hcx .th{position:relative;flex:0 0 52px;width:52px;height:52px;border-radius:12px;overflow:hidden;display:flex;flex-direction:column;gap:1px;align-items:center;justify-content:center;font-size:.65rem;font-weight:800;color:var(--accent-2);background:linear-gradient(145deg,color-mix(in srgb,var(--accent) 22%,var(--card3)),var(--card3));cursor:pointer}
.hcx .th small{font-size:.58rem;font-weight:800;color:var(--muted);letter-spacing:.04em;text-transform:uppercase}
.hcx .th.k-video{color:#ff9b7a;background:linear-gradient(145deg,color-mix(in srgb,#ff7a59 22%,var(--card3)),var(--card3))}
.hcx .th.k-audio{color:#c49bff;background:linear-gradient(145deg,color-mix(in srgb,#a77bff 24%,var(--card3)),var(--card3))}
.hcx .th.k-pdf{color:#ff7b7b;background:linear-gradient(145deg,color-mix(in srgb,#ff5c5c 22%,var(--card3)),var(--card3))}
.hcx .th img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block;opacity:0;transition:opacity .3s}
.hcx .th.has-img img{opacity:1}
.hcx .fm-grid .th{flex:none;width:100%;height:auto;aspect-ratio:4/3}
.hcx .in{flex:1;min-width:0;cursor:pointer}
.hcx .fm-grid .in{flex:none}
.hcx .n{word-break:break-word;font-weight:500;line-height:1.3}
.hcx .fm-grid .n{font-size:.88rem}
.hcx .d{color:var(--muted);font-size:.78rem;margin-top:3px}
.hcx .d .off{color:var(--red)} .hcx .d .wait{color:var(--accent-2)} .hcx .d .dev{display:inline-flex;align-items:center;gap:4px;color:var(--accent-2)}
.hcx .a{display:flex;gap:6px;flex:0 0 auto}
.hcx .fm-grid .a{justify-content:flex-start;flex-wrap:wrap}
.hcx .fm-grid .ibtn{width:32px;height:32px;padding:7px}
.hcx .fm-grid .folder{cursor:pointer}
.hcx .fm-grid .folder:hover{border-color:var(--accent)}
.hcx .fold svg{display:block;width:100%;aspect-ratio:4/3;height:auto;filter:drop-shadow(0 6px 10px rgba(0,0,0,.55))}
.hcx .f .ck{position:absolute;top:8px;left:8px;z-index:2;margin:0;display:block;line-height:0}
.hcx .files .f .ck{position:static}
.hcx .hc-ck{appearance:none;-webkit-appearance:none;width:20px;height:20px;min-height:0;padding:0;margin:0;border:2px solid color-mix(in srgb,var(--text) 45%,transparent);border-radius:7px;background:color-mix(in srgb,var(--bg) 55%,transparent);cursor:pointer;display:inline-grid;place-content:center;flex:0 0 20px;transition:background .15s,border-color .15s}
.hcx .hc-ck:checked{background:var(--accent);border-color:var(--accent)}
.hcx .hc-ck:checked::after{content:'';width:5px;height:10px;border:solid var(--pri-fg,#fff);border-width:0 2px 2px 0;transform:rotate(45deg) translate(-1px,-1px)}
.hcx .selbar{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:10px 0 0;font-size:.85rem;color:var(--muted)}
.hcx .selbar:empty{display:none}
.hcx .selbar label{display:flex;align-items:center;gap:8px;margin:0;cursor:pointer;color:var(--text)}
.hcx .selbar .sp{flex:1}
.hcx .selbar button{background:var(--card);border:1px solid var(--border-2);color:var(--text);padding:7px 12px;font-size:.8rem;display:inline-flex;gap:5px;align-items:center}
.hcx .selbar button.del{color:var(--red)}
.hcx .hc-search{margin:12px 0 0}
.hcx .welcome{margin:14px 0 4px;padding:14px 16px;border:1px solid var(--accent);border-radius:14px;background:color-mix(in srgb,var(--accent) 12%,var(--card2))}
.hcx .welcome ol{margin:8px 0 10px;padding-left:20px;line-height:1.55;font-size:.92rem}
.hcx .welcome-actions{display:flex;gap:10px;flex-wrap:wrap;margin:0}
.hcx .protect{display:flex;align-items:center;gap:14px;padding:12px 14px;margin:0 0 12px;cursor:pointer;border:1px solid var(--border-2);border-radius:14px;background:color-mix(in srgb,var(--card3) 40%,transparent);transition:border-color .2s,background .2s}
.hcx .protect input{position:absolute;opacity:0;width:0;height:0;margin:0;padding:0;border:0}
.hcx .protect .sw{flex:0 0 auto;width:46px;height:27px;border-radius:999px;background:color-mix(in srgb,var(--muted) 35%,transparent);position:relative;transition:background .2s}
.hcx .protect .sw::after{content:'';position:absolute;top:3px;left:3px;width:21px;height:21px;border-radius:50%;background:#fff;transition:transform .2s;box-shadow:0 1px 4px rgba(0,0,0,.4)}
.hcx .protect input:checked+.sw{background:var(--accent)}
.hcx .protect input:checked+.sw::after{transform:translateX(19px)}
.hcx .protect:has(input:checked){border-color:var(--accent);background:color-mix(in srgb,var(--accent) 12%,var(--card2))}
.hcx .protect .pt{display:flex;flex-direction:column;gap:3px}
.hcx .protect .pt b{font-size:.98rem;color:var(--text)}
.hcx .protect .pt small{color:var(--muted);font-size:.8rem;line-height:1.4;font-weight:400}
.hcx ul{list-style:none;padding:0;margin:12px 0 0}
.hcx li.up{padding:10px 0;border-top:1px solid var(--border);font-size:.9rem}
.hcx li.up .bar{height:10px;background:color-mix(in srgb,var(--muted) 25%,transparent);border-radius:999px;margin-top:8px}
.hcx li.up .bar i{display:block;height:100%;width:0;border-radius:999px;background:linear-gradient(90deg,var(--grad-a),var(--grad-b));box-shadow:0 0 14px color-mix(in srgb,var(--grad-b) 50%,transparent);transition:width .4s}
.hcx li.up .msg{color:var(--muted);font-size:.8rem;margin-top:4px}
.hcx li.up.fail .msg{color:var(--red)} .hcx li.up.ok .msg{color:var(--green)}
.hcx li.up .row{display:flex;gap:8px;margin-top:6px}
.hcx .st-list{display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:14px;margin-top:6px}
.hcx .st-card{border:1px solid var(--border-2);border-radius:16px;padding:14px;background:color-mix(in srgb,var(--card3) 40%,transparent);display:flex;flex-direction:column;gap:6px}
.hcx .st-head{display:flex;align-items:center;flex-wrap:wrap;gap:4px}
.hcx .st-head .hint{margin:0}
.hcx .st-badge{margin-left:8px;font-size:.7rem;font-weight:700;padding:2px 9px;border-radius:999px;border:1px solid var(--border-2)}
.hcx .st-badge.ok{color:var(--accent-2)} .hcx .st-badge.off{color:var(--red)}
.hcx .st-nums{font-size:.95rem}
.hcx .st-nums b{font-size:1.35rem;font-weight:800}
.hcx .st-pct{color:var(--muted);font-weight:600;margin-left:4px}
.hcx .st-bar{height:10px;background:color-mix(in srgb,var(--muted) 25%,transparent);border-radius:999px;overflow:hidden}
.hcx .st-bar i{display:block;height:100%;border-radius:999px;background:linear-gradient(90deg,var(--grad-a),var(--grad-b));min-width:4px}
.hcx .st-bar i.warn{background:linear-gradient(90deg,#f5d90a,#f76b15)} .hcx .st-bar i.full{background:linear-gradient(90deg,#f76b15,#e5484d)}
.hcx .st-evo{margin-top:8px;padding-top:8px;border-top:1px solid var(--border)}
.hcx .st-spark{display:block;width:100%;height:64px;margin:6px 0;overflow:visible}
.hcx .st-area{fill:color-mix(in srgb,var(--accent) 20%,transparent);stroke:none}
.hcx .st-line{fill:none;stroke:var(--accent-2);stroke-width:2;vector-effect:non-scaling-stroke;stroke-linejoin:round}
.hcx .st-dot{fill:var(--accent-2)}
.hcx .help details{border-top:1px solid var(--border);padding:10px 2px}
.hcx .help summary{cursor:pointer;font-weight:700;font-size:.98rem;padding:4px 0;list-style-position:inside}
.hcx .help details[open] summary{color:var(--accent-2)}
.hcx .help ul,.hcx .help ol{list-style:disc;margin:8px 0 6px;padding-left:22px;line-height:1.55;font-size:.92rem;color:var(--text-2)}
.hcx .help ol{list-style:decimal}
.hcx .help li{margin:3px 0}
.hcx .help p{font-size:.92rem}
@media (max-width:820px){
  .hcx{grid-template-columns:1fr;gap:12px;padding:10px 10px 60px}
  .hcx .nav{position:sticky;top:6px;z-index:6;max-height:none;overflow:visible;padding:8px;gap:0;border-radius:18px;box-shadow:0 10px 30px rgba(0,0,0,.45)}
  .hcx .nav-top{display:flex;align-items:center;gap:8px}
  .hcx .nav-top .menu-btn{flex:1;min-width:0;display:flex;align-items:center;gap:10px;justify-content:flex-start;text-align:left;background:color-mix(in srgb,var(--card3) 60%,transparent);border:1px solid var(--border-2);color:var(--text);padding:8px 12px;border-radius:14px}
  .hcx .nav-top .now{display:flex;flex-direction:column;line-height:1.15;min-width:0;flex:1}
  .hcx .nav-top .now b{font-size:.95rem}
  .hcx .nav-top .now small{color:var(--muted);font-size:.75rem;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .hcx .nav-top .chev{color:var(--muted);transition:transform .2s}
  .hcx .nav.open .chev{transform:rotate(180deg)}
  .hcx .nav-brand{display:none}
  .hcx .nav-body{display:none;margin-top:8px;max-height:calc(100vh - 120px);overflow-y:auto;padding-top:6px;border-top:1px solid var(--border)}
  .hcx .nav.open .nav-body{display:flex}
  .hcx .fm-item{padding:11px 12px;font-size:.95rem}
  .hcx .fm{padding:12px}
  .hcx .fm-grid{grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:10px}
  .hcx .fm-grid .a{gap:4px}
  .hcx .fm-grid .ibtn{width:28px;height:28px;padding:6px;border-radius:9px}
  .hcx .store-pct{font-size:2.4rem}
}
}
`;
function hcStyle(){
  if(document.getElementById('hcStyle')) return;
  const st = document.createElement('style'); st.id = 'hcStyle';
  st.textContent = `
    #hcSheet .modal{max-width:640px}
    #hcSheet{--hc-ga:var(--grad-a, var(--accent-2));--hc-gb:var(--grad-b, var(--accent))}
    .hc-store{position:relative;border-radius:24px;padding:18px 18px 16px;margin:0 0 14px;background:linear-gradient(165deg,var(--card3),var(--card));border:1px solid var(--border-2);box-shadow:0 24px 40px -24px rgba(0,0,0,.65),inset 0 1px 0 rgba(255,255,255,.06)}
    .hc-store-h{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
    .hc-store-h b{font-size:1.05rem;font-weight:600}
    .hc-chip{display:inline-flex;align-items:center;gap:6px;padding:4px 12px;border-radius:999px;border:1px solid var(--border-2);background:color-mix(in srgb,var(--card) 70%,transparent);font-size:.78rem;color:var(--text-2)}
    .hc-chip .dot{width:7px;height:7px;border-radius:50%;background:var(--hc-gb);box-shadow:0 0 8px var(--hc-gb)}
    .hc-chip.off{color:var(--red)} .hc-chip.off .dot{background:var(--red);box-shadow:none}
    .hc-store-pct{font-size:2.7rem;font-weight:500;letter-spacing:-.04em;line-height:1;margin:12px 0 14px}
    .hc-store-pct span{color:var(--muted);font-weight:400}
    .hc-store-bar{position:relative;height:44px;border-radius:999px;background:color-mix(in srgb,var(--muted) 30%,transparent)}
    .hc-store-bar i{position:absolute;left:0;top:0;bottom:0;border-radius:999px;background:linear-gradient(90deg,var(--hc-ga),var(--hc-gb));box-shadow:0 0 24px color-mix(in srgb,var(--hc-gb) 55%,transparent);transition:width .8s cubic-bezier(.16,1,.3,1)}
    .hc-store-bar span{position:absolute;right:16px;top:50%;transform:translateY(-50%);font-weight:600;font-size:.9rem;color:var(--text-2);text-shadow:0 1px 2px rgba(0,0,0,.25)}
    .hc-store-sub{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:12px;color:var(--muted);font-size:.8rem}
    .hc-usage{margin:0}
    .hc-row2{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:8px}
    .hc-row2 .btn-primary{flex:1;min-width:180px;display:flex;align-items:center;justify-content:center;gap:6px;cursor:pointer;margin:0}
    .hc-row2 select{flex:0 0 auto;width:auto;margin:0}
    .hc-search{width:100%;margin:6px 0 4px}
    .hc-up{padding:8px 0;border-top:1px solid var(--border);font-size:.85rem}
    .hc-up .bar{height:10px;background:color-mix(in srgb,var(--muted) 25%,transparent);border-radius:999px;margin-top:7px}
    .hc-up .bar i{display:block;height:100%;width:0;border-radius:999px;background:linear-gradient(90deg,var(--hc-ga),var(--hc-gb));box-shadow:0 0 14px color-mix(in srgb,var(--hc-gb) 50%,transparent);transition:width .4s}
    .hc-up .m{color:var(--muted);font-size:.8rem;margin-top:3px}
    .hc-up.fail .m{color:var(--red)} .hc-up.ok .m{color:var(--green)}
    .hc-list{margin-top:6px}
    .hc-f{display:flex;align-items:center;gap:10px;padding:8px 0;border-top:1px solid var(--border)}
    .hc-th{position:relative;flex:0 0 48px;width:48px;height:48px;border-radius:12px;display:flex;flex-direction:column;gap:1px;align-items:center;justify-content:center;overflow:hidden;color:var(--accent-2,var(--accent));background:linear-gradient(145deg,color-mix(in srgb,var(--accent) 22%,var(--card3,var(--card2))),var(--card3,var(--card2)))}
    .hc-th small{font-size:.55rem;font-weight:800;color:var(--muted);letter-spacing:.04em}
    .hc-th.k-video{color:#ff9b7a;background:linear-gradient(145deg,color-mix(in srgb,#ff7a59 22%,var(--card3,var(--card2))),var(--card3,var(--card2)))}
    .hc-th.k-audio{color:#c49bff;background:linear-gradient(145deg,color-mix(in srgb,#a77bff 24%,var(--card3,var(--card2))),var(--card3,var(--card2)))}
    .hc-th.k-pdf{color:#ff7b7b;background:linear-gradient(145deg,color-mix(in srgb,#ff5c5c 22%,var(--card3,var(--card2))),var(--card3,var(--card2)))}
    .hc-th img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;cursor:pointer;opacity:0;transition:opacity .3s}
    .hc-th.has-img img{opacity:1}
    .hc-in{flex:1;min-width:0}
    .hc-n{word-break:break-word;font-size:.92rem;line-height:1.25}
    .hc-d{color:var(--muted);font-size:.78rem;margin-top:2px}
    .hc-d .off{color:var(--red)}
    .hc-a{display:flex;gap:4px;flex:0 0 auto}
    .hc-a button{background:none;border:1px solid var(--border);border-radius:8px;padding:7px;color:var(--text);cursor:pointer;line-height:0;margin:0;width:auto}
    .hc-a button:disabled{opacity:.35;cursor:not-allowed}
    .hc-a button.del{color:var(--red)}
    .hc-ck{width:20px !important;height:20px;min-height:0;flex:0 0 20px;margin:0 !important;padding:0;accent-color:var(--accent);cursor:pointer}
    .hc-selbar{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:8px 0;font-size:.85rem;color:var(--muted)}
    .hc-selbar label{display:flex;align-items:center;gap:8px;margin:0;cursor:pointer;color:var(--text)}
    .hc-selbar .sp{flex:1}
    .hc-selbar button{background:none;border:1px solid var(--border);border-radius:8px;padding:6px 10px;color:var(--text);cursor:pointer;margin:0;width:auto;display:inline-flex;gap:5px;align-items:center;font-size:.8rem}
    .hc-selbar button.del{color:var(--red)}
    .hc-f.on{background:color-mix(in srgb, var(--accent) 10%, transparent);border-radius:8px}
    .hc-up .hc-a button{line-height:1.2;padding:6px 10px;display:inline-flex;gap:5px;align-items:center;font-size:.8rem}
    .hc-dev{color:var(--accent-2,var(--accent))}
    .hc-cats{display:flex;gap:6px;overflow-x:auto;padding:6px 0 8px}
    .hc-cat{flex:none;display:inline-flex;gap:6px;align-items:center;padding:6px 12px;border-radius:999px;border:1px solid var(--border-2);background:none;color:var(--muted);font-size:.8rem;cursor:pointer;margin:0;width:auto}
    .hc-cat small{opacity:.7}
    .hc-cat.on{background:var(--accent);border-color:var(--accent);color:var(--on-accent,#fff)}
    .hc-crumb{display:flex;align-items:center;gap:8px;font-size:.85rem;color:var(--muted);margin:0 0 4px}
    .hc-crumb:empty{display:none}
    .hc-crumb button{background:none;border:1px solid var(--border);border-radius:8px;padding:5px 10px;color:var(--text);cursor:pointer;margin:0;width:auto}
    .hc-dirth{flex:0 0 48px;width:48px;height:48px;display:grid;place-items:center}
    .hc-dirth svg{width:48px;height:36px}
    .hc-grp{margin:12px 0 2px;font-size:.78rem;font-weight:600;color:var(--muted);text-transform:uppercase;letter-spacing:.04em}
    .hc-tag{color:var(--accent-2,var(--accent))}
    .hc-st{border:1px solid var(--border);border-radius:16px;padding:12px 14px;margin:0 0 10px}
    .hc-bar{height:10px;border-radius:999px;background:color-mix(in srgb,var(--muted) 30%,transparent);overflow:hidden}
    .hc-bar i{display:block;height:100%;border-radius:999px;background:linear-gradient(90deg,var(--hc-ga),var(--hc-gb))}
    .hc-help{font-size:.86rem;line-height:1.5;margin-top:6px}
    .hc-help ul{margin:6px 0 0;padding-left:18px} .hc-help li{margin:4px 0}
    .hc-imp{display:flex;align-items:flex-start;gap:10px;margin:4px 0 8px;font-size:.88rem;cursor:pointer}
    .hc-imp small{display:block;color:var(--muted);font-size:.76rem;margin-top:2px}
    .hc-a button.imp{color:var(--accent)}
    .hc-ctx{position:fixed;z-index:100002;min-width:210px;max-width:86vw;background:var(--card3,var(--card));border:1px solid var(--border-2);border-radius:14px;padding:6px;box-shadow:0 18px 40px rgba(0,0,0,.5)}
    .hc-ctx button{display:block;width:100%;text-align:left;margin:0;padding:9px 12px;border:0;border-radius:9px;background:none;color:var(--text);font:inherit;font-size:.9rem;cursor:pointer}
    .hc-ctx button:hover:not(:disabled){background:color-mix(in srgb,var(--accent) 16%,transparent)}
    .hc-ctx button:disabled{opacity:.4;cursor:not-allowed}
    .hc-ctx button.danger{color:var(--red)}
    .hc-ctx .sep{height:1px;background:var(--border);margin:5px 4px}
    .hc-dl-row{display:flex;justify-content:space-between;gap:12px;padding:6px 0;border-bottom:1px solid var(--border);font-size:.85rem}
    .hc-dl-row span:first-child{color:var(--muted);flex:none}
    .hc-dl-row span:last-child{text-align:right;word-break:break-word}
    .hc-cf{display:flex;gap:12px;align-items:center;margin:8px 0}
    .hc-cf .pv{width:84px;flex:none}
    .hc-sw{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px}
    .hc-sw button{width:26px;height:26px;border-radius:50%;border:2px solid var(--border-2);padding:0;margin:0}
    .hc-th,.hc-in{cursor:pointer}
    #hcViewer{position:fixed;inset:0;z-index:100000;display:flex;flex-direction:column;background:rgba(0,0,0,.94);color:#fff}
    #hcViewer .hv-bar{display:flex;align-items:center;gap:6px;padding:10px 12px;background:rgba(0,0,0,.5)}
    #hcViewer .hv-t{flex:1;min-width:0;display:flex;flex-direction:column}
    #hcViewer .hv-t b{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:.95rem}
    #hcViewer .hv-t small{color:#cfd3dc;font-size:.74rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    #hcViewer .hv-b{background:none;border:1px solid rgba(255,255,255,.3);color:#fff;border-radius:10px;padding:6px 11px;font-size:1.1rem;cursor:pointer;margin:0;width:auto;line-height:1.2}
    #hcViewer .hv-b:disabled{opacity:.3;cursor:default}
    #hcViewer .hv-body{flex:1;min-height:0;display:flex;align-items:center;justify-content:center;overflow:auto;padding:10px}
    #hcViewer img.hv-img,#hcViewer video{max-width:100%;max-height:100%;object-fit:contain}
    #hcViewer video{width:100%;height:100%;background:#000}
    #hcViewer .hv-audio{display:flex;flex-direction:column;align-items:center;gap:16px;width:100%}
    #hcViewer .hv-audio img{width:min(260px,70vw);border-radius:16px}
    #hcViewer audio{width:min(560px,100%)}
    #hcViewer .hv-pdf{align-self:flex-start;width:100%;display:flex;flex-direction:column;align-items:center;gap:10px}
    #hcViewer .hv-pdf canvas{max-width:100%;height:auto;background:#fff;box-shadow:0 2px 14px rgba(0,0,0,.5)}
    #hcViewer .hv-office{align-self:stretch;width:100%;min-height:0;display:flex;flex-direction:column}
    #hcViewer .hv-office>.ho-doc{flex:1}
    #hcViewer pre{align-self:stretch;width:100%;margin:0;padding:14px;background:rgba(255,255,255,.07);border-radius:12px;white-space:pre-wrap;word-break:break-word;overflow:auto;font:13px/1.5 ui-monospace,Menlo,Consolas,monospace;text-align:left;color:#fff}
    #hcViewer .hv-note{text-align:center;max-width:420px;color:#cfd3dc;display:flex;flex-direction:column;align-items:center;gap:12px}
    #hcViewer .hv-note button{background:var(--accent,#6c5ce7);color:var(--on-accent,#fff);border:0;border-radius:12px;padding:10px 18px;font:inherit;cursor:pointer;margin:0;width:auto}
    .hc-drop{border:2px dashed var(--border-2);border-radius:12px;padding:8px 12px;margin:4px 0 8px;text-align:center;color:var(--muted);font-size:.8rem}
    @media (hover:none){.hc-drop{display:none}}
    .hc-note summary{cursor:pointer;list-style:none}
    .hc-note summary::-webkit-details-marker{display:none}
    .hc-note summary::before{content:'▸ ';color:var(--muted)}
    .hc-note[open] summary::before{content:'▾ '}
    #hcSheet.hc-drop-on .modal{outline:3px dashed var(--accent);outline-offset:-6px}
    #hcSheet.hc-drop-on .hc-drop{border-color:var(--accent);color:var(--text)}
    .hc-note{border:1px solid var(--border);border-radius:14px;padding:10px 12px;margin:0 0 10px}
    .hc-note b{font-size:.92rem}
    .hc-note input,.hc-note textarea{width:100%;margin:8px 0 0}
    .hc-note textarea{min-height:90px;resize:vertical;font:inherit;padding:10px 12px;border:1px solid var(--border-2);border-radius:12px;background:var(--bg-2,var(--card));color:var(--text)}
    .hc-note .row{display:flex;gap:8px;margin-top:8px}
    .hc-note .row button{margin:0;width:auto}
    .hc-foot{margin-top:14px;display:flex;gap:8px;flex-wrap:wrap}
    .hc-foot button{flex:1;margin:0;display:inline-flex;align-items:center;justify-content:center;gap:6px}
  `;
  document.head.appendChild(st);
  const sx = document.createElement('style'); sx.id = 'hcStyleX'; sx.textContent = HC_CSS_X; document.head.appendChild(sx);
}

// ---------- Menu à gauche (comme Henzo Cloud) ----------
const HC_IBP = {
  download: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>', pc: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>', shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>',
  restore: '<path d="M4 12a8 8 0 1 0 2.3-5.6M4 4v4h4"/>'
};
const hcIb = (name, title, cls, js, dis) => `<button class="ibtn ${cls || ''}" title="${HC_E(title)}" onclick="${js}" ${dis ? 'disabled' : ''}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${HC_IBP[name]}</svg></button>`;
function hcNowLabel(view){
  if(view === 'send') return 'Envoyer';
  if(view === 'trash') return 'Corbeille';
  if(view === 'storage') return 'État des stockages';
  if(view === 'drive') return 'Sauvegardes Drive';
  if(view === 'help') return 'Aide et guide';
  return (HC_CATS.find(c => c[0] === HC_ST.cat) || HC_CATS[0])[1];
}
const HC_BURGER = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>';
window.hcNavToggle = () => { const n = document.getElementById('hcNav'); if(n) n.classList.toggle('open'); };
function hcNav(view){
  const u = HC_ST.user || {}, adm = u.isAdmin !== false;
  const it = (label, fn, on, hide) => hide ? '' : `<button class="fm-item${on ? ' on' : ''}" type="button" onclick="${fn}"><span>${label}</span></button>`;
  return `<aside class="nav" id="hcNav" aria-label="Menu">
    <div class="nav-top">
      <button class="menu-btn" type="button" aria-label="Ouvrir le menu" onclick="hcNavToggle()">${HC_BURGER}<span class="now"><b>Henzo Cloud</b><small id="hcNavNow">${HC_E(hcNowLabel(view))}</small></span><span class="chev">▾</span></button>
      <button class="chip" type="button" onclick="hcGo('send')">⬆ Envoyer</button>
      <button class="ibtn" type="button" aria-label="Fermer" onclick="agCloseSheet('hcSheet')">✕</button>
    </div>
    <div class="nav-brand"><h1>Henzo Cloud</h1><span class="hint who">${HC_E(u.username || '')}</span></div>
    <div class="nav-body">
      ${it('⬆ Envoyer', "hcGo('send')", view === 'send')}
      <div class="fm-grp">Mes fichiers</div><div id="hcCats"></div>
      <div class="fm-grp">Emplacements</div>
      ${it('🗑 Corbeille', 'hcTrash()', view === 'trash')}
      ${it('📊 État des stockages', 'hcStorage()', view === 'storage', !adm)}
      ${it('☁ Sauvegardes Drive', 'hcDrive()', view === 'drive', !adm)}
      <div class="fm-grp">Réglages</div>
      ${it('❓ Aide et guide', 'hcHelp()', view === 'help')}
      <button class="fm-item" id="hcVaultBtn" type="button" onclick="hcVaultToggle()"><span>🔒 Coffre verrouillé</span></button>
      ${it('⎋ Délier la Super App', 'hcDoUnlink()', false)}
      ${it('✕ Fermer', "agCloseSheet('hcSheet')", false)}
    </div>
  </aside>`;
}
function hcRenderCats(){
  const box = document.getElementById('hcCats'); if(!box) return;
  const files = HC_ST.files || [], onFiles = HC_WIN.view === 'files';
  box.innerHTML = HC_CATS.map(([k, l]) => {
    const n = files.filter(f => hcInCat(f, k)).length;
    if(!n && !['all', 'protected', 'encrypted'].includes(k) && !(onFiles && k === HC_ST.cat)) return '';
    return `<button class="fm-item${onFiles && k === HC_ST.cat ? ' on' : ''}" type="button" title="${HC_E(HC_CAT_DESC[k] || '')}" onclick="hcSetCat('${k}')"><span>${HC_E(l)}</span><small>${n}</small></button>`;
  }).join('');
  { const nw = document.getElementById('hcNavNow'); if(nw) nw.textContent = hcNowLabel(onFiles ? 'files' : HC_WIN.view); }
  hcVaultBtnRefresh();
}
window.hcGo = v => { if(v === 'send') hcSendView(); else hcManager(HC_ST.user, HC_ST.files, HC_ST.usage); };

function hcManager(user, files, usage){
  hcStyle();
  HC_ST.user = user; HC_ST.files = files; HC_ST.usage = usage;
  const seen = hcLs.get('hc_welcome') === '1';
  hcSheet(`
    <section class="store" id="hcUsage"></section>
    <section class="card fm"><div class="fm-main">
      <div class="fm-bar">
        <button id="hcBack" class="fm-back hidden" type="button" aria-label="Retour au dossier précédent" onclick="hcUp()">&#8249;</button>
        <strong id="hcTitle">Tout</strong><span id="hcCount" class="hint"></span>
        <button class="chip" type="button" onclick="hcGo('send')">⬆ Envoyer</button>
      </div>
      <p class="fm-desc" id="hcDesc"></p>
      <div id="hcWelcome" class="welcome${seen ? ' hidden' : ''}">
        <b>👋 Bienvenue dans ton cloud</b>
        <ol>
          <li><b>Envoyer :</b> touche « ⬆ Envoyer » pour ajouter des fichiers ou un dossier.</li>
          <li><b>Important :</b> pour tes RAW et retouches, active « 🛡 Fichier important » : ils sont copiés à plusieurs endroits.</li>
          <li><b>Secret :</b> active « 🔒 Chiffrer » pour que toi seul puisses lire un fichier.</li>
          <li><b>Perdu ?</b> Le bouton « ❓ Aide et guide » du menu explique tout.</li>
        </ol>
        <p class="welcome-actions"><button type="button" onclick="hcHelp()">Ouvrir le guide</button> <button class="chip" type="button" onclick="hcWelcomeOk()">Compris, ne plus afficher</button></p>
      </div>
      <input class="hc-search" id="hcSearch" type="search" placeholder="Rechercher un fichier..." value="${HC_E(HC_ST.q)}" oninput="hcSearch(this.value)">
      <div class="selbar" id="hcSelBar"></div>
      <div id="hcList"></div>
    </div></section>
    <p class="hint" style="text-align:center">Connecté en tant que <b>${HC_E(user.username)}</b>, sans code : la Super App s'en charge. <button class="chip" type="button" onclick="hcRefresh()">↻ Rafraîchir</button></p>`, 'files');
  hcRenderUsage(); hcRenderList(); hcLoadColors(); hcApplyScroll();
}
window.hcOpt = (k, v) => { HC_ST.opt[k] = v; };
window.hcDeleteDir = i => { const d = HC_VIEW.dirs[i]; if(d) hcDeleteFolder(d); };
window.hcWelcomeOk = () => { hcLs.set('hc_welcome', '1'); const w = document.getElementById('hcWelcome'); if(w) w.classList.add('hidden'); };

// ---------- Vue « Envoyer » ----------
function hcSendView(){
  hcStyle();
  const usage = HC_ST.usage || {}, pcOn = usage.pc && usage.pc.configured, o = HC_ST.opt;
  hcSheet(`
    <section class="card" id="hcDrop"><p><strong>Déposer des fichiers</strong></p>
      ${pcOn ? `<label>Où envoyer ?
        <select id="hcTarget" onchange="hcOpt('target',this.value)"><option value="auto"${o.target === 'auto' ? ' selected' : ''}>Automatique (en ligne d'abord, puis mon PC quand c'est plein)</option><option value="pc"${o.target === 'pc' ? ' selected' : ''}>Directement sur mon PC</option></select></label>` : ''}
      <label class="protect"><input id="hcImportant" type="checkbox" ${o.important ? 'checked' : ''} onchange="hcOpt('important',this.checked)"><span class="sw" aria-hidden="true"></span>
        <span class="pt"><b>🛡 Fichier important</b><small>Active pour tes RAW, presets et retouches : le fichier est gardé à plusieurs endroits (en ligne, sur ton PC et sur Google Drive) pour ne jamais être perdu.</small></span></label>
      <label class="protect"><input id="hcEncrypt" type="checkbox" ${o.encrypt ? 'checked' : ''} onchange="hcOpt('encrypt',this.checked)"><span class="sw" aria-hidden="true"></span>
        <span class="pt"><b>🔒 Chiffrer (seul toi peux lire)</b><small>Le fichier et son nom sont chiffrés dans ton navigateur avec le mot de passe de ton coffre, avant d'être envoyés. Le site, Render, Cloudflare et Google ne peuvent pas les lire. Pas d'aperçu en miniature. Si tu oublies le mot de passe, le fichier est perdu pour toujours.</small></span></label>
      <label>Cet appareil s'appelle
        <input id="hcDevice" maxlength="60" placeholder="Ex. Téléphone de Henzo" value="${HC_E(hcDevice())}" onchange="hcSetDevice(this)"></label>
      <div class="dropzone">Glisse tes fichiers ou dossiers ici (partout sur la page), ou choisis-les ci-dessous.</div>
      <input type="file" multiple onchange="hcPicked(this)">
      <p class="hcx-actions"><button class="chip" type="button" onclick="this.nextElementSibling.click()">Choisir un dossier</button><input type="file" webkitdirectory multiple hidden onchange="hcPickedFolder(this)"></p>
      <p class="hint">Les gros fichiers sont envoyés par morceaux. Si la connexion coupe, touche « Réessayer » : l'envoi reprend où il s'était arrêté. Tu peux annuler ou supprimer un envoi à tout moment.</p>
      <div id="hcUps"></div>
      <div id="hcPending"></div>
    </section>
    <section class="card"><p><strong>Envoyer du texte</strong></p>
      <p class="hint" style="margin:0 0 10px">Écris ou colle un texte (un lien, un code, une adresse...) : il est rangé comme un fichier .txt, et tu pourras le copier depuis n'importe quel appareil. Tu peux y joindre des fichiers (photos, captures d'écran, etc.).</p>
      <input id="hcNoteTitle" maxlength="80" placeholder="Titre (facultatif)" oninput="hcNoteSave()">
      <textarea id="hcNoteText" rows="5" placeholder="Écris ou colle ton texte ici..." oninput="hcNoteSync();hcNoteSave()" onpaste="hcNotePasteEvt(event)"></textarea>
      <div id="hcNoteFiles"></div>
      <input id="hcNoteAttach" type="file" multiple hidden onchange="hcNoteAttach(this)">
      <p class="hcx-actions"><button class="chip" type="button" onclick="hcNotePaste()">Coller</button> <button class="chip" type="button" onclick="document.getElementById('hcNoteAttach').click()">📎 Joindre des fichiers</button> <button id="hcNoteSend" type="button" onclick="hcSendNote()" disabled>Envoyer</button></p>
      <p class="hint" style="margin:6px 0 0">Tu peux joindre photos, captures d'écran, vidéos, documents... avec ou sans texte. Une capture copiée se colle directement dans la zone de texte.</p>
      <p id="hcNoteMsg" class="hint"></p>
    </section>`, 'send');
  hcRenderUps(); hcLoadPending(); hcNoteRestore(); hcRenderNoteFiles(); hcApplyScroll();
}

async function hcLoadColors(){
  try { const r = await hcApi('GET', '/folders'); HC_ST.colors = (r && r.colors) || {}; hcRenderList(); } catch(e){ /* ancien serveur : dossiers sans couleur */ }
}

function hcRenderUsage(){
  const el = document.getElementById('hcUsage'); const u = HC_ST.usage; if(!el || !u) return;
  const n = HC_ST.files.length;
  const pct = u.limit ? Math.min(100, (u.used / u.limit) * 100) : 0;
  const pctTxt = pct === 0 ? '0' : pct < 10 ? pct.toFixed(1).replace('.', ',') : Math.round(pct);
  const free = Math.max(0, u.limit - u.used);
  let pc = '', pcOff = '';
  if(u.pc && u.pc.configured){
    if(u.pc.online) pc = `<span class="chip2"><span class="dot"></span>PC allumé${u.pc.freeBytes != null ? ` · ${HC_SIZE(u.pc.freeBytes)} libres` : ''}</span>`;
    else {
      pc = `<span class="chip2 off"><span class="dot"></span>PC éteint</span>`;
      const ago = u.pc.lastSeen ? Math.round((Date.now() - new Date(u.pc.lastSeen)) / 60000) : null;
      pcOff = `<details class="pc-why"><summary>PC injoignable : que faire ?</summary><div class="hint">Le site ne reçoit plus de nouvelles de ton PC (${ago == null ? 'jamais reçu' : ago < 60 ? `dernières nouvelles il y a ${ago} min` : `dernières nouvelles le ${HC_DATE(u.pc.lastSeen)}`}). Vérifie sur le PC que l'app Henzo Cloud est lancée : sa page <b>http://localhost:8788</b> dit ce qui ne va pas. <button class="chip" type="button" style="margin-top:6px" onclick="hcRefresh()">Vérifier de nouveau</button></div></details>`;
    }
  }
  el.innerHTML = `<div class="store-h"><b>Stockage en ligne</b><span class="chip2">${n} fichier${n > 1 ? 's' : ''}</span></div>
    <div class="store-pct">${pctTxt}<span>%</span></div>
    <div class="store-bar"><i style="width:${u.used > 0 ? `max(44px, ${pct}%)` : '0'}"></i><span>${HC_SIZE(free)} libres</span></div>
    <div class="store-sub"><span>${HC_SIZE(u.used)} utilisés sur ${HC_SIZE(u.limit)} (à vous tous)</span>${u.trash ? `<span>· Corbeille ${HC_SIZE(u.trash)}</span>` : ''}${pc}</div>
    ${pcOff}`;
}

// ---------- Catégories et dossiers ----------
// Un fichier envoyé depuis un dossier s'appelle « Dossier › Sous › fichier.ext » : on en refait des dossiers.
const HC_SEP = ' › ';
const HC_EXT = {
  photo: 'jpg jpeg png gif webp heic heif tif tiff bmp svg cr2 cr3 nef arw dng raf orf rw2 srw pef',
  video: 'mp4 mov mkv avi webm m4v mts m2ts wmv flv 3gp',
  audio: 'mp3 wav flac m4a aac ogg wma aiff',
  doc: 'pdf doc docx xls xlsx ppt pptx txt md csv rtf odt ods odp json',
  creation: 'psd psb ai indd xmp lrtemplate lrcat grd abr atn cube 3dl prproj aep fig sketch otf ttf woff woff2 zip rar 7z',
};
const HC_EXTK = {};
for(const [k, l] of Object.entries(HC_EXT)) for(const e of l.split(' ')) HC_EXTK[e] = k;
const hcCatOf = f => HC_EXTK[(f.name.split('.').pop() || '').toLowerCase()] || 'other';
const HC_CATS = [['all', 'Tout'], ['protected', '🛡 Protégés'], ['encrypted', '🔒 Chiffrés'], ['photo', 'Photos'], ['video', 'Vidéos'], ['audio', 'Musique'], ['doc', 'Documents'], ['creation', 'Presets et créations'], ['other', 'Autres']];
const HC_CAT_DESC = {
  all: 'Tes fichiers normaux, du plus récent au plus ancien.',
  protected: 'Tes fichiers importants : gardés en ligne sur une place réservée, copiés sur ton PC et tes Google Drive.',
  encrypted: 'Fichiers chiffrés avec le mot de passe du coffre de Henzo Cloud. Leur contenu et leur nom ne sont pas lisibles ici.',
  photo: 'Photos et fichiers RAW.', video: 'Vidéos.', audio: 'Musique et sons.', doc: 'PDF, Word, Excel, texte...',
  creation: 'Presets, retouches, polices, archives ZIP...', other: 'Les autres types de fichiers.'
};
const hcInCat = (f, c) => c === 'all' ? !f.encrypted : c === 'protected' ? !!f.important : c === 'encrypted' ? !!f.encrypted : (!f.important && !f.encrypted && hcCatOf(f) === c);
const hcIsHex = c => typeof c === 'string' && /^#[0-9a-fA-F]{6}$/.test(c);
const hcMix = (h, to, t) => '#' + [1, 3, 5].map((i, n) => Math.max(0, Math.min(255, Math.round(parseInt(h.slice(i, i + 2), 16) + (to[n] - parseInt(h.slice(i, i + 2), 16)) * t))).toString(16).padStart(2, '0')).join('');
let hcSvgN = 0;
function hcFolderSvg(color){
  const id = 'hcfg' + (++hcSvgN);
  let top = '#4a4d57', bottom = '#1b1d23', back = '#0d0e11', line = 'rgba(255,255,255,.22)';
  if(hcIsHex(color)){ top = hcMix(color, [255, 255, 255], .22); bottom = hcMix(color, [0, 0, 0], .2); back = hcMix(color, [0, 0, 0], .45); line = 'rgba(255,255,255,.28)'; }
  return `<svg viewBox="0 0 96 72" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${top}"/><stop offset="1" stop-color="${bottom}"/></linearGradient></defs><path d="M6 14a8 8 0 0 1 8-8h22l8 9h38a8 8 0 0 1 8 8v39a8 8 0 0 1-8 8H14a8 8 0 0 1-8-8z" fill="${back}" stroke="${line}" stroke-width="1.2"/><rect x="6" y="22" width="84" height="44" rx="8" fill="url(#${id})" stroke="${line}" stroke-width="1.2"/></svg>`;
}
function hcBucket(iso){
  const day = d => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diff = Math.round((day(new Date()) - day(new Date(iso))) / 86400000);
  if(diff <= 0) return ["Aujourd'hui", 0]; if(diff === 1) return ['Hier', 1]; if(diff <= 7) return ['7 derniers jours', 2]; if(diff <= 30) return ['30 derniers jours', 3];
  return ['Plus ancien', 4];
}
// Vue courante : { dirs:[{name,path,list}], files:[{f,label}], search }
let HC_VIEW = { dirs: [], files: [], search: false };
function hcCompute(){
  const q = HC_ST.q.trim().toLowerCase();
  const inCat = HC_ST.files.filter(f => hcInCat(f, HC_ST.cat));
  if(q){ HC_VIEW = { dirs: [], files: inCat.filter(f => f.name.toLowerCase().includes(q)).map(f => ({ f, label: f.name })), search: true }; return HC_VIEW; }
  const root = { dirs: new Map(), files: [] };
  for(const f of inCat){
    const parts = f.encrypted && !f.meta ? [f.name] : f.name.split(HC_SEP);
    let node = root;
    for(const d of parts.slice(0, -1)){ if(!node.dirs.has(d)) node.dirs.set(d, { dirs: new Map(), files: [] }); node = node.dirs.get(d); }
    node.files.push({ f, label: parts[parts.length - 1] });
  }
  const all = n => [...n.files.map(x => x.f), ...[...n.dirs.values()].flatMap(all)];
  let node = root; const path = [];
  for(const d of HC_ST.cwd){ const nx = node.dirs.get(d); if(!nx) break; node = nx; path.push(d); }
  HC_ST.cwd = path;
  HC_VIEW = { dirs: [...node.dirs].map(([name, sub]) => ({ name, path: [...path, name].join(HC_SEP), list: all(sub) })), files: node.files, search: false };
  return HC_VIEW;
}
const hcVisible = () => hcCompute().files.map(x => x.f);
window.hcSetCat = async c => {
  HC_ST.cat = c; HC_ST.cwd = []; hcLs.set('hc_cat', c); HC_ST.sel.clear();
  if(HC_WIN.view !== 'files') hcManager(HC_ST.user, HC_ST.files, HC_ST.usage); else { hcRenderList(); const nv = document.getElementById('hcNav'); if(nv) nv.classList.remove('open'); }
  if(c === 'encrypted' && !hcVaultOpen() && HC_ST.files.some(f => f.encrypted)) await hcUnlockVault(); // ouvre le coffre pour afficher les noms
};
window.hcOpenDir = i => { const d = HC_VIEW.dirs[i]; if(!d) return; HC_ST.cwd = d.path.split(HC_SEP); HC_ST.sel.clear(); hcRenderList(); };
window.hcUp = () => { HC_ST.cwd = HC_ST.cwd.slice(0, -1); HC_ST.sel.clear(); hcRenderList(); };

function hcRenderList(){
  const box = document.getElementById('hcList'); if(!box) return;
  { const n = document.getElementById('hcVaultNote'); if(n) n.remove(); }
  const V = hcCompute();
  hcRenderCats();
  const catLabel = (HC_CATS.find(c => c[0] === HC_ST.cat) || HC_CATS[0])[1];
  const put = (id, fn) => { const e = document.getElementById(id); if(e) fn(e); };
  const total = V.files.length + V.dirs.reduce((t, d) => t + d.list.length, 0);
  put('hcTitle', e => { e.textContent = V.search ? 'Recherche' : [catLabel, ...HC_ST.cwd].join(' › '); });
  put('hcDesc', e => { e.textContent = V.search ? '' : HC_ST.cwd.length ? 'Tu es dans un dossier : le bouton « ‹ » en haut te ramène en arrière.' : (HC_CAT_DESC[HC_ST.cat] || ''); });
  put('hcBack', e => e.classList.toggle('hidden', !(HC_ST.cwd.length && !V.search)));
  put('hcCount', e => { e.textContent = `${total} fichier${total > 1 ? 's' : ''}`; });
  const ids = new Set(HC_ST.files.map(f => f.id));
  [...HC_ST.sel].forEach(id => { if(!ids.has(id)) HC_ST.sel.delete(id); }); // fichiers disparus
  hcRenderSel(V.files.map(x => x.f));
  if(HC_ST.cat === 'encrypted' && !hcVaultOpen() && HC_ST.files.some(f => f.encrypted)) box.insertAdjacentHTML('beforebegin', '<div id="hcVaultNote" class="card" style="display:flex;align-items:center;gap:14px;flex-wrap:wrap;border-style:dashed;margin:12px 0 0"><span style="flex:1;min-width:200px;color:var(--muted)">🔒 Les noms de tes fichiers chiffrés sont cachés tant que le coffre est verrouillé.</span><button type="button" onclick="hcVaultToggle()">🔓 Ouvrir le coffre</button></div>');
  if(!V.files.length && !V.dirs.length){ box.innerHTML = `<p class="hint">${HC_ST.q.trim() ? 'Aucun fichier ne correspond.' : HC_ST.files.length ? 'Aucun fichier ici.' : 'Aucun fichier pour le moment. Touche « ⬆ Envoyer ».'}</p>`; return; }
  const T = window.HCThumbs;
  const items = [
    ...V.dirs.map((d, i) => ({ d, i, date: d.list.reduce((m, f) => (f.createdAt > m ? f.createdAt : m), '') })),
    ...V.files.map(x => ({ x, date: x.f.createdAt }))
  ].sort((a, b) => (a.date < b.date ? 1 : -1));
  let last = -1, html = '', open = false;
  const grid = () => { if(!open){ html += '<div class="fm-grid">'; open = true; } };
  for(const it of items){
    if(!V.search){
      const [lab, rank] = hcBucket(it.date);
      if(rank !== last){ last = rank; if(open){ html += '</div>'; open = false; } html += `<h3 class="fm-h">${HC_E(lab)}</h3>`; }
    }
    grid();
    if(it.d){
      const d = it.d, total2 = d.list.reduce((t, f) => t + f.size, 0);
      html += `<div class="f folder" data-did="${it.i}" title="Ouvrir le dossier" onclick="hcOpenDir(${it.i})"><div class="fold">${hcFolderSvg(HC_ST.colors[d.path])}</div>
        <div class="in"><div class="n">${HC_E(d.name)}</div><div class="d">${d.list.length} élément${d.list.length > 1 ? 's' : ''} · ${HC_SIZE(total2)}</div></div>
        <div class="a">${hcIb('trash', 'Mettre tout le dossier à la corbeille', 'del', `event.stopPropagation();hcDeleteDir(${it.i})`)}</div></div>`;
      continue;
    }
    const { f, label } = it.x, id = HC_E(f.id);
    const k = T ? T.kind(f.name, f.mime) : 'file';
    const ext = (f.name.split('.').pop() || '').slice(0, 4).toUpperCase();
    const where = f.location === 'pc' ? ` · <span class="${f.offline ? 'off' : ''}">${f.offline ? 'Sur le PC, hors ligne' : 'Sur le PC'}</span>`
      : f.moving ? ' · <span class="wait">Déplacement vers le PC...</span>'
      : f.toPc ? ' · <span class="wait">Ira sur le PC quand il sera rallumé</span>' : '';
    let badges = '';
    if(f.important){
      const n = (f.drive || []).length;
      badges += ` · 🛡 Important${n ? ` · ${n} copie${n > 1 ? 's' : ''} Drive` : ''}`;
      if(f.driveError) badges += ` · <span class="off" title="${HC_E(f.driveError)}">Drive : ${HC_E(f.driveError)}</span>`;
      if(f.pcCopy === 'done') badges += ' · copie PC ✓';
      else if(f.pcCopy === 'running') badges += ' · <span class="wait">copie PC en cours...</span>';
      else if(f.pcCopy === 'error') badges += ` · <span class="off" title="${HC_E(f.pcCopyError || '')}">PC : ${HC_E(f.pcCopyError || 'copie échouée')}</span>`;
    }
    if(f.encrypted) badges += ' · 🔒 Chiffré';
    const canMove = f.location !== 'pc' && HC_ST.usage && HC_ST.usage.pc && HC_ST.usage.pc.configured;
    const on = HC_ST.sel.has(f.id);
    const th = f.encrypted ? `<div class="th" onclick="hcView('${id}')" style="font-size:1.6rem">🔒</div>`
      : `<div class="th k-${k}" data-th="${id}" onclick="hcView('${id}')">${T ? T.icon(k, 22) : ''}<small>${HC_E(ext)}</small>${f.hasThumb ? `<img alt="" data-hcid="${id}" onload="this.parentNode.classList.add('has-img')">` : ''}</div>`;
    html += `<div class="f${on ? ' on' : ''}" data-fid="${id}" data-flabel="${HC_E(label)}">
      <label class="ck" title="Sélectionner"><input type="checkbox" class="hc-ck" ${on ? 'checked' : ''} onchange="hcToggle('${id}', this.checked)"></label>
      ${th}
      <div class="in" onclick="hcView('${id}')"><div class="n">${HC_E(label)}</div><div class="d">${HC_SIZE(f.size)} · ${HC_DATE(f.createdAt)}${where}${badges}${f.device ? ` · <span class="dev">${HC_DEV_IC} ${HC_E(f.device)}</span>` : ''}</div></div>
      <div class="a">
        ${hcIb('shield', f.important ? 'Retirer « Important » (et les copies de sauvegarde)' : 'Marquer comme Important : copie sur ton PC et tes Google Drive', f.important ? 'on' : '', `hcImportant('${id}')`, f.location === 'pc')}
        ${hcIb('download', 'Télécharger' + (f.encrypted ? ' (déchiffré dans ton navigateur)' : ''), '', `hcDownload('${id}')`, f.offline)}
        ${canMove ? hcIb('pc', 'Déplacer sur mon PC : libère de la place en ligne', '', `hcMove('${id}')`, f.moving || f.toPc) : ''}
        ${hcIb('trash', 'Mettre à la corbeille (récupérable pendant 30 jours)', 'del', `hcDelete('${id}')`)}
      </div></div>`;
  }
  if(open) html += '</div>';
  box.innerHTML = html;
  hcAttachMenu(box);
  V.files.map(x => x.f).filter(f => f.moving).forEach(f => hcWatchMove(f.id));
  // Miniatures : demandées par paquets quand elles apparaissent à l'écran.
  const imgs = box.querySelectorAll('img[data-hcid]');
  const load = im => { const id = im.dataset.hcid; delete im.dataset.hcid; hcWantThumb(id, im); };
  if('IntersectionObserver' in window){
    const ob = new IntersectionObserver(en => en.forEach(e => { if(e.isIntersecting){ ob.unobserve(e.target); load(e.target); } }), { rootMargin: '200px' });
    imgs.forEach(im => ob.observe(im));
  } else imgs.forEach(load);
  // Fichiers sans miniature (envoyés avant, ou depuis le PC) : on la fabrique en arrière-plan (jamais pour un fichier chiffré).
  if(window.HCThumbs && window.HCThumbs.canThumb) V.files.map(x => x.f).filter(f => !f.hasThumb && !f.offline && !f.encrypted && window.HCThumbs.canThumb(f.name, f.mime)).forEach(hcBackfill);
}

// ---------- Miniatures (photo, vidéo, PDF, pochette de musique) ----------
const HC_THUMBS = new Map(), HC_WANT = new Map();
let hcThumbTimer = null;
function hcWantThumb(id, img){
  if(HC_THUMBS.has(id)){ img.src = HC_THUMBS.get(id); return; }
  if(!HC_WANT.has(id)) HC_WANT.set(id, []);
  HC_WANT.get(id).push(img);
  clearTimeout(hcThumbTimer); hcThumbTimer = setTimeout(hcFlushThumbs, 60);
}
async function hcFlushThumbs(){
  const ids = [...HC_WANT.keys()].slice(0, 100);
  const waiting = ids.map(i => [i, HC_WANT.get(i)]);
  ids.forEach(i => HC_WANT.delete(i));
  try {
    const { thumbs } = await hcApi('POST', '/thumbs', { ids });
    for(const [i, imgs] of waiting) if(thumbs[i]){ HC_THUMBS.set(i, thumbs[i]); imgs.forEach(im => { im.src = thumbs[i]; }); }
  } catch(e){}
  if(HC_WANT.size) hcThumbTimer = setTimeout(hcFlushThumbs, 60);
}
const HC_TRIED = new Set((() => { try { return JSON.parse(localStorage.getItem('hc_thumb_tried') || '[]'); } catch(e){ return []; } })());
const HC_BACK = []; let hcBackBusy = false;
function hcBackfill(f){
  if(HC_TRIED.has(f.id) || HC_BACK.some(x => x.id === f.id)) return;
  HC_BACK.push(f); hcRunBackfill();
}
async function hcRunBackfill(){
  if(hcBackBusy) return; hcBackBusy = true;
  while(HC_BACK.length){
    const f = HC_BACK.shift();
    if(f.encrypted) continue; // jamais de miniature pour un fichier chiffré
    // Les RAW/PSD se lisent en entier pour trouver leur aperçu : pas en tâche de fond sur données mobiles ou en économie de données.
    const cx = navigator.connection;
    if(window.HCThumbs.thumbKind(f.name, f.mime) === 'embedded' && cx && (cx.saveData || cx.type === 'cellular')) continue; // on réessaiera plus tard
    HC_TRIED.add(f.id);
    try { localStorage.setItem('hc_thumb_tried', JSON.stringify([...HC_TRIED].slice(-1000))); } catch(e){}
    if(f.size > window.HCThumbs.maxBytes(f.name, f.mime)) continue; // trop gros à relire
    try {
      const { url } = await hcApi('GET', `/files/${f.id}/download`);
      const data = await window.HCThumbs.make(url, f.name, f.mime);
      if(data){ await hcApi('POST', `/files/${f.id}/thumb`, { data }); HC_THUMBS.set(f.id, data); f.hasThumb = true; hcShowThumb(f.id, data); }
    } catch(e){}
  }
  hcBackBusy = false;
}
function hcShowThumb(id, data){
  const th = document.querySelector(`[data-th="${CSS.escape(id)}"]`);
  if(!th || th.querySelector('img')) return;
  const im = document.createElement('img'); im.alt = '';
  im.onload = () => th.classList.add('has-img');
  im.src = data; th.appendChild(im);
}
// Le lecteur de PDF (pdf.js) et la fabrique de miniatures : chargés une fois.
(function(){ if(window.HCThumbs) return; const sc = document.createElement('script'); sc.src = 'henzo-miniatures.js?v=3'; document.head.appendChild(sc); })();
(function(){ if(window.HCOffice) return; const sc = document.createElement('script'); sc.src = 'henzo-office.js?v=2'; document.head.appendChild(sc); })();

window.hcSearch = v => { HC_ST.q = v; hcRenderList(); };

// ---------- Sélection de plusieurs fichiers ----------
function hcRenderSel(L){
  const bar = document.getElementById('hcSelBar'); if(!bar) return;
  L = L || hcVisible();
  if(!L.length){ bar.innerHTML = ''; return; }
  const n = HC_ST.sel.size;
  const all = L.every(f => HC_ST.sel.has(f.id));
  const size = HC_ST.files.filter(f => HC_ST.sel.has(f.id)).reduce((t, f) => t + f.size, 0);
  const pcOn = HC_ST.usage && HC_ST.usage.pc && HC_ST.usage.pc.configured;
  bar.innerHTML = `<label><input type="checkbox" class="hc-ck" ${all ? 'checked' : ''} onchange="hcSelAll(this.checked)"> ${n ? `${n} sélectionné${n > 1 ? 's' : ''} (${HC_SIZE(size)})` : 'Tout sélectionner'}</label>
    <span class="sp"></span>
    ${n ? `<button onclick="hcBatchDownload()">${HC_IC('download', 14)} Télécharger</button>
      ${pcOn ? `<button onclick="hcBatchMove()">${HC_PC.replace('width="16" height="16"', 'width="14" height="14"')} Vers le PC</button>` : ''}
      <button class="del" onclick="hcBatchDelete()">${HC_IC('trash', 14)} Corbeille</button>
      <button onclick="hcSelAll(false)">Annuler</button>` : ''}`;
}
window.hcToggle = (id, on) => { on ? HC_ST.sel.add(id) : HC_ST.sel.delete(id); hcRenderList(); };
window.hcSelAll = on => { hcVisible().forEach(f => on ? HC_ST.sel.add(f.id) : HC_ST.sel.delete(f.id)); if(!on) HC_ST.sel.clear(); hcRenderList(); };

const hcChosen = () => HC_ST.files.filter(f => HC_ST.sel.has(f.id));

window.hcBatchDelete = async function(){
  const L = hcChosen(); if(!L.length) return;
  if(!await hcAsk(`Mettre ${L.length} fichier${L.length > 1 ? 's' : ''} à la corbeille ?\nTu pourras les récupérer pendant 30 jours (bouton Corbeille).`)) return;
  let bad = 0;
  for(const f of L){ try { await hcApi('DELETE', `/files/${f.id}`); HC_ST.sel.delete(f.id); } catch(e){ bad++; } }
  HC_TOAST(bad ? `${L.length - bad} mis à la corbeille, ${bad} en échec` : `${L.length} mis à la corbeille`);
  hcRefresh();
};

window.hcBatchMove = async function(){
  const L = hcChosen().filter(f => f.location !== 'pc' && !f.moving && !f.toPc);
  if(!L.length){ alert('Les fichiers choisis sont déjà sur ton PC (ou en route).'); return; }
  const size = L.reduce((t, f) => t + f.size, 0);
  if(!await hcAsk(`Déplacer ${L.length} fichier${L.length > 1 ? 's' : ''} sur ton PC ?\n\nÇa libère ${HC_SIZE(size)} en ligne. Les fichiers restent dans ta liste et se téléchargent quand ton PC est allumé.`)) return;
  let done = 0;
  for(const f of L){
    try { await hcApi('POST', `/files/${f.id}/move-to-pc`, {}); done++; }
    catch(e){ alert(`${f.name} : ${e.message}`); break; } // PC éteint ou plein : inutile d'insister
  }
  if(done) HC_TOAST(`${done} fichier${done > 1 ? 's' : ''} en route vers le PC`);
  HC_ST.sel.clear();
  hcRefresh();
};

window.hcBatchDownload = async function(){
  const L = hcChosen().filter(f => !f.offline);
  if(!L.length){ alert('Ces fichiers sont sur ton PC, qui est éteint.'); return; }
  if(L.length > 1) HC_TOAST(`Téléchargement de ${L.length} fichiers... (le navigateur peut demander l'autorisation)`);
  for(const f of L){
    try {
      if(f.encrypted){ await hcDownload(f.id); await hcSleep(1200); continue; }
      const { url } = await hcApi('GET', `/files/${f.id}/download`);
      const a = document.createElement('a'); a.href = url; a.rel = 'noopener'; a.download = f.name;
      document.body.appendChild(a); a.click(); a.remove();
      await hcSleep(1200); // un par un, sinon le navigateur en bloque
    } catch(e){ alert(`${f.name} : ${e.message}`); }
  }
};

window.hcRefresh = async function(){
  try {
    const [files, usage] = await Promise.all([hcApi('GET', '/files'), hcApi('GET', '/usage')]);
    if(HC_ST.user) hcCacheSave(HC_ST.user, files.files || [], usage);
    await hcReveal(files.files || []);
    HC_ST.files = files.files || []; HC_ST.usage = usage;
    hcLoadColors();
    hcRenderUsage(); hcRenderList();
  } catch(e){ HC_TOAST(e.message); }
};

window.hcDownload = async function(id, view){
  const f = HC_ST.files.find(x => x.id === id);
  if(f && f.offline){ alert('Ce fichier est sur ton PC, qui est éteint. Rallume-le puis réessaie.'); return; }
  try {
    const { url } = await hcApi('GET', `/files/${id}/download`);
    if(f && f.encrypted){
      // Fichier chiffré : déchiffré dans le navigateur, puis enregistré.
      if(!await hcUnlockVault()) return;
      const r = await fetch(url); if(!r.ok) throw new Error('Téléchargement impossible.');
      const plain = await HC_VM.decryptBlob(await r.blob());
      const a = document.createElement('a'); a.href = URL.createObjectURL(plain); a.download = f.name.split(HC_SEP).pop();
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 60000);
      return;
    }
    if(view){ window.open(url, '_blank', 'noopener'); return; }
    const a = document.createElement('a'); a.href = url; a.rel = 'noopener';
    if(f) a.download = f.name;
    document.body.appendChild(a); a.click(); a.remove();
  } catch(e){ alert(e.message); }
};

// ---------- Coffre chiffré (le mot de passe reste dans la mémoire de la page, jamais envoyé ni gardé) ----------
// Le code de chiffrement est celui de Henzo Cloud (henzo-vault.js) : AES-256-GCM, tout se passe dans le navigateur.
// Ce coffre est différent du coffre de mots de passe de la Super App.
let HC_VM = null;
async function hcVault(){ if(!HC_VM) HC_VM = await import('./henzo-vault.js?v=1'); return HC_VM; }
const hcVaultOpen = () => !!(HC_VM && HC_VM.hasPassphrase());
try { sb.auth.onAuthStateChange(ev => { if(ev === 'SIGNED_OUT' && HC_VM) HC_VM.setPassphrase(null); }); } catch(e){}
// Noms des fichiers chiffrés : opaques sur le serveur ; coffre ouvert, on les déchiffre ici.
async function hcReveal(files){
  if(!hcVaultOpen()) return;
  for(const f of files){
    if(!f.encrypted || !f.encMeta) continue;
    try { const m = await HC_VM.decryptMeta(f.encMeta); f.meta = m; f.name = String(m.name || f.name); f.note = m.note || ''; } catch(e){ /* illisible : le nom reste caché */ }
  }
}
function hcVaultBtnRefresh(){ const b = document.getElementById('hcVaultBtn'); if(b){ const t = b.querySelector('span') || b; t.textContent = hcVaultOpen() ? '🔓 Coffre ouvert (verrouiller)' : '🔒 Coffre verrouillé'; } }
// Demande le mot de passe (une fois par visite). Rend true si le coffre est ouvert.
function hcUnlockVault(){
  return new Promise(async resolve => {
    try { await hcVault(); } catch(e){ alert('Le coffre chiffré ne peut pas se charger : ' + e.message); return resolve(false); }
    if(HC_VM.hasPassphrase()) return resolve(true);
    let check;
    try { check = (await hcApi('GET', '/vault')).check; } catch(e){ alert(e.message); return resolve(false); }
    let opened = false;
    const body = check
      ? `<div class="ag-hint" style="margin-top:0">Tape le mot de passe de ton coffre. Il reste dans cette page : il n'est jamais envoyé.</div><input id="hcVp1" type="password" autocomplete="off" placeholder="Mot de passe du coffre">`
      : `<div class="ag-hint" style="margin-top:0">Crée le mot de passe de ton coffre. Il sert à chiffrer tes fichiers : toi seul pourras les lire.</div>
         <div class="ag-hint" style="color:var(--red)">Si tu l'oublies, tes fichiers chiffrés sont perdus pour toujours. Personne ne peut le retrouver. Note-le dans un endroit sûr.</div>
         <input id="hcVp1" type="password" autocomplete="new-password" placeholder="Nouveau mot de passe (12 caractères ou plus)"><input id="hcVp2" type="password" autocomplete="new-password" placeholder="Retape le mot de passe" style="margin-top:8px">`;
    hcDialog({ title: check ? 'Ouvrir le coffre' : 'Créer ton coffre', body, ok: check ? 'Ouvrir' : 'Créer le coffre', onOk: async () => {
      const pass = document.getElementById('hcVp1').value;
      if(check){
        HC_VM.setPassphrase(pass);
        if(!(await HC_VM.verifyCheck(check))){ HC_VM.setPassphrase(null); throw new Error('Mot de passe incorrect.'); }
      } else {
        if(pass.length < 12) throw new Error('Choisis au moins 12 caractères (une phrase facile à retenir marche très bien).');
        if(pass !== document.getElementById('hcVp2').value) throw new Error('Les deux mots de passe sont différents.');
        HC_VM.setPassphrase(pass);
        await hcApi('PUT', '/vault', { check: await HC_VM.makeCheck() });
      }
      opened = true; hcVaultBtnRefresh();
    } });
    const t = setInterval(() => { if(!document.getElementById('hcDlg')){ clearInterval(t); if(opened) hcRefresh(); resolve(opened); } }, 200);
  });
}
window.hcVaultToggle = async function(){
  if(hcVaultOpen()){ HC_VM.setPassphrase(null); hcVaultBtnRefresh(); await hcRefresh(); HC_TOAST('Coffre verrouillé : les noms des fichiers chiffrés sont de nouveau cachés.'); return; }
  await hcUnlockVault();
};
// Envoi d'un fichier depuis le code (chiffrer / déchiffrer un fichier déjà là) : rend true si l'envoi a réussi.
const hcUploadFile = (file, opts) => new Promise(res => hcAddFiles([file], res, opts));
async function hcEncryptExisting(f){
  if(!await hcAsk(`Chiffrer « ${f.name} » ?\n\nLe fichier est remplacé par une version chiffrée que toi seul peux lire, avec le mot de passe de ton coffre. La version non chiffrée est supprimée DÉFINITIVEMENT (sans passer par la corbeille), copies Drive et PC comprises.`)) return;
  if(!await hcUnlockVault()) return;
  let blob;
  try {
    const { url } = await hcApi('GET', `/files/${f.id}/download`);
    const r = await fetch(url); if(!r.ok) throw new Error('Téléchargement impossible.');
    blob = await r.blob();
  } catch(e){ alert(e.message); return; }
  const plain = new File([blob], f.name, { type: f.mime || '', lastModified: Date.parse(f.createdAt) || Date.now() });
  if(!await hcUploadFile(plain, { encrypted: true, important: !!f.important })){ alert("Le chiffrement n'a pas abouti : l'original n'a pas été supprimé."); return; }
  try { await hcApi('DELETE', `/files/${f.id}`); } catch(e){ /* déjà à la corbeille */ }
  try { await hcApi('DELETE', `/trash/${f.id}`); } catch(e){ alert("Le fichier chiffré est en place, mais je n'ai pas pu effacer l'original : " + e.message + '\n\nVide la corbeille à la main.'); }
  hcRefresh();
}
async function hcDecryptFiles(list){
  const n = list.length;
  if(!await hcAsk(`Déchiffrer ${n === 1 ? '« ' + list[0].name + ' »' : n + ' fichiers'} ?\n\n${n === 1 ? 'Le fichier sera remis' : 'Les fichiers seront remis'} EN CLAIR, avec ${n === 1 ? 'son' : 'leur'} vrai nom : le site, Render, Cloudflare et Google pourront ${n === 1 ? 'le' : 'les'} lire.\nLa version chiffrée est supprimée définitivement.`)) return;
  if(!await hcUnlockVault()) return;
  let done = 0;
  for(const f of list){
    try {
      const { url } = await hcApi('GET', `/files/${f.id}/download`);
      const r = await fetch(url); if(!r.ok) throw new Error('Téléchargement impossible.');
      const { blob, meta } = await HC_VM.decryptBlobFull(await r.blob());
      let name = (meta && meta.name) || (f.meta && f.meta.name) || (/^Fichier chiffré /.test(f.name) ? null : f.name);
      if(!name) name = (prompt('Quel nom donner à ce fichier ?') || '').trim() || 'fichier-dechiffre';
      const plain = new File([blob], name, { type: (meta && meta.type) || '', lastModified: (meta && meta.modified) || Date.now() });
      if(!await hcUploadFile(plain, { encrypted: false, important: !!f.important })){ alert(`« ${name} » n'a pas pu être remis en clair : la version chiffrée est gardée.`); continue; }
      try { await hcApi('DELETE', `/files/${f.id}`); } catch(e){ /* déjà à la corbeille */ }
      try { await hcApi('DELETE', `/trash/${f.id}`); } catch(e){ alert(`« ${name} » est en clair, mais je n'ai pas pu supprimer la version chiffrée : ${e.message}`); }
      done++;
    } catch(e){ alert(e.message); }
  }
  hcRefresh();
  if(done) HC_TOAST(`${done} fichier${done > 1 ? 's' : ''} remis en clair`);
}

// ---------- Clic droit / appui long : menus, renommer, propriétés, note, couleur de dossier ----------
function hcCtxClose(){ const c = document.getElementById('hcCtx'); if(c) c.remove(); }
function hcCtxOpen(x, y, items){
  hcCtxClose();
  const box = document.createElement('div'); box.id = 'hcCtx'; box.className = 'hc-ctx';
  for(const it of items){
    if(it === 'sep'){ const d = document.createElement('div'); d.className = 'sep'; box.appendChild(d); continue; }
    const b = document.createElement('button'); b.type = 'button'; b.textContent = it.label; b.disabled = !!it.disabled;
    if(it.danger) b.className = 'danger';
    b.onclick = () => { hcCtxClose(); it.run(); };
    box.appendChild(b);
  }
  hcCtxAt = Date.now();
  document.body.appendChild(box);
  box.style.left = Math.max(8, Math.min(x, window.innerWidth - box.offsetWidth - 8)) + 'px';
  box.style.top = Math.max(8, Math.min(y, window.innerHeight - box.offsetHeight - 8)) + 'px';
}
document.addEventListener('pointerdown', e => { if(!e.target.closest || !e.target.closest('#hcCtx')) hcCtxClose(); });
document.addEventListener('keydown', e => { if(e.key === 'Escape') hcCtxClose(); });
let hcCtxAt = 0;
window.addEventListener('scroll', () => { if(Date.now() - hcCtxAt > 400) hcCtxClose(); }, true); // un défilement ferme le menu, sauf celui qui accompagne son ouverture
function hcMenuItems(row){
  if(row.dataset.fid){
    const f = HC_ST.files.find(x => x.id === row.dataset.fid); if(!f) return [];
    const label = row.dataset.flabel || f.name;
    const canMove = f.location !== 'pc' && HC_ST.usage && HC_ST.usage.pc && HC_ST.usage.pc.configured;
    return [
      { label: 'Ouvrir', run: () => hcView(f.id) },
      { label: 'Télécharger' + (f.encrypted ? ' (déchiffré ici)' : ''), disabled: f.offline, run: () => hcDownload(f.id) },
      { label: 'Renommer…', disabled: f.encrypted && !f.meta, run: () => hcFileDialog(f, label, 'rename') },
      { label: 'Propriétés et note', run: () => hcFileDialog(f, label, 'props') },
      'sep',
      f.encrypted
        ? { label: '🔓 Déchiffrer (remettre en clair)…', disabled: f.offline, run: () => hcDecryptFiles([f]) }
        : { label: '🔒 Chiffrer ce fichier…', disabled: f.offline, run: () => hcEncryptExisting(f) },
      { label: f.important ? 'Retirer « Important »' : '🛡 Marquer comme Important', disabled: f.location === 'pc', run: () => hcImportant(f.id) },
      ...(canMove ? [{ label: 'Déplacer sur mon PC', disabled: f.moving || f.toPc, run: () => hcMove(f.id) }] : []),
      'sep',
      { label: 'Mettre à la corbeille', danger: true, run: () => hcDelete(f.id) },
    ];
  }
  const d = HC_VIEW.dirs[+row.dataset.did]; if(!d) return [];
  return [
    { label: 'Ouvrir', run: () => { HC_ST.cwd = d.path.split(HC_SEP); HC_ST.sel.clear(); hcRenderList(); } },
    { label: 'Renommer…', run: () => hcFolderDialog(d, 'rename') },
    { label: 'Couleur…', disabled: d.list.every(f => f.encrypted), run: () => hcFolderDialog(d, 'color') },
    { label: 'Propriétés', run: () => hcFolderDialog(d, 'props') },
    ...(d.list.every(f => f.encrypted) ? [{ label: '🔓 Déchiffrer tout le dossier…', run: () => hcDecryptFiles(d.list) }] : []),
    'sep',
    { label: 'Mettre le dossier à la corbeille', danger: true, run: () => hcDeleteFolder(d) },
  ];
}
function hcAttachMenu(box){
  if(box._hcm) return; box._hcm = true;
  box.addEventListener('contextmenu', e => { const r = e.target.closest('[data-fid],[data-did]'); if(!r) return; e.preventDefault(); hcCtxOpen(e.clientX, e.clientY, hcMenuItems(r)); });
  let timer = null, lp = false;
  const cancel = () => { clearTimeout(timer); timer = null; };
  box.addEventListener('touchstart', e => {
    const r = e.target.closest('[data-fid],[data-did]'); if(!r || e.touches.length !== 1) return;
    const t = e.touches[0];
    timer = setTimeout(() => { lp = true; hcCtxOpen(t.clientX, t.clientY, hcMenuItems(r)); }, 550);
  }, { passive: true });
  box.addEventListener('touchmove', cancel, { passive: true });
  box.addEventListener('touchend', cancel); box.addEventListener('touchcancel', cancel);
  box.addEventListener('click', e => { if(lp){ e.stopPropagation(); e.preventDefault(); lp = false; } }, true);
}
let HC_DLG = null;
function hcDialog({ title, body, ok, onOk }){
  HC_DLG = { onOk };
  agSheet('hcDlg', `<h3>${HC_E(title)}</h3>${body}<div id="hcDlgErr" class="ag-hint" style="color:var(--red);margin:6px 0 0"></div>
    <div class="hc-row2" style="margin-top:12px"><button class="btn-secondary" style="margin:0" onclick="agCloseSheet('hcDlg')">${onOk ? 'Annuler' : 'Fermer'}</button>${onOk ? `<button class="btn-primary" id="hcDlgOk" style="margin:0">${HC_E(ok || 'Enregistrer')}</button>` : ''}</div>`);
  const sh = document.getElementById('hcDlg'); if(sh){ sh.style.zIndex = 100001; sh.setAttribute('data-iac-off', ''); }
  const b = document.getElementById('hcDlgOk');
  if(b) b.onclick = async () => {
    b.disabled = true; document.getElementById('hcDlgErr').textContent = '';
    try { await onOk(); agCloseSheet('hcDlg'); } catch(e){ document.getElementById('hcDlgErr').textContent = e.message || 'Erreur'; b.disabled = false; }
  };
  const i = document.querySelector('#hcDlg input[type=text]'); if(i) i.focus();
}
const hcRow = (k, v) => `<div class="hc-dl-row"><span>${HC_E(k)}</span><span>${HC_E(v)}</span></div>`;
const hcCatLabel = f => ({ photo: 'Photo', video: 'Vidéo', audio: 'Musique', doc: 'Document', creation: 'Preset ou création', other: 'Autre' }[hcCatOf(f)]);

function hcFileDialog(f, label, mode){
  const prefix = f.name.slice(0, f.name.length - label.length); // le dossier ne change pas, seul le nom
  let body = `<label>Nom</label><input id="hcDlgName" type="text" maxlength="200" value="${HC_E(label)}">`;
  if(mode === 'props'){
    body += `<label>Note</label><textarea id="hcDlgNote" rows="3" maxlength="500" placeholder="Une note sur ce fichier (facultatif)" style="width:100%;font:inherit;padding:10px 12px;border:1px solid var(--border-2);border-radius:12px;background:var(--bg-2,var(--card));color:var(--text)">${HC_E(f.note || '')}</textarea>`;
    const rows = [
      ['Taille', `${HC_SIZE(f.size)} (${Number(f.size).toLocaleString('fr-FR')} octets)`],
      ['Type', hcCatLabel(f) + (f.mime ? ` · ${f.mime}` : '')],
      ['Envoyé le', new Date(f.createdAt).toLocaleString('fr-FR')],
      ['Emplacement', f.location === 'pc' ? (f.offline ? 'Sur ton PC (éteint)' : 'Sur ton PC') : 'En ligne'],
      ['Appareil', f.device || 'inconnu'],
      ['Protection', f.important ? '🛡 Important' : 'Normal'],
    ];
    if(f.important){
      rows.push(['Copies Google Drive', (f.drive || []).length ? f.drive.join(', ') : 'aucune pour le moment']);
      rows.push(['Copie sur le PC', f.pcCopy === 'done' ? 'oui' : f.pcCopy === 'running' ? 'en cours' : f.pcCopy === 'error' ? 'échec' : 'pas encore']);
    }
    if(prefix) rows.unshift(['Dossier', prefix.slice(0, -HC_SEP.length)]);
    body += rows.map(r => hcRow(r[0], r[1])).join('');
  }
  hcDialog({ title: mode === 'rename' ? 'Renommer le fichier' : 'Propriétés du fichier', body, onOk: async () => {
    const nn = document.getElementById('hcDlgName').value.trim();
    if(!nn) throw new Error('Le nom ne peut pas être vide.');
    if(nn.includes(HC_SEP)) throw new Error('Le nom ne peut pas contenir « › ».');
    const upd = {};
    if(prefix + nn !== f.name) upd.name = prefix + nn;
    const nt = document.getElementById('hcDlgNote');
    if(nt && nt.value !== (f.note || '')) upd.note = nt.value;
    if(Object.keys(upd).length){
      if(f.encrypted){
        // Nom et note d'un fichier chiffré : chiffrés eux aussi, le serveur ne les voit jamais.
        if(!f.meta) throw new Error('Ouvre le coffre pour modifier ce fichier.');
        await hcApi('PATCH', `/files/${f.id}`, { encMeta: await HC_VM.encryptMeta({ ...f.meta, name: upd.name ?? f.name, note: upd.note ?? (f.note || '') }) });
      } else await hcApi('PATCH', `/files/${f.id}`, upd);
      HC_TOAST('Enregistré'); await hcRefresh();
    }
  } });
}

const HC_COLORS = ['#e5484d', '#f76b15', '#f5d90a', '#30a46c', '#12a594', '#0091ff', '#3e63dd', '#8e4ec6', '#e93d82', '#8b5a2b', '#9ca3af', '#ffffff'];
function hcFolderDialog(d, mode){
  let color = hcIsHex(HC_ST.colors[d.path]) ? HC_ST.colors[d.path].toLowerCase() : null;
  const name = d.name;
  const encFolder = d.list.length > 0 && d.list.every(f => f.encrypted); // rien n'est envoyé en clair au serveur
  let body = mode !== 'color' ? `<label>Nom du dossier</label><input id="hcDlgName" type="text" maxlength="120" value="${HC_E(name)}">` : '';
  if(mode !== 'rename' && !encFolder){
    body += `<label>Couleur du dossier</label><div class="hc-cf"><div class="pv" id="hcColPv">${hcFolderSvg(color)}</div><div style="flex:1">
      <div style="display:flex;gap:8px;align-items:center"><input id="hcColPick" type="color" value="${color || '#3e63dd'}" style="width:44px;height:36px;padding:0;margin:0"><input id="hcColHex" type="text" maxlength="7" placeholder="#rrggbb" value="${color || ''}" style="margin:0"></div>
      <div class="hc-sw">${HC_COLORS.map(c => `<button type="button" data-c="${c}" title="${c}" style="background:${c}"></button>`).join('')}</div>
      <button type="button" class="btn-secondary" id="hcColReset" style="width:auto;margin:8px 0 0;padding:5px 12px">Noir (par défaut)</button></div></div>`;
  }
  if(mode === 'props'){
    const total = d.list.reduce((n, f) => n + f.size, 0), dates = d.list.map(f => f.createdAt).sort();
    body += [['Chemin', d.path], ['Contenu', `${d.list.length} fichier${d.list.length > 1 ? 's' : ''} (sous-dossiers compris)`], ['Taille', HC_SIZE(total)],
      ['Plus ancien', new Date(dates[0]).toLocaleString('fr-FR')], ['Plus récent', new Date(dates[dates.length - 1]).toLocaleString('fr-FR')], ['Fichiers protégés', String(d.list.filter(f => f.important).length)]].map(r => hcRow(r[0], r[1])).join('');
  }
  hcDialog({ title: mode === 'rename' ? 'Renommer le dossier' : mode === 'color' ? 'Couleur du dossier' : 'Propriétés du dossier', body, onOk: async () => {
    let target = d.path;
    if(mode !== 'color'){
      const nn = document.getElementById('hcDlgName').value.trim();
      if(!nn) throw new Error('Le nom ne peut pas être vide.');
      if(nn.includes(HC_SEP)) throw new Error('Le nom ne peut pas contenir « › ».');
      if(nn !== name && encFolder){
        if(d.list.some(f => !f.meta)) throw new Error('Ouvre le coffre pour renommer ce dossier.');
        const np = [...d.path.split(HC_SEP).slice(0, -1), nn].join(HC_SEP);
        for(const f of d.list) await hcApi('PATCH', `/files/${f.id}`, { encMeta: await HC_VM.encryptMeta({ ...f.meta, name: np + f.name.slice(d.path.length) }) });
        HC_ST.cwd = []; target = np;
      } else if(nn !== name){
        await hcApi('POST', '/folders/rename', { path: d.path, name: nn });
        HC_ST.cwd = []; // les chemins ont changé : retour à la racine
        target = [...d.path.split(HC_SEP).slice(0, -1), nn].join(HC_SEP);
      }
    }
    if(mode !== 'rename' && !encFolder && (color || null) !== (HC_ST.colors[d.path] || null)) await hcApi('PUT', '/folders/color', { path: target, color });
    HC_TOAST('Enregistré'); await hcRefresh();
  } });
  if(mode !== 'rename' && !encFolder){
    const pv = () => { document.getElementById('hcColPv').innerHTML = hcFolderSvg(color); document.getElementById('hcColHex').value = color || ''; if(color) document.getElementById('hcColPick').value = color; };
    document.getElementById('hcColPick').oninput = e => { color = e.target.value.toLowerCase(); pv(); };
    document.getElementById('hcColHex').oninput = e => { if(hcIsHex(e.target.value)){ color = e.target.value.toLowerCase(); document.getElementById('hcColPv').innerHTML = hcFolderSvg(color); document.getElementById('hcColPick').value = color; } };
    document.querySelectorAll('#hcDlg .hc-sw button').forEach(b => { b.onclick = () => { color = b.dataset.c; pv(); }; });
    document.getElementById('hcColReset').onclick = () => { color = null; pv(); };
  }
}
async function hcDeleteFolder(d){
  if(!await hcAsk(`Mettre le dossier « ${d.name} » (${d.list.length} fichier${d.list.length > 1 ? 's' : ''}, sous-dossiers compris) à la corbeille ?\nTu pourras le récupérer pendant 30 jours.`)) return;
  let bad = 0;
  for(const f of d.list){ try { await hcApi('DELETE', `/files/${f.id}`); } catch(e){ bad++; } }
  HC_TOAST(bad ? `${d.list.length - bad} mis à la corbeille, ${bad} en échec` : 'Dossier mis à la corbeille');
  hcRefresh();
}

window.hcImportant = async function(id){
  const f = HC_ST.files.find(x => x.id === id); if(!f) return;
  try {
    const b = { value: !f.important };
    if(f.important){
      if(!await hcAsk(`Retirer la protection « Important » de « ${f.name} » ?\n\nIl pourra de nouveau être déplacé sur ton PC.`)) return;
      if(((f.drive || []).length || f.pcCopy) && await hcAsk('Supprimer aussi ses copies de sauvegarde (Google Drive et PC) ?\n\nOK = oui, supprimer les copies\nAnnuler = non, les garder')) b.removeDrive = true;
    }
    await hcApi('POST', `/files/${id}/important`, b);
    HC_TOAST(f.important ? 'Protection retirée' : '🛡 Marqué comme important');
    hcRefresh();
  } catch(e){ alert(e.message); }
};

window.hcDelete = async function(id){
  const f = HC_ST.files.find(x => x.id === id); if(!f) return;
  if(!await hcAsk(`Mettre « ${f.name} » à la corbeille ?\nTu pourras le récupérer pendant 30 jours (bouton Corbeille).`)) return;
  try {
    await hcApi('DELETE', `/files/${id}`);
    HC_ST.files = HC_ST.files.filter(x => x.id !== id);
    hcRenderList(); hcRefresh();
    HC_TOAST('Mis à la corbeille');
  } catch(e){ alert(e.message); }
};

// ---------- Déplacer vers le PC (libère la place en ligne) ----------
const HC_MOVING = new Set();
window.hcMove = async function(id){
  const f = HC_ST.files.find(x => x.id === id); if(!f) return;
  if(!await hcAsk(`Déplacer « ${f.name} » sur ton PC ?\n\nÇa libère ${HC_SIZE(f.size)} en ligne. Le fichier reste dans ta liste et se télécharge quand ton PC est allumé.`)) return;
  try {
    await hcApi('POST', `/files/${id}/move-to-pc`, {});
    f.moving = true; hcRenderList();
    HC_TOAST('Déplacement vers le PC lancé');
  } catch(e){ alert(e.message); }
};
async function hcWatchMove(id){
  if(HC_MOVING.has(id)) return;
  HC_MOVING.add(id);
  try {
    for(let i = 0; i < 2000; i++){
      await hcSleep(4000);
      const st = await hcApi('GET', `/files/${id}/move`);
      if(st.state === 'done' || st.state === 'none'){ if(st.state === 'done') HC_TOAST('Fichier rangé sur le PC'); break; }
      if(st.state === 'error'){ alert(st.error); break; }
      if(!document.getElementById('hcList')) break; // fenêtre fermée : on reprendra à la prochaine ouverture
    }
  } catch(e){}
  HC_MOVING.delete(id);
  hcRefresh();
}

// ---------- Corbeille ----------
// ---------- État des stockages (compte administrateur) : place utilisée / libre de chaque endroit, et son évolution ----------
const hcPct = (used, total) => (total ? Math.min(100, (used / total) * 100) : 0);
const hcFmtPct = p => (p < 10 ? p.toFixed(1).replace('.', ',') : String(Math.round(p))) + ' %';
const hcDelta = b => (b === 0 ? 'stable' : (b > 0 ? '+' : '−') + HC_SIZE(Math.abs(b)));
function hcSparkline(hist){
  if(!hist || hist.length < 2) return { svg: '', text: "Pas encore d'historique : le suivi a commencé aujourd'hui, la courbe se dessine au fil des jours." };
  const W = 320, H = 64, pad = 6, vals = hist.map(p => p.used), lo = Math.min(...vals), hi = Math.max(...vals), span = hi - lo || 1;
  const x = i => pad + (i * (W - 2 * pad)) / (hist.length - 1), y = v => H - pad - ((v - lo) / span) * (H - 2 * pad);
  const pts = hist.map((p, i) => `${x(i).toFixed(1)},${y(p.used).toFixed(1)}`);
  const area = `M${x(0).toFixed(1)},${H - pad} L${pts.join(' L')} L${x(hist.length - 1).toFixed(1)},${H - pad} Z`;
  const last = hist[hist.length - 1];
  const weekAgo = [...hist].reverse().find(p => (Date.parse(last.day) - Date.parse(p.day)) / 86400000 >= 7) || hist[0];
  const days = Math.round((Date.parse(last.day) - Date.parse(weekAgo.day)) / 86400000);
  return { svg: `<svg viewBox="0 0 ${W} ${H}" class="st-spark" preserveAspectRatio="none" aria-hidden="true"><path d="${area}" class="st-area"/><polyline points="${pts.join(' ')}" class="st-line"/><circle cx="${x(hist.length - 1).toFixed(1)}" cy="${y(last.used).toFixed(1)}" r="3.5" class="st-dot"/></svg>`,
    text: `${hcDelta(last.used - weekAgo.used)} sur ${days} jour${days > 1 ? 's' : ''} · ${hist.length} relevés (du ${HC_DATE(hist[0].day)} au ${HC_DATE(last.day)})` };
}
window.hcStorage = async function(){
  hcStyle();
  const wrap = inner => `<section class="card"><p><strong>État des stockages</strong></p><p class="hint" style="margin-top:0">La place utilisée et libre de chaque endroit où sont rangés tes fichiers, et comment elle évolue (un relevé par jour).</p>${inner}</section>`;
  hcSheet(wrap('<p class="hint">Chargement...</p>'), 'storage');
  let data;
  try { data = await hcApi('GET', '/storage'); }
  catch(e){ hcSheet(wrap(`<p class="error">${HC_E(e.status === 403 ? "Cette page est réservée au compte administrateur de Henzo Cloud (celui qui a été relié)." : e.message)}</p>`), 'storage'); return; }
  const cards = (data.sources || []).map(s => {
    let h = `<div class="st-card"><div class="st-head"><strong>${HC_E(s.label)}</strong>${s.email ? `<span class="hint"> (${HC_E(s.email)})</span>` : ''}${s.kind === 'pc' ? `<span class="st-badge ${s.online ? 'ok' : 'off'}">${s.online ? 'allumé' : 'éteint'}</span>` : ''}</div>`;
    if(s.error) return h + `<p class="error">${HC_E(s.error)}</p></div>`;
    if(s.total){
      const p = hcPct(s.used, s.total);
      h += `<div class="st-nums"><b>${HC_SIZE(s.used)}</b> utilisés sur ${HC_SIZE(s.total)} <span class="st-pct">${hcFmtPct(p)}</span></div>
        <div class="st-bar"><i class="${p >= 90 ? 'full' : p >= 75 ? 'warn' : ''}" style="width:${p}%"></i></div>
        <div class="hint" style="margin:0">Libre : ${HC_SIZE(s.free)}${p >= 90 ? ' - presque plein !' : ''}</div>`;
    } else {
      h += `<div class="st-nums"><b>${HC_SIZE(s.used)}</b>${s.total === null && s.kind === 'drive' ? ' utilisés (espace illimité)' : ' utilisés'}</div>
        ${s.kind === 'drive' && s.free == null ? '' : `<div class="hint" style="margin:0">${s.free == null ? "Place libre : inconnue (le PC ne l'a pas encore indiquée)" : 'Libre sur le disque : ' + HC_SIZE(s.free)}</div>`}`;
    }
    if(s.detailBytes) h += `<div class="hint" style="margin:0">dont ${HC_SIZE(s.detailBytes)} de ${HC_E(s.detailLabel)}</div>`;
    if(s.kind === 'drive' && s.trashBytes) h += `<div class="hint" style="margin:0">Corbeille Google Drive : ${HC_SIZE(s.trashBytes)}</div>`;
    if(s.kind === 'pc' && !s.online && s.lastSeen) h += `<div class="hint" style="margin:0">Vu pour la dernière fois le ${HC_E(new Date(s.lastSeen).toLocaleString('fr-FR'))}</div>`;
    const sp = hcSparkline(s.history);
    h += `<div class="st-evo"><div class="hint" style="margin:0">Évolution (30 jours)</div>${sp.svg}<div class="hint" style="margin:0">${HC_E(sp.text)}</div></div></div>`;
    return h;
  }).join('');
  hcSheet(wrap(`<div class="st-list">${cards || '<p class="hint">Aucun stockage à afficher.</p>'}</div>`), 'storage');
};

// ---------- Sauvegardes Google Drive (administrateur) ----------
window.hcDrive = async function(){
  hcStyle();
  const wrap = inner => `<section class="card"><p><strong>Sauvegardes Google Drive</strong></p><p class="hint" style="margin-top:0">Ce que Henzo Cloud a rangé dans le dossier « Henzo Cloud - Sauvegardes » de chaque Drive. « Suivi » = fichier important connu du cloud. « Pas suivi » = reste ou ajout à la main. Supprimer un fichier suivi le fait recopier au prochain passage, sauf si tu retires d'abord sa protection.</p>${inner}</section>`;
  hcSheet(wrap('<p class="hint">Chargement...</p>'), 'drive');
  let data;
  try { data = await hcApi('GET', '/drive'); }
  catch(e){ hcSheet(wrap(`<p class="error">${HC_E(e.status === 403 ? "Cette page est réservée au compte administrateur de Henzo Cloud (celui qui a été relié)." : e.message)}</p>`), 'drive'); return; }
  HC_ST.drive = data.accounts || [];
  const msg = HC_ST.driveMsg || ''; HC_ST.driveMsg = '';
  const html = HC_ST.drive.length ? HC_ST.drive.map((a, ai) => {
    const total = a.files.reduce((n, f) => n + f.size, 0);
    return `<p style="margin:14px 0 4px"><strong>${HC_E(a.account)}</strong>${a.email ? `<span class="hint"> (${HC_E(a.email)})</span>` : ''} · ${a.files.length} fichier${a.files.length > 1 ? 's' : ''} · ${HC_SIZE(total)}
      <button class="chip del" type="button" ${a.files.length ? '' : 'disabled'} onclick="hcDriveEmpty(${ai})">Vider ce Drive</button></p>
      ${a.error ? `<p class="error">${HC_E(a.error)}</p>` : ''}
      ${a.files.map((f, fi) => `<div class="f"><div class="in" style="cursor:default"><div class="n">${HC_E(f.name)}</div><div class="d">${HC_SIZE(f.size)} · ${f.tracked ? 'suivi par Henzo Cloud' : 'pas suivi (reste ou ajout à la main)'}</div></div>
        <div class="a">${hcIb('trash', 'Supprimer de ce Drive', 'del', `hcDriveDel(${ai},${fi})`)}</div></div>`).join('')}`;
  }).join('') : '<p class="hint">Aucun Drive n\'est relié (réglage GDRIVE_ACCOUNTS).</p>';
  hcSheet(wrap(`${msg ? `<p class="hint">${HC_E(msg)}</p>` : ''}${html}`), 'drive');
};
window.hcDriveEmpty = async function(ai){
  const a = HC_ST.drive[ai]; if(!a) return;
  if(prompt(`Vider tout le dossier de sauvegarde de « ${a.account} » (${a.files.length} fichiers) ?\nLes fichiers encore protégés seront recopiés au prochain passage.\n\nTape VIDER pour confirmer.`) !== 'VIDER') return;
  try { const r = await hcApi('POST', `/drive/${encodeURIComponent(a.account)}/empty`, {}); HC_ST.driveMsg = `${r.deleted} fichier(s) supprimé(s) de « ${a.account} ».`; } catch(e){ alert(e.message); }
  await hcDrive(); hcRefresh();
};
window.hcDriveDel = async function(ai, fi){
  const a = HC_ST.drive[ai], f = a && a.files[fi]; if(!f) return;
  if(!await hcAsk(`Supprimer « ${f.name} » du Drive « ${a.account} » ?${f.tracked ? '\n\nCe fichier est protégé : il sera recopié au prochain passage, sauf si tu retires sa protection.' : ''}`)) return;
  try { await hcApi('DELETE', `/drive/${encodeURIComponent(a.account)}/files/${encodeURIComponent(f.id)}`); } catch(e){ alert(e.message); }
  await hcDrive(); hcRefresh();
};

// ---------- Aide intégrée ----------
window.hcHelp = function(){
  hcStyle();
  const D = (t, inner, open) => `<details${open ? ' open' : ''}><summary>${t}</summary>${inner}</details>`;
  hcSheet(`<section class="card help"><p><strong>❓ Guide : comment ça marche</strong></p>
    <p class="hint" style="margin-top:0">Henzo Cloud range tes fichiers à plusieurs endroits sûrs. Touche un titre ci-dessous pour lire l'explication. Chaque bouton a aussi une petite bulle d'aide (survol, ou appui long sur téléphone).</p>
  ${D('Le menu à gauche, en bref', `<ul><li><b>⬆ Envoyer :</b> ajouter des fichiers, des dossiers, ou écrire un texte.</li><li><b>Tout :</b> tes fichiers normaux, du plus récent au plus ancien. Les dossiers s'ouvrent d'un clic.</li><li><b>🛡 Protégés :</b> tes fichiers importants (RAW, presets, retouches).</li><li><b>🔒 Chiffrés :</b> tes fichiers secrets, lisibles par toi seul.</li><li><b>Photos, Vidéos, Musique, Documents, Presets et créations, Autres :</b> le reste, classé par type.</li><li><b>🗑 Corbeille :</b> les fichiers supprimés, récupérables pendant 30 jours.</li><li><b>📊 État des stockages :</b> la place utilisée et libre de chaque endroit, et comment elle évolue.</li><li><b>☁ Sauvegardes Drive :</b> ce qui est copié sur tes Google Drive.</li><li><b>Coffre :</b> ouvre ou verrouille le mot de passe qui protège tes fichiers chiffrés.</li></ul>`, true)}
  ${D('Envoyer un fichier ou un dossier', `<ol><li>Touche « ⬆ Envoyer ».</li><li>Glisse tes fichiers ou dossiers dans la zone en pointillés (ou n'importe où sur la page), ou utilise « Choisir… ».</li><li>« Où envoyer ? » : <b>Automatique</b> = en ligne d'abord, puis sur ton PC quand c'est plein. <b>Directement sur mon PC</b> = le fichier va sur ton PC.</li><li>Les gros fichiers partent par morceaux : si la connexion coupe, touche « Réessayer », l'envoi reprend où il s'était arrêté.</li></ol><p class="hint">Pour garder un simple texte (un lien, un code), utilise « Envoyer du texte » : il est rangé comme un fichier .txt.</p>`)}
  ${D('🛡 Fichier important : ne jamais le perdre', `<p>Active l'interrupteur « 🛡 Fichier important » avant d'envoyer, ou touche le bouclier d'un fichier.</p><ul><li>Il est gardé <b>en ligne</b> sur une place réservée, et n'est jamais déplacé tout seul.</li><li>Il est copié sur <b>ton PC</b>, sous son vrai nom, dans le dossier que tu as choisi.</li><li>Il est copié sur <b>tes deux Google Drive</b>.</li><li>Si tu renvoies un fichier important qui existe déjà sous le même nom, on te <b>demande avant de le remplacer</b>. L'ancienne version reste 30 jours à la corbeille.</li><li>Si tu retires la protection, on te demande si les copies doivent être supprimées aussi.</li></ul>`)}
  ${D('🔒 Fichier chiffré : que toi seul puisses le lire', `<ul><li>Active « 🔒 Chiffrer » avant d'envoyer, ou appui long sur un fichier puis « Chiffrer ce fichier… ».</li><li>Le fichier est brouillé <b>dans ton navigateur</b> avec le mot de passe de ton coffre. Le site, Render, Cloudflare et Google ne voient que du contenu illisible.</li><li>Son <b>nom</b> est caché aussi : tu le vois seulement quand le coffre est ouvert.</li><li>Pour voir les noms ou ouvrir un fichier chiffré, <b>ouvre le coffre</b> (bouton « 🔒 Coffre verrouillé » du menu) et tape ton mot de passe.</li><li><b>Si tu oublies le mot de passe, les fichiers chiffrés sont perdus pour toujours.</b> Personne ne peut le retrouver.</li><li>Pas de miniature ni d'aperçu rapide pour les fichiers chiffrés.</li><li><b>Pour remettre un fichier en clair :</b> coffre ouvert, appui long sur le fichier (ou un dossier chiffré) puis « 🔓 Déchiffrer ».</li><li>Ce coffre est différent du coffre de mots de passe de la Super App.</li></ul>`)}
  ${D('Où sont mes fichiers ?', `<ul><li><b>En ligne (Cloudflare R2) :</b> accessible partout, mais l'espace est limité (voir « État des stockages »).</li><li><b>Mon PC :</b> sans limite pratique, mais accessible seulement quand le PC est <b>allumé</b> avec le programme Henzo Cloud lancé.</li><li><b>Google Drive :</b> les copies de sauvegarde de tes fichiers importants, dans un dossier « Henzo Cloud - Sauvegardes ».</li></ul><p class="hint">Sous chaque fichier, la ligne grise indique où il est : « Sur le PC », « 2 copies Drive », « copie PC ✓ »…</p>`)}
  ${D('Appui long (ou clic droit)', `<ul><li><b>Sur un fichier :</b> Ouvrir, Télécharger, Renommer, Propriétés (taille, date, emplacement, note…), Chiffrer, marquer Important, Déplacer sur mon PC, Corbeille.</li><li><b>Sur un dossier :</b> Ouvrir, Renommer, Couleur (toutes les couleurs au choix), Propriétés, Corbeille.</li></ul>`)}
  ${D('Les dossiers', `<ul><li>Un clic sur un dossier l'ouvre. Le bouton « ‹ » en haut permet de revenir en arrière.</li><li>Quand tu envoies un dossier, tous ses fichiers et sous-dossiers sont envoyés et rangés pareil.</li><li>Renommer un dossier renomme tous les fichiers qu'il contient.</li></ul>`)}
  ${D('Supprimer et récupérer un fichier', `<ul><li>La corbeille met le fichier de côté pendant <b>30 jours</b> : tu peux le restaurer depuis « 🗑 Corbeille ».</li><li>Après 30 jours, ou avec « Vider la corbeille », il est supprimé pour de bon, copies Drive et PC comprises.</li></ul>`)}
  </section>`, 'help');
};

window.hcTrash = async function(){
  hcStyle();
  if(HC_WIN.view !== 'trash' || !document.getElementById('hcSheet')) hcSheet(`<section class="card"><p class="hint" style="margin:0">Chargement de la corbeille...</p></section>`, 'trash');
  try {
    const { files, days } = await hcApi('GET', '/trash');
    HC_ST.trash = files; HC_ST.days = days;
    const ids = new Set(files.map(f => f.id));
    [...HC_ST.tsel].forEach(id => { if(!ids.has(id)) HC_ST.tsel.delete(id); });
    hcRenderTrash();
  } catch(e){
    hcSheet(`<section class="card"><p class="error" style="margin:0">${HC_E(e.message)}</p></section>`, 'trash');
  }
};
function hcRenderTrash(){
  const files = HC_ST.trash;
  const total = files.reduce((t, f) => t + f.size, 0);
  const n = HC_ST.tsel.size;
  const all = files.length && files.every(f => HC_ST.tsel.has(f.id));
  hcSheet(`<section class="card"><p><strong>Corbeille</strong></p>
    <p class="hint" style="margin-top:0">Les fichiers supprimés restent ici <b>${HC_ST.days} jours</b>, puis partent pour de bon. Ils prennent encore de la place tant qu'ils sont ici${total ? ` (${HC_SIZE(total)})` : ''}.</p>
    ${files.length ? `<div class="selbar">
      <label><input type="checkbox" class="hc-ck" ${all ? 'checked' : ''} onchange="hcTSelAll(this.checked)"> ${n ? `${n} sélectionné${n > 1 ? 's' : ''}` : 'Tout sélectionner'}</label>
      <span class="sp"></span>
      ${n ? `<button onclick="hcBatchRestore()">${HC_IC('refresh', 14)} Restaurer</button>
        <button class="del" onclick="hcBatchKill()">${HC_IC('trash', 14)} Supprimer pour de bon</button>` : ''}
    </div>` : ''}
    <div class="files">${files.length ? files.map(f => { const on = HC_ST.tsel.has(f.id); return `<div class="f${on ? ' on' : ''}">
      <label class="ck"><input type="checkbox" class="hc-ck" ${on ? 'checked' : ''} onchange="hcTToggle('${HC_E(f.id)}', this.checked)"></label>
      <div class="in" style="cursor:default"><div class="n">${HC_E(f.name)}</div><div class="d">${HC_SIZE(f.size)} · part pour de bon dans ${f.daysLeft} jour${f.daysLeft > 1 ? 's' : ''}${f.location === 'pc' ? ' · sur le PC' : ''}</div></div>
      <div class="a">
        ${hcIb('restore', 'Restaurer', '', `hcRestore('${HC_E(f.id)}')`)}
        ${hcIb('trash', 'Supprimer pour de bon', 'del', `hcKill('${HC_E(f.id)}')`)}
      </div></div>`; }).join('') : '<p class="hint">La corbeille est vide.</p>'}</div>
    ${files.length ? `<p style="margin:14px 0 0"><button class="chip del" type="button" onclick="hcEmptyTrash()">Vider la corbeille</button></p>` : ''}
  </section>`, 'trash');
  hcApplyScroll();
}
window.hcTToggle = (id, on) => { on ? HC_ST.tsel.add(id) : HC_ST.tsel.delete(id); hcRenderTrash(); };
window.hcTSelAll = on => { HC_ST.tsel = new Set(on ? HC_ST.trash.map(f => f.id) : []); hcRenderTrash(); };
window.hcBatchRestore = async function(){
  const L = HC_ST.trash.filter(f => HC_ST.tsel.has(f.id)); let bad = 0;
  for(const f of L){ try { await hcApi('POST', `/trash/${f.id}/restore`, {}); HC_ST.tsel.delete(f.id); } catch(e){ bad++; } }
  HC_TOAST(bad ? `${L.length - bad} restauré(s), ${bad} en échec` : `${L.length} fichier${L.length > 1 ? 's' : ''} restauré${L.length > 1 ? 's' : ''}`);
  hcTrash();
};
window.hcBatchKill = async function(){
  const L = HC_ST.trash.filter(f => HC_ST.tsel.has(f.id)); if(!L.length) return;
  if(!await hcAsk(`Supprimer ${L.length} fichier${L.length > 1 ? 's' : ''} pour toujours ?\nImpossible de revenir en arrière.`)) return;
  let bad = 0, msg = '';
  for(const f of L){ try { await hcApi('DELETE', `/trash/${f.id}`); HC_ST.tsel.delete(f.id); } catch(e){ bad++; msg = e.message; } }
  if(bad) alert(`${bad} fichier(s) non supprimé(s) : ${msg}`);
  hcTrash();
};
window.hcRestore = async function(id){
  try { await hcApi('POST', `/trash/${id}/restore`, {}); HC_TOAST('Fichier restauré'); hcTrash(); } catch(e){ alert(e.message); }
};
window.hcKill = async function(id){
  if(!await hcAsk('Supprimer ce fichier pour toujours ? Impossible de revenir en arrière.')) return;
  try { await hcApi('DELETE', `/trash/${id}`); hcTrash(); } catch(e){ alert(e.message); }
};
window.hcEmptyTrash = async function(){
  if(!await hcAsk('Vider la corbeille ? Tous ces fichiers seront supprimés pour toujours.')) return;
  try { const r = await hcApi('POST', '/trash/empty', {}); if(r.message) alert(r.message); hcTrash(); } catch(e){ alert(e.message); }
};

// ---------- Envoi par morceaux, avec reprise ----------
const HC_PARALLEL = 6, HC_RETRIES = 5, HC_STALL_MS = 45000; // 6 morceaux à la fois ; 45 s sans un octet : on coupe et on réessaie
const hcSleep = ms => new Promise(r => setTimeout(r, ms));

function hcRenderUps(){
  const box = document.getElementById('hcUps'); if(!box) return;
  box.innerHTML = HC_ST.ups.length ? `<ul>${HC_ST.ups.map(u => `<li class="up ${u.state}">
    <div>${HC_E(u.name)} <span class="hint" style="margin:0">(${HC_SIZE(u.size)})</span></div>
    ${u.state === 'ok' ? '' : `<div class="bar"><i style="width:${u.pct}%"></i></div>`}
    <div class="msg">${HC_E(u.msg)}</div>
    ${u.state === 'ok' ? '' : `<div class="row">
      ${u.state === 'fail' && u.file ? `<button class="chip" onclick="hcRetry(${u.id})">${HC_IC('refresh', 14)} Réessayer</button>` : ''}
      <button class="chip" onclick="hcCancel(${u.id})">${u.state === 'run' ? "Annuler l'envoi" : u.state === 'fail' ? 'Supprimer cet envoi' : 'Retirer de la file'}</button></div>`}</li>`).join('')}</ul>` : '';
}

// Réessayer un envoi raté : il reprend où il s'était arrêté (les morceaux déjà envoyés sont gardés).
window.hcRetry = function(id){
  const u = HC_ST.ups.find(x => x.id === id); if(!u || !u.file) return;
  u.state = ''; u.msg = 'En attente...';
  const t = document.getElementById('hcTarget'); if(t) u.target = t.value;
  hcRenderUps(); hcQueue();
};
// Annuler / supprimer un envoi : coupe les morceaux en cours et efface sur le serveur ce qui était déjà envoyé.
window.hcCancel = async function(id){
  const u = HC_ST.ups.find(x => x.id === id); if(!u) return;
  const wasRunning = u.state === 'run';
  u.cancelled = true; u.onDone && u.onDone(false);
  if(u.xhrs) u.xhrs.forEach(x => x.abort());
  HC_ST.ups = HC_ST.ups.filter(x => x.id !== id); hcRenderUps();
  if(u.fileId) await hcApi('POST', `/uploads/${u.fileId}/abort`, {}).catch(() => {});
  if(wasRunning || u.fileId) hcLoadPending();
};
window.hcForget = window.hcCancel;
// Envois pas terminés enregistrés sur le serveur (page fermée en plein envoi) : on peut les supprimer.
async function hcLoadPending(){
  const box = document.getElementById('hcPending'); if(!box) return;
  try {
    const { uploads } = await hcApi('GET', '/uploads/pending');
    const active = new Set(HC_ST.ups.map(x => x.fileId).filter(Boolean));
    const list = uploads.filter(x => !active.has(x.id));
    box.innerHTML = list.length ? `<p><strong>Envois non terminés</strong></p><ul>${list.map(x => `<li class="up fail">
      <div>${HC_E(x.encrypted ? 'Fichier chiffré' : x.name)} <span class="hint" style="margin:0">(${HC_SIZE(x.size)})</span></div>
      <div class="msg">Envoi interrompu, commencé le ${HC_E(HC_DATE(x.createdAt))}. Pour le reprendre, choisis de nouveau le même fichier ; sinon supprime-le.</div>
      <div class="row"><button class="chip" onclick="hcDropPending('${HC_E(x.id)}')">Supprimer</button></div></li>`).join('')}</ul>` : '';
  } catch(e){ box.innerHTML = ''; }
}
window.hcDropPending = async function(id){
  try { await hcApi('POST', `/uploads/${id}/abort`, {}); } catch(e){ alert(e.message); }
  hcLoadPending();
};
// Quand la connexion revient, les envois échoués reprennent tout seuls (une fois), là où ils s'étaient arrêtés.
window.addEventListener('online', () => {
  let any = false;
  for(const u of HC_ST.ups) if(u.state === 'fail' && u.file && !u.cancelled && !u.autoTried){ u.autoTried = true; u.state = ''; u.msg = 'En attente...'; any = true; }
  if(any){ hcRenderUps(); hcQueue(); }
});
const hcDur = sec => sec >= 3600 ? `${Math.floor(sec / 3600)} h ${Math.floor((sec % 3600) / 60)} min` : sec >= 60 ? `${Math.floor(sec / 60)} min ${Math.floor(sec % 60)} s` : `${Math.max(1, Math.ceil(sec))} s`;
let hcUpId = 0;

function hcAddFiles(list, onDone, opts){
  opts = opts || {};
  const target = (HC_ST.opt && HC_ST.opt.target) || 'auto';
  for(const file of list) HC_ST.ups.unshift({ id: ++hcUpId, file, name: file.name, size: file.size, pct: 0, msg: 'En attente...', state: '', target, important: opts.important ?? !!HC_ST.opt.important, encrypted: opts.encrypted ?? !!HC_ST.opt.encrypt, onDone });
  hcRenderUps();
  hcQueue();
}
window.hcPicked = function(input){
  const picked = [...input.files]; input.value = '';
  hcAddFiles(picked);
};

// ---------- Envoyer du texte (rangé comme un fichier .txt) ----------
const hcStamp = () => new Date().toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).replace(/[/:]/g, '-').replace(',', '');
// Brouillon gardé sur l'appareil : une actualisation ne le perd pas.
window.hcNoteToggle = el => hcLs.set('hc_note_open', el.open ? '1' : null);
window.hcNoteSave = function(){
  const t = document.getElementById('hcNoteText'), ti = document.getElementById('hcNoteTitle'); if(!t || !ti) return;
  hcLs.set('hc_note_draft', t.value || ti.value ? JSON.stringify({ title: ti.value, text: t.value }) : null);
};
function hcNoteRestore(){
  const t = document.getElementById('hcNoteText'), ti = document.getElementById('hcNoteTitle'); if(!t || !ti) return;
  let draft = false;
  try { const d = JSON.parse(hcLs.get('hc_note_draft') || 'null'); if(d){ ti.value = d.title || ''; t.value = d.text || ''; draft = true; } } catch(e){}
  const box = document.getElementById('hcNoteBox'); if(box && (draft || hcLs.get('hc_note_open') === '1')) box.open = true;
  hcNoteSync();
}
window.hcNoteSync = function(){
  const t = document.getElementById('hcNoteText'), b = document.getElementById('hcNoteSend');
  if(t && b) b.disabled = !t.value.trim() && !(HC_ST.noteFiles && HC_ST.noteFiles.length);
};
// Fichiers joints au message (photos, captures d'écran, etc.), gardés en mémoire jusqu'à l'envoi.
HC_ST.noteFiles = [];
function hcRenderNoteFiles(){
  const box = document.getElementById('hcNoteFiles'); if(!box) return;
  box.innerHTML = HC_ST.noteFiles.length ? `<ul class="hc-attach">${HC_ST.noteFiles.map((f, i) => `<li class="up">
    ${f.type.startsWith('image/') ? `<img alt="" src="${URL.createObjectURL(f)}" style="width:40px;height:40px;object-fit:cover;border-radius:6px;vertical-align:middle;margin-right:8px">` : '📎 '}${HC_E(f.name)} <span class="hint" style="margin:0">(${HC_SIZE(f.size)})</span>
    <button class="chip" type="button" onclick="hcNoteUnattach(${i})">Retirer</button></li>`).join('')}</ul>` : '';
  hcNoteSync();
}
function hcNoteAddFiles(list){
  for(let f of list){
    // Une capture collée s'appelle « image.png » : on lui donne un vrai nom.
    if(/^image\.(png|jpe?g|gif|webp)$/i.test(f.name)) f = new File([f], `Capture du ${hcStamp()}.${f.name.split('.').pop().toLowerCase()}`, { type: f.type, lastModified: Date.now() });
    HC_ST.noteFiles.push(f);
  }
  hcRenderNoteFiles();
}
window.hcNoteAttach = function(input){ const l = [...input.files]; input.value = ''; hcNoteAddFiles(l); };
window.hcNoteUnattach = function(i){ HC_ST.noteFiles.splice(i, 1); hcRenderNoteFiles(); };
// Ctrl+V (ou appui long > Coller) d'une image ou d'un fichier dans la zone de texte : il est joint.
window.hcNotePasteEvt = function(e){
  const files = [...((e.clipboardData && e.clipboardData.files) || [])];
  if(files.length){ e.preventDefault(); hcNoteAddFiles(files); }
};
window.hcNotePaste = async function(){
  const t = document.getElementById('hcNoteText'); if(!t) return;
  try {
    // Image copiée (capture d'écran...) : on la joint ; sinon on colle le texte.
    if(navigator.clipboard.read){
      try {
        const items = await navigator.clipboard.read(); const imgs = [];
        for(const it of items){ const ty = it.types.find(x => x.startsWith('image/')); if(ty){ const b = await it.getType(ty); imgs.push(new File([b], 'image.' + (ty.split('/')[1] || 'png'), { type: ty })); } }
        if(imgs.length){ hcNoteAddFiles(imgs); return; }
      } catch(e){ /* on essaie le texte */ }
    }
    const x = await navigator.clipboard.readText();
    if(x){ t.value += (t.value && !t.value.endsWith('\n') ? '\n' : '') + x; hcNoteSync(); }
  } catch(e){ const m = document.getElementById('hcNoteMsg'); if(m) m.textContent = 'Ton navigateur refuse de lire le presse-papiers : colle avec appui long (ou Ctrl+V) dans la zone.'; }
};
window.hcSendNote = function(){
  const t = document.getElementById('hcNoteText'), ti = document.getElementById('hcNoteTitle'), m = document.getElementById('hcNoteMsg');
  if(!t) return;
  const text = t.value.trim(), attached = HC_ST.noteFiles.slice();
  if(!text && !attached.length) return;
  const list = [];
  if(text){
    const title = (ti.value || '').replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim();
    list.push(new File([t.value], `${title || 'Texte du ' + hcStamp()}.txt`, { type: 'text/plain', lastModified: Date.now() }));
  }
  list.push(...attached);
  m.textContent = 'Envoi...';
  let left = list.length, okAll = true;
  hcAddFiles(list, ok => {
    if(!ok) okAll = false;
    if(--left > 0) return; // on attend la fin de tous les fichiers
    const t2 = document.getElementById('hcNoteText'), m2 = document.getElementById('hcNoteMsg');
    if(okAll){
      HC_ST.noteFiles = HC_ST.noteFiles.filter(f => !attached.includes(f));
      if(!t2) return; // fenêtre fermée entre-temps
      t2.value = ''; document.getElementById('hcNoteTitle').value = ''; hcNoteSave(); hcRenderNoteFiles();
      m2.textContent = attached.length ? 'Envoyé. Retrouve le texte et les fichiers dans la liste.' : 'Texte enregistré dans la liste. Touche-le pour le copier.';
    } else if(m2) m2.textContent = "L'envoi a échoué (voir plus haut). Ton texte et tes fichiers sont gardés : réessaie.";
  });
};

// ---------- Glisser-déposer : fichiers et dossiers, sur la fenêtre « Fichiers » ----------
// Dossier choisi ou déposé : on garde le chemin dans le nom (« Dossier › sous-dossier › fichier »), comme sur Henzo Cloud.
const hcWithPath = (f, path) => {
  const parts = (path || '').split('/').filter(Boolean);
  if(parts.length < 2) return f;
  return new File([f], parts.join(' › ').slice(0, 290), { type: f.type, lastModified: f.lastModified });
};
window.hcPickedFolder = function(input){
  const picked = [...input.files].map(f => hcWithPath(f, f.webkitRelativePath)); input.value = '';
  if(picked.length) hcAddFiles(picked);
};
async function hcFilesFromDrop(dt){
  const entries = [...(dt.items || [])].map(i => (i.kind === 'file' && i.webkitGetAsEntry ? i.webkitGetAsEntry() : null));
  if(!entries.length || entries.some(e => !e)) return [...dt.files].filter(f => f.size > 0 || f.type);
  const out = [];
  async function walk(en){
    if(en.isFile){ try { out.push(hcWithPath(await new Promise((ok, ko) => en.file(ok, ko)), en.fullPath)); } catch(e){} return; }
    const rd = en.createReader();
    for(;;){
      const batch = await new Promise((ok, ko) => rd.readEntries(ok, ko)).catch(() => []);
      if(!batch.length) break;
      for(const c of batch) await walk(c);
    }
  }
  for(const en of entries) await walk(en);
  return out;
}
const hcDropOpen = () => { const e = document.getElementById('hcSheet'); return !!(e && e.classList.contains('hc-full')); };
const hcHasFiles = e => [...(e.dataTransfer?.types || [])].includes('Files');
let hcDepth = 0;
const hcDropOff = () => { hcDepth = 0; const sh = document.getElementById('hcSheet'); if(sh) sh.classList.remove('hc-drop-on'); };
window.addEventListener('dragenter', e => { if(!hcHasFiles(e) || !hcDropOpen()) return; hcDepth++; document.getElementById('hcSheet').classList.add('hc-drop-on'); });
window.addEventListener('dragleave', e => { if(!hcHasFiles(e)) return; hcDepth = Math.max(0, hcDepth - 1); if(!hcDepth) hcDropOff(); });
window.addEventListener('dragover', e => { if(hcHasFiles(e) && hcDropOpen()) e.preventDefault(); });
window.addEventListener('drop', async e => {
  if(!hcHasFiles(e) || !hcDropOpen()) return;
  e.preventDefault(); hcDropOff();
  const list = await hcFilesFromDrop(e.dataTransfer);
  if(list.length){ if(!document.getElementById('hcUps')) hcSendView(); hcAddFiles(list); }
});

async function hcQueue(){
  if(HC_ST.busy) return;
  HC_ST.busy = true;
  try {
    for(;;){
      const u = HC_ST.ups.slice().reverse().find(x => x.state === ''); // le plus ancien d'abord
      if(!u) break;
      u.state = 'run';
      await hcUploadOne(u);
    }
  } finally {
    HC_ST.busy = false; HC_ST.batchChoice = null;
    // On garde seulement les 5 derniers envois réussis à l'écran.
    let okSeen = 0; HC_ST.ups = HC_ST.ups.filter(u => u.state !== 'ok' || ++okSeen <= 5);
    hcRenderUps();
  }
}

function hcPut(url, blob, onProgress, xhrs){
  return new Promise((resolve, reject) => {
    const x = new XMLHttpRequest();
    let stalled = false, timer;
    const arm = () => { clearTimeout(timer); timer = setTimeout(() => { stalled = true; x.abort(); }, HC_STALL_MS); };
    const end = () => { clearTimeout(timer); xhrs && xhrs.delete(x); };
    xhrs && xhrs.add(x);
    x.onabort = () => { end(); reject(new Error(stalled ? 'Envoi bloqué (plus de réponse)' : 'Annulé')); };
    x.open('PUT', url);
    x.upload.onprogress = e => { arm(); onProgress(e.loaded); };
    x.onload = () => { end(); x.status >= 200 && x.status < 300 ? resolve() : reject(new Error('Refus du stockage (' + x.status + ')')); };
    x.onerror = () => { end(); reject(new Error('Connexion perdue')); };
    arm();
    x.send(blob);
  });
}

async function hcUploadOne(u){
  let file = u.file;
  const set = (pct, msg) => { if(pct != null) u.pct = pct; if(msg != null) u.msg = msg; hcRenderUps(); };
  // Même "empreinte" que le site Henzo Cloud : un envoi coupé reprend, même commencé sur le site.
  const baseFp = `${file.name}|${file.size}|${file.lastModified}`;
  let fingerprint = baseFp, uploadName = null, encMeta = null, encKey = null;
  u.xhrs = u.xhrs || new Set(); u.cancelled = false;
  try {
    set(0, 'Préparation...');
    if(u.encrypted){
      // Chiffrement dans le navigateur : le serveur ne voit ni le contenu, ni le vrai nom.
      if(!await hcUnlockVault()) throw new Error('Coffre verrouillé : envoi annulé.');
      set(0, 'Chiffrement...');
      const VM = HC_VM;
      const sha = async t => VM.toHex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t))));
      encKey = 'hc_enc_' + await sha(baseFp);
      let params = null;
      try { const j = JSON.parse(localStorage.getItem(encKey) || 'null'); if(j) params = { salt: VM.fromHex(j.salt), prefix: VM.fromHex(j.prefix) }; } catch(e){}
      const meta = { name: file.name, type: file.type || '', modified: file.lastModified, note: '' };
      const src = await VM.createEncryptedSource(file, params || {}, meta);
      try { localStorage.setItem(encKey, JSON.stringify({ salt: VM.toHex(src.params.salt), prefix: VM.toHex(src.params.prefix) })); } catch(e){}
      encMeta = await VM.encryptMeta(meta);
      uploadName = 'Fichier chiffré ' + VM.toHex(src.params.prefix).slice(0, 8);
      fingerprint = 'enc:' + await sha(baseFp + '|' + VM.toHex(src.params.prefix)); // sans le nom du fichier
      file = src; // à partir d'ici, « file » est la version chiffrée
    }
    if(u.cancelled) return;
    const body = { name: uploadName || file.name, size: file.size, type: file.type, fingerprint, target: u.target, device: hcDevice(), ...(u.important ? { important: true } : {}), ...(u.encrypted ? { encrypted: true, encMeta } : {}) };
    let init = await hcApi('POST', '/uploads/init', body);
    // Un fichier important du même nom existe déjà : on demande avant de le remplacer.
    if(init.conflict){
      let choice = HC_ST.batchChoice;
      if(!choice){
        const e = init.existing;
        choice = await hcAsk(`Un fichier important « ${e.name} » existe déjà (${HC_SIZE(e.size)}, envoyé le ${HC_DATE(e.createdAt)}).\n\nLe remplacer par cette nouvelle version (${HC_SIZE(file.size)}) ?\nL'ancien reste 30 jours dans la corbeille.`) ? 'replace' : 'skip';
        const waiting = HC_ST.ups.filter(x => x.state === '').length;
        if(waiting && await hcAsk(`Faire la même chose pour les ${waiting} autres fichiers en attente qui existent déjà ?`)) HC_ST.batchChoice = choice;
      }
      if(choice === 'skip'){ u.state = 'ok'; u.file = null; if(u.onDone) u.onDone(false); set(100, "Non envoyé : tu as gardé l'ancienne version."); return; }
      init = await hcApi('POST', '/uploads/init', { ...body, replace: true });
    }
    if(init.skipped){ u.state = 'ok'; u.file = null; if(u.onDone) u.onDone(true); set(100, 'Déjà sauvegardé (fichier identique)'); hcRefresh(); return; }
    const { fileId, partSize, totalParts } = init;
    u.fileId = fileId;
    if(u.cancelled){ await hcApi('POST', `/uploads/${fileId}/abort`, {}).catch(() => {}); return; }
    const done = new Set(init.doneParts);
    const sizeOf = n => Math.min(partSize, file.size - (n - 1) * partSize);
    const live = new Map();
    let finished = [...done].reduce((s, n) => s + sizeOf(n), 0);
    const refresh = () => {
      const cur = [...live.values()].reduce((s, v) => s + v, 0);
      const pct = file.size ? Math.min(100, ((finished + cur) / file.size) * 100) : 100;
      const sent = finished + cur, now = Date.now();
      samples.push([now, sent]);
      while(samples.length > 2 && now - samples[0][0] > 8000) samples.shift();
      const dt = (now - samples[0][0]) / 1000, speed = dt > 0.5 ? (sent - samples[0][1]) / dt : 0;
      const where = init.location === 'pc' ? 'vers ton PC' : init.waitingForPc ? 'en ligne (ira sur ton PC ensuite)' : 'en ligne';
      set(pct, (init.resumed ? 'Reprise... ' : '') + Math.floor(pct) + ' % · ' + where + (speed > 0 ? ` · ${HC_SIZE(speed)}/s · reste ${hcDur((file.size - sent) / speed)}` : ''));
    };
    const samples = [];
    refresh();
    const todo = [];
    for(let n = 1; n <= totalParts; n++) if(!done.has(n)) todo.push(n);
    // Adresses signées demandées par lots (un aller-retour pour plusieurs morceaux).
    const signed = new Map();
    const signBatch = async first => {
      const nums = [first, ...todo.slice(0, HC_PARALLEL * 2)].filter((v, i, a) => !signed.has(v) && a.indexOf(v) === i);
      const { urls } = await hcApi('POST', `/uploads/${fileId}/parts`, { partNumbers: nums });
      for(const k of nums) signed.set(k, urls[k]);
    };
    const worker = async () => {
      while(todo.length && !u.cancelled){
        const n = todo.shift();
        const blob = await file.slice((n - 1) * partSize, (n - 1) * partSize + sizeOf(n));
        for(let attempt = 1; ; attempt++){
          try {
            if(attempt > 1) signed.delete(n); // l'adresse a pu expirer
            if(!signed.has(n)) await signBatch(n);
            const url = signed.get(n); signed.delete(n);
            if(u.cancelled) throw new Error('Annulé');
            await hcPut(url, blob, loaded => { live.set(n, loaded); refresh(); }, u.xhrs);
            break;
          } catch(err){
            live.delete(n);
            if(u.cancelled || attempt >= HC_RETRIES) throw err;
            set(null, `Problème de connexion, nouvel essai (${attempt}/${HC_RETRIES - 1})...`);
            await hcSleep(1000 * 2 ** attempt);
          }
        }
        live.delete(n); finished += sizeOf(n); refresh();
      }
    };
    await Promise.all(Array.from({ length: Math.min(HC_PARALLEL, todo.length) }, worker));
    if(u.cancelled) return;
    set(100, 'Finalisation...');
    await hcApi('POST', `/uploads/${fileId}/complete`, {});
    // Miniature fabriquée sur cet appareil, à partir du fichier (photo, vidéo, PDF, pochette).
    if(encKey) try { localStorage.removeItem(encKey); } catch(e){}
    if(window.HCThumbs && !u.encrypted){ // jamais de miniature pour un fichier chiffré
      set(100, 'Miniature...');
      try { const data = await window.HCThumbs.make(file, file.name, file.type); if(data){ await hcApi('POST', `/files/${fileId}/thumb`, { data }); HC_THUMBS.set(fileId, data); } } catch(e){}
    }
    u.state = 'ok'; u.file = null; if(u.onDone) u.onDone(true);
    set(100, u.encrypted ? 'Terminé : chiffré dans ton navigateur puis envoyé 🔒' : init.waitingForPc ? 'Terminé. Ton PC est éteint : le fichier attend en ligne et ira dessus tout seul quand il sera rallumé.' : 'Terminé');
    hcRefresh();
  } catch(e){
    if(u.cancelled) return; // annulé par l'utilisateur : déjà retiré de la liste
    u.state = 'fail'; if(u.onDone) u.onDone(false); // on garde le fichier pour le bouton Réessayer
    set(null, `${e.message} Touche « Réessayer » : l'envoi reprendra où il s'était arrêté.`);
  }
}

// Fermer la Super App pendant un envoi : on prévient.
window.addEventListener('beforeunload', e => { if(HC_ST.busy){ e.preventDefault(); e.returnValue = ''; } });

// ---------- Lecteur intégré : image, vidéo, musique, PDF, texte ----------
const HC_TEXT_EXT = /^(txt|md|markdown|json|csv|tsv|log|xml|html?|css|js|mjs|ts|jsx|tsx|py|java|kt|c|h|cpp|cs|go|rs|php|sh|bat|ps1|yml|yaml|toml|ini|cfg|conf|env|sql|srt|vtt|svg|tex|rtf)$/;
function hcViewKind(f){
  const T = window.HCThumbs; const k = T ? T.kind(f.name, f.mime) : 'file';
  const e = (f.name.split('.').pop() || '').toLowerCase();
  if(['image', 'video', 'audio', 'pdf'].includes(k)){
    if(k === 'image' && /^(heic|heif|tiff?)$/.test(e)) return 'other'; // pas affichable dans un navigateur
    return k;
  }
  // Word et Excel modernes (.docx / .xlsx) : lus ici ; les anciens formats (.doc / .xls) : à télécharger.
  if(f.size <= 25e6 && (e === 'docx' || e === 'docm' || f.mime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document')) return 'word';
  if(f.size <= 25e6 && (e === 'xlsx' || e === 'xlsm' || f.mime === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')) return 'excel';
  if((String(f.mime).startsWith('text/') || HC_TEXT_EXT.test(e)) && f.size <= 5e6) return 'text';
  return 'other';
}
const HV = { list: [], i: -1, token: 0 };
function hvBody(){ return document.getElementById('hvBody'); }
function hvStop(){
  const b = hvBody(); if(!b) return;
  b.querySelectorAll('video,audio').forEach(m => { m.pause(); m.removeAttribute('src'); m.load(); });
  b.innerHTML = '';
}
function hvNote(msg, f, withDl){
  const b = hvBody(); if(!b) return;
  b.innerHTML = '';
  const box = document.createElement('div'); box.className = 'hv-note';
  const t = document.createElement('div'); t.textContent = msg; box.appendChild(t);
  if(withDl !== false && f && !f.offline){
    const btn = document.createElement('button'); btn.textContent = 'Télécharger';
    btn.onclick = () => hcDownload(f.id); box.appendChild(btn);
  }
  b.appendChild(box);
}
async function hvRender(){
  const f = HV.list[HV.i]; if(!f) return hcCloseViewer();
  const token = ++HV.token;
  hvStop();
  document.getElementById('hvName').textContent = f.name;
  document.getElementById('hvMeta').textContent = [HC_SIZE(f.size), HC_DATE(f.createdAt), f.device ? 'Envoyé depuis ' + f.device : '', f.location === 'pc' ? 'Sur le PC' : 'En ligne'].filter(Boolean).join(' · ');
  document.getElementById('hvPrev').disabled = HV.i <= 0;
  document.getElementById('hvNext').disabled = HV.i >= HV.list.length - 1;
  document.getElementById('hvDl').disabled = !!f.offline;
  document.getElementById('hvCopy').style.display = 'none'; HV.text = '';
  if(HV.obj){ URL.revokeObjectURL(HV.obj); HV.obj = null; }
  if(f.offline) return hvNote('Ce fichier est sur ton PC, qui est éteint ou hors ligne. Rallume ton PC puis réessaie.', f, false);
  if(f.encrypted && !f.meta){
    if(!await hcUnlockVault()) return hvNote('Coffre verrouillé : saisis ton mot de passe pour ouvrir ce fichier.', f, false);
    await hcReveal([f]); if(token !== HV.token) return;
    document.getElementById('hvName').textContent = f.name;
  }
  const k = hcViewKind(f);
  if(k === 'other'){
    const old = /^(doc|xls|ppt|pptx|odt|ods)$/.test((f.name.split('.').pop() || '').toLowerCase());
    return hvNote(old ? "Ce format ne peut pas être lu ici (seuls Word .docx et Excel .xlsx le sont). Télécharge-le, ou enregistre-le en .docx / .xlsx." : "Ce type de fichier ne peut pas être lu ici. Télécharge-le pour l'ouvrir.", f);
  }
  hvBody().textContent = 'Chargement...';
  let url;
  try { url = (await hcApi('GET', `/files/${f.id}/download?inline=1`)).url; }
  catch(e){ if(token === HV.token) hvNote(e.message, f, false); return; }
  if(token !== HV.token) return;
  if(f.encrypted){
    try {
      if(!await hcUnlockVault()) return hvNote('Coffre verrouillé : saisis ton mot de passe pour ouvrir ce fichier.', f, false);
      const r = await fetch(url); if(!r.ok) throw new Error('Téléchargement impossible.');
      HV.obj = URL.createObjectURL(await HC_VM.decryptBlob(await r.blob())); url = HV.obj;
    } catch(e){ if(token === HV.token) hvNote(e.message, f, false); return; }
    if(token !== HV.token) return;
  }
  const b = hvBody();
  if(k === 'image'){
    const im = document.createElement('img'); im.className = 'hv-img'; im.alt = f.name;
    im.onerror = () => token === HV.token && hvNote("Impossible d'afficher cette image.", f);
    im.src = url; b.innerHTML = ''; b.appendChild(im);
  } else if(k === 'video'){
    const v = document.createElement('video'); v.controls = true; v.autoplay = true; v.playsInline = true;
    v.onerror = () => token === HV.token && hvNote('Ton navigateur ne sait pas lire cette vidéo (format ou codec). Télécharge-la pour la lire avec une autre application.', f);
    v.src = url; b.innerHTML = ''; b.appendChild(v);
  } else if(k === 'audio'){
    const wrap = document.createElement('div'); wrap.className = 'hv-audio';
    const cover = HC_THUMBS.get(f.id);
    if(cover){ const im = document.createElement('img'); im.alt = ''; im.src = cover; wrap.appendChild(im); }
    const a = document.createElement('audio'); a.controls = true; a.autoplay = true;
    a.onerror = () => token === HV.token && hvNote('Ton navigateur ne sait pas lire ce son.', f);
    a.src = url; wrap.appendChild(a); b.innerHTML = ''; b.appendChild(wrap);
  } else if(k === 'pdf'){
    await hvPdf(url, f, token);
  } else if(k === 'word' || k === 'excel'){
    try {
      const r = await fetch(url); if(!r.ok) throw 0;
      const buf = await r.arrayBuffer();
      if(token !== HV.token) return;
      const box = document.createElement('div'); box.className = 'hv-office';
      b.innerHTML = ''; b.appendChild(box);
      if(!window.HCOffice) throw 0;
      await (k === 'word' ? window.HCOffice.renderDocx(buf, box) : window.HCOffice.renderXlsx(buf, box));
    } catch(e){ if(token === HV.token) hvNote("Impossible de lire ce document ici (fichier protégé ou abîmé ?). Télécharge-le pour l'ouvrir.", f); }
  } else if(k === 'text'){
    try {
      const r = await fetch(url); if(!r.ok) throw 0;
      const txt = await r.text();
      if(token !== HV.token) return;
      const pre = document.createElement('pre'); pre.textContent = txt; b.innerHTML = ''; b.appendChild(pre);
      HV.text = txt; const cb = document.getElementById('hvCopy'); cb.textContent = 'Copier'; cb.style.display = '';
    } catch(e){ if(token === HV.token) hvNote('Impossible de lire ce fichier.', f); }
  }
}
async function hvPdf(url, f, token){
  const b = hvBody();
  try {
    const L = await window.HCThumbs.pdfjs();
    const doc = await L.getDocument({ url }).promise;
    if(token !== HV.token){ doc.destroy(); return; }
    const wrap = document.createElement('div'); wrap.className = 'hv-pdf';
    b.innerHTML = ''; b.appendChild(wrap);
    const dpr = window.devicePixelRatio || 1;
    const width = Math.min(b.clientWidth - 20, 900);
    for(let n = 1; n <= doc.numPages; n++){
      if(token !== HV.token){ doc.destroy(); return; }
      const page = await doc.getPage(n);
      const base = page.getViewport({ scale: 1 });
      const vp = page.getViewport({ scale: (width / base.width) * dpr });
      const c = document.createElement('canvas');
      c.width = Math.ceil(vp.width); c.height = Math.ceil(vp.height);
      c.style.width = Math.ceil(vp.width / dpr) + 'px';
      wrap.appendChild(c);
      await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
    }
  } catch(e){ if(token === HV.token) hvNote("Impossible d'afficher ce PDF ici.", f); }
}
window.hcView = function(id){
  const L = hcVisible(); const i = L.findIndex(x => x.id === id);
  if(i < 0) return;
  HV.list = L; HV.i = i;
  hcStyle();
  let v = document.getElementById('hcViewer');
  if(!v){
    v = document.createElement('div'); v.id = 'hcViewer';
    v.setAttribute('role', 'dialog'); v.setAttribute('aria-modal', 'true');
    v.innerHTML = `<div class="hv-bar"><div class="hv-t"><b id="hvName"></b><small id="hvMeta"></small></div>
      <button class="hv-b" id="hvCopy" style="display:none;font-size:.85rem" onclick="hcViewCopy()">Copier</button>
      <button class="hv-b" id="hvPrev" title="Précédent" onclick="hcViewStep(-1)">‹</button>
      <button class="hv-b" id="hvNext" title="Suivant" onclick="hcViewStep(1)">›</button>
      <button class="hv-b" id="hvDl" title="Télécharger" onclick="hcViewDl()">${HC_IC('download', 18)}</button>
      <button class="hv-b" title="Fermer" onclick="hcCloseViewer()">✕</button></div>
      <div class="hv-body" id="hvBody"></div>`;
    document.body.appendChild(v);
  }
  hvRender();
};
window.hcViewStep = d => { const n = HV.i + d; if(n < 0 || n >= HV.list.length) return; HV.i = n; hvRender(); };
window.hcViewCopy = async function(){
  const cb = document.getElementById('hvCopy');
  try { await navigator.clipboard.writeText(HV.text); }
  catch(e){ const t = document.createElement('textarea'); t.value = HV.text; document.body.appendChild(t); t.select(); try { document.execCommand('copy'); } catch(_){} t.remove(); }
  cb.textContent = 'Copié ✓'; setTimeout(() => { cb.textContent = 'Copier'; }, 1800);
};
window.hcViewDl = () => { const f = HV.list[HV.i]; if(f) hcDownload(f.id); };
window.hcCloseViewer = function(){
  if(HV.obj){ URL.revokeObjectURL(HV.obj); HV.obj = null; }
  HV.token++; hvStop();
  const v = document.getElementById('hcViewer'); if(v) v.remove();
};
document.addEventListener('keydown', e => {
  if(!document.getElementById('hcViewer')) return;
  if(e.key === 'Escape') hcCloseViewer();
  else if(e.key === 'ArrowLeft') hcViewStep(-1);
  else if(e.key === 'ArrowRight') hcViewStep(1);
});

// ---------- Boutons dans les menus ----------
function hcButtons(){
  const th = document.querySelector('.drawer-nav.ag-theme-btn');
  if(th && !document.querySelector('.drawer-nav.hc-drawer')){
    const b = document.createElement('button'); b.className = 'drawer-nav hc-drawer';
    b.innerHTML = `<span class="nav-icon">${HC_ICON}</span><span>Fichiers</span>`;
    b.onclick = () => { if(typeof closeDrawer === 'function') closeDrawer(); hcOpen(); };
    th.parentElement.insertBefore(b, th);
  }
  // Barre de gauche de l'ordinateur : tout en haut, juste sous « Accueil » (le bas de la barre demande de défiler).
  const side = document.getElementById('agSide');
  if(side && !side.querySelector('.hc-side')){
    const b = document.createElement('button'); b.className = 'ag-side-it hc-side';
    b.innerHTML = `<span class="si">${HC_ICON.replace('width="16" height="16"', 'width="18" height="18"')}</span><span class="sl">Fichiers</span>`;
    b.onclick = () => hcOpen();
    const home = side.querySelector('.ag-side-it[data-tab="dash"]');
    if(home) home.insertAdjacentElement('afterend', b); else side.insertBefore(b, side.firstChild);
  }
  const um = document.querySelector('.user-menu-items');
  if(um && !um.querySelector('.hc-um')){
    const b = document.createElement('button'); b.className = 'hc-um';
    b.innerHTML = `<span class="icon">${HC_ICON}</span><span>Fichiers (Henzo Cloud)</span>`;
    b.onclick = () => { if(typeof closeUserMenu === 'function') closeUserMenu(); hcOpen(); };
    um.insertBefore(b, um.firstChild);
  }
}
// Les menus apparaissent après la connexion : on vérifie chaque seconde jusqu'à les trouver.
const timer = setInterval(() => { hcButtons(); if(document.querySelector('.hc-drawer') && document.querySelector('.hc-um') && (!document.getElementById('agSide') || document.querySelector('.hc-side'))) clearInterval(timer); }, 1000);

window.hcOpenFiles = hcOpen;
window.HCUI = { style: hcStyle }; // « Mes liens » reprend le même habillage
window.HC = { api: hcApi, url: hcUrl, connect: hcConnect, open: hcOpen };
})();
