const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = '/home/user/hyperapp-henzo';
const PAGE = `<!doctype html><meta charset=utf-8><body><div id="zone"></div>
<script>
window.__ins = []; window.__upd = [];
var clients = [{ id: 5, name: 'Koffi Awa', crm: { genre: 'f', appel: 'Awa' } }, { id: 6, name: 'Yao Marc', crm: {} }];
function eqEdit(id){ document.getElementById('zone').innerHTML = '<label>Nom complet</label><input id="eqEName" value="' + (id ? clients.filter(function(c){ return c.id === id; })[0].name : '') + '"><button id="ok">ok</button>'; }
async function dbInsert(table, data){ window.__ins.push([table, data]); return data; }
async function dbUpdate(table, id, data){ window.__upd.push([table, id, data]); return data; }
<\/script>
<script src="/genre-prenom.js"></script>`;
const srv = http.createServer((q, r) => { const u = q.url.split('?')[0];
  if(u === '/h.html'){ r.writeHead(200, { 'Content-Type': 'text/html' }); return r.end(PAGE); }
  fs.readFile(path.join(ROOT, u), (e, d) => { if(e){ r.writeHead(404); r.end(); } else { r.writeHead(200, { 'Content-Type': 'text/javascript' }); r.end(d); } }); });
(async () => {
  await new Promise(r => srv.listen(8734, r));
  const br = await chromium.launch(); const pg = await br.newPage(); const errs = [];
  pg.on('pageerror', e => errs.push(String(e)));
  let ok = 0, ko = 0; const t = (n, c) => { if(c){ ok++; console.log('OK   ' + n); } else { ko++; console.log('ECHEC ' + n); } };
  await pg.goto('http://localhost:8734/h.html'); await pg.waitForTimeout(300);
  await pg.evaluate(() => eqEdit(5)); await pg.waitForSelector('#zone select.hz-genre-sel');
  t('Equipe : le choix du genre apparait sous le nom', true);
  t('Equipe : genre deja choisi (feminin) remis a l\'ouverture', await pg.$eval('#zone select.hz-genre-sel', s => s.value) === 'f');
  t('Equipe : phrase "Prenom utilise dans les messages : Awa"', /Prénom utilisé dans les messages : Awa/.test(await pg.innerText('#zone')));
  await pg.selectOption('#zone select.hz-genre-sel', 'm');
  await pg.evaluate(() => dbUpdate('clients', 5, { name: 'Koffi Awa', role: 'maquilleuse' }));
  const u = await pg.evaluate(() => window.__upd[0]);
  t('Equipe : modification -> genre masculin gardé, prénom "appel" conservé', u[2].crm.genre === 'm' && u[2].crm.appel === 'Awa');
  await pg.evaluate(() => eqEdit(null)); await pg.waitForSelector('#zone select.hz-genre-sel');
  t('Equipe : nouvelle personne -> genre vide au depart', await pg.$eval('#zone select.hz-genre-sel', s => s.value) === '');
  await pg.fill('#eqEName', 'Brouh Aimée');
  t('Equipe : genre detecte automatiquement (feminin) + prenom Aimée', /Aimée/.test(await pg.innerText('#zone')) && /féminin/.test(await pg.innerText('#zone')));
  await pg.selectOption('#zone select.hz-genre-sel', 'f');
  await pg.evaluate(() => dbInsert('clients', { name: 'Brouh Aimée', role: 'assistante' }));
  const i = await pg.evaluate(() => window.__ins[0]);
  t('Equipe : nouvelle personne enregistree avec crm.genre = f', i[1].crm.genre === 'f');
  t('Aucune erreur JavaScript', errs.length === 0); if(errs.length) console.log(errs);
  console.log(`\n${ok} OK, ${ko} ECHEC`); await br.close(); srv.close(); process.exit(ko ? 1 : 0);
})();
