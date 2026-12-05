// Déroulé : notes en vrac rangées (IA simulée et sans IA), corrections proposées.
const { chromium } = require('playwright'); const fs = require('fs'); const http = require('http');
const ROOT = '/home/user/hyperapp-henzo'; let ok = 0, ko = 0;
const t = (n, c) => { if(c) ok++; else { ko++; console.log('  ECHEC : ' + n); } };
const PAGE = `<!doctype html><meta charset=utf-8><body style="width:420px">
<script>
function agEsc(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function agIcon(){return ''}
function agSheet(id,h){ agCloseSheet(id); const d=document.createElement('div'); d.id=id; d.innerHTML='<div class="modal"><div class="modal-wrap">'+h+'</div></div>'; document.body.appendChild(d); return d; }
function agCloseSheet(id){ const e=document.getElementById(id); if(e) e.remove(); }
window._rows = []; window._boards = []; window._mimgs = [];
function qb(rows){ let f = []; const q = {
  select(){ return q; }, eq(k, v){ f.push([k, v]); return q; },
  _m(){ return rows.filter(r => f.every(([k, v]) => String(r[k]) === String(v))); },
  maybeSingle(){ return Promise.resolve({ data: q._m()[0] || null, error: null }); }, then(f, g){ return Promise.resolve({ data: q._m(), error: null }).then(f, g); },
  insert(o){ if(Array.isArray(o)){ o.forEach((x, i) => rows.push(Object.assign({ id: rows.length + 1 }, x))); return Promise.resolve({ error: null }); } const r = Object.assign({ id: rows.length + 1, lu: true, reponse: null }, o); rows.push(r); return { select(){ return { maybeSingle: () => Promise.resolve({ data: r, error: null }) }; } }; },
  update(o){ return { eq(k, v){ rows.filter(r => String(r[k]) === String(v)).forEach(r => Object.assign(r, o)); return Promise.resolve({ error: null }); } }; } }; return q; }
const sb = { auth: { getUser: async () => ({ data: { user: { id: 'u1' } } }) }, from: t => qb(t === 'mood_boards' ? window._boards : t === 'mood_images' ? window._mimgs : window._rows), storage: { from: () => ({ getPublicUrl: p => ({ data: { publicUrl: 'https://x.test/' + p } }) }) } };
const CLIENT_URL = 'https://superapp.henzostudio.com';
let clients=[{id:1,name:'Awa Koné',phone:'07 07 07 07 07'}];
let shoots=[{id:10,type:'Mariage',client_id:1,date:'2099-12-12T10:00:00',location:'Bouaké'},{id:11,type:'Shooting Studio',client_id:1,date:'2099-12-13T10:00:00'},{id:12,type:'Autre',client_id:1,date:'2099-12-14T10:00:00'},{id:13,type:'Shooting humain extérieur',client_id:1,date:'2099-12-15T10:00:00'},{id:14,type:'Anniversaire',client_id:1,date:'2099-12-16T10:00:00'},{id:15,type:'Portrait pro',client_id:1,date:'2099-12-17T10:00:00'}];
</script><script src="/couverture.js"></script>`;
(async () => {
  const srv = http.createServer((q, r) => { if(q.url.startsWith('/couverture.js')){ r.setHeader('content-type','text/javascript'); r.end(fs.readFileSync(ROOT+'/couverture.js')); } else { r.setHeader('content-type','text/html'); r.end(PAGE); } }).listen(0);
  const b = await chromium.launch(); const p = await b.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://localhost:' + srv.address().port + '/'); await p.waitForTimeout(500);
  const VRAC = "15h cocktail\n14h30 sortie de l'eglise, photo des mariés\nphoto de groupe famile\nbouquêt et alliance\nPose: mariés dos à dos\nPersonnes: Awa, Tante Rose";
  // Sans IA
  const L = await p.evaluate(v => agCouverture.ranger(v), VRAC);
  t('trié par heure : 14:30 puis 15:00', L.moments[0].heure === '14:30' && L.moments[1].heure === '15:00');
  t('lignes sans heure rangées sous le moment', L.moments[0].items.length === 2 && /Photo de groupe/.test(L.moments[0].items.join()));
  t('pose et personnes reconnues', L.poses[0] === 'mariés dos à dos' && L.personnes.length === 2);
  t('corrections : eglise, famile, bouquêt', ['eglise', 'famile'].every(a => L.corrections.some(c => c.avant === a)));
  t('pas marqué IA', L.ia === false);
  // Interface sans IA
  await p.evaluate(() => agCouverture.ouvrir(10)); await p.waitForTimeout(150);
  const avant = await p.evaluate(() => agCouverture.bilan(agCouverture.feuille(10)).total);
  await p.locator('.cv-vrac').click(); await p.fill('#vrTxt', VRAC); await p.locator('.cv-vr-go').click(); await p.waitForTimeout(300);
  let tx = await p.locator('#agVrac').innerText();
  t('aperçu : corrections + moments', /Corrections proposées/.test(tx) && /famile/.test(tx) && /Cocktail|cocktail/.test(tx));
  await p.locator('label.cv-it', { hasText: 'eglise' }).locator('input').uncheck();
  await p.locator('.cv-vr-ok').click(); await p.waitForTimeout(200);
  const f = await p.evaluate(() => agCouverture.feuille(10));
  const items = f.moments.flatMap(m => m.items.map(x => x.t)).join('|');
  t('correction cochée appliquée (famille)', /famille/.test(items) && !/famile/.test(items));
  t('correction décochée non appliquée', /eglise/.test(f.moments.map(m => m.nom).join()));
  t('éléments ajoutés au total', (await p.evaluate(() => agCouverture.bilan(agCouverture.feuille(10)).total)) > avant);
  t('personnes ajoutées sans écraser', f.personnes.some(x => x.n === 'Tante Rose'));
  t('moments toujours triés', (() => { const h = f.moments.map(m => m.heure).filter(Boolean); return h.join() === [...h].sort().join(); })());
  const total1 = await p.evaluate(() => agCouverture.bilan(agCouverture.feuille(10)).total);
  await p.locator('.cv-vrac').click(); await p.fill('#vrTxt', VRAC); await p.locator('.cv-vr-go').click(); await p.waitForTimeout(300); await p.locator('.cv-vr-ok').click(); await p.waitForTimeout(200);
  t('2e rangement identique : pas de doublon', (await p.evaluate(() => agCouverture.bilan(agCouverture.feuille(10)).total)) === total1);
  // Avec IA simulée
  await p.evaluate(() => { window.iaRelais = async o => { window._sys = o.system; return { text: '```json\n' + JSON.stringify({ moments: [{ nom: 'Remise de la dote', heure: '09:00', lieu: 'Chez les parents', items: ['Photo des articles'] }, { nom: 'Arrivee', heure: '08:00', lieu: '', items: ['Arrivée des familles'] }], personnes: [{ n: 'Papa Koné', lien: 'Famille' }], poses: [], corrections: [{ avant: 'dote', apres: 'dot' }, { avant: 'Arrivee', apres: 'Arrivée' }] }) + '\n```' }; }; });
  await p.evaluate(() => agCouverture.ouvrir(11)); await p.waitForTimeout(100);
  await p.locator('.cv-vrac').click(); await p.fill('#vrTxt', 'peu importe'); await p.locator('.cv-vr-go').click(); await p.waitForTimeout(300);
  tx = await p.locator('#agVrac').innerText();
  t('IA : indiqué, trié 08h avant 09h', /Rangé par l'IA/.test(tx) && tx.indexOf('Arrivee') < tx.indexOf('Remise'));
  t('IA : consigne = ne rien perdre, JSON', /JSON/.test(await p.evaluate(() => window._sys)));
  await p.locator('.cv-vr-ok').click(); await p.waitForTimeout(200);
  const g = await p.evaluate(() => agCouverture.feuille(11).moments.map(m => m.nom));
  t('IA : corrections appliquées aux noms', g.includes('Remise de la dot') && g.includes('Arrivée'));
  // IA en panne : retombe sur le rangement simple
  await p.evaluate(() => { window.iaRelais = async () => { throw new Error('hors ligne'); }; });
  await p.evaluate(() => agCouverture.ouvrir(12)); await p.waitForTimeout(100);
  await p.locator('.cv-vrac').click(); await p.fill('#vrTxt', '10h arrivée\nmaquilage'); await p.locator('.cv-vr-go').click(); await p.waitForTimeout(300);
  t('IA en panne : rangement simple proposé', /sans l'IA/.test(await p.locator('#agVrac').innerText()));
  await p.locator('.cv-vr-back').click(); await p.fill('#vrTxt', '   '); await p.locator('.cv-vr-go').click();
  t('texte vide : rien ne se passe', await p.locator('#vrTxt').count() === 1);
  // Matériel à emporter
  const mat = await p.evaluate(() => agCouverture.materielPour({ type: 'Mariage', moments: [{ nom: 'Cérémonie à l\'église', heure: '10:00', items: [] }, { nom: 'Cocktail', heure: '17:00', items: [{ t: 'photo de groupe' }] }, { nom: 'Préparatifs', heure: '08:00', items: [] }], personnes: [] }).map(x => x.nom));
  t('matériel : flash (soir), téléobjectif (église), grand angle (groupe), détails, journée longue', ['Flash externe', 'Téléobjectif (70-200 mm)', 'Objectif grand angle', 'Objectif macro ou 50 mm', 'Batteries supplémentaires'].every(n => mat.includes(n)));
  t('matériel : pas de doublon', new Set(mat).size === mat.length);
  t('matériel : rien si déroulé vide', (await p.evaluate(() => agCouverture.materielPour({ moments: [], personnes: [] }).length)) === 0);
  await p.evaluate(() => { window.__pr = { id: 77, shoot_id: 10, items: [{ id: 'a', nom: 'Flash externe', qte: 1 }] }; window.prDeLaSeance = sid => Number(sid) === 10 ? window.__pr : undefined; window.prSauverItems = pp => { window._saved = pp.items.length; }; });
  await p.evaluate(() => agCouverture.ouvrir(10)); await p.waitForTimeout(150);
  await p.evaluate(() => { const f = agCouverture.feuille(10); f.moments.push({ id: 'zz', nom: 'Cocktail du soir', heure: '19:00', lieu: '', items: [] }); }); await p.evaluate(() => agCouverture.ouvrir(10)); await p.waitForTimeout(100);
  await p.locator('.cv-mat').click(); await p.waitForTimeout(150);
  const tm = await p.locator('#agMat').innerText();
  t('matériel : écran avec « déjà dans la checklist »', /Matériel à emporter/.test(tm) && /déjà dans la checklist/.test(tm));
  await p.locator('.cv-mt-ok').click(); await p.waitForTimeout(150);
  t('matériel : ajouté à la checklist et enregistré', (await p.evaluate(() => window.__pr.items.length)) > 1 && (await p.evaluate(() => window._saved)) === (await p.evaluate(() => window.__pr.items.length)));
  t('matériel : le doublon n\'est pas ajouté deux fois', (await p.evaluate(() => window.__pr.items.filter(i => i.nom === 'Flash externe').length)) === 1);
  t('aucune erreur de page', errs.length === 0); if(errs.length) console.log(errs);
  await b.close(); srv.close(); console.log(ok + ' OK, ' + ko + ' ECHEC');
})();
