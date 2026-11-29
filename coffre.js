// ============================================================
// COFFRE.JS - Coffre-fort de mots de passe (chiffré sur l'appareil)
//
// SÉCURITÉ (en bref)
// - Mot de passe maître -> PBKDF2-SHA256 (600 000 tours) -> clé qui emballe la "clé du coffre".
// - Clé du coffre : AES-256-GCM aléatoire. Tout le contenu du coffre est chiffré avec elle,
//   dans le navigateur, AVANT d'être envoyé à Supabase (table "coffre", voir supabase/coffre.sql).
//   Supabase ne voit que du texte illisible. Le mot de passe maître ne quitte jamais l'appareil.
// - Mot de passe maître perdu = coffre irrécupérable (voulu : personne ne peut l'ouvrir à ta place).
// - Déverrouillage rapide (facultatif) : PIN (5 essais puis effacé) ou empreinte / Face ID (WebAuthn + PRF,
//   la clé n'existe que si le capteur de l'appareil la libère).
// - Générateur : crypto.getRandomValues, tirage sans biais.
// - Verrouillage auto (inactivité, changement d'onglet), presse-papiers effacé après un délai,
//   mots de passe masqués par défaut, corbeille 30 jours, historique des anciennes valeurs.
// - Audit : faibles, réutilisés, anciens, piratés (Have I Been Pwned : seuls 5 caractères
//   d'une empreinte SHA-1 sont envoyés, jamais le mot de passe).
// - Codes 2FA (TOTP), import CSV (Chrome, Bitwarden, 1Password...), sauvegarde chiffrée, export CSV.
// ============================================================
(function(){
if(typeof sb === 'undefined') return;

// ---------- Petits outils ----------
const te = new TextEncoder(), td = new TextDecoder();
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const $ = (s, r) => (r || document).querySelector(s);
const toast = (m, t) => { try { if(typeof agToast === 'function') agToast(m, t); else alert(m); } catch(e){} };
const rnd = n => crypto.getRandomValues(new Uint8Array(n));
const b64 = u8 => { let s = ''; for(let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const lsGet = k => { try { return localStorage.getItem(k); } catch(e){ return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch(e){} };
const lsDel = k => { try { localStorage.removeItem(k); } catch(e){} };
const lsJson = k => { try { return JSON.parse(lsGet(k) || 'null'); } catch(e){ return null; } };
const newId = () => (crypto.randomUUID ? crypto.randomUUID() : b64(rnd(16)).replace(/[^A-Za-z0-9]/g, 'x'));
const now = () => Date.now();
const DAY = 86400000;
const fmtDate = t => t ? new Date(t).toLocaleDateString('fr-FR') : '';
const safeUrl = u => /^https?:\/\//i.test(String(u || '').trim()) ? String(u).trim() : '';
const KDF_ITER = 600000;

// ---------- Chiffrement ----------
async function kdf(secret, salt, iter){
  const base = await crypto.subtle.importKey('raw', te.encode(secret), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
async function aesEnc(key, u8){
  const iv = rnd(12);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, u8));
  const out = new Uint8Array(12 + ct.length); out.set(iv); out.set(ct, 12);
  return b64(out);
}
async function aesDec(key, s){
  const u = unb64(s);
  return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: u.subarray(0, 12) }, key, u.subarray(12)));
}
const vkNew = () => crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
const vkImport = raw => crypto.subtle.importKey('raw', raw, { name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
const vkRaw = async k => new Uint8Array(await crypto.subtle.exportKey('raw', k));
const encJson = (key, o) => aesEnc(key, te.encode(JSON.stringify(o)));
const decJson = async (key, s) => JSON.parse(td.decode(await aesDec(key, s)));

// ---------- Générateur ----------
function randInt(n){
  const max = Math.floor(0x100000000 / n) * n, a = new Uint32Array(1);
  do { crypto.getRandomValues(a); } while(a[0] >= max);
  return a[0] % n;
}
const shuffle = a => { for(let i = a.length - 1; i > 0; i--){ const j = randInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const AMB = 'Il1O0o';
function genPools(o){
  const f = s => o.amb ? [...s].filter(c => !AMB.includes(c)).join('') : s, p = [];
  if(o.lower) p.push([f('abcdefghijklmnopqrstuvwxyz'), 1]);
  if(o.upper) p.push([f('ABCDEFGHIJKLMNOPQRSTUVWXYZ'), 1]);
  if(o.digits) p.push([f('0123456789'), Math.max(1, o.minD | 0)]);
  if(o.sym) p.push(['!@#$%&*?-_=+:;.,/()[]{}', Math.max(1, o.minS | 0)]);
  return p;
}
function genPass(o){
  if(o.mode === 'say'){
    const C = 'bdfgjklmnprstvz', Vw = 'aeiou';
    const n = Math.max(3, Math.round(o.len / 2.4)), syl = [];
    for(let i = 0; i < n; i++) syl.push(C[randInt(C.length)] + Vw[randInt(5)]);
    const words = []; for(let i = 0; i < syl.length; i += 3) words.push(syl.slice(i, i + 3).join(''));
    let bits = n * Math.log2(C.length * 5);
    if(o.upper){ const k = randInt(words.length); words[k] = words[k][0].toUpperCase() + words[k].slice(1); bits += Math.log2(words.length); }
    let pw = words.join('-');
    if(o.digits){ pw += String(randInt(100)).padStart(2, '0'); bits += Math.log2(100); }
    if(o.sym){ const S = '!?#$%&*'; pw += S[randInt(S.length)]; bits += Math.log2(S.length); }
    return { pw, bits };
  }
  const pools = genPools(o);
  if(!pools.length) throw new Error('Active au moins un type de caractères.');
  const need = pools.reduce((a, p) => a + p[1], 0);
  const len = Math.max(o.len | 0, need), all = pools.map(p => p[0]).join('');
  const out = [];
  pools.forEach(p => { for(let i = 0; i < p[1]; i++) out.push(p[0][randInt(p[0].length)]); });
  while(out.length < len) out.push(all[randInt(all.length)]);
  return { pw: shuffle(out).join(''), bits: len * Math.log2(all.length) };
}
const COMMON = ['password', 'motdepasse', 'azerty', 'qwerty', '123456', '000000', 'admin', 'welcome', 'bonjour', 'iloveyou', 'abc123', 'football', 'letmein', 'soleil', 'doudou'];
function estimate(p){
  if(!p) return { bits: 0, label: '', col: 'var(--muted)' };
  let pool = 0;
  if(/[a-z]/.test(p)) pool += 26; if(/[A-Z]/.test(p)) pool += 26; if(/\d/.test(p)) pool += 10; if(/[^A-Za-z0-9]/.test(p)) pool += 32;
  const uniq = new Set(p).size;
  let bits = Math.log2(pool || 1) * (uniq + (p.length - uniq) * 0.25);
  if(/(.)\1\1/.test(p) || /(0123|1234|2345|3456|4567|5678|6789|abcd|bcde|cdef|qwer|azer)/i.test(p)) bits *= 0.7;
  const low = p.toLowerCase();
  if(COMMON.some(w => low.includes(w)) && p.length < 16) bits = Math.min(bits, 25);
  return bitsLabel(bits);
}
function bitsLabel(bits){
  const b = Math.round(bits);
  if(b < 40) return { bits: b, label: 'Faible', col: 'var(--red)' };
  if(b < 60) return { bits: b, label: 'Moyen', col: '#e0a43a' };
  if(b < 80) return { bits: b, label: 'Bon', col: 'var(--green)' };
  return { bits: b, label: 'Excellent', col: 'var(--green)' };
}
const meter = bits => {
  const e = bitsLabel(bits), n = bits < 40 ? 1 : bits < 60 ? 2 : bits < 80 ? 3 : 4;
  return `<div class="cf-meter">${[1, 2, 3, 4].map(k => `<i style="${k <= n ? 'background:' + e.col : ''}"></i>`).join('')}</div><div class="cf-meter-l" style="color:${e.col}">${e.label}<small>≈ ${e.bits} bits</small></div>`;
};

const GEN_DEF = { mode: 'rand', len: 20, lower: true, upper: true, digits: true, sym: true, amb: true, minD: 1, minS: 1 };
const PRESETS = [
  { n: 'Standard', o: { mode: 'rand', len: 20, lower: true, upper: true, digits: true, sym: true, amb: true, minD: 2, minS: 2 } },
  { n: 'Banque', o: { mode: 'rand', len: 28, lower: true, upper: true, digits: true, sym: true, amb: true, minD: 3, minS: 3 } },
  { n: 'Site strict (sans symbole)', o: { mode: 'rand', len: 16, lower: true, upper: true, digits: true, sym: false, amb: true, minD: 2, minS: 1 } },
  { n: 'Code PIN 6 chiffres', o: { mode: 'rand', len: 6, lower: false, upper: false, digits: true, sym: false, amb: false, minD: 1, minS: 1 } },
  { n: 'Wi-Fi facile à taper', o: { mode: 'say', len: 18, lower: true, upper: true, digits: true, sym: false, amb: true, minD: 1, minS: 1 } }
];

// ---------- 2FA (TOTP) ----------
function b32dec(s){
  s = s.replace(/[\s=-]/g, '').toUpperCase();
  const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'; let bits = '';
  for(const c of s){ const i = A.indexOf(c); if(i < 0) throw new Error('clé 2FA invalide'); bits += i.toString(2).padStart(5, '0'); }
  const out = []; for(let i = 0; i + 8 <= bits.length; i += 8) out.push(parseInt(bits.slice(i, i + 8), 2));
  return new Uint8Array(out);
}
function totpParse(v){
  v = String(v || '').trim();
  const o = { secret: v, digits: 6, period: 30, algo: 'SHA-1' };
  if(/^otpauth:/i.test(v)){
    const u = new URL(v), g = k => u.searchParams.get(k);
    o.secret = g('secret') || '';
    o.digits = Math.min(8, Math.max(6, parseInt(g('digits'), 10) || 6));
    o.period = Math.max(10, parseInt(g('period'), 10) || 30);
    const a = (g('algorithm') || 'SHA1').toUpperCase().replace('-', '');
    o.algo = a === 'SHA256' ? 'SHA-256' : a === 'SHA512' ? 'SHA-512' : 'SHA-1';
  }
  return o;
}
async function totpCode(v){
  const o = totpParse(v);
  const key = await crypto.subtle.importKey('raw', b32dec(o.secret), { name: 'HMAC', hash: o.algo }, false, ['sign']);
  const ctr = Math.floor(Date.now() / 1000 / o.period), buf = new ArrayBuffer(8), dv = new DataView(buf);
  dv.setUint32(0, Math.floor(ctr / 4294967296)); dv.setUint32(4, ctr >>> 0);
  const h = new Uint8Array(await crypto.subtle.sign('HMAC', key, buf)), off = h[h.length - 1] & 15;
  const n = (((h[off] & 0x7f) << 24) | (h[off + 1] << 16) | (h[off + 2] << 8) | h[off + 3]) % Math.pow(10, o.digits);
  return { code: String(n).padStart(o.digits, '0'), left: o.period - (Math.floor(Date.now() / 1000) % o.period), period: o.period };
}

// ---------- Types d'éléments ----------
const TYPES = {
  login: { l: 'Connexion', f: [['name', 'Nom / site', 'text'], ['url', 'Adresse (URL)', 'url'], ['user', 'Identifiant / e-mail', 'text'], ['pass', 'Mot de passe', 'secret'], ['totp', 'Clé 2FA (code ou lien otpauth)', 'secret'], ['notes', 'Notes', 'area']] },
  card: { l: 'Carte bancaire', f: [['name', 'Nom de la carte', 'text'], ['holder', 'Titulaire', 'text'], ['number', 'Numéro', 'secret'], ['exp', 'Expiration (MM/AA)', 'text'], ['cvv', 'Code CVV', 'secret'], ['pin', 'Code PIN', 'secret'], ['notes', 'Notes', 'area']] },
  note: { l: 'Note sécurisée', f: [['name', 'Titre', 'text'], ['notes', 'Contenu', 'area']] },
  identity: { l: 'Identité', f: [['name', 'Nom de la fiche', 'text'], ['fullname', 'Nom complet', 'text'], ['email', 'E-mail', 'text'], ['phone', 'Téléphone', 'text'], ['address', 'Adresse', 'area'], ['idnum', 'N° de pièce / sécu', 'secret'], ['notes', 'Notes', 'area']] }
};
const FILTERS = [['all', 'Tous'], ['fav', 'Favoris'], ['login', 'Connexions'], ['card', 'Cartes'], ['note', 'Notes'], ['identity', 'Identités'], ['trash', 'Corbeille']];

// ---------- État ----------
const S = { open: false, stage: 'loading', view: 'list', filter: 'all', q: '', id: null, edit: null, show: {}, gen: Object.assign({}, GEN_DEF), genOut: null, msg: '', sync: '' };
let V = null;            // coffre ouvert : { uid, vk, data, rec, cv, onCloud, pwned }
let ctx = { uid: null, rec: null, onCloud: false, offline: false };
let idleT = null, hideT = null, tickT = null, clipT = null, failN = 0, failUntil = 0;
const items = () => (V ? V.data.items.filter(i => !i.gone) : []);
const live = () => items().filter(i => !i.del);
const getItem = id => items().find(i => i.id === id);
const st = () => V.data.settings;

// ---------- Cloud + cache local ----------
async function getUid(){
  try { const r = await sb.auth.getSession(); return r && r.data && r.data.session ? r.data.session.user.id : null; } catch(e){ return null; }
}
const missingTable = e => e && /coffre/i.test(e.message || '') && /(not find|does not exist|schema cache|relation)/i.test(e.message || '');
async function loadRecord(){
  ctx.uid = await getUid();
  if(!ctx.uid) return 'login';
  const cache = lsJson('cf_rec_' + ctx.uid);
  try {
    const { data, error } = await sb.from('coffre').select('*').maybeSingle();
    if(error){ if(missingTable(error) || error.code === '42P01' || error.code === 'PGRST205') return 'nosql'; throw error; }
    ctx.offline = false;
    if(data){ ctx.rec = data; ctx.onCloud = true; lsSet('cf_remote_' + ctx.uid, JSON.stringify(data)); return 'locked'; }
    if(cache && lsGet('cf_dirty_' + ctx.uid)){ ctx.rec = cache; ctx.onCloud = false; return 'locked'; }
    ctx.rec = null; ctx.onCloud = false; return 'setup';
  } catch(e){
    ctx.offline = true;
    const rem = lsJson('cf_remote_' + ctx.uid) || cache;
    if(rem){ ctx.rec = cache && lsGet('cf_dirty_' + ctx.uid) ? cache : rem; ctx.onCloud = true; return 'locked'; }
    ctx.rec = null; return 'offline';
  }
}
function mergeData(a, b){
  const m = new Map();
  [].concat(a.items || [], b.items || []).forEach(i => { const o = m.get(i.id); if(!o || (i.up || 0) > (o.up || 0)) m.set(i.id, i); });
  return Object.assign({}, a, { items: [...m.values()], keys: a.keys || b.keys });
}
async function mergeRemote(){
  const { data, error } = await sb.from('coffre').select('*').maybeSingle();
  if(error || !data) throw error || new Error('coffre introuvable');
  let rem;
  try { rem = await decJson(V.vk, data.blob); } catch(e){ throw new Error('Le coffre a changé sur un autre appareil (mot de passe maître différent). Reconnecte-toi.'); }
  V.data = mergeData(V.data, rem);
  V.cv = data.version;
  if(!V.masterChanging){ V.rec.kdf_salt = data.kdf_salt; V.rec.kdf_iter = data.kdf_iter; V.rec.wrapped_vk = data.wrapped_vk; }
}
function persist(){
  V.chain = (V.chain || Promise.resolve()).then(() => doPersist(0)).catch(e => { S.sync = 'err'; throw e; });
  return V.chain;
}
async function doPersist(n){
  const blob = await encJson(V.vk, V.data);
  const rec = Object.assign({}, V.rec, { blob, version: (V.cv || 0) + 1 });
  V.rec = rec;
  lsSet('cf_rec_' + V.uid, JSON.stringify(rec)); lsSet('cf_dirty_' + V.uid, '1');
  const row = { kdf_salt: rec.kdf_salt, kdf_iter: rec.kdf_iter, wrapped_vk: rec.wrapped_vk, blob, version: rec.version, updated_at: new Date().toISOString() };
  try {
    if(!V.onCloud){
      const { error } = await sb.from('coffre').insert(Object.assign({ user_id: V.uid }, row));
      if(error) throw error;
    } else {
      const { data, error } = await sb.from('coffre').update(row).eq('user_id', V.uid).eq('version', V.cv || 0).select('version');
      if(error) throw error;
      if(!data || !data.length){
        if(n >= 2) throw new Error('Conflit de synchronisation, réessaie.');
        await mergeRemote(); return doPersist(n + 1);
      }
    }
    V.cv = rec.version; V.onCloud = true; lsDel('cf_dirty_' + V.uid); lsSet('cf_remote_' + V.uid, JSON.stringify(rec)); S.sync = 'ok';
  } catch(e){
    if(e && /Conflit|autre appareil/.test(e.message || '')) throw e;
    S.sync = 'off'; toast('Hors ligne : enregistré sur l\'appareil, synchronisé dès le retour d\'internet.');
  }
  renderBar();
}
window.addEventListener('online', () => { if(V && lsGet('cf_dirty_' + V.uid)) persist().catch(() => {}); });

// ---------- Ouvrir / verrouiller ----------
async function newVault(master){
  const salt = rnd(16), kek = await kdf(master, salt, KDF_ITER), vk = await vkNew();
  const data = { v: 1, items: [], settings: { autolock: 2, clip: 30, old: 12, snooze: 0, presets: [], gen: Object.assign({}, GEN_DEF) } };
  const rec = { kdf_salt: b64(salt), kdf_iter: KDF_ITER, wrapped_vk: await aesEnc(kek, await vkRaw(vk)), blob: await encJson(vk, data), version: 0 };
  V = { uid: ctx.uid, vk, data, rec, cv: 0, onCloud: false, pwned: {} };
  await persist();
}
async function unlockWith(vk, rec){
  const data = await decJson(vk, rec.blob);
  data.items = data.items || []; data.settings = Object.assign({ autolock: 2, clip: 30, old: 12, snooze: 0, presets: [], gen: Object.assign({}, GEN_DEF) }, data.settings || {});
  V = { uid: ctx.uid, vk, data, rec, cv: rec.version || 0, onCloud: ctx.onCloud, pwned: {} };
  // Modifs faites hors ligne : on fusionne avec la version du cloud
  const local = lsJson('cf_rec_' + V.uid);
  if(local && lsGet('cf_dirty_' + V.uid) && local.blob !== rec.blob){
    try { V.data = mergeData(V.data, await decJson(vk, local.blob)); } catch(e){}
    persist().catch(() => {});
  }
  // Ménage : corbeille > 30 jours -> effacée ; pierres tombales > 90 jours -> purgées
  const t = now(); let ch = false;
  V.data.items = V.data.items.filter(i => { if(i.gone && t - i.up > 90 * DAY){ ch = true; return false; } return true; }).map(i => { if(i.del && !i.gone && t - i.del > 30 * DAY){ ch = true; return { id: i.id, gone: true, up: t }; } return i; });
  if(ch) persist().catch(() => {});
  S.gen = Object.assign({}, GEN_DEF, V.data.settings.gen || {});
  S.stage = 'open'; S.view = 'list'; S.filter = 'all'; S.q = ''; S.id = null; S.edit = null; S.show = {}; S.msg = '';
  startTimers(); render(); shareBadge();
}
async function unlockMaster(pw){
  if(now() < failUntil) throw new Error('Trop d\'essais. Attends ' + Math.ceil((failUntil - now()) / 1000) + ' s.');
  const rec = ctx.rec;
  try {
    const kek = await kdf(pw, unb64(rec.kdf_salt), rec.kdf_iter);
    const raw = await aesDec(kek, rec.wrapped_vk);
    failN = 0; await unlockWith(await vkImport(raw), rec);
  } catch(e){
    failN++; if(failN >= 3) failUntil = now() + Math.min(60, Math.pow(2, failN - 2)) * 1000;
    throw new Error('Mot de passe maître incorrect.');
  }
}
async function verifyMaster(pw){
  try { const kek = await kdf(pw, unb64(V.rec.kdf_salt), V.rec.kdf_iter); await aesDec(kek, V.rec.wrapped_vk); return true; } catch(e){ return false; }
}
function lock(msg){
  V = null; S.id = null; S.edit = null; S.show = {}; S.genOut = null; S.q = '';
  clearInterval(tickT); clearTimeout(idleT); clearTimeout(hideT);
  document.querySelectorAll('.cf-modal').forEach(m => m.remove());
  if(S.open){ S.stage = 'loading'; S.msg = msg || ''; render(); loadRecord().then(r => { S.stage = r; render(); }); }
}
function startTimers(){
  clearInterval(tickT); tickT = setInterval(tick, 1000); bump();
}
function bump(){
  clearTimeout(idleT);
  const m = V && V.data.settings.autolock;
  if(V && m > 0) idleT = setTimeout(() => { lock('Verrouillé après ' + m + ' min d\'inactivité.'); }, m * 60000);
}
document.addEventListener('visibilitychange', () => {
  clearTimeout(hideT);
  if(document.hidden && V) hideT = setTimeout(() => lock('Verrouillé : tu as quitté l\'app.'), 30000);
});
try { sb.auth.onAuthStateChange((ev) => { if(ev === 'SIGNED_OUT'){ if(ctx.uid){ lsDel('cf_q_' + ctx.uid); } lock(); } }); } catch(e){}

// ---------- Déverrouillage rapide (PIN / biométrie) ----------
const qGet = () => lsJson('cf_q_' + ctx.uid) || {};
const qSet = q => lsSet('cf_q_' + ctx.uid, JSON.stringify(q));
async function pinEnable(pin){
  const salt = rnd(16), kek = await kdf(pin, salt, 300000), q = qGet();
  q.pin = { salt: b64(salt), wrapped: await aesEnc(kek, await vkRaw(V.vk)), fails: 0 }; qSet(q);
}
async function pinUnlock(pin){
  const q = qGet(); if(!q.pin) throw new Error('PIN non configuré.');
  try {
    const kek = await kdf(pin, unb64(q.pin.salt), 300000);
    const vk = await vkImport(await aesDec(kek, q.pin.wrapped));
    q.pin.fails = 0; qSet(q); await unlockWith(vk, ctx.rec);
  } catch(e){
    q.pin.fails = (q.pin.fails || 0) + 1;
    if(q.pin.fails >= 5){ delete q.pin; qSet(q); throw new Error('5 erreurs : le PIN est désactivé. Utilise ton mot de passe maître.'); }
    qSet(q); throw new Error('PIN incorrect (' + (5 - q.pin.fails) + ' essai(s) restant(s)).');
  }
}
const bioOK = () => !!(window.PublicKeyCredential && navigator.credentials && navigator.credentials.create);
async function bioPrf(credId, salt){
  const a = await navigator.credentials.get({ publicKey: { challenge: rnd(32), rpId: location.hostname, allowCredentials: [{ type: 'public-key', id: credId }], userVerification: 'required', extensions: { prf: { eval: { first: salt } } } } });
  const r = a.getClientExtensionResults().prf; const out = r && r.results && r.results.first;
  if(!out) throw new Error('Cet appareil ne fournit pas de clé biométrique.');
  return crypto.subtle.importKey('raw', await crypto.subtle.digest('SHA-256', out), { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
}
async function bioEnable(){
  if(!bioOK()) throw new Error('Empreinte / Face ID non disponible ici.');
  const salt = rnd(32);
  const cred = await navigator.credentials.create({ publicKey: {
    rp: { name: 'Henzo Coffre', id: location.hostname }, user: { id: rnd(16), name: 'coffre', displayName: 'Coffre Henzo' }, challenge: rnd(32),
    pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
    authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' },
    extensions: { prf: { eval: { first: salt } } } } });
  const ext = cred.getClientExtensionResults();
  if(!ext.prf || !ext.prf.enabled) throw new Error('Ton appareil ou navigateur ne gère pas la clé biométrique sécurisée (PRF). Utilise le PIN.');
  const kek = await bioPrf(cred.rawId, salt), q = qGet();
  q.bio = { cred: b64(new Uint8Array(cred.rawId)), salt: b64(salt), wrapped: await aesEnc(kek, await vkRaw(V.vk)) }; qSet(q);
}
async function bioUnlock(){
  const q = qGet(); if(!q.bio) throw new Error('Biométrie non configurée.');
  const kek = await bioPrf(unb64(q.bio.cred), unb64(q.bio.salt));
  await unlockWith(await vkImport(await aesDec(kek, q.bio.wrapped)), ctx.rec);
}

// ---------- Presse-papiers ----------
async function copy(text, what){
  try { await navigator.clipboard.writeText(text); }
  catch(e){ const t = document.createElement('textarea'); t.value = text; document.body.appendChild(t); t.select(); try { document.execCommand('copy'); } catch(_){} t.remove(); }
  const s = st().clip;
  toast((what || 'Copié') + (s ? ' · effacé dans ' + s + ' s' : ''));
  clearTimeout(clipT);
  if(s) clipT = setTimeout(() => { try { navigator.clipboard.writeText(''); } catch(e){} }, s * 1000);
}

// ---------- Audit ----------
// Rappel des vieux mots de passe : au bout de combien de mois un mot de passe est jugé « ancien » (0 = jamais)
const OLD_CHOICES = [[6, '6 mois'], [12, '1 an'], [24, '2 ans'], [0, 'Jamais']];
const oldMonths = () => { const m = V && V.data.settings.old; return m === 0 ? 0 : (+m > 0 ? +m : 12); };
const oldLabel = () => (OLD_CHOICES.find(c => c[0] === oldMonths()) || [0, oldMonths() + ' mois'])[1];
const pwAge = i => now() - (i.pt || i.cr || i.up);
const isOld = i => oldMonths() > 0 && i.type === 'login' && !!i.pass && pwAge(i) > oldMonths() * 30.4375 * DAY;
const ageText = i => { const m = Math.floor(pwAge(i) / (30.4375 * DAY)); return m < 1 ? 'moins d\'un mois' : m < 24 ? m + ' mois' : Math.floor(m / 12) + ' ans'; };
function audit(){
  const L = live().filter(i => i.type === 'login' && i.pass);
  const byPass = {}; L.forEach(i => { (byPass[i.pass] = byPass[i.pass] || []).push(i); });
  const reused = L.filter(i => byPass[i.pass].length > 1);
  const weak = L.filter(i => estimate(i.pass).bits < 45);
  const old = L.filter(isOld);
  const pwned = L.filter(i => V.pwned[i.id] > 0);
  let pen = 0; L.forEach(i => { pen += Math.max(V.pwned[i.id] > 0 ? 1 : 0, byPass[i.pass].length > 1 ? 0.8 : 0, estimate(i.pass).bits < 45 ? 0.7 : 0, isOld(i) ? 0.3 : 0); });
  const score = L.length ? Math.max(0, Math.round(100 * (1 - pen / L.length))) : 100;
  return { L, reused, weak, old, pwned, score, byPass };
}
async function sha1hex(s){ return [...new Uint8Array(await crypto.subtle.digest('SHA-1', te.encode(s)))].map(b => b.toString(16).padStart(2, '0')).join('').toUpperCase(); }
async function checkPwned(){
  const L = live().filter(i => i.type === 'login' && i.pass), cache = {};
  let done = 0;
  const bar = $('#cfPwnProg');
  for(const it of L){
    if(!V) return;
    if(!(it.pass in cache)){
      const h = await sha1hex(it.pass);
      const r = await fetch('https://api.pwnedpasswords.com/range/' + h.slice(0, 5), { headers: { 'Add-Padding': 'true' } });
      if(!r.ok) throw new Error('Service indisponible');
      const t = await r.text(), suf = h.slice(5); let n = 0;
      t.split('\n').forEach(l => { const p = l.trim().split(':'); if(p[0] === suf) n = parseInt(p[1], 10) || 0; });
      cache[it.pass] = n;
    }
    V.pwned[it.id] = cache[it.pass]; done++;
    if(bar) bar.textContent = 'Vérification ' + done + ' / ' + L.length + '…';
  }
  V.pwnedDone = now();
}

// ---------- CSV / sauvegarde ----------
function csvParse(t){
  t = t.replace(/^﻿/, '');
  const first = t.split(/\r?\n/)[0] || '', d = (first.match(/;/g) || []).length > (first.match(/,/g) || []).length ? ';' : ',';
  const rows = []; let r = [], f = '', q = false;
  for(let i = 0; i < t.length; i++){
    const c = t[i];
    if(q){ if(c === '"'){ if(t[i + 1] === '"'){ f += '"'; i++; } else q = false; } else f += c; }
    else if(c === '"') q = true;
    else if(c === d){ r.push(f); f = ''; }
    else if(c === '\n' || c === '\r'){ if(c === '\r' && t[i + 1] === '\n') i++; r.push(f); f = ''; if(r.length > 1 || r[0] !== '') rows.push(r); r = []; }
    else f += c;
  }
  if(f !== '' || r.length){ r.push(f); rows.push(r); }
  return rows;
}
const csvCell = v => { v = String(v == null ? '' : v); return /[",\n\r;]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
function importCsv(text){
  const rows = csvParse(text); if(rows.length < 2) throw new Error('Fichier vide ou illisible.');
  const head = rows[0].map(h => h.trim().toLowerCase());
  const col = (...names) => { for(const n of names){ const i = head.indexOf(n); if(i >= 0) return i; } return -1; };
  const c = { name: col('name', 'title', 'nom', 'titre'), url: col('url', 'login_uri', 'website', 'web site', 'site', 'adresse'), user: col('username', 'login_username', 'user', 'login', 'identifiant', 'email'), pass: col('password', 'login_password', 'mot de passe', 'motdepasse'), notes: col('note', 'notes', 'extra', 'comments'), totp: col('totp', 'login_totp', 'otpauth', 'one-time password'), type: col('type') };
  if(c.pass < 0 && c.notes < 0) throw new Error('Colonnes non reconnues (il faut au moins un mot de passe).');
  const g = (r, k) => (c[k] >= 0 ? (r[c[k]] || '').trim() : '');
  let added = 0, skipped = 0; const t = now();
  const sig = i => [i.type, i.name, i.user, i.url, i.pass].join('\u0001');
  const have = new Set(items().map(sig));
  rows.slice(1).forEach(r => {
    const note = c.type >= 0 && /note/i.test(r[c.type] || '') && !g(r, 'pass');
    const it = { id: newId(), type: note ? 'note' : 'login', name: g(r, 'name') || g(r, 'url') || 'Sans nom', url: g(r, 'url'), user: g(r, 'user'), pass: g(r, 'pass'), totp: g(r, 'totp'), notes: g(r, 'notes'), cr: t, up: t, pt: t, hist: [] };
    if(have.has(sig(it))){ skipped++; return; }
    V.data.items.push(it); have.add(sig(it)); added++;
  });
  return { added, skipped };
}
function download(name, text, mime){
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: mime || 'text/plain' })); a.download = name;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
const stamp = () => new Date().toISOString().slice(0, 10);

// ============================================================
// INTERFACE
// Même design que Henzo Cloud / la partie Fichiers : menu à gauche (barre d'onglets en bas sur téléphone),
// cartes douces, interrupteurs, boutons « i » qui expliquent chaque notion.
// ============================================================
const CSS_RAW = `
&{position:fixed;inset:0;z-index:1500;overflow-y:auto;overflow-x:hidden;-webkit-overflow-scrolling:touch;color:var(--text);font:15px/1.5 Inter,-apple-system,"Segoe UI",Roboto,sans-serif;-webkit-font-smoothing:antialiased;
  background:radial-gradient(1100px 520px at 85% -10%,color-mix(in srgb,var(--accent) 16%,transparent),transparent 60%),radial-gradient(800px 420px at -10% 10%,color-mix(in srgb,var(--accent-dk,var(--accent)) 22%,transparent),transparent 60%),var(--bg)}
*{box-sizing:border-box}
button{width:auto;margin:0;padding:0;border:0;background:none;color:inherit;font:inherit;border-radius:0;box-shadow:none;transition:none;cursor:pointer;text-align:inherit}
input,select,textarea{width:100%;margin:0;box-shadow:none;font:inherit;color:var(--text)}
label{display:block;margin:0;font-size:inherit;color:inherit}
h1,h2,h3,p{margin:0}
h1,h2,h3{opacity:1;background:none;-webkit-text-fill-color:currentColor;color:var(--text);text-transform:none}
[hidden]{display:none !important}
svg.cf-svg{flex:none;display:block}
svg.fill{fill:currentColor}
.cf-app{max-width:1100px;margin:0 auto;padding:16px 16px 40px;display:grid;grid-template-columns:240px minmax(0,1fr);gap:22px;align-items:start}
.cf-side{position:sticky;top:16px;display:flex;flex-direction:column;gap:2px;padding:14px;border:1px solid var(--border-2);border-radius:20px;background:linear-gradient(180deg,var(--card2),var(--card));max-height:calc(100vh - 32px);overflow:auto}
.cf-brand{display:flex;align-items:center;gap:12px;padding:4px 8px 14px}
.cf-brand b{display:block;font-size:1.1rem;font-weight:800;letter-spacing:-.02em;line-height:1.2}
.cf-brand small{display:block;color:var(--muted);font-size:.75rem}
.cf-logo{width:36px;height:36px;border-radius:12px;display:grid;place-items:center;color:var(--pri-fg,#fff);background:linear-gradient(135deg,var(--accent-2),var(--accent-dk,var(--accent)));box-shadow:0 6px 18px color-mix(in srgb,var(--accent) 35%,transparent)}
.cf-navit{display:flex;align-items:center;gap:12px;width:100%;padding:11px 12px;border:1px solid transparent;border-radius:12px;color:var(--text-2);font-weight:600;font-size:.93rem;text-align:left}
.cf-navit:hover{background:color-mix(in srgb,var(--accent) 10%,transparent)}
.cf-navit.on{background:color-mix(in srgb,var(--accent) 20%,var(--card2));border-color:var(--border-2);color:var(--text)}
.cf-navit em{margin-left:auto;font-style:normal;font-size:.7rem;font-weight:800;min-width:20px;height:20px;padding:0 6px;border-radius:99px;display:grid;place-items:center;background:var(--accent);color:var(--pri-fg,#fff)}
.cf-sp{flex:1;min-height:12px}
.cf-main{min-width:0}
.cf-head{display:flex;align-items:flex-start;gap:12px;margin:2px 0 16px}
.cf-ht{flex:1;min-width:0}
.cf-ht h1{font-size:1.45rem;font-weight:800;letter-spacing:-.02em;line-height:1.2;word-break:break-word}
.cf-ht p{color:var(--muted);font-size:.9rem;margin-top:4px;line-height:1.45}
.cf-ha{display:flex;gap:8px}
.cf-onlymob{display:none}
.cf-card{background:linear-gradient(180deg,var(--card2),var(--card));border:1px solid var(--border-2);border-radius:20px;padding:18px;margin-bottom:14px;box-shadow:0 8px 24px color-mix(in srgb,#000 22%,transparent)}
.cf-card-h{display:flex;align-items:center;gap:8px;margin-bottom:12px}
.cf-card-h h3{font-size:1.02rem;font-weight:700;flex:1}
.cf-help{color:var(--muted);font-size:.82rem;line-height:1.45;margin-top:6px}
.cf-i{width:22px;height:22px;border-radius:50%;border:1.5px solid color-mix(in srgb,var(--muted) 70%,transparent);color:var(--muted);font:700 .72rem Inter,sans-serif;display:inline-grid;place-items:center;flex:none;vertical-align:middle;line-height:1}
.cf-i:hover{color:var(--accent-2);border-color:var(--accent)}
.cf-btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;padding:11px 18px;border:1px solid var(--border-2);border-radius:999px;background:var(--card);color:var(--text);font-weight:600;font-size:.92rem;transition:transform .15s,border-color .15s,background .15s}
.cf-btn:hover{border-color:var(--accent)}
.cf-btn:active{transform:scale(.97)}
.cf-btn:disabled{opacity:.4;cursor:not-allowed}
.cf-btn.pri{background:var(--pri-bg,var(--accent));border-color:var(--pri-bg,var(--accent));color:var(--pri-fg,#fff)}
.cf-btn.dng{color:var(--red);border-color:color-mix(in srgb,var(--red) 40%,transparent)}
.cf-btn.sm{padding:7px 13px;font-size:.82rem}
.cf-btn.wide{width:100%}
.cf-ibtn{width:40px;height:40px;border-radius:13px;border:1px solid var(--border-2);background:var(--card);color:var(--text);display:inline-grid;place-items:center;flex:none}
.cf-ibtn:hover{border-color:var(--accent);color:var(--accent-2)}
.cf-ibtn.sm{width:34px;height:34px;border-radius:11px}
.cf-ibtn.dng{color:var(--red)}
.cf-row{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:14px}
.cf-row.end{justify-content:flex-end}
.cf-row.center{justify-content:center}
.cf-fg{margin-bottom:14px}
.cf-fg>label{font-size:.86rem;font-weight:600;color:var(--text-2);margin-bottom:6px;display:flex;align-items:center;gap:8px}
.cf-inp,.cf-sel,.cf-area{padding:12px 14px;border:1px solid var(--border-2);border-radius:14px;background:var(--bg-2,var(--bg));outline:none;transition:border-color .2s;min-height:46px}
.cf-area{min-height:96px;resize:vertical}
.cf-inp:focus,.cf-sel:focus,.cf-area:focus{border-color:var(--accent)}
.cf-sel{appearance:none;-webkit-appearance:none;padding-right:38px;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='14' height='14' viewBox='0 0 24 24' fill='none' stroke='%238b93a8' stroke-width='2.5' stroke-linecap='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E");background-repeat:no-repeat;background-position:right 14px center}
.cf-inwrap{display:flex;align-items:center;gap:8px;border:1px solid var(--border-2);border-radius:14px;background:var(--bg-2,var(--bg));padding:0 6px 0 0;transition:border-color .2s}
.cf-inwrap:focus-within{border-color:var(--accent)}
.cf-inwrap .cf-inp{border:0;background:none;flex:1;min-width:0;width:auto}
.cf-inwrap .cf-ibtn{border:0;background:none;width:36px;height:36px}
.cf-search{display:flex;align-items:center;gap:10px;flex:1;min-width:0;padding:0 14px;border:1px solid var(--border-2);border-radius:999px;background:var(--bg-2,var(--bg));color:var(--muted)}
.cf-search:focus-within{border-color:var(--accent)}
.cf-search input{border:0;background:none;outline:none;padding:12px 0;min-width:0;min-height:46px}
.cf-bar{display:flex;gap:10px;align-items:center;margin-bottom:12px}
.cf-chips{display:flex;gap:8px;overflow-x:auto;padding:2px 0 12px;scrollbar-width:none}
.cf-chips::-webkit-scrollbar{display:none}
.cf-chip{flex:none;display:inline-flex;align-items:center;gap:6px;padding:7px 14px;border-radius:99px;border:1px solid var(--border-2);background:var(--card);color:var(--muted);font-weight:600;font-size:.82rem}
.cf-chip small{opacity:.75;font-weight:700}
.cf-chip.on{background:var(--pri-bg,var(--accent));border-color:var(--pri-bg,var(--accent));color:var(--pri-fg,#fff)}
.cf-seg{display:flex;padding:4px;gap:4px;border:1px solid var(--border-2);border-radius:14px;background:var(--bg-2,var(--bg))}
.cf-seg button{flex:1;padding:10px 8px;border-radius:10px;color:var(--muted);font-weight:600;font-size:.88rem;text-align:center}
.cf-seg button.on{background:color-mix(in srgb,var(--accent) 22%,var(--card2));color:var(--text);box-shadow:0 0 0 1px var(--border-2) inset}
.cf-list{padding:6px}
.cf-it{display:flex;align-items:center;gap:12px;width:100%;padding:11px 10px;border-radius:14px;text-align:left}
.cf-it:hover{background:color-mix(in srgb,var(--accent) 8%,transparent)}
.cf-it+.cf-it{border-top:1px solid var(--border)}
.cf-it .t{flex:1;min-width:0}
.cf-it .t b{display:block;font-size:.95rem;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.cf-it .t small{display:block;color:var(--muted);font-size:.8rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.cf-it .chev{color:var(--muted);flex:none}
.cf-av{width:42px;height:42px;border-radius:13px;display:grid;place-items:center;font-weight:800;color:#fff;flex:none;font-size:1.05rem;text-shadow:0 1px 2px rgba(0,0,0,.25)}
.cf-av.lg{width:56px;height:56px;border-radius:17px;font-size:1.4rem}
.cf-tag{font-size:.66rem;padding:3px 9px;border-radius:99px;font-weight:800;text-transform:uppercase;letter-spacing:.03em;background:color-mix(in srgb,var(--red) 18%,transparent);color:var(--red);flex:none}
.cf-tag.amb{background:color-mix(in srgb,#e0a43a 18%,transparent);color:#e0a43a}
.cf-fav{color:#e0a43a;flex:none}
.cf-meter{display:grid;grid-template-columns:repeat(4,1fr);gap:5px;margin-top:10px}
.cf-meter i{height:6px;border-radius:99px;background:var(--border-2)}
.cf-meter-l{display:flex;align-items:center;gap:6px;margin-top:6px;font-size:.82rem;font-weight:700}
.cf-meter-l small{color:var(--muted);font-weight:500}
.cf-pw{font:600 1.35rem/1.45 ui-monospace,Menlo,Consolas,monospace;word-break:break-all;padding:16px;border-radius:16px;background:var(--bg-2,var(--bg));border:1px dashed var(--border-2);text-align:center;letter-spacing:.02em}
.cf-pw .d{color:var(--accent-2)}
.cf-pw .s{color:#e0a43a}
.cf-fl{display:flex;align-items:center;gap:10px;padding:12px 0;border-top:1px solid var(--border)}
.cf-fl:first-of-type{border-top:0}
.cf-fl .k{flex:1;min-width:0}
.cf-fl .k small{display:block;color:var(--muted);font-size:.74rem;font-weight:700;letter-spacing:.04em;text-transform:uppercase;margin-bottom:2px}
.cf-val{font-size:.95rem;word-break:break-word;white-space:pre-wrap}
.cf-val.mono{font-family:ui-monospace,Menlo,Consolas,monospace}
.cf-val a{color:var(--accent-2);text-decoration:none}
.cf-acts{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-bottom:14px}
.cf-act{display:flex;flex-direction:column;align-items:center;gap:6px;padding:12px 6px;border-radius:16px;border:1px solid var(--border-2);background:linear-gradient(180deg,var(--card2),var(--card));font-weight:600;font-size:.78rem;color:var(--text);text-align:center}
.cf-act:hover{border-color:var(--accent)}
.cf-act.dng{color:var(--red)}
.cf-act.pri{background:var(--pri-bg,var(--accent));border-color:var(--pri-bg,var(--accent));color:var(--pri-fg,#fff)}
.cf-act.on{color:#e0a43a}
.cf-code{font:800 2rem ui-monospace,Menlo,monospace;letter-spacing:.14em;color:var(--accent-2)}
.cf-bar2{height:6px;border-radius:99px;background:var(--border-2);overflow:hidden;margin-top:8px}
.cf-bar2 i{display:block;height:100%;border-radius:99px;background:var(--accent);transition:width 1s linear}
.cf-sw{display:flex;align-items:center;gap:14px;padding:12px 14px;margin-bottom:10px;cursor:pointer;border:1px solid var(--border-2);border-radius:14px;background:color-mix(in srgb,var(--card3) 38%,transparent);transition:border-color .2s,background .2s}
.cf-sw input{position:absolute;opacity:0;width:0;height:0;margin:0;padding:0;border:0;pointer-events:none}
.cf-sw .sw{flex:none;width:46px;height:27px;border-radius:99px;background:color-mix(in srgb,var(--muted) 35%,transparent);position:relative;transition:background .2s}
.cf-sw .sw::after{content:'';position:absolute;top:3px;left:3px;width:21px;height:21px;border-radius:50%;background:#fff;transition:transform .2s;box-shadow:0 1px 4px rgba(0,0,0,.4)}
.cf-sw input:checked+.sw{background:var(--accent)}
.cf-sw input:checked+.sw::after{transform:translateX(19px)}
.cf-sw:has(input:checked){border-color:var(--accent);background:color-mix(in srgb,var(--accent) 11%,var(--card2))}
.cf-sw .pt{display:flex;flex-direction:column;gap:2px;min-width:0}
.cf-sw .pt b{font-size:.93rem;color:var(--text)}
.cf-sw .pt small{color:var(--muted);font-size:.78rem;line-height:1.35;font-weight:400}
.cf-sw .sw.rad{width:22px;height:22px;background:none;border:2px solid color-mix(in srgb,var(--muted) 60%,transparent)}
.cf-sw .sw.rad::after{top:3px;left:3px;width:12px;height:12px;background:var(--accent);transform:scale(0);transition:transform .15s;box-shadow:none}
.cf-sw input:checked+.sw.rad{background:none;border-color:var(--accent)}
.cf-sw input:checked+.sw.rad::after{transform:scale(1)}
.cf-range{-webkit-appearance:none;appearance:none;height:8px;border-radius:99px;background:var(--border-2);padding:0;border:0;outline:none;margin:14px 0 6px}
.cf-range::-webkit-slider-thumb{-webkit-appearance:none;width:26px;height:26px;border-radius:50%;background:var(--accent);border:3px solid var(--card);box-shadow:0 2px 8px rgba(0,0,0,.4);cursor:pointer}
.cf-range::-moz-range-thumb{width:22px;height:22px;border-radius:50%;background:var(--accent);border:3px solid var(--card);cursor:pointer}
.cf-len{display:flex;align-items:baseline;justify-content:space-between}
.cf-len b{font-size:1.6rem;font-weight:800}
.cf-step{display:inline-flex;align-items:center;gap:4px;border:1px solid var(--border-2);border-radius:99px;padding:3px;background:var(--bg-2,var(--bg))}
.cf-step button{width:32px;height:32px;border-radius:50%;display:grid;place-items:center;font-size:1.1rem;font-weight:700}
.cf-step button:hover{background:color-mix(in srgb,var(--accent) 18%,transparent)}
.cf-step b{min-width:28px;text-align:center}
.cf-opt{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 2px}
.cf-opt span{font-size:.9rem;color:var(--text-2)}
.cf-set{display:flex;align-items:center;gap:14px;padding:13px 0;border-top:1px solid var(--border)}
.cf-set:first-of-type{border-top:0}
.cf-set .k{flex:1;min-width:0}
.cf-set .k b{display:flex;align-items:center;gap:8px;font-size:.93rem}
.cf-set .k small{display:block;color:var(--muted);font-size:.8rem;line-height:1.4;margin-top:2px}
.cf-set .cf-sel{width:auto;min-width:150px;min-height:42px}
.cf-ring{position:relative;width:150px;height:150px;margin:0 auto}
.cf-ring svg{transform:rotate(-90deg)}
.cf-ring .n{position:absolute;inset:0;display:grid;place-content:center;text-align:center}
.cf-ring .n b{font-size:2.4rem;font-weight:800;line-height:1}
.cf-ring .n small{color:var(--muted);font-size:.78rem}
.cf-stats{display:grid;grid-template-columns:repeat(2,1fr);gap:10px;margin-top:16px}
.cf-stat{text-align:left;padding:12px;border:1px solid var(--border-2);border-radius:14px;background:color-mix(in srgb,var(--card3) 38%,transparent)}
.cf-stat b{font-size:1.5rem;font-weight:800;display:block;line-height:1.1}
.cf-stat span{font-size:.78rem;color:var(--muted);display:flex;align-items:center;gap:6px}
.cf-empty{text-align:center;padding:34px 18px}
.cf-empty .ico{width:68px;height:68px;border-radius:22px;margin:0 auto 14px;display:grid;place-items:center;color:var(--accent-2);background:color-mix(in srgb,var(--accent) 14%,var(--card2));border:1px solid var(--border-2)}
.cf-empty h3{font-size:1.15rem;font-weight:800;margin-bottom:6px}
.cf-empty p{color:var(--muted);font-size:.9rem;line-height:1.5;max-width:380px;margin:0 auto}
.cf-solo{min-height:100%;display:grid;place-items:center;padding:24px 16px}
.cf-solo-x{position:fixed;top:16px;right:16px}
.cf-hero{width:100%;max-width:430px;text-align:center}
.cf-hero .ico{width:76px;height:76px;border-radius:24px;margin:0 auto 16px;display:grid;place-items:center;color:var(--pri-fg,#fff);background:linear-gradient(135deg,var(--accent-2),var(--accent-dk,var(--accent)));box-shadow:0 14px 36px color-mix(in srgb,var(--accent) 38%,transparent)}
.cf-hero h2{font-size:1.5rem;font-weight:800;letter-spacing:-.02em;margin-bottom:8px}
.cf-hero>p{color:var(--muted);font-size:.92rem;line-height:1.5;margin-bottom:18px}
.cf-hero .cf-card{text-align:left;margin-bottom:0}
.cf-err{color:var(--red);font-size:.86rem;margin-top:10px;min-height:1px}
.cf-ok{color:var(--green)}
.cf-warn{background:color-mix(in srgb,#e0a43a 13%,transparent);border:1px solid color-mix(in srgb,#e0a43a 40%,transparent);padding:11px 13px;border-radius:14px;font-size:.84rem;line-height:1.5;margin:12px 0;color:var(--text)}
.cf-note{background:color-mix(in srgb,var(--accent) 11%,var(--card2));border:1px solid color-mix(in srgb,var(--accent) 35%,transparent);padding:11px 13px;border-radius:14px;font-size:.84rem;line-height:1.5;margin:0 0 14px;color:var(--text-2);display:flex;gap:10px;align-items:flex-start}
.cf-modal{position:fixed;inset:0;background:rgba(0,0,0,.6);display:grid;place-items:center;padding:16px;z-index:50;overflow:auto}
.cf-mbox{background:linear-gradient(180deg,var(--card2),var(--card));border:1px solid var(--border-2);border-radius:22px;padding:22px;width:100%;max-width:420px;max-height:92vh;overflow:auto;box-shadow:0 24px 60px rgba(0,0,0,.55)}
.cf-mbox h3{font-size:1.15rem;font-weight:800;margin-bottom:10px}
.cf-mbox p{color:var(--text-2);font-size:.92rem;line-height:1.55;margin-bottom:8px}
.cf-mbox ul{margin:6px 0 8px;padding-left:20px;color:var(--text-2);font-size:.9rem;line-height:1.55}
.cf-chk{display:flex !important;align-items:flex-start;gap:10px;margin:8px 0;font-size:.9rem;color:var(--text-2);cursor:pointer}
.cf-chk input{appearance:none;-webkit-appearance:none;width:22px;height:22px;min-height:0;padding:0;flex:none;margin-top:1px;border:2px solid color-mix(in srgb,var(--text) 40%,transparent);border-radius:7px;background:color-mix(in srgb,var(--bg) 55%,transparent);display:grid;place-content:center;cursor:pointer;transition:background .15s,border-color .15s}
.cf-chk input:checked{background:var(--accent);border-color:var(--accent)}
.cf-chk input:checked::after{content:'';width:6px;height:11px;border:solid var(--pri-fg,#fff);border-width:0 2.5px 2.5px 0;transform:rotate(45deg) translate(-1px,-1px)}
.cf-tabs{display:none}
@media (max-width:820px){
  .cf-app{grid-template-columns:1fr;gap:0;padding:14px 14px 104px}
  .cf-side{display:none}
  .cf-onlymob{display:inline-grid}
  .cf-ht h1{font-size:1.3rem}
  .cf-tabs{display:grid;grid-template-columns:repeat(5,1fr);position:fixed;left:0;right:0;bottom:0;z-index:5;padding:6px 6px calc(6px + env(safe-area-inset-bottom));background:color-mix(in srgb,var(--card) 94%,transparent);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);border-top:1px solid var(--border-2)}
  .cf-tab{position:relative;display:flex;flex-direction:column;align-items:center;gap:3px;padding:8px 2px;border-radius:14px;color:var(--muted);font-size:.68rem;font-weight:700}
  .cf-tab.on{color:var(--text);background:color-mix(in srgb,var(--accent) 18%,transparent)}
  .cf-tab em{position:absolute;top:2px;right:16%;font-style:normal;font-size:.62rem;font-weight:800;min-width:16px;height:16px;padding:0 4px;border-radius:99px;display:grid;place-items:center;background:var(--accent);color:var(--pri-fg,#fff)}
  .cf-card{padding:16px;border-radius:18px}
  .cf-bar .cf-btn span{display:none}
  .cf-bar .cf-btn{padding:0;width:46px;height:46px;flex:none}
  .cf-acts{gap:6px}
  .cf-set{flex-wrap:wrap}
  .cf-set .cf-sel{width:100%}
}
.cf-pics{display:grid;grid-template-columns:repeat(auto-fill,minmax(92px,1fr));gap:10px;margin:10px 0}
.cf-pic{position:relative;border-radius:14px;overflow:hidden;border:1px solid var(--border-2);aspect-ratio:1;background:var(--card3)}
.cf-pic img{width:100%;height:100%;object-fit:cover;display:block;cursor:zoom-in}
.cf-pic .n{position:absolute;left:6px;bottom:6px;font-size:.65rem;font-weight:700;padding:2px 8px;border-radius:999px;background:rgba(0,0,0,.65);color:#fff}
.cf-pic .cf-x,.cf-pic .cf-first{position:absolute;top:6px;width:26px;height:26px;border-radius:50%;border:0;background:rgba(0,0,0,.65);color:#fff;font-size:.8rem;line-height:1;cursor:pointer;padding:0}
.cf-pic .cf-x{right:6px}.cf-pic .cf-first{left:6px}
.cf-av.cf-avimg{background-size:cover;background-position:center;color:transparent;text-shadow:none}
.cf-avbtn{border:0;background:none;padding:0;cursor:zoom-in;flex:none}
.cf-lk{display:grid;grid-template-columns:1fr 1.6fr auto;gap:8px;align-items:center;margin:8px 0}
.cf-lk .cf-chk{grid-column:1 / -1}
.cf-chk{display:flex;align-items:center;gap:8px;font-size:.85rem;color:var(--text-2);margin:6px 0 0;cursor:pointer}
.cf-chk input{width:18px;height:18px;margin:0;accent-color:var(--accent)}
.cf-chk small{color:var(--muted)}
.cf-file{position:relative;overflow:hidden}
.cf-file input{position:absolute;inset:0;opacity:0;cursor:pointer;font-size:0}
.cf-pub{display:inline-block;font-size:.68rem;font-weight:700;padding:2px 8px;border-radius:999px;border:1px solid var(--border-2);color:var(--accent-2);margin-left:6px}
@media (max-width:560px){.cf-lk{grid-template-columns:1fr auto}.cf-lk input+input{grid-column:1 / -1;order:3}}
`;
function scopeCss(css, pre){
  let out = '', i = 0;
  while(i < css.length){
    const open = css.indexOf('{', i); if(open < 0){ out += css.slice(i); break; }
    const head = css.slice(i, open).trim();
    if(head.startsWith('@media')){
      let depth = 1, j = open + 1;
      while(depth && j < css.length){ if(css[j] === '{') depth++; else if(css[j] === '}') depth--; j++; }
      out += head + '{' + scopeCss(css.slice(open + 1, j - 1), pre) + '}'; i = j;
    } else {
      const close = css.indexOf('}', open);
      out += head.split(',').map(s => { s = s.trim(); return s === '&' ? pre : s.startsWith('&') ? pre + s.slice(1) : pre + ' ' + s; }).join(',') + css.slice(open, close + 1);
      i = close + 1;
    }
  }
  return out;
}
const CSS = scopeCss(CSS_RAW, '#cfWrap');
const VIEW_CSS = `#cfViewer{position:fixed;inset:0;z-index:100000;background:rgba(0,0,0,.93);display:flex;align-items:center;justify-content:center;flex-direction:column;color:#fff;font:14px Inter,sans-serif}
#cfViewer img{max-width:96vw;max-height:84vh;object-fit:contain;border-radius:8px}
#cfViewer .vb{position:absolute;top:10px;right:10px;display:flex;gap:8px}
#cfViewer button{border:1px solid rgba(255,255,255,.3);background:rgba(255,255,255,.12);color:#fff;border-radius:999px;padding:9px 16px;font:600 14px Inter,sans-serif;cursor:pointer}
#cfViewer .nav{position:absolute;top:50%;transform:translateY(-50%);width:44px;height:44px;padding:0;font-size:22px}
#cfViewer .nav.l{left:10px}#cfViewer .nav.r{right:10px}
#cfViewer .cap{margin-top:10px;color:#cfd2c8}`;
function injectCss(){
  let s = $('#cfCss'); if(!s){ s = document.createElement('style'); s.id = 'cfCss'; document.head.appendChild(s); } s.textContent = CSS;
  let v = $('#cfCss2'); if(!v){ v = document.createElement('style'); v.id = 'cfCss2'; document.head.appendChild(v); } v.textContent = VIEW_CSS;
}

// ---------- Icônes ----------
const IC = {
  lock: '<rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
  key: '<circle cx="8" cy="15" r="4"/><path d="m11 12 9-9M16 7l3 3M14 9l2 2"/>',
  dice: '<rect x="4" y="4" width="16" height="16" rx="3.5"/><circle cx="9" cy="9" r="1.1" fill="currentColor"/><circle cx="15" cy="9" r="1.1" fill="currentColor"/><circle cx="12" cy="12" r="1.1" fill="currentColor"/><circle cx="9" cy="15" r="1.1" fill="currentColor"/><circle cx="15" cy="15" r="1.1" fill="currentColor"/>',
  shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="m9 12 2 2 4-4"/>',
  share: '<path d="M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7M16 6l-4-4-4 4M12 2v13"/>',
  sliders: '<path d="M4 6h8M18 6h2M4 12h2M12 12h8M4 18h10M20 18h0"/><circle cx="15" cy="6" r="2.2"/><circle cx="9" cy="12" r="2.2"/><circle cx="17" cy="18" r="2.2"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  eyeoff: '<path d="M3 3l18 18M10.6 6.2A9.8 9.8 0 0 1 12 6c6.5 0 10 6 10 6a17 17 0 0 1-3.2 3.9M6.6 6.7A16.7 16.7 0 0 0 2 12s3.5 6 10 6a9.7 9.7 0 0 0 4-.9"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  star: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m14 6 4 4"/>',
  refresh: '<path d="M4 12a8 8 0 0 1 14-5.3M20 4v4h-4M20 12a8 8 0 0 1-14 5.3M4 20v-4h4"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  chev: '<path d="m9 6 6 6-6 6"/>',
  back: '<path d="m15 6-6 6 6 6"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.6a3.5 3.5 0 0 1 0 6.8M21.5 20a6.5 6.5 0 0 0-4-6"/>',
  download: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
  upload: '<path d="M12 16V5M7 10l5-5 5 5M5 20h14"/>',
  check: '<path d="m5 12 5 5 9-10"/>',
  note: '<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5M10 13h6M10 17h4"/>',
  card: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M3 10h18M7 15h4"/>',
  id: '<rect x="3" y="5" width="18" height="14" rx="3"/><circle cx="9" cy="11" r="2"/><path d="M6 16c.5-1.6 1.6-2.3 3-2.3s2.5.7 3 2.3M15 10h3M15 14h3"/>',
  alert: '<path d="M12 4 2.5 20h19z"/><path d="M12 10v4M12 17.5h0"/>',
};
const ic = (n, s, cls) => `<svg class="cf-svg${cls ? ' ' + cls : ''}" width="${s || 18}" height="${s || 18}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[n]}</svg>`;
const ICON = ic('lock', 16);
const hue = s => { let h = 0; for(const c of String(s)) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };
const av = (i, lg) => { if(i.pics && i.pics[0] && i.pics[0].th) return `<div class="cf-av cf-avimg${lg ? ' lg' : ''}" style="background-image:url('${i.pics[0].th}')"></div>`; const h = hue(i.name || '?'); return `<div class="cf-av${lg ? ' lg' : ''}" style="background:linear-gradient(135deg,hsl(${h} 55% 52%),hsl(${(h + 35) % 360} 55% 38%))">${esc((i.name || '?').trim().charAt(0).toUpperCase() || '?')}</div>`; };

// ---------- Explications (boutons « i ») ----------
const INFO = {
  master: ['Le mot de passe maître', '<p>C\'est <b>la seule clé</b> de ton coffre. Tu le tapes à chaque ouverture, et il ne quitte jamais ton appareil : ni Supabase, ni moi ne le connaissons.</p><p>Le mieux : <b>une phrase de plusieurs mots</b> que toi seul connais, par exemple « bateau rouge mange ma banane 2026 ». C\'est long, donc très solide, et facile à retenir.</p><p><b>Attention :</b> si tu l\'oublies, personne ne peut récupérer ton coffre. Note-le dans un endroit sûr, hors de ton téléphone.</p>'],
  strength: ['La force d\'un mot de passe', '<p>La barre estime <b>combien de temps un pirate mettrait à le deviner</b>.</p><ul><li><b>Faible</b> : se devine en quelques minutes.</li><li><b>Moyen</b> : tient face à un humain, pas à un ordinateur.</li><li><b>Bon</b> : solide pour la plupart des sites.</li><li><b>Excellent</b> : pratiquement impossible à deviner.</li></ul><p>Plus il est <b>long</b> et mélangé (lettres, chiffres, symboles), plus il est fort. Les « bits » comptent le nombre de possibilités : à partir de 80, c\'est très solide.</p>'],
  genmode: ['Les deux types de mots de passe', '<p><b>Aléatoire</b> : un mélange de lettres, chiffres et symboles, comme <i>k9#Tq!2xV</i>. C\'est le plus sûr. À laisser enregistrer dans le coffre, on ne le retient pas.</p><p><b>Facile à taper</b> : des syllabes prononçables, comme <i>kamubo-tefira42</i>. Un peu moins dense, mais plus simple à recopier sur une télé ou un code Wi-Fi. Allonge-le pour compenser.</p>'],
  genlen: ['La longueur', '<p>C\'est le critère <b>le plus important</b> : chaque caractère en plus multiplie la difficulté à deviner. 16 caractères suffisent pour la plupart des sites, 20 à 28 pour une banque ou un e-mail.</p><p>Certains sites refusent les mots de passe très longs : réduis alors la longueur.</p>'],
  genamb: ['Caractères ambigus', '<p>Des caractères qui se ressemblent : <b>I</b> (i majuscule), <b>l</b> (L minuscule), <b>1</b>, <b>O</b>, <b>0</b>, <b>o</b>. Les éviter est pratique si tu dois recopier le mot de passe à la main.</p>'],
  genmin: ['Minimums', '<p>Certains sites exigent « au moins 2 chiffres et 1 symbole ». Règle ici le nombre minimum de chiffres et de symboles que le générateur doit toujours mettre.</p>'],
  presets: ['Les modèles', '<p>Des réglages tout prêts pour un usage : <b>Banque</b> (très long), <b>Site strict</b> (sans symbole, pour les sites qui les refusent), <b>Code PIN</b> (6 chiffres), <b>Wi-Fi</b> (facile à taper).</p><p>Avec « Enregistrer ces critères », tu crées <b>tes propres modèles</b> (ils apparaissent avec une étoile).</p>'],
  attach: ['Aperçus et fichiers joints', '<p>Ajoute des <b>captures d\'écran</b> de la page du site (connexion, écran du compte...) pour la reconnaître d\'un coup d\'œil. La première image devient la <b>miniature</b> de la fiche, et tu peux l\'ouvrir en grand.</p><p>Tu peux aussi joindre de petits fichiers (un PDF, un code de secours...). <b>Tout est chiffré</b> avec le reste du coffre : personne d\'autre que toi ne peut les voir.</p><p>Les images sont réduites pour garder le coffre léger. Pour de gros fichiers, utilise « Fichiers ».</p>'],
  links: ['Les liens de la fiche', '<p>Tu peux garder <b>plusieurs adresses</b> par fiche : la page de connexion, « mot de passe oublié », l\'espace client...</p><p><b>Ouvrir</b> t\'emmène directement sur la page. Avec <b>« Ouvrir + copier le mot de passe »</b>, le mot de passe est copié avant : tu n\'as plus qu\'à le coller sur le site (il s\'efface ensuite du presse-papiers).</p><p><b>Visibilité :</b> par défaut, les liens restent cachés dans le coffre. Si tu coches « Visible dans Mes liens », <b>seule l\'adresse</b> (et le nom de la fiche) apparaît dans la partie « Mes liens » de la Super App. Le mot de passe et l\'identifiant n\'y vont jamais. Note : « Mes liens » n\'est pas chiffré comme le coffre.</p>'],
  totp: ['Code 2FA (double authentification)', '<p>Beaucoup de sites demandent, en plus du mot de passe, <b>un code à 6 chiffres qui change toutes les 30 secondes</b>. Ton coffre peut le fabriquer, comme Google Authenticator.</p><p><b>Comment faire :</b> quand tu actives la double authentification sur un site, il te montre un QR code et souvent une <b>clé secrète</b> (lettres et chiffres). Copie cette clé ici (ou le lien « otpauth… »). Le coffre affichera ensuite le code.</p>'],
  hist: ['Anciens mots de passe', '<p>Quand tu changes un mot de passe, <b>l\'ancien est gardé ici</b>, au cas où tu en aurais encore besoin (un site qui n\'a pas enregistré le changement, par exemple). Les 20 derniers sont conservés.</p>'],
  trash: ['La corbeille', '<p>Un élément supprimé reste <b>30 jours</b> dans la corbeille : tu peux le restaurer. Après, il est effacé pour de bon.</p>'],
  fav: ['Les favoris', '<p>Touche l\'étoile pour garder un élément <b>en haut de la liste</b>.</p>'],
  autolock: ['Verrouillage automatique', '<p>Si tu ne touches plus à l\'app pendant ce délai, le coffre <b>se verrouille tout seul</b> et il faut retaper le mot de passe maître. Il se verrouille aussi 30 secondes après avoir quitté l\'app.</p>'],
  clip: ['Presse-papiers', '<p>Quand tu copies un mot de passe, il reste dans la mémoire de ton téléphone. Le coffre <b>l\'efface tout seul</b> après ce délai, pour qu\'il ne traîne pas.</p>'],
  quick: ['Déverrouillage rapide', '<p>Pour ne pas retaper ton long mot de passe maître à chaque fois, tu peux utiliser <b>un code PIN</b> ou <b>ton empreinte / Face ID</b>.</p><ul><li>Ça ne marche que <b>sur cet appareil</b>.</li><li>Le PIN s\'efface après 5 erreurs.</li><li>Le mot de passe maître reste indispensable sur un nouvel appareil.</li></ul>'],
  audit: ['La note de santé', '<p>Une note sur 100 qui résume la solidité de tes mots de passe. Elle baisse si certains sont <b>faibles</b>, <b>réutilisés</b>, <b>anciens</b> ou <b>piratés</b>. Corrige ceux de la liste pour la faire monter.</p>'],
  weak: ['Mots de passe faibles', '<p>Ils sont courts ou trop simples : un pirate peut les deviner vite. Remplace-les par un mot de passe généré.</p>'],
  reused: ['Mots de passe réutilisés', '<p>Le <b>même</b> mot de passe sur plusieurs sites : si l\'un des sites est piraté, tous tes comptes liés sont en danger. Utilise un mot de passe différent par site.</p>'],
  old: ['Rappel des vieux mots de passe', '<p>Un mot de passe qui n\'a pas changé depuis longtemps est plus risqué : si un site a été piraté sans que tu le saches, le voleur peut encore s\'en servir.</p><p>Quand un mot de passe dépasse le délai que tu choisis (dans <b>Réglages</b>), le coffre te le <b>rappelle en haut de ta liste</b> et le marque « ancien ». Pour le remettre à zéro, change-le sur le site puis mets le nouveau ici : la date se met à jour toute seule.</p><p>Tu peux faire taire le rappel pendant 7 jours avec « Plus tard », ou le couper complètement en choisissant « Jamais ».</p>'],
  pwned: ['Mots de passe piratés', '<p>Le bouton « Vérifier les fuites » compare tes mots de passe à une grande liste de mots de passe volés (service <b>Have I Been Pwned</b>).</p><p><b>Ton mot de passe n\'est jamais envoyé.</b> Seuls les 5 premiers caractères d\'une empreinte à sens unique partent, ce qui ne permet pas de le retrouver.</p><p>S\'il apparaît dans une fuite, change-le tout de suite.</p>'],
  sharelink: ['Le lien à usage unique', '<p>Tu obtiens <b>un lien</b> à envoyer (message, e-mail). La personne l\'ouvre, voit le mot de passe, et <b>le lien meurt aussitôt</b> : impossible de le rouvrir. Il expire aussi tout seul après le délai choisi.</p><p>Le contenu est chiffré avant de partir, et la clé est dans le lien lui-même : le serveur ne peut rien lire. La personne n\'a pas besoin de compte.</p>'],
  shareacc: ['Envoyer à un compte Henzo', '<p>Pour partager avec quelqu\'un qui a aussi la Super App. Tu tapes son e-mail, et le mot de passe arrive <b>directement dans son coffre</b> (onglet Partages), chiffré pour lui seul.</p><p>Il faut que cette personne ait <b>activé le partage</b> dans son coffre. C\'est une <b>copie</b> : si tu changes ensuite le mot de passe, elle garde l\'ancien.</p>'],
  fp: ['Code de vérification', '<p>C\'est l\'empreinte de ta clé de partage. Compare-la avec celle de la personne (par appel ou message) pour être sûr qu\'on parle bien de la même clé, et que personne ne s\'est glissé au milieu.</p>'],
  sync: ['Synchronisation', '<p>Ton coffre est <b>chiffré sur ton appareil</b>, puis copié sur Supabase pour le retrouver sur tes autres appareils. Supabase ne voit que du texte illisible.</p><p>Hors ligne, tes changements sont gardés sur l\'appareil et envoyés dès que la connexion revient.</p>'],
  backup: ['Sauvegarde et export', '<p><b>Sauvegarde chiffrée</b> : un fichier protégé par un mot de passe de ton choix. C\'est le plus sûr pour garder une copie.</p><p><b>CSV en clair</b> : un tableau lisible par tout le monde, avec <b>tous tes mots de passe</b>. À n\'utiliser que pour passer à un autre gestionnaire, puis à supprimer aussitôt.</p>'],
  import: ['Importer', '<p>Tu peux récupérer tes mots de passe depuis <b>Chrome, Edge, Bitwarden, 1Password, LastPass…</b> : exporte-les en fichier CSV depuis ce service, puis choisis le fichier ici. Les doublons sont ignorés. Supprime le CSV ensuite.</p>'],
  type: ['Les types d\'éléments', '<ul><li><b>Connexion</b> : un site, un identifiant, un mot de passe.</li><li><b>Carte bancaire</b> : numéro, expiration, code.</li><li><b>Note sécurisée</b> : un texte secret (code Wi-Fi, code de secours…).</li><li><b>Identité</b> : nom, adresse, numéro de pièce.</li></ul>'],
};
const info = k => `<button class="cf-i" type="button" data-a="info:${k}" aria-label="En savoir plus" title="En savoir plus">i</button>`;

// ---------- Fenêtres ----------
function modal(title, body, ok, validate, opts){
  opts = opts || {};
  return new Promise(res => {
    const m = document.createElement('div'); m.className = 'cf-modal';
    m.innerHTML = `<form class="cf-mbox" autocomplete="off"><h3>${esc(title)}</h3>${body}<div class="cf-err" data-err></div><div class="cf-row end">${opts.single ? '' : '<button type="button" class="cf-btn" data-x>Annuler</button>'}<button class="cf-btn pri">${esc(ok || 'OK')}</button></div></form>`;
    const f = $('form', m), close = v => { m.remove(); res(v); };
    const x = $('[data-x]', m); if(x) x.onclick = () => close(null);
    m.addEventListener('keydown', e => { if(e.key === 'Escape'){ e.stopPropagation(); close(null); } });
    m.addEventListener('pointerdown', e => { if(e.target === m) close(null); });
    f.onsubmit = async e => {
      e.preventDefault();
      const fd = Object.fromEntries(new FormData(f)); fd.__form = f;
      if(validate){ try { const er = await validate(fd); if(er){ $('[data-err]', m).textContent = er; return; } } catch(x2){ $('[data-err]', m).textContent = x2.message || 'Erreur'; return; } }
      close(fd);
    };
    ($('#cfWrap') || document.body).appendChild(m);
    const fi = $('input,textarea,select', m); if(fi && !opts.single) fi.focus();
  });
}
const infoBox = k => { const d = INFO[k]; if(d) modal(d[0], d[1], 'Compris', null, { single: true }); };
const pwdIn = (name, label, extra) => `<div class="cf-fg"><label>${esc(label)}</label><div class="cf-inwrap"><input class="cf-inp" type="password" name="${name}" autocomplete="off" ${extra || ''}><button type="button" class="cf-ibtn" data-a="eyeIn" aria-label="Afficher ou masquer">${ic('eye', 18)}</button></div></div>`;
const confirmBox = async msg => (typeof agConfirm === 'function' ? agConfirm(msg) : window.confirm(msg));

// ---------- Cadre de l'écran ----------
const TABS = [['list', 'Mots de passe', 'lock', 'Coffre'], ['gen', 'Générateur', 'dice', 'Générer'], ['audit', 'Audit', 'shield', 'Audit'], ['shares', 'Partages', 'share', 'Partages'], ['settings', 'Réglages', 'sliders', 'Réglages']];
const tabOf = v => ['detail', 'edit'].includes(v) ? 'list' : v;
function headOf(){
  const v = S.view;
  if(v === 'detail'){ const i = getItem(S.id); return [i ? (i.name || 'Sans nom') : 'Détail', i ? TYPES[i.type].l + ' · modifié le ' + fmtDate(i.up) : '']; }
  if(v === 'edit'){ const isNew = S.edit && !getItem(S.edit.id); return [isNew ? 'Nouvel élément' : 'Modifier', 'Seul le nom est obligatoire. Tout est chiffré avant d\'être enregistré.']; }
  return ({
    list: ['Mes mots de passe', 'Tes identifiants, cartes et notes secrètes, chiffrés sur ton appareil.'],
    gen: ['Générateur', 'Crée un mot de passe solide, puis garde-le dans ton coffre.'],
    audit: ['Audit de sécurité', 'On repère les mots de passe faibles, réutilisés, anciens ou piratés.'],
    shares: ['Partages', 'Envoie un mot de passe à quelqu\'un sans jamais l\'écrire en clair dans un message.'],
    settings: ['Réglages', 'Verrouillage, sauvegarde et sécurité de ton coffre.']
  })[v] || ['Coffre-fort', ''];
}
function syncText(){ return S.sync === 'off' ? 'Hors ligne' : S.sync === 'err' ? 'Erreur de synchro' : S.sync === 'ok' ? 'Synchronisé' : 'Chiffré sur ton appareil'; }
function shell(){
  const side = TABS.map(([k, l, i]) => `<button class="cf-navit" data-a="v:${k}">${ic(i, 19)}<span>${l}</span>${k === 'shares' ? '<em data-badge hidden></em>' : ''}</button>`).join('');
  const tabs = TABS.map(([k, l, i, s]) => `<button class="cf-tab" data-a="v:${k}">${ic(i, 22)}<span>${s}</span>${k === 'shares' ? '<em data-badge hidden></em>' : ''}</button>`).join('');
  return `<div class="cf-app">
    <div class="cf-side"><div class="cf-brand"><span class="cf-logo">${ic('lock', 19)}</span><div><b>Coffre-fort</b><small id="cfSync">${syncText()}</small></div></div>
      ${side}<div class="cf-sp"></div>
      <button class="cf-navit" data-a="lock">${ic('lock', 19)}<span>Verrouiller</span></button>
      <button class="cf-navit" data-a="close">${ic('x', 19)}<span>Fermer</span></button></div>
    <div class="cf-main"><div class="cf-head"><div class="cf-ht"><h1 id="cfTitle"></h1><p id="cfSub"></p></div>
      <div class="cf-ha"><button class="cf-ibtn" data-a="lock" title="Verrouiller le coffre" aria-label="Verrouiller">${ic('lock', 18)}</button><button class="cf-ibtn cf-onlymob" data-a="close" title="Fermer" aria-label="Fermer">${ic('x', 18)}</button></div></div>
      <div id="cfBody"></div></div></div>
    <div class="cf-tabs" role="tablist" aria-label="Sections">${tabs}</div>`;
}
function updateChrome(){
  const h = headOf(), tab = tabOf(S.view);
  const t = $('#cfTitle'), s = $('#cfSub'); if(t) t.textContent = h[0]; if(s) s.textContent = h[1];
  document.querySelectorAll('#cfWrap .cf-navit[data-a^="v:"],#cfWrap .cf-tab[data-a^="v:"]').forEach(b => b.classList.toggle('on', b.dataset.a === 'v:' + tab));
  const n = (V && V.inboxN) || 0;
  document.querySelectorAll('#cfWrap [data-badge]').forEach(e => { e.textContent = n; e.hidden = !n; });
  renderBar();
}
function renderBar(){ const s = $('#cfSync'); if(s) s.textContent = syncText(); }

// ---------- Ouverture / rendu ----------
function openPanel(){
  injectCss(); S.open = true; S.stage = 'loading';
  let w = $('#cfWrap'); if(w) w.remove();
  w = document.createElement('div'); w.id = 'cfWrap'; w.setAttribute('data-iac-off', ''); // pas de micro ni « Remplir avec l'IA » : tes secrets ne doivent jamais partir ailleurs
  document.body.appendChild(w);
  w.addEventListener('click', onClick); w.addEventListener('input', onInput); w.addEventListener('change', onChange);
  w.addEventListener('pointerdown', bump); w.addEventListener('keydown', bump);
  // Une capture collée (Ctrl+V) pendant la modification d'une fiche : elle est jointe.
  w.addEventListener('paste', e => {
    if(S.view !== 'edit' || !S.edit) return;
    const imgs = [...((e.clipboardData && e.clipboardData.files) || [])].filter(f => /^image\//.test(f.type));
    if(imgs.length){ e.preventDefault(); addPics(imgs); }
  });
  w.addEventListener('keydown', e => { if(e.key === 'Escape' && !$('.cf-modal')) closePanel(); });
  render();
  loadRecord().then(r => { S.stage = r; render(); });
}
function closePanel(){
  S.open = false; if(V) lock(); V = null;
  clearInterval(tickT); const w = $('#cfWrap'); if(w) w.remove();
}
function render(){
  const w = $('#cfWrap'); if(!w) return;
  [...w.children].forEach(n => { if(!n.classList.contains('cf-modal')) n.remove(); });
  if(S.stage === 'open') w.insertAdjacentHTML('afterbegin', shell());
  else w.insertAdjacentHTML('afterbegin', `<div class="cf-solo"><button class="cf-ibtn cf-solo-x" data-a="close" aria-label="Fermer">${ic('x', 18)}</button><div class="cf-hero" id="cfBody"></div></div>`);
  renderBody();
}
function hero(icon, title, text, inner){ return `<div class="ico">${ic(icon, 34)}</div><h2>${title}</h2>${text ? `<p>${text}</p>` : ''}${inner || ''}`; }
function renderBody(){
  const b = $('#cfBody'); if(!b) return;
  const st_ = S.stage;
  if(st_ === 'loading'){ b.innerHTML = hero('lock', 'Coffre-fort', 'Chargement…'); return; }
  if(st_ === 'login'){ b.innerHTML = hero('lock', 'Connexion requise', 'Connecte-toi d\'abord à la Super App pour utiliser ton coffre.'); return; }
  if(st_ === 'offline'){ b.innerHTML = hero('alert', 'Hors ligne', 'Ton coffre n\'a pas encore été ouvert sur cet appareil. Reconnecte-toi à internet une première fois, puis il marchera même sans connexion.'); return; }
  if(st_ === 'nosql'){ b.innerHTML = hero('alert', 'Une dernière étape', 'La table du coffre n\'existe pas encore. Dans Supabase › SQL Editor, colle le contenu du fichier <b>supabase/coffre.sql</b>, clique sur Run, puis rouvre le coffre.'); return; }
  if(st_ === 'setup'){
    b.innerHTML = `${hero('key', 'Crée ton mot de passe maître', 'C\'est la clé unique de ton coffre. Il sert à chiffrer tout ce que tu enregistres, sur cet appareil : Supabase et moi ne le voyons jamais.')}
    <form class="cf-card" data-f="setup" autocomplete="off">
      <div class="cf-fg"><label>Mot de passe maître ${info('master')}</label><div class="cf-inwrap"><input class="cf-inp" type="password" name="m1" placeholder="Une phrase de plusieurs mots, c'est idéal" autocomplete="new-password" data-strength="1"><button type="button" class="cf-ibtn" data-a="eyeIn" aria-label="Afficher ou masquer">${ic('eye', 18)}</button></div><div id="cfSetM"></div></div>
      <div class="cf-fg"><label>Répète-le</label><div class="cf-inwrap"><input class="cf-inp" type="password" name="m2" placeholder="Retape le même" autocomplete="new-password"></div></div>
      <div class="cf-warn"><label class="cf-chk" style="margin:0"><input type="checkbox" name="ack"><span>Je comprends que si je l'oublie, <b>personne ne pourra récupérer</b> mes données.</span></label></div>
      <button class="cf-btn pri wide">Créer mon coffre</button><div class="cf-err" data-err></div></form>`;
    return;
  }
  if(st_ === 'locked'){
    const q = qGet();
    b.innerHTML = `${hero('lock', 'Coffre verrouillé', S.msg ? esc(S.msg) : 'Entre ton mot de passe maître pour l\'ouvrir.')}
    <form class="cf-card" data-f="unlock" autocomplete="off">
      <div class="cf-fg" style="margin-bottom:12px"><div class="cf-inwrap"><input class="cf-inp" type="password" name="m" placeholder="Mot de passe maître" autocomplete="off"><button type="button" class="cf-ibtn" data-a="eyeIn" aria-label="Afficher ou masquer">${ic('eye', 18)}</button></div></div>
      <button class="cf-btn pri wide">Déverrouiller</button>
      ${q.bio || q.pin ? `<div class="cf-row center">${q.bio ? `<button type="button" class="cf-btn sm" data-a="bioUnlock">${ic('shield', 16)} Empreinte / Face ID</button>` : ''}${q.pin ? `<button type="button" class="cf-btn sm" data-a="pinUnlock">${ic('key', 16)} Code PIN</button>` : ''}</div>` : ''}
      <div class="cf-err" data-err></div></form>`;
    setTimeout(() => { const i = $('input[name=m]'); if(i) i.focus(); }, 50);
    return;
  }
  updateChrome();
  if(S.view === 'list') return viewList(b);
  if(S.view === 'detail') return viewDetail(b);
  if(S.view === 'edit') return viewEdit(b);
  if(S.view === 'gen') return viewGen(b);
  if(S.view === 'audit') return viewAudit(b);
  if(S.view === 'shares') return viewShares(b);
  if(S.view === 'settings') return viewSettings(b);
}

// ---- Liste ----
function matches(i, f, q){
  if(f === 'trash') return !!i.del;
  if(i.del) return false;
  if(f === 'fav' && !i.fav) return false;
  if(['login', 'card', 'note', 'identity'].includes(f) && i.type !== f) return false;
  if(!q) return true;
  return [i.name, i.url, i.user, i.email, i.fullname, i.notes].concat((i.links || []).map(l => (l.t || '') + ' ' + (l.u || ''))).some(v => String(v || '').toLowerCase().includes(q));
}
function filtered(){
  const q = S.q.trim().toLowerCase();
  return items().filter(i => matches(i, S.filter, q)).sort((a, b) => (b.fav ? 1 : 0) - (a.fav ? 1 : 0) || String(a.name || '').localeCompare(String(b.name || ''), 'fr'));
}
const TYPE_IC = { login: 'key', card: 'card', note: 'note', identity: 'id' };
function listHtml(){
  const L = filtered();
  if(!L.length){
    if(S.q) return `<div class="cf-card cf-empty"><div class="ico">${ic('search', 30)}</div><h3>Aucun résultat</h3><p>Rien ne correspond à « ${esc(S.q)} ». Vérifie l'orthographe ou cherche avec un autre mot.</p></div>`;
    if(S.filter === 'trash') return `<div class="cf-card cf-empty"><div class="ico">${ic('trash', 30)}</div><h3>La corbeille est vide</h3><p>Les éléments que tu supprimes restent ici 30 jours, au cas où tu changerais d'avis. ${info('trash')}</p></div>`;
    if(items().filter(i => !i.del).length) return `<div class="cf-card cf-empty"><div class="ico">${ic('lock', 30)}</div><h3>Rien dans cette catégorie</h3><p>Choisis « Tous » pour voir l'ensemble de ton coffre.</p></div>`;
    return `<div class="cf-card cf-empty"><div class="ico">${ic('lock', 32)}</div><h3>Ton coffre est vide</h3>
      <p>Ajoute ton premier mot de passe, ou laisse le générateur t'en créer un solide pour un site. Tout est chiffré sur ton appareil avant d'être enregistré.</p>
      <div class="cf-row center"><button class="cf-btn pri" data-a="new">${ic('plus', 18)} Ajouter un élément</button><button class="cf-btn" data-a="v:gen">${ic('dice', 18)} Générer un mot de passe</button></div></div>`;
  }
  const a = audit();
  return `<div class="cf-card cf-list">${L.map(i => {
    const flag = i.type === 'login' && i.pass ? (V.pwned[i.id] > 0 ? ['piraté', 'Ce mot de passe a fuité sur internet', ''] : a.byPass[i.pass] && a.byPass[i.pass].length > 1 ? ['réutilisé', 'Le même mot de passe est utilisé ailleurs', 'amb'] : estimate(i.pass).bits < 45 ? ['faible', 'Mot de passe trop facile à deviner', 'amb'] : isOld(i) ? ['ancien', 'Pas changé depuis ' + ageText(i), 'amb'] : null) : null;
    return `<button class="cf-it" data-a="open:${esc(i.id)}">${av(i)}<div class="t"><b>${esc(i.name || 'Sans nom')}</b><small>${esc(i.user || i.email || i.url || TYPES[i.type].l)}</small></div>${i.fav ? `<span class="cf-fav" title="Favori">${ic('star', 17, 'fill')}</span>` : ''}${flag ? `<span class="cf-tag ${flag[2]}" title="${esc(flag[1])}">${flag[0]}</span>` : ''}<span class="chev">${ic('chev', 18)}</span></button>`;
  }).join('')}</div>`;
}
function viewList(b){
  const q = S.q.trim().toLowerCase();
  const cnt = f => items().filter(i => matches(i, f, '')).length;
  const olds = audit().old, showRemind = olds.length && S.filter === 'all' && !q && now() > (st().snooze || 0);
  const remind = showRemind ? `<div class="cf-note" style="align-items:center;flex-wrap:wrap"><span style="color:#e0a43a">${ic('alert', 22)}</span><span style="flex:1 1 180px"><b>${olds.length} mot${olds.length > 1 ? 's' : ''} de passe à changer.</b> ${olds.length > 1 ? 'Ils n\'ont' : 'Il n\'a'} pas changé depuis plus de ${esc(oldLabel())}. ${info('old')}</span><span style="display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end;margin-left:auto"><button class="cf-btn sm pri" data-a="v:audit">Voir</button><button class="cf-btn sm" data-a="snooze">Plus tard</button></span></div>` : '';
  b.innerHTML = remind + `<div class="cf-bar"><label class="cf-search">${ic('search', 18)}<input id="cfQ" type="search" placeholder="Rechercher un nom, un site…" value="${esc(S.q)}" autocomplete="off"></label><button class="cf-btn pri" data-a="new" aria-label="Ajouter">${ic('plus', 18)}<span>Ajouter</span></button></div>
  <div class="cf-chips">${FILTERS.map(f => `<button class="cf-chip ${S.filter === f[0] ? 'on' : ''}" data-a="f:${f[0]}">${f[1]}${f[0] !== 'all' ? `<small>${cnt(f[0])}</small>` : ''}</button>`).join('')}</div>
  <div id="cfList">${listHtml()}</div>`;
}


// ---------- Miniatures, pièces jointes et liens d'une fiche (tout reste chiffré dans le coffre) ----------
const LIM = { pics: 5, files: 3, pic: 100 * 1024, file: 250 * 1024, item: 600 * 1024, vault: 2 * 1024 * 1024, links: 8 }; // le coffre est aussi gardé sur l'appareil (≈5 Mo max) : on reste léger
const b64len = d => Math.round(String(d || '').length * 0.75);
const attachBytes = it => (it.pics || []).reduce((t, p) => t + b64len(p.d) + b64len(p.th), 0) + (it.files || []).reduce((t, f) => t + b64len(f.d), 0);
const vaultBytes = () => items().reduce((t, i) => t + attachBytes(i), 0);
const fmtSz = n => n < 1024 ? n + ' o' : n < 1048576 ? Math.round(n / 1024) + ' Ko' : (n / 1048576).toFixed(1).replace('.', ',') + ' Mo';
async function loadBitmap(file){
  if(window.createImageBitmap){ try { return await createImageBitmap(file); } catch(e){} }
  return await new Promise((ok, ko) => { const im = new Image(), u = URL.createObjectURL(file); im.onload = () => { URL.revokeObjectURL(u); ok(im); }; im.onerror = () => { URL.revokeObjectURL(u); ko(new Error('Image illisible')); }; im.src = u; });
}
// Image réduite et compressée (JPEG) pour que le coffre reste léger : la grande image + une petite miniature carrée.
async function shrinkImage(file){
  const bmp = await loadBitmap(file);
  const bw = bmp.width || bmp.naturalWidth, bh = bmp.height || bmp.naturalHeight;
  let w = Math.min(bw, 1000), d = '';
  for(let tries = 0; tries < 5; tries++){
    const h = Math.max(1, Math.round(bh * w / bw)), c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.drawImage(bmp, 0, 0, w, h);
    for(let q = 0.72; q >= 0.34; q -= 0.1){ d = c.toDataURL('image/jpeg', q); if(b64len(d) <= LIM.pic) break; }
    if(b64len(d) <= LIM.pic) break;
    w = Math.round(w * 0.8);
  }
  if(b64len(d) > LIM.pic) throw new Error('Image trop lourde, même réduite.');
  const t = document.createElement('canvas'); t.width = t.height = 112;
  const tx = t.getContext('2d'), s0 = Math.min(bw, bh); tx.fillStyle = '#fff'; tx.fillRect(0, 0, 112, 112);
  tx.drawImage(bmp, (bw - s0) / 2, 0, s0, s0, 0, 0, 112, 112); // le haut de la page, là où se voit le site
  return { id: newId(), n: (file.name || 'capture').replace(/\.[^.]+$/, '').slice(0, 60), d, th: t.toDataURL('image/jpeg', 0.7) };
}
const readData = f => new Promise((ok, ko) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => ko(new Error('Lecture impossible')); r.readAsDataURL(f); });
function keepForm(){ const f = $('form[data-f=edit]'); if(f && S.edit) S.edit = readForm(f, S.edit); }
async function addPics(list){
  if(!S.edit) return; keepForm(); S.edit.pics = S.edit.pics || [];
  for(const f of list){
    if(!/^image\//.test(f.type)){ toast('« ' + f.name + ' » n\'est pas une image.', 'error'); continue; }
    if(S.edit.pics.length >= LIM.pics){ toast('Maximum ' + LIM.pics + ' images par fiche.', 'error'); break; }
    try {
      const p = await shrinkImage(f);
      if(attachBytes(S.edit) + b64len(p.d) + b64len(p.th) > LIM.item){ toast('Cette fiche a déjà beaucoup de pièces jointes (max ' + fmtSz(LIM.item) + ').', 'error'); break; }
      if(vaultBytes() - attachBytes(getItem(S.edit.id) || {}) + attachBytes(S.edit) + b64len(p.d) > LIM.vault){ toast('Ton coffre contient déjà beaucoup d\'images (max ' + fmtSz(LIM.vault) + ' au total). Retire-en quelques-unes.', 'error'); break; }
      S.edit.pics.push(p);
    } catch(e){ toast((e && e.message) || 'Image non prise en charge (essaie JPEG ou PNG).', 'error'); }
  }
  renderBody();
}
async function addFiles(list){
  if(!S.edit) return; keepForm(); S.edit.files = S.edit.files || [];
  for(const f of list){
    if(S.edit.files.length >= LIM.files){ toast('Maximum ' + LIM.files + ' fichiers par fiche.', 'error'); break; }
    if(f.size > LIM.file){ toast('« ' + f.name + ' » pèse ' + fmtSz(f.size) + ' : maximum ' + fmtSz(LIM.file) + ' par fichier. Pour un gros fichier, utilise « Fichiers » (chiffré).', 'error'); continue; }
    if(attachBytes(S.edit) + f.size * 1.34 > LIM.item){ toast('Cette fiche a déjà beaucoup de pièces jointes (max ' + fmtSz(LIM.item) + ').', 'error'); break; }
    if(vaultBytes() - attachBytes(getItem(S.edit.id) || {}) + attachBytes(S.edit) + f.size > LIM.vault){ toast('Ton coffre contient déjà beaucoup de pièces jointes (max ' + fmtSz(LIM.vault) + ' au total).', 'error'); break; }
    try { S.edit.files.push({ id: newId(), n: f.name.slice(0, 120), t: f.type || 'application/octet-stream', s: f.size, d: await readData(f) }); } catch(e){ toast('Lecture impossible : ' + f.name, 'error'); }
  }
  renderBody();
}
function lkSet(t){
  if(!S.edit) return;
  const [k, id] = String(t.dataset.lk).split(':'), l = (S.edit.links || []).find(x => x.id === id); if(!l) return;
  if(k === 'u') l.u = t.value.trim(); else if(k === 't') l.t = t.value; else if(k === 'p') l.pub = !!t.checked;
}
function openViewer(list, idx){
  if(!list.length) return;
  const old = $('#cfViewer'); if(old) old.remove();
  let n = idx || 0;
  const v = document.createElement('div'); v.id = 'cfViewer'; v.setAttribute('data-iac-off', '');
  const draw = () => {
    const p = list[n];
    v.innerHTML = `<div class="vb"><button type="button" data-v="dl">Enregistrer</button><button type="button" data-v="x">Fermer ✕</button></div>${list.length > 1 ? '<button type="button" class="nav l" data-v="p" aria-label="Précédente">‹</button><button type="button" class="nav r" data-v="n" aria-label="Suivante">›</button>' : ''}<img alt="" src="${p.d}"><div class="cap">${esc(p.n || '')}${list.length > 1 ? ' · ' + (n + 1) + '/' + list.length : ''}</div>`;
  };
  const close = () => { v.remove(); document.removeEventListener('keydown', key, true); };
  const key = e => { if(e.key === 'Escape'){ e.stopPropagation(); close(); } else if(e.key === 'ArrowLeft'){ n = (n + list.length - 1) % list.length; draw(); } else if(e.key === 'ArrowRight'){ n = (n + 1) % list.length; draw(); } };
  v.addEventListener('click', e => {
    const b = e.target.closest('[data-v]');
    if(!b){ if(e.target === v) close(); return; }
    if(b.dataset.v === 'x') close();
    else if(b.dataset.v === 'p'){ n = (n + list.length - 1) % list.length; draw(); }
    else if(b.dataset.v === 'n'){ n = (n + 1) % list.length; draw(); }
    else if(b.dataset.v === 'dl') saveData(list[n].d, (list[n].n || 'image') + '.jpg');
  });
  document.addEventListener('keydown', key, true);
  document.body.appendChild(v); draw();
}
function saveData(d, name){
  const [h, b] = String(d).split(','), mime = (/data:([^;]+)/.exec(h) || [])[1] || 'application/octet-stream';
  const bin = atob(b), u8 = new Uint8Array(bin.length); for(let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  const url = URL.createObjectURL(new Blob([u8], { type: mime })), a = document.createElement('a'); a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 30000);
}
// Les adresses qu'on a choisi de rendre visibles dans « Mes liens » (jamais le mot de passe, jamais l'identifiant).
function pubLinks(it){
  if(!it || it.del || it.gone) return [];
  const out = [];
  if(it.url && it.urlPub && safeUrl(it.url)) out.push({ ref: 'coffre:' + it.id + ':main', url: safeUrl(it.url), title: it.name });
  (it.links || []).forEach(l => { if(l.pub && safeUrl(l.u)) out.push({ ref: 'coffre:' + it.id + ':' + l.id, url: safeUrl(l.u), title: (l.t || '').trim() || it.name }); });
  return out;
}
async function syncPublic(it){
  try { if(window.MesLiens && window.MesLiens.syncRefs) await window.MesLiens.syncRefs('coffre:' + it.id + ':', pubLinks(it)); } catch(e){}
}
// Ouvrir une adresse de la fiche ; avec le mot de passe copié d'abord si on le demande.
function openSite(it, which, withPass){
  const u = which === 'main' ? safeUrl(it.url) : safeUrl(((it.links || []).find(l => l.id === which) || {}).u);
  if(!u) return toast('Adresse invalide.', 'error');
  if(withPass && it.pass) copy(it.pass, 'Mot de passe copié : colle-le sur le site');
  window.open(u, '_blank', 'noopener,noreferrer');
}

// ---- Détail ----
function viewDetail(b){
  const i = getItem(S.id); if(!i){ S.view = 'list'; return renderBody(); }
  const T = TYPES[i.type];
  let rows = '';
  T.f.forEach(([k, l, kind]) => {
    if(k === 'name' || !i[k] || k === 'totp') return;
    const secret = kind === 'secret', shown = S.show[k];
    let val = secret && !shown ? '••••••••••••' : esc(i[k]);
    if(k === 'url' && safeUrl(i[k])) val = `<a href="${esc(safeUrl(i[k]))}" target="_blank" rel="noopener noreferrer">${esc(i[k])}</a>`;
    rows += `<div class="cf-fl"><div class="k"><small>${esc(l)}</small><div class="cf-val${secret ? ' mono' : ''}">${val}</div></div>${secret ? `<button class="cf-ibtn sm" data-a="eye:${k}" title="${shown ? 'Masquer' : 'Afficher'}" aria-label="${shown ? 'Masquer' : 'Afficher'}">${ic(shown ? 'eyeoff' : 'eye', 17)}</button>` : ''}<button class="cf-ibtn sm" data-a="copy:${k}" title="Copier" aria-label="Copier">${ic('copy', 17)}</button></div>`;
  });
  const pics = i.pics || [], files = i.files || [], links = i.links || [];
  const siteBtns = i.type === 'login' && safeUrl(i.url) ? `<div class="cf-row" style="margin:12px 0 0"><button class="cf-btn pri" data-a="openSite:main">${ic('link', 18)} Ouvrir le site</button>${i.pass ? `<button class="cf-btn" data-a="openCopy:main">${ic('copy', 18)} Ouvrir + copier le mot de passe</button>` : ''}</div>` : '';
  const picsCard = pics.length ? `<div class="cf-card"><div class="cf-card-h"><h3>Aperçus (${pics.length})</h3>${info('attach')}</div><div class="cf-pics">${pics.map((p, n) => `<div class="cf-pic"><img alt="${esc(p.n || '')}" src="${p.th}" data-a="picOpen:${n}" loading="lazy">${n ? '' : '<span class="n">Miniature</span>'}</div>`).join('')}</div><p class="cf-help" style="margin:0">Touche une image pour l'agrandir.</p></div>` : '';
  const filesCard = files.length ? `<div class="cf-card"><div class="cf-card-h"><h3>Fichiers joints (${files.length})</h3>${info('attach')}</div>${files.map(f => `<div class="cf-fl"><div class="k"><div class="cf-val">${esc(f.n)}</div><small>${fmtSz(f.s || b64len(f.d))}</small></div><button class="cf-ibtn sm" data-a="fileOpen:${esc(f.id)}" title="Enregistrer" aria-label="Enregistrer">${ic('download', 17)}</button></div>`).join('')}</div>` : '';
  const linksCard = links.length ? `<div class="cf-card"><div class="cf-card-h"><h3>Liens (${links.length})</h3>${info('links')}</div>${links.map(l => `<div class="cf-fl"><div class="k"><div class="cf-val">${esc((l.t || '').trim() || (safeUrl(l.u) ? new URL(safeUrl(l.u)).host : 'Lien'))}${l.pub ? '<span class="cf-pub" title="Visible dans Mes liens">Dans Mes liens</span>' : ''}</div><small style="text-transform:none;letter-spacing:0;word-break:break-all">${esc(l.u || '')}</small></div>${safeUrl(l.u) ? `<button class="cf-ibtn sm" data-a="openSite:${esc(l.id)}" title="Ouvrir" aria-label="Ouvrir">${ic('link', 17)}</button>${i.type === 'login' && i.pass ? `<button class="cf-ibtn sm" data-a="openCopy:${esc(l.id)}" title="Ouvrir et copier le mot de passe" aria-label="Ouvrir et copier le mot de passe">${ic('copy', 17)}</button>` : ''}` : ''}</div>`).join('')}</div>` : '';
  const totp = i.totp ? `<div class="cf-card"><div class="cf-card-h"><h3>Code 2FA</h3>${info('totp')}<span class="cf-help" style="margin:0" id="cfTotpLeft"></span></div><div style="display:flex;align-items:center;gap:10px"><div class="cf-code" data-totp="${esc(i.id)}" style="flex:1">······</div><button class="cf-ibtn" data-a="copyTotp" title="Copier le code" aria-label="Copier le code">${ic('copy', 18)}</button></div><div class="cf-bar2"><i id="cfTotpBar" style="width:0"></i></div><p class="cf-help">Ce code change toutes les 30 secondes. Tape-le sur le site quand il te le demande.</p></div>` : '';
  const hist = (i.hist || []).length ? `<div class="cf-card"><div class="cf-card-h"><h3>Anciens mots de passe</h3>${info('hist')}</div>${i.hist.map((h, n) => `<div class="cf-fl"><div class="k"><small>Remplacé le ${fmtDate(h.t)}</small><div class="cf-val mono">${S.show['h' + n] ? esc(h.p) : '••••••••••••'}</div></div><button class="cf-ibtn sm" data-a="eye:h${n}" aria-label="Afficher ou masquer">${ic(S.show['h' + n] ? 'eyeoff' : 'eye', 17)}</button><button class="cf-ibtn sm" data-a="copyH:${n}" aria-label="Copier">${ic('copy', 17)}</button></div>`).join('')}</div>` : '';
  const ageLine = i.type === 'login' && i.pass ? `<p class="cf-help" style="margin:10px 0 0;${isOld(i) ? 'color:#e0a43a;font-weight:600' : ''}">Mot de passe changé pour la dernière fois le ${fmtDate(i.pt || i.cr || i.up)} (il y a ${ageText(i)})${isOld(i) ? ' : pense à le changer.' : '.'} ${info('old')}</p>` : '';
  const strength = i.type === 'login' && i.pass ? `<div style="margin-top:6px"><div class="cf-card-h" style="margin:0"><span class="cf-help" style="margin:0;flex:1">Force du mot de passe</span>${info('strength')}</div>${meter(estimate(i.pass).bits)}</div>${ageLine}` : '';
  const acts = i.del
    ? `<button class="cf-act pri" data-a="restore">${ic('refresh', 22)}Restaurer</button><button class="cf-act dng" data-a="purge">${ic('trash', 22)}Supprimer</button>`
    : `<button class="cf-act pri" data-a="edit">${ic('edit', 22)}Modifier</button><button class="cf-act" data-a="share">${ic('share', 22)}Partager</button><button class="cf-act${i.fav ? ' on' : ''}" data-a="fav">${ic('star', 22, i.fav ? 'fill' : '')}Favori</button><button class="cf-act dng" data-a="trash">${ic('trash', 22)}Corbeille</button>`;
  b.innerHTML = `<div class="cf-row" style="margin:0 0 12px"><button class="cf-btn sm" data-a="v:list">${ic('back', 16)} Retour</button></div>
  <div class="cf-card"><div style="display:flex;align-items:center;gap:14px;margin-bottom:6px">${pics[0] ? `<button type="button" class="cf-avbtn" data-a="picOpen:0" title="Agrandir">${av(i, true)}</button>` : av(i, true)}<div style="min-width:0"><b style="font-size:1.15rem">${esc(i.name || 'Sans nom')}</b><div class="cf-help" style="margin:0">${TYPES[i.type].l}${i.fav ? ' · favori' : ''}</div></div></div>
  ${V.pwned[i.id] > 0 ? `<div class="cf-warn">${ic('alert', 16)} Ce mot de passe apparaît dans <b>${V.pwned[i.id].toLocaleString('fr-FR')}</b> fuites connues. Change-le dès que possible.</div>` : ''}${rows}${i.urlPub && safeUrl(i.url) ? '<p class="cf-help" style="margin:8px 0 0"><span class="cf-pub" style="margin:0">Dans Mes liens</span> L\'adresse du site apparaît aussi dans « Mes liens » (pas le mot de passe).</p>' : ''}${siteBtns}${strength}</div>
  ${picsCard}${filesCard}${linksCard}${totp}${hist}<div class="cf-acts" style="${i.del ? 'grid-template-columns:repeat(2,1fr)' : ''}">${acts}</div>`;
  tick();
}
async function tick(){
  if(!V) return;
  const el = $('[data-totp]'); if(!el) return;
  const i = getItem(el.dataset.totp); if(!i || !i.totp) return;
  try {
    const r = await totpCode(i.totp);
    el.textContent = r.code.replace(/(\d{3})(\d+)/, '$1 $2'); el.dataset.code = r.code;
    const bar = $('#cfTotpBar'); if(bar){ bar.style.width = (r.left / r.period * 100) + '%'; bar.style.background = r.left <= 5 ? 'var(--red)' : 'var(--accent)'; }
    const lf = $('#cfTotpLeft'); if(lf) lf.textContent = r.left + ' s';
  } catch(e){ el.textContent = 'clé 2FA invalide'; el.style.fontSize = '14px'; }
}

// ---- Édition ----
const FIELD_HELP = {
  name: ['Le nom de ce que tu enregistres', 'Par exemple « Netflix » ou « Carte Visa ».'],
  url: ['Adresse du site', 'Facultatif. Elle te permet d\'ouvrir le site d\'un clic depuis la fiche.'],
  user: ['L\'identifiant ou l\'e-mail', 'Ce que tu tapes pour te connecter.'],
  pass: ['Mot de passe', 'Tape-le, ou touche le dé pour en créer un solide automatiquement.'],
  totp: ['Clé 2FA (double authentification)', 'Facultatif. Colle la clé secrète donnée par le site pour afficher le code à 6 chiffres ici.', 'totp'],
  notes: ['Notes', 'Ce que tu veux garder avec : code de secours, réponse à une question secrète…'],
  holder: ['Titulaire de la carte', ''], number: ['Numéro de carte', 'Les 16 chiffres devant la carte.'], exp: ['Expiration', 'Au format MM/AA.'],
  cvv: ['Code CVV', 'Les 3 chiffres au dos de la carte.'], pin: ['Code PIN', 'Le code secret de la carte.'],
  fullname: ['Nom complet', ''], email: ['E-mail', ''], phone: ['Téléphone', ''], address: ['Adresse', ''], idnum: ['Numéro de pièce / sécurité sociale', 'Gardé chiffré, comme tout le reste.']
};
function viewEdit(b){
  const e = S.edit, T = TYPES[e.type];
  const isNew = !getItem(e.id);
  let seg = '';
  if(isNew) seg = `<div class="cf-fg"><label>Que veux-tu enregistrer ? ${info('type')}</label><div class="cf-seg">${Object.keys(TYPES).map(k => `<button type="button" class="${e.type === k ? 'on' : ''}" data-a="setType:${k}">${esc(TYPES[k].l.replace('Carte bancaire', 'Carte').replace('Note sécurisée', 'Note'))}</button>`).join('')}</div></div>`;
  let f = '';
  T.f.forEach(([k, l0, kind]) => {
    const v = esc(e[k] || ''), h = FIELD_HELP[k] || [l0, ''], l = h[0] || l0;
    const head = `<label>${esc(l)}${k === 'name' ? ' <span style="color:var(--red)">*</span>' : ''}${h[2] ? ' ' + info(h[2]) : ''}</label>`;
    const help = h[1] ? `<p class="cf-help">${esc(h[1])}</p>` : '';
    if(kind === 'area') f += `<div class="cf-fg">${head}<textarea class="cf-area" name="${k}">${v}</textarea>${help}</div>`;
    else if(kind === 'secret') f += `<div class="cf-fg">${head}<div class="cf-inwrap"><input class="cf-inp" type="password" name="${k}" value="${v}" autocomplete="off" ${k === 'pass' ? 'data-strength="pass"' : ''}><button type="button" class="cf-ibtn" data-a="eyeIn" aria-label="Afficher ou masquer" title="Afficher ou masquer">${ic('eye', 18)}</button>${k === 'pass' ? `<button type="button" class="cf-ibtn" data-a="genIn" aria-label="Générer un mot de passe" title="Générer un mot de passe solide">${ic('dice', 18)}</button>` : ''}</div>${k === 'pass' ? `<div id="cfEdM">${e.pass ? meter(estimate(e.pass).bits) : ''}</div>` : ''}${help}</div>`;
    else f += `<div class="cf-fg">${head}<input class="cf-inp" type="text" name="${k}" value="${v}" autocomplete="off" ${k === 'name' ? 'required' : ''}>${help}${k === 'url' ? `<label class="cf-chk"><input type="checkbox" name="urlPub" ${e.urlPub ? 'checked' : ''}><span>Afficher aussi cette adresse dans « Mes liens » <small>(jamais le mot de passe)</small></span></label>` : ''}</div>`;
  });
  const ep = e.pics || [], ef = e.files || [], el = e.links || [];
  const attach = `<div class="cf-card"><div class="cf-card-h"><h3>Aperçu et pièces jointes</h3>${info('attach')}</div>
    <p class="cf-help" style="margin:0">Ajoute une capture de la page pour la reconnaître d'un coup d'œil : la première image sert de miniature, et tu pourras l'ouvrir en grand. Tout est chiffré comme le reste.</p>
    ${ep.length ? `<div class="cf-pics">${ep.map((p, n) => `<div class="cf-pic"><img alt="" src="${p.th}">${n ? `<button type="button" class="cf-first" data-a="picFirst:${esc(p.id)}" title="Mettre en miniature" aria-label="Mettre en miniature">★</button>` : '<span class="n">Miniature</span>'}<button type="button" class="cf-x" data-a="picDel:${esc(p.id)}" aria-label="Retirer">✕</button></div>`).join('')}</div>` : ''}
    ${ef.map(x => `<div class="cf-fl"><div class="k"><div class="cf-val">${esc(x.n)}</div><small>${fmtSz(x.s || b64len(x.d))}</small></div><button type="button" class="cf-ibtn sm" data-a="fileDel:${esc(x.id)}" title="Retirer" aria-label="Retirer">${ic('trash', 17)}</button></div>`).join('')}
    <div class="cf-row" style="margin:10px 0 0"><label class="cf-btn cf-file">${ic('upload', 18)} Ajouter une image<input type="file" accept="image/*" multiple data-cfpic></label><label class="cf-btn cf-file">${ic('plus', 18)} Joindre un fichier<input type="file" multiple data-cffile></label></div>
    <p class="cf-help" style="margin:8px 0 0">${ep.length}/${LIM.pics} images · ${ef.length}/${LIM.files} fichiers · ${fmtSz(attachBytes(e))} sur ${fmtSz(LIM.item)}. Astuce : tu peux aussi coller une capture (Ctrl+V).</p></div>
  <div class="cf-card"><div class="cf-card-h"><h3>Liens supplémentaires</h3>${info('links')}</div>
    <p class="cf-help" style="margin:0">Connexion, mot de passe oublié, espace client... Un appui sur « Ouvrir » t'amène directement sur la page. Ils restent cachés dans le coffre, sauf si tu coches « Visible dans Mes liens ».</p>
    ${el.map(l => `<div class="cf-lk"><input class="cf-inp" data-lk="t:${esc(l.id)}" placeholder="Titre (ex. Connexion)" value="${esc(l.t || '')}" maxlength="80"><input class="cf-inp" data-lk="u:${esc(l.id)}" type="url" placeholder="https://..." value="${esc(l.u || '')}"><button type="button" class="cf-ibtn sm" data-a="lkDel:${esc(l.id)}" aria-label="Retirer ce lien">${ic('x', 17)}</button><label class="cf-chk"><input type="checkbox" data-lk="p:${esc(l.id)}" ${l.pub ? 'checked' : ''}><span>Visible dans « Mes liens » <small>(l'adresse seulement)</small></span></label></div>`).join('')}
    ${el.length < LIM.links ? `<div class="cf-row" style="margin:10px 0 0"><button type="button" class="cf-btn" data-a="lkAdd">${ic('plus', 18)} Ajouter un lien</button></div>` : ''}</div>`;
  b.innerHTML = `<form data-f="edit">${seg}<div class="cf-card">${f}<div class="cf-err" data-err></div></div>${attach}
  <div class="cf-row" style="margin-top:0"><button class="cf-btn pri">${ic('check', 18)} Enregistrer</button><button type="button" class="cf-btn" data-a="cancelEdit">Annuler</button>${e.type === 'login' ? `<button type="button" class="cf-btn" data-a="v:gen">${ic('dice', 18)} Régler le générateur</button>` : ''}</div></form>`;
}
function readForm(form, base){
  const o = Object.assign({}, base), fd = new FormData(form);
  TYPES[o.type].f.forEach(([k]) => { if(fd.has(k)) o[k] = String(fd.get(k)).trim(); });
  if(TYPES[o.type].f.some(f => f[0] === 'url')) o.urlPub = fd.has('urlPub');
  return o;
}

// ---- Générateur ----
const colorPw = p => [...p].map(c => /\d/.test(c) ? `<span class="d">${esc(c)}</span>` : /[^A-Za-z0-9]/.test(c) ? `<span class="s">${esc(c)}</span>` : esc(c)).join('');
function sw(label, desc, attrs, checked){ return `<label class="cf-sw"><input type="checkbox" ${attrs} ${checked ? 'checked' : ''}><span class="sw" aria-hidden="true"></span><span class="pt"><b>${label}</b><small>${desc}</small></span></label>`; }
function viewGen(b){
  const g = S.gen, say = g.mode === 'say';
  const custom = st().presets || [];
  b.innerHTML = `<div class="cf-card"><div class="cf-card-h"><h3>Ton mot de passe</h3>${info('strength')}</div><div id="cfGenOut">${genOutHtml()}</div></div>
  <div class="cf-card"><div class="cf-card-h"><h3>Modèles</h3>${info('presets')}</div>
    <div class="cf-chips" style="flex-wrap:wrap;overflow:visible;padding-bottom:0">${PRESETS.map((p, n) => `<button class="cf-chip" data-a="preset:${n}">${esc(p.n)}</button>`).join('')}${custom.map((p, n) => `<button class="cf-chip" data-a="cpreset:${n}">${ic('star', 13, 'fill')} ${esc(p.n)}</button>`).join('')}</div>
    <p class="cf-help">Touche un modèle pour régler les critères d'un coup, par exemple pour une banque ou un code Wi-Fi.</p></div>
  <div class="cf-card"><div class="cf-card-h"><h3>Critères</h3></div>
    <div class="cf-fg"><label>Type de mot de passe ${info('genmode')}</label><div class="cf-seg"><button type="button" class="${!say ? 'on' : ''}" data-a="gmode:rand">Aléatoire</button><button type="button" class="${say ? 'on' : ''}" data-a="gmode:say">Facile à taper</button></div></div>
    <div class="cf-fg"><div class="cf-len"><label style="margin:0">Longueur ${info('genlen')}</label><b id="cfLen">${g.len}</b></div><input class="cf-range" type="range" min="4" max="64" value="${g.len}" data-g="len" aria-label="Longueur"></div>
    ${sw('Majuscules', 'A B C…', 'data-g="upper"', g.upper)}
    ${say ? '' : sw('Minuscules', 'a b c…', 'data-g="lower"', g.lower)}
    ${sw('Chiffres', '1 2 3…', 'data-g="digits"', g.digits)}
    ${sw('Symboles', '! @ # $…  (certains sites les refusent)', 'data-g="sym"', g.sym)}
    ${say ? '' : sw('Éviter les caractères ambigus ' + info('genamb'), 'I l 1 O 0 o se ressemblent : on les évite pour pouvoir recopier sans erreur', 'data-g="amb"', g.amb)}
    ${say ? '' : `<div class="cf-opt"><span>Chiffres au minimum ${info('genmin')}</span><div class="cf-step"><button type="button" data-a="gstep:minD:-1" aria-label="Moins">−</button><b>${g.minD}</b><button type="button" data-a="gstep:minD:1" aria-label="Plus">+</button></div></div>
    <div class="cf-opt"><span>Symboles au minimum</span><div class="cf-step"><button type="button" data-a="gstep:minS:-1" aria-label="Moins">−</button><b>${g.minS}</b><button type="button" data-a="gstep:minS:1" aria-label="Plus">+</button></div></div>`}
    <div class="cf-row"><button class="cf-btn" data-a="savePreset">${ic('star', 17)} Enregistrer ces critères comme modèle</button></div></div>`;
  if(!S.genOut) doGen(true);
}
function genOutHtml(){
  if(!S.genOut) return '';
  const o = S.genOut;
  return `<div class="cf-pw" id="cfPwTxt">${colorPw(o.pw)}</div>${meter(o.bits)}
  <div class="cf-row"><button class="cf-btn" data-a="genCopy">${ic('copy', 17)} Copier</button><button class="cf-btn" data-a="gen">${ic('refresh', 17)} Un autre</button><button class="cf-btn pri" data-a="genSave">${ic('plus', 17)} Enregistrer</button></div>
  <p class="cf-help">« Enregistrer » te demande à quel site ou usage il sert, puis le garde chiffré dans ton coffre avec le nom que tu choisis.</p>`;
}
function doGen(silent){
  try { S.genOut = genPass(S.gen); V.data.settings.gen = Object.assign({}, S.gen); }
  catch(e){ S.genOut = null; if(!silent) toast(e.message, 'error'); const o = $('#cfGenOut'); if(o) o.innerHTML = `<div class="cf-err">${esc(e.message)}</div>`; return; }
  const o = $('#cfGenOut'); if(o) o.innerHTML = genOutHtml();
}

// ---- Audit ----
function viewAudit(b){
  const a = audit(), n = a.L.length;
  const col = a.score >= 80 ? 'var(--green)' : a.score >= 50 ? '#e0a43a' : 'var(--red)';
  const word = !n ? 'Rien à analyser' : a.score >= 90 ? 'Excellent' : a.score >= 80 ? 'Très bien' : a.score >= 50 ? 'À améliorer' : 'Fragile';
  const C = 2 * Math.PI * 62, off = C * (1 - a.score / 100);
  const grp = (title, arr, tag, k) => arr.length ? `<div class="cf-card"><div class="cf-card-h"><h3>${title} (${arr.length})</h3>${info(k)}</div><div class="cf-list" style="padding:0">${arr.map(i => `<button class="cf-it" data-a="open:${esc(i.id)}">${av(i)}<div class="t"><b>${esc(i.name)}</b><small>${esc(i.user || i.url || '')}</small></div>${tag ? `<span class="cf-tag amb">${tag(i)}</span>` : ''}<span class="chev">${ic('chev', 18)}</span></button>`).join('')}</div></div>` : '';
  const stat = (num, lab, k, c) => `<div class="cf-stat"><b style="color:${num ? c : 'var(--text)'}">${num}</b><span>${lab} ${info(k)}</span></div>`;
  b.innerHTML = `<div class="cf-card" style="text-align:center"><div class="cf-card-h" style="justify-content:center"><h3>Santé de ton coffre</h3>${info('audit')}</div>
    <div class="cf-ring"><svg width="150" height="150" viewBox="0 0 150 150"><circle cx="75" cy="75" r="62" fill="none" stroke="var(--border-2)" stroke-width="12"/><circle cx="75" cy="75" r="62" fill="none" stroke="${col}" stroke-width="12" stroke-linecap="round" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${off.toFixed(1)}"/></svg><div class="n"><b style="color:${col}">${a.score}</b><small>sur 100</small></div></div>
    <p style="font-weight:700;margin-top:10px;color:${col}">${word}</p><p class="cf-help">${n ? `Analyse de tes ${n} mot${n > 1 ? 's' : ''} de passe.` : 'Ajoute des connexions pour obtenir une note.'}</p>
    <div class="cf-stats">${stat(a.weak.length, 'faibles', 'weak', 'var(--red)')}${stat(a.reused.length, 'réutilisés', 'reused', '#e0a43a')}${stat(a.old.length, 'anciens', 'old', '#e0a43a')}${stat(a.pwned.length, 'piratés', 'pwned', 'var(--red)')}</div></div>
  <div class="cf-card"><div class="cf-card-h"><h3>Vérifier les fuites de données</h3>${info('pwned')}</div>
    <p class="cf-help" style="margin:0 0 12px">On compare tes mots de passe à une grande liste de mots de passe volés. <b>Aucun de tes mots de passe n'est envoyé.</b></p>
    <button class="cf-btn pri wide" data-a="pwned" ${n ? '' : 'disabled'}>${ic('shield', 18)} Lancer la vérification</button>
    <div id="cfPwnProg" class="cf-help">${V.pwnedDone ? 'Dernière vérification : ' + new Date(V.pwnedDone).toLocaleTimeString('fr-FR') : ''}</div></div>
  ${grp('Piratés', a.pwned, i => V.pwned[i.id].toLocaleString('fr-FR') + ' fuites', 'pwned')}${grp('Faibles', a.weak, i => estimate(i.pass).label, 'weak')}${grp('Réutilisés', a.reused, () => 'réutilisé', 'reused')}${grp('Anciens (plus de ' + oldLabel() + ')', a.old, i => ageText(i), 'old')}
  ${n && !a.pwned.length && !a.weak.length && !a.reused.length && !a.old.length ? `<div class="cf-note"><span class="cf-ok">${ic('check', 20)}</span><span>Tout est en ordre. Aucun mot de passe faible, réutilisé, ancien ou piraté repéré. Bravo !</span></div>` : ''}`;
}

// ---- Réglages ----
function viewSettings(b){
  const s = st(), q = qGet();
  const sel = (key, opts) => `<select class="cf-sel" data-s="${key}">${opts.map(o => `<option value="${o[0]}" ${s[key] === o[0] ? 'selected' : ''}>${o[1]}</option>`).join('')}</select>`;
  b.innerHTML = `<div class="cf-card"><div class="cf-card-h"><h3>Verrouillage</h3></div>
    <div class="cf-set"><div class="k"><b>Verrouillage automatique ${info('autolock')}</b><small>Le coffre se referme tout seul après ce délai sans activité.</small></div>${sel('autolock', [[1, '1 minute'], [2, '2 minutes'], [5, '5 minutes'], [15, '15 minutes'], [30, '30 minutes']])}</div>
    <div class="cf-set"><div class="k"><b>Effacer le presse-papiers ${info('clip')}</b><small>Un mot de passe copié est effacé de la mémoire après ce délai.</small></div>${sel('clip', [[15, '15 secondes'], [30, '30 secondes'], [60, '1 minute'], [0, 'Jamais']])}</div>
    <div class="cf-set"><div class="k"><b>Rappel des vieux mots de passe ${info('old')}</b><small>Le coffre te prévient quand un mot de passe n'a pas changé depuis ce délai.</small></div>${sel('old', OLD_CHOICES)}</div>
    <div class="cf-set"><div class="k"><b>Code PIN ${info('quick')}</b><small>${q.pin ? 'Activé sur cet appareil. Effacé après 5 erreurs.' : 'Ouvre le coffre avec 6 chiffres au lieu du mot de passe maître.'}</small></div><button class="cf-btn sm" data-a="${q.pin ? 'pinOff' : 'pinOn'}">${q.pin ? 'Désactiver' : 'Activer'}</button></div>
    ${bioOK() ? `<div class="cf-set"><div class="k"><b>Empreinte / Face ID ${info('quick')}</b><small>${q.bio ? 'Activé sur cet appareil.' : 'Ouvre le coffre avec ton empreinte ou ton visage.'}</small></div><button class="cf-btn sm" data-a="${q.bio ? 'bioOff' : 'bioOn'}">${q.bio ? 'Désactiver' : 'Activer'}</button></div>` : ''}
    <div class="cf-set"><div class="k"><b>Mot de passe maître ${info('master')}</b><small>Change la clé de ton coffre. Tes données restent intactes.</small></div><button class="cf-btn sm" data-a="chgMaster">Changer</button></div></div>
  <div class="cf-card"><div class="cf-card-h"><h3>Importer</h3>${info('import')}</div>
    <p class="cf-help" style="margin:0 0 4px">Récupère tes mots de passe depuis Chrome, Bitwarden, 1Password… ou une sauvegarde Henzo.</p>
    <div class="cf-row"><label class="cf-btn">${ic('upload', 17)} Fichier CSV<input type="file" accept=".csv,text/csv" hidden data-imp="csv"></label><label class="cf-btn">${ic('upload', 17)} Sauvegarde chiffrée<input type="file" accept=".json,.henzocoffre" hidden data-imp="bak"></label></div></div>
  <div class="cf-card"><div class="cf-card-h"><h3>Exporter</h3>${info('backup')}</div>
    <p class="cf-help" style="margin:0 0 4px">Garde une copie de ton coffre. La sauvegarde chiffrée est protégée par un mot de passe de ton choix.</p>
    <div class="cf-row"><button class="cf-btn pri" data-a="expBak">${ic('download', 17)} Sauvegarde chiffrée</button><button class="cf-btn dng" data-a="expCsv">${ic('download', 17)} CSV en clair</button></div></div>
  <div class="cf-card"><div class="cf-card-h"><h3>Synchronisation</h3>${info('sync')}</div>
    <p class="cf-help" style="margin:0">Chiffré sur ton appareil, copié sur Supabase pour tes autres appareils. ${lsGet('cf_dirty_' + V.uid) ? '<b style="color:#e0a43a">Des modifications attendent d\'être envoyées.</b>' : '<span class="cf-ok">Tout est à jour.</span>'}</p>
    <div class="cf-row"><button class="cf-btn" data-a="syncNow">${ic('refresh', 17)} Synchroniser maintenant</button></div></div>
  <div class="cf-card"><div class="cf-card-h"><h3>Zone sensible</h3></div>
    <p class="cf-help" style="margin:0">Supprime tout le coffre, ici et sur Supabase. Impossible à annuler.</p>
    <div class="cf-row"><button class="cf-btn dng" data-a="wipe">${ic('trash', 17)} Supprimer tout le coffre</button></div></div>`;
}

// ============================================================
// PARTAGE : lien à usage unique + envoi à un autre compte Henzo
// (voir supabase/coffre-partage.sql et partage.html)
// ============================================================
const b64u = u8 => b64(u8).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = s => { s = s.replace(/-/g, '+').replace(/_/g, '/'); while(s.length % 4) s += '='; return unb64(s); };
const cat = (a, b) => { const o = new Uint8Array(a.length + b.length); o.set(a); o.set(b, a.length); return o; };
const EC = { name: 'ECDH', namedCurve: 'P-256' };
const cleanPub = k => ({ kty: 'EC', crv: 'P-256', x: String(k.x), y: String(k.y), ext: true });
const SHARE_TTL = [['1 heure', 3600000], ['24 heures', 86400000], ['7 jours', 7 * 86400000]];
function shareErr(e){
  const m = (e && e.message) || '';
  if(e && (e.code === 'PGRST205' || e.code === 'PGRST202' || e.code === '42P01' || /coffre_|schema cache|does not exist/i.test(m))) return new Error('Le partage n\'est pas encore installé : colle supabase/coffre-partage.sql dans Supabase › SQL Editor, clique Run, puis réessaie.');
  return new Error(m || 'Erreur de partage');
}
const sharable = it => TYPES[it.type].f.filter(([k]) => k !== 'name' && it[k]).map(([k, l, kind]) => ({ k, l, s: kind === 'secret' }));
const sharePayload = (it, keys) => ({ v: 1, type: it.type, name: it.name, fields: sharable(it).filter(f => keys.includes(f.k)).map(f => ({ k: f.k, l: f.l, v: it[f.k], s: f.s })) });
async function fingerprint(pub){
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', te.encode(pub.x + '.' + pub.y)));
  return [...h.slice(0, 6)].map(b => b.toString(16).padStart(2, '0')).join('').toUpperCase().replace(/(.{4})/g, '$1 ').trim();
}
// 1) Lien à usage unique : la clé reste dans la partie « # » de l'adresse, jamais envoyée au serveur.
async function createLink(it, keys, ttl){
  const raw = rnd(32), iv = rnd(12);
  const key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt']);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, te.encode(JSON.stringify(sharePayload(it, keys)))));
  const id = b64u(rnd(16));
  const { error } = await sb.from('coffre_liens').insert({ id, user_id: V.uid, blob: b64(cat(iv, ct)), label_enc: await encJson(V.vk, { name: it.name }), expires_at: new Date(now() + ttl).toISOString() });
  if(error) throw shareErr(error);
  return location.origin + '/partage.html#' + id + '.' + b64u(raw);
}
// 2) Envoi à un compte : chiffrement à clé publique (ECDH P-256 + AES-GCM). La clé privée vit dans le coffre chiffré.
async function ensureKeys(){
  if(V.data.keys) return V.data.keys;
  const kp = await crypto.subtle.generateKey(EC, true, ['deriveKey']);
  V.data.keys = { priv: await crypto.subtle.exportKey('jwk', kp.privateKey), pub: cleanPub(await crypto.subtle.exportKey('jwk', kp.publicKey)), at: now() };
  await persist();
  await publishKey();
  return V.data.keys;
}
async function publishKey(){
  const { error } = await sb.rpc('coffre_publier_cle', { p_pub: cleanPub(V.data.keys.pub) });
  if(error) throw shareErr(error);
}
async function findRecipient(email){
  const { data, error } = await sb.rpc('coffre_trouver_cle', { p_email: email });
  if(error) throw shareErr(error);
  return data && data[0] ? data[0] : null;
}
async function sendAccount(it, keys, target){
  const eph = await crypto.subtle.generateKey(EC, true, ['deriveKey']);
  const rcp = await crypto.subtle.importKey('jwk', cleanPub(target.pub), EC, false, []);
  const aes = await crypto.subtle.deriveKey({ name: 'ECDH', public: rcp }, eph.privateKey, { name: 'AES-GCM', length: 256 }, false, ['encrypt']);
  const iv = rnd(12);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: te.encode(target.user_id) }, aes, te.encode(JSON.stringify(sharePayload(it, keys)))));
  const { error } = await sb.rpc('coffre_envoyer', { p_to: target.user_id, p_eph: cleanPub(await crypto.subtle.exportKey('jwk', eph.publicKey)), p_blob: b64(cat(iv, ct)), p_label: await encJson(V.vk, { name: it.name }) });
  if(error) throw shareErr(error);
}
async function readIncoming(row){
  const priv = await crypto.subtle.importKey('jwk', V.data.keys.priv, EC, false, ['deriveKey']);
  const eph = await crypto.subtle.importKey('jwk', cleanPub(row.eph), EC, false, []);
  const aes = await crypto.subtle.deriveKey({ name: 'ECDH', public: eph }, priv, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
  const u = unb64(row.blob);
  return JSON.parse(td.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: u.subarray(0, 12), additionalData: te.encode(V.uid) }, aes, u.subarray(12))));
}
function itemFromShare(p, from){
  const type = TYPES[p.type] ? p.type : 'login', t = now();
  const it = { id: newId(), type, name: String(p.name || 'Partagé').slice(0, 200), cr: t, up: t, pt: t, hist: [], from: String(from || '').slice(0, 200) };
  const ok = TYPES[type].f.map(f => f[0]);
  (Array.isArray(p.fields) ? p.fields : []).forEach(f => { if(f && ok.includes(f.k) && f.k !== 'name' && typeof f.v === 'string') it[f.k] = f.v.slice(0, 5000); });
  it.notes = [it.notes, 'Partagé par ' + it.from].filter(Boolean).join('\n');
  return it;
}
async function shareBadge(){
  try {
    if(!V) return;
    const { count, error } = await sb.from('coffre_partages').select('id', { count: 'exact', head: true }).eq('to_user', V.uid);
    if(!error && V){ V.inboxN = count || 0; if(S.stage === 'open') renderBody(); }
  } catch(e){}
}
async function loadShares(){
  const sh = { err: '', links: [], inbox: [], sent: [] };
  try {
    const [l, i, o] = await Promise.all([
      sb.from('coffre_liens').select('id,label_enc,created_at,expires_at,viewed_at').order('created_at', { ascending: false }).limit(50),
      sb.from('coffre_partages').select('*').eq('to_user', V.uid).order('created_at', { ascending: false }),
      sb.from('coffre_partages').select('id,to_email,label_enc,created_at').eq('from_user', V.uid).order('created_at', { ascending: false })
    ]);
    const bad = l.error || i.error || o.error; if(bad) throw shareErr(bad);
    for(const r of l.data) { let n = '?'; try { n = (await decJson(V.vk, r.label_enc)).name; } catch(e){} sh.links.push({ r, n }); }
    for(const r of o.data) { let n = '?'; try { n = (await decJson(V.vk, r.label_enc)).name; } catch(e){} sh.sent.push({ r, n }); }
    for(const r of i.data){
      let p = null, er = '';
      if(!V.data.keys) er = 'Active le partage entre comptes pour lire ce message.';
      else { try { p = await readIncoming(r); } catch(e){ er = 'Illisible (clé différente ou message abîmé).'; } }
      sh.inbox.push({ r, p, er });
    }
    V.inboxN = sh.inbox.length;
  } catch(e){ sh.err = e.message; }
  if(V) V.sh = sh;
}
async function viewShares(b){
  if(!V.sh){ b.innerHTML = '<div class="cf-card cf-empty"><p>Chargement…</p></div>'; const v = V; await loadShares(); if(V === v && S.view === 'shares') renderBody(); return; }
  const sh = V.sh;
  if(sh.err){ b.innerHTML = `<div class="cf-card"><div class="cf-err">${esc(sh.err)}</div><div class="cf-row"><button class="cf-btn" data-a="shReload">${ic('refresh', 17)} Réessayer</button></div></div>`; return; }
  const keys = V.data.keys;
  const none = t => `<p class="cf-help" style="margin:0">${t}</p>`;
  const inbox = sh.inbox.length ? sh.inbox.map(x => `<div class="cf-fl"><div class="k"><b>${esc(x.p ? x.p.name : 'Partage reçu')}</b><small style="text-transform:none;letter-spacing:0;font-weight:500">de ${esc(x.r.from_email)} · ${fmtDate(Date.parse(x.r.created_at))}${x.p ? ' · ' + (x.p.fields || []).length + ' information(s)' : ''}</small>${x.er ? `<small class="cf-err" style="text-transform:none;letter-spacing:0">${esc(x.er)}</small>` : ''}</div>${x.p ? `<button class="cf-btn sm pri" data-a="shAccept:${esc(x.r.id)}">${ic('check', 15)} Ajouter</button>` : ''}<button class="cf-btn sm" data-a="shReject:${esc(x.r.id)}">Refuser</button></div>`).join('') : none('Aucun partage reçu pour l\'instant. Quand quelqu\'un t\'enverra un mot de passe, il apparaîtra ici.');
  const sent = sh.sent.length ? sh.sent.map(x => `<div class="cf-fl"><div class="k"><b>${esc(x.n)}</b><small style="text-transform:none;letter-spacing:0;font-weight:500">à ${esc(x.r.to_email)} · ${fmtDate(Date.parse(x.r.created_at))} · pas encore ajouté</small></div><button class="cf-btn sm" data-a="shRevoke:${esc(x.r.id)}">Retirer</button></div>`).join('') : none('Rien en attente. Un envoi disparaît de cette liste quand la personne l\'ajoute à son coffre.');
  const links = sh.links.length ? sh.links.map(x => {
    const exp = Date.parse(x.r.expires_at), st = x.r.viewed_at ? `ouvert le ${new Date(x.r.viewed_at).toLocaleString('fr-FR')}` : exp < now() ? 'expiré, jamais ouvert' : `actif jusqu'au ${new Date(exp).toLocaleString('fr-FR')}`;
    return `<div class="cf-fl"><div class="k"><b>${esc(x.n)}</b><small style="text-transform:none;letter-spacing:0;font-weight:500">${esc(st)}</small></div><button class="cf-btn sm" data-a="lnDel:${esc(x.r.id)}">${x.r.viewed_at || exp < now() ? 'Effacer' : 'Révoquer'}</button></div>`;
  }).join('') : none('Aucun lien créé. Ouvre un élément puis touche « Partager » pour en créer un.');
  b.innerHTML = `<div class="cf-note">${ic('share', 20)}<span>Deux façons de partager sans écrire le mot de passe dans un message : un <b>lien qui ne marche qu'une fois</b>, ou un <b>envoi direct</b> dans le coffre d'une autre personne. Pour partager, ouvre un élément puis touche <b>Partager</b>.</span></div>
  <div class="cf-card"><div class="cf-card-h"><h3>Partage entre comptes Henzo</h3>${info('shareacc')}</div>${keys ? `<p style="font-size:.92rem">${ic('check', 16)} <b class="cf-ok">Activé.</b> On peut t'envoyer un mot de passe en tapant ton e-mail.</p><p class="cf-help">Code de vérification de ta clé ${info('fp')} : <b id="cfMyFp">…</b><br>Compare-le avec l'expéditeur (appel, message) pour être sûr que c'est bien toi.</p>` : `<p class="cf-help" style="margin:0 0 12px">Pas encore activé. Ça crée une paire de clés : la clé <b>publique</b> est enregistrée avec ton e-mail pour que d'autres puissent t'envoyer des secrets ; la clé <b>privée</b> reste dans ton coffre chiffré et ne sort jamais.</p><button class="cf-btn pri" data-a="shActivate">${ic('users', 17)} Activer le partage entre comptes</button>`}</div>
  <div class="cf-card"><div class="cf-card-h"><h3>Reçus (${sh.inbox.length})</h3></div>${inbox}</div>
  <div class="cf-card"><div class="cf-card-h"><h3>Envoyés à un compte, en attente</h3></div>${sent}</div>
  <div class="cf-card"><div class="cf-card-h"><h3>Liens à usage unique</h3>${info('sharelink')}</div>${links}</div>`;
  if(keys) fingerprint(keys.pub).then(f => { const e = $('#cfMyFp'); if(e) e.textContent = f; });
}
async function shareOpen(it){
  const fields = sharable(it);
  if(!fields.length){ toast('Rien à partager dans cet élément.', 'error'); return; }
  let target = null;
  const body = `<div class="cf-fg"><label>Comment partager ?</label>
  <label class="cf-sw"><input type="radio" name="mode" value="link" checked data-a-change="shmode"><span class="sw rad"></span><span class="pt"><b>Lien à usage unique ${info('sharelink')}</b><small>Pour n'importe qui, sans compte. Le lien meurt dès qu'il est ouvert.</small></span></label>
  <label class="cf-sw"><input type="radio" name="mode" value="account" data-a-change="shmode"><span class="sw rad"></span><span class="pt"><b>Envoyer à un compte Henzo ${info('shareacc')}</b><small>Arrive directement dans le coffre de la personne.</small></span></label></div>
  <div class="cf-fg"><label>Informations à partager</label>${fields.map(f => `<label class="cf-chk"><input type="checkbox" name="f_${f.k}" ${f.k === 'totp' ? '' : 'checked'}> ${esc(f.l)}</label>`).join('')}</div>
  <div data-sh="link" class="cf-fg"><label>Le lien expire après</label><select class="cf-sel" name="ttl">${SHARE_TTL.map((t, i) => `<option value="${t[1]}" ${i === 1 ? 'selected' : ''}>${t[0]}</option>`).join('')}</select>
  <p class="cf-help">Il ne marche qu'une fois : dès qu'il est ouvert, le contenu est effacé du serveur. La clé de déchiffrement est dans le lien lui-même, le serveur ne la voit jamais.</p></div>
  <div data-sh="account" class="cf-fg" hidden><label>E-mail du compte Henzo</label><input class="cf-inp" name="email" type="email" autocomplete="off" placeholder="nom@exemple.com">
  <p class="cf-help">La personne doit avoir activé le partage dans son coffre. Le contenu est chiffré pour elle seule.</p></div>`;
  const r = await modal('Partager « ' + (it.name || '') + ' »', body, 'Partager', async f => {
    const keys = fields.filter(x => f['f_' + x.k] === 'on').map(x => x.k);
    if(!keys.length) return 'Choisis au moins une information.';
    if(f.mode === 'account'){
      const email = String(f.email || '').trim();
      if(!/^\S+@\S+\.\S+$/.test(email)) return 'Entre un e-mail valide.';
      await ensureKeys();
      target = await findRecipient(email);
      if(!target) return 'Aucun compte Henzo avec le partage activé pour cet e-mail.';
    }
    return '';
  });
  if(!r) return;
  const keys = fields.filter(x => r['f_' + x.k] === 'on').map(x => x.k);
  if(r.mode === 'account'){
    await sendAccount(it, keys, target);
    V.sh = null;
    const fp = await fingerprint(target.pub);
    await modal('Envoyé', `<p>« ${esc(it.name)} » a été envoyé à <b>${esc(target.email)}</b>. Il apparaîtra dans l'onglet Partages de cette personne.</p><p class="cf-help">Pour être sûr que c'est la bonne personne, vérifie avec elle que le code de sa clé est : <b>${esc(fp)}</b></p>`, 'Terminé', null, { single: true });
    return;
  }
  const link = await createLink(it, keys, +r.ttl);
  V.sh = null;
  await modal('Lien prêt', `<p>Envoie ce lien à la personne (message privé). Il ne marche qu'<b>une seule fois</b> et expire. Dans l'onglet Partages, tu verras s'il a été ouvert.</p>
    <input class="cf-inp" readonly value="${esc(link)}" onfocus="this.select()">
    <div class="cf-row"><button type="button" class="cf-btn pri" data-a="copyText" data-t="${esc(link)}">${ic('copy', 17)} Copier le lien</button>${navigator.share ? `<button type="button" class="cf-btn" data-a="nativeShare" data-t="${esc(link)}">${ic('share', 17)} Envoyer…</button>` : ''}</div>`, 'Terminé', null, { single: true });
}

// ---------- Événements ----------
const scrollTop0 = () => { const w = $('#cfWrap'); if(w) w.scrollTop = 0; };
function actionNew(type, pass){
  S.edit = { id: newId(), type: type || 'login', name: '', pass: pass || '', cr: now(), up: now(), pt: now(), hist: [] }; S.view = 'edit'; renderBody(); scrollTop0();
}
async function onClick(e){
  const el = e.target.closest('[data-a]'); if(!el) return;
  const [a, arg] = el.dataset.a.split(/:(.*)/s);
  try { await actions(a, arg, el); } catch(err){ toast(err.message || 'Erreur', 'error'); }
}
async function actions(a, arg, el){
  if(a === 'close') return closePanel();
  if(a === 'lock') return lock();
  if(!V && !['bioUnlock', 'pinUnlock', 'info', 'eyeIn'].includes(a)) return;
  const cur = V && S.id ? getItem(S.id) : null;
  switch(a){
    case 'info': infoBox(arg); break;
    case 'snooze': st().snooze = now() + 7 * DAY; await persist(); renderBody(); toast('Rappel reporté de 7 jours'); break;
    case 'setType': { const f = el.closest('form'); S.edit = readForm(f, S.edit); S.edit.type = arg; renderBody(); break; }
    case 'gmode': S.gen.mode = arg; S.genOut = null; renderBody(); break;
    case 'gstep': { const [k, d] = arg.split(':'); S.gen[k] = Math.max(1, Math.min(20, (S.gen[k] | 0) + (+d))); S.genOut = null; renderBody(); break; }
    case 'v': S.view = arg; S.show = {}; if(arg === 'list'){ S.id = null; } if(arg === 'shares') V.sh = null; renderBody(); scrollTop0(); break;
    case 'f': S.filter = arg; renderBody(); break;
    case 'open': S.id = arg; S.view = 'detail'; S.show = {}; renderBody(); scrollTop0(); break;
    case 'new': actionNew(); break;
    case 'edit': S.edit = JSON.parse(JSON.stringify(cur)); S.view = 'edit'; renderBody(); scrollTop0(); break;
    case 'cancelEdit': S.view = getItem(S.edit.id) ? 'detail' : 'list'; S.edit = null; renderBody(); break;
    case 'picOpen': openViewer(cur.pics || [], +arg); break;
    case 'fileOpen': { const f = (cur.files || []).find(x => x.id === arg); if(f) saveData(f.d, f.n); break; }
    case 'openSite': openSite(cur, arg, false); break;
    case 'openCopy': openSite(cur, arg, true); break;
    case 'picDel': keepForm(); S.edit.pics = (S.edit.pics || []).filter(p => p.id !== arg); renderBody(); break;
    case 'picFirst': { keepForm(); const L = S.edit.pics || [], k = L.findIndex(p => p.id === arg); if(k > 0){ L.unshift(L.splice(k, 1)[0]); } renderBody(); break; }
    case 'fileDel': keepForm(); S.edit.files = (S.edit.files || []).filter(x => x.id !== arg); renderBody(); break;
    case 'lkAdd': keepForm(); S.edit.links = (S.edit.links || []).concat([{ id: newId(), t: '', u: '', pub: false }]); renderBody(); break;
    case 'lkDel': keepForm(); S.edit.links = (S.edit.links || []).filter(l => l.id !== arg); renderBody(); break;
    case 'eye': S.show[arg] = !S.show[arg]; renderBody(); break;
    case 'eyeIn': { const i = el.parentElement.querySelector('input'); i.type = i.type === 'password' ? 'text' : 'password'; el.innerHTML = ic(i.type === 'password' ? 'eye' : 'eyeoff', 18); break; }
    case 'copy': copy(cur[arg], 'Copié'); break;
    case 'copyH': copy(cur.hist[+arg].p, 'Copié'); break;
    case 'copyTotp': { const c = $('[data-totp]'); if(c && c.dataset.code) copy(c.dataset.code, 'Code copié'); break; }
    case 'share': await shareOpen(cur); break;
    case 'shReload': V.sh = null; renderBody(); break;
    case 'shActivate': await ensureKeys(); toast('Partage entre comptes activé'); V.sh = null; renderBody(); break;
    case 'shAccept': {
      const x = V.sh.inbox.find(y => y.r.id === arg); if(!x || !x.p) break;
      V.data.items.push(itemFromShare(x.p, x.r.from_email)); await persist();
      const { error } = await sb.from('coffre_partages').delete().eq('id', arg); if(error) throw shareErr(error);
      toast('Ajouté à ton coffre'); V.sh = null; V.inboxN = Math.max(0, (V.inboxN || 1) - 1); renderBody(); break; }
    case 'shReject': { if(!await confirmBox('Refuser et effacer ce partage ?')) break;
      const { error } = await sb.from('coffre_partages').delete().eq('id', arg); if(error) throw shareErr(error);
      V.sh = null; V.inboxN = Math.max(0, (V.inboxN || 1) - 1); renderBody(); break; }
    case 'shRevoke': { const { error } = await sb.from('coffre_partages').delete().eq('id', arg); if(error) throw shareErr(error); toast('Partage retiré'); V.sh = null; renderBody(); break; }
    case 'lnDel': { const { error } = await sb.from('coffre_liens').delete().eq('id', arg); if(error) throw shareErr(error); toast('Lien supprimé'); V.sh = null; renderBody(); break; }
    case 'copyText': copy(el.dataset.t, 'Lien copié'); break;
    case 'nativeShare': try { await navigator.share({ title: 'Partage sécurisé', url: el.dataset.t }); } catch(e){} break;
    case 'fav': cur.fav = !cur.fav; cur.up = now(); await persist(); renderBody(); break;
    case 'trash': cur.del = now(); cur.up = now(); await persist(); syncPublic(cur); S.view = 'list'; S.id = null; renderBody(); toast('Déplacé dans la corbeille (30 jours).'); break;
    case 'restore': delete cur.del; cur.up = now(); await persist(); syncPublic(cur); S.view = 'list'; S.filter = 'all'; renderBody(); break;
    case 'purge': if(!await confirmBox('Supprimer définitivement ? Impossible de revenir en arrière.')) break;
      V.data.items = V.data.items.map(i => i.id === cur.id ? { id: i.id, gone: true, up: now() } : i); await persist(); syncPublic({ id: cur.id, gone: true }); S.view = 'list'; S.id = null; renderBody(); break;
    case 'genIn': {
      const f = el.closest('form'), r = genPass(S.gen), i = f.querySelector('[name=pass]');
      i.value = r.pw; i.type = 'text'; el.parentElement.querySelector('[data-a=eyeIn]').innerHTML = ic('eyeoff', 18); $('#cfEdM').innerHTML = meter(r.bits); break; }
    case 'gen': doGen(); break;
    case 'genCopy': copy(S.genOut.pw, 'Mot de passe copié'); break;
    case 'genSave': actionNew('login', S.genOut.pw); toast('Donne un nom au site ou à l\'usage, puis enregistre.'); break;
    case 'preset': S.gen = Object.assign({}, GEN_DEF, PRESETS[+arg].o); S.genOut = null; renderBody(); break;
    case 'cpreset': S.gen = Object.assign({}, GEN_DEF, st().presets[+arg].o); S.genOut = null; renderBody(); break;
    case 'savePreset': {
      const r = await modal('Enregistrer ces critères', '<div class="cf-fg"><label>Nom de l\'usage</label><input class="cf-inp" name="n" required maxlength="30" placeholder="Ex. Banque, Wi-Fi, Réseaux sociaux"><p class="cf-help">Ces critères apparaîtront ensuite dans « Modèles », avec une étoile.</p></div>', 'Enregistrer');
      if(!r) break; st().presets = (st().presets || []).concat([{ n: r.n.trim() || 'Mon usage', o: Object.assign({}, S.gen) }]); await persist(); renderBody(); break; }
    case 'pwned': {
      const p = $('#cfPwnProg'); if(p) p.textContent = 'Vérification…';
      try { await checkPwned(); } catch(err){ toast('Vérification impossible : ' + (err.message || 'hors ligne'), 'error'); break; }
      renderBody(); break; }
    case 'pinOn': {
      const r = await modal('Code PIN (cet appareil)', pwdIn('p1', 'PIN de 6 à 10 chiffres', 'inputmode="numeric" pattern="[0-9]*" maxlength="10"') + pwdIn('p2', 'Répète le PIN', 'inputmode="numeric" pattern="[0-9]*" maxlength="10"') + '<p style="font-size:12px;color:var(--muted)">5 erreurs et le PIN est effacé. Un PIN est plus faible qu\'un mot de passe : réserve-le à ton téléphone personnel.</p>', 'Activer',
        f => !/^\d{6,10}$/.test(f.p1) ? 'Le PIN doit faire 6 à 10 chiffres.' : f.p1 !== f.p2 ? 'Les deux PIN sont différents.' : /^(\d)\1+$|123456|654321/.test(f.p1) ? 'PIN trop simple.' : '');
      if(!r) break; await pinEnable(r.p1); toast('PIN activé'); renderBody(); break; }
    case 'pinOff': { const q = qGet(); delete q.pin; qSet(q); renderBody(); break; }
    case 'bioOn': await bioEnable(); toast('Empreinte / Face ID activé'); renderBody(); break;
    case 'bioOff': { const q = qGet(); delete q.bio; qSet(q); renderBody(); break; }
    case 'chgMaster': {
      const r = await modal('Changer le mot de passe maître', pwdIn('o', 'Mot de passe actuel') + pwdIn('n1', 'Nouveau mot de passe maître', 'autocomplete="new-password"') + pwdIn('n2', 'Répète le nouveau'), 'Changer',
        async f => !(await verifyMaster(f.o)) ? 'Mot de passe actuel incorrect.' : f.n1.length < 10 ? 'Au moins 10 caractères.' : estimate(f.n1).bits < 50 ? 'Trop faible : ajoute des mots ou des caractères.' : f.n1 !== f.n2 ? 'Les deux sont différents.' : '');
      if(!r) break;
      const salt = rnd(16), kek = await kdf(r.n1, salt, KDF_ITER);
      V.masterChanging = true; V.rec.kdf_salt = b64(salt); V.rec.kdf_iter = KDF_ITER; V.rec.wrapped_vk = await aesEnc(kek, await vkRaw(V.vk));
      await persist(); V.masterChanging = false; toast('Mot de passe maître changé.'); break; }
    case 'expBak': {
      const r = await modal('Sauvegarde chiffrée', '<p style="font-size:13px;color:var(--muted)">Choisis un mot de passe pour ce fichier (peut être différent du maître).</p>' + pwdIn('p1', 'Mot de passe de la sauvegarde', 'autocomplete="new-password"') + pwdIn('p2', 'Répète'), 'Exporter',
        f => f.p1.length < 8 ? 'Au moins 8 caractères.' : f.p1 !== f.p2 ? 'Les deux sont différents.' : '');
      if(!r) break;
      const salt = rnd(16), key = await kdf(r.p1, salt, KDF_ITER);
      const data = await encJson(key, { items: V.data.items.filter(i => !i.gone && !i.del) });
      download('henzo-coffre-' + stamp() + '.henzocoffre', JSON.stringify({ fmt: 'henzo-coffre', v: 1, salt: b64(salt), iter: KDF_ITER, data }), 'application/json'); break; }
    case 'expCsv': {
      const r = await modal('Export en clair', '<div class="cf-warn">Ce fichier contiendra tous tes mots de passe lisibles par n\'importe qui. Supprime-le après usage.</div>' + pwdIn('m', 'Mot de passe maître pour confirmer'), 'Exporter', async f => (await verifyMaster(f.m)) ? '' : 'Mot de passe incorrect.');
      if(!r) break;
      const L = live().filter(i => i.type === 'login' || i.type === 'note');
      const csv = ['name,url,username,password,totp,notes'].concat(L.map(i => [i.name, i.url, i.user, i.pass, i.totp, i.notes].map(csvCell).join(','))).join('\n');
      download('henzo-coffre-' + stamp() + '.csv', csv, 'text/csv'); break; }
    case 'syncNow': try { await persist(); toast(S.sync === 'ok' ? 'Synchronisé' : 'Hors ligne'); } catch(err){ toast(err.message, 'error'); } renderBody(); break;
    case 'wipe': {
      const r = await modal('Supprimer tout le coffre', '<div class="cf-warn">Efface tous tes éléments, ici et sur Supabase. Impossible à annuler.</div><div class="cf-fg"><label>Tape SUPPRIMER pour confirmer</label><input class="cf-inp" name="c"></div>' + pwdIn('m', 'Mot de passe maître'), 'Tout supprimer',
        async f => f.c !== 'SUPPRIMER' ? 'Tape exactement SUPPRIMER.' : !(await verifyMaster(f.m)) ? 'Mot de passe incorrect.' : '');
      if(!r) break;
      const { error } = await sb.from('coffre').delete().eq('user_id', V.uid); if(error) throw error;
      ['cf_rec_', 'cf_remote_', 'cf_dirty_', 'cf_q_'].forEach(p => lsDel(p + V.uid));
      toast('Coffre supprimé.'); V = null; S.stage = 'loading'; render(); loadRecord().then(x => { S.stage = x; render(); }); break; }
    case 'bioUnlock': try { await bioUnlock(); } catch(err){ const m = $('[data-err]'); if(m) m.textContent = err.message || 'Échec'; } break;
    case 'pinUnlock': {
      const r = await modal('Code PIN', pwdIn('p', 'Ton PIN', 'inputmode="numeric" maxlength="10"'), 'Déverrouiller', async f => { try { await pinUnlock(f.p); return ''; } catch(err){ return err.message; } });
      if(!r){ const q = qGet(); if(!q.pin) renderBody(); }
      break; }
  }
}
async function onFormSubmit(e){
  const f = e.target.closest('form[data-f]'); if(!f) return;
  e.preventDefault();
  const err = f.querySelector('[data-err]'), say = m => { if(err) err.textContent = m; };
  const btn = f.querySelector('button:not([type])'); if(btn) btn.disabled = true;
  try {
    if(f.dataset.f === 'setup'){
      const fd = new FormData(f), m1 = fd.get('m1') || '', m2 = fd.get('m2') || '';
      if(m1.length < 10) return say('Au moins 10 caractères.');
      if(estimate(m1).bits < 50) return say('Trop faible : une phrase de plusieurs mots est idéale.');
      if(m1 !== m2) return say('Les deux ne correspondent pas.');
      if(!fd.get('ack')) return say('Coche la case pour confirmer.');
      say('Création du coffre…'); await newVault(m1); ctx.rec = V.rec; ctx.onCloud = V.onCloud; S.stage = 'open'; S.view = 'list'; startTimers(); render();
    } else if(f.dataset.f === 'unlock'){
      say('Déverrouillage…'); await unlockMaster(new FormData(f).get('m') || '');
    } else if(f.dataset.f === 'edit'){
      let it = readForm(f, S.edit);
      if(!it.name) return say('Donne un nom.');
      if(it.totp){ try { await totpCode(it.totp); } catch(x){ return say('Clé 2FA invalide.'); } }
      it.links = (it.links || []).filter(l => (l.u || '').trim() || (l.t || '').trim());
      for(const l of it.links){ if(!safeUrl(l.u)) return say('Un des liens est incomplet : l\'adresse doit commencer par http:// ou https://'); }
      if(!it.pics || !it.pics.length) delete it.pics; if(!it.files || !it.files.length) delete it.files; if(!it.links.length) delete it.links;
      const old = getItem(it.id);
      if(old && old.type === 'login' && old.pass && it.pass !== old.pass){ it.hist = [{ p: old.pass, t: old.pt || old.up }].concat(old.hist || []).slice(0, 20); it.pt = now(); }
      if(!old && it.pass) it.pt = now();
      it.up = now();
      if(old) V.data.items = V.data.items.map(i => i.id === it.id ? it : i); else V.data.items.push(it);
      await persist(); syncPublic(it); S.id = it.id; S.view = 'detail'; S.edit = null; S.show = {}; renderBody(); toast('Enregistré');
    }
  } catch(x){ say(x.message || 'Erreur'); }
  finally { if(btn) btn.disabled = false; }
}
function onInput(e){
  const t = e.target;
  if(t.dataset && t.dataset.lk){ lkSet(t); return; }
  if(t.id === 'cfQ'){ S.q = t.value; const l = $('#cfList'); if(l) l.innerHTML = listHtml(); return; }
  if(t.dataset.strength === '1'){ const m = $('#cfSetM'); if(m) m.innerHTML = t.value ? meter(estimate(t.value).bits) : ''; return; }
  if(t.dataset.strength === 'pass'){ const m = $('#cfEdM'); if(m) m.innerHTML = t.value ? meter(estimate(t.value).bits) : ''; return; }
  if(t.dataset.g === 'len'){ const l = $('#cfLen'); if(l) l.textContent = t.value; }
}
function onChange(e){
  const t = e.target;
  if(t.dataset && t.dataset.lk){ lkSet(t); return; }
  if(t.dataset && t.dataset.cfpic !== undefined){ const l = [...(t.files || [])]; t.value = ''; addPics(l); return; }
  if(t.dataset && t.dataset.cffile !== undefined){ const l = [...(t.files || [])]; t.value = ''; addFiles(l); return; }
  if(t.dataset.g){
    const k = t.dataset.g;
    S.gen[k] = t.type === 'checkbox' ? t.checked : t.type === 'number' || t.type === 'range' ? +t.value : t.value;
    if(k === 'mode'){ S.genOut = null; renderBody(); return; }
    doGen(); return;
  }
  if(t.dataset.s){ st()[t.dataset.s] = +t.value; persist().catch(() => {}); bump(); return; }
  if(t.dataset.aChange === 'shmode'){ const f = t.closest('form'); const acc = f.querySelector('[name=mode]:checked').value === 'account'; f.querySelector('[data-sh=link]').hidden = acc; f.querySelector('[data-sh=account]').hidden = !acc; return; }
  if(t.dataset.aChange === 'type'){ const f = t.closest('form'); S.edit = readForm(f, S.edit); S.edit.type = t.value; renderBody(); return; }
  if(t.dataset.imp && t.files && t.files[0]) doImport(t.dataset.imp, t.files[0]);
}
async function doImport(kind, file){
  try {
    const text = await file.text();
    if(kind === 'csv'){
      const r = importCsv(text); await persist(); toast(r.added + ' ajouté(s)' + (r.skipped ? ', ' + r.skipped + ' doublon(s) ignoré(s)' : '') + '. Supprime le fichier CSV de ton appareil.');
    } else {
      let j; try { j = JSON.parse(text); } catch(e){ throw new Error('Fichier de sauvegarde illisible.'); }
      if(j.fmt !== 'henzo-coffre') throw new Error('Ce n\'est pas une sauvegarde Henzo.');
      const r = await modal('Sauvegarde chiffrée', pwdIn('p', 'Mot de passe de la sauvegarde'), 'Importer', async f => { try { j.__d = await decJson(await kdf(f.p, unb64(j.salt), j.iter), j.data); return ''; } catch(e){ return 'Mot de passe incorrect.'; } });
      if(!r) return;
      const before = items().length; V.data = mergeData(V.data, { items: j.__d.items || [] }); await persist();
      toast((items().length - before) + ' élément(s) importé(s).');
    }
    renderBody();
  } catch(err){ toast(err.message || 'Import impossible', 'error'); }
}
document.addEventListener('submit', e => { if(e.target.closest && e.target.closest('#cfWrap')) onFormSubmit(e); }, true);

// ---------- Boutons dans les menus ----------
function buttons(){
  const th = document.querySelector('.drawer-nav.ag-theme-btn');
  if(th && !document.querySelector('.drawer-nav.cf-drawer')){
    const b = document.createElement('button'); b.className = 'drawer-nav cf-drawer';
    b.innerHTML = `<span class="nav-icon">${ICON}</span><span>Coffre-fort</span>`;
    b.onclick = () => { if(typeof closeDrawer === 'function') closeDrawer(); openPanel(); };
    th.parentElement.insertBefore(b, th);
  }
  const side = document.getElementById('agSide');
  if(side && !side.querySelector('.cf-side')){
    const b = document.createElement('button'); b.className = 'ag-side-it cf-side';
    b.innerHTML = `<span class="si">${ICON.replace('width="16" height="16"', 'width="18" height="18"')}</span><span class="sl">Coffre-fort</span>`;
    b.onclick = () => openPanel();
    const home = side.querySelector('.ag-side-it[data-tab="dash"]');
    if(home) home.insertAdjacentElement('afterend', b); else side.insertBefore(b, side.firstChild);
  }
  const um = document.querySelector('.user-menu-items');
  if(um && !um.querySelector('.cf-um')){
    const b = document.createElement('button'); b.className = 'cf-um';
    b.innerHTML = `<span class="icon">${ICON}</span><span>Coffre-fort</span>`;
    b.onclick = () => { if(typeof closeUserMenu === 'function') closeUserMenu(); openPanel(); };
    um.insertBefore(b, um.firstChild);
  }
}
const timer = setInterval(() => { buttons(); if(document.querySelector('.cf-drawer') && document.querySelector('.cf-um') && (!document.getElementById('agSide') || document.querySelector('.cf-side'))) clearInterval(timer); }, 1000);

window.CF = { open: openPanel, generate: genPass, estimate, _totp: totpCode };
})();
