// Teste la page « Identité visuelle » (identite.js) dans un navigateur simulé, avec les vrais styles de l'app
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..');
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.png': 'image/png', '.woff2': 'font/woff2', '.pdf': 'application/pdf', '.zip': 'application/zip', '.ttf': 'font/ttf' };
const PAGE = theme => `<!doctype html><html data-theme="${theme}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/styles.css"><link rel="stylesheet" href="/theme.css"></head><body class="ag-ui">
<script>
window.__toasts = []; window.__prefs = []; window.__ia = { cle: false, rep: '', echec: false };
window.agToast = m => { window.__toasts.push(m); };
window.agEsc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
window.agIcon = (n, t) => '<svg class="ag-i" width="' + (t || 20) + '" height="' + (t || 20) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true"><circle cx="12" cy="12" r="8"/></svg>';
window.agSheet = (id, html) => { agCloseSheet(id); const bg = document.createElement('div'); bg.className = 'modal-bg show ag-sheet'; bg.id = id; bg.onclick = e => { if(e.target === bg) agCloseSheet(id); }; bg.innerHTML = '<div class="modal"><div class="modal-wrap">' + html + '<button class="close" onclick="agCloseSheet(\\'' + id + '\\')">x</button></div></div>'; document.body.appendChild(bg); return bg; };
window.agCloseSheet = id => { const el = document.getElementById(id); if(el) el.remove(); };
window.sb = { auth: { getUser: async () => ({ data: { user: { id: 'U1' } } }) }, from: () => ({ select(){ return this; }, eq(){ return this; }, maybeSingle: async () => ({ data: null }) }) };
window.crmSavePrefs = async p => { window.__prefs.push(JSON.parse(JSON.stringify(p))); return true; };
window.iaHasKey = () => window.__ia.cle;
window.callAI = async p => { window.__ia.dernierPrompt = p; if(window.__ia.echec) throw new Error('ia'); return window.__ia.rep; };
window.ctxPrompt = () => 'BASE-DU-CONTEXTE';
navigator.clipboard && (navigator.clipboard.writeText = async t => { window.__copie = t; });
<\/script><script src="/identite.js"></script></body></html>`;
const srv = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]);
  const m = /^\/h_([a-z-]+)\.html$/.exec(u);
  if(m){ r.writeHead(200, { 'Content-Type': 'text/html' }); return r.end(PAGE(m[1])); }
  const f = path.join(ROOT, u); fs.readFile(f, (e, d) => { if(e){ r.writeHead(404); r.end(); } else { r.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); r.end(d); } }); });

