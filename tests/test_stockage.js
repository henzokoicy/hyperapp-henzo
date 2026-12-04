// Réglages > Stockage : résumé, analyse, sélection, libération (avec un faux serveur).
const { chromium } = require('playwright'); const fs = require('fs'); const http = require('http');
const ROOT = '/home/user/hyperapp-henzo'; let ok = 0, ko = 0;
const t = (n, c) => { if(c) ok++; else { ko++; console.log('  ECHEC : ' + n); } };
const U = 'u1';
const PAGE = `<!doctype html><meta charset=utf-8><body style="width:420px"><script>
const U='u1';
function agEsc(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function agIcon(){return ''}
function agSheet(id,h){ agCloseSheet(id); const d=document.createElement('div'); d.id=id; d.innerHTML='<div class="modal"><div class="modal-wrap">'+h+'</div></div>'; document.body.appendChild(d); return d; }
function agCloseSheet(id){ const e=document.getElementById(id); if(e) e.remove(); }
function agToast(m){ window._toast=m; }
window._conf = true; window._asked = null; async function agConfirm(m){ window._asked = m; return window._conf; }
window._del = []; window._rm = [];
const FICH = [
 {b:'moodboard',nom:U+'/7/a.jpg',octets:100000,cree:'2026-12-02'},
 {b:'moodboard',nom:U+'/7/b.jpg',octets:50000,cree:'2026-12-02'},
 {b:'moodboard',nom:U+'/5/orph.jpg',octets:300000,cree:'2026-10-20'},
 {b:'moodboard',nom:'couv/tok/c.jpg',octets:70000,cree:'2026-12-03'},
 {b:'marketing',nom:U+'/marque-logo-1',octets:16000,cree:'2026-11-20'},
 {b:'marketing',nom:U+'/m1.jpg',octets:80000,cree:'2026-11-19'},
 {b:'marketing',nom:U+'/m2-orph.jpg',octets:90000,cree:'2026-11-19'},
 {b:'preuves-paiement',nom:'50/x/1.jpg',octets:30000,cree:'2026-11-23'}];
const TABLES = [{t:'app_backups',n:8,octets:4000000},{t:'notes',n:50,octets:40000},{t:'clients',n:20,octets:6000},{t:'user_settings',n:1,octets:450000},{t:'zzz_inconnue',n:2,octets:1000}];
const BK = Array.from({length:8},(_,i)=>({id:100-i,label:'Auto '+i,size:500000,created_at:'2026-12-0'+(8-i)}));
const DATA = { mood_images:[{id:1,path:U+'/7/a.jpg',board_id:7},{id:2,path:U+'/7/b.jpg',board_id:7}], mk_media:[{id:1,path:U+'/m1.jpg'}], mood_boards:[{id:7,title:'Mariage Awa'}], app_backups:BK, corbeille:[{id:9,table_name:'notes',label:'Vieille note',deleted_at:'2026-11-01'}], couverture_partage:[{reponse:{images:[{path:'couv/tok/c.jpg'}]}}] };
function q(tab){ const o={ select(){return o}, order(){return o}, delete(){ return { in: async (k,v)=>{ window._del.push([tab,k,v]); return {error:null}; } }; }, then(f,g){ return Promise.resolve({data:DATA[tab]||[],error:null}).then(f,g); } }; return o; }
const sb = { rpc: async n => ({ data: { fichiers: FICH, tables: TABLES }, error: null }),
  from: q, storage: { from: b => ({ getPublicUrl: p => ({ data: { publicUrl: 'https://x.test/'+p } }), remove: async n => { window._rm.push([b,n]); return { data: n.map(x=>({name:x})), error: null }; } }) } };
</script><script src="/stockage.js"></script>`;
(async () => {
  const srv = http.createServer((q, r) => { if(q.url.startsWith('/stockage.js')){ r.setHeader('content-type','text/javascript'); r.end(fs.readFileSync(ROOT+'/stockage.js')); } else { r.setHeader('content-type','text/html'); r.end(PAGE); } }).listen(0);
  const b = await chromium.launch(); const p = await b.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://localhost:' + srv.address().port + '/'); await p.waitForTimeout(400); if(errs.length) console.log('PAGE', errs);
  await p.evaluate(() => agStockage.ouvrir()); await p.waitForTimeout(500);
  const tx = await p.locator('#agStock').innerText();
  t('résumé : espace utilisé total', /Espace utilisé dans ton compte/.test(tx) && /Fichiers en ligne/.test(tx));
  t('taille formatée en français (ex 1,4 Mo ou 4,7 Mo)', /\d+,\d Mo|\d+ Mo/.test(tx));
  t('suggestion : 3 vieilles sauvegardes (8 - 5)', /3 anciennes sauvegardes/.test(tx));
  t('suggestion : 2 photos inutilisées (une du moodboard, une du marketing)', /2 photos que plus rien n'utilise/.test(tx));
  t('suggestion : corbeille', /1 élément dans la corbeille/.test(tx));
  t('catégories listées', /Photos du moodboard/.test(tx) && /Sauvegardes/.test(tx) && /Sur ce téléphone/.test(tx));
  // Détails moodboard
  await p.locator('[data-vue="moodboard"]').click();
  const m = await p.locator('#agStock').innerText();
  t('moodboard : la photo sans usage est repérée', /Plus utilisée par aucun moodboard/.test(m) && /Utilisée dans « Mariage Awa »/.test(m) && /Dans la réponse d'un client/.test(m));
  t('moodboard : miniatures', await p.locator('#agStock img.st-th').count() === 4);
  // Sélection d'une photo
  await p.locator('[data-k="fichier|moodboard|' + U + '/5/orph.jpg"]').click();
  t('sélection : bouton « Libérer » avec la taille', /Libérer 293 Ko \(1 élément\)/.test(await p.locator('#agStock').innerText()) || /Libérer 29\d Ko/.test(await p.locator('#agStock').innerText()));
  // Preuves : protégées
  await p.locator('.st-back').click(); await p.locator('[data-vue="preuves"]').click();
  t('preuves de paiement : pas de case à cocher', await p.locator('#agStock .st-ck').count() === 0);
  // Marketing : logo protégé
  await p.locator('.st-back').click(); await p.locator('[data-vue="marketing"]').click();
  t('marketing : logo protégé, 2 autres cochables', await p.locator('#agStock .st-ck').count() === 2 && /Logo de ta marque : à garder/.test(await p.locator('#agStock').innerText()));
  // Sauvegardes : 5 gardées
  await p.locator('.st-back').click(); await p.locator('[data-vue="sauvegardes"]').click();
  t('sauvegardes : 5 récentes protégées, 3 cochables', await p.locator('#agStock .st-ck').count() === 3 && (await p.locator('#agStock').innerText()).match(/· gardée/g).length === 5);
  // Données
  await p.locator('.st-back').click(); await p.locator('[data-vue="donnees"]').click();
  const d = await p.locator('#agStock').innerText();
  t('données par catégorie : notes, clients, réglages, autres', /Notes et idées/.test(d) && /Clients/.test(d) && /Réglages et notifications/.test(d) && /Autres/.test(d) && /zzz inconnue/.test(d));
  // Libérer via suggestions
  await p.locator('.st-back').click();
  await p.locator('[data-sug="corb"]').click();
  t('suggestion cochée visuellement', await p.locator('[data-sug="corb"] .st-ck:checked').count() === 1);
  await p.locator('[data-sug="corb"]').click();
  t('suggestion décochée au 2e appui', await p.locator('[data-sug="corb"] .st-ck:checked').count() === 0);
  await p.locator('[data-sug="fich"]').click(); await p.locator('[data-sug="sauv"]').click(); await p.locator('[data-sug="corb"]').click();
  const nb = await p.evaluate(() => agStockage.selection().size);
  t('suggestions cochées : 1 (déjà) + 1 photo marketing + 3 sauvegardes + 1 corbeille', nb === 6);
  await p.evaluate(() => { window._conf = false; });
  await p.locator('.st-liberer').click(); await p.waitForTimeout(200);
  t('confirmation demandée avec la taille', /Supprimer 6 éléments/.test(await p.evaluate(() => window._asked)));
  t('refus : rien supprimé', (await p.evaluate(() => window._rm.length + window._del.length)) === 0);
  await p.evaluate(() => { window._conf = true; });
  await p.locator('.st-liberer').click(); await p.waitForTimeout(500);
  const rm = await p.evaluate(() => window._rm), del = await p.evaluate(() => window._del);
  t('fichiers supprimés du stockage (moodboard + marketing)', rm.some(x => x[0] === 'moodboard' && x[1].length === 1 && /orph/.test(x[1][0])) && rm.some(x => x[0] === 'marketing' && /m2-orph/.test(x[1][0])));
  t('jamais la preuve de paiement, le logo ni une photo utilisée', !JSON.stringify(rm).includes('50/x') && !JSON.stringify(rm).includes('marque-logo') && !JSON.stringify(rm).includes('a.jpg') && !JSON.stringify(rm).includes('m1.jpg'));
  t('lignes liées nettoyées (mood_images, mk_media)', del.some(x => x[0] === 'mood_images') && del.some(x => x[0] === 'mk_media'));
  t('3 vieilles sauvegardes supprimées (jamais les 5 récentes)', del.some(x => x[0] === 'app_backups' && x[2].length === 3 && x[2].every(id => id <= 95)));
  t('corbeille vidée pour l\'élément choisi', del.some(x => x[0] === 'corbeille' && x[2][0] === 9));
  t('message de fin', /libéré/i.test(await p.evaluate(() => window._toast)));
  t('aucune erreur JS', errs.length === 0); if(errs.length) console.log(errs);
  await b.close(); srv.close(); console.log(ok + ' OK, ' + ko + ' ECHEC');
})();
