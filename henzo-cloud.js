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
function hcSheet(inner, view){
  const old = document.getElementById('hcSheet');
  const m0 = old && old.querySelector('.modal');
  // Même vue qu'avant (ex. mise à jour de la liste) : on garde le défilement ; sinon, celui d'avant l'actualisation.
  HC_WIN.top = m0 && view && HC_WIN.view === view ? m0.scrollTop
    : (view && HC_WIN.restore && HC_WIN.restore.view === view ? HC_WIN.restore.top : null);
  if(view && HC_WIN.restore && HC_WIN.restore.view === view) HC_WIN.restore = null;
  agSheet('hcSheet', `<h3>${HC_ICON} Fichiers (Henzo Cloud)</h3>${inner}`);
  HC_WIN.view = view || null;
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

async function hcOpen(){
  if(!hcUrl()){ hcAskUrl(); return; }
  if(HC_ST.user && HC_ST.usage) hcManager(HC_ST.user, HC_ST.files, HC_ST.usage); // tout de suite, puis mise à jour
  else hcSheet(`<div class="ag-empty">Connexion à Henzo Cloud... (jusqu'à une minute si le serveur dormait)</div>`);
  try {
    const me = await hcApi('GET', '/me'); // d'abord la connexion, puis le reste en même temps
    const [files, usage] = await Promise.all([hcApi('GET', '/files'), hcApi('GET', '/usage')]);
    await hcReveal(files.files || []);
    hcManager(me.user, files.files || [], usage);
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
const HC_ST = { user: null, files: [], usage: null, q: '', ups: [], busy: false, sel: new Set(), trash: [], tsel: new Set(), days: 30, cat: hcLs.get('hc_cat') || 'all', cwd: [], colors: {} };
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
}

function hcManager(user, files, usage){
  hcStyle();
  HC_ST.user = user; HC_ST.files = files; HC_ST.usage = usage;
  const pcOn = usage.pc && usage.pc.configured;
  hcSheet(`
    <div class="hc-usage" id="hcUsage"></div>
    <div class="hc-row2">
      <label class="btn-primary">${HC_IC('download', 16).replace('<svg', '<svg style="transform:rotate(180deg)"')} Envoyer des fichiers
        <input type="file" multiple hidden onchange="hcPicked(this)"></label>
      <label class="btn-secondary" style="cursor:pointer;margin:0">Envoyer un dossier
        <input type="file" webkitdirectory multiple hidden onchange="hcPickedFolder(this)"></label>
      ${pcOn ? `<select id="hcTarget" title="Où ranger les fichiers"><option value="auto">Automatique</option><option value="pc">Sur mon PC</option></select>` : ''}
    </div>
    <label class="hc-imp"><input type="checkbox" id="hcEncrypt" class="hc-ck"> <span><b>🔒 Chiffrer avant l'envoi</b><small>Le fichier et son nom sont chiffrés dans ton navigateur avec le mot de passe de ton coffre : ni le site, ni Cloudflare, ni Google ne peuvent les lire.</small></span></label>
    <label class="hc-imp"><input type="checkbox" id="hcImportant" class="hc-ck"> <span><b>🛡 Fichier important</b><small>Pour tes RAW, presets et retouches : gardé en ligne sur une place réservée, copié sur ton PC et sur tes Google Drive.</small></span></label>
    <div class="hc-drop">Glisse tes fichiers ou dossiers ici, ou touche « Envoyer des fichiers ».</div>
    <details class="hc-note" id="hcNoteBox" ontoggle="hcNoteToggle(this)">
      <summary><b>Envoyer du texte</b> <span style="color:var(--muted);font-size:.8rem">(à copier-coller)</span></summary>
      <div class="ag-hint" style="margin:6px 0 0">Écris ou colle un texte (lien, code, adresse...) : il est rangé comme un fichier .txt, à copier depuis n'importe quel appareil.</div>
      <input id="hcNoteTitle" maxlength="80" placeholder="Titre (facultatif)" oninput="hcNoteSave()">
      <textarea id="hcNoteText" placeholder="Écris ou colle ton texte ici..." oninput="hcNoteSync();hcNoteSave()"></textarea>
      <div class="row"><button class="btn-secondary" type="button" onclick="hcNotePaste()">Coller</button><button class="btn-primary" id="hcNoteSend" type="button" onclick="hcSendNote()" disabled>Envoyer le texte</button></div>
      <div id="hcNoteMsg" class="ag-hint" style="margin:6px 0 0"></div>
    </details>
    <div id="hcUps"></div>
    <input class="hc-search" id="hcSearch" type="search" placeholder="Rechercher un fichier..." value="${HC_E(HC_ST.q)}" oninput="hcSearch(this.value)">
    <div class="hc-cats" id="hcCats"></div>
    <div class="hc-crumb" id="hcCrumb"></div>
    <div class="hc-selbar" id="hcSelBar"></div>
    <div class="hc-list" id="hcList"></div>
    <div class="hc-foot">
      <button class="btn-secondary" onclick="hcRefresh()">${HC_IC('refresh', 14)} Rafraîchir</button>
      <button class="btn-secondary" onclick="hcTrash()">${HC_IC('trash', 14)} Corbeille</button>
      <button class="btn-secondary" onclick="hcStorage()">État des stockages</button>
      <button class="btn-secondary" onclick="hcHelp()">❓ Aide</button>
      <button class="btn-secondary" id="hcVaultBtn" onclick="hcVaultToggle()">🔒 Coffre verrouillé</button>
      <button class="btn-secondary" onclick="hcDoUnlink()">Délier</button>
    </div>
    <label style="display:block;margin:14px 0 4px;font-size:.82rem;color:var(--muted)">Cet appareil s'appelle (affiché sur chaque fichier envoyé d'ici)
      <input id="hcDevice" maxlength="60" placeholder="Ex. Téléphone de Henzo" value="${HC_E(hcDevice())}" onchange="hcSetDevice(this)" style="margin-top:4px"></label>
    <div class="ag-hint">Connecté en tant que <b>${HC_E(user.username)}</b>, sans code : la Super App s'en charge.</div>`, 'files');
  hcRenderUsage(); hcRenderUps(); hcRenderList(); hcLoadColors();
  hcNoteRestore(); hcApplyScroll();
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
    if(u.pc.online) pc = `<span class="hc-chip"><span class="dot"></span>PC allumé${u.pc.freeBytes != null ? ` · ${HC_SIZE(u.pc.freeBytes)} libres` : ''}</span>`;
    else {
      pc = `<span class="hc-chip off"><span class="dot"></span>PC éteint</span>`;
      const ago = u.pc.lastSeen ? Math.round((Date.now() - new Date(u.pc.lastSeen)) / 60000) : null;
      pcOff = `<div class="ag-hint" style="color:var(--red);margin:10px 0 0">Le site ne reçoit pas de nouvelles de ton PC (${ago == null ? 'jamais reçu' : ago < 60 ? `dernières nouvelles il y a ${ago} min` : `dernières nouvelles le ${HC_DATE(u.pc.lastSeen)}`}). Vérifie sur le PC que l'app Henzo Cloud est lancée : sa page <b>http://localhost:8788</b> dit ce qui ne va pas.
        <button class="btn-secondary" style="margin-top:6px;width:auto;padding:6px 12px" onclick="hcRefresh()">Vérifier de nouveau</button></div>`;
    }
  }
  el.innerHTML = `<div class="hc-store">
    <div class="hc-store-h"><b>Stockage en ligne</b><span class="hc-chip">${n} fichier${n > 1 ? 's' : ''}</span></div>
    <div class="hc-store-pct">${pctTxt}<span>%</span></div>
    <div class="hc-store-bar"><i style="width:${u.used > 0 ? `max(44px, ${pct}%)` : '0'}"></i><span>${HC_SIZE(free)} libres</span></div>
    <div class="hc-store-sub"><span>${HC_SIZE(u.used)} utilisés sur ${HC_SIZE(u.limit)} (à vous tous)</span>${u.trash ? `<span>· Corbeille ${HC_SIZE(u.trash)}</span>` : ''}${pc}</div>
    ${pcOff}</div>`;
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
  HC_ST.cat = c; HC_ST.cwd = []; hcLs.set('hc_cat', c); HC_ST.sel.clear(); hcRenderList();
  if(c === 'encrypted' && !hcVaultOpen() && HC_ST.files.some(f => f.encrypted)) await hcUnlockVault(); // ouvre le coffre pour afficher les noms
};
window.hcOpenDir = i => { const d = HC_VIEW.dirs[i]; if(!d) return; HC_ST.cwd = d.path.split(HC_SEP); HC_ST.sel.clear(); hcRenderList(); };
window.hcUp = () => { HC_ST.cwd = HC_ST.cwd.slice(0, -1); HC_ST.sel.clear(); hcRenderList(); };

function hcRenderList(){
  const box = document.getElementById('hcList'); if(!box) return;
  { const n = document.getElementById('hcVaultNote'); if(n) n.remove(); }
  hcVaultBtnRefresh();
  const V = hcCompute();
  // Catégories (avec le nombre de fichiers ; les vides sont cachées, sauf Tout, Protégés, Chiffrés et celle ouverte)
  const cats = document.getElementById('hcCats');
  if(cats) cats.innerHTML = HC_CATS.map(([k, l]) => {
    const n = HC_ST.files.filter(f => hcInCat(f, k)).length;
    if(!n && !['all', 'protected', 'encrypted'].includes(k) && k !== HC_ST.cat) return '';
    return `<button class="hc-cat${k === HC_ST.cat ? ' on' : ''}" title="${HC_E(HC_CAT_DESC[k] || '')}" onclick="hcSetCat('${k}')">${HC_E(l)} <small>${n}</small></button>`;
  }).join('');
  const crumb = document.getElementById('hcCrumb');
  if(crumb) crumb.innerHTML = HC_ST.cwd.length && !V.search ? `<button onclick="hcUp()">‹ Retour</button><span>${HC_E([(HC_CATS.find(c => c[0] === HC_ST.cat) || HC_CATS[0])[1], ...HC_ST.cwd].join(' › '))}</span>` : '';
  const ids = new Set(HC_ST.files.map(f => f.id));
  [...HC_ST.sel].forEach(id => { if(!ids.has(id)) HC_ST.sel.delete(id); }); // fichiers disparus
  hcRenderSel(V.files.map(x => x.f));
  if(!V.files.length && !V.dirs.length){ box.innerHTML = `<div class="ag-empty">${HC_ST.q.trim() ? 'Aucun fichier ne correspond.' : HC_ST.files.length ? 'Aucun fichier ici.' : 'Aucun fichier pour l\'instant. Touche « Envoyer des fichiers ».'}</div>`; return; }
  const T = window.HCThumbs;
  if(HC_ST.cat === 'encrypted' && !hcVaultOpen() && HC_ST.files.some(f => f.encrypted)) box.insertAdjacentHTML('beforebegin', '<div id="hcVaultNote" class="ag-hint" style="color:var(--text)">🔒 Les noms de tes fichiers chiffrés sont cachés tant que le coffre est verrouillé. <button class="btn-secondary" style="width:auto;margin:6px 0 0;padding:5px 12px" onclick="hcVaultToggle()">🔓 Ouvrir le coffre</button></div>');
  else { const n = document.getElementById('hcVaultNote'); if(n) n.remove(); }
  const items = [
    ...V.dirs.map((d, i) => ({ d, i, date: d.list.reduce((m, f) => (f.createdAt > m ? f.createdAt : m), '') })),
    ...V.files.map(x => ({ x, date: x.f.createdAt }))
  ].sort((a, b) => (a.date < b.date ? 1 : -1));
  let last = -1, html = '';
  for(const it of items){
    if(!V.search){ const [lab, rank] = hcBucket(it.date); if(rank !== last){ last = rank; html += `<div class="hc-grp">${HC_E(lab)}</div>`; } }
    if(it.d){
      const d = it.d, total = d.list.reduce((t, f) => t + f.size, 0);
      html += `<div class="hc-f" data-did="${it.i}"><div class="hc-dirth" onclick="hcOpenDir(${it.i})">${hcFolderSvg(HC_ST.colors[d.path])}</div>
        <div class="hc-in" onclick="hcOpenDir(${it.i})"><div class="hc-n">${HC_E(d.name)}</div><div class="hc-d">${d.list.length} élément${d.list.length > 1 ? 's' : ''} · ${HC_SIZE(total)}</div></div></div>`;
      continue;
    }
    const { f, label } = it.x;
    const k = T ? T.kind(f.name, f.mime) : 'file';
    const ext = (f.name.split('.').pop() || '').slice(0, 4).toUpperCase();
    const where = f.location === 'pc' ? (f.offline ? ' · <span class="off">Sur le PC, hors ligne</span>' : ' · Sur le PC')
      : f.moving ? ' · <span style="color:var(--accent)">Déplacement vers le PC...</span>'
      : f.toPc ? ' · <span style="color:var(--accent)">En ligne, ira sur le PC quand il sera rallumé</span>' : '';
    let badges = '';
    if(f.important){
      const n = (f.drive || []).length;
      badges += ` · <span class="hc-tag">🛡 Important${n ? ` · ${n} copie${n > 1 ? 's' : ''} Drive` : ''}</span>`;
      if(f.driveError) badges += ` · <span class="off" title="${HC_E(f.driveError)}">Drive : ${HC_E(f.driveError)}</span>`;
      if(f.pcCopy === 'done') badges += ' · copie PC ✓';
      else if(f.pcCopy === 'running') badges += ' · <span style="color:var(--accent)">copie PC en cours...</span>';
      else if(f.pcCopy === 'error') badges += ` · <span class="off" title="${HC_E(f.pcCopyError || '')}">PC : ${HC_E(f.pcCopyError || 'copie échouée')}</span>`;
    }
    if(f.encrypted) badges += ' · <span class="hc-tag">🔒 Chiffré</span>';
    const canMove = f.location !== 'pc' && HC_ST.usage && HC_ST.usage.pc && HC_ST.usage.pc.configured;
    const on = HC_ST.sel.has(f.id);
    const th = f.encrypted ? `<div class="hc-th" onclick="hcView('${HC_E(f.id)}')" style="font-size:1.3rem">🔒</div>`
      : `<div class="hc-th k-${k}" data-th="${HC_E(f.id)}" onclick="hcView('${HC_E(f.id)}')">${T ? T.icon(k, 20) : ''}<small>${HC_E(ext)}</small>${f.hasThumb ? `<img alt="" data-hcid="${HC_E(f.id)}" onload="this.parentNode.classList.add('has-img')">` : ''}</div>`;
    html += `<div class="hc-f${on ? ' on' : ''}" data-fid="${HC_E(f.id)}" data-flabel="${HC_E(label)}">
      <input type="checkbox" class="hc-ck" title="Sélectionner" ${on ? 'checked' : ''} onchange="hcToggle('${HC_E(f.id)}', this.checked)">
      ${th}
      <div class="hc-in" onclick="hcView('${HC_E(f.id)}')"><div class="hc-n">${HC_E(label)}</div><div class="hc-d">${HC_SIZE(f.size)} · ${HC_DATE(f.createdAt)}${where}${badges}${f.device ? ` · <span class="hc-dev">${HC_DEV_IC} ${HC_E(f.device)}</span>` : ''}</div></div>
      <div class="hc-a">
        <button class="${f.important ? 'imp' : ''}" title="${f.important ? 'Retirer « Important » (et les copies de sauvegarde)' : 'Marquer comme Important : copie sur ton PC et tes Google Drive'}" onclick="hcImportant('${HC_E(f.id)}')" ${f.location === 'pc' ? 'disabled' : ''}>${HC_SHIELD}</button>
        <button title="Télécharger" onclick="hcDownload('${HC_E(f.id)}')" ${f.offline ? 'disabled' : ''}>${HC_IC('download', 16)}</button>
        ${canMove ? `<button title="Déplacer sur mon PC (libère la place en ligne)" onclick="hcMove('${HC_E(f.id)}')" ${f.moving || f.toPc ? 'disabled' : ''}>${HC_PC}</button>` : ''}
        <button class="del" title="Mettre à la corbeille" onclick="hcDelete('${HC_E(f.id)}')">${HC_IC('trash', 16)}</button>
      </div></div>`;
  }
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
function hcVaultBtnRefresh(){ const b = document.getElementById('hcVaultBtn'); if(b) b.textContent = hcVaultOpen() ? '🔓 Coffre ouvert (verrouiller)' : '🔒 Coffre verrouillé'; }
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
  document.body.appendChild(box);
  box.style.left = Math.max(8, Math.min(x, window.innerWidth - box.offsetWidth - 8)) + 'px';
  box.style.top = Math.max(8, Math.min(y, window.innerHeight - box.offsetHeight - 8)) + 'px';
}
document.addEventListener('pointerdown', e => { if(!e.target.closest || !e.target.closest('#hcCtx')) hcCtxClose(); });
document.addEventListener('keydown', e => { if(e.key === 'Escape') hcCtxClose(); });
window.addEventListener('scroll', () => hcCtxClose(), true);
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
  return { svg: `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true" style="width:100%;height:64px;display:block"><path d="${area}" fill="color-mix(in srgb,var(--accent) 22%,transparent)"/><polyline points="${pts.join(' ')}" fill="none" stroke="var(--accent)" stroke-width="2" vector-effect="non-scaling-stroke"/><circle cx="${x(hist.length - 1).toFixed(1)}" cy="${y(last.used).toFixed(1)}" r="3.5" fill="var(--accent)"/></svg>`,
    text: `${hcDelta(last.used - weekAgo.used)} sur ${days} jour${days > 1 ? 's' : ''} · ${hist.length} relevés (du ${HC_DATE(hist[0].day)} au ${HC_DATE(last.day)})` };
}
window.hcStorage = async function(){
  hcStyle();
  hcSheet(`<div class="ag-empty">Chargement de l'état des stockages...</div>`, 'storage');
  let data;
  try { data = await hcApi('GET', '/storage'); }
  catch(e){
    hcSheet(`<div class="ag-hint" style="margin-top:0;color:var(--red)">${HC_E(e.status === 403 ? "Cette page est réservée au compte administrateur de Henzo Cloud (celui qui a été relié)." : e.message)}</div><button class="btn-secondary" onclick="hcOpenFiles()">← Mes fichiers</button>`, 'storage');
    return;
  }
  const cards = (data.sources || []).map(s => {
    let h = `<div class="hc-st"><div class="hc-store-h"><b>${HC_E(s.label)}</b>${s.email ? `<span class="ag-hint" style="margin:0">(${HC_E(s.email)})</span>` : ''}${s.kind === 'pc' ? `<span class="hc-chip${s.online ? '' : ' off'}"><span class="dot"></span>${s.online ? 'allumé' : 'éteint'}</span>` : ''}</div>`;
    if(s.error){ return h + `<div class="ag-hint" style="color:var(--red)">${HC_E(s.error)}</div></div>`; }
    if(s.total){
      const p = hcPct(s.used, s.total);
      h += `<div style="margin:8px 0 4px"><b>${HC_SIZE(s.used)}</b> utilisés sur ${HC_SIZE(s.total)} <span style="color:var(--muted)">${hcFmtPct(p)}</span></div>
        <div class="hc-bar"><i style="width:${p}%;${p >= 90 ? 'background:var(--red)' : p >= 75 ? 'background:#e0a43a' : ''}"></i></div>
        <div class="ag-hint" style="margin:4px 0 0">Libre : ${HC_SIZE(s.free)}${p >= 90 ? ' - presque plein !' : ''}</div>`;
    } else {
      h += `<div style="margin:8px 0 4px"><b>${HC_SIZE(s.used)}</b>${s.total === null && s.kind === 'drive' ? ' utilisés (espace illimité)' : ' utilisés'}</div>
        ${s.kind === 'drive' && s.free == null ? '' : `<div class="ag-hint" style="margin:0">${s.free == null ? "Place libre : inconnue (le PC ne l'a pas encore indiquée)" : 'Libre sur le disque : ' + HC_SIZE(s.free)}</div>`}`;
    }
    if(s.detailBytes) h += `<div class="ag-hint" style="margin:2px 0 0">dont ${HC_SIZE(s.detailBytes)} de ${HC_E(s.detailLabel)}</div>`;
    if(s.kind === 'drive' && s.trashBytes) h += `<div class="ag-hint" style="margin:2px 0 0">Corbeille Google Drive : ${HC_SIZE(s.trashBytes)}</div>`;
    if(s.kind === 'pc' && !s.online && s.lastSeen) h += `<div class="ag-hint" style="margin:2px 0 0">Vu pour la dernière fois le ${HC_E(new Date(s.lastSeen).toLocaleString('fr-FR'))}</div>`;
    const sp = hcSparkline(s.history);
    h += `<div style="margin-top:10px"><div class="ag-hint" style="margin:0 0 4px">Évolution (30 jours)</div>${sp.svg}<div class="ag-hint" style="margin:4px 0 0">${HC_E(sp.text)}</div></div></div>`;
    return h;
  }).join('');
  hcSheet(`<div class="ag-hint" style="margin-top:0">La place utilisée et libre de chaque endroit où sont rangés tes fichiers, et comment elle évolue (un relevé par jour).</div>${cards || '<div class="ag-empty">Aucun stockage à afficher.</div>'}
    <div class="hc-foot"><button class="btn-secondary" onclick="hcOpenFiles()">← Mes fichiers</button><button class="btn-secondary" onclick="hcStorage()">${HC_IC('refresh', 14)} Rafraîchir</button></div>`, 'storage');
};

