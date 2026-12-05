// Réglages > Notifications : interrupteur « Déroulé : réponse du client » (page réelle).
const { chromium } = require('playwright'); const fs = require('fs'); const http = require('http'); const path = require('path');
const ROOT = '/home/user/hyperapp-henzo'; let ok = 0, ko = 0;
const t = (n, c) => { if(c) ok++; else { ko++; console.log('  ECHEC : ' + n); } };
const mime = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png', '.jpg': 'image/jpeg', '.json': 'application/json', '.svg': 'image/svg+xml' };
const STUB = `window.supabase={createClient:()=>{const q={select(){return q},order(){return q},eq(){return q},maybeSingle(){return Promise.resolve({data:null})},then(f){return Promise.resolve({data:[],error:null}).then(f)}};return {auth:{getSession:async()=>({data:{session:null}}),getUser:async()=>({data:{user:null}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}}),signOut:async()=>{}},from:()=>q,storage:{from:()=>({})},channel:()=>({on(){return this},subscribe(){return this}}),rpc:async()=>({data:null})}}};`;
(async () => {
  const srv = http.createServer((q, r) => { let u = q.url.split('?')[0]; if(u === '/') u = '/index.html'; fs.readFile(path.join(ROOT, u), (e, d) => { if(e){ r.writeHead(404); r.end(); } else { r.writeHead(200, { 'Content-Type': mime[path.extname(u)] || 'application/octet-stream' }); r.end(d); } }); }).listen(0);
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 400, height: 900 } }); const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await p.route(/^https?:\/\/(?!localhost)/, r => r.fulfill({ contentType: 'text/javascript', body: r.request().url().includes('supabase-js') ? STUB : '' }));
  await p.goto('http://localhost:' + srv.address().port + '/'); await p.waitForTimeout(3000);
  await p.evaluate(() => { document.body.classList.remove('logged-out'); window._saved = null; window.crmSavePrefs = async o => { window._saved = o; return true; }; });
  await p.evaluate(() => otNotifs('couverture')); await p.waitForTimeout(300);
  t('interrupteur affiché', await p.locator('#otNtOn-couverture').count() === 1);
  t('actif par défaut', await p.locator('#otNtOn-couverture').isChecked());
  t('libellé clair', /Déroulé : réponse du client/.test(await p.locator('#otNt-couverture').innerText()));
  await p.locator('#otNtOn-couverture').evaluate(e => e.click()); await p.waitForTimeout(100);
  await p.evaluate(() => otNotifsSave()); await p.waitForTimeout(300);
  const s = await p.evaluate(() => window._saved);
  t('réglage enregistré : notifs.couverture.on = false (lu par le serveur)', s && s.notifs && s.notifs.couverture && s.notifs.couverture.on === false);
  t('les autres réglages restent', s && s.notifs && s.notifs.mood && s.notifs.resa && s.notifs.equipe && s.notifs.mood.on === true);
  // Radar et fin de mois (lus par la fonction alerte-radar)
  await p.evaluate(() => { window._saved = null; otNotifs('radar'); }); await p.waitForTimeout(300);
  t('interrupteurs radar et fin de mois affichés, actifs par défaut', await p.locator('#otNtOn-radar').isChecked() && await p.locator('#otNtOn-fin_mois').isChecked());
  await p.locator('#otNtOn-radar').evaluate(e => e.click()); await p.locator('#otNtOn-fin_mois').evaluate(e => e.click());
  await p.evaluate(() => otNotifsSave()); await p.waitForTimeout(300);
  const s2 = await p.evaluate(() => window._saved);
  t('réglages enregistrés : notifs.radar.on et notifs.fin_mois.on = false', s2 && s2.notifs.radar.on === false && s2.notifs.fin_mois.on === false);
  t('aucune erreur JS', errs.length === 0); if(errs.length) console.log(errs.slice(0, 3));
  await b.close(); srv.close(); console.log(ok + ' OK, ' + ko + ' ECHEC');
})();
