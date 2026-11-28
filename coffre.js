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
const meter = (bits) => { const e = bitsLabel(bits); return `<div class="cf-meter"><i style="width:${Math.min(100, bits / 1.2)}%;background:${e.col}"></i></div><small style="color:${e.col}">${e.label} · ≈ ${e.bits} bits</small>`; };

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
  const data = { v: 1, items: [], settings: { autolock: 2, clip: 30, presets: [], gen: Object.assign({}, GEN_DEF) } };
  const rec = { kdf_salt: b64(salt), kdf_iter: KDF_ITER, wrapped_vk: await aesEnc(kek, await vkRaw(vk)), blob: await encJson(vk, data), version: 0 };
  V = { uid: ctx.uid, vk, data, rec, cv: 0, onCloud: false, pwned: {} };
  await persist();
}
async function unlockWith(vk, rec){
  const data = await decJson(vk, rec.blob);
  data.items = data.items || []; data.settings = Object.assign({ autolock: 2, clip: 30, presets: [], gen: Object.assign({}, GEN_DEF) }, data.settings || {});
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
function audit(){
  const L = live().filter(i => i.type === 'login' && i.pass);
  const byPass = {}; L.forEach(i => { (byPass[i.pass] = byPass[i.pass] || []).push(i); });
  const reused = L.filter(i => byPass[i.pass].length > 1);
  const weak = L.filter(i => estimate(i.pass).bits < 45);
  const old = L.filter(i => now() - (i.pt || i.cr || i.up) > 365 * DAY);
  const pwned = L.filter(i => V.pwned[i.id] > 0);
  let pen = 0; L.forEach(i => { pen += Math.max(V.pwned[i.id] > 0 ? 1 : 0, byPass[i.pass].length > 1 ? 0.8 : 0, estimate(i.pass).bits < 45 ? 0.7 : 0, now() - (i.pt || i.cr || i.up) > 365 * DAY ? 0.3 : 0); });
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
// ============================================================
const CSS = `
#cfWrap{position:fixed;inset:0;z-index:100000;background:var(--bg);color:var(--text);font-family:Inter,system-ui,sans-serif;display:flex;flex-direction:column}
#cfWrap *{box-sizing:border-box}
.cf-top{display:flex;align-items:center;gap:8px;padding:12px 16px;border-bottom:1px solid var(--border);background:var(--card)}
.cf-top h2{flex:1;margin:0;font-size:16px;font-weight:700;display:flex;align-items:center;gap:8px}
.cf-nav{display:flex;gap:6px;overflow-x:auto;padding:8px 16px;border-bottom:1px solid var(--border);background:var(--card)}
.cf-main{flex:1;overflow-y:auto;padding:16px;-webkit-overflow-scrolling:touch}
.cf-in{max-width:720px;margin:0 auto}
.cf-btn{border:1px solid var(--border);background:var(--card);color:var(--text);padding:9px 14px;border-radius:12px;font:600 13px Inter,sans-serif;cursor:pointer}
.cf-btn:hover{border-color:var(--accent)}
.cf-btn.pri{background:var(--accent);border-color:var(--accent);color:#fff}
.cf-btn.dng{color:var(--red);border-color:color-mix(in srgb,var(--red) 40%,transparent)}
.cf-btn.sm{padding:6px 10px;font-size:12px;border-radius:10px}
.cf-ic{width:36px;height:36px;display:grid;place-items:center;padding:0;border-radius:11px}
.cf-card{background:var(--card);border:1px solid var(--border);border-radius:16px;padding:14px;margin-bottom:12px}
.cf-card h3{margin:0 0 10px;font-size:14px}
.cf-lbl{display:block;font-size:12px;color:var(--muted);margin:10px 0 4px}
.cf-inp,.cf-sel,.cf-area{width:100%;padding:11px 12px;border-radius:12px;border:1px solid var(--border);background:var(--bg);color:var(--text);font:14px Inter,sans-serif}
.cf-area{min-height:90px;resize:vertical}
.cf-inp:focus,.cf-sel:focus,.cf-area:focus{outline:none;border-color:var(--accent)}
.cf-row{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:12px}
.cf-row.end{justify-content:flex-end}
.cf-field{display:flex;gap:6px;align-items:center}
.cf-field .cf-inp{flex:1}
.cf-chips{display:flex;gap:6px;overflow-x:auto;padding:2px 0 10px}
.cf-chip{flex:none;padding:6px 12px;border-radius:99px;border:1px solid var(--border);background:var(--card);color:var(--muted);font:600 12px Inter,sans-serif;cursor:pointer}
.cf-chip.on{background:var(--accent);border-color:var(--accent);color:#fff}
.cf-it{display:flex;align-items:center;gap:12px;padding:11px 12px;border-radius:14px;cursor:pointer;border:1px solid transparent}
.cf-it:hover{background:var(--card);border-color:var(--border)}
.cf-av{width:38px;height:38px;border-radius:11px;display:grid;place-items:center;font-weight:700;color:#fff;flex:none}
.cf-it .t{flex:1;min-width:0}
.cf-it .t b{display:block;font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.cf-it .t small{color:var(--muted);font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;display:block}
.cf-tag{font-size:10px;padding:2px 7px;border-radius:99px;background:color-mix(in srgb,var(--red) 18%,transparent);color:var(--red);font-weight:700}
.cf-meter{height:6px;border-radius:99px;background:var(--border);overflow:hidden;margin-top:8px}
.cf-meter i{display:block;height:100%;border-radius:99px;transition:width .2s}
.cf-pw{font:600 18px ui-monospace,Menlo,monospace;word-break:break-all;padding:12px;border-radius:12px;background:var(--bg);border:1px dashed var(--border);margin:8px 0}
.cf-val{font:14px ui-monospace,Menlo,monospace;word-break:break-all;white-space:pre-wrap}
.cf-fl{display:flex;align-items:center;gap:8px;padding:10px 0;border-bottom:1px solid var(--border)}
.cf-fl:last-child{border:0}
.cf-fl .k{flex:1;min-width:0}
.cf-fl .k small{display:block;color:var(--muted);font-size:11px;margin-bottom:2px}
.cf-code{font:700 26px ui-monospace,Menlo,monospace;letter-spacing:3px;color:var(--accent)}
.cf-center{max-width:380px;margin:8vh auto 0;text-align:center}
.cf-center h2{margin:12px 0 6px}
.cf-center p{color:var(--muted);font-size:13px;line-height:1.5}
.cf-err{color:var(--red);font-size:13px;margin-top:8px;min-height:1px}
.cf-ok{color:var(--green)}
.cf-modal{position:absolute;inset:0;background:rgba(0,0,0,.6);display:grid;place-items:center;padding:16px;z-index:5}
.cf-mbox{background:var(--card);border:1px solid var(--border);border-radius:18px;padding:18px;width:100%;max-width:400px;max-height:90vh;overflow:auto}
.cf-mbox h3{margin:0 0 6px}
.cf-grid2{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.cf-chk{display:flex;align-items:center;gap:8px;font-size:13px;margin:6px 0}
.cf-score{font:800 44px Inter,sans-serif}
.cf-fab{position:fixed;right:18px;bottom:18px;z-index:6;width:54px;height:54px;border-radius:18px;font-size:28px;line-height:1;box-shadow:var(--shadow-lg)}
.cf-sync{font-size:11px;color:var(--muted)}
.cf-warn{background:color-mix(in srgb,#e0a43a 14%,transparent);border:1px solid color-mix(in srgb,#e0a43a 40%,transparent);padding:10px 12px;border-radius:12px;font-size:12.5px;line-height:1.5;margin:10px 0}
`;
function injectCss(){ if(!$('#cfCss')){ const s = document.createElement('style'); s.id = 'cfCss'; s.textContent = CSS; document.head.appendChild(s); } }
const ICON = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/><circle cx="12" cy="15.5" r="1.3"/></svg>';
const hue = s => { let h = 0; for(const c of String(s)) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };
const av = i => `<div class="cf-av" style="background:hsl(${hue(i.name || '?')} 45% 42%)">${esc((i.name || '?').trim().charAt(0).toUpperCase() || '?')}</div>`;

function modal(title, body, ok, validate){
  return new Promise(res => {
    const m = document.createElement('div'); m.className = 'cf-modal';
    m.innerHTML = `<form class="cf-mbox" autocomplete="off"><h3>${esc(title)}</h3>${body}<div class="cf-err" data-err></div><div class="cf-row end"><button type="button" class="cf-btn" data-x>Annuler</button><button class="cf-btn pri">${esc(ok || 'OK')}</button></div></form>`;
    const f = $('form', m), close = v => { m.remove(); res(v); };
    $('[data-x]', m).onclick = () => close(null);
    m.addEventListener('keydown', e => { if(e.key === 'Escape'){ e.stopPropagation(); close(null); } });
    f.onsubmit = async e => {
      e.preventDefault();
      const fd = Object.fromEntries(new FormData(f)); fd.__form = f;
      if(validate){ try { const er = await validate(fd); if(er){ $('[data-err]', m).textContent = er; return; } } catch(x){ $('[data-err]', m).textContent = x.message || 'Erreur'; return; } }
      close(fd);
    };
    ($('#cfWrap') || document.body).appendChild(m);
    const fi = $('input,textarea,select', m); if(fi) fi.focus();
  });
}
const pwdIn = (name, label, extra) => `<label class="cf-lbl">${esc(label)}</label><input class="cf-inp" type="password" name="${name}" autocomplete="off" ${extra || ''}>`;
const confirmBox = async msg => (typeof agConfirm === 'function' ? agConfirm(msg) : window.confirm(msg));

// ---------- Rendu ----------
function openPanel(){
  injectCss(); S.open = true; S.stage = 'loading';
  let w = $('#cfWrap'); if(w) w.remove();
  w = document.createElement('div'); w.id = 'cfWrap'; document.body.appendChild(w);
  w.addEventListener('click', onClick); w.addEventListener('input', onInput); w.addEventListener('change', onChange);
  w.addEventListener('pointerdown', bump); w.addEventListener('keydown', bump);
  w.addEventListener('keydown', e => { if(e.key === 'Escape' && !$('.cf-modal')) closePanel(); });
  render();
  loadRecord().then(r => { S.stage = r; render(); });
}
function closePanel(){
  S.open = false; if(V) lock(); V = null;
  clearInterval(tickT); const w = $('#cfWrap'); if(w) w.remove();
}
function top(){
  const open = S.stage === 'open';
  const sync = S.sync === 'off' ? 'hors ligne' : S.sync === 'err' ? 'erreur de synchro' : S.sync === 'ok' ? 'synchronisé' : '';
  return `<div class="cf-top"><h2>${ICON} Coffre-fort ${open && sync ? `<span class="cf-sync" id="cfSync">· ${sync}</span>` : '<span class="cf-sync" id="cfSync"></span>'}</h2>
  <button class="cf-btn cf-ic" data-a="close" aria-label="Fermer">✕</button></div>
  ${open ? `<div class="cf-nav">${[['list', 'Éléments'], ['gen', 'Générateur'], ['audit', 'Audit'], ['shares', 'Partages' + (V && V.inboxN ? ' (' + V.inboxN + ')' : '')], ['settings', 'Réglages']].map(n => `<button class="cf-chip ${S.view === n[0] || (n[0] === 'list' && ['detail', 'edit'].includes(S.view)) ? 'on' : ''}" data-a="v:${n[0]}">${n[1]}</button>`).join('')}<button class="cf-chip" data-a="lock">🔒 Verrouiller</button></div>` : ''}`;
}
function renderBar(){ const s = $('#cfSync'); if(s) s.textContent = S.sync === 'off' ? '· hors ligne' : S.sync === 'err' ? '· erreur de synchro' : S.sync === 'ok' ? '· synchronisé' : ''; }
function render(){
  const w = $('#cfWrap'); if(!w) return;
  w.querySelectorAll(':scope > .cf-top, :scope > .cf-nav, :scope > .cf-main, :scope > .cf-fab').forEach(n => n.remove());
  w.insertAdjacentHTML('afterbegin', top() + '<div class="cf-main"><div class="cf-in" id="cfBody"></div></div>');
  renderBody();
}
function renderBody(){
  const b = $('#cfBody'); if(!b) return;
  const nv = $('#cfWrap > .cf-nav');
  if(nv){ const t = document.createElement('div'); t.innerHTML = top(); const nn = t.querySelector('.cf-nav'); if(nn) nv.replaceWith(nn); }
  const fab = $('#cfWrap > .cf-fab'); if(fab) fab.remove();
  const st_ = S.stage;
  if(st_ === 'loading'){ b.innerHTML = '<div class="cf-center"><p>Chargement…</p></div>'; return; }
  if(st_ === 'login'){ b.innerHTML = '<div class="cf-center"><h2>Connexion requise</h2><p>Connecte-toi à la Super App pour utiliser ton coffre.</p></div>'; return; }
  if(st_ === 'offline'){ b.innerHTML = '<div class="cf-center"><h2>Hors ligne</h2><p>Le coffre n\'a pas encore été ouvert sur cet appareil. Reconnecte-toi à internet une première fois.</p></div>'; return; }
  if(st_ === 'nosql'){ b.innerHTML = '<div class="cf-center"><h2>Une dernière étape</h2><p>La table du coffre n\'existe pas encore. Dans Supabase › SQL Editor, colle le contenu du fichier <b>supabase/coffre.sql</b> et clique sur Run, puis rouvre le coffre.</p></div>'; return; }
  if(st_ === 'setup'){
    b.innerHTML = `<form class="cf-center" data-f="setup" autocomplete="off"><div style="font-size:42px">🔐</div><h2>Crée ton mot de passe maître</h2>
    <p>C'est la seule clé de ton coffre. Il est transformé en clé de chiffrement sur cet appareil : Supabase et moi ne le voyons jamais.</p>
    <input class="cf-inp" type="password" name="m1" placeholder="Mot de passe maître (une phrase longue, c'est idéal)" autocomplete="new-password" data-strength="1">
    <div id="cfSetM"></div>
    <input class="cf-inp" type="password" name="m2" placeholder="Répète-le" style="margin-top:10px" autocomplete="new-password">
    <div class="cf-warn" style="text-align:left"><label class="cf-chk"><input type="checkbox" name="ack"> Je comprends que si je l'oublie, personne ne pourra récupérer mes données.</label></div>
    <button class="cf-btn pri" style="width:100%">Créer mon coffre</button><div class="cf-err" data-err></div></form>`;
    return;
  }
  if(st_ === 'locked'){
    const q = qGet();
    b.innerHTML = `<form class="cf-center" data-f="unlock" autocomplete="off"><div style="font-size:42px">🔒</div><h2>Coffre verrouillé</h2>
    ${S.msg ? `<p>${esc(S.msg)}</p>` : '<p>Entre ton mot de passe maître.</p>'}
    <input class="cf-inp" type="password" name="m" placeholder="Mot de passe maître" autocomplete="off" autofocus>
    <button class="cf-btn pri" style="width:100%;margin-top:10px">Déverrouiller</button>
    <div class="cf-row" style="justify-content:center">${q.bio ? '<button type="button" class="cf-btn" data-a="bioUnlock">Empreinte / Face ID</button>' : ''}${q.pin ? '<button type="button" class="cf-btn" data-a="pinUnlock">Code PIN</button>' : ''}</div>
    <div class="cf-err" data-err></div></form>`;
    setTimeout(() => { const i = $('input[name=m]'); if(i) i.focus(); }, 50);
    return;
  }
  // stage open
  if(S.view === 'list') return viewList(b);
  if(S.view === 'detail') return viewDetail(b);
  if(S.view === 'edit') return viewEdit(b);
  if(S.view === 'gen') return viewGen(b);
  if(S.view === 'audit') return viewAudit(b);
  if(S.view === 'shares') return viewShares(b);
  if(S.view === 'settings') return viewSettings(b);
}

// ---- Liste ----
function filtered(){
  const q = S.q.trim().toLowerCase();
  return items().filter(i => {
    if(S.filter === 'trash') return !!i.del;
    if(i.del) return false;
    if(S.filter === 'fav' && !i.fav) return false;
    if(['login', 'card', 'note', 'identity'].includes(S.filter) && i.type !== S.filter) return false;
    if(!q) return true;
    return [i.name, i.url, i.user, i.email, i.fullname, i.notes].some(v => String(v || '').toLowerCase().includes(q));
  }).sort((a, b) => (b.fav ? 1 : 0) - (a.fav ? 1 : 0) || String(a.name || '').localeCompare(String(b.name || ''), 'fr'));
}
function listHtml(){
  const L = filtered();
  if(!L.length) return `<div class="cf-center"><p>${S.filter === 'trash' ? 'La corbeille est vide.' : S.q ? 'Aucun résultat.' : 'Ton coffre est vide. Appuie sur + pour ajouter un élément ou ouvre le générateur.'}</p></div>`;
  const a = audit();
  return L.map(i => {
    const flag = i.type === 'login' && i.pass ? (V.pwned[i.id] > 0 ? 'piraté' : a.byPass[i.pass] && a.byPass[i.pass].length > 1 ? 'réutilisé' : estimate(i.pass).bits < 45 ? 'faible' : '') : '';
    return `<div class="cf-it" data-a="open:${esc(i.id)}">${av(i)}<div class="t"><b>${i.fav ? '★ ' : ''}${esc(i.name || 'Sans nom')}</b><small>${esc(i.user || i.email || i.url || TYPES[i.type].l)}</small></div>${flag ? `<span class="cf-tag">${flag}</span>` : ''}</div>`;
  }).join('');
}
function viewList(b){
  b.innerHTML = `<input class="cf-inp" id="cfQ" type="search" placeholder="Rechercher…" value="${esc(S.q)}" style="margin-bottom:10px">
  <div class="cf-chips">${FILTERS.map(f => `<button class="cf-chip ${S.filter === f[0] ? 'on' : ''}" data-a="f:${f[0]}">${f[1]}</button>`).join('')}</div><div id="cfList">${listHtml()}</div>`;
  $('#cfWrap').insertAdjacentHTML('beforeend', '<button class="cf-btn pri cf-fab" data-a="new" aria-label="Ajouter">+</button>');
}

// ---- Détail ----
function viewDetail(b){
  const i = getItem(S.id); if(!i){ S.view = 'list'; return renderBody(); }
  const T = TYPES[i.type];
  let rows = '';
  T.f.forEach(([k, l, kind]) => {
    if(k === 'name' || !i[k]) return;
    if(k === 'totp'){ rows += `<div class="cf-fl"><div class="k"><small>Code 2FA</small><div class="cf-code" data-totp="${esc(i.id)}">······</div><div class="cf-meter"><i id="cfTotpBar" style="width:0;background:var(--accent)"></i></div></div><button class="cf-btn sm" data-a="copyTotp">Copier</button></div>`; return; }
    const secret = kind === 'secret', shown = S.show[k];
    let val = secret && !shown ? '••••••••••••' : esc(i[k]);
    if(k === 'url' && safeUrl(i[k])) val = `<a href="${esc(safeUrl(i[k]))}" target="_blank" rel="noopener noreferrer" style="color:var(--accent)">${esc(i[k])}</a>`;
    rows += `<div class="cf-fl"><div class="k"><small>${esc(l)}</small><div class="cf-val">${val}</div></div>${secret ? `<button class="cf-btn sm" data-a="eye:${k}">${shown ? 'Masquer' : 'Voir'}</button>` : ''}${kind !== 'area' || k === 'notes' ? `<button class="cf-btn sm" data-a="copy:${k}">Copier</button>` : ''}</div>`;
  });
  const hist = (i.hist || []).length ? `<div class="cf-card"><h3>Anciens mots de passe</h3>${i.hist.map((h, n) => `<div class="cf-fl"><div class="k"><small>${fmtDate(h.t)}</small><div class="cf-val">${S.show['h' + n] ? esc(h.p) : '••••••••••••'}</div></div><button class="cf-btn sm" data-a="eye:h${n}">${S.show['h' + n] ? 'Masquer' : 'Voir'}</button><button class="cf-btn sm" data-a="copyH:${n}">Copier</button></div>`).join('')}</div>` : '';
  const strength = i.type === 'login' && i.pass ? `<div style="margin-top:8px">${meter(estimate(i.pass).bits)}</div>` : '';
  b.innerHTML = `<div class="cf-row" style="margin:0 0 12px"><button class="cf-btn sm" data-a="v:list">← Retour</button></div>
  <div class="cf-card"><div class="cf-it" style="cursor:default;padding:0">${av(i)}<div class="t"><b style="font-size:17px">${esc(i.name || 'Sans nom')}</b><small>${TYPES[i.type].l} · modifié le ${fmtDate(i.up)}</small></div></div>
  ${strength}${V.pwned[i.id] > 0 ? `<div class="cf-warn">⚠ Ce mot de passe apparaît dans ${V.pwned[i.id].toLocaleString('fr-FR')} fuites connues. Change-le.</div>` : ''}${rows}</div>${hist}
  <div class="cf-row">${i.del ? `<button class="cf-btn pri" data-a="restore">Restaurer</button><button class="cf-btn dng" data-a="purge">Supprimer définitivement</button>` : `<button class="cf-btn pri" data-a="edit">Modifier</button><button class="cf-btn" data-a="share">Partager</button><button class="cf-btn" data-a="fav">${i.fav ? '★ Retirer des favoris' : '☆ Favori'}</button><button class="cf-btn dng" data-a="trash">Corbeille</button>`}</div>`;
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
  } catch(e){ el.textContent = 'clé 2FA invalide'; el.style.fontSize = '14px'; }
}

// ---- Édition ----
function viewEdit(b){
  const e = S.edit, T = TYPES[e.type];
  const isNew = !getItem(e.id);
  let f = '';
  if(isNew) f += `<label class="cf-lbl">Type</label><select class="cf-sel" name="type" data-a-change="type">${Object.keys(TYPES).map(k => `<option value="${k}" ${e.type === k ? 'selected' : ''}>${TYPES[k].l}</option>`).join('')}</select>`;
  T.f.forEach(([k, l, kind]) => {
    const v = esc(e[k] || '');
    if(kind === 'area') f += `<label class="cf-lbl">${esc(l)}</label><textarea class="cf-area" name="${k}">${v}</textarea>`;
    else if(kind === 'secret') f += `<label class="cf-lbl">${esc(l)}</label><div class="cf-field"><input class="cf-inp" type="password" name="${k}" value="${v}" autocomplete="off" ${k === 'pass' ? 'data-strength="pass"' : ''}><button type="button" class="cf-btn sm" data-a="eyeIn">Voir</button>${k === 'pass' ? '<button type="button" class="cf-btn sm" data-a="genIn">Générer</button>' : ''}</div>${k === 'pass' ? `<div id="cfEdM">${e.pass ? meter(estimate(e.pass).bits) : ''}</div>` : ''}`;
    else f += `<label class="cf-lbl">${esc(l)}</label><input class="cf-inp" type="${kind === 'url' ? 'text' : 'text'}" name="${k}" value="${v}" autocomplete="off" ${k === 'name' ? 'required' : ''}>`;
  });
  b.innerHTML = `<form data-f="edit"><div class="cf-card"><h3>${isNew ? 'Nouvel élément' : 'Modifier'}</h3>${f}<div class="cf-err" data-err></div></div>
  <div class="cf-row"><button class="cf-btn pri">Enregistrer</button><button type="button" class="cf-btn" data-a="cancelEdit">Annuler</button>${e.type === 'login' ? '<button type="button" class="cf-btn" data-a="v:gen">Critères du générateur</button>' : ''}</div></form>`;
}
function readForm(form, base){
  const o = Object.assign({}, base), fd = new FormData(form);
  TYPES[o.type].f.forEach(([k]) => { if(fd.has(k)) o[k] = String(fd.get(k)).trim(); });
  return o;
}

// ---- Générateur ----
function viewGen(b){
  const g = S.gen, say = g.mode === 'say';
  const custom = st().presets || [];
  b.innerHTML = `<div class="cf-card"><h3>Générateur de mots de passe</h3>
  <div class="cf-chips" style="flex-wrap:wrap">${PRESETS.map((p, n) => `<button class="cf-chip" data-a="preset:${n}">${esc(p.n)}</button>`).join('')}${custom.map((p, n) => `<button class="cf-chip" data-a="cpreset:${n}">★ ${esc(p.n)}</button>`).join('')}</div>
  <label class="cf-lbl">Type</label><select class="cf-sel" data-g="mode"><option value="rand" ${!say ? 'selected' : ''}>Aléatoire (le plus sûr)</option><option value="say" ${say ? 'selected' : ''}>Facile à taper (syllabes)</option></select>
  <label class="cf-lbl">Longueur : <b id="cfLen">${g.len}</b></label><input type="range" min="4" max="64" value="${g.len}" data-g="len" style="width:100%">
  <label class="cf-chk"><input type="checkbox" data-g="upper" ${g.upper ? 'checked' : ''}> Majuscules (A-Z)</label>
  ${say ? '' : `<label class="cf-chk"><input type="checkbox" data-g="lower" ${g.lower ? 'checked' : ''}> Minuscules (a-z)</label>`}
  <label class="cf-chk"><input type="checkbox" data-g="digits" ${g.digits ? 'checked' : ''}> Chiffres (0-9)</label>
  <label class="cf-chk"><input type="checkbox" data-g="sym" ${g.sym ? 'checked' : ''}> Symboles (!@#$…)</label>
  ${say ? '' : `<label class="cf-chk"><input type="checkbox" data-g="amb" ${g.amb ? 'checked' : ''}> Éviter les caractères ambigus (I l 1 O 0 o)</label>
  <div class="cf-grid2"><div><label class="cf-lbl">Chiffres minimum</label><input class="cf-inp" type="number" min="1" max="20" value="${g.minD}" data-g="minD"></div><div><label class="cf-lbl">Symboles minimum</label><input class="cf-inp" type="number" min="1" max="20" value="${g.minS}" data-g="minS"></div></div>`}
  <div class="cf-row"><button class="cf-btn pri" data-a="gen">Générer</button><button class="cf-btn" data-a="savePreset">Enregistrer ces critères</button></div></div>
  <div id="cfGenOut">${genOutHtml()}</div>`;
  if(!S.genOut) doGen(true);
}
function genOutHtml(){
  if(!S.genOut) return '';
  const o = S.genOut;
  return `<div class="cf-card"><div class="cf-pw" id="cfPwTxt">${esc(o.pw)}</div>${meter(o.bits)}
  <div class="cf-row"><button class="cf-btn" data-a="genCopy">Copier</button><button class="cf-btn" data-a="gen">Régénérer</button><button class="cf-btn pri" data-a="genSave">Enregistrer pour un site / usage</button></div></div>`;
}
function doGen(silent){
  try { S.genOut = genPass(S.gen); V.data.settings.gen = Object.assign({}, S.gen); }
  catch(e){ S.genOut = null; if(!silent) toast(e.message, 'error'); const o = $('#cfGenOut'); if(o) o.innerHTML = `<div class="cf-err">${esc(e.message)}</div>`; return; }
  const o = $('#cfGenOut'); if(o) o.innerHTML = genOutHtml();
}

// ---- Audit ----
function viewAudit(b){
  const a = audit(), n = a.L.length;
  const grp = (title, arr, tag) => arr.length ? `<div class="cf-card"><h3>${title} (${arr.length})</h3>${arr.map(i => `<div class="cf-it" data-a="open:${esc(i.id)}">${av(i)}<div class="t"><b>${esc(i.name)}</b><small>${esc(i.user || i.url || '')}</small></div>${tag ? `<span class="cf-tag">${tag(i)}</span>` : ''}</div>`).join('')}</div>` : '';
  const col = a.score >= 80 ? 'var(--green)' : a.score >= 50 ? '#e0a43a' : 'var(--red)';
  b.innerHTML = `<div class="cf-card" style="text-align:center"><div class="cf-score" style="color:${col}">${a.score}<small style="font-size:16px;color:var(--muted)">/100</small></div>
  <div style="color:var(--muted);font-size:13px">Santé de tes ${n} mot(s) de passe</div>
  <div class="cf-row" style="justify-content:center"><button class="cf-btn pri" data-a="pwned">Vérifier les fuites de données</button></div>
  <div id="cfPwnProg" style="font-size:12px;color:var(--muted);margin-top:8px">${V.pwnedDone ? 'Dernière vérification : ' + new Date(V.pwnedDone).toLocaleTimeString('fr-FR') : 'Seuls 5 caractères d\'une empreinte sont envoyés (Have I Been Pwned). Jamais tes mots de passe.'}</div></div>
  ${grp('Piratés', a.pwned, i => V.pwned[i.id].toLocaleString('fr-FR') + ' fuites')}${grp('Faibles', a.weak, i => estimate(i.pass).label)}${grp('Réutilisés', a.reused, () => 'réutilisé')}${grp('Anciens (plus d\'un an)', a.old, i => Math.floor((now() - (i.pt || i.cr || i.up)) / DAY / 30) + ' mois')}
  ${n && !a.pwned.length && !a.weak.length && !a.reused.length && !a.old.length ? '<div class="cf-card cf-ok">Tout est en ordre. Bravo !</div>' : ''}`;
}

// ---- Réglages ----
function viewSettings(b){
  const s = st(), q = qGet();
  b.innerHTML = `<div class="cf-card"><h3>Verrouillage</h3>
  <label class="cf-lbl">Verrouiller après inactivité</label><select class="cf-sel" data-s="autolock">${[[1, '1 minute'], [2, '2 minutes'], [5, '5 minutes'], [15, '15 minutes'], [30, '30 minutes']].map(o => `<option value="${o[0]}" ${s.autolock === o[0] ? 'selected' : ''}>${o[1]}</option>`).join('')}</select>
  <label class="cf-lbl">Effacer le presse-papiers après</label><select class="cf-sel" data-s="clip">${[[15, '15 secondes'], [30, '30 secondes'], [60, '1 minute'], [0, 'jamais']].map(o => `<option value="${o[0]}" ${s.clip === o[0] ? 'selected' : ''}>${o[1]}</option>`).join('')}</select>
  <div class="cf-row"><button class="cf-btn" data-a="${q.pin ? 'pinOff' : 'pinOn'}">${q.pin ? 'Désactiver' : 'Activer'} le code PIN</button>${bioOK() ? `<button class="cf-btn" data-a="${q.bio ? 'bioOff' : 'bioOn'}">${q.bio ? 'Désactiver' : 'Activer'} empreinte / Face ID</button>` : ''}<button class="cf-btn" data-a="chgMaster">Changer le mot de passe maître</button></div>
  <p style="font-size:12px;color:var(--muted)">Le PIN et la biométrie ne servent que sur cet appareil. Le mot de passe maître reste indispensable en cas de problème.</p></div>
  <div class="cf-card"><h3>Importer</h3><p style="font-size:13px;color:var(--muted);margin:0 0 8px">CSV exporté de Chrome, Edge, Bitwarden, 1Password, LastPass… ou une sauvegarde chiffrée Henzo.</p>
  <div class="cf-row"><label class="cf-btn">Importer un CSV<input type="file" accept=".csv,text/csv" hidden data-imp="csv"></label><label class="cf-btn">Importer une sauvegarde<input type="file" accept=".json,.henzocoffre" hidden data-imp="bak"></label></div></div>
  <div class="cf-card"><h3>Exporter</h3><div class="cf-row" style="margin-top:0"><button class="cf-btn pri" data-a="expBak">Sauvegarde chiffrée (recommandé)</button><button class="cf-btn dng" data-a="expCsv">CSV en clair</button></div></div>
  <div class="cf-card"><h3>Synchronisation</h3><p style="font-size:13px;color:var(--muted);margin:0">Contenu chiffré sur ton appareil, synchronisé avec Supabase. ${lsGet('cf_dirty_' + V.uid) ? '<b style="color:#e0a43a">Des modifications attendent d\'être envoyées.</b>' : 'Tout est à jour.'}</p><div class="cf-row"><button class="cf-btn" data-a="syncNow">Synchroniser maintenant</button></div></div>
  <div class="cf-card"><h3>Zone sensible</h3><div class="cf-row" style="margin-top:0"><button class="cf-btn dng" data-a="wipe">Supprimer tout le coffre</button></div></div>`;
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
  if(!V.sh){ b.innerHTML = '<div class="cf-center"><p>Chargement…</p></div>'; const v = V; await loadShares(); if(V === v && S.view === 'shares') renderBody(); return; }
  const sh = V.sh;
  if(sh.err){ b.innerHTML = `<div class="cf-card"><div class="cf-err">${esc(sh.err)}</div><div class="cf-row"><button class="cf-btn" data-a="shReload">Réessayer</button></div></div>`; return; }
  const keys = V.data.keys;
  const me = keys ? '<span id="cfMyFp">…</span>' : '';
  const inbox = sh.inbox.length ? sh.inbox.map(x => `<div class="cf-fl"><div class="k"><b>${esc(x.p ? x.p.name : 'Partage reçu')}</b><small>de ${esc(x.r.from_email)} · ${fmtDate(Date.parse(x.r.created_at))}${x.p ? ' · ' + (x.p.fields || []).length + ' champ(s)' : ''}</small>${x.er ? `<small class="cf-err">${esc(x.er)}</small>` : ''}</div>${x.p ? `<button class="cf-btn sm pri" data-a="shAccept:${esc(x.r.id)}">Ajouter à mon coffre</button>` : ''}<button class="cf-btn sm" data-a="shReject:${esc(x.r.id)}">Refuser</button></div>`).join('') : '<p style="color:var(--muted);font-size:13px;margin:0">Aucun partage reçu.</p>';
  const sent = sh.sent.length ? sh.sent.map(x => `<div class="cf-fl"><div class="k"><b>${esc(x.n)}</b><small>à ${esc(x.r.to_email)} · ${fmtDate(Date.parse(x.r.created_at))} · pas encore ajouté</small></div><button class="cf-btn sm" data-a="shRevoke:${esc(x.r.id)}">Retirer</button></div>`).join('') : '<p style="color:var(--muted);font-size:13px;margin:0">Rien en attente.</p>';
  const links = sh.links.length ? sh.links.map(x => {
    const exp = Date.parse(x.r.expires_at), st = x.r.viewed_at ? `ouvert le ${new Date(x.r.viewed_at).toLocaleString('fr-FR')}` : exp < now() ? 'expiré, jamais ouvert' : `actif jusqu'au ${new Date(exp).toLocaleString('fr-FR')}`;
    return `<div class="cf-fl"><div class="k"><b>${esc(x.n)}</b><small>${esc(st)}</small></div><button class="cf-btn sm" data-a="lnDel:${esc(x.r.id)}">${x.r.viewed_at || exp < now() ? 'Effacer' : 'Révoquer'}</button></div>`;
  }).join('') : '<p style="color:var(--muted);font-size:13px;margin:0">Aucun lien créé.</p>';
  b.innerHTML = `<div class="cf-card"><h3>Partage entre comptes Henzo</h3>${keys ? `<p style="font-size:13px;margin:0 0 6px">Activé. Une personne peut t'envoyer un mot de passe en tapant ton e-mail. Code de vérification de ta clé : <b>${me}</b></p><p style="font-size:12px;color:var(--muted);margin:0">Compare ce code avec l'expéditeur (appel, message) pour être sûr que c'est bien toi.</p>` : `<p style="font-size:13px;margin:0 0 8px;color:var(--muted)">Pas encore activé. Ça crée une paire de clés : la clé publique est enregistrée avec ton e-mail pour que d'autres puissent t'envoyer des secrets ; la clé privée reste dans ton coffre chiffré.</p><button class="cf-btn pri" data-a="shActivate">Activer le partage entre comptes</button>`}</div>
  <div class="cf-card"><h3>Reçus (${sh.inbox.length})</h3>${inbox}</div>
  <div class="cf-card"><h3>Envoyés à un compte, en attente</h3>${sent}</div>
  <div class="cf-card"><h3>Liens à usage unique</h3>${links}</div>`;
  if(keys) fingerprint(keys.pub).then(f => { const e = $('#cfMyFp'); if(e) e.textContent = f; });
}
async function shareOpen(it){
  const fields = sharable(it);
  if(!fields.length){ toast('Rien à partager dans cet élément.', 'error'); return; }
  let target = null;
  const body = `<label class="cf-lbl">Comment partager ?</label>
  <label class="cf-chk"><input type="radio" name="mode" value="link" checked data-a-change="shmode"> Lien à usage unique (pour n'importe qui, sans compte)</label>
  <label class="cf-chk"><input type="radio" name="mode" value="account" data-a-change="shmode"> Envoyer à un compte Henzo</label>
  <label class="cf-lbl">Informations à partager</label>
  ${fields.map(f => `<label class="cf-chk"><input type="checkbox" name="f_${f.k}" ${f.k === 'totp' ? '' : 'checked'}> ${esc(f.l)}</label>`).join('')}
  <div data-sh="link"><label class="cf-lbl">Le lien expire après</label><select class="cf-sel" name="ttl">${SHARE_TTL.map((t, i) => `<option value="${t[1]}" ${i === 1 ? 'selected' : ''}>${t[0]}</option>`).join('')}</select>
  <p style="font-size:12px;color:var(--muted)">Il ne marche qu'une fois : dès qu'il est ouvert, le contenu est effacé du serveur. La clé de déchiffrement est dans le lien lui-même, le serveur ne la voit jamais.</p></div>
  <div data-sh="account" hidden><label class="cf-lbl">E-mail du compte Henzo</label><input class="cf-inp" name="email" type="email" autocomplete="off" placeholder="nom@exemple.com">
  <p style="font-size:12px;color:var(--muted)">La personne doit avoir activé le partage dans son coffre. Le contenu est chiffré pour elle seule.</p></div>`;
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
    await modal('Envoyé', `<p style="font-size:13px">« ${esc(it.name)} » a été envoyé à <b>${esc(target.email)}</b>. Il apparaîtra dans l'onglet Partages de cette personne.</p><p style="font-size:12px;color:var(--muted)">Pour être sûr que c'est la bonne personne, vérifie avec elle que le code de sa clé est : <b>${esc(fp)}</b></p>`, 'Terminé');
    return;
  }
  const link = await createLink(it, keys, +r.ttl);
  V.sh = null;
  await modal('Lien prêt', `<p style="font-size:13px">Envoie ce lien à la personne (message privé). Il ne marche qu'<b>une seule fois</b> et expire. Dans l'onglet Partages, tu verras s'il a été ouvert.</p>
    <input class="cf-inp" readonly value="${esc(link)}" onfocus="this.select()">
    <div class="cf-row"><button type="button" class="cf-btn pri" data-a="copyText" data-t="${esc(link)}">Copier le lien</button>${navigator.share ? `<button type="button" class="cf-btn" data-a="nativeShare" data-t="${esc(link)}">Envoyer…</button>` : ''}</div>`, 'Terminé');
}

// ---------- Événements ----------
function actionNew(type, pass){
  S.edit = { id: newId(), type: type || 'login', name: '', pass: pass || '', cr: now(), up: now(), pt: now(), hist: [] }; S.view = 'edit'; renderBody();
}
async function onClick(e){
  const el = e.target.closest('[data-a]'); if(!el) return;
  const [a, arg] = el.dataset.a.split(/:(.*)/s);
  try { await actions(a, arg, el); } catch(err){ toast(err.message || 'Erreur', 'error'); }
}
async function actions(a, arg, el){
  if(a === 'close') return closePanel();
  if(a === 'lock') return lock();
  if(!V && !['bioUnlock', 'pinUnlock'].includes(a)) return;
  const cur = V && S.id ? getItem(S.id) : null;
  switch(a){
    case 'v': S.view = arg; S.show = {}; if(arg === 'list'){ S.id = null; } if(arg === 'shares') V.sh = null; renderBody(); break;
    case 'f': S.filter = arg; renderBody(); break;
    case 'open': S.id = arg; S.view = 'detail'; S.show = {}; renderBody(); break;
    case 'new': actionNew(); break;
    case 'edit': S.edit = JSON.parse(JSON.stringify(cur)); S.view = 'edit'; renderBody(); break;
    case 'cancelEdit': S.view = getItem(S.edit.id) ? 'detail' : 'list'; S.edit = null; renderBody(); break;
    case 'eye': S.show[arg] = !S.show[arg]; renderBody(); break;
    case 'eyeIn': { const i = el.parentElement.querySelector('input'); i.type = i.type === 'password' ? 'text' : 'password'; el.textContent = i.type === 'password' ? 'Voir' : 'Masquer'; break; }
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
    case 'trash': cur.del = now(); cur.up = now(); await persist(); S.view = 'list'; S.id = null; renderBody(); toast('Déplacé dans la corbeille (30 jours).'); break;
    case 'restore': delete cur.del; cur.up = now(); await persist(); S.view = 'list'; S.filter = 'all'; renderBody(); break;
    case 'purge': if(!await confirmBox('Supprimer définitivement ? Impossible de revenir en arrière.')) break;
      V.data.items = V.data.items.map(i => i.id === cur.id ? { id: i.id, gone: true, up: now() } : i); await persist(); S.view = 'list'; S.id = null; renderBody(); break;
    case 'genIn': {
      const f = el.closest('form'), r = genPass(S.gen), i = f.querySelector('[name=pass]');
      i.value = r.pw; i.type = 'text'; $('[data-a=eyeIn]', f).textContent = 'Masquer'; $('#cfEdM').innerHTML = meter(r.bits); break; }
    case 'gen': doGen(); break;
    case 'genCopy': copy(S.genOut.pw, 'Mot de passe copié'); break;
    case 'genSave': actionNew('login', S.genOut.pw); toast('Donne un nom au site ou à l\'usage, puis enregistre.'); break;
    case 'preset': S.gen = Object.assign({}, GEN_DEF, PRESETS[+arg].o); S.genOut = null; renderBody(); break;
    case 'cpreset': S.gen = Object.assign({}, GEN_DEF, st().presets[+arg].o); S.genOut = null; renderBody(); break;
    case 'savePreset': {
      const r = await modal('Enregistrer ces critères', '<label class="cf-lbl">Nom de l\'usage (ex. Banque, Wi-Fi, Réseaux)</label><input class="cf-inp" name="n" required maxlength="30">', 'Enregistrer');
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
      const r = await modal('Supprimer tout le coffre', '<div class="cf-warn">Efface tous tes éléments, ici et sur Supabase. Impossible à annuler.</div><label class="cf-lbl">Tape SUPPRIMER pour confirmer</label><input class="cf-inp" name="c">' + pwdIn('m', 'Mot de passe maître'), 'Tout supprimer',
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
      const old = getItem(it.id);
      if(old && old.type === 'login' && old.pass && it.pass !== old.pass){ it.hist = [{ p: old.pass, t: old.pt || old.up }].concat(old.hist || []).slice(0, 20); it.pt = now(); }
      if(!old && it.pass) it.pt = now();
      it.up = now();
      if(old) V.data.items = V.data.items.map(i => i.id === it.id ? it : i); else V.data.items.push(it);
      await persist(); S.id = it.id; S.view = 'detail'; S.edit = null; S.show = {}; renderBody(); toast('Enregistré');
    }
  } catch(x){ say(x.message || 'Erreur'); }
  finally { if(btn) btn.disabled = false; }
}
function onInput(e){
  const t = e.target;
  if(t.id === 'cfQ'){ S.q = t.value; const l = $('#cfList'); if(l) l.innerHTML = listHtml(); return; }
  if(t.dataset.strength === '1'){ const m = $('#cfSetM'); if(m) m.innerHTML = t.value ? meter(estimate(t.value).bits) : ''; return; }
  if(t.dataset.strength === 'pass'){ const m = $('#cfEdM'); if(m) m.innerHTML = t.value ? meter(estimate(t.value).bits) : ''; return; }
  if(t.dataset.g === 'len'){ const l = $('#cfLen'); if(l) l.textContent = t.value; }
}
function onChange(e){
  const t = e.target;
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
