// Teste l'apprentissage des choix de couleurs (identite.js) : modèle, classement des suggestions, écrans, pause, oubli, sauvegarde, IA
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..');
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.png': 'image/png', '.woff2': 'font/woff2' };
const PAGE = theme => `<!doctype html><html data-theme="${theme}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/styles.css"><link rel="stylesheet" href="/theme.css"></head><body class="ag-ui">
<script>
window.__toasts = []; window.__upd = []; window.__alertes = []; window.__confirm = true; window.__ia = { cle: true, rep: '#abb689 - doux\\n#8a9a5b - signature\\n#5f6e3a - profond', dernierPrompt: '' };
window.__db = { id: 1, user_preferences: {} };
window.agToast = m => { window.__toasts.push(m); };
window.agAlert = m => { window.__alertes.push(m); };
window.agConfirm = async () => window.__confirm;
window.agEsc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
window.agIcon = (n, t) => '<svg class="ag-i" width="' + (t || 20) + '" height="' + (t || 20) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true"><circle cx="12" cy="12" r="8"/></svg>';
window.agSheet = (id, html) => { agCloseSheet(id); const bg = document.createElement('div'); bg.className = 'modal-bg show ag-sheet'; bg.id = id; bg.onclick = e => { if(e.target === bg) agCloseSheet(id); }; bg.innerHTML = '<div class="modal"><div class="modal-wrap">' + html + '<button class="close" onclick="agCloseSheet(\\'' + id + '\\')">x</button></div></div>'; document.body.appendChild(bg); return bg; };
window.agCloseSheet = id => { const el = document.getElementById(id); if(el) el.remove(); };
window.sb = { auth: { getUser: async () => ({ data: { user: { id: 'U1' } } }) },
  from: () => ({ select(){ return this; }, eq(){ return this; }, maybeSingle: async () => ({ data: window.__db }),
    update(p){ window.__upd.push(JSON.parse(JSON.stringify(p))); window.__db.user_preferences = p.user_preferences; return { eq: async () => ({ error: null }) }; },
    upsert: async p => { window.__upd.push(JSON.parse(JSON.stringify(p))); window.__db.user_preferences = p.user_preferences; return { error: null }; } }) };
window.crmSavePrefs = async p => { window.__upd.push({ via: 'crmSavePrefs', p: JSON.parse(JSON.stringify(p)) }); return true; };
window.iaHasKey = () => window.__ia.cle;
window.callAI = async p => { window.__ia.dernierPrompt = p; return window.__ia.rep; };
navigator.clipboard && (navigator.clipboard.writeText = async t => { window.__copie = t; });
<\/script><script src="/identite.js"></script></body></html>`;
const srv = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]);
  const m = /^\/h_([a-z-]+)\.html$/.exec(u);
  if(m){ r.writeHead(200, { 'Content-Type': 'text/html' }); return r.end(PAGE(m[1])); }
  const f = path.join(ROOT, u); fs.readFile(f, (e, d) => { if(e){ r.writeHead(404); r.end(); } else { r.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); r.end(d); } }); });

