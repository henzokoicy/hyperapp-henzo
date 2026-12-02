const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = '/home/user/hyperapp-henzo';
const gal = fs.readFileSync(ROOT + '/galerie.js', 'utf8');
const i = gal.indexOf('function galFillClient(){'), f = gal.indexOf('\n}\n', i);
const FILL = gal.slice(i, f + 2);
const PAGE = `<!doctype html><meta charset=utf-8><body><div id="zone"></div>
<script>
window.__marques = [];
var clients = [{ id: 1, name: 'Awa Koffi', phone: '07 01 02 03 04', email: 'a@x.fr' }, { id: 2, name: 'Marc Yao', phone: '05 55 55 55 55', email: '' }];
var shoots = [];
var sb = { auth: { getUser: async () => ({ data: { user: { id: 'U' } } }) },
  from: () => ({ select(){ return this; }, eq(){ return this; }, maybeSingle: async () => ({ data: { user_preferences: { tel_sans_wa: ['0701020304'] } } }) }) };
async function crmSavePrefs(o){ window.__marques.push(JSON.parse(JSON.stringify(o))); return true; }
window.agSheet = () => ({ addEventListener(){} }); window.agCloseSheet = () => {};
document.getElementById('zone').innerHTML = '<label>Téléphone</label><input id="galTel" placeholder="+225 ..." inputmode="tel"><select id="galCli"><option value="">-</option></select><input id="galNom"><input id="galMail"><input id="galCat">'
 + '<label>Téléphone (WhatsApp)</label><input id="geTel" value="05 55 55 55 55" placeholder="+225 ...">';
<\/script>
<script>${FILL}</script>
<script src="/tel-whatsapp.js"></script>`;
const srv = http.createServer((q, r) => { const u = q.url.split('?')[0];
  if(u === '/h.html'){ r.writeHead(200, { 'Content-Type': 'text/html' }); return r.end(PAGE); }
  fs.readFile(path.join(ROOT, u), (e, d) => { if(e){ r.writeHead(404); r.end(); } else { r.writeHead(200, { 'Content-Type': 'text/javascript' }); r.end(d); } }); });
(async () => {
  await new Promise(r => srv.listen(8735, r));
  const br = await chromium.launch(); const pg = await br.newPage(); const errs = [];
  pg.on('pageerror', e => errs.push(String(e)));
  let ok = 0, ko = 0; const t = (n, c) => { if(c){ ok++; console.log('OK   ' + n); } else { ko++; console.log('ECHEC ' + n); } };
  await pg.goto('http://localhost:8735/h.html'); await pg.waitForTimeout(600);
  t('Galerie : case "sans WhatsApp" ajoutee sous galTel et geTel', (await pg.$$('.tw-box')).length === 2);
  t('Galerie : libelle "Numero WhatsApp (de preference)"', (await pg.$$eval('label[data-tw]', L => L.map(l => l.textContent))).every(x => /WhatsApp/.test(x)));
  const cb = i => pg.$eval('#galTel ~ .tw-box input, #geTel ~ .tw-box input', (e) => e.checked).catch(() => null);
  const etat = id => pg.evaluate(id => document.getElementById(id).nextElementSibling.querySelector('input').checked, id);
  t('Galerie edition : numero connu "avec WhatsApp" -> case decochee', await etat('geTel') === false);
  // choisir le client 1 (numero marque sans WhatsApp)
  await pg.evaluate(() => { document.getElementById('galCli').innerHTML = '<option value="1" selected>Awa</option>'; galFillClient(); });
  await pg.waitForTimeout(200);
  t('Galerie : client dont le numero est marque "sans WhatsApp" -> case cochee toute seule', await etat('galTel') === true);
  // puis le client 2 (numero normal) : la case ne doit PAS rester cochee ni marquer le 2e numero
  await pg.evaluate(() => { document.getElementById('galCli').innerHTML = '<option value="2" selected>Marc</option>'; galFillClient(); });
  await pg.waitForTimeout(600);
  t('Galerie : client suivant (avec WhatsApp) -> case decochee', await etat('galTel') === false);
  t('Galerie : le 2e numero n\'a PAS ete marque a tort', (await pg.evaluate(() => window.__marques)).every(m => !JSON.stringify(m).includes('0555555555')));
  t('Aucune erreur JavaScript', errs.length === 0); if(errs.length) console.log(errs);
  console.log(`\n${ok} OK, ${ko} ECHEC`); await br.close(); srv.close(); process.exit(ko ? 1 : 0);
})();