// ---------- Aide intégrée ----------
window.hcHelp = function(){
  hcStyle();
  const D = (t, inner, open) => `<details class="hc-note"${open ? ' open' : ''}><summary><b>${t}</b></summary><div class="hc-help">${inner}</div></details>`;
  hcSheet(`<div class="ag-hint" style="margin-top:0">Henzo Cloud range tes fichiers à plusieurs endroits sûrs. Touche un titre pour lire l'explication.</div>
  ${D('Les catégories', `<ul><li><b>Tout :</b> tes fichiers normaux, du plus récent au plus ancien. Les dossiers s'ouvrent d'un clic, le bouton « ‹ Retour » ramène en arrière.</li><li><b>🛡 Protégés :</b> tes fichiers importants (RAW, presets, retouches).</li><li><b>🔒 Chiffrés :</b> tes fichiers secrets, lisibles par toi seul.</li><li><b>Photos, Vidéos, Musique, Documents, Presets et créations, Autres :</b> le reste, classé par type.</li></ul>`, true)}
  ${D('Envoyer un fichier ou un dossier', `<ul><li>« Envoyer des fichiers » ou « Envoyer un dossier » (ou glisse-les dans la zone en pointillés sur ordinateur).</li><li><b>Automatique</b> = en ligne d'abord, puis sur ton PC quand c'est plein. <b>Sur mon PC</b> = directement sur ton PC.</li><li>Les gros fichiers partent par morceaux : si la connexion coupe, touche « Réessayer », l'envoi reprend où il s'était arrêté.</li><li>Un simple texte (lien, code) s'envoie avec « Envoyer du texte » : il est rangé comme un fichier .txt.</li></ul>`)}
  ${D('🛡 Fichier important : ne jamais le perdre', `<ul><li>Coche « 🛡 Fichier important » avant d'envoyer, ou touche le bouclier d'un fichier.</li><li>Il est gardé <b>en ligne</b> sur une place réservée et n'est jamais déplacé tout seul.</li><li>Il est copié sur <b>ton PC</b> et sur <b>tes deux Google Drive</b>.</li><li>Si tu renvoies un fichier important du même nom, on te <b>demande avant de le remplacer</b> (l'ancien reste 30 jours à la corbeille).</li><li>En retirant la protection, on te demande si les copies doivent être supprimées aussi.</li></ul>`)}
  ${D('🔒 Fichier chiffré : que toi seul puisses le lire', `<ul><li>Coche « 🔒 Chiffrer avant l'envoi », ou appui long sur un fichier puis « Chiffrer ce fichier… ».</li><li>Le fichier est brouillé <b>dans ton navigateur</b> avec le mot de passe de ton coffre. Le site, Render, Cloudflare et Google ne voient que du contenu illisible, et le <b>nom</b> aussi est caché.</li><li>Pour voir les noms ou ouvrir un fichier chiffré, <b>ouvre le coffre</b> (bouton « 🔒 Coffre verrouillé ») et tape ton mot de passe.</li><li><b>Si tu oublies ce mot de passe, les fichiers chiffrés sont perdus pour toujours.</b> Personne ne peut le retrouver.</li><li>Pas de miniature ni d'aperçu rapide pour ces fichiers.</li><li>Pour remettre en clair : coffre ouvert, appui long puis « 🔓 Déchiffrer ».</li><li>Ce coffre est différent du coffre de mots de passe de la Super App.</li></ul>`)}
  ${D('Où sont mes fichiers ?', `<ul><li><b>En ligne (Cloudflare R2) :</b> accessible partout, espace limité (voir « État des stockages »).</li><li><b>Mon PC :</b> sans limite pratique, mais accessible seulement quand le PC est <b>allumé</b> avec le programme Henzo Cloud lancé.</li><li><b>Google Drive :</b> les copies de sauvegarde de tes fichiers importants.</li></ul><p class="ag-hint">Sous chaque fichier, la ligne grise indique où il est : « Sur le PC », « 2 copies Drive », « copie PC ✓ »…</p>`)}
  ${D('Appui long (ou clic droit)', `<ul><li><b>Sur un fichier :</b> Ouvrir, Télécharger, Renommer, Propriétés et note, Chiffrer, Important, Déplacer sur mon PC, Corbeille.</li><li><b>Sur un dossier :</b> Ouvrir, Renommer, Couleur (toutes les couleurs au choix), Propriétés, Corbeille.</li></ul>`)}
  ${D('Supprimer et récupérer un fichier', `<ul><li>La corbeille met le fichier de côté pendant <b>30 jours</b> : tu peux le restaurer depuis « Corbeille ».</li><li>Après 30 jours, ou avec « Vider la corbeille », il est supprimé pour de bon, copies Drive et PC comprises.</li></ul>`)}
  <div class="hc-foot"><button class="btn-secondary" onclick="hcOpenFiles()">← Mes fichiers</button></div>`, 'help');
};

window.hcTrash = async function(){
  hcStyle();
  if(HC_WIN.view !== 'trash' || !document.getElementById('hcSheet')) hcSheet(`<div class="ag-empty">Chargement de la corbeille...</div>`);
  try {
    const { files, days } = await hcApi('GET', '/trash');
    HC_ST.trash = files; HC_ST.days = days;
    const ids = new Set(files.map(f => f.id));
    [...HC_ST.tsel].forEach(id => { if(!ids.has(id)) HC_ST.tsel.delete(id); });
    hcRenderTrash();
  } catch(e){
    hcSheet(`<div class="ag-hint" style="color:var(--red)">${HC_E(e.message)}</div><button class="btn-secondary" onclick="hcOpenFiles()">← Mes fichiers</button>`);
  }
};
function hcRenderTrash(){
  const files = HC_ST.trash;
  const total = files.reduce((t, f) => t + f.size, 0);
  const n = HC_ST.tsel.size;
  const all = files.length && files.every(f => HC_ST.tsel.has(f.id));
  hcSheet(`
    <div class="ag-hint" style="margin-top:0">Les fichiers supprimés restent ici <b>${HC_ST.days} jours</b>, puis partent pour de bon. Ils prennent encore de la place tant qu'ils sont ici${total ? ` (${HC_SIZE(total)})` : ''}.</div>
    ${files.length ? `<div class="hc-selbar">
      <label><input type="checkbox" class="hc-ck" ${all ? 'checked' : ''} onchange="hcTSelAll(this.checked)"> ${n ? `${n} sélectionné${n > 1 ? 's' : ''}` : 'Tout sélectionner'}</label>
      <span class="sp"></span>
      ${n ? `<button onclick="hcBatchRestore()">${HC_IC('refresh', 14)} Restaurer</button>
        <button class="del" onclick="hcBatchKill()">${HC_IC('trash', 14)} Supprimer pour de bon</button>` : ''}
    </div>` : ''}
    <div class="hc-list">${files.length ? files.map(f => { const on = HC_ST.tsel.has(f.id); return `<div class="hc-f${on ? ' on' : ''}">
      <input type="checkbox" class="hc-ck" ${on ? 'checked' : ''} onchange="hcTToggle('${HC_E(f.id)}', this.checked)">
      <div class="hc-in"><div class="hc-n">${HC_E(f.name)}</div><div class="hc-d">${HC_SIZE(f.size)} · part pour de bon dans ${f.daysLeft} jour${f.daysLeft > 1 ? 's' : ''}${f.location === 'pc' ? ' · sur le PC' : ''}</div></div>
      <div class="hc-a">
        <button title="Restaurer" onclick="hcRestore('${HC_E(f.id)}')">${HC_IC('refresh', 16)}</button>
        <button class="del" title="Supprimer pour de bon" onclick="hcKill('${HC_E(f.id)}')">${HC_IC('trash', 16)}</button>
      </div></div>`; }).join('') : '<div class="ag-empty">La corbeille est vide.</div>'}</div>
    <div class="hc-foot">
      <button class="btn-secondary" onclick="hcOpenFiles()">← Mes fichiers</button>
      ${files.length ? `<button class="btn-secondary" style="color:var(--red)" onclick="hcEmptyTrash()">Vider la corbeille</button>` : ''}
    </div>`, 'trash');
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
const HC_PARALLEL = 3, HC_RETRIES = 5;
const hcSleep = ms => new Promise(r => setTimeout(r, ms));

function hcRenderUps(){
  const box = document.getElementById('hcUps'); if(!box) return;
  box.innerHTML = HC_ST.ups.map(u => `<div class="hc-up ${u.state}">
    <div>${HC_E(u.name)} <span style="color:var(--muted)">(${HC_SIZE(u.size)})</span></div>
    ${u.state === 'ok' ? '' : `<div class="bar"><i style="width:${u.pct}%"></i></div>`}
    <div class="m">${HC_E(u.msg)}</div>
    ${u.state === 'fail' ? `<div class="hc-a" style="margin-top:6px">
      ${u.file ? `<button onclick="hcRetry(${u.id})">${HC_IC('refresh', 14)} Réessayer</button>` : ''}
      <button onclick="hcForget(${u.id})">Retirer</button></div>` : ''}</div>`).join('');
}

// Réessayer un envoi raté : il reprend où il s'était arrêté (les morceaux déjà envoyés sont gardés).
window.hcRetry = function(id){
  const u = HC_ST.ups.find(x => x.id === id); if(!u || !u.file) return;
  u.state = ''; u.msg = 'En attente...';
  const t = document.getElementById('hcTarget'); if(t) u.target = t.value;
  hcRenderUps(); hcQueue();
};
window.hcForget = function(id){ HC_ST.ups = HC_ST.ups.filter(x => x.id !== id); hcRenderUps(); };
let hcUpId = 0;

function hcAddFiles(list, onDone, opts){
  opts = opts || {};
  const target = document.getElementById('hcTarget')?.value || 'auto';
  for(const file of list) HC_ST.ups.unshift({ id: ++hcUpId, file, name: file.name, size: file.size, pct: 0, msg: 'En attente...', state: '', target, important: opts.important ?? !!document.getElementById('hcImportant')?.checked, encrypted: opts.encrypted ?? !!document.getElementById('hcEncrypt')?.checked, onDone });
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
  if(t && b) b.disabled = !t.value.trim();
};
window.hcNotePaste = async function(){
  const t = document.getElementById('hcNoteText'); if(!t) return;
  try {
    const x = await navigator.clipboard.readText();
    if(x){ t.value += (t.value && !t.value.endsWith('\n') ? '\n' : '') + x; hcNoteSync(); }
  } catch(e){ const m = document.getElementById('hcNoteMsg'); if(m) m.textContent = 'Ton navigateur refuse de lire le presse-papiers : colle avec appui long (ou Ctrl+V) dans la zone.'; }
};
window.hcSendNote = function(){
  const t = document.getElementById('hcNoteText'), ti = document.getElementById('hcNoteTitle'), m = document.getElementById('hcNoteMsg');
  if(!t || !t.value.trim()) return;
  const title = (ti.value || '').replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim();
  const file = new File([t.value], `${title || 'Texte du ' + hcStamp()}.txt`, { type: 'text/plain', lastModified: Date.now() });
  m.textContent = 'Envoi...';
  hcAddFiles([file], ok => {
    const t2 = document.getElementById('hcNoteText'), m2 = document.getElementById('hcNoteMsg');
    if(!t2) return; // fenêtre fermée entre-temps
    if(ok){ t2.value = ''; document.getElementById('hcNoteTitle').value = ''; hcNoteSave(); m2.textContent = 'Texte enregistré dans la liste. Touche-le pour le copier.'; hcNoteSync(); }
    else m2.textContent = "L'envoi a échoué (voir plus haut). Ton texte est gardé : réessaie.";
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
const hcDropOpen = () => document.getElementById('hcUps') && document.getElementById('hcSheet');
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
  if(list.length) hcAddFiles(list);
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

function hcPut(url, blob, onProgress){
  return new Promise((resolve, reject) => {
    const x = new XMLHttpRequest();
    x.open('PUT', url);
    x.upload.onprogress = e => onProgress(e.loaded);
    x.onload = () => (x.status >= 200 && x.status < 300 ? resolve() : reject(new Error('Refus du stockage (' + x.status + ')')));
    x.onerror = () => reject(new Error('Connexion perdue'));
    x.send(blob);
  });
}

async function hcUploadOne(u){
  let file = u.file;
  const set = (pct, msg) => { if(pct != null) u.pct = pct; if(msg != null) u.msg = msg; hcRenderUps(); };
  // Même "empreinte" que le site Henzo Cloud : un envoi coupé reprend, même commencé sur le site.
  const baseFp = `${file.name}|${file.size}|${file.lastModified}`;
  let fingerprint = baseFp, uploadName = null, encMeta = null, encKey = null;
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
    const done = new Set(init.doneParts);
    const sizeOf = n => Math.min(partSize, file.size - (n - 1) * partSize);
    const live = new Map();
    let finished = [...done].reduce((s, n) => s + sizeOf(n), 0);
    const refresh = () => {
      const cur = [...live.values()].reduce((s, v) => s + v, 0);
      const pct = file.size ? Math.min(100, ((finished + cur) / file.size) * 100) : 100;
      set(pct, (init.resumed ? 'Reprise... ' : '') + Math.floor(pct) + ' %');
    };
    refresh();
    const todo = [];
    for(let n = 1; n <= totalParts; n++) if(!done.has(n)) todo.push(n);
    const worker = async () => {
      while(todo.length){
        const n = todo.shift();
        const blob = await file.slice((n - 1) * partSize, (n - 1) * partSize + sizeOf(n));
        for(let attempt = 1; ; attempt++){
          try {
            const { urls } = await hcApi('POST', `/uploads/${fileId}/parts`, { partNumbers: [n] });
            await hcPut(urls[n], blob, loaded => { live.set(n, loaded); refresh(); });
            break;
          } catch(err){
            live.delete(n);
            if(attempt >= HC_RETRIES) throw err;
            set(null, `Problème de connexion, nouvel essai (${attempt}/${HC_RETRIES - 1})...`);
            await hcSleep(1000 * 2 ** attempt);
          }
        }
        live.delete(n); finished += sizeOf(n); refresh();
      }
    };
    await Promise.all(Array.from({ length: Math.min(HC_PARALLEL, todo.length) }, worker));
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
window.HC = { api: hcApi, url: hcUrl, connect: hcConnect, open: hcOpen };
})();