(async () => {
  await new Promise(r => srv.listen(8747, r));
  const br = await chromium.launch(); const errs = [];
  let ok = 0, ko = 0; const t = (n, c) => { if(c){ ok++; console.log('OK   ' + n); } else { ko++; console.log('ECHEC ' + n); } };
  const ctx = await br.newContext({ viewport: { width: 390, height: 844 } });
  async function page(theme){
    const pg = await ctx.newPage(); pg.on('pageerror', e => errs.push(String(e))); pg.on('console', m => { if(m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push(m.text()); });
    await pg.goto('http://localhost:8747/h_' + (theme || 'graphite') + '.html'); await pg.waitForFunction(() => typeof window.identiteOuvrir === 'function'); return pg;
  }
  const D = (pg, fn, arg) => pg.evaluate(fn, arg);
  const ouvrir = async (pg, v) => { await pg.evaluate(x => identiteOuvrir(x), v || 'accueil'); await pg.waitForSelector('#idvRoot'); };

  // ---------- Le modèle ----------
  let pg = await page();
  const neuf = await D(pg, () => { const d = identiteDonnees, base = d.suggestions ? 0 : 0; return { ass: d.assezAppris(), fav: d.favoris().length, g: d.gout('#a3b18a'), n: d.appris().n, actif: d.appris().actif, txt: d.textePrompt() }; });
  t('Au départ : rien appris, pas de couleur préférée, rien dans le texte de l\'IA', neuf.ass === false && neuf.fav === 0 && neuf.g === 0 && neuf.n === 0 && neuf.actif === true && neuf.txt === '');
  const sans = await D(pg, () => { const d = identiteDonnees; const a = d.suggestionsPerso('#8a9a5b').map(x => x.hex).join(','), b = identiteDonnees.MARQUE ? null : null; return { a, base: d.suggestionsPerso('#8a9a5b').map(x => x.final === x.a.score).every(Boolean) }; });
  t('Sans apprentissage : les suggestions sont classées seulement par accord avec ma marque', sans.base === true);
  const m1 = await D(pg, () => { const d = identiteDonnees; d.apprendre('#a3b18a', 3, 'fond'); d.apprendre('#a4b28b', 3, 'fond'); d.apprendre('#a2b089', 3, 'accent'); const a = d.appris(); return { cn: a.couleurs.length, w: a.couleurs[0].w, n: a.n, u: a.usages, fusion: a.couleurs[0].u }; });
  t('Trois couleurs presque identiques sont fusionnées en UNE couleur préférée (poids ~9)', m1.cn === 1 && m1.w > 8 && m1.w <= 9 && m1.n === 3);
  t('L\'usage est retenu (fond 2 fois, accent 1 fois)', m1.u.fond === 2 && m1.u.accent === 1);
  const m2 = await D(pg, () => { const d = identiteDonnees; d.apprendre('#2b2d42', 2, 'texte'); const f = d.favoris(); return { n: f.length, ordre: f.map(x => x.hex), ass: d.assezAppris(), g1: d.gout('#a3b18a'), g2: d.gout('#a8b896'), g3: d.gout('#ff0000'), g4: d.gout('#2b2d42') }; });
  t('Deux couleurs préférées, la plus choisie en premier', m2.n === 2 && m2.ordre[0] === '#a3b18a' && m2.ass === true);
  t('Mon goût : identique = 100, voisine = élevé, rouge pur = quasi nul, 2e couleur = présente mais plus faible', m2.g1 === 100 && m2.g2 > 60 && m2.g3 < 5 && m2.g4 > 10 && m2.g4 < m2.g1);
  const pr = await D(pg, () => identiteDonnees.profil());
  t('Profil : tons très doux (intensité moyenne < 40 %) et usage « fond » en premier', pr.douceur !== null && pr.douceur < 40 && pr.usages[0] === 'fond');
  const plafond = await D(pg, () => { const d = identiteDonnees; for(let i = 0; i < 60; i++){ const h = 'hsl(' + (i * 6) + ' 60% 50%)'; const c = document.createElement('canvas').getContext('2d'); c.fillStyle = h; d.apprendre(c.fillStyle, 1, 'accent'); } return d.appris().couleurs.length; });
  t('Au plus 24 couleurs gardées (la mémoire ne grossit pas)', plafond <= 24);
  const desa = await D(pg, () => { const d = identiteDonnees; d.reinitialiser(); d.apprendre('#445566', 3, 'fond'); const n1 = d.appris().n; d.desapprendre('#445566', 3); return { n1, n2: d.appris().n, c: d.appris().couleurs.length }; });
  t('Effacer un choix efface ce qu\'il avait appris', desa.n1 === 1 && desa.n2 === 0 && desa.c === 0);
  const val = await D(pg, () => { const d = identiteDonnees; return [d.validerAppris(null), d.validerAppris({ v: 2 }), d.validerAppris({ v: 1, couleurs: [{ hex: 'pas une couleur', w: 3 }, { hex: '#112233', w: -1 }, { hex: '#445566', w: 2, u: {} }], n: 'abc', sugg: { x: { c: -1, s: 2 } } })].map(a => ({ n: a.n, c: a.couleurs.length, s: Object.keys(a.sugg).length })); });
  t('Données abîmées ou d\'une autre version : ignorées ou nettoyées, jamais d\'erreur', val[0].c === 0 && val[1].c === 0 && val[2].c === 1 && val[2].n === 0 && val[2].s === 0);

  // ---------- Suggestions classées avec mes goûts ----------
  const cl = await D(pg, () => {
    const d = identiteDonnees; d.reinitialiser();
    const H = '#8a9a5b', base = d.suggestionsPerso(H), cible = base[base.length - 1], avant = base.length - 1;
    for(let i = 0; i < 4; i++) d.apprendre(cible.hex, 3, 'fond');
    const apres = d.suggestionsPerso(H), idx = apres.findIndex(x => x.hex === cible.hex);
    return { avant, apres: idx, g: apres[idx].g, nom: cible.nom };
  });
  t('Une couleur proche de mes préférées monte dans les suggestions (dernière avant, mieux classée après)', cl.apres < cl.avant && cl.g >= 55);
  const vues = await D(pg, () => { const d = identiteDonnees; d.reinitialiser(); for(let i = 0; i < 4; i++) d.noterVues(['Version plus douce', 'Triade']); d.apprendre('#aabbcc', 1, 'fond', 'Version plus douce'); d.apprendre('#aabbcc', 1, 'fond', 'Version plus douce'); const s = d.appris().sugg; return s; });
  t('Types de suggestions : 4 fois montrées, 2 fois choisies ; « Triade » montrée 4 fois, jamais choisie', vues['Version plus douce'].s === 4 && vues['Version plus douce'].c === 2 && vues['Triade'].c === 0 && vues['Triade'].s === 4);
  const bonus = await D(pg, () => { const d = identiteDonnees; d.reinitialiser(); for(let i = 0; i < 4; i++){ d.apprendre('#8a9a5b', 1, 'fond'); } d.noterVues(['Version plus douce', 'Triade', 'Version plus douce', 'Triade', 'Version plus douce', 'Triade']); d.apprendre('#aabbcc', 1, 'fond', 'Version plus douce'); d.apprendre('#aabbcd', 1, 'fond', 'Version plus douce'); d.apprendre('#aabbce', 1, 'fond', 'Version plus douce'); const L = d.suggestionsPerso('#8a9a5b'); const a = L.find(x => x.nom === 'Version plus douce'), b = L.find(x => x.nom === 'Triade'); return { a: a && a.b, b: b && b.b }; });
  t('Le type de suggestion que je choisis souvent est mieux noté que celui que j\'ignore', bonus.a > bonus.b);
  await pg.close();

  // ---------- Écrans ----------
  pg = await page();
  await D(pg, () => { identiteDonnees.reinitialiser(); localStorage.removeItem('idv_choix'); window.__db.user_preferences = {}; });   // on repart de zéro
  await ouvrir(pg, 'accueil');
  let x = await pg.innerText('#idvRoot');
  t('Accueil : carte « Ce que j\'ai appris de toi » : pas encore assez de choix, aucun bouton « Tout oublier »', /Ce que j'ai appris de toi/i.test(x) && /pas encore assez de choix/.test(x) && (await pg.$('#idvRoot [data-act=appris-oubli]')) === null && /jamais tes photos/.test(x));
  await ouvrir(pg, 'atelier');
  const enreg = async hex => { await pg.evaluate(h => { identiteDonnees.etat.hex = h; }, hex); await pg.click('#idvRoot [data-act=enregistrer]'); await pg.waitForTimeout(60); };
  await enreg('#a3b18a'); await enreg('#a4b28b'); await enreg('#2b2d42');
  t('Atelier : après 3 enregistrements, le bloc « Tes couleurs préférées » apparaît (2 couleurs)', /Tes couleurs préférées/i.test(await pg.innerText('#idvRoot')) && (await pg.$$('#idvRoot [data-kind=favori]')).length === 2);
  const sg = await D(pg, () => ({ n: identiteDonnees.appris().n, ls: JSON.parse(localStorage.getItem('idv_appris') || 'null') }));
  t('Enregistrer un choix l\'apprend (3 choix retenus) et le garde sur l\'appareil', sg.n === 3 && sg.ls && sg.ls.n === 3 && sg.ls.couleurs.length === 2);
  const lignes = await D(pg, () => document.querySelectorAll('#idvSug .idv-sg').length);
  const tagDom = await D(pg, () => Array.from(document.querySelectorAll('#idvSug .idv-mini')).filter(e => /Dans tes goûts/.test(e.textContent)).length);
  const tagModele = await D(pg, () => identiteDonnees.suggestionsPerso(identiteDonnees.etat.hex).slice(0, 7).filter(s => s.g >= 55).length);
  t('Atelier : la mention « Dans tes goûts » apparaît exactement pour les suggestions que le modèle juge proches (' + tagModele + ')', lignes === 7 && tagDom === tagModele);
  await pg.click('#idvSug [data-act=couleur] >> nth=0'); await pg.waitForTimeout(80);
  const ch = await D(pg, () => { const a = identiteDonnees.appris(); return { n: a.n, vues: Object.values(a.sugg).filter(v => v.s > 0).length, choisies: Object.values(a.sugg).filter(v => v.c > 0).length }; });
  t('Choisir une suggestion : choix appris (4), 7 types « montrés » comptés, 1 type « choisi »', ch.n === 4 && ch.vues >= 7 && ch.choisies === 1);
  await ouvrir(pg, 'accueil'); x = await pg.innerText('#idvRoot');
  t('Accueil : « J\'ai retenu 4 choix », mes couleurs préférées, mes tons habituels, mes usages', /J'ai retenu 4 choix/.test(x) && /tons (très doux|doux|assez vifs|vifs)/.test(x) && /Tu choisis surtout des couleurs pour/.test(x) && (await pg.$$('#idvRoot .idv-app .idv-pal-sw button')).length >= 2);
  await pg.click('#idvRoot [data-act=appris-pause]'); await pg.waitForTimeout(60);
  t('Pause : l\'app dit qu\'elle ne retient plus rien et le bouton devient « Reprendre l\'apprentissage »', /en pause/.test(await pg.innerText('#idvRoot')) && /Reprendre l'apprentissage/.test(await pg.innerText('#idvRoot')) && (await D(pg, () => identiteDonnees.appris().actif)) === false);
  await ouvrir(pg, 'atelier'); const nAvant = await D(pg, () => identiteDonnees.appris().n);
  await enreg('#ff8800');
  t('Pause : un nouvel enregistrement n\'apprend plus rien (mais reste dans mes choix)', (await D(pg, () => identiteDonnees.appris().n)) === nAvant && (await pg.$$('#idvChoix .idv-sg')).length === 4);
  t('Pause : les couleurs préférées ne sont plus proposées dans l\'atelier ni envoyées à l\'IA', !/Tes couleurs préférées/i.test(await pg.innerText('#idvRoot')) && (await D(pg, () => identiteDonnees.textePrompt())) === '');
  await ouvrir(pg, 'accueil'); await pg.click('#idvRoot [data-act=appris-pause]'); await pg.waitForTimeout(60);
  t('Reprendre : l\'apprentissage repart', await D(pg, () => identiteDonnees.appris().actif) === true);

  // ---------- Sauvegarde silencieuse dans mes réglages ----------
  await D(pg, () => { window.__upd.length = 0; window.__alertes.length = 0; });
  await ouvrir(pg, 'atelier'); await enreg('#556677'); await pg.waitForTimeout(2400);
  const ecr = await D(pg, () => ({ upd: window.__upd.filter(u => u.user_preferences && u.user_preferences.idv_appris), alert: window.__alertes.length }));
  t('Les choix appris sont écrits dans mes réglages (idv_appris), en silence (aucun message)', ecr.upd.length >= 1 && ecr.upd.slice(-1)[0].user_preferences.idv_appris.n >= 1 && ecr.alert === 0);
  t('L\'apprentissage ne passe pas par la fonction qui affiche des erreurs (crmSavePrefs) : jamais de message qui dérange', (await D(pg, () => window.__upd.filter(u => u.via === 'crmSavePrefs' && u.p.idv_appris).length)) === 0);

  // ---------- IA ----------
  const ia = await D(pg, () => ({ txt: identiteDonnees.textePrompt(), p: idvPrompt() }));
  t('IA : le contexte contient mes couleurs préférées et mes tons habituels', /Henzo choisit souvent ces couleurs : #[0-9a-f]{6}/.test(ia.txt) && /Il aime les tons/.test(ia.txt) && ia.p.indexOf(ia.txt) > 0);
  await pg.click('#idvRoot [data-act=ia]').catch(async () => { await D(pg, () => identiteOuvrir('atelier')); await pg.click('#idvRoot [data-act=ia]'); });
  await pg.waitForSelector('#idvIA .idv-sg');
  t('IA : la demande de couleurs à l\'IA reçoit aussi mes goûts', /Henzo choisit souvent ces couleurs/.test(await D(pg, () => window.__ia.dernierPrompt)));
  await pg.click('#idvIA [data-act=couleur][data-kind=ia] >> nth=0'); await pg.waitForTimeout(60);
  t('IA : choisir une couleur de l\'IA l\'apprend', (await D(pg, () => identiteDonnees.appris().n)) > nAvant);

  // ---------- Palette des outils de création ----------
  await D(pg, () => agCloseSheet('idvSheet'));
  const pal = await D(pg, () => { const c = { fond: '#0d0f0c', texte: '#f4f2ec', accent: '#8a9a5b' }; const z = document.createElement('div'); z.id = 'tmpPal'; document.body.appendChild(z);
    z.innerHTML = idvPalHtml('t', { champs: [['fond', 'Fond'], ['texte', 'Texte'], ['accent', 'Accent']], get: k => c[k], set: (k, h) => { c[k] = h; }, tout: () => {} });
    return { fav: z.querySelectorAll('.idv-pal-fav button').length, attendu: identiteDonnees.favoris(6).length, lib: /Mes préférées/.test(z.innerText) }; });
  t('Palette dans Créations et Studio : « Mes préférées » = mes couleurs apprises', pal.fav === pal.attendu && pal.fav >= 2 && pal.lib);
  const n0 = await D(pg, () => identiteDonnees.appris().n);
  await pg.click('#tmpPal .idv-pal-fav button >> nth=0'); await pg.waitForTimeout(60);
  t('Palette : prendre une préférée l\'applique et renforce l\'apprentissage', (await D(pg, () => identiteDonnees.appris().n)) === n0 + 1);
  await D(pg, () => { document.getElementById('tmpPal').remove(); identiteDonnees.reinitialiser(); });
  t('Palette : sans apprentissage, pas de ligne « Mes préférées »', await D(pg, () => { const z = document.createElement('div'); z.innerHTML = idvPalHtml('t', { champs: [['fond', 'Fond']], get: () => '#0d0f0c', set(){} }); return !/Mes préférées/.test(z.innerText); }));

  // ---------- Tout oublier ----------
  await ouvrir(pg, 'atelier'); await enreg('#112233'); await enreg('#112244'); await enreg('#112255');
  await ouvrir(pg, 'accueil');
  await D(pg, () => { window.__confirm = false; });
  await pg.click('#idvRoot [data-act=appris-oubli]'); await pg.waitForTimeout(100);
  t('Tout oublier : si je refuse la confirmation, rien n\'est effacé', (await D(pg, () => identiteDonnees.appris().n)) >= 3);
  await D(pg, () => { window.__confirm = true; window.__upd.length = 0; });
  await pg.click('#idvRoot [data-act=appris-oubli]'); await pg.waitForTimeout(250);
  const oubli = await D(pg, () => ({ n: identiteDonnees.appris().n, c: identiteDonnees.appris().couleurs.length, ls: JSON.parse(localStorage.getItem('idv_appris')), choix: JSON.parse(localStorage.getItem('idv_choix') || '[]').length, upd: window.__upd.filter(u => u.user_preferences && u.user_preferences.idv_appris).slice(-1)[0] }));
  t('Tout oublier : mémoire vide sur l\'appareil ET dans mes réglages', oubli.n === 0 && oubli.c === 0 && oubli.ls.n === 0 && oubli.upd && oubli.upd.user_preferences.idv_appris.n === 0);
  t('Tout oublier : mes choix enregistrés dans l\'atelier restent', oubli.choix >= 3);
  t('Tout oublier : l\'écran redit « pas encore assez de choix »', /pas encore assez de choix/.test(await pg.innerText('#idvRoot')));

  // ---------- Persistance : après rechargement et depuis mes réglages ----------
  await ouvrir(pg, 'atelier'); await enreg('#778899'); await enreg('#778899'); await enreg('#778800');
  await pg.reload(); await pg.waitForFunction(() => typeof window.identiteOuvrir === 'function');
  const apres = await D(pg, () => ({ n: identiteDonnees.appris().n, f: identiteDonnees.favoris().length }));
  t('Après rechargement de la page, ce que j\'ai appris est toujours là', apres.n === 3 && apres.f >= 1);
  await pg.close();
  const pg2 = await ctx.newPage(); pg2.on('pageerror', e => errs.push(String(e)));
  await pg2.addInitScript(() => { try { localStorage.removeItem('idv_appris'); } catch(e){} });
  await pg2.goto('http://localhost:8747/h_graphite.html'); await pg2.waitForFunction(() => typeof window.identiteOuvrir === 'function');
  await pg2.evaluate(() => { window.__db.user_preferences = { idv_appris: { v: 1, actif: true, n: 7, t: Date.now() + 5000, couleurs: [{ hex: '#336699', w: 5, u: { fond: 3 } }], sugg: {}, usages: { fond: 3 }, sl: { s: 150, l: 250, w: 5 } } }; });
  await pg2.waitForFunction(() => identiteDonnees.appris().n === 7, null, { timeout: 5000 }).catch(() => {});
  t('Autre appareil : ce qui est dans mes réglages est récupéré au démarrage (7 choix, couleur #336699)', await pg2.evaluate(() => identiteDonnees.appris().n === 7 && identiteDonnees.favoris()[0].hex === '#336699'));
  await pg2.close();

  // ---------- Lisibilité (3 thèmes) et boutons >= 44 px ----------
  const { auditer } = require('./contraste.js');
  for(const th of ['graphite', 'henzo', 'henzo-clair']){
    const p = await page(th);
    await p.evaluate(() => { const d = identiteDonnees; d.reinitialiser(); ['#a3b18a', '#a4b28b', '#2b2d42', '#8a9a5b', '#445566'].forEach(h => d.apprendre(h, 3, 'fond')); });
    for(const v of ['accueil', 'atelier']){
      await p.evaluate(vv => identiteOuvrir(vv), v); await p.waitForTimeout(150);
      await p.evaluate(() => { document.querySelectorAll('.idv-prev img').forEach(i => { i.style.visibility = 'hidden'; }); });
      const rep = await auditer(p, 'idvapp_' + th + '_' + v, { dans: '#idvRoot', max: 220 }); const m = /illisibles \(contraste insuffisant\) : (\d+)/.exec(rep);
      t('Lisibilité : ' + th + ' / ' + v + ' avec apprentissage : 0 texte illisible', !!m && Number(m[1]) === 0); if(m && Number(m[1]) > 0) console.log(rep.split('\n').slice(0, 6).join('\n'));
    }
    if(th === 'graphite'){
      await p.evaluate(() => identiteOuvrir('accueil')); await p.waitForTimeout(100);
      const petits = await p.$$eval('#idvRoot button', L => L.filter(b => b.getBoundingClientRect().height > 0 && b.getBoundingClientRect().height < 43.5).length);
      t('Boutons de la carte « Ce que j\'ai appris » : tous font au moins 44 px', petits === 0);
      const carte = await p.$('#idvRoot .idv-app'); if(carte){ await carte.scrollIntoViewIfNeeded(); await carte.screenshot({ path: __dirname + '/identite_apprentissage.png' }); }
    }
    await p.close();
  }
  t('Aucune erreur JavaScript', errs.length === 0); if(errs.length) console.log(errs.slice(0, 5));
  console.log(`\n${ok} OK, ${ko} ECHEC`); await br.close(); srv.close(); process.exit(ko ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