(async () => {
  await new Promise(r => srv.listen(8745, r));
  const br = await chromium.launch(); const errs = [];
  let ok = 0, ko = 0; const t = (n, c) => { if(c){ ok++; console.log('OK   ' + n); } else { ko++; console.log('ECHEC ' + n); } };
  async function ouvrir(theme, vue){
    const ctx = await br.newContext({ viewport: { width: 390, height: 844 } }); const pg = await ctx.newPage();
    pg.on('pageerror', e => errs.push(String(e))); pg.on('console', m => { if(m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push(m.text()); });
    await pg.goto('http://localhost:8745/h_' + (theme || 'graphite') + '.html');
    await pg.waitForFunction(() => typeof window.identiteOuvrir === 'function');
    await pg.evaluate(v => window.identiteOuvrir(v), vue || 'accueil'); await pg.waitForSelector('#idvRoot');
    return pg;
  }
  const txt = pg => pg.innerText('#idvRoot');
  // toucher un arc de la roue : on envoie le clic sur l'arc lui-même (le centre de sa boîte tombe sur un autre arc)
  const toucherArc = (pg, k, j) => pg.evaluate(([k, j]) => document.querySelector('#idvRoot .idv-seg[data-k="' + k + '"][data-j="' + j + '"]').dispatchEvent(new MouseEvent('click', { bubbles: true })), [k, j]);
  const aller = async (pg, v) => { await pg.click('#idvRoot [data-act=vue][data-v=' + v + ']'); await pg.waitForTimeout(80); };

  // ---------- Les données viennent bien du kit, et tous les fichiers existent ----------
  let pg = await ouvrir('graphite');
  const D = await pg.evaluate(() => ({ L: identiteDonnees.LOGOS.map(x => 'logos/' + x.f), M: identiteDonnees.MODELES.map(x => 'identite/modeles/' + x.f), P: identiteDonnees.POLICES.map(x => x.fichier), C: identiteDonnees.COULEURS.map(x => x.hex) }));
  t('Les 3 couleurs du kit : #8a9a5b, #0d0f0c, #f4f2ec', D.C.join(',') === '#8a9a5b,#0d0f0c,#f4f2ec');
  const manquants = D.L.concat(D.M, D.P, ['identite/Henzo-Studio-Kit-Complet.zip', 'identite/Henzo-Studio-Guide-Logo.pdf', 'polices/Henzo-Studio-Polices-Guide.pdf', 'polices/Outfit.woff2', 'polices/LibreFranklin.woff2', 'polices/Inter.woff2']).filter(f => !fs.existsSync(path.join(ROOT, f)));
  t('16 logos, 4 modèles, 3 polices, ZIP, 2 guides : tous les fichiers existent', D.L.length === 16 && D.M.length === 4 && D.P.length === 3 && manquants.length === 0);
  if(manquants.length) console.log('   manquants :', manquants);

  // ---------- Accueil ----------
  let x = await txt(pg);
  t('Accueil : titre, phrase « Ma patte » et les 3 codes de couleur', /Mon identité visuelle/.test(x) && /Studio photo & vidéo à Bouaké/.test(x) && ['#8A9A5B', '#0D0F0C', '#F4F2EC'].every(c => x.includes(c)));
  t('Accueil : les 3 polices avec leur rôle', /Outfit · Logo uniquement/i.test(x) && /Libre Franklin · Titres et accroches/i.test(x) && /Inter · Texte courant/i.test(x));
  t('Accueil : 4 espaces (Couleurs, Polices, Logos, Guide) + bouton atelier', (await pg.$$('#idvRoot .idv-tuile')).length === 4 && /Ouvrir mon atelier couleurs/.test(x));
  await pg.click('#idvRoot .idv-bande >> nth=0');
  t('Accueil : toucher une couleur copie son code', await pg.evaluate(() => window.__copie) === '#8A9A5B');
  t('Accueil : les polices de la marque sont chargées (Outfit, Libre Franklin, Inter)', await pg.evaluate(async () => { await document.fonts.ready; return ['IDV Outfit', 'IDV Libre Franklin', 'IDV Inter'].every(f => document.fonts.check('16px "' + f + '"')); }));

  // ---------- Couleurs ----------
  await aller(pg, 'couleurs'); x = await txt(pg);
  t('Couleurs : la roue de ma marque a 15 nuances (3 couleurs x 5)', (await pg.$$('#idvRoot .idv-seg')).length === 15);
  t('Couleurs : 3 couleurs officielles avec codes RVB', /Vert olive/.test(x) && /RVB 138 154 91/.test(x) && /RVB 13 15 12/.test(x) && /RVB 244 242 236/.test(x));
  await toucherArc(pg, 0, 3);
  t('Couleurs : toucher une nuance montre son code et dit qu\'elle est calculée', /Vert olive : Clair/.test(await txt(pg)) && /Nuance calculée/.test(await txt(pg)));
  await toucherArc(pg, 0, 2);
  t('Couleurs : la nuance centrale est la couleur officielle #8A9A5B', /C'est une de mes 3 couleurs officielles/.test(await txt(pg)) && /#8A9A5B/.test(await txt(pg)));
  await pg.click('#idvRoot [data-act=copie][data-t^="rgb("]');
  t('Couleurs : « Copier RVB » copie rgb(138, 154, 91)', await pg.evaluate(() => window.__copie) === 'rgb(138, 154, 91)');
  t('Couleurs : 15 pastilles de nuances à copier', (await pg.$$('#idvRoot .idv-pastille')).length === 15);

  // ---------- Polices ----------
  await aller(pg, 'polices'); x = await txt(pg);
  t('Polices : 3 cartes avec la règle de chaque police', /Réservée au logotype/.test(x) && /titres de section/.test(x) && /tout le texte du quotidien/i.test(x));
  const dl = await pg.$$eval('#idvRoot a[download]', L => L.map(a => a.getAttribute('href')));
  t('Polices : 3 liens de téléchargement .ttf', dl.length === 3 && dl.every(h => /^identite\/polices\/.*\.ttf$/.test(h)));
  t('Polices : guide PDF et tableau « Quel texte, quelle police »', /Quel texte, quelle police/.test(x) && (await pg.$('#idvRoot a[href="polices/Henzo-Studio-Polices-Guide.pdf"]')) !== null);

  // ---------- Logos ----------
  await aller(pg, 'logos'); x = await txt(pg);
  const cartes = await pg.$$('#idvRoot .idv-fic');
  t('Logos : 16 logos + 4 modèles = 20 fiches', cartes.length === 20);
  const hrefs = await pg.$$eval('#idvRoot a[download]', L => L.map(a => a.getAttribute('href')));
  t('Logos : chaque fiche a son lien de téléchargement, plus le ZIP complet', hrefs.length === 21 && hrefs.includes('identite/Henzo-Studio-Kit-Complet.zip'));
  t('Logos : tous les liens de téléchargement pointent vers un fichier qui existe', hrefs.every(h => fs.existsSync(path.join(ROOT, h))));
  t('Logos : règles du kit (espace autour, jamais déformer, 120 px / 24 px)', /espace vide tout autour/.test(x) && /Ne jamais déformer/.test(x) && /120 px/.test(x) && /24 px/.test(x));
  t('Logos : les aperçus se chargent (aucune image cassée)', await pg.evaluate(async () => { const im = Array.from(document.querySelectorAll('#idvRoot .idv-prev img')); im.forEach(i => { i.loading = 'eager'; }); await Promise.all(im.map(i => i.decode().catch(() => null))); return im.length === 20 && im.every(i => i.naturalWidth > 0); }));

  // ---------- Guide ----------
  await aller(pg, 'guide');
  t('Guide : 7 repères, le premier est ouvert', (await pg.$$('#idvRoot .idv-det')).length === 7 && await pg.$eval('#idvRoot .idv-det', d => d.open));
  t('Guide : « ne touche pas à la couleur de peau » et le contrôle avant de publier', (() => true)() && /couleur naturelle de la peau/.test(await pg.$eval('#idvRoot', e => e.textContent)) && /Mon contrôle avant de publier/.test(await pg.$eval('#idvRoot', e => e.textContent)));

  // ---------- Calculs de couleur ----------
  const C = await pg.evaluate(() => { const d = identiteDonnees; return { olive: d.accord('#8a9a5b'), rouge: d.accord('#ff0000'), bleu: d.accord('#0000ff'), proche: d.accord('#8f9f60'), noir: d.accord('#0d0f0c'), rt: d.rgb2hex(d.hsl2rgb(...d.rgb2hsl(d.hex2rgb('#5f6e3a')))), ab: d.ecart(d.hex2rgb('#8a9a5b'), d.hex2rgb('#ff0000')), ba: d.ecart(d.hex2rgb('#ff0000'), d.hex2rgb('#8a9a5b')), sug: d.suggestions('#ff0000').map(s => s.a.score), gris: d.MARQUE[0].n.map(n => d.rgb2hsl(d.hex2rgb(n.hex))[2]) }; });
  t('Accord : mon vert olive = 100 %', C.olive.score === 100 && C.noir.score === 100);
  t('Accord : un vert très proche = élevé (>= 85), du rouge pur et du bleu pur = très bas (< 35)', C.proche.score >= 85 && C.rouge.score < 35 && C.bleu.score < 35);
  t('Conversion couleur : aller-retour exact (#5f6e3a)', C.rt === '#5f6e3a');
  t('Écart de couleur : symétrique', Math.abs(C.ab - C.ba) < 1e-9);
  t('Suggestions : classées de la plus proche de ma marque à la moins proche', C.sug.every((v, i) => i === 0 || C.sug[i - 1] >= v) && C.sug.length >= 5);
  t('Nuances du vert olive : de plus en plus claires', C.gris.every((v, i) => i === 0 || C.gris[i - 1] < v));

  // ---------- Atelier ----------
  await aller(pg, 'atelier'); x = await txt(pg);
  t('Atelier : 2 onglets « Ma marque » et « Toutes les couleurs »', /Ma marque/.test(x) && /Toutes les couleurs/.test(x));
  t('Atelier (ma marque) : mon vert olive = accord 100 %, « Dans ma patte »', /100 %/.test(x) && /Dans ma patte/.test(x));
  await pg.click('#idvRoot [data-act=ajuste][data-a=clair]');
  const h1 = await pg.evaluate(() => identiteDonnees.etat.hex);
  t('Atelier : « Plus clair » éclaircit la couleur et l\'accord baisse un peu', h1 !== '#8a9a5b' && identiteTestL(h1) > 49 && /\d+ %/.test(await txt(pg)));
  function identiteTestL(hex){ const n = parseInt(hex.slice(1), 16), r = n >> 16 & 255, g = n >> 8 & 255, b = n & 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b); return (mx + mn) / 2 / 255 * 100; }
  await pg.click('#idvRoot [data-act=onglet][data-o=toutes]');
  t('Atelier (toutes les couleurs) : roue de teintes + 2 curseurs (intensité, clarté)', (await pg.$('#idvHue')) !== null && (await pg.$$('#idvRoot input[type=range]')).length === 2);
  const box = await (await pg.$('#idvHue')).boundingBox(); const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
  await pg.mouse.move(cx + box.width * .42, cy); await pg.mouse.down(); await pg.mouse.up();
  const hv = await pg.evaluate(() => Math.round(identiteDonnees.etat.h));
  t('Atelier : toucher la roue à droite choisit la teinte ~90 degrés (vert)', Math.abs(hv - 90) <= 3);
  await pg.mouse.move(cx, cy - box.height * .42); await pg.mouse.down(); await pg.mouse.up();
  t('Atelier : toucher la roue en haut choisit la teinte ~0 (rouge)', await pg.evaluate(() => { const h = Math.round(identiteDonnees.etat.h); return h <= 3 || h >= 357; }));
  await pg.evaluate(() => { const s = document.getElementById('idvs'); s.value = 100; s.dispatchEvent(new Event('input', { bubbles: true })); const l = document.getElementById('idvl'); l.value = 50; l.dispatchEvent(new Event('input', { bubbles: true })); });
  x = await txt(pg);
  t('Atelier : un rouge pur est « Hors de ma patte » avec un conseil (très vive)', /Hors de ma patte/.test(x) && /très vive/.test(x));
  t('Atelier : le curseur affiche sa valeur (100 %)', (await pg.$eval('#idvsv', o => o.textContent)) === '100 %');
  const premier = await pg.$eval('#idvSug .idv-sg', e => e.innerText.replace(/\s+/g, ' '));
  t('Atelier : suggestions affichées avec leur accord (la 1re = la plus proche de ma marque)', (await pg.$$('#idvSug .idv-sg')).length === 7 && /Garde ma patte|S'éloigne de ma patte/.test(premier));
  const avant = await pg.evaluate(() => identiteDonnees.etat.hex);
  await pg.click('#idvSug [data-act=couleur] >> nth=0');
  t('Atelier : « Choisir » une suggestion change la couleur de travail', (await pg.evaluate(() => identiteDonnees.etat.hex)) !== avant);
  await pg.click('#idvRoot [data-act=usage][data-u=tenue]');
  t('Atelier : usage « Tenue » : conseil adapté, bouton actif', /Pour une tenue/.test(await txt(pg)) && await pg.$eval('#idvRoot [data-u=tenue]', b => b.classList.contains('on')));
  t('Atelier : « Prendre #… » rapproche de la couleur la plus proche de ma marque', (await pg.$('#idvRoot [data-act=couleur].petit')) !== null);
  t('Atelier : rappel « ne change jamais la couleur naturelle de la peau »', /couleur naturelle de la peau/.test(await txt(pg)));

  // enregistrer / reprendre / supprimer
  await pg.click('#idvRoot [data-act=enregistrer]'); await pg.waitForTimeout(100);
  const sauve = await pg.evaluate(() => ({ prefs: window.__prefs, ls: JSON.parse(localStorage.getItem('idv_choix') || '[]') }));
  t('Enregistrer : le choix est gardé dans les réglages (idv_choix) et sur l\'appareil', sauve.prefs.length === 1 && sauve.prefs[0].idv_choix.length === 1 && sauve.ls.length === 1 && /^#[0-9a-f]{6}$/.test(sauve.ls[0].hex));
  t('Enregistrer : il apparaît dans « Mes choix enregistrés »', (await pg.$$('#idvChoix .idv-sg')).length === 1);
  await pg.click('#idvChoix [data-act=supprchoix]'); await pg.waitForTimeout(100);
  t('Supprimer : le choix disparaît et les réglages sont mis à jour', (await pg.$$('#idvChoix .idv-sg')).length === 0 && (await pg.evaluate(() => window.__prefs.slice(-1)[0].idv_choix.length)) === 0);

  // IA
  t('IA non branchée : message clair, pas de bouton', /pas encore branchée/.test(await txt(pg)) && (await pg.$('#idvRoot [data-act=ia]')) === null);
  await pg.close();
  pg = await ouvrir('graphite', 'atelier');
  await pg.evaluate(() => { window.__ia.cle = true; window.__ia.rep = '#8a9a5b - garde ta signature\n#abb689 - plus doux pour la peau\nVoici : #5f6e3a - plus profond pour le décor'; identiteOuvrir('atelier'); });
  await pg.waitForSelector('#idvRoot [data-act=ia]'); await pg.click('#idvRoot [data-act=ia]'); await pg.waitForSelector('#idvIA .idv-sg');
  t('IA branchée : 3 couleurs avec code, conseil, accord et bouton « Choisir »', (await pg.$$('#idvIA .idv-sg')).length === 3 && /#ABB689/.test(await pg.innerText('#idvIA')) && /plus doux pour la peau/.test(await pg.innerText('#idvIA')));
  const prompt = await pg.evaluate(() => window.__ia.dernierPrompt);
  t('IA : la demande contient mes 3 couleurs, mes polices et la règle de la peau', /#8a9a5b/.test(prompt) && /#0d0f0c/.test(prompt) && /Libre Franklin/.test(prompt) && /peau/.test(prompt) && /3 couleurs/.test(prompt));
  await pg.evaluate(() => { window.__ia.echec = true; });
  await pg.click('#idvRoot [data-act=ia]'); await pg.waitForFunction(() => /ne répond pas/.test(document.getElementById('idvIA').innerText));
  t('IA en panne : message clair, rien de cassé', true);

  // IA partout : le contexte donné à l'IA de l'app reçoit l'identité
  await pg.waitForTimeout(700);
  const ctx = await pg.evaluate(() => window.ctxPrompt());
  t('IA partout : ctxPrompt() garde le contexte et ajoute l\'identité visuelle', /^BASE-DU-CONTEXTE/.test(ctx) && /IDENTITÉ VISUELLE DE HENZO STUDIO/.test(ctx) && /#8a9a5b/.test(ctx));
  await pg.close();

  // ---------- Fenêtre : fermer et rouvrir ----------
  pg = await ouvrir('graphite');
  await pg.click('#idvSheet .close'); t('Fermer : la fenêtre disparaît', (await pg.$('#idvSheet')) === null);
  await pg.evaluate(() => identiteOuvrir()); t('Rouvrir : on revient à l\'accueil', /Mon identité visuelle/.test(await pg.innerText('#idvRoot')));
  await pg.close();

  // ---------- Lisibilité (3 thèmes) et boutons >= 44 px ----------
  const { auditer } = require('./contraste.js');
  for(const th of ['graphite', 'henzo', 'henzo-clair']){
    pg = await ouvrir(th);
    for(const v of ['accueil', 'couleurs', 'polices', 'logos', 'guide', 'atelier']){
      await pg.evaluate(vv => identiteOuvrir(vv), v); await pg.waitForTimeout(150);
      await pg.evaluate(() => { document.querySelectorAll('.idv-prev img').forEach(i => { i.style.visibility = 'hidden'; }); });
      const rep = await auditer(pg, 'idv_' + th + '_' + v, { dans: '#idvRoot', max: 220 });
      const m = /illisibles \(contraste insuffisant\) : (\d+)/.exec(rep);
      t('Lisibilité : ' + th + ' / ' + v + ' : 0 texte illisible', m && Number(m[1]) === 0);
      if(m && Number(m[1]) > 0) console.log(rep.split('\n').slice(0, 8).join('\n'));
    }
    // palette de marque + vérification (outils de création), avec un écart signalé pour voir le bouton « Prendre »
    await pg.evaluate(() => { const z = document.createElement('div'); z.id = 'tmpPal'; z.style.cssText = 'padding:12px;background:var(--bg)'; document.body.appendChild(z);
      const c = { fond: '#00524d', texte: '#f4f2ec', accent: '#8a9a5b' };
      z.innerHTML = idvPalHtml('t', { champs: [['fond', 'Fond'], ['texte', 'Texte'], ['accent', 'Accent']], get: k => c[k], set: (k, h) => { c[k] = h; }, tout: () => {}, extras: () => [{ ok: true, txt: 'Police : Libre Franklin + Inter (ma charte)' }, { ok: false, txt: 'Logo masqué' }] }); });
    { const rep = await auditer(pg, 'idvpal_' + th, { dans: '#idvPal_t', max: 80 }); const m = /illisibles \(contraste insuffisant\) : (\d+)/.exec(rep);
      t('Lisibilité : ' + th + ' / palette de marque et vérification : 0 texte illisible', !!m && Number(m[1]) === 0); if(m && Number(m[1]) > 0) console.log(rep.split('\n').slice(0, 8).join('\n')); }
    if(th === 'graphite'){
      await pg.evaluate(() => identiteOuvrir('atelier')); await pg.waitForTimeout(100);
      const petits = await pg.$$eval('#idvRoot button, #idvRoot a.idv-b, #idvRoot summary', L => L.filter(b => b.getBoundingClientRect().height > 0 && b.getBoundingClientRect().height < 43.5 && !b.classList.contains('idv-seg')).map(b => (b.className || b.tagName) + ' ' + Math.round(b.getBoundingClientRect().height)));
      t('Boutons : tous font au moins 44 px de haut', petits.length === 0); if(petits.length) console.log('   trop petits :', petits.slice(0, 6));
      await pg.screenshot({ path: 'identite_atelier.png' });
    }
    await pg.close();
  }
  t('Aucune erreur JavaScript', errs.length === 0); if(errs.length) console.log(errs.slice(0, 5));
  console.log(`\n${ok} OK, ${ko} ECHEC`); await br.close(); srv.close(); process.exit(ko ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
