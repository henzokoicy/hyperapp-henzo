// ============================================================
// IDENTITE.JS - Mon identité visuelle : la mémoire de ma marque
// ------------------------------------------------------------
// Une page qui garde ce qui fait la « patte » de Henzo Studio :
//  - Couleurs : la roue de MA marque (3 couleurs, 5 nuances chacune) avec tous les codes
//  - Polices : les 3 polices, leur rôle, et les fichiers à télécharger
//  - Logos : les 16 fichiers, quel fichier pour quel usage, les 4 modèles de réseaux sociaux, le ZIP complet
//  - Guide : comprendre les couleurs et retoucher en gardant sa patte
//  - Atelier : choisir une couleur précise (roue de ma marque OU roue de toutes les couleurs),
//    voir son accord avec ma marque, recevoir des suggestions (règles de couleur + IA si elle est branchée)
// L'identité est aussi donnée à l'IA de l'app (textes de publication, descriptions) : voir idvPrompt().
// Source : le kit « Henzo Studio Kit Complet » (couleurs de référence, polices, règles du logo).
// Ne touche pas à la base de données, sauf « Mes choix » (user_preferences.idv_choix, via crmSavePrefs).
// ============================================================
(function(){
'use strict';
if(typeof agSheet !== 'function') return;

const E = s => (typeof agEsc === 'function' ? agEsc(s) : String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
const toast = (m, t) => { try { agToast(m, t); } catch(e){} };

// ---------- Les données du kit ----------
const COULEURS = [
  { id: 'olive', nom: 'Vert olive', role: 'La signature', hex: '#8a9a5b', note: 'Le symbole est toujours en vert olive, jamais une autre couleur.', niveaux: ['Très foncé', 'Foncé', 'Signature', 'Clair', 'Très clair'], mode: 'both' },
  { id: 'noir', nom: 'Noir profond', role: 'Le fond principal', hex: '#0d0f0c', note: 'Fond principal, et couleur des textes sur fond clair.', niveaux: ['Noir profond', 'Noir adouci', 'Anthracite', 'Gris foncé', 'Gris'], mode: 'light' },
  { id: 'ivoire', nom: 'Blanc cassé', role: 'Les fonds clairs', hex: '#f4f2ec', note: 'Fonds clairs, et couleur des textes sur fond sombre.', niveaux: ['Ivoire foncé', 'Ivoire sable', 'Ivoire doux', 'Ivoire léger', 'Blanc cassé'], mode: 'dark' }
];
const POLICES = [
  { id: 'outfit', nom: 'Outfit', role: 'Logo uniquement', fam: "'IDV Outfit'", poids: 500, ex: 'HENZO', fichier: 'identite/polices/Outfit.ttf',
    regle: 'Réservée au logotype « HENZO ». Jamais pour des titres ni du texte, et jamais remplacée ailleurs par une police très ronde (Montserrat, Poppins...) : ça créerait une confusion avec le logo.' },
  { id: 'franklin', nom: 'Libre Franklin', role: 'Titres et accroches', fam: "'IDV Libre Franklin'", poids: 800, ex: 'Des images qui vous ressemblent', fichier: 'identite/polices/LibreFranklin.ttf',
    regle: 'Pour les titres de section, les accroches et les en-têtes : site, réseaux, documents. Formes plus carrées qu\'Outfit, pour que le logo garde sa singularité. Jamais pour le logo ni le texte courant.' },
  { id: 'inter', nom: 'Inter', role: 'Texte courant', fam: "'IDV Inter'", poids: 400, ex: 'Portraits, mariages, événements', fichier: 'identite/polices/Inter.ttf',
    regle: 'Pour tout le texte du quotidien : légendes de posts, descriptions, fiches tarifs, messages clients, mentions en petit. Claire et lisible, même en très petite taille.' }
];
const LOGOS = [
  { f: 'logo-horizontal-clair-fondsombre.png', nom: 'Logo clair, fond sombre', usage: 'Version principale : site web, fond sombre, stories, couverture Facebook.', dim: '783 x 279', fond: 'sombre' },
  { f: 'logo-horizontal-sombre-fondclair.png', nom: 'Logo sombre, fond clair', usage: 'Documents imprimés, factures, fond blanc ou crème, studio clair.', dim: '783 x 279', fond: 'clair' },
  { f: 'logo-filigrane-blanc.png', nom: 'Filigrane blanc', usage: 'Pour signer une photo sombre ou contrastée. Légèrement transparent pour rester discret.', dim: '783 x 279', fond: 'sombre' },
  { f: 'logo-filigrane-noir.png', nom: 'Filigrane noir', usage: 'Pour signer une photo très claire (robe blanche, décor pastel) où le blanc serait invisible.', dim: '783 x 279', fond: 'clair' },
  { f: 'symbole-avatar-transparent.png', nom: 'Symbole seul (transparent)', usage: 'Très petit format, décoration, à intégrer dans tes modèles. Toujours en vert olive.', dim: '322 x 322', fond: 'sombre' },
  { f: 'avatar-rond-fondnoir.png', nom: 'Avatar rond', usage: 'Photo de profil : Instagram, Facebook, TikTok, WhatsApp Business.', dim: '500 x 500', fond: 'sombre' },
  { f: 'logo-carre-fondnoir.png', nom: 'Logo carré, fond noir', usage: 'Publication carrée, annonce.', dim: '800 x 800', fond: 'image' },
  { f: 'logo-carre-fondblanc.png', nom: 'Logo carré, fond blanc', usage: 'Publication carrée, annonce, sur fond clair.', dim: '800 x 800', fond: 'image' },
  { f: 'banniere-facebook-couverture.png', nom: 'Couverture Facebook', usage: 'Photo de couverture de ta page Facebook.', dim: '1640 x 624', fond: 'image' },
  { f: 'carte-visite-digitale.png', nom: 'Carte de visite digitale', usage: 'À envoyer sur WhatsApp ou à publier.', dim: '1080 x 1420', fond: 'image' },
  { f: 'whatsapp-statut.png', nom: 'Statut WhatsApp', usage: 'Image de statut prête à l\'emploi.', dim: '1080 x 1920', fond: 'image' },
  { f: 'apple-touch-icon.png', nom: 'Icône écran d\'accueil', usage: 'Icône quand le site est ajouté à l\'écran d\'accueil du téléphone.', dim: '180 x 180', fond: 'sombre' },
  { f: 'favicon-192.png', nom: 'Favicon 192', usage: 'Icône de site, grand format.', dim: '192 x 192', fond: 'sombre' },
  { f: 'favicon-32.png', nom: 'Favicon 32', usage: 'Icône d\'onglet de navigateur.', dim: '32 x 32', fond: 'sombre' },
  { f: 'favicon-16.png', nom: 'Favicon 16', usage: 'Plus petite icône d\'onglet.', dim: '16 x 16', fond: 'sombre' },
  { f: 'favicon.ico', nom: 'Favicon (.ico)', usage: 'Fichier d\'icône pour un site internet.', dim: '16, 32 et 48', fond: 'sombre' }
];
const MODELES = [
  { f: 'post-carre-annonce.png', nom: 'Post carré : annonce', usage: 'Une annonce, une promo ou une citation. Remplace le titre par ton texte.', dim: '1080 x 1080' },
  { f: 'post-carre-portfolio.png', nom: 'Post carré : portfolio', usage: 'Une photo de ton portfolio dans un cadre vert olive.', dim: '1080 x 1080' },
  { f: 'story-portfolio.png', nom: 'Story : portfolio', usage: 'Une photo en story avec ton logo et ton cadre.', dim: '1080 x 1920' },
  { f: 'story-promo.png', nom: 'Story : promo', usage: 'Une offre avec les prix de tes packs.', dim: '1080 x 1920' }
];
const PATTE = 'Sobre, épurée, professionnelle. Vert olive sur noir profond, blanc cassé pour respirer. Studio photo & vidéo à Bouaké : portrait, mariage, anniversaire, événementiel.';

// ---------- Couleurs : conversions et calculs ----------
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
function hex2rgb(h){ h = String(h || '').replace('#', ''); if(h.length === 3) h = h.split('').map(c => c + c).join(''); const n = parseInt(h, 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
function rgb2hex(c){ return '#' + c.map(x => clamp(Math.round(x), 0, 255).toString(16).padStart(2, '0')).join(''); }
function rgb2hsl(c){
  const r = c[0] / 255, g = c[1] / 255, b = c[2] / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  let h = 0, s = 0; const l = (mx + mn) / 2;
  if(d){
    s = d / (1 - Math.abs(2 * l - 1));
    if(mx === r) h = ((g - b) / d) % 6; else if(mx === g) h = (b - r) / d + 2; else h = (r - g) / d + 4;
    h *= 60; if(h < 0) h += 360;
  }
  return [h, s * 100, l * 100];
}
function hsl2rgb(h, s, l){
  h = ((h % 360) + 360) % 360; s = clamp(s, 0, 100) / 100; l = clamp(l, 0, 100) / 100;
  const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = l - c / 2;
  let r = 0, g = 0, b = 0;
  if(h < 60){ r = c; g = x; } else if(h < 120){ r = x; g = c; } else if(h < 180){ g = c; b = x; } else if(h < 240){ g = x; b = c; } else if(h < 300){ r = x; b = c; } else { r = c; b = x; }
  return [(r + m) * 255, (g + m) * 255, (b + m) * 255];
}
const hsl2hex = (h, s, l) => rgb2hex(hsl2rgb(h, s, l));
function mix(a, b, t){ return [0, 1, 2].map(i => a[i] + (b[i] - a[i]) * t); }
function lab(c){   // sRGB -> CIE Lab (pour mesurer l'écart entre deux couleurs comme l'oeil le voit)
  const f = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  const r = f(c[0]), g = f(c[1]), b = f(c[2]);
  let x = (r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047, y = (r * 0.2126 + g * 0.7152 + b * 0.0722), z = (r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883;
  const g2 = t => t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
  x = g2(x); y = g2(y); z = g2(z);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
const ecart = (a, b) => { const A = lab(a), B = lab(b); return Math.sqrt(Math.pow(A[0] - B[0], 2) + Math.pow(A[1] - B[1], 2) + Math.pow(A[2] - B[2], 2)); };

// 5 nuances pour chaque couleur de la marque (calculées à partir de la couleur officielle)
function nuancesDe(c){
  const b = hex2rgb(c.hex), N = [0, 0, 0], B = [255, 255, 255];
  const L = c.mode === 'both' ? [mix(b, N, .5), mix(b, N, .25), b, mix(b, B, .28), mix(b, B, .55)]
    : c.mode === 'light' ? [b, mix(b, B, .10), mix(b, B, .22), mix(b, B, .38), mix(b, B, .55)]
    : [mix(b, N, .42), mix(b, N, .26), mix(b, N, .13), mix(b, N, .05), b];
  return L.map((x, j) => ({ hex: rgb2hex(x), nom: c.niveaux[j], officielle: rgb2hex(x) === c.hex.toLowerCase() }));
}
const MARQUE = COULEURS.map(c => ({ c, n: nuancesDe(c) }));
const TOUTES = []; MARQUE.forEach((m, k) => m.n.forEach((x, j) => TOUTES.push({ k, j, hex: x.hex, nom: m.c.nom + ' : ' + x.nom, officielle: x.officielle })));

// Accord d'une couleur avec ma marque : 100 = une couleur de ma marque, 0 = très éloignée
function accord(hex){
  const c = hex2rgb(hex); let best = null;
  TOUTES.forEach(t => { const d = ecart(c, hex2rgb(t.hex)); if(!best || d < best.d) best = { d, t }; });
  const score = clamp(Math.round(100 - best.d * 2.2), 0, 100);
  const etiquette = score >= 85 ? 'Dans ma patte' : score >= 60 ? 'Proche de ma patte' : score >= 35 ? 'S\'éloigne de ma patte' : 'Hors de ma patte';
  return { score, etiquette, proche: best.t };
}
const infos = hex => { const rgb = hex2rgb(hex), hsl = rgb2hsl(rgb); return { hex: hex.toLowerCase(), rgb, hsl, txtRgb: rgb.join(' '), txtHsl: Math.round(hsl[0]) + '° / ' + Math.round(hsl[1]) + ' % / ' + Math.round(hsl[2]) + ' %' }; };
// Texte lisible sur une couleur : on prend (noir ou blanc) celui qui a le meilleur contraste
const lumRel = c => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
const lisible = hex => { const L = lumRel(hex2rgb(hex)); return (L + 0.05) / (lumRel([13, 15, 12]) + 0.05) >= (1.05) / (L + 0.05) ? '#0d0f0c' : '#ffffff'; };

// Suggestions : des couleurs liées à la couleur de travail, classées par accord avec ma marque
function suggestions(hex){
  const [h, s, l] = rgb2hsl(hex2rgb(hex)), L = [];
  const ajoute = (nom, why, hx) => { hx = hx.toLowerCase(); if(hx !== hex.toLowerCase() && !L.some(x => x.hex === hx)) L.push({ nom, why, hex: hx, a: accord(hx) }); };
  const proche = accord(hex).proche, p = hex2rgb(proche.hex), c = hex2rgb(hex);
  ajoute('Plus près de ma marque', 'Mélangée à moitié avec ' + proche.nom.toLowerCase(), rgb2hex(mix(c, p, .5)));
  ajoute('Presque ma marque', 'Mélangée aux trois quarts avec ' + proche.nom.toLowerCase(), rgb2hex(mix(c, p, .75)));
  ajoute('Version plus douce', 'Moins vive, plus calme', hsl2hex(h, s * .55, clamp(l + 6, 0, 96)));
  ajoute('Version plus profonde', 'Plus foncée, plus riche', hsl2hex(h, s, clamp(l - 14, 4, 96)));
  ajoute('Version plus lumineuse', 'Plus claire, plus aérienne', hsl2hex(h, s, clamp(l + 14, 4, 97)));
  ajoute('Couleur complémentaire', 'Face à face sur la roue : contraste fort', hsl2hex(h + 180, s, l));
  ajoute('Voisine (côté gauche)', 'Proche sur la roue : harmonie douce', hsl2hex(h - 30, s, l));
  ajoute('Voisine (côté droit)', 'Proche sur la roue : harmonie douce', hsl2hex(h + 30, s, l));
  ajoute('Triade', 'Trois couleurs équilibrées', hsl2hex(h + 120, s, l));
  return L.sort((x, y) => y.a.score - x.a.score);
}
function conseils(hex, usage){
  const [h, s, l] = rgb2hsl(hex2rgb(hex)), a = accord(hex), L = [];
  if(a.score >= 85) L.push('Elle est dans ta patte : tu peux la prendre pour un fond, un décor ou un visuel sans hésiter.');
  else if(a.score >= 60) L.push('Elle est proche de ta patte. Pour qu\'on te reconnaisse tout de suite, rapproche-la de ' + a.proche.nom.toLowerCase() + '.');
  else if(a.score >= 35) L.push('Elle s\'éloigne de ta patte. Garde-la pour un détail, pas pour l\'ensemble de l\'image.');
  else L.push('Elle est hors de ta patte. À réserver à un test ou à une demande précise d\'un client, pas à ta signature.');
  if(s > 70) L.push('Elle est très vive : ta signature est plutôt douce. Baisse un peu l\'intensité (saturation autour de 30 à 45 %).');
  if(l < 12) L.push('Elle est très sombre : elle risque d\'écraser les détails.');
  if(l > 93) L.push('Elle est très claire : sur un fond blanc, elle disparaît.');
  if(usage === 'tenue') L.push('Pour une tenue : choisis la couleur qui flatte la peau de la personne, et garde ta palette pour le décor et le fond.');
  if(usage === 'fond') L.push('Pour un fond de studio : une couleur douce, peu saturée, laisse la peau ressortir.');
  L.push('Rappel : ta palette sert au décor, aux fonds, aux textes et aux visuels. Ne change jamais la couleur naturelle de la peau pour la faire entrer dans la palette.');
  return L;
}

// ---------- Ce que l'IA doit savoir (texte de publication, description...) ----------
function idvPrompt(){
  return "\nIDENTITÉ VISUELLE DE HENZO STUDIO (à respecter dans tout ce que tu proposes) : couleurs de la marque : vert olive #8a9a5b (la signature), noir profond #0d0f0c, blanc cassé #f4f2ec. Polices : Outfit uniquement pour le logo, Libre Franklin pour les titres et accroches, Inter pour le texte courant. Style : sobre, épuré, professionnel. Quand tu proposes des couleurs, des fonds, des visuels ou des retouches, reste dans les nuances de ces 3 couleurs, sauf si Henzo demande autre chose. Ne change jamais la couleur naturelle de la peau." + textePrompt();
}
window.idvPrompt = idvPrompt;
// On ajoute l'identité au contexte donné à l'IA partout dans l'app (agent marketing, studio de publication, textes locaux)
(function brancherIA(){
  let essais = 0;
  const t = setInterval(() => {
    essais++;
    if(typeof window.ctxPrompt === 'function' && !window.ctxPrompt.__idv){
      const orig = window.ctxPrompt;
      const f = function(){ let x = ''; try { x = orig.apply(this, arguments) || ''; } catch(e){} return x + idvPrompt(); };
      f.__idv = true; window.ctxPrompt = f; clearInterval(t);
    } else if(essais > 60){ clearInterval(t); }
  }, 500);
})();

// ---------- Mes choix enregistrés ----------
const CLE_CHOIX = 'idv_choix';
const S = { vue: 'accueil', onglet: 'marque', sel: { k: 0, j: 2 }, hex: '#8a9a5b', h: 76, s: 25, l: 49, usage: 'fond', ia: null, iaBusy: false, choix: [], general: false };
function lireChoixLocal(){ try { const a = JSON.parse(localStorage.getItem(CLE_CHOIX) || '[]'); return Array.isArray(a) ? a.filter(x => x && /^#[0-9a-f]{6}$/i.test(x.hex)).slice(0, 30) : []; } catch(e){ return []; } }
function ecrireChoixLocal(){ try { localStorage.setItem(CLE_CHOIX, JSON.stringify(S.choix)); } catch(e){} }
async function chargerChoixDistant(){
  try {
    if(typeof sb === 'undefined') return;
    const { data: u } = await sb.auth.getUser(); if(!u || !u.user) return;
    const { data } = await sb.from('user_settings').select('user_preferences').eq('user_id', u.user.id).maybeSingle();
    const l = data && data.user_preferences && data.user_preferences[CLE_CHOIX];
    if(Array.isArray(l) && l.length >= 0 && (l.length || !S.choix.length)){ S.choix = l.filter(x => x && /^#[0-9a-f]{6}$/i.test(x.hex)).slice(0, 30); ecrireChoixLocal(); majChoix(); }
  } catch(e){}
}
async function sauverChoix(){
  ecrireChoixLocal();
  if(typeof crmSavePrefs === 'function'){ try { const o = {}; o[CLE_CHOIX] = S.choix; await crmSavePrefs(o); } catch(e){} }
}

// ---------- Apprentissage : l'app retient mes choix de couleurs ----------
// Elle apprend de : les couleurs que j'enregistre dans l'atelier, celles que je prends dans la palette,
// celles que je garde dans mes créations exportées et dans « Ma marque », et les suggestions que je choisis.
// Elle ne garde QUE des codes de couleur (jamais de photo). Tout se voit et s'efface depuis « Ce que j'ai appris de toi ».
// Gardé sur l'appareil (idv_appris) et dans mes réglages (user_preferences.idv_appris).
const CLE_APPRIS = 'idv_appris', MAX_FAVORIS = 24, DECROISSANCE = 0.985, FUSION_ECART = 7;
const neufAppris = () => ({ v: 1, actif: true, n: 0, t: 0, couleurs: [], sugg: {}, usages: {}, sl: { s: 0, l: 0, w: 0 } });
function validerAppris(o){
  if(!o || typeof o !== 'object' || o.v !== 1 || !Array.isArray(o.couleurs)) return neufAppris();
  const r = neufAppris();
  r.actif = o.actif !== false; r.n = Math.max(0, Math.floor(Number(o.n) || 0)); r.t = Number(o.t) || 0;
  r.couleurs = o.couleurs.filter(c => c && /^#[0-9a-f]{6}$/i.test(c.hex) && Number(c.w) > 0).map(c => ({ hex: c.hex.toLowerCase(), w: Number(c.w), u: (c.u && typeof c.u === 'object') ? c.u : {} })).sort((a, b) => b.w - a.w).slice(0, MAX_FAVORIS);
  if(o.sugg && typeof o.sugg === 'object') Object.keys(o.sugg).slice(0, 40).forEach(k => { const x = o.sugg[k]; if(x && Number(x.s) >= 0 && Number(x.c) >= 0) r.sugg[String(k).slice(0, 40)] = { c: Math.floor(Number(x.c)), s: Math.floor(Number(x.s)) }; });
  if(o.usages && typeof o.usages === 'object') Object.keys(o.usages).slice(0, 10).forEach(k => { if(Number(o.usages[k]) > 0) r.usages[String(k).slice(0, 20)] = Number(o.usages[k]); });
  if(o.sl && Number(o.sl.w) > 0) r.sl = { s: Number(o.sl.s) || 0, l: Number(o.sl.l) || 0, w: Number(o.sl.w) };
  return r;
}
let appris = (function(){ try { return validerAppris(JSON.parse(localStorage.getItem(CLE_APPRIS) || 'null')); } catch(e){ return neufAppris(); } })();
let minuterieApp = null;
function ecrireApprisLocal(){ try { localStorage.setItem(CLE_APPRIS, JSON.stringify(appris)); } catch(e){} }
// Écriture dans les réglages SANS message d'erreur : l'apprentissage se fait en silence, il ne doit jamais déranger
async function prefsSilencieux(patch){
  try {
    if(typeof sb === 'undefined') return false;
    const { data: u } = await sb.auth.getUser(); if(!u || !u.user) return false;
    const { data, error: e1 } = await sb.from('user_settings').select('id,user_preferences').eq('user_id', u.user.id).maybeSingle();
    if(e1) return false;
    const prefs = Object.assign({}, (data && data.user_preferences) || {}, patch);
    const { error } = data ? await sb.from('user_settings').update({ user_preferences: prefs }).eq('id', data.id) : await sb.from('user_settings').upsert({ user_id: u.user.id, user_preferences: prefs }, { onConflict: 'user_id' });
    return !error;
  } catch(e){ return false; }
}
function sauverAppris(vite){
  ecrireApprisLocal();
  clearTimeout(minuterieApp);
  const go = () => { const o = {}; o[CLE_APPRIS] = appris; return prefsSilencieux(o); };
  if(vite) return go();
  minuterieApp = setTimeout(go, 2000);
}
async function chargerApprisDistant(){
  try {
    if(typeof sb === 'undefined') return;
    const { data: u } = await sb.auth.getUser(); if(!u || !u.user) return;
    const { data } = await sb.from('user_settings').select('user_preferences').eq('user_id', u.user.id).maybeSingle();
    const d = data && data.user_preferences && data.user_preferences[CLE_APPRIS];
    if(!d) return;
    const r = validerAppris(d);
    if(r.t > appris.t){ appris = r; ecrireApprisLocal(); if(S.vue === 'accueil' || S.vue === 'atelier'){ if(racine()) afficher(true); } }
  } catch(e){}
}
const usageDe = k => k === 'fond' || k === 'clair' ? 'fond' : k === 'texte' ? 'texte' : k === 'accent' ? 'accent' : k === 'bordCouleur' || k === 'bordure' ? 'bordure' : (k || 'autre');
const estNeutre = hex => { const h = rgb2hsl(hex2rgb(hex)); return h[1] < 8; };
// Une couleur est apprise avec un poids : 3 = je l'enregistre, 2 = je la garde dans une création, 1 = je la prends ou la choisis
function apprendre(hex, poids, usage, nomSuggestion){
  hex = String(hex || '').toLowerCase(); if(!appris.actif || !/^#[0-9a-f]{6}$/.test(hex)) return;
  appris.couleurs.forEach(c => { c.w *= DECROISSANCE; });   // les choix récents comptent un peu plus que les anciens
  const rgb = hex2rgb(hex);
  const proche = appris.couleurs.filter(c => ecart(rgb, hex2rgb(c.hex)) < FUSION_ECART).sort((a, b) => ecart(rgb, hex2rgb(a.hex)) - ecart(rgb, hex2rgb(b.hex)))[0];
  const u = usageDe(usage);
  if(proche){ proche.w += poids; proche.u[u] = (proche.u[u] || 0) + 1; }
  else { appris.couleurs.push({ hex, w: poids, u: { [u]: 1 } }); }
  appris.couleurs = appris.couleurs.filter(c => c.w > 0.05).sort((a, b) => b.w - a.w).slice(0, MAX_FAVORIS);
  appris.usages[u] = (appris.usages[u] || 0) + 1;
  if(!estNeutre(hex)){ const hsl = rgb2hsl(rgb); appris.sl.s += hsl[1] * poids; appris.sl.l += hsl[2] * poids; appris.sl.w += poids; }
  if(nomSuggestion){ const x = appris.sugg[nomSuggestion] || (appris.sugg[nomSuggestion] = { c: 0, s: 0 }); x.c++; }
  appris.n++; appris.t = Date.now(); sauverAppris();
}
// Je retire un choix que j'efface : ce qu'il avait appris s'efface avec lui
function desapprendre(hex, poids){
  hex = String(hex || '').toLowerCase(); if(!/^#[0-9a-f]{6}$/.test(hex)) return;
  const rgb = hex2rgb(hex), c = appris.couleurs.filter(x => ecart(rgb, hex2rgb(x.hex)) < FUSION_ECART)[0];
  if(c){ c.w -= poids; if(c.w <= 0.05) appris.couleurs = appris.couleurs.filter(x => x !== c); }
  if(!estNeutre(hex) && appris.sl.w >= poids){ const hsl = rgb2hsl(rgb); appris.sl.s = Math.max(0, appris.sl.s - hsl[1] * poids); appris.sl.l = Math.max(0, appris.sl.l - hsl[2] * poids); appris.sl.w -= poids; }
  appris.n = Math.max(0, appris.n - 1); appris.t = Date.now(); sauverAppris();
}
// Les suggestions montrées mais pas choisies : on compte combien de fois chaque type a été proposé
function noterVues(liste){
  if(!appris.actif) return;
  liste.forEach(nom => { const x = appris.sugg[nom] || (appris.sugg[nom] = { c: 0, s: 0 }); x.s++; });
  sauverAppris();
}
function reinitialiser(){ appris = neufAppris(); ecrireApprisLocal(); sauverAppris(true); }
const assezAppris = () => appris.n >= 2 && appris.couleurs.length >= 1;
function favoris(n){ return appris.couleurs.filter(c => c.w >= 1).slice(0, n || 6); }
// Mon goût pour une couleur : 0 = rien à voir avec mes choix, 100 = identique à ma couleur préférée
function gout(hex){
  const top = appris.couleurs.slice(0, 8); if(!top.length) return 0;
  const maxW = top[0].w, c = hex2rgb(hex); let best = 0;
  top.forEach(f => { const s = (f.w / maxW) * Math.exp(-ecart(c, hex2rgb(f.hex)) / 14); if(s > best) best = s; });
  return Math.round(clamp(best, 0, 1) * 100);
}
function profil(){
  const p = { n: appris.n, douceur: null, clarte: null, usages: [] };
  if(appris.sl.w >= 3){ p.douceur = Math.round(appris.sl.s / appris.sl.w); p.clarte = Math.round(appris.sl.l / appris.sl.w); }
  p.usages = Object.keys(appris.usages).sort((a, b) => appris.usages[b] - appris.usages[a]).slice(0, 3);
  return p;
}
const motDouceur = s => s < 25 ? 'très doux' : s < 45 ? 'doux' : s < 65 ? 'assez vifs' : 'vifs';
const motClarte = l => l < 30 ? 'foncés' : l < 45 ? 'plutôt foncés' : l < 62 ? 'de clarté moyenne' : l < 80 ? 'plutôt clairs' : 'très clairs';
const LIB_USAGE = { fond: 'les fonds', texte: 'les textes', accent: 'les accents', bordure: 'les bordures', decor: 'les décors', tenue: 'les tenues', accessoire: 'les accessoires', visuel: 'les visuels', autre: 'autre chose' };
// Le même nombre de suggestions, mais classées avec mes goûts (une fois qu'il y a assez de choix)
function suggestionsPerso(hex){
  const L = suggestions(hex);
  L.forEach(x => { x.g = assezAppris() ? gout(x.hex) : 0; const v = appris.sugg[x.nom]; x.b = v ? (v.c + 1) / (v.s + 2) : 0.5; x.final = assezAppris() && appris.n >= 3 ? x.a.score * 0.5 + x.g * 0.4 + x.b * 10 : x.a.score; });
  return L.sort((x, y) => y.final - x.final);
}
function conseilsAppris(hex){
  const L = []; if(!appris.actif || appris.n < 3) return L;
  const p = profil(), hsl = rgb2hsl(hex2rgb(hex)), g = gout(hex);
  if(g >= 60) L.push('Elle ressemble à tes couleurs préférées : tu l\'as déjà choisie dans ce genre.');
  if(p.douceur != null && !estNeutre(hex)){
    if(hsl[1] > p.douceur + 25) L.push('Elle est plus vive que d\'habitude : tu choisis plutôt des tons ' + motDouceur(p.douceur) + ' (intensité moyenne ' + p.douceur + ' %).');
    else if(hsl[1] < p.douceur - 25) L.push('Elle est plus pâle que d\'habitude : tu choisis plutôt des tons ' + motDouceur(p.douceur) + ' (intensité moyenne ' + p.douceur + ' %).');
  }
  return L;
}
// Ce que l'IA sait de mes goûts (ajouté à idvPrompt)
function textePrompt(){
  if(!appris.actif || appris.n < 3) return '';
  const f = favoris(5).map(c => c.hex), p = profil();
  if(!f.length) return '';
  return ' Henzo choisit souvent ces couleurs : ' + f.join(', ') + '.' + (p.douceur != null ? ' Il aime les tons ' + motDouceur(p.douceur) + ' (intensité moyenne ' + p.douceur + ' %) et ' + motClarte(p.clarte) + '.' : '') + ' Quand tu proposes des couleurs, tiens compte de ses goûts.';
}

// ---------- Petits outils ----------
async function copier(t, msg){
  try { await navigator.clipboard.writeText(t); toast(msg || 'Copié : ' + t); }
  catch(e){ const a = document.createElement('textarea'); a.value = t; a.style.position = 'fixed'; a.style.opacity = '0'; document.body.appendChild(a); a.select(); try { document.execCommand('copy'); toast(msg || 'Copié : ' + t); } catch(x){ toast('Copie à la main : ' + t, 'info'); } a.remove(); }
}
const icone = (n, t) => (typeof agIcon === 'function' ? agIcon(n, t || 18) : '');
const racine = () => document.getElementById('idvRoot');

// ---------- Les morceaux d'écran ----------
function logoHaut(){
  return '<div class="idv-logo"><img class="hz-on-dark" src="logos/logo-horizontal-clair-fondsombre.png" alt="Henzo Studio"><img class="hz-on-light" src="logos/logo-horizontal-sombre-fondclair.png" alt="Henzo Studio"></div>';
}
function navHtml(){
  const T = [['couleurs', 'Couleurs'], ['polices', 'Polices'], ['logos', 'Logos'], ['guide', 'Guide'], ['atelier', 'Atelier']];
  return '<div class="idv-tabs" role="tablist">' + T.map(t => '<button type="button" role="tab" class="' + (S.vue === t[0] ? 'on' : '') + '" aria-selected="' + (S.vue === t[0]) + '" data-act="vue" data-v="' + t[0] + '">' + t[1] + '</button>').join('') + '</div>';
}
function entete(titre, sous){
  return '<button type="button" class="idv-retour" data-act="vue" data-v="accueil">' + icone('chev', 16) + ' Mon identité</button>' + '<h3 class="idv-h">' + E(titre) + '</h3>' + (sous ? '<p class="idv-p">' + E(sous) + '</p>' : '') + navHtml();
}
function roueMarque(sel, taille){
  const cx = 100, cy = 100, r0 = 34, r1 = 98, n = 5, ep = (r1 - r0) / n; let s = '';
  const arc = (a, b, c, d) => { const P = (r, ang) => [cx + r * Math.cos(ang * Math.PI / 180), cy + r * Math.sin(ang * Math.PI / 180)]; const p1 = P(d, a), p2 = P(d, b), p3 = P(c, b), p4 = P(c, a); return 'M' + p1[0].toFixed(1) + ' ' + p1[1].toFixed(1) + ' A' + d + ' ' + d + ' 0 0 1 ' + p2[0].toFixed(1) + ' ' + p2[1].toFixed(1) + ' L' + p3[0].toFixed(1) + ' ' + p3[1].toFixed(1) + ' A' + c + ' ' + c + ' 0 0 0 ' + p4[0].toFixed(1) + ' ' + p4[1].toFixed(1) + ' Z'; };
  MARQUE.forEach((m, k) => m.n.forEach((x, j) => {
    const a0 = -90 + k * 120 + 1, a1 = -90 + (k + 1) * 120 - 1, on = sel && sel.k === k && sel.j === j;
    s += '<path class="idv-seg' + (on ? ' on' : '') + '" tabindex="0" role="button" data-act="nuance" data-k="' + k + '" data-j="' + j + '" aria-label="' + E(m.c.nom + ', ' + x.nom + ', ' + x.hex) + '" d="' + arc(a0, a1, r0 + j * ep, r0 + (j + 1) * ep - 1) + '" fill="' + x.hex + '"/>';
  }));
  let pt = '';
  if(sel){ const a = (-90 + sel.k * 120 + 60) * Math.PI / 180, r = r0 + (sel.j + .5) * ep; pt = '<circle class="idv-pt" cx="' + (cx + r * Math.cos(a)).toFixed(1) + '" cy="' + (cy + r * Math.sin(a)).toFixed(1) + '" r="8"/>'; }
  return '<svg class="idv-roue" viewBox="0 0 200 200" width="' + (taille || 220) + '" height="' + (taille || 220) + '" role="group" aria-label="Roue de couleurs de ma marque">' + s + pt + '<image href="logos/symbole-avatar-transparent.png" x="72" y="72" width="56" height="56"/></svg>';
}
function carteCouleur(hex, nom, ctx){
  const i = infos(hex);
  return '<div class="idv-cc"><i class="idv-sw" style="background:' + i.hex + '"></i><div class="idv-cc-t"><b>' + E(nom || 'Couleur') + '</b><span>' + i.hex.toUpperCase() + '</span><small>RVB ' + i.txtRgb + '</small><small>TSL ' + i.txtHsl + '</small></div></div>' +
    '<div class="idv-row"><button type="button" class="idv-b" data-act="copie" data-t="' + i.hex.toUpperCase() + '">' + icone('copy', 16) + ' Copier le code</button><button type="button" class="idv-b sec" data-act="copie" data-t="rgb(' + i.rgb.join(', ') + ')">Copier RVB</button>' +
    (ctx === 'atelier' ? '' : '<button type="button" class="idv-b sec" data-act="atelier" data-hex="' + i.hex + '">Utiliser dans l\'atelier</button>') + '</div>';
}

// ---------- Les vues ----------
function vueAccueil(){
  const cs = COULEURS.map(c => '<button type="button" class="idv-bande" data-act="copie" data-t="' + c.hex.toUpperCase() + '" aria-label="Copier ' + E(c.nom) + ' ' + c.hex.toUpperCase() + '"><i style="background:' + c.hex + '"></i><b>' + E(c.nom) + '</b><span>' + c.hex.toUpperCase() + '</span></button>').join('');
  const ps = POLICES.map(p => '<div class="idv-pol"><span style="font-family:' + p.fam + ',Inter,sans-serif;font-weight:' + p.poids + ';' + (p.id === 'outfit' ? 'letter-spacing:.2em;font-size:20px' : p.id === 'franklin' ? 'font-size:18px' : 'font-size:14px') + '">' + E(p.ex) + '</span><small>' + E(p.nom) + ' · ' + E(p.role) + '</small></div>').join('');
  const tuile = (v, ic, t, s) => '<button type="button" class="idv-tuile" data-act="vue" data-v="' + v + '"><span class="idv-ic">' + ic + '</span><b>' + t + '</b><small>' + s + '</small></button>';
  return logoHaut() + '<h3 class="idv-h">Mon identité visuelle</h3><p class="idv-p">Ma patte en un coup d\'oeil. Tout est là, tout est à télécharger.</p>' +
    '<div class="idv-patte"><b>Ma patte en une phrase</b><p>' + E(PATTE) + '</p></div>' +
    '<div class="idv-sec">Mes 3 couleurs</div><div class="idv-bandes">' + cs + '</div>' +
    '<div class="idv-sec">Mes polices</div><div class="idv-card">' + ps + '</div>' +
    '<div class="idv-sec">Ce que j\'ai appris de toi</div>' + carteApprisHtml() +
    '<div class="idv-sec">Mes espaces</div><div class="idv-tuiles">' +
      tuile('couleurs', icone('palette', 20), 'Couleurs', 'Roue et codes') + tuile('polices', '<span class="idv-aa">Aa</span>', 'Polices', 'Quand les utiliser') +
      tuile('logos', icone('image', 20), 'Logos', LOGOS.length + ' fichiers et 4 modèles') + tuile('guide', icone('bulb', 20), 'Guide', 'Couleurs et retouche') + '</div>' +
    '<button type="button" class="idv-b grand" data-act="vue" data-v="atelier">' + icone('palette', 18) + ' Ouvrir mon atelier couleurs</button>';
}
function vueCouleurs(){
  const m = MARQUE[S.sel.k], x = m.n[S.sel.j];
  const off = COULEURS.map(c => '<div class="idv-off"><i class="idv-sw pt" style="background:' + c.hex + '"></i><span><b>' + E(c.nom) + '</b><small>' + c.hex.toUpperCase() + ' · RVB ' + hex2rgb(c.hex).join(' ') + '</small><small>' + E(c.note) + '</small></span><button type="button" class="idv-b sec petit" data-act="copie" data-t="' + c.hex.toUpperCase() + '">Copier</button></div>').join('');
  const nu = MARQUE.map(mm => '<div class="idv-nu"><b>' + E(mm.c.nom) + '</b><div>' + mm.n.map(y => '<button type="button" class="idv-pastille" style="background:' + y.hex + ';color:' + lisible(y.hex) + '" data-act="copie" data-t="' + y.hex.toUpperCase() + '" title="' + E(y.nom) + '"><span>' + y.hex.slice(1).toUpperCase() + '</span></button>').join('') + '</div></div>').join('');
  return entete('Mes couleurs', 'Ma roue de couleurs : 3 couleurs de ma marque, 5 niveaux chacune.') +
    '<div class="idv-card centre">' + roueMarque(S.sel, 230) + '<p class="idv-p centre">Touche une nuance pour voir son code.</p></div>' +
    '<div class="idv-card">' + carteCouleur(x.hex, m.c.nom + ' : ' + x.nom, 'couleurs') + (x.officielle ? '<p class="idv-p">C\'est une de mes 3 couleurs officielles.</p>' : '<p class="idv-p">Nuance calculée à partir de ' + E(m.c.nom.toLowerCase()) + '.</p>') + '</div>' +
    '<div class="idv-sec">Mes 3 couleurs officielles</div><div class="idv-card">' + off + '</div>' +
    '<div class="idv-sec">Toutes les nuances (calculées)</div><div class="idv-card">' + nu + '<p class="idv-p">Touche une pastille pour copier son code. Seules les 3 couleurs officielles viennent de mon kit : les autres nuances sont calculées pour t\'aider à choisir.</p></div>';
}
function vuePolices(){
  const cartes = POLICES.map(p => '<div class="idv-card"><div class="idv-role">' + E(p.role) + '</div><div class="idv-spec" style="font-family:' + p.fam + ',Inter,sans-serif;font-weight:' + p.poids + ';' + (p.id === 'outfit' ? 'letter-spacing:.22em;font-size:34px' : p.id === 'franklin' ? 'font-size:26px;line-height:1.15' : 'font-size:17px;line-height:1.5') + '">' + E(p.ex) + '</div>' +
    '<b class="idv-nomp">' + E(p.nom) + '</b><p class="idv-p">' + E(p.regle) + '</p>' +
    '<div class="idv-row"><a class="idv-b" href="' + p.fichier + '" download>' + icone('download', 16) + ' Télécharger (.ttf)</a><button type="button" class="idv-b sec" data-act="copie" data-t="' + E(p.nom) + '">Copier le nom</button></div></div>').join('');
  return entete('Mes polices', '3 polices, 3 rôles. Toutes sans empattements, pour rester dans la même famille visuelle.') + cartes +
    '<div class="idv-card"><b>Quel texte, quelle police ?</b><div class="idv-tab"><div><span>Le logo</span><b>Outfit</b></div><div><span>Un titre, une accroche</span><b>Libre Franklin</b></div><div><span>Une légende, un message, une mention</span><b>Inter</b></div></div>' +
    '<div class="idv-row"><a class="idv-b sec" href="polices/Henzo-Studio-Polices-Guide.pdf" target="_blank" rel="noopener">Guide des polices (PDF)</a></div></div>';
}
function apercu(l){
  const fond = l.fond === 'clair' ? 'idv-fclair' : l.fond === 'sombre' ? 'idv-fsombre' : 'idv-fimage';
  return '<div class="idv-prev ' + fond + '"><img src="logos/' + E(l.f) + '" alt="' + E(l.nom) + '" loading="lazy"></div>';
}
function vueLogos(){
  const logos = LOGOS.map(l => '<div class="idv-card idv-fic">' + apercu(l) + '<div class="idv-fic-t"><b>' + E(l.nom) + '</b><small>' + E(l.dim) + ' px</small><p>' + E(l.usage) + '</p></div><a class="idv-b sec" href="logos/' + E(l.f) + '" download aria-label="Télécharger ' + E(l.nom) + '">' + icone('download', 16) + ' Télécharger</a></div>').join('');
  const modeles = MODELES.map(l => '<div class="idv-card idv-fic"><div class="idv-prev idv-fimage"><img src="identite/modeles/' + E(l.f) + '" alt="' + E(l.nom) + '" loading="lazy"></div><div class="idv-fic-t"><b>' + E(l.nom) + '</b><small>' + E(l.dim) + ' px</small><p>' + E(l.usage) + '</p></div><a class="idv-b sec" href="identite/modeles/' + E(l.f) + '" download>' + icone('download', 16) + ' Télécharger</a></div>').join('');
  return entete('Mes logos', 'Chaque version a un usage précis. Prends toujours la bonne selon le fond.') +
    '<div class="idv-card"><b>Tout d\'un coup</b><p class="idv-p">Le kit complet : logos, modèles, polices et guides (environ 2,3 Mo).</p><div class="idv-row"><a class="idv-b" href="identite/Henzo-Studio-Kit-Complet.zip" download>' + icone('download', 16) + ' Télécharger tout (ZIP)</a><a class="idv-b sec" href="identite/Henzo-Studio-Guide-Logo.pdf" target="_blank" rel="noopener">Guide du logo (PDF)</a></div></div>' +
    '<div class="idv-card"><b>Le sens du symbole</b><p class="idv-p">Un cadre de visée avec un point central, coupé d\'une fine double fente horizontale, comme le diaphragme d\'un appareil photo : rester concentré sur l\'objectif, et amener la vision du client et la mienne vers le même but. Il remplace le « O » de HENZO.</p></div>' +
    '<div class="idv-sec">Quel fichier pour quel usage</div>' + logos +
    '<div class="idv-sec">Mes 4 modèles pour les réseaux sociaux</div>' + modeles +
    '<div class="idv-sec">À faire et à éviter</div><div class="idv-card idv-regles"><div class="ok"><b>À faire</b><p>Garder un espace vide tout autour du logo, sans texte ni élément collé dessus.</p><p>Utiliser la version sombre sur fond clair, et la version claire sur fond sombre.</p></div><div class="non"><b>À éviter</b><p>Ne jamais changer la couleur du symbole : toujours vert olive.</p><p>Ne jamais déformer, étirer ou faire pivoter le logo.</p></div></div>' +
    '<div class="idv-card"><b>Taille minimale</b><p class="idv-p">En dessous de 120 px de large (logo complet) ou 24 px (symbole seul), le logo perd en lisibilité. Pour les très petits formats, utilise le symbole seul.</p></div>';
}
const GUIDE = [
  { t: 'Comprendre les couleurs', o: true, c: ['Une couleur se décrit avec 3 réglages.', 'Teinte : la couleur elle-même (vert, bleu, rouge...). Saturation : à quel point elle est vive ou douce. Luminosité : à quel point elle est claire ou foncée.', 'Ma signature, le vert olive, a une teinte verte jaunâtre, une saturation douce et une luminosité moyenne. C\'est ce mélange qui la rend calme et élégante : quand tu retouches, garde ces trois réglages proches.'] },
  { t: 'Mes 3 couleurs et leurs rôles', c: ['Vert olive : la signature. Le symbole du logo est toujours en vert olive, et c\'est ma couleur d\'accent pour les cadres, les détails et les boutons.', 'Noir profond : le fond principal, et la couleur des textes sur fond clair.', 'Blanc cassé : les fonds clairs, et la couleur des textes sur fond sombre.', 'Pour trouver des nuances proches, utilise la roue de ma marque dans l\'atelier.'] },
  { t: 'Retoucher en gardant ma patte', c: ['Change le décor, pas la peau : la palette sert aux fonds, aux accessoires, aux textes et aux visuels. Ne touche pas à la couleur naturelle de la peau pour la faire entrer dans la palette.', 'Pour un fond de studio, choisis une couleur douce (peu saturée) dans ma roue : elle laisse la peau ressortir.', 'Sur toute une série, garde le même traitement (mêmes réglages de couleur et de lumière) pour que les photos se ressemblent.', 'Vérifie ta couleur sur ton téléphone ET sur un autre écran : un écran peut tromper.', 'Reste dans 2 ou 3 couleurs dominantes par image : c\'est ce qui fait qu\'on te reconnaît.'] },
  { t: 'Ce qui fait perdre ma patte', c: ['Des couleurs trop vives ou trop saturées.', 'Un titre dans la police du logo, ou un texte dans une police inventée.', 'Un logo déformé, étiré, ou dans une autre couleur que le vert olive.', 'Un filigrane blanc sur une photo très claire, où on ne le voit plus (prends le filigrane noir).'] },
  { t: 'Mes polices : quand utiliser laquelle', c: ['Outfit : le logo uniquement, jamais ailleurs. Le nom HENZO ne s\'écrit pas en toutes lettres dans cette police : on pose le logo.', 'Libre Franklin : les titres et les accroches.', 'Inter : tout le texte du quotidien (légendes, descriptions, messages, mentions en petit).'] },
  { t: 'Signer mes photos', c: ['Photo sombre ou contrastée : filigrane blanc.', 'Photo très claire (robe blanche, studio clair, décor pastel) : filigrane noir.', 'Photo de profil : l\'avatar rond. Très petit format : le symbole seul.'] },
  { t: 'Mon contrôle avant de publier', c: ['1. Les couleurs de l\'image sont-elles douces et dans ma palette ?', '2. La peau garde-t-elle sa couleur naturelle ?', '3. Le titre est-il en Libre Franklin et le texte en Inter ?', '4. Le logo est-il dans la bonne version, avec de l\'espace autour ?', '5. Si quelqu\'un voit cette image sans mon nom, pense-t-il à moi ?'] }
];
function vueGuide(){
  const L = GUIDE.map(g => '<details class="idv-det"' + (g.o ? ' open' : '') + '><summary>' + E(g.t) + '</summary><div>' + g.c.map(x => '<p>' + E(x) + '</p>').join('') + '</div></details>').join('');
  return entete('Guide : couleurs et retouche', 'Des repères simples pour comprendre les couleurs et garder ma patte.') + L +
    '<div class="idv-card"><b>Les modèles de réseaux sociaux</b><p class="idv-p">4 modèles prêts à l\'emploi (posts carrés et stories) sont dans Logos.</p><div class="idv-row"><button type="button" class="idv-b sec" data-act="vue" data-v="logos">Voir les logos et modèles</button><button type="button" class="idv-b" data-act="vue" data-v="atelier">Ouvrir l\'atelier</button></div></div>';
}

// ----- Atelier -----
const USAGES = [['fond', 'Fond de studio'], ['tenue', 'Tenue'], ['decor', 'Décor'], ['accessoire', 'Accessoire'], ['visuel', 'Texte ou visuel']];
function sliderHtml(id, lib, val){ return '<label class="idv-sl" for="' + id + '"><span>' + lib + '</span><input id="' + id + '" type="range" min="0" max="100" value="' + Math.round(val) + '" data-act="slider" data-p="' + id.slice(3) + '" aria-label="' + lib + '"><output id="' + id + 'v">' + Math.round(val) + ' %</output></label>'; }
function rouePleine(){
  const stops = []; for(let i = 0; i <= 12; i++) stops.push('hsl(' + (i * 30) + ' 100% 50%)');
  const th = S.h * Math.PI / 180, r = 41;   // marqueur en % du diamètre
  const x = 50 + r * Math.sin(th), y = 50 - r * Math.cos(th);
  return '<div class="idv-hue" id="idvHue" role="slider" tabindex="0" aria-label="Teinte" aria-valuemin="0" aria-valuemax="359" aria-valuenow="' + Math.round(S.h) + '" style="background:conic-gradient(from 0deg,' + stops.join(',') + ')"><div class="idv-hue-trou"></div><i class="idv-hue-pt" id="idvHuePt" style="left:' + x.toFixed(1) + '%;top:' + y.toFixed(1) + '%;background:' + S.hex + '"></i></div>';
}
function panneauResultat(){
  const i = infos(S.hex), a = accord(S.hex), sug = suggestionsPerso(S.hex), cons = conseils(S.hex, S.usage).concat(conseilsAppris(S.hex));
  const bon = a.score >= 60 ? 'bon' : a.score >= 35 ? 'moyen' : 'bas';
  return '<div class="idv-card"><div class="idv-cc"><i class="idv-sw gros" style="background:' + i.hex + '"></i><div class="idv-cc-t"><b>Ma couleur de travail</b><span>' + i.hex.toUpperCase() + '</span><small>RVB ' + i.txtRgb + '</small><small>TSL ' + i.txtHsl + '</small></div></div>' +
    '<div class="idv-row"><button type="button" class="idv-b" data-act="copie" data-t="' + i.hex.toUpperCase() + '">' + icone('copy', 16) + ' Copier le code</button><button type="button" class="idv-b sec" data-act="copie" data-t="rgb(' + i.rgb.join(', ') + ')">Copier RVB</button></div>' +
    '<div class="idv-acc ' + bon + '"><div class="idv-acc-t"><span>Accord avec ma marque</span><b>' + a.score + ' %</b></div><div class="idv-bar"><i style="width:' + a.score + '%"></i></div><small>' + E(a.etiquette) + ' · la plus proche : ' + E(a.proche.nom) + ' (' + a.proche.hex.toUpperCase() + ')</small>' +
    (a.score < 98 ? '<button type="button" class="idv-b sec petit" data-act="couleur" data-hex="' + a.proche.hex + '">Prendre ' + E(a.proche.hex.toUpperCase()) + '</button>' : '') + '</div></div>' +
    '<div class="idv-sec">Pour quel usage ?</div><div class="idv-chips" role="group" aria-label="Usage">' + USAGES.map(u => '<button type="button" class="' + (S.usage === u[0] ? 'on' : '') + '" data-act="usage" data-u="' + u[0] + '" aria-pressed="' + (S.usage === u[0]) + '">' + u[1] + '</button>').join('') + '</div>' +
    '<div class="idv-sec">Mes conseils pour cette couleur</div><div class="idv-card idv-cons">' + cons.map(c => '<p>' + E(c) + '</p>').join('') + '</div>' +
    blocFavoris() + '<div class="idv-sec">Suggestions de couleurs</div><div class="idv-card" id="idvSug">' + sug.slice(0, 7).map(s => '<div class="idv-sg"><i class="idv-sw pt" style="background:' + s.hex + '"></i><span><b>' + E(s.nom) + '</b><small>' + s.hex.toUpperCase() + ' · ' + E(s.why) + '</small><small class="idv-mini ' + (s.a.score >= 60 ? 'bon' : 'bas') + '">' + (s.a.score >= 60 ? 'Garde ma patte' : 'S\'éloigne de ma patte') + ' · ' + s.a.score + ' %' + (s.g >= 55 ? ' · Dans tes goûts' : '') + '</small></span><button type="button" class="idv-b sec petit" data-act="couleur" data-hex="' + s.hex + '" data-kind="' + E(s.nom) + '">Choisir</button></div>').join('') + '</div>';
}
function blocIA(){
  const dispo = typeof iaHasKey === 'function' ? !!iaHasKey() : false;
  let h = '<div class="idv-sec">Idées de l\'IA</div><div class="idv-card" id="idvIA">';
  if(!dispo) return h + '<p class="idv-p">L\'IA n\'est pas encore branchée. Les conseils et suggestions ci-dessus marchent sans elle. Pour l\'activer, ajoute une clé dans les réglages de l\'IA.</p></div>';
  h += '<p class="idv-p">L\'IA connaît ma marque et propose 3 couleurs avec leur code exact pour cet usage.</p><button type="button" class="idv-b" data-act="ia"' + (S.iaBusy ? ' disabled' : '') + '>' + icone('sparkles', 16) + ' ' + (S.iaBusy ? 'Je réfléchis...' : 'Demander à l\'IA') + '</button>';
  if(S.ia){
    if(S.ia.erreur) h += '<p class="idv-p">' + E(S.ia.erreur) + '</p>';
    else h += S.ia.l.map(x => '<div class="idv-sg"><i class="idv-sw pt" style="background:' + x.hex + '"></i><span><b>' + x.hex.toUpperCase() + '</b><small>' + E(x.txt) + '</small><small class="idv-mini ' + (x.a >= 60 ? 'bon' : 'bas') + '">' + (x.a >= 60 ? 'Garde ma patte' : 'S\'éloigne de ma patte') + ' · ' + x.a + ' %</small></span><button type="button" class="idv-b sec petit" data-act="couleur" data-hex="' + x.hex + '" data-kind="ia">Choisir</button></div>').join('');
  }
  return h + '</div>';
}
function blocFavoris(){
  if(!appris.actif || !assezAppris()) return '';
  const f = favoris(6); if(!f.length) return '';
  return '<div class="idv-sec">Tes couleurs préférées</div><div class="idv-card"><div class="idv-pal-sw">' + f.map(c => '<button type="button" style="background:' + c.hex + '" data-act="couleur" data-hex="' + c.hex + '" data-kind="favori" aria-label="Prendre ' + c.hex.toUpperCase() + '" title="' + c.hex.toUpperCase() + '"></button>').join('') + '</div><p class="idv-p">Les couleurs que tu choisis le plus souvent. Touche-en une pour la prendre.</p></div>';
}
function carteApprisHtml(){
  const p = profil(), f = favoris(6);
  let h = '<div class="idv-card idv-app">';
  if(!appris.actif) h += '<p class="idv-p">L\'apprentissage est en pause : je ne retiens plus rien de nouveau. Ce que j\'ai déjà appris reste gardé.</p>';
  else if(!assezAppris()) h += '<p class="idv-p">Je n\'ai pas encore assez de choix pour te connaître. Enregistre des couleurs dans l\'atelier et garde-en dans tes créations : je retiens tes goûts pour mieux te conseiller.</p>';
  else {
    h += '<p class="idv-p">J\'ai retenu <b>' + appris.n + '</b> choix de couleurs.</p>';
    if(f.length) h += '<div class="idv-pal-sw" aria-label="Mes couleurs préférées">' + f.map(c => '<button type="button" style="background:' + c.hex + '" data-act="copie" data-t="' + c.hex.toUpperCase() + '" aria-label="Copier ' + c.hex.toUpperCase() + '" title="' + c.hex.toUpperCase() + '"></button>').join('') + '</div><p class="idv-p">Mes couleurs préférées. Touche pour copier le code.</p>';
    if(p.douceur != null) h += '<p class="idv-p">Tu choisis plutôt des tons <b>' + motDouceur(p.douceur) + '</b> (intensité moyenne ' + p.douceur + ' %) et <b>' + motClarte(p.clarte) + '</b> (clarté moyenne ' + p.clarte + ' %).</p>';
    if(p.usages.length) h += '<p class="idv-p">Tu choisis surtout des couleurs pour ' + p.usages.map(u => LIB_USAGE[u] || u).join(', ') + '.</p>';
  }
  h += '<p class="idv-p">Je ne garde que des codes de couleur : jamais tes photos.</p>' +
    '<div class="idv-row"><button type="button" class="idv-b sec" data-act="appris-pause">' + (appris.actif ? 'Mettre en pause' : 'Reprendre l\'apprentissage') + '</button>' +
    (appris.n || appris.couleurs.length ? '<button type="button" class="idv-b sec" data-act="appris-oubli">Tout oublier</button>' : '') + '</div></div>';
  return h;
}
function blocChoix(){
  const L = S.choix;
  return '<div class="idv-sec">Mes choix enregistrés</div><div class="idv-card" id="idvChoix">' + (L.length ? L.map((x, i) => '<div class="idv-sg"><i class="idv-sw pt" style="background:' + x.hex + '"></i><span><b>' + x.hex.toUpperCase() + '</b><small>' + E((USAGES.filter(u => u[0] === x.usage)[0] || ['', 'Couleur'])[1]) + ' · ' + (x.date ? E(x.date) : '') + '</small></span><button type="button" class="idv-b sec petit" data-act="couleur" data-hex="' + x.hex + '">Reprendre</button><button type="button" class="idv-b sec petit" data-act="supprchoix" data-i="' + i + '" aria-label="Supprimer ce choix">' + icone('trash', 15) + '</button></div>').join('') : '<p class="idv-p">Aucun choix pour l\'instant. Touche « Enregistrer ce choix » pour garder une couleur.</p>') + '</div>';
}
function vueAtelier(){
  const onglets = '<div class="idv-tabs sec" role="tablist"><button type="button" role="tab" class="' + (S.onglet === 'marque' ? 'on' : '') + '" aria-selected="' + (S.onglet === 'marque') + '" data-act="onglet" data-o="marque">Ma marque</button><button type="button" role="tab" class="' + (S.onglet === 'toutes' ? 'on' : '') + '" aria-selected="' + (S.onglet === 'toutes') + '" data-act="onglet" data-o="toutes">Toutes les couleurs</button></div>';
  let roues;
  if(S.onglet === 'marque'){
    roues = '<div class="idv-card centre">' + roueMarque(S.sel, 230) + '<p class="idv-p centre">Choisis une nuance de ma marque, puis ajuste-la.</p>' +
      '<div class="idv-chips"><button type="button" data-act="ajuste" data-a="clair">Plus clair</button><button type="button" data-act="ajuste" data-a="fonce">Plus foncé</button><button type="button" data-act="ajuste" data-a="doux">Plus doux</button><button type="button" data-act="ajuste" data-a="vif">Plus vif</button></div></div>';
  } else {
    roues = '<div class="idv-card centre"><p class="idv-p centre">Touche ou glisse sur la roue pour choisir une teinte. Ensuite règle l\'intensité et la clarté.</p>' + rouePleine() + sliderHtml('idvs', 'Intensité (saturation)', S.s) + sliderHtml('idvl', 'Clarté (luminosité)', S.l) + '</div>';
  }
  return logoHaut() + '<button type="button" class="idv-retour" data-act="vue" data-v="accueil">' + icone('chev', 16) + ' Mon identité</button><h3 class="idv-h">Je retouche</h3><p class="idv-p">Choisis une couleur précise sans te perdre. Ma marque d\'abord, d\'autres idées ensuite.</p>' + navHtml() + onglets + roues +
    '<div id="idvRes">' + panneauResultat() + '</div><button type="button" class="idv-b grand" data-act="enregistrer">Enregistrer ce choix</button>' + blocIA() + blocChoix();
}
const VUES = { accueil: vueAccueil, couleurs: vueCouleurs, polices: vuePolices, logos: vueLogos, guide: vueGuide, atelier: vueAtelier };

// ---------- Affichage ----------
function conteneurDefilant(){ const r = racine(); return r ? r.closest('.modal') : null; }
function afficher(garder){
  const r = racine(); if(!r) return;
  const sc = conteneurDefilant(), y = sc ? sc.scrollTop : 0;
  r.innerHTML = (VUES[S.vue] || vueAccueil)();
  if(sc) sc.scrollTop = garder ? y : 0;
}
function majResultat(){   // met à jour seulement le panneau de résultat (pendant qu'on glisse un curseur)
  const el = document.getElementById('idvRes'); if(el) el.innerHTML = panneauResultat();
  const pt = document.getElementById('idvHuePt'); if(pt){ pt.style.background = S.hex; const th = S.h * Math.PI / 180; pt.style.left = (50 + 41 * Math.sin(th)).toFixed(1) + '%'; pt.style.top = (50 - 41 * Math.cos(th)).toFixed(1) + '%'; }
  const hue = document.getElementById('idvHue'); if(hue) hue.setAttribute('aria-valuenow', String(Math.round(S.h)));
  const sv = document.getElementById('idvs'), lv = document.getElementById('idvl');
  if(sv){ sv.value = Math.round(S.s); const o = document.getElementById('idvsv'); if(o) o.textContent = Math.round(S.s) + ' %'; }
  if(lv){ lv.value = Math.round(S.l); const o = document.getElementById('idvlv'); if(o) o.textContent = Math.round(S.l) + ' %'; }
}
function majChoix(){ const el = document.getElementById('idvChoix'); if(el && S.vue === 'atelier'){ const tmp = document.createElement('div'); tmp.innerHTML = blocChoix(); const n = tmp.querySelector('#idvChoix'); if(n) el.innerHTML = n.innerHTML; } }
function prendre(hex){
  hex = String(hex || '').toLowerCase(); if(!/^#[0-9a-f]{6}$/.test(hex)) return;
  const hsl = rgb2hsl(hex2rgb(hex)); S.hex = hex; S.h = hsl[0]; S.s = hsl[1]; S.l = hsl[2];
}
function depuisHsl(){ S.hex = hsl2hex(S.h, S.s, S.l); }

async function demanderIA(){
  if(S.iaBusy || typeof callAI !== 'function') return;
  S.iaBusy = true; S.ia = null; afficher(true);
  const u = (USAGES.filter(x => x[0] === S.usage)[0] || ['', 'Couleur'])[1], i = infos(S.hex), a = accord(S.hex);
  const prompt = "Tu es le directeur artistique de Henzo Studio, photographe et vidéaste à Bouaké (Côte d'Ivoire)." + idvPrompt() +
    "\n\nCOULEUR DE TRAVAIL : " + i.hex.toUpperCase() + " (teinte " + Math.round(i.hsl[0]) + " degrés, saturation " + Math.round(i.hsl[1]) + " %, luminosité " + Math.round(i.hsl[2]) + " %). Accord avec la marque : " + a.score + " %. Usage : " + u + "." +
    "\n\nPropose EXACTEMENT 3 couleurs, avec leur code hexadécimal exact, qui gardent la patte de la marque pour cet usage. Réponds en français simple, sans mot technique. Écris une ligne par couleur, au format : #RRGGBB - une phrase de conseil courte. Rien d'autre.";
  try {
    const t = String(await callAI(prompt) || '');
    const l = t.split(/\n+/).map(x => { const m = x.match(/#([0-9a-fA-F]{6})\b/); return m ? { hex: '#' + m[1].toLowerCase(), txt: x.replace(m[0], '').replace(/^[\s\-:·.,;)(]+/, '').replace(/^[-–—:]\s*/, '').trim().slice(0, 220) } : null; }).filter(Boolean).slice(0, 3);
    S.ia = l.length ? { l: l.map(x => Object.assign(x, { a: accord(x.hex).score })) } : { erreur: 'Je n\'ai pas pu lire de couleur dans la réponse. Réessaie dans un instant.' };
  } catch(e){ S.ia = { erreur: 'L\'IA ne répond pas pour le moment. Réessaie dans un instant.' }; }
  S.iaBusy = false; if(racine() && S.vue === 'atelier') afficher(true);
}

// ---------- Clics et gestes ----------
function surClic(ev){
  const b = ev.target.closest('[data-act]'); if(!b) return;
  const a = b.dataset.act;
  if(a === 'vue'){ S.vue = b.dataset.v; afficher(false); return; }
  if(a === 'copie'){ copier(b.dataset.t); return; }
  if(a === 'nuance'){ S.sel = { k: Number(b.dataset.k), j: Number(b.dataset.j) }; if(S.vue === 'atelier'){ prendre(MARQUE[S.sel.k].n[S.sel.j].hex); afficher(true); } else afficher(true); return; }
  if(a === 'atelier'){ if(b.dataset.hex) prendre(b.dataset.hex); S.vue = 'atelier'; S.onglet = 'marque'; afficher(false); return; }
  if(a === 'onglet'){ S.onglet = b.dataset.o; if(S.onglet === 'toutes'){ const hsl = rgb2hsl(hex2rgb(S.hex)); S.h = hsl[0]; S.s = hsl[1]; S.l = hsl[2]; } afficher(true); return; }
  if(a === 'usage'){ S.usage = b.dataset.u; S.ia = null; majResultat(); Array.prototype.forEach.call(document.querySelectorAll('#idvRoot [data-act=usage]'), x => { const on = x.dataset.u === S.usage; x.classList.toggle('on', on); x.setAttribute('aria-pressed', String(on)); }); return; }
  if(a === 'ajuste'){
    const [h, s, l] = rgb2hsl(hex2rgb(S.hex)), k = b.dataset.a;
    const n = k === 'clair' ? [h, s, l + 9] : k === 'fonce' ? [h, s, l - 9] : k === 'doux' ? [h, s * .75, l] : [h, s * 1.25 + 4, l];
    S.h = n[0]; S.s = clamp(n[1], 0, 100); S.l = clamp(n[2], 2, 98); depuisHsl(); majResultat(); return;
  }
  if(a === 'couleur'){
    const kind = b.dataset.kind;
    if(kind && kind !== 'favori'){ if(kind !== 'ia') noterVues(suggestionsPerso(S.hex).slice(0, 7).map(x => x.nom)); apprendre(b.dataset.hex, 1, S.usage, kind === 'ia' ? null : kind); }
    prendre(b.dataset.hex); S.ia = S.ia; afficher(true); return;
  }
  if(a === 'appris-pause'){ appris.actif = !appris.actif; sauverAppris(true); afficher(true); toast(appris.actif ? 'Je réapprends de tes choix' : 'Apprentissage en pause'); return; }
  if(a === 'appris-oubli'){
    (async () => {
      const ok = typeof agConfirm === 'function' ? await agConfirm('Tout oublier ?\nJe retire toutes les couleurs et tous les goûts appris. Tes choix enregistrés dans l\'atelier restent.', { ok: 'Tout oublier' }) : true;
      if(!ok) return; const actif = appris.actif; reinitialiser(); appris.actif = actif; sauverAppris(true); if(racine()) afficher(true); toast('J\'ai tout oublié');
    })();
    return;
  }
  if(a === 'enregistrer'){
    apprendre(S.hex, 3, S.usage); noterVues(suggestionsPerso(S.hex).slice(0, 7).map(x => x.nom));
    S.choix = [{ hex: S.hex, usage: S.usage, date: new Date().toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }) }].concat(S.choix.filter(x => x.hex !== S.hex)).slice(0, 30);
    sauverChoix(); toast('Choix enregistré : ' + S.hex.toUpperCase()); afficher(true); return;
  }
  if(a === 'supprchoix'){ const x = S.choix[Number(b.dataset.i)]; if(x) desapprendre(x.hex, 3); S.choix.splice(Number(b.dataset.i), 1); sauverChoix(); majChoix(); return; }
  if(a === 'ia'){ demanderIA(); return; }
}
function teinteDepuisPoint(el, cx, cy){
  const r = el.getBoundingClientRect(), dx = cx - (r.left + r.width / 2), dy = cy - (r.top + r.height / 2);
  S.h = (Math.atan2(dx, -dy) * 180 / Math.PI + 360) % 360; depuisHsl(); majResultat();
}
let glisse = false;
function surPointeur(ev){
  const w = ev.target.closest && ev.target.closest('#idvHue');
  if(ev.type === 'pointerdown' && w){ glisse = true; try { w.setPointerCapture(ev.pointerId); } catch(e){} teinteDepuisPoint(w, ev.clientX, ev.clientY); ev.preventDefault(); }
  else if(ev.type === 'pointermove' && glisse){ const h = document.getElementById('idvHue'); if(h) teinteDepuisPoint(h, ev.clientX, ev.clientY); }
  else if((ev.type === 'pointerup' || ev.type === 'pointercancel') && glisse){ glisse = false; }
}
function surSaisie(ev){
  const t = ev.target; if(!t || t.type !== 'range') return;
  if(t.id === 'idvs') S.s = Number(t.value); else if(t.id === 'idvl') S.l = Number(t.value); else return;
  depuisHsl(); majResultat();
}
function surClavier(ev){
  const t = ev.target;
  if(t && t.id === 'idvHue' && /Arrow/.test(ev.key)){ S.h = (S.h + (/Right|Up/.test(ev.key) ? 5 : -5) + 360) % 360; depuisHsl(); majResultat(); ev.preventDefault(); }
  else if(t && t.classList && t.classList.contains('idv-seg') && (ev.key === 'Enter' || ev.key === ' ')){ t.dispatchEvent(new MouseEvent('click', { bubbles: true })); ev.preventDefault(); }
}

// ---------- Brancher l'identité sur les autres créations (Créations, Studio de publication) ----------
// 1) Couleurs par défaut = celles de ma marque (et plus celles du thème de l'app, qui change selon le thème choisi)
// 2) Logo par défaut = le logo de ma marque, dans la bonne version selon le fond (clair sur fond sombre, sombre sur fond clair)
// 3) Une palette de marque et une vérification « cette création respecte mon identité » dans les outils de création
const MARQUE_PAR_DEFAUT = { fond: '#0d0f0c', texte: '#f4f2ec', accent: '#8a9a5b', clair: '#f4f2ec', bordure: '#f4f2ec' };
window.idvMarque = MARQUE_PAR_DEFAUT;

const LOGOS_CREA = {};
function chargerLogo(fichier, type){
  return new Promise(ok => { const i = new Image(); i.onload = () => { i._idv = type; ok(i); }; i.onerror = () => ok(null); i.src = 'logos/' + fichier; });
}
// Le logo de la marque, dans la version qui se voit sur ce fond : fond sombre = logo clair, fond clair = logo sombre
window.idvLogoImg = async function(fond){
  if(!LOGOS_CREA.pret){
    const r = await Promise.all([chargerLogo('logo-horizontal-clair-fondsombre.png', 'clair'), chargerLogo('logo-horizontal-sombre-fondclair.png', 'sombre')]);
    LOGOS_CREA.clair = r[0]; LOGOS_CREA.sombre = r[1];
    if(r[0] && r[1]){ r[0]._alt = r[1]; r[1]._alt = r[0]; }
    LOGOS_CREA.pret = true;
  }
  const sombre = lumRel(hex2rgb(/^#[0-9a-f]{6}$/i.test(fond || '') ? fond : MARQUE_PAR_DEFAUT.fond)) < 0.35;
  return (sombre ? LOGOS_CREA.clair : LOGOS_CREA.sombre) || LOGOS_CREA.clair || LOGOS_CREA.sombre || null;
};
let derniereSignature = '';
function apprendreCouleursDe(c, cles, poids){
  const sig = cles.map(k => (c[k] || '').toLowerCase()).join('|'); if(sig === derniereSignature) return; derniereSignature = sig;
  cles.forEach(k => { const hx = (c[k] || '').toLowerCase(); if(/^#[0-9a-f]{6}$/.test(hx) && hx !== MARQUE_PAR_DEFAUT[k === 'bordCouleur' ? 'bordure' : k]) apprendre(hx, poids, k); });
}
function apprendreCreation(){ if(typeof CR !== 'undefined' && CR.cfg) apprendreCouleursDe(CR.cfg, ['fond', 'texte', 'accent'], 2); }
function apprendreMarque(){ if(typeof window.stCouleurs === 'function' && typeof ST !== 'undefined' && ST.m) apprendreCouleursDe(window.stCouleurs(ST.m), ['fond', 'texte', 'accent'], 2); }
(function brancherCreations(){
  let essais = 0;
  const t = setInterval(() => {
    essais++;
    // Couleurs : sans choix de Henzo, c'est la marque (avant : les couleurs du thème de l'app)
    if(typeof window.stCouleurs === 'function' && !window.stCouleurs.__idv){
      const f = function(m){ const c = ((m || (typeof window.stM === 'function' ? window.stM() : {})) || {}).couleurs || {}; return { fond: c.fond || MARQUE_PAR_DEFAUT.fond, texte: c.texte || MARQUE_PAR_DEFAUT.texte, accent: c.accent || MARQUE_PAR_DEFAUT.accent }; };
      f.__idv = true; window.stCouleurs = f;
    }
    // Logo : sans logo ajouté à la main, on prend celui de la marque
    if(typeof window.stLogoImg === 'function' && !window.stLogoImg.__idv){
      const o = window.stLogoImg;
      const f = async function(){
        const r = await o.apply(this, arguments); if(r) return r;
        let fond = null; try { fond = window.stCouleurs().fond; } catch(e){}
        const img = await window.idvLogoImg(fond);
        try { if(img && typeof ST !== 'undefined') ST.logoImg = img; } catch(e){}
        return img;
      };
      f.__idv = true; window.stLogoImg = f;
    }
    // Signature des créations sur fond clair : logo sombre (le logo clair y disparaîtrait)
    if(typeof window.crSignature === 'function' && !window.crSignature.__idv){
      const o = window.crSignature;
      const f = function(g, W, H, c, P, s, clair, logo, pos){ if(clair && logo && logo._idv === 'clair' && logo._alt) logo = logo._alt; return o.call(this, g, W, H, c, P, s, clair, logo, pos); };
      f.__idv = true; window.crSignature = f;
    }
    // Une création exportée : les couleurs que je n'ai PAS laissées par défaut sont des choix (apprises une seule fois par création)
    if(typeof window.crImages === 'function' && !window.crImages.__idv){
      const o = window.crImages;
      const f = async function(){ const r = await o.apply(this, arguments); try { apprendreCreation(); } catch(e){} return r; };
      f.__idv = true; window.crImages = f;
    }
    if(typeof window.stMarqueSave === 'function' && !window.stMarqueSave.__idv){
      const o = window.stMarqueSave;
      const f = async function(){ const r = await o.apply(this, arguments); try { apprendreMarque(); } catch(e){} return r; };
      f.__idv = true; window.stMarqueSave = f;
    }
    if(window.stCouleurs && window.stCouleurs.__idv && window.stLogoImg && window.stLogoImg.__idv && window.crSignature && window.crSignature.__idv && window.crImages && window.crImages.__idv && window.stMarqueSave && window.stMarqueSave.__idv) clearInterval(t);
    else if(essais > 80) clearInterval(t);
  }, 500);
})();

// ----- Palette de marque + vérification, utilisables dans n'importe quel outil de création -----
// reg = { champs: [[clé, libellé], ...], get(clé) -> '#rrggbb', set(clé, '#rrggbb'), tout() -> applique toute l'identité, extras() -> [{ ok, txt }] }
const PAL = { regs: {}, cibles: {} };
const palCouleurs = () => [MARQUE[1].n[0], MARQUE[1].n[1], MARQUE[0].n[0], MARQUE[0].n[1], MARQUE[0].n[2], MARQUE[0].n[3], MARQUE[0].n[4], MARQUE[2].n[4]]
  .map((x, i) => ({ hex: x.hex, nom: [MARQUE[1].c.nom, 'Noir adouci', 'Olive très foncé', 'Olive foncé', 'Vert olive (signature)', 'Olive clair', 'Olive très clair', MARQUE[2].c.nom][i] }));
function palVerif(id){
  const reg = PAL.regs[id]; if(!reg) return { lignes: [], bon: true };
  const L = [];
  reg.champs.forEach(([k, lib]) => {
    const hex = (reg.get(k) || '').toLowerCase(); if(!/^#[0-9a-f]{6}$/.test(hex)) return;
    const a = accord(hex);
    // Pour un accent, on propose une nuance de mon vert olive (pas un gris, même s'il est mathématiquement plus proche)
    let prendre = a.proche.hex;
    if(k === 'accent'){ const c = hex2rgb(hex); prendre = MARQUE[0].n.slice().sort((x, y) => ecart(c, hex2rgb(x.hex)) - ecart(c, hex2rgb(y.hex)))[0].hex; }
    L.push({ ok: a.score >= 60, txt: lib + ' : ' + (a.score >= 60 ? 'dans ma patte' : 'loin de ma patte') + ' (' + a.score + ' %)', k, prendre: a.score >= 60 ? '' : prendre, scr: a.score });
  });
  (reg.extras ? reg.extras() : []).forEach(x => L.push(x));
  return { lignes: L, bon: L.every(x => x.ok) };
}
function palVerifHtml(id){
  const v = palVerif(id);
  return '<div class="idv-pv ' + (v.bon ? 'bon' : 'mauvais') + '" role="status"><b>' + (v.bon ? 'Cette création respecte mon identité' : v.lignes.filter(x => !x.ok).length + ' point' + (v.lignes.filter(x => !x.ok).length > 1 ? 's' : '') + ' à vérifier pour garder ma patte') + '</b>' +
    v.lignes.map(x => '<div class="idv-pl ' + (x.ok ? 'ok' : 'non') + '"><span aria-hidden="true">' + (x.ok ? '✓' : '!') + '</span><span>' + E(x.txt) + '</span>' + (x.prendre ? '<button type="button" onclick="idvPalApplique(\'' + id + '\',\'' + x.prendre + '\',\'' + x.k + '\')">Prendre ' + x.prendre.toUpperCase() + '</button>' : '') + '</div>').join('') + '</div>';
}
window.idvPalHtml = function(id, reg){
  PAL.regs[id] = reg;
  const cible = PAL.cibles[id] && reg.champs.some(c => c[0] === PAL.cibles[id]) ? PAL.cibles[id] : reg.champs[reg.champs.length > 2 ? 2 : 0][0];
  PAL.cibles[id] = cible;
  const lib = k => (reg.champs.filter(c => c[0] === k)[0] || ['', k])[1];
  return '<div class="idv-pal" id="idvPal_' + id + '"><div class="idv-pal-t"><b>Mes couleurs de marque</b><small>Touche une couleur pour la mettre dans : <b class="idv-pal-cible">' + E(lib(cible)) + '</b></small></div>' +
    '<div class="idv-pal-champs" role="group" aria-label="Où mettre la couleur">' + reg.champs.map(c => '<button type="button" class="' + (c[0] === cible ? 'on' : '') + '" aria-pressed="' + (c[0] === cible) + '" onclick="idvPalCible(\'' + id + '\',\'' + c[0] + '\')">' + E(c[1]) + '</button>').join('') + '</div>' +
    '<div class="idv-pal-sw">' + palCouleurs().map(x => '<button type="button" style="background:' + x.hex + '" aria-label="' + E(x.nom + ' ' + x.hex.toUpperCase()) + '" title="' + E(x.nom + ' ' + x.hex.toUpperCase()) + '" onclick="idvPalApplique(\'' + id + '\',\'' + x.hex + '\')"></button>').join('') + '</div>' +
    (appris.actif && assezAppris() && favoris(6).length ? '<div class="idv-pal-fav"><small>Mes préférées</small><div class="idv-pal-sw">' + favoris(6).map(x => '<button type="button" style="background:' + x.hex + '" aria-label="Mes préférées : ' + x.hex.toUpperCase() + '" title="' + x.hex.toUpperCase() + '" onclick="idvPalApplique(\'' + id + '\',\'' + x.hex + '\')"></button>').join('') + '</div></div>' : '') +
    '<div class="idv-pal-verif">' + palVerifHtml(id) + '</div>' +
    '<button type="button" class="idv-pal-tout" onclick="idvPalTout(\'' + id + '\')">Appliquer mon identité (couleurs, police, logo)</button></div>';
};
function palMaj(id){ const z = document.querySelector('#idvPal_' + id + ' .idv-pal-verif'); if(z) z.innerHTML = palVerifHtml(id); }
window.idvPalCible = function(id, k){
  PAL.cibles[id] = k; const z = document.getElementById('idvPal_' + id), reg = PAL.regs[id]; if(!z || !reg) return;
  Array.prototype.forEach.call(z.querySelectorAll('.idv-pal-champs button'), (b, i) => { const on = reg.champs[i] && reg.champs[i][0] === k; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
  const c = z.querySelector('.idv-pal-cible'); if(c) c.textContent = (reg.champs.filter(x => x[0] === k)[0] || ['', k])[1];
};
window.idvPalApplique = function(id, hex, cle){
  const reg = PAL.regs[id]; if(!reg) return;
  const k = cle || PAL.cibles[id]; hex = String(hex || '').toLowerCase(); if(!/^#[0-9a-f]{6}$/.test(hex)) return;
  reg.set(k, hex); apprendre(hex, 1, k); palMaj(id);
  toast((reg.champs.filter(c => c[0] === k)[0] || ['', k])[1] + ' : ' + hex.toUpperCase());
};
window.idvPalTout = function(id){
  const reg = PAL.regs[id]; if(!reg || typeof reg.tout !== 'function') return;
  reg.tout(); palMaj(id); toast('Mon identité est appliquée');
};
window.idvPalVerif = palVerif;

// ---------- Ouverture ----------
setTimeout(chargerApprisDistant, 1500);
window.identiteOuvrir = function(vue){
  if(!S.choix.length) S.choix = lireChoixLocal();
  S.vue = VUES[vue] ? vue : 'accueil';
  const bg = agSheet('idvSheet', '<div id="idvRoot" class="idv"></div>');
  bg.addEventListener('click', surClic); bg.addEventListener('input', surSaisie); bg.addEventListener('keydown', surClavier);
  ['pointerdown', 'pointermove', 'pointerup', 'pointercancel'].forEach(t => bg.addEventListener(t, surPointeur));
  afficher(false); chargerChoixDistant();
};
window.idvPalRafraichir = palMaj;
window.identiteDonnees = { appris: () => appris, apprendre, desapprendre, noterVues, gout, favoris, profil, suggestionsPerso, reinitialiser, validerAppris, textePrompt, conseilsAppris, assezAppris, PAL, palVerif, COULEURS, POLICES, LOGOS, MODELES, MARQUE, accord, suggestions, conseils, hex2rgb, rgb2hex, rgb2hsl, hsl2rgb, ecart, etat: S };

// ---------- Style ----------
(function css(){
  if(document.getElementById('idvCss')) return;
  const st = document.createElement('style'); st.id = 'idvCss';
  st.textContent = `
@font-face{font-family:'IDV Outfit';src:url('polices/Outfit.woff2') format('woff2');font-weight:100 900;font-display:swap}
@font-face{font-family:'IDV Libre Franklin';src:url('polices/LibreFranklin.woff2') format('woff2');font-weight:100 900;font-display:swap}
@font-face{font-family:'IDV Inter';src:url('polices/Inter.woff2') format('woff2');font-weight:100 900;font-display:swap}
.idv{color:var(--text)}
.idv-logo img{height:40px;width:auto;display:block;margin:2px 0 8px}
.idv-h{font-size:22px;font-weight:800;line-height:1.2;margin:6px 0 4px}
.idv-p{font-size:13.5px;line-height:1.5;color:var(--muted);margin:4px 0 8px}.idv-p.centre{text-align:center}
.idv-sec{margin:20px 0 8px;font-size:12px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:var(--muted)}
.idv-card{background:var(--card2);border:1px solid var(--border);border-radius:16px;padding:14px;margin:0 0 10px}.idv-card.centre{text-align:center}
.idv-card>b{font-size:15px}
.idv-patte{background:linear-gradient(160deg,color-mix(in srgb,var(--accent) 24%,var(--card2)),var(--card2));border:1.5px solid var(--accent);border-radius:16px;padding:14px;margin:12px 0}
.idv-patte b{font-size:14px}.idv-patte p{font-size:13.5px;line-height:1.5;margin:4px 0 0}
.idv-row{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}
.idv-b{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:44px;padding:0 16px;border-radius:12px;border:1px solid transparent;background:var(--accent);color:var(--on-accent,#0d0f0c);font:700 14px inherit;font-family:inherit;cursor:pointer;text-decoration:none;width:auto;margin:0}
.idv-b.sec{background:var(--card);color:var(--text);border-color:var(--border)}
.idv-b.petit{min-height:44px;padding:0 12px;font-size:13px}
.idv-b.grand{display:flex;width:100%;margin:12px 0}
.idv-b:disabled{opacity:.55;cursor:default}
.idv-retour{display:inline-flex;align-items:center;gap:4px;min-height:44px;background:none;border:0;color:var(--muted);font:600 13px inherit;font-family:inherit;cursor:pointer;padding:0;margin:0}
.idv-retour svg{transform:rotate(180deg)}
.idv-tabs{display:flex;gap:6px;overflow-x:auto;margin:10px 0;padding-bottom:2px;scrollbar-width:none}.idv-tabs::-webkit-scrollbar{display:none}
.idv-tabs button{flex:none;min-height:44px;padding:0 16px;border-radius:12px;border:1px solid var(--border);background:var(--card2);color:var(--muted);font:600 13.5px inherit;font-family:inherit;cursor:pointer;width:auto;margin:0}
.idv-tabs button.on{background:var(--accent);color:var(--on-accent,#0d0f0c);border-color:transparent;font-weight:700}
.idv-tabs.sec button{flex:1}
.idv-bandes{display:flex;gap:8px}
.idv-bande{flex:1;min-width:0;text-align:left;background:var(--card2);border:1px solid var(--border);border-radius:14px;padding:8px;cursor:pointer;color:var(--text);font-family:inherit;margin:0;width:auto}
.idv-bande i{display:block;height:54px;border-radius:10px;border:1px solid #ffffff33}
.idv-bande b{display:block;font-size:12px;margin-top:6px}.idv-bande span{display:block;font-size:11.5px;color:var(--muted)}
.idv-pol{padding:10px 0;border-top:1px solid var(--border)}.idv-pol:first-child{border-top:0}.idv-pol small{display:block;color:var(--muted);font-size:12px;margin-top:3px}
.idv-tuiles{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.idv-tuile{text-align:left;background:var(--card2);border:1.5px solid var(--border);border-radius:16px;padding:14px;min-height:96px;cursor:pointer;color:var(--text);font-family:inherit;margin:0;width:auto;display:block}
.idv-tuile b{display:block;font-size:15px;margin-top:8px}.idv-tuile small{color:var(--muted);font-size:12px}
.idv-ic{width:36px;height:36px;border-radius:12px;background:var(--accent);color:var(--on-accent,#0d0f0c);display:grid;place-items:center}.idv-aa{font:800 15px inherit;font-family:inherit}
.idv-roue{display:block;margin:6px auto;max-width:100%;height:auto}
.idv-seg{cursor:pointer;stroke:var(--bg);stroke-width:1.5;outline:none}.idv-seg:focus-visible,.idv-seg.on{stroke:#fff;stroke-width:3}
.idv-pt{fill:none;stroke:#fff;stroke-width:3;pointer-events:none;filter:drop-shadow(0 1px 3px #000a)}
.idv-cc{display:flex;gap:12px;align-items:center}
.idv-sw{width:56px;height:56px;border-radius:14px;border:1px solid #ffffff33;flex:none;display:block}.idv-sw.gros{width:72px;height:72px}.idv-sw.pt{width:44px;height:44px;border-radius:12px}
.idv-cc-t b{display:block;font-size:15px}.idv-cc-t span{display:block;font:800 17px inherit;font-family:inherit;letter-spacing:.03em}.idv-cc-t small{display:block;font-size:12.5px;color:var(--muted)}
.idv-off,.idv-sg{display:flex;align-items:center;gap:12px;padding:10px 0;border-top:1px solid var(--border)}.idv-off:first-child,.idv-sg:first-child{border-top:0}
.idv-off span,.idv-sg span{flex:1;min-width:0}.idv-off b,.idv-sg b{display:block;font-size:14px}.idv-off small,.idv-sg small{display:block;font-size:12px;color:var(--muted);margin-top:1px}
.idv-nu{margin:8px 0}.idv-nu>b{font-size:13px}.idv-nu>div{display:flex;gap:6px;margin-top:6px}
.idv-pastille{flex:1;min-width:0;min-height:44px;border-radius:10px;border:1px solid #ffffff33;font:700 10px inherit;letter-spacing:0;font-family:inherit;cursor:pointer;padding:0;margin:0;width:auto}
.idv-role{display:inline-block;font:700 11px inherit;font-family:inherit;letter-spacing:.08em;text-transform:uppercase;padding:3px 9px;border-radius:99px;background:color-mix(in srgb,var(--accent) 25%,transparent);color:var(--text);margin-bottom:8px}
.idv-spec{margin:6px 0 10px;word-break:break-word}.idv-nomp{display:block;font-size:15px}
.idv-tab>div{display:flex;justify-content:space-between;gap:10px;padding:10px 0;border-top:1px solid var(--border);font-size:13.5px}.idv-tab>div:first-child{border-top:0}.idv-tab span{color:var(--muted)}
.idv-fic{display:grid;gap:10px}.idv-fic-t b{display:block;font-size:14.5px}.idv-fic-t small{color:var(--muted);font-size:12px}.idv-fic-t p{font-size:13px;line-height:1.45;color:var(--muted);margin:4px 0 0}
.idv-prev{border-radius:12px;display:grid;place-items:center;min-height:96px;padding:10px;overflow:hidden}.idv-prev img{max-width:100%;max-height:220px;width:auto;height:auto;display:block}
.idv-fsombre{background:#0d0f0c}.idv-fclair{background:#f4f2ec}.idv-fimage{background:var(--card);padding:0}.idv-fimage img{max-height:260px}
.idv-fic .idv-b{width:100%}
.idv-regles{display:grid;gap:12px}.idv-regles b{font-size:14px}.idv-regles p{font-size:13px;line-height:1.45;color:var(--muted);margin:4px 0}.idv-regles .ok b{color:var(--accent-2,var(--accent))}.idv-regles .non b{color:var(--red,#ff7b7b)}
.idv-det{background:var(--card2);border:1px solid var(--border);border-radius:14px;margin:0 0 8px;overflow:hidden}
.idv-det summary{min-height:48px;padding:12px 14px;font:700 14.5px inherit;font-family:inherit;cursor:pointer;display:flex;align-items:center}
.idv-det[open] summary{border-bottom:1px solid var(--border)}.idv-det>div{padding:6px 14px 12px}.idv-det p{font-size:13.5px;line-height:1.55;margin:8px 0}
.idv-chips{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px;justify-content:center}
.idv-chips button{min-height:44px;padding:0 14px;border-radius:99px;border:1px solid var(--border);background:var(--card);color:var(--text);font:600 13px inherit;font-family:inherit;cursor:pointer;width:auto;margin:0}
.idv-chips button.on{background:var(--accent);color:var(--on-accent,#0d0f0c);border-color:transparent;font-weight:700}
.idv-hue{position:relative;width:min(240px,78vw);aspect-ratio:1;border-radius:50%;margin:10px auto;touch-action:none;cursor:crosshair;outline-offset:3px}
.idv-hue-trou{position:absolute;inset:20%;border-radius:50%;background:var(--card2)}
.idv-hue-pt{position:absolute;width:26px;height:26px;border-radius:50%;border:3px solid #fff;box-shadow:0 2px 8px #000a;transform:translate(-50%,-50%);pointer-events:none}
.idv-sl{display:grid;grid-template-columns:1fr auto;gap:2px 10px;align-items:center;margin:12px 0 0;text-align:left;font-size:13px}.idv-sl input{grid-column:1/-1;width:100%;height:44px;accent-color:var(--accent)}.idv-sl output{font-weight:700}
.idv-acc{margin-top:12px}.idv-acc-t{display:flex;justify-content:space-between;font-size:13.5px}.idv-acc-t b{font-size:16px}
.idv-bar{height:10px;border-radius:6px;background:var(--card);overflow:hidden;margin:6px 0}.idv-bar i{display:block;height:100%;background:var(--accent)}
.idv-acc.moyen .idv-bar i{background:#ff9f0a}.idv-acc.bas .idv-bar i{background:var(--red,#ff7b7b)}
.idv-acc small{display:block;font-size:12.5px;color:var(--muted);margin-bottom:6px}
.idv-mini{font-weight:700}.idv-mini.bon{color:var(--text)}.idv-mini.bas{color:var(--muted)}
.idv-cons p{font-size:13.5px;line-height:1.5;margin:6px 0}
.idv-pal{background:var(--card2);border:1px solid var(--border);border-radius:14px;padding:12px;margin:10px 0;color:var(--text)}
.idv-pal-t b{display:block;font-size:14px}.idv-pal-t small{display:block;font-size:12.5px;color:var(--muted);margin-top:2px}.idv-pal-t small b{display:inline;color:var(--text)}
.idv-pal-champs{display:flex;flex-wrap:wrap;gap:6px;margin:10px 0}
.idv-pal-champs button{min-height:44px;padding:0 12px;border-radius:99px;border:1px solid var(--border);background:var(--card);color:var(--text);font:600 12.5px inherit;font-family:inherit;cursor:pointer;width:auto;margin:0}
.idv-pal-champs button.on{background:var(--accent);color:var(--on-accent,#0d0f0c);border-color:transparent;font-weight:700}
.idv-pal-sw{display:flex;flex-wrap:wrap;gap:8px}
.idv-pal-sw button{width:44px;height:44px;border-radius:12px;border:1px solid #ffffff44;cursor:pointer;padding:0;margin:0}
.idv-pv{margin-top:12px;border-radius:12px;padding:10px 12px;border:1px solid var(--border);background:var(--card)}
.idv-pv.bon{border-color:var(--accent)}.idv-pv>b{font-size:13.5px;display:block;margin-bottom:6px}
.idv-pl{display:flex;align-items:center;gap:8px;font-size:12.5px;padding:3px 0;color:var(--muted)}.idv-pl>span:first-child{width:20px;height:20px;border-radius:50%;display:grid;place-items:center;flex:none;font-weight:800;font-size:12px}
.idv-pl.ok>span:first-child{background:var(--accent);color:var(--on-accent,#0d0f0c)}.idv-pl.non>span:first-child{background:#ff9f0a;color:#241500}.idv-pl.non{color:var(--text)}
.idv-pl button{margin-left:auto;min-height:44px;padding:0 10px;border-radius:10px;border:1px solid var(--border);background:var(--card2);color:var(--text);font:600 12px inherit;font-family:inherit;cursor:pointer;width:auto}
.idv-fav,.idv-pal-fav{margin-top:10px}.idv-pal-fav small{display:block;font-size:12px;color:var(--muted);margin-bottom:6px}
.idv-app b{color:var(--text)}
.idv-pal-tout{display:flex;align-items:center;justify-content:center;width:100%;min-height:44px;margin-top:10px;border-radius:12px;border:0;background:var(--accent);color:var(--on-accent,#0d0f0c);font:700 13.5px inherit;font-family:inherit;cursor:pointer}
`;
  document.head.appendChild(st);
})();
})();
